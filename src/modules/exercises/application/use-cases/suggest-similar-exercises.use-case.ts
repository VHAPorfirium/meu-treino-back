import { Inject, Injectable } from '@nestjs/common';
import { CacheService, TTL } from '../../../../shared/cache/cache.service';
import {
  EXERCISE_REPOSITORY,
  ExerciseRepository,
  ExerciseSummary,
} from '../../domain/exercise.repository';
import { findSimilarExercises } from '../../domain/similar-exercises';

const SUGGESTION_LIMIT = 6;

/** Exercícios do catálogo parecidos com o que o personal está para criar. */
@Injectable()
export class SuggestSimilarExercisesUseCase {
  constructor(
    @Inject(EXERCISE_REPOSITORY)
    private readonly repo: ExerciseRepository,
    private readonly cache: CacheService,
  ) {}

  async execute(name: string): Promise<ExerciseSummary[]> {
    const catalog = await this.cache.lembrarGlobal('ex:summaries:v1', TTL.CATALOGO, () =>
      this.repo.listCatalogSummaries(),
    );
    return findSimilarExercises(name, catalog, SUGGESTION_LIMIT);
  }
}
