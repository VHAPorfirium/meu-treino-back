import {
  AssignedRoutineWorkout,
  findNextScheduledDay,
  isScheduledOn,
  listOccurrences,
  Reschedule,
} from './reschedule-policy';

const TERCA = '2026-12-22';
const QUARTA = '2026-12-23';
const QUINTA = '2026-12-24';
const PROXIMA_TERCA = '2026-12-29';
const PROXIMA_QUARTA = '2026-12-30';

const pernas: AssignedRoutineWorkout = {
  id: 'pernas',
  name: 'Pernas',
  dayOfWeek: 2,
  assignedDayKey: '2026-11-01',
};
const costas = { id: 'costas', name: 'Costas', dayOfWeek: 3 };

const remarcacao = (changes: Partial<Reschedule> = {}): Reschedule => ({
  id: 'remarcacao-1',
  workoutId: 'pernas',
  originalDayKey: TERCA,
  scheduledDayKey: QUARTA,
  ...changes,
});

function ocorrencias(changes: Partial<Parameters<typeof listOccurrences>[0]> = {}) {
  return listOccurrences({
    workout: pernas,
    assignedWorkouts: [pernas, costas],
    reschedules: [],
    sessionDayKeys: [],
    todayDayKey: QUARTA,
    ...changes,
  });
}

describe('em que dia o treino cai', () => {
  it('sem remarcar, segue a rotina', () => {
    expect(isScheduledOn(pernas, TERCA, [])).toBe(true);
    expect(isScheduledOn(pernas, QUARTA, [])).toBe(false);
  });

  it('remarcado sai do dia original, entra no novo e a semana seguinte não muda', () => {
    const reschedules = [remarcacao()];
    expect(isScheduledOn(pernas, TERCA, reschedules)).toBe(false);
    expect(isScheduledOn(pernas, QUARTA, reschedules)).toBe(true);
    expect(isScheduledOn(pernas, PROXIMA_TERCA, reschedules)).toBe(true);
    expect(isScheduledOn(pernas, PROXIMA_QUARTA, reschedules)).toBe(false);
  });

  it('a remarcação de um treino não mexe em outro', () => {
    expect(isScheduledOn(costas, QUARTA, [remarcacao()])).toBe(true);
  });
});

describe('próxima vez do treino', () => {
  it('conta a partir do dia seguinte, nunca hoje', () => {
    expect(findNextScheduledDay(pernas, TERCA, [])).toBe(PROXIMA_TERCA);
    expect(findNextScheduledDay(pernas, QUARTA, [])).toBe(PROXIMA_TERCA);
    expect(findNextScheduledDay({ id: 'domingo', dayOfWeek: 0 }, '2026-12-21', [])).toBe(
      '2026-12-27',
    );
  });

  it('sem dia fixo, libera amanhã', () => {
    expect(findNextScheduledDay({ id: 'livre', dayOfWeek: null }, TERCA, [])).toBe(QUARTA);
  });

  it('se a próxima terça foi adiantada para hoje, a próxima é a outra terça', () => {
    const adiantado = remarcacao({ originalDayKey: PROXIMA_TERCA, scheduledDayKey: QUINTA });
    expect(findNextScheduledDay(pernas, QUINTA, [adiantado])).toBe('2027-01-05');
  });
});

describe('o que dá para remarcar', () => {
  it('na quarta, oferece a terça que passou e a próxima', () => {
    expect(ocorrencias().map(({ originalDayKey }) => originalDayKey)).toEqual([
      TERCA,
      PROXIMA_TERCA,
    ]);
  });

  it('a terça que passou pode ir de hoje até a véspera da próxima terça', () => {
    const [tercaPassada] = ocorrencias();
    expect(tercaPassada.targetDays.map(({ dayKey }) => dayKey)).toEqual([
      QUARTA,
      QUINTA,
      '2026-12-25',
      '2026-12-26',
      '2026-12-27',
      '2026-12-28',
    ]);
  });

  it('avisa quando o dia de destino já tem outro treino', () => {
    const [tercaPassada] = ocorrencias();
    expect(tercaPassada.targetDays[0]).toEqual({
      dayKey: QUARTA,
      otherWorkoutNames: ['Costas'],
    });
    expect(tercaPassada.targetDays[1].otherWorkoutNames).toEqual([]);
  });

  it('já remarcado: pode ir para outro dia, mas não para onde já está', () => {
    const [tercaPassada] = ocorrencias({ reschedules: [remarcacao()] });
    expect(tercaPassada).toMatchObject({
      rescheduleId: 'remarcacao-1',
      scheduledDayKey: QUARTA,
      isStarted: false,
    });
    expect(tercaPassada.targetDays.map(({ dayKey }) => dayKey)).not.toContain(QUARTA);
  });

  it('duas vezes do mesmo treino não cabem no mesmo dia', () => {
    const [, proximaTerca] = ocorrencias({
      reschedules: [remarcacao({ scheduledDayKey: '2026-12-26' })],
    });
    expect(proximaTerca.targetDays.map(({ dayKey }) => dayKey)).not.toContain('2026-12-26');
  });

  it('começado não remarca: no dia original, no novo ou como treino extra depois', () => {
    expect(ocorrencias({ sessionDayKeys: [TERCA] })[0].isStarted).toBe(true);
    expect(
      ocorrencias({ reschedules: [remarcacao()], sessionDayKeys: [QUARTA] })[0].isStarted,
    ).toBe(true);
    expect(ocorrencias({ sessionDayKeys: [QUARTA] })[0].isStarted).toBe(true);
  });

  it('treinar antes do dia novo não trava a remarcação que ainda vai acontecer', () => {
    const [tercaPassada] = ocorrencias({
      reschedules: [remarcacao({ scheduledDayKey: '2026-12-26' })],
      sessionDayKeys: [QUARTA],
    });
    expect(tercaPassada.isStarted).toBe(false);
  });

  it('não oferece um dia de antes de o aluno receber o treino', () => {
    const recebidoHoje = { ...pernas, assignedDayKey: QUARTA };
    expect(ocorrencias({ workout: recebidoHoje }).map((item) => item.originalDayKey)).toEqual([
      PROXIMA_TERCA,
    ]);
  });

  it('sem dia fixo não tem o que remarcar', () => {
    expect(ocorrencias({ workout: { ...pernas, dayOfWeek: null } })).toEqual([]);
  });

  it('se o personal mudou a rotina depois, a remarcação feita continua podendo ser desfeita', () => {
    const treinoAgoraNaSexta = { ...pernas, dayOfWeek: 5 };
    const itens = ocorrencias({ workout: treinoAgoraNaSexta, reschedules: [remarcacao()] });
    expect(itens.find(({ rescheduleId }) => rescheduleId)?.originalDayKey).toBe(TERCA);
  });
});
