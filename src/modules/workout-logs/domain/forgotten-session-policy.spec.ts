import { ExerciseStatus } from '@prisma/client';
import { hasMarkedExercise, isForgottenSession } from './forgotten-session-policy';

describe('forgotten-session-policy', () => {
  describe('isForgottenSession', () => {
    const now = new Date('2026-12-26T21:00:00Z'); // 18h em São Paulo

    it('não considera esquecida a sessão de hoje aberta há até 6 horas', () => {
      const session = { date: new Date('2026-12-26T15:00:00Z'), dayKey: '2026-12-26' };
      expect(isForgottenSession(session, now)).toBe(false);
    });

    it('considera esquecida a sessão de hoje aberta há mais de 6 horas', () => {
      const session = { date: new Date('2026-12-26T14:59:00Z'), dayKey: '2026-12-26' };
      expect(isForgottenSession(session, now)).toBe(true);
    });

    it('considera esquecida a sessão de um dia anterior, mesmo com menos de 6 horas', () => {
      const session = { date: new Date('2026-12-27T01:00:00Z'), dayKey: '2026-12-26' };
      const oneHourAfterMidnight = new Date('2026-12-27T04:00:00Z');
      expect(isForgottenSession(session, oneHourAfterMidnight)).toBe(true);
    });

    it('usa o dia do app, não o do servidor: 22h em São Paulo ainda é o mesmo dia', () => {
      const session = { date: new Date('2026-12-26T23:00:00Z'), dayKey: '2026-12-26' };
      const tenAtNight = new Date('2026-12-27T01:00:00Z');
      expect(isForgottenSession(session, tenAtNight)).toBe(false);
    });
  });

  describe('hasMarkedExercise', () => {
    it.each([ExerciseStatus.DONE, ExerciseStatus.REPLACED, ExerciseStatus.SKIPPED])(
      'conta %s como marcação',
      (status) => {
        expect(hasMarkedExercise([{ status, setsCompleted: null }])).toBe(true);
      },
    );

    it('conta exercício parcial com pelo menos uma série', () => {
      expect(
        hasMarkedExercise([{ status: ExerciseStatus.IN_PROGRESS, setsCompleted: 1 }]),
      ).toBe(true);
    });

    it('não conta sessão vazia nem exercício com todas as séries desmarcadas', () => {
      expect(hasMarkedExercise([])).toBe(false);
      expect(
        hasMarkedExercise([{ status: ExerciseStatus.IN_PROGRESS, setsCompleted: 0 }]),
      ).toBe(false);
    });
  });
});
