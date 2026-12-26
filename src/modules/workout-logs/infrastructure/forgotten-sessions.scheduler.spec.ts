import { Logger } from '@nestjs/common';
import { CloseForgottenSessionsUseCase } from '../application/use-cases/close-forgotten-sessions.use-case';
import { ForgottenSessionsScheduler } from './forgotten-sessions.scheduler';

const FIFTEEN_MINUTES_IN_MILLISECONDS = 15 * 60 * 1000;

describe('ForgottenSessionsScheduler', () => {
  beforeEach(() => jest.useFakeTimers());

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  function buildScheduler(execute: jest.Mock) {
    return new ForgottenSessionsScheduler({ execute } as unknown as CloseForgottenSessionsUseCase);
  }

  it('roda ao subir a API, repete a cada 15 minutos e para no desligamento', () => {
    const execute = jest.fn().mockResolvedValue(undefined);
    const scheduler = buildScheduler(execute);

    scheduler.onApplicationBootstrap();
    expect(execute).toHaveBeenCalledTimes(1);

    jest.advanceTimersByTime(FIFTEEN_MINUTES_IN_MILLISECONDS);
    expect(execute).toHaveBeenCalledTimes(2);

    scheduler.onModuleDestroy();
    jest.advanceTimersByTime(FIFTEEN_MINUTES_IN_MILLISECONDS);
    expect(execute).toHaveBeenCalledTimes(2);
  });

  it('banco fora do ar vira log de erro e a próxima rodada tenta de novo', async () => {
    const errorSpy = jest.spyOn(Logger.prototype, 'error').mockImplementation();
    const execute = jest.fn().mockRejectedValue(new Error('banco indisponível'));
    const scheduler = buildScheduler(execute);

    scheduler.onApplicationBootstrap();
    await jest.advanceTimersByTimeAsync(FIFTEEN_MINUTES_IN_MILLISECONDS);
    scheduler.onModuleDestroy();

    expect(execute).toHaveBeenCalledTimes(2);
    expect(errorSpy).toHaveBeenCalledTimes(2);
  });
});
