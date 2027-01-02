# @scrabble-solver/solver

![Coverage](https://img.shields.io/badge/coverage-100%25-brightgreen.svg)

The brains of Scrabble Solver.

## WebAssembly

`loadGaddag` reads a dictionary into the memory of a WebAssembly instance, which makes `solve` and `solvePacked` faster
with it. Platforms without WebAssembly use the TypeScript solver, with the same results.

It takes the output of `packGaddag` from [`@kamilmielnik/gaddag`](https://github.com/kamilmielnik/gaddag), a format made
for solving.

```ts
import { Gaddag, packGaddag } from '@kamilmielnik/gaddag';
import { loadGaddag } from '@scrabble-solver/solver';

const gaddag = loadGaddag(packGaddag(Gaddag.fromArray(words)));
```

Its source is `wasm/traversal.ts`, in AssemblyScript. `bun run build` and `bun run test` compile it into
`src/traversalWasm.ts`, which is not committed. To do only that, use:

```sh
bun run build:wasm
```

## Benchmarks

`solve()` speed for a mid-game Scrabble position in English (US), English (GB), and Polish, grouped by the number of blank tiles on the rack, for both the TypeScript and the WebAssembly solver.

Rerun the benchmarks and refresh the results below with:

```sh
bun run benchmark
```

<!-- benchmark-results:start -->

### TypeScript

![Median solve() duration in TypeScript grouped by number of blanks on the rack](benchmarks/results/chart-typescript.svg)

| Blanks | English (US) | English (GB) | Polish |
| --- | --- | --- | --- |
| 0 | 3.1 ms (1,559 results) | 2.0 ms (2,398 results) | 2.0 ms (1,878 results) |
| 1 | 9.8 ms (7,546 results) | 11 ms (11,680 results) | 10 ms (15,422 results) |
| 2 | 25 ms (25,659 results) | 34 ms (39,286 results) | 41 ms (71,684 results) |

### WebAssembly

![Median solve() duration in WebAssembly grouped by number of blanks on the rack](benchmarks/results/chart-webassembly.svg)

| Blanks | English (US) | English (GB) | Polish |
| --- | --- | --- | --- |
| 0 | 0.8 ms (1,559 results) | 0.9 ms (2,398 results) | 0.7 ms (1,878 results) |
| 1 | 3.7 ms (7,546 results) | 4.9 ms (11,680 results) | 4.3 ms (15,422 results) |
| 2 | 11 ms (25,659 results) | 15 ms (39,286 results) | 19 ms (71,684 results) |

Median of 5 runs (after 5 warmup runs)

<!-- benchmark-results:end -->
