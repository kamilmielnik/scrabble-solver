# @scrabble-solver/solver

![Coverage](https://img.shields.io/badge/coverage-100%25-brightgreen.svg)

The brains of Scrabble Solver.

## WebAssembly

`loadGaddag` reads a dictionary into the memory of a WebAssembly instance, which makes `solve` and `solvePacked` faster
with it. Platforms without WebAssembly use the TypeScript solver, with the same results.

It takes the output of `packGaddag`, a format made for solving. The output of `Gaddag.serialize` works too, but it gets
packed on every load.

```ts
const gaddag = loadGaddag(packGaddag(Gaddag.fromArray(words)));
```

Its source is `wasm/traversal.ts`, in AssemblyScript. `bun run build` and `bun run test` compile it into
`src/traversalWasm.ts`, which is not committed. To do only that, use:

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
