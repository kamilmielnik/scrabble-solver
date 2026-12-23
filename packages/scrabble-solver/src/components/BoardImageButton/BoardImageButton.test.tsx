import { act, fireEvent, screen } from '@testing-library/react';
import { describe, expect, it, spyOn } from 'bun:test';

import english from '../../i18n/languages/english.json';
import { boardImageSlice } from '../../state/boardImage';
import { renderWithStore } from '../../test/render';

import { BoardImageButton } from './BoardImageButton';

describe('BoardImageButton', () => {
  it('asks for an image', () => {
    renderWithStore(<BoardImageButton />);
    const click = spyOn(getInput(), 'click');

    fireEvent.click(getButton());

    expect(click).toHaveBeenCalledTimes(1);
    expect(getInput().accept).toBe('image/*');
  });

  it('submits the picked image and shows that it is being read', () => {
    const { store } = renderWithStore(<BoardImageButton />);
    const image = new File(['image'], 'board.png', { type: 'image/png' });

    expect(getButton().getAttribute('aria-busy')).toBe('false');
    fireEvent.change(getInput(), { target: { files: [image] } });

    expect(store.actions).toEqual([boardImageSlice.actions.submit(image)]);
    expect(getButton().getAttribute('aria-busy')).toBe('true');
    act(() => {
      store.dispatch(boardImageSlice.actions.submitSuccess({ isPartial: false }));
    });
    expect(getButton().getAttribute('aria-busy')).toBe('false');
  });

  it('does nothing when no image was picked', () => {
    const { store } = renderWithStore(<BoardImageButton />);

    fireEvent.change(getInput(), { target: { files: [] } });

    expect(store.actions).toEqual([]);
  });
});

function getButton(): HTMLElement {
  return screen.getByRole('button', { name: english['board-image'] });
}

function getInput(): HTMLInputElement {
  return screen.getByTestId<HTMLInputElement>('board-image-input');
}
