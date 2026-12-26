import { Exercise } from '@prisma/client';

export const OWN_EXERCISE_REPOSITORY = Symbol('OWN_EXERCISE_REPOSITORY');

export type OwnExerciseChanges = Partial<
  Pick<
    Exercise,
    | 'name'
    | 'namePt'
    | 'target'
    | 'targetPt'
    | 'bodyPart'
    | 'equipment'
    | 'equipmentPt'
    | 'instructions'
    | 'muscleGroupId'
    | 'gifUrl'
    | 'thumbnailUrl'
    | 'videoUrl'
  >
>;

export interface ExerciseWorkout {
  id: string;
  name: string;
  active: boolean;
}

/** O que o personal faz com os exercícios que ele mesmo criou. */
export interface OwnExerciseRepository {
  /** `null` também para exercício do catálogo, de outro personal ou já excluído. */
  findOwn(exerciseId: string, trainerId: string): Promise<Exercise | null>;
  update(exerciseId: string, changes: OwnExerciseChanges): Promise<Exercise>;
  listWorkoutsUsing(exerciseId: string, trainerId: string): Promise<ExerciseWorkout[]>;
  /** Alguma sessão já feita ou treino que não é mais deste personal ainda aponta para ele. */
  isStillReferenced(exerciseId: string): Promise<boolean>;
  /** Some do catálogo do personal, mas o histórico dos alunos continua inteiro. */
  archive(exerciseId: string): Promise<void>;
  delete(exerciseId: string): Promise<void>;
}
