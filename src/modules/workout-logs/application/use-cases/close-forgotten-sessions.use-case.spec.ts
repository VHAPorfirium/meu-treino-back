import { Logger } from '@nestjs/common';
import { ExerciseMode, ExerciseStatus } from '@prisma/client';
import { CacheService } from '../../../../shared/cache/cache.service';
import { CompleteProgramIfFinishedUseCase } from '../../../programs/application/use-cases/complete-program-if-finished.use-case';
import { hasMarkedExercise, OpenSession } from '../../domain/forgotten-session-policy';
import { WorkoutLogRepository } from '../../domain/workout-log.repository';
import { CloseForgottenSessionsUseCase } from './close-forgotten-sessions.use-case';
import { CompleteSessionUseCase } from './complete-session.use-case';

const NOW = new Date('2026-12-26T21:00:00Z'); // 18h em São Paulo

interface StoredSession extends OpenSession {
  completed: boolean;
  programAssignmentId: string | null;
}

function buildSession(overrides: Partial<StoredSession> = {}): StoredSession {
  return {
    id: 'sessao-1',
    userId: 'aluna-teste',
    workoutId: 'treino-teste',
    date: new Date('2026-12-25T18:00:00Z'),
    dayKey: '2026-12-25',
    completed: false,
    programAssignmentId: 'participacao-1',
    exerciseLogs: [{ status: ExerciseStatus.DONE, setsCompleted: 3 }],
    ...overrides,
  };
}

/** Repositório em memória: o estado muda de verdade, então dá para rodar a rotina duas vezes. */
function buildScenario(initialSessions: StoredSession[]) {
  let storedSessions = initialSessions;

  const workoutLogRepository = {
    listOpenSessions: jest.fn(async () => storedSessions.filter((session) => !session.completed)),
    findById: jest.fn(async (id: string) => storedSessions.find((session) => session.id === id) ?? null),
    findSessionProgressContext: jest.fn(async (id: string) => ({
      prescribed: [
        { id: 'exercicio-0', mode: ExerciseMode.REPS, sets: 3 },
        { id: 'exercicio-1', mode: ExerciseMode.REPS, sets: 3 },
      ],
      exerciseLogs: storedSessions
        .find((session) => session.id === id)!
        .exerciseLogs.map((exerciseLog, exerciseIndex) => ({
          ...exerciseLog,
          workoutExerciseId: `exercicio-${exerciseIndex}`,
          sets: [],
        })),
    })),
    complete: jest.fn(async (id: string) => {
      storedSessions = storedSessions.map((session) =>
        session.id === id ? { ...session, completed: true } : session,
      );
      return storedSessions.find((session) => session.id === id);
    }),
    discardUnmarkedSession: jest.fn(async (id: string) => {
      const sessionCountBefore = storedSessions.length;
      storedSessions = storedSessions.filter(
        (session) =>
          session.id !== id || session.completed || hasMarkedExercise(session.exerciseLogs),
      );
      return storedSessions.length < sessionCountBefore;
    }),
  };
  const cache = { invalidarUsuario: jest.fn().mockResolvedValue(1) };
  const completeProgram = { execute: jest.fn().mockResolvedValue(null) };

  const completeSession = new CompleteSessionUseCase(
    workoutLogRepository as unknown as WorkoutLogRepository,
    cache as unknown as CacheService,
    completeProgram as unknown as CompleteProgramIfFinishedUseCase,
  );
  const useCase = new CloseForgottenSessionsUseCase(
    workoutLogRepository as unknown as WorkoutLogRepository,
    completeSession,
    cache as unknown as CacheService,
  );

  return {
    useCase,
    workoutLogRepository,
    cache,
    completeProgram,
    getStoredSessions: () => storedSessions,
  };
}

