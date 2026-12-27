import {
  Controller,
  Get,
  INestApplication,
  Inject,
  Module,
  Post,
  Query,
  Req,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { Request, Response } from 'express';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DiskFileStorage } from './disk-file-storage';
import { FILE_STORAGE, FileStorage } from './file-storage';
import { ReceiveFile } from './receive-file.interceptor';
import { sendStoredFile } from './send-stored-file';
import { StorageModule } from './storage.module';
import type { ReceivedFile } from './upload-receiver.service';
import { UploadReceiverService } from './upload-receiver.service';

const MEGABYTE = 1024 * 1024;
const JPEG_HEADER = Buffer.from([0xff, 0xd8, 0xff, 0xe0]);
const MP4_HEADER = Buffer.from('\0\0\0\x20ftypisom', 'latin1');
const fileOf = (header: Buffer, size = 100) => Buffer.concat([header, Buffer.alloc(size, 7)]);

@Controller()
class FilesController {
  constructor(
    private readonly uploads: UploadReceiverService,
    @Inject(FILE_STORAGE) private readonly storage: FileStorage,
  ) {}

  @Post('foto')
  @UseInterceptors(ReceiveFile('photo'))
  sendPhoto(@UploadedFile() file?: ReceivedFile) {
    return this.uploads.store(file, 'fotos', ['photo']);
  }

  @Post('midia')
  @UseInterceptors(ReceiveFile('video'))
  sendMedia(@UploadedFile() file?: ReceivedFile) {
    return this.uploads.store(file, 'midia', ['photo', 'video']);
  }

  @Get('arquivo')
  async open(@Query('path') path: string, @Req() request: Request, @Res() response: Response) {
    await sendStoredFile(request, response, (await this.storage.open(path))!, 'private');
  }
}

@Module({ imports: [StorageModule], controllers: [FilesController] })
class FilesModule {}

