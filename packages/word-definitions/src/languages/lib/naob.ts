import { load } from 'cheerio';

import { request } from '../../lib';

const LEMMA = '.oppslagsord';
const DEFINITION = '.betydning';
// The field or the usage of a word, for example "sjøfart" or "foreldet".
const LABEL = '.betydningsskiller';
// Parts of a definition. Longer definitions can be nested in it, next to examples, quotes and expressions.
const PART = '.inline-eske:not(.betydningsskiller, .betydningslemma)';
// "| jf. våningshus, uthus"
const REFERENCE_MARK = '|';

export function crawlNaob(word: string): Promise<string> {
  return request({
    protocol: 'https',
    hostname: 'naob.no',
    path: `/ordbok/${encodeURIComponent(word)}`,
  });
}

/**
 * The page of an inflected form describes its base form, so definitions tell which word that is.
 */
export function parseNaob(html: string, word: string): string[] {
  const $ = load(html);
  const lemmas = Array.from($(LEMMA)).map((lemma) => $(lemma).text().trim());
  const prefix = lemmas.length === 0 || lemmas.includes(word) ? '' : `${lemmas[0]}: `;

  return Array.from($(DEFINITION)).flatMap((definition) => {
    const $definition = $(definition);
    const label = $definition.children(LABEL).text().trim();
    const text = Array.from($definition.children(PART))
      .map((part) => $(part).text().replace(/\s+/g, ' ').trim())
      .filter((part) => !part.startsWith(REFERENCE_MARK))
      .join(' ')
      .replace(/ +([;,])/g, '$1')
      .trim();

    return text ? [`${prefix}${label ? `(${label}) ` : ''}${text}`] : [];
  });
}
