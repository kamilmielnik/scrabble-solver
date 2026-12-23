import classNames from 'classnames';
import { type FunctionComponent, memo } from 'react';

import { LOCALE_FEATURES } from '@/i18n/constants';
import CardChecklist from '@/icons/CardChecklist.svg';
import Cog from '@/icons/Cog.svg';
import Eraser from '@/icons/Eraser.svg';
import Github from '@/icons/Github.svg';
import KeyboardFill from '@/icons/KeyboardFill.svg';
import List from '@/icons/List.svg';
import Sack from '@/icons/Sack.svg';
import { GITHUB_PROJECT_URL } from '@/parameters';
import { selectBoardImageIsLoading, selectConfig, selectLocale, useTranslate, useTypedSelector } from '@/state';

import { BoardImageButton } from '../BoardImageButton';
import { IconButton } from '../IconButton';
import { Spinner } from '../Spinner';

import styles from './NavButtons.module.scss';
import { selectHasInvalidWords, selectHasOverusedTiles } from './selectors';

interface Props {
  onClear: () => void;
  onShowKeyMap: () => void;
  onShowMenu: () => void;
  onShowRemainingTiles: () => void;
  onShowSettings: () => void;
  onShowWords: () => void;
}

const NavButtonsBase: FunctionComponent<Props> = ({
  onClear,
  onShowKeyMap,
  onShowMenu,
  onShowRemainingTiles,
  onShowSettings,
  onShowWords,
}) => {
  const translate = useTranslate();
  const config = useTypedSelector(selectConfig);
  const locale = useTypedSelector(selectLocale);
  const isBoardImageLoading = useTypedSelector(selectBoardImageIsLoading);
  const hasInvalidWords = useTypedSelector(selectHasInvalidWords);
  const hasOverusedTiles = useTypedSelector(selectHasOverusedTiles);

  return (
    <div className={styles.navButtons}>
      <div className={styles.group}>
        <IconButton
          aria-label={translate('common.clear')}
          className={styles.button}
          Icon={Eraser}
          tooltip={translate('common.clear')}
          onClick={onClear}
        />

        {LOCALE_FEATURES[locale].boardImages && (
          <BoardImageButton className={classNames(styles.button, styles.boardImageButton)} />
        )}
      </div>

      <div className={styles.separator} />

      <div className={classNames(styles.group, styles.fullNav)}>
        {config.supportsRemainingTiles && (
          <IconButton
            aria-label={translate('remaining-tiles')}
            className={classNames(styles.button, {
              [styles.error]: hasOverusedTiles,
            })}
            Icon={Sack}
            tooltip={translate('remaining-tiles')}
            onClick={onShowRemainingTiles}
          />
        )}

        <IconButton
          aria-label={translate('words')}
          className={classNames(styles.button, {
            [styles.error]: hasInvalidWords,
          })}
          Icon={CardChecklist}
          tooltip={translate('words')}
          onClick={onShowWords}
        />
      </div>

      <div className={classNames(styles.separator, styles.fullNav)} />

      <div className={classNames(styles.group, styles.fullNav)}>
        <IconButton.Link
          aria-label={translate('github')}
          className={styles.button}
          href={GITHUB_PROJECT_URL}
          Icon={Github}
          rel="noopener noreferrer"
          target="_blank"
          tooltip={translate('github')}
        />
      </div>

      <div className={classNames(styles.separator, styles.fullNav)} />

      <div className={classNames(styles.group, styles.fullNav)}>
        <IconButton
          aria-label={translate('keyMap')}
          className={classNames(styles.button, styles.keyMapButton)}
          Icon={KeyboardFill}
          tooltip={translate('keyMap')}
          onClick={onShowKeyMap}
        />

        <IconButton
          aria-label={translate('settings')}
          className={styles.button}
          data-testid="settings-button"
          Icon={Cog}
          tooltip={translate('settings')}
          onClick={onShowSettings}
        />
      </div>

      <div className={classNames(styles.group, styles.shortNav)}>
        <IconButton
          aria-busy={isBoardImageLoading}
          aria-label={translate('menu')}
          className={styles.button}
          Icon={isBoardImageLoading ? Spinner : List}
          tooltip={translate('menu')}
          onClick={onShowMenu}
        />
      </div>
    </div>
  );
};

export const NavButtons = memo(NavButtonsBase);
