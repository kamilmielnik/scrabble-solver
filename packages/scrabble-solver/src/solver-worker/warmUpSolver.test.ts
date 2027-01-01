import { Gaddag } from '@kamilmielnik/gaddag';
import { BLANK } from '@scrabble-solver/constants';
import type * as solverModule from '@scrabble-solver/solver';
import { type Board, type Config, type Tile, Locale } from '@scrabble-solver/types';
import { beforeEach, describe, expect, it, mock } from 'bun:test';

import type * as warmUpSolverModule from './warmUpSolver';

type Solve = (dictionary: solverModule.Dictionary, config: Config, board: Board, tiles: Tile[]) => void;

const solvePacked = mock<Solve>();

await mock.module('@scrabble-solver/solver', () => ({ solvePacked }));

const { warmUpSolver }: typeof warmUpSolverModule = await import('./warmUpSolver');

const gaddag = Gaddag.fromArray(['at']);

beforeEach(() => {
  solvePacked.mockClear();
});

describe('warmUpSolver', () => {
  it.each(Object.values(Locale))('solves with the dictionary and a full rack in %s', async (locale) => {
    await warmUpSolver(gaddag, locale, () => true);

    expect(solvePacked.mock.calls.length).toBeGreaterThan(1);

    for (const [dictionary, config, board, tiles] of solvePacked.mock.calls) {
      expect(dictionary).toBe(gaddag);
      expect(config.locale).toBe(locale);
      expect(board.isEmpty()).toBe(true);
      expect(tiles).toHaveLength(config.rackSize);
      expect(tiles.filter(({ isBlank }) => isBlank).map(({ character }) => character)).toEqual([BLANK]);
    }
  });

  it('stops as soon as it should not continue', async () => {
    await warmUpSolver(gaddag, Locale.EN_US, () => solvePacked.mock.calls.length === 0);

    expect(solvePacked).toHaveBeenCalledTimes(1);
  });

  it('lets queued messages in before each solve', async () => {
    const order: string[] = [];
    solvePacked.mockImplementation(() => order.push('solve'));
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => order.push('message');
    port2.postMessage(null);

    await warmUpSolver(gaddag, Locale.EN_US, () => true);

    expect(order[0]).toBe('message');
  });
});
