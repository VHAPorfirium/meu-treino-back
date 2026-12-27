import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { diaLocal, somarDias } from '../../../../shared/time/dia-local';
import { TrainerAccessService } from '../../../links/application/trainer-access.service';
import { describeMeasurementProblem } from '../../domain/body-measurement';
import { EVOLUTION_REPOSITORY, EvolutionRepository } from '../../domain/evolution.repository';
import { RecordMeasurementsDto } from '../dto/record-measurements.dto';

@Injectable()
export class RecordMeasurementsUseCase {
  constructor(
    @Inject(EVOLUTION_REPOSITORY) private readonly evolution: EvolutionRepository,
    private readonly trainerAccess: TrainerAccessService,
  ) {}

  recordOwn(traineeId: string, input: RecordMeasurementsDto): Promise<void> {
    return this.record(traineeId, traineeId, input);
  }

  async recordForTrainee(
    trainerId: string,
    traineeId: string,
    input: RecordMeasurementsDto,
  ): Promise<void> {
    await this.trainerAccess.assertActiveLink(trainerId, traineeId);
    return this.record(traineeId, trainerId, input);
  }

  private record(
    traineeId: string,
    recordedById: string,
    { dayKey, values }: RecordMeasurementsDto,
  ): Promise<void> {
    if (!isRealDay(dayKey)) throw new BadRequestException('Esse dia não existe.');
    if (dayKey > diaLocal()) {
      throw new BadRequestException('A data da medida não pode ser no futuro.');
    }
    const problem = values.map(describeMeasurementProblem).find((message) => message !== null);
    if (problem) throw new BadRequestException(problem);

    return this.evolution.saveMeasurements({ traineeId, recordedById, dayKey, values });
  }
}

/** 31 de fevereiro passa no formato, mas vira outro dia ao ser lido. */
const isRealDay = (dayKey: string) => somarDias(dayKey, 0) === dayKey;
