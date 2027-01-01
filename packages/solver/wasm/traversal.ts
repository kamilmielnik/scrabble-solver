/**
 * The traversal and the scoring of `src/MoveGenerator.ts` in AssemblyScript. Function names match, and both must find
 * the same moves. `bun run build:wasm` compiles it twice, into modules that can share one memory:
 * - with `HAS_DIGRAPHS` = 0, for alphabets in which every tile is a single letter that no other tile has.
 *   Tiles are identified by their GADDAG letters, which is what makes it faster.
 * - with `HAS_DIGRAPHS` = 1, for all the others. Tiles are identified by their indices in the alphabet, and characters
 *   that are only on the board by the indices after it.
 *
 * `HAS_DIGRAPHS` is a constant, so the compiler leaves out the code of the other module.
 *
 * Exported constants are addresses of tables that `src/MoveGenerator.ts` fills. Tables of cells have room for
 * 32x32 boards and are indexed by line * lineLength + position.
 */
const CELLS: usize = 1024;
const LETTERS: usize = 64;
/** Includes characters that are only on the board. */
const TILES: usize = 128;
const MAX_LINE_LENGTH: usize = 32;

/** The separator is letter 0, so its arc is always the first one of a state. */
const SEPARATOR_BIT: u64 = 1;
/** Letters of a state take 8 bytes, and then come targets of their arcs, 4 bytes each. */
const TARGETS: usize = 8;
const BLANK_FLAG: u8 = 128;
const NO_TILE: u8 = 255;

// 8-byte tables come first, then 4-byte ones, so that all of them are aligned. Address 0 is left out.
/** u64, letters that lead a tile which the perpendicular word allows, as bits. With digraphs, only leftwards. */
export const CELL_LETTERS: usize = 64;
/** i32 */
export const CELL_SCORES: usize = CELL_LETTERS + 8 * CELLS;
/** i32, scores of the other tiles of perpendicular words. */
export const CROSS_SCORES: usize = CELL_SCORES + 4 * CELLS;
/** i32 */
export const LETTER_MULTIPLIERS: usize = CROSS_SCORES + 4 * CELLS;
/** i32, points of the only tiles that letter multipliers apply to, or -1. */
export const REQUIRED_POINTS: usize = LETTER_MULTIPLIERS + 4 * CELLS;
/** i32 */
export const WORD_MULTIPLIERS: usize = REQUIRED_POINTS + 4 * CELLS;
/** i32, indices of cells that do not depend on the direction. */
export const GLOBAL_CELLS: usize = WORD_MULTIPLIERS + 4 * CELLS;
/** i32, numbers of tiles on the rack. */
export const RACK_COUNTS: usize = GLOBAL_CELLS + 4 * CELLS;
/** i32 */
export const TILE_POINTS: usize = RACK_COUNTS + 4 * LETTERS;
/** u8, tile codes. */
export const TILE_CODES: usize = TILE_POINTS + 4 * LETTERS;
/** u8, tiles on the board, 0 on empty cells. With digraphs, tiles plus 1. */
export const CELL_TILES: usize = TILE_CODES + LETTERS;
/** u8 */
export const ANCHORS: usize = CELL_TILES + CELLS;
/** u8 */
export const HAS_CROSS: usize = ANCHORS + CELLS;

const PLACED_TILES: usize = HAS_CROSS + CELLS;
const PLACED_BLANKS: usize = PLACED_TILES + MAX_LINE_LENGTH;
const SEEN_SINGLE_TILES: usize = PLACED_BLANKS + MAX_LINE_LENGTH;
const SEEN_SINGLE_TILES_SIZE: usize = 2 * LETTERS * CELLS;

/** Moves found since the last flush. */
export const MOVES_CAPACITY: i32 = 2048;
/** f64 */
export const MOVE_POINTS: usize = SEEN_SINGLE_TILES + SEEN_SINGLE_TILES_SIZE;
/** u16 */
export const MOVE_SPANS: usize = MOVE_POINTS + 8 * MOVES_CAPACITY;
/** u8 */
export const MOVE_TILES: usize = MOVE_SPANS + 2 * MOVES_CAPACITY;

