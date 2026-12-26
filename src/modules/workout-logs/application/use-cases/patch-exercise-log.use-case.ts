import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ExerciseStatus } from '@prisma/client';
import {
  WORKOUT_LOG_REPOSITORY,
  WorkoutLogRepository,
} from '../../domain/workout-log.repository';
import { PatchExerciseLogDto } from '../dto/patch-exercise-log.dto';
import { CacheService } from '../../../../shared/cache/cache.service';
import { resolveExerciseLogStatus } from '../../domain/exercise-progress-policy';
import { invalidarProgresso } from './invalida-progresso';

@Injectable()
export class PatchExerciseLogUseCase {
  constructor(
    @Inject(WORKOUT_LOG_REPOSITORY)
    private readonly repo: WorkoutLogRepository,
    private readonly cache: CacheService,
  ) {}

  async execute(
    userId: string,
    logId: string,
    workoutExerciseId: string,
    dto: PatchExerciseLogDto,
  ) {
    const log = await this.repo.findById(logId);
    if (!log) throw new NotFoundException('Sessão não encontrada');
    if (log.userId !== userId)
      throw new ForbiddenException('Sessão de outro usuário');
    // Sessão finalizada continua aceitando PATCH: o replay da fila offline (E5)
    // pode chegar depois do `complete` e precisa ser inofensivo (idempotente).

    const prescribed = this.repo.findWorkoutExercise
      ? await this.repo.findWorkoutExercise(log.workoutId, workoutExerciseId)
      : null;
    if (!prescribed) {
      const belongsToWorkout = await this.repo.workoutExerciseBelongsToWorkout(
        log.workoutId,
        workoutExerciseId,
      );
      if (!belongsToWorkout) {
        throw new NotFoundException('Exercício não encontrado neste treino');
      }
    }

    if (dto.status === ExerciseStatus.REPLACED) {
      if (!dto.actualExerciseId) {
        throw new BadRequestException(
          'actualExerciseId é obrigatório quando status = REPLACED',
        );
      }
      const substituteExists = await this.repo.exerciseExists(dto.actualExerciseId);
      if (!substituteExists) {
        throw new BadRequestException('Exercício substituto não encontrado');
      }
    }

    // E4: se vieram séries, os agregados (compat c/ dashboard) são DERIVADOS delas.
    let loadUsed = dto.loadUsed ?? null;
    let setsCompleted = dto.setsCompleted ?? null;
    let totalSeconds = dto.totalSeconds ?? null;
    if (dto.sets) {
      const numbers = dto.sets.map((s) => s.setNumber);
      if (new Set(numbers).size !== numbers.length) {
        throw new BadRequestException('setNumber repetido em `sets`');
      }
      const weights = dto.sets
        .map((s) => s.weight)
        .filter((w): w is number => typeof w === 'number');
      loadUsed = weights.length ? Math.max(...weights) : null;
      setsCompleted = dto.sets.length;

      // E10 — tempo total é a SOMA das durações (diferente da carga, que é o máximo:
      // 3 blocos de 10 min são 30 min de cardio, mas 3 séries de 20 kg são 20 kg).
      const duracoes = dto.sets
        .map((s) => s.durationSeconds)
        .filter((d): d is number => typeof d === 'number');
      totalSeconds = duracoes.length
        ? duracoes.reduce((a, b) => a + b, 0)
        : null;
    }

    const effectiveStatus = prescribed
      ? resolveExerciseLogStatus({
          requestedStatus: dto.status,
          mode: prescribed.mode,
          prescribedSets: prescribed.sets,
          loggedSetsCount: setsCompleted,
        })
      : dto.status;

    await this.repo.upsertExerciseLog(logId, workoutExerciseId, {
      status: effectiveStatus,
      actualExerciseId:
        effectiveStatus === ExerciseStatus.REPLACED ? dto.actualExerciseId : null,
      loadUsed,
      setsCompleted,
      totalSeconds,
      note: dto.note ?? null,
      sets: dto.sets?.map((s) => ({
        setNumber: s.setNumber,
        weight: s.weight ?? null,
        reps: s.reps ?? null,
        durationSeconds: s.durationSeconds ?? null,
      })),
    });

    await invalidarProgresso(this.cache, log.userId);
    return {
      ok: true,
      status: effectiveStatus,
      setsCompleted,
      setsPrescribed: prescribed?.sets ?? null,
    };
  }
}
