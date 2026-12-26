import { Exercise } from '@prisma/client';

export interface ListExercisesFilter {
  muscleGroupId?: string;
  muscleGroupName?: string;
  /** busca livre: nome, equipamento, músculo alvo ou parte do corpo */
  search?: string;
  /** filtro exato por equipamento (ex: "barbell") */
  equipment?: string;
  /** quando preenchido, inclui exercícios próprios deste personal além do catálogo global */
  viewerTrainerId?: string | null;
  /** quando true, retorna somente os exercícios próprios de `viewerTrainerId` */
  onlyOwn?: boolean;
  page?: number;
  pageSize?: number;
}

export interface CreateExerciseInput {
  externalId: string;
  name: string;
  namePt: string;
  target: string;
  targetPt: string;
  bodyPart: string;
  equipment: string | null;
  equipmentPt: string | null;
  instructions: string | null;
  muscleGroupId: string;
  createdById: string | null;
  gifUrl?: string | null;
  thumbnailUrl?: string | null;
  videoUrl?: string | null;
}

/** O bastante para reconhecer um exercício numa lista, sem as instruções. */
export type ExerciseSummary = Pick<
  Exercise,
  | 'id'
  | 'name'
  | 'namePt'
  | 'target'
  | 'targetPt'
  | 'bodyPart'
  | 'equipment'
  | 'equipmentPt'
  | 'gifUrl'
  | 'thumbnailUrl'
>;

/**
 * Página de resultados com TODA a informação necessária pra navegar sem perder
 * item nenhum: além dos itens, quantos existem no total (com os filtros aplicados),
 * quantas páginas, e se há anterior/próxima. `page` volta já ajustada ao intervalo
 * válido — pedir página 999 devolve a última, nunca uma lista vazia sem explicação.
 */
export interface PaginatedExercises {
  items: Exercise[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  hasPrev: boolean;
  hasNext: boolean;
}

export interface EquipamentoOpcao {
  /** valor canônico (inglês) — é o que vai no filtro */
  valor: string;
  /** rótulo exibido (pt-BR quando houver tradução) */
  rotulo: string;
}

export const EXERCISE_REPOSITORY = Symbol('EXERCISE_REPOSITORY');

export interface ExerciseRepository {
  findMany(filter: ListExercisesFilter): Promise<PaginatedExercises>;
  findById(id: string): Promise<Exercise | null>;
  findManyByIds(ids: string[]): Promise<Pick<Exercise, 'id' | 'createdById'>[]>;
  findMuscleGroupById(
    id: string,
  ): Promise<{ id: string; name: string; displayName: string } | null>;
  create(input: CreateExerciseInput): Promise<Exercise>;
  /** O catálogo global inteiro, sem os exercícios próprios de ninguém. */
  listCatalogSummaries(): Promise<ExerciseSummary[]>;
  /** Alternativas pré-computadas (mesmo target+bodyPart, equipamento diferente). */
  findAlternatives(exerciseId: string): Promise<Exercise[]>;
  /**
   * Equipamentos distintos do catálogo (alimenta o filtro).
   *
   * E11 — **`valor` em inglês, `rotulo` em pt**. O filtro casa com a coluna
   * canônica (`equipment`); traduzir o valor enviado quebraria a busca em
   * silêncio. O front mostra o rótulo e manda o valor.
   */
  listEquipment(viewerTrainerId?: string | null): Promise<EquipamentoOpcao[]>;
}
