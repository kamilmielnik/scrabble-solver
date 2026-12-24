import { load } from 'cheerio';

import type { ParsingResult } from '../types';

import { crawlWiktionary } from './lib';

// "he" is also "hé" and "hè".
const ACCENTED_PAGES_COUNT = 2;

export const crawl = (word: string): Promise<string> => {
  return crawlWiktionary(word, {
    accentedPagesCount: ACCENTED_PAGES_COUNT,
    hostname: 'nl.wiktionary.org',
    searchFilter: 'incategory:"Woorden in het Nederlands"',
    stripAccents,
  });
};

export function parse(html: string): ParsingResult {
  const $ = load(html);
  // Parts of speech have <h4> headings, while remarks and synonyms, which can be ordered lists too, have <h5> ones.
  const $lists = $('[id="Nederlands"]').parent('section').find('section > h4 ~ ol');
  $lists.find('dl, link, style, ul, .reference').remove();
  const definitions = Array.from($lists.find('li')).map((item) => {
    return $(item).clone().children('ol').remove().end().text().trim();
  });

  return {
    definitions,
    exists: definitions.length > 0,
  };
}

function stripAccents(word: string): string {
  return word.normalize('NFD').replace(/\p{M}/gu, '');
}
