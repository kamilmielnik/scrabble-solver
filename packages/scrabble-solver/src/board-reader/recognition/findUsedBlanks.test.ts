import { describe, expect, it } from 'bun:test';

import { findUsedBlanks } from './findUsedBlanks';

const BLANK_INDEX = 0;
const EMPTY_INDEX = 1;

describe('findUsedBlanks', () => {
  it('finds letters that look like used blanks', () => {
    const [first, second, ...others] = createLetters(2, 8);

    expect(find([first, second, ...others])).toEqual([first, second]);
  });

  it('ignores cells without a letter', () => {
    const empty = { probabilities: [0.1, 0.8, 0.1], usedBlankScore: 5 };
    const blank = { probabilities: [0.8, 0.1, 0.1], usedBlankScore: 5 };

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

  it('finds two on a board with a few tiles', () => {
    const letters = createLetters(2, 1);

    expect(find(letters)).toEqual(letters.slice(0, 2));
  });
});

function find(cells: { probabilities: number[]; usedBlankScore: number }[]) {
  return Array.from(findUsedBlanks(cells, { blankIndex: BLANK_INDEX, emptyIndex: EMPTY_INDEX }));
}

function createLetters(usedBlanks: number, others: number) {
  return Array.from({ length: usedBlanks + others }, (_, index) => ({
    probabilities: [0, 0, 1],
    usedBlankScore: index < usedBlanks ? 8 : -8,
  }));
}
