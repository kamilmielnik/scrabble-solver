/* eslint-disable max-lines */
import { Gaddag } from '@kamilmielnik/gaddag';

import { MoveBuffer } from './MoveBuffer';
import { DIGRAPH_TRAVERSAL_WASM, TRAVERSAL_WASM } from './traversalWasm';

const PAGE_BYTES = 65_536;

const CELLS = 1024;

const LETTERS = 64;

/** Room for the alphabet, and for characters that are only on the board. */
export const MAX_WASM_TILES = 127;

type Address =
  | 'ANCHORS'
  | 'CELL_LETTERS'
  | 'CELL_MASKS'
  | 'CELL_SCORES'
  | 'CELL_TILES'
  | 'CROSS_SCORES'
  | 'DICTIONARY'
  | 'DIGRAPH_SPELLINGS'
  | 'GLOBAL_CELLS'
  | 'HAS_CROSS'
  | 'LED_TILES_STARTS'
  | 'LED_TILES'
  | 'LETTER_MULTIPLIERS'
  | 'MOVE_POINTS'
  | 'MOVE_SPANS'
  | 'MOVE_TILES'
  | 'ONLY_LETTERS'
  | 'RACK_COUNTS'
  | 'REQUIRED_POINTS'
  | 'RIGHT_CELL_LETTERS'
  | 'STARTS_DIGRAPH'
  | 'TILE_CODES'
  | 'TILE_LETTERS'
  | 'TILE_POINTS'
  | 'WORD_MULTIPLIERS';

type Size = 'DIGRAPH_SPELLINGS_SIZE' | 'MAX_TILE_LETTERS' | 'MOVES_CAPACITY';

/** The exports of `wasm/traversal.ts`. */
interface TraversalExports extends Record<Address | Size, WebAssembly.Global> {
  memory: WebAssembly.Memory;
  runPass: (isVertical: boolean, lineLength: number, linesCount: number, isBoardEmpty: boolean) => void;
  setDictionary: (arcLabels: number, arcTargets: number, rootRef: number) => void;
  // eslint-disable-next-line max-params
  start: (
    blanksCount: number,
    rackLettersLo: number,
    rackLettersHi: number,
    rackTotal: number,
    rackSize: number,
    blankScore: number,
    bingoScore: number,
    bingoMultiplier: number,
    tilesPerMove: number,
  ) => void;
}

interface DirectionTables {
  left: Uint8Array;
  right: Uint8Array;
}

export interface WasmTables {
  anchors: Uint8Array;
  /** Two numbers for each cell: letters 0..31 and 32..63 as bits. */
  cellLetters: Int32Array;
  /** Like cellLetters, but tiles. */
  cellMasks: Int32Array;
  cellScores: Int32Array;
  cellTiles: Uint8Array;
  crossScores: Int32Array;
  digraphSpellings: Uint8Array;
  globalCells: Int32Array;
  hasCross: Uint8Array;
  ledTiles: DirectionTables;
  ledTilesStarts: DirectionTables;
  letterMultipliers: Int32Array;
  onlyLetters: Int32Array;
  rackCounts: Int32Array;
  requiredPoints: Int32Array;
  rightCellLetters: Int32Array;
  startsDigraph: Uint8Array;
  tileCodes: Uint8Array;
  /** Arrays of each tile. */
  tileLetters: { left: Uint8Array[]; right: Uint8Array[] };
  tilePoints: Int32Array;
  wordMultipliers: Int32Array;
}

interface Rack {
  bingoMultiplier: number;
  bingoScore: number;
  blankScore: number;
  blanksCount: number;
  lettersHi: number;
  lettersLo: number;
  size: number;
  total: number;
}

interface Pass {
  isBoardEmpty: boolean;
  isHorizontal: boolean;
  lineLength: number;
  linesCount: number;
}

/**
 * The traversal of {@link MoveGenerator} compiled to WebAssembly, together with a dictionary in its memory.
 * The caller fills {@link WasmTraversal.tables}, which `wasm/traversal.ts` describes.
 */
export class WasmTraversal {
  /** Reads the dictionary from the memory of this traversal, so there is only one copy of it. */
  public readonly gaddag: Gaddag;

  public readonly tables: WasmTables;

  private readonly traversal: TraversalExports;

  /** Shares the memory with the other one. Undefined until a solve with digraphs needs it. */
  private digraphTraversal: TraversalExports | undefined;

  private currentTraversal: TraversalExports;

  private moves = new MoveBuffer(0);

  private readonly movePoints: Float64Array;

  private readonly moveSpans: Uint16Array;

  private readonly moveTiles: Uint8Array;

  constructor(serializedGaddag: Uint8Array) {
    this.traversal = this.instantiate(TRAVERSAL_WASM);
    this.currentTraversal = this.traversal;

    // Growing replaces the buffer, so every view of it has to come later.
    const { memory } = this.traversal;
    const dictionary = this.addressOf('DICTIONARY');
    const missingBytes = dictionary + serializedGaddag.length - memory.buffer.byteLength;
    memory.grow(Math.max(0, Math.ceil(missingBytes / PAGE_BYTES)));

    const bytes = new Uint8Array(memory.buffer, dictionary, serializedGaddag.length);
    bytes.set(serializedGaddag);
    this.gaddag = Gaddag.deserialize(bytes);
    this.setDictionary(this.traversal);

    this.tables = this.createTables();
    const capacity = this.addressOf('MOVES_CAPACITY');
    this.movePoints = new Float64Array(memory.buffer, this.addressOf('MOVE_POINTS'), capacity);
    this.moveSpans = new Uint16Array(memory.buffer, this.addressOf('MOVE_SPANS'), capacity);
    this.moveTiles = new Uint8Array(
      memory.buffer,
      this.addressOf('MOVE_TILES'),
      dictionary - this.addressOf('MOVE_TILES'),
    );
  }

