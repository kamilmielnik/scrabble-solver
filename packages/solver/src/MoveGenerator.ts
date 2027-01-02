/* eslint-disable max-depth, max-lines, max-statements, no-bitwise */
import { BitmapGaddag, LAST_ARC_FLAG, LETTER_MASK, SEPARATOR } from '@kamilmielnik/gaddag';
import { BONUS_CHARACTER, BONUS_WORD } from '@scrabble-solver/constants';
import {
  type Board,
  type Config,
  type PackedResults,
  type Tile,
  BLANK_FLAG,
  isMultiplierBingo,
  isScoreBingo,
  NO_TILE,
} from '@scrabble-solver/types';

import { getDigraphSpellings } from './getDigraphSpellings';
import { type Dictionary, getWasmTraversal } from './loadGaddag';
import { encodeSpan, MoveBuffer } from './MoveBuffer';
import { type WasmTables, type WasmTraversal, MAX_WASM_TILES } from './WasmTraversal';

/** Local copies, because solving takes V8 about twice as long when it reads imported constants for every arc. */
const LAST_ARC = LAST_ARC_FLAG;
const LETTER = LETTER_MASK;
const SEPARATOR_LETTER = SEPARATOR;

const MAX_ALPHABET_SIZE = 64;

// `encodeSpan` has 5 bits for each coordinate.
const MAX_BOARD_DIMENSION = 32;

const NO_LABELS = new Uint8Array(0);

const NO_LETTERS = new Int32Array(0);

/** Stands for characters that are in no word. Letters of the dictionary are all lower. */
const UNPLAYABLE_LETTER = 64;

interface DigraphWindow {
  candidateIndex: number;
  characters: string[];
}

/**
 * Anchor-based move generation over a GADDAG (Gordon, 1994).
 *
 * For every anchor (an empty cell adjacent to a tile, or the board center when
 * the board is empty) the generator extends leftwards from the anchor through
 * the reversed-prefix part of the GADDAG, crosses the separator, and extends
 * rightwards — validating perpendicular words with precomputed cross-check
 * masks. Both directions run the same code path: the vertical pass remaps
 * (line, position) to transposed coordinates. Each placement is scored and
 * emitted into a {@link MoveBuffer} — placed tiles plus placement — from which
 * {@link Result.fromPacked} rebuilds the full cells and collisions against the
 * board.
 *
 * With a dictionary from {@link loadGaddag}, WebAssembly replaces {@link MoveGenerator.generateLeft} and everything
 * that it calls. That code is in `wasm/traversal.ts`, so change both files together.
 */
export class MoveGenerator {
  private readonly gaddag: Dictionary;
  /** Arcs of the dictionary. Empty with WebAssembly, which reads the dictionary from its own memory. */
  private readonly arcLabels: Uint8Array;
  private readonly arcTargets: Int32Array;
  private readonly config: Config;

  private readonly width: number;
  private readonly height: number;
  private readonly cellsCount: number;

  // Config alphabet (tile characters, including digraphs).
  private readonly alphaSize: number;
  private readonly alphaChars: string[];
  private readonly alphaLetters: Int32Array[];
  private readonly alphaPlayable: Uint8Array;
  private readonly alphaPoints: Int32Array;

  /**
   * CSR mapping from a GADDAG letter to the alphabet entries whose leading letter (in traversal order) is that letter.
   * Moving leftwards reads a tile's characters reversed, so a digraph leads with its last letter.
   * alphaTail* hold the remaining letters to consume, in traversal order.
   */
  private readonly leftAlphaStart: Int32Array;
  private readonly leftAlphaList: Int32Array;
  private readonly rightAlphaStart: Int32Array;
  private readonly rightAlphaList: Int32Array;
  private readonly alphaTailLeft: Int32Array[];
  private readonly alphaTailRight: Int32Array[];

  // Rack. A count of -2 means that two blanks are used as this tile.
  private readonly rackCounts: Int32Array;
  /** Whether each tile was on the rack before the solve. */
  private readonly isOnRack: Uint8Array;
  private blanksLeft = 0;
  private rackTotal = 0;
  /**
   * Masks of the letters that are left on the rack: 0 to 31, and 32 to 63. Shifts only use the lowest 5 bits of a
   * number, so `1 << letter` is the right bit in both. A letter that several tiles have, or that is a part of a longer
   * tile, stays here even when the rack runs out of it.
   */
  private rackLettersLo = 0;
  private rackLettersHi = 0;
  /** The letter of each tile, if the tile has only one and no other tile has it. Otherwise 0. */
  private readonly alphaOnlyLetter: Uint8Array;

  // Bonuses indexed by global cell index (y * width + x). Types: 0 none, 1 character, 2 word.
  private readonly bonusType: Uint8Array;
  private readonly bonusMult: Int32Array;
  private readonly bonusReq: Int32Array;

  // Board indexed by global cell index.
  private readonly boardFilled: Uint8Array;
  private readonly boardChar: string[];
  private readonly boardIsBlank: Uint8Array;
  private readonly boardScore: Int32Array;
  private readonly boardLetters: Int32Array[];
  private readonly anchor: Uint8Array;
  private boardIsEmpty = true;

  // Current pass (direction) data, indexed by line * lineLength + position.
  private isHorizontal = true;
  private lineLength = 0;
  private linesCount = 0;
  private readonly passFilled: Uint8Array;
  private readonly passLetters: Int32Array[];
  private readonly passScore: Int32Array;
  private readonly passGlobal: Int32Array;
  private readonly passAnchor: Uint8Array;
  private readonly maskLo: Int32Array;
  private readonly maskHi: Int32Array;
  /**
   * For each empty cell, masks of the letters that can be played there without spoiling the perpendicular word. A tile
   * of several letters counts as the one that the traversal reads first. Most arcs can be skipped with these masks and
   * those of the rack, without checking any tiles.
   */
  private readonly leftLettersLo: Int32Array;
  private readonly leftLettersHi: Int32Array;
  private readonly rightLettersLo: Int32Array;
  private readonly rightLettersHi: Int32Array;
  private readonly crossBase: Int32Array;
  private readonly hasCross: Uint8Array;

