import { Injectable } from '@nestjs/common';
import { OccurrenceFinder } from '../services/occurrence-finder.service';

/** O que o aluno pode remarcar deste treino agora e para quais dias. */
@Injectable()
export class ListRescheduleOptionsUseCase {
  constructor(private readonly occurrenceFinder: OccurrenceFinder) {}

  async execute(userId: string, workoutId: string) {
    const occurrences = await this.occurrenceFinder.listForWorkout(userId, workoutId);
    return {
      occurrences: occurrences
        .filter(
          ({ isStarted, targetDays, rescheduleId }) =>
            !isStarted && (targetDays.length > 0 || rescheduleId !== null),
        )
        .map(({ isStarted: _isStarted, ...occurrence }) => occurrence),
    };
  }
}
