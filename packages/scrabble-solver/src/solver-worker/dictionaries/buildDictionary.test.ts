import { Gaddag } from '@kamilmielnik/gaddag';
import { packGaddag } from '@scrabble-solver/solver';
import { afterEach, describe, expect, it } from 'bun:test';

import { noop } from '../../lib/noop';

import { buildDictionary } from './buildDictionary';

type Listener = (event: { data?: unknown; message?: string; preventDefault: () => void }) => void;

const gaddag = Gaddag.fromArray(['scrabble', 'solver']);
const globals = { clearTimeout, setTimeout, Worker: globalThis.Worker };

let workers: FakeWorker[] = [];

/** Never answers by itself, unlike the real one, which the first tests use. */
class FakeWorker {
  public readonly listeners: Record<string, Listener> = {};
  public isTerminated = false;

  constructor() {
    workers.push(this);
  }

  public addEventListener(type: string, listener: Listener): void {
    this.listeners[type] = listener;
  }

  public postMessage = noop;

  public terminate(): void {
    this.isTerminated = true;
  }
}

afterEach(() => {
  Object.assign(globalThis, globals);
  workers = [];
});

describe('buildDictionary', () => {
  it('builds the dictionary in the format that the solver loads the fastest', async () => {
    expect(await buildDictionary(createCompact())).toEqual(packGaddag(gaddag));
  });

  it('builds it without a worker where a worker cannot start another', async () => {
    Object.assign(globalThis, { Worker: undefined });

    expect(await buildDictionary(createCompact())).toEqual(packGaddag(gaddag));
  });

  it('rejects malformed bytes', async () => {
    Object.assign(globalThis, { Worker: undefined });

    expect(await getFailure(buildDictionary(new ArrayBuffer(20)))).toContain('Invalid Gaddag data');
  });

  it('stops the worker once it answers', async () => {
    Object.assign(globalThis, { Worker: FakeWorker });
    const build = buildDictionary(createCompact());
    workers[0].listeners.message({ data: new Uint8Array([1]), preventDefault: () => undefined });

    expect(await build).toEqual(new Uint8Array([1]));
    expect(workers[0].isTerminated).toBe(true);
  });

  it('stops a failed worker, and keeps its error from reaching the solver worker', async () => {
    Object.assign(globalThis, { Worker: FakeWorker });
    let isPrevented = false;
    const build = buildDictionary(createCompact());
    workers[0].listeners.error({ message: 'Out of memory', preventDefault: () => (isPrevented = true) });

    expect(await getFailure(build)).toBe('Dictionary build failed: Out of memory');
    expect(isPrevented).toBe(true);
    expect(workers[0].isTerminated).toBe(true);
  });

  it('stops waiting for a worker that never answers', async () => {
    let expire: () => void = () => undefined;
    Object.assign(globalThis, { setTimeout: (callback: () => void) => (expire = callback), Worker: FakeWorker });
    const build = buildDictionary(createCompact());
    expire();

    expect(await getFailure(build)).toBe('Dictionary build timed out');
    expect(workers[0].isTerminated).toBe(true);
  });
});

function createCompact(): ArrayBuffer {
  return new Uint8Array(gaddag.serializeCompact()).buffer;
}

function getFailure(build: Promise<unknown>): Promise<string> {
  return build.then(
    () => 'no failure',
    (error: Error) => error.message,
  );
}
