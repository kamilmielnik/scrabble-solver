import { describe, expect, it } from 'bun:test';

import { parse } from './french';

const MISSING_DEFINITION =
  '<i>Définition manquante ou à compléter.</i> <span class="plainlinks stubedit">(<a>Ajouter</a>)</span>';

describe('french parse', () => {
  it('reads the definitions of every part of speech in document order', () => {
    const html = createPage(
      createSection('Français', createDefinitions('Petit félin.', 'Jeu.'), createDefinitions('Discussion.')),
    );

    expect(parse(html)).toEqual({ definitions: ['Petit félin.', 'Jeu.', 'Discussion.'], exists: true });
  });

  it('reads only the French section', () => {
    const html = createPage(
      createSection('Anglais', createDefinitions('Causette.')),
      createSection('Français', createDefinitions('Petit félin.')),
    );

    expect(parse(html).definitions).toEqual(['Petit félin.']);
  });

  it('reads the French sections of every page', () => {
    const html = `${createPage(createSection('Français', createDefinitions('Cote.')))}\n${createPage(createSection('Français', createDefinitions('Côte.')))}`;

    expect(parse(html).definitions).toEqual(['Cote.', 'Côte.']);
  });

  it('survives a not-found payload next to a page', () => {
    const html = `{"httpCode":404}\n${createPage(createSection('Français', createDefinitions('Élève.')))}`;

    expect(parse(html).definitions).toEqual(['Élève.']);
  });

  it('reads the text of a definition without its markup', () => {
    const html = createPage(
      createSection('Français', createDefinitions('<i>(<span>Zoologie</span>)</i> Petit <a href="./félin">félin</a>.')),
    );

    expect(parse(html).definitions).toEqual(['(Zoologie) Petit félin.']);
  });

  it('skips examples, footnote markers and metadata', () => {
    const html = createPage(
      createSection(
        'Français',
        createDefinitions(
          'Félin<sup class="reference">[1]</sup>.<link href="./Catégorie:Chats"/><style>.a{}</style><ul><li>Un exemple.</li></ul>',
        ),
      ),
    );

    expect(parse(html).definitions).toEqual(['Félin.']);
  });

  it('reads nested definitions apart from their parent', () => {
    const html = createPage(
      createSection('Français', createDefinitions('Navire.<ol><li>Yacht.<ul><li>Un exemple.</li></ul></li></ol>')),
    );

    expect(parse(html).definitions).toEqual(['Navire.', 'Yacht.']);
  });

  it('skips numbered lists outside of the parts of speech', () => {
    const html = createPage(
      createSection(
        'Français',
        createDefinitions('Félin.'),
        '<section><h3><span class="titreref">Références</span></h3><ol><li>Un livre.</li></ol></section>',
      ),
    );

    expect(parse(html).definitions).toEqual(['Félin.']);
  });

  it('skips numbered lists in the subsections of a part of speech', () => {
    const html = createPage(
      createSection(
        'Français',
        '<section><h3><span class="titredef">Nom commun</span></h3><ol><li>Félin.</li></ol><section><h4>Synonymes</h4><ol><li>matou</li></ol></section></section>',
      ),
    );

    expect(parse(html).definitions).toEqual(['Félin.']);
  });

  it('reports an entry whose definition is missing', () => {
    const html = createPage(createSection('Français', createDefinitions(MISSING_DEFINITION)));

    expect(parse(html)).toEqual({ definitions: [], exists: true });
  });

  it('skips only the missing definition of a nested list', () => {
    const html = createPage(
      createSection('Français', createDefinitions(`Navire.<ol><li>Yacht.</li><li>${MISSING_DEFINITION}</li></ol>`)),
    );

    expect(parse(html).definitions).toEqual(['Navire.', 'Yacht.']);
  });

  it('reads the definitions nested in a missing one', () => {
    const html = createPage(
      createSection('Français', createDefinitions(`${MISSING_DEFINITION}<ol><li>Yacht.</li></ol>`)),
    );

    expect(parse(html).definitions).toEqual(['Yacht.']);
  });

  it('finds nothing on a page without a French section', () => {
    const html = createPage(createSection('Anglais', createDefinitions('Causette.')));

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

  return `<section><h3><span class="titredef">Nom commun</span></h3><ol>${items}</ol></section>`;
}
