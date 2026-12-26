import { ExerciseMode, ExerciseStatus } from '@prisma/client';
import {
  resolveExerciseLogStatus,
  summarizeSessionProgress,
} from './exercise-progress-policy';

describe('exercise-progress-policy (Demanda 4)', () => {
  it('1 de 3 séries NÃO conclui o exercício (fica IN_PROGRESS mesmo se cliente enviar DONE)', () => {
    expect(
      resolveExerciseLogStatus({
        requestedStatus: ExerciseStatus.DONE,
        mode: ExerciseMode.REPS,
        prescribedSets: 3,
        loggedSetsCount: 1,
      }),
    ).toBe(ExerciseStatus.IN_PROGRESS);

    expect(
      resolveExerciseLogStatus({
        requestedStatus: ExerciseStatus.DONE,
        mode: ExerciseMode.REPS,
        prescribedSets: 3,
        loggedSetsCount: 2,
      }),
    ).toBe(ExerciseStatus.IN_PROGRESS);

    expect(
      resolveExerciseLogStatus({
        requestedStatus: ExerciseStatus.DONE,
        mode: ExerciseMode.REPS,
        prescribedSets: 3,
        loggedSetsCount: 0,
      }),
    ).toBe(ExerciseStatus.IN_PROGRESS);
  });

  it('3 de 3 séries conclui o exercício (DONE)', () => {
    expect(
      resolveExerciseLogStatus({
        requestedStatus: ExerciseStatus.IN_PROGRESS,
        mode: ExerciseMode.REPS,
        prescribedSets: 3,
        loggedSetsCount: 3,
      }),
    ).toBe(ExerciseStatus.DONE);

    expect(
      resolveExerciseLogStatus({
        requestedStatus: ExerciseStatus.DONE,
        mode: ExerciseMode.REPS,
        prescribedSets: 3,
        loggedSetsCount: 4,
      }),
    ).toBe(ExerciseStatus.DONE);
  });

  it('preserva SKIPPED, REPLACED e modo TIME', () => {
    expect(
      resolveExerciseLogStatus({
        requestedStatus: ExerciseStatus.SKIPPED,
        mode: ExerciseMode.REPS,
        prescribedSets: 3,
        loggedSetsCount: 0,
      }),
    ).toBe(ExerciseStatus.SKIPPED);

    expect(
      resolveExerciseLogStatus({
        requestedStatus: ExerciseStatus.REPLACED,
        mode: ExerciseMode.REPS,
        prescribedSets: 3,
        loggedSetsCount: 0,
      }),
    ).toBe(ExerciseStatus.REPLACED);

    expect(
      resolveExerciseLogStatus({
        requestedStatus: ExerciseStatus.DONE,
        mode: ExerciseMode.TIME,
        prescribedSets: 1,
        loggedSetsCount: 1,
      }),
    ).toBe(ExerciseStatus.DONE);
  });

  it('summarizeSessionProgress reflete exatamente o que foi feito (1/3 não conta como exercício concluído)', () => {
    const prescribed = [
      { id: 'we-1', mode: ExerciseMode.REPS, sets: 3 },
      { id: 'we-2', mode: ExerciseMode.REPS, sets: 3 },
    ];

    const partial = summarizeSessionProgress(prescribed, [
      {
        workoutExerciseId: 'we-1',
        status: ExerciseStatus.IN_PROGRESS,
        setsCompleted: 1,
        sets: [{ setNumber: 1 }],
      },
    ]);

    expect(partial).toEqual({
      totalExercises: 2,
      doneExercises: 0,
      replacedExercises: 0,
      inProgressExercises: 1,
      skippedExercises: 0,
      pendingExercises: 2,
      completedSets: 1,
      prescribedSets: 6,
      completionPct: 17,
    });

    const full = summarizeSessionProgress(prescribed, [
      {
        workoutExerciseId: 'we-1',
        status: ExerciseStatus.DONE,
        setsCompleted: 3,
        sets: [{ setNumber: 1 }, { setNumber: 2 }, { setNumber: 3 }],
      },
      {
        workoutExerciseId: 'we-2',
        status: ExerciseStatus.DONE,
        setsCompleted: 3,
        sets: [{ setNumber: 1 }, { setNumber: 2 }, { setNumber: 3 }],
      },
    ]);

    expect(full).toEqual({
      totalExercises: 2,
      doneExercises: 2,
      replacedExercises: 0,
      inProgressExercises: 0,
      skippedExercises: 0,
      pendingExercises: 0,
      completedSets: 6,
      prescribedSets: 6,
      completionPct: 100,
    });
  });
});
