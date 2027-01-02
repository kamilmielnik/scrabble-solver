import { type Gaddag, BitmapGaddag } from '@kamilmielnik/gaddag';

import { WasmTraversal } from './WasmTraversal';

export type Dictionary = BitmapGaddag | Gaddag;

const wasmTraversals = new WeakMap<Dictionary, WasmTraversal>();

/**
 * Loads a dictionary made with `packGaddag` into WebAssembly, which takes about half the time to solve. If WebAssembly
 * is not available, or there is not enough memory for it, returns a regular `Gaddag`, which is solved in TypeScript.
 */
export function loadGaddag(bytes: Uint8Array): Dictionary {
  try {
    const wasmTraversal = new WasmTraversal(bytes);
    wasmTraversals.set(wasmTraversal.gaddag, wasmTraversal);
    return wasmTraversal.gaddag;
  } catch {
    // If the cause was a malformed dictionary, this throws too.
    return new BitmapGaddag(bytes).toGaddag();
  }
}

export function getWasmTraversal(gaddag: Dictionary): WasmTraversal | undefined {
  return wasmTraversals.get(gaddag);
}
