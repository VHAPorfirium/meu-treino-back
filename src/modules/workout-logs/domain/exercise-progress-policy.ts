import { ExerciseMode, ExerciseStatus } from '@prisma/client';

export interface ResolveExerciseStatusInput {
  requestedStatus: ExerciseStatus;
  mode: ExerciseMode;
  prescribedSets: number;
  loggedSetsCount: number | null;
}

/**
 * Regra de domínio de conclusão real por séries:
 * - SKIPPED e REPLACED preservam o status escolhido pelo aluno.
 * - No modo REPS, o exercício só é DONE quando todas as séries prescritas
 *   estiverem registradas (loggedSetsCount >= prescribedSets); antes disso
 *   permanece IN_PROGRESS, mesmo que o cliente envie DONE.
 */
export function resolveExerciseLogStatus(
  input: ResolveExerciseStatusInput,
): ExerciseStatus {
  if (
    input.requestedStatus === ExerciseStatus.SKIPPED ||
    input.requestedStatus === ExerciseStatus.REPLACED
  ) {
    return input.requestedStatus;
  }

  if (input.mode === ExerciseMode.TIME) {
    return input.requestedStatus === ExerciseStatus.IN_PROGRESS
      ? ExerciseStatus.IN_PROGRESS
      : ExerciseStatus.DONE;
  }

  const requiredSets = Math.max(1, input.prescribedSets);
  const doneSets = Math.max(0, input.loggedSetsCount ?? 0);
  if (doneSets < requiredSets) {
    return ExerciseStatus.IN_PROGRESS;
  }
  return ExerciseStatus.DONE;
}

export interface PrescribedExerciseItem {
  id: string;
  mode: ExerciseMode;
  sets: number;
}

export interface SessionExerciseLogSnapshot {
  workoutExerciseId: string;
  status: ExerciseStatus;
  setsCompleted?: number | null;
  sets?: { setNumber: number }[];
}

export interface SessionCompletionSummary {
  totalExercises: number;
  doneExercises: number;
  replacedExercises: number;
  inProgressExercises: number;
  skippedExercises: number;
  pendingExercises: number;
  completedSets: number;
  prescribedSets: number;
  completionPct: number;
}

export function summarizeSessionProgress(
  prescribed: PrescribedExerciseItem[],
  exerciseLogs: SessionExerciseLogSnapshot[],
): SessionCompletionSummary {
  const byId = new Map(exerciseLogs.map((entry) => [entry.workoutExerciseId, entry]));

  let doneExercises = 0;
  let replacedExercises = 0;
  let inProgressExercises = 0;
  let skippedExercises = 0;
  let pendingExercises = 0;
  let completedSets = 0;
  let prescribedSets = 0;

  for (const item of prescribed) {
    const targetSets = item.mode === ExerciseMode.TIME ? 1 : Math.max(1, item.sets);
    prescribedSets += targetSets;

    const entry = byId.get(item.id);
    if (!entry) {
      pendingExercises++;
      continue;
    }

    if (entry.status === ExerciseStatus.DONE) {
      doneExercises++;
      const logged =
        entry.sets && entry.sets.length > 0
          ? entry.sets.length
          : (entry.setsCompleted ?? targetSets);
      completedSets += Math.min(Math.max(0, logged), targetSets);
    } else if (entry.status === ExerciseStatus.REPLACED) {
      replacedExercises++;
      const logged =
        entry.sets && entry.sets.length > 0
          ? entry.sets.length
          : (entry.setsCompleted ?? targetSets);
      completedSets += Math.min(Math.max(0, logged), targetSets);
    } else if (entry.status === ExerciseStatus.SKIPPED) {
      skippedExercises++;
    } else {
      // IN_PROGRESS: conta somente as séries efetivamente registradas, nunca conclui o exercício
      inProgressExercises++;
      pendingExercises++;
      const logged =
        entry.sets && entry.sets.length > 0
          ? entry.sets.length
          : (entry.setsCompleted ?? 0);
      completedSets += Math.min(Math.max(0, logged), targetSets);
    }
  }

  const completionPct =
    prescribedSets > 0 ? Math.round((completedSets / prescribedSets) * 100) : 0;

  return {
    totalExercises: prescribed.length,
    doneExercises,
    replacedExercises,
    inProgressExercises,
    skippedExercises,
    pendingExercises,
    completedSets,
    prescribedSets,
    completionPct,
  };
}
