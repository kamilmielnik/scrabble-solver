import { Gaddag } from '@kamilmielnik/gaddag';

import { MoveBuffer } from './MoveBuffer';
import { TRAVERSAL_WASM } from './traversalWasm';

const PAGE_BYTES = 65_536;

const CELLS = 1024;

const LETTERS = 64;

type Address =
  | 'ANCHORS'
  | 'CELL_LETTERS'
  | 'CELL_SCORES'
  | 'CELL_TILES'
  | 'CROSS_SCORES'
  | 'DICTIONARY'
  | 'GLOBAL_CELLS'
  | 'HAS_CROSS'
  | 'LETTER_MULTIPLIERS'
  | 'LETTER_POINTS'
  | 'LETTER_TILES'
  | 'MOVE_POINTS'
  | 'MOVE_SPANS'
  | 'MOVE_TILES'
  | 'RACK_COUNTS'
  | 'REQUIRED_POINTS'
  | 'WORD_MULTIPLIERS';

/** The exports of `wasm/traversal.ts`. */
interface TraversalExports extends Record<Address | 'MOVES_CAPACITY', WebAssembly.Global> {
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

interface Tables {
  anchors: Uint8Array;
  /** Two numbers for each cell: letters 0..31 and 32..63 as bits. */
  cellLetters: Int32Array;
  cellScores: Int32Array;
  cellTiles: Uint8Array;
  crossScores: Int32Array;
  globalCells: Int32Array;
  hasCross: Uint8Array;
  letterMultipliers: Int32Array;
  letterPoints: Int32Array;
  letterTiles: Uint8Array;
  rackCounts: Int32Array;
  requiredPoints: Int32Array;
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

  public readonly tables: Tables;

  private readonly traversal: TraversalExports;

  private moves = new MoveBuffer(0);

  private readonly movePoints: Float64Array;

  private readonly moveSpans: Uint16Array;

  private readonly moveTiles: Uint8Array;

  constructor(serializedGaddag: Uint8Array) {
    const wasm = Uint8Array.from(atob(TRAVERSAL_WASM), (character) => character.charCodeAt(0));
    const imports = { traversal: { flush: (count: number) => this.flush(count) } };
    const instance = new WebAssembly.Instance(new WebAssembly.Module(wasm), imports);
    this.traversal = instance.exports as unknown as TraversalExports;

    // Growing replaces the buffer, so every view of it has to come later.
    const { memory } = this.traversal;
    const dictionary = this.addressOf('DICTIONARY');
    const missingBytes = dictionary + serializedGaddag.length - memory.buffer.byteLength;
    memory.grow(Math.max(0, Math.ceil(missingBytes / PAGE_BYTES)));

    const bytes = new Uint8Array(memory.buffer, dictionary, serializedGaddag.length);
    bytes.set(serializedGaddag);
    this.gaddag = Gaddag.deserialize(bytes);
    const { arcLabels, arcTargets, rootRef } = this.gaddag;
    this.traversal.setDictionary(arcLabels.byteOffset, arcTargets.byteOffset, rootRef);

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

  public start(rack: Rack, moves: MoveBuffer): void {
    this.moves = moves;
    this.traversal.start(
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
    this.traversal.runPass(!isHorizontal, lineLength, linesCount, isBoardEmpty);
  }

  private createTables(): Tables {
    const { buffer } = this.traversal.memory;

    return {
      anchors: new Uint8Array(buffer, this.addressOf('ANCHORS'), CELLS),
      cellLetters: new Int32Array(buffer, this.addressOf('CELL_LETTERS'), 2 * CELLS),
      cellScores: new Int32Array(buffer, this.addressOf('CELL_SCORES'), CELLS),
      cellTiles: new Uint8Array(buffer, this.addressOf('CELL_TILES'), CELLS),
      crossScores: new Int32Array(buffer, this.addressOf('CROSS_SCORES'), CELLS),
      globalCells: new Int32Array(buffer, this.addressOf('GLOBAL_CELLS'), CELLS),
      hasCross: new Uint8Array(buffer, this.addressOf('HAS_CROSS'), CELLS),
      letterMultipliers: new Int32Array(buffer, this.addressOf('LETTER_MULTIPLIERS'), CELLS),
      letterPoints: new Int32Array(buffer, this.addressOf('LETTER_POINTS'), LETTERS),
      letterTiles: new Uint8Array(buffer, this.addressOf('LETTER_TILES'), LETTERS),
      rackCounts: new Int32Array(buffer, this.addressOf('RACK_COUNTS'), LETTERS),
      requiredPoints: new Int32Array(buffer, this.addressOf('REQUIRED_POINTS'), CELLS),
      wordMultipliers: new Int32Array(buffer, this.addressOf('WORD_MULTIPLIERS'), CELLS),
    };
  }

  private addressOf(name: Address | 'MOVES_CAPACITY'): number {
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
