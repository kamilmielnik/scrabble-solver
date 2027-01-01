/* eslint-disable no-bitwise */
import { type Gaddag, LAST_ARC_FLAG, LETTER_MASK } from '@kamilmielnik/gaddag';

import { BITMAP_MAGIC, HEADER_LENGTH } from './BitmapGaddag';

/** Copies, because reading imported constants for each of millions of arcs is slow. */
const LAST_ARC = LAST_ARC_FLAG;
const LETTER = LETTER_MASK;

interface StatesOrder {
  /** The first arc of each state, in the new order. */
  firstArcs: Int32Array;
  /** Indices of states by their first arcs. */
  indices: Int32Array;
  /** What all states take together. */
  length: number;
}

/**
 * Turns a dictionary into the format of `BitmapGaddag`, which `loadGaddag` reads the fastest. It takes up to about 0.2 s
 * for the largest dictionaries, and several times longer on slow phones, so keep the result.
 */
export function packGaddag(gaddag: Gaddag): Uint8Array<ArrayBuffer> {
  const { arcLabels, arcTargets, charCodes, rootRef } = gaddag;
  const { firstArcs, indices, length } = orderStates(gaddag);
  const words = new Int32Array(HEADER_LENGTH + charCodes.length + length);
  const states = words.subarray(HEADER_LENGTH + charCodes.length);

  for (let index = 0; index < firstArcs.length; ++index) {
    const state = indices[firstArcs[index]];
    const end = getArcsEnd(arcLabels, firstArcs[index]);
    let target = state + 2;

    for (let arc = firstArcs[index]; arc < end; ++arc) {
      const letter = arcLabels[arc] & LETTER;
      const ref = arcTargets[arc];
      // Shifts only use the lowest 5 bits of the letter.
      states[letter < 32 ? state : state + 1] |= 1 << letter;
      states[target++] = (indices[ref >>> 1] << 1) | (ref & 1);
    }
  }

  words.set([BITMAP_MAGIC, charCodes.length, length, indices[rootRef >>> 1] << 1]);
  words.set(charCodes, HEADER_LENGTH);
  return new Uint8Array(words.buffer);
}

/**
 * Breadth-first from the root, so that the states that solving visits the most share cache lines. Finding moves takes
 * about 5% less time than in the order of the arcs, and the gain grows with the dictionary and the number of blanks.
 */
function orderStates({ arcLabels, arcTargets, rootRef }: Gaddag): StatesOrder {
  const firstArcs = new Int32Array(countStates(arcLabels));
  const indices = new Int32Array(arcLabels.length);
  let count = 0;
  // Index 0 stands for a state without arcs.
  let length = 1;

  const add = (firstArc: number) => {
    if (firstArc !== 0 && indices[firstArc] === 0) {
      firstArcs[count++] = firstArc;
      indices[firstArc] = length;
      length += 2 + getArcsEnd(arcLabels, firstArc) - firstArc;
    }
  };

  add(rootRef >>> 1);

  for (let index = 0; index < count; ++index) {
    const end = getArcsEnd(arcLabels, firstArcs[index]);

    for (let arc = firstArcs[index]; arc < end; ++arc) {
      add(arcTargets[arc] >>> 1);
    }
  }

  return { firstArcs: firstArcs.subarray(0, count), indices, length };
}

function getArcsEnd(arcLabels: Uint8Array, firstArc: number): number {
  let arc = firstArc;

  while (arcLabels[arc] < LAST_ARC) {
    ++arc;
  }

  return arc + 1;
}

function countStates(arcLabels: Uint8Array): number {
  let count = 0;

  for (let arc = 1; arc < arcLabels.length; ++arc) {
    count += arcLabels[arc] >= LAST_ARC ? 1 : 0;
  }

  return count;
}
