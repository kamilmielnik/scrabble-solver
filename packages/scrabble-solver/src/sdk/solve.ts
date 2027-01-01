import { type ResultJson, Board, Result } from '@scrabble-solver/types';

import { solveLocally } from '@/solver-worker';
import { type SolveRequestPayload } from '@/types';

import { fetchJson } from './fetchJson';

export const solve = async ({ board, characters, game, locale }: SolveRequestPayload): Promise<Result[]> => {
  const payload = { board, characters, game, locale };
  const decodedBoard = Board.fromJson(board);
  const packed = await solveLocally(payload);

  if (packed) {
    return Result.fromPacked(packed, decodedBoard, locale);
  }

  const json = await fetchJson<ResultJson[]>('/api/solve', {
    method: 'POST',
    body: JSON.stringify(payload),
  });

  return json.map((result) => Result.fromJson(result, decodedBoard, locale));
};
