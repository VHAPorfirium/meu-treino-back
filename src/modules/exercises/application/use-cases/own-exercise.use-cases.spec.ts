import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { Exercise } from '@prisma/client';
import { CacheService } from '../../../../shared/cache/cache.service';
import { FileStorage } from '../../../../shared/storage/file-storage';
import { UploadReceiverService } from '../../../../shared/storage/upload-receiver.service';
import { ExerciseRepository } from '../../domain/exercise.repository';
import { OwnExerciseRepository } from '../../domain/own-exercise.repository';
import { ExerciseMediaService } from '../exercise-media.service';
import {
  DeleteOwnExerciseUseCase,
  ListOwnExerciseWorkoutsUseCase,
  UpdateOwnExerciseUseCase,
} from './own-exercise.use-cases';

const MEDIA_URL = '/api/exercises/media/';
const FILE_ID = '3f2b8c1e-0a1b-4c2d-8e3f-1234567890ab';
const MISSING_FILE_ID = '00000000-0a1b-4c2d-8e3f-1234567890ab';
const OTHER_FILE_ID = '9a2b8c1e-0a1b-4c2d-8e3f-1234567890ab';

const exerciseWithPhoto = {
  id: 'exercicio-1',
  name: 'Remada do Rafa',
  createdById: 'rafael',
  gifUrl: `${MEDIA_URL}rafael/${FILE_ID}.jpg`,
  thumbnailUrl: `${MEDIA_URL}rafael/${FILE_ID}.jpg`,
  videoUrl: null,
} as Exercise;

const editedFields = { name: ' Remada baixa ', muscleGroupId: 'costas', target: 'Dorsais' };

function setup() {
  const ownExercises = {
    findOwn: jest.fn(async (id: string, trainerId: string) =>
      id === exerciseWithPhoto.id && trainerId === 'rafael' ? exerciseWithPhoto : null,
    ),
    update: jest.fn(async (_id, changes) => ({ ...exerciseWithPhoto, ...changes })),
    listWorkoutsUsing: jest.fn().mockResolvedValue([]),
    isStillReferenced: jest.fn().mockResolvedValue(false),
    archive: jest.fn(),
    delete: jest.fn(),
  } as unknown as jest.Mocked<OwnExerciseRepository>;
  const exercises = {
    findMuscleGroupById: jest.fn(async (id: string) =>
      id === 'costas' ? { id, name: 'back', displayName: 'Costas' } : null,
    ),
  } as unknown as ExerciseRepository;
  const storage = {
    open: jest.fn(async (path: string) => (path.includes(MISSING_FILE_ID) ? null : { path })),
    delete: jest.fn(),
  };
  const uploads = { store: jest.fn().mockResolvedValue({ path: 'guardado', kind: 'photo' }) };
  const cache = {
    invalidarGlobal: jest.fn(),
    invalidarUsuario: jest.fn(),
  } as unknown as jest.Mocked<CacheService>;
  const media = new ExerciseMediaService(
    storage as unknown as FileStorage,
    uploads as unknown as UploadReceiverService,
  );
  return {
    ownExercises,
    storage,
    uploads,
    cache,
    media,
    update: new UpdateOwnExerciseUseCase(exercises, ownExercises, media, cache),
    listWorkouts: new ListOwnExerciseWorkoutsUseCase(ownExercises),
    remove: new DeleteOwnExerciseUseCase(ownExercises, media, cache),
  };
}

