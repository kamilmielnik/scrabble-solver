/* eslint-disable max-lines */
import { Locale } from '@scrabble-solver/types';
import { beforeEach, describe, expect, it, mock } from 'bun:test';

import type * as crawlModule from './crawl';
import { normalizeDefinition } from './lib/normalizeDefinition';
import { unique } from './lib/unique';

const request = mock<(options: object) => Promise<string>>();

await mock.module('./lib', () => ({ normalizeDefinition, request, unique }));

const { crawl }: typeof crawlModule = await import('./crawl');

const WIKTIONARY = {
  headers: { 'User-Agent': 'scrabble-solver (https://github.com/kamilmielnik/scrabble-solver)' },
  hostname: 'en.wiktionary.org',
  pathPrefix: '/api/rest_v1/page/definition/',
};
const DEXONLINE = { hostname: 'dexonline.ro', pathPrefix: '/definitie/' };
const DICCIONARIOS = { hostname: 'www.diccionarios.com', pathPrefix: '/diccionario/espanol/' };
const DWDS = { hostname: 'www.dwds.de', pathPrefix: '/wb/' };
const SJP = { hostname: 'sjp.pl', pathPrefix: '/' };
const TDK = { headers: { 'content-type': 'text/json' }, hostname: 'sozluk.gov.tr', pathPrefix: '/gts?ara=' };
const VAJEHYAB = { hostname: 'www.vajehyab.com', pathPrefix: '/moein/' };

const sources = [
  { encodedWord: 'gr%C3%B6%C3%9Fe', locale: Locale.DE_DE, source: DWDS, word: 'größe' },
  { encodedWord: 'na%C3%AFve', locale: Locale.EN_GB, source: WIKTIONARY, word: 'naïve' },
  { encodedWord: 'caf%C3%A9', locale: Locale.EN_US, source: WIKTIONARY, word: 'café' },
  { encodedWord: '%C3%B1and%C3%BA', locale: Locale.ES_ES, source: DICCIONARIOS, word: 'ñandú' },
  { encodedWord: '%DA%A9%D8%AA%D8%A7%D8%A8', locale: Locale.FA_IR, source: VAJEHYAB, word: 'کتاب' },
  { encodedWord: '%C5%BC%C3%B3%C5%82%C4%87', locale: Locale.PL_PL, source: SJP, word: 'żółć' },
  { encodedWord: '%C8%9Bar%C4%83', locale: Locale.RO_RO, source: DEXONLINE, word: 'țară' },
  { encodedWord: '%C3%A7%C4%B1%C4%9F', locale: Locale.TR_TR, source: TDK, word: 'çığ' },
];

beforeEach(() => {
  request.mockReset();
  request.mockResolvedValue('body');
});

describe('crawl', () => {
  it.each(sources)(
    '[$locale] requests "$word" from its source over https',
    async ({ encodedWord, locale, source, word }) => {
      await crawl(locale, word);

      expect(request).toHaveBeenCalledTimes(1);
      expect(request.mock.calls[0][0]).toStrictEqual(getExpectedOptions(source, encodedWord));
    },
  );

  it.each(sources)('[$locale] keeps a plain word as it is', async ({ locale, source }) => {
    await crawl(locale, 'word');

    expect(request.mock.calls[0][0]).toStrictEqual(getExpectedOptions(source, 'word'));
  });

  it.each(sources)('[$locale] encodes the characters reserved in a URL', async ({ locale, source }) => {
    await crawl(locale, 'a/b?c#d e&f=g');

    expect(request.mock.calls[0][0]).toStrictEqual(getExpectedOptions(source, 'a%2Fb%3Fc%23d%20e%26f%3Dg'));
  });

  it('keeps the Arabic and the Persian kaf apart', async () => {
    await crawl(Locale.FA_IR, 'كتاب');

    expect(request.mock.calls[0][0]).toStrictEqual(getExpectedOptions(VAJEHYAB, '%D9%83%D8%AA%D8%A7%D8%A8'));
  });

  it.each(sources)('[$locale] resolves with the raw response body', async ({ locale, word }) => {
    request.mockResolvedValue('<html>zażółć</html>');

    expect(await crawl(locale, word)).toBe('<html>zażółć</html>');
  });

  it.each(sources)('[$locale] rejects without a retry when its only source fails', async ({ locale, word }) => {
    const error = new Error('socket hang up');
    request.mockRejectedValue(error);

    expect(await crawl(locale, word).catch(returnError)).toBe(error);
    expect(request).toHaveBeenCalledTimes(1);
  });
});

