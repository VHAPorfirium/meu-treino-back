import { BadRequestException } from '@nestjs/common';
import { ProgramStatus, ProgramType, Role } from '@prisma/client';
import { CacheService } from '../../../../shared/cache/cache.service';
import { OpenSessionUseCase } from '../../../workout-logs/application/use-cases/open-session.use-case';
import { WorkoutLogRepository } from '../../../workout-logs/domain/workout-log.repository';
import { AssignProgramToUsersUseCase } from '../../../programs/application/use-cases/assign-program-to-users.use-case';
import { CreateProgramUseCase } from '../../../programs/application/use-cases/create-program.use-case';
import { UpdateProgramUseCase } from '../../../programs/application/use-cases/update-program.use-case';
import { ProgramRepository } from '../../../programs/domain/program.repository';
import { UserRepository } from '../../../users/domain/user.repository';
import { WorkoutRepository } from '../../domain/workout.repository';
import { DuplicateWorkoutUseCase } from './duplicate-workout.use-case';
import { SetAssigneesUseCase } from './set-assignees.use-case';
import { UpdateWorkoutUseCase } from './update-workout.use-case';
import { RescheduledSessionService } from '../../../workout-reschedules/application/services/rescheduled-session.service';

/** Aluno que não remarcou nada. */
const withoutReschedule = {
  findOriginalDayKey: jest.fn().mockResolvedValue(null),
  cancelWhenDoneOnOriginalDay: jest.fn(),
} as unknown as RescheduledSessionService;

