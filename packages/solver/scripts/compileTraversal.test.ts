import { expect, it } from 'bun:test';

import { DIGRAPH_TRAVERSAL_WASM, TRAVERSAL_WASM } from '../src/traversalWasm';

import { compileTraversal } from './compileTraversal';

it('src/traversalWasm.ts is up to date with wasm/traversal.ts', async () => {
  const { digraphTraversal, traversal } = await compileTraversal();
  const isUpToDate = digraphTraversal === DIGRAPH_TRAVERSAL_WASM && traversal === TRAVERSAL_WASM;

  expect(isUpToDate, 'Run "bun run --filter @scrabble-solver/solver build:wasm" and commit what it writes').toBe(true);
});
