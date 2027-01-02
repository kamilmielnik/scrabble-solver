/* eslint-disable max-lines */
/* eslint-disable @typescript-eslint/no-unsafe-call */

import { Gaddag } from '@kamilmielnik/gaddag';
import { type PackedResults, type ResultJson, Board, Game, Locale, unpackResults } from '@scrabble-solver/types';
import { afterAll, beforeEach, describe, expect, it, mock } from 'bun:test';

import { noop } from '../lib/noop';
import type * as apiSolveModule from '../pages/api/solve';
import type * as apiVerifyModule from '../pages/api/verify';
import type * as testApiModule from '../test/api';
import { createDeferred, flushMicrotasks } from '../test/async';

import { type SolverWorkerRequest, type SolverWorkerResponse, type VerifyResult } from './messages';

type Listener = (event: { data: SolverWorkerRequest }) => void;

const gaddag = Gaddag.fromArray(['at', 'cat', 'zebra']);
const listeners: Listener[] = [];
const posted: SolverWorkerResponse[] = [];
const transferred: Transferable[][] = [];
const getGaddag = mock((_locale: Locale): Promise<Gaddag | undefined> => Promise.resolve(gaddag));
const revalidateDictionary = mock((_locale: Locale): Promise<void> => Promise.resolve());
const warmUpSolver = mock((_gaddag: Gaddag, _locale: Locale, _shouldContinue: () => boolean) => Promise.resolve());
const selfDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'self');

Object.defineProperty(globalThis, 'self', {
  configurable: true,
  value: {
    addEventListener: (_type: string, listener: Listener) => listeners.push(listener),
    postMessage: (message: SolverWorkerResponse, transferables: Transferable[]) => {
      posted.push(message);
      transferred.push(transferables);
    },
  },
});

afterAll(() => {
  Object.defineProperty(globalThis, 'self', selfDescriptor!);
});

await mock.module('./getGaddag', () => ({ getGaddag }));
await mock.module('./dictionaries', () => ({ revalidateDictionary }));
await mock.module('./warmUpSolver', () => ({ warmUpSolver }));
await mock.module('@scrabble-solver/dictionaries', () => ({ dictionaries: { get: () => Promise.resolve(gaddag) } }));
await mock.module('@scrabble-solver/logger', () => ({ logError: noop, logEvent: noop }));

await import('./index.worker');

const { default: solveRoute }: typeof apiSolveModule = await import('../pages/api/solve');
const { default: verifyRoute }: typeof apiVerifyModule = await import('../pages/api/verify');
const { createApiRequest, createApiResponse }: typeof testApiModule = await import('../test/api');

const emptyBoard = Board.create(15, 15).toJson();
const solvePayload = { board: emptyBoard, characters: ['c', 'a', 't'], game: Game.Scrabble, locale: Locale.EN_US };
const verifyPayload = { board: emptyBoard, game: Game.Scrabble, locale: Locale.EN_US };

let nextId = 0;

beforeEach(() => {
  posted.length = 0;
  transferred.length = 0;
  getGaddag.mockClear();
  revalidateDictionary.mockClear();
  warmUpSolver.mockClear();
  getGaddag.mockImplementation(() => Promise.resolve(gaddag));
  revalidateDictionary.mockImplementation(() => Promise.resolve());
});

