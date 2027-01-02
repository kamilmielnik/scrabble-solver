/**
 * The traversal and the scoring of `src/MoveGenerator.ts`, rewritten in AssemblyScript. Functions have the same names
 * in both files, and both have to find the same moves, so change them together.
 *
 * `bun run build:wasm` compiles this file twice, into modules that can share one memory:
 * - `HAS_DIGRAPHS` = 0 is for alphabets in which every tile is a single letter that no other tile has. It is faster,
 *   because it can use the GADDAG letter of a tile to identify the tile.
 * - `HAS_DIGRAPHS` = 1 is for all other alphabets. It identifies a tile by its index in the alphabet. Characters that
 *   are on the board but not in the alphabet get the indices that follow.
 *
 * `HAS_DIGRAPHS` is a constant, so the compiler drops the code that a module does not need.
 *
 * The exported constants are mostly addresses of tables. `src/MoveGenerator.ts` fills these tables before a solve, and
 * `createTables` in `src/WasmTraversal.ts` has the types of their elements. Tables with a value for each cell have room
 * for a 32x32 board, and their index is line * lineLength + position.
 */
const CELLS: usize = 1024;
const LETTERS: usize = 64;
/** The alphabet, and characters that are only on the board. */
const TILES: usize = 128;
const MAX_LINE_LENGTH: usize = 32;

/** The separator is letter 0, so its arc is always the first one of a state. */
const SEPARATOR_BIT: u64 = 1;
/** A state starts with an 8-byte mask of its letters. The targets of their arcs follow, 4 bytes each. */
const TARGETS: usize = 8;
const BLANK_FLAG: u8 = 128;
const NO_TILE: u8 = 255;

// Each table starts where the previous one ends. Tables with 8-byte elements have to start at a multiple of 8, so the
// sizes of all tables before them are multiples of 8 too. Nothing is stored at address 0.

/**
 * For each cell, a mask of the letters that can be played there without spoiling the perpendicular word. A tile of
 * several letters counts as the one that the traversal reads first. With digraphs, this table is only for moving left.
 */
export const CELL_LETTERS: usize = 64;
export const CELL_SCORES: usize = CELL_LETTERS + 8 * CELLS;
/** The total score of the tiles that are already in the perpendicular word of each cell. */
export const CROSS_SCORES: usize = CELL_SCORES + 4 * CELLS;
export const LETTER_MULTIPLIERS: usize = CROSS_SCORES + 4 * CELLS;
/** Some letter multipliers apply only to tiles worth this many points. The others have -1 here. */
export const REQUIRED_POINTS: usize = LETTER_MULTIPLIERS + 4 * CELLS;
export const WORD_MULTIPLIERS: usize = REQUIRED_POINTS + 4 * CELLS;
/** The index of each cell on the board, which is the same in the horizontal and the vertical pass. */
export const GLOBAL_CELLS: usize = WORD_MULTIPLIERS + 4 * CELLS;
/** How many of each tile are left on the rack. A count of -2 means that two blanks are used as this tile. */
export const RACK_COUNTS: usize = GLOBAL_CELLS + 4 * CELLS;
export const TILE_POINTS: usize = RACK_COUNTS + 4 * LETTERS;
/** The code that stands for each tile in `PackedResults`. */
export const TILE_CODES: usize = TILE_POINTS + 4 * LETTERS;
/** The tile on each cell, or 0 if the cell is empty. With digraphs, it is the tile plus 1, because 0 is a tile too. */
export const CELL_TILES: usize = TILE_CODES + LETTERS;
export const ANCHORS: usize = CELL_TILES + CELLS;
/** Whether a tile on each cell would form a perpendicular word. */
export const HAS_CROSS: usize = ANCHORS + CELLS;

