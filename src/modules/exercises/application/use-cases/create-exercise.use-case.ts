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
import { ExerciseMediaService } from '../exercise-media.service';
import { describeOwnExercise } from '../own-exercise-fields';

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
    private readonly media: ExerciseMediaService,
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

    const createdById = actor.role === Role.PERSONAL ? actor.userId : null;
    const externalId = `custom_${randomBytes(10).toString('hex')}`;

    const created = await this.repo.create({
      externalId,
      ...describeOwnExercise(dto, muscleGroup),
      ...(await this.media.describeMedia(actor.userId, dto)),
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
