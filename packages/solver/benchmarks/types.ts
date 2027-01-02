import { type Locale } from '@scrabble-solver/types';

export enum Engine {
  TypeScript = 'TypeScript',
  WebAssembly = 'WebAssembly',
}

export interface EngineMeasurements {
  engine: Engine;
  measurements: Measurement[];
}

export interface LanguageScenario {
  baseRack: string[];
  boardRows: string[];
  label: string;
  locale: Locale;
}

export interface Measurement {
  blanksCount: number;
  durations: number[];
  label: string;
  locale: Locale;
  resultsCount: number;
}
