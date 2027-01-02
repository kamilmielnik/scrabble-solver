import { type Board } from '../Board';
import { type ResultJson } from '../ResultJson';

import { walkWord } from './walkWord';

/** Returns as many as `getCollisions` would find, but creates no cells, which is much faster. */
export function countCollisions(board: Board, json: ResultJson): number {
  const stepX = json.isHorizontal ? 0 : 1;
  const stepY = json.isHorizontal ? 1 : 0;
  let count = 0;

  walkWord(board, json, {
    onFilled: () => undefined,
    onPlaced: (x, y) => {
      if (isFilled(board, x - stepX, y - stepY) || isFilled(board, x + stepX, y + stepY)) {
        count += 1;
      }
    },
  });

  return count;
}

function isFilled(board: Board, x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < board.columnsCount && y < board.rowsCount && board.rows[y][x].isFilled();
}
