/* eslint-disable no-bitwise */
import { type PackedResults, Cell, Locale, Result, Tile } from '@scrabble-solver/types';

import { type VerifiedWord } from '../types';

interface ResultOptions {
  blanks?: number[];
  collisions?: string[];
  id?: number;
  isHorizontal?: boolean;
  placed?: number[];
  points?: number;
  word?: string;
  x?: number;
  y?: number;
}

/**
 * `placed` lists the indices of the letters the move adds to the board; the other letters already lie on it.
 */
export function createResult({
  blanks = [],
  collisions = [],
  id = 1,
  isHorizontal = true,
  placed,
  points = 10,
  word = 'cat',
  x = 7,
  y = 7,
}: ResultOptions = {}): Result {
  const cells = Array.from(word).map((character, index) => {
    return new Cell({
      isEmpty: placed ? placed.includes(index) : true,
      tile: new Tile({ character, isBlank: blanks.includes(index) }),
      x: isHorizontal ? x + index : x,
      y: isHorizontal ? y : y + index,
    });
  });

  return new Result({
    cells,
    collisions: collisions.map((collision) => createCollision(collision, x, y)),
    id,
    locale: Locale.EN_US,
    points,
  });
}

/** Horizontal words of equal length, one for each row, placed from the first column. */
export function createPackedResults(...words: string[]): PackedResults {
  const characters = Array.from(new Set(words.join('')));

  return {
    characters,
    count: words.length,
    points: new Float64Array(words.length).fill(1),
    positions: Uint16Array.from(words, (_, index) => index << 5),
    tiles: Uint8Array.from(words.join(''), (character) => characters.indexOf(character)),
    tilesPerResult: words[0]?.length ?? 0,
  };
}

export function createVerifiedWord(overrides: Partial<VerifiedWord> = {}): VerifiedWord {
  return { direction: 'horizontal', isValid: true, word: 'cat', x: 7, y: 7, ...overrides };
}

function createCollision(word: string, x: number, y: number): Cell[] {
  return Array.from(word).map((character, index) => {
    return new Cell({ isEmpty: true, tile: new Tile({ character }), x, y: y + index + 1 });
  });
}
