import { Gaddag } from '@kamilmielnik/gaddag';
import { packGaddag } from '@scrabble-solver/solver';
import { Locale } from '@scrabble-solver/types';
import { afterAll, beforeEach, describe, expect, it } from 'bun:test';

import { VERSION_HEADER } from './constants';
import { getDictionaryUrl } from './getDictionaryUrl';
import { convertLegacyDictionary, replaceLegacyDictionary } from './legacyDictionary';

const URL = getDictionaryUrl(Locale.EN_US);
const gaddag = Gaddag.fromArray(['scrabble', 'solver']);
const converted = packGaddag(gaddag);
const legacy = new Response(null, { headers: { 'content-length': '7', etag: '"v1"' } });
const globals = { caches: globalThis.caches };

let cached: Request[] = [];
let puts: { request: Request; response: Response }[] = [];

Object.assign(globalThis, {
  caches: {
    open: () =>
      Promise.resolve({
        keys: () => Promise.resolve(cached),
        put: (request: Request, response: Response) => {
          puts.push({ request, response });
          return Promise.resolve();
        },
      }),
  },
});

afterAll(() => {
  Object.assign(globalThis, globals);
});

beforeEach(() => {
  cached = [];
  puts = [];
});

describe('convertLegacyDictionary', () => {
  it('converts the format of previous app versions', () => {
    expect(convertLegacyDictionary(gaddag.serialize())).toEqual(converted);
  });

  it('leaves out everything else', () => {
    expect(convertLegacyDictionary(converted)).toBeUndefined();
    expect(convertLegacyDictionary(new Uint8Array(100))).toBeUndefined();
    expect(convertLegacyDictionary(new Uint8Array(0))).toBeUndefined();
  });

  it('throws on a corrupted dictionary', () => {
    expect(() => convertLegacyDictionary(gaddag.serialize().slice(0, 40))).toThrow('Invalid Gaddag data');
  });
});

describe('replaceLegacyDictionary', () => {
  it('caches the converted dictionary under the version of the legacy one', async () => {
    cached = [new Request(URL)];
    await replaceLegacyDictionary(Locale.EN_US, converted, legacy);

    expect(puts).toHaveLength(1);
    const [{ request, response }] = puts;
    expect(request.url).toEndWith(URL);
    expect(request.headers.get(VERSION_HEADER)).toBe('"v1"');
    expect(response.headers.get('etag')).toBe('"v1"');
    expect(response.headers.has('content-length')).toBe(false);
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(converted);
  });

  it('does not overwrite a dictionary that another tab has just cached', async () => {
    cached = [new Request(URL, { headers: { [VERSION_HEADER]: '"v2"' } })];
    await replaceLegacyDictionary(Locale.EN_US, converted, legacy);

    expect(puts).toEqual([]);
  });

  it('does not bring back a deleted dictionary', async () => {
    await replaceLegacyDictionary(Locale.EN_US, converted, legacy);

    expect(puts).toEqual([]);
  });
});
