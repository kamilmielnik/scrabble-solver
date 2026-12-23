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

import { Alert } from '../Alert';
import { IconButton } from '../IconButton';

import styles from './BoardImageAlert.module.scss';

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
            {translate(error ? `board-image.error.${error}` : 'board-image.partial')}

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