describe('crawl - Catalan', () => {
  const headers = WIKTIONARY.headers;

  it('reads the page of the word while searching for its titles', async () => {
    const search = Promise.withResolvers<string>();
    request.mockImplementation(({ path }: { path?: string }) => {
      return path?.startsWith('/w/api.php') ? search.promise : Promise.resolve('');
    });

    const crawling = crawl(Locale.CA_ES, 'cases');

    expect(request.mock.calls.map(([options]) => options)).toStrictEqual([
      { headers, hostname: 'ca.wiktionary.org', path: '/w/rest.php/v1/page/cases/html', protocol: 'https' },
      {
        headers,
        hostname: 'ca.wiktionary.org',
        path: '/w/api.php?action=query&list=search&format=json&srnamespace=0&srprop=&srlimit=10&srsearch=intitle%3Acases',
        protocol: 'https',
      },
    ]);

    search.resolve('');
    await crawling;
  });

  it('encodes the middle dot in the title of a page', async () => {
    serveWiktionary([], {});

    await crawl(Locale.CA_ES, 'cel·la');

    expect(getRequestedPages()).toEqual(['/w/rest.php/v1/page/cel%C2%B7la/html']);
  });

  it('reads the page of the first accented spelling of a word only', async () => {
    serveWiktionary(['cafè', 'café'], { cafe: 'not found', cafè: 'cafè page', café: 'café page' });

    expect(await crawl(Locale.CA_ES, 'cafe')).toBe('not found\ncafè page');
  });

  it('keeps the cedilla apart from the accents', async () => {
    serveWiktionary(['cançó', 'canco', 'cançons'], {});

    await crawl(Locale.CA_ES, 'canço');

    expect(getRequestedPages()).toEqual([
      '/w/rest.php/v1/page/can%C3%A7o/html',
      '/w/rest.php/v1/page/can%C3%A7%C3%B3/html',
    ]);
  });

  it('skips titles that only start with the word, or differ in case', async () => {
    serveWiktionary(['cafeïna', 'CAFÈ', 'Cafè', 'cafè negre'], {});

    await crawl(Locale.CA_ES, 'cafe');

    expect(getRequestedPages()).toEqual(['/w/rest.php/v1/page/cafe/html']);
  });

  it('does not read the page of the word twice', async () => {
    serveWiktionary(['cases'], {});

    await crawl(Locale.CA_ES, 'cases');

    expect(getRequestedPages()).toEqual(['/w/rest.php/v1/page/cases/html']);
  });

  it('reads only the page of the word when the search answers nonsense', async () => {
    request.mockResolvedValue('<html>Too many requests</html>');

    await crawl(Locale.CA_ES, 'cases');

    expect(getRequestedPages()).toEqual(['/w/rest.php/v1/page/cases/html']);
  });

  it('reads the page of the word when the search fails', async () => {
    request.mockImplementation((options) => {
      const { path } = options as { path: string };
      return path.startsWith('/w/api.php') ? Promise.reject(new Error('offline')) : Promise.resolve('cases page');
    });

    expect(await crawl(Locale.CA_ES, 'cases')).toBe('cases page');
  });

  it('keeps the page of the word when the accented page fails', async () => {
    serveWiktionary(['cafè'], { cafe: 'not found', cafè: new Error('timeout') });

    expect(await crawl(Locale.CA_ES, 'cafe')).toBe('not found');
  });

  // Intentional: only a word whose both pages fail rejects, even when the page of the word itself fails
  it('keeps the accented page when the page of the word fails', async () => {
    serveWiktionary(['cafè'], { cafe: new Error('timeout'), cafè: 'cafè page' });

    expect(await crawl(Locale.CA_ES, 'cafe')).toBe('cafè page');
  });

  it('rejects when every request fails', async () => {
    request.mockRejectedValue(new Error('offline'));

    expect(await crawl(Locale.CA_ES, 'cases').catch(String)).toBe('Error: offline');
  });
});

