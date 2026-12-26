import { BadRequestException, ConflictException, Inject, Injectable } from '@nestjs/common';
import { Reschedule } from '../../domain/reschedule-policy';
import {
  WORKOUT_RESCHEDULE_REPOSITORY,
  WorkoutRescheduleRepository,
} from '../../domain/workout-reschedule.repository';
import { RescheduleWorkoutDto } from '../dto/reschedule-workout.dto';
import { OccurrenceFinder } from '../services/occurrence-finder.service';

const UNIQUE_VIOLATION_CODE = 'P2002';
export const ALREADY_STARTED_MESSAGE =
  'Você já começou este treino, então ele não pode mais ser remarcado.';

/** Move uma ocorrência do treino para outro dia. Remarcar de novo só troca o dia. */
@Injectable()
export class RescheduleWorkoutUseCase {
  constructor(
    @Inject(WORKOUT_RESCHEDULE_REPOSITORY)
    private readonly rescheduleRepository: WorkoutRescheduleRepository,
    private readonly occurrenceFinder: OccurrenceFinder,
  ) {}

  async execute(userId: string, request: RescheduleWorkoutDto): Promise<Reschedule> {
    const { workoutId, originalDayKey, scheduledDayKey } = request;
    const occurrences = await this.occurrenceFinder.listForWorkout(userId, workoutId);
    const occurrence = occurrences.find(
      (candidate) => candidate.originalDayKey === originalDayKey,
    );

    if (!occurrence) {
      throw new BadRequestException('Este treino não está marcado para esse dia.');
    }
    if (occurrence.isStarted) throw new ConflictException(ALREADY_STARTED_MESSAGE);
    if (!occurrence.targetDays.some(({ dayKey }) => dayKey === scheduledDayKey)) {
      throw new BadRequestException('Não dá para remarcar para esse dia. Escolha outro da lista.');
    }

    try {
      return await this.rescheduleRepository.save(userId, {
        workoutId,
        originalDayKey,
        scheduledDayKey,
      });
    } catch (error) {
      // dois toques ao mesmo tempo, em aparelhos diferentes
      if ((error as { code?: string })?.code === UNIQUE_VIOLATION_CODE) {
        throw new ConflictException('Este treino já está marcado para esse dia.');
      }
      throw error;
    }
  }
}
