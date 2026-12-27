import type { ExerciseLoadProgress } from './load-progress';
import type { TrainingRhythm } from './training-rhythm';

const SESSIONS_TO_COMPARE = 4;
const PAUSE_IN_DAYS = 14;

/** A resposta para "estou evoluindo?", na ordem em que é decidida. */
export type EvolutionVerdict =
  /** Nenhum treino concluído ainda. */
  | 'not-started'
  /** Duas semanas sem treinar: o resto pode esperar. */
  | 'paused'
  /** Poucos treinos para afirmar qualquer coisa. */
  | 'starting'
  | 'improving'
  | 'slowing'
  | 'steady';

export function judgeEvolution(
  rhythm: TrainingRhythm,
  loads: ExerciseLoadProgress[],
): EvolutionVerdict {
  if (rhythm.daysSinceLastTraining === null) return 'not-started';
  if (rhythm.daysSinceLastTraining >= PAUSE_IN_DAYS) return 'paused';
  if (rhythm.totalSessions < SESSIONS_TO_COMPARE) return 'starting';

  const { month } = rhythm;
  const sessionChange =
    month.comparison === 'ready' ? month.sessions - month.previousSamePeriodSessions : 0;
  // peso novo no mês vale como evolução mesmo com um treino a menos
  if (sessionChange > 0 || loads.some(({ hasRecentRecord }) => hasRecentRecord)) return 'improving';
  return sessionChange < 0 ? 'slowing' : 'steady';
}
