import { useEffect } from 'react';
import { useDispatch } from 'react-redux';

import { LOCALE_FEATURES } from '@/i18n/constants';
import { boardImageSlice, selectLocale, useTypedSelector } from '@/state';

/**
 * Fills the board from an image pasted anywhere on the page.
 */
export const useBoardImagePaste = () => {
  const dispatch = useDispatch();
  const { boardImages } = LOCALE_FEATURES[useTypedSelector(selectLocale)];

  useEffect(() => {
    const handlePaste = (event: ClipboardEvent) => {
      const files = Array.from(event.clipboardData?.files ?? []);
      const image = files.find(({ type }) => type.startsWith('image/'));

      if (!image || isTextPaste(event, files)) {
        return;
      }

      event.preventDefault();
      event.stopPropagation();

      if (boardImages) {
        dispatch(boardImageSlice.actions.submit(image));
      }
    };

    // Has to run before the handlers of the board and the rack: they take an image for an empty text and remove a tile
    document.addEventListener('paste', handlePaste, { capture: true });

    return () => document.removeEventListener('paste', handlePaste, { capture: true });
  }, [boardImages, dispatch]);
};

/**
 * Office apps copy text together with its picture. File managers copy files together with their names, paths or URLs,
 * one in a line, which are no text to type.
 */
function isTextPaste({ clipboardData, target }: ClipboardEvent, files: File[]): boolean {
  const text = clipboardData?.getData('text/plain').trim() ?? '';
  const lines = text.split(/[\r\n]+/);
  const namesFile = lines.some((line) => files.some(({ name }) => isReferenceTo(line.trim(), name)));

  return target instanceof HTMLInputElement && text !== '' && !namesFile;
}

function isReferenceTo(text: string, fileName: string): boolean {
  return [text, decodeUrl(text)].some((path) => path.split(/[/\\]/).at(-1) === fileName);
}

function decodeUrl(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}
