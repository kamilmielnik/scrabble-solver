interface Cell {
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

/**
 * Games mark letters on used blanks, most often by leaving out their points. But some games never show any points, and
 * then most letters look like used blanks, even if not certainly. A board cannot have that many, so there are none.
 */
export function findUsedBlanks<T extends Cell>(cells: T[], { blankIndex, emptyIndex }: Indices): Set<T> {
  const letters = cells.filter(({ probabilities }) => probabilities[blankIndex] + probabilities[emptyIndex] < 0.5);
  const suspects = letters.filter(({ usedBlankScore }) => usedBlankScore > 0);
  const limit = Math.max(MIN_BLANKS_LIMIT, letters.length * MAX_BLANKS_SHARE);

  return new Set(suspects.length > limit ? [] : suspects.filter(({ usedBlankScore }) => usedBlankScore > MIN_SCORE));
}
