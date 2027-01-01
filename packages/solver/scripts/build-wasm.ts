import { $ } from 'bun';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const SOURCE_DIRECTORY = path.join(import.meta.dir, '../wasm');

const OUTPUT_PATH = path.join(import.meta.dir, '../src/traversalWasm.ts');

const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'traversal-'));
const wasmPath = path.join(directory, 'traversal.wasm');

await $`bunx --package assemblyscript@0.28.21 asc traversal.ts -O3 --noAssert --converge --runtime stub --initialMemory 5 --outFile ${wasmPath}`.cwd(
  SOURCE_DIRECTORY,
);
const wasm = await fs.readFile(wasmPath);
await fs.rm(directory, { recursive: true });

await fs.writeFile(
  OUTPUT_PATH,
  `/** Compiled \`wasm/traversal.ts\`. Run \`bun run build:wasm\` after changing it. */
export const TRAVERSAL_WASM =
  '${wasm.toString('base64')}';
`,
);
console.log(`Compiled wasm/traversal.ts into ${wasm.length} bytes`);
