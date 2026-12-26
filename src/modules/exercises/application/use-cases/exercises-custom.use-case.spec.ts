import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Exercise, Role } from '@prisma/client';
import { AuthUser } from '../../../../shared/auth/jwt-payload';
import { CacheService } from '../../../../shared/cache/cache.service';
import { AddExerciseUseCase } from '../../../workouts/application/use-cases/add-exercise.use-case';
import { AddExercisesBatchUseCase } from '../../../workouts/application/use-cases/add-exercises-batch.use-case';
import { WorkoutRepository } from '../../../workouts/domain/workout.repository';
import { ExerciseRepository } from '../../domain/exercise.repository';
import { FavoriteExerciseRepository } from '../../domain/favorite-exercise.repository';
import { ExerciseMediaService } from '../exercise-media.service';
import { CreateExerciseUseCase } from './create-exercise.use-case';
import { AddFavoriteExerciseUseCase } from './favorite-exercises.use-cases';
import { GetExerciseUseCase } from './get-exercise.use-case';
import {
  ListExercisesUseCase,
  normalizeExerciseSearch,
} from './list-exercises.use-case';

function makePassThroughCache(): CacheService {
  return {
    lembrarGlobal: jest.fn((_k, _t, fn) => fn()),
    lembrarDoUsuario: jest.fn((_u, _k, _t, fn) => fn()),
    invalidarUsuario: jest.fn().mockResolvedValue(1),
    invalidarGlobal: jest.fn().mockResolvedValue(1),
  } as unknown as CacheService;
}

const PERSONAL_A: AuthUser = {
  userId: 'personal-a',
  role: Role.PERSONAL,
  name: 'Personal A',
  username: 'personal.a',
  mustChangePassword: false,
};

const PERSONAL_B: AuthUser = {
  userId: 'personal-b',
  role: Role.PERSONAL,
  name: 'Personal B',
  username: 'personal.b',
  mustChangePassword: false,
};

const TRAINEE_USER: AuthUser = {
  userId: 'trainee-1',
  role: Role.TRAINEE,
  name: 'Aluno 1',
  username: 'aluno.1',
  mustChangePassword: false,
};

const noMedia = { describeMedia: () => ({}) } as unknown as ExerciseMediaService;

