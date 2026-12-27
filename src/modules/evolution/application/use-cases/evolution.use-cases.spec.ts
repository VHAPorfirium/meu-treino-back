import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { BodyMeasurement, BodyMeasurementType, TraineeProfile } from '@prisma/client';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { TrainerAccessService } from '../../../links/application/trainer-access.service';
import { EvolutionRepository, ProfileChanges } from '../../domain/evolution.repository';
import { LoadRecord } from '../../domain/load-progress';
import { RecordMeasurementsDto } from '../dto/record-measurements.dto';
import { UpdateTraineeProfileDto } from '../dto/update-trainee-profile.dto';
import { DeleteMeasurementUseCase } from './delete-measurement.use-case';
import { GetEvolutionUseCase } from './get-evolution.use-case';
import { RecordMeasurementsUseCase } from './record-measurements.use-case';
import { UpdateTraineeProfileUseCase } from './update-trainee-profile.use-case';

const ALUNA = 'aluna';
const OUTRA_ALUNA = 'outra-aluna';
const PERSONAL = 'personal';
const PERSONAL_SEM_VINCULO = 'personal-sem-vinculo';
const HOJE = '2026-12-20';
const { WEIGHT, WAIST } = BodyMeasurementType;

/** Guarda tudo em memória, com a mesma chave única do banco. */
class InMemoryEvolutionRepository implements EvolutionRepository {
  measurements: BodyMeasurement[] = [];
  profiles = new Map<string, TraineeProfile>();
  completedDayKeys: string[] = [];
  loadRecords: LoadRecord[] = [];

  listCompletedDayKeys = async () => this.completedDayKeys;
  listLoadRecords = async () => this.loadRecords;
  findProfile = async (traineeId: string) => this.profiles.get(traineeId) ?? null;
  listMeasurements = async (traineeId: string) =>
    this.measurements.filter(({ userId }) => userId === traineeId);
  findMeasurement = async (measurementId: string) =>
    this.measurements.find(({ id }) => id === measurementId) ?? null;

  async saveProfile(traineeId: string, changes: ProfileChanges) {
    this.profiles.set(traineeId, {
      ...this.profiles.get(traineeId),
      ...changes,
    } as TraineeProfile);
  }

  async saveMeasurements(input: Parameters<EvolutionRepository['saveMeasurements']>[0]) {
    for (const { type, value } of input.values) {
      const id = `${input.traineeId}-${type}-${input.dayKey}`;
      await this.deleteMeasurement(id);
      this.measurements.push({
        id,
        userId: input.traineeId,
        type,
        value,
        dayKey: input.dayKey,
        recordedById: input.recordedById,
        createdAt: new Date(),
      });
    }
  }

  async deleteMeasurement(measurementId: string) {
    this.measurements = this.measurements.filter(({ id }) => id !== measurementId);
  }
}

const trainerAccess = {
  assertActiveLink: async (trainerId: string, traineeId: string) => {
    if (trainerId !== PERSONAL || traineeId !== ALUNA) throw new ForbiddenException();
  },
} as unknown as TrainerAccessService;

