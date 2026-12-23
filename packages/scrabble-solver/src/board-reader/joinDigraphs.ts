import { type Board, type Config, Cell, Tile } from '@scrabble-solver/types';

const AXES = [
  { stepX: 1, stepY: 0 },
  { stepX: 0, stepY: 1 },
];

/**
 * A digraph must be played as its single tile, so a board with neighboring tiles that spell one can be neither solved
 * nor verified. They join the way they do on typing: the first cell becomes the digraph, which is a blank only if its
 * first tile was one, and the other cells empty.
 */
export function joinDigraphs(board: Board, config: Config): void {
  for (const { stepX, stepY } of AXES) {
    for (const { x, y } of board.rows.flat()) {
      const readTile = (offset: number) => board.rows[y + offset * stepY]?.[x + offset * stepX]?.tile;
      const digraph = config.longestFirstDigraphs.find((candidate) => {
        return Array.from(candidate).every((character, offset) => readTile(offset)?.character === character);
      });

      if (typeof digraph === 'undefined') {
        continue;
      }

      const tile = new Tile({ character: digraph, isBlank: board.rows[y][x].tile.isBlank });
      board.updateCell(x, y, () => new Cell({ isEmpty: false, tile, x, y }));

      for (let offset = 1; offset < digraph.length; ++offset) {
        board.updateCell(x + offset * stepX, y + offset * stepY, (cell) => new Cell({ x: cell.x, y: cell.y }));
      }
    }
  }
}
