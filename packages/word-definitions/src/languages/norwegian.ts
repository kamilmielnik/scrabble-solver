import { request } from '../lib';
import type { ParsingResult } from '../types';

import { crawlNaob, parseNaob } from './lib';

interface Payload {
  articles: Article[];
  concepts: Concepts;
  naob: string;
  word: string;
}

interface Article {
  body?: { definitions?: Element[] };
  lemmas?: Lemma[];
}

interface Concepts {
  [id: string]: { expansion: string } | undefined;
}

interface Lemma {
  lemma: string;
}

interface Element {
  content?: string;
  elements?: Element[];
  items?: Item[];
  type_: string;
}

interface Item {
  denominator?: string;
  id?: number | string;
  lemmas?: Lemma[];
  numerator?: string;
  text?: string;
}

const HOSTNAME = 'ord.uib.no';
// "en" is in 5 articles, most words are in 1 or 2.
const ARTICLES_COUNT = 5;
const PLACEHOLDER = /\$/g;

/**
 * Bokmålsordboka finds inflected forms on its own, but it has few compounds, so NAOB is the fallback.
 */
export async function crawl(word: string): Promise<string> {
  const ids = await findArticles(word);
  const [concepts, ...articles] = await Promise.allSettled([
    ids.length > 0 ? crawlConcepts() : {},
    ...ids.slice(0, ARTICLES_COUNT).map(crawlArticle),
  ]);
  const payload: Payload = {
    articles: articles.filter((article) => article.status === 'fulfilled').map((article) => article.value),
    concepts: concepts.status === 'fulfilled' ? concepts.value : {},
    naob: '',
    word,
  };

  if (readDefinitions(payload).length > 0) {
    return JSON.stringify(payload);
  }

  try {
    return JSON.stringify({ ...payload, naob: await crawlNaob(word) });
  } catch {
    return JSON.stringify(payload);
  }
}

export function parse(json: string): ParsingResult {
  const payload = parsePayload(json);

  if (!payload) {
    return { definitions: [], exists: false };
  }

  const definitions = [...readDefinitions(payload), ...parseNaob(payload.naob, payload.word)];

  return {
    definitions,
    exists: payload.articles.length > 0 || definitions.length > 0,
  };
}

async function findArticles(word: string): Promise<number[]> {
  // "e" finds words as they are and "i" finds their inflected forms.
  const response = await requestJson<{ articles?: { bm?: number[] } }>(
    `/api/articles?w=${encodeURIComponent(word)}&dict=bm&scope=ei`,
  );
  return response.articles?.bm ?? [];
}

function crawlArticle(id: number): Promise<Article> {
  return requestJson<Article>(`/bm/article/${id}.json`);
}

/**
 * Articles have ids of abbreviations in place of words, for example "e_l" for "eller lignende".
 */
async function crawlConcepts(): Promise<Concepts> {
  const { concepts } = await requestJson<{ concepts: Concepts }>('/bm/concepts.json');
  return concepts;
}

async function requestJson<T>(path: string): Promise<T> {
  return JSON.parse(await request({ protocol: 'https', hostname: HOSTNAME, path }));
}

function parsePayload(json: string): Payload | undefined {
  try {
    return JSON.parse(json);
  } catch {
    return undefined;
  }
}

function readDefinitions({ articles, concepts, word }: Payload): string[] {
  return articles.flatMap(({ body, lemmas = [] }) => {
    const definitions = (body?.definitions ?? []).flatMap((definition) => readDefinition(definition, concepts));
    const isLemma = lemmas.some(({ lemma }) => lemma === word);
    return isLemma || lemmas.length === 0
      ? definitions
      : definitions.map((definition) => `${lemmas[0].lemma}: ${definition}`);
  });
}

/**
 * Skips examples, and expressions, which are articles of their own ("sub_article").
 */
function readDefinition({ elements = [] }: Element, concepts: Concepts): string[] {
  const explanation = elements
    .filter(({ type_ }) => type_ === 'explanation')
    .map((element) => readText(element, concepts))
    .filter(Boolean)
    .join('; ')
    .replaceAll(':;', ':');
  const definitions = elements
    .filter(({ type_ }) => type_ === 'definition')
    .flatMap((element) => readDefinition(element, concepts));

  return explanation ? [explanation, ...definitions] : definitions;
}

function readText({ content = '', items = [] }: Element, concepts: Concepts): string {
  let index = 0;
  return content.replace(PLACEHOLDER, () => readItem(items[index++], concepts)).trim();
}

function readItem(item: Item | undefined, concepts: Concepts): string {
  if (item?.numerator && item.denominator) {
    return `${item.numerator}/${item.denominator}`;
  }

  return item?.text ?? item?.lemmas?.[0]?.lemma ?? concepts[String(item?.id)]?.expansion ?? String(item?.id ?? '');
}