describe('crawl - French', () => {
  const headers = WIKTIONARY.headers;

  it('reads the page of the word and searches for its French titles', async () => {
    serveWiktionary([], {});

    await crawl(Locale.FR_FR, 'cote');

    expect(request.mock.calls.map(([options]) => options)).toStrictEqual([
      { headers, hostname: 'fr.wiktionary.org', path: '/w/rest.php/v1/page/cote/html', protocol: 'https' },
      {
        headers,
        hostname: 'fr.wiktionary.org',
        path: '/w/api.php?action=query&list=search&format=json&srnamespace=0&srprop=&srlimit=10&srsearch=intitle%3Acote%20incategory%3Afran%C3%A7ais',
        protocol: 'https',
      },
    ]);
  });

  it('reads the page of every accented spelling, after the page of the word', async () => {
    serveWiktionary(['cote', 'coté', 'Côté', 'côté', 'côte', 'côte à côte'], {
      cote: 'cote page',
      coté: 'coté page',
      côte: 'côte page',
      côté: 'côté page',
    });

    expect(await crawl(Locale.FR_FR, 'cote')).toBe('cote page\ncoté page\ncôté page\ncôte page');
  });

  it.each([
    ['garcon', 'garçon'],
    ['coeur', 'cœur'],
    ['naevus', 'nævus'],
    ['mais', 'maïs'],
  ])('finds the page of "%s" under "%s"', async (word, title) => {
    serveWiktionary([title], { [title]: 'accented page', [word]: 'page' });

    expect(await crawl(Locale.FR_FR, word)).toBe('page\naccented page');
  });

  it('limits the number of accented pages', async () => {
    serveWiktionary(['été', 'èté', 'êté', 'étè', 'étê'], {});

    await crawl(Locale.FR_FR, 'ete');

    expect(getRequestedPages()).toHaveLength(5);
  });

  it('leaves out only the accented pages that fail', async () => {
    serveWiktionary(['coté', 'côte'], { cote: 'cote page', coté: new Error('timeout'), côte: 'côte page' });

    expect(await crawl(Locale.FR_FR, 'cote')).toBe('cote page\ncôte page');
  });

  it('rejects when every request fails', async () => {
    request.mockRejectedValue(new Error('offline'));

    expect(await crawl(Locale.FR_FR, 'cote').catch(String)).toBe('Error: offline');
  });
});

describe('crawl - Dutch', () => {
  const headers = WIKTIONARY.headers;

  it('reads the page of the word and searches for its Dutch titles', async () => {
    serveWiktionary([], {});

    await crawl(Locale.NL_NL, 'een');

    expect(request.mock.calls.map(([options]) => options)).toStrictEqual([
      { headers, hostname: 'nl.wiktionary.org', path: '/w/rest.php/v1/page/een/html', protocol: 'https' },
      {
        headers,
        hostname: 'nl.wiktionary.org',
        path: '/w/api.php?action=query&list=search&format=json&srnamespace=0&srprop=&srlimit=10&srsearch=intitle%3Aeen%20incategory%3A%22Woorden%20in%20het%20Nederlands%22',
        protocol: 'https',
      },
    ]);
  });

  it.each([
    ['ideeen', 'ideeën'],
    ['cafe', 'café'],
    ['facade', 'façade'],
  ])('finds the page of "%s" under "%s"', async (word, title) => {
    serveWiktionary([title], { [title]: 'accented page', [word]: 'page' });

    expect(await crawl(Locale.NL_NL, word)).toBe('page\naccented page');
  });

  it('limits the number of accented pages', async () => {
    serveWiktionary(['hé', 'hè', 'hê'], { he: 'he page', hé: 'hé page', hè: 'hè page', hê: 'hê page' });

    expect(await crawl(Locale.NL_NL, 'he')).toBe('he page\nhé page\nhè page');
  });
});

