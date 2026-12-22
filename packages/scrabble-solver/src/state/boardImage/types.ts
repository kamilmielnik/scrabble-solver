import type { BoardImageErrorReason } from '@/types';

export interface BoardImageState {
  error: BoardImageErrorReason | undefined;
  isLoading: boolean;
}
