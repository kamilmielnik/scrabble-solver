import { Config, Locale } from '@scrabble-solver/types';

import { scrabble } from '../games';

export const italianScrabble = new Config({
  ...scrabble,
  locale: Locale.IT_IT,
  tiles: [
    { character: 'a', count: 14, score: 1 },
    { character: 'b', count: 3, score: 5 },
    { character: 'c', count: 6, score: 2 },
    { character: 'd', count: 3, score: 5 },
    { character: 'e', count: 11, score: 1 },
    { character: 'f', count: 3, score: 5 },
    { character: 'g', count: 2, score: 8 },
    { character: 'h', count: 2, score: 8 },
    { character: 'i', count: 12, score: 1 },
    { character: 'l', count: 5, score: 3 },
    { character: 'm', count: 5, score: 3 },
    { character: 'n', count: 5, score: 3 },
    { character: 'o', count: 15, score: 1 },
    { character: 'p', count: 3, score: 5 },
    { character: 'q', count: 1, score: 10 },
    { character: 'r', count: 6, score: 2 },
    { character: 's', count: 6, score: 2 },
    { character: 't', count: 6, score: 2 },
    { character: 'u', count: 5, score: 3 },
    { character: 'v', count: 3, score: 5 },
    { character: 'z', count: 2, score: 8 },
  ],
});
