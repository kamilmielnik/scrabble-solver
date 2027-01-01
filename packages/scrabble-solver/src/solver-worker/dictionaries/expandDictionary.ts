import { Gaddag } from '@kamilmielnik/gaddag';
import { packGaddag } from '@scrabble-solver/solver';

/**
 * Compact bytes can spell exponentially more words than their size suggests. The largest dictionary (Polish) has 3.3M
 * words with 37M letters in total, and takes 4.8M arcs. The letters bound the build time, and the arcs bound the memory.
 */
const MAX_WORDS = 5_000_000;
const MAX_LETTERS = 50_000_000;
const MAX_ARCS = 7_000_000;

/**
 * Turns a downloaded dictionary into the format `getGaddag` reads instantly.
 * Takes seconds for the largest dictionaries, and throws on malformed bytes.
 */
export function expandDictionary(compact: ArrayBuffer): Uint8Array<ArrayBuffer> {
  return packGaddag(Gaddag.deserializeCompact(new Uint8Array(compact), MAX_WORDS, MAX_LETTERS, MAX_ARCS));
}
