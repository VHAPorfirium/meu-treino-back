import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  WORKOUT_LOG_REPOSITORY,
  WorkoutLogRepository,
} from '../../domain/workout-log.repository';
import { CacheService } from '../../../../shared/cache/cache.service';
import { diaLocal } from '../../../../shared/time/dia-local';
import { RescheduledSessionService } from '../../../workout-reschedules/application/services/rescheduled-session.service';
import { invalidarProgresso } from './invalida-progresso';

@Injectable()
export class OpenSessionUseCase {
  constructor(
    @Inject(WORKOUT_LOG_REPOSITORY)
    private readonly repo: WorkoutLogRepository,
    private readonly cache: CacheService,
    private readonly rescheduledSession: RescheduledSessionService,
  ) {}

  /**
   * E9 — uma sessão por treino por dia local.
   *
   * - treino não existe ou não está direcionado ao usuário → **404**;
   * - já existe e está **aberta** → devolve ela (idempotente, como antes);
   * - já existe e está **concluída** → **409**, não cria outra;
   * - treino inativo → **400**;
   * - não existe → cria.
   */
  async execute(userId: string, workoutId: string) {
    const assigned = await this.repo.findAssignedWorkout(userId, workoutId);
    if (!assigned) {
      throw new NotFoundException('Treino não encontrado na sua lista');
    }

    const dayKey = diaLocal();

    const existente = await this.repo.findSessionOfDay(userId, workoutId, dayKey);
    if (existente) {
      if (existente.completed) {
        throw new ConflictException(
          'Este treino já foi concluído hoje. Ele volta a ficar disponível no próximo dia programado.',
        );
      }
      return existente;
    }

    if (!assigned.active) {
      throw new BadRequestException('Este treino está inativo');
    }

    if (typeof assigned.exerciseCount === 'number' && assigned.exerciseCount === 0) {
      throw new BadRequestException(
        'Este treino não tem exercícios. Adicione pelo menos um exercício antes de começar.',
      );
    }

    const programAssignmentId =
      assigned.programId && this.repo.findActiveProgramAssignmentId
        ? await this.repo.findActiveProgramAssignmentId(userId, assigned.programId)
        : null;

    const rescheduledFromDayKey = await this.rescheduledSession.findOriginalDayKey(
      userId,
      workoutId,
      dayKey,
    );

    try {
      const opened = await this.repo.open(userId, workoutId, dayKey, {
        programAssignmentId,
        rescheduledFromDayKey,
      });
      await this.rescheduledSession.cancelWhenDoneOnOriginalDay(userId, workoutId, dayKey);
      await invalidarProgresso(this.cache, userId);
      return opened;
    } catch (err) {
      // Corrida concorrente de dois POST /workout-logs simultâneos no mesmo dia
      if ((err as { code?: string })?.code === 'P2002') {
        const concurrent = await this.repo.findSessionOfDay(userId, workoutId, dayKey);
        if (concurrent) {
          if (concurrent.completed) {
            throw new ConflictException(
              'Este treino já foi concluído hoje. Ele volta a ficar disponível no próximo dia programado.',
            );
          }
          return concurrent;
        }
      }
      throw err;
    }
  }
}
