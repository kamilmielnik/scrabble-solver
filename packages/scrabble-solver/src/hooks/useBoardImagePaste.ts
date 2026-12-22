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
      const image = Array.from(event.clipboardData?.files ?? []).find(({ type }) => type.startsWith('image/'));

      if (!image || isTextPaste(event, image)) {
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
 * Office apps copy text together with its picture, and file managers copy a file together with its name.
 */
function isTextPaste({ clipboardData, target }: ClipboardEvent, image: File): boolean {
  const text = clipboardData?.getData('text/plain').trim() ?? '';
  return target instanceof HTMLInputElement && text !== '' && text !== image.name;
}
