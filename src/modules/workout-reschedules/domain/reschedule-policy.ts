import { diaDaSemanaDaChave, somarDias } from '../../../shared/time/dia-local';

/**
 * Um treino semanal se repete a cada 7 dias. Com até 6 dias de distância, a ocorrência
 * remarcada nunca cai em cima da seguinte nem da anterior.
 */
export const RESCHEDULE_WINDOW_IN_DAYS = 6;
/** Duas semanas cobrem a próxima vez mesmo quando a ocorrência desta semana mudou de dia. */
const NEXT_DAY_SEARCH_LIMIT = 14;

export interface RoutineWorkout {
  id: string;
  name: string;
  /** 0 = domingo; `null` = sem dia fixo, não há o que remarcar. */
  dayOfWeek: number | null;
}

export interface AssignedRoutineWorkout extends RoutineWorkout {
  /** Dia em que o aluno recebeu o treino: antes disso não existia ocorrência. */
  assignedDayKey: string;
}

/** Só esta ocorrência muda de dia; a rotina do treino continua igual. */
export interface Reschedule {
  id: string;
  workoutId: string;
  originalDayKey: string;
  scheduledDayKey: string;
}

export interface TargetDay {
  dayKey: string;
  /** Outros treinos do aluno que já caem neste dia. */
  otherWorkoutNames: string[];
}

export interface WorkoutOccurrence {
  originalDayKey: string;
  /** Onde ela está agora: o próprio dia original quando não foi remarcada. */
  scheduledDayKey: string;
  rescheduleId: string | null;
  isStarted: boolean;
  targetDays: TargetDay[];
}

/** O treino é deste dia? Vale a remarcação; sem ela, vale a rotina. */
export function isScheduledOn(
  workout: Pick<RoutineWorkout, 'id' | 'dayOfWeek'>,
  dayKey: string,
  reschedules: Reschedule[],
): boolean {
  const ownReschedules = reschedules.filter(({ workoutId }) => workoutId === workout.id);
  if (ownReschedules.some(({ scheduledDayKey }) => scheduledDayKey === dayKey)) return true;
  return (
    workout.dayOfWeek === diaDaSemanaDaChave(dayKey) &&
    !ownReschedules.some(({ originalDayKey }) => originalDayKey === dayKey)
  );
}

/** Próximo dia do treino depois de `afterDayKey`. Sem dia fixo, libera no dia seguinte. */
export function findNextScheduledDay(
  workout: Pick<RoutineWorkout, 'id' | 'dayOfWeek'>,
  afterDayKey: string,
  reschedules: Reschedule[],
): string {
  const nextDayKey = somarDias(afterDayKey, 1);
  if (workout.dayOfWeek === null) return nextDayKey;
  return (
    listDays(nextDayKey, NEXT_DAY_SEARCH_LIMIT).find((dayKey) =>
      isScheduledOn(workout, dayKey, reschedules),
    ) ?? nextDayKey
  );
}

/** Começou no dia marcado ou depois: esta ocorrência já foi usada. */
export function isOccurrenceStarted(
  scheduledDayKey: string,
  sessionDayKeys: string[],
  todayDayKey: string,
): boolean {
  return sessionDayKeys.some(
    (sessionDayKey) => sessionDayKey >= scheduledDayKey && sessionDayKey <= todayDayKey,
  );
}

/** Ocorrências próximas do treino e, para cada uma, os dias para onde ela pode ir. */
export function listOccurrences({
  workout,
  assignedWorkouts,
  reschedules,
  sessionDayKeys,
  todayDayKey,
}: {
  workout: AssignedRoutineWorkout;
  assignedWorkouts: RoutineWorkout[];
  reschedules: Reschedule[];
  /** Dias em que o aluno já abriu sessão deste treino. */
  sessionDayKeys: string[];
  todayDayKey: string;
}): WorkoutOccurrence[] {
  const ownReschedules = reschedules.filter(({ workoutId }) => workoutId === workout.id);
  const nearbyDays = listDays(
    somarDias(todayDayKey, -RESCHEDULE_WINDOW_IN_DAYS),
    RESCHEDULE_WINDOW_IN_DAYS * 2 + 1,
  );
  const originalDayKeys = new Set([
    ...nearbyDays.filter(
      (dayKey) =>
        workout.dayOfWeek === diaDaSemanaDaChave(dayKey) && dayKey >= workout.assignedDayKey,
    ),
    // se o personal mudou a rotina depois, a remarcação feita antes continua valendo
    ...ownReschedules.map(({ originalDayKey }) => originalDayKey),
  ]);

  return [...originalDayKeys].sort().map((originalDayKey) => {
    const currentReschedule = ownReschedules.find(
      (reschedule) => reschedule.originalDayKey === originalDayKey,
    );
    const scheduledDayKey = currentReschedule?.scheduledDayKey ?? originalDayKey;
    const otherReschedules = reschedules.filter(({ id }) => id !== currentReschedule?.id);

    const targetDays = listDays(todayDayKey, RESCHEDULE_WINDOW_IN_DAYS + 1)
      .filter(
        (dayKey) =>
          dayKey !== originalDayKey &&
          dayKey !== scheduledDayKey &&
          isWithinWindow(originalDayKey, dayKey) &&
          !sessionDayKeys.includes(dayKey) &&
          !isScheduledOn(workout, dayKey, otherReschedules),
      )
      .map((dayKey) => ({
        dayKey,
        otherWorkoutNames: assignedWorkouts
          .filter(({ id }) => id !== workout.id)
          .filter((otherWorkout) => isScheduledOn(otherWorkout, dayKey, reschedules))
          .map(({ name }) => name),
      }));

    return {
      originalDayKey,
      scheduledDayKey,
      rescheduleId: currentReschedule?.id ?? null,
      isStarted: isOccurrenceStarted(scheduledDayKey, sessionDayKeys, todayDayKey),
      targetDays,
    };
  });
}

function isWithinWindow(originalDayKey: string, dayKey: string): boolean {
  return (
    dayKey >= somarDias(originalDayKey, -RESCHEDULE_WINDOW_IN_DAYS) &&
    dayKey <= somarDias(originalDayKey, RESCHEDULE_WINDOW_IN_DAYS)
  );
}

function listDays(firstDayKey: string, dayCount: number): string[] {
  return Array.from({ length: dayCount }, (_, dayOffset) => somarDias(firstDayKey, dayOffset));
}
