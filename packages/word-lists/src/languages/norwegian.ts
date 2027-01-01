import { Locale } from '@scrabble-solver/types';

import { getTxtWordList } from '../lib';

const FILE_URL =
  'https://raw.githubusercontent.com/kamilmielnik/scrabble-dictionaries/refs/heads/master/norwegian/nsf2026.txt';

export const getWordList = (): Promise<string[]> => {
  return getTxtWordList(FILE_URL, Locale.NB_NO);
};
