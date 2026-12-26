import { Module } from '@nestjs/common';
import { ExercisesController } from './exercises.controller';
import { EXERCISE_REPOSITORY } from './domain/exercise.repository';
import { PrismaExerciseRepository } from './infrastructure/prisma-exercise.repository';
import { CreateExerciseUseCase } from './application/use-cases/create-exercise.use-case';
import {
  ListEquipmentUseCase,
  ListExercisesUseCase,
} from './application/use-cases/list-exercises.use-case';
import { GetAlternativesUseCase } from './application/use-cases/get-alternatives.use-case';
import { GetExerciseUseCase } from './application/use-cases/get-exercise.use-case';
import {
  AddFavoriteExerciseUseCase,
  ListFavoriteExercisesUseCase,
  RemoveFavoriteExerciseUseCase,
} from './application/use-cases/favorite-exercises.use-cases';
import {
  DeleteOwnExerciseUseCase,
  ListOwnExerciseWorkoutsUseCase,
  UpdateOwnExerciseUseCase,
} from './application/use-cases/own-exercise.use-cases';
import { SuggestSimilarExercisesUseCase } from './application/use-cases/suggest-similar-exercises.use-case';
import { ExerciseMediaService } from './application/exercise-media.service';
import { OWN_EXERCISE_REPOSITORY } from './domain/own-exercise.repository';
import { PrismaOwnExerciseRepository } from './infrastructure/prisma-own-exercise.repository';
import { FAVORITE_EXERCISE_REPOSITORY } from './domain/favorite-exercise.repository';
import { PrismaFavoriteExerciseRepository } from './infrastructure/prisma-favorite-exercise.repository';

@Module({
  controllers: [ExercisesController],
  providers: [
    { provide: EXERCISE_REPOSITORY, useClass: PrismaExerciseRepository },
    ListExercisesUseCase,
    ListEquipmentUseCase,
    CreateExerciseUseCase,
    GetAlternativesUseCase,
    GetExerciseUseCase,
    { provide: FAVORITE_EXERCISE_REPOSITORY, useClass: PrismaFavoriteExerciseRepository },
    ListFavoriteExercisesUseCase,
    AddFavoriteExerciseUseCase,
    RemoveFavoriteExerciseUseCase,
    { provide: OWN_EXERCISE_REPOSITORY, useClass: PrismaOwnExerciseRepository },
    ExerciseMediaService,
    SuggestSimilarExercisesUseCase,
    UpdateOwnExerciseUseCase,
    ListOwnExerciseWorkoutsUseCase,
    DeleteOwnExerciseUseCase,
  ],
  exports: [EXERCISE_REPOSITORY],
})
export class ExercisesModule {}
