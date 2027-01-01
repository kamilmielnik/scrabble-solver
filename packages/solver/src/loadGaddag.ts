import { Gaddag } from '@kamilmielnik/gaddag';

import { BitmapGaddag, isBitmapGaddag } from './BitmapGaddag';
import { packGaddag } from './packGaddag';
import { WasmTraversal } from './WasmTraversal';

export type Dictionary = BitmapGaddag | Gaddag;

const wasmTraversals = new WeakMap<Dictionary, WasmTraversal>();

/**
 * Puts a dictionary in the memory of a WebAssembly instance, with which solving takes about half the time. Returns
 * a regular `Gaddag` where there is no WebAssembly, or no memory for it.
 *
 * Takes the output of `packGaddag`. The output of `Gaddag.serialize` works too, but has to be packed first.
 */
export function loadGaddag(bytes: Uint8Array): Dictionary {
  const packed = isBitmapGaddag(bytes) ? bytes : packGaddag(Gaddag.deserialize(bytes));

  try {
    const wasmTraversal = new WasmTraversal(packed);
    wasmTraversals.set(wasmTraversal.gaddag, wasmTraversal);
    return wasmTraversal.gaddag;
  } catch {
    // Throws again if it is the dictionary that is malformed.
    return new BitmapGaddag(packed).toGaddag();
  }
}

export function getWasmTraversal(gaddag: Dictionary): WasmTraversal | undefined {
  return wasmTraversals.get(gaddag);
}
