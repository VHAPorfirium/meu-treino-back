import { WorkoutRescheduleRepository } from '../../../workout-reschedules/domain/workout-reschedule.repository';
import { WorkoutRepository } from '../../domain/workout.repository';
import { WorkoutSessionBuilder } from '../services/workout-session-builder.service';
import { GetTodayWorkoutUseCase } from './get-today-workout.use-case';

const TERCA = '2026-12-22';
const QUARTA = '2026-12-23';

describe('treino de hoje com remarcação', () => {
  const pernas = { id: 'pernas', dayOfWeek: 2 };
  const costas = { id: 'costas', dayOfWeek: 3 };
  const workoutRepository = {
    findAssignedById: jest.fn(async (_userId: string, id: string) =>
      id === 'pernas' ? pernas : null,
    ),
    findAssignedActiveByDay: jest.fn(
      async (_userId: string, dayOfWeek: number, ignoredWorkoutIds: string[]) =>
        [pernas, costas].find(
          (workout) => workout.dayOfWeek === dayOfWeek && !ignoredWorkoutIds.includes(workout.id),
        ) ?? null,
    ),
    findFirstAssignedActive: jest.fn().mockResolvedValue(costas),
  };
  const sessionBuilder = {
    build: jest.fn(async (_userId: string, workout: { id: string }, isFallback: boolean) => ({
      workoutId: workout.id,
      isFallback,
    })),
  };

  function treinoDeHoje(reschedules: object[]) {
    const rescheduleRepository = { listSince: jest.fn().mockResolvedValue(reschedules) };
    return new GetTodayWorkoutUseCase(
      workoutRepository as unknown as WorkoutRepository,
      sessionBuilder as unknown as WorkoutSessionBuilder,
      rescheduleRepository as unknown as WorkoutRescheduleRepository,
    ).execute('aluna-teste');
  }
  const remarcado = (workoutId: string, originalDayKey: string, scheduledDayKey: string) => ({
    workoutId,
    originalDayKey,
    scheduledDayKey,
  });

  beforeEach(() => jest.useFakeTimers({ now: new Date('2026-12-23T12:00:00Z') }));
  afterEach(() => jest.useRealTimers());

  it('sem remarcar, é o treino da rotina', async () => {
    await expect(treinoDeHoje([])).resolves.toEqual({ workoutId: 'costas', isFallback: false });
  });

  it('o remarcado para hoje vem antes do treino da rotina', async () => {
    await expect(treinoDeHoje([remarcado('pernas', TERCA, QUARTA)])).resolves.toEqual({
      workoutId: 'pernas',
      isFallback: false,
    });
  });

  it('o remarcado de hoje para outro dia deixa de ser o treino de hoje', async () => {
    await expect(treinoDeHoje([remarcado('costas', QUARTA, '2026-12-24')])).resolves.toMatchObject({
      isFallback: true,
    });
  });

  it('remarcado que o personal tirou do aluno não aparece', async () => {
    await expect(treinoDeHoje([remarcado('removido', TERCA, QUARTA)])).resolves.toEqual({
      workoutId: 'costas',
      isFallback: false,
    });
  });
});
