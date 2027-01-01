import fs from 'node:fs';
import path from 'node:path';

import { compileTraversal } from './compileTraversal';

const OUTPUT_PATH = path.join(import.meta.dir, '../src/traversalWasm.ts');

const { digraphTraversal, traversal } = await compileTraversal();

fs.writeFileSync(
  OUTPUT_PATH,
  `/** Compiled \`wasm/traversal.ts\`. Run \`bun run build:wasm\` after changing it. */
export const TRAVERSAL_WASM =
  '${traversal}';

/** The same with digraphs. */
export const DIGRAPH_TRAVERSAL_WASM =
  '${digraphTraversal}';
`,
);
console.log(`Compiled wasm/traversal.ts into ${path.relative(process.cwd(), OUTPUT_PATH)}`);
