import { languages } from '@scrabble-solver/configs';
import { Locale } from '@scrabble-solver/types';
import { describe, expect, it } from 'bun:test';
import { join } from 'node:path';

import { LOCALE_FEATURES } from '../../i18n/constants';
import { readBinaryFile, readImage } from '../../test/readImage';
import { getNetworks } from '../getNetworks';

import { BLANK_TILE, EMPTY } from './constants';
import { recognizeBoard } from './recognizeBoard';
import { type Letters, type Pixels, type RecognizedCell } from './types';

/** The networks take a second or two, but several times longer on a busy machine. */
const TIMEOUT = 30_000;

const LETTERS: Letters = { blankOnly: [], tiles: Array.from('ABCDEFGHIJKLMNOPQRSTUVWXYZ') };
const MODELS = join(import.meta.dir, '../models');

/** The board in `src/test/board.jpg`, see `training/board-reader/render_fixture.py`. */
const BOARD = [
  '...............',
  '...............',
  '....J..........',
  '....U..........',
  '....M...Z......',
  '....P_OTO......',
  '....E...D......',
  '....R...I......',
  '....S...A......',
  '.....QUICK.....',
  '.........E.....',
  '......E_VY.....',
  '...............',
  '...............',
  '...............',
];

/** The same board in `src/test/screenshot.png`, with a used blank instead of each blank. */
const SCREENSHOT_BOARD = BOARD.map((row) => row.replace('P_OTO', 'PrOTO').replace('E_VY', 'EnVY'));

const cells = await readBinaryFile(join(MODELS, 'cells.bin'));
const locator = await readBinaryFile(join(MODELS, 'locator.bin'));
const kernels = await readBinaryFile(join(MODELS, 'kernels.wasm'));
const photo = await readImage(join(import.meta.dir, '../../test/board.jpg'));
const screenshot = await readImage(join(import.meta.dir, '../../test/screenshot.png'));
const networks = await getNetworks({ cells, kernels, locator });

describe('recognizeBoard', () => {
  it(
    'reads every tile and blank of a tilted board',
    () => {
      expect(format(recognizeBoard(networks, photo, LETTERS))).toEqual(BOARD);
    },
    TIMEOUT,
  );

  it(
    'reads the same without WebAssembly SIMD',
    async () => {
      const slowNetworks = await getNetworks({ cells, kernels: new ArrayBuffer(0), locator });

      expect(format(recognizeBoard(slowNetworks, photo, LETTERS))).toEqual(BOARD);
    },
    TIMEOUT,
  );

  it(
    'reads a board turned upside down',
    () => {
      expect(format(recognizeBoard(networks, turnUpsideDown(photo), LETTERS))).toEqual(BOARD);
    },
    TIMEOUT,
  );

  it(
    'reads letters of used blanks, but no blanks in squares with a bonus, from a screenshot of a game',
    () => {
      expect(format(recognizeBoard(networks, screenshot, LETTERS))).toEqual(SCREENSHOT_BOARD);
    },
    TIMEOUT,
  );

  it(
    'reads a part of a board, cut in the middle of cells',
    () => {
      // The window ends inside the columns D and M, and the rows 2 and 13.
      const part = crop(screenshot, { height: 420, left: 202, top: 172, width: 320 });

      expect(format(recognizeBoard(networks, part, LETTERS))).toEqual(
        SCREENSHOT_BOARD.slice(2, 13).map((row) => row.slice(4, 12)),
      );
    },
    TIMEOUT,
  );

  it(
    'reads letters without a tile only on used blanks',
    () => {
      const tiles = LETTERS.tiles.filter((letter) => letter !== 'Q');
      const values = recognizeBoard(networks, photo, { blankOnly: ['Q'], tiles })
        ?.flat()
        .map(({ value }) => value);

      expect(values).toBeDefined();
      expect(values).not.toContain('Q');
    },
    TIMEOUT,
  );

  it(
    'reads a letter without a tile on a used blank',
    () => {
      const tiles = LETTERS.tiles.filter((letter) => letter !== 'N');

      expect(format(recognizeBoard(networks, screenshot, { blankOnly: ['N'], tiles }))).toEqual(SCREENSHOT_BOARD);
    },
    TIMEOUT,
  );

  it.each([
    ['a plain image', () => 255],
    ['a gradient', (x: number, y: number) => (x + y) / 4],
    ['a chessboard', (x: number, y: number) => ((Math.floor(x / 50) + Math.floor(y / 50)) % 2) * 255],
  ])('finds no board in %s', (_name, getBrightness) => {
    expect(recognizeBoard(networks, createImage(400, getBrightness), LETTERS)).toBeUndefined();
  });
});

describe('letters', () => {
  it.each(Object.values(Locale))('include every tile of %s only if it offers reading images', (locale) => {
    const tiles = Object.values(languages)
      .filter((config) => config.locale === locale)
      .flatMap((config) => config.alphabet.map((character) => character.toLocaleUpperCase(locale)));

    expect(tiles.every((tile) => networks.cells.classes.includes(tile))).toBe(LOCALE_FEATURES[locale].boardImages);
  });
});

function format(board: RecognizedCell[][] | undefined): string[] | undefined {
  const symbols: Record<string, string> = { [BLANK_TILE]: '_', [EMPTY]: '.' };

  return board?.map((row) => row.map(formatCell).join(''));

  function formatCell({ isUsedBlank, value }: RecognizedCell): string {
    return isUsedBlank ? value.toLowerCase() : (symbols[value] ?? value);
  }
}

function crop({ data, width }: Pixels, area: { height: number; left: number; top: number; width: number }): Pixels {
  const rows = Array.from({ length: area.height }, (_, row) => {
    const start = ((area.top + row) * width + area.left) * 4;
    return data.subarray(start, start + area.width * 4);
  });
  const cropped = new Uint8ClampedArray(area.width * area.height * 4);
  rows.forEach((row, index) => cropped.set(row, index * area.width * 4));

  return { data: cropped, height: area.height, width: area.width };
}

function turnUpsideDown({ data, height, width }: Pixels): Pixels {
  const pixels = new Uint32Array(data.slice().buffer).reverse();

  return { data: new Uint8ClampedArray(pixels.buffer), height, width };
}

function createImage(size: number, getBrightness: (x: number, y: number) => number): Pixels {
  const data = new Uint8ClampedArray(size * size * 4);

  for (let index = 0; index < size * size; ++index) {
    const brightness = getBrightness(index % size, Math.floor(index / size));
    data.set([brightness, brightness, brightness, 255], index * 4);
  }

  return { data, height: size, width: size };
}
