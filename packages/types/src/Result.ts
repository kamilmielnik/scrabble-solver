import { type Board } from './Board';
import { type Cell } from './Cell';
import { countCollisions, getCells, getCollisions, getWord, hasCell, isConsonant, isVowel, unpackResult } from './lib';
import { type Locale } from './Locale';
import { type PackedResults } from './PackedResults';
import { type ResultJson } from './ResultJson';
import { type Tile } from './Tile';

type Collision = Cell[];

interface Placement {
  cells: Cell[];
  collisions: Collision[];
}

/** These take long to work out, so only the results that the user looks at should need them. */
interface Details extends Placement {
  tiles: Tile[];
  words: string[];
}

/**
 * Reads any of the results by its id, so that all of them can share one source. Only `readPlacement` creates cells.
 * The other functions are quick enough to call for tens of thousands of results, for example to sort them.
 */
interface Source {
  countCollisions: (id: number) => number;
  hasCell: (id: number, x: number, y: number) => boolean;
  readJson: (id: number) => Pick<ResultJson, 'blankIndices' | 'isHorizontal' | 'tiles' | 'x' | 'y'>;
  readPlacement: (id: number) => Placement;
  readWord: (id: number) => string;
}

interface Parameters {
  id: number;
  locale: Locale;
  points: number;
}

/**
 * There can be tens of thousands of results, and the user never looks at most of them,
 * so everything except the id and the points is worked out only when it is read.
 */
export class Result {
  public static fromJson = (json: ResultJson, board: Board, locale: Locale): Result => {
    return new Result({ id: json.id, locale, points: json.points, source: createSource(board, () => json) });
  };

  public static fromPacked = (results: PackedResults, board: Board, locale: Locale): Result[] => {
    const source = createSource(board, (id) => unpackResult(results, id));
    return Array.from({ length: results.count }, (_, id) => {
      return new Result({ id, locale, points: results.points[id], source });
    });
  };

  public readonly id: number;

  public readonly points: number;

  /**
   * Remembers the details in a closure and not in a field, because results are in the store, whose state must not
   * change.
   */
  private readonly getDetails: () => Details;

  private readonly locale: Locale;

  private readonly source: Source;

  constructor(parameters: Parameters & (Placement | { source: Source })) {
    const { id } = parameters;
    const source = 'source' in parameters ? parameters.source : createPlacementSource(parameters);
    let details: Details | undefined;
    this.id = id;
    this.points = parameters.points;
    this.locale = parameters.locale;
    this.source = source;
    this.getDetails = () => {
      details ??= getDetails(source.readPlacement(id));
      return details;
    };
  }

  public get blanksCount(): number {
    return this.source.readJson(this.id).blankIndices.length;
  }

  public get cells(): Cell[] {
    return this.getDetails().cells;
  }

  public get collisions(): Collision[] {
    return this.getDetails().collisions;
  }

  public get consonantsCount(): number {
    return this.countLetters(isConsonant);
  }

  public get length(): number {
    return this.cells.length;
  }

  public get pointsRatio(): number {
    return this.points / this.tilesCount;
  }

  public get position(): Pick<ResultJson, 'isHorizontal' | 'x' | 'y'> {
    const { isHorizontal, x, y } = this.source.readJson(this.id);
    return { isHorizontal, x, y };
  }

  public get tiles(): Tile[] {
    return this.getDetails().tiles;
  }

  public get tilesCount(): number {
    return this.source.readJson(this.id).tiles.length;
  }

  public get vowelsCount(): number {
    return this.countLetters(isVowel);
  }

  public get word(): string {
    return this.source.readWord(this.id);
  }

  public get words(): string[] {
    return this.getDetails().words;
  }

  public get wordsCount(): number {
    return 1 + this.source.countCollisions(this.id);
  }

  public hasCell(x: number, y: number): boolean {
    return this.source.hasCell(this.id, x, y);
  }

  public toJson(): ResultJson {
    const { blankIndices, isHorizontal, tiles, x, y } = this.source.readJson(this.id);
    return { blankIndices: [...blankIndices], id: this.id, isHorizontal, points: this.points, tiles: [...tiles], x, y };
  }

  public isHorizontal(): boolean {
    return this.source.readJson(this.id).isHorizontal;
  }

  public isVertical(): boolean {
    return !this.isHorizontal();
  }

  /** Blanks are neither consonants nor vowels. */
  private countLetters(isCounted: (character: string, locale: Locale) => boolean): number {
    const { blankIndices, tiles } = this.source.readJson(this.id);
    return tiles.filter((character, index) => isCounted(character, this.locale) && !blankIndices.includes(index))
      .length;
  }
}

const createSource = (board: Board, readJson: (id: number) => ResultJson): Source => ({
  countCollisions: (id) => countCollisions(board, readJson(id)),
  hasCell: (id, x, y) => hasCell(board, readJson(id), x, y),
  readJson,
  readPlacement: (id) => getPlacement(board, readJson(id)),
  readWord: (id) => getWord(board, readJson(id)),
});

const createPlacementSource = ({ cells, collisions }: Placement): Source => ({
  countCollisions: () => collisions.length,
  hasCell: (_id, x, y) => cells.some((cell) => cell.x === x && cell.y === y),
  readJson: () => {
    const tiles = getTiles(cells);

    return {
      blankIndices: tiles.flatMap((tile, index) => (tile.isBlank ? [index] : [])),
      isHorizontal: cells.length < 2 || cells[0].y === cells[1].y,
      tiles: tiles.map(({ character }) => character),
      x: cells[0].x,
      y: cells[0].y,
    };
  },
  readPlacement: () => ({ cells, collisions }),
  readWord: () => joinCells(cells),
});

const getPlacement = (board: Board, json: ResultJson): Placement => {
  const cells = getCells(board, json);
  return { cells, collisions: getCollisions(board, cells, json.isHorizontal) };
};

const getDetails = ({ cells, collisions }: Placement): Details => ({
  cells,
  collisions,
  tiles: getTiles(cells),
  words: [cells, ...collisions].map(joinCells),
});

const getTiles = (cells: Cell[]): Tile[] => cells.filter(({ isEmpty }) => isEmpty).map(({ tile }) => tile);

const joinCells = (cells: Cell[]): string => cells.reduce((word, cell) => word + cell.toString(), '');
