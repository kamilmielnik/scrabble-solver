import asc from 'assemblyscript/asc';
import fs from 'node:fs';
import path from 'node:path';

const SOURCE_DIRECTORY = path.join(import.meta.dir, '../wasm');

const OUTPUT_PATH = path.join(import.meta.dir, '../src/traversalWasm.ts');

const OPTIONS = ['-O3', '--noAssert', '--converge', '--runtime', 'stub'];

const traversal = await compile(['--use', 'HAS_DIGRAPHS=0', '--initialMemory', '5']);
// Reads the memory of the other module, which holds the dictionary.
const digraphTraversal = await compile(['--use', 'HAS_DIGRAPHS=1', '--importMemory']);

fs.writeFileSync(
  OUTPUT_PATH,
  `/** Generated from \`wasm/traversal.ts\` by \`bun run build:wasm\`, which is a part of every build. */
export const TRAVERSAL_WASM =
  '${traversal}';

/** The same with digraphs. */
export const DIGRAPH_TRAVERSAL_WASM =
  '${digraphTraversal}';
`,
);
console.log(`Compiled wasm/traversal.ts into ${path.relative(process.cwd(), OUTPUT_PATH)}`);

async function compile(options: string[]): Promise<string> {
  let wasm = new Uint8Array();

  const { error, stderr } = await asc.main(['traversal.ts', ...OPTIONS, ...options, '--outFile', 'traversal.wasm'], {
    listFiles: () => [],
    readFile: (filename) => {
      const filepath = path.join(SOURCE_DIRECTORY, filename);
      return fs.existsSync(filepath) ? fs.readFileSync(filepath, 'utf8') : null;
    },
    writeFile: (_filename, contents) => {
      wasm = Uint8Array.from(contents as Uint8Array);
    },
  });

  if (error) {
    // eslint-disable-next-line @typescript-eslint/no-base-to-string -- It is a stream that returns its text.
    throw new Error(`Cannot compile wasm/traversal.ts:\n${stderr.toString()}`);
  }

  return Buffer.from(wasm).toString('base64');
}
