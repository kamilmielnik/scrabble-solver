import { type Board } from '../Board';
import { type ResultJson } from '../ResultJson';

import { walkWord } from './walkWord';

/** Whether a word goes through a cell. The same as looking for it in `getCells`, without creating any. */
export function hasCell(board: Board, json: ResultJson, x: number, y: number): boolean {
  // Most words are in other lines, so this skips most of the walks.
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
