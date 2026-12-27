import { describe, expect, it } from 'bun:test';

import { parseDeMauro } from './deMauro';

const PIPE = '<span class="pipe">|</span>';

describe('parseDeMauro', () => {
  it('reads numbered definitions without their numbers and usage labels', () => {
    const html = createDescription(
      '<br><span class="mu" title="comune">CO</span><br><span class="ac"><span class="ac">1a.</span></span> edificio<br>2. <span class="mu">OB</span> famiglia',
    );

    expect(parseDeMauro(html)).toEqual(['edificio', 'famiglia']);
  });

  it('removes the Roman numbers of parts of speech', () => {
    const html = createDescription(
      '<strong>I.</strong> agg.<br><strong>I</strong> <span class="ac">1a.</span> gradevole',
    );

    expect(parseDeMauro(html)).toEqual(['gradevole']);
  });

  it('keeps the words that start like Roman numbers', () => {
    expect(parseDeMauro(createDescription('Il primo<br>Ittiologia'))).toEqual(['Il primo', 'Ittiologia']);
  });

  it('skips abbreviations in a line of their own, but not in a definition', () => {
    const html = createDescription('<abbr class="mu">TS</abbr><span> med.</span> <br> lesione<br>zoot. luogo');

    expect(parseDeMauro(html)).toEqual(['lesione', 'zoot. luogo']);
  });

  it('separates related meanings', () => {
    expect(parseDeMauro(createDescription(`luogo pieno di serpi ${PIPE} terreno incolto`))).toEqual([
      'luogo pieno di serpi',
      'terreno incolto',
    ]);
  });

  it('skips examples, but not other words in italics', () => {
    const html = createDescription(
      `seguito da <i>di</i>, indica il comune:<i> città di Lucca</i>, <i>di Ivrea</i> ${PIPE} centro`,
    );

    expect(parseDeMauro(html)).toEqual(['seguito da di, indica il comune', 'centro']);
  });

  it('skips references to other words', () => {
    expect(parseDeMauro(createDescription('<br>var. =&gt; <a href="/cerca/vaiolo">vaiolo </a>.'))).toEqual([]);
  });

  it('skips lines without letters', () => {
    const html = '<section id="descrizione" data-base-form="vaiolo">-<br>1. <br>malattia</section>';

    expect(parseDeMauro(html)).toEqual(['vaiolo: malattia']);
  });

  it('tells which word the definitions of a base form describe', () => {
    const html = '<section id="descrizione" data-base-form="osteoma">tumore<br>nodulo</section>';

    expect(parseDeMauro(html)).toEqual(['osteoma: tumore', 'osteoma: nodulo']);
  });

  it.each(['', '<h2>Pagina non trovata</h2>', '{"httpCode":404}'])('finds nothing in %j', (html) => {
    expect(parseDeMauro(html)).toEqual([]);
  });
});

function createDescription(content: string): string {
  return `<html><body><section id="descrizione">${content}</section></body></html>`;
}
