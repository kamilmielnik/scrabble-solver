import { type Bingo } from './Bingo';
import { type BonusJson } from './BonusJson';
import { type Game } from './Game';
import { type Locale } from './Locale';
import { type TileConfig } from './TileConfig';

export interface ConfigJson {
  bingo: Bingo;
  /** Letters of the language that have no tile, so that only a blank can stand for them. */
  blankOnlyCharacters?: string[];
  blankScore: number;
  blanksCount: number;
  boardHeight: number;
  boardWidth: number;
  bonuses: BonusJson[];
  game: Game;
  locale: Locale;
  name: string;
  rackSize: number;
  tiles: TileConfig[];
}