describe('solve', () => {
  it('answers with the moves for the payload', async () => {
    const id = ++nextId;

    dispatch({ id, payload: solvePayload, type: 'solve' });
    const response = await waitForResponse(id);

    expect(response.outcome).toBe('answered');
    expect(readWords(response)).toContain('cat');
  });

  it('answers exactly like /api/solve', async () => {
    const id = ++nextId;
    const response = createApiResponse();

    await solveRoute(createApiRequest({ body: solvePayload }), response);
    dispatch({ id, payload: solvePayload, type: 'solve' });

    expect(readResults(await waitForResponse(id))).toEqual(response.body as ResultJson[]);
  });

  it('moves the arrays of the results instead of cloning them', async () => {
    const id = ++nextId;

    dispatch({ id, payload: solvePayload, type: 'solve' });
    const { points, positions, tiles } = ((await waitForResponse(id)) as { data: PackedResults }).data;

    expect(transferred).toEqual([[points.buffer, positions.buffer, tiles.buffer]]);
  });

  it('marks blanks in the rack as blank tiles', async () => {
    const id = ++nextId;

    dispatch({ id, payload: { ...solvePayload, characters: [' ', 'a', 't'] }, type: 'solve' });
    const response = await waitForResponse(id);

    expect(readResults(response).some((result) => result.blankIndices.length === 1)).toBe(true);
  });

  it('revalidates the dictionary in the background', async () => {
    const id = ++nextId;

    dispatch({ id, payload: solvePayload, type: 'solve' });
    await waitForResponse(id);

    expect(revalidateDictionary).toHaveBeenCalledWith(Locale.EN_US);
  });

  it('answers unavailable without a cached dictionary, so the client falls back to the server', async () => {
    getGaddag.mockImplementation(() => Promise.resolve(undefined));
    const id = ++nextId;

    dispatch({ id, payload: solvePayload, type: 'solve' });

    expect(await waitForResponse(id)).toEqual({ id, outcome: 'unavailable' });
  });

  it('skips a solve replaced by a newer one while waiting', async () => {
    const [first, second] = [++nextId, ++nextId];

    dispatch({ id: first, payload: solvePayload, type: 'solve' });
    dispatch({ id: second, payload: solvePayload, type: 'solve' });

    expect(await waitForResponse(first)).toEqual({ id: first, outcome: 'superseded' });
    expect((await waitForResponse(second)).outcome).toBe('answered');
  });

  it('answers unavailable when solving throws', async () => {
    const id = ++nextId;

    dispatch({ id, payload: { ...solvePayload, game: 'chess' as Game }, type: 'solve' });

    expect(await waitForResponse(id)).toEqual({ id, outcome: 'unavailable' });
  });

  it('answers unavailable when reading the dictionary throws', async () => {
    getGaddag.mockImplementation(() => Promise.reject(new Error('cache broken')));
    const id = ++nextId;

    dispatch({ id, payload: solvePayload, type: 'solve' });

    expect(await waitForResponse(id)).toEqual({ id, outcome: 'unavailable' });
  });

  it('swallows a failed background revalidation', async () => {
    revalidateDictionary.mockImplementation(() => Promise.reject(new Error('offline')));
    const id = ++nextId;

    dispatch({ id, payload: solvePayload, type: 'solve' });

    expect((await waitForResponse(id)).outcome).toBe('answered');
  });
});

describe('verify', () => {
  it('splits words into valid and invalid with their location', async () => {
    const id = ++nextId;

    dispatch({ id, payload: { ...verifyPayload, board: createBoard('cat', 'dog') }, type: 'verify' });

    expect(await waitForResponse(id)).toEqual({
      data: {
        invalidWords: [{ direction: 'horizontal', isValid: false, word: 'dog', x: 0, y: 2 }],
        validWords: [{ direction: 'horizontal', isValid: true, word: 'cat', x: 0, y: 0 }],
      },
      id,
      outcome: 'answered',
    });
  });

  it('answers unavailable without a cached dictionary', async () => {
    getGaddag.mockImplementation(() => Promise.resolve(undefined));
    const id = ++nextId;

    dispatch({ id, payload: verifyPayload, type: 'verify' });

    expect(await waitForResponse(id)).toEqual({ id, outcome: 'unavailable' });
    expect(revalidateDictionary).toHaveBeenCalledWith(Locale.EN_US);
  });

  it.each([
    ['an empty board', []],
    ['a board with valid and invalid words', ['zebra', 'dog', 'cat', 'dog']],
    ['words needing a sort', ['zebra', 'cat']],
  ])('answers exactly like /api/verify for %s', async (_name, words) => {
    const id = ++nextId;
    const board = createBoard(...words);
    const response = createApiResponse();

    await verifyRoute(createApiRequest({ body: { ...verifyPayload, board } }), response);
    dispatch({ id, payload: { ...verifyPayload, board }, type: 'verify' });
    const answer = await waitForResponse(id);

    expect((answer as { data: VerifyResult }).data).toEqual(response.body as VerifyResult);
  });
});

describe('invalid boards', () => {
  const board = createBoard('ch');

  it.each([
    ['solve', solveRoute, { ...solvePayload, board, locale: Locale.ES_ES }],
    ['verify', verifyRoute, { ...verifyPayload, board, locale: Locale.ES_ES }],
  ] as const)('rejects tiles that spell a digraph exactly like /api/%s', async (type, route, payload) => {
    const id = ++nextId;
    const response = createApiResponse();

    await route(createApiRequest({ body: payload }), response);
    dispatch({ id, payload, type } as SolverWorkerRequest);

    expect(response.statusCode).toBe(400);
    expect(await waitForResponse(id)).toEqual({
      id,
      message: (response.body as { message: string }).message,
      outcome: 'rejected',
    });
    expect(getGaddag).not.toHaveBeenCalled();
  });
});

