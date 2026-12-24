import { Config, Locale } from '@scrabble-solver/types';

import { scrabble } from '../games';

export const dutchScrabble = new Config({
  ...scrabble,
  locale: Locale.NL_NL,
  tiles: [
    { character: 'a', count: 6, score: 1 },
    { character: 'b', count: 2, score: 3 },
    { character: 'c', count: 2, score: 5 },
    { character: 'd', count: 5, score: 2 },
    { character: 'e', count: 18, score: 1 },
    { character: 'f', count: 2, score: 4 },
    { character: 'g', count: 3, score: 3 },
    { character: 'h', count: 2, score: 4 },
    { character: 'i', count: 4, score: 1 },
    { character: 'j', count: 2, score: 4 },
    { character: 'k', count: 3, score: 3 },
    { character: 'l', count: 3, score: 3 },
    { character: 'm', count: 3, score: 3 },
    { character: 'n', count: 10, score: 1 },
    { character: 'o', count: 6, score: 1 },
    { character: 'p', count: 2, score: 3 },
    { character: 'q', count: 1, score: 10 },
    { character: 'r', count: 5, score: 2 },
    { character: 's', count: 5, score: 2 },
    { character: 't', count: 5, score: 2 },
    { character: 'u', count: 3, score: 4 },
    { character: 'v', count: 2, score: 4 },
    { character: 'w', count: 2, score: 5 },
    { character: 'x', count: 1, score: 8 },
    { character: 'y', count: 1, score: 8 },
    { character: 'z', count: 2, score: 4 },
  ],
});
