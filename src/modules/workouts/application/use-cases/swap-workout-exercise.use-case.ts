import { ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { WorkoutExercise } from '@prisma/client';
import {
  EXERCISE_REPOSITORY,
  ExerciseRepository,
} from '../../../exercises/domain/exercise.repository';
import { WORKOUT_REPOSITORY, WorkoutRepository } from '../../domain/workout.repository';
import { assertWorkoutOwnership } from '../workout-ownership';

/** Troca o exercício de um item do treino: séries, reps, descanso, notas e posição ficam. */
@Injectable()
export class SwapWorkoutExerciseUseCase {
  constructor(
    @Inject(WORKOUT_REPOSITORY)
    private readonly workouts: WorkoutRepository,
    @Inject(EXERCISE_REPOSITORY)
    private readonly exercises: ExerciseRepository,
  ) {}

  async execute(
    workoutId: string,
    workoutExerciseId: string,
    newExerciseId: string,
    trainerId: string,
  ): Promise<WorkoutExercise> {
    const workout = await this.workouts.findById(workoutId);
    if (!workout) throw new NotFoundException('Treino não encontrado');
    assertWorkoutOwnership(workout, trainerId);

    const workoutExercise = await this.workouts.findExerciseInWorkout(workoutId, workoutExerciseId);
    if (!workoutExercise) throw new NotFoundException('Exercício não encontrado neste treino');
    if (workoutExercise.exerciseId === newExerciseId) return workoutExercise;

    const newExercise = await this.exercises.findById(newExerciseId);
    if (!newExercise || newExercise.archivedAt) {
      throw new NotFoundException('Exercício não encontrado');
    }
    if (newExercise.createdById && newExercise.createdById !== trainerId) {
      throw new ForbiddenException('Você não pode usar um exercício próprio de outro personal');
    }
    return this.workouts.swapExercise(workoutExercise, newExerciseId);
  }
}
