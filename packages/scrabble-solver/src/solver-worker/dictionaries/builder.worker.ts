/// <reference lib="WebWorker" />

import { expandDictionary } from './expandDictionary';

declare const self: DedicatedWorkerGlobalScope;

// Throwing is how it reports a failure: `buildDictionary` listens to the error event.
self.addEventListener('message', ({ data }: MessageEvent<ArrayBuffer>) => {
  const dictionary = expandDictionary(data);
  self.postMessage(dictionary, [dictionary.buffer]);
});
