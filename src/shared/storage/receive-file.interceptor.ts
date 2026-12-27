import {
  CallHandler,
  ExecutionContext,
  Injectable,
  mixin,
  NestInterceptor,
  PayloadTooLargeException,
  Type,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { mkdir } from 'node:fs/promises';
import { diskStorage } from 'multer';
import { temporaryDirectory } from './disk-file-storage';
import type { FileKind } from './file-types';
import { describeSizeProblem, maximumSizeInBytes } from './upload-limits';

/**
 * Recebe o campo `file` de um formulário direto em disco, sem passar pela memória, e
 * corta o envio ao passar do limite. `largestKind` é o maior tipo que a rota aceita.
 */
export function ReceiveFile(largestKind: FileKind): Type<NestInterceptor> {
  const MulterInterceptor = FileInterceptor('file', {
    limits: { fileSize: maximumSizeInBytes(largestKind), files: 1 },
    storage: diskStorage({
      destination: (_request, _file, done) => {
        const directory = temporaryDirectory();
        mkdir(directory, { recursive: true }).then(
          () => done(null, directory),
          (error: Error) => done(error, directory),
        );
      },
    }),
  });

  @Injectable()
  class ReceiveFileInterceptor extends MulterInterceptor {
    async intercept(context: ExecutionContext, next: CallHandler) {
      try {
        return await super.intercept(context, next);
      } catch (error) {
        if (error instanceof PayloadTooLargeException) {
          throw new PayloadTooLargeException(describeSizeProblem(largestKind));
        }
        throw error;
      }
    }
  }
  return mixin(ReceiveFileInterceptor);
}
