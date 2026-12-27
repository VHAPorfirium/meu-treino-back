import { Inject, Injectable } from '@nestjs/common';
import { diaLocal, somarDias } from '../../../../shared/time/dia-local';
import { TrainerAccessService } from '../../../links/application/trainer-access.service';
import { judgeEvolution } from '../../domain/evolution-verdict';
import { EVOLUTION_REPOSITORY, EvolutionRepository } from '../../domain/evolution.repository';
import { calculateLoadProgress } from '../../domain/load-progress';
import { calculateTrainingRhythm } from '../../domain/training-rhythm';

/** Um ano de carga: mais que isso o gráfico do celular não mostra. */
const LOAD_HISTORY_DAYS = 365;

/** A evolução do aluno. É a mesma resposta para ele e para o personal dele. */
@Injectable()
export class GetEvolutionUseCase {
  constructor(
    @Inject(EVOLUTION_REPOSITORY) private readonly evolution: EvolutionRepository,
    private readonly trainerAccess: TrainerAccessService,
  ) {}

  getOwn(traineeId: string) {
    return this.buildEvolution(traineeId, traineeId);
  }

  async getOfTrainee(trainerId: string, traineeId: string) {
    await this.trainerAccess.assertActiveLink(trainerId, traineeId);
    return this.buildEvolution(traineeId, trainerId);
  }

  private async buildEvolution(traineeId: string, viewerId: string) {
    const todayKey = diaLocal();
    const [completedDayKeys, loadRecords, profile, measurements] = await Promise.all([
      this.evolution.listCompletedDayKeys(traineeId),
      this.evolution.listLoadRecords(traineeId, somarDias(todayKey, -LOAD_HISTORY_DAYS)),
      this.evolution.findProfile(traineeId),
      this.evolution.listMeasurements(traineeId),
    ]);
    const rhythm = calculateTrainingRhythm(completedDayKeys, todayKey);
    const loads = calculateLoadProgress(loadRecords, todayKey);

    return {
      todayKey,
      verdict: judgeEvolution(rhythm, loads),
      rhythm,
      loads,
      profile: {
        goal: profile?.goal ?? null,
        goalDetails: profile?.goalDetails ?? null,
        heightInCentimeters: profile?.heightInCentimeters ?? null,
        targetWeight: profile?.targetWeight ?? null,
      },
      measurements: measurements.map(({ id, type, value, dayKey, recordedById }) => ({
        id,
        type,
        value,
        dayKey,
        recordedByTrainer: recordedById !== null && recordedById !== traineeId,
        canDelete: viewerId === traineeId || recordedById === viewerId,
      })),
    };
  }
}
