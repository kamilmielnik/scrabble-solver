import { type Locale } from '@scrabble-solver/types';

import { getDictionaryUrl } from './getDictionaryUrl';

/** Built dictionaries are cached under `getDictionaryUrl`, so this one is only ever fetched. */
export const getDictionaryDownloadUrl = (locale: Locale): string => {
  return `${getDictionaryUrl(locale)}?format=compact`;
};
