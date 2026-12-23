import { act, fireEvent, screen } from '@testing-library/react';
import { describe, expect, it } from 'bun:test';

import english from '../../i18n/languages/english.json';
import { boardImageInitialState, boardImageSlice } from '../../state/boardImage';
import { renderWithStore } from '../../test/render';
import { type BoardImageErrorReason } from '../../types';

import { BoardImageAlert } from './BoardImageAlert';

describe('BoardImageAlert', () => {
  it.each<BoardImageErrorReason>(['failed', 'not-found', 'too-big', 'unreadable'])('explains %s', (reason) => {
    const { store } = renderWithStore(<BoardImageAlert />);

    expect(screen.getByRole('alert').textContent).toBe('');
    act(() => {
      store.dispatch(boardImageSlice.actions.submitFailure(reason));
    });

    expect(screen.getByRole('alert').textContent).toContain(english[`board-image.error.${reason}`]);
  });

  it('warns only about a board that was found in part', () => {
    const { store } = renderWithStore(<BoardImageAlert />);

    act(() => {
      store.dispatch(boardImageSlice.actions.submitSuccess({ isPartial: false }));
    });
    expect(screen.getByRole('alert').textContent).toBe('');
    act(() => {
      store.dispatch(boardImageSlice.actions.submitSuccess({ isPartial: true }));
    });
    expect(screen.getByRole('alert').textContent).toContain(english['board-image.partial']);
  });

  it.each([
    ['an error', { error: 'failed' as const }],
    ['the warning', { isPartial: true }],
  ])('closes %s', (_name, state) => {
    renderWithStore(<BoardImageAlert />, { state: { boardImage: { ...boardImageInitialState, ...state } } });

    fireEvent.click(screen.getByRole('button', { name: english['common.close'] }));

    expect(screen.getByRole('alert').textContent).toBe('');
  });
});
