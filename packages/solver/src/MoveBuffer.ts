/* eslint-disable no-bitwise */
import { type PackedResults, NO_TILE, VERTICAL_FLAG } from '@scrabble-solver/types';

const INITIAL_CAPACITY = 1024;

const COORDINATE_BITS = 5;

const COORDINATE_MASK = 31;

const LINE_SHIFT = 2 * COORDINATE_BITS;

/** A local copy, because reading an imported constant for every move takes V8 several times longer. */
const VERTICAL_SPAN = VERTICAL_FLAG;

const SPAN_BITS = 16;

/** The radix sort reads keys one byte at a time. */
const KEY_BITS = 8;

/**
 * Collects moves in the order in which they are found. {@link MoveBuffer.pack} returns them in the order of results:
 * horizontal moves before vertical ones, then by line, start, and end position. Moves that are still equal are compared
 * tile by tile: the tile that is earlier on the rack goes first, and blanks go in the order of the alphabet.
 */
export class MoveBuffer {
  public count = 0;

  public points = new Float64Array(INITIAL_CAPACITY);

  /** Where each word starts and ends, see {@link encodeSpan}. */
  public spans = new Uint16Array(INITIAL_CAPACITY);

  /** Codes of the placed tiles, the same as in {@link PackedResults}. */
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

  /** `tileRanks` has the position of each tile code in the order of results. */
  public pack(characters: string[], tileRanks: Uint8Array): PackedResults {
    const { count, spans, tilesPerMove } = this;
    const order = this.getOrder(tileRanks);
    const points = new Float64Array(count);
    const positions = new Uint16Array(count);
    const tiles = new Uint8Array(count * tilesPerMove);

    for (let id = 0; id < count; ++id) {
      const move = order[id];
      points[id] = this.points[move];
      positions[id] = getPosition(spans[move]);

      for (let index = 0; index < tilesPerMove; ++index) {
        tiles[id * tilesPerMove + index] = this.tiles[move * tilesPerMove + index];
      }
    }

    return { characters, count, points, positions, tiles, tilesPerResult: tilesPerMove };
  }

  /**
   * This is a radix sort, because sorting with a comparator takes V8 over 10 times longer. It sorts by the least
   * important key first: each next sort keeps the order of moves with equal keys.
   */
  private getOrder(tileRanks: Uint8Array): Uint32Array {
    const { count, spans, tiles, tilesPerMove } = this;
    const keys = new Uint8Array(count);
    let order = new Uint32Array(count);

    for (let move = 0; move < count; ++move) {
      order[move] = move;
    }

    for (let index = tilesPerMove - 1; index >= 0; --index) {
      for (let move = 0; move < count; ++move) {
        keys[move] = tileRanks[tiles[move * tilesPerMove + index]];
      }

      order = sortByKeys(order, keys);
    }

    for (let shift = 0; shift < SPAN_BITS; shift += KEY_BITS) {
      for (let move = 0; move < count; ++move) {
        // Elements of `keys` are bytes, so only the lowest 8 bits are stored.
        keys[move] = spans[move] >> shift;
      }

      order = sortByKeys(order, keys);
    }

    return order;
  }
}

/** Packs a span into a number. Sorting these numbers sorts by direction, then line, start, and end. */
export function encodeSpan(isHorizontal: boolean, line: number, start: number, end: number): number {
  return (isHorizontal ? 0 : VERTICAL_SPAN) | (line << LINE_SHIFT) | (start << COORDINATE_BITS) | end;
}

function getPosition(span: number): number {
  const line = (span >> LINE_SHIFT) & COORDINATE_MASK;
  const start = (span >> COORDINATE_BITS) & COORDINATE_MASK;
  return span < VERTICAL_SPAN ? start | (line << COORDINATE_BITS) : line | (start << COORDINATE_BITS) | VERTICAL_SPAN;
}

/** A counting sort, which keeps the order of moves with equal keys. */
function sortByKeys(moves: Uint32Array<ArrayBuffer>, keys: Uint8Array): Uint32Array<ArrayBuffer> {
  const { length } = moves;
  const sorted = new Uint32Array(length);
  const starts = new Uint32Array((1 << KEY_BITS) + 1);

  // A `for...of` loop over a typed array takes several times longer.
  for (let index = 0; index < length; ++index) {
    ++starts[keys[index] + 1];
  }

  for (let key = 1; key < starts.length; ++key) {
    starts[key] += starts[key - 1];
  }

  for (let index = 0; index < length; ++index) {
    const move = moves[index];
    sorted[starts[keys[move]]++] = move;
  }

  return sorted;
}
