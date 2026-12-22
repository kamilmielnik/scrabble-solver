/* eslint-disable max-lines */

import { type Homography, fitHomography, invert, transform } from './homography';
import { type NeuralNetwork } from './NeuralNetwork';
import { sample, shrink } from './sampling';
import { type Coordinates, type Corners, type Grid, type Pixels } from './types';

const VIEW_SIZE = 384;
/** The network answers for every 4th pixel of its input, starting from the middle of the first 4. */
const STRIDE = 4;
const STRIDE_OFFSET = 1.5;
const OUTPUT_SIZE = VIEW_SIZE / STRIDE;
const OUTPUT_AREA = OUTPUT_SIZE * OUTPUT_SIZE;

/** Space around the board in a straightened view, as a part of the view. */
const VIEW_MARGIN = 0.1;
const STRAIGHTENING_ROUNDS = 2;

const MIN_CELLS = 8;
const MAX_CELLS = 28;

const FITTING_ROUNDS = 6;
const MIN_FITTING_POINTS = 50;
/** Points further than about this many cells away from the grid barely influence it. */
const FITTING_TOLERANCE = 0.12;

const UNIT_SQUARE: Corners = [
  [0, 0],
  [1, 0],
  [1, 1],
  [0, 1],
];

/** The first 4 outputs say how much each point looks like each corner of the board. */
const CORNER_OUTPUTS = [0, 1, 2, 3];
/**
 * How far through its cell each point is, from its left (top) side to the right (bottom) one, as an angle:
 * the output has its cosine, and the next one its sine.
 */
const PHASE_X_OUTPUT = 5;
const PHASE_Y_OUTPUT = 7;

/**
 * Finds the corners of the board and how many cells it has. It always finds something: `error` tells whether it is
 * a board, because no regular grid fits what the network sees in other images.
 */
export function locateBoard(network: NeuralNetwork, image: Pixels): Grid {
  let toImage = getWholeImageView(image);
  let output = look(network, image, toImage);
  let corners = findCorners(output, toImage);

  // Straighten the board using the corners found so far and look again.
  for (let round = 0; round < STRAIGHTENING_ROUNDS; ++round) {
    toImage = getStraightenedView(corners);
    output = look(network, image, toImage);
    corners = findCorners(output, toImage);
  }

  const toView = invert(toImage);
  const viewCorners = corners.map(([x, y]) => transform(toView, x, y)) as Corners;
  const toUnitSquare = fitHomography(viewCorners, UNIT_SQUARE);
  const columns = countCells(output, toUnitSquare, 'x');
  const rows = countCells(output, toUnitSquare, 'y');
  const fitted = fitGrid(output, viewCorners, columns, rows);

  return {
    columns,
    corners: fitted.corners.map(([x, y]) => transform(toImage, x, y)) as Corners,
    error: fitted.error,
    rows,
  };
}

export function getGridCorners(columns: number, rows: number): Corners {
  return [
    [0, 0],
    [columns, 0],
    [columns, rows],
    [0, rows],
  ];
}

function getWholeImageView({ height, width }: Pixels): Homography {
  const size = Math.max(width, height);
  const scale = size / VIEW_SIZE;
  return [scale, 0, (width - size) / 2, 0, scale, (height - size) / 2, 0, 0, 1];
}

function getStraightenedView(corners: Corners): Homography {
  const start = VIEW_MARGIN * VIEW_SIZE;
  const end = VIEW_SIZE - start;

  return fitHomography(
    [
      [start, start],
      [end, start],
      [end, end],
      [start, end],
    ],
    corners,
  );
}

function look(network: NeuralNetwork, image: Pixels, toImage: Homography): Float32Array {
  const [x, y] = transform(toImage, 0, 0);
  const [rightX, rightY] = transform(toImage, VIEW_SIZE, 0);
  const [bottomX, bottomY] = transform(toImage, 0, VIEW_SIZE);
  const area = Math.abs((rightX - x) * (bottomY - y) - (rightY - y) * (bottomX - x));
  const input = sample(shrink(image, Math.sqrt(area) / VIEW_SIZE), toImage, VIEW_SIZE);
  return network.run(input, 3, VIEW_SIZE);
}

/** Takes the average position of the best point for each corner and the points around it. */
function findCorners(output: Float32Array, toImage: Homography): Corners {
  return CORNER_OUTPUTS.map((corner) => {
    const scores = output.subarray(corner * OUTPUT_AREA, (corner + 1) * OUTPUT_AREA);
    const best = scores.indexOf(scores.reduce((max, score) => Math.max(max, score), -Infinity));
    const bestX = best % OUTPUT_SIZE;
    const bestY = Math.floor(best / OUTPUT_SIZE);
    let sumX = 0;
    let sumY = 0;
    let sum = 0;

    for (let y = Math.max(0, bestY - 2); y <= Math.min(OUTPUT_SIZE - 1, bestY + 2); ++y) {
      for (let x = Math.max(0, bestX - 2); x <= Math.min(OUTPUT_SIZE - 1, bestX + 2); ++x) {
        const weight = sigmoid(scores[y * OUTPUT_SIZE + x]) ** 2;
        sumX += weight * x;
        sumY += weight * y;
        sum += weight;
      }
    }

    return transform(toImage, toViewPosition(sumX / sum), toViewPosition(sumY / sum));
  }) as Corners;
}

