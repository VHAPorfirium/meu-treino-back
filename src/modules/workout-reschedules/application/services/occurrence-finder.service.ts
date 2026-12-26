import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { diaLocal, somarDias } from '../../../../shared/time/dia-local';
import {
  listOccurrences,
  RESCHEDULE_WINDOW_IN_DAYS,
  WorkoutOccurrence,
} from '../../domain/reschedule-policy';
import {
  WORKOUT_RESCHEDULE_REPOSITORY,
  WorkoutRescheduleRepository,
} from '../../domain/workout-reschedule.repository';

/** Primeiro dia que ainda interessa: o que veio antes não pode mais ser remarcado. */
export function firstRelevantDayKey(todayDayKey: string = diaLocal()): string {
  return somarDias(todayDayKey, -RESCHEDULE_WINDOW_IN_DAYS);
}

/** Junta os dados do banco com as regras puras de remarcação. */
@Injectable()
export class OccurrenceFinder {
  constructor(
    @Inject(WORKOUT_RESCHEDULE_REPOSITORY)
    private readonly rescheduleRepository: WorkoutRescheduleRepository,
  ) {}

  async listForWorkout(userId: string, workoutId: string): Promise<WorkoutOccurrence[]> {
    const todayDayKey = diaLocal();
    const sinceDayKey = firstRelevantDayKey(todayDayKey);
    const [assignedWorkouts, reschedules, sessionDayKeys] = await Promise.all([
      this.rescheduleRepository.listAssignedWorkouts(userId),
      this.rescheduleRepository.listSince(userId, sinceDayKey),
      this.rescheduleRepository.listSessionDayKeys(userId, workoutId, sinceDayKey),
    ]);

    const workout = assignedWorkouts.find(({ id }) => id === workoutId);
    if (!workout) throw new NotFoundException('Treino não encontrado na sua lista');
    return listOccurrences({ workout, assignedWorkouts, reschedules, sessionDayKeys, todayDayKey });
  }
}
