import { getConfig } from '@scrabble-solver/configs';
import { Game, Locale } from '@scrabble-solver/types';
import { describe, expect, it } from 'bun:test';

import { isPartial } from './isPartial';
import { EMPTY } from './recognition/constants';
import { type RecognizedCell } from './recognition/types';

const config = getConfig(Game.Scrabble, Locale.EN_US);

describe('isPartial', () => {
  it.each([
    ['the whole board', 0, 0, false],
    ['a bigger board', 2, 2, false],
    ['a board without a column', -1, 0, true],
    ['a board without a row', 0, -1, true],
  ])('tells whether an image shows %s', (_name, extraColumns, extraRows, expected) => {
    const cells = createCells(config.boardWidth + extraColumns, config.boardHeight + extraRows);

    expect(isPartial(cells, config)).toBe(expected);
  });
});

function createCells(columns: number, rows: number): RecognizedCell[][] {
  return Array.from({ length: rows }, () => {
    return Array.from({ length: columns }, () => ({ confidence: 1, isUsedBlank: false, value: EMPTY }));
  });
}
