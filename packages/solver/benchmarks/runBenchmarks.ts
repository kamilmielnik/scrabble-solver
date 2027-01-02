import { type Gaddag, packGaddag } from '@kamilmielnik/gaddag';
import { getConfig } from '@scrabble-solver/configs';
import { BLANK } from '@scrabble-solver/constants';
import { dictionaries } from '@scrabble-solver/dictionaries';
import { type Config, Board, Game, Tile } from '@scrabble-solver/types';

import { loadGaddag, solve } from '../src';
import { type Dictionary, getWasmTraversal } from '../src/loadGaddag';

import { formatBlanksCount, formatDuration, median } from './lib';
import { LANGUAGE_SCENARIOS } from './scenarios';
import { type LanguageScenario, type Measurement, Engine } from './types';

const GAME = Game.Scrabble;
export const MEASURED_RUNS = 5;
export const WARMUP_RUNS = 5;

export const runBenchmarks = async (engine: Engine): Promise<Measurement[]> => {
  const measurements: Measurement[] = [];

  for (const scenario of LANGUAGE_SCENARIOS) {
    const config = getConfig(GAME, scenario.locale);
    const gaddag = loadDictionary(await dictionaries.get(scenario.locale), engine);

    for (let blanksCount = 0; blanksCount <= config.blanksCount; blanksCount++) {
      const measurement = measureScenario(gaddag, config, scenario, blanksCount);
      console.log(
        `${engine} - ${scenario.label} - ${formatBlanksCount(blanksCount)} - median ${formatDuration(median(measurement.durations))} - ${measurement.resultsCount} results`,
      );
      measurements.push(measurement);
    }
  }

  return measurements;
};

const loadDictionary = (gaddag: Gaddag, engine: Engine): Dictionary => {
  if (engine === Engine.TypeScript) {
    return gaddag;
  }

  const dictionary = loadGaddag(packGaddag(gaddag));

  // `loadGaddag` falls back to TypeScript without an error, and then the results would be for the wrong engine.
  if (!getWasmTraversal(dictionary)) {
    throw new Error('Cannot load the dictionary into WebAssembly');
  }

  return dictionary;
};

const measureScenario = (
  gaddag: Dictionary,
  config: Config,
  scenario: LanguageScenario,
  blanksCount: number,
): Measurement => {
  const durations: number[] = [];
  let resultsCount = 0;

  for (let run = 0; run < WARMUP_RUNS + MEASURED_RUNS; run++) {
    const board = Board.fromStringArray(scenario.boardRows);
    const tiles = generateRack(scenario.baseRack, blanksCount);
    const start = performance.now();
    const results = solve(gaddag, config, board, tiles);
    const duration = performance.now() - start;

    if (run >= WARMUP_RUNS) {
      durations.push(Number(duration.toFixed(2)));
    }

    resultsCount = results.length;
  }

  return { blanksCount, durations, label: scenario.label, locale: scenario.locale, resultsCount };
};

const generateRack = (baseRack: string[], blanksCount: number): Tile[] => {
  return baseRack
    .map((character, index) => (index < baseRack.length - blanksCount ? character : BLANK))
    .map((character) => new Tile({ character, isBlank: character === BLANK }));
};
