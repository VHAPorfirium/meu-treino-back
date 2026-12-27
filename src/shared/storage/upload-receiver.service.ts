import {
  BadRequestException,
  HttpException,
  Inject,
  Injectable,
  PayloadTooLargeException,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { open, rm } from 'node:fs/promises';
import { FILE_STORAGE, FileStorage } from './file-storage';
import { detectFileType, FileKind, SIGNATURE_LENGTH } from './file-types';
import { describeSizeProblem, maximumSizeInBytes } from './upload-limits';

/** O que o multer deixou no disco. */
export type ReceivedFile = Pick<Express.Multer.File, 'path' | 'size'>;

const ACCEPTED_TYPES_BY_KIND: Record<FileKind, string> = {
  photo: 'foto em JPG, PNG, WebP ou GIF',
  video: 'vídeo em MP4, MOV ou WebM',
};
/** O banco mora no mesmo disco e para de funcionar se ele encher. */
const FULL_DISK_PERCENT = 95;
const INSUFFICIENT_STORAGE_STATUS = 507;

/** Confere um arquivo recebido e guarda com um nome que só o servidor escolhe. */
@Injectable()
export class UploadReceiverService {
  constructor(@Inject(FILE_STORAGE) private readonly storage: FileStorage) {}

  async store(
    file: ReceivedFile | undefined,
    folder: string,
    acceptedKinds: FileKind[],
  ): Promise<{ path: string; kind: FileKind }> {
    if (!file) throw new BadRequestException('Escolha um arquivo para enviar.');
    try {
      const { extension, kind } = await this.checkType(file, acceptedKinds);
      if (file.size > maximumSizeInBytes(kind)) {
        throw new PayloadTooLargeException(describeSizeProblem(kind));
      }
      await this.checkDiskSpace();

      const path = `${folder}/${randomUUID()}.${extension}`;
      await this.storage.save(path, file.path);
      return { path, kind };
    } finally {
      // guardado, o temporário já não existe; recusado, não pode ficar ocupando espaço
      await rm(file.path, { force: true });
    }
  }

  private async checkType(file: ReceivedFile, acceptedKinds: FileKind[]) {
    const fileType = detectFileType(await readFirstBytes(file.path));
    if (!fileType || !acceptedKinds.includes(fileType.kind)) {
      const acceptedTypes = acceptedKinds.map((kind) => ACCEPTED_TYPES_BY_KIND[kind]).join(' ou ');
      throw new UnsupportedMediaTypeException(`Este arquivo não serve. Envie ${acceptedTypes}.`);
    }
    return fileType;
  }

  private async checkDiskSpace(): Promise<void> {
    const diskSpace = await this.storage.readDiskSpace();
    if (diskSpace && diskSpace.usedPercent >= FULL_DISK_PERCENT) {
      throw new HttpException(
        'O servidor está sem espaço para fotos e vídeos. Avise a academia.',
        INSUFFICIENT_STORAGE_STATUS,
      );
    }
  }
}

async function readFirstBytes(path: string): Promise<Buffer> {
  const file = await open(path);
  try {
    const { buffer, bytesRead } = await file.read(
      Buffer.alloc(SIGNATURE_LENGTH),
      0,
      SIGNATURE_LENGTH,
      0,
    );
    return buffer.subarray(0, bytesRead);
  } finally {
    await file.close();
  }
}
