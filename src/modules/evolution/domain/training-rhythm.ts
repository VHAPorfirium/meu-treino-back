import { inicioDaSemanaLocal, somarDias } from '../../../shared/time/dia-local';

const WEEKS_IN_CHART = 8;
const DAYS_IN_WEEK = 7;
/** Antes disso, um treino a mais ou a menos muda tudo: comparar só confundiria. */
const FIRST_COMPARABLE_DAY = 8;

export type MonthComparisonStatus =
  /** O aluno começou neste mês: não há com o que comparar. */
  | 'first-month'
  /** O mês mal começou. */
  | 'too-early'
  | 'ready';

export interface TrainingRhythm {
  totalSessions: number;
  firstDayKey: string | null;
  lastDayKey: string | null;
  daysSinceLastTraining: number | null;
  /** Semanas seguidas com pelo menos um treino. A atual só conta depois do primeiro. */
  streakInWeeks: number;
  bestStreakInWeeks: number;
  month: {
    monthKey: string;
    sessions: number;
    previousMonthKey: string;
    /** O mês anterior inteiro. */
    previousMonthSessions: number;
    /** O mês anterior só até o mesmo dia: é a comparação justa. */
    previousSamePeriodSessions: number;
    comparison: MonthComparisonStatus;
  };
  weeks: { weekStartKey: string; trainedDays: number }[];
}

/** Frequência e sequência a partir do dia local de cada treino concluído. */
export function calculateTrainingRhythm(
  completedDayKeys: string[],
  todayKey: string,
): TrainingRhythm {
  const sortedDayKeys = [...completedDayKeys].sort();
  const firstDayKey = sortedDayKeys[0] ?? null;
  const lastDayKey = sortedDayKeys[sortedDayKeys.length - 1] ?? null;
  const trainedDaysByWeek = countTrainedDaysByWeek(sortedDayKeys);
  const currentWeekKey = inicioDaSemanaLocal(todayKey);

  return {
    totalSessions: sortedDayKeys.length,
    firstDayKey,
    lastDayKey,
    daysSinceLastTraining: lastDayKey === null ? null : countDaysBetween(lastDayKey, todayKey),
    streakInWeeks: countCurrentStreak(trainedDaysByWeek, currentWeekKey),
    bestStreakInWeeks: countBestStreak(trainedDaysByWeek),
    month: compareMonths(sortedDayKeys, firstDayKey, todayKey),
    weeks: Array.from({ length: WEEKS_IN_CHART }, (_, index) => {
      const weeksAgo = WEEKS_IN_CHART - 1 - index;
      const weekStartKey = somarDias(currentWeekKey, -weeksAgo * DAYS_IN_WEEK);
      return { weekStartKey, trainedDays: trainedDaysByWeek.get(weekStartKey) ?? 0 };
    }),
  };
}

export function countDaysBetween(startKey: string, endKey: string): number {
  return Math.round((Date.parse(endKey) - Date.parse(startKey)) / (24 * 60 * 60 * 1000));
}

function countTrainedDaysByWeek(dayKeys: string[]): Map<string, number> {
  const trainedDaysByWeek = new Map<string, number>();
  for (const dayKey of new Set(dayKeys)) {
    const weekStartKey = inicioDaSemanaLocal(dayKey);
    trainedDaysByWeek.set(weekStartKey, (trainedDaysByWeek.get(weekStartKey) ?? 0) + 1);
  }
  return trainedDaysByWeek;
}

function countCurrentStreak(trainedDaysByWeek: Map<string, number>, currentWeekKey: string) {
  // a semana ainda não acabou: não ter treinado nela não quebra a sequência
  let weekKey = trainedDaysByWeek.has(currentWeekKey)
    ? currentWeekKey
    : somarDias(currentWeekKey, -DAYS_IN_WEEK);
  let streak = 0;
  while (trainedDaysByWeek.has(weekKey)) {
    streak += 1;
    weekKey = somarDias(weekKey, -DAYS_IN_WEEK);
  }
  return streak;
}

function countBestStreak(trainedDaysByWeek: Map<string, number>): number {
  let bestStreak = 0;
  let streak = 0;
  for (const weekKey of [...trainedDaysByWeek.keys()].sort()) {
    streak = trainedDaysByWeek.has(somarDias(weekKey, -DAYS_IN_WEEK)) ? streak + 1 : 1;
    bestStreak = Math.max(bestStreak, streak);
  }
  return bestStreak;
}

function compareMonths(
  dayKeys: string[],
  firstDayKey: string | null,
  todayKey: string,
): TrainingRhythm['month'] {
  const monthKey = monthOf(todayKey);
  const previousMonthKey = monthOf(somarDias(`${monthKey}-01`, -1));
  const dayOfMonth = todayKey.slice(8);
  const previousMonthDays = dayKeys.filter((dayKey) => monthOf(dayKey) === previousMonthKey);

  let comparison: MonthComparisonStatus = 'ready';
  if (!firstDayKey || monthOf(firstDayKey) === monthKey) comparison = 'first-month';
  else if (Number(dayOfMonth) < FIRST_COMPARABLE_DAY) comparison = 'too-early';

  return {
    monthKey,
    sessions: dayKeys.filter((dayKey) => monthOf(dayKey) === monthKey).length,
    previousMonthKey,
    previousMonthSessions: previousMonthDays.length,
    previousSamePeriodSessions: previousMonthDays.filter((dayKey) => dayKey.slice(8) <= dayOfMonth)
      .length,
    comparison,
  };
}

const monthOf = (dayKey: string) => dayKey.slice(0, 7);
