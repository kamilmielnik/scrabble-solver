import { describe, expect, it } from 'bun:test';

import { parse } from './dutch';

describe('dutch parse', () => {
  it('reads the definitions of every part of speech in document order', () => {
    const html = createPage(
      createSection('Nederlands', createDefinitions('Gebouw.', 'Bedrijf.'), createDefinitions('Wonen.')),
    );

    expect(parse(html)).toEqual({ definitions: ['Gebouw.', 'Bedrijf.', 'Wonen.'], exists: true });
  });

  it('reads only the Dutch section', () => {
    const html = createPage(
      createSection('Afrikaans', createDefinitions('Ander woord.')),
      createSection('Nederlands', createDefinitions('Gebouw.')),
    );

    expect(parse(html).definitions).toEqual(['Gebouw.']);
  });

  it('reads the Dutch sections of every page', () => {
    const html = `${createPage(createSection('Nederlands', createDefinitions('Een.')))}\n${createPage(createSection('Nederlands', createDefinitions('Eén.')))}`;

    expect(parse(html).definitions).toEqual(['Een.', 'Eén.']);
  });

  it('survives a not-found payload next to a page', () => {
    const html = `{"httpCode":404}\n${createPage(createSection('Nederlands', createDefinitions('Kroeg.')))}`;

    expect(parse(html).definitions).toEqual(['Kroeg.']);
  });

  it('skips examples, footnote markers and metadata', () => {
    const html = createPage(
      createSection(
        'Nederlands',
        createDefinitions(
          '(<a>wonen</a>)<link href="./Categorie:Wonen"/> Gebouw<sup class="reference">[1]</sup>.<style>.a{}</style><dl><dd><ul><li>Een voorbeeld.</li></ul></dd></dl>',
        ),
      ),
    );

    expect(parse(html).definitions).toEqual(['(wonen) Gebouw.']);
  });

  it('reads nested definitions apart from their parent', () => {
    const html = createPage(createSection('Nederlands', createDefinitions('Zitmeubel.<ol><li>Kerkbank.</li></ol>')));

    expect(parse(html).definitions).toEqual(['Zitmeubel.', 'Kerkbank.']);
  });

  it('skips the numbered lists of remarks, synonyms and references', () => {
    const html = createPage(
      createSection(
        'Nederlands',
        createDefinitions('Rennen.'),
        '<section><h5 id="Synoniemen">Synoniemen</h5><ol><li>hollen</li></ol></section>',
        '<section><h4 id="Verwijzingen">Verwijzingen</h4><div><ol><li>Een boek.</li></ol></div></section>',
      ),
    );

    expect(parse(html).definitions).toEqual(['Rennen.']);
  });

  it('skips numbered lists in the subsections of a part of speech', () => {
    const html = createPage(
      createSection(
        'Nederlands',
        '<section><h4>Werkwoord</h4><ol><li>Rennen.</li></ol><section><h5>Opmerkingen</h5><ol><li>Regionaal.</li></ol></section></section>',
      ),
    );

    expect(parse(html).definitions).toEqual(['Rennen.']);
  });

  it('finds nothing on a page without a Dutch section', () => {
    const html = createPage(createSection('Engels', createDefinitions('Gebouw.')));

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

  return `<section><h4 id="Zelfstandig_naamwoord">Zelfstandig naamwoord</h4><p><b>woord</b></p><ol>${items}</ol></section>`;
}
