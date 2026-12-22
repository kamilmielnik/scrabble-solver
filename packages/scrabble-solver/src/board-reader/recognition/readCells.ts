import { BLANK_TILE, EMPTY } from './constants';
import { fitHomography, multiply } from './homography';
import { getGridCorners } from './locateBoard';
import { type NeuralNetwork } from './NeuralNetwork';
import { sample, shrink } from './sampling';
import { type Color, getBackgroundColor, separateBlanks } from './separateBlanks';
import { type Corners, type Grid, type Pixels, type RecognizedCell } from './types';

const CROP_SIZE = 40;
/** The network sees a bit more than the cell, because tiles are often not exactly in the middle of it. */
const CELLS_PER_CROP = 1.3;

const MAX_ORIENTATION_CELLS = 60;
const MIN_ORIENTATION_SCORE = 3;
/** How much better the board has to read when it is turned. */
const MIN_ORIENTATION_GAIN = 1.05;

interface Crop {
  color: Color;
  pixels: Float32Array;
  /** Probability of every class of the network. */
  probabilities: number[];
  x: number;
  y: number;
}

/**
 * Reads every cell of the board, and turns the board the right way up.
 * `alphabet` has uppercase tiles. Other letters are ignored, so that "O" is never read as "Ó" in English.
 */
export function readCells(network: NeuralNetwork, image: Pixels, grid: Grid, alphabet: string[]): RecognizedCell[][] {
  const { classes } = network;
  const isAllowed = classes.map((name) => name === EMPTY || name === BLANK_TILE || alphabet.includes(name));
  const read = (pixels: Float32Array) => getProbabilities(network.run(pixels, 3, CROP_SIZE), isAllowed);
  const letters = classes.flatMap((name, index) => (name === EMPTY || name === BLANK_TILE ? [] : [index]));
  const blankIndex = classes.indexOf(BLANK_TILE);
  const emptyIndex = classes.indexOf(EMPTY);

  let crops = cropCells(image, grid).map(({ pixels, x, y }): Crop => {
    return { color: getBackgroundColor(pixels), pixels, probabilities: read(pixels), x, y };
  });
  const turns = findOrientation(crops, read, { emptyIndex, letters });

  if (turns > 0) {
    crops = crops.map((crop) => ({ ...crop, probabilities: read(turn(crop.pixels, turns)) }));
  }

  separateBlanks(crops, { blankIndex, emptyIndex });

  const rows = turns % 2 === 0 ? grid.rows : grid.columns;
  const cells: RecognizedCell[][] = Array.from({ length: rows }, () => []);

  for (const { probabilities, x, y } of crops) {
    const confidence = Math.max(...probabilities);
    const [turnedX, turnedY] = turnPosition(x, y, grid, turns);
    cells[turnedY][turnedX] = { confidence, value: classes[probabilities.indexOf(confidence)] };
  }

  return cells;
}

function cropCells(image: Pixels, { columns, corners, rows }: Grid) {
  const toImage = fitHomography(getGridCorners(columns, rows), corners);
  const cellSize = Math.sqrt(getArea(corners) / (columns * rows));
  const scale = CELLS_PER_CROP / CROP_SIZE;
  const shrunk = shrink(image, cellSize * scale);

  return Array.from({ length: columns * rows }, (_, index) => {
    const x = index % columns;
    const y = Math.floor(index / columns);
    const left = x + 0.5 - CELLS_PER_CROP / 2;
    const top = y + 0.5 - CELLS_PER_CROP / 2;
    const toGrid = [scale, 0, left, 0, scale, top, 0, 0, 1];
    return { pixels: sample(shrunk, multiply(toImage, toGrid), CROP_SIZE), x, y };
  });
}

/**
 * Finds how many times the board has to be turned by 90° counterclockwise. Boards are symmetrical, so only the letters
 * tell which way is up: some turn into other letters the wrong way up, but most turn into something unreadable.
 */
function findOrientation(
  crops: Crop[],
  read: (pixels: Float32Array) => number[],
  { emptyIndex, letters }: { emptyIndex: number; letters: number[] },
): number {
  const tiles = crops.filter(({ probabilities }) => probabilities[emptyIndex] < 0.97);
  const step = Math.ceil(tiles.length / MAX_ORIENTATION_CELLS);
  const sampledTiles = tiles.filter((_, index) => index % step === 0);

  const scores = [0, 1, 2, 3].map((turns) => {
    return sampledTiles.reduce((sum, { pixels, probabilities }) => {
      const turned = turns === 0 ? probabilities : read(turn(pixels, turns));
      return sum + Math.max(...letters.map((index) => turned[index])) ** 2;
    }, 0);
  });

  const bestScore = Math.max(...scores);
  const isCertain = bestScore >= MIN_ORIENTATION_SCORE && bestScore >= scores[0] * MIN_ORIENTATION_GAIN;
  return isCertain ? scores.indexOf(bestScore) : 0;
}

/** Turns a crop by 90° counterclockwise, the given number of times. */
function turn(pixels: Float32Array, turns: number): Float32Array {
  let turned = pixels;

  for (let index = 0; index < turns; ++index) {
    const source = turned;

    turned = source.map((_, target) => {
      const channel = Math.floor(target / (CROP_SIZE * CROP_SIZE));
      const y = Math.floor(target / CROP_SIZE) % CROP_SIZE;
      const x = target % CROP_SIZE;
      return source[(channel * CROP_SIZE + x) * CROP_SIZE + CROP_SIZE - 1 - y];
    });
  }

  return turned;
}

function turnPosition(x: number, y: number, { columns, rows }: Grid, turns: number): [x: number, y: number] {
  const positions: [x: number, y: number][] = [
    [x, y],
    [y, columns - 1 - x],
    [columns - 1 - x, rows - 1 - y],
    [rows - 1 - y, x],
  ];

  return positions[turns];
}

function getProbabilities(scores: Float32Array, isAllowed: boolean[]): number[] {
  const max = scores.reduce((result, score, index) => (isAllowed[index] ? Math.max(result, score) : result), -Infinity);
  const exponents = Array.from(scores, (score, index) => (isAllowed[index] ? Math.exp(score - max) : 0));
  const sum = exponents.reduce((result, exponent) => result + exponent, 0);
  return exponents.map((exponent) => exponent / sum);
}

function getArea(corners: Corners): number {
  const doubledArea = corners.reduce((sum, [x, y], index) => {
    const [nextX, nextY] = corners[(index + 1) % corners.length];
    return sum + x * nextY - nextX * y;
  }, 0);

  return Math.abs(doubledArea) / 2;
}
