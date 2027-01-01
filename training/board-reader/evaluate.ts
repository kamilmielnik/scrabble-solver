/**
 * Compares what the app reads from the images in `images/` and its subdirectories with their transcriptions.
 * Usage: bun evaluate.ts [--without-simd] [--print] [--models=directory] [part of a path...]
 *
 * An image `images/name.jpg` (or .png, .webp) needs a transcription `images/name.board`: one line per row,
 * with "." for an empty square, "_" for a blank, an uppercase letter for a tile and a lowercase one for a used blank.
 * Digraphs are not supported. The last line can be `locale=pl-PL`, otherwise it is English.
 * The images are not in the repository, because we do not own them.
 */

import { getConfig } from '@scrabble-solver/configs';
import { Game, Locale } from '@scrabble-solver/types';
import { existsSync, readdirSync, readFileSync } from 'fs';
import path from 'path';

import { getNetworks } from '../../packages/scrabble-solver/src/board-reader/getNetworks';
import { BLANK_TILE, EMPTY } from '../../packages/scrabble-solver/src/board-reader/recognition/constants';
import { recognizeBoard } from '../../packages/scrabble-solver/src/board-reader/recognition/recognizeBoard';
import { type RecognizedCell } from '../../packages/scrabble-solver/src/board-reader/recognition/types';
import { readBinaryFile, readImage } from '../../packages/scrabble-solver/src/test/readImage';

/** How many rows and columns at the edge of the image can be missing or additional, when a part of them is visible. */
const MAX_OFFSET = 4;

const IMAGES = path.join(import.meta.dir, 'images');
const LOCALE_PREFIX = 'locale=';
const MODELS = path.join(import.meta.dir, '../../packages/scrabble-solver/src/board-reader/models');

const parameters = process.argv.slice(2);
const names = parameters.filter((parameter) => !parameter.startsWith('--'));
const models = parameters.find((parameter) => parameter.startsWith('--models='))?.split('=')[1] ?? MODELS;
const networks = await getNetworks({
  cells: await readBinaryFile(path.join(models, 'cells.bin')),
  kernels: parameters.includes('--without-simd')
    ? new ArrayBuffer(0)
    : await readBinaryFile(path.join(MODELS, 'kernels.wasm')),
  locator: await readBinaryFile(path.join(models, 'locator.bin')),
});
const totals = { blanks: 0, boards: 0, found: 0, mistakes: 0 };

for (const file of (readdirSync(IMAGES, { recursive: true }) as string[]).sort()) {
  const { dir, ext, name } = path.parse(file);
  const transcription = path.join(IMAGES, dir, `${name}.board`);
  const isSelected = names.length === 0 || names.some((part) => file.includes(part));

  if (ext !== '' && ext !== '.board' && isSelected && existsSync(transcription)) {
    const lines = readFileSync(transcription, 'utf-8').trim().split('\n');
    const locale = (
      lines.at(-1)?.startsWith(LOCALE_PREFIX) ? lines.pop()?.slice(LOCALE_PREFIX.length) : 'en-US'
    ) as Locale;
    const { blankOnlyCharacters, tiles } = getConfig(Game.Scrabble, locale);
    const letters = {
      blankOnly: blankOnlyCharacters.map((character) => character.toLocaleUpperCase(locale)),
      tiles: tiles.map(({ character }) => character.toLocaleUpperCase(locale)),
    };
    const image = await readImage(path.join(IMAGES, file));
    const start = performance.now();
    const cells = recognizeBoard(networks, image, letters);
    const time = Math.round(performance.now() - start);
    ++totals.boards;
    console.log(`${file}: ${cells ? compare(cells, lines, locale) : describeMissing(lines)}, ${time} ms`);
  }
}

console.log(
  `${totals.found} of ${totals.boards} boards found, ${totals.mistakes} mistakes, and ${totals.blanks} in used blanks`,
);

/** The app needs a few letters to be sure that it sees a board, so it is right not to find an empty one. */
function describeMissing(expected: string[]): string {
  const isEmpty = !/[^._]/.test(expected.join(''));
  totals.found += isEmpty ? 1 : 0;
  return isEmpty ? 'an empty board, rightly not found' : 'NO BOARD FOUND';
}

function compare(cells: RecognizedCell[][], expected: string[], locale: Locale): string {
  const actual = cells.map((row) => {
    return row.map(({ isUsedBlank, value }) => {
      const symbol = { [BLANK_TILE]: '_', [EMPTY]: '.' }[value] ?? value;
      return isUsedBlank ? symbol.toLocaleLowerCase(locale) : symbol;
    });
  });
  const offsets = Array.from({ length: 2 * MAX_OFFSET + 1 }, (_, index) => index - MAX_OFFSET);
  const isSameSize = actual.length === expected.length && actual[0].length === expected[0].length;
  const results = offsets.flatMap((x) => offsets.map((y) => findMistakes(actual, expected, x, y, locale)));
  const [{ blanks, mistakes, offset }] = results.sort((a, b) => a.mistakes.length - b.mistakes.length);

  ++totals.found;
  totals.blanks += blanks.length;
  totals.mistakes += mistakes.length;

  return [
    `${actual[0].length}x${actual.length}${isSameSize ? '' : ` instead of ${expected[0].length}x${expected.length}`}`,
    ...(isSameSize && offset !== '0,0' ? [`moved by ${offset}`] : []),
    `${mistakes.length} mistakes ${count(mistakes)}`,
    `used blanks: ${blanks.length === 0 ? 'ok' : count(blanks)}`,
    ...(parameters.includes('--print') ? [`\n${actual.map((row) => row.join('')).join('\n')}\n`] : []),
  ].join(', ');
}

function count(mistakes: string[]): string {
  const unique = Array.from(new Set(mistakes));
  const counts = unique.map((mistake) => mistakes.filter((other) => other === mistake).length);
  return unique.map((mistake, index) => (counts[index] > 1 ? `${counts[index]}×${mistake}` : mistake)).join(' ');
}

function findMistakes(actual: string[][], expected: string[], offsetX: number, offsetY: number, locale: Locale) {
  const blanks: string[] = [];
  const mistakes: string[] = [];

  for (let y = -MAX_OFFSET; y < expected.length + MAX_OFFSET; ++y) {
    for (let x = -MAX_OFFSET; x < expected[0].length + MAX_OFFSET; ++x) {
      const actualTile = actual[y + offsetY]?.[x + offsetX] ?? '.';
      const expectedTile = expected[y]?.[x] ?? '.';

      if (actualTile.toLocaleUpperCase(locale) !== expectedTile.toLocaleUpperCase(locale)) {
        mistakes.push(`${expectedTile}>${actualTile}`);
      } else if (actualTile !== expectedTile) {
        blanks.push(`${expectedTile}>${actualTile}`);
      }
    }
  }

  return { blanks, mistakes, offset: `${offsetX},${offsetY}` };
}
