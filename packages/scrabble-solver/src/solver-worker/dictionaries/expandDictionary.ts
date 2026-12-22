import { Gaddag } from '@kamilmielnik/gaddag';

/**
 * Compact bytes can spell exponentially more words than their size suggests. The largest dictionary (Polish) has 3.2M.
 */
const MAX_WORDS = 5_000_000;

/**
 * Turns a downloaded dictionary into the format `getGaddag` reads instantly.
 * Takes seconds for the largest dictionaries, and throws on malformed bytes.
 */
export function expandDictionary(compact: ArrayBuffer): Uint8Array<ArrayBuffer> {
  return Gaddag.deserializeCompact(new Uint8Array(compact), MAX_WORDS).serialize() as Uint8Array<ArrayBuffer>;
}
