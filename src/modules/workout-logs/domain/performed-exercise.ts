/**
 * O exercício que o aluno realmente fez naquela sessão: o que ele trocou na hora, o
 * que estava no treino naquele dia (se o personal trocou depois) ou o de hoje.
 */
export function performedExerciseId(exerciseLog: {
  actualExerciseId: string | null;
  prescribedExerciseId: string | null;
  workoutExercise: { exerciseId: string };
}): string {
  return (
    exerciseLog.actualExerciseId ??
    exerciseLog.prescribedExerciseId ??
    exerciseLog.workoutExercise.exerciseId
  );
}
