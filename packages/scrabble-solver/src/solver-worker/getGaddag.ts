import { type Dictionary, loadGaddag } from '@scrabble-solver/solver';
import { type Locale } from '@scrabble-solver/types';

import {
  convertLegacyDictionary,
  deleteDictionary,
  getDictionary,
  getDictionaryVersion,
  readVersion,
  replaceLegacyDictionary,
} from './dictionaries';

interface DeserializedDictionary {
  gaddag: Dictionary;
  version: string;
}

const deserializedDictionaries: Partial<Record<Locale, DeserializedDictionary>> = {};

const requests: Partial<Record<Locale, Promise<Dictionary | undefined> | undefined>> = {};

/**
 * Returns undefined when there is no cached dictionary or when the cached
 * dictionary cannot be deserialized (it was downloaded by an app version with
 * an incompatible format). An undeserializable entry is deleted before
 * returning, so the revalidation the caller triggers next downloads a fresh
 * dictionary instead of getting a 304 for the broken bytes.
 */
export function getGaddag(locale: Locale): Promise<Dictionary | undefined> {
  // Registered before the first await, so concurrent callers share one copy of the dictionary, which takes tens of MB.
  const request =
    requests[locale] ??
    readGaddag(locale).finally(() => {
      requests[locale] = undefined;
    });

  requests[locale] = request;
  return request;
}

async function readGaddag(locale: Locale): Promise<Dictionary | undefined> {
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
    const gaddag = await loadDictionary(locale, response);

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

async function loadDictionary(locale: Locale, response: Response): Promise<Dictionary> {
  const bytes = new Uint8Array(await response.arrayBuffer());
  const converted = convertLegacyDictionary(bytes);
  const gaddag = loadGaddag(converted ?? bytes);

  if (converted) {
    // Nobody waits for it, and when it fails, the next visit converts the dictionary again.
    replaceLegacyDictionary(locale, converted, response).catch(() => undefined);
  }

  return gaddag;
}
