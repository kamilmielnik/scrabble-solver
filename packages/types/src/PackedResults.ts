/* eslint-disable no-bitwise */

/**
 * Results in typed arrays, which a worker can transfer to the main thread without copying them. There can be tens of
 * thousands of results. All arrays have them in the same order, and the id of a result is its index.
 */
export interface PackedResults {
  /** The character of each tile code. */
  characters: string[];
  count: number;
  points: Float64Array<ArrayBuffer>;
  /** The first cell of each word: `x | (y << 5)`, with `VERTICAL_FLAG` for vertical words. */
  positions: Uint16Array<ArrayBuffer>;
  /**
   * Codes of the placed tiles, `tilesPerResult` for each result. A code is an index in `characters`, and blanks also
   * have `BLANK_FLAG`. Results that place fewer tiles have `NO_TILE` at the end.
   */
  tiles: Uint8Array<ArrayBuffer>;
  tilesPerResult: number;
}

export const VERTICAL_FLAG = 1 << 15;

export const BLANK_FLAG = 128;

export const NO_TILE = 255;
