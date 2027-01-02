import {
  type Board,
  type Config,
  type PackedResults,
  type ResultJson,
  type Tile,
  unpackResults,
} from '@scrabble-solver/types';

import { type Dictionary } from './loadGaddag';
import { MoveGenerator } from './MoveGenerator';

export const solve = (gaddag: Dictionary, config: Config, board: Board, tiles: Tile[]): ResultJson[] => {
  return unpackResults(solvePacked(gaddag, config, board, tiles));
};

/** Returns the results in typed arrays, which a worker can transfer to the main thread without copying them. */
export const solvePacked = (gaddag: Dictionary, config: Config, board: Board, tiles: Tile[]): PackedResults => {
  return new MoveGenerator(gaddag, config, board, tiles).run();
};