const PLACED_TILES: usize = HAS_CROSS + CELLS;
/** Codes of the tiles that the recorded word places, then `NO_TILE`. Tiles that were never on the rack are blanks. */
const WORD_CODES: usize = PLACED_TILES + MAX_LINE_LENGTH;
/** Placed tiles of the recorded word that can come from the rack, but can be blanks as well. */
const CHOICE_TILES: usize = WORD_CODES + MAX_LINE_LENGTH;
/** The index of each of these tiles in `WORD_CODES`. */
const CHOICE_INDICES: usize = CHOICE_TILES + MAX_LINE_LENGTH;
/** How the score of the move changes when each of these tiles is a blank. */
const CHOICE_DIFFERENCES: usize = CHOICE_INDICES + MAX_LINE_LENGTH;
/** The part of that change that comes from the perpendicular word. */
const CHOICE_CROSS_DIFFERENCES: usize = CHOICE_DIFFERENCES + 8 * MAX_LINE_LENGTH;
const SEEN_SINGLE_TILES: usize = CHOICE_CROSS_DIFFERENCES + 8 * MAX_LINE_LENGTH;
const SEEN_SINGLE_TILES_SIZE: usize = LETTERS * CELLS;

// Moves wait in these tables until `flush` copies them.
export const MOVES_CAPACITY: i32 = 2048;
export const MOVE_POINTS: usize = SEEN_SINGLE_TILES + SEEN_SINGLE_TILES_SIZE;
export const MOVE_SPANS: usize = MOVE_POINTS + 8 * MOVES_CAPACITY;
export const MOVE_TILES: usize = MOVE_SPANS + 2 * MOVES_CAPACITY;

// Only the module with digraphs uses the tables below. A table for both directions consists of two halves: the first
// one is for moving left, and the second one is for moving right.

/** Like `CELL_LETTERS`, but for moving right. */
export const RIGHT_CELL_LETTERS: usize = MOVE_TILES + MAX_LINE_LENGTH * MOVES_CAPACITY;
/** For each cell, a mask of the tiles that can be played there without spoiling the perpendicular word. */
export const CELL_MASKS: usize = RIGHT_CELL_LETTERS + 8 * CELLS;
/** For each tile, a mask with its letter if it has only one and no other tile has it. Otherwise 0. */
export const ONLY_LETTERS: usize = CELL_MASKS + 8 * CELLS;
/** For both directions: the letters of each tile in the order in which the traversal reads them, then 0. */
export const TILE_LETTERS: usize = ONLY_LETTERS + 8 * LETTERS;
export const MAX_TILE_LETTERS: usize = 8;
/** For both directions: tiles grouped by the letter that the traversal reads first. */
export const LED_TILES: usize = TILE_LETTERS + 2 * TILES * MAX_TILE_LETTERS;
/** For both directions: where the group of each letter starts in `LED_TILES`, and then where the last group ends. */
export const LED_TILES_STARTS: usize = LED_TILES + 2 * LETTERS;
/** Whether any sequence in `DIGRAPH_SPELLINGS` starts with each tile. */
export const STARTS_DIGRAPH: usize = LED_TILES_STARTS + 2 * (LETTERS + 1);
/** Sequences of tiles that together spell a digraph. `NO_TILE` ends each of them, and one more ends the list. */
export const DIGRAPH_SPELLINGS: usize = STARTS_DIGRAPH + TILES;
export const DIGRAPH_SPELLINGS_SIZE: usize = 1024;

/** The dictionary, in the format of `BitmapGaddag` from `@kamilmielnik/gaddag`. */
export const DICTIONARY: usize = (DIGRAPH_SPELLINGS + DIGRAPH_SPELLINGS_SIZE + 7) & ~7;

let states: usize = 0;
let rootRef: i32 = 0;

let rackBlanks: i32 = 0;
let rackLetters: u64 = 0;
/** A mask of the tiles that were on the rack before the solve. */
let rackTiles: u64 = 0;
let rackTotal: i32 = 0;
let rackSize: i32 = 0;
let blankScore: f64 = 0;
let bingoScore: f64 = 0;
let bingoMultiplier: f64 = 1;
let tilesPerMove: i32 = 0;

