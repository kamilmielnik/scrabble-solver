import { type Gaddag } from '@kamilmielnik/gaddag';

import { BitmapGaddag } from './BitmapGaddag';
import { WasmTraversal } from './WasmTraversal';

export type Dictionary = BitmapGaddag | Gaddag;

const wasmTraversals = new WeakMap<Dictionary, WasmTraversal>();

/**
 * Puts a dictionary in the memory of a WebAssembly instance, with which solving takes about half the time. Takes the
 * output of `packGaddag`. Returns a regular `Gaddag` where there is no WebAssembly, or no memory for it.
 */
export function loadGaddag(bytes: Uint8Array): Dictionary {
  try {
    const wasmTraversal = new WasmTraversal(bytes);
    wasmTraversals.set(wasmTraversal.gaddag, wasmTraversal);
    return wasmTraversal.gaddag;
  } catch {
    // Throws again if it is the dictionary that is malformed.
    return new BitmapGaddag(bytes).toGaddag();
  }
}

export function getWasmTraversal(gaddag: Dictionary): WasmTraversal | undefined {
  return wasmTraversals.get(gaddag);
}