describe('CloseForgottenSessionsUseCase', () => {
  let logSpy: jest.SpyInstance;
  let errorSpy: jest.SpyInstance;

  beforeEach(() => {
    logSpy = jest.spyOn(Logger.prototype, 'log').mockImplementation();
    errorSpy = jest.spyOn(Logger.prototype, 'error').mockImplementation();
  });

  afterEach(() => jest.restoreAllMocks());

  it('sessão esquecida com exercício marcado conta como feita, sem inventar marcação', async () => {
    const forgottenSession = buildSession();
    const { useCase, completeProgram, cache, getStoredSessions } = buildScenario([forgottenSession]);

    await useCase.execute(NOW);

    expect(getStoredSessions()).toEqual([{ ...forgottenSession, completed: true }]);
    expect(completeProgram.execute).toHaveBeenCalledWith(
      'aluna-teste',
      'treino-teste',
      'participacao-1',
      '2026-12-25',
    );
    expect(cache.invalidarUsuario).toHaveBeenCalledWith('aluna-teste');
  });

  it('exercício parcial conta o treino, mas não avalia o programa (igual ao finalizar manual)', async () => {
    const { useCase, completeProgram, getStoredSessions } = buildScenario([
      buildSession({ exerciseLogs: [{ status: ExerciseStatus.IN_PROGRESS, setsCompleted: 1 }] }),
    ]);

    await useCase.execute(NOW);

    expect(getStoredSessions()[0].completed).toBe(true);
    expect(completeProgram.execute).not.toHaveBeenCalled();
  });

  it('sessão esquecida vazia é descartada e não conta', async () => {
    const { useCase, workoutLogRepository, completeProgram, cache, getStoredSessions } =
      buildScenario([buildSession({ exerciseLogs: [] })]);

    await useCase.execute(NOW);

    expect(getStoredSessions()).toEqual([]);
    expect(workoutLogRepository.complete).not.toHaveBeenCalled();
    expect(completeProgram.execute).not.toHaveBeenCalled();
    expect(cache.invalidarUsuario).toHaveBeenCalledWith('aluna-teste');
  });

  it('sessão recente aberta não é fechada, com ou sem marcação', async () => {
    const recentSessions = [
      buildSession({ id: 'recente-marcada', date: new Date('2026-12-26T20:00:00Z'), dayKey: '2026-12-26' }),
      buildSession({
        id: 'recente-vazia',
        date: new Date('2026-12-26T20:00:00Z'),
        dayKey: '2026-12-26',
        exerciseLogs: [],
      }),
    ];
    const { useCase, getStoredSessions } = buildScenario(recentSessions);

    await useCase.execute(NOW);

    expect(getStoredSessions()).toEqual(recentSessions);
    expect(logSpy).not.toHaveBeenCalled();
  });

  it('rodar a rotina de novo não muda nada', async () => {
    const { useCase, workoutLogRepository, completeProgram, getStoredSessions } = buildScenario([
      buildSession({ id: 'marcada' }),
      buildSession({ id: 'vazia', exerciseLogs: [] }),
    ]);

    await useCase.execute(NOW);
    const sessionsAfterFirstRun = getStoredSessions();
    await useCase.execute(NOW);

    expect(getStoredSessions()).toEqual(sessionsAfterFirstRun);
    expect(workoutLogRepository.complete).toHaveBeenCalledTimes(1);
    expect(workoutLogRepository.discardUnmarkedSession).toHaveBeenCalledTimes(1);
    expect(completeProgram.execute).toHaveBeenCalledTimes(1);
    expect(logSpy).toHaveBeenCalledTimes(2);
  });

  it('registra no log cada sessão fechada, com o resultado', async () => {
    const { useCase } = buildScenario([
      buildSession({ id: 'marcada' }),
      buildSession({ id: 'vazia', exerciseLogs: [] }),
    ]);

    await useCase.execute(NOW);

    expect(logSpy).toHaveBeenCalledWith(
      expect.stringMatching(/resultado=concluida, workoutLogId=marcada, userId=aluna-teste/),
    );
    expect(logSpy).toHaveBeenCalledWith(
      expect.stringMatching(/resultado=descartada, workoutLogId=vazia, userId=aluna-teste/),
    );
  });

  it('falha em uma sessão não impede o fechamento das outras', async () => {
    const { useCase, workoutLogRepository, getStoredSessions } = buildScenario([
      buildSession({ id: 'com-problema' }),
      buildSession({ id: 'normal' }),
    ]);
    workoutLogRepository.complete.mockRejectedValueOnce(new Error('banco indisponível'));

    await useCase.execute(NOW);

    expect(getStoredSessions().find((session) => session.id === 'normal')?.completed).toBe(true);
    expect(errorSpy).toHaveBeenCalledTimes(1);
  });
});
