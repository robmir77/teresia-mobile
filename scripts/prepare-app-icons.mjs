import { mkdir, readFile } from 'node:fs/promises';
import sharp from 'sharp';

const root = new URL('../assets/', import.meta.url);
const svg = await readFile(new URL('icon-mark.svg', root));
await mkdir(root, { recursive: true });

const mainMark = await sharp(svg).resize(820, 820, { fit: 'contain' }).png().toBuffer();
await sharp({
  create: {
    width: 1024,
    height: 1024,
    channels: 3,
    background: '#061943',
  },
})
  .composite([{ input: mainMark, gravity: 'centre' }])
  .png()
  .toFile(new URL('icon.png', root).pathname);

const adaptiveMark = await sharp(svg).resize(680, 680, { fit: 'contain' }).png().toBuffer();
await sharp({
  create: {
    width: 1024,
    height: 1024,
    channels: 4,
    background: { r: 0, g: 0, b: 0, alpha: 0 },
  },
})
  .composite([{ input: adaptiveMark, gravity: 'centre' }])
  .png()
  .toFile(new URL('adaptive-icon.png', root).pathname);

console.log('Generated Teresia launcher icon and Android adaptive foreground.');
