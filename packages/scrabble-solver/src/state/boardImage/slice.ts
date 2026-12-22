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
    dismissError: (state) => {
      return { ...state, error: undefined };
    },

    submit: (_state, _action: PayloadAction<Blob>) => {
      return { error: undefined, isLoading: true };
    },

    submitFailure: (_state, action: PayloadAction<BoardImageErrorReason>) => {
      return { error: action.payload, isLoading: false };
    },

    submitSuccess: () => boardImageInitialState,
  },
  extraReducers: (builder) => {
    builder
      .addCase(boardSlice.actions.changeCellValue, (state) => {
        return state.error ? { ...state, error: undefined } : state;
      })
      // They cancel the image that is being read, see `onBoardImageSubmit` in `sagas.ts`
      .addCase(reset, () => boardImageInitialState)
      .addCase(settingsSlice.actions.changeGame, () => boardImageInitialState)
      .addCase(settingsSlice.actions.changeLocale, () => boardImageInitialState);
  },
});
