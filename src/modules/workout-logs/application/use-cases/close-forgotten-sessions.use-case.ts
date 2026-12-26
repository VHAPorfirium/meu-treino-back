import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  WORKOUT_LOG_REPOSITORY,
  WorkoutLogRepository,
} from '../../domain/workout-log.repository';
import {
  hasMarkedExercise,
  isForgottenSession,
  OpenSession,
} from '../../domain/forgotten-session-policy';
import { CacheService } from '../../../../shared/cache/cache.service';
import { CompleteSessionUseCase } from './complete-session.use-case';
import { invalidarProgresso } from './invalida-progresso';

/**
 * Fecha as sessões que o aluno esqueceu abertas: com marcação, conclui pela
 * mesma regra do finalizar manual; sem marcação, descarta.
 *
 * Idempotente: só enxerga sessões abertas, e toda sessão tratada deixa de ser.
 */
@Injectable()
export class CloseForgottenSessionsUseCase {
  private readonly logger = new Logger(CloseForgottenSessionsUseCase.name);

  constructor(
    @Inject(WORKOUT_LOG_REPOSITORY)
    private readonly workoutLogRepository: WorkoutLogRepository,
    private readonly completeSession: CompleteSessionUseCase,
    private readonly cache: CacheService,
  ) {}

  async execute(now: Date = new Date()): Promise<void> {
    const openSessions = await this.workoutLogRepository.listOpenSessions();
    const forgottenSessions = openSessions.filter((session) => isForgottenSession(session, now));

    for (const forgottenSession of forgottenSessions) {
      await this.closeSession(forgottenSession);
    }
  }

  /** Uma sessão com problema não pode impedir o fechamento das outras. */
  private async closeSession(session: OpenSession): Promise<void> {
    try {
      if (hasMarkedExercise(session.exerciseLogs)) {
        await this.completeSession.execute(session.userId, session.id);
        this.logClosedSession(session, 'concluida');
        return;
      }

      const wasDiscarded = await this.workoutLogRepository.discardUnmarkedSession(session.id);
      if (!wasDiscarded) return;
      await invalidarProgresso(this.cache, session.userId);
      this.logClosedSession(session, 'descartada');
    } catch (error) {
      this.logger.error(
        `Falha ao fechar sessão esquecida (workoutLogId=${session.id})`,
        error instanceof Error ? error.stack : String(error),
      );
    }
  }

  private logClosedSession(session: OpenSession, result: 'concluida' | 'descartada'): void {
    this.logger.log(
      `Sessão fechada automaticamente (resultado=${result}, workoutLogId=${session.id}, ` +
        `userId=${session.userId}, workoutId=${session.workoutId}, dayKey=${session.dayKey}, ` +
        `abertaEm=${session.date.toISOString()})`,
    );
  }
}
