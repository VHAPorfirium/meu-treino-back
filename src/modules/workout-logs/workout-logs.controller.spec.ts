import type { Response } from 'express';
import { Role } from '@prisma/client';
import { WorkoutLogsController } from './workout-logs.controller';
import { HistoryUseCase } from './application/use-cases/history.use-case';
import { MyHistoryUseCase } from './application/use-cases/my-history.use-case';
import { WorkoutLogRepository } from './domain/workout-log.repository';

describe('WorkoutLogsController — X-Total-Count em history e my-history', () => {
  const trainerAccess = {
    getActiveTraineeIds: jest.fn().mockResolvedValue(['aluna-1', 'aluna-2']),
  };

  function makeController(repo: Partial<WorkoutLogRepository>) {
    const history = new HistoryUseCase(repo as WorkoutLogRepository, trainerAccess as never);
    const myHistory = new MyHistoryUseCase(repo as WorkoutLogRepository);
    return new WorkoutLogsController(
      {} as never,
      {} as never,
      {} as never,
      history,
      myHistory,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
    );
  }

  it('GET /workout-logs/history retorna o array e define X-Total-Count com o total real', async () => {
    const items = [{ id: 'log-1' }, { id: 'log-2' }];
    const repo = {
      history: jest.fn().mockResolvedValue(items),
      countHistory: jest.fn().mockResolvedValue(147),
    };
    const controller = makeController(repo);
    const setHeader = jest.fn();
    const res = { setHeader } as unknown as Response;

    const result = await controller.getHistory(
      {
        userId: 'u-personal',
        role: Role.PERSONAL,
        name: 'Personal',
        username: 'personal',
        mustChangePassword: false,
      },
      { limit: 50, offset: 0 },
      res,
    );

    expect(result).toBe(items);
    expect(repo.history).toHaveBeenCalledWith({
      limit: 50,
      offset: 0,
      userIds: ['aluna-1', 'aluna-2'],
    });
    expect(repo.countHistory).toHaveBeenCalledWith(['aluna-1', 'aluna-2']);
    expect(setHeader).toHaveBeenCalledWith('X-Total-Count', '147');
  });

  it('GET /workout-logs/my-history retorna o array da aluna e define X-Total-Count do usuário', async () => {
    const items = [{ id: 'log-a' }];
    const repo = {
      historyByUser: jest.fn().mockResolvedValue(items),
      countHistoryByUser: jest.fn().mockResolvedValue(112),
    };
    const controller = makeController(repo);
    const setHeader = jest.fn();
    const res = { setHeader } as unknown as Response;

    const result = await controller.getMyHistory(
      {
        userId: 'u-aluna',
        role: Role.TRAINEE,
        name: 'Aluna',
        username: 'aluna',
        mustChangePassword: false,
      },
      { limit: 100, offset: 100 },
      res,
    );

    expect(result).toBe(items);
    expect(repo.historyByUser).toHaveBeenCalledWith('u-aluna', { limit: 100, offset: 100 });
    expect(repo.countHistoryByUser).toHaveBeenCalledWith('u-aluna');
    expect(setHeader).toHaveBeenCalledWith('X-Total-Count', '112');
  });

  describe('histórico de um aluno só', () => {
    const buildHistory = (assertActiveLink: jest.Mock) => {
      const repo = {
        history: jest.fn().mockResolvedValue([{ id: 'log-1' }]),
        countHistory: jest.fn().mockResolvedValue(1),
      };
      const useCase = new HistoryUseCase(
        repo as unknown as WorkoutLogRepository,
        { ...trainerAccess, assertActiveLink } as never,
      );
      return { repo, useCase };
    };

    it('com vínculo ativo, consulta e conta apenas as sessões daquele aluno', async () => {
      const assertActiveLink = jest.fn().mockResolvedValue({ id: 'vinculo' });
      const { repo, useCase } = buildHistory(assertActiveLink);

      const result = await useCase.execute({ limit: 5, userId: 'aluna-1' }, 'u-personal');

      expect(result.total).toBe(1);
      expect(assertActiveLink).toHaveBeenCalledWith('u-personal', 'aluna-1');
      expect(repo.history).toHaveBeenCalledWith({ limit: 5, userIds: ['aluna-1'] });
      expect(repo.countHistory).toHaveBeenCalledWith(['aluna-1']);
    });

    it('sem vínculo ativo, recusa e não consulta nada', async () => {
      const { repo, useCase } = buildHistory(jest.fn().mockRejectedValue(new Error('sem vínculo')));

      await expect(
        useCase.execute({ userId: 'aluno-de-outro' }, 'u-personal'),
      ).rejects.toThrow('sem vínculo');
      expect(repo.history).not.toHaveBeenCalled();
    });
  });

  it('falha fechado (403) se o controle multi-personal não estiver disponível', async () => {
    const repo = { history: jest.fn(), countHistory: jest.fn() };
    const history = new HistoryUseCase(repo as unknown as WorkoutLogRepository);
    await expect(history.execute({ limit: 10 }, 'u-personal')).rejects.toThrow(
      'Controle de acesso multi-personal indisponível',
    );
    expect(repo.history).not.toHaveBeenCalled();
  });
});
