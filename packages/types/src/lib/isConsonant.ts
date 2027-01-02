import { CONSONANTS } from '@scrabble-solver/constants';

import { Locale } from '../Locale';

/** Sorting results looks up the tiles of all of them, and there can be tens of thousands. */
const CONSONANTS_SET = new Set(CONSONANTS);

export function isConsonant(character: string, locale: Locale): boolean {
  return CONSONANTS_SET.has(character) || (locale === Locale.TR_TR && character === 'y');
}
