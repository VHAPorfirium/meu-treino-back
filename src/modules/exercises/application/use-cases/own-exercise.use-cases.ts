import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Exercise } from '@prisma/client';
import { CacheService } from '../../../../shared/cache/cache.service';
import { EXERCISE_REPOSITORY, ExerciseRepository } from '../../domain/exercise.repository';
import {
  ExerciseWorkout,
  OWN_EXERCISE_REPOSITORY,
  OwnExerciseRepository,
} from '../../domain/own-exercise.repository';
import { CreateExerciseDto } from '../dto/create-exercise.dto';
import { ExerciseMediaService } from '../exercise-media.service';
import { describeOwnExercise } from '../own-exercise-fields';

async function requireOwnExercise(
  repo: OwnExerciseRepository,
  exerciseId: string,
  trainerId: string,
): Promise<Exercise> {
  const exercise = await repo.findOwn(exerciseId, trainerId);
  if (!exercise) throw new NotFoundException('Exercício não encontrado entre os que você criou');
  return exercise;
}

function forgetExercise(cache: CacheService, exerciseId: string, trainerId: string) {
  return Promise.all([
    cache.invalidarGlobal(`ex:one:v1:${exerciseId}`),
    cache.invalidarUsuario(trainerId),
  ]);
}

/** Troca todos os dados do exercício próprio; a mídia só muda quando vem no pedido. */
@Injectable()
export class UpdateOwnExerciseUseCase {
  constructor(
    @Inject(EXERCISE_REPOSITORY)
    private readonly exercises: ExerciseRepository,
    @Inject(OWN_EXERCISE_REPOSITORY)
    private readonly ownExercises: OwnExerciseRepository,
    private readonly media: ExerciseMediaService,
    private readonly cache: CacheService,
  ) {}

  async execute(exerciseId: string, dto: CreateExerciseDto, trainerId: string): Promise<Exercise> {
    const currentExercise = await requireOwnExercise(this.ownExercises, exerciseId, trainerId);
    const muscleGroup = await this.exercises.findMuscleGroupById(dto.muscleGroupId);
    if (!muscleGroup) throw new BadRequestException('Grupo muscular não encontrado');

    const updatedExercise = await this.ownExercises.update(exerciseId, {
      ...describeOwnExercise(dto, muscleGroup),
      ...(await this.media.describeMedia(trainerId, dto)),
    });
    await forgetExercise(this.cache, exerciseId, trainerId);
    await this.media.removeUnused(currentExercise, updatedExercise);
    return updatedExercise;
  }
}

/** Em quais treinos do personal o exercício está: é o que precisa ser trocado antes de excluir. */
@Injectable()
export class ListOwnExerciseWorkoutsUseCase {
  constructor(
    @Inject(OWN_EXERCISE_REPOSITORY)
    private readonly ownExercises: OwnExerciseRepository,
  ) {}

  async execute(exerciseId: string, trainerId: string): Promise<ExerciseWorkout[]> {
    await requireOwnExercise(this.ownExercises, exerciseId, trainerId);
    return this.ownExercises.listWorkoutsUsing(exerciseId, trainerId);
  }
}

@Injectable()
export class DeleteOwnExerciseUseCase {
  constructor(
    @Inject(OWN_EXERCISE_REPOSITORY)
    private readonly ownExercises: OwnExerciseRepository,
    private readonly media: ExerciseMediaService,
    private readonly cache: CacheService,
  ) {}

  async execute(exerciseId: string, trainerId: string): Promise<{ ok: true }> {
    const exercise = await requireOwnExercise(this.ownExercises, exerciseId, trainerId);

    const workouts = await this.ownExercises.listWorkoutsUsing(exerciseId, trainerId);
    if (workouts.length > 0) {
      const workoutNames = workouts.map((workout) => `“${workout.name}”`).join(', ');
      throw new ConflictException(
        `Este exercício está em uso: ${workoutNames}. Troque por outro antes de excluir.`,
      );
    }

    // quem já treinou com ele não pode perder o histórico
    if (await this.ownExercises.isStillReferenced(exerciseId)) {
      await this.ownExercises.archive(exerciseId);
    } else {
      await this.ownExercises.delete(exerciseId);
      await this.media.removeUnused(exercise);
    }
    await forgetExercise(this.cache, exerciseId, trainerId);
    return { ok: true };
  }
}
