import { Inject, Injectable } from '@nestjs/common';
import { BodyMeasurementType } from '@prisma/client';
import { diaLocal } from '../../../../shared/time/dia-local';
import { EVOLUTION_REPOSITORY, EvolutionRepository } from '../../domain/evolution.repository';
import { UpdateTraineeProfileDto } from '../dto/update-trainee-profile.dto';
import { RecordMeasurementsUseCase } from './record-measurements.use-case';

@Injectable()
export class UpdateTraineeProfileUseCase {
  constructor(
    @Inject(EVOLUTION_REPOSITORY) private readonly evolution: EvolutionRepository,
    private readonly recordMeasurements: RecordMeasurementsUseCase,
  ) {}

  async execute(
    traineeId: string,
    { currentWeight, ...profileChanges }: UpdateTraineeProfileDto,
  ): Promise<void> {
    // o peso vem antes: se ele for recusado, nada do resumo muda
    if (currentWeight != null) {
      await this.recordMeasurements.recordOwn(traineeId, {
        dayKey: diaLocal(),
        values: [{ type: BodyMeasurementType.WEIGHT, value: currentWeight }],
      });
    }
    await this.evolution.saveProfile(traineeId, profileChanges);
  }
}
