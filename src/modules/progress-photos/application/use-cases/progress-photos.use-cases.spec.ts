import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { Role } from '@prisma/client';
import { AuthUser } from '../../../../shared/auth/jwt-payload';
import { PrismaService } from '../../../../shared/prisma/prisma.service';
import { FileStorage } from '../../../../shared/storage/file-storage';
import { UploadReceiverService } from '../../../../shared/storage/upload-receiver.service';
import { TrainerAccessService } from '../../../links/application/trainer-access.service';
import {
  CreatePhotoUseCase,
  DeletePhotoUseCase,
  ListPhotosUseCase,
  OpenPhotoFileUseCase,
} from './progress-photos.use-cases';

const PATH = 'fotos-de-progresso/ana/1.jpg';
const photo = {
  id: 'foto-1',
  userId: 'ana',
  path: PATH,
  takenAt: new Date('2026-12-01'),
  note: null,
  trainerLinkId: 'vinculo-rafael',
};
const file = { path: '/tmp/recebido', size: 10 };
const viewer = (userId: string, role: Role) => ({ userId, role }) as AuthUser;

function setup() {
  const progressPhoto = {
    findUnique: jest.fn(async ({ where }) => (where.id === photo.id ? photo : null)),
    findMany: jest.fn().mockResolvedValue([photo]),
    create: jest.fn(async ({ data }) => ({ ...photo, ...data })),
    delete: jest.fn(),
  };
  const prisma = { progressPhoto } as unknown as PrismaService;
  const storage = {
    open: jest.fn(async (path: string) => ({ path })),
    delete: jest.fn(),
  } as unknown as jest.Mocked<FileStorage>;
  const uploads = {
    store: jest.fn().mockResolvedValue({ path: PATH, kind: 'photo' }),
  } as unknown as jest.Mocked<UploadReceiverService>;
  // Ana treina com o Rafael; a Nina não tem vínculo com ela
  const rafaelLink = { id: 'vinculo-rafael' };
  const trainerAccess = {
    getActiveLinkForTrainee: jest.fn().mockResolvedValue(rafaelLink),
    getActiveLink: jest.fn(async (trainerId: string) =>
      trainerId === 'rafael' ? rafaelLink : null,
    ),
    assertActiveLink: jest.fn(async (trainerId: string) => {
      if (trainerId !== 'rafael') throw new ForbiddenException();
      return rafaelLink;
    }),
  } as unknown as jest.Mocked<TrainerAccessService>;
  return {
    progressPhoto,
    storage,
    uploads,
    trainerAccess,
    create: new CreatePhotoUseCase(prisma, uploads, storage, trainerAccess),
    list: new ListPhotosUseCase(prisma, trainerAccess),
    openFile: new OpenPhotoFileUseCase(prisma, storage, trainerAccess),
    remove: new DeletePhotoUseCase(prisma, storage),
  };
}

describe('enviar foto de progresso', () => {
  it('guarda na pasta do aluno e liga ao personal de agora', async () => {
    const { create, uploads, progressPhoto } = setup();
    await create.execute('ana', { note: ' de frente ' }, file);
    expect(uploads.store).toHaveBeenCalledWith(file, 'fotos-de-progresso/ana', ['photo']);
    expect(progressPhoto.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        path: PATH,
        note: 'de frente',
        trainerLinkId: 'vinculo-rafael',
      }),
    });
  });

  it('se o registro falhar, o arquivo não fica para trás', async () => {
    const { create, progressPhoto, storage } = setup();
    progressPhoto.create.mockRejectedValue(new Error('banco fora do ar'));
    await expect(create.execute('ana', {}, file)).rejects.toThrow('banco fora do ar');
    expect(storage.delete).toHaveBeenCalledWith([PATH]);
  });
});

describe('listar fotos de progresso', () => {
  it('devolve o endereço da foto, nunca o caminho do arquivo', async () => {
    const { list } = setup();
    const [listedPhoto] = await list.execute('ana');
    expect(listedPhoto.url).toBe('/api/progress-photos/foto-1/file');
    expect(listedPhoto).not.toHaveProperty('path');
  });

  it('o personal só recebe as fotos do vínculo atual', async () => {
    const { list, progressPhoto } = setup();
    await list.executeForTrainer('rafael', 'ana');
    expect(progressPhoto.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: 'ana', trainerLinkId: 'vinculo-rafael' } }),
    );
    await expect(list.executeForTrainer('nina', 'ana')).rejects.toThrow(ForbiddenException);
  });
});

describe('abrir o arquivo da foto', () => {
  it.each([
    ['a própria aluna', viewer('ana', Role.TRAINEE)],
    ['o personal vinculado', viewer('rafael', Role.PERSONAL)],
  ])('abre para %s', async (_who, allowedViewer) => {
    const { openFile } = setup();
    expect(await openFile.execute('foto-1', allowedViewer)).toEqual({ path: PATH });
  });

  it.each([
    ['outro aluno', viewer('bia', Role.TRAINEE)],
    ['personal sem vínculo', viewer('nina', Role.PERSONAL)],
    ['admin', viewer('alice', Role.ADMIN)],
    ['recepção', viewer('pedro', Role.RECEPTION)],
  ])('não abre para %s', async (_who, blockedViewer) => {
    const { openFile, storage } = setup();
    await expect(openFile.execute('foto-1', blockedViewer)).rejects.toThrow(NotFoundException);
    expect(storage.open).not.toHaveBeenCalled();
  });

  it('personal que voltou com vínculo novo não vê as fotos do vínculo antigo', async () => {
    const { openFile, trainerAccess } = setup();
    trainerAccess.getActiveLink.mockResolvedValue({ id: 'vinculo-novo' } as never);
    await expect(openFile.execute('foto-1', viewer('rafael', Role.PERSONAL))).rejects.toThrow(
      NotFoundException,
    );
  });
});

describe('apagar foto de progresso', () => {
  it('apaga o registro e o arquivo', async () => {
    const { remove, progressPhoto, storage } = setup();
    await remove.execute('ana', 'foto-1');
    expect(progressPhoto.delete).toHaveBeenCalled();
    expect(storage.delete).toHaveBeenCalledWith([PATH]);
  });

  it('ninguém apaga a foto de outra pessoa', async () => {
    const { remove, storage } = setup();
    await expect(remove.execute('bia', 'foto-1')).rejects.toThrow(ForbiddenException);
    expect(storage.delete).not.toHaveBeenCalled();
  });
});
