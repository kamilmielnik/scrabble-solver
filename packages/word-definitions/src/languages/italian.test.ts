import { describe, expect, it } from 'bun:test';

import { parse } from './italian';

describe('italian parse', () => {
  it('reads the definitions of every part of speech in document order', () => {
    const html = createPage(
      createSection('Italiano', createDefinitions('Edificio.', 'Famiglia.'), createDefinitions('Abitare.')),
    );

    expect(parse(html)).toEqual({ definitions: ['Edificio.', 'Famiglia.', 'Abitare.'], exists: true });
  });

  it('reads only the Italian section', () => {
    const html = createPage(
      createSection('Italiano', createDefinitions('Edificio.')),
      createSection('Latino', createDefinitions('Capanna.')),
    );

    expect(parse(html).definitions).toEqual(['Edificio.']);
  });

  it('reads the Italian sections of every page', () => {
    const html = `${createPage(createSection('Italiano', createDefinitions('Traguardo.')))}\n${createPage(createSection('Italiano', createDefinitions('Mezzo.')))}`;

    expect(parse(html).definitions).toEqual(['Traguardo.', 'Mezzo.']);
  });

  it('survives a not-found payload next to a page', () => {
    const html = `{"httpCode":404}\n${createPage(createSection('Italiano', createDefinitions('Centro abitato.')))}`;

    expect(parse(html).definitions).toEqual(['Centro abitato.']);
  });

  it('skips examples, footnote markers and metadata', () => {
    const html = createPage(
      createSection(
        'Italiano',
        createDefinitions(
          '<small>(<i>edilizia</i>)</small><link href="./Categoria:Edilizia"/> Edificio<sup class="reference">[1]</sup>.<style>.a{}</style><ul><li>Un esempio.</li></ul>',
        ),
      ),
    );

    expect(parse(html).definitions).toEqual(['(edilizia) Edificio.']);
  });

  it('reads nested definitions apart from their parent', () => {
    const html = createPage(createSection('Italiano', createDefinitions('Mobile.<ol><li>Panca.</li></ol>')));

    expect(parse(html).definitions).toEqual(['Mobile.', 'Panca.']);
  });

  it('reads the definitions of verbs, which are in subsections', () => {
    const html = createPage(
      createSection(
        'Italiano',
        '<section><h3><i>Verbo</i></h3><section><h4>Transitivo</h4><ol><li>Nutrirsi.</li></ol></section></section>',
      ),
    );

    expect(parse(html).definitions).toEqual(['Nutrirsi.']);
  });

  it('reads the definitions of numerals, which can have smaller headings', () => {
    const html = createPage(
      createSection('Italiano', '<section><h4><i>Cardinale</i></h4><ol><li>Numero naturale.</li></ol></section>'),
    );

    expect(parse(html)).toEqual({ definitions: ['Numero naturale.'], exists: true });
  });

  it('reads the definitions right under the heading of the language', () => {
    const html = createPage(createSection('Italiano', '<ol><li>Pochi.</li></ol>', createDefinitions('Numero.')));

    expect(parse(html).definitions).toEqual(['Pochi.', 'Numero.']);
  });

  it('reads the definitions listed under the word, which is a list item itself', () => {
    const word = '<b data-mw=\'{"parts":[{"template":{"target":{"wt":"Pn"}}}]}\'>casa</b>';
    const html = createPage(
      createSection(
        'Italiano',
        createDefinitions(
          `${word} <i>f sing</i><ul><li>Edificio.<figure>Una casa</figure><ul><li>Un esempio.</li></ul></li><li>Dimora.</li></ul>`,
          `${word} (citazioni)`,
        ),
      ),
    );

    expect(parse(html).definitions).toEqual(['Edificio.', 'Dimora.']);
  });

  it('skips the numbered lists of synonyms and antonyms', () => {
    const html = createPage(
      createSection(
        'Italiano',
        createDefinitions('Mezzo.'),
        '<section><h3 id="Sinonimi">Sinonimi</h3><ol><li>centro</li></ol></section>',
        '<section><h3 id="Contrari">Contrari</h3><ol><li>intero</li></ol></section>',
      ),
    );

    expect(parse(html).definitions).toEqual(['Mezzo.']);
  });

  it('skips the note about a missing definition of an existing word', () => {
    const html = createPage(
      createSection(
        'Italiano',
        createDefinitions('<small>(<i>sport</i>)</small> <i>definizione mancante; se vuoi, <a>aggiungila</a> tu</i>'),
      ),
    );

    expect(parse(html)).toEqual({ definitions: [], exists: true });
  });

  it('reads the definitions of De Mauro next to a page without definitions', () => {
    const html = '{"httpCode":404}\n<section id="descrizione">lesione ossea</section>';

    expect(parse(html)).toEqual({ definitions: ['lesione ossea'], exists: true });
  });

  it('finds nothing on a page without an Italian section', () => {
    const html = createPage(createSection('Latino', createDefinitions('Capanna.')));

    expect(parse(html)).toEqual({ definitions: [], exists: false });
  });

  it.each(['{"httpCode":404}', ''])('finds nothing in %j', (html) => {
    expect(parse(html)).toEqual({ definitions: [], exists: false });
  });
});

function createPage(...sections: string[]): string {
  return `<!DOCTYPE html><html><head><title>t</title></head><body>${sections.join('')}</body></html>`;
}

function createSection(language: string, ...content: string[]): string {
  return `<section><h2 id="${language}">${language}</h2>${content.join('')}</section>`;
}

function createDefinitions(...definitions: string[]): string {
  const items = definitions.map((definition) => `<li>${definition}</li>`).join('');

  return `<section><h3 id="Sostantivo"><i>Sostantivo</i></h3><p><b>parola</b></p><ol>${items}</ol></section>`;
}
