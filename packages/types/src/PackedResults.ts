/* eslint-disable no-bitwise */

/**
 * Results as typed arrays, so that a worker can transfer tens of thousands of them without cloning.
 * Every array holds the results in the same order, and the index of a result is its id.
 */
export interface PackedResults {
  /** What the tile codes stand for. */
  characters: string[];
  count: number;
  points: Float64Array<ArrayBuffer>;
  /** The first cell of each word: `x | (y << 5)`, with `VERTICAL_FLAG` for vertical words. */
  positions: Uint16Array<ArrayBuffer>;
  /**
   * Codes of placed tiles, `tilesPerResult` for each result: the index in `characters`, with
   * `BLANK_FLAG` for blanks. `NO_TILE` follows the last tile of results that place fewer.
   */
  tiles: Uint8Array<ArrayBuffer>;
  tilesPerResult: number;
}

export const VERTICAL_FLAG = 1 << 15;

export const BLANK_FLAG = 128;

export const NO_TILE = 255;