let directionFlag: i32 = 0;
let lineLength: i32 = 0;
let line: i32 = 0;
let lineBase: i32 = 0;
let anchorPosition: i32 = 0;
let anchorRightOpen: bool = false;
let limit: i32 = 0;
let leftMost: i32 = 0;
let movesCount: i32 = 0;

let choicesCount: i32 = 0;
let wordSpan: u16 = 0;

/** Copies the moves out of the memory, so that their tables can be filled again. See `src/WasmTraversal.ts`. */
declare function flush(count: i32): void;

export function setDictionary(addressOfStates: usize, root: i32): void {
  states = addressOfStates;
  rootRef = root;
}

export function start(
  blanks: i32,
  lettersLo: u32,
  lettersHi: u32,
  total: i32,
  size: i32,
  pointsOfBlank: f64,
  scoreOfBingo: f64,
  multiplierOfBingo: f64,
  tiles: i32,
): void {
  rackBlanks = blanks;
  rackLetters = ((<u64>lettersHi) << 32) | <u64>lettersLo;
  rackTotal = total;
  rackSize = size;
  blankScore = pointsOfBlank;
  bingoScore = scoreOfBingo;
  bingoMultiplier = multiplierOfBingo;
  tilesPerMove = tiles;
  movesCount = 0;
  rackTiles = 0;

  for (let tile = 0; tile < <i32>LETTERS; ++tile) {
    rackTiles |= load<i32>(RACK_COUNTS + ((<usize>tile) << 2)) > 0 ? (<u64>1) << tile : 0;
  }

  memory.fill(SEEN_SINGLE_TILES, 0, SEEN_SINGLE_TILES_SIZE);
}

export function runPass(vertical: bool, length: i32, linesCount: i32, isBoardEmpty: bool): void {
  directionFlag = vertical ? 1 << 15 : 0;
  lineLength = length;

  for (line = 0; line < linesCount; ++line) {
    lineBase = line * length;

    for (let position = 0; position < length; ++position) {
      if (load<u8>(ANCHORS + lineBase + position) == 0) {
        continue;
      }

      anchorPosition = position;
      anchorRightOpen = isOpen(position + 1);
      limit = 0;

      for (let left = position - 1; left >= 0 && limit < rackTotal - 1; --left) {
        if (isFilled(left) || (!isBoardEmpty && load<u8>(ANCHORS + lineBase + left) != 0)) {
          break;
        }

        ++limit;
      }

      generateLeft(position, rootRef, rackLetters, rackBlanks, rackTotal);
    }
  }

  flushMoves();
}

/**
 * What is left on the rack is passed in parameters, because they are kept in registers, while globals are in memory.
 * `letters` is a mask of the letters that are left, and `tilesLeft` is the number of tiles, including blanks.
 */
function generateLeft(position: i32, ref: i32, letters: u64, blanksLeft: i32, tilesLeft: i32): void {
  if (position >= 0 && isFilled(position)) {
    const nextRef = readTile(ref, position, true);

    if (nextRef != 0) {
      recordLeftIfWord(nextRef, position, blanksLeft, tilesLeft);
      generateLeft(position - 1, nextRef, letters, blanksLeft, tilesLeft);
    }

    return;
  }

  if (!hasArcs(ref)) {
    return;
  }

  const state = stateOf(ref);

  if ((load<u64>(state) & SEPARATOR_BIT) != 0) {
    leftMost = position + 1;
    generateRight(anchorPosition + 1, load<i32>(state + TARGETS), letters, blanksLeft, tilesLeft);
  }

  if (position >= 0 && (position == anchorPosition || anchorPosition - position <= limit)) {
    inline.always(placeAt(position, state, true, letters, blanksLeft, tilesLeft));
  }
}

