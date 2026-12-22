/**
 * Compares what the app reads from the images in `images/` with their transcriptions.
 * Usage: bun evaluate.ts [--without-simd] [name...]
 *
 * An image `images/name.jpg` (or .png, .webp) needs a transcription `images/name.board`: one line per row,
 * with "." for an empty square, "_" for a blank and an uppercase letter for a tile. Digraphs are not supported.
 * The images are not in the repository, because we do not own them.
 */

import { readdirSync, readFileSync } from 'fs';
import path from 'path';

import { getNetworks } from '../../packages/scrabble-solver/src/board-reader/getNetworks';
import { BLANK_TILE, EMPTY } from '../../packages/scrabble-solver/src/board-reader/recognition/constants';
import { recognizeBoard } from '../../packages/scrabble-solver/src/board-reader/recognition/recognizeBoard';
import { type RecognizedCell } from '../../packages/scrabble-solver/src/board-reader/recognition/types';
import { readBinaryFile, readImage } from '../../packages/scrabble-solver/src/test/readImage';

const IMAGES = path.join(import.meta.dir, 'images');
const MODELS = path.join(import.meta.dir, '../../packages/scrabble-solver/src/board-reader/models');
const ALPHABET = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];

const parameters = process.argv.slice(2);
const names = parameters.filter((parameter) => !parameter.startsWith('--'));
const networks = await getNetworks({
  cells: await readBinaryFile(path.join(MODELS, 'cells.bin')),
  kernels: parameters.includes('--without-simd')
    ? new ArrayBuffer(0)
    : await readBinaryFile(path.join(MODELS, 'kernels.wasm')),
  locator: await readBinaryFile(path.join(MODELS, 'locator.bin')),
});

for (const file of readdirSync(IMAGES).sort()) {
  const { ext, name } = path.parse(file);

  if (ext !== '.board' && (names.length === 0 || names.includes(name))) {
    const image = await readImage(path.join(IMAGES, file));
    const start = performance.now();
    const cells = recognizeBoard(networks, image, ALPHABET);
    const time = Math.round(performance.now() - start);
    const expected = readFileSync(path.join(IMAGES, `${name}.board`), 'utf-8').trim();
    console.log(`${name}: ${cells ? compare(cells, expected.split('\n')) : 'no board found'}, ${time} ms`);
  }
}

function compare(cells: RecognizedCell[][], expected: string[]): string {
  if (cells.length !== expected.length || cells[0].length !== expected[0].length) {
    return `wrong size: ${cells[0].length}x${cells.length}`;
  }

  const mistakes = cells.flatMap((row, y) => {
    return row.flatMap((cell, x) => {
      const actual = { [BLANK_TILE]: '_', [EMPTY]: '.' }[cell.value] ?? cell.value;
      return actual === expected[y][x] ? [] : [`${expected[y][x]}>${actual} (${cell.confidence.toFixed(2)})`];
    });
  });

  return `${cells[0].length}x${cells.length}, ${mistakes.length} mistakes ${mistakes.join(' ')}`;
}