/**
 * Finds the number of cells that explains best how much the phase changes between nearby points.
 * Comparing points with each other does not need precise corners.
 */
function countCells(output: Float32Array, toUnitSquare: Homography, axis: 'x' | 'y'): number {
  const phaseChanges = getPhaseChanges(output, toUnitSquare, axis);
  let bestCount = MIN_CELLS;
  let bestScore = -Infinity;

  for (let count = MIN_CELLS; count <= MAX_CELLS; ++count) {
    const score = phaseChanges.reduce((sum, { cosine, distance, sine }) => {
      const expected = 2 * Math.PI * count * distance;
      return sum + cosine * Math.cos(expected) + sine * Math.sin(expected);
    }, 0);

    if (score > bestScore) {
      bestCount = count;
      bestScore = score;
    }
  }

  return bestCount;
}

function getPhaseChanges(output: Float32Array, toUnitSquare: Homography, axis: 'x' | 'y') {
  const phaseOutput = axis === 'x' ? PHASE_X_OUTPUT : PHASE_Y_OUTPUT;
  const cosines = output.subarray(phaseOutput * OUTPUT_AREA);
  const sines = output.subarray((phaseOutput + 1) * OUTPUT_AREA);
  const changes: { cosine: number; distance: number; sine: number }[] = [];

  for (const step of [2, 7]) {
    for (let y = 4; y < OUTPUT_SIZE - 12; y += 2) {
      for (let x = 4; x < OUTPUT_SIZE - 12; x += 2) {
        const [otherX, otherY] = axis === 'x' ? [x + step, y] : [x, y + step];
        const point = transform(toUnitSquare, toViewPosition(x), toViewPosition(y));
        const other = transform(toUnitSquare, toViewPosition(otherX), toViewPosition(otherY));

        if (Math.min(...point, ...other) >= 0.01 && Math.max(...point, ...other) <= 0.99) {
          const from = y * OUTPUT_SIZE + x;
          const to = otherY * OUTPUT_SIZE + otherX;

          changes.push({
            cosine: cosines[from] * cosines[to] + sines[from] * sines[to],
            distance: axis === 'x' ? other[0] - point[0] : other[1] - point[1],
            sine: cosines[from] * sines[to] - sines[from] * cosines[to],
          });
        }
      }
    }
  }

  return changes;
}

/** Fits the grid to the phase of hundreds of points, which is far more precise than the 4 corners. */
function fitGrid(output: Float32Array, corners: Corners, columns: number, rows: number) {
  const gridCorners = getGridCorners(columns, rows);
  let toGrid = fitHomography(corners, gridCorners);
  let error = Infinity;

  for (let round = 0; round < FITTING_ROUNDS; ++round) {
    const points = getFittingPoints(output, toGrid, columns, rows);

    if (points.length < MIN_FITTING_POINTS) {
      break;
    }

    error = points.reduce((sum, { distance }) => sum + distance, 0) / points.length;
    toGrid = fitHomography(
      points.map(({ viewPosition }) => viewPosition),
      points.map(({ gridPosition }) => gridPosition),
      points.map(({ weight }) => weight),
    );
  }

  const toView = invert(toGrid);
  return { corners: gridCorners.map(([x, y]) => transform(toView, x, y)) as Corners, error };
}

/** Moves every point inside the grid to the closest position with the phase that the network sees there. */
function getFittingPoints(output: Float32Array, toGrid: Homography, columns: number, rows: number) {
  const points: { distance: number; gridPosition: Coordinates; viewPosition: Coordinates; weight: number }[] = [];

  for (let y = 0; y < OUTPUT_SIZE; y += 2) {
    for (let x = 0; x < OUTPUT_SIZE; x += 2) {
      const viewPosition: Coordinates = [toViewPosition(x), toViewPosition(y)];
      const [column, row] = transform(toGrid, ...viewPosition);

      if (column >= 0 && row >= 0 && column <= columns && row <= rows) {
        const phaseX = readPhase(output, PHASE_X_OUTPUT, y * OUTPUT_SIZE + x);
        const phaseY = readPhase(output, PHASE_Y_OUTPUT, y * OUTPUT_SIZE + x);
        const offsetX = wrap(phaseX.position - column);
        const offsetY = wrap(phaseY.position - row);
        const distance = Math.hypot(offsetX, offsetY);

        points.push({
          distance,
          gridPosition: [column + offsetX, row + offsetY],
          viewPosition,
          weight: (phaseX.strength * phaseY.strength) / (1 + (distance / FITTING_TOLERANCE) ** 2),
        });
      }
    }
  }

  return points;
}

function readPhase(output: Float32Array, phaseOutput: number, index: number) {
  const cosine = output[phaseOutput * OUTPUT_AREA + index];
  const sine = output[(phaseOutput + 1) * OUTPUT_AREA + index];
  return { position: Math.atan2(sine, cosine) / (2 * Math.PI), strength: Math.min(1, Math.hypot(cosine, sine)) };
}

function toViewPosition(outputPosition: number): number {
  return outputPosition * STRIDE + STRIDE_OFFSET;
}

function sigmoid(value: number): number {
  return 1 / (1 + Math.exp(-value));
}

/** The distance to the closest whole number, so that it does not matter which cell a phase belongs to. */
function wrap(value: number): number {
  return value - Math.round(value);
}
