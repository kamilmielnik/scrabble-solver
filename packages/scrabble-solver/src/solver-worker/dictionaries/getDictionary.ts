import { type Locale } from '@scrabble-solver/types';

import { DICTIONARY_CACHE, VERSION_HEADER } from './constants';
import { getDictionaryUrl } from './getDictionaryUrl';
import { resetRevalidationThrottle } from './revalidateDictionary';

export async function getDictionary(locale: Locale): Promise<Response | undefined> {
  const cache = await caches.open(DICTIONARY_CACHE);
  return cache.match(getDictionaryUrl(locale));
}

/**
 * Every solve needs the version. Safari reads the whole dictionary to return a cached response, which takes up to
 * 30 ms, but it does not do that to list cached requests. That is why the version is in a header of the request.
 * Returns undefined if there is no cached dictionary, or if `legacyDictionary.ts` still has to convert it.
 */
export async function getDictionaryVersion(locale: Locale): Promise<string | undefined> {
  const cache = await caches.open(DICTIONARY_CACHE);
  const requests = await cache.keys(getDictionaryUrl(locale));
  return requests[0]?.headers.get(VERSION_HEADER) ?? undefined;
}

export async function deleteDictionary(locale: Locale): Promise<void> {
  const cache = await caches.open(DICTIONARY_CACHE);
  await cache.delete(getDictionaryUrl(locale));
  /**
   * Reset last: resetting first leaves a window in which a revalidation starts,
   * reads the doomed entry's ETag, takes the 304 it answers with, and arms the
   * throttle against a dictionary this call is about to delete.
   */
  await resetRevalidationThrottle(locale);
}
