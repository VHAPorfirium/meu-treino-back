import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { TrainerAccessService } from '../../../links/application/trainer-access.service';
import { EVOLUTION_REPOSITORY, EvolutionRepository } from '../../domain/evolution.repository';

/** O aluno apaga qualquer medida dele; o personal, só as que ele mesmo registrou. */
@Injectable()
export class DeleteMeasurementUseCase {
  constructor(
    @Inject(EVOLUTION_REPOSITORY) private readonly evolution: EvolutionRepository,
    private readonly trainerAccess: TrainerAccessService,
  ) {}

  async execute(actorId: string, measurementId: string): Promise<void> {
    const measurement = await this.evolution.findMeasurement(measurementId);
    if (!measurement) throw new NotFoundException('Medida não encontrada');

    if (measurement.userId !== actorId) {
      // para quem não registrou, a medida "não existe"
      if (measurement.recordedById !== actorId) {
        throw new NotFoundException('Medida não encontrada');
      }
      await this.trainerAccess.assertActiveLink(actorId, measurement.userId);
    }
    await this.evolution.deleteMeasurement(measurementId);
  }
}