// The tables from here on are only for digraphs. Those of both directions have the leftward half first.
/** u64, like `CELL_LETTERS`, but rightwards. */
export const RIGHT_CELL_LETTERS: usize = MOVE_TILES + MAX_LINE_LENGTH * MOVES_CAPACITY;
/** u64, tiles that the perpendicular word allows, as bits. */
export const CELL_MASKS: usize = RIGHT_CELL_LETTERS + 8 * CELLS;
/** u64, for each tile, the letter that the rack runs out of together with it as a bit, or 0 if others have it too. */
export const ONLY_LETTERS: usize = CELL_MASKS + 8 * CELLS;
/** u8, letters of each tile in the order of the traversal, then 0. For both directions. */
export const TILE_LETTERS: usize = ONLY_LETTERS + 8 * LETTERS;
export const MAX_TILE_LETTERS: usize = 8;
/** u8, tiles ordered by their leading letter. For both directions. */
export const LED_TILES: usize = TILE_LETTERS + 2 * TILES * MAX_TILE_LETTERS;
/** u8, where the tiles of each leading letter start in `LED_TILES`, and where the last ones end. For both directions. */
export const LED_TILES_STARTS: usize = LED_TILES + 2 * LETTERS;
/** u8, whether a sequence in `DIGRAPH_SPELLINGS` starts with the tile. */
export const STARTS_DIGRAPH: usize = LED_TILES_STARTS + 2 * (LETTERS + 1);
/** u8, sequences of tiles that together spell a digraph, each followed by `NO_TILE`, and one more `NO_TILE`. */
export const DIGRAPH_SPELLINGS: usize = STARTS_DIGRAPH + TILES;
export const DIGRAPH_SPELLINGS_SIZE: usize = 1024;

/** Where the dictionary starts, in the format of `src/BitmapGaddag.ts`. */
export const DICTIONARY: usize = (DIGRAPH_SPELLINGS + DIGRAPH_SPELLINGS_SIZE + 7) & ~7;

let states: usize = 0;
let rootRef: i32 = 0;

let rackBlanks: i32 = 0;
let rackLetters: u64 = 0;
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

/** Reads the moves found since the last call. */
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
  memory.fill(SEEN_SINGLE_TILES, 0, SEEN_SINGLE_TILES_SIZE);
}

/** On an empty board, `ANCHORS` has just the center. */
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
 * What is left on the rack travels in parameters, because globals are in memory and parameters in registers:
 * `letters` lead the tiles left, as bits, and `tilesLeft` is how many there are, together with blanks.
 */
function generateLeft(position: i32, ref: i32, letters: u64, blanksLeft: i32, tilesLeft: i32): void {
  if (position >= 0 && isFilled(position)) {
    const nextRef = readTile(ref, position, true);

    if (nextRef != 0) {
      recordLeftIfWord(nextRef, position, tilesLeft);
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
      recordRightIfWord(nextRef, position, tilesLeft);
      generateRight(position + 1, nextRef, letters, blanksLeft, tilesLeft);
    }

    return;
  }

  if (hasArcs(ref)) {
    inline.always(placeAt(position, stateOf(ref), false, letters, blanksLeft, tilesLeft));
  }
}

/** It is inlined, with everything it calls, so that each direction gets code of its own. `bun fmt` rejects `@inline`. */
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

/** `ref` is where the leading letter leads. */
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

    if ((mask & ((<u64>1) << tile)) == 0 || (blanksLeft == 0 && load<i32>(RACK_COUNTS + ((<usize>tile) << 2)) == 0)) {
      continue;
    }

    const nextRef = readLetters(ref, lettersOf(tile, leftward) + 1);

    if (nextRef != 0) {
      const onlyLetter = load<u64>(ONLY_LETTERS + ((<usize>tile) << 3));
      inline.always(placeTile(tile, onlyLetter, position, nextRef, leftward, letters, blanksLeft, tilesLeft));
    }
  }
}

/** Places the tile from the rack, and then a blank in its place. The rack runs out of `onlyLetter` with the last one. */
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
  store<u8>(PLACED_TILES + position, <u8>tile);

  if (count > 0) {
    store<u8>(PLACED_BLANKS + position, 0);
    store<i32>(rackCount, count - 1);
    inline.always(
      afterPlacement(position, ref, leftward, count == 1 ? letters & ~onlyLetter : letters, blanksLeft, tilesLeft - 1),
    );
    store<i32>(rackCount, count);
  }

  if (blanksLeft > 0) {
    store<u8>(PLACED_BLANKS + position, 1);
    inline.always(afterPlacement(position, ref, leftward, letters, blanksLeft - 1, tilesLeft - 1));
  }
}

function afterPlacement(position: i32, ref: i32, leftward: bool, letters: u64, blanksLeft: i32, tilesLeft: i32): void {
  if (leftward) {
    recordLeftIfWord(ref, position, tilesLeft);
    generateLeft(position - 1, ref, letters, blanksLeft, tilesLeft);
  } else {
    recordRightIfWord(ref, position, tilesLeft);
    generateRight(position + 1, ref, letters, blanksLeft, tilesLeft);
  }
}

function recordLeftIfWord(ref: i32, position: i32, tilesLeft: i32): void {
  if ((ref & 1) != 0 && anchorRightOpen && position < anchorPosition && isOpen(position - 1)) {
    record(position, anchorPosition, rackTotal - tilesLeft);
  }
}

