import { type Board, type Config } from '@scrabble-solver/types';

import { BoardImageError } from './BoardImageError';
import { recognizeInWorker } from './client';
import { createBoard } from './createBoard';
import { readImage } from './readImage';

/**
 * Reads the board of the given game and language from an image. Everything happens in the browser: a web worker runs
 * two small neural networks, downloaded when the first image is read. Rejects with a `BoardImageError`.
 */
export async function readBoard(image: Blob, config: Config): Promise<Board> {
  const pixels = await readImage(image);
  const alphabet = config.alphabet.map((character) => character.toLocaleUpperCase(config.locale));
  const cells = await recognizeInWorker(pixels, alphabet);

  if (!cells) {
    throw new BoardImageError('not-found');
  }

  return createBoard(cells, config);
}
