import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
} from '@nestjs/common';
import { Exercise, Role } from '@prisma/client';
import { randomBytes } from 'node:crypto';
import { AuthUser } from '../../../../shared/auth/jwt-payload';
import { CacheService } from '../../../../shared/cache/cache.service';
import {
  EXERCISE_REPOSITORY,
  ExerciseRepository,
} from '../../domain/exercise.repository';
import { CreateExerciseDto } from '../dto/create-exercise.dto';

/**
 * Cria exercício próprio para um `PERSONAL` (isolado via `createdById = actor.userId`)
 * ou exercício global quando criado por `ADMIN` (`createdById = null`).
 */
@Injectable()
export class CreateExerciseUseCase {
  constructor(
    @Inject(EXERCISE_REPOSITORY)
    private readonly repo: ExerciseRepository,
    private readonly cache: CacheService,
  ) {}

  async execute(dto: CreateExerciseDto, actor: AuthUser): Promise<Exercise> {
    if (actor.role !== Role.PERSONAL && actor.role !== Role.ADMIN) {
      throw new ForbiddenException(
        'Apenas personais ou administradores podem criar exercícios',
      );
    }

    const muscleGroup = await this.repo.findMuscleGroupById(dto.muscleGroupId);
    if (!muscleGroup) {
      throw new BadRequestException('Grupo muscular não encontrado');
    }

    const name = dto.name.trim();
    const target = dto.target.trim();
    const equipment = dto.equipment?.trim() || null;
    const instructions = dto.instructions?.trim() || null;
    const createdById = actor.role === Role.PERSONAL ? actor.userId : null;
    const externalId = `custom_${randomBytes(10).toString('hex')}`;

    const created = await this.repo.create({
      externalId,
      name,
      namePt: name,
      target,
      targetPt: target,
      bodyPart: muscleGroup.name,
      equipment,
      equipmentPt: equipment,
      instructions,
      muscleGroupId: muscleGroup.id,
      createdById,
    });

    if (createdById) {
      await this.cache.invalidarUsuario(createdById);
    } else {
      await Promise.all([
        this.cache.invalidarGlobal('ex:'),
        this.cache.invalidarGlobal('mg:'),
      ]);
    }

    return created;
  }
}
