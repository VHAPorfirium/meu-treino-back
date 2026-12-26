import { Inject, Injectable, Optional } from '@nestjs/common';
import { Role } from '@prisma/client';
import { AuthUser } from '../../../../shared/auth/jwt-payload';
import { CacheService, TTL } from '../../../../shared/cache/cache.service';
import { TrainerAccessService } from '../../../links/application/trainer-access.service';
import {
  EquipamentoOpcao,
  EXERCISE_REPOSITORY,
  ExerciseRepository,
  ListExercisesFilter,
  PaginatedExercises,
} from '../../domain/exercise.repository';
import { ListExercisesQuery } from '../dto/list-exercises.query';
import { DEFAULT_PAGE_SIZE } from '../../infrastructure/prisma-exercise.repository';

// heurística: cuid começa com "c" e tem 25 chars; body_part é texto curto com espaço/minúsculas
function looksLikeId(value: string): boolean {
  return /^c[a-z0-9]{20,}$/i.test(value);
}

/**
 * Normaliza o termo de busca removendo espaços extras no começo, meio e fim,
 * garantindo que "  supino   reto  " e "supino reto" gerem a mesma consulta e chave de cache.
 */
export function normalizeExerciseSearch(value?: string): string | undefined {
  if (!value) return undefined;
  const normalized = value.trim().replace(/\s+/g, ' ');
  return normalized.length > 0 ? normalized : undefined;
}

/**
 * Chave do cache a partir dos filtros JÁ NORMALIZADOS (não da querystring crua).
 *
 * Por que normalizar: `?a=1&b=2` e `?b=2&a=1` são a mesma consulta, e `?page=1` e
 * `?page=1&pageSize=24` também (24 é o default). Sem isso o cache fragmenta em
 * variantes que nunca se reencontram — ocupa memória e quase nunca acerta.
 *
 * Os valores vêm do DTO, que já passou pelo ValidationPipe (`whitelist`), então
 * não há como injetar chave arbitrária por aqui.
 */
function chaveDaBusca(f: ListExercisesFilter): string {
  const partes = [
    `g=${f.muscleGroupId ?? f.muscleGroupName ?? ''}`,
    `e=${(f.equipment ?? '').trim().toLowerCase()}`,
    `s=${(normalizeExerciseSearch(f.search) ?? '').toLowerCase()}`,
    `own=${f.onlyOwn ? '1' : '0'}`,
    `p=${f.page ?? 1}`,
    `n=${f.pageSize ?? DEFAULT_PAGE_SIZE}`,
  ];
  return `ex:list:v3:${partes.join('&')}`;
}

async function resolveViewerTrainerId(
  actor?: AuthUser,
  trainerAccess?: TrainerAccessService,
): Promise<string | null> {
  if (!actor) return null;
  if (actor.role === Role.PERSONAL) return actor.userId;
  if (actor.role === Role.TRAINEE && trainerAccess) {
    const link = await trainerAccess.getActiveLinkForTrainee(actor.userId);
    return link?.trainerId ?? null;
  }
  return null;
}

@Injectable()
export class ListExercisesUseCase {
  constructor(
    @Inject(EXERCISE_REPOSITORY)
    private readonly repo: ExerciseRepository,
    private readonly cache: CacheService,
    @Optional() private readonly trainerAccess?: TrainerAccessService,
  ) {}

  async execute(
    query: ListExercisesQuery,
    actor?: AuthUser,
  ): Promise<PaginatedExercises> {
    const viewerTrainerId = await resolveViewerTrainerId(actor, this.trainerAccess);
    const onlyOwn = Boolean(query.onlyOwn && actor?.role === Role.PERSONAL);
    const filter: ListExercisesFilter = {
      search: normalizeExerciseSearch(query.search),
      equipment: query.equipment,
      viewerTrainerId,
      onlyOwn,
      page: query.page,
      pageSize: query.pageSize,
    };

    if (query.muscleGroup) {
      if (looksLikeId(query.muscleGroup)) filter.muscleGroupId = query.muscleGroup;
      else filter.muscleGroupName = query.muscleGroup;
    }

    const key = chaveDaBusca(filter);
    // Quando há personal visível (próprio ou vínculo ativo do aluno), o cache é isolado
    // por `viewerTrainerId` para nunca vazar exercícios próprios entre personais.
    if (viewerTrainerId) {
      return this.cache.lembrarDoUsuario(viewerTrainerId, key, TTL.CATALOGO, () =>
        this.repo.findMany(filter),
      );
    }
    return this.cache.lembrarGlobal(key, TTL.CATALOGO, () =>
      this.repo.findMany(filter),
    );
  }
}

/** Lista os equipamentos distintos do catálogo (alimenta o filtro do front). */
@Injectable()
export class ListEquipmentUseCase {
  constructor(
    @Inject(EXERCISE_REPOSITORY)
    private readonly repo: ExerciseRepository,
    private readonly cache: CacheService,
    @Optional() private readonly trainerAccess?: TrainerAccessService,
  ) {}

  async execute(actor?: AuthUser): Promise<EquipamentoOpcao[]> {
    const viewerTrainerId = await resolveViewerTrainerId(actor, this.trainerAccess);
    if (viewerTrainerId) {
      return this.cache.lembrarDoUsuario(
        viewerTrainerId,
        'ex:equip:v3',
        TTL.CATALOGO,
        () => this.repo.listEquipment(viewerTrainerId),
      );
    }
    return this.cache.lembrarGlobal('ex:equip:v3', TTL.CATALOGO, () =>
      this.repo.listEquipment(null),
    );
  }
}
