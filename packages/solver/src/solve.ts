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

/** The same results as typed arrays, which a worker can transfer without cloning. */
export const solvePacked = (gaddag: Dictionary, config: Config, board: Board, tiles: Tile[]): PackedResults => {
  return new MoveGenerator(gaddag, config, board, tiles).run();
};
