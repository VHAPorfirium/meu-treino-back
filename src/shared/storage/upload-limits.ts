import type { FileKind } from './file-types';

const MEGABYTE = 1024 * 1024;

/** O navegador já reduz a foto; o vídeo é um trecho curto do movimento. */
export const MAXIMUM_SIZE_IN_MEGABYTES: Record<FileKind, number> = { photo: 10, video: 30 };

export const maximumSizeInBytes = (kind: FileKind) => MAXIMUM_SIZE_IN_MEGABYTES[kind] * MEGABYTE;

export function describeSizeProblem(kind: FileKind): string {
  return kind === 'photo'
    ? `A foto passa de ${MAXIMUM_SIZE_IN_MEGABYTES.photo} MB. Escolha uma menor.`
    : `O vídeo passa de ${MAXIMUM_SIZE_IN_MEGABYTES.video} MB. Corte um trecho mais curto.`;
}