  // Current line/anchor state.
  private line = 0;
  private lineBase = 0;
  private anchorPos = 0;
  private limit = 0;
  private anchorRightOpen = false;
  private leftMost = 0;

  // Placement stack (indexed by position within the current line).
  private readonly placedAt: Int32Array;
  private placedCount = 0;

  // The recorded word. `wordCodes` are codes of its placed tiles. Tiles that were never on the rack are blanks.
  private readonly wordCodes: Uint8Array;
  private wordLength = 0;
  private wordSpan = 0;

  // Placed tiles of the recorded word that can come from the rack, but can be blanks as well: their indices in
  // `wordCodes`, and how the score of the move changes when each of them is a blank.
  private readonly choiceAlphas: Uint8Array;
  private readonly choiceIndices: Uint8Array;
  private readonly choiceDifferences: Float64Array;
  private readonly choiceCrossDifferences: Float64Array;
  private choicesCount = 0;

  private readonly hasDigraphs: boolean;
  private readonly spanCharacters: string[] = [];
  private readonly blankScore: number;
  private readonly blanksCount: number;
  private readonly rackSize: number;

  // Single-tile placements are the only ones both passes can emit; multi-tile
  // placements determine their line, span, and anchor uniquely.
  private readonly seenSingleTiles = new Set<number>();
  private readonly moves: MoveBuffer;
  private readonly tileRanks: Uint8Array;
  private readonly wasmTraversal: WasmTraversal | undefined;
  /** Whether every tile is a single letter that no other tile has. WebAssembly is faster then. */
  private readonly hasOnlySingleLetters: boolean;
  /** The alphabet, and then characters that are only on the board. WebAssembly needs them with digraphs. */
  private readonly wasmCharacters: string[];
  private readonly digraphSpellings: number[][];

