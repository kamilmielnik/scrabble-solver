import { type PayloadAction, createSlice } from '@reduxjs/toolkit';

import { type BoardImageErrorReason } from '@/types';

import { reset } from '../actions';
import { boardSlice } from '../board';
import { settingsSlice } from '../settings';

import { boardImageInitialState } from './initialState';

export const boardImageSlice = createSlice({
  initialState: boardImageInitialState,
  name: 'boardImage',
  reducers: {
    dismissAlert: (state) => {
      return { ...state, error: undefined, isPartial: false };
    },

    submit: (_state, _action: PayloadAction<Blob>) => {
      return { ...boardImageInitialState, isLoading: true };
    },

    submitFailure: (_state, action: PayloadAction<BoardImageErrorReason>) => {
      return { ...boardImageInitialState, error: action.payload };
    },

    submitSuccess: (_state, action: PayloadAction<{ isPartial: boolean }>) => {
      return { ...boardImageInitialState, isPartial: action.payload.isPartial };
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(boardSlice.actions.changeCellValue, (state) => {
        return state.error || state.isPartial ? { ...state, error: undefined, isPartial: false } : state;
      })
      // They cancel the image that is being read, see `onBoardImageSubmit` in `sagas.ts`
      .addCase(reset, () => boardImageInitialState)
      .addCase(settingsSlice.actions.changeGame, () => boardImageInitialState)
      .addCase(settingsSlice.actions.changeLocale, () => boardImageInitialState);
  },
});
