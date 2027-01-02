import { type Comparator } from '@/types';

/** Sorts like `localeCompare`, but faster, because `localeCompare` looks up the locale in every comparison. */
export const createStringComparator = (locale: string): Comparator<string> => {
  return new Intl.Collator(locale).compare;
};