  constructor(gaddag: Dictionary, config: Config, board: Board, tiles: Tile[]) {
    this.gaddag = gaddag;
    this.config = config;
    this.width = board.columnsCount;
    this.height = board.rowsCount;
    this.cellsCount = this.width * this.height;
    this.blankScore = config.blankScore;
    this.rackSize = config.rackSize;
    this.hasDigraphs = config.digraphs.length > 0;

    const alphabet = config.alphabet;

    if (alphabet.length > MAX_ALPHABET_SIZE) {
      throw new Error(`Alphabets larger than ${MAX_ALPHABET_SIZE} tiles are not supported`);
    }

    if (this.width > MAX_BOARD_DIMENSION || this.height > MAX_BOARD_DIMENSION) {
      throw new Error(`Boards larger than ${MAX_BOARD_DIMENSION}x${MAX_BOARD_DIMENSION} are not supported`);
    }

    this.alphaSize = alphabet.length;
    this.alphaChars = alphabet;
    this.alphaLetters = alphabet.map((character) => this.getLetters(character));
    this.alphaPlayable = Uint8Array.from(this.alphaLetters, (letters) => (areLettersPlayable(letters) ? 1 : 0));
    this.alphaPoints = new Int32Array(this.alphaSize);

    for (let index = 0; index < this.alphaSize; ++index) {
      this.alphaPoints[index] = config.pointsMap[alphabet[index]] || 0;
    }

    const lettersCount = MAX_ALPHABET_SIZE;
    this.leftAlphaStart = new Int32Array(lettersCount + 1);
    this.rightAlphaStart = new Int32Array(lettersCount + 1);
    this.leftAlphaList = new Int32Array(this.alphaSize);
    this.rightAlphaList = new Int32Array(this.alphaSize);
    this.alphaTailLeft = this.alphaLetters.map((letters) => letters.slice(0, -1).reverse());
    this.alphaTailRight = this.alphaLetters.map((letters) => letters.slice(1));

    for (let pass = 0; pass < 2; ++pass) {
      for (let index = 0; index < this.alphaSize; ++index) {
        const letters = this.alphaLetters[index];

        if (!areLettersPlayable(letters)) {
          continue;
        }

        const leftLead = letters[letters.length - 1];
        const rightLead = letters[0];

        if (pass === 0) {
          ++this.leftAlphaStart[leftLead + 1];
          ++this.rightAlphaStart[rightLead + 1];
        } else {
          this.leftAlphaList[this.leftAlphaStart[leftLead]++] = index;
          this.rightAlphaList[this.rightAlphaStart[rightLead]++] = index;
        }
      }

      if (pass === 0) {
        for (let letter = 0; letter < lettersCount; ++letter) {
          this.leftAlphaStart[letter + 1] += this.leftAlphaStart[letter];
          this.rightAlphaStart[letter + 1] += this.rightAlphaStart[letter];
        }
      }
    }

    // The second pass advanced the start offsets by each bucket's size; shift them back.
    for (let letter = lettersCount; letter > 0; --letter) {
      this.leftAlphaStart[letter] = this.leftAlphaStart[letter - 1];
      this.rightAlphaStart[letter] = this.rightAlphaStart[letter - 1];
    }

    this.leftAlphaStart[0] = 0;
    this.rightAlphaStart[0] = 0;

    this.rackCounts = new Int32Array(this.alphaSize);
    this.tileRanks = new Uint8Array(NO_TILE + 1);
    let nextRank = 0;

    for (const tile of tiles) {
      if (tile.isBlank) {
        if (this.blanksLeft === 0) {
          for (let index = 0; index < this.alphaSize; ++index) {
            this.tileRanks[index | BLANK_FLAG] = nextRank++;
          }
        }

        ++this.blanksLeft;
        ++this.rackTotal;
        continue;
      }

      const alphaIndex = config.hasCharacter(tile.character) ? alphabet.indexOf(tile.character) : -1;

      if (alphaIndex !== -1) {
        if (this.rackCounts[alphaIndex] === 0) {
          this.tileRanks[alphaIndex] = nextRank++;
        }

        ++this.rackCounts[alphaIndex];
        ++this.rackTotal;
      }
    }

    this.blanksCount = this.blanksLeft;
    this.isOnRack = Uint8Array.from(this.rackCounts, (count) => (count > 0 ? 1 : 0));
    this.alphaOnlyLetter = Uint8Array.from(this.alphaLetters, (letters, alpha) => {
      const isShared = this.alphaLetters.some((others, other) => other !== alpha && others.includes(letters[0]));
      return letters.length === 1 && letters[0] > 0 && !isShared ? letters[0] : 0;
    });

    for (let alpha = 0; alpha < this.alphaSize; ++alpha) {
      if (this.rackCounts[alpha] > 0 && this.alphaPlayable[alpha] === 1) {
        const letters = this.alphaLetters[alpha];
        this.addRackLetter(letters[0]);
        this.addRackLetter(letters[letters.length - 1]);
      }
    }

    this.bonusType = new Uint8Array(this.cellsCount);
    this.bonusMult = new Int32Array(this.cellsCount);
    this.bonusReq = new Int32Array(this.cellsCount).fill(-1);

    // Iterate backwards so the first matching bonus wins, mirroring config.getCellBonus.
    for (let index = config.bonuses.length - 1; index >= 0; --index) {
      const bonus = config.bonuses[index];

      if (bonus.x < 0 || bonus.x >= this.width || bonus.y < 0 || bonus.y >= this.height) {
        continue;
      }

      const cellIndex = bonus.y * this.width + bonus.x;

      if (bonus.type === BONUS_CHARACTER) {
        this.bonusType[cellIndex] = 1;
      } else if (bonus.type === BONUS_WORD) {
        this.bonusType[cellIndex] = 2;
      } else {
        this.bonusType[cellIndex] = 0;
      }

      this.bonusMult[cellIndex] = bonus.multiplier;
      this.bonusReq[cellIndex] = typeof bonus.score === 'number' ? bonus.score : -1;
    }

    this.boardFilled = new Uint8Array(this.cellsCount);
    this.boardChar = Array.from<string>({ length: this.cellsCount });
    this.boardIsBlank = new Uint8Array(this.cellsCount);
    this.boardScore = new Int32Array(this.cellsCount);
    this.boardLetters = Array.from({ length: this.cellsCount }, () => NO_LETTERS);
    this.anchor = new Uint8Array(this.cellsCount);

    for (let y = 0; y < this.height; ++y) {
      const row = board.rows[y];

      for (let x = 0; x < this.width; ++x) {
        const cell = row[x];

        if (!cell.isFilled()) {
          continue;
        }

        const cellIndex = y * this.width + x;
        const character = cell.tile.character;
        this.boardIsEmpty = false;
        this.boardFilled[cellIndex] = 1;
        this.boardChar[cellIndex] = character;
        this.boardIsBlank[cellIndex] = cell.tile.isBlank ? 1 : 0;
        this.boardScore[cellIndex] = cell.tile.isBlank ? this.blankScore : config.pointsMap[character] || 0;
        this.boardLetters[cellIndex] = this.getLetters(character);
      }
    }

    for (let y = 0; y < this.height; ++y) {
      for (let x = 0; x < this.width; ++x) {
        const cellIndex = y * this.width + x;

        if (this.boardFilled[cellIndex] === 1) {
          continue;
        }

        const up = y > 0 && this.boardFilled[cellIndex - this.width] === 1;
        const down = y < this.height - 1 && this.boardFilled[cellIndex + this.width] === 1;
        const left = x > 0 && this.boardFilled[cellIndex - 1] === 1;
        const right = x < this.width - 1 && this.boardFilled[cellIndex + 1] === 1;
        this.anchor[cellIndex] = up || down || left || right ? 1 : 0;
      }
    }

    this.passFilled = new Uint8Array(this.cellsCount);
    this.passLetters = Array.from({ length: this.cellsCount }, () => NO_LETTERS);
    this.passScore = new Int32Array(this.cellsCount);
    this.passGlobal = new Int32Array(this.cellsCount);
    this.passAnchor = new Uint8Array(this.cellsCount);
    this.maskLo = new Int32Array(this.cellsCount);
    this.maskHi = new Int32Array(this.cellsCount);
    this.leftLettersLo = new Int32Array(this.cellsCount);
    this.leftLettersHi = new Int32Array(this.cellsCount);
    this.rightLettersLo = new Int32Array(this.cellsCount);
    this.rightLettersHi = new Int32Array(this.cellsCount);
    this.crossBase = new Int32Array(this.cellsCount);
    this.hasCross = new Uint8Array(this.cellsCount);
    const maxLineLength = Math.max(this.width, this.height);
    this.placedAt = new Int32Array(maxLineLength).fill(-1);
    this.wordCodes = new Uint8Array(maxLineLength);
    this.choiceAlphas = new Uint8Array(maxLineLength);
    this.choiceIndices = new Uint8Array(maxLineLength);
    this.choiceDifferences = new Float64Array(maxLineLength);
    this.choiceCrossDifferences = new Float64Array(maxLineLength);
    this.moves = new MoveBuffer(Math.min(this.rackTotal, maxLineLength));
    this.hasOnlySingleLetters = this.areAllLettersSingle();
    this.wasmCharacters = [];
    this.digraphSpellings = [];
    const wasmTraversal = getWasmTraversal(gaddag);

    if (wasmTraversal && !this.hasOnlySingleLetters) {
      const boardCharacters = this.boardChar.filter((_, cellIndex) => this.boardFilled[cellIndex] === 1);
      this.wasmCharacters = Array.from(new Set([...alphabet, ...boardCharacters]));
      this.digraphSpellings = getDigraphSpellings(config.digraphs, this.wasmCharacters);
    }

    this.wasmTraversal = wasmTraversal && this.fitsInWasm(wasmTraversal.tables) ? wasmTraversal : undefined;

    if (this.wasmTraversal) {
      this.arcLabels = NO_LABELS;
      this.arcTargets = NO_LETTERS;
    } else {
      const arcs = gaddag instanceof BitmapGaddag ? gaddag.toGaddag() : gaddag;
      this.gaddag = arcs;
      this.arcLabels = arcs.arcLabels;
      this.arcTargets = arcs.arcTargets;
    }
  }

