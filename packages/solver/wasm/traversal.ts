/**
 * The traversal and the scoring of `src/MoveGenerator.ts` in AssemblyScript, for alphabets in which every tile is a
 * single letter. Function names match, and both must find the same moves. `bun run build:wasm` compiles it.
 *
 * Exported constants are addresses of tables that `src/WasmTraversal.ts` fills. Tables of cells have room for
 * 32x32 boards and are indexed by line * lineLength + position. Tables of letters are indexed by GADDAG letters.
 */
const CELLS: usize = 1024;
const LETTERS: usize = 64;
const MAX_LINE_LENGTH: usize = 32;

const LAST_ARC_FLAG: i32 = 128;
const LETTER_MASK: i32 = 63;
const SEPARATOR: i32 = 0;
const BLANK_FLAG: u8 = 128;
const NO_TILE: u8 = 255;

// 8-byte tables come first, then 4-byte ones, so that all of them are aligned. Address 0 is left out.
/** u64, letters that the perpendicular word allows, as bits. */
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
export const LETTER_POINTS: usize = RACK_COUNTS + 4 * LETTERS;
/** u8, tile codes. */
export const LETTER_TILES: usize = LETTER_POINTS + 4 * LETTERS;
/** u8, letters of tiles on the board, 0 on empty cells. */
export const CELL_TILES: usize = LETTER_TILES + LETTERS;
/** u8 */
export const ANCHORS: usize = CELL_TILES + CELLS;
/** u8 */
export const HAS_CROSS: usize = ANCHORS + CELLS;

const PLACED_LETTERS: usize = HAS_CROSS + CELLS;
const PLACED_BLANKS: usize = PLACED_LETTERS + MAX_LINE_LENGTH;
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
/** Where the serialized dictionary starts. */
export const DICTIONARY: usize = MOVE_TILES + MAX_LINE_LENGTH * MOVES_CAPACITY;

let arcLabels: usize = 0;
let arcTargets: usize = 0;
let rootRef: i32 = 0;

let blanksLeft: i32 = 0;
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
let placedCount: i32 = 0;
let movesCount: i32 = 0;

/** Reads the moves found since the last call. */
declare function flush(count: i32): void;

export function setDictionary(labels: usize, targets: usize, root: i32): void {
  arcLabels = labels;
  arcTargets = targets;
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
  blanksLeft = blanks;
  rackLetters = ((<u64>lettersHi) << 32) | <u64>lettersLo;
  rackTotal = total;
  rackSize = size;
  blankScore = pointsOfBlank;
  bingoScore = scoreOfBingo;
  bingoMultiplier = multiplierOfBingo;
  tilesPerMove = tiles;
  placedCount = 0;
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

      generateLeft(position, rootRef);
    }
  }

  flushMoves();
}

function generateLeft(position: i32, ref: i32): void {
  if (position >= 0 && isFilled(position)) {
    const nextRef = getArc(ref, load<u8>(CELL_TILES + lineBase + position));

    if (nextRef != 0) {
      recordLeftIfWord(nextRef, position);
      generateLeft(position - 1, nextRef);
    }

    return;
  }

  const firstArc = ref >>> 1;

  if (firstArc == 0) {
    return;
  }

  if ((load<u8>(arcLabels + firstArc) & LETTER_MASK) == SEPARATOR) {
    leftMost = position + 1;
    generateRight(anchorPosition + 1, load<i32>(arcTargets + ((<usize>firstArc) << 2)));
  }

  if (position >= 0 && (position == anchorPosition || anchorPosition - position <= limit)) {
    placeAt(position, firstArc, true);
  }
}

function generateRight(position: i32, ref: i32): void {
  if (position >= lineLength) {
    return;
  }

  if (isFilled(position)) {
    const nextRef = getArc(ref, load<u8>(CELL_TILES + lineBase + position));

    if (nextRef != 0) {
      recordRightIfWord(nextRef, position);
      generateRight(position + 1, nextRef);
    }

    return;
  }

  if (ref >>> 1 != 0) {
    placeAt(position, ref >>> 1, false);
  }
}

