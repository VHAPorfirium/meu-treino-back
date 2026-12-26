import { ExerciseMode, ExerciseStatus, Prisma, WorkoutLog } from '@prisma/client';
import { ExercisePerformanceRecord } from './exercise-stats-calculator';
import { TraineeActivity } from './attention-rules';
import { OpenSession } from './forgotten-session-policy';

export const WORKOUT_LOG_REPOSITORY = Symbol('WORKOUT_LOG_REPOSITORY');

export type WorkoutLogWithEntries = Prisma.WorkoutLogGetPayload<{
  include: { exerciseLogs: { include: { sets: true } } };
}>;

export interface SetLogInput {
  setNumber: number;
  weight?: number | null;
  reps?: number | null;
  /** E10 — duração da série/bloco em segundos (cardio, prancha, alongamento). */
  durationSeconds?: number | null;
}

export interface UpsertExerciseLogData {
  status: ExerciseStatus;
  actualExerciseId?: string | null;
  loadUsed?: number | null;
  setsCompleted?: number | null;
  note?: string | null;
  /** E10 — agregado: soma dos `durationSeconds` das séries. */
  totalSeconds?: number | null;
  /** E4 — quando presente, SUBSTITUI todas as séries do registro (replace). */
  sets?: SetLogInput[];
}

/** Como o aluno fez um exercício da última vez (antes de hoje). */
export interface LastPerformanceRecord {
  exerciseId: string;
  performedAt: Date;
  loadUsed: number | null;
  totalSeconds: number | null;
  sets: { setNumber: number; weight: number | null; reps: number | null; durationSeconds: number | null }[];
}

export interface PrescribedWorkoutExercise {
  workoutExerciseId: string;
  exerciseId: string;
  mode: ExerciseMode;
  reps: string | null;
}

/** De onde vem a sessão que está sendo aberta. */
export interface SessionOrigin {
  programAssignmentId?: string | null;
  /** Dia da rotina, quando o aluno remarcou o treino para hoje. */
  rescheduledFromDayKey?: string | null;
}

export interface WorkoutLogRepository {
  /**
   * E9 — a sessão de um DIA LOCAL, esteja ela aberta ou concluída.
   *
   * Substituiu o antigo `findOpenSession`, que filtrava por `completed: false`:
   * era isso que fazia o treino concluído "sumir" e reaparecer como disponível.
   */
  findSessionOfDay(
    userId: string,
    workoutId: string,
    dayKey: string,
  ): Promise<WorkoutLogWithEntries | null>;

  open(
    userId: string,
    workoutId: string,
    dayKey: string,
    origin?: SessionOrigin,
  ): Promise<WorkoutLogWithEntries>;

  findById(id: string): Promise<WorkoutLog | null>;

  upsertExerciseLog(
    workoutLogId: string,
    workoutExerciseId: string,
    data: UpsertExerciseLogData,
  ): Promise<void>;

  complete(id: string): Promise<WorkoutLog>;

  /** Sessões ainda não finalizadas, de todos os alunos, da mais antiga para a mais nova. */
  listOpenSessions(): Promise<OpenSession[]>;

  /**
   * Apaga a sessão somente se ela continuar aberta e sem nenhum exercício marcado.
   * Retorna `false` quando o aluno marcou ou finalizou nesse meio-tempo.
   */
  discardUnmarkedSession(id: string): Promise<boolean>;

  history(opts?: { limit?: number; offset?: number; userIds?: string[] }): Promise<any[]>;

  countHistory(userIds?: string[]): Promise<number>;

  historyByUser(
    userId: string,
    opts?: { limit?: number; offset?: number },
  ): Promise<any[]>;

  countHistoryByUser(userId: string): Promise<number>;

  /** Exercícios prescritos de um treino (para "última vez" e sugestão de carga). */
  listPrescribedExercises(workoutId: string): Promise<PrescribedWorkoutExercise[]>;

  /** Registro mais recente de cada exercício feito pelo aluno antes de `beforeDayKey`. */
  findLastPerformances(
    userId: string,
    exerciseIds: string[],
    beforeDayKey: string,
  ): Promise<LastPerformanceRecord[]>;

  /** Todas as vezes que o aluno fez o exercício (feito ou como substituto), em ordem cronológica. */
  listExercisePerformances(userId: string, exerciseId: string): Promise<ExercisePerformanceRecord[]>;

  /** Treino direcionado ao usuário (autorização de sessão e vínculo ao programa ativo). */
  findAssignedWorkout(
    userId: string,
    workoutId: string,
  ): Promise<{
    id: string;
    active: boolean;
    programId?: string | null;
    exerciseCount?: number;
  } | null>;

  /** Retorna o ID da participação ACTIVE do aluno no programa do treino (quando houver). */
  findActiveProgramAssignmentId?(
    userId: string,
    programId: string,
  ): Promise<string | null>;

  /** Confirma se o exercício prescrito pertence ao treino da sessão. */
  workoutExerciseBelongsToWorkout(
    workoutId: string,
    workoutExerciseId: string,
  ): Promise<boolean>;

  /** Retorna metadados de prescrição (modo e séries) de um exercício do treino. */
  findWorkoutExercise?(
    workoutId: string,
    workoutExerciseId: string,
  ): Promise<{ id: string; mode: ExerciseMode; sets: number } | null>;

  /** Retorna prescrição + registros da sessão para calcular o resumo real na finalização. */
  findSessionProgressContext?(logId: string): Promise<{
    prescribed: { id: string; mode: ExerciseMode; sets: number }[];
    exerciseLogs: {
      workoutExerciseId: string;
      status: ExerciseStatus;
      setsCompleted: number | null;
      sets: { setNumber: number }[];
    }[];
  } | null>;

  /** Confirma se o exercício substituto existe no catálogo. */
  exerciseExists(exerciseId: string): Promise<boolean>;

  /** Último treino concluído e exercício mais pulado de cada aluno (TRAINEE) da carteira. */
  listTraineeActivities(skippedSince: Date, userIds?: string[]): Promise<TraineeActivity[]>;
}
