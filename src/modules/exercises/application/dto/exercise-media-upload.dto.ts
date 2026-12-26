import { IsIn } from 'class-validator';
import { MEDIA_EXTENSIONS, MediaExtension } from '../exercise-media.service';

export class ExerciseMediaUploadDto {
  @IsIn(MEDIA_EXTENSIONS, {
    message: 'Envie uma foto (JPG, PNG, WebP, GIF) ou vídeo (MP4, WebM, MOV)',
  })
  extension: MediaExtension;
}