describe('evolução do aluno', () => {
  let repository: InMemoryEvolutionRepository;
  let getEvolution: GetEvolutionUseCase;
  let record: RecordMeasurementsUseCase;
  let remove: DeleteMeasurementUseCase;
  let updateProfile: UpdateTraineeProfileUseCase;

  beforeEach(() => {
    jest.useFakeTimers({ now: new Date(`${HOJE}T15:00:00Z`) });
    repository = new InMemoryEvolutionRepository();
    getEvolution = new GetEvolutionUseCase(repository, trainerAccess);
    record = new RecordMeasurementsUseCase(repository, trainerAccess);
    remove = new DeleteMeasurementUseCase(repository, trainerAccess);
    updateProfile = new UpdateTraineeProfileUseCase(repository, record);
  });
  afterEach(() => jest.useRealTimers());

  const peso = (value: number, dayKey = HOJE) => ({ dayKey, values: [{ type: WEIGHT, value }] });

  it('aluno novo recebe uma resposta completa, só que vazia', async () => {
    await expect(getEvolution.getOwn(ALUNA)).resolves.toMatchObject({
      todayKey: HOJE,
      verdict: 'not-started',
      loads: [],
      measurements: [],
      profile: { goal: null, heightInCentimeters: null },
    });
  });

  it('o personal com vínculo vê a mesma evolução; sem vínculo, nada', async () => {
    repository.completedDayKeys = ['2026-12-18'];
    await record.recordOwn(ALUNA, peso(70));
    const own = await getEvolution.getOwn(ALUNA);
    const seenByTrainer = await getEvolution.getOfTrainee(PERSONAL, ALUNA);

    expect(seenByTrainer.rhythm).toEqual(own.rhythm);
    expect(seenByTrainer.measurements[0].value).toBe(70);
    await expect(getEvolution.getOfTrainee(PERSONAL_SEM_VINCULO, ALUNA)).rejects.toThrow(
      ForbiddenException,
    );
    await expect(getEvolution.getOfTrainee(PERSONAL, OUTRA_ALUNA)).rejects.toThrow(
      ForbiddenException,
    );
  });

  describe('medidas', () => {
    it('medir de novo no mesmo dia corrige; em outro dia, vira histórico', async () => {
      await record.recordOwn(ALUNA, peso(71));
      await record.recordOwn(ALUNA, peso(70.5));
      await record.recordOwn(ALUNA, peso(72, '2026-11-20'));
      expect(repository.measurements.map(({ value }) => value)).toEqual([70.5, 72]);
    });

    it('o personal registra para o aluno dele e a origem fica clara', async () => {
      await record.recordForTrainee(PERSONAL, ALUNA, peso(70));
      const { measurements } = await getEvolution.getOwn(ALUNA);
      expect(measurements[0]).toMatchObject({ recordedByTrainer: true, canDelete: true });
      await expect(record.recordForTrainee(PERSONAL_SEM_VINCULO, ALUNA, peso(70))).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('recusa data futura, dia que não existe e valor fora da faixa', async () => {
      await expect(async () => record.recordOwn(ALUNA, peso(70, '2026-12-21'))).rejects.toThrow(
        'futuro',
      );
      await expect(async () => record.recordOwn(ALUNA, peso(70, '2026-02-31'))).rejects.toThrow(
        'não existe',
      );
      await expect(async () =>
        record.recordOwn(ALUNA, { dayKey: HOJE, values: [{ type: WAIST, value: 805 }] }),
      ).rejects.toThrow('A cintura precisa ficar entre 30 e 250 cm.');
      expect(repository.measurements).toHaveLength(0);
    });

    it('o personal só apaga o que ele registrou; o aluno apaga qualquer uma', async () => {
      await record.recordOwn(ALUNA, peso(70));
      await record.recordForTrainee(PERSONAL, ALUNA, peso(72, '2026-11-20'));
      const [daAluna, doPersonal] = repository.measurements;

      const { measurements } = await getEvolution.getOfTrainee(PERSONAL, ALUNA);
      expect(measurements.map(({ canDelete }) => canDelete)).toEqual([false, true]);

      await expect(remove.execute(PERSONAL, daAluna.id)).rejects.toThrow(NotFoundException);
      await expect(remove.execute(OUTRA_ALUNA, daAluna.id)).rejects.toThrow(NotFoundException);
      await remove.execute(PERSONAL, doPersonal.id);
      await remove.execute(ALUNA, daAluna.id);
      expect(repository.measurements).toHaveLength(0);
    });
  });

  describe('resumo', () => {
    it('muda só o que veio e o peso vira a medida de hoje', async () => {
      await updateProfile.execute(ALUNA, { heightInCentimeters: 170, goal: 'HEALTH' });
      await updateProfile.execute(ALUNA, { goal: null, currentWeight: 70 });

      const { profile, measurements } = await getEvolution.getOwn(ALUNA);
      expect(profile).toMatchObject({ heightInCentimeters: 170, goal: null });
      expect(measurements).toMatchObject([{ type: WEIGHT, value: 70, dayKey: HOJE }]);
    });

    it('peso impossível não salva nada', async () => {
      await expect(
        updateProfile.execute(ALUNA, { heightInCentimeters: 170, currentWeight: 7 }),
      ).rejects.toThrow(BadRequestException);
      expect(repository.profiles.size).toBe(0);
    });
  });
});

describe('o que chega pela API', () => {
  const messagesOf = (dto: object) =>
    validateSync(dto).flatMap(({ constraints }) => Object.values(constraints ?? {}));

  it('o resumo aceita apagar com null e explica o que está fora da faixa', () => {
    const valid = plainToInstance(UpdateTraineeProfileDto, { goal: null, goalDetails: '  ' });
    expect(messagesOf(valid)).toEqual([]);
    expect(valid.goalDetails).toBeNull();

    const invalid = plainToInstance(UpdateTraineeProfileDto, { heightInCentimeters: 17 });
    expect(messagesOf(invalid)).toEqual(['A altura precisa ficar entre 100 e 250 cm.']);
  });

  it('medidas: pelo menos uma, sem repetir', () => {
    const semMedida = plainToInstance(RecordMeasurementsDto, { dayKey: HOJE, values: [] });
    const repetida = plainToInstance(RecordMeasurementsDto, {
      dayKey: HOJE,
      values: [
        { type: WEIGHT, value: 70 },
        { type: WEIGHT, value: 71 },
      ],
    });
    expect(messagesOf(semMedida)).toContain('Informe pelo menos uma medida.');
    expect(messagesOf(repetida)).toContain('Cada medida pode aparecer uma vez só.');
  });
});
