/* eslint-disable no-bitwise */
import { type PackedResults, BLANK_FLAG, NO_TILE, VERTICAL_FLAG } from '@scrabble-solver/types';

const INITIAL_CAPACITY = 1024;

const COORDINATE_BITS = 5;

const COORDINATE_MASK = 31;

const LINE_SHIFT = 2 * COORDINATE_BITS;

const SPANS_PER_LINE = 1 << LINE_SHIFT;

/** Ranks are below 128, so this many of them fit in the 53 bits that a number holds exactly. */
const TILES_PER_RANK_KEY = 7;

/**
 * Moves in the order they were found, line by line, in typed arrays. {@link MoveBuffer.pack} puts them in the order of the results:
 * horizontal before vertical, then by line, start, and end position. Ties resolve as if the cells were filled left to
 * right, trying rack tiles in the order of the rack and blanks in the order of the alphabet.
 */
export class MoveBuffer {
  public count = 0;

  public points = new Float64Array(INITIAL_CAPACITY);

  /** Cells from the first to the last one of each word, see {@link encodeSpan}. */
  public spans = new Uint16Array(INITIAL_CAPACITY);

  /** Codes of placed tiles, as in {@link PackedResults}. */
  public tiles: Uint8Array<ArrayBuffer>;

  public readonly tilesPerMove: number;

  constructor(tilesPerMove: number) {
    this.tilesPerMove = tilesPerMove;
    this.tiles = new Uint8Array(INITIAL_CAPACITY * tilesPerMove).fill(NO_TILE);
  }

  public reserve(count: number): void {
    const required = this.count + count;

    if (required <= this.spans.length) {
      return;
    }

    const capacity = Math.max(required, 2 * this.spans.length);
    const { points, spans, tiles } = this;
    this.points = new Float64Array(capacity);
    this.points.set(points);
    this.spans = new Uint16Array(capacity);
    this.spans.set(spans);
    this.tiles = new Uint8Array(capacity * this.tilesPerMove).fill(NO_TILE);
    this.tiles.set(tiles);
  }

  /** `tileRanks` tells which of two tiles, given by their codes, was tried first. */
  public pack(characters: string[], tileRanks: Uint8Array): PackedResults {
    const { count, tilesPerMove } = this;
    const order = this.getOrder(tileRanks);
    const points = new Float64Array(count);
    const positions = new Uint16Array(count);
    const tiles = new Uint8Array(count * tilesPerMove);

    for (let id = 0; id < count; ++id) {
      const move = order[id];
      points[id] = this.points[move];
      positions[id] = getPosition(this.spans[move]);

      for (let index = 0; index < tilesPerMove; ++index) {
        tiles[id * tilesPerMove + index] = this.tiles[move * tilesPerMove + index];
      }
    }

    return { characters, count, points, positions, tiles, tilesPerResult: tilesPerMove };
  }

  private getOrder(tileRanks: Uint8Array): Uint32Array {
    const { count, spans } = this;
    const order = this.getOrderBySpan();
    const rankKeys = this.getRankKeys(tileRanks);
    const compare = (a: number, b: number) => rankKeys[a] - rankKeys[b] || this.compareLastTiles(a, b, tileRanks);

    for (let start = 0; start < count;) {
      let end = start + 1;

      while (end < count && spans[order[end]] === spans[order[start]]) {
        ++end;
      }

      if (end - start > 1) {
        order.subarray(start, end).sort(compare);
      }

      start = end;
    }

    return order;
  }

  /** Moves are found line by line, so this is a counting sort of each line by the spans in it. */
  private getOrderBySpan(): Uint32Array {
    const { count, spans } = this;
    const order = new Uint32Array(count);
    const ends = new Uint32Array(SPANS_PER_LINE);

    for (let lineStart = 0; lineStart < count;) {
      const line = spans[lineStart] >> LINE_SHIFT;
      let lineEnd = lineStart;
      ends.fill(0);

      while (lineEnd < count && spans[lineEnd] >> LINE_SHIFT === line) {
        ++ends[spans[lineEnd] % SPANS_PER_LINE];
        ++lineEnd;
      }

      ends[0] += lineStart;

      for (let span = 1; span < SPANS_PER_LINE; ++span) {
        ends[span] += ends[span - 1];
      }

      for (let move = lineEnd - 1; move >= lineStart; --move) {
        order[--ends[spans[move] % SPANS_PER_LINE]] = move;
      }

      lineStart = lineEnd;
    }

    return order;
  }

  /** The ranks of the first tiles of each move as digits of one number. */
  private getRankKeys(tileRanks: Uint8Array): Float64Array {
    const { count, tiles, tilesPerMove } = this;
    const rankKeys = new Float64Array(count);
    const length = Math.min(tilesPerMove, TILES_PER_RANK_KEY);

    for (let move = 0; move < count; ++move) {
      let rankKey = 0;

      for (let index = 0; index < length; ++index) {
        rankKey = rankKey * BLANK_FLAG + tileRanks[tiles[move * tilesPerMove + index]];
      }

      rankKeys[move] = rankKey;
    }

    return rankKeys;
  }

  private compareLastTiles(a: number, b: number, tileRanks: Uint8Array): number {
    const { tiles, tilesPerMove } = this;

    for (let index = TILES_PER_RANK_KEY; index < tilesPerMove; ++index) {
      const difference = tileRanks[tiles[a * tilesPerMove + index]] - tileRanks[tiles[b * tilesPerMove + index]];

      if (difference !== 0) {
        return difference;
      }
    }

    return 0;
  }
}

/** Packs a span so that comparing numbers compares directions, then lines, starts, and ends. */
export function encodeSpan(isHorizontal: boolean, line: number, start: number, end: number): number {
  return (isHorizontal ? 0 : VERTICAL_FLAG) | (line << LINE_SHIFT) | (start << COORDINATE_BITS) | end;
}

function getPosition(span: number): number {
  const line = (span >> LINE_SHIFT) & COORDINATE_MASK;
  const start = (span >> COORDINATE_BITS) & COORDINATE_MASK;
  return span < VERTICAL_FLAG ? start | (line << COORDINATE_BITS) : line | (start << COORDINATE_BITS) | VERTICAL_FLAG;
}
