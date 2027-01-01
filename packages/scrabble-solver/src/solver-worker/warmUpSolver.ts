import { getConfig } from '@scrabble-solver/configs';
import { BLANK } from '@scrabble-solver/constants';
import { type Dictionary, solvePacked } from '@scrabble-solver/solver';
import { type Config, type Locale, Board, Game, Tile } from '@scrabble-solver/types';

import { yieldToQueuedMessages } from './yieldToQueuedMessages';

/** More of them hardly make the first solve any faster. */
const SOLVES_COUNT = 3;

/**
 * Browsers optimize code only after it has run for a while, so the first solve would take 2 to 3 times longer than
 * later ones. Solves that nobody waits for make them do it in advance. `shouldContinue` is checked before each of them.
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

/** The most common tiles and a blank, which find enough words to run all of the code for long enough. */
function createRack(config: Config): Tile[] {
  const characters = [...config.tiles]
    .sort((a, b) => (b.count ?? 0) - (a.count ?? 0))
    .slice(0, config.rackSize - 1)
    .map(({ character }) => character);

  return [...characters, BLANK].map((character) => new Tile({ character, isBlank: character === BLANK }));
}
