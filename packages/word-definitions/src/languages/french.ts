import { load } from 'cheerio';

import type { ParsingResult } from '../types';

import { crawlWiktionary } from './lib';

// "peche" is "pêche", "péché", "pèche" and "pêché".
const ACCENTED_PAGES_COUNT = 4;

export const crawl = (word: string): Promise<string> => {
  return crawlWiktionary(word, {
    accentedPagesCount: ACCENTED_PAGES_COUNT,
    hostname: 'fr.wiktionary.org',
    searchFilter: 'incategory:français',
    stripAccents,
  });
};

export function parse(html: string): ParsingResult {
  const $ = load(html);
  const $partsOfSpeech = $('[id="Français"]').parent('section').find('.titredef').closest('section');
  const $lists = $partsOfSpeech.children('ol');
  $lists.find('dl, link, style, ul, .reference').remove();
  const definitions = Array.from($lists.find('li'))
    .map((item) => $(item).clone().children('ol').remove().end())
    // "Définition manquante ou à compléter. (Ajouter)"
    .filter(($definition) => $definition.find('.stubedit').length === 0)
    .map(($definition) => $definition.text().trim());

  return {
    definitions,
    exists: $partsOfSpeech.length > 0,
  };
}

function stripAccents(word: string): string {
  return word.normalize('NFD').replace(/\p{M}/gu, '').replace(/œ/g, 'oe').replace(/æ/g, 'ae');
}
