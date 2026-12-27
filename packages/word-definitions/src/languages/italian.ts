import { load } from 'cheerio';

import type { ParsingResult } from '../types';

import { crawl as crawlEnglishWiktionary } from './english';
import { crawlDeMauro, crawlWiktionary, parseDeMauro } from './lib';

interface EnglishWiktionaryPayload {
  it?: { definitions?: { definition: string }[] }[];
}

// "piu" is "più" and "piú".
const ACCENTED_PAGES_COUNT = 2;
// Synonyms and antonyms can be ordered lists too, but only parts of speech have headings in italics.
const PART_OF_SPEECH = 'section:has(> :is(h3, h4) i)';
// The template of the word that a page describes.
const HEADWORD = 'b[data-mw*=\'"Pn"\']';
const MISSING_DEFINITION = /definizione mancante; se vuoi/i;
// "plural of osteoma" links to "osteoma".
const BASE_FORM = '.form-of-definition-link a[title]';

/**
 * it.wiktionary.org has no definitions for about a third of the words, so De Mauro is the fallback.
 */
export async function crawl(word: string): Promise<string> {
  const pages = await crawlWiktionary(word, {
    accentedPagesCount: ACCENTED_PAGES_COUNT,
    hostname: 'it.wiktionary.org',
    // There is no category of all Italian words, but every Italian section starts with this template.
    searchFilter: 'hastemplate:"-it-"',
    stripAccents,
  });

  if (parse(pages).definitions.length > 0) {
    return pages;
  }

  try {
    return [pages, await crawlDeMauro(word, findBaseForm)].filter(Boolean).join('\n');
  } catch {
    return pages;
  }
}

export function parse(html: string): ParsingResult {
  const $ = load(html);
  const $italian = $('[id="Italiano"]').parent('section');
  const $partsOfSpeech = $italian.children(PART_OF_SPEECH);
  // Some numerals have definitions right under the heading of the language.
  const $lists = $italian.find(`> ol, > ${PART_OF_SPEECH} ol`);
  // "casa" has definitions in a list under the word, which is a list item itself.
  $lists
    .children('li')
    .filter((_index, item) => $(item).contents().first().is(HEADWORD))
    .each((_index, item) => {
      $(item).replaceWith($(item).children('ul').children('li'));
    });
  const $items = $lists.children('li');
  $items.find('dl, figure, link, style, ul, .reference').remove();
  const definitions = Array.from($items)
    .map((item) => $(item).clone().children('ol').remove().end().text().trim())
    // "(zoologia) definizione mancante; se vuoi, aggiungila tu"
    .filter((definition) => !MISSING_DEFINITION.test(definition));
  const deMauroDefinitions = parseDeMauro(html);

  return {
    definitions: [...definitions, ...deMauroDefinitions],
    exists: $partsOfSpeech.length > 0 || deMauroDefinitions.length > 0,
  };
}

/**
 * en.wiktionary.org has pages for more inflected forms than it.wiktionary.org. Its definitions are in English,
 * so they only tell which word to look up.
 */
async function findBaseForm(word: string): Promise<string | undefined> {
  const { it: usages = [] }: EnglishWiktionaryPayload = JSON.parse(await crawlEnglishWiktionary(word));
  const html = usages.flatMap(({ definitions = [] }) => definitions.map(({ definition }) => definition)).join('\n');
  return load(html)(BASE_FORM).first().attr('title');
}

function stripAccents(word: string): string {
  return word.normalize('NFD').replace(/\p{M}/gu, '');
}
