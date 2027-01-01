import { type Board } from './Board';
import { type Cell } from './Cell';
import { getCells, getCollisions, isConsonant, isVowel, unpackResult } from './lib';
import { type Locale } from './Locale';
import { type PackedResults } from './PackedResults';
import { type ResultJson } from './ResultJson';
import { type Tile } from './Tile';

type Collision = Cell[];

interface Placement {
  cells: Cell[];
  collisions: Collision[];
}

interface Details extends Placement {
  blanksCount: number;
  consonantsCount: number;
  tiles: Tile[];
  vowelsCount: number;
  word: string;
  words: string[];
}

interface Parameters {
  id: number;
  locale: Locale;
  points: number;
}

/**
 * There can be tens of thousands of results, and most of them are never looked at,
 * so everything but the id and the points is worked out on first use.
 */
export class Result {
  public static fromJson = (json: ResultJson, board: Board, locale: Locale): Result => {
    return new Result({ id: json.id, locale, points: json.points, readPlacement: () => getPlacement(board, json) });
  };

  public static fromPacked = (results: PackedResults, board: Board, locale: Locale): Result[] => {
    return Array.from({ length: results.count }, (_, id) => {
      const readPlacement = () => getPlacement(board, unpackResult(results, id));
      return new Result({ id, locale, points: results.points[id], readPlacement });
    });
  };

  public readonly id: number;

  public readonly points: number;

  /** Remembers the details in its closure: the store holds results, and nothing in its state may change. */
  private readonly getDetails: () => Details;

  constructor(parameters: Parameters & (Placement | { readPlacement: () => Placement })) {
    let details: Details | undefined;
    this.id = parameters.id;
    this.points = parameters.points;
    this.getDetails = () => {
      details ??= getDetails(
        'readPlacement' in parameters ? parameters.readPlacement() : parameters,
        parameters.locale,
      );
      return details;
    };
  }

  public get blanksCount(): number {
    return this.getDetails().blanksCount;
  }

  public get cells(): Cell[] {
    return this.getDetails().cells;
  }

  public get collisions(): Collision[] {
    return this.getDetails().collisions;
  }

  public get consonantsCount(): number {
    return this.getDetails().consonantsCount;
  }

  public get length(): number {
    return this.cells.length;
  }

  public get pointsRatio(): number {
    return this.points / this.tilesCount;
  }

  public get tiles(): Tile[] {
    return this.getDetails().tiles;
  }

  public get tilesCount(): number {
    return this.tiles.length;
  }

  public get vowelsCount(): number {
    return this.getDetails().vowelsCount;
  }

  public get word(): string {
    return this.getDetails().word;
  }

  public get words(): string[] {
    return this.getDetails().words;
  }

  public get wordsCount(): number {
    return 1 + this.collisions.length;
  }

  public toJson(): ResultJson {
    const placed = this.cells.filter((cell) => cell.isEmpty);

    return {
      blankIndices: placed.flatMap((cell, index) => (cell.tile.isBlank ? [index] : [])),
      id: this.id,
      isHorizontal: this.isHorizontal(),
      points: this.points,
      tiles: placed.map((cell) => cell.tile.character),
      x: this.cells[0].x,
      y: this.cells[0].y,
    };
  }

  public isHorizontal(): boolean {
    return this.cells[0].y === this.cells[1].y;
  }

  public isVertical(): boolean {
    return this.cells[0].x === this.cells[1].x;
  }
}

const getPlacement = (board: Board, json: ResultJson): Placement => {
  const cells = getCells(board, json);
  return { cells, collisions: getCollisions(board, cells, json.isHorizontal) };
};

const getDetails = ({ cells, collisions }: Placement, locale: Locale): Details => {
  const tiles = getTiles(cells);

  return {
    blanksCount: getBlanks(tiles).length,
    cells,
    collisions,
    consonantsCount: tiles.filter((tile) => !tile.isBlank && isConsonant(tile.character, locale)).length,
    tiles,
    vowelsCount: tiles.filter((tile) => !tile.isBlank && isVowel(tile.character, locale)).length,
    word: getWord(cells),
    words: getWords(cells, collisions),
  };
};

const getBlanks = (tiles: Tile[]): Tile[] => tiles.filter(({ isBlank }) => isBlank);

const getTiles = (cells: Cell[]): Tile[] => cells.filter(({ isEmpty }) => isEmpty).map(({ tile }) => tile);

const getWord = (cells: Cell[]): string => cells.reduce((word, cell) => word + cell.toString(), '');

const getWords = (cells: Cell[], collisions: Collision[]): string[] => [cells, ...collisions].map(getWord);
