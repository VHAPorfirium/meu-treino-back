import { Module } from '@nestjs/common';
import { DeleteMeasurementUseCase } from './application/use-cases/delete-measurement.use-case';
import { GetEvolutionUseCase } from './application/use-cases/get-evolution.use-case';
import { RecordMeasurementsUseCase } from './application/use-cases/record-measurements.use-case';
import { UpdateTraineeProfileUseCase } from './application/use-cases/update-trainee-profile.use-case';
import { EVOLUTION_REPOSITORY } from './domain/evolution.repository';
import { EvolutionController } from './evolution.controller';
import { PrismaEvolutionRepository } from './infrastructure/prisma-evolution.repository';

@Module({
  controllers: [EvolutionController],
  providers: [
    { provide: EVOLUTION_REPOSITORY, useClass: PrismaEvolutionRepository },
    GetEvolutionUseCase,
    UpdateTraineeProfileUseCase,
    RecordMeasurementsUseCase,
    DeleteMeasurementUseCase,
  ],
})
export class EvolutionModule {}
