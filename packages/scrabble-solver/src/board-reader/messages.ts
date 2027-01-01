import { type Letters, type Pixels, type RecognizedCell } from './recognition/types';

export interface BoardReaderRequest {
  id: number;
  image: Pixels;
  letters: Letters;
}

export type BoardReaderResponse =
  /** No cells: there is no board in the image. */
  | { cells: RecognizedCell[][] | undefined; id: number; outcome: 'answered' }
  /** The networks could not be downloaded, or an internal error. */
  | { id: number; outcome: 'failed' };
