import { type Cheerio, load } from 'cheerio';
import { type Element } from 'domhandler';

import { request } from '../../lib';

const DESCRIPTION = 'section[id="descrizione"]';
// "=> ostiere", the whole description of "ostiero", which is a variant of it.
const REFERENCE_MARK = '=>';
const REFERENCE = 'a[href*="/cerca/"]';
const BASE_FORM_ATTRIBUTE = 'data-base-form';
// Usage labels, for example "TS" (technical) or "OB" (obsolete).
const USAGE_LABEL = '.mu';
const SEPARATOR = /<br\s*\/?>|<span class="pipe">\|<\/span>/;
const EXAMPLES = /:\s*<i>.*$/s;
// "1.", "2a.", "I." or "I 1a."
const NUMBER = /^(?:[IVX]+\b\.?\s*)?(?:\d+[a-z]?\.)?\s*/;
// "med." or "v.tr.", which can have a line of their own above the definitions.
const ABBREVIATIONS = /^(?:\p{L}+\.[\s,]*)+$/u;
const LETTER = /\p{L}/u;

/**
 * De Mauro has no pages for inflected forms, so `findBaseForm` has to find the word that has one.
 * It returns only descriptions, because `parseDeMauro` needs nothing else from the pages.
 */
export async function crawlDeMauro(
  word: string,
  findBaseForm: (word: string) => Promise<string | undefined>,
): Promise<string> {
  const [wordPage, foundBaseForm] = await Promise.allSettled([crawlPage(word), findBaseForm(word)]);
  const page = wordPage.status === 'fulfilled' ? wordPage.value : '';

  if (parseDeMauro(page).length > 0) {
    return extractDescription(page);
  }

  const baseForm = findReference(page) ?? (foundBaseForm.status === 'fulfilled' ? foundBaseForm.value : undefined);
  return baseForm ? extractDescription(await crawlPage(baseForm), baseForm) : '';
}

export function parseDeMauro(html: string): string[] {
  const $ = load(html);

  return Array.from($(DESCRIPTION)).flatMap((description) => {
    const $description = $(description);
    const baseForm = $description.attr(BASE_FORM_ATTRIBUTE);
    const definitions = readDefinitions($description);
    return baseForm ? definitions.map((definition) => `${baseForm}: ${definition}`) : definitions;
  });
}

function crawlPage(title: string): Promise<string> {
  return request({
    protocol: 'https',
    hostname: 'dizionario.internazionale.it',
    path: `/parola/${encodeURIComponent(title)}`,
  });
}

function extractDescription(html: string, title?: string): string {
  const $ = load(html);
  const $description = $(DESCRIPTION).first();

  if (title) {
    $description.attr(BASE_FORM_ATTRIBUTE, title.replace(/_\d+$/, ''));
  }

  return $.html($description);
}

/**
 * Homographs have numbers: "2botta" is on the page "botta_2", but "1ostiere" is on the page "ostiere".
 */
function findReference(html: string): string | undefined {
  const $ = load(html);
  const $reference = $(DESCRIPTION).find(REFERENCE).first();
  const number = $reference.children('sup').text().trim();
  const word = $reference.clone().children('sup').remove().end().text().trim();
  return word && Number(number) > 1 ? `${word}_${number}` : word || undefined;
}

function readDefinitions($description: Cheerio<Element>): string[] {
  const $content = $description.clone();
  $content.find(USAGE_LABEL).remove();

  return ($content.html() ?? '')
    .split(SEPARATOR)
    .map((part) => load(part.replace(EXAMPLES, '')).text().trim().replace(NUMBER, ''))
    .filter((definition) => {
      return LETTER.test(definition) && !definition.includes(REFERENCE_MARK) && !ABBREVIATIONS.test(definition);
    });
}
