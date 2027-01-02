import { type Engine, type Measurement } from './types';

export const getMeasurement = (measurements: Measurement[], label: string, blanksCount: number): Measurement => {
  const measurement = measurements.find(
    (candidate) => candidate.label === label && candidate.blanksCount === blanksCount,
  );

  if (!measurement) {
    throw new Error(`Missing measurement for "${label}" with ${blanksCount} blanks`);
  }

  return measurement;
};

export const median = (values: number[]): number => {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[middle - 1] + sorted[middle]) / 2 : sorted[middle];
};

export const formatDuration = (milliseconds: number): string => {
  if (milliseconds < 9.95) {
    return `${milliseconds.toFixed(1)} ms`;
  }

  const rounded = Math.round(milliseconds);
  return rounded < 1000 ? `${rounded} ms` : `${(milliseconds / 1000).toFixed(1)} s`;
};

export const formatBlanksCount = (blanksCount: number): string => {
  return blanksCount === 1 ? '1 blank' : `${blanksCount} blanks`;
};

export const formatInteger = (value: number): string => value.toLocaleString('en-US');

export const getChartFilename = (engine: Engine): string => `chart-${engine.toLowerCase()}.svg`;

export const unique = <T>(values: T[]): T[] => [...new Set(values)];
