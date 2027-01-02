import { type PackedResults } from '../PackedResults';
import { type ResultJson } from '../ResultJson';

import { unpackResult } from './unpackResult';

export function unpackResults(results: PackedResults): ResultJson[] {
  return Array.from({ length: results.count }, (_, id) => unpackResult(results, id));
}
