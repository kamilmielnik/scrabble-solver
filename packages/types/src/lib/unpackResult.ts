/* eslint-disable no-bitwise */
import { type PackedResults, BLANK_FLAG, NO_TILE, VERTICAL_FLAG } from '../PackedResults';
import { type ResultJson } from '../ResultJson';

const COORDINATE_MASK = 31;

export function unpackResult(results: PackedResults, id: number): ResultJson {
  const { characters, tilesPerResult } = results;
  const position = results.positions[id];
  const blankIndices: number[] = [];
  const tiles: string[] = [];
  const firstTile = id * tilesPerResult;

  for (let index = 0; index < tilesPerResult; ++index) {
    const code = results.tiles[firstTile + index];

    if (code === NO_TILE) {
      break;
    }

    if (code >= BLANK_FLAG) {
      blankIndices.push(index);
    }

    tiles.push(characters[code % BLANK_FLAG]);
  }

  return {
    blankIndices,
    id,
    isHorizontal: position < VERTICAL_FLAG,
    points: results.points[id],
    tiles,
    x: position & COORDINATE_MASK,
    y: (position >> 5) & COORDINATE_MASK,
  };
}
