import { BONUS_CHARACTER } from '@scrabble-solver/constants';
import { describe, expect, it } from 'bun:test';

import { Bonus } from './Bonus';
import { CharacterBonus } from './CharacterBonus';

describe('CharacterBonus', () => {
  it('is a bonus of the character type', () => {
    const bonus = new CharacterBonus({ multiplier: 2, x: 0, y: 0 });

    expect(bonus).toBeInstanceOf(Bonus);
    expect(bonus.type).toBe(BONUS_CHARACTER);
  });
});