  public run(): PackedResults {
    if (this.rackTotal > 0) {
      if (this.wasmTraversal) {
        this.startWasmTraversal(this.wasmTraversal);
      }

      this.runPass(true);
      this.runPass(false);
    }

    return this.moves.pack(this.alphaChars, this.tileRanks);
  }

  private areAllLettersSingle(): boolean {
    return (
      !this.hasDigraphs &&
      this.alphaPlayable.every((isPlayable, alpha) => isPlayable === 0 || this.alphaOnlyLetter[alpha] !== 0) &&
      this.boardLetters.every((letters, cellIndex) => this.boardFilled[cellIndex] === 0 || letters.length === 1)
    );
  }

  /** Every real game fits. */
  private fitsInWasm({ digraphSpellings, tileLetters }: WasmTables): boolean {
    return (
      this.wasmCharacters.length <= MAX_WASM_TILES &&
      this.wasmCharacters.every(({ length }) => length > 0 && length < tileLetters.left[0].length) &&
      this.digraphSpellings.flat().length + this.digraphSpellings.length < digraphSpellings.length
    );
  }

  private startWasmTraversal(wasmTraversal: WasmTraversal): void {
    const { rackCounts, tileCodes, tilePoints } = wasmTraversal.tables;
    const { bingo } = this.config;
    rackCounts.fill(0);

    for (let alpha = 0; alpha < this.alphaSize; ++alpha) {
      const tile = this.hasOnlySingleLetters ? this.alphaOnlyLetter[alpha] : alpha;

      if (this.alphaPlayable[alpha] === 1) {
        tilePoints[tile] = this.alphaPoints[alpha];
        tileCodes[tile] = alpha;
        rackCounts[tile] = this.rackCounts[alpha];
      }
    }

    if (!this.hasOnlySingleLetters) {
      this.fillDigraphTables(wasmTraversal.tables);
    }

    wasmTraversal.start(
      {
        bingoMultiplier: isMultiplierBingo(bingo) ? bingo.multiplier : 1,
        bingoScore: isScoreBingo(bingo) ? bingo.score : 0,
        blankScore: this.blankScore,
        blanksCount: this.blanksLeft,
        lettersHi: this.rackLettersHi,
        lettersLo: this.rackLettersLo,
        size: this.rackSize,
        total: this.rackTotal,
      },
      this.moves,
      !this.hasOnlySingleLetters,
    );
  }

  private fillDigraphTables(tables: WasmTables): void {
    tables.ledTiles.left.set(this.leftAlphaList);
    tables.ledTiles.right.set(this.rightAlphaList);
    tables.ledTilesStarts.left.set(this.leftAlphaStart);
    tables.ledTilesStarts.right.set(this.rightAlphaStart);

    for (let alpha = 0; alpha < this.alphaSize; ++alpha) {
      const letter = this.alphaOnlyLetter[alpha];
      tables.onlyLetters[2 * alpha] = letter > 0 && letter < 32 ? 1 << letter : 0;
      tables.onlyLetters[2 * alpha + 1] = letter < 32 ? 0 : 1 << letter;
    }

    this.wasmCharacters.forEach((character, tile) => {
      const letters = Array.from(this.getLetters(character), getWasmLetter);
      tables.tileLetters.left[tile].fill(0).set([...letters].reverse());
      tables.tileLetters.right[tile].fill(0).set(letters);
    });

    tables.digraphSpellings.set([...this.digraphSpellings.flatMap((spelling) => [...spelling, NO_TILE]), NO_TILE]);
    tables.startsDigraph.fill(0);

    for (const [firstTile] of this.digraphSpellings) {
      tables.startsDigraph[firstTile] = 1;
    }
  }

  private runPass(horizontal: boolean): void {
    this.isHorizontal = horizontal;
    this.linesCount = horizontal ? this.height : this.width;
    this.lineLength = horizontal ? this.width : this.height;
    this.setupPass();

    const centerLine = horizontal ? Math.floor(this.height / 2) : Math.floor(this.width / 2);
    const centerPos = horizontal ? Math.floor(this.width / 2) : Math.floor(this.height / 2);

    if (this.wasmTraversal) {
      this.runWasmPass(this.wasmTraversal, centerLine * this.lineLength + centerPos);
      return;
    }

    for (let line = 0; line < this.linesCount; ++line) {
      this.line = line;
      this.lineBase = line * this.lineLength;

      for (let position = 0; position < this.lineLength; ++position) {
        const isAnchor = this.boardIsEmpty
          ? line === centerLine && position === centerPos
          : this.passAnchor[this.lineBase + position] === 1;

        if (!isAnchor) {
          continue;
        }

        this.anchorPos = position;
        this.anchorRightOpen = position + 1 >= this.lineLength || this.passFilled[this.lineBase + position + 1] === 0;

        let limit = 0;
        const maxLimit = this.rackTotal - 1;

        for (let left = position - 1; left >= 0 && limit < maxLimit; --left) {
          const index = this.lineBase + left;

          if (this.passFilled[index] === 1 || (!this.boardIsEmpty && this.passAnchor[index] === 1)) {
            break;
          }

          ++limit;
        }

        this.limit = limit;
        this.generateLeft(position, this.gaddag.rootRef);
      }
    }
  }

