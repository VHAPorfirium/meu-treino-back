import { Inject, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { Role } from '@prisma/client';
import {
  EXERCISE_REPOSITORY,
  ExerciseRepository,
} from '../../domain/exercise.repository';
import {
  FAVORITE_EXERCISE_REPOSITORY,
  FavoriteExerciseRepository,
} from '../../domain/favorite-exercise.repository';

@Injectable()
export class ListFavoriteExercisesUseCase {
  constructor(
    @Inject(FAVORITE_EXERCISE_REPOSITORY)
    private readonly favoriteExerciseRepository: FavoriteExerciseRepository,
  ) {}

  execute(userId: string) {
    return this.favoriteExerciseRepository.listFavoriteExercises(userId);
  }
}

@Injectable()
export class AddFavoriteExerciseUseCase {
  constructor(
    @Inject(FAVORITE_EXERCISE_REPOSITORY)
    private readonly favoriteExerciseRepository: FavoriteExerciseRepository,
    @Optional()
    @Inject(EXERCISE_REPOSITORY)
    private readonly exercises?: ExerciseRepository,
  ) {}

  async execute(userId: string, exerciseId: string, actorRole?: Role) {
    if (this.exercises) {
      const exercise = await this.exercises.findById(exerciseId);
      if (
        !exercise ||
        (exercise.createdById &&
          actorRole === Role.PERSONAL &&
          exercise.createdById !== userId)
      ) {
        throw new NotFoundException('Exercício não encontrado');
      }
    } else if (!(await this.favoriteExerciseRepository.exerciseExists(exerciseId))) {
      throw new NotFoundException('Exercício não encontrado');
    }
    await this.favoriteExerciseRepository.addFavorite(userId, exerciseId);
    return { favorite: true };
  }
}

@Injectable()
export class RemoveFavoriteExerciseUseCase {
  constructor(
    @Inject(FAVORITE_EXERCISE_REPOSITORY)
    private readonly favoriteExerciseRepository: FavoriteExerciseRepository,
  ) {}

  async execute(userId: string, exerciseId: string) {
    await this.favoriteExerciseRepository.removeFavorite(userId, exerciseId);
    return { favorite: false };
  }
}
