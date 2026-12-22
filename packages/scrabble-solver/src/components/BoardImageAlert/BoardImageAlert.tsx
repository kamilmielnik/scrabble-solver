import { type FunctionComponent } from 'react';
import { useDispatch } from 'react-redux';

import CrossSquareFill from '@/icons/CrossSquareFill.svg';
import { boardImageSlice, selectBoardImageError, useTranslate, useTypedSelector } from '@/state';

import { Alert } from '../Alert';
import { IconButton } from '../IconButton';

import styles from './BoardImageAlert.module.scss';

export const BoardImageAlert: FunctionComponent = () => {
  const dispatch = useDispatch();
  const translate = useTranslate();
  const error = useTypedSelector(selectBoardImageError);

  return (
    <div className={styles.boardImageAlert} role="alert">
      {error && (
        <Alert className={styles.alert} variant="error">
          <div className={styles.content}>
            {translate(`board-image.error.${error}`)}

            <IconButton
              aria-label={translate('common.close')}
              className={styles.closeButton}
              Icon={CrossSquareFill}
              tooltip={translate('common.close')}
              onClick={() => dispatch(boardImageSlice.actions.dismissError())}
            />
          </div>
        </Alert>
      )}
    </div>
  );
};
