import { type Pixels, type RecognizedCell } from './recognition/types';

export interface BoardReaderRequest {
  /** Uppercase tiles of the language. */
  alphabet: string[];
  id: number;
  image: Pixels;
}

export type BoardReaderResponse =
  /** No cells: there is no board in the image. */
  | { cells: RecognizedCell[][] | undefined; id: number; outcome: 'answered' }
  /** The networks could not be downloaded, or an internal error. */
  | { id: number; outcome: 'failed' };
