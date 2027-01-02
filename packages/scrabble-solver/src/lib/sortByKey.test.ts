import { mock } from 'bun:test';

import { SortDirection } from '../types';

import { sortByNumber, sortByString } from './sortByKey';

const ITEMS = [
  { id: 1, points: 10, word: 'b' },
  { id: 2, points: 9, word: 'ą' },
  { id: 3, points: 10, word: 'a' },
  { id: 4, points: 9, word: 'b' },
];

describe('sortByNumber', () => {
  it.each([
    [SortDirection.Ascending, [2, 4, 1, 3]],
    [SortDirection.Descending, [1, 3, 2, 4]],
  ])('keeps the order of items with the same number when sorting %s', (direction, expected) => {
    const sorted = sortByNumber({ direction, items: ITEMS, readKey: (item) => item.points });

    expect(sorted.map(({ id }) => id)).toEqual(expected);
  });

  it('reads the key of each item once', () => {
    const readKey = mock((item: (typeof ITEMS)[number]) => item.points);

    sortByNumber({ direction: SortDirection.Ascending, items: ITEMS, readKey });

    expect(readKey).toHaveBeenCalledTimes(ITEMS.length);
  });

  it('sorts no items', () => {
    expect(sortByNumber({ direction: SortDirection.Ascending, items: [], readKey: Number })).toEqual([]);
  });
});

describe('sortByString', () => {
  it.each([
    [SortDirection.Ascending, [3, 2, 1, 4]],
    [SortDirection.Descending, [1, 4, 2, 3]],
  ])('sorts %s by the rules of the locale', (direction, expected) => {
    const sorted = sortByString({ direction, items: ITEMS, locale: 'pl-PL', readKey: (item) => item.word });

    expect(sorted.map(({ id }) => id)).toEqual(expected);
  });
});
