import { afterAll, beforeEach, describe, expect, it } from 'bun:test';

import { recognizeInWorker } from './client';
import { type BoardReaderRequest, type BoardReaderResponse } from './messages';
import { type RecognizedCell } from './recognition/types';

type Listener = (event: { data: BoardReaderResponse }) => void;

class FakeWorker {
  public isTerminated = false;
  public readonly listeners: Record<string, Listener> = {};
  public readonly posted: BoardReaderRequest[] = [];

  constructor() {
    workers.push(this);
  }

  public addEventListener(type: string, listener: Listener): void {
    this.listeners[type] = listener;
  }

  public postMessage(message: BoardReaderRequest): void {
    this.posted.push(message);
  }

  public terminate(): void {
    this.isTerminated = true;
  }
}

const workers: FakeWorker[] = [];
let timeouts: (() => void)[] = [];
const globals = { clearTimeout, setTimeout, Worker: globalThis.Worker };
const cells: RecognizedCell[][] = [[{ confidence: 1, isUsedBlank: false, value: 'A' }]];

Object.assign(globalThis, {
  clearTimeout: () => undefined,
  setTimeout: (callback: () => void) => timeouts.push(callback),
  Worker: FakeWorker,
});

afterAll(() => {
  Object.assign(globalThis, globals);
});

describe('recognizeInWorker', () => {
  beforeEach(() => {
    timeouts = [];
  });

  it('resolves with the cells, and starts one worker for all images', async () => {
    const first = recognize();
    const second = recognize();
    const [worker] = workers;

    respond(worker, 1, { cells: undefined, outcome: 'answered' });
    respond(worker, 0, { cells, outcome: 'answered' });

    expect(await first).toEqual(cells);
    expect(await second).toBeUndefined();
    expect(workers).toHaveLength(1);
  });

  it('starts a new worker after a failure, so that models are downloaded again', async () => {
    const result = recognize();
    const worker = workers.at(-1)!;
    respond(worker, worker.posted.length - 1, { outcome: 'failed' });

    expect(await readReason(result)).toBe('failed');
    expect(worker.isTerminated).toBe(true);
    await expectWorking();
    expect(workers.at(-1)).not.toBe(worker);
  });

  it('fails every waiting image when the worker crashes', async () => {
    const results = [recognize(), recognize()];
    const worker = workers.at(-1)!;
    worker.listeners.error({} as never);

    expect(await Promise.all(results.map(readReason))).toEqual(['failed', 'failed']);
    await expectWorking();
  });

  it('fails when the worker never answers', async () => {
    const result = recognize();
    timeouts.at(-1)!();

    expect(await readReason(result)).toBe('failed');
    expect(workers.at(-1)!.isTerminated).toBe(true);
  });
});

function recognize() {
  return recognizeInWorker({ data: new Uint8ClampedArray(4), height: 1, width: 1 }, ['A']);
}

function respond(
  worker: FakeWorker,
  index: number,
  response: { cells: RecognizedCell[][] | undefined; outcome: 'answered' } | { outcome: 'failed' },
): void {
  worker.listeners.message({ data: { ...response, id: worker.posted[index].id } });
}

async function expectWorking(): Promise<void> {
  const result = recognize();
  const worker = workers.at(-1)!;
  respond(worker, worker.posted.length - 1, { cells, outcome: 'answered' });

  expect(await result).toEqual(cells);
}

async function readReason(result: Promise<unknown>): Promise<unknown> {
  return result.then(
    () => undefined,
    (error: { reason: string }) => error.reason,
  );
}
