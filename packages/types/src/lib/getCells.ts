import { type Board } from '../Board';
import { type Cell } from '../Cell';
import { type ResultJson } from '../ResultJson';

import { getPlacedCell } from './getPlacedCell';
import { walkWord } from './walkWord';

export function getCells(board: Board, json: ResultJson): Cell[] {
  const cells: Cell[] = [];

  walkWord(board, json, {
    onFilled: (cell) => cells.push(cell.clone()),
    onPlaced: (x, y, placedIndex) => cells.push(getPlacedCell(json, placedIndex, x, y)),
  });

  return cells;
}
