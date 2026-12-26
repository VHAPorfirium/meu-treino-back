/** O mínimo de um exercício para comparar com o nome que a pessoa está digitando. */
export interface ComparableExercise {
  name: string;
  namePt: string | null;
  targetPt: string | null;
  equipmentPt: string | null;
}

/** Abaixo disto a sugestão mais atrapalha do que ajuda. */
const MINIMUM_SCORE = 0.5;
/** Quanto pesa cobrir o que foi digitado; o resto é não sobrar palavra no nome do catálogo. */
const TYPED_COVERAGE_WEIGHT = 0.75;
/** Palavra que só aparece no músculo ou no equipamento vale menos que no nome. */
const DETAIL_MATCH_VALUE = 0.6;
/** Palavra que o catálogo não tem pesa como uma que está em 2% dele, para não zerar o resto. */
const UNKNOWN_WORD_SHARE = 0.02;
const SHORTEST_UNFINISHED_WORD = 3;
const SHORTEST_WORD_WITH_TYPO = 4;

const IGNORED_WORDS = new Set(
  'a o e as os ao aos da das de do dos em na nas no nos com para por pra pro um uma the with on and of to grau graus'.split(
    ' ',
  ),
);

/** Como se fala na academia e como está no catálogo, já sem acento e no singular. */
const CATALOG_TERMS: Record<string, string> = {
  'abdominal infra': 'abdominal inverso',
  'cadeira abdutora': 'abducao quadril maquina',
  'cadeira adutora': 'aducao quadril maquina',
  'caminhada fazendeiro': 'farmer walk',
  'cross over': 'crucifixo polia',
  'desenvolvimento ombro': 'desenvolvimento',
  'elevacao pelvica': 'ponte gluteo',
  'face pull': 'remada deltoide posterior polia',
  'hip thrust': 'ponte gluteo',
  'peck deck': 'crucifixo maquina',
  'pec deck': 'crucifixo maquina',
  'pulley frente': 'puxada alta',
  'pulley frontal': 'puxada alta',
  'puxada frente': 'puxada alta',
  'puxada frontal': 'puxada alta',
  'puxador frente': 'puxada alta',
  aparelho: 'maquina',
  articulado: 'maquina',
  avanco: 'afundo',
  bike: 'bicicleta',
  bulgaro: 'unilateral perna',
  cabo: 'polia',
  cross: 'polia',
  crossover: 'crucifixo polia',
  esteira: 'treadmill',
  gemeo: 'panturrilha',
  haltere: 'halter',
  livre: 'completo barra',
  lunge: 'afundo',
  passada: 'afundo',
  pulley: 'polia',
  serrote: 'remada unilateral halter',
  voador: 'crucifixo maquina',
};
/** "Pulley frente" precisa ser trocado antes de "pulley". */
const LONGEST_FIRST_TERMS = Object.entries(CATALOG_TERMS).sort(
  ([firstTerm], [secondTerm]) => secondTerm.length - firstTerm.length,
);

/** Exercícios parecidos com o nome digitado, do mais parecido para o menos. */
export function findSimilarExercises<Item extends ComparableExercise>(
  typedName: string,
  exercises: Item[],
  limit: number,
): Item[] {
  const typedWords = splitWords(typedName);
  if (typedWords.length === 0) return [];

  const candidates = exercises.map((exercise) => ({
    exercise,
    // em português e em inglês: vale o nome que ficar mais parecido
    names: [splitWords(exercise.namePt ?? ''), splitWords(exercise.name)],
    details: splitWords(`${exercise.targetPt ?? ''} ${exercise.equipmentPt ?? ''}`),
  }));
  const rarityOf = measureRarity(candidates.map(({ names }) => names.flat()));
  const catalogWords = new Set(
    candidates.flatMap(({ names, details }) => [...names.flat(), ...details]),
  );
  const search = typedWords
    // "supino re": as duas letras de "reto" ainda não dizem nada, vale só "supino"
    .filter((word) => word.length >= SHORTEST_UNFINISHED_WORD || catalogWords.has(word))
    .map((word) => ({
      rarity: rarityOf(word),
      acceptedWords: findAcceptedWords(word, catalogWords),
    }));
  if (search.length === 0) return [];

  return candidates
    .map(({ exercise, names, details }) => ({
      exercise,
      score: Math.max(...names.map((nameWords) => scoreName(search, nameWords, details, rarityOf))),
    }))
    .filter(({ score }) => score >= MINIMUM_SCORE)
    .sort((first, second) => second.score - first.score)
    .slice(0, limit)
    .map(({ exercise }) => exercise);
}

