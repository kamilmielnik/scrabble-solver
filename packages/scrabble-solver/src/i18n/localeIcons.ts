import { Locale } from '@scrabble-solver/types';
import { type FunctionComponent, type SVGAttributes } from 'react';

import FlagCa from '@/icons/FlagCa.svg';
import FlagDe from '@/icons/FlagDe.svg';
import FlagEs from '@/icons/FlagEs.svg';
import FlagFa from '@/icons/FlagFa.svg';
import FlagFr from '@/icons/FlagFr.svg';
import FlagGb from '@/icons/FlagGb.svg';
import FlagIt from '@/icons/FlagIt.svg';
import FlagNl from '@/icons/FlagNl.svg';
import FlagNo from '@/icons/FlagNo.svg';
import FlagPl from '@/icons/FlagPl.svg';
import FlagRo from '@/icons/FlagRo.svg';
import FlagTr from '@/icons/FlagTr.svg';
import FlagUs from '@/icons/FlagUs.svg';

export const LOCALE_ICONS: Record<Locale, FunctionComponent<SVGAttributes<SVGElement>>> = {
  [Locale.CA_ES]: FlagCa,
  [Locale.DE_DE]: FlagDe,
  [Locale.EN_GB]: FlagGb,
  [Locale.EN_US]: FlagUs,
  [Locale.ES_ES]: FlagEs,
  [Locale.FA_IR]: FlagFa,
  [Locale.FR_FR]: FlagFr,
  [Locale.IT_IT]: FlagIt,
  [Locale.NB_NO]: FlagNo,
  [Locale.NL_NL]: FlagNl,
  [Locale.PL_PL]: FlagPl,
  [Locale.RO_RO]: FlagRo,
  [Locale.TR_TR]: FlagTr,
};
