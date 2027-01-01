import asc from 'assemblyscript/asc';
import fs from 'node:fs';
import path from 'node:path';

const SOURCE_DIRECTORY = path.join(import.meta.dir, '../wasm');

const OPTIONS = ['-O3', '--noAssert', '--converge', '--runtime', 'stub'];

interface CompiledTraversal {
  digraphTraversal: string;
  traversal: string;
}

/** Compiles `wasm/traversal.ts` into the two modules of `src/traversalWasm.ts`, as base64. */
export async function compileTraversal(): Promise<CompiledTraversal> {
  return {
    // Reads the memory of the other module, which holds the dictionary.
    digraphTraversal: await compile(['--use', 'HAS_DIGRAPHS=1', '--importMemory']),
    traversal: await compile(['--use', 'HAS_DIGRAPHS=0', '--initialMemory', '5']),
  };
}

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
