/** Red, green, blue and alpha bytes of every pixel, like `ImageData`. */
export interface Pixels {
  data: Uint8ClampedArray;
  height: number;
  width: number;
}

export type Coordinates = [x: number, y: number];

/** The corners of a board, starting from the top left one, clockwise. */
export type Corners = [Coordinates, Coordinates, Coordinates, Coordinates];

export interface Grid {
  columns: number;
  corners: Corners;
  /** Average distance between the fitted grid and the lines that the network sees, in cells. */
  error: number;
  rows: number;
}

/** The uppercase letters and digraphs of a language. */
export interface Letters {
  /** Letters without a tile, which only a used blank can show. */
  blankOnly: string[];
  tiles: string[];
}

export interface RecognizedCell {
  confidence: number;
  /** Whether the letter is on a used blank. Only games mark them, on real tiles a used blank is a `BLANK_TILE`. */
  isUsedBlank: boolean;
  /** An uppercase tile, `EMPTY` or `BLANK_TILE`. */
  value: string;
}