  private setupPass(): void {
    const { lineLength, linesCount } = this;

    for (let line = 0; line < linesCount; ++line) {
      const base = line * lineLength;

      for (let position = 0; position < lineLength; ++position) {
        const passIndex = base + position;
        const globalIndex = this.isHorizontal ? passIndex : position * this.width + line;
        this.passGlobal[passIndex] = globalIndex;
        this.passFilled[passIndex] = this.boardFilled[globalIndex];
        this.passLetters[passIndex] = this.boardLetters[globalIndex];
        this.passScore[passIndex] = this.boardScore[globalIndex];
        this.passAnchor[passIndex] = this.anchor[globalIndex];
      }
    }

    this.computeCrossChecks();
    this.computeLetters();
  }

  private runWasmPass(wasmTraversal: WasmTraversal, centerIndex: number): void {
    const { tables } = wasmTraversal;
    tables.cellScores.set(this.passScore);
    tables.crossScores.set(this.crossBase);
    tables.globalCells.set(this.passGlobal);
    tables.hasCross.set(this.hasCross);
    tables.anchors.set(this.passAnchor);

    if (this.boardIsEmpty) {
      tables.anchors[centerIndex] = 1;
    }

    for (let passIndex = 0; passIndex < this.cellsCount; ++passIndex) {
      const globalIndex = this.passGlobal[passIndex];
      const bonusType = this.bonusType[globalIndex];
      tables.letterMultipliers[passIndex] = bonusType === 1 ? this.bonusMult[globalIndex] : 1;
      tables.requiredPoints[passIndex] = this.bonusReq[globalIndex];
      tables.wordMultipliers[passIndex] = bonusType === 2 ? this.bonusMult[globalIndex] : 1;
      tables.cellLetters[2 * passIndex] = this.leftLettersLo[passIndex];
      tables.cellLetters[2 * passIndex + 1] = this.leftLettersHi[passIndex];
      tables.cellTiles[passIndex] = this.passFilled[passIndex] === 1 ? this.getWasmTile(passIndex) : 0;

      if (!this.hasOnlySingleLetters) {
        tables.rightCellLetters[2 * passIndex] = this.rightLettersLo[passIndex];
        tables.rightCellLetters[2 * passIndex + 1] = this.rightLettersHi[passIndex];
        tables.cellMasks[2 * passIndex] = this.maskLo[passIndex];
        tables.cellMasks[2 * passIndex + 1] = this.maskHi[passIndex];
      }
    }

    wasmTraversal.runPass({
      isBoardEmpty: this.boardIsEmpty,
      isHorizontal: this.isHorizontal,
      lineLength: this.lineLength,
      linesCount: this.linesCount,
    });
  }

  private getWasmTile(passIndex: number): number {
    return this.hasOnlySingleLetters
      ? getWasmLetter(this.passLetters[passIndex][0])
      : this.wasmCharacters.indexOf(this.boardChar[this.passGlobal[passIndex]]) + 1;
  }

  /**
   * For every empty cell with perpendicular neighbors, computes the set of
   * placeable tile characters (as a 64-bit mask), the sum of the existing
   * perpendicular tiles' scores, and the perpendicular word span.
   */
  private computeCrossChecks(): void {
    const { gaddag, lineLength, linesCount } = this;
    const preLetters: number[] = [];
    const postLetters: number[] = [];
    const preCharacters: string[] = [];
    const postCharacters: string[] = [];

    for (let line = 0; line < linesCount; ++line) {
      for (let position = 0; position < lineLength; ++position) {
        const passIndex = line * lineLength + position;

        if (this.passFilled[passIndex] === 1) {
          continue;
        }

        const upFilled = line > 0 && this.passFilled[passIndex - lineLength] === 1;
        const downFilled = line < linesCount - 1 && this.passFilled[passIndex + lineLength] === 1;

        if (!upFilled && !downFilled) {
          this.maskLo[passIndex] = -1;
          this.maskHi[passIndex] = -1;
          this.hasCross[passIndex] = 0;
          continue;
        }

        let spanLo = line;

        while (spanLo > 0 && this.passFilled[(spanLo - 1) * lineLength + position] === 1) {
          --spanLo;
        }

        let spanHi = line;

        while (spanHi < linesCount - 1 && this.passFilled[(spanHi + 1) * lineLength + position] === 1) {
          ++spanHi;
        }

        preLetters.length = 0;
        postLetters.length = 0;
        preCharacters.length = 0;
        postCharacters.length = 0;
        let base = 0;
        let lettersValid = true;

        for (let crossLine = spanLo; crossLine <= spanHi; ++crossLine) {
          if (crossLine === line) {
            continue;
          }

          const crossIndex = crossLine * lineLength + position;
          const crossLetters = this.passLetters[crossIndex];
          base += this.passScore[crossIndex];

          if (!areLettersPlayable(crossLetters)) {
            lettersValid = false;
          }

          const letters = crossLine < line ? preLetters : postLetters;

          for (const letter of crossLetters) {
            letters.push(letter);
          }

          if (this.hasDigraphs) {
            (crossLine < line ? preCharacters : postCharacters).push(this.boardChar[this.passGlobal[crossIndex]]);
          }
        }

        this.hasCross[passIndex] = 1;
        this.crossBase[passIndex] = base;

        let maskLo = 0;
        let maskHi = 0;

        const crossSpellsDigraph =
          this.hasDigraphs && (this.config.spellsDigraph(preCharacters) || this.config.spellsDigraph(postCharacters));

        if (lettersValid && !crossSpellsDigraph) {
          // The perpendicular word is pre + tile + post; its pure-reverse GADDAG
          // path is rev(post), rev(tile characters), rev(pre). rev(post) is shared
          // across all candidate tiles.
          let postRef = gaddag.rootRef;

          for (let index = postLetters.length - 1; index >= 0 && postRef !== 0; --index) {
            postRef = gaddag.getArc(postRef, postLetters[index]);
          }

          if (postRef !== 0) {
            const digraphWindow = this.hasDigraphs ? this.getDigraphWindow(preCharacters, postCharacters) : undefined;

            for (let alpha = 0; alpha < this.alphaSize; ++alpha) {
              if (this.alphaPlayable[alpha] === 0) {
                continue;
              }

              let ref = this.walkBackwards(postRef, this.alphaLetters[alpha]);

              for (let index = preLetters.length - 1; index >= 0 && ref !== 0; --index) {
                ref = gaddag.getArc(ref, preLetters[index]);
              }

              if ((ref & 1) === 0) {
                continue;
              }

              if (digraphWindow) {
                digraphWindow.characters[digraphWindow.candidateIndex] = this.alphaChars[alpha];

                if (this.config.spellsDigraph(digraphWindow.characters)) {
                  continue;
                }
              }

              if (alpha < 32) {
                maskLo |= 1 << alpha;
              } else {
                maskHi |= 1 << (alpha - 32);
              }
            }
          }
        }

        this.maskLo[passIndex] = maskLo;
        this.maskHi[passIndex] = maskHi;
      }
    }
  }

