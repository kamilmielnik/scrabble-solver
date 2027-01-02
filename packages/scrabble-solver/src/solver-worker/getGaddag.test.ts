import { Gaddag } from '@kamilmielnik/gaddag';
import { packGaddag } from '@scrabble-solver/solver';
import { Locale } from '@scrabble-solver/types';
import { beforeEach, describe, expect, it, mock } from 'bun:test';

import { convertLegacyDictionary } from './dictionaries/legacyDictionary';
import { readVersion } from './dictionaries/readVersion';
import type * as getGaddagModule from './getGaddag';

let dictionary: Response | undefined;
let version: string | undefined;
let readsCount = 0;
let replace = () => Promise.resolve();
const replacedLocales: Locale[] = [];
const deletedLocales: Locale[] = [];

await mock.module('./dictionaries', () => ({
  convertLegacyDictionary,
  deleteDictionary: (locale: Locale) => {
    deletedLocales.push(locale);
    return Promise.resolve();
  },
  getDictionary: () => {
    ++readsCount;
    return Promise.resolve(dictionary);
  },
  getDictionaryVersion: () => Promise.resolve(version),
  readVersion,
  replaceLegacyDictionary: (locale: Locale) => {
    replacedLocales.push(locale);
    return replace();
  },
}));

beforeEach(() => {
  version = undefined;
  readsCount = 0;
  replace = () => Promise.resolve();
  replacedLocales.length = 0;
});

const { getGaddag }: typeof getGaddagModule = await import('./getGaddag');