function generateRight(position: i32, ref: i32, letters: u64, blanksLeft: i32, tilesLeft: i32): void {
  if (position >= lineLength) {
    return;
  }

  if (isFilled(position)) {
    const nextRef = readTile(ref, position, false);

    if (nextRef != 0) {
      recordRightIfWord(nextRef, position, blanksLeft, tilesLeft);
      generateRight(position + 1, nextRef, letters, blanksLeft, tilesLeft);
    }

    return;
  }

  if (hasArcs(ref)) {
    inline.always(placeAt(position, stateOf(ref), false, letters, blanksLeft, tilesLeft));
  }
}

/**
 * This function, and the ones that it calls, are inlined so that each direction gets its own optimized code. They are
 * inlined with `inline.always`, because `bun fmt` cannot parse the `@inline` decorator.
 */
function placeAt(position: i32, state: usize, leftward: bool, letters: u64, blanksLeft: i32, tilesLeft: i32): void {
  if (tilesLeft == 0) {
    return;
  }

  const cellLetters = HAS_DIGRAPHS && !leftward ? RIGHT_CELL_LETTERS : CELL_LETTERS;
  const stateLetters = load<u64>(state);
  let allowed =
    stateLetters &
    load<u64>(cellLetters + ((<usize>(lineBase + position)) << 3)) &
    (blanksLeft > 0 ? u64.MAX_VALUE : letters);

  while (allowed != 0) {
    const letter = <i32>ctz(allowed);
    const bit = allowed & (0 - allowed);
    const nextRef = loadTarget(state, stateLetters, bit);

    if (HAS_DIGRAPHS) {
      inline.always(placeTilesLedBy(letter, position, nextRef, leftward, letters, blanksLeft, tilesLeft));
    } else {
      inline.always(placeTile(letter, bit, position, nextRef, leftward, letters, blanksLeft, tilesLeft));
    }

    allowed ^= bit;
  }
}

/** Tries the tiles that the traversal starts reading with `letter`. `ref` is where the arc of that letter leads. */
function placeTilesLedBy(
  letter: i32,
  position: i32,
  ref: i32,
  leftward: bool,
  letters: u64,
  blanksLeft: i32,
  tilesLeft: i32,
): void {
  const starts = LED_TILES_STARTS + (leftward ? 0 : LETTERS + 1) + letter;
  const tiles = LED_TILES + (leftward ? 0 : LETTERS);
  const end = <usize>load<u8>(starts + 1);
  const mask = load<u64>(CELL_MASKS + ((<usize>(lineBase + position)) << 3));

  for (let index = <usize>load<u8>(starts); index < end; ++index) {
    const tile = <i32>load<u8>(tiles + index);

    if ((mask & ((<u64>1) << tile)) == 0 || (blanksLeft == 0 && load<i32>(RACK_COUNTS + ((<usize>tile) << 2)) <= 0)) {
      continue;
    }

    const nextRef = readLetters(ref, lettersOf(tile, leftward) + 1);

    if (nextRef != 0) {
      const onlyLetter = load<u64>(ONLY_LETTERS + ((<usize>tile) << 3));
      inline.always(placeTile(tile, onlyLetter, position, nextRef, leftward, letters, blanksLeft, tilesLeft));
    }
  }
}

/**
 * Places a tile from the rack, or a blank if the rack has run out of that tile. Blanks are not tried in any other case,
 * so the traversal goes through every word only once, and `spell` finds the other ways to use blanks.
 * `onlyLetter` is the letter that disappears from the rack with the last such tile, see `ONLY_LETTERS`.
 */
