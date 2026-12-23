import { type Config } from '@scrabble-solver/types';

import { type RecognizedCell } from './recognition/types';

/**
 * An image that shows fewer rows or columns than the game has does not tell which ones, so tiles can end up in wrong
 * places, see `createBoard`.
 */
export function isPartial(cells: RecognizedCell[][], config: Config): boolean {
  return cells.length < config.boardHeight || cells[0].length < config.boardWidth;
}
