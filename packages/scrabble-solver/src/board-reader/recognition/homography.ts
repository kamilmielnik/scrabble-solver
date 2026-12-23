import { type Coordinates } from './types';

/** A perspective transformation: a 3x3 matrix, row by row. */
export type Homography = number[];

export function transform(matrix: Homography, x: number, y: number): Coordinates {
  const w = matrix[6] * x + matrix[7] * y + matrix[8];
  return [(matrix[0] * x + matrix[1] * y + matrix[2]) / w, (matrix[3] * x + matrix[4] * y + matrix[5]) / w];
}

/**
 * Finds the transformation that takes every point of `from` to the same point of `to`.
 * It is exact for 4 points, and the (weighted) least squares fit for more.
 */
export function fitHomography(from: Coordinates[], to: Coordinates[], weights?: number[]): Homography {
  const normalizeFrom = createNormalization(from);
  const normalizeTo = createNormalization(to);
  const equations = Array.from({ length: 8 }, () => Array.from({ length: 9 }, () => 0));

  const addEquation = (equation: number[], weight: number) => {
    for (let row = 0; row < 8; ++row) {
      for (let column = 0; column < 9; ++column) {
        equations[row][column] += weight * equation[row] * equation[column];
      }
    }
  };

  from.forEach((point, index) => {
    const [x, y] = transform(normalizeFrom, ...point);
    const [u, v] = transform(normalizeTo, ...to[index]);
    const weight = weights ? weights[index] : 1;
    addEquation([x, y, 1, 0, 0, 0, -u * x, -u * y, u], weight);
    addEquation([0, 0, 0, x, y, 1, -v * x, -v * y, v], weight);
  });

  return multiply(multiply(invert(normalizeTo), [...solveEquations(equations), 1]), normalizeFrom);
}

export function multiply(a: Homography, b: Homography): Homography {
  return Array.from({ length: 9 }, (_, index) => {
    const row = 3 * Math.floor(index / 3);
    const column = index % 3;
    return a[row] * b[column] + a[row + 1] * b[column + 3] + a[row + 2] * b[column + 6];
  });
}

export function invert([a, b, c, d, e, f, g, h, i]: Homography): Homography {
  const first = e * i - f * h;
  const second = f * g - d * i;
  const third = d * h - e * g;
  const determinant = a * first + b * second + c * third;

  return [
    first,
    c * h - b * i,
    b * f - c * e,
    second,
    a * i - c * g,
    c * d - a * f,
    third,
    b * g - a * h,
    a * e - b * d,
  ].map((value) => value / determinant);
}

/** Moves the points around 0 and scales them to about 1, so that the equations do not lose precision. */
function createNormalization(points: Coordinates[]): Homography {
  const centerX = points.reduce((sum, [x]) => sum + x, 0) / points.length;
  const centerY = points.reduce((sum, [, y]) => sum + y, 0) / points.length;
  const size = points.reduce((sum, [x, y]) => sum + Math.hypot(x - centerX, y - centerY), 0) / points.length;
  return [1 / size, 0, -centerX / size, 0, 1 / size, -centerY / size, 0, 0, 1];
}

/** Gauss-Jordan elimination. The last column holds the right side of the equations. */
function solveEquations(equations: number[][]): number[] {
  const rows = equations.map((row) => [...row]);

  for (let index = 0; index < rows.length; ++index) {
    let pivot = index;

    for (let row = index + 1; row < rows.length; ++row) {
      if (Math.abs(rows[row][index]) > Math.abs(rows[pivot][index])) {
        pivot = row;
      }
    }

    [rows[index], rows[pivot]] = [rows[pivot], rows[index]];

    rows.forEach((row, rowIndex) => {
      if (rowIndex !== index) {
        const factor = row[index] / rows[index][index];

        for (let column = index; column < row.length; ++column) {
          row[column] -= factor * rows[index][column];
        }
      }
    });
  }

  return rows.map((row, index) => row[row.length - 1] / row[index]);
}
