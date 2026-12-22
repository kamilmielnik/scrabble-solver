import { request } from '../../lib';

interface Options {
  accentedPagesCount: number;
  hostname: string;
  searchFilter?: string;
  stripAccents: (word: string) => string;
}

interface SearchPayload {
  query?: {
    search?: { title: string }[];
  };
}

// Without contact information, Wikimedia allows 10 requests a minute instead of 200.
const HEADERS = { 'User-Agent': 'scrabble-solver (https://github.com/kamilmielnik/scrabble-solver)' };
const SEARCH_RESULTS_COUNT = 10;

/**
 * Words have no accents, like Scrabble tiles, but page titles do: French "cote" is also "coté", "côte" and "côté".
 * Error responses (404, 429) are joined like pages, because `parse` finds nothing in them.
 */
export async function crawlWiktionary(word: string, options: Options): Promise<string> {
  const [wordPage, accentedPages] = await Promise.allSettled([
    crawlPage(word, options),
    crawlAccentedPages(word, options),
  ]);
  const contents = [
    ...(wordPage.status === 'fulfilled' ? [wordPage.value] : []),
    ...(accentedPages.status === 'fulfilled' ? accentedPages.value : []),
  ];

  // The status check only narrows the type.
  if (contents.length === 0 && wordPage.status === 'rejected') {
    throw wordPage.reason;
  }

  return contents.join('\n');
}

async function crawlAccentedPages(word: string, options: Options): Promise<string[]> {
  const titles = await findAccentedTitles(word, options);
  const pages = await Promise.allSettled(titles.map((title) => crawlPage(title, options)));
  return pages.filter((page) => page.status === 'fulfilled').map((page) => page.value);
}

async function findAccentedTitles(
  word: string,
  { accentedPagesCount, hostname, searchFilter, stripAccents }: Options,
): Promise<string[]> {
  const query = [`intitle:${word}`, searchFilter].filter(Boolean).join(' ');
  const search = await request({
    protocol: 'https',
    hostname,
    path: `/w/api.php?action=query&list=search&format=json&srnamespace=0&srprop=&srlimit=${SEARCH_RESULTS_COUNT}&srsearch=${encodeURIComponent(query)}`,
    headers: HEADERS,
  });
  return readTitles(search)
    .filter((title) => title !== word && stripAccents(title) === stripAccents(word))
    .slice(0, accentedPagesCount);
}

function crawlPage(title: string, { hostname }: Options): Promise<string> {
  return request({
    protocol: 'https',
    hostname,
    path: `/w/rest.php/v1/page/${encodeURIComponent(title)}/html`,
    headers: HEADERS,
  });
}

function readTitles(json: string): string[] {
  try {
    const { query }: SearchPayload = JSON.parse(json);
    return (query?.search ?? []).map(({ title }) => title);
  } catch {
    return [];
  }
}
