import { type Locale } from '@scrabble-solver/types';

import { DICTIONARY_CACHE, VERSION_HEADER } from './constants';
import { getDictionaryUrl } from './getDictionaryUrl';
import { resetRevalidationThrottle } from './revalidateDictionary';

export async function getDictionary(locale: Locale): Promise<Response | undefined> {
  const cache = await caches.open(DICTIONARY_CACHE);
  return cache.match(getDictionaryUrl(locale));
}

/**
 * Safari reads the whole body to find a cached response - up to 30 ms for the largest dictionaries, and that
 * on every solve - but not to list requests, so the version is also in the request that the dictionary is cached
 * under. Undefined when there is no dictionary, or when an app version from before January 2027 cached it.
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
