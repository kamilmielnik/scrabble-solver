import { BONUS_WORD } from '@scrabble-solver/constants';

import { Bonus } from './Bonus';

export class WordBonus extends Bonus {
  public readonly type = BONUS_WORD;
}
