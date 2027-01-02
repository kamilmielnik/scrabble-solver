import { type BoardWord, type ShowCoordinates } from '@scrabble-solver/types';

import { createRegExp } from '@/lib/createRegExp';
import { getCoordinates } from '@/lib/getCoordinates';
import { sortByNumber, sortByString } from '@/lib/sortByKey';
import { type GroupedWords, type Sort, type SortDirection, type VerifiedWord, WordColumnId } from '@/types';

export const getWordCoordinates = (word: BoardWord, showCoordinates: ShowCoordinates): string => {
  return getCoordinates({ isHorizontal: word.direction === 'horizontal', x: word.x, y: word.y }, showCoordinates);
};

export const groupWords = (words: VerifiedWord[], query: string): GroupedWords => {
  const regExp = createRegExp(query);

  return words.reduce<GroupedWords>(
    (groupedWords, word) => {
      if (word.word.match(regExp)) {
        groupedWords.matching.push(word);
      } else {
        groupedWords.other.push(word);
      }

      return groupedWords;
    },
    { matching: [], other: [] },
  );
};

interface SortParameters {
  direction: SortDirection;
  items: VerifiedWord[];
  locale: string;
  showCoordinates: ShowCoordinates;
}

const sorters: Record<WordColumnId, (parameters: SortParameters) => VerifiedWord[]> = {
  [WordColumnId.Coordinates]: (parameters) => {
    return sortByString({ ...parameters, readKey: (word) => getWordCoordinates(word, parameters.showCoordinates) });
  },
  [WordColumnId.Validity]: (parameters) => {
    return sortByNumber({ ...parameters, readKey: (word) => Number(word.isValid) });
  },
  [WordColumnId.Word]: (parameters) => {
    return sortByString({ ...parameters, readKey: (word) => word.word });
  },
};

export const sortWords = (
  words: VerifiedWord[],
  { column, direction }: Sort<WordColumnId>,
  locale: string,
  showCoordinates: ShowCoordinates,
): VerifiedWord[] => {
  return sorters[column]({ direction, items: words, locale, showCoordinates });
};
