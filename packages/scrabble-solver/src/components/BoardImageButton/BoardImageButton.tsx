import { type ChangeEvent, type FunctionComponent, useCallback, useRef } from 'react';
import { useDispatch } from 'react-redux';

import CameraFill from '@/icons/CameraFill.svg';
import { boardImageSlice, selectBoardImageIsLoading, useTranslate, useTypedSelector } from '@/state';

import { IconButton } from '../IconButton';
import { Spinner } from '../Spinner';

interface Props {
  className?: string;
}

export const BoardImageButton: FunctionComponent<Props> = ({ className }) => {
  const dispatch = useDispatch();
  const translate = useTranslate();
  const isLoading = useTypedSelector(selectBoardImageIsLoading);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleChange = useCallback(
    ({ target }: ChangeEvent<HTMLInputElement>) => {
      const image = target.files?.[0];

      if (image) {
        dispatch(boardImageSlice.actions.submit(image));
      }

      // Picking the same file again would not fire the event otherwise
      target.value = '';
    },
    [dispatch],
  );

  const handleClick = useCallback(() => inputRef.current?.click(), []);

  return (
    <>
      <IconButton
        aria-busy={isLoading}
        aria-label={translate('board-image')}
        className={className}
        Icon={isLoading ? Spinner : CameraFill}
        tooltip={translate('board-image')}
        onClick={handleClick}
      />

      <input
        accept="image/*"
        data-testid="board-image-input"
        hidden
        ref={inputRef}
        type="file"
        onChange={handleChange}
      />
    </>
  );
};
