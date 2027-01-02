import { getConfig } from '@scrabble-solver/configs';
import { BLANK } from '@scrabble-solver/constants';
import { type Dictionary, solvePacked } from '@scrabble-solver/solver';
import { type Config, type Locale, Board, Game, Tile } from '@scrabble-solver/types';

import { yieldToQueuedMessages } from './yieldToQueuedMessages';

/** With more solves, the first real one is hardly any faster. */
const SOLVES_COUNT = 3;

/**
 * Browsers optimize code only after it has run for a while, so the first solve takes 2 to 3 times longer than later
 * ones. This runs a few solves in advance and ignores their results. It calls `shouldContinue` before each of them.
 */
export async function warmUpSolver(
  dictionary: Dictionary,
  locale: Locale,
  shouldContinue: () => boolean,
): Promise<void> {
  const config = getConfig(Game.Scrabble, locale);
  const board = Board.create(config.boardWidth, config.boardHeight);
  const tiles = createRack(config);

  for (let solve = 0; solve < SOLVES_COUNT; ++solve) {
    await yieldToQueuedMessages();

    if (!shouldContinue()) {
      return;
    }

    solvePacked(dictionary, config, board, tiles);
  }
}

/** The most common tiles and a blank make so many words that the solver runs for long enough to be optimized. */
function createRack(config: Config): Tile[] {
  const characters = [...config.tiles]
    .sort((a, b) => (b.count ?? 0) - (a.count ?? 0))
    .slice(0, config.rackSize - 1)
    .map(({ character }) => character);

  return [...characters, BLANK].map((character) => new Tile({ character, isBlank: character === BLANK }));
}
