import {
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { ProgressPhoto, Role } from '@prisma/client';
import { AuthUser } from '../../../../shared/auth/jwt-payload';
import { PrismaService } from '../../../../shared/prisma/prisma.service';
import { FILE_STORAGE, FileStorage, StoredFile } from '../../../../shared/storage/file-storage';
import {
  ReceivedFile,
  UploadReceiverService,
} from '../../../../shared/storage/upload-receiver.service';
import { TrainerAccessService } from '../../../links/application/trainer-access.service';
import { PROGRESS_PHOTOS_FOLDER } from '../../domain/progress-photos-folder';
import { CreatePhotoDto } from '../dto/progress-photo.dto';

const PHOTO_LIST_LIMIT = 200;

/**
 * O endereço aponta para a foto, não para o arquivo: quem abre passa pela mesma regra de
 * acesso da lista, e o caminho no disco não sai da API.
 */
function presentPhoto({ id, userId, takenAt, note }: ProgressPhoto) {
  return { id, userId, takenAt, note, url: `/api/progress-photos/${id}/file` };
}

/**
 * TRAINEE: guarda a foto e registra. Grava `trainerLinkId` do vínculo ACTIVE atual
 * (se houver) para que fotos antigas nunca vazem para um novo personal após troca.
 */
@Injectable()
export class CreatePhotoUseCase {
  constructor(
    private readonly prisma: PrismaService,
    private readonly uploads: UploadReceiverService,
    @Inject(FILE_STORAGE) private readonly storage: FileStorage,
    @Optional() private readonly trainerAccess?: TrainerAccessService,
  ) {}

  async execute(userId: string, dto: CreatePhotoDto, file?: ReceivedFile) {
    const { path } = await this.uploads.store(file, `${PROGRESS_PHOTOS_FOLDER}/${userId}`, [
      'photo',
    ]);
    try {
      const activeLink = await this.trainerAccess?.getActiveLinkForTrainee(userId);
      const photo = await this.prisma.progressPhoto.create({
        data: {
          userId,
          path,
          note: dto.note?.trim() || null,
          takenAt: dto.takenAt ? new Date(dto.takenAt) : undefined,
          trainerLinkId: activeLink?.id ?? null,
        },
      });
      return presentPhoto(photo);
    } catch (error) {
      await this.storage.delete([path]);
      throw error;
    }
  }
}

/**
 * Lista fotos de progresso:
 *  - `execute(userId)` (TRAINEE): retorna TODAS as próprias fotos do aluno.
 *  - `executeForTrainer(trainerId, traineeId)` (PERSONAL): exige vínculo `ACTIVE` e
 *    retorna SOMENTE fotos tiradas dentro daquele vínculo (`trainerLinkId = link.id`).
 */
@Injectable()
export class ListPhotosUseCase {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly trainerAccess?: TrainerAccessService,
  ) {}

  async execute(userId: string) {
    const photos = await this.prisma.progressPhoto.findMany({
      where: { userId },
      orderBy: { takenAt: 'desc' },
      take: PHOTO_LIST_LIMIT,
    });
    return photos.map(presentPhoto);
  }

  async executeForTrainer(trainerId: string, traineeId: string) {
    if (!this.trainerAccess) {
      throw new ForbiddenException('Validação de vínculo indisponível');
    }
    const link = await this.trainerAccess.assertActiveLink(trainerId, traineeId);
    const photos = await this.prisma.progressPhoto.findMany({
      where: { userId: traineeId, trainerLinkId: link.id },
      orderBy: { takenAt: 'desc' },
      take: PHOTO_LIST_LIMIT,
    });
    return photos.map(presentPhoto);
  }
}

/** O arquivo da foto, só para o próprio aluno e o personal do vínculo em que ela foi tirada. */
@Injectable()
export class OpenPhotoFileUseCase {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(FILE_STORAGE) private readonly storage: FileStorage,
    @Optional() private readonly trainerAccess?: TrainerAccessService,
  ) {}

  async execute(photoId: string, viewer: AuthUser): Promise<StoredFile> {
    const photo = await this.prisma.progressPhoto.findUnique({ where: { id: photoId } });
    const file =
      photo && (await this.canView(photo, viewer)) ? await this.storage.open(photo.path) : null;
    // sem dizer se a foto existe para quem não pode ver
    if (!file) throw new NotFoundException('Foto não encontrada');
    return file;
  }

  private async canView(photo: ProgressPhoto, viewer: AuthUser): Promise<boolean> {
    if (viewer.role === Role.TRAINEE) return photo.userId === viewer.userId;
    if (viewer.role !== Role.PERSONAL || !photo.trainerLinkId) return false;
    const activeLink = await this.trainerAccess?.getActiveLink(viewer.userId, photo.userId);
    return activeLink?.id === photo.trainerLinkId;
  }
}

/** TRAINEE: apaga a própria foto (registro + arquivo). */
@Injectable()
export class DeletePhotoUseCase {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(FILE_STORAGE) private readonly storage: FileStorage,
  ) {}

  async execute(userId: string, photoId: string) {
    const photo = await this.prisma.progressPhoto.findUnique({ where: { id: photoId } });
    if (!photo) throw new NotFoundException('Foto não encontrada');
    if (photo.userId !== userId) throw new ForbiddenException('Foto de outro usuário');
    await this.prisma.progressPhoto.delete({ where: { id: photoId } });
    await this.storage.delete([photo.path]);
    return { ok: true };
  }
}
