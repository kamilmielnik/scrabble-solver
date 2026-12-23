import { BLANK_TILE, EMPTY } from './constants';
import { locateBoard } from './locateBoard';
import { type NeuralNetwork } from './NeuralNetwork';
import { readCells } from './readCells';
import { type Pixels, type RecognizedCell } from './types';

/**
 * In cells. Boards have at most 0.06, even folded ones, and images without a regular grid at least 0.22.
 */
const MAX_GRID_ERROR = 0.12;

/** Every board with tiles has a word on it. This rejects other grids too: chessboards, sudokus and spreadsheets. */
const MIN_LETTERS = 2;
const MIN_LETTER_CONFIDENCE = 0.5;

export interface Networks {
  cells: NeuralNetwork;
  locator: NeuralNetwork;
}

/**
 * Returns the cells of the board in the image, or nothing if there is no board with tiles.
 * `alphabet` has the uppercase tiles of the language.
 */
export function recognizeBoard(networks: Networks, image: Pixels, alphabet: string[]): RecognizedCell[][] | undefined {
  const grid = locateBoard(networks.locator, image);

  if (grid.error > MAX_GRID_ERROR) {
    return undefined;
  }

  const cells = readCells(networks.cells, image, grid, alphabet);
  return cells.flat().filter(isLetter).length < MIN_LETTERS ? undefined : cells;
}

function isLetter({ confidence, value }: RecognizedCell): boolean {
  return value !== BLANK_TILE && value !== EMPTY && confidence >= MIN_LETTER_CONFIDENCE;
}
