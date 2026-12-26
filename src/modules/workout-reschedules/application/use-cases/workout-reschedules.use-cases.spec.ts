import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { TrainerAccessService } from '../../../links/application/trainer-access.service';
import { AssignedRoutineWorkout, Reschedule } from '../../domain/reschedule-policy';
import { WorkoutRescheduleRepository } from '../../domain/workout-reschedule.repository';
import { OccurrenceFinder } from '../services/occurrence-finder.service';
import { RescheduledSessionService } from '../services/rescheduled-session.service';
import { ListRescheduleOptionsUseCase } from './list-reschedule-options.use-case';
import { ListReschedulesUseCase } from './list-reschedules.use-case';
import { RescheduleWorkoutUseCase } from './reschedule-workout.use-case';
import { UndoRescheduleUseCase } from './undo-reschedule.use-case';

const ALUNA = 'aluna-teste';
const TERCA = '2026-12-22';
const QUARTA = '2026-12-23';
const QUINTA = '2026-12-24';
const QUARTA_DE_MANHA = new Date('2026-12-23T12:00:00Z');

/** Guarda tudo em memória, com a mesma chave única do banco. */
class InMemoryRescheduleRepository implements WorkoutRescheduleRepository {
  reschedules: (Reschedule & { userId: string })[] = [];
  sessionDayKeys: string[] = [];
  assignedWorkouts: AssignedRoutineWorkout[] = [
    { id: 'pernas', name: 'Pernas', dayOfWeek: 2, assignedDayKey: '2026-11-01' },
    { id: 'costas', name: 'Costas', dayOfWeek: 3, assignedDayKey: '2026-11-01' },
  ];

  listAssignedWorkouts = async () => this.assignedWorkouts;
  listSessionDayKeys = async () => this.sessionDayKeys;
  listSince = async (userId: string) =>
    this.reschedules.filter((reschedule) => reschedule.userId === userId);
  findOwned = async (userId: string, rescheduleId: string) =>
    this.reschedules.find(({ id, userId: ownerId }) => id === rescheduleId && ownerId === userId) ??
    null;
  findByScheduledDay = async (userId: string, workoutId: string, scheduledDayKey: string) =>
    this.reschedules.find(
      (reschedule) =>
        reschedule.userId === userId &&
        reschedule.workoutId === workoutId &&
        reschedule.scheduledDayKey === scheduledDayKey,
    ) ?? null;

  async save(userId: string, data: Omit<Reschedule, 'id'>) {
    const existing = this.reschedules.find(
      ({ workoutId, originalDayKey }) =>
        workoutId === data.workoutId && originalDayKey === data.originalDayKey,
    );
    if (existing) return Object.assign(existing, data);
    const created = { id: `remarcacao-${this.reschedules.length + 1}`, userId, ...data };
    this.reschedules.push(created);
    return created;
  }

  async delete(rescheduleId: string) {
    this.reschedules = this.reschedules.filter(({ id }) => id !== rescheduleId);
  }

  async deleteByOriginalDay(userId: string, workoutId: string, dayKey: string) {
    this.reschedules = this.reschedules.filter(
      (reschedule) =>
        !(reschedule.workoutId === workoutId && reschedule.originalDayKey === dayKey),
    );
  }
}

