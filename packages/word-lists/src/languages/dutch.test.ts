import { Locale } from '@scrabble-solver/types';
import { describe, expect, it } from 'bun:test';

import { installFetcherHarness } from '../test/installFetcherHarness';

import type * as dutchModule from './dutch';

const harness = installFetcherHarness();
const { getWordList }: typeof dutchModule = await import('./dutch');

const OPENTAAL_URL =
  'https://raw.githubusercontent.com/kamilmielnik/scrabble-dictionaries/refs/heads/master/dutch/opentaal.txt';

describe('dutch getWordList', () => {
  it('returns the lower-cased words of OpenTaal', async () => {
    harness.serve(OPENTAAL_URL, 'AAP\nIJS\n');

    expect(await getWordList()).toEqual(['aap', 'ijs']);
    expect(harness.requestedUrls).toEqual([OPENTAAL_URL]);
  });

  it('lower-cases the file using the Dutch locale', async () => {
    harness.serve(OPENTAAL_URL, 'AAP\n');

    await getWordList();

    expect(harness.getLowerCasingLocales()).toEqual([Locale.NL_NL]);
  });

  it('strips diacritics, because Dutch tiles have none', async () => {
    harness.serve(OPENTAAL_URL, 'café\nideeën\ncoöperatie\nfaçade\n');

    expect(await getWordList()).toEqual(['cafe', 'ideeen', 'cooperatie', 'facade']);
  });

  it('merges words that differ only by diacritics', async () => {
    harness.serve(OPENTAAL_URL, 'een\néén\n');

    expect(await getWordList()).toEqual(['een']);
  });
});
