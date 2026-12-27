import { detectFileType, fileTypeOf } from './file-types';

const iso = (brand: string) => Buffer.from(`\0\0\0\x20ftyp${brand}\0\0\0\0`, 'latin1');

describe('tipo do arquivo pelo conteúdo', () => {
  it.each([
    ['jpg', Buffer.from([0xff, 0xd8, 0xff, 0xe0])],
    ['png', Buffer.from('\x89PNG\r\n\x1a\n....', 'latin1')],
    ['gif', Buffer.from('GIF89a')],
    ['webp', Buffer.from('RIFF\0\0\0\0WEBPVP8 ', 'latin1')],
    ['mp4', iso('isom')],
    ['mov', iso('qt  ')],
    ['webm', Buffer.from('\x1a\x45\xdf\xa3....webm', 'latin1')],
  ])('reconhece %s', (extension, firstBytes) => {
    expect(detectFileType(firstBytes)?.extension).toBe(extension);
  });

  it.each([
    ['HEIC do iPhone', iso('heic')],
    ['página HTML', Buffer.from('<html><script>')],
    ['SVG, que pode levar script', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg">')],
    ['programa', Buffer.from('MZ\x90\0', 'latin1')],
    ['MKV', Buffer.from('\x1a\x45\xdf\xa3....matroska', 'latin1')],
    ['arquivo vazio', Buffer.alloc(0)],
  ])('recusa %s', (_name, firstBytes) => {
    expect(detectFileType(firstBytes)).toBeNull();
  });

  it('sabe servir o que guardou', () => {
    expect(fileTypeOf('exercicios/rafael/1.mov')?.contentType).toBe('video/quicktime');
    expect(fileTypeOf('.recebendo/a1b2')).toBeNull();
  });
});
