import { Gaddag } from '@kamilmielnik/gaddag';

/**
 * Compact bytes can spell exponentially more words than their size suggests. The largest dictionary (Polish) has 3.3M
 * words with 37M letters in total. Build time and memory can grow with the letters, so limiting words is not enough.
 */
const MAX_WORDS = 5_000_000;
const MAX_LETTERS = 50_000_000;

/**
 * Turns a downloaded dictionary into the format `getGaddag` reads instantly.
 * Takes seconds for the largest dictionaries, and throws on malformed bytes.
 */
export function expandDictionary(compact: ArrayBuffer): Uint8Array<ArrayBuffer> {
  const gaddag = Gaddag.deserializeCompact(new Uint8Array(compact), MAX_WORDS, MAX_LETTERS);
  return gaddag.serialize() as Uint8Array<ArrayBuffer>;
}
