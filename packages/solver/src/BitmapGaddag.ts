/* eslint-disable no-bitwise */
import { Gaddag, LAST_ARC_FLAG } from '@kamilmielnik/gaddag';

/** "GDB1" in little-endian. Change it together with the format. */
export const BITMAP_MAGIC = 0x31424447;

/** Magic number, letter count, length of the states, root ref. */
export const HEADER_LENGTH = 4;

const WORD_BITS = 32;

/**
 * A dictionary in the format that `wasm/traversal.ts` reads. It finds the arcs which a move can follow with one bitwise
 * AND, while in a {@link Gaddag} it has to look at every arc of a state. In exchange, it takes up to twice the memory.
 *
 * Everything is an array of 32-bit integers: the header, char codes of the letters, and then states. Each state has the
 * letters of its arcs as bits (0..31, and then 32..63), followed by the targets of these arcs, from the lowest letter.
 * As in {@link Gaddag}, letter 0 is the separator, and `ref = (index of the state << 1) | isWordEnd`. Index 0 stands
 * for a state without arcs.
 */
export class BitmapGaddag {
  public readonly rootRef: number;

  public readonly states: Int32Array;

  private readonly charCodes: Int32Array;

  private readonly letterByCharCode: Map<number, number>;

  /** Takes the output of `packGaddag`, and reads it in place. It has to be 4-byte aligned. */
  constructor(bytes: Uint8Array) {
    if (!isBitmapGaddag(bytes)) {
      throw new Error('Invalid dictionary: unexpected magic number');
    }

    const words = new Int32Array(bytes.buffer, bytes.byteOffset, Math.floor(bytes.byteLength / 4));
    const [, letterCount, statesLength, rootRef] = words;

    if (bytes.byteLength !== 4 * (HEADER_LENGTH + letterCount + statesLength)) {
      throw new Error(`Invalid dictionary: unexpected length of ${bytes.byteLength} bytes`);
    }

    this.rootRef = rootRef;
    this.charCodes = words.subarray(HEADER_LENGTH, HEADER_LENGTH + letterCount);
    this.states = words.subarray(HEADER_LENGTH + letterCount);
    this.letterByCharCode = new Map(Array.from(this.charCodes, (charCode, index) => [charCode, index + 1]));
  }

  public has(word: string): boolean {
    let ref = this.rootRef;

    for (let index = word.length - 1; index >= 0 && ref !== 0; --index) {
      const letter = this.getLetter(word.charCodeAt(index));
      ref = letter > 0 ? this.getArc(ref, letter) : 0;
    }

    return (ref & 1) === 1;
  }

  /** Returns -1 when no word has the character, like `Gaddag.getLetter`. */
  public getLetter(charCode: number): number {
    return this.letterByCharCode.get(charCode) ?? -1;
  }

  /** Returns 0 when there is no such arc, like `Gaddag.getArc`. */
  public getArc(ref: number, letter: number): number {
    const state = ref >>> 1;

    if (state === 0) {
      return 0;
    }

    const isHigh = letter >= WORD_BITS;
    const letters = this.states[isHigh ? state + 1 : state];
    // Shifts only use the lowest 5 bits of the letter.
    const bit = 1 << letter;

    if ((letters & bit) === 0) {
      return 0;
    }

    const arcsBefore = countBits(letters & (bit - 1)) + (isHigh ? countBits(this.states[state]) : 0);
    return this.states[state + 2 + arcsBefore];
  }

  /**
   * For the TypeScript solver, which reads arcs. It takes a moment with large dictionaries. States stay in the order of
   * this dictionary, which every lookup supports, but not `Gaddag.validate` or `Gaddag.serializeCompact`.
   */
  public toGaddag(): Gaddag {
    const { charCodes, rootRef, states } = this;
    const firstArcs = this.getFirstArcs();
    const arcsEnd = firstArcs[states.length];
    const arcLabels = new Uint8Array(arcsEnd);
    const arcTargets = new Int32Array(arcsEnd);
    let arc = 1;

    for (let state = 1; state < states.length;) {
      let target = state + 2;

      for (let letter = 0; letter < 2 * WORD_BITS; ++letter) {
        if ((states[state + (letter < WORD_BITS ? 0 : 1)] & (1 << letter)) !== 0) {
          const ref = states[target++];
          arcLabels[arc] = letter;
          arcTargets[arc++] = (firstArcs[ref >>> 1] << 1) | (ref & 1);
        }
      }

      arcLabels[arc - 1] |= LAST_ARC_FLAG;
      state = target;
    }

    return new Gaddag({ arcLabels, arcTargets, rootRef: firstArcs[rootRef >>> 1] << 1 }, charCodes.slice());
  }

  /** The first arc that each state gets in a `Gaddag`. The last one is where another state would start. */
  private getFirstArcs(): Int32Array {
    const { states } = this;
    const firstArcs = new Int32Array(states.length + 1);
    let arc = 1;
    let state = 1;

    while (state < states.length) {
      const arcsCount = countBits(states[state]) + countBits(states[state + 1]);
      firstArcs[state] = arc;
      arc += arcsCount;
      state += 2 + arcsCount;
    }

    firstArcs[state] = arc;
    return firstArcs;
  }
}

export function isBitmapGaddag(bytes: Uint8Array): boolean {
  return (
    bytes.byteLength >= 4 * HEADER_LENGTH &&
    new DataView(bytes.buffer, bytes.byteOffset).getInt32(0, true) === BITMAP_MAGIC
  );
}

function countBits(bits: number): number {
  const pairs = bits - ((bits >>> 1) & 0x55555555);
  const nibbles = (pairs & 0x33333333) + ((pairs >>> 2) & 0x33333333);
  return Math.imul((nibbles + (nibbles >>> 4)) & 0x0f0f0f0f, 0x01010101) >>> 24;
}
