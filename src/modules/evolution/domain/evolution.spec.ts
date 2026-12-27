import { judgeEvolution } from './evolution-verdict';
import { calculateLoadProgress, LoadRecord } from './load-progress';
import { calculateTrainingRhythm } from './training-rhythm';

// domingo; a semana dele começou na segunda, 14
const HOJE = '2026-12-20';

const carga = (dayKey: string, load: number, exerciseId = 'supino'): LoadRecord => ({
  exerciseId,
  name: exerciseId,
  namePt: null,
  dayKey,
  load,
});

describe('ritmo de treino', () => {
  it('aluno novo: tudo zerado, sem mês para comparar', () => {
    const rhythm = calculateTrainingRhythm([], HOJE);
    expect(rhythm).toMatchObject({
      totalSessions: 0,
      firstDayKey: null,
      daysSinceLastTraining: null,
      streakInWeeks: 0,
      bestStreakInWeeks: 0,
      month: { sessions: 0, previousMonthSessions: 0, comparison: 'first-month' },
    });
    expect(rhythm.weeks).toHaveLength(8);
    expect(rhythm.weeks[7]).toEqual({ weekStartKey: '2026-12-14', trainedDays: 0 });
  });

  it('conta as semanas seguidas, incluindo a atual', () => {
    const rhythm = calculateTrainingRhythm(['2026-12-01', '2026-12-08', '2026-12-16'], HOJE);
    expect(rhythm.streakInWeeks).toBe(3);
  });

  it('semana atual ainda sem treino não quebra a sequência', () => {
    expect(calculateTrainingRhythm(['2026-12-01', '2026-12-08'], '2026-12-15').streakInWeeks).toBe(
      2,
    );
  });

  it('uma semana inteira parada zera a sequência e guarda a melhor', () => {
    const rhythm = calculateTrainingRhythm(['2026-11-10', '2026-11-17', '2026-12-01'], HOJE);
    expect(rhythm.streakInWeeks).toBe(0);
    expect(rhythm.bestStreakInWeeks).toBe(2);
  });

  it('dois treinos no mesmo dia: dois treinos no mês, um dia na semana', () => {
    const rhythm = calculateTrainingRhythm(['2026-12-16', '2026-12-16'], HOJE);
    expect(rhythm.month.sessions).toBe(2);
    expect(rhythm.weeks[7].trainedDays).toBe(1);
  });

  it('compara com o mês anterior só até o mesmo dia', () => {
    const rhythm = calculateTrainingRhythm(
      [
        '2026-11-05',
        '2026-11-20',
        '2026-11-21',
        '2026-11-28',
        '2026-12-02',
        '2026-12-10',
        '2026-12-18',
      ],
      HOJE,
    );
    expect(rhythm.month).toEqual({
      monthKey: '2026-12',
      sessions: 3,
      previousMonthKey: '2026-11',
      previousMonthSessions: 4,
      previousSamePeriodSessions: 2,
      comparison: 'ready',
    });
  });

  it('nos primeiros dias do mês ainda não compara', () => {
    const { month } = calculateTrainingRhythm(['2026-12-20'], '2027-01-03');
    expect(month).toMatchObject({ previousMonthKey: '2026-12', comparison: 'too-early' });
  });
});

describe('carga por exercício', () => {
  it('um ponto por dia, com o maior peso, em ordem', () => {
    const [supino] = calculateLoadProgress(
      [carga('2026-12-10', 40), carga('2026-12-03', 30), carga('2026-12-10', 45)],
      HOJE,
    );
    expect(supino.points).toEqual([
      { dayKey: '2026-12-03', load: 30 },
      { dayKey: '2026-12-10', load: 45 },
    ]);
    expect(supino.hasRecentRecord).toBe(true);
  });

  it('principais são os mais registrados, no máximo seis', () => {
    const records = ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((id) => carga('2026-12-01', 10, id));
    const loads = calculateLoadProgress([...records, carga('2026-12-08', 12, 'g')], HOJE);
    expect(loads).toHaveLength(6);
    expect(loads[0].exerciseId).toBe('g');
  });

  it('recorde antigo ou repetido não é novidade', () => {
    const [antigo] = calculateLoadProgress(
      [carga('2026-09-01', 30), carga('2026-10-01', 50), carga('2026-12-18', 50)],
      HOJE,
    );
    const [unico] = calculateLoadProgress([carga('2026-12-18', 50)], HOJE);
    expect(antigo.hasRecentRecord).toBe(false);
    expect(unico.hasRecentRecord).toBe(false);
  });

  it('peso zerado não vira ponto', () => {
    expect(calculateLoadProgress([carga('2026-12-01', 0)], HOJE)).toEqual([]);
  });
});

describe('estou evoluindo?', () => {
  const julgar = (dayKeys: string[], records: LoadRecord[] = []) =>
    judgeEvolution(calculateTrainingRhythm(dayKeys, HOJE), calculateLoadProgress(records, HOJE));

  const NOVEMBRO = ['2026-11-03', '2026-11-10', '2026-11-17'];

  it('nunca treinou', () => expect(julgar([])).toBe('not-started'));
  it('duas semanas parado', () => expect(julgar([...NOVEMBRO, '2026-12-06'])).toBe('paused'));
  it('poucos treinos ainda', () => expect(julgar(['2026-12-18'])).toBe('starting'));

  it('mais treinos que no mesmo período do mês passado', () => {
    const dezembro = ['2026-12-01', '2026-12-08', '2026-12-15', '2026-12-18'];
    expect(julgar([...NOVEMBRO, ...dezembro])).toBe('improving');
  });

  it('mesmo número de treinos', () => {
    expect(julgar([...NOVEMBRO, '2026-12-01', '2026-12-08', '2026-12-15'])).toBe('steady');
  });

  it('menos treinos, a não ser que a carga tenha subido', () => {
    const dayKeys = [...NOVEMBRO, '2026-12-08', '2026-12-15'];
    expect(julgar(dayKeys)).toBe('slowing');
    expect(julgar(dayKeys, [carga('2026-11-10', 30), carga('2026-12-15', 35)])).toBe('improving');
  });
});