function placeTile(
  tile: i32,
  onlyLetter: u64,
  position: i32,
  ref: i32,
  leftward: bool,
  letters: u64,
  blanksLeft: i32,
  tilesLeft: i32,
): void {
  const rackCount = RACK_COUNTS + ((<usize>tile) << 2);
  const count = load<i32>(rackCount);
  const nextLetters = count == 1 ? letters & ~onlyLetter : letters;
  const nextBlanksLeft = count > 0 ? blanksLeft : blanksLeft - 1;
  store<u8>(PLACED_TILES + position, <u8>tile);
  store<i32>(rackCount, count - 1);
  inline.always(afterPlacement(position, ref, leftward, nextLetters, nextBlanksLeft, tilesLeft - 1));
  store<i32>(rackCount, count);
}

function afterPlacement(position: i32, ref: i32, leftward: bool, letters: u64, blanksLeft: i32, tilesLeft: i32): void {
  if (leftward) {
    recordLeftIfWord(ref, position, blanksLeft, tilesLeft);
    generateLeft(position - 1, ref, letters, blanksLeft, tilesLeft);
  } else {
    recordRightIfWord(ref, position, blanksLeft, tilesLeft);
    generateRight(position + 1, ref, letters, blanksLeft, tilesLeft);
  }
}

function recordLeftIfWord(ref: i32, position: i32, blanksLeft: i32, tilesLeft: i32): void {
  if ((ref & 1) != 0 && anchorRightOpen && position < anchorPosition && isOpen(position - 1)) {
    record(position, anchorPosition, blanksLeft, rackTotal - tilesLeft);
  }
}

function recordRightIfWord(ref: i32, position: i32, blanksLeft: i32, tilesLeft: i32): void {
  if ((ref & 1) != 0 && isOpen(position + 1)) {
    record(leftMost, position, blanksLeft, rackTotal - tilesLeft);
  }
}

function record(startPosition: i32, endPosition: i32, blanksLeft: i32, placedCount: i32): void {
  if (HAS_DIGRAPHS && spansDigraph(startPosition, endPosition)) {
    return;
  }

  if (placedCount == 1 && wasSeen(startPosition)) {
    return;
  }

  let mainScore: f64 = 0;
  let wordMultiplier: f64 = 1;
  let collisionsScore: f64 = 0;
  let index = 0;
  choicesCount = 0;

  for (let position = startPosition; position <= endPosition; ++position) {
    const cell = <usize>(lineBase + position);
    const cell4 = cell << 2;

    if (isFilled(position)) {
      mainScore += load<i32>(CELL_SCORES + cell4);
      continue;
    }

    const placedTile = <usize>load<u8>(PLACED_TILES + position);
    const isOnRack = ((rackTiles >>> placedTile) & 1) != 0;
    const points = load<i32>(TILE_POINTS + (placedTile << 2));
    const requiredPoints = load<i32>(REQUIRED_POINTS + cell4);
    const isMultiplied = requiredPoints == -1 || requiredPoints == points;
    const letterMultiplier = <f64>(isMultiplied ? load<i32>(LETTER_MULTIPLIERS + cell4) : 1);
    const tileScore = (isOnRack ? <f64>points : blankScore) * letterMultiplier;
    const cellWordMultiplier = <f64>load<i32>(WORD_MULTIPLIERS + cell4);
    const hasCross = load<u8>(HAS_CROSS + cell) != 0;
    const code = load<u8>(TILE_CODES + placedTile);

    mainScore += tileScore;
    wordMultiplier *= cellWordMultiplier;
    store<u8>(WORD_CODES + index, isOnRack ? code : code | BLANK_FLAG);

    if (hasCross) {
      collisionsScore += (load<i32>(CROSS_SCORES + cell4) + tileScore) * cellWordMultiplier;
    }

    if (isOnRack && rackBlanks > 0) {
      const difference = (blankScore - <f64>points) * letterMultiplier;
      store<u8>(CHOICE_TILES + choicesCount, <u8>placedTile);
      store<u8>(CHOICE_INDICES + choicesCount, <u8>index);
      store<f64>(CHOICE_DIFFERENCES + ((<usize>choicesCount) << 3), difference);
      store<f64>(
        CHOICE_CROSS_DIFFERENCES + ((<usize>choicesCount) << 3),
        hasCross ? difference * cellWordMultiplier : 0,
      );
      ++choicesCount;
    }

    ++index;
  }

  for (; index < tilesPerMove; ++index) {
    store<u8>(WORD_CODES + index, NO_TILE);
  }

  const isBingo = placedCount == rackSize;
  const mainMultiplier = wordMultiplier * (isBingo ? bingoMultiplier : 1);
  const points = mainScore * mainMultiplier + collisionsScore + (isBingo ? bingoScore : 0);
  wordSpan = <u16>(directionFlag | (line << 10) | (startPosition << 5) | endPosition);

  for (let choice: usize = 0; choice < <usize>choicesCount; ++choice) {
    const difference = CHOICE_DIFFERENCES + (choice << 3);
    const crossDifference = load<f64>(CHOICE_CROSS_DIFFERENCES + (choice << 3));
    store<f64>(difference, load<f64>(difference) * mainMultiplier + crossDifference);
  }

  spell(0, blanksLeft, points, 0);
}