describe('remarcar treino', () => {
  let repository: InMemoryRescheduleRepository;
  let reschedule: RescheduleWorkoutUseCase;
  let undo: UndoRescheduleUseCase;

  const mover = (scheduledDayKey: string, originalDayKey = TERCA, workoutId = 'pernas') =>
    reschedule.execute(ALUNA, { workoutId, originalDayKey, scheduledDayKey });

  beforeEach(() => {
    jest.useFakeTimers({ now: QUARTA_DE_MANHA });
    repository = new InMemoryRescheduleRepository();
    const occurrenceFinder = new OccurrenceFinder(repository);
    reschedule = new RescheduleWorkoutUseCase(repository, occurrenceFinder);
    undo = new UndoRescheduleUseCase(repository);
  });
  afterEach(() => jest.useRealTimers());

  it('move o treino de terça para quarta, mesmo com outro treino na quarta', async () => {
    await expect(mover(QUARTA)).resolves.toMatchObject({
      workoutId: 'pernas',
      originalDayKey: TERCA,
      scheduledDayKey: QUARTA,
    });
  });

  it('remarcar de novo troca o dia em vez de criar outra remarcação', async () => {
    await mover(QUARTA);
    await mover(QUINTA);
    expect(repository.reschedules).toHaveLength(1);
    expect(repository.reschedules[0].scheduledDayKey).toBe(QUINTA);
  });

  it('desfazer devolve o treino ao dia da rotina', async () => {
    const { id } = await mover(QUARTA);
    await expect(undo.execute(ALUNA, id)).resolves.toEqual({ ok: true });
    expect(repository.reschedules).toEqual([]);
  });

  it('sessão começada, aberta ou concluída, não remarca nem desfaz (409)', async () => {
    const { id } = await mover(QUARTA);
    repository.sessionDayKeys = [QUARTA];
    await expect(mover(QUINTA)).rejects.toThrow(ConflictException);
    await expect(undo.execute(ALUNA, id)).rejects.toThrow(ConflictException);
    expect(repository.reschedules[0].scheduledDayKey).toBe(QUARTA);
  });

  it('recusa dia passado, distante, da própria rotina ou em que o treino não cai (400)', async () => {
    await expect(mover('2026-12-21')).rejects.toThrow(BadRequestException);
    await expect(mover('2026-12-29')).rejects.toThrow(BadRequestException);
    await expect(mover(TERCA)).rejects.toThrow(BadRequestException);
    await expect(mover(QUINTA, QUARTA)).rejects.toThrow('não está marcado para esse dia');
  });

  it('não mexe em treino que não é do aluno nem em remarcação de outra pessoa (404)', async () => {
    await expect(mover(QUARTA, TERCA, 'treino-alheio')).rejects.toThrow(NotFoundException);
    const { id } = await mover(QUARTA);
    await expect(undo.execute('outra-pessoa', id)).rejects.toThrow(NotFoundException);
  });

  it('dois toques ao mesmo tempo no mesmo dia viram aviso, não erro interno', async () => {
    jest.spyOn(repository, 'save').mockRejectedValue({ code: 'P2002' });
    await expect(mover(QUARTA)).rejects.toThrow('já está marcado para esse dia');
  });

  it('as opções só trazem o que ainda não começou', async () => {
    const listOptions = new ListRescheduleOptionsUseCase(new OccurrenceFinder(repository));
    repository.sessionDayKeys = [TERCA];
    const { occurrences } = await listOptions.execute(ALUNA, 'pernas');
    expect(occurrences.map(({ originalDayKey }) => originalDayKey)).toEqual(['2026-12-29']);
    expect(occurrences[0]).not.toHaveProperty('isStarted');
  });

  it('a sessão feita no dia novo sabe de que dia ela veio', async () => {
    await mover(QUARTA);
    const rescheduledSession = new RescheduledSessionService(repository);
    await expect(rescheduledSession.findOriginalDayKey(ALUNA, 'pernas', QUARTA)).resolves.toBe(
      TERCA,
    );
    await expect(
      rescheduledSession.findOriginalDayKey(ALUNA, 'costas', QUARTA),
    ).resolves.toBeNull();
  });

  it('adiou, mas treinou no dia original: a remarcação sai', async () => {
    await mover(QUINTA, QUARTA, 'costas');
    await new RescheduledSessionService(repository).cancelWhenDoneOnOriginalDay(
      ALUNA,
      'costas',
      QUARTA,
    );
    expect(repository.reschedules).toEqual([]);
  });
});

describe('personal vê a remarcação', () => {
  const repository = new InMemoryRescheduleRepository();
  repository.reschedules = [
    {
      id: 'remarcacao-1',
      userId: ALUNA,
      workoutId: 'pernas',
      originalDayKey: TERCA,
      scheduledDayKey: QUARTA,
    },
  ];

  it('de aluno com vínculo ativo', async () => {
    const trainerAccess = { assertActiveLink: jest.fn().mockResolvedValue({}) };
    const useCase = new ListReschedulesUseCase(
      repository,
      trainerAccess as unknown as TrainerAccessService,
    );
    await expect(useCase.listOfTrainee('personal-1', ALUNA)).resolves.toHaveLength(1);
    expect(trainerAccess.assertActiveLink).toHaveBeenCalledWith('personal-1', ALUNA);
  });

  it('mas não de aluno de outro personal (403)', async () => {
    const trainerAccess = {
      assertActiveLink: jest.fn().mockRejectedValue(new ForbiddenException()),
    };
    const useCase = new ListReschedulesUseCase(
      repository,
      trainerAccess as unknown as TrainerAccessService,
    );
    await expect(useCase.listOfTrainee('personal-2', ALUNA)).rejects.toThrow(ForbiddenException);
  });
});