/** Arquivo de verdade, em disco de verdade, passando pelo HTTP. */
describe('arquivos em disco', () => {
  let app: INestApplication;
  let baseUrl: string;
  let directory: string;
  let storage: DiskFileStorage;
  const previousDirectory = process.env.FILES_DIRECTORY;

  beforeAll(async () => {
    directory = await mkdtemp(join(tmpdir(), 'ritmo-arquivos-'));
    process.env.FILES_DIRECTORY = directory;
    app = await NestFactory.create(FilesModule, { logger: false });
    storage = app.get(FILE_STORAGE);
    await app.listen(0, '127.0.0.1');
    baseUrl = await app.getUrl();
  });

  beforeEach(() => jest.spyOn(storage, 'readDiskSpace').mockResolvedValue(null));
  afterEach(() => jest.restoreAllMocks());
  afterAll(async () => {
    await app.close();
    await rm(directory, { recursive: true, force: true });
    if (previousDirectory === undefined) delete process.env.FILES_DIRECTORY;
    else process.env.FILES_DIRECTORY = previousDirectory;
  });

  async function send(route: string, content?: Buffer, fileName = 'minha foto.png') {
    const form = new FormData();
    if (content) form.append('file', new Blob([new Uint8Array(content)]), fileName);
    const response = await fetch(`${baseUrl}/${route}`, { method: 'POST', body: form });
    return { status: response.status, body: await response.json() };
  }
  const openFile = (path: string, headers: Record<string, string> = {}) =>
    fetch(`${baseUrl}/arquivo?path=${path}`, { headers });
  const temporaryFiles = () => readdir(join(directory, '.recebendo'));

  it('guarda com nome gerado aqui e devolve o mesmo conteúdo', async () => {
    const content = fileOf(JPEG_HEADER);
    const { status, body } = await send('foto', content, '../../etc/passwd.png');
    expect(status).toBe(201);
    expect(body.path).toMatch(/^fotos\/[0-9a-f-]{36}\.jpg$/);

    const response = await openFile(body.path);
    expect(response.headers.get('content-type')).toBe('image/jpeg');
    expect(Buffer.from(await response.arrayBuffer())).toEqual(content);
    expect(await temporaryFiles()).toEqual([]);
  });

  it('confere o tipo pelo conteúdo, não pelo nome', async () => {
    const { status, body } = await send('foto', Buffer.from('<script>'), 'foto.jpg');
    expect(status).toBe(415);
    expect(body.message).toContain('Envie foto em JPG');
    expect((await send('foto', fileOf(MP4_HEADER))).status).toBe(415);
    expect(await temporaryFiles()).toEqual([]);
  });

  it('foto e vídeo têm limites próprios', async () => {
    const largePhoto = fileOf(JPEG_HEADER, 11 * MEGABYTE);
    const cutWhileReceiving = await send('foto', largePhoto);
    expect(cutWhileReceiving).toMatchObject({ status: 413 });
    expect(cutWhileReceiving.body.message).toContain('A foto passa de 10 MB');

    const photoWhereVideoFits = await send('midia', largePhoto);
    expect(photoWhereVideoFits.body.message).toContain('A foto passa de 10 MB');
    expect((await send('midia', fileOf(MP4_HEADER, 11 * MEGABYTE))).status).toBe(201);
    const largeVideo = await send('midia', fileOf(MP4_HEADER, 31 * MEGABYTE));
    expect(largeVideo.body.message).toContain('O vídeo passa de 30 MB');
    expect(await temporaryFiles()).toEqual([]);
  });

  it('sem arquivo, diz o que falta', async () => {
    expect(await send('foto')).toMatchObject({ status: 400 });
  });

  it('com o disco quase cheio, recusa antes de derrubar o banco', async () => {
    jest
      .spyOn(storage, 'readDiskSpace')
      .mockResolvedValue({ totalInBytes: 100, freeInBytes: 4, usedPercent: 96 });
    const { status, body } = await send('foto', fileOf(JPEG_HEADER));
    expect(status).toBe(507);
    expect(body.message).toContain('sem espaço');
    expect(await temporaryFiles()).toEqual([]);
  });

  it('entrega só o pedaço pedido, como o vídeo do iPhone precisa', async () => {
    const { body } = await send('midia', fileOf(MP4_HEADER));
    const piece = await openFile(body.path, { Range: 'bytes=4-7' });
    expect(piece.status).toBe(206);
    expect(piece.headers.get('content-range')).toBe('bytes 4-7/112');
    expect(await piece.text()).toBe('ftyp');
    expect((await openFile(body.path, { Range: 'bytes=900-' })).status).toBe(416);
  });

  it('não reenvia o que o navegador já tem', async () => {
    const { body } = await send('foto', fileOf(JPEG_HEADER));
    const etag = (await openFile(body.path)).headers.get('etag')!;
    // o fetch do Node, sem o Cache-Control, pediria para ignorar o que já tem
    const headers = { 'If-None-Match': etag, 'Cache-Control': 'max-age=0' };
    expect((await openFile(body.path, headers)).status).toBe(304);
  });

  it('apagar tira do disco, e apagar de novo não é erro', async () => {
    const { body } = await send('foto', fileOf(JPEG_HEADER));
    await storage.delete([body.path]);
    expect(await storage.open(body.path)).toBeNull();
    expect((await storage.list()).map(({ path }) => path)).not.toContain(body.path);
    await expect(storage.delete([body.path])).resolves.toBeUndefined();
  });

  it('nenhum caminho sai da pasta dos arquivos', async () => {
    await expect(storage.open('../../etc/passwd')).rejects.toThrow('fora da pasta');
  });

  it('lê o espaço do disco', async () => {
    jest.restoreAllMocks();
    const diskSpace = await storage.readDiskSpace();
    expect(diskSpace!.totalInBytes).toBeGreaterThan(diskSpace!.freeInBytes);
    expect(diskSpace!.usedPercent).toBeGreaterThan(0);
  });
});
