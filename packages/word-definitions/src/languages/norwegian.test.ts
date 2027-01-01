import { describe, expect, it } from 'bun:test';

import { parse } from './norwegian';

describe('norwegian parse', () => {
  it('reads the definitions of every article, nested ones included', () => {
    const json = createPayload('hus', [
      createArticle('hus', createDefinition(createDefinition(explain('bygning')), createDefinition(explain('hjem')))),
      createArticle('hus', createDefinition(explain('slekt'))),
    ]);

    expect(parse(json)).toEqual({ definitions: ['bygning', 'hjem', 'slekt'], exists: true });
  });

  it('joins the explanations of one definition', () => {
    const json = createPayload('ide', [
      createArticle('ide', createDefinition(explain('i overført betydning:'), explain('innfall'), explain('tanke'))),
    ]);

    expect(parse(json).definitions).toEqual(['i overført betydning: innfall; tanke']);
  });

  it('fills placeholders in the order of their items', () => {
    const explanation = explain('$, $ $ av $; $', [
      { type_: 'usage', text: 'Pf' },
      { type_: 'entity', id: 'el' },
      { type_: 'fraction', denominator: '90', numerator: '1' },
      { type_: 'article_ref', lemmas: [{ lemma: 'vinkel' }] },
      { type_: 'entity', id: 'unknown' },
    ]);

    expect(parse(createPayload('grad', [createArticle('grad', createDefinition(explanation))])).definitions).toEqual([
      'Pf, eller 1/90 av vinkel; unknown',
    ]);
  });

  it('skips examples and expressions', () => {
    const json = createPayload('hus', [
      createArticle(
        'hus',
        createDefinition(
          { type_: 'example', quote: { content: 'bygge hus' } },
          { type_: 'sub_article', article: { body: { definitions: [createDefinition(explain('under tak'))] } } },
          explain('bygning'),
        ),
      ),
    ]);

    expect(parse(json).definitions).toEqual(['bygning']);
  });

  it('tells which word the definitions of a base form describe', () => {
    const json = createPayload('alle', [
      createArticle('alle', createDefinition(explain('gate'))),
      createArticle('all', createDefinition(explain('hel'))),
    ]);

    expect(parse(json).definitions).toEqual(['gate', 'all: hel']);
  });

  it('reads the page of NAOB', () => {
    const naob =
      '<span class="oppslagsord">glupe</span><div class="betydning"><div class="inline-eske">sluke</div></div>';

    expect(parse(createPayload('glupte', [], naob))).toEqual({ definitions: ['glupe: sluke'], exists: true });
  });

  it('knows that a word without definitions exists when it has an article', () => {
    expect(parse(createPayload('hus', [createArticle('hus')]))).toEqual({ definitions: [], exists: true });
  });

  it('finds nothing without articles and a page', () => {
    expect(parse(createPayload('xyzzyq', []))).toEqual({ definitions: [], exists: false });
  });

  it.each(['', '<html></html>'])('finds nothing in %j', (json) => {
    expect(parse(json)).toEqual({ definitions: [], exists: false });
  });
});

function createPayload(word: string, articles: object[], naob = ''): string {
  return JSON.stringify({ articles, concepts: { el: { expansion: 'eller' } }, naob, word });
}

function createArticle(lemma: string, ...definitions: object[]): object {
  return { body: { definitions }, lemmas: [{ lemma }] };
}

function createDefinition(...elements: object[]): object {
  return { elements, type_: 'definition' };
}

function explain(content: string, items: object[] = []): object {
  return { content, items, type_: 'explanation' };
}
