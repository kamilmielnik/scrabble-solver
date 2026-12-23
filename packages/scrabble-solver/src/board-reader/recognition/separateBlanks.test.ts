import { describe, expect, it } from 'bun:test';

import { type Color, separateBlanks } from './separateBlanks';

const BLANK_INDEX = 0;
const EMPTY_INDEX = 1;

const BLUE = [-0.2, 0, 0.4];
const GREEN = [-0.4, 0, -0.4];
const WHITE = [0.5, 0.5, 0.5];
const YELLOW = [0.4, 0.3, -0.1];

describe('separateBlanks', () => {
  it('finds a blank in the color of the letters', () => {
    const blank = createCell('unknown', YELLOW, YELLOW);

    expect(isBlank(blank, [...createLetters(YELLOW, YELLOW), ...createEmptySquares(GREEN)])).toBe(true);
  });

  it('finds no blank in the color of empty squares', () => {
    const empty = createCell('unknown', GREEN, GREEN);

    expect(isBlank(empty, [...createLetters(YELLOW, YELLOW), ...createEmptySquares(GREEN)])).toBe(false);
  });

  it('finds no blank in a square with the color of tiles but the edge of an empty square', () => {
    const bonus = createCell('unknown', BLUE, WHITE);
    const others = [...createLetters(YELLOW, YELLOW), ...createLetters(BLUE, BLUE), ...createEmptySquares(WHITE)];

    expect(isBlank(bonus, others)).toBe(false);
  });

  it('ignores edges when tiles do not cover the edges of squares', () => {
    const blank = createCell('unknown', YELLOW, WHITE);

    expect(isBlank(blank, [...createLetters(YELLOW, WHITE), ...createEmptySquares(WHITE)])).toBe(true);
  });
});

function isBlank(cell: ReturnType<typeof createCell>, others: ReturnType<typeof createCell>[]): boolean {
  separateBlanks([cell, ...others], { blankIndex: BLANK_INDEX, emptyIndex: EMPTY_INDEX });
  return cell.probabilities[BLANK_INDEX] > cell.probabilities[EMPTY_INDEX];
}

function createLetters(color: Color, edgeColor: Color) {
  return Array.from({ length: 5 }, () => createCell('letter', color, edgeColor));
}

function createEmptySquares(color: Color) {
  return Array.from({ length: 5 }, () => createCell('empty', color, color));
}

function createCell(type: 'empty' | 'letter' | 'unknown', color: Color, edgeColor: Color) {
  const probabilities = { empty: [0, 1, 0], letter: [0, 0, 1], unknown: [0.5, 0.5, 0] }[type];
  return { color, edgeColor, probabilities: [...probabilities] };
}
