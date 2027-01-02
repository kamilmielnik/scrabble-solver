/// <reference lib="WebWorker" />

import { getConfig } from '@scrabble-solver/configs';
import { BLANK } from '@scrabble-solver/constants';
import { solvePacked } from '@scrabble-solver/solver';
import { type Locale, Board, Tile } from '@scrabble-solver/types';

import { INVALID_BOARD_MESSAGE, isBoardValid } from '@/api/isBoardValid';
import { type SolveRequestPayload, type VerifiedWord, type VerifyRequestPayload } from '@/types';

import { revalidateDictionary } from './dictionaries';
import { getGaddag } from './getGaddag';
import { type SolverWorkerRequest, type SolverWorkerResponse } from './messages';
import { warmUpSolver } from './warmUpSolver';
import { yieldToQueuedMessages } from './yieldToQueuedMessages';

declare const self: DedicatedWorkerGlobalScope;

/**
 * Solves run synchronously on the single worker thread, so a burst of requests
 * would queue stale solves ahead of the latest one.
 */
let latestSolveId = 0;

/** The latest solve that had a dictionary here. Without one, the server solves instead. */
let latestLocalSolveId = 0;

self.addEventListener('message', ({ data }: MessageEvent<SolverWorkerRequest>) => {
  if (data.type === 'solve') {
    latestSolveId = data.id;
    // eslint-disable-next-line @typescript-eslint/no-floating-promises
    respond(data.id, () => handleSolve(data.id, data.payload));
  } else if (data.type === 'verify') {
    // eslint-disable-next-line @typescript-eslint/no-floating-promises
    respond(data.id, () => handleVerify(data.id, data.payload));
  } else if (data.type === 'prefetch') {
    prefetchDictionary(data.locale).catch(() => undefined);
  }
});

async function handleSolve(id: number, payload: SolveRequestPayload): Promise<SolverWorkerResponse> {
  const { board, characters, game, locale } = payload;
  const config = getConfig(game, locale);

  if (!isBoardValid(board, config)) {
    return { id, message: INVALID_BOARD_MESSAGE, outcome: 'rejected' };
  }

  const gaddag = await getGaddag(locale);
  revalidateInBackground(locale);

  if (!gaddag) {
    return { id, outcome: 'unavailable' };
  }

  latestLocalSolveId = id;
  await yieldToQueuedMessages();

  if (latestSolveId !== id) {
    return { id, outcome: 'superseded' };
  }

  const tiles = characters.map((character) => new Tile({ character, isBlank: character === BLANK }));
  return { data: solvePacked(gaddag, config, Board.fromJson(board), tiles), id, outcome: 'answered' };
}

async function handleVerify(
  id: number,
  { board: boardJson, game, locale }: VerifyRequestPayload,
): Promise<SolverWorkerResponse> {
  if (!isBoardValid(boardJson, getConfig(game, locale))) {
    return { id, message: INVALID_BOARD_MESSAGE, outcome: 'rejected' };
  }

  const gaddag = await getGaddag(locale);
  revalidateInBackground(locale);

  if (!gaddag) {
    return { id, outcome: 'unavailable' };
  }

  const board = Board.fromJson(boardJson);
  const words = board.getWords().sort((a, b) => a.word.localeCompare(b.word, locale));
  const invalidWords: VerifiedWord[] = [];
  const validWords: VerifiedWord[] = [];

  for (const word of words) {
    if (gaddag.has(word.word)) {
      validWords.push({ ...word, isValid: true });
    } else {
      invalidWords.push({ ...word, isValid: false });
    }
  }

  return { data: { invalidWords, validWords }, id, outcome: 'answered' };
}

/**
 * Deserializes the dictionary and warms up the solver ahead of the first solve,
 * so it does not pay the cold-start cost. Warms even when revalidation fails
 * (e.g. offline) - a previously cached dictionary can still be deserialized.
 */
async function prefetchDictionary(locale: Locale): Promise<void> {
  const previousLocalSolveId = latestLocalSolveId;

  try {
    await revalidateDictionary(locale);
  } catch {
    // Solving falls back to the server until a later revalidation succeeds.
  }

  const gaddag = await getGaddag(locale);

  if (gaddag) {
    const previousSolveId = latestSolveId;

    // A solve that runs here warms up the solver by itself, and must not wait.
    await warmUpSolver(gaddag, locale, () => {
      return latestSolveId === previousSolveId && latestLocalSolveId === previousLocalSolveId;
    });
  }
}

/**
 * Revalidation failures are expected (offline, server down) and must not
 * surface as unhandled rejections - solving keeps using the cached dictionary
 * until a later revalidation succeeds.
 */
function revalidateInBackground(locale: Locale): void {
  revalidateDictionary(locale).catch(() => undefined);
}

async function respond(id: number, handle: () => Promise<SolverWorkerResponse>): Promise<void> {
  try {
    const response = await handle();
    self.postMessage(response, getTransferables(response));
  } catch {
    self.postMessage({ id, outcome: 'unavailable' } satisfies SolverWorkerResponse);
  }
}

/** Results are only read on the main thread, so their arrays move there instead of being cloned. */
function getTransferables(response: SolverWorkerResponse): Transferable[] {
  if (response.outcome !== 'answered' || !('positions' in response.data)) {
    return [];
  }

  const { points, positions, tiles } = response.data;
  return [points.buffer, positions.buffer, tiles.buffer];
}
