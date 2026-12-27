import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { DeleteOrphanFilesUseCase } from '../application/delete-orphan-files.use-case';
import { ReadStorageUsageUseCase } from '../application/read-storage-usage.use-case';

const CHECK_INTERVAL_IN_MILLISECONDS = 6 * 60 * 60 * 1000;

/** Ao subir a API e a cada 6 horas: apaga arquivo sem uso e avisa se o disco está enchendo. */
@Injectable()
export class StoredFilesScheduler implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly log = new Logger(StoredFilesScheduler.name);
  private checkInterval?: NodeJS.Timeout;

  constructor(
    private readonly deleteOrphanFiles: DeleteOrphanFilesUseCase,
    private readonly readStorageUsage: ReadStorageUsageUseCase,
  ) {}

  onApplicationBootstrap(): void {
    void this.run();
    this.checkInterval = setInterval(() => void this.run(), CHECK_INTERVAL_IN_MILLISECONDS);
  }

  onModuleDestroy(): void {
    clearInterval(this.checkInterval);
  }

  /** Nunca lança: a próxima rodada tenta de novo. */
  async run(): Promise<void> {
    try {
      await this.deleteOrphanFiles.execute();
      const { disk } = await this.readStorageUsage.execute();
      if (disk?.isAboveAlert) {
        this.log.warn(`Disco em ${disk.usedPercent}% (aviso a partir de ${disk.alertPercent}%)`);
      }
    } catch (error) {
      this.log.error(
        'Falha ao conferir os arquivos',
        error instanceof Error ? error.stack : String(error),
      );
    }
  }
}
