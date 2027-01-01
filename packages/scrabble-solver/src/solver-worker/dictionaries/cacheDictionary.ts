import { type Locale } from '@scrabble-solver/types';

import { DICTIONARY_CACHE, VERSION_HEADER } from './constants';
import { getDictionaryUrl } from './getDictionaryUrl';
import { readVersion } from './readVersion';

/** `source` is the response that the dictionary was made from. */
export async function cacheDictionary(
  locale: Locale,
  dictionary: Uint8Array<ArrayBuffer>,
  source: Response,
): Promise<void> {
  const headers = getVersionHeaders(source);
  const request = new Request(getDictionaryUrl(locale), { headers: { [VERSION_HEADER]: readVersion(headers) ?? '' } });
  const cache = await caches.open(DICTIONARY_CACHE);
  await cache.put(request, new Response(dictionary, { headers }));
}

/**
 * The cached body is not the downloaded one, so of its headers only those that tell versions apart still apply.
 */
function getVersionHeaders({ headers }: Response): Headers {
  const versionHeaders = new Headers();

  for (const name of ['date', 'etag']) {
    const value = headers.get(name);

    if (value !== null) {
      versionHeaders.set(name, value);
    }
  }

  return versionHeaders;
}
