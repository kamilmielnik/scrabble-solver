import { VOWELS } from '@scrabble-solver/constants';

import { type Locale } from '../Locale';

import { isConsonant } from './isConsonant';

const VOWELS_SET = new Set(VOWELS);

export function isVowel(character: string, locale: Locale): boolean {
  return VOWELS_SET.has(character) && !isConsonant(character, locale);
}
