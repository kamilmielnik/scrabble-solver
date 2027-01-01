import { type Dictionary, loadGaddag } from '@scrabble-solver/solver';
import { type Locale } from '@scrabble-solver/types';

import { deleteDictionary, getDictionary, getDictionaryVersion, readVersion } from './dictionaries';

interface DeserializedDictionary {
  gaddag: Dictionary;
  version: string;
}

const deserializedDictionaries: Partial<Record<Locale, DeserializedDictionary>> = {};

/**
 * Returns undefined when there is no cached dictionary or when the cached
 * dictionary cannot be deserialized (it was downloaded by an app version with
 * an incompatible format). An undeserializable entry is deleted before
 * returning, so the revalidation the caller triggers next downloads a fresh
 * dictionary instead of getting a 304 for the broken bytes.
 */
export async function getGaddag(locale: Locale): Promise<Dictionary | undefined> {
  // Read from the cache rather than tracked in memory, so a dictionary another
  // tab downloaded into the shared cache is picked up here too.
  const cachedVersion = await getDictionaryVersion(locale);
  const deserialized = deserializedDictionaries[locale];

  if (deserialized && deserialized.version === cachedVersion) {
    return deserialized.gaddag;
  }

  const response = await getDictionary(locale);

  if (typeof response === 'undefined') {
    return undefined;
  }

  const version = readVersion(response.headers);

  if (deserialized && deserialized.version === version) {
    return deserialized.gaddag;
  }

  try {
    const gaddag = loadGaddag(new Uint8Array(await response.arrayBuffer()));

    if (typeof version !== 'undefined') {
      deserializedDictionaries[locale] = { gaddag, version };
    }

    return gaddag;
  } catch {
    delete deserializedDictionaries[locale];
    await deleteDictionary(locale);
    return undefined;
  }
}
