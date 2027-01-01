/* eslint-disable no-bitwise */
import { type Gaddag, LAST_ARC_FLAG, LETTER_MASK } from '@kamilmielnik/gaddag';

import { BITMAP_MAGIC, HEADER_LENGTH } from './BitmapGaddag';

/** Copies, because reading imported constants for each of millions of arcs is slow. */
const LAST_ARC = LAST_ARC_FLAG;
const LETTER = LETTER_MASK;

/**
 * Turns a dictionary into the format of `BitmapGaddag`, which `loadGaddag` reads the fastest. It takes up to about 0.1 s
 * for the largest dictionaries, and several times longer on slow phones, so keep the result.
 */
export function packGaddag({ arcLabels, arcTargets, charCodes, rootRef }: Gaddag): Uint8Array<ArrayBuffer> {
  const { length } = arcLabels;
  // Index 0 is left out both here and in the arcs.
  const statesLength = length + 2 * countStates(arcLabels);
  const words = new Int32Array(HEADER_LENGTH + charCodes.length + statesLength);
  const states = words.subarray(HEADER_LENGTH + charCodes.length);
  /** Indices of states by their first arcs. The last one is where another state would start. */
  const stateByArc = new Int32Array(length + 1);
  let state = 1;
  let target = state + 2;
  stateByArc[1] = state;

  // States come after those that their arcs lead to, so these already have their indices.
  for (let arc = 1; arc < length; ++arc) {
    const letter = arcLabels[arc] & LETTER;
    const ref = arcTargets[arc];
    // Shifts only use the lowest 5 bits of the letter.
    states[letter < 32 ? state : state + 1] |= 1 << letter;
    states[target++] = (stateByArc[ref >>> 1] << 1) | (ref & 1);

    if (arcLabels[arc] >= LAST_ARC) {
      state = target;
      target += 2;
      stateByArc[arc + 1] = state;
    }
  }

  words.set([BITMAP_MAGIC, charCodes.length, statesLength, stateByArc[rootRef >>> 1] << 1]);
  words.set(charCodes, HEADER_LENGTH);
  return new Uint8Array(words.buffer);
}

function countStates(arcLabels: Uint8Array): number {
  let count = 0;

  for (let arc = 1; arc < arcLabels.length; ++arc) {
    count += arcLabels[arc] >= LAST_ARC ? 1 : 0;
  }

  return count;
}
