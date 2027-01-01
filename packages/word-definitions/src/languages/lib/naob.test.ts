import { describe, expect, it } from 'bun:test';

import { parseNaob } from './naob';

describe('parseNaob', () => {
  it('joins the parts of a definition and skips its number', () => {
    const html = createPage(
      'lyve',
      '<span class="betydningnr">1</span><div class="inline-eske">snakke usant</div><div class="inline-eske"> ; fordreie </div>',
    );

    expect(parseNaob(html, 'lyve')).toEqual(['snakke usant; fordreie']);
  });

  it('puts the label of a definition in parentheses', () => {
    const html = createPage(
      'båtseil',
      '<div class="betydningsskiller inline-eske"> sjøfart </div><div class="inline-eske">seil til båt</div>',
    );

    expect(parseNaob(html, 'båtseil')).toEqual(['(sjøfart) seil til båt']);
  });

  it('skips references, examples, quotes and expressions', () => {
    const html = createPage(
      'hus',
      `<div class="inline-eske">bygning</div>
      <div class="inline-eske"> | jf. uthus</div>
      <div class="redeksseksjon"><ul><li><div class="redeks inline-eske">et rødt hus</div></li></ul></div>
      <div class="sitatseksjon"><div class="inline-eske">store hus</div></div>
      <div><div class="inline-eske">Guds hus</div></div>`,
    );

    expect(parseNaob(html, 'hus')).toEqual(['bygning']);
  });

  it('reads nested definitions apart from their parent, also when only they have a text', () => {
    const nested = '<div><div class="betydning"><div class="inline-eske">toalett</div></div></div>';

    expect(parseNaob(createPage('hus', `<div class="inline-eske">bygning</div>${nested}`), 'hus')).toEqual([
      'bygning',
      'toalett',
    ]);
    expect(
      parseNaob(createPage('hus', `<div class="betydningsskiller inline-eske">muntlig</div>${nested}`), 'hus'),
    ).toEqual(['toalett']);
  });

  it('tells which word the definitions of a base form describe', () => {
    const html = createPage('glupe', '<div class="inline-eske">sluke</div>');

    expect(parseNaob(html, 'glupte')).toEqual(['glupe: sluke']);
  });

  it.each(['', '<title>NAOB</title>'])('finds nothing in %j', (html) => {
    expect(parseNaob(html, 'hus')).toEqual([]);
  });
});

function createPage(lemma: string, definition: string): string {
  return `<main><span class="oppslagsord">${lemma}</span><div class="betydning">${definition}</div></main>`;
}
