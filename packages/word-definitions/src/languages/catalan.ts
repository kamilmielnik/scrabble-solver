import { load } from 'cheerio';

import type { ParsingResult } from '../types';

import { crawlWiktionary } from './lib';

// Every combining mark except the cedilla, which makes "ç" a separate letter.
const STRIPPED_COMBINING_MARKS = /[\u0300-\u0326\u0328-\u036f]/g;

export const crawl = (word: string): Promise<string> => {
  return crawlWiktionary(word, { accentedPagesCount: 1, hostname: 'ca.wiktionary.org', stripAccents });
};

export function parse(html: string): ParsingResult {
  const $ = load(html);
  const $sections = $('[id="Català"]').parent('section');
  $sections.find('ol li :is(dl, ol, ul), link, style').remove();
  const definitions = Array.from($sections.find('ol > li')).map((definition) => $(definition).text().trim());

  return {
    definitions,
    exists: definitions.length > 0,
  };
}

function stripAccents(word: string): string {
  return word.normalize('NFD').replace(STRIPPED_COMBINING_MARKS, '').normalize('NFC');
}