  private computeLetters(): void {
    // Every tile can be played where there is no perpendicular word, so the letters are worked out only for the first
    // such cell, and the others copy them.
    let unconstrained = -1;

    for (let passIndex = 0; passIndex < this.cellsCount; ++passIndex) {
      if (this.passFilled[passIndex] === 1) {
        continue;
      }

      if (this.hasCross[passIndex] === 0) {
        if (unconstrained !== -1) {
          this.leftLettersLo[passIndex] = this.leftLettersLo[unconstrained];
          this.leftLettersHi[passIndex] = this.leftLettersHi[unconstrained];
          this.rightLettersLo[passIndex] = this.rightLettersLo[unconstrained];
          this.rightLettersHi[passIndex] = this.rightLettersHi[unconstrained];
          continue;
        }

        unconstrained = passIndex;
      }

      let leftLo = 0;
      let leftHi = 0;
      let rightLo = 0;
      let rightHi = 0;

      for (let alpha = 0; alpha < this.alphaSize; ++alpha) {
        if (this.alphaPlayable[alpha] === 0 || !this.isAllowed(passIndex, alpha)) {
          continue;
        }

        const letters = this.alphaLetters[alpha];
        const left = letters[letters.length - 1];
        const right = letters[0];
        leftLo |= left < 32 ? 1 << left : 0;
        leftHi |= left < 32 ? 0 : 1 << left;
        rightLo |= right < 32 ? 1 << right : 0;
        rightHi |= right < 32 ? 0 : 1 << right;
      }

      this.leftLettersLo[passIndex] = leftLo;
      this.leftLettersHi[passIndex] = leftHi;
      this.rightLettersLo[passIndex] = rightLo;
      this.rightLettersHi[passIndex] = rightHi;
    }
  }

  private isAllowed(passIndex: number, alpha: number): boolean {
    return alpha < 32 ? (this.maskLo[passIndex] & (1 << alpha)) !== 0 : (this.maskHi[passIndex] & (1 << alpha)) !== 0;
  }

  // A digraph spelled with the candidate tile reaches at most longestDigraphLength - 1 tiles on either side of it.
  private getDigraphWindow(preCharacters: string[], postCharacters: string[]): DigraphWindow {
    const tilesAround = this.config.longestDigraphLength - 1;
    const before = preCharacters.slice(-tilesAround);

    return { candidateIndex: before.length, characters: [...before, '', ...postCharacters.slice(0, tilesAround)] };
  }

  private getLetters(character: string): Int32Array {
    return Int32Array.from(character, (letter) => this.gaddag.getLetter(letter.charCodeAt(0)));
  }

  private walkForwards(ref: number, letters: Int32Array): number {
    let nextRef = ref;

    for (let index = 0; index < letters.length && nextRef !== 0; ++index) {
      nextRef = letters[index] > 0 ? this.gaddag.getArc(nextRef, letters[index]) : 0;
    }

    return nextRef;
  }

  private walkBackwards(ref: number, letters: Int32Array): number {
    let nextRef = ref;

    for (let index = letters.length - 1; index >= 0 && nextRef !== 0; --index) {
      nextRef = letters[index] > 0 ? this.gaddag.getArc(nextRef, letters[index]) : 0;
    }

    return nextRef;
  }

  private isOpen(position: number): boolean {
    return position < 0 || position >= this.lineLength || this.passFilled[this.lineBase + position] === 0;
  }

  private generateLeft(position: number, ref: number): void {
    const { lineBase } = this;
    const inBounds = position >= 0;
    const passIndex = lineBase + position;

    if (inBounds && this.passFilled[passIndex] === 1) {
      // Read an existing tile (reversed character order when moving left).
      const nextRef = this.walkBackwards(ref, this.passLetters[passIndex]);

      if (nextRef === 0) {
        return;
      }

      this.recordLeftIfWord(nextRef, position);
      this.generateLeft(position - 1, nextRef);
      return;
    }

    // The cell at `position` is empty or off-board, so the left part may stop here.
    // The separator is letter 0, so its arc is always the first one of a state.
    const firstArc = ref >>> 1;

    if (firstArc !== 0 && (this.arcLabels[firstArc] & LETTER) === SEPARATOR_LETTER) {
      this.leftMost = position + 1;
      this.generateRight(this.anchorPos + 1, this.arcTargets[firstArc]);
    }

    if (!inBounds || (position !== this.anchorPos && this.anchorPos - position > this.limit)) {
      return;
    }

    this.placeAt(position, passIndex, ref, true);
  }

