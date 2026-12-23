import { type FunctionComponent, useCallback, useRef } from 'react';

import CameraFill from '@/icons/CameraFill.svg';
import { selectBoardImageIsLoading, useTranslate, useTypedSelector } from '@/state';

import { BoardImageInput } from '../BoardImageInput';
import { IconButton } from '../IconButton';
import { Spinner } from '../Spinner';

interface Props {
  className?: string;
}

export const BoardImageButton: FunctionComponent<Props> = ({ className }) => {
  const translate = useTranslate();
  const isLoading = useTypedSelector(selectBoardImageIsLoading);
  const inputRef = useRef<HTMLInputElement>(null);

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

      <BoardImageInput ref={inputRef} />
    </>
  );
};
