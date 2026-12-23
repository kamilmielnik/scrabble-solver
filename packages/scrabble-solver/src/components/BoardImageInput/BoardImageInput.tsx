import { type ChangeEvent, type FunctionComponent, type RefObject, useCallback } from 'react';
import { useDispatch } from 'react-redux';

import { boardImageSlice } from '@/state';

interface Props {
  ref: RefObject<HTMLInputElement | null>;
  onSubmit?: () => void;
}

export const BoardImageInput: FunctionComponent<Props> = ({ ref, onSubmit }) => {
  const dispatch = useDispatch();

  const handleChange = useCallback(
    ({ target }: ChangeEvent<HTMLInputElement>) => {
      const image = target.files?.[0];

      if (image) {
        dispatch(boardImageSlice.actions.submit(image));
        onSubmit?.();
      }

      // Picking the same file again would not fire the event otherwise
      target.value = '';
    },
    [dispatch, onSubmit],
  );

  return (
    <input accept="image/*" data-testid="board-image-input" hidden ref={ref} type="file" onChange={handleChange} />
  );
};
