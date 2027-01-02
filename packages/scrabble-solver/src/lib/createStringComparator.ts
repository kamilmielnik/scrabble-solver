import { type Comparator } from '@/types';

/** The same order as of `localeCompare`, which looks the locale up in every comparison. */
export const createStringComparator = (locale: string): Comparator<string> => {
  return new Intl.Collator(locale).compare;
};
