import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { diaLocal } from '../../../../shared/time/dia-local';
import { isOccurrenceStarted } from '../../domain/reschedule-policy';
import {
  WORKOUT_RESCHEDULE_REPOSITORY,
  WorkoutRescheduleRepository,
} from '../../domain/workout-reschedule.repository';
import { ALREADY_STARTED_MESSAGE } from './reschedule-workout.use-case';

/** Devolve o treino ao dia da rotina. */
@Injectable()
export class UndoRescheduleUseCase {
  constructor(
    @Inject(WORKOUT_RESCHEDULE_REPOSITORY)
    private readonly rescheduleRepository: WorkoutRescheduleRepository,
  ) {}

  async execute(userId: string, rescheduleId: string): Promise<{ ok: true }> {
    const reschedule = await this.rescheduleRepository.findOwned(userId, rescheduleId);
    if (!reschedule) throw new NotFoundException('Remarcação não encontrada');

    const { workoutId, scheduledDayKey } = reschedule;
    const sessionDayKeys = await this.rescheduleRepository.listSessionDayKeys(
      userId,
      workoutId,
      scheduledDayKey,
    );
    if (isOccurrenceStarted(scheduledDayKey, sessionDayKeys, diaLocal())) {
      throw new ConflictException(ALREADY_STARTED_MESSAGE);
    }

    await this.rescheduleRepository.delete(rescheduleId);
    return { ok: true };
  }
}
