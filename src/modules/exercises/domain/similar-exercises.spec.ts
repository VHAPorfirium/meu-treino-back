import { findSimilarExercises } from './similar-exercises';

const exercise = (namePt: string | null, name: string, targetPt: string, equipmentPt: string) => ({
  namePt,
  name,
  targetPt,
  equipmentPt,
});

const CATALOG = [
  exercise('Supino reto com barra', 'barbell bench press', 'Peitoral', 'Barra'),
  exercise('Supino reto com halteres', 'dumbbell bench press', 'Peitoral', 'Halter'),
  exercise('Supino inclinado com halteres', 'dumbbell incline bench press', 'Peitoral', 'Halter'),
  exercise('Crucifixo sentado na máquina', 'lever seated fly', 'Peitoral', 'Máquina articulada'),
  exercise(
    'Agachamento unilateral perna com halteres',
    'dumbbell single leg split squat',
    'Quadríceps',
    'Halter',
  ),
  exercise('Agachamento completo com barra', 'barbell full squat', 'Glúteos', 'Barra'),
  exercise(
    'Abdução de quadril sentado na máquina',
    'lever seated hip abduction',
    'Abdutores',
    'Máquina articulada',
  ),
  exercise(
    'Adução de quadril sentado na máquina',
    'lever seated hip adduction',
    'Adutores',
    'Máquina articulada',
  ),
  exercise('Remada curvada com barra', 'barbell bent over row', 'Costas', 'Barra'),
  exercise('Rosca inversa com barra', 'barbell reverse curl', 'Bíceps', 'Barra'),
  exercise('Puxada alta na polia', 'cable pulldown', 'Dorsais', 'Polia'),
  exercise(null, 'gironda sternum chin', 'Dorsais', 'Peso do corpo'),
];

const suggestNames = (typedName: string) =>
  findSimilarExercises(typedName, CATALOG, 5).map(({ namePt, name }) => namePt ?? name);

describe('exercícios do catálogo parecidos com o nome digitado', () => {
  it('acha sem acento, em outra ordem e no plural', () => {
    expect(suggestNames('SUPINO halteres reto')[0]).toBe('Supino reto com halteres');
    expect(suggestNames('abducao quadril')[0]).toBe('Abdução de quadril sentado na máquina');
  });

  it('acha enquanto a pessoa ainda está digitando', () => {
    expect(suggestNames('remad')).toEqual(['Remada curvada com barra']);
    expect(suggestNames('supino re')[0]).toContain('Supino');
  });

  it('perdoa uma letra errada', () => {
    expect(suggestNames('supno reto com barra')[0]).toBe('Supino reto com barra');
  });

  it('conhece o nome que se usa na academia', () => {
    expect(suggestNames('Agachamento búlgaro')[0]).toBe(
      'Agachamento unilateral perna com halteres',
    );
    expect(suggestNames('Peck deck')[0]).toBe('Crucifixo sentado na máquina');
    expect(suggestNames('Pulley frente')[0]).toBe('Puxada alta na polia');
  });

  it('não confunde abdutora com adutora', () => {
    expect(suggestNames('Cadeira abdutora')[0]).toContain('Abdução');
    expect(suggestNames('Cadeira adutora')[0]).toContain('Adução');
  });

  it('acha pelo inglês o que ainda não foi traduzido', () => {
    expect(suggestNames('sternum chin')).toEqual(['gironda sternum chin']);
  });

  it('não sugere nada quando nada se parece', () => {
    expect(suggestNames('Mobilidade torácica')).toEqual([]);
    expect(suggestNames('  ')).toEqual([]);
    expect(suggestNames('xy')).toEqual([]);
  });

  it('músculo e equipamento em comum não bastam', () => {
    expect(suggestNames('Peitoral barra')).not.toContain('Crucifixo sentado na máquina');
  });

  it('respeita o limite', () => {
    expect(findSimilarExercises('supino', CATALOG, 2)).toHaveLength(2);
  });
});