describe('crawl - Italian', () => {
  const headers = WIKTIONARY.headers;

  it('reads the page of the word and searches for its Italian titles', async () => {
    serveWiktionary([], { te: createItalianPage('Bevanda.') });

    await crawl(Locale.IT_IT, 'te');

    expect(request.mock.calls.map(([options]) => options)).toStrictEqual([
      { headers, hostname: 'it.wiktionary.org', path: '/w/rest.php/v1/page/te/html', protocol: 'https' },
      {
        headers,
        hostname: 'it.wiktionary.org',
        path: '/w/api.php?action=query&list=search&format=json&srnamespace=0&srprop=&srlimit=10&srsearch=intitle%3Ate%20hastemplate%3A%22-it-%22',
        protocol: 'https',
      },
    ]);
  });

  it.each([
    ['citta', 'città'],
    ['perche', 'perché'],
  ])('finds the page of "%s" under "%s"', async (word, title) => {
    const accentedPage = createItalianPage('Definizione.');
    serveWiktionary([title], { [title]: accentedPage, [word]: 'page' });

    expect(await crawl(Locale.IT_IT, word)).toBe(`page\n${accentedPage}`);
  });

  it('limits the number of accented pages', async () => {
    const page = createItalianPage('Definizione.');
    serveWiktionary(['piú', 'più', 'pìu'], { piu: page, piú: 'piú page', più: 'più page', pìu: 'pìu page' });

    expect(await crawl(Locale.IT_IT, 'piu')).toBe(`${page}\npiú page\npiù page`);
  });

  describe('fallback to De Mauro', () => {
    it('reads the page of a word that has no definitions in Wiktionary', async () => {
      serveItalian({ deMauro: { osteosi: createDescription('lesione') } });

      expect(await crawl(Locale.IT_IT, 'osteosi')).toBe(createDescription('lesione'));
      expect(getDeMauroPaths()).toEqual(['/parola/osteosi']);
    });

    it('keeps the Wiktionary page, which can prove that the word exists', async () => {
      const page = createItalianPage('definizione mancante; se vuoi, aggiungila tu');
      serveItalian({ deMauro: { sfirena: createDescription('pesce') }, wiktionary: { sfirena: page } });

      expect(await crawl(Locale.IT_IT, 'sfirena')).toBe(`${page}\n${createDescription('pesce')}`);
    });

    it('reads the page of the base form of an inflected word', async () => {
      serveItalian({ baseForms: { osteomi: 'osteoma' }, deMauro: { osteoma: createDescription('tumore') } });

      expect(await crawl(Locale.IT_IT, 'osteomi')).toBe(
        '<section id="descrizione" data-base-form="osteoma">tumore</section>',
      );
    });

    it.each([
      ['<sup>1</sup>ostiere ', 'ostiere', 'ostiere'],
      ['<sup>2</sup>botta ', 'botta_2', 'botta'],
      ['vaiolo ', 'vaiolo', 'vaiolo'],
    ])('follows the reference "%s"', async (reference, title, baseForm) => {
      const description = createDescription(
        `=&gt; <a href="https://dizionario.internazionale.it/cerca/x">${reference}</a>`,
      );
      serveItalian({ deMauro: { variante: description, [title]: createDescription('significato') } });

      expect(await crawl(Locale.IT_IT, 'variante')).toBe(
        `<section id="descrizione" data-base-form="${baseForm}">significato</section>`,
      );
    });

    it('returns the Wiktionary page when the other sources fail', async () => {
      const error = new Error('timeout');
      serveItalian({ baseForms: error, deMauro: error, wiktionary: { parola: 'page' } });

      expect(await crawl(Locale.IT_IT, 'parola')).toBe('page');
    });

    it('returns the Wiktionary page when only the page of the base form fails', async () => {
      serveItalian({
        baseForms: { osteomi: 'osteoma' },
        deMauro: { osteoma: new Error('timeout') },
        wiktionary: { osteomi: 'page' },
      });

      expect(await crawl(Locale.IT_IT, 'osteomi')).toBe('page');
    });
  });
});

interface ItalianSources {
  baseForms?: Error | Record<string, string>;
  deMauro?: Error | Record<string, Error | string>;
  wiktionary?: Record<string, string>;
}

function serveItalian({ baseForms = {}, deMauro = {}, wiktionary = {} }: ItalianSources): void {
  serveWiktionary([], wiktionary);
  const serveItalianWiktionary = request.getMockImplementation();

  request.mockImplementation(async (options) => {
    const { hostname, path } = options as { hostname: string; path: string };
    const title = decodeURIComponent(path.split('/').at(-1) ?? '');

    if (hostname === 'dizionario.internazionale.it') {
      const page = deMauro instanceof Error ? deMauro : (deMauro[title] ?? '');
      return page instanceof Error ? Promise.reject(page) : page;
    }

    if (hostname === 'en.wiktionary.org') {
      return baseForms instanceof Error ? Promise.reject(baseForms) : createEnglishUsages(baseForms[title]);
    }

    return serveItalianWiktionary?.(options) ?? '';
  });
}

function createEnglishUsages(baseForm: string | undefined): string {
  const definition = `plural of <span class="form-of-definition-link"><i><a title="${baseForm}">${baseForm}</a></i></span>`;
  return JSON.stringify(baseForm ? { it: [{ definitions: [{ definition }] }] } : { httpCode: 404 });
}

function createItalianPage(definition: string): string {
  return `<section><h2 id="Italiano"></h2><section><h3><i>Sostantivo</i></h3><ol><li>${definition}</li></ol></section></section>`;
}

function createDescription(content: string): string {
  return `<section id="descrizione">${content}</section>`;
}

function getDeMauroPaths(): string[] {
  return request.mock.calls
    .map(([options]) => options as { hostname: string; path: string })
    .filter(({ hostname }) => hostname === 'dizionario.internazionale.it')
    .map(({ path }) => path);
}

