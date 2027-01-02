/* eslint-disable no-bitwise */
import { BLANK_FLAG, unpackResults } from '@scrabble-solver/types';

import { encodeSpan, MoveBuffer } from './MoveBuffer';

const CHARACTERS = ['a', 'b', 'c'];

interface Move {
  end: number;
  isHorizontal?: boolean;
  line?: number;
  points?: number;
  start: number;
  tiles: number[];
}

describe('MoveBuffer', () => {
  it('packs nothing', () => {
    expect(unpackResults(pack([], 2))).toEqual([]);
  });

  it('turns lines and starts into coordinates of both directions', () => {
    const results = pack([
      { end: 31, line: 30, points: 1.5, start: 29, tiles: [0, 1] },
      { end: 31, isHorizontal: false, line: 30, points: 2, start: 29, tiles: [2 | BLANK_FLAG] },
    ]);

    expect(unpackResults(results)).toEqual([
      { blankIndices: [], id: 0, isHorizontal: true, points: 1.5, tiles: ['a', 'b'], x: 29, y: 30 },
      { blankIndices: [0], id: 1, isHorizontal: false, points: 2, tiles: ['c'], x: 30, y: 29 },
    ]);
  });

  it('orders the moves of a line by start and then by end', () => {
    const results = pack([
      { end: 4, start: 2, tiles: [0] },
      { end: 2, start: 1, tiles: [1] },
      { end: 3, start: 2, tiles: [2] },
      { end: 2, line: 1, start: 0, tiles: [0] },
    ]);

    expect(readWords(results)).toEqual(['b', 'c', 'a', 'a']);
  });

  it('orders moves with the same span by the ranks of their tiles, first tile first', () => {
    const results = pack(
      [
        [0, 1],
        [1, 0],
        [2, 2],
        [2, 0],
      ].map((tiles) => ({ end: 1, start: 0, tiles })),
      2,
      [2, 1, 0],
    );

    expect(readWords(results)).toEqual(['cc', 'ca', 'ba', 'ab']);
  });

  it('orders moves by direction and then by line, in whatever order they were found', () => {
    const results = pack([
      { end: 0, isHorizontal: false, line: 0, start: 0, tiles: [0] },
      { end: 0, line: 31, start: 0, tiles: [1] },
      { end: 0, isHorizontal: false, line: 31, start: 0, tiles: [2] },
      { end: 0, line: 0, start: 0, tiles: [2] },
      { end: 0, line: 8, start: 0, tiles: [0] },
    ]);

    expect(readWords(results)).toEqual(['c', 'a', 'b', 'a', 'c']);
  });

  it('orders moves that differ only in the last of many tiles', () => {
    const first = Array<number>(8).fill(0);
    const moves = [
      [...first, 2],
      [...first, 0],
      [...first, 1],
    ].map((tiles) => ({ end: 8, start: 0, tiles }));

    expect(readWords(pack(moves, 9)).map((word) => word[8])).toEqual(['a', 'b', 'c']);
  });

  it('keeps every move when it grows', () => {
    const moves = Array.from({ length: 5000 }, (_, index) => ({ end: 1, points: index, start: 0, tiles: [index % 3] }));
    const results = pack(moves);

    expect(results.count).toBe(5000);
    expect(Array.from(results.points).sort((a, b) => a - b)).toEqual(moves.map(({ points }) => points));
    expect(unpackResults(results).every(({ points, tiles }) => tiles.join() === CHARACTERS[points % 3])).toBe(true);
  });
});

function pack(moves: Move[], tilesPerMove = 2, ranks = [0, 1, 2]) {
  const buffer = new MoveBuffer(tilesPerMove);

  for (const { end, isHorizontal = true, line = 0, points = 0, start, tiles } of moves) {
    buffer.reserve(1);
    buffer.points[buffer.count] = points;
    buffer.spans[buffer.count] = encodeSpan(isHorizontal, line, start, end);
    buffer.tiles.set(tiles, buffer.count * tilesPerMove);
    ++buffer.count;
  }

  const tileRanks = new Uint8Array(256);
  tileRanks.set(ranks);
  return buffer.pack(CHARACTERS, tileRanks);
}

function readWords(results: ReturnType<typeof pack>): string[] {
  return unpackResults(results).map(({ tiles }) => tiles.join(''));
}
