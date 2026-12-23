import { type FunctionComponent } from 'react';
import { useDispatch } from 'react-redux';

import CrossSquareFill from '@/icons/CrossSquareFill.svg';
import {
  boardImageSlice,
  selectBoardImageError,
  selectBoardImageIsPartial,
  useTranslate,
  useTypedSelector,
} from '@/state';
import { type BoardImageErrorReason, type TranslationKey } from '@/types';

import { Alert } from '../Alert';
import { IconButton } from '../IconButton';

import styles from './BoardImageAlert.module.scss';

const ERROR_TRANSLATION_KEYS: Record<BoardImageErrorReason, TranslationKey> = {
  failed: 'board-image.error.failed',
  'not-found': 'board-image.error.not-found',
  'too-big': 'board-image.error.too-big',
  unreadable: 'board-image.error.unreadable',
};

export const BoardImageAlert: FunctionComponent = () => {
  const dispatch = useDispatch();
  const translate = useTranslate();
  const error = useTypedSelector(selectBoardImageError);
  const isPartial = useTypedSelector(selectBoardImageIsPartial);

  return (
    <div className={styles.boardImageAlert} role="alert">
      {(error || isPartial) && (
        <Alert className={styles.alert} variant={error ? 'error' : 'warning'}>
          <div className={styles.content}>
            {translate(error ? ERROR_TRANSLATION_KEYS[error] : 'board-image.partial')}

            <IconButton
              aria-label={translate('common.close')}
              className={styles.closeButton}
              Icon={CrossSquareFill}
              tooltip={translate('common.close')}
              onClick={() => dispatch(boardImageSlice.actions.dismissAlert())}
            />
          </div>
        </Alert>
      )}
    </div>
  );
};