describe('crawl - Norwegian', () => {
  const article = {
    body: { definitions: [{ elements: [{ content: 'bygning', type_: 'explanation' }], type_: 'definition' }] },
    lemmas: [{ lemma: 'hus' }],
  };
  const concepts = { el: { expansion: 'eller' } };

  it('reads the articles of the word and the abbreviations that they use', async () => {
    serveNorwegian({ articles: { 1: article, 2: article } });

    expect(JSON.parse(await crawl(Locale.NB_NO, 'blåbær'))).toEqual({
      articles: [article, article],
      concepts,
      naob: '',
      word: 'blåbær',
    });
    expect(getRequestedUrls()).toEqual([
      'ord.uib.no/api/articles?w=bl%C3%A5b%C3%A6r&dict=bm&scope=ei',
      'ord.uib.no/bm/concepts.json',
      'ord.uib.no/bm/article/1.json',
      'ord.uib.no/bm/article/2.json',
    ]);
  });

  it('limits the number of articles', async () => {
    serveNorwegian({ articles: { 1: article, 2: article, 3: article, 4: article, 5: article, 6: article } });

    await crawl(Locale.NB_NO, 'en');

    expect(getRequestedUrls().filter((url) => url.includes('/article/'))).toHaveLength(5);
  });

  it('leaves out an article that fails', async () => {
    serveNorwegian({ articles: { 1: new Error('timeout'), 2: article } });

    expect(JSON.parse(await crawl(Locale.NB_NO, 'hus'))).toMatchObject({ articles: [article], naob: '' });
  });

  it('falls back to NAOB for a word without articles', async () => {
    serveNorwegian({ naob: 'page' });

    expect(JSON.parse(await crawl(Locale.NB_NO, 'båtseil'))).toEqual({
      articles: [],
      concepts: {},
      naob: 'page',
      word: 'båtseil',
    });
    expect(getRequestedUrls()).toEqual([
      'ord.uib.no/api/articles?w=b%C3%A5tseil&dict=bm&scope=ei',
      'naob.no/ordbok/b%C3%A5tseil',
    ]);
  });

  it('falls back to NAOB for a word whose articles have no definitions', async () => {
    serveNorwegian({ articles: { 1: { lemmas: [{ lemma: 'hus' }] } }, naob: 'page' });

    expect(JSON.parse(await crawl(Locale.NB_NO, 'hus'))).toMatchObject({ naob: 'page' });
  });

  it('keeps what it has when NAOB fails', async () => {
    serveNorwegian({ naob: new Error('timeout') });

    expect(JSON.parse(await crawl(Locale.NB_NO, 'båtseil'))).toMatchObject({ articles: [], naob: '' });
  });

  it('rejects when the search for articles fails', async () => {
    const error = new Error('timeout');
    request.mockRejectedValue(error);

    expect(await crawl(Locale.NB_NO, 'hus').catch(returnError)).toBe(error);
  });

  interface NorwegianSources {
    articles?: Record<number, Error | object>;
    naob?: Error | string;
  }

  function serveNorwegian({ articles = {}, naob = '' }: NorwegianSources): void {
    request.mockImplementation(async (options) => {
      const { hostname, path } = options as { hostname: string; path: string };

      if (hostname === 'naob.no') {
        return naob instanceof Error ? Promise.reject(naob) : naob;
      }

      if (path.startsWith('/api/articles')) {
        return JSON.stringify({ articles: { bm: Object.keys(articles).map(Number) } });
      }

      if (path === '/bm/concepts.json') {
        return JSON.stringify({ concepts });
      }

      const served = articles[Number(path.match(/\d+/)?.[0])];
      return served instanceof Error ? Promise.reject(served) : JSON.stringify(served);
    });
  }

  function getRequestedUrls(): string[] {
    return request.mock.calls
      .map(([options]) => options as { hostname: string; path: string })
      .map(({ hostname, path }) => `${hostname}${path}`);
  }
});

function serveWiktionary(titles: string[], pages: Record<string, Error | string>): void {
  request.mockImplementation((options) => {
    const { path } = options as { path: string };

    if (path.startsWith('/w/api.php')) {
      return Promise.resolve(JSON.stringify({ query: { search: titles.map((title) => ({ title })) } }));
    }

    const page = pages[decodeURIComponent(path.split('/').at(-2) ?? '')] ?? '';
    return page instanceof Error ? Promise.reject(page) : Promise.resolve(page);
  });
}

function getRequestedPages(): string[] {
  return request.mock.calls
    .map(([options]) => (options as { path: string }).path)
    .filter((path) => path.startsWith('/w/rest.php'));
}

function getExpectedOptions({ pathPrefix, ...options }: typeof SJP | typeof WIKTIONARY, encodedWord: string): object {
  return { ...options, path: `${pathPrefix}${encodedWord}`, protocol: 'https' };
}

function returnError(error: unknown): unknown {
  return error;
}
