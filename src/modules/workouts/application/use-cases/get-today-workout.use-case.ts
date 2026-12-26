import { Inject, Injectable } from '@nestjs/common';
import {
  WORKOUT_REPOSITORY,
  WorkoutRepository,
} from '../../domain/workout.repository';
import { diaDaSemanaLocal, diaLocal } from '../../../../shared/time/dia-local';
import {
  WORKOUT_RESCHEDULE_REPOSITORY,
  WorkoutRescheduleRepository,
} from '../../../workout-reschedules/domain/workout-reschedule.repository';
import {
  EMPTY_SESSION_RESPONSE,
  WorkoutSessionBuilder,
} from '../services/workout-session-builder.service';

export type { StatusDoDia } from '../services/workout-session-builder.service';

/**
 * Treino "de hoje" do usuário logado (E1.1 — só treinos DIRECIONADOS a ele):
 *   1) o que o aluno remarcou para hoje          → isFallback: false
 *   2) ativo direcionado com dayOfWeek == hoje  → isFallback: false
 *      (menos o que ele remarcou de hoje para outro dia)
 *   3) senão, qualquer ativo direcionado         → isFallback: true  ("sugerido")
 *   4) senão, null                                → sem treino atribuído / descanso
 */
@Injectable()
export class GetTodayWorkoutUseCase {
  constructor(
    @Inject(WORKOUT_REPOSITORY)
    private readonly repo: WorkoutRepository,
    private readonly workoutSessionBuilder: WorkoutSessionBuilder,
    @Inject(WORKOUT_RESCHEDULE_REPOSITORY)
    private readonly rescheduleRepository: WorkoutRescheduleRepository,
  ) {}

  async execute(userId: string, dayOfWeekOverride?: number) {
    // `diaDaSemanaLocal()` e não `new Date().getDay()`: o servidor roda em UTC e
    // depois das 21h em Brasília já estaria no dia seguinte (E9).
    const dayOfWeek = dayOfWeekOverride ?? diaDaSemanaLocal();

    let isFallback = false;
    let workout = await this.findScheduledForToday(userId, dayOfWeek);
    if (!workout) {
      workout = await this.repo.findFirstAssignedActive(userId);
      isFallback = workout !== null;
    }

    if (!workout) return EMPTY_SESSION_RESPONSE;
    return this.workoutSessionBuilder.build(userId, workout, isFallback);
  }

  private async findScheduledForToday(userId: string, dayOfWeek: number) {
    const todayDayKey = diaLocal();
    const reschedules = await this.rescheduleRepository.listSince(userId, todayDayKey);

    for (const { workoutId, scheduledDayKey } of reschedules) {
      if (scheduledDayKey !== todayDayKey) continue;
      const rescheduledWorkout = await this.repo.findAssignedById(userId, workoutId);
      if (rescheduledWorkout) return rescheduledWorkout;
    }

    const movedAwayWorkoutIds = reschedules
      .filter(({ originalDayKey }) => originalDayKey === todayDayKey)
      .map(({ workoutId }) => workoutId);
    return this.repo.findAssignedActiveByDay(userId, dayOfWeek, movedAwayWorkoutIds);
  }
}
