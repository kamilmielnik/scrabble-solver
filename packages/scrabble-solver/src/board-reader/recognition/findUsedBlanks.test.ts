import { describe, expect, it } from 'bun:test';

import { findUsedBlanks } from './findUsedBlanks';
import { type Color } from './separateBlanks';

const BLANK_INDEX = 0;
const EMPTY_INDEX = 1;

const GRAY = [0.4, 0.4, 0.4];
const GREEN = [-0.2, 0.2, -0.2];
const YELLOW = [0.5, 0.3, -0.2];

interface Letter {
  color: Color;
  probabilities: number[];
  usedBlankScore: number;
}

describe('findUsedBlanks', () => {
  it('finds letters that look like used blanks', () => {
    const [first, second, ...others] = createLetters(2, 8);

    expect(find([first, second, ...others])).toEqual([first, second]);
  });

  it('ignores cells without a letter', () => {
    const empty = { color: GRAY, probabilities: [0.1, 0.8, 0.1], usedBlankScore: 5 };
    const blank = { color: GRAY, probabilities: [0.8, 0.1, 0.1], usedBlankScore: 5 };

    expect(find([empty, blank, ...createLetters(0, 5)])).toEqual([]);
  });

  it('finds none when most letters look like used blanks, because the game shows no points', () => {
    expect(find(createLetters(5, 0))).toEqual([]);
    expect(find(createLetters(20, 20))).toEqual([]);
  });

  it('ignores letters that it is not certain about', () => {
    const [first, ...others] = createLetters(1, 9);

    expect(find([{ ...first, usedBlankScore: 1 }, ...others])).toEqual([]);
  });

  it('finds none when most letters could be used blanks, but only a few certainly are', () => {
    const unsure = createLetters(0, 8).map((letter) => ({ ...letter, usedBlankScore: 1 }));

    expect(find([...createLetters(2, 0), ...unsure])).toEqual([]);
  });

  it('finds gray letters among colorful ones when the game shows no points', () => {
    const colorful = [...paint(createLetters(6, 0), YELLOW), ...paint(createLetters(6, 0), GREEN)];
    const gray = paint(createLetters(2, 0), GRAY);

    expect(find([...colorful, ...gray])).toEqual(gray);
  });

  it('does not take gray letters for used blanks when the game shows points, or when all or many letters are gray', () => {
    expect(find([...paint(createLetters(0, 8), YELLOW), ...paint(createLetters(0, 1), GRAY)])).toEqual([]);
    expect(find(paint(createLetters(12, 0), GRAY))).toEqual([]);
    expect(find([...paint(createLetters(7, 0), YELLOW), ...paint(createLetters(5, 0), GRAY)])).toEqual([]);
  });

  it('finds two on a board with a few tiles', () => {
    const letters = createLetters(2, 1);

    expect(find(letters)).toEqual(letters.slice(0, 2));
  });
});

function find(cells: Letter[]) {
  return Array.from(findUsedBlanks(cells, { blankIndex: BLANK_INDEX, emptyIndex: EMPTY_INDEX }));
}

function createLetters(usedBlanks: number, others: number): Letter[] {
  return Array.from({ length: usedBlanks + others }, (_, index) => ({
    color: YELLOW,
    probabilities: [0, 0, 1],
    usedBlankScore: index < usedBlanks ? 8 : -8,
  }));
}

function paint(letters: Letter[], color: Color): Letter[] {
  return letters.map((letter) => ({ ...letter, color }));
}