/**
 * Emits a move for every way to use blanks in the recorded word. It decides which of `CHOICE_TILES` are blanks,
 * starting from the one at index `start`. Blanks must replace tiles that the rack has too few of (their `RACK_COUNTS`
 * are negative), and `blanksLeft` more blanks can replace any others. `blanks` is a mask of the tiles that are already
 * replaced, by their index in `WORD_CODES`.
 */
function spell(start: i32, blanksLeft: i32, points: f64, blanks: u32): void {
  for (let choice = start; choice < choicesCount; ++choice) {
    const tile = load<u8>(CHOICE_TILES + choice);
    const rackCount = RACK_COUNTS + ((<usize>tile) << 2);
    const count = load<i32>(rackCount);

    if (count >= 0 && blanksLeft == 0) {
      continue;
    }

    const blankPoints = points + load<f64>(CHOICE_DIFFERENCES + ((<usize>choice) << 3));
    const nextBlanks = blanks | ((<u32>1) << load<u8>(CHOICE_INDICES + choice));

    if (count >= 0 || count + countChoices(tile, choice) > 0) {
      store<i32>(rackCount, count + 1);
      spell(choice + 1, count < 0 ? blanksLeft : blanksLeft - 1, blankPoints, nextBlanks);
      store<i32>(rackCount, count);
    } else {
      // The word already has all of these tiles that were on the rack, so here and further on they have to be blanks.
      points = blankPoints;
      blanks = nextBlanks;
    }
  }

  emit(points, blanks);
}

function countChoices(tile: u8, start: i32): i32 {
  let count = 0;

  for (let choice = start; choice < choicesCount; ++choice) {
    count += load<u8>(CHOICE_TILES + choice) == tile ? 1 : 0;
  }

  return count;
}

function emit(points: f64, blanks: u32): void {
  store<f64>(MOVE_POINTS + ((<usize>movesCount) << 3), points);
  store<u16>(MOVE_SPANS + ((<usize>movesCount) << 1), wordSpan);
  const tiles = MOVE_TILES + <usize>movesCount * tilesPerMove;

  // This copies 8 tiles at a time, so it can write past the end of the move. The next move overwrites that part.
  for (let index = 0; index < tilesPerMove; index += 8) {
    store<u64>(tiles + index, load<u64>(WORD_CODES + index) | getBlankFlags((blanks >>> index) & 255));
  }

  ++movesCount;

  if (movesCount == MOVES_CAPACITY) {
    flushMoves();
  }
}

/** Turns each of 8 bits into a byte: `BLANK_FLAG` if the bit is set, and 0 if it is not. */
function getBlankFlags(blanks: u32): u64 {
  const bits = (<u64>blanks * 0x0101010101010101) & 0x8040201008040201;
  return (bits + 0x7f7f7f7f7f7f7f7f) & 0x8080808080808080;
}

