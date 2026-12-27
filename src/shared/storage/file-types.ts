export type FileKind = 'photo' | 'video';

export interface FileType {
  extension: string;
  contentType: string;
  kind: FileKind;
}

export const FILE_TYPES: FileType[] = [
  { extension: 'jpg', contentType: 'image/jpeg', kind: 'photo' },
  { extension: 'png', contentType: 'image/png', kind: 'photo' },
  { extension: 'webp', contentType: 'image/webp', kind: 'photo' },
  { extension: 'gif', contentType: 'image/gif', kind: 'photo' },
  { extension: 'mp4', contentType: 'video/mp4', kind: 'video' },
  { extension: 'mov', contentType: 'video/quicktime', kind: 'video' },
  { extension: 'webm', contentType: 'video/webm', kind: 'video' },
];

/** Quantos bytes do começo bastam para reconhecer qualquer um dos tipos. */
export const SIGNATURE_LENGTH = 64;

/** Contêiner do MP4 que na verdade é foto do iPhone (HEIC) ou AVIF: quase nada abre. */
const STILL_IMAGE_BRANDS = ['heic', 'heix', 'heim', 'heis', 'hevc', 'mif1', 'msf1', 'avif'];

/** O tipo pelo conteúdo. Nome e tipo informados pelo aparelho podem mentir. */
export function detectFileType(firstBytes: Buffer): FileType | null {
  const extension = detectExtension(firstBytes);
  return FILE_TYPES.find((fileType) => fileType.extension === extension) ?? null;
}

export function fileTypeOf(path: string): FileType | null {
  return FILE_TYPES.find(({ extension }) => path.endsWith(`.${extension}`)) ?? null;
}

function detectExtension(firstBytes: Buffer): string | null {
  const textAt = (start: number, end: number) => firstBytes.toString('latin1', start, end);

  if (firstBytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return 'jpg';
  if (textAt(0, 8) === '\x89PNG\r\n\x1a\n') return 'png';
  if (textAt(0, 4) === 'GIF8') return 'gif';
  if (textAt(0, 4) === 'RIFF' && textAt(8, 12) === 'WEBP') return 'webp';
  if (textAt(0, 4) === '\x1a\x45\xdf\xa3' && textAt(4, SIGNATURE_LENGTH).includes('webm')) {
    return 'webm';
  }
  if (textAt(4, 8) === 'ftyp') {
    const brand = textAt(8, 12);
    if (STILL_IMAGE_BRANDS.includes(brand)) return null;
    return brand === 'qt  ' ? 'mov' : 'mp4';
  }
  return null;
}
