import { Module } from '@nestjs/common';
import { ProgressPhotosController } from './progress-photos.controller';
import {
  CreatePhotoUseCase,
  DeletePhotoUseCase,
  ListPhotosUseCase,
  OpenPhotoFileUseCase,
} from './application/use-cases/progress-photos.use-cases';

@Module({
  controllers: [ProgressPhotosController],
  providers: [CreatePhotoUseCase, ListPhotosUseCase, OpenPhotoFileUseCase, DeletePhotoUseCase],
})
export class ProgressPhotosModule {}