function spansDigraph(startPosition: i32, endPosition: i32): bool {
  for (let position = startPosition; position < endPosition; ++position) {
    if (load<u8>(STARTS_DIGRAPH + tileAt(position)) != 0 && startsDigraph(position, endPosition)) {
      return true;
    }
  }

  return false;
}

function startsDigraph(startPosition: i32, endPosition: i32): bool {
  let spelling = DIGRAPH_SPELLINGS;

  while (load<u8>(spelling) != NO_TILE) {
    let position = startPosition;

    while (position <= endPosition && load<u8>(spelling) == tileAt(position)) {
      ++spelling;
      ++position;
    }

    if (load<u8>(spelling) == NO_TILE) {
      return true;
    }

    while (load<u8>(spelling) != NO_TILE) {
      ++spelling;
    }

    ++spelling;
  }

  return false;
}

function tileAt(position: i32): u8 {
  return isFilled(position) ? load<u8>(CELL_TILES + lineBase + position) - 1 : load<u8>(PLACED_TILES + position);
}

/** A move that places a single tile is found twice: in the horizontal and in the vertical pass. */
function wasSeen(startPosition: i32): bool {
  let position = startPosition;

  while (isFilled(position)) {
    ++position;
  }

  const cell = <usize>load<i32>(GLOBAL_CELLS + ((<usize>(lineBase + position)) << 2));
  const tile = <usize>load<u8>(PLACED_TILES + position);
  const key = SEEN_SINGLE_TILES + cell * LETTERS + tile;
  const seen = load<u8>(key) != 0;
  store<u8>(key, 1);
  return seen;
}

function flushMoves(): void {
  flush(movesCount);
  movesCount = 0;
}

/** Follows the arcs of a tile that is already on the board. */
function readTile(ref: i32, position: i32, leftward: bool): i32 {
  const tile = <i32>load<u8>(CELL_TILES + lineBase + position);
  return HAS_DIGRAPHS ? readLetters(ref, lettersOf(tile - 1, leftward)) : getArc(ref, tile);
}

function readLetters(ref: i32, letters: usize): i32 {
  let nextRef = ref;

  for (let address = letters; nextRef != 0 && load<u8>(address) != 0; ++address) {
    nextRef = getArc(nextRef, load<u8>(address));
  }

  return nextRef;
}

function lettersOf(tile: i32, leftward: bool): usize {
  return TILE_LETTERS + ((leftward ? 0 : TILES) + tile) * MAX_TILE_LETTERS;
}

/**
 * Letter 64 stands for characters that are in no word. It needs a check, because shifting by 64 is the same as shifting
 * by 0, so it would be mistaken for the separator.
 */
function getArc(ref: i32, letter: i32): i32 {
  if (!hasArcs(ref) || letter == 64) {
    return 0;
  }

  const state = stateOf(ref);
  const letters = load<u64>(state);
  const bit = (<u64>1) << letter;
  return (letters & bit) != 0 ? loadTarget(state, letters, bit) : 0;
}

/** Targets are in the order of letters, so the index of a target is the number of lower letters in the state. */
function loadTarget(state: usize, letters: u64, bit: u64): i32 {
  return load<i32>(state + TARGETS + ((<usize>popcnt(letters & (bit - 1))) << 2));
}

function hasArcs(ref: i32): bool {
  return ref >>> 1 != 0;
}

/** Returns the address of a state. Call it only if `hasArcs(ref)`. */
function stateOf(ref: i32): usize {
  return states + ((<usize>(ref >>> 1)) << 2);
}

function isOpen(position: i32): bool {
  return position < 0 || position >= lineLength || !isFilled(position);
}

function isFilled(position: i32): bool {
  return load<u8>(CELL_TILES + lineBase + position) != 0;
}
