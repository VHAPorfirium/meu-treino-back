import { BadRequestException, Injectable } from '@nestjs/common';
import { Exercise } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { SupabaseStorageService } from '../../../shared/storage/supabase-storage.service';

export const PHOTO_EXTENSIONS = ['jpg', 'png', 'webp', 'gif'] as const;
export const VIDEO_EXTENSIONS = ['mp4', 'webm', 'mov'] as const;
export const MEDIA_EXTENSIONS = [...PHOTO_EXTENSIONS, ...VIDEO_EXTENSIONS] as const;
export type MediaExtension = (typeof MEDIA_EXTENSIONS)[number];

type ExerciseMedia = Pick<Exercise, 'gifUrl' | 'thumbnailUrl' | 'videoUrl'>;

/** Caminhos devolvidos por `requestUpload`. Num vídeo, a foto é a capa dele. */
export interface UploadedMedia {
  photoPath?: string | null;
  videoPath?: string | null;
}

/** Bucket PÚBLICO: a mesma foto aparece para todos os alunos do personal, sem link que expira. */
const mediaBucket = () => process.env.SUPABASE_BUCKET?.trim() || 'exercises';
const folderOf = (trainerId: string) => `proprios/${trainerId}/`;

/** Foto e vídeo dos exercícios próprios: o arquivo sobe direto do navegador para o Storage. */
@Injectable()
export class ExerciseMediaService {
  constructor(private readonly storage: SupabaseStorageService) {}

  async requestUpload(trainerId: string, extension: MediaExtension) {
    const path = `${folderOf(trainerId)}${randomUUID()}.${extension}`;
    const upload = await this.storage.signedUploadUrl(mediaBucket(), path);
    return { path, uploadUrl: upload.signedUrl };
  }

  /** Sem nenhum caminho informado, a mídia do exercício fica como está. */
  describeMedia(trainerId: string, media: UploadedMedia): Partial<ExerciseMedia> {
    if (media.photoPath === undefined && media.videoPath === undefined) return {};
    const photoUrl = this.resolveUrl(trainerId, media.photoPath, PHOTO_EXTENSIONS);
    const videoUrl = this.resolveUrl(trainerId, media.videoPath, VIDEO_EXTENSIONS);
    return { videoUrl, thumbnailUrl: photoUrl, gifUrl: videoUrl ? null : photoUrl };
  }

  /** Apaga do Storage os arquivos que o exercício tinha e não usa mais. */
  async removeUnused(previousMedia: ExerciseMedia, currentMedia?: ExerciseMedia): Promise<void> {
    const listUrls = (media?: ExerciseMedia) =>
      media ? [media.gifUrl, media.thumbnailUrl, media.videoUrl] : [];
    const urlsInUse = new Set(listUrls(currentMedia));
    const unusedPaths = listUrls(previousMedia)
      .filter((url): url is string => Boolean(url) && !urlsInUse.has(url))
      .map((url) => this.storage.pathFromPublicUrl(mediaBucket(), url))
      .filter((path): path is string => path !== null);
    await this.storage.remove(mediaBucket(), [...new Set(unusedPaths)]);
  }

  private resolveUrl(
    trainerId: string,
    path: string | null | undefined,
    allowedExtensions: readonly string[],
  ): string | null {
    if (!path) return null;
    const fileName = path.slice(folderOf(trainerId).length);
    const isOwnUpload =
      path.startsWith(folderOf(trainerId)) &&
      /^[0-9a-f-]{36}\.[a-z0-9]+$/.test(fileName) &&
      allowedExtensions.includes(fileName.split('.')[1]);
    if (!isOwnUpload)
      throw new BadRequestException('Foto ou vídeo inválido. Envie o arquivo de novo.');
    return this.storage.publicUrl(mediaBucket(), path);
  }
}