function recordRightIfWord(ref: i32, position: i32, tilesLeft: i32): void {
  if ((ref & 1) != 0 && isOpen(position + 1)) {
    record(leftMost, position, rackTotal - tilesLeft);
  }
}

function record(startPosition: i32, endPosition: i32, placedCount: i32): void {
  if (HAS_DIGRAPHS && spansDigraph(startPosition, endPosition)) {
    return;
  }

  if (placedCount == 1 && wasSeen(startPosition)) {
    return;
  }

  let mainScore: f64 = 0;
  let wordMultiplier: f64 = 1;
  let collisionsScore: f64 = 0;
  let tile = MOVE_TILES + <usize>movesCount * tilesPerMove;
  const tilesEnd = tile + tilesPerMove;

  for (let position = startPosition; position <= endPosition; ++position) {
    const cell = <usize>(lineBase + position);
    const cell4 = cell << 2;

    if (isFilled(position)) {
      mainScore += load<i32>(CELL_SCORES + cell4);
      continue;
    }

    const placedTile = <usize>load<u8>(PLACED_TILES + position);
    const isBlank = load<u8>(PLACED_BLANKS + position) != 0;
    const points = load<i32>(TILE_POINTS + (placedTile << 2));
    const requiredPoints = load<i32>(REQUIRED_POINTS + cell4);
    const isMultiplied = requiredPoints == -1 || requiredPoints == points;
    const tileScore = (isBlank ? blankScore : <f64>points) * (isMultiplied ? load<i32>(LETTER_MULTIPLIERS + cell4) : 1);
    const cellWordMultiplier = <f64>load<i32>(WORD_MULTIPLIERS + cell4);
    const code = load<u8>(TILE_CODES + placedTile);

    mainScore += tileScore;
    wordMultiplier *= cellWordMultiplier;
    store<u8>(tile++, isBlank ? code | BLANK_FLAG : code);

    if (load<u8>(HAS_CROSS + cell) != 0) {
      collisionsScore += (load<i32>(CROSS_SCORES + cell4) + tileScore) * cellWordMultiplier;
    }
  }

  while (tile < tilesEnd) {
    store<u8>(tile++, NO_TILE);
  }

  const isBingo = placedCount == rackSize;
  const points = mainScore * wordMultiplier * (isBingo ? bingoMultiplier : 1) + collisionsScore;
  store<f64>(MOVE_POINTS + ((<usize>movesCount) << 3), isBingo ? points + bingoScore : points);
  store<u16>(
    MOVE_SPANS + ((<usize>movesCount) << 1),
    <u16>(directionFlag | (line << 10) | (startPosition << 5) | endPosition),
  );
  ++movesCount;

  if (movesCount == MOVES_CAPACITY) {
    flushMoves();
  }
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

/** Both passes find the moves that place a single tile. */
function wasSeen(startPosition: i32): bool {
  let position = startPosition;

  while (isFilled(position)) {
    ++position;
  }

  const cell = <usize>load<i32>(GLOBAL_CELLS + ((<usize>(lineBase + position)) << 2));
  const tile = <usize>load<u8>(PLACED_TILES + position);
  const key = SEEN_SINGLE_TILES + 2 * (cell * LETTERS + tile) + load<u8>(PLACED_BLANKS + position);
  const seen = load<u8>(key) != 0;
  store<u8>(key, 1);
  return seen;
}

function flushMoves(): void {
  flush(movesCount);
  movesCount = 0;
}

/** Reads a tile on the board. */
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

/** Letter 64 is in no word. Shifts only use the lowest 6 bits of it, so it would pass for the separator. */
function getArc(ref: i32, letter: i32): i32 {
  if (!hasArcs(ref) || letter == 64) {
    return 0;
  }

  const state = stateOf(ref);
  const letters = load<u64>(state);
  const bit = (<u64>1) << letter;
  return (letters & bit) != 0 ? loadTarget(state, letters, bit) : 0;
}

/** Targets are in the order of letters, so this skips as many as there are lower letters. */
function loadTarget(state: usize, letters: u64, bit: u64): i32 {
  return load<i32>(state + TARGETS + ((<usize>popcnt(letters & (bit - 1))) << 2));
}

function hasArcs(ref: i32): bool {
  return ref >>> 1 != 0;
}

/** The address of a state that has arcs. */
function stateOf(ref: i32): usize {
  return states + ((<usize>(ref >>> 1)) << 2);
}

function isOpen(position: i32): bool {
  return position < 0 || position >= lineLength || !isFilled(position);
}

function isFilled(position: i32): bool {
  return load<u8>(CELL_TILES + lineBase + position) != 0;
}
