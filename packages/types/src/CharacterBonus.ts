import { BONUS_CHARACTER } from '@scrabble-solver/constants';

import { Bonus } from './Bonus';

export class CharacterBonus extends Bonus {
  public readonly type = BONUS_CHARACTER;
}
