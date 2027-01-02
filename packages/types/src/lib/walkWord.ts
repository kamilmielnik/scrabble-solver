import { type Board } from '../Board';
import { type Cell } from '../Cell';
import { type ResultJson } from '../ResultJson';

interface Visitor {
  onFilled: (cell: Cell) => void;
  onPlaced: (x: number, y: number, placedIndex: number) => void;
}

/** Visits every cell of a word in order: tiles that are already on the board, and tiles that the result places. */
export function walkWord(board: Board, json: ResultJson, { onFilled, onPlaced }: Visitor): void {
  const stepX = json.isHorizontal ? 1 : 0;
  const stepY = json.isHorizontal ? 0 : 1;
  let placedIndex = 0;
  let { x, y } = json;

  while (y < board.rowsCount && x < board.columnsCount) {
    const boardCell = board.rows[y][x];

    if (boardCell.isFilled()) {
      onFilled(boardCell);
    } else if (placedIndex < json.tiles.length) {
      onPlaced(x, y, placedIndex);
      placedIndex += 1;
    } else {
      break;
    }

    x += stepX;
    y += stepY;
  }
}
