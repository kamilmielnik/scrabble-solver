import { type Comparator, SortDirection } from '@/types';

import { createStringComparator } from './createStringComparator';
import { numberComparator } from './numberComparator';
import { reverseComparator } from './reverseComparator';

interface Parameters<Item, Key> {
  direction: SortDirection;
  items: Item[];
  readKey: (item: Item) => Key;
}

export const sortByNumber = <Item>(parameters: Parameters<Item, number>): Item[] => {
  return sortByKey(parameters, numberComparator);
};

export const sortByString = <Item>(parameters: Parameters<Item, string> & { locale: string }): Item[] => {
  return sortByKey(parameters, createStringComparator(parameters.locale));
};

/**
 * Reads the key of each item once, and compares only the different ones. There can be tens of thousands of items, and
 * most of them share their keys with others. Items with the same key stay in their order in both directions.
 */
function sortByKey<Item, Key>({ direction, items, readKey }: Parameters<Item, Key>, comparator: Comparator<Key>) {
  const groups = new Map<Key, Item[]>();

  for (const item of items) {
    const key = readKey(item);
    const group = groups.get(key);

    if (group) {
      group.push(item);
    } else {
      groups.set(key, [item]);
    }
  }

  const keyComparator = direction === SortDirection.Descending ? reverseComparator(comparator) : comparator;
  const keys = [...groups.keys()].sort(keyComparator);
  return keys.flatMap((key) => groups.get(key) ?? []);
}
