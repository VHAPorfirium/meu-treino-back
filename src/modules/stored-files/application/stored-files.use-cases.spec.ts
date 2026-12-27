import { Logger } from '@nestjs/common';
import { CacheService } from '../../../shared/cache/cache.service';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import { FileStorage } from '../../../shared/storage/file-storage';
import { DeleteOrphanFilesUseCase } from './delete-orphan-files.use-case';
import { ReadStorageUsageUseCase } from './read-storage-usage.use-case';

const NOW = new Date('2026-12-27T12:00:00Z');
const hoursAgo = (hours: number) => new Date(NOW.getTime() - hours * 3_600_000);
const storedFile = (path: string, hours = 48, sizeInBytes = 100) => ({
  path,
  sizeInBytes,
  modifiedAt: hoursAgo(hours),
});

function setup(files: ReturnType<typeof storedFile>[], usedPercent = 84) {
  const storage = {
    list: jest.fn().mockResolvedValue(files),
    delete: jest.fn(),
    readDiskSpace: jest
      .fn()
      .mockResolvedValue({ totalInBytes: 1000, freeInBytes: 160, usedPercent }),
  } as unknown as jest.Mocked<FileStorage>;
  const prisma = {
    progressPhoto: {
      findMany: jest.fn().mockResolvedValue([{ path: 'fotos-de-progresso/ana/1.jpg' }]),
    },
    exercise: {
      findMany: jest.fn().mockResolvedValue([
        {
          gifUrl: null,
          thumbnailUrl: '/api/exercises/media/rafael/capa.jpg',
          videoUrl: '/api/exercises/media/rafael/video.mp4',
        },
      ]),
    },
  } as unknown as PrismaService;
  const cache = {
    lembrarGlobal: (_key: string, _ttl: number, load: () => unknown) => load(),
  } as unknown as CacheService;
  return {
    storage,
    deleteOrphans: new DeleteOrphanFilesUseCase(prisma, storage),
    readUsage: new ReadStorageUsageUseCase(storage, cache),
  };
}

const filesInUse = [
  storedFile('fotos-de-progresso/ana/1.jpg'),
  storedFile('exercicios/rafael/capa.jpg'),
  storedFile('exercicios/rafael/video.mp4'),
];

describe('apagar arquivos que ninguém usa', () => {
  beforeEach(() => {
    jest.spyOn(Logger.prototype, 'log').mockImplementation();
    jest.spyOn(Logger.prototype, 'error').mockImplementation();
  });
  afterEach(() => jest.restoreAllMocks());

  it('apaga envio abandonado e deixa o que está no banco', async () => {
    const { deleteOrphans, storage } = setup([
      ...filesInUse,
      storedFile('exercicios/rafael/abandonado.jpg'),
      storedFile('.recebendo/parou-no-meio'),
    ]);
    expect(await deleteOrphans.execute(NOW)).toEqual({ deletedCount: 2 });
    expect(storage.delete).toHaveBeenCalledWith([
      'exercicios/rafael/abandonado.jpg',
      '.recebendo/parou-no-meio',
    ]);
  });

  it('espera um dia: a pessoa pode estar terminando o exercício', async () => {
    const { deleteOrphans, storage } = setup([storedFile('exercicios/rafael/agora.jpg', 1)]);
    await deleteOrphans.execute(NOW);
    expect(storage.delete).not.toHaveBeenCalled();
  });

  it('com o banco errado ou vazio, não apaga nada', async () => {
    const unknownFiles = Array.from({ length: 30 }, (_, index) =>
      storedFile(`fotos-de-progresso/bia/${index}.jpg`),
    );
    const { deleteOrphans, storage } = setup([...filesInUse, ...unknownFiles]);
    expect(await deleteOrphans.execute(NOW)).toEqual({ deletedCount: 0 });
    expect(storage.delete).not.toHaveBeenCalled();
    expect(Logger.prototype.error).toHaveBeenCalledWith(expect.stringContaining('30 de 33'));
  });
});

describe('uso do disco', () => {
  const previousAlertPercent = process.env.DISK_ALERT_PERCENT;
  afterEach(() => {
    if (previousAlertPercent === undefined) delete process.env.DISK_ALERT_PERCENT;
    else process.env.DISK_ALERT_PERCENT = previousAlertPercent;
  });

  it('separa exercícios de fotos de progresso', async () => {
    const usage = await setup(filesInUse).readUsage.execute();
    expect(usage.exerciseMedia).toEqual({ fileCount: 2, sizeInBytes: 200 });
    expect(usage.progressPhotos).toEqual({ fileCount: 1, sizeInBytes: 100 });
  });

  it('avisa a partir de 90%, ou do limite configurado', async () => {
    delete process.env.DISK_ALERT_PERCENT;
    expect((await setup([], 84).readUsage.execute()).disk?.isAboveAlert).toBe(false);
    expect((await setup([], 90).readUsage.execute()).disk?.isAboveAlert).toBe(true);
    process.env.DISK_ALERT_PERCENT = '80';
    expect((await setup([], 84).readUsage.execute()).disk?.isAboveAlert).toBe(true);
  });
});