describe('editar exercício próprio', () => {
  it('grava o que mudou e não toca na foto quando ela não vem no pedido', async () => {
    const { update, ownExercises, storage, cache } = setup();
    await update.execute('exercicio-1', editedFields, 'rafael');

    const [, changes] = ownExercises.update.mock.calls[0];
    expect(changes).toMatchObject({ namePt: 'Remada baixa', bodyPart: 'back', instructions: null });
    expect(changes).not.toHaveProperty('gifUrl');
    expect(storage.delete).toHaveBeenCalledWith([]);
    expect(cache.invalidarGlobal).toHaveBeenCalledWith('ex:one:v1:exercicio-1');
    expect(cache.invalidarUsuario).toHaveBeenCalledWith('rafael');
  });

  it('trocar a foto por um vídeo guarda a capa e apaga o arquivo antigo', async () => {
    const { update, ownExercises, storage } = setup();
    await update.execute(
      'exercicio-1',
      {
        ...editedFields,
        photoPath: `exercicios/rafael/${OTHER_FILE_ID}.jpg`,
        videoPath: `exercicios/rafael/${OTHER_FILE_ID}.mp4`,
      },
      'rafael',
    );
    expect(ownExercises.update.mock.calls[0][1]).toMatchObject({
      gifUrl: null,
      thumbnailUrl: `${MEDIA_URL}rafael/${OTHER_FILE_ID}.jpg`,
      videoUrl: `${MEDIA_URL}rafael/${OTHER_FILE_ID}.mp4`,
    });
    expect(storage.delete).toHaveBeenCalledWith([`exercicios/rafael/${FILE_ID}.jpg`]);
  });

  it('tirar a foto limpa as duas colunas', async () => {
    const { update, ownExercises } = setup();
    await update.execute('exercicio-1', { ...editedFields, photoPath: null }, 'rafael');
    expect(ownExercises.update.mock.calls[0][1]).toMatchObject({
      gifUrl: null,
      thumbnailUrl: null,
    });
  });

  it.each([
    ['arquivo de outro personal', `exercicios/nina/${FILE_ID}.jpg`],
    ['caminho que sobe de pasta', 'exercicios/rafael/../nina/foto.jpg'],
    ['arquivo que não existe mais', `exercicios/rafael/${MISSING_FILE_ID}.jpg`],
    ['vídeo no lugar da foto', `exercicios/rafael/${FILE_ID}.mp4`],
  ])('recusa %s', async (_case, photoPath) => {
    const { update } = setup();
    await expect(
      update.execute('exercicio-1', { ...editedFields, photoPath }, 'rafael'),
    ).rejects.toThrow(BadRequestException);
  });

  it('só quem criou edita, exclui e vê onde está', async () => {
    const { update, remove, listWorkouts } = setup();
    await expect(update.execute('exercicio-1', editedFields, 'nina')).rejects.toThrow(
      NotFoundException,
    );
    await expect(remove.execute('exercicio-1', 'nina')).rejects.toThrow(NotFoundException);
    await expect(listWorkouts.execute('exercicio-1', 'nina')).rejects.toThrow(NotFoundException);
  });
});

describe('excluir exercício próprio', () => {
  it('sem uso, apaga o exercício e os arquivos dele', async () => {
    const { remove, ownExercises, storage } = setup();
    await remove.execute('exercicio-1', 'rafael');
    expect(ownExercises.delete).toHaveBeenCalledWith('exercicio-1');
    expect(ownExercises.archive).not.toHaveBeenCalled();
    expect(storage.delete).toHaveBeenCalledWith([`exercicios/rafael/${FILE_ID}.jpg`]);
  });

  it('em algum treino, não exclui e diz em quais', async () => {
    const { remove, ownExercises } = setup();
    ownExercises.listWorkoutsUsing.mockResolvedValue([
      { id: 't1', name: 'Costas e bíceps', active: true },
      { id: 't2', name: 'Full body', active: false },
    ]);
    const deletion = remove.execute('exercicio-1', 'rafael');
    await expect(deletion).rejects.toThrow(ConflictException);
    await expect(deletion).rejects.toThrow('“Costas e bíceps”, “Full body”');
    expect(ownExercises.delete).not.toHaveBeenCalled();
    expect(ownExercises.archive).not.toHaveBeenCalled();
  });

  it('já feito por algum aluno, sai do catálogo sem apagar o histórico nem a foto', async () => {
    const { remove, ownExercises, storage } = setup();
    ownExercises.isStillReferenced.mockResolvedValue(true);
    await remove.execute('exercicio-1', 'rafael');
    expect(ownExercises.archive).toHaveBeenCalledWith('exercicio-1');
    expect(ownExercises.delete).not.toHaveBeenCalled();
    expect(storage.delete).not.toHaveBeenCalled();
  });
});

describe('arquivo de foto e vídeo', () => {
  it('cada personal só guarda na própria pasta', async () => {
    const { media, uploads } = setup();
    const file = { path: '/tmp/recebido', size: 10 };
    expect(await media.receive('rafael', file)).toEqual({ path: 'guardado' });
    expect(uploads.store).toHaveBeenCalledWith(file, 'exercicios/rafael', ['photo', 'video']);
  });

  it('abre o arquivo pelo endereço gravado no exercício', async () => {
    const { media } = setup();
    expect(await media.open('rafael', `${FILE_ID}.jpg`)).toEqual({
      path: `exercicios/rafael/${FILE_ID}.jpg`,
    });
  });

  it.each([
    ['rafael', `${MISSING_FILE_ID}.jpg`],
    ['rafael', '../../fotos-de-progresso/ana/foto.jpg'],
    ['..', `${FILE_ID}.jpg`],
  ])('não acha %s/%s', async (trainerId, fileName) => {
    const { media } = setup();
    await expect(media.open(trainerId, fileName)).rejects.toThrow(NotFoundException);
  });
});
