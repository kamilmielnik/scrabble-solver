import { registerRoute } from 'workbox-routing';

const BOARD_MODELS_CACHE = 'board-models';

/** The networks that read boards from images and their kernels, see `board-reader/index.worker.ts`. */
const BOARD_MODEL_PATH = /\/_next\/static\/media\/(\w+)\.\w+\.(?:bin|wasm)$/;

interface RequestDetails {
  event: ExtendableEvent;
  request: Request;
}

/**
 * They are as big as the rest of the app and most users never need them, so they are not precached (see
 * `next.config.js`), but saved when the first image is read. From then on, images can be read offline.
 */
export function routeBoardModels(): void {
  registerRoute(BOARD_MODEL_PATH, respondWithBoardModel);
}

/** The path has a hash of the content, so a saved model never gets stale. */
export async function respondWithBoardModel({ event, request }: RequestDetails): Promise<Response> {
  const cache = await caches.open(BOARD_MODELS_CACHE);
  const cachedResponse = await cache.match(request.url);

  if (cachedResponse) {
    return cachedResponse;
  }

  const response = await fetch(request);

  if (response.ok) {
    event.waitUntil(saveBoardModel(cache, request.url, response.clone()));
  }

  return response;
}

async function saveBoardModel(cache: Cache, url: string, response: Response): Promise<void> {
  const savedRequests = await cache.keys();
  // Another tab could have saved this very model in the meantime
  const outdatedRequests = savedRequests.filter((saved) => saved.url !== url && getName(saved.url) === getName(url));

  await cache.put(url, response);
  await Promise.all(outdatedRequests.map((saved) => cache.delete(saved)));
}

function getName(url: string): string | undefined {
  return BOARD_MODEL_PATH.exec(url)?.[1];
}
