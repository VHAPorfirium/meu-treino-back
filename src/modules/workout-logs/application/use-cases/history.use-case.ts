import { Inject, Injectable, Optional } from '@nestjs/common';
import {
  TrainerAccessService,
  ensureTrainerAccess,
} from '../../../links/application/trainer-access.service';
import {
  WORKOUT_LOG_REPOSITORY,
  WorkoutLogRepository,
} from '../../domain/workout-log.repository';

@Injectable()
export class HistoryUseCase {
  constructor(
    @Inject(WORKOUT_LOG_REPOSITORY)
    private readonly repo: WorkoutLogRepository,
    @Optional() private readonly trainerAccess?: TrainerAccessService,
  ) {}

  async execute(
    opts?: { limit?: number; offset?: number; userId?: string },
    trainerId?: string,
  ): Promise<{
    items: any[];
    total: number;
  }> {
    const { userId, ...page } = opts ?? {};
    const userIds = await this.resolveVisibleUserIds(trainerId, userId);
    if (userIds?.length === 0) return { items: [], total: 0 };

    const [items, total] = await Promise.all([
      this.repo.history(userIds ? { ...page, userIds } : page),
      this.repo.countHistory(userIds),
    ]);
    return { items, total };
  }

  /** O personal só enxerga alunos com vínculo ativo, também quando pede um aluno só. */
  private async resolveVisibleUserIds(
    trainerId?: string,
    userId?: string,
  ): Promise<string[] | undefined> {
    if (!trainerId) return userId ? [userId] : undefined;
    ensureTrainerAccess(this.trainerAccess);
    if (!userId) return this.trainerAccess!.getActiveTraineeIds(trainerId);
    await this.trainerAccess!.assertActiveLink(trainerId, userId);
    return [userId];
  }
}
