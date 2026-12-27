import { Locale } from '@scrabble-solver/types';

import { getTxtWordList } from '../lib';

const FILE_URL =
  'https://raw.githubusercontent.com/kamilmielnik/scrabble-dictionaries/refs/heads/master/italian/zinga.txt';

export const getWordList = (): Promise<string[]> => {
  return getTxtWordList(FILE_URL, Locale.IT_IT);
};
