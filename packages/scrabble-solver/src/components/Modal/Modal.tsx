import { FloatingFocusManager, FloatingPortal, useFloating, useTransitionStatus } from '@floating-ui/react';
import classNames from 'classnames';
import {
  type FunctionComponent,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useState,
} from 'react';

import CrossSquareFill from '@/icons/CrossSquareFill.svg';
import { TRANSITION_DURATION_LONG } from '@/parameters';
import { useTranslate } from '@/state';

import { IconButton } from '../IconButton';

import { Section } from './components';
import styles from './Modal.module.scss';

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

  const handleOpenChange = useCallback(
    (open: boolean) => {
      if (!open) {
        onClose();
      }
    },
    [onClose],
  );

  const { context, refs } = useFloating({ open: isOpen, onOpenChange: handleOpenChange });
  const { isMounted, status } = useTransitionStatus(context, { duration: TRANSITION_DURATION_LONG });

  const handleEscape = useCallback(
    (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        // Escape pressed outside the modal: focus is somewhere in the page, and it stays there.
        setShouldReturnFocusAfterClose(false);
        setTimeout(() => {
          onClose();
        }, 0);
      }
    },
    [onClose],
  );
  const handleKeyDown = useCallback(
    (event: ReactKeyboardEvent<HTMLDivElement>) => {
      if (event.key === 'Escape') {
        // Escape pressed inside the modal closes this modal only: stopping the event keeps it from `handleEscape`,
        // which every mounted modal listens with, so stacked modals close one at a time.
        event.stopPropagation();
        onClose();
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

  if (!isMounted) {
    return null;
  }

  return (
    <FloatingPortal>
      <FloatingFocusManager
        closeOnFocusOut={false}
        context={context}
        disabled={!isOpen}
        initialFocus={refs.floating}
        returnFocus={shouldReturnFocusAfterClose}
      >
        <div
          aria-label={title}
          aria-modal="true"
          className={classNames(styles.modal, modalClassName, { [styles.open]: status === 'open' })}
          data-status={status}
          ref={refs.setFloating}
          role="dialog"
          tabIndex={-1}
          onKeyDown={handleKeyDown}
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
          </div>
        </div>
      </FloatingFocusManager>
    </FloatingPortal>
  );
};

export const Modal = Object.assign(ModalBase, {
  Section,
});
