import { Image } from 'bun';
import { readFile } from 'fs/promises';
import { inflateSync } from 'zlib';

import { type Pixels } from '../board-reader/recognition/types';

const PNG_SIGNATURE_SIZE = 8;
/** What the app shrinks images to, see `board-reader/readImage.ts`. */
const MAX_SIZE = 2000;

/**
 * Decodes an image file the way that the app does it in browsers. Bun has no access to pixels, but it can turn any
 * image into a PNG file, which is simple to read.
 */
export async function readImage(filepath: string): Promise<Pixels> {
  const options = { fit: 'inside', withoutEnlargement: true } as const;
  const png = await new Image(filepath).resize(MAX_SIZE, MAX_SIZE, options).png().buffer();
  return readPng(png);
}

export async function readBinaryFile(filepath: string): Promise<ArrayBuffer> {
  return new Uint8Array(await readFile(filepath)).buffer;
}

function readPng(png: Buffer): Pixels {
  const compressed: Buffer[] = [];
  let offset = PNG_SIGNATURE_SIZE;

  while (offset < png.length) {
    const length = png.readUInt32BE(offset);

    if (png.toString('latin1', offset + 4, offset + 8) === 'IDAT') {
      compressed.push(png.subarray(offset + 8, offset + 8 + length));
    }

    offset += length + 12;
  }

  const [width, height] = [png.readUInt32BE(16), png.readUInt32BE(20)];
  const [bitDepth, colorType] = png.subarray(24, 26);
  const channels = { 2: 3, 6: 4 }[colorType];

  if (bitDepth !== 8 || !channels) {
    throw new Error(`Unsupported PNG: ${bitDepth} bits, color type ${colorType}`);
  }

  const bytes = removeFilters(inflateSync(Buffer.concat(compressed)), width * channels, channels);
  const data = new Uint8ClampedArray(width * height * 4).fill(255);

  for (let index = 0; index < width * height; ++index) {
    data.set(bytes.subarray(index * channels, (index + 1) * channels), index * 4);
  }

  return { data, height, width };
}

/** PNG stores the difference between each byte and the ones to the left (a), above (b) and between them (c). */
function removeFilters(filtered: Buffer, rowSize: number, channels: number): Uint8Array {
  const rowsCount = filtered.length / (rowSize + 1);
  const bytes = new Uint8Array(rowsCount * rowSize);

  for (let row = 0; row < rowsCount; ++row) {
    const filter = filtered[row * (rowSize + 1)];

    for (let column = 0; column < rowSize; ++column) {
      const index = row * rowSize + column;
      const a = column < channels ? 0 : bytes[index - channels];
      const b = row === 0 ? 0 : bytes[index - rowSize];
      const c = column < channels || row === 0 ? 0 : bytes[index - rowSize - channels];
      const predictions = [0, a, b, Math.floor((a + b) / 2), predict(a, b, c)];
      bytes[index] = filtered[row * (rowSize + 1) + column + 1] + predictions[filter];
    }
  }

  return bytes;
}

function predict(a: number, b: number, c: number): number {
  const estimate = a + b - c;
  const distances = [a, b, c].map((value) => Math.abs(estimate - value));
  return [a, b, c][distances.indexOf(Math.min(...distances))];
}