describe('getGaddag', () => {
  it('returns undefined when there is no cached dictionary', async () => {
    dictionary = undefined;
    expect(await getGaddag(Locale.EN_US)).toBeUndefined();
  });

  it('deserializes a cached dictionary', async () => {
    dictionary = createDictionary(['scrabble', 'solver']);
    const gaddag = await getGaddag(Locale.EN_US);

    expect(gaddag?.has('scrabble')).toBe(true);
    expect(gaddag?.has('trie')).toBe(false);
    expect(replacedLocales).toEqual([]);
  });

  it('reads a dictionary in the format of previous app versions, and replaces it with the converted one', async () => {
    dictionary = new Response(new Uint8Array(Gaddag.fromArray(['scrabble']).serialize()));
    const gaddag = await getGaddag(Locale.NB_NO);

    expect(gaddag?.has('scrabble')).toBe(true);
    expect(deletedLocales).not.toContain(Locale.NB_NO);
    expect(replacedLocales).toEqual([Locale.NB_NO]);
  });

  it('reads a dictionary in the format of previous app versions even when it cannot be replaced', async () => {
    dictionary = new Response(new Uint8Array(Gaddag.fromArray(['scrabble']).serialize()));
    replace = () => Promise.reject(new Error('Quota exceeded'));
    const gaddag = await getGaddag(Locale.NL_NL);

    expect(gaddag?.has('scrabble')).toBe(true);
    expect(deletedLocales).not.toContain(Locale.NL_NL);
  });

  it('deletes a dictionary cached by an app version with an incompatible format', async () => {
    dictionary = new Response('serialized trie from a previous app version');

    expect(await getGaddag(Locale.PL_PL)).toBeUndefined();
    expect(deletedLocales).toContain(Locale.PL_PL);
  });

  it('deletes a corrupted dictionary', async () => {
    dictionary = new Response(packGaddag(Gaddag.fromArray(['scrabble'])).slice(0, 40));

    expect(await getGaddag(Locale.FA_IR)).toBeUndefined();
    expect(deletedLocales).toContain(Locale.FA_IR);
  });

  it('reuses the deserialized dictionary while the cached response is unchanged', async () => {
    dictionary = createDictionary(['scrabble'], { etag: '"v1"' });
    const first = await getGaddag(Locale.EN_GB);
    dictionary = createDictionary(['scrabble'], { etag: '"v1"' });
    const second = await getGaddag(Locale.EN_GB);

    expect(first?.has('scrabble')).toBe(true);
    expect(second).toBe(first);
  });

  it('reuses the deserialized dictionary when a revalidation only refreshes the Date header', async () => {
    dictionary = createDictionary(['scrabble'], { date: 'Thu, 06 Aug 2026 00:00:00 GMT', etag: '"v1"' });
    const first = await getGaddag(Locale.FR_FR);
    dictionary = createDictionary(['scrabble'], { date: 'Fri, 07 Aug 2026 00:00:00 GMT', etag: '"v1"' });
    const second = await getGaddag(Locale.FR_FR);

    expect(first?.has('scrabble')).toBe(true);
    expect(second).toBe(first);
  });

  it('picks up a dictionary another tab wrote into the shared cache', async () => {
    dictionary = createDictionary(['scrabble'], { etag: '"v1"' });
    const first = await getGaddag(Locale.TR_TR);
    dictionary = createDictionary(['solver'], { etag: '"v2"' });
    const second = await getGaddag(Locale.TR_TR);

    expect(first?.has('scrabble')).toBe(true);
    expect(second).not.toBe(first);
    expect(second?.has('solver')).toBe(true);
  });

  it('does not read a cached dictionary whose version it already has', async () => {
    dictionary = createDictionary(['scrabble'], { etag: '"v1"' });
    version = '"v1"';
    const first = await getGaddag(Locale.IT_IT);
    const second = await getGaddag(Locale.IT_IT);

    expect(first?.has('scrabble')).toBe(true);
    expect(second).toBe(first);
    expect(readsCount).toBe(1);

    dictionary = createDictionary(['solver'], { etag: '"v2"' });
    version = '"v2"';

    expect((await getGaddag(Locale.IT_IT))?.has('solver')).toBe(true);
  });

  it('loads the dictionary once for concurrent callers', async () => {
    dictionary = createDictionary(['scrabble'], { etag: '"concurrent"' });
    const [first, second] = await Promise.all([getGaddag(Locale.CA_ES), getGaddag(Locale.CA_ES)]);

    expect(first?.has('scrabble')).toBe(true);
    expect(second).toBe(first);
    expect(readsCount).toBe(1);
  });

  it('looks for the dictionary again after concurrent callers found none', async () => {
    dictionary = undefined;
    expect(await Promise.all([getGaddag(Locale.CA_ES), getGaddag(Locale.CA_ES)])).toEqual([undefined, undefined]);

    dictionary = createDictionary(['solver'], { etag: '"later"' });
    expect((await getGaddag(Locale.CA_ES))?.has('solver')).toBe(true);
  });

  it('falls back to the Date header for responses without an ETag', async () => {
    dictionary = createDictionary(['scrabble'], { date: 'Thu, 06 Aug 2026 00:00:00 GMT' });
    const first = await getGaddag(Locale.DE_DE);
    dictionary = createDictionary(['scrabble'], { date: 'Thu, 06 Aug 2026 00:00:00 GMT' });
    const second = await getGaddag(Locale.DE_DE);
    dictionary = createDictionary(['scrabble'], { date: 'Fri, 07 Aug 2026 00:00:00 GMT' });
    const third = await getGaddag(Locale.DE_DE);

    expect(first?.has('scrabble')).toBe(true);
    expect(second).toBe(first);
    expect(third).not.toBe(first);
    expect(third?.has('scrabble')).toBe(true);
  });

  it('memoizes each locale independently', async () => {
    dictionary = createDictionary(['scrabble'], { etag: '"es"' });
    const spanish = await getGaddag(Locale.ES_ES);
    dictionary = createDictionary(['solver'], { etag: '"ro"' });
    const romanian = await getGaddag(Locale.RO_RO);
    dictionary = createDictionary(['scrabble'], { etag: '"es"' });
    const spanishAgain = await getGaddag(Locale.ES_ES);

    expect(spanish?.has('scrabble')).toBe(true);
    expect(romanian?.has('solver')).toBe(true);
    expect(spanishAgain).toBe(spanish);
  });
});

function createDictionary(words: string[], headers: Record<string, string> = {}): Response {
  return new Response(packGaddag(Gaddag.fromArray(words)), { headers });
}
