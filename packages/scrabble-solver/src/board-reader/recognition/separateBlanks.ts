/** Red, green and blue, from -0.5 to 0.5. */
export type Color = number[];

interface Cell {
  color: Color;
  probabilities: number[];
}

interface Indices {
  blankIndex: number;
  emptyIndex: number;
}

/** The part of a crop left out on each side to get the color of the background, without the neighboring cells. */
const COLOR_MARGIN = 0.24;

/** How much the color matters compared to what the network says. Tuned on photos of real boards. */
const COLOR_WEIGHT = 4;

/** Colors closer than this look the same. */
const SAME_COLOR_DISTANCE = 0.03;

/** The distance between tiles and squares to assume when the board has no empty squares to compare with. */
const DEFAULT_EMPTY_DISTANCE = 0.2;

/**
 * A blank and an empty square can look the same on their own, but the tiles of one board share a color.
 * So the colors of the letters and of the squares that are certainly empty decide between the two.
 * Changes the probabilities in place.
 */
export function separateBlanks(cells: Cell[], { blankIndex, emptyIndex }: Indices): void {
  const getUnlettered = ({ probabilities }: Cell) => probabilities[blankIndex] + probabilities[emptyIndex];
  const letters = cells.filter((cell) => getUnlettered(cell) < 0.1).map(({ color }) => color);
  const empties = cells.filter(({ probabilities }) => probabilities[emptyIndex] > 0.9).map(({ color }) => color);
  const hasEmpties = empties.length > 2;
  // Some programs print letters directly on the squares. They have no blank tiles.
  const lettersOnSquares = letters.filter((color) => hasEmpties && getDistance(color, empties) < SAME_COLOR_DISTANCE);
  const canHaveBlanks = letters.length > 1 && lettersOnSquares.length <= letters.length / 2;

  for (const cell of cells) {
    const { color, probabilities } = cell;
    const unlettered = getUnlettered(cell);

    if (unlettered >= 0.5) {
      const share = canHaveBlanks ? getBlankShare(cell, { blankIndex, emptyIndex }, getEvidence(color)) : 0;
      probabilities[blankIndex] = unlettered * share;
      probabilities[emptyIndex] = unlettered * (1 - share);
    }
  }

  /** From -1 for the color of a square to 1 for the color of a tile. */
  function getEvidence(color: Color): number {
    const toLetters = getDistance(color, letters);
    const toEmpties = hasEmpties ? getDistance(color, empties) : DEFAULT_EMPTY_DISTANCE;
    return (toEmpties - toLetters) / (toEmpties + toLetters + SAME_COLOR_DISTANCE);
  }
}

/** The median color of the middle of a crop. A letter covers less than half of it. */
export function getBackgroundColor(pixels: Float32Array): Color {
  const area = pixels.length / 3;
  const size = Math.sqrt(area);
  const start = Math.round(size * COLOR_MARGIN);
  const end = size - start;

  return [0, 1, 2].map((channel) => {
    const rows = Array.from({ length: end - start }, (_, index) => {
      const row = channel * area + (start + index) * size;
      return Array.from(pixels.subarray(row + start, row + end));
    });
    const values = rows.flat().sort((a, b) => a - b);
    return values[Math.floor(values.length / 2)];
  });
}

function getBlankShare({ probabilities }: Cell, { blankIndex, emptyIndex }: Indices, evidence: number): number {
  const blank = (probabilities[blankIndex] + 1e-3) * Math.exp(COLOR_WEIGHT * evidence);
  const empty = (probabilities[emptyIndex] + 1e-3) * Math.exp(-COLOR_WEIGHT * evidence);
  return blank / (blank + empty);
}

/** The distance to the third closest color, so that one or two misread cells do not matter. */
function getDistance(color: Color, colors: Color[]): number {
  const distances = colors.map((other) => Math.hypot(...other.map((value, index) => value - color[index])));
  distances.sort((a, b) => a - b);
  return distances[Math.min(2, distances.length - 1)];
}
