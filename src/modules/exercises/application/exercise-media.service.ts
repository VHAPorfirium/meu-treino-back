import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { Exercise } from '@prisma/client';
import { posix } from 'node:path';
import { FILE_STORAGE, FileStorage, StoredFile } from '../../../shared/storage/file-storage';
import { FileKind, fileTypeOf } from '../../../shared/storage/file-types';
import {
  ReceivedFile,
  UploadReceiverService,
} from '../../../shared/storage/upload-receiver.service';
import { mediaPathOf, mediaUrlOf, trainerMediaFolder } from '../domain/exercise-media-location';

type ExerciseMedia = Pick<Exercise, 'gifUrl' | 'thumbnailUrl' | 'videoUrl'>;

/** Caminhos devolvidos por `receive`. Num vídeo, a foto é a capa dele. */
export interface UploadedMedia {
  photoPath?: string | null;
  videoPath?: string | null;
}

/** Como `UploadReceiverService` nomeia: o que fugir disso não é arquivo daqui. */
const FILE_NAME_PATTERN = /^[0-9a-f-]{36}\.\w+$/;

/** Foto e vídeo dos exercícios próprios. */
@Injectable()
export class ExerciseMediaService {
  constructor(
    @Inject(FILE_STORAGE) private readonly storage: FileStorage,
    private readonly uploads: UploadReceiverService,
  ) {}

  async receive(trainerId: string, file?: ReceivedFile): Promise<{ path: string }> {
    const { path } = await this.uploads.store(file, trainerMediaFolder(trainerId), [
      'photo',
      'video',
    ]);
    return { path };
  }

  async open(trainerId: string, fileName: string): Promise<StoredFile> {
    // vem do endereço: barra ou ".." não pode levar a outra pasta
    const isMediaFile = /^\w+$/.test(trainerId) && FILE_NAME_PATTERN.test(fileName);
    const file = isMediaFile
      ? await this.storage.open(`${trainerMediaFolder(trainerId)}/${fileName}`)
      : null;
    if (!file) throw new NotFoundException('Foto ou vídeo não encontrado');
    return file;
  }

  /** Sem nenhum caminho informado, a mídia do exercício fica como está. */
  async describeMedia(trainerId: string, media: UploadedMedia): Promise<Partial<ExerciseMedia>> {
    if (media.photoPath === undefined && media.videoPath === undefined) return {};
    const photoUrl = await this.resolveUrl(trainerId, media.photoPath, 'photo');
    const videoUrl = await this.resolveUrl(trainerId, media.videoPath, 'video');
    return { videoUrl, thumbnailUrl: photoUrl, gifUrl: videoUrl ? null : photoUrl };
  }

  /** Apaga do disco os arquivos que o exercício tinha e não usa mais. */
  async removeUnused(previousMedia: ExerciseMedia, currentMedia?: ExerciseMedia): Promise<void> {
    const pathsInUse = currentMedia ? listMediaPaths(currentMedia) : [];
    const unusedPaths = listMediaPaths(previousMedia).filter((path) => !pathsInUse.includes(path));
    await this.storage.delete([...new Set(unusedPaths)]);
  }

  private async resolveUrl(
    trainerId: string,
    path: string | null | undefined,
    kind: FileKind,
  ): Promise<string | null> {
    if (!path) return null;
    const isOwnUpload =
      posix.dirname(path) === trainerMediaFolder(trainerId) &&
      FILE_NAME_PATTERN.test(posix.basename(path)) &&
      fileTypeOf(path)?.kind === kind &&
      (await this.storage.open(path)) !== null;
    if (!isOwnUpload) {
      throw new BadRequestException('Foto ou vídeo inválido. Envie o arquivo de novo.');
    }
    return mediaUrlOf(path);
  }
}

function listMediaPaths({ gifUrl, thumbnailUrl, videoUrl }: ExerciseMedia): string[] {
  return [gifUrl, thumbnailUrl, videoUrl]
    .map(mediaPathOf)
    .filter((path): path is string => path !== null);
}
