import { Injectable } from '@nestjs/common';
import { Exercise, Prisma } from '@prisma/client';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import {
  CreateExerciseInput,
  EquipamentoOpcao,
  ExerciseRepository,
  ExerciseSummary,
  ListExercisesFilter,
  PaginatedExercises,
} from '../domain/exercise.repository';

/** Teto por página. Alto o bastante pra "trazer tudo" em poucas páginas, baixo o
 *  bastante pra não estourar payload/memória com 1.324 registros de uma vez. */
export const MAX_PAGE_SIZE = 200;
export const DEFAULT_PAGE_SIZE = 24; // divisível por 2/3/4 → grid fecha certinho

@Injectable()
export class PrismaExerciseRepository implements ExerciseRepository {
  constructor(private readonly prisma: PrismaService) {}

  private visibilityWhere(
    viewerTrainerId?: string | null,
    onlyOwn = false,
  ): Prisma.ExerciseWhereInput {
    if (onlyOwn) {
      return viewerTrainerId
        ? { createdById: viewerTrainerId, archivedAt: null }
        : { id: '__never_match__' };
    }
    if (viewerTrainerId) {
      return {
        archivedAt: null,
        OR: [{ createdById: null }, { createdById: viewerTrainerId }],
      };
    }
    return { createdById: null, archivedAt: null };
  }

  /** Monta o WHERE a partir dos filtros (todos combináveis entre si, com isolamento por personal). */
  private buildWhere(filter: ListExercisesFilter): Prisma.ExerciseWhereInput {
    const andClauses: Prisma.ExerciseWhereInput[] = [
      this.visibilityWhere(filter.viewerTrainerId, Boolean(filter.onlyOwn)),
    ];

    if (filter.muscleGroupId) {
      andClauses.push({ muscleGroupId: filter.muscleGroupId });
    }
    if (filter.muscleGroupName) {
      andClauses.push({ muscleGroup: { name: filter.muscleGroupName } });
    }
    if (filter.equipment) {
      andClauses.push({ equipment: filter.equipment });
    }

    const q = filter.search?.trim().replace(/\s+/g, ' ');
    if (q) {
      // E11 — busca nos DOIS idiomas. Quem digita "supino" acha, e quem digita
      // "bench" continua achando: o catálogo veio em inglês e muita gente
      // conhece os exercícios pelo nome original.
      andClauses.push({
        OR: [
          { name: { contains: q, mode: 'insensitive' } },
          { namePt: { contains: q, mode: 'insensitive' } },
          { equipment: { contains: q, mode: 'insensitive' } },
          { equipmentPt: { contains: q, mode: 'insensitive' } },
          { target: { contains: q, mode: 'insensitive' } },
          { targetPt: { contains: q, mode: 'insensitive' } },
          { bodyPart: { contains: q, mode: 'insensitive' } },
          { muscleGroup: { displayName: { contains: q, mode: 'insensitive' } } },
        ],
      });
    }

    return { AND: andClauses };
  }

  async findMany(filter: ListExercisesFilter): Promise<PaginatedExercises> {
    const pageSize = Math.min(
      MAX_PAGE_SIZE,
      Math.max(1, filter.pageSize ?? DEFAULT_PAGE_SIZE),
    );
    const where = this.buildWhere(filter);

    // conta primeiro pra poder AJUSTAR a página pedida ao intervalo válido:
    // assim "página 999" devolve a última página com itens, não uma lista vazia.
    const total = await this.prisma.exercise.count({ where });
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const page = Math.min(Math.max(1, filter.page ?? 1), totalPages);

    const items = total
      ? await this.prisma.exercise.findMany({
          where,
          // E11 — ordena pelo nome em pt quando existe, senão pelo inglês.
          // `nulls: 'last'` evita que os ainda-não-traduzidos venham todos na frente.
          // `id` como desempate garante ordem estável entre páginas.
          orderBy: [
            { namePt: { sort: 'asc', nulls: 'last' } },
            { name: 'asc' },
            { id: 'asc' },
          ],
          skip: (page - 1) * pageSize,
          take: pageSize,
        })
      : [];

    return {
      items,
      total,
      page,
      pageSize,
      totalPages,
      hasPrev: page > 1,
      hasNext: page < totalPages,
    };
  }

  findById(id: string): Promise<Exercise | null> {
    return this.prisma.exercise.findUnique({ where: { id } });
  }

  findManyByIds(ids: string[]): Promise<Pick<Exercise, 'id' | 'createdById'>[]> {
    if (ids.length === 0) return Promise.resolve([]);
    return this.prisma.exercise.findMany({
      where: { id: { in: ids } },
      select: { id: true, createdById: true },
    });
  }

  findMuscleGroupById(
    id: string,
  ): Promise<{ id: string; name: string; displayName: string } | null> {
    return this.prisma.muscleGroup.findUnique({
      where: { id },
      select: { id: true, name: true, displayName: true },
    });
  }

  create(input: CreateExerciseInput): Promise<Exercise> {
    return this.prisma.exercise.create({ data: input });
  }

  listCatalogSummaries(): Promise<ExerciseSummary[]> {
    return this.prisma.exercise.findMany({
      where: this.visibilityWhere(),
      select: {
        id: true,
        name: true,
        namePt: true,
        target: true,
        targetPt: true,
        bodyPart: true,
        equipment: true,
        equipmentPt: true,
        gifUrl: true,
        thumbnailUrl: true,
      },
    });
  }

  async findAlternatives(exerciseId: string): Promise<Exercise[]> {
    const rows = await this.prisma.exerciseAlternative.findMany({
      where: {
        baseExerciseId: exerciseId,
        alt: { archivedAt: null },
      },
      include: { alt: true },
      orderBy: { alt: { name: 'asc' } },
    });
    return rows.map((r) => r.alt);
  }

  async listEquipment(viewerTrainerId?: string | null): Promise<EquipamentoOpcao[]> {
    const rows = await this.prisma.exercise.findMany({
      where: {
        AND: [
          this.visibilityWhere(viewerTrainerId, false),
          { equipment: { not: null } },
        ],
      },
      distinct: ['equipment'],
      select: { equipment: true, equipmentPt: true },
      orderBy: { equipment: 'asc' },
    });
    return rows
      .filter((r): r is { equipment: string; equipmentPt: string | null } =>
        typeof r.equipment === 'string' && r.equipment.length > 0,
      )
      .map((r) => ({ valor: r.equipment, rotulo: r.equipmentPt ?? r.equipment }))
      // ordena pelo que o usuário LÊ, não pelo valor em inglês
      .sort((a, b) => a.rotulo.localeCompare(b.rotulo, 'pt-BR'));
  }
}
