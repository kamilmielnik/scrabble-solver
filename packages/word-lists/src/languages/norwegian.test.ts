import { Locale } from '@scrabble-solver/types';
import { describe, expect, it } from 'bun:test';

import { installFetcherHarness } from '../test/installFetcherHarness';

import type * as norwegianModule from './norwegian';

const harness = installFetcherHarness();
const { getWordList }: typeof norwegianModule = await import('./norwegian');

const NSF_URL =
  'https://raw.githubusercontent.com/kamilmielnik/scrabble-dictionaries/refs/heads/master/norwegian/nsf2026.txt';

describe('norwegian getWordList', () => {
  it('returns the lower-cased words of the NSF list', async () => {
    harness.serve(NSF_URL, 'HUS\nKATT\n');

    expect(await getWordList()).toEqual(['hus', 'katt']);
    expect(harness.requestedUrls).toEqual([NSF_URL]);
  });

  it('lower-cases the file using the Norwegian locale', async () => {
    harness.serve(NSF_URL, 'HUS\n');

    await getWordList();

    expect(harness.getLowerCasingLocales()).toEqual([Locale.NB_NO]);
  });

  it('keeps the letters that have tiles of their own', async () => {
    harness.serve(NSF_URL, 'BLÅBÆR\nØL\n');

    expect(await getWordList()).toEqual(['blåbær', 'øl']);
  });
});
