import { type Board } from '../Board';
import { type ResultJson } from '../ResultJson';

import { walkWord } from './walkWord';

/** Returns the word that `getCells` would spell, but creates no cells, which is much faster. */
export function getWord(board: Board, json: ResultJson): string {
  let word = '';

  walkWord(board, json, {
    onFilled: (cell) => {
      word += cell.tile.character;
    },
    onPlaced: (_x, _y, placedIndex) => {
      word += json.tiles[placedIndex];
    },
  });

  return word;
}