describe('Demanda 5 — Treino vazio não começa, não envia, não aplica (mas continua editável)', () => {
  const trainerAccess = {
    getActiveTraineeIds: jest.fn().mockResolvedValue(['aluna-1']),
    assertAllActiveLinks: jest.fn().mockResolvedValue(undefined),
  };

  beforeEach(() => jest.clearAllMocks());

  describe('1. Começar treino (OpenSessionUseCase)', () => {
    const makeCache = () =>
      ({ invalidarUsuario: jest.fn().mockResolvedValue(1) }) as unknown as CacheService;

    it('recusa começar treino com 0 exercícios (400) com motivo claro', async () => {
      const repo = {
        findAssignedWorkout: jest.fn().mockResolvedValue({
          id: 'w-empty',
          active: true,
          programId: null,
          exerciseCount: 0,
        }),
        findSessionOfDay: jest.fn().mockResolvedValue(null),
        open: jest.fn(),
      } as unknown as jest.Mocked<WorkoutLogRepository>;

      const useCase = new OpenSessionUseCase(repo, makeCache(), withoutReschedule);
      await expect(useCase.execute('aluna-1', 'w-empty')).rejects.toThrow(
        BadRequestException,
      );
      await expect(useCase.execute('aluna-1', 'w-empty')).rejects.toThrow(
        'Este treino não tem exercícios',
      );
      expect(repo.open).not.toHaveBeenCalled();
    });

    it('libera começar treino quando há pelo menos 1 exercício', async () => {
      const opened = { id: 'log-1', completed: false, exerciseLogs: [] } as never;
      const repo = {
        findAssignedWorkout: jest.fn().mockResolvedValue({
          id: 'w-ok',
          active: true,
          programId: null,
          exerciseCount: 1,
        }),
        findSessionOfDay: jest.fn().mockResolvedValue(null),
        open: jest.fn().mockResolvedValue(opened),
      } as unknown as jest.Mocked<WorkoutLogRepository>;

      const useCase = new OpenSessionUseCase(repo, makeCache(), withoutReschedule);
      await expect(useCase.execute('aluna-1', 'w-ok')).resolves.toBe(opened);
      expect(repo.open).toHaveBeenCalledTimes(1);
    });
  });

  describe('2. Enviar treino para aluno (SetAssigneesUseCase)', () => {
    it('recusa enviar treino com 0 exercícios para aluno (400)', async () => {
      const workouts = {
        findByIdWithExercises: jest.fn().mockResolvedValue({
          id: 'w-empty',
          name: 'Treino A',
          ownerTrainerId: 'personal-1',
          assignments: [],
          exercises: [],
        }),
        setAssignees: jest.fn(),
      } as unknown as jest.Mocked<WorkoutRepository>;
      const users = {
        findRolesByIds: jest.fn().mockResolvedValue([{ id: 'aluna-1', role: Role.TRAINEE }]),
      } as unknown as jest.Mocked<UserRepository>;
      const push = { notifyUsers: jest.fn() };

      const useCase = new SetAssigneesUseCase(
        workouts,
        users,
        push as never,
        trainerAccess as never,
      );

      await expect(
        useCase.execute('w-empty', { userIds: ['aluna-1'] }, 'personal-1'),
      ).rejects.toThrow(BadRequestException);
      expect(workouts.setAssignees).not.toHaveBeenCalled();
    });

    it('libera enviar treino quando há pelo menos 1 exercício', async () => {
      const workouts = {
        findByIdWithExercises: jest.fn().mockResolvedValue({
          id: 'w-ok',
          name: 'Treino A',
          ownerTrainerId: 'personal-1',
          assignments: [],
          exercises: [{ id: 'we-1' }],
        }),
        setAssignees: jest.fn().mockResolvedValue([{ id: 'aluna-1', name: 'Ana' }]),
      } as unknown as jest.Mocked<WorkoutRepository>;
      const users = {
        findRolesByIds: jest.fn().mockResolvedValue([{ id: 'aluna-1', role: Role.TRAINEE }]),
      } as unknown as jest.Mocked<UserRepository>;
      const push = { notifyUsers: jest.fn() };

      const useCase = new SetAssigneesUseCase(
        workouts,
        users,
        push as never,
        trainerAccess as never,
      );

      const res = await useCase.execute('w-ok', { userIds: ['aluna-1'] }, 'personal-1');
      expect(res.assignees).toEqual([{ id: 'aluna-1', name: 'Ana' }]);
      expect(workouts.setAssignees).toHaveBeenCalledTimes(1);
    });
  });

  describe('3. Aplicar modelo/programa com treino vazio (AssignProgram / CreateProgram / UpdateProgram / Duplicate)', () => {
    it('recusa aplicar programa com treino vazio a aluno e libera quando todos os treinos têm exercício', async () => {
      const users = {
        findRolesByIds: jest.fn().mockResolvedValue([{ id: 'aluna-1', role: Role.TRAINEE }]),
      } as unknown as jest.Mocked<UserRepository>;
      const push = { notifyUsers: jest.fn() };

      const emptyProgramRepo = {
        findProgramById: jest.fn().mockResolvedValue({
          id: 'prog-1',
          name: 'Hipertrofia',
          type: ProgramType.CONTINUOUS,
          ownerTrainerId: 'personal-1',
          workouts: [{ id: 'w-empty', name: 'Treino A', _count: { exercises: 0 } }],
          assignments: [],
        }),
        assignProgramToUsers: jest.fn(),
      } as unknown as jest.Mocked<ProgramRepository>;

      const assignUseCase = new AssignProgramToUsersUseCase(
        emptyProgramRepo,
        users,
        push as never,
        trainerAccess as never,
      );

      await expect(
        assignUseCase.execute('prog-1', ['aluna-1'], 'personal-1'),
      ).rejects.toThrow(BadRequestException);
      expect(emptyProgramRepo.assignProgramToUsers).not.toHaveBeenCalled();

      // Com pelo menos 1 exercício, aplicar é liberado
      const filledProgramRepo = {
        findProgramById: jest.fn().mockResolvedValue({
          id: 'prog-1',
          name: 'Hipertrofia',
          type: ProgramType.CONTINUOUS,
          ownerTrainerId: 'personal-1',
          workouts: [{ id: 'w-ok', name: 'Treino A', _count: { exercises: 1 } }],
          assignments: [{ userId: 'aluna-1', status: ProgramStatus.ACTIVE }],
        }),
        assignProgramToUsers: jest.fn().mockResolvedValue(['aluna-1']),
      } as unknown as jest.Mocked<ProgramRepository>;

      const assignOk = new AssignProgramToUsersUseCase(
        filledProgramRepo,
        users,
        push as never,
        trainerAccess as never,
      );
      await assignOk.execute('prog-1', ['aluna-1'], 'personal-1');
      expect(filledProgramRepo.assignProgramToUsers).toHaveBeenCalledTimes(1);
    });

    it('recusa criar+aplicar programa com treino vazio e recusa adicionar treino vazio a programa com alunos ativos', async () => {
      const programRepo = {
        findExistingWorkoutIds: jest.fn().mockResolvedValue(['w-empty']),
        findEmptyWorkoutNames: jest.fn().mockResolvedValue(['Treino A']),
        createProgram: jest.fn(),
        findProgramById: jest.fn().mockResolvedValue({
          id: 'prog-1',
          ownerTrainerId: 'personal-1',
          assignments: [{ userId: 'aluna-1', status: ProgramStatus.ACTIVE }],
        }),
        updateProgram: jest.fn(),
      } as unknown as jest.Mocked<ProgramRepository>;

      const assignStub = {
        ensureAllAreTrainees: jest.fn().mockResolvedValue(undefined),
        execute: jest.fn(),
      } as unknown as jest.Mocked<AssignProgramToUsersUseCase>;

      const createUseCase = new CreateProgramUseCase(programRepo, assignStub);
      await expect(
        createUseCase.execute(
          {
            name: 'Plano A',
            type: ProgramType.CONTINUOUS,
            workoutIds: ['w-empty'],
            userIds: ['aluna-1'],
          },
          'personal-1',
        ),
      ).rejects.toThrow(BadRequestException);
      expect(programRepo.createProgram).not.toHaveBeenCalled();

      const updateUseCase = new UpdateProgramUseCase(programRepo, trainerAccess as never);
      await expect(
        updateUseCase.execute('prog-1', { workoutIds: ['w-empty'] }, 'personal-1'),
      ).rejects.toThrow(BadRequestException);
      expect(programRepo.updateProgram).not.toHaveBeenCalled();
    });

    it('recusa duplicar aplicando destinatários (copyAssignees: true) em treino vazio e libera com >= 1 exercício', async () => {
      const repoEmpty = {
        findByIdWithExercises: jest.fn().mockResolvedValue({
          id: 'w-empty',
          name: 'Modelo Vazio',
          ownerTrainerId: 'personal-1',
          exercises: [],
          assignments: [],
        }),
        findById: jest.fn(),
        duplicate: jest.fn(),
      } as unknown as jest.Mocked<WorkoutRepository>;

      const dupEmpty = new DuplicateWorkoutUseCase(repoEmpty, trainerAccess as never);
      await expect(
        dupEmpty.execute('w-empty', { copyAssignees: true }, 'personal-1'),
      ).rejects.toThrow(BadRequestException);
      expect(repoEmpty.duplicate).not.toHaveBeenCalled();

      const repoFilled = {
        findByIdWithExercises: jest.fn().mockResolvedValue({
          id: 'w-ok',
          name: 'Modelo OK',
          ownerTrainerId: 'personal-1',
          exercises: [{ id: 'we-1' }],
          assignments: [],
        }),
        findById: jest.fn(),
        duplicate: jest.fn().mockResolvedValue({ id: 'w-copy', name: 'Modelo OK (cópia)' }),
      } as unknown as jest.Mocked<WorkoutRepository>;

      const dupOk = new DuplicateWorkoutUseCase(repoFilled, trainerAccess as never);
      await expect(
        dupOk.execute('w-ok', { copyAssignees: true }, 'personal-1'),
      ).resolves.toMatchObject({ id: 'w-copy' });
    });
  });

  describe('4. Treino vazio existente continua editável', () => {
    it('permite editar metadados de treino existente mesmo com 0 exercícios', async () => {
      const repo = {
        findById: jest.fn().mockResolvedValue({
          id: 'w-empty',
          name: 'Rascunho',
          ownerTrainerId: 'personal-1',
        }),
        update: jest.fn().mockResolvedValue({
          id: 'w-empty',
          name: 'Treino A - Peito',
          dayOfWeek: 1,
          active: true,
        }),
      } as unknown as jest.Mocked<WorkoutRepository>;

      const updateUseCase = new UpdateWorkoutUseCase(repo);
      await expect(
        updateUseCase.execute(
          'w-empty',
          { name: 'Treino A - Peito', dayOfWeek: 1 },
          'personal-1',
        ),
      ).resolves.toMatchObject({ name: 'Treino A - Peito', dayOfWeek: 1 });
    });
  });
});