describe('prefetch', () => {
  it('revalidates and then deserializes the dictionary', async () => {
    const order: string[] = [];
    revalidateDictionary.mockImplementation(async () => {
      order.push('revalidate');
    });
    getGaddag.mockImplementation(async () => {
      order.push('deserialize');
      return gaddag;
    });

    dispatch({ id: ++nextId, locale: Locale.PL_PL, type: 'prefetch' });
    await flushMicrotasks();

    expect(order).toEqual(['revalidate', 'deserialize']);
    expect(getGaddag).toHaveBeenCalledWith(Locale.PL_PL);
    expect(posted).toEqual([]);
  });

  it('warms the cached dictionary even when revalidation fails offline', async () => {
    revalidateDictionary.mockImplementation(() => Promise.reject(new Error('offline')));

    dispatch({ id: ++nextId, locale: Locale.PL_PL, type: 'prefetch' });
    await flushMicrotasks();

    expect(getGaddag).toHaveBeenCalledWith(Locale.PL_PL);
  });

  it('warms up the solver with the dictionary until a solve comes', async () => {
    dispatch({ id: ++nextId, locale: Locale.PL_PL, type: 'prefetch' });
    await flushMicrotasks();

    expect(warmUpSolver).toHaveBeenCalledTimes(1);
    const [dictionary, locale, shouldContinue] = warmUpSolver.mock.calls[0];
    expect(dictionary).toBe(gaddag);
    expect(locale).toBe(Locale.PL_PL);
    expect(shouldContinue()).toBe(true);

    const id = ++nextId;
    dispatch({ id, payload: solvePayload, type: 'solve' });

    expect(shouldContinue()).toBe(false);
    await waitForResponse(id);
  });

  it('warms up the solver after a solve that had no dictionary', async () => {
    const { promise, resolve } = createDeferred<void>();
    revalidateDictionary.mockImplementation(() => promise);
    getGaddag.mockImplementation(() => Promise.resolve(undefined));
    dispatch({ id: ++nextId, locale: Locale.PL_PL, type: 'prefetch' });

    const id = ++nextId;
    dispatch({ id, payload: solvePayload, type: 'solve' });
    expect(await waitForResponse(id)).toEqual({ id, outcome: 'unavailable' });

    getGaddag.mockImplementation(() => Promise.resolve(gaddag));
    resolve();
    await flushMicrotasks();

    const [, , shouldContinue] = warmUpSolver.mock.calls[0];
    expect(shouldContinue()).toBe(true);
  });

  it('lets a solve that waits for the same dictionary go before warming up', async () => {
    const { promise, resolve } = createDeferred<Gaddag | undefined>();
    getGaddag.mockImplementation(() => promise);
    dispatch({ id: ++nextId, locale: Locale.PL_PL, type: 'prefetch' });
    await flushMicrotasks();

    const id = ++nextId;
    dispatch({ id, payload: solvePayload, type: 'solve' });
    resolve(gaddag);
    await flushMicrotasks();

    const [, , shouldContinue] = warmUpSolver.mock.calls[0];
    expect(shouldContinue()).toBe(false);
    await waitForResponse(id);
  });

  it('does not warm up the solver without a dictionary', async () => {
    getGaddag.mockImplementation(() => Promise.resolve(undefined));

    dispatch({ id: ++nextId, locale: Locale.PL_PL, type: 'prefetch' });
    await flushMicrotasks();

    expect(warmUpSolver).not.toHaveBeenCalled();
  });

  it('does not surface a failure to deserialize', async () => {
    const { promise, reject } = createDeferred<Gaddag | undefined>();
    getGaddag.mockImplementation(() => promise);

    dispatch({ id: ++nextId, locale: Locale.PL_PL, type: 'prefetch' });
    await flushMicrotasks();
    reject(new Error('broken'));
    await flushMicrotasks();

    expect(posted).toEqual([]);
  });
});

function dispatch(data: SolverWorkerRequest): void {
  for (const listener of listeners) {
    listener({ data });
  }
}

async function waitForResponse(id: number): Promise<SolverWorkerResponse> {
  while (!posted.some((response) => response.id === id)) {
    await new Promise((resolve) => setImmediate(resolve));
  }

  return posted.find((response) => response.id === id)!;
}

function readResults(response: SolverWorkerResponse): ResultJson[] {
  return unpackResults((response as { data: PackedResults }).data);
}

function readWords(response: SolverWorkerResponse): string[] {
  return readResults(response).map((result) => result.tiles.join(''));
}

function createBoard(...words: string[]) {
  const rows = Array<string>(15).fill(' '.repeat(15));

  words.forEach((word, index) => {
    rows[index * 2] = word.padEnd(15, ' ');
  });

  return Board.fromStringArray(rows).toJson();
}