  private generateRight(position: number, ref: number): void {
    const { lineBase } = this;
    const inBounds = position < this.lineLength;
    const passIndex = lineBase + position;

    if (inBounds && this.passFilled[passIndex] === 1) {
      const nextRef = this.walkForwards(ref, this.passLetters[passIndex]);

      if (nextRef === 0) {
        return;
      }

      if ((nextRef & 1) === 1 && this.isOpen(position + 1)) {
        this.record(this.leftMost, position);
      }

      this.generateRight(position + 1, nextRef);
      return;
    }

    if (!inBounds) {
      return;
    }

    this.placeAt(position, passIndex, ref, false);
  }

  /**
   * Tries every rack tile at an empty cell, recursing further. A blank is used
   * only as a tile that the rack has run out of, so every word is visited once,
   * and {@link spell} finds the other ways to use blanks. Iterates the state's
   * arcs instead of the alphabet: deep GADDAG states have very few arcs, so this
   * is much cheaper than probing every letter.
   */
  private placeAt(position: number, passIndex: number, ref: number, leftward: boolean): void {
    let arcIndex = ref >>> 1;

    if (arcIndex === 0 || this.placedCount >= this.rackTotal) {
      return;
    }

    // Restored by every recursive call, so stable across loop iterations.
    const hasBlank = this.blanksLeft > 0;
    const allowedLo = leftward ? this.leftLettersLo[passIndex] : this.rightLettersLo[passIndex];
    const allowedHi = leftward ? this.leftLettersHi[passIndex] : this.rightLettersHi[passIndex];
    const lettersLo = hasBlank ? allowedLo : allowedLo & this.rackLettersLo;
    const lettersHi = hasBlank ? allowedHi : allowedHi & this.rackLettersHi;

    if ((lettersLo | lettersHi) === 0) {
      return;
    }

    const labels = this.arcLabels;
    const targets = this.arcTargets;
    const alphaStart = leftward ? this.leftAlphaStart : this.rightAlphaStart;
    const alphaList = leftward ? this.leftAlphaList : this.rightAlphaList;
    const alphaTail = leftward ? this.alphaTailLeft : this.alphaTailRight;

    for (;;) {
      const label = labels[arcIndex];
      const letter = label & LETTER;

      if ((((letter < 32 ? lettersLo : lettersHi) >>> letter) & 1) === 1) {
        const target = targets[arcIndex];
        const alphasEnd = alphaStart[letter + 1];

        for (let alphaIndex = alphaStart[letter]; alphaIndex < alphasEnd; ++alphaIndex) {
          const alpha = alphaList[alphaIndex];

          if (this.rackCounts[alpha] <= 0 && !hasBlank) {
            continue;
          }

          // The masks above are enough for a tile that is the only one with its letter. Others need their own check.
          if (this.alphaOnlyLetter[alpha] === 0 && !this.isAllowed(passIndex, alpha)) {
            continue;
          }

          const tail = alphaTail[alpha];
          const nextRef = tail.length === 0 ? target : this.walkForwards(target, tail);

          if (nextRef === 0) {
            continue;
          }

          this.takeFromRack(alpha);
          this.placedAt[position] = alpha;
          ++this.placedCount;
          this.afterPlacement(position, nextRef, leftward);
          --this.placedCount;
          this.returnToRack(alpha);
        }
      }

      if (label >= LAST_ARC) {
        return;
      }

      ++arcIndex;
    }
  }

  private takeFromRack(alpha: number): void {
    const letter = this.alphaOnlyLetter[alpha];
    --this.rackCounts[alpha];

    if (this.rackCounts[alpha] < 0) {
      --this.blanksLeft;
    } else if (this.rackCounts[alpha] === 0 && letter !== 0) {
      this.rackLettersLo &= letter < 32 ? ~(1 << letter) : -1;
      this.rackLettersHi &= letter < 32 ? -1 : ~(1 << letter);
    }
  }

  private returnToRack(alpha: number): void {
    const letter = this.alphaOnlyLetter[alpha];
    ++this.rackCounts[alpha];

    if (this.rackCounts[alpha] <= 0) {
      ++this.blanksLeft;
    } else if (letter !== 0) {
      this.addRackLetter(letter);
    }
  }

  private addRackLetter(letter: number): void {
    this.rackLettersLo |= letter < 32 ? 1 << letter : 0;
    this.rackLettersHi |= letter < 32 ? 0 : 1 << letter;
  }

  private afterPlacement(position: number, ref: number, leftward: boolean): void {
    if (leftward) {
      this.recordLeftIfWord(ref, position);
      this.generateLeft(position - 1, ref);
    } else {
      if ((ref & 1) === 1 && this.isOpen(position + 1)) {
        this.record(this.leftMost, position);
      }

      this.generateRight(position + 1, ref);
    }
  }

  /**
   * Records a word that ends at the anchor (a pure reversed-word GADDAG path).
   * Words spanning a single cell are skipped: a lone tile's word is the
   * perpendicular one, generated by the other pass.
   */
  private recordLeftIfWord(ref: number, position: number): void {
    if ((ref & 1) === 1 && this.anchorRightOpen && position < this.anchorPos && this.isOpen(position - 1)) {
      this.record(position, this.anchorPos);
    }
  }

  private record(startPosition: number, endPosition: number): void {
    const { lineBase } = this;

    if (this.hasDigraphs && this.spansDigraph(startPosition, endPosition)) {
      return;
    }

    if (this.placedCount === 1) {
      let placedPosition = startPosition;

      while (this.passFilled[lineBase + placedPosition] === 1) {
        ++placedPosition;
      }

      const key = this.passGlobal[lineBase + placedPosition] * MAX_ALPHABET_SIZE + this.placedAt[placedPosition];

      if (this.seenSingleTiles.has(key)) {
        return;
      }

      this.seenSingleTiles.add(key);
    }

