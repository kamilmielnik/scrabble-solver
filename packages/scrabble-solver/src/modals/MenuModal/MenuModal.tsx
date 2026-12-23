import { type FunctionComponent, memo, useCallback, useRef } from 'react';

import { BoardImageInput } from '@/components/BoardImageInput';
import { Button } from '@/components/Button';
import { Modal } from '@/components/Modal';
import { LOCALE_FEATURES } from '@/i18n/constants';
import { LOCALE_ICONS } from '@/i18n/localeIcons';
import BookHalf from '@/icons/BookHalf.svg';
import CameraFill from '@/icons/CameraFill.svg';
import CardChecklist from '@/icons/CardChecklist.svg';
import Cog from '@/icons/Cog.svg';
import Github from '@/icons/Github.svg';
import Sack from '@/icons/Sack.svg';
import { GITHUB_PROJECT_URL } from '@/parameters';
import { selectLocale, useTranslate, useTypedSelector } from '@/state';

import styles from './MenuModal.module.scss';

interface Props {
  className?: string;
  isOpen: boolean;
  onClose: () => void;
  onShowDictionary: () => void;
  onShowRemainingTiles: () => void;
  onShowSettings: () => void;
  onShowWords: () => void;
}

const MenuModalBase: FunctionComponent<Props> = ({
  className,
  isOpen,
  onClose,
  onShowDictionary,
  onShowRemainingTiles,
  onShowSettings,
  onShowWords,
}) => {
  const translate = useTranslate();
  const locale = useTypedSelector(selectLocale);
  const boardImageInputRef = useRef<HTMLInputElement>(null);
  const Icon = LOCALE_ICONS[locale];

  const handleBoardImageClick = useCallback(() => boardImageInputRef.current?.click(), []);

  return (
    <Modal
      className={className}
      isOpen={isOpen}
      modalClassName={styles.modal}
      title={translate('menu')}
      onClose={onClose}
    >
      {LOCALE_FEATURES[locale].boardImages && (
        <>
          <BoardImageInput ref={boardImageInputRef} onSubmit={onClose} />

          <Button
            aria-label={translate('board-image')}
            className={styles.button}
            Icon={CameraFill}
            wide
            onClick={handleBoardImageClick}
          >
            {translate('board-image')}
          </Button>
        </>
      )}

      <Button
        aria-label={translate('remaining-tiles')}
        className={styles.button}
        Icon={Sack}
        wide
        onClick={onShowRemainingTiles}
      >
        {translate('remaining-tiles')}
      </Button>

      <Button aria-label={translate('words')} className={styles.button} Icon={CardChecklist} wide onClick={onShowWords}>
        {translate('words')}
      </Button>

      <Button
        aria-label={translate('dictionary')}
        className={styles.button}
        Icon={BookHalf}
        wide
        onClick={onShowDictionary}
      >
        {translate('dictionary')}
      </Button>

      <Button.Link
        aria-label={translate('github')}
        className={styles.button}
        href={GITHUB_PROJECT_URL}
        Icon={Github}
        rel="noopener noreferrer"
        target="_blank"
        wide
      >
        {translate('github')}
      </Button.Link>

      <Button aria-label={translate('settings')} className={styles.button} Icon={Cog} wide onClick={onShowSettings}>
        <div className={styles.settings}>
          <div className={styles.settingsLabel}>{translate('settings')}</div>
          <Icon aria-hidden="true" className={styles.flag} role="img" />
        </div>
      </Button>
    </Modal>
  );
};

export const MenuModal = memo(MenuModalBase);
