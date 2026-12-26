import { ExerciseStatus } from '@prisma/client';
import { diaLocal } from '../../../shared/time/dia-local';

export const MAXIMUM_OPEN_SESSION_HOURS = 6;
const MILLISECONDS_PER_HOUR = 60 * 60 * 1000;

export interface OpenSessionExerciseLog {
  status: ExerciseStatus;
  setsCompleted: number | null;
}

export interface OpenSession {
  id: string;
  userId: string;
  workoutId: string;
  /** Instante em que o aluno abriu a sessão. */
  date: Date;
  /** 'YYYY-MM-DD' no fuso do app. */
  dayKey: string;
  exerciseLogs: OpenSessionExerciseLog[];
}

/** Esquecida = aberta em um dia anterior ou há mais de 6 horas. */
export function isForgottenSession(
  session: Pick<OpenSession, 'date' | 'dayKey'>,
  now: Date,
): boolean {
  const openHours = (now.getTime() - session.date.getTime()) / MILLISECONDS_PER_HOUR;
  return session.dayKey < diaLocal(now) || openHours > MAXIMUM_OPEN_SESSION_HOURS;
}

/**
 * Feito, trocado e pulado são escolhas do aluno, então contam como marcação.
 * IN_PROGRESS só conta com série registrada: ao desmarcar tudo, o registro
 * continua existindo com zero séries.
 */
export function hasMarkedExercise(exerciseLogs: OpenSessionExerciseLog[]): boolean {
  return exerciseLogs.some(
    (exerciseLog) =>
      exerciseLog.status !== ExerciseStatus.IN_PROGRESS || (exerciseLog.setsCompleted ?? 0) > 0,
  );
}