    let mainScore = 0;
    let wordMultiplier = 1;
    let collisionsScore = 0;
    this.wordLength = 0;
    this.choicesCount = 0;

    for (let position = startPosition; position <= endPosition; ++position) {
      const passIndex = lineBase + position;

      if (this.passFilled[passIndex] === 1) {
        mainScore += this.passScore[passIndex];
        continue;
      }

      const globalIndex = this.passGlobal[passIndex];
      const alpha = this.placedAt[position];
      const isOnRack = this.isOnRack[alpha] === 1;
      const points = this.alphaPoints[alpha];
      const bonusType = this.bonusType[globalIndex];
      const requirement = this.bonusReq[globalIndex];
      const isMultiplied = bonusType === 1 && (requirement === -1 || requirement === points);
      const characterMultiplier = isMultiplied ? this.bonusMult[globalIndex] : 1;
      const cellWordMultiplier = bonusType === 2 ? this.bonusMult[globalIndex] : 1;
      const tileScore = (isOnRack ? points : this.blankScore) * characterMultiplier;
      const hasCross = this.hasCross[passIndex] === 1;

      mainScore += tileScore;
      wordMultiplier *= cellWordMultiplier;

      if (hasCross) {
        collisionsScore += (this.crossBase[passIndex] + tileScore) * cellWordMultiplier;
      }

      if (isOnRack && this.blanksCount > 0) {
        const difference = (this.blankScore - points) * characterMultiplier;
        this.choiceAlphas[this.choicesCount] = alpha;
        this.choiceIndices[this.choicesCount] = this.wordLength;
        this.choiceDifferences[this.choicesCount] = difference;
        this.choiceCrossDifferences[this.choicesCount] = hasCross ? difference * cellWordMultiplier : 0;
        ++this.choicesCount;
      }

      this.wordCodes[this.wordLength++] = isOnRack ? alpha : alpha | BLANK_FLAG;
    }

    const { bingo } = this.config;
    const isBingo = this.placedCount === this.rackSize;
    const mainMultiplier = wordMultiplier * (isBingo && isMultiplierBingo(bingo) ? bingo.multiplier : 1);
    const points = mainScore * mainMultiplier + collisionsScore + (isBingo && isScoreBingo(bingo) ? bingo.score : 0);
    this.wordSpan = encodeSpan(this.isHorizontal, this.line, startPosition, endPosition);

    for (let choice = 0; choice < this.choicesCount; ++choice) {
      this.choiceDifferences[choice] =
        this.choiceDifferences[choice] * mainMultiplier + this.choiceCrossDifferences[choice];
    }

    this.spell(0, this.blanksLeft, points, 0);
  }

  /**
   * Emits a move for every way to use blanks in the recorded word. It decides which of its choices are blanks, starting
   * from the one at index `start`. Blanks must replace tiles that the rack has too few of (their `rackCounts` are
   * negative), and `blanksLeft` more blanks can replace any others. `startBlanks` is a mask of the tiles that are
   * already replaced, by their index in `wordCodes`, and `startPoints` is the score with them.
   */
  private spell(start: number, blanksLeft: number, startPoints: number, startBlanks: number): void {
    let points = startPoints;
    let blanks = startBlanks;

    for (let choice = start; choice < this.choicesCount; ++choice) {
      const alpha = this.choiceAlphas[choice];
      const count = this.rackCounts[alpha];

      if (count >= 0 && blanksLeft === 0) {
        continue;
      }

      const blankPoints = points + this.choiceDifferences[choice];
      const nextBlanks = blanks | (1 << this.choiceIndices[choice]);

      if (count >= 0 || count + this.countChoices(alpha, choice) > 0) {
        this.rackCounts[alpha] = count + 1;
        this.spell(choice + 1, count < 0 ? blanksLeft : blanksLeft - 1, blankPoints, nextBlanks);
        this.rackCounts[alpha] = count;
      } else {
        // The word already has all of these tiles that were on the rack, so here and further on they have to be blanks.
        points = blankPoints;
        blanks = nextBlanks;
      }
    }

    this.emit(points, blanks);
  }

  private countChoices(alpha: number, start: number): number {
    let count = 0;

    for (let choice = start; choice < this.choicesCount; ++choice) {
      count += this.choiceAlphas[choice] === alpha ? 1 : 0;
    }

    return count;
  }

  private emit(points: number, blanks: number): void {
    const { moves, wordCodes, wordLength } = this;
    moves.reserve(1);
    const { count, tiles, tilesPerMove } = moves;
    const firstTile = count * tilesPerMove;

    for (let index = 0; index < wordLength; ++index) {
      const isBlank = ((blanks >>> index) & 1) === 1;
      tiles[firstTile + index] = isBlank ? wordCodes[index] | BLANK_FLAG : wordCodes[index];
    }

    moves.points[count] = points;
    moves.spans[count] = this.wordSpan;
    ++moves.count;
  }

  /**
   * Covers the main word; {@link computeCrossChecks} covers the perpendicular words.
   */
  private spansDigraph(startPosition: number, endPosition: number): boolean {
    this.spanCharacters.length = endPosition - startPosition + 1;

    for (let position = startPosition; position <= endPosition; ++position) {
      this.spanCharacters[position - startPosition] = this.characterAt(position);
    }

    return this.config.spellsDigraph(this.spanCharacters);
  }

  private characterAt(position: number): string {
    const passIndex = this.lineBase + position;

    if (this.passFilled[passIndex] === 1) {
      return this.boardChar[this.passGlobal[passIndex]];
    }

    return this.alphaChars[this.placedAt[position]];
  }
}

function getWasmLetter(letter: number): number {
  return letter > 0 ? letter : UNPLAYABLE_LETTER;
}

function areLettersPlayable(letters: Int32Array): boolean {
  return letters.every((letter) => letter > 0);
}
