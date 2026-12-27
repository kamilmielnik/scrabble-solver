import { Locale } from '@scrabble-solver/types';
import { describe, expect, it } from 'bun:test';

import { installFetcherHarness } from '../test/installFetcherHarness';

import type * as italianModule from './italian';

const harness = installFetcherHarness();
const { getWordList }: typeof italianModule = await import('./italian');

const ZINGA_URL =
  'https://raw.githubusercontent.com/kamilmielnik/scrabble-dictionaries/refs/heads/master/italian/zinga.txt';

describe('italian getWordList', () => {
  it('returns the lower-cased words of ZINGA', async () => {
    harness.serve(ZINGA_URL, 'ABACA\nCITTA\n');

    expect(await getWordList()).toEqual(['abaca', 'citta']);
    expect(harness.requestedUrls).toEqual([ZINGA_URL]);
  });

  it('lower-cases the file using the Italian locale', async () => {
    harness.serve(ZINGA_URL, 'ABACA\n');

    await getWordList();

    expect(harness.getLowerCasingLocales()).toEqual([Locale.IT_IT]);
  });
});
