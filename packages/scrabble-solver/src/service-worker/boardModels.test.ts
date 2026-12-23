import { afterAll, beforeEach, describe, expect, it, mock } from 'bun:test';

import { createDeferred, flushMicrotasks } from '../test/async';

import type * as boardModelsModule from './boardModels';

const CELLS_URL = 'https://scrabble-solver.org/_next/static/media/cells.4f780046.bin';
const NEW_CELLS_URL = 'https://scrabble-solver.org/_next/static/media/cells.0a1b2c3d.bin';
const LOCATOR_URL = 'https://scrabble-solver.org/_next/static/media/locator.828dc6a2.bin';

const routes: { handler: unknown; pattern: RegExp }[] = [];

await mock.module('workbox-routing', () => ({
  registerRoute: (pattern: RegExp, handler: unknown) => routes.push({ handler, pattern }),
}));

const { respondWithBoardModel, routeBoardModels }: typeof boardModelsModule = await import('./boardModels');

const entries = new Map<string, Response>();
const globals = { caches: globalThis.caches, fetch: globalThis.fetch };

let downloads: string[] = [];
let respond: () => Promise<Response> = () => Promise.resolve(new Response('model'));

Object.assign(globalThis, {
  caches: createCacheStorage(entries),
  fetch: ({ url }: Request) => {
    downloads.push(url);
    return respond();
  },
});

afterAll(() => {
  Object.assign(globalThis, globals);
});

describe('routeBoardModels', () => {
  it('handles only the files of the networks', () => {
    routeBoardModels();
    const [{ handler, pattern }] = routes;

    expect(handler).toBe(respondWithBoardModel);
    expect(pattern.test(CELLS_URL)).toBe(true);
    expect(pattern.test('https://scrabble-solver.org/_next/static/media/kernels.e61474b1.wasm')).toBe(true);
    expect(pattern.test('https://scrabble-solver.org/_next/static/chunks/main-d16b521734476f03.js')).toBe(false);
    expect(pattern.test('https://scrabble-solver.org/api/dictionary/en-US')).toBe(false);
  });
});

describe('respondWithBoardModel', () => {
  beforeEach(() => {
    downloads = [];
    entries.clear();
    respond = () => Promise.resolve(new Response('model'));
  });

  it('downloads a model once and then works offline', async () => {
    expect(await load(CELLS_URL)).toBe('model');
    respond = () => Promise.reject(new Error('offline'));

    expect(await load(CELLS_URL)).toBe('model');
    expect(downloads).toEqual([CELLS_URL]);
  });

  it('replaces only the previous version of the same model', async () => {
    await load(CELLS_URL);
    await load(LOCATOR_URL);
    await load(NEW_CELLS_URL);

    expect(Array.from(entries.keys()).sort()).toEqual([NEW_CELLS_URL, LOCATOR_URL].sort());
  });

  it('keeps a model that two tabs download at the same time', async () => {
    const slowDownload = createDeferred<Response>();
    respond = () => slowDownload.promise;
    const second = load(CELLS_URL);
    await flushMicrotasks();
    respond = () => Promise.resolve(new Response('model'));
    await load(CELLS_URL);
    slowDownload.resolve(new Response('model'));
    await second;

    expect(downloads).toHaveLength(2);
    expect(Array.from(entries.keys())).toEqual([CELLS_URL]);
  });

  it('does not save a failed response', async () => {
    respond = () => Promise.resolve(new Response('not found', { status: 404 }));

    expect(await load(CELLS_URL)).toBe('not found');
    expect(entries.size).toBe(0);
  });
});

async function load(url: string): Promise<string> {
  const saving: Promise<unknown>[] = [];
  const event = { waitUntil: (promise: Promise<unknown>) => saving.push(promise) } as unknown as ExtendableEvent;
  const response = await respondWithBoardModel({ event, request: new Request(url) });
  await Promise.all(saving);
  return response.text();
}

function createCacheStorage(cacheEntries: Map<string, Response>): CacheStorage {
  return {
    open: () =>
      Promise.resolve({
        delete: ({ url }: Request) => Promise.resolve(cacheEntries.delete(url)),
        keys: () => Promise.resolve(Array.from(cacheEntries.keys(), (url) => new Request(url))),
        match: (url: string) => Promise.resolve(cacheEntries.get(url)?.clone()),
        put: (url: string, response: Response) => {
          cacheEntries.set(url, response);
          return Promise.resolve();
        },
      }),
  } as unknown as CacheStorage;
}
