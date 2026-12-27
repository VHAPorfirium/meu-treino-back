import type { Readable } from 'node:stream';

export const FILE_STORAGE = Symbol('FILE_STORAGE');

export interface StoredFileInfo {
  path: string;
  sizeInBytes: number;
  modifiedAt: Date;
}

export interface StoredFile extends StoredFileInfo {
  /** Sem intervalo, o arquivo inteiro; `end` entra na leitura. */
  createReadStream(range?: { start: number; end: number }): Readable;
}

export interface DiskSpace {
  totalInBytes: number;
  freeInBytes: number;
  usedPercent: number;
}

/**
 * Onde moram as fotos e os vídeos. O resto da API só conhece esta interface: para
 * trocar o disco da VPS por outro lugar, basta outra implementação dela.
 *
 * `path` é sempre relativo e gerado aqui dentro, como `exercicios/<personal>/<id>.jpg`.
 */
export interface FileStorage {
  /** Guarda um arquivo recebido. O temporário deixa de existir. */
  save(path: string, temporaryFilePath: string): Promise<void>;
  /** `null` quando o arquivo não existe. */
  open(path: string): Promise<StoredFile | null>;
  /** Apagar o que já não existe não é erro. */
  delete(paths: string[]): Promise<void>;
  /** Tudo que ocupa espaço, inclusive envio que parou no meio. */
  list(): Promise<StoredFileInfo[]>;
  /** `null` quando o armazenamento não tem um disco que possa encher. */
  readDiskSpace(): Promise<DiskSpace | null>;
}
