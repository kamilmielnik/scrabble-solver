import fs from 'node:fs';
import path from 'node:path';

import { getChartFilename } from './lib';
import { renderChart } from './renderChart';
import { runBenchmarks } from './runBenchmarks';
import { type EngineMeasurements, Engine } from './types';
import { updateReadme } from './updateReadme';

const RESULTS_DIRECTORY = path.join(import.meta.dir, 'results');

const results: EngineMeasurements[] = [];

for (const engine of Object.values(Engine)) {
  results.push({ engine, measurements: await runBenchmarks(engine) });
}

fs.mkdirSync(RESULTS_DIRECTORY, { recursive: true });

for (const result of results) {
  fs.writeFileSync(path.join(RESULTS_DIRECTORY, getChartFilename(result.engine)), `${renderChart(result)}\n`);
}

updateReadme(results);
console.log('Updated README.md and charts in benchmarks/results');
