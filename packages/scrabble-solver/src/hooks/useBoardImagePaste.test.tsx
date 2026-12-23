import { Locale } from '@scrabble-solver/types';
import { fireEvent } from '@testing-library/react';
import { afterEach, describe, expect, it, mock } from 'bun:test';

import { boardImageSlice } from '../state/boardImage';
import { settingsInitialState } from '../state/settings';
import { renderHookWithStore } from '../test/render';

import { useBoardImagePaste } from './useBoardImagePaste';

const IMAGE = new File(['image'], 'board.png', { type: 'image/png' });

describe('useBoardImagePaste', () => {
  afterEach(() => {
    document.body.replaceChildren();
  });

  it('submits an image pasted anywhere, before other handlers see it', () => {
    const { input, onPaste, readSubmitted } = setup();

    expect(paste(document.body, [IMAGE])).toBe(false);
    expect(paste(input, [IMAGE])).toBe(false);
    expect(readSubmitted()).toEqual([IMAGE, IMAGE]);
    expect(onPaste).not.toHaveBeenCalled();
  });

  it('leaves text and other files alone', () => {
    const { input, onPaste, readSubmitted } = setup();

    expect(paste(input, [], 'word')).toBe(true);
    expect(paste(input, [new File([''], 'a.txt', { type: 'text/plain' })])).toBe(true);
    expect(readSubmitted()).toEqual([]);
    expect(onPaste).toHaveBeenCalledTimes(2);
  });

  it('prefers the text that comes with its picture only in text inputs', () => {
    const { input, readSubmitted } = setup();

    expect(paste(input, [IMAGE], 'word')).toBe(true);
    expect(readSubmitted()).toEqual([]);
    paste(document.body, [IMAGE], 'word');
    expect(readSubmitted()).toEqual([IMAGE]);
  });

  it.each([
    ['its name', 'my board.png', 'my board.png'],
    ['its path', 'my board.png', '/home/user/my board.png'],
    ['its Windows path', 'my board.png', String.raw`C:\Users\user\my board.png`],
    ['its URL', 'my board.png', 'file:///home/user/my%20board.png'],
    ['a name that is no valid URL', '100%.png', '100%.png'],
    ['the names of all copied files', 'my board.png', 'notes.txt\r\nmy board.png'],
  ])('takes a copied file for an image, although %s comes as text', (_name, fileName, text) => {
    const { input, onPaste, readSubmitted } = setup();
    const image = new File(['image'], fileName, { type: 'image/png' });

    expect(paste(input, [new File([''], 'notes.txt', { type: 'text/plain' }), image], text)).toBe(false);
    expect(readSubmitted()).toEqual([image]);
    expect(onPaste).not.toHaveBeenCalled();
  });

  it('ignores images in a language whose letters cannot be read, but keeps the tile', () => {
    const { input, onPaste, readSubmitted } = setup(Locale.FA_IR);

    expect(paste(input, [IMAGE])).toBe(false);
    expect(readSubmitted()).toEqual([]);
    expect(onPaste).not.toHaveBeenCalled();
  });

  it('stops listening on unmount', () => {
    const { readSubmitted, unmount } = setup();

    unmount();
    paste(document.body, [IMAGE]);

    expect(readSubmitted()).toEqual([]);
  });
});

function setup(locale = Locale.EN_US) {
  const input = document.createElement('input');
  const onPaste = mock();
  input.addEventListener('paste', onPaste);
  document.body.append(input);
  const { store, unmount } = renderHookWithStore(() => useBoardImagePaste(), {
    state: { settings: { ...settingsInitialState, locale } },
  });
  const readSubmitted = () => {
    return store.actions.filter(boardImageSlice.actions.submit.match).map(({ payload }) => payload);
  };

  return { input, onPaste, readSubmitted, unmount };
}

/** Returns false if the default action was prevented. */
function paste(target: Element, files: File[], text = ''): boolean {
  return fireEvent.paste(target, { clipboardData: { files, getData: () => text } });
}
