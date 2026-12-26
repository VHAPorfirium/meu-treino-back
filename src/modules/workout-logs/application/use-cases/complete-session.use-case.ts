import {
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  WORKOUT_LOG_REPOSITORY,
  WorkoutLogRepository,
} from '../../domain/workout-log.repository';
import { CacheService } from '../../../../shared/cache/cache.service';
import { invalidarProgresso } from './invalida-progresso';
import {
  CompleteProgramIfFinishedUseCase,
  ProgramCompletionResult,
} from '../../../programs/application/use-cases/complete-program-if-finished.use-case';
import {
  SessionCompletionSummary,
  summarizeSessionProgress,
} from '../../domain/exercise-progress-policy';

@Injectable()
export class CompleteSessionUseCase {
  private readonly logger = new Logger(CompleteSessionUseCase.name);

  constructor(
    @Inject(WORKOUT_LOG_REPOSITORY)
    private readonly repo: WorkoutLogRepository,
    private readonly cache: CacheService,
    private readonly completeProgramIfFinished: CompleteProgramIfFinishedUseCase,
  ) {}

  async execute(userId: string, logId: string) {
    const log = await this.repo.findById(logId);
    if (!log) throw new NotFoundException('Sessão não encontrada');
    if (log.userId !== userId)
      throw new ForbiddenException('Sessão de outro usuário');

    const progressContext = this.repo.findSessionProgressContext
      ? await this.repo.findSessionProgressContext(logId)
      : null;
    const summary: SessionCompletionSummary | null = progressContext
      ? summarizeSessionProgress(
          progressContext.prescribed,
          progressContext.exerciseLogs,
        )
      : null;

    const feito = await this.repo.complete(logId);
    await invalidarProgresso(this.cache, userId);

    const hasRealCompletion =
      !summary || summary.doneExercises + summary.replacedExercises > 0;
    const programCompletion = hasRealCompletion
      ? await this.checkProgramCompletion(
          userId,
          log.workoutId,
          log.programAssignmentId ?? null,
          log.dayKey,
        )
      : null;
    return { ...feito, summary, programCompletion };
  }

  /**
   * Se este treino fechou o último dia de um desafio/mesociclo, a jornada é
   * encerrada aqui. Nunca derruba a finalização: a sessão já foi gravada.
   */
  private async checkProgramCompletion(
    userId: string,
    workoutId: string,
    programAssignmentId: string | null,
    sessionDayKey: string,
  ): Promise<ProgramCompletionResult | null> {
    try {
      return await this.completeProgramIfFinished.execute(
        userId,
        workoutId,
        programAssignmentId,
        sessionDayKey,
      );
    } catch (err) {
      const e = err as { message?: string; stack?: string };
      this.logger.error(
        `Falha ao avaliar conclusão de programa (userId=${userId}, workoutId=${workoutId}): ${e?.message ?? String(err)}`,
        e?.stack,
      );
      return null;
    }
  }
}
