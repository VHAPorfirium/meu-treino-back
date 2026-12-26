import { Inject, Injectable } from '@nestjs/common';
import { TrainerAccessService } from '../../../links/application/trainer-access.service';
import { Reschedule } from '../../domain/reschedule-policy';
import {
  WORKOUT_RESCHEDULE_REPOSITORY,
  WorkoutRescheduleRepository,
} from '../../domain/workout-reschedule.repository';
import { firstRelevantDayKey } from '../services/occurrence-finder.service';

/** Remarcações recentes e futuras: do próprio aluno ou, para o personal, de um aluno dele. */
@Injectable()
export class ListReschedulesUseCase {
  constructor(
    @Inject(WORKOUT_RESCHEDULE_REPOSITORY)
    private readonly rescheduleRepository: WorkoutRescheduleRepository,
    private readonly trainerAccess: TrainerAccessService,
  ) {}

  listOwn(userId: string): Promise<Reschedule[]> {
    return this.rescheduleRepository.listSince(userId, firstRelevantDayKey());
  }

  async listOfTrainee(trainerId: string, traineeId: string): Promise<Reschedule[]> {
    await this.trainerAccess.assertActiveLink(trainerId, traineeId);
    return this.listOwn(traineeId);
  }
}
