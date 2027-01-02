import { type BONUS_CHARACTER, type BONUS_WORD } from '@scrabble-solver/constants';

import { type Cell } from './Cell';

export abstract class Bonus {
  public readonly multiplier: number;

  public readonly score: number | undefined;

  public abstract readonly type: typeof BONUS_CHARACTER | typeof BONUS_WORD;

  public readonly x: number;

  public readonly y: number;

  constructor({ multiplier, score, x, y }: { multiplier: number; score?: number; x: number; y: number }) {
    this.multiplier = multiplier;
    this.score = score;
    this.x = x;
    this.y = y;
  }

  public matchesCellCoordinates(cell: Cell): boolean {
    return this.x === cell.x && this.y === cell.y;
  }
}
