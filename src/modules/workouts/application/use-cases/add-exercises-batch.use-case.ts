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
import { AddExercisesBatchDto } from '../dto/add-exercises-batch.dto';
import { normalizaPrescricao } from '../prescricao';
import { assertWorkoutOwnership } from '../workout-ownership';

/**
 * Adiciona N exercícios de uma vez (E7 — montador em lote).
 */
@Injectable()
export class AddExercisesBatchUseCase {
  constructor(
    @Inject(WORKOUT_REPOSITORY)
    private readonly repo: WorkoutRepository,
    @Optional()
    @Inject(EXERCISE_REPOSITORY)
    private readonly exercises?: ExerciseRepository,
  ) {}

  async execute(workoutId: string, dto: AddExercisesBatchDto, trainerId?: string) {
    const workout = await this.repo.findById(workoutId);
    if (!workout) throw new NotFoundException('Treino não encontrado');
    assertWorkoutOwnership(workout, trainerId);

    const vistos = new Set<string>();
    const items = dto.items.filter((it) => {
      if (vistos.has(it.exerciseId)) return false;
      vistos.add(it.exerciseId);
      return true;
    });

    if (trainerId && this.exercises && items.length > 0) {
      const requestedIds = items.map((it) => it.exerciseId);
      const found = await this.exercises.findManyByIds(requestedIds);
      if (found.length !== requestedIds.length) {
        throw new NotFoundException('Um ou mais exercícios não foram encontrados');
      }
      if (found.some((ex) => ex.createdById && ex.createdById !== trainerId)) {
        throw new ForbiddenException(
          'Você não pode adicionar um exercício próprio de outro personal',
        );
      }
    }

    return this.repo.addExercisesBatch(workoutId, items.map(normalizaPrescricao));
  }
}
