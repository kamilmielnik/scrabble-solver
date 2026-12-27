import { COMMA_ARABIC, COMMA_LATIN } from '@scrabble-solver/constants';
import { type TextDirection, Locale } from '@scrabble-solver/types';

interface LocaleFeatures {
  /** Whether `board-reader` knows the letters of this language, see `training/board-reader`. */
  boardImages: boolean;
  comma: string;
  consonants: boolean;
  direction: TextDirection;
  label: string;
  locale: Locale;
  name: string;
  separator: string;
  vowels: boolean;
}

export const LOCALE_FEATURES: Record<Locale, LocaleFeatures> = {
  [Locale.CA_ES]: {
    boardImages: true,
    comma: COMMA_LATIN,
    consonants: true,
    direction: 'ltr',
    label: 'Català',
    locale: Locale.CA_ES,
    name: 'Catalan',
    separator: `${COMMA_LATIN} `,
    vowels: true,
  },
  [Locale.DE_DE]: {
    boardImages: true,
    comma: COMMA_LATIN,
    consonants: true,
    direction: 'ltr',
    label: 'Deutsch',
    locale: Locale.DE_DE,
    name: 'German',
    separator: `${COMMA_LATIN} `,
    vowels: true,
  },
  [Locale.EN_GB]: {
    boardImages: true,
    comma: COMMA_LATIN,
    consonants: true,
    direction: 'ltr',
    label: 'English (GB)',
    locale: Locale.EN_GB,
    name: 'English (GB)',
    separator: `${COMMA_LATIN} `,
    vowels: true,
  },
  [Locale.EN_US]: {
    boardImages: true,
    comma: COMMA_LATIN,
    consonants: true,
    direction: 'ltr',
    label: 'English (US)',
    locale: Locale.EN_US,
    name: 'English (US)',
    separator: `${COMMA_LATIN} `,
    vowels: true,
  },
  [Locale.ES_ES]: {
    boardImages: true,
    comma: COMMA_LATIN,
    consonants: true,
    direction: 'ltr',
    label: 'Español',
    locale: Locale.ES_ES,
    name: 'Spanish',
    separator: `${COMMA_LATIN} `,
    vowels: true,
  },
  [Locale.FA_IR]: {
    boardImages: false,
    comma: COMMA_ARABIC,
    consonants: false,
    direction: 'rtl',
    label: 'فارسی',
    locale: Locale.FA_IR,
    name: 'Persian',
    separator: `${COMMA_ARABIC} `,
    vowels: false,
  },
  [Locale.FR_FR]: {
    boardImages: true,
    comma: COMMA_LATIN,
    consonants: true,
    direction: 'ltr',
    label: 'Français',
    locale: Locale.FR_FR,
    name: 'French',
    separator: `${COMMA_LATIN} `,
    vowels: true,
  },
  [Locale.IT_IT]: {
    boardImages: true,
    comma: COMMA_LATIN,
    consonants: true,
    direction: 'ltr',
    label: 'Italiano',
    locale: Locale.IT_IT,
    name: 'Italian',
    separator: `${COMMA_LATIN} `,
    vowels: true,
  },
  [Locale.NL_NL]: {
    boardImages: true,
    comma: COMMA_LATIN,
    consonants: true,
    direction: 'ltr',
    label: 'Nederlands',
    locale: Locale.NL_NL,
    name: 'Dutch',
    separator: `${COMMA_LATIN} `,
    vowels: true,
  },
  [Locale.PL_PL]: {
    boardImages: true,
    comma: COMMA_LATIN,
    consonants: true,
    direction: 'ltr',
    label: 'Polski',
    locale: Locale.PL_PL,
    name: 'Polish',
    separator: `${COMMA_LATIN} `,
    vowels: true,
  },
  [Locale.RO_RO]: {
    boardImages: true,
    comma: COMMA_LATIN,
    consonants: true,
    direction: 'ltr',
    label: 'Română',
    locale: Locale.RO_RO,
    name: 'Romanian',
    separator: `${COMMA_LATIN} `,
    vowels: true,
  },
  [Locale.TR_TR]: {
    boardImages: true,
    comma: COMMA_LATIN,
    consonants: true,
    direction: 'ltr',
    label: 'Türkçe',
    locale: Locale.TR_TR,
    name: 'Turkish',
    separator: `${COMMA_LATIN} `,
    vowels: true,
  },
};