function splitWords(text: string): string[] {
  const singularWords = text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word && !IGNORED_WORDS.has(word))
    .map((word) => (word.length > 3 ? word.replace(/s$/, '') : word));

  const sentence = LONGEST_FIRST_TERMS.reduce(
    (current, [spokenTerm, catalogTerm]) => current.replace(` ${spokenTerm} `, ` ${catalogTerm} `),
    ` ${singularWords.join(' ')} `,
  );
  return [...new Set(sentence.trim().split(' ').filter(Boolean).map(removeGender))];
}

/** "Inclinada" e "inclinado" são a mesma palavra aqui. */
function removeGender(word: string): string {
  return word.length > 3 ? word.replace(/[ao]$/, '') : word;
}

/** A própria palavra. Se o catálogo não a conhece, as que ela pode virar ou que quase são ela. */
function findAcceptedWords(typedWord: string, catalogWords: Set<string>): Set<string> {
  if (catalogWords.has(typedWord)) return new Set([typedWord]);
  return new Set(
    [...catalogWords].filter(
      (catalogWord) =>
        catalogWord.startsWith(typedWord) || differsByOneLetter(typedWord, catalogWord),
    ),
  );
}

function differsByOneLetter(first: string, second: string): boolean {
  const [shorter, longer] = first.length <= second.length ? [first, second] : [second, first];
  if (shorter.length < SHORTEST_WORD_WITH_TYPO || longer.length - shorter.length > 1) return false;
  let position = 0;
  while (position < shorter.length && shorter[position] === longer[position]) position += 1;
  const restOfLonger = longer.slice(position + 1);
  return restOfLonger === shorter.slice(position) || restOfLonger === shorter.slice(position + 1);
}

function scoreName(
  search: { rarity: number; acceptedWords: Set<string> }[],
  nameWords: string[],
  detailWords: string[],
  rarityOf: (word: string) => number,
): number {
  let typedTotal = 0;
  let typedCovered = 0;
  for (const { rarity, acceptedWords } of search) {
    typedTotal += rarity;
    if (nameWords.some((word) => acceptedWords.has(word))) typedCovered += rarity;
    else if (detailWords.some((word) => acceptedWords.has(word)))
      typedCovered += rarity * DETAIL_MATCH_VALUE;
  }

  let nameTotal = 0;
  let nameCovered = 0;
  for (const nameWord of nameWords) {
    nameTotal += rarityOf(nameWord);
    if (search.some(({ acceptedWords }) => acceptedWords.has(nameWord)))
      nameCovered += rarityOf(nameWord);
  }
  // só músculo e equipamento em comum não faz dois exercícios parecidos
  if (nameCovered === 0) return 0;

  return (
    (typedCovered / typedTotal) * TYPED_COVERAGE_WEIGHT +
    (nameCovered / nameTotal) * (1 - TYPED_COVERAGE_WEIGHT)
  );
}

/** "Remada" diz mais sobre o exercício do que "barra", que está em centenas de nomes. */
function measureRarity(wordsByExercise: string[][]): (word: string) => number {
  const occurrences = new Map<string, number>();
  for (const words of wordsByExercise) {
    for (const word of new Set(words)) occurrences.set(word, (occurrences.get(word) ?? 0) + 1);
  }
  const exerciseCount = wordsByExercise.length;
  return (word) =>
    Math.log(1 + exerciseCount / (occurrences.get(word) ?? exerciseCount * UNKNOWN_WORD_SHARE));
}
