import { type Color } from './separateBlanks';

interface Cell {
  color: Color;
  probabilities: number[];
  usedBlankScore: number;
}

interface Indices {
  blankIndex: number;
  emptyIndex: number;
}

/** How sure the network has to be. Tuned on screenshots of games: points that are hard to read score up to about 2. */
const MIN_SCORE = 3;

/** Even a board with a few tiles can have this many used blanks. */
const MIN_BLANKS_LIMIT = 2;

/** Of all letters on the board. */
const MAX_BLANKS_SHARE = 0.3;

/** How colorful a tile is, from 0 for gray to 1. Blanks score up to 0.01, and other tiles of Literaki at least 0.34. */
const MAX_GRAY_COLORFULNESS = 0.1;

/** How colorful tiles have to be on average, to tell that gray ones are special. */
const MIN_COLORFULNESS = 0.3;

/**
 * Games mark letters on used blanks, most often by leaving out their points. But some games never show any points, and
 * then most letters look like used blanks, even if not certainly. A board cannot have that many, so only the color can
 * tell: Literaki has a color for every number of points, and gray blanks.
 */
export function findUsedBlanks<T extends Cell>(cells: T[], { blankIndex, emptyIndex }: Indices): Set<T> {
  const letters = cells.filter(({ probabilities }) => probabilities[blankIndex] + probabilities[emptyIndex] < 0.5);
  const suspects = letters.filter(({ usedBlankScore }) => usedBlankScore > 0);
  const limit = Math.max(MIN_BLANKS_LIMIT, letters.length * MAX_BLANKS_SHARE);

  if (suspects.length <= limit) {
    return new Set(suspects.filter(({ usedBlankScore }) => usedBlankScore > MIN_SCORE));
  }

  const grayLetters = findGrayLetters(letters);
  return new Set(grayLetters.length > limit ? [] : grayLetters);
}

function findGrayLetters<T extends Cell>(letters: T[]): T[] {
  const colorfulness = letters.map(({ color }) => getColorfulness(color)).sort((a, b) => a - b);
  const median = colorfulness[Math.floor(colorfulness.length / 2)];

  if (median < MIN_COLORFULNESS) {
    return [];
  }

  return letters.filter(({ color }) => getColorfulness(color) < MAX_GRAY_COLORFULNESS);
}

function getColorfulness(color: Color): number {
  return Math.max(...color) - Math.min(...color);
}
