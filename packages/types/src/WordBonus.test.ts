import { BONUS_WORD } from '@scrabble-solver/constants';
import { describe, expect, it } from 'bun:test';

import { Bonus } from './Bonus';
import { WordBonus } from './WordBonus';

describe('WordBonus', () => {
  it('is a bonus of the word type', () => {
    const bonus = new WordBonus({ multiplier: 2, x: 0, y: 0 });

    expect(bonus).toBeInstanceOf(Bonus);
    expect(bonus.type).toBe(BONUS_WORD);
  });
});
