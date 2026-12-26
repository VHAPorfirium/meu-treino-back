import { diaDaSemanaDaChave, diaDaSemanaLocal, diaLocal, somarDias } from './dia-local';

/**
 * O E9 depende inteiramente disto estar certo. O servidor roda em UTC e a aluna
 * treina no Brasil: um treino das 22h39 de segunda é 01h39 de TERÇA em UTC. Se
 * essas conversões escorregarem, o bloqueio "já treinou hoje" abre sozinho toda
 * noite por volta das 21h — justamente no horário em que ela treina.
 */
const TZ = 'America/Sao_Paulo';

describe('dia local vs. dia UTC do servidor', () => {
  it('a sessão real da Ninfa (22h39 BRT de seg) conta como SEGUNDA, não terça', () => {
    const instante = new Date('2026-09-15T01:39:00Z'); // 22h39 de 14/09 em BRT
    expect(diaLocal(instante, TZ)).toBe('2026-09-14');
    expect(diaDaSemanaLocal(instante, TZ)).toBe(1); // segunda
  });

  it('meia-noite e um minuto local já é o dia novo', () => {
    const instante = new Date('2026-09-15T03:01:00Z'); // 00h01 de 15/09 em BRT
    expect(diaLocal(instante, TZ)).toBe('2026-09-15');
  });

  it('23h59 UTC ainda é o MESMO dia local (20h59)', () => {
    const instante = new Date('2026-09-14T23:59:00Z');
    expect(diaLocal(instante, TZ)).toBe('2026-09-14');
  });
});

describe('contas com a chave do dia', () => {
  it('atravessa a virada do mês e do ano', () => {
    expect(somarDias('2026-09-30', 1)).toBe('2026-10-01');
    expect(somarDias('2026-12-31', 1)).toBe('2027-01-01');
  });

  it('diz o dia da semana sem depender do fuso do servidor', () => {
    expect(diaDaSemanaDaChave('2026-12-22')).toBe(2);
    expect(diaDaSemanaDaChave('2026-12-27')).toBe(0);
  });
});