  public start(rack: Rack, moves: MoveBuffer, hasDigraphs: boolean): void {
    this.moves = moves;
    this.currentTraversal = hasDigraphs ? this.getDigraphTraversal() : this.traversal;
    this.currentTraversal.start(
      rack.blanksCount,
      rack.lettersLo,
      rack.lettersHi,
      rack.total,
      rack.size,
      rack.blankScore,
      rack.bingoScore,
      rack.bingoMultiplier,
      moves.tilesPerMove,
    );
  }

  public runPass({ isBoardEmpty, isHorizontal, lineLength, linesCount }: Pass): void {
    this.currentTraversal.runPass(!isHorizontal, lineLength, linesCount, isBoardEmpty);
  }

  private getDigraphTraversal(): TraversalExports {
    if (!this.digraphTraversal) {
      this.digraphTraversal = this.instantiate(DIGRAPH_TRAVERSAL_WASM, this.traversal.memory);
      this.setDictionary(this.digraphTraversal);
    }

    return this.digraphTraversal;
  }

  private instantiate(base64: string, memory?: WebAssembly.Memory): TraversalExports {
    const wasm = Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
    const traversal = { flush: (count: number) => this.flush(count) };
    const imports: WebAssembly.Imports = memory ? { env: { memory }, traversal } : { traversal };
    return new WebAssembly.Instance(new WebAssembly.Module(wasm), imports).exports as unknown as TraversalExports;
  }

  private setDictionary(traversal: TraversalExports): void {
    const { arcLabels, arcTargets, rootRef } = this.gaddag;
    traversal.setDictionary(arcLabels.byteOffset, arcTargets.byteOffset, rootRef);
  }

  private createTables(): WasmTables {
    const { buffer } = this.traversal.memory;

    return {
      anchors: new Uint8Array(buffer, this.addressOf('ANCHORS'), CELLS),
      cellLetters: new Int32Array(buffer, this.addressOf('CELL_LETTERS'), 2 * CELLS),
      cellMasks: new Int32Array(buffer, this.addressOf('CELL_MASKS'), 2 * CELLS),
      cellScores: new Int32Array(buffer, this.addressOf('CELL_SCORES'), CELLS),
      cellTiles: new Uint8Array(buffer, this.addressOf('CELL_TILES'), CELLS),
      crossScores: new Int32Array(buffer, this.addressOf('CROSS_SCORES'), CELLS),
      digraphSpellings: new Uint8Array(
        buffer,
        this.addressOf('DIGRAPH_SPELLINGS'),
        this.addressOf('DIGRAPH_SPELLINGS_SIZE'),
      ),
      globalCells: new Int32Array(buffer, this.addressOf('GLOBAL_CELLS'), CELLS),
      hasCross: new Uint8Array(buffer, this.addressOf('HAS_CROSS'), CELLS),
      ledTiles: this.createDirectionTables('LED_TILES', LETTERS),
      ledTilesStarts: this.createDirectionTables('LED_TILES_STARTS', LETTERS + 1),
      letterMultipliers: new Int32Array(buffer, this.addressOf('LETTER_MULTIPLIERS'), CELLS),
      onlyLetters: new Int32Array(buffer, this.addressOf('ONLY_LETTERS'), 2 * LETTERS),
      rackCounts: new Int32Array(buffer, this.addressOf('RACK_COUNTS'), LETTERS),
      requiredPoints: new Int32Array(buffer, this.addressOf('REQUIRED_POINTS'), CELLS),
      rightCellLetters: new Int32Array(buffer, this.addressOf('RIGHT_CELL_LETTERS'), 2 * CELLS),
      startsDigraph: new Uint8Array(buffer, this.addressOf('STARTS_DIGRAPH'), MAX_WASM_TILES + 1),
      tileCodes: new Uint8Array(buffer, this.addressOf('TILE_CODES'), LETTERS),
      tileLetters: this.createTileLetters(),
      tilePoints: new Int32Array(buffer, this.addressOf('TILE_POINTS'), LETTERS),
      wordMultipliers: new Int32Array(buffer, this.addressOf('WORD_MULTIPLIERS'), CELLS),
    };
  }

  private createTileLetters(): WasmTables['tileLetters'] {
    const length = this.addressOf('MAX_TILE_LETTERS');
    const tables = this.createDirectionTables('TILE_LETTERS', (MAX_WASM_TILES + 1) * length);
    const split = (table: Uint8Array) =>
      Array.from({ length: MAX_WASM_TILES }, (_, tile) => table.subarray(tile * length, (tile + 1) * length));
    return { left: split(tables.left), right: split(tables.right) };
  }

  private createDirectionTables(name: Address, length: number): DirectionTables {
    const { buffer } = this.traversal.memory;
    const address = this.addressOf(name);
    return { left: new Uint8Array(buffer, address, length), right: new Uint8Array(buffer, address + length, length) };
  }

  private addressOf(name: Address | Size): number {
    return this.traversal[name].value as number;
  }

  /** WebAssembly has room for a fixed number of moves, and calls this whenever it runs out of it. */
  private flush(count: number): void {
    const { moves } = this;
    moves.reserve(count);
    moves.points.set(this.movePoints.subarray(0, count), moves.count);
    moves.spans.set(this.moveSpans.subarray(0, count), moves.count);
    moves.tiles.set(this.moveTiles.subarray(0, count * moves.tilesPerMove), moves.count * moves.tilesPerMove);
    moves.count += count;
  }
}
