import { AssignedRoutineWorkout, Reschedule } from './reschedule-policy';

export const WORKOUT_RESCHEDULE_REPOSITORY = Symbol('WORKOUT_RESCHEDULE_REPOSITORY');

export interface WorkoutRescheduleRepository {
  /** Treinos ativos direcionados ao aluno. */
  listAssignedWorkouts(userId: string): Promise<AssignedRoutineWorkout[]>;

  /** Remarcações que envolvem algum dia a partir de `sinceDayKey`. */
  listSince(userId: string, sinceDayKey: string): Promise<Reschedule[]>;

  /** Dias em que o aluno abriu sessão do treino, concluída ou não. */
  listSessionDayKeys(userId: string, workoutId: string, sinceDayKey: string): Promise<string[]>;

  findOwned(userId: string, rescheduleId: string): Promise<Reschedule | null>;

  findByScheduledDay(
    userId: string,
    workoutId: string,
    scheduledDayKey: string,
  ): Promise<Reschedule | null>;

  /** Cria a remarcação da ocorrência ou troca o dia da que já existe. */
  save(userId: string, reschedule: Omit<Reschedule, 'id'>): Promise<Reschedule>;

  delete(rescheduleId: string): Promise<void>;

  deleteByOriginalDay(userId: string, workoutId: string, originalDayKey: string): Promise<void>;
}