function placeAt(position: i32, firstArc: i32, leftward: bool): void {
  if (placedCount >= rackTotal) {
    return;
  }

  const hasBlank = blanksLeft > 0;
  const allowed =
    load<u64>(CELL_LETTERS + ((<usize>(lineBase + position)) << 3)) & (hasBlank ? u64.MAX_VALUE : rackLetters);

  if (allowed == 0) {
    return;
  }

  for (let arc = <usize>firstArc; ; ++arc) {
    const label = <i32>load<u8>(arcLabels + arc);
    const letter = label & LETTER_MASK;
    const bit = (<u64>1) << letter;

    if ((allowed & bit) != 0) {
      const nextRef = load<i32>(arcTargets + (arc << 2));
      const rackCount = RACK_COUNTS + ((<usize>letter) << 2);
      const count = load<i32>(rackCount);
      store<u8>(PLACED_LETTERS + position, <u8>letter);
      ++placedCount;

      if (count > 0) {
        store<u8>(PLACED_BLANKS + position, 0);
        store<i32>(rackCount, count - 1);
        rackLetters = count == 1 ? rackLetters & ~bit : rackLetters;
        afterPlacement(position, nextRef, leftward);
        store<i32>(rackCount, count);
        rackLetters |= bit;
      }

      if (hasBlank) {
        store<u8>(PLACED_BLANKS + position, 1);
        --blanksLeft;
        afterPlacement(position, nextRef, leftward);
        ++blanksLeft;
      }

      --placedCount;
    }

    if (label >= LAST_ARC_FLAG) {
      return;
    }
  }
}

function afterPlacement(position: i32, ref: i32, leftward: bool): void {
  if (leftward) {
    recordLeftIfWord(ref, position);
    generateLeft(position - 1, ref);
  } else {
    recordRightIfWord(ref, position);
    generateRight(position + 1, ref);
  }
}

function recordLeftIfWord(ref: i32, position: i32): void {
  if ((ref & 1) != 0 && anchorRightOpen && position < anchorPosition && isOpen(position - 1)) {
    record(position, anchorPosition);
  }
}

function recordRightIfWord(ref: i32, position: i32): void {
  if ((ref & 1) != 0 && isOpen(position + 1)) {
    record(leftMost, position);
  }
}

function record(startPosition: i32, endPosition: i32): void {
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

    const letter = <usize>load<u8>(PLACED_LETTERS + position);
    const isBlank = load<u8>(PLACED_BLANKS + position) != 0;
    const points = load<i32>(LETTER_POINTS + (letter << 2));
    const requiredPoints = load<i32>(REQUIRED_POINTS + cell4);
    const isMultiplied = requiredPoints == -1 || requiredPoints == points;
    const tileScore = (isBlank ? blankScore : <f64>points) * (isMultiplied ? load<i32>(LETTER_MULTIPLIERS + cell4) : 1);
    const cellWordMultiplier = <f64>load<i32>(WORD_MULTIPLIERS + cell4);
    const code = load<u8>(LETTER_TILES + letter);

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

/** Both passes find the moves that place a single tile. */
function wasSeen(startPosition: i32): bool {
  let position = startPosition;

  while (isFilled(position)) {
    ++position;
  }

  const cell = <usize>load<i32>(GLOBAL_CELLS + ((<usize>(lineBase + position)) << 2));
  const letter = <usize>load<u8>(PLACED_LETTERS + position);
  const key = SEEN_SINGLE_TILES + 2 * (cell * LETTERS + letter) + load<u8>(PLACED_BLANKS + position);
  const seen = load<u8>(key) != 0;
  store<u8>(key, 1);
  return seen;
}

function flushMoves(): void {
  flush(movesCount);
  movesCount = 0;
}

/** Labels of last arcs are above every letter, so the scan also stops at the end of the state. */
function getArc(ref: i32, letter: i32): i32 {
  let arc = <usize>(ref >>> 1);

  if (arc == 0) {
    return 0;
  }

  while (<i32>load<u8>(arcLabels + arc) < letter) {
    ++arc;
  }

  return (load<u8>(arcLabels + arc) & LETTER_MASK) == letter ? load<i32>(arcTargets + (arc << 2)) : 0;
}

function isOpen(position: i32): bool {
  return position < 0 || position >= lineLength || !isFilled(position);
}

function isFilled(position: i32): bool {
  return load<u8>(CELL_TILES + lineBase + position) != 0;
}
