import type { Request, Response } from 'express';
import { pipeline } from 'node:stream/promises';
import type { StoredFile } from './file-storage';
import { fileTypeOf } from './file-types';

/**
 * Entrega o arquivo ao navegador. Atende pedido de um pedaço só: sem isso o vídeo não
 * avança, e o iPhone nem começa a tocar.
 */
export async function sendStoredFile(
  request: Request,
  response: Response,
  file: StoredFile,
  cacheControl: string,
): Promise<void> {
  response.set({
    'Accept-Ranges': 'bytes',
    'Cache-Control': cacheControl,
    'Content-Type': fileTypeOf(file.path)?.contentType ?? 'application/octet-stream',
    ETag: `"${file.sizeInBytes}-${file.modifiedAt.getTime()}"`,
  });
  if (request.fresh) {
    response.status(304).end();
    return;
  }

  const requestedRanges = request.range(file.sizeInBytes);
  if (requestedRanges === -1) {
    response.status(416).set('Content-Range', `bytes */${file.sizeInBytes}`).end();
    return;
  }
  // vários pedaços de uma vez ninguém usa para tocar vídeo: recebe o arquivo inteiro
  const range =
    Array.isArray(requestedRanges) && requestedRanges.length === 1 ? requestedRanges[0] : undefined;
  if (range) {
    response
      .status(206)
      .set('Content-Range', `bytes ${range.start}-${range.end}/${file.sizeInBytes}`);
  }
  response.set('Content-Length', String(range ? range.end - range.start + 1 : file.sizeInBytes));

  await pipeline(file.createReadStream(range), response).catch(() => {
    // a pessoa saiu da tela no meio: não há para quem responder
  });
}
