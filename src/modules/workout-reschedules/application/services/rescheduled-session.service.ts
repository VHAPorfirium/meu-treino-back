import { Inject, Injectable } from '@nestjs/common';
import {
  WORKOUT_RESCHEDULE_REPOSITORY,
  WorkoutRescheduleRepository,
} from '../../domain/workout-reschedule.repository';

/** O que a abertura de sessão precisa saber sobre remarcação. */
@Injectable()
export class RescheduledSessionService {
  constructor(
    @Inject(WORKOUT_RESCHEDULE_REPOSITORY)
    private readonly rescheduleRepository: WorkoutRescheduleRepository,
  ) {}

  /** Dia da rotina de onde veio o treino feito em `dayKey`, ou `null` se não foi remarcado. */
  async findOriginalDayKey(
    userId: string,
    workoutId: string,
    dayKey: string,
  ): Promise<string | null> {
    const reschedule = await this.rescheduleRepository.findByScheduledDay(
      userId,
      workoutId,
      dayKey,
    );
    return reschedule?.originalDayKey ?? null;
  }

  /** O aluno tinha adiado, mas treinou no dia original mesmo: a remarcação perde o sentido. */
  async cancelWhenDoneOnOriginalDay(
    userId: string,
    workoutId: string,
    dayKey: string,
  ): Promise<void> {
    await this.rescheduleRepository.deleteByOriginalDay(userId, workoutId, dayKey);
  }
}
