import { languages } from '@scrabble-solver/configs';
import { Locale } from '@scrabble-solver/types';
import { describe, expect, it } from 'bun:test';
import { join } from 'node:path';

import { LOCALE_FEATURES } from '../../i18n/constants';
import { readBinaryFile, readImage } from '../../test/readImage';
import { getNetworks } from '../getNetworks';

import { BLANK_TILE, EMPTY } from './constants';
import { recognizeBoard } from './recognizeBoard';
import { type Pixels, type RecognizedCell } from './types';

const ALPHABET = Array.from('ABCDEFGHIJKLMNOPQRSTUVWXYZ');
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

const cells = await readBinaryFile(join(MODELS, 'cells.bin'));
const locator = await readBinaryFile(join(MODELS, 'locator.bin'));
const kernels = await readBinaryFile(join(MODELS, 'kernels.wasm'));
const photo = await readImage(join(import.meta.dir, '../../test/board.jpg'));
const networks = await getNetworks({ cells, kernels, locator });

describe('recognizeBoard', () => {
  it('reads every tile and blank of a tilted board', () => {
    expect(format(recognizeBoard(networks, photo, ALPHABET))).toEqual(BOARD);
  });

  it('reads the same without WebAssembly SIMD', async () => {
    const slowNetworks = await getNetworks({ cells, kernels: new ArrayBuffer(0), locator });

    expect(format(recognizeBoard(slowNetworks, photo, ALPHABET))).toEqual(BOARD);
  });

  it('reads a board turned upside down', () => {
    expect(format(recognizeBoard(networks, turnUpsideDown(photo), ALPHABET))).toEqual(BOARD);
  });

  it('reads only letters of the alphabet', () => {
    const alphabet = ALPHABET.filter((letter) => letter !== 'Q');
    const values = recognizeBoard(networks, photo, alphabet)
      ?.flat()
      .map(({ value }) => value);

    expect(values).toBeDefined();
    expect(values).not.toContain('Q');
  });

  it.each([
    ['a plain image', () => 255],
    ['a gradient', (x: number, y: number) => (x + y) / 4],
    ['a chessboard', (x: number, y: number) => ((Math.floor(x / 50) + Math.floor(y / 50)) % 2) * 255],
  ])('finds no board in %s', (_name, getBrightness) => {
    expect(recognizeBoard(networks, createImage(400, getBrightness), ALPHABET)).toBeUndefined();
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

  return board?.map((row) => row.map(({ value }) => symbols[value] ?? value).join(''));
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
