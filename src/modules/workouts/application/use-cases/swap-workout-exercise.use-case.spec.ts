import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { ExerciseRepository } from '../../../exercises/domain/exercise.repository';
import { WorkoutRepository } from '../../domain/workout.repository';
import { SwapWorkoutExerciseUseCase } from './swap-workout-exercise.use-case';

const workoutExercise = {
  id: 'item-1',
  workoutId: 'treino-1',
  exerciseId: 'proprio',
  order: 3,
  sets: 4,
};

function setup() {
  const workouts = {
    findById: jest.fn().mockResolvedValue({ id: 'treino-1', ownerTrainerId: 'rafael' }),
    findExerciseInWorkout: jest.fn(async (_workoutId: string, itemId: string) =>
      itemId === 'item-1' ? workoutExercise : null,
    ),
    swapExercise: jest.fn(async (item, exerciseId) => ({ ...item, exerciseId })),
  } as unknown as jest.Mocked<WorkoutRepository>;
  const catalog: Record<string, object> = {
    catalogo: { id: 'catalogo', createdById: null, archivedAt: null },
    arquivado: { id: 'arquivado', createdById: null, archivedAt: new Date() },
    'da-nina': { id: 'da-nina', createdById: 'nina', archivedAt: null },
  };
  const exercises = {
    findById: jest.fn(async (id: string) => catalog[id] ?? null),
  } as unknown as ExerciseRepository;
  return { workouts, swap: new SwapWorkoutExerciseUseCase(workouts, exercises) };
}

describe('trocar exercício dentro do treino', () => {
  it('troca só o exercício: prescrição e posição ficam', async () => {
    const { swap, workouts } = setup();
    const swapped = await swap.execute('treino-1', 'item-1', 'catalogo', 'rafael');
    expect(swapped).toEqual({ ...workoutExercise, exerciseId: 'catalogo' });
    expect(workouts.swapExercise).toHaveBeenCalledWith(workoutExercise, 'catalogo');
  });

  it('trocar por ele mesmo não faz nada', async () => {
    const { swap, workouts } = setup();
    await swap.execute('treino-1', 'item-1', 'proprio', 'rafael');
    expect(workouts.swapExercise).not.toHaveBeenCalled();
  });

  it('recusa exercício que não existe mais, arquivado ou de outro personal', async () => {
    const { swap } = setup();
    await expect(swap.execute('treino-1', 'item-1', 'sumiu', 'rafael')).rejects.toThrow(
      NotFoundException,
    );
    await expect(swap.execute('treino-1', 'item-1', 'arquivado', 'rafael')).rejects.toThrow(
      NotFoundException,
    );
    await expect(swap.execute('treino-1', 'item-1', 'da-nina', 'rafael')).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('recusa treino de outro personal e item de outro treino', async () => {
    const { swap } = setup();
    await expect(swap.execute('treino-1', 'item-1', 'catalogo', 'nina')).rejects.toThrow(
      ForbiddenException,
    );
    await expect(swap.execute('treino-1', 'item-9', 'catalogo', 'rafael')).rejects.toThrow(
      NotFoundException,
    );
  });
});
