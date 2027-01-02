import { Gaddag, MAGIC, packGaddag } from '@kamilmielnik/gaddag';
import { type Locale } from '@scrabble-solver/types';

import { cacheDictionary } from './cacheDictionary';
import { DICTIONARY_CACHE, VERSION_HEADER } from './constants';
import { getDictionaryUrl } from './getDictionaryUrl';

/**
 * App versions up to 2.19.3 cached dictionaries in the format of `Gaddag.serialize`. They have to be converted, because
 * the server answers 304 until the word list changes, so they are not downloaded again before that.
 * Returns undefined if the dictionary is not in that format.
 *
 * Introduced after 2.19.3 on 2027/01/01.
 * Life expectancy: 1y.
 */
export function convertLegacyDictionary(bytes: Uint8Array): Uint8Array<ArrayBuffer> | undefined {
  const isLegacy = bytes.byteLength >= 4 && new DataView(bytes.buffer, bytes.byteOffset).getInt32(0, true) === MAGIC;
  return isLegacy ? packGaddag(Gaddag.deserialize(bytes)) : undefined;
}

/**
 * Caches the converted dictionary, so that the next visit does not have to convert it again. Does nothing if the legacy
 * one is no longer there: another tab could have deleted or replaced it. Only legacy dictionaries have no version.
 */
export async function replaceLegacyDictionary(
  locale: Locale,
  converted: Uint8Array<ArrayBuffer>,
  legacy: Response,
): Promise<void> {
  const cache = await caches.open(DICTIONARY_CACHE);
  const requests = await cache.keys(getDictionaryUrl(locale));

  if (requests.length > 0 && !requests[0].headers.has(VERSION_HEADER)) {
    await cacheDictionary(locale, converted, legacy);
  }
}
