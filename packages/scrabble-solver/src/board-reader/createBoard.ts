import { type Config, Board, Cell, Tile } from '@scrabble-solver/types';

import { BoardImageError } from './BoardImageError';
import { joinDigraphs } from './joinDigraphs';
import { BLANK_TILE, EMPTY } from './recognition/constants';
import { type RecognizedCell } from './recognition/types';

/** Letters that are missing from the tiles of some languages. */
const RARE_LETTERS = ['x', 'w', 'k', 'q', 'v', 'y'];
const UNKNOWN_CHARACTER = '?';

/**
 * Puts the cells in the middle of the board, because photos can show a smaller board than the one of the game.
 */
export function createBoard(cells: RecognizedCell[][], config: Config): Board {
  const board = Board.create(config.boardWidth, config.boardHeight);
  const offsetX = Math.floor(config.boardWidth / 2) - Math.floor(cells[0].length / 2);
  const offsetY = Math.floor(config.boardHeight / 2) - Math.floor(cells.length / 2);
  const tiles = new Map(config.alphabet.map((character) => [character.toLocaleUpperCase(config.locale), character]));

  tiles.set(BLANK_TILE, getBlankPlaceholder(config));

  cells.forEach((row, rowIndex) => {
    row.forEach(({ isUsedBlank, value }, columnIndex) => {
      if (value === EMPTY) {
        return;
      }

      const x = columnIndex + offsetX;
      const y = rowIndex + offsetY;
      const character = tiles.get(value) ?? UNKNOWN_CHARACTER;

      if (x < 0 || y < 0 || x >= config.boardWidth || y >= config.boardHeight) {
        throw new BoardImageError('too-big');
      }

      const tile = new Tile({ character, isBlank: isUsedBlank || value === BLANK_TILE });
      board.updateCell(x, y, () => new Cell({ isEmpty: false, tile, x, y }));
    });
  });

  joinDigraphs(board, config);

  return board;
}

/**
 * The letter that a blank stands for is unknown, so it gets a character that is no tile. The board shows it as
 * invalid until the user types the right letter. It cannot be a part of a digraph, because it could spell one with
 * the tile next to it, which would make the whole board invalid.
 */
function getBlankPlaceholder(config: Config): string {
  const isUnused = (letter: string) => !config.hasCharacter(letter) && !config.isDigraphPart(letter);
  return RARE_LETTERS.find(isUnused) ?? UNKNOWN_CHARACTER;
}
