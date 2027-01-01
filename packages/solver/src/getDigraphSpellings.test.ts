import { describe, expect, it } from 'bun:test';

import { getDigraphSpellings } from './getDigraphSpellings';

describe('getDigraphSpellings', () => {
  it.each([
    ['from single characters', ['ch'], ['c', 'h', 'ch'], [[0, 1]]],
    [
      'from a shorter digraph',
      ['tl', 'tlh'],
      ['t', 'l', 'h', 'tl', 'tlh'],
      [
        [0, 1],
        [0, 1, 2],
        [3, 2],
      ],
    ],
    ['with the same character twice', ['l·l'], ['l', '·', 'l·l'], [[0, 1, 0]]],
    ['never when a character is missing', ['l·l', 'qu'], ['l', 'u', 'l·l', 'qu'], []],
    ['never from no characters', ['ch'], ['', 'c', 'h'], [[1, 2]]],
  ])('spells digraphs %s', (_name, digraphs, characters, expected) => {
    expect(getDigraphSpellings(digraphs, characters)).toEqual(expected);
  });
});
