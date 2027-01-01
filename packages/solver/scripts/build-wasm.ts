import { $ } from 'bun';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const SOURCE_DIRECTORY = path.join(import.meta.dir, '../wasm');

const OUTPUT_PATH = path.join(import.meta.dir, '../src/traversalWasm.ts');

const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'traversal-'));
const traversal = await compile('traversal.wasm', ['--use', 'HAS_DIGRAPHS=0', '--initialMemory', '5']);
// Reads the memory of the other module, which holds the dictionary.
const digraphTraversal = await compile('digraphTraversal.wasm', ['--use', 'HAS_DIGRAPHS=1', '--importMemory']);
await fs.rm(directory, { recursive: true });

await fs.writeFile(
  OUTPUT_PATH,
  `/** Compiled \`wasm/traversal.ts\`. Run \`bun run build:wasm\` after changing it. */
export const TRAVERSAL_WASM =
  '${traversal}';

/** The same with digraphs. */
export const DIGRAPH_TRAVERSAL_WASM =
  '${digraphTraversal}';
`,
);

async function compile(filename: string, options: string[]): Promise<string> {
  const filepath = path.join(directory, filename);
  const command = $`bunx --package assemblyscript@0.28.21 asc traversal.ts -O3 --noAssert --converge --runtime stub ${options} --outFile ${filepath}`;
  await command.cwd(SOURCE_DIRECTORY);
  const wasm = await fs.readFile(filepath);
  console.log(`Compiled ${filename} into ${wasm.length} bytes`);
  return wasm.toString('base64');
}
