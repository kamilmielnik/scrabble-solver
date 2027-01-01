import { BoardImageError } from './BoardImageError';
import { type BoardReaderRequest, type BoardReaderResponse } from './messages';
import { type Letters, type Pixels, type RecognizedCell } from './recognition/types';

/**
 * Old phones need many seconds, but a worker that never answers (killed under memory pressure) must not leave the UI
 * in a loading state forever.
 */
const REQUEST_TIMEOUT = 90 * 1000;

let worker: Worker | undefined;
let nextId = 0;
const pending = new Map<number, (response: BoardReaderResponse) => void>();

/**
 * Resolves to nothing if there is no board in the image. The worker reads one image at a time and cannot be interrupted,
 * so aborting terminates it. Otherwise the next image would wait for the aborted one, or fail when that one times out.
 */
export async function recognizeInWorker(
  image: Pixels,
  letters: Letters,
  signal: AbortSignal,
): Promise<RecognizedCell[][] | undefined> {
  if (signal.aborted) {
    throw new BoardImageError('failed');
  }

  signal.addEventListener('abort', discardWorker);
  const response = await request({ id: ++nextId, image, letters });
  signal.removeEventListener('abort', discardWorker);

  if (response.outcome === 'failed') {
    throw new BoardImageError('failed');
  }

  return response.cells;
}

function request(message: BoardReaderRequest): Promise<BoardReaderResponse> {
  return new Promise((resolve) => {
    const timeout = setTimeout(discardWorker, REQUEST_TIMEOUT);

    pending.set(message.id, (response) => {
      clearTimeout(timeout);
      resolve(response);
    });

    getWorker().postMessage(message, [message.image.data.buffer]);
  });
}

function getWorker(): Worker {
  if (!worker) {
    worker = new Worker(new URL('./index.worker.ts', import.meta.url));
    worker.addEventListener('message', ({ data }: MessageEvent<BoardReaderResponse>) => {
      if (data.outcome === 'failed') {
        discardWorker();
      } else {
        settle(data);
      }
    });
    worker.addEventListener('error', discardWorker);
  }

  return worker;
}

/** Fails every image that is still being read, so that the next one starts with a fresh worker. */
function discardWorker(): void {
  worker?.terminate();
  worker = undefined;

  for (const id of pending.keys()) {
    settle({ id, outcome: 'failed' });
  }
}

function settle(response: BoardReaderResponse): void {
  const resolve = pending.get(response.id);
  pending.delete(response.id);
  resolve?.(response);
}
