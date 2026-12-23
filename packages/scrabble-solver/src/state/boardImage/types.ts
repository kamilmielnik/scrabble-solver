import type { BoardImageErrorReason } from '@/types';

export interface BoardImageState {
  error: BoardImageErrorReason | undefined;
  isLoading: boolean;
  /** Whether the last image showed only a part of the board, so its tiles can be in wrong places. */
  isPartial: boolean;
}
