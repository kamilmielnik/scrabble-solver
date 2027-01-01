import { Gaddag } from '@kamilmielnik/gaddag';

import { WasmTraversal } from './WasmTraversal';

const wasmTraversals = new WeakMap<Gaddag, WasmTraversal>();

/**
 * Does the same as `Gaddag.deserialize`, but puts the dictionary in the memory of a WebAssembly instance, with which
 * solving takes about a third less time. Returns a regular `Gaddag` where there is no WebAssembly, or no memory for it.
 */
export function loadGaddag(bytes: Uint8Array): Gaddag {
  try {
    const wasmTraversal = new WasmTraversal(bytes);
    wasmTraversals.set(wasmTraversal.gaddag, wasmTraversal);
    return wasmTraversal.gaddag;
  } catch {
    // Throws again if it is the dictionary that is malformed.
    return Gaddag.deserialize(bytes);
  }
}

export function getWasmTraversal(gaddag: Gaddag): WasmTraversal | undefined {
  return wasmTraversals.get(gaddag);
}
