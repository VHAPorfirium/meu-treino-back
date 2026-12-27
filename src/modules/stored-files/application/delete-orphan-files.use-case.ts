import { Inject, Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import { FILE_STORAGE, FileStorage } from '../../../shared/storage/file-storage';
import { mediaPathOf } from '../../exercises/domain/exercise-media-location';

/** Tempo de sobra para quem enviou a foto e ainda não salvou o exercício. */
const GRACE_PERIOD_IN_MILLISECONDS = 24 * 60 * 60 * 1000;
/** Com poucos arquivos, um ou dois órfãos já são metade: a trava só vale acima disto. */
const SUSPICIOUS_ORPHAN_COUNT = 10;

/** Apaga arquivo que nenhum registro usa: envio abandonado ou parado no meio. */
@Injectable()
export class DeleteOrphanFilesUseCase {
  private readonly log = new Logger(DeleteOrphanFilesUseCase.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(FILE_STORAGE) private readonly storage: FileStorage,
  ) {}

  async execute(now = new Date()): Promise<{ deletedCount: number }> {
    // os arquivos primeiro: o que for salvo durante a conferência aparece no banco
    const files = await this.storage.list();
    const pathsInUse = await this.listPathsInUse();
    const oldestAllowed = now.getTime() - GRACE_PERIOD_IN_MILLISECONDS;
    const orphanFiles = files.filter(
      (file) => file.modifiedAt.getTime() < oldestAllowed && !pathsInUse.has(file.path),
    );
    if (orphanFiles.length === 0) return { deletedCount: 0 };

    // banco vazio ou de um backup antigo faria toda foto parecer órfã
    if (orphanFiles.length > SUSPICIOUS_ORPHAN_COUNT && orphanFiles.length > files.length / 2) {
      this.log.error(
        `${orphanFiles.length} de ${files.length} arquivos não estão no banco. ` +
          'Nada foi apagado: confira se o banco é o certo.',
      );
      return { deletedCount: 0 };
    }

    await this.storage.delete(orphanFiles.map((file) => file.path));
    this.log.log(`${orphanFiles.length} arquivo(s) sem uso apagado(s)`);
    return { deletedCount: orphanFiles.length };
  }

  private async listPathsInUse(): Promise<Set<string>> {
    const [photos, exercises] = await Promise.all([
      this.prisma.progressPhoto.findMany({ select: { path: true } }),
      this.prisma.exercise.findMany({
        where: { createdById: { not: null } },
        select: { gifUrl: true, thumbnailUrl: true, videoUrl: true },
      }),
    ]);
    const mediaPaths = exercises
      .flatMap(({ gifUrl, thumbnailUrl, videoUrl }) => [gifUrl, thumbnailUrl, videoUrl])
      .map(mediaPathOf)
      .filter((path): path is string => path !== null);
    return new Set([...photos.map(({ path }) => path), ...mediaPaths]);
  }
}
