import { CONSONANTS } from '@scrabble-solver/constants';

import { Locale } from '../Locale';

/** A set, because sorting by consonants looks up every tile of tens of thousands of results. */
const CONSONANTS_SET = new Set(CONSONANTS);

export function isConsonant(character: string, locale: Locale): boolean {
  return CONSONANTS_SET.has(character) || (locale === Locale.TR_TR && character === 'y');
}
