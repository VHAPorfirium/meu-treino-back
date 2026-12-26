import {
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import {
  EXERCISE_REPOSITORY,
  ExerciseRepository,
} from '../../../exercises/domain/exercise.repository';
import {
  WORKOUT_REPOSITORY,
  WorkoutRepository,
} from '../../domain/workout.repository';
import { AddExerciseDto } from '../dto/add-exercise.dto';
import { normalizaPrescricao } from '../prescricao';
import { assertWorkoutOwnership } from '../workout-ownership';

@Injectable()
export class AddExerciseUseCase {
  constructor(
    @Inject(WORKOUT_REPOSITORY)
    private readonly repo: WorkoutRepository,
    @Optional()
    @Inject(EXERCISE_REPOSITORY)
    private readonly exercises?: ExerciseRepository,
  ) {}

  async execute(workoutId: string, dto: AddExerciseDto, trainerId?: string) {
    const workout = await this.repo.findById(workoutId);
    if (!workout) throw new NotFoundException('Treino não encontrado');
    assertWorkoutOwnership(workout, trainerId);

    if (trainerId && this.exercises) {
      const exercise = await this.exercises.findById(dto.exerciseId);
      if (!exercise) throw new NotFoundException('Exercício não encontrado');
      if (exercise.createdById && exercise.createdById !== trainerId) {
        throw new ForbiddenException(
          'Você não pode adicionar um exercício próprio de outro personal',
        );
      }
    }

    return this.repo.addExercise(workoutId, {
      ...normalizaPrescricao(dto),
      order: dto.order,
    });
  }
}
