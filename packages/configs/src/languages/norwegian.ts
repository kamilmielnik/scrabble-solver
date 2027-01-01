import { Config, Locale } from '@scrabble-solver/types';

import { scrabble } from '../games';

export const norwegianScrabble = new Config({
  ...scrabble,
  blankOnlyCharacters: ['q', 'x', 'z', 'ä', 'ö', 'ü'],
  locale: Locale.NB_NO,
  tiles: [
    { character: 'a', count: 7, score: 1 },
    { character: 'b', count: 3, score: 4 },
    { character: 'c', count: 1, score: 10 },
    { character: 'd', count: 5, score: 1 },
    { character: 'e', count: 9, score: 1 },
    { character: 'f', count: 4, score: 2 },
    { character: 'g', count: 4, score: 2 },
    { character: 'h', count: 3, score: 3 },
    { character: 'i', count: 5, score: 1 },
    { character: 'j', count: 2, score: 4 },
    { character: 'k', count: 4, score: 2 },
    { character: 'l', count: 5, score: 1 },
    { character: 'm', count: 3, score: 2 },
    { character: 'n', count: 6, score: 1 },
    { character: 'o', count: 4, score: 2 },
    { character: 'p', count: 2, score: 4 },
    { character: 'r', count: 6, score: 1 },
    { character: 's', count: 6, score: 1 },
    { character: 't', count: 6, score: 1 },
    { character: 'u', count: 3, score: 4 },
    { character: 'v', count: 3, score: 4 },
    { character: 'w', count: 1, score: 8 },
    { character: 'y', count: 1, score: 6 },
    { character: 'æ', count: 1, score: 6 },
    { character: 'ø', count: 2, score: 5 },
    { character: 'å', count: 2, score: 4 },
  ],
});
