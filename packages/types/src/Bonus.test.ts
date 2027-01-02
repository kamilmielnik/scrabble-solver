import { BONUS_WORD } from '@scrabble-solver/constants';
import { describe, expect, it } from 'bun:test';

import { Bonus } from './Bonus';
import { Cell } from './Cell';

class PlainBonus extends Bonus {
  public readonly type = BONUS_WORD;
}

describe('Bonus', () => {
  it('keeps its constructor fields', () => {
    const bonus = new PlainBonus({ multiplier: 3, score: 5, x: 1, y: 2 });

    expect(bonus.multiplier).toBe(3);
    expect(bonus.score).toBe(5);
    expect(bonus.x).toBe(1);
    expect(bonus.y).toBe(2);
  });

  describe('matchesCellCoordinates', () => {
    const bonus = new PlainBonus({ multiplier: 2, x: 1, y: 2 });

    it('matches a cell at the same coordinates', () => {
      expect(bonus.matchesCellCoordinates(new Cell({ x: 1, y: 2 }))).toBe(true);
    });

    it('rejects a cell in another column', () => {
      expect(bonus.matchesCellCoordinates(new Cell({ x: 2, y: 2 }))).toBe(false);
    });

    it('rejects a cell in another row', () => {
      expect(bonus.matchesCellCoordinates(new Cell({ x: 1, y: 1 }))).toBe(false);
    });

    it('does not read the coordinates swapped', () => {
      expect(bonus.matchesCellCoordinates(new Cell({ x: 2, y: 1 }))).toBe(false);
    });
  });
});
