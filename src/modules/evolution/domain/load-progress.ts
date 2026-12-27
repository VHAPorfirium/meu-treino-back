import { countDaysBetween } from './training-rhythm';

const MAIN_EXERCISE_COUNT = 6;
const RECENT_DAYS = 30;

export interface LoadRecord {
  exerciseId: string;
  name: string;
  namePt: string | null;
  dayKey: string;
  /** Maior peso da sessão, em kg. */
  load: number;
}

export interface ExerciseLoadProgress {
  exerciseId: string;
  name: string;
  namePt: string | null;
  /** Um ponto por dia, do mais antigo para o mais novo. */
  points: { dayKey: string; load: number }[];
  /** O maior peso de todos veio no último mês e passou do primeiro registrado. */
  hasRecentRecord: boolean;
}

/** Carga dos exercícios principais: os que o aluno mais fez anotando o peso. */
export function calculateLoadProgress(
  records: LoadRecord[],
  todayKey: string,
): ExerciseLoadProgress[] {
  const recordsByExercise = new Map<string, LoadRecord[]>();
  for (const record of records) {
    if (!(record.load > 0)) continue;
    const exerciseRecords = recordsByExercise.get(record.exerciseId) ?? [];
    recordsByExercise.set(record.exerciseId, [...exerciseRecords, record]);
  }

  return [...recordsByExercise.values()]
    .map((exerciseRecords) => {
      const [{ exerciseId, name, namePt }] = exerciseRecords;
      const points = keepHeaviestOfEachDay(exerciseRecords);
      return {
        exerciseId,
        name,
        namePt,
        points,
        hasRecentRecord: hasRecentRecord(points, todayKey),
      };
    })
    .sort(
      (first, second) =>
        second.points.length - first.points.length ||
        lastDayOf(second).localeCompare(lastDayOf(first)),
    )
    .slice(0, MAIN_EXERCISE_COUNT);
}

function keepHeaviestOfEachDay(records: LoadRecord[]): ExerciseLoadProgress['points'] {
  const heaviestByDay = new Map<string, number>();
  for (const { dayKey, load } of records) {
    heaviestByDay.set(dayKey, Math.max(load, heaviestByDay.get(dayKey) ?? 0));
  }
  return [...heaviestByDay]
    .map(([dayKey, load]) => ({ dayKey, load }))
    .sort((first, second) => first.dayKey.localeCompare(second.dayKey));
}

function hasRecentRecord(points: ExerciseLoadProgress['points'], todayKey: string): boolean {
  const record = Math.max(...points.map(({ load }) => load));
  const firstDayAtRecord = points.find(({ load }) => load === record)!.dayKey;
  return record > points[0].load && countDaysBetween(firstDayAtRecord, todayKey) <= RECENT_DAYS;
}

const lastDayOf = ({ points }: ExerciseLoadProgress) => points[points.length - 1].dayKey;
