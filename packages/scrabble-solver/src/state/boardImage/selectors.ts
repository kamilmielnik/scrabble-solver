import type { RootState } from '../types';

export const selectBoardImageError = (state: RootState) => state.boardImage.error;

export const selectBoardImageIsLoading = (state: RootState) => state.boardImage.isLoading;
