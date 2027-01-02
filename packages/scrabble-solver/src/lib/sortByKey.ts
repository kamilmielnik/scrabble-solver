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
 * There can be tens of thousands of items, and many of them have the same key, so this reads the key of each item
 * only once, and compares only keys that are different. Items with equal keys keep their order in both directions.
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
