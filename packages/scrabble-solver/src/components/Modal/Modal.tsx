import classNames from 'classnames';
import { type FocusEvent, type FunctionComponent, type ReactNode, useCallback, useEffect, useState } from 'react';
import ReactModal from 'react-modal';

import CrossSquareFill from '@/icons/CrossSquareFill.svg';
import { TRANSITION_DURATION_LONG } from '@/parameters';
import { useTranslate } from '@/state';

import { IconButton } from '../IconButton';

import { Section } from './components';
import styles from './Modal.module.scss';

if (typeof document !== 'undefined') {
  ReactModal.setAppElement('#__next');
}

const FOCUSABLE_SELECTOR = 'a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"])';

/**
 * react-modal wraps Tab only when focus is on the last tabbable element it finds, and the browser stops once per
 * radio group, not once per radio. So Tab past a radio group leaves the modal, and the browser decides where focus
 * lands next: Firefox 159 picks the app behind the modal. The guard is the last tab stop and wraps on its own.
 * @see https://github.com/reactjs/react-modal/issues/636
 */
const handleFocusGuardFocus = (event: FocusEvent<HTMLElement>): void => {
  const guard = event.currentTarget;
  const focusable = guard.closest('[role="dialog"]')?.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR) ?? [];
  const first = Array.from(focusable).find((element) => element !== guard && !element.matches(':disabled'));

  first?.focus();
};

export interface Props {
  children: ReactNode;
  className?: string;
  footer?: ReactNode;
  isOpen: boolean;
  modalClassName?: string;
  title: string;
  onClose: () => void;
}

const ModalBase: FunctionComponent<Props> = ({
  children,
  className,
  footer,
  isOpen,
  modalClassName,
  title,
  onClose,
}) => {
  const translate = useTranslate();
  const [shouldReturnFocusAfterClose, setShouldReturnFocusAfterClose] = useState(true);

  const handleEscape = useCallback(
    (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setShouldReturnFocusAfterClose(false);
        setTimeout(() => {
          onClose();
        }, 0);
      }
    },
    [onClose],
  );

  useEffect(() => {
    document.addEventListener('keydown', handleEscape);

    return () => {
      document.removeEventListener('keydown', handleEscape);
    };
  }, [handleEscape]);

  useEffect(() => {
    if (isOpen) {
      setShouldReturnFocusAfterClose(true);
    }
  }, [isOpen]);

  return (
    <ReactModal
      aria={{ modal: true }}
      className={{
        afterOpen: styles.afterOpen,
        base: classNames(styles.modal, modalClassName),
        beforeClose: styles.beforeClose,
      }}
      closeTimeoutMS={TRANSITION_DURATION_LONG}
      contentLabel={title}
      isOpen={isOpen}
      overlayClassName={styles.overlay}
      role="dialog"
      shouldReturnFocusAfterClose={shouldReturnFocusAfterClose}
      onRequestClose={onClose}
    >
      <div className={classNames(styles.container, className)}>
        <div className={styles.header}>
          <h1 className={styles.title}>{title}</h1>

          <IconButton
            aria-label={translate('common.close')}
            className={styles.closeButton}
            Icon={CrossSquareFill}
            tooltip={translate('common.close')}
            onClick={onClose}
          />
        </div>

        <div className={styles.content}>{children}</div>

        {footer && <div className={styles.footer}>{footer}</div>}

        <span
          aria-hidden="true"
          className={styles.focusGuard}
          data-testid="modal-focus-guard"
          tabIndex={0}
          onFocus={handleFocusGuardFocus}
        />
      </div>
    </ReactModal>
  );
};

export const Modal = Object.assign(ModalBase, {
  Section,
});
