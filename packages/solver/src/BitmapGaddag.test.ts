/* eslint-disable no-bitwise */
import { Gaddag } from '@kamilmielnik/gaddag';

import { BitmapGaddag } from './BitmapGaddag';
import { packGaddag } from './packGaddag';

const WORDS = ['at', 'cat', 'chat', 'tac'];

/** Over 32 letters, so that they take both halves of the bits. */
const LETTERS = Array.from('aąbcćdeęfghijklłmnńoóprsśtuwyzźżäöüß');

const LONG_WORDS = LETTERS.map((letter, index) => `${letter}${LETTERS.slice(index).join('')}${letter}`);

describe('BitmapGaddag', () => {
  it.each([
    ['a small alphabet', WORDS],
    ['an alphabet over 32 letters', LONG_WORDS],
  ])('has the same words as the dictionary it was packed from, with %s', (_name, words) => {
    const gaddag = pack(words);

    expect(words.every((word) => gaddag.has(word))).toBe(true);
  });

  it('has no words that are not there', () => {
    const gaddag = pack(WORDS);

    expect(['', 'a', 'c', 'ca', 'cats', 'hat', 'x', 'atx', 'xat'].filter((word) => gaddag.has(word))).toEqual([]);
  });

  it.each([
    ['a small alphabet', WORDS],
    ['an alphabet over 32 letters', LONG_WORDS],
  ])('follows the same arcs as the dictionary it was packed from, with %s', (_name, words) => {
    const gaddag = Gaddag.fromArray(words);
    const packed = pack(words);
    let refs = [[gaddag.rootRef, packed.rootRef]];

    while (refs.length > 0) {
      const nextRefs = refs.flatMap(([ref, packedRef]) => {
        return Array.from({ length: gaddag.charCodes.length + 1 }, (_, letter) => [
          gaddag.getArc(ref, letter),
          packed.getArc(packedRef, letter),
        ]);
      });
      expect(nextRefs.every(([ref, packedRef]) => (ref === 0) === (packedRef === 0))).toBe(true);
      expect(nextRefs.every(([ref, packedRef]) => (ref & 1) === (packedRef & 1))).toBe(true);
      refs = nextRefs.filter(([ref]) => ref !== 0).slice(0, 1000);
    }
  });

  it.each([
    ['no words', []],
    ['a small alphabet', WORDS],
    ['an alphabet over 32 letters', LONG_WORDS],
  ])('turns back into a dictionary of the same words, with %s', (_name, words) => {
    const gaddag = Gaddag.fromArray(words);
    const unpacked = pack(words).toGaddag();

    expect(unpacked.arcsCount).toBe(gaddag.arcsCount);
    expect(unpacked.charCodes).toEqual(gaddag.charCodes);
    expect(readSequences(unpacked)).toEqual(readSequences(gaddag));
  });

  it('puts states closer to the root first', () => {
    const { charCodes } = Gaddag.fromArray(WORDS);
    const { rootRef, states } = pack(WORDS);

    expect(rootRef >>> 1).toBe(1);
    // The root has an arc for every letter, and the state that the first one leads to comes right after them.
    expect(states[3] >>> 1).toBe(1 + 2 + charCodes.length);
  });

  it('has no words when it is empty', () => {
    expect(pack([]).has('a')).toBe(false);
  });

  it('rejects bytes that are not a packed dictionary', () => {
    const bytes = packGaddag(Gaddag.fromArray(WORDS));

    expect(() => new BitmapGaddag(new Uint8Array(0))).toThrow('unexpected magic number');
    expect(() => new BitmapGaddag(Gaddag.fromArray(WORDS).serialize())).toThrow('unexpected magic number');
    expect(() => new BitmapGaddag(bytes.subarray(0, -4))).toThrow('unexpected length');
  });
});

function pack(words: string[]): BitmapGaddag {
  return new BitmapGaddag(packGaddag(Gaddag.fromArray(words)));
}

/** Everything that the arcs spell, letter by letter. */
function readSequences(gaddag: Gaddag, ref = gaddag.rootRef, sequence = ''): string[] {
  const sequences = (ref & 1) === 1 ? [sequence] : [];

  for (let letter = 0; letter <= gaddag.charCodes.length; ++letter) {
    const nextRef = gaddag.getArc(ref, letter);

    if (nextRef !== 0) {
      sequences.push(...readSequences(gaddag, nextRef, `${sequence},${letter}`));
    }
  }

  return sequences;
}
