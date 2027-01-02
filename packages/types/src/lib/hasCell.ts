import { type Board } from '../Board';
import { type ResultJson } from '../ResultJson';

import { walkWord } from './walkWord';

/** Tells if `getCells` would return a cell with these coordinates, but creates no cells, which is much faster. */
export function hasCell(board: Board, json: ResultJson, x: number, y: number): boolean {
  // Most words are in other lines, and this rules them out without walking them.
  if (json.isHorizontal ? json.y !== y : json.x !== x) {
    return false;
  }

  let isFound = false;

  walkWord(board, json, {
    onFilled: (cell) => {
      isFound ||= cell.x === x && cell.y === y;
    },
    onPlaced: (placedX, placedY) => {
      isFound ||= placedX === x && placedY === y;
    },
  });

  return isFound;
}
