import { Inject, Injectable } from '@nestjs/common';
import { CacheService } from '../../../shared/cache/cache.service';
import {
  DiskSpace,
  FILE_STORAGE,
  FileStorage,
  StoredFileInfo,
} from '../../../shared/storage/file-storage';
import { EXERCISE_MEDIA_FOLDER } from '../../exercises/domain/exercise-media-location';
import { PROGRESS_PHOTOS_FOLDER } from '../../progress-photos/domain/progress-photos-folder';

const CACHE_TTL_IN_MILLISECONDS = 60_000;
const DEFAULT_DISK_ALERT_PERCENT = 90;

export interface FolderUsage {
  fileCount: number;
  sizeInBytes: number;
}

export interface StorageUsage {
  exerciseMedia: FolderUsage;
  progressPhotos: FolderUsage;
  disk: (DiskSpace & { alertPercent: number; isAboveAlert: boolean }) | null;
}

/** Quanto as fotos e os vídeos ocupam e quanto falta para o disco encher. */
@Injectable()
export class ReadStorageUsageUseCase {
  constructor(
    @Inject(FILE_STORAGE) private readonly storage: FileStorage,
    private readonly cache: CacheService,
  ) {}

  execute(): Promise<StorageUsage> {
    return this.cache.lembrarGlobal('storage:usage:v1', CACHE_TTL_IN_MILLISECONDS, () =>
      this.measure(),
    );
  }

  private async measure(): Promise<StorageUsage> {
    const [files, diskSpace] = await Promise.all([
      this.storage.list(),
      this.storage.readDiskSpace(),
    ]);
    const alertPercent = readAlertPercent();
    return {
      exerciseMedia: sumFolder(files, EXERCISE_MEDIA_FOLDER),
      progressPhotos: sumFolder(files, PROGRESS_PHOTOS_FOLDER),
      disk: diskSpace && {
        ...diskSpace,
        alertPercent,
        isAboveAlert: diskSpace.usedPercent >= alertPercent,
      },
    };
  }
}

function sumFolder(files: StoredFileInfo[], folder: string): FolderUsage {
  const folderFiles = files.filter((file) => file.path.startsWith(`${folder}/`));
  return {
    fileCount: folderFiles.length,
    sizeInBytes: folderFiles.reduce((total, file) => total + file.sizeInBytes, 0),
  };
}

function readAlertPercent(): number {
  const configuredPercent = Number(process.env.DISK_ALERT_PERCENT);
  return configuredPercent > 0 && configuredPercent <= 100
    ? configuredPercent
    : DEFAULT_DISK_ALERT_PERCENT;
}
