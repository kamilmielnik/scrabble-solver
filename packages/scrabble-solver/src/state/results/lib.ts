import { type Result, type ShowCoordinates } from '@scrabble-solver/types';

import { createRegExp } from '@/lib/createRegExp';
import { getCoordinates as getPointCoordinates } from '@/lib/getCoordinates';
import { sortByNumber, sortByString } from '@/lib/sortByKey';
import { type CellFilter, type GroupedResults, type Sort, type SortDirection, ResultColumnId } from '@/types';

export const getCoordinates = (result: Result, showCoordinates: ShowCoordinates): string => {
  return getPointCoordinates(result.position, showCoordinates);
};

export const groupResults = (
  results: Result[] | undefined,
  query: string,
  cellFilters: CellFilter[],
): GroupedResults | undefined => {
  if (typeof results === 'undefined') {
    return undefined;
  }

  // Reading the word or the cells of a result works them out, which takes long for tens of thousands of results.
  if (query.trim().length === 0 && cellFilters.length === 0) {
    return { matching: results, other: [] };
  }

  const regExp = createRegExp(query);

  const { matching, other } = results.reduce<GroupedResults>(
    (groupedResults, result) => {
      const matchesQuery = () => Boolean(result.word.match(regExp));

      if (resultMatchesCellFilter(result, cellFilters) && matchesQuery()) {
        groupedResults.matching.push(result);
      } else {
        groupedResults.other.push(result);
      }

      return groupedResults;
    },
    { matching: [], other: [] },
  );

  return { matching, other };
};

export const resultMatchesCellFilter = (result: Result, cellFilters: CellFilter[]): boolean => {
  const excludeFilters = cellFilters.filter((filter) => filter.type === 'exclude');
  const matchesExcludeFilters = excludeFilters.every(({ x, y }) => {
    return result.cells.every((cell) => cell.x !== x || cell.y !== y);
  });

  if (!matchesExcludeFilters) {
    return false;
  }

  const includeFilter = cellFilters.filter((filter) => filter.type === 'include');
  const matchesIncludeFilters = includeFilter.every(({ x, y }) => {
    return result.cells.some((cell) => cell.x === x && cell.y === y);
  });

  return matchesExcludeFilters && matchesIncludeFilters;
};

interface SortParameters {
  direction: SortDirection;
  items: Result[];
  locale: string;
  showCoordinates: ShowCoordinates;
}

const sorters: Record<ResultColumnId, (parameters: SortParameters) => Result[]> = {
  [ResultColumnId.BlanksCount]: (parameters) => {
    return sortByNumber({ ...parameters, readKey: (result) => result.blanksCount });
  },
  [ResultColumnId.ConsonantsCount]: (parameters) => {
    return sortByNumber({ ...parameters, readKey: (result) => result.consonantsCount });
  },
  [ResultColumnId.Coordinates]: (parameters) => {
    return sortByString({ ...parameters, readKey: (result) => getCoordinates(result, parameters.showCoordinates) });
  },
  [ResultColumnId.Points]: (parameters) => {
    return sortByNumber({ ...parameters, readKey: (result) => result.points });
  },
  [ResultColumnId.TilesCount]: (parameters) => {
    return sortByNumber({ ...parameters, readKey: (result) => result.tilesCount });
  },
  [ResultColumnId.VowelsCount]: (parameters) => {
    return sortByNumber({ ...parameters, readKey: (result) => result.vowelsCount });
  },
  [ResultColumnId.Word]: (parameters) => {
    return sortByString({ ...parameters, readKey: (result) => result.word });
  },
  [ResultColumnId.WordsCount]: (parameters) => {
    return sortByNumber({ ...parameters, readKey: (result) => result.wordsCount });
  },
};

export const sortResults = (
  results: Result[] | undefined,
  { column, direction }: Sort,
  locale: string,
  showCoordinates: ShowCoordinates,
): Result[] | undefined => {
  if (typeof results === 'undefined') {
    return undefined;
  }

  return sorters[column]({ direction, items: results, locale, showCoordinates });
};
