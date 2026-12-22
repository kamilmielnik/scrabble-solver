import { expandDictionary } from './expandDictionary';

/**
 * A worker killed under memory pressure never answers, and must not block later revalidations.
 * Generous, because slow phones need over 10 seconds for the largest dictionaries.
 */
const BUILD_TIMEOUT = 2 * 60 * 1000;

/**
 * Builds in a worker of its own, so that the solver worker keeps answering - without a dictionary that
 * means sending solves to the server right away - and the memory the build takes is freed afterwards.
 * Safari before 15.5 cannot start a worker from a worker, so there the solver worker builds it.
 */
export async function buildDictionary(compact: ArrayBuffer): Promise<Uint8Array<ArrayBuffer>> {
  if (typeof Worker === 'undefined') {
    return expandDictionary(compact);
  }

  const worker = new Worker(new URL('./builder.worker.ts', import.meta.url));

  try {
    return await requestBuild(worker, compact);
  } finally {
    worker.terminate();
  }
}

function requestBuild(worker: Worker, compact: ArrayBuffer): Promise<Uint8Array<ArrayBuffer>> {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Dictionary build timed out')), BUILD_TIMEOUT);

    worker.addEventListener('message', ({ data }: MessageEvent<Uint8Array<ArrayBuffer>>) => {
      clearTimeout(timeout);
      resolve(data);
    });

    worker.addEventListener('error', (event) => {
      // An error left unhandled here is reported on the solver worker too, which the page then discards.
      event.preventDefault();
      clearTimeout(timeout);
      reject(new Error(`Dictionary build failed: ${event.message}`));
    });

    worker.postMessage(compact, [compact]);
  });
}
