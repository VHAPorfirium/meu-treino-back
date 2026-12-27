import { Injectable, Logger } from '@nestjs/common';
import { createReadStream } from 'node:fs';
import { mkdir, readdir, rename, rm, stat, statfs } from 'node:fs/promises';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { DiskSpace, FileStorage, StoredFile, StoredFileInfo } from './file-storage';

/** Fora da pasta do código. Na VPS, é o volume do Docker (ver docker-compose.prod.yml). */
const filesDirectory = () =>
  resolve(process.env.FILES_DIRECTORY?.trim() || '../meu-treino-arquivos');

/** No mesmo disco dos arquivos, para guardar ser só mudar de pasta. */
export const temporaryDirectory = () => join(filesDirectory(), '.recebendo');

@Injectable()
export class DiskFileStorage implements FileStorage {
  private readonly log = new Logger(DiskFileStorage.name);

  async save(path: string, temporaryFilePath: string): Promise<void> {
    const fullPath = this.resolveInside(path);
    await mkdir(dirname(fullPath), { recursive: true });
    await rename(temporaryFilePath, fullPath);
  }

  async open(path: string): Promise<StoredFile | null> {
    const fullPath = this.resolveInside(path);
    const info = await this.readInfo(fullPath);
    if (!info) return null;
    return { ...info, createReadStream: (range) => createReadStream(fullPath, range) };
  }

  async delete(paths: string[]): Promise<void> {
    for (const path of paths) {
      try {
        await rm(this.resolveInside(path), { force: true });
      } catch (error) {
        // o registro já saiu do banco: a limpeza periódica tenta de novo
        this.log.error(`Não deu para apagar ${path}: ${(error as Error).message}`);
      }
    }
  }

  async list(): Promise<StoredFileInfo[]> {
    await mkdir(filesDirectory(), { recursive: true });
    const entries = await readdir(filesDirectory(), { recursive: true, withFileTypes: true });
    const infos = await Promise.all(
      entries
        .filter((entry) => entry.isFile())
        .map((entry) => this.readInfo(join(entry.parentPath, entry.name))),
    );
    return infos.filter((info): info is StoredFileInfo => info !== null);
  }

  async readDiskSpace(): Promise<DiskSpace | null> {
    await mkdir(filesDirectory(), { recursive: true });
    const { bsize, blocks, bfree, bavail } = await statfs(filesDirectory());
    // mesma conta do `df`: o espaço reservado ao root não está livre para a API
    const usedBlocks = blocks - bfree;
    return {
      totalInBytes: blocks * bsize,
      freeInBytes: bavail * bsize,
      usedPercent: Math.ceil((usedBlocks / (usedBlocks + bavail)) * 100),
    };
  }

  private async readInfo(fullPath: string): Promise<StoredFileInfo | null> {
    const stats = await stat(fullPath).catch(() => null);
    if (!stats?.isFile()) return null;
    return {
      path: relative(filesDirectory(), fullPath).split(sep).join('/'),
      sizeInBytes: stats.size,
      modifiedAt: stats.mtime,
    };
  }

  /** Nenhum caminho sai da pasta dos arquivos, venha de onde vier. */
  private resolveInside(path: string): string {
    const fullPath = resolve(filesDirectory(), path);
    if (!fullPath.startsWith(filesDirectory() + sep)) {
      throw new Error(`Caminho fora da pasta de arquivos: ${path}`);
    }
    return fullPath;
  }
}
