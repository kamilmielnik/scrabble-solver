# @scrabble-solver/solver

![Coverage](https://img.shields.io/badge/coverage-100%25-brightgreen.svg)

The brains of Scrabble Solver.

## WebAssembly

`loadGaddag` reads a serialized dictionary like `Gaddag.deserialize` does, but into the memory of a WebAssembly
instance, which makes `solve` and `solvePacked` faster with it. Languages with tiles of several letters (Catalan and
Spanish) and platforms without WebAssembly use the TypeScript solver, with the same results.

Its source is `wasm/traversal.ts`, in AssemblyScript. Compile it into `src/traversalWasm.ts` after changing it:

```sh
bun run build:wasm
```

## Benchmarks

`solve()` speed for a mid-game Scrabble position in English (US), English (GB), and Polish, grouped by the number of blank tiles on the rack.

Rerun the benchmarks and refresh the results below with:

```sh
bun run benchmark
```

<!-- benchmark-results:start -->

![Median solve() duration grouped by number of blanks on the rack](benchmarks/results/chart.svg)

| Blanks | English (US) | English (GB) | Polish |
| --- | --- | --- | --- |
| 0 | 2 ms (1,559 results) | 2 ms (2,398 results) | 1 ms (1,826 results) |
| 1 | 11 ms (7,546 results) | 15 ms (11,680 results) | 13 ms (15,291 results) |
| 2 | 39 ms (25,659 results) | 52 ms (39,286 results) | 66 ms (70,693 results) |

Median of 5 runs (after 5 warmup runs)

<!-- benchmark-results:end -->
