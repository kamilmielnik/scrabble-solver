import { BLANK_TILE, EMPTY } from './constants';
import { findUsedBlanks } from './findUsedBlanks';
import { fitHomography, multiply } from './homography';
import { getGridCorners } from './locateBoard';
import { type NeuralNetwork } from './NeuralNetwork';
import { sample, shrink } from './sampling';
import { type Color, getBackgroundColor, getEdgeColor, separateBlanks } from './separateBlanks';
import { type Corners, type Grid, type Letters, type Pixels, type RecognizedCell } from './types';

const CROP_SIZE = 40;
/** The network sees a bit more than the cell, because tiles are often not exactly in the middle of it. */
const CELLS_PER_CROP = 1.3;

const MAX_ORIENTATION_CELLS = 60;
const MIN_ORIENTATION_SCORE = 3;
/** How much better the board has to read when it is turned. */
const MIN_ORIENTATION_GAIN = 1.05;

interface Reading {
  /** Probability of every class of the network. */
  probabilities: number[];
  /** What the network returned for every class, also for letters that have no tile. */
  scores: Float32Array;
  /** The higher, the more certain the network is that the letter is on a used blank. */
  usedBlankScore: number;
}

interface Crop extends Reading {
  color: Color;
  edgeColor: Color;
  pixels: Float32Array;
  x: number;
  y: number;
}

/**
 * Reads every cell of the board, and turns the board the right way up.
 * Other letters than the given ones are ignored, so that "O" is never read as "Ó" in English. Letters without a tile
 * are considered only on used blanks, so that "O" is not read as "Ö" in Norwegian either.
 */
export function readCells(network: NeuralNetwork, image: Pixels, grid: Grid, letters: Letters): RecognizedCell[][] {
  const { classes } = network;
  const isAllowed = classes.map((name) => name === EMPTY || name === BLANK_TILE || letters.tiles.includes(name));
  const isAllowedOnUsedBlank = classes.map((name) => letters.tiles.includes(name) || letters.blankOnly.includes(name));
  const read = (pixels: Float32Array): Reading => {
    const scores = network.run(pixels, 3, CROP_SIZE);
    return { probabilities: getProbabilities(scores, isAllowed), scores, usedBlankScore: scores[classes.length] };
  };
  const letterIndices = classes.flatMap((name, index) => (name === EMPTY || name === BLANK_TILE ? [] : [index]));
  const indices = { blankIndex: classes.indexOf(BLANK_TILE), emptyIndex: classes.indexOf(EMPTY) };

  let crops = cropCells(image, grid).map(({ pixels, x, y }): Crop => {
    return { ...read(pixels), color: getBackgroundColor(pixels), edgeColor: getEdgeColor(pixels), pixels, x, y };
  });
  const turns = findOrientation(crops, read, { ...indices, letterIndices });

  if (turns > 0) {
    crops = crops.map((crop) => ({ ...crop, ...read(turn(crop.pixels, turns)) }));
  }

  separateBlanks(crops, indices);
  const usedBlanks = findUsedBlanks(crops, indices);

  const rows = turns % 2 === 0 ? grid.rows : grid.columns;
  const cells: RecognizedCell[][] = Array.from({ length: rows }, () => []);

  for (const crop of crops) {
    const { x, y } = crop;
    const isUsedBlank = usedBlanks.has(crop);
    const probabilities = isUsedBlank ? getProbabilities(crop.scores, isAllowedOnUsedBlank) : crop.probabilities;
    const confidence = Math.max(...probabilities);
    const [turnedX, turnedY] = turnPosition(x, y, grid, turns);
    const value = classes[probabilities.indexOf(confidence)];
    cells[turnedY][turnedX] = { confidence, isUsedBlank, value };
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
  read: (pixels: Float32Array) => Reading,
  { emptyIndex, letterIndices }: { emptyIndex: number; letterIndices: number[] },
): number {
  const tiles = crops.filter(({ probabilities }) => probabilities[emptyIndex] < 0.97);
  const step = Math.ceil(tiles.length / MAX_ORIENTATION_CELLS);
  const sampledTiles = tiles.filter((_, index) => index % step === 0);

  const scores = [0, 1, 2, 3].map((turns) => {
    return sampledTiles.reduce((sum, { pixels, probabilities }) => {
      const turned = turns === 0 ? probabilities : read(turn(pixels, turns)).probabilities;
      return sum + Math.max(...letterIndices.map((index) => turned[index])) ** 2;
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
