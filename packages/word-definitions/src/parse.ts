import { Locale } from '@scrabble-solver/types';

import {
  catalan,
  dutch,
  english,
  french,
  german,
  italian,
  norwegian,
  persian,
  polish,
  romanian,
  spanish,
  turkish,
} from './languages';
import { normalizeDefinition, unique } from './lib';
import { type ParsingResult } from './types';

const parsePerLocale: Record<Locale, (html: string) => ParsingResult> = {
  [Locale.CA_ES]: catalan.parse,
  [Locale.DE_DE]: german.parse,
  [Locale.EN_GB]: english.parse,
  [Locale.EN_US]: english.parse,
  [Locale.ES_ES]: spanish.parse,
  [Locale.FA_IR]: persian.parse,
  [Locale.FR_FR]: french.parse,
  [Locale.IT_IT]: italian.parse,
  [Locale.NB_NO]: norwegian.parse,
  [Locale.NL_NL]: dutch.parse,
  [Locale.PL_PL]: polish.parse,
  [Locale.RO_RO]: romanian.parse,
  [Locale.TR_TR]: turkish.parse,
};

export const parse = (locale: Locale, html: string): ParsingResult => {
  const { definitions, exists } = parsePerLocale[locale](html);

  return {
    definitions: unique(definitions.map(normalizeDefinition).filter(Boolean)),
    exists,
  };
};