describe('Exercícios próprios do Personal — criação, listagem e isolamento multi-personal', () => {
  function createInMemoryExercises() {
    const store = new Map<string, Exercise>([
      [
        'ex-global',
        {
          id: 'ex-global',
          externalId: '0001',
          name: 'Barbell Bench Press',
          namePt: 'Supino reto com barra',
          target: 'pectorals',
          targetPt: 'Peitoral',
          bodyPart: 'chest',
          gifUrl: null,
          thumbnailUrl: null,
          videoUrl: null,
          equipment: 'barbell',
          equipmentPt: 'Barra',
          instructions: null,
          instructionsEn: null,
          attribution: null,
          muscleGroupId: 'mg-chest',
          createdById: null,
          archivedAt: null,
          createdAt: new Date(),
        },
      ],
    ]);

    const repo: ExerciseRepository = {
      async findMany(filter) {
        const q = filter.search?.toLowerCase();
        const items = Array.from(store.values()).filter((ex) => {
          if (ex.archivedAt) return false;
          const visible = filter.onlyOwn
            ? Boolean(filter.viewerTrainerId && ex.createdById === filter.viewerTrainerId)
            : filter.viewerTrainerId
              ? ex.createdById === null || ex.createdById === filter.viewerTrainerId
              : ex.createdById === null;
          if (!visible) return false;
          if (!q) return true;
          return [ex.name, ex.namePt, ex.target, ex.targetPt, ex.equipment, ex.equipmentPt]
            .filter(Boolean)
            .join(' ')
            .toLowerCase()
            .includes(q);
        });
        return {
          items,
          total: items.length,
          page: 1,
          pageSize: 24,
          totalPages: 1,
          hasPrev: false,
          hasNext: false,
        };
      },
      async findById(id) {
        return store.get(id) ?? null;
      },
      async listCatalogSummaries() {
        return Array.from(store.values()).filter((ex) => ex.createdById === null);
      },
      async findManyByIds(ids) {
        return ids
          .map((id) => store.get(id))
          .filter((ex): ex is Exercise => Boolean(ex))
          .map((ex) => ({ id: ex.id, createdById: ex.createdById }));
      },
      async findMuscleGroupById(id) {
        if (id === 'mg-legs') {
          return { id: 'mg-legs', name: 'upper legs', displayName: 'Pernas' };
        }
        return null;
      },
      async create(input) {
        const created: Exercise = {
          id: `ex_${store.size + 1}`,
          externalId: input.externalId,
          name: input.name,
          namePt: input.namePt,
          target: input.target,
          targetPt: input.targetPt,
          bodyPart: input.bodyPart,
          gifUrl: null,
          thumbnailUrl: null,
          videoUrl: null,
          equipment: input.equipment,
          equipmentPt: input.equipmentPt,
          instructions: input.instructions,
          instructionsEn: null,
          attribution: null,
          muscleGroupId: input.muscleGroupId,
          createdById: input.createdById,
          archivedAt: null,
          createdAt: new Date(),
        };
        store.set(created.id, created);
        return created;
      },
      async findAlternatives() {
        return [];
      },
      async listEquipment() {
        return [];
      },
    };

    return { repo, store };
  }

  it('personal novo cria exercício próprio, visualiza no próprio catálogo e isola de outro personal', async () => {
    const { repo } = createInMemoryExercises();
    const cache = makePassThroughCache();

    const createExercise = new CreateExerciseUseCase(repo, cache, noMedia);
    const listExercises = new ListExercisesUseCase(repo, cache);
    const getExercise = new GetExerciseUseCase(repo, cache);

    const created = await createExercise.execute(
      {
        name: 'Agachamento Búlgaro Guiado',
        muscleGroupId: 'mg-legs',
        target: 'Quadríceps e glúteos',
        equipment: 'Halteres',
        instructions: 'Manter tronco levemente inclinado.',
      },
      PERSONAL_A,
    );

    expect(created).toMatchObject({
      name: 'Agachamento Búlgaro Guiado',
      namePt: 'Agachamento Búlgaro Guiado',
      bodyPart: 'upper legs',
      createdById: 'personal-a',
    });
    expect(cache.invalidarUsuario).toHaveBeenCalledWith('personal-a');

    // Personal A enxerga o catálogo global + seu exercício próprio
    const listA = await listExercises.execute({}, PERSONAL_A);
    expect(listA.items.map((e) => e.id)).toContain(created.id);
    expect(listA.items.map((e) => e.id)).toContain('ex-global');
    expect(cache.lembrarDoUsuario).toHaveBeenCalledWith(
      'personal-a',
      expect.any(String),
      expect.any(Number),
      expect.any(Function),
    );

    // Filtro onlyOwn retorna somente os exercícios próprios de Personal A
    const ownA = await listExercises.execute({ onlyOwn: true }, PERSONAL_A);
    expect(ownA.items.map((e) => e.id)).toEqual([created.id]);

    // Personal B NÃO vê o exercício próprio de Personal A na listagem nem no detalhe
    const listB = await listExercises.execute({}, PERSONAL_B);
    expect(listB.items.map((e) => e.id)).toEqual(['ex-global']);
    await expect(getExercise.execute(created.id, PERSONAL_B)).rejects.toThrow(
      NotFoundException,
    );

    // Personal A vê o detalhe normalmente
    await expect(getExercise.execute(created.id, PERSONAL_A)).resolves.toMatchObject({
      id: created.id,
    });
  });

  it('bloqueia aluno de criar exercício, valida grupo muscular e impede Personal B de favoritar ou adicionar exercício próprio de Personal A', async () => {
    const { repo } = createInMemoryExercises();
    const cache = makePassThroughCache();

    const createExercise = new CreateExerciseUseCase(repo, cache, noMedia);
    await expect(
      createExercise.execute(
        { name: 'Hack', muscleGroupId: 'mg-legs', target: 'Pernas' },
        TRAINEE_USER,
      ),
    ).rejects.toThrow(ForbiddenException);

    await expect(
      createExercise.execute(
        { name: 'Exercício', muscleGroupId: 'mg-invalido', target: 'Pernas' },
        PERSONAL_A,
      ),
    ).rejects.toThrow(BadRequestException);

    const ownEx = await createExercise.execute(
      { name: 'Elevação Pélvica Unilateral', muscleGroupId: 'mg-legs', target: 'Glúteos' },
      PERSONAL_A,
    );

    // Personal B não pode favoritar exercício próprio de Personal A
    const favRepo = {
      addFavorite: jest.fn(),
      exerciseExists: jest.fn().mockResolvedValue(true),
    } as unknown as FavoriteExerciseRepository;
    const addFav = new AddFavoriteExerciseUseCase(favRepo, repo);
    await expect(
      addFav.execute('personal-b', ownEx.id, Role.PERSONAL),
    ).rejects.toThrow(NotFoundException);
    expect(favRepo.addFavorite).not.toHaveBeenCalled();

    // Personal B não pode adicionar exercício próprio de Personal A a um treino (individual ou lote)
    const workoutRepo = {
      findById: jest.fn().mockResolvedValue({
        id: 'w-b',
        name: 'Treino B',
        ownerTrainerId: 'personal-b',
      }),
      addExercise: jest.fn(),
      addExercisesBatch: jest.fn(),
    } as unknown as jest.Mocked<WorkoutRepository>;

    const addExercise = new AddExerciseUseCase(workoutRepo, repo);
    await expect(
      addExercise.execute(
        'w-b',
        { exerciseId: ownEx.id, order: 0, sets: 3, reps: '12' },
        'personal-b',
      ),
    ).rejects.toThrow(ForbiddenException);

    const addBatch = new AddExercisesBatchUseCase(workoutRepo, repo);
    await expect(
      addBatch.execute(
        'w-b',
        { items: [{ exerciseId: ownEx.id, sets: 3, reps: '12' }] },
        'personal-b',
      ),
    ).rejects.toThrow(ForbiddenException);

    expect(workoutRepo.addExercise).not.toHaveBeenCalled();
    expect(workoutRepo.addExercisesBatch).not.toHaveBeenCalled();
  });

  it('busca ignora espaços sobrando no começo, meio e fim e oculta duplicados arquivados', async () => {
    const { repo, store } = createInMemoryExercises();
    store.set('ex-dup-archived', {
      ...store.get('ex-global')!,
      id: 'ex-dup-archived',
      externalId: '0099',
      archivedAt: new Date(),
    });

    const cache = makePassThroughCache();
    const listExercises = new ListExercisesUseCase(repo, cache);

    expect(normalizeExerciseSearch('   supino    reto   ')).toBe('supino reto');
    expect(normalizeExerciseSearch('    ')).toBeUndefined();

    const clean = await listExercises.execute({ search: 'supino reto' }, PERSONAL_A);
    const spaced = await listExercises.execute(
      { search: '   supino    reto   ' },
      PERSONAL_A,
    );

    expect(clean.items.map((e) => e.id)).toEqual(['ex-global']);
    expect(spaced.items.map((e) => e.id)).toEqual(clean.items.map((e) => e.id));
    expect(spaced.total).toBe(clean.total);

    // Mesma chave de cache para a busca com e sem espaços sobrando
    const calls = (cache.lembrarDoUsuario as jest.Mock).mock.calls;
    expect(calls[0][1]).toBe(calls[1][1]);
  });
});
