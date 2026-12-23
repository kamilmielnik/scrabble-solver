/// <reference lib="WebWorker" />

import { getNetworks } from './getNetworks';
import { type BoardReaderRequest, type BoardReaderResponse } from './messages';
import { type Networks, recognizeBoard } from './recognition/recognizeBoard';

declare const self: DedicatedWorkerGlobalScope;

let networks: Promise<Networks> | undefined;

self.addEventListener('message', ({ data }: MessageEvent<BoardReaderRequest>) => {
  // eslint-disable-next-line @typescript-eslint/no-floating-promises
  respond(data);
});

async function respond({ alphabet, id, image }: BoardReaderRequest): Promise<void> {
  try {
    networks ??= downloadNetworks();
    const cells = recognizeBoard(await networks, image, alphabet);
    self.postMessage({ cells, id, outcome: 'answered' } satisfies BoardReaderResponse);
  } catch {
    self.postMessage({ id, outcome: 'failed' } satisfies BoardReaderResponse);
  }
}

async function downloadNetworks(): Promise<Networks> {
  const [cells, kernels, locator] = await Promise.all([
    download(new URL('./models/cells.bin', import.meta.url)),
    download(new URL('./models/kernels.wasm', import.meta.url)),
    download(new URL('./models/locator.bin', import.meta.url)),
  ]);

  return getNetworks({ cells, kernels, locator });
}

async function download(url: URL): Promise<ArrayBuffer> {
  const response = await fetch(url);

  if (!response.ok) {
    throw new Error(`Cannot download ${url.pathname}: ${response.status}`);
  }

  return response.arrayBuffer();
}
