import { mkdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import sharp from 'sharp';

const assetsDir = fileURLToPath(new URL('../assets/', import.meta.url));
const svg = await readFile(join(assetsDir, 'icon-mark.svg'));
await mkdir(assetsDir, { recursive: true });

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
  .toFile(join(assetsDir, 'icon.png'));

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
  .toFile(join(assetsDir, 'adaptive-icon.png'));

console.log('Generated Teresia launcher icon and Android adaptive foreground.');
