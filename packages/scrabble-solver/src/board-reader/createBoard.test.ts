import { getConfig } from '@scrabble-solver/configs';
import { type Config, Game, Locale } from '@scrabble-solver/types';
import { describe, expect, it } from 'bun:test';

import { isBoardValid } from '../api/isBoardValid';

import { type BoardImageError } from './BoardImageError';
import { createBoard } from './createBoard';
import { BLANK_TILE, EMPTY } from './recognition/constants';
import { type RecognizedCell } from './recognition/types';

const english = getConfig(Game.Scrabble, Locale.EN_US);

describe('createBoard', () => {
  it('fills a board of the same size in place', () => {
    const cells = createCells(15, 15, { '0,0': 'A', '14,14': 'Z' });
    const board = createBoard(cells, english);

    expect(board.rows[0][0].tile.character).toBe('a');
    expect(board.rows[14][14].tile.character).toBe('z');
    expect(board.getTilesCount()).toBe(2);
  });

  it('centers a smaller board, so that its center stays the center', () => {
    const board = createBoard(createCells(11, 9, { '5,4': 'A' }), english);

    expect(board.center.tile.character).toBe('a');
  });

  it('crops a bigger board if only empty cells are outside', () => {
    const board = createBoard(createCells(17, 17, { '8,8': 'A' }), english);

    expect(board.center.tile.character).toBe('a');
    expect(board.columnsCount).toBe(english.boardWidth);
  });

  it('rejects a bigger board with tiles outside', () => {
    expect(readReason(() => createBoard(createCells(17, 17, { '0,8': 'A' }), english))).toBe('too-big');
    expect(readReason(() => createBoard(createCells(17, 17, { '8,16': 'A' }), english))).toBe('too-big');
  });

  it.each([
    [Locale.TR_TR, 'İ', 'i'],
    [Locale.TR_TR, 'I', 'ı'],
    [Locale.PL_PL, 'Ż', 'ż'],
    [Locale.ES_ES, 'CH', 'ch'],
    [Locale.CA_ES, 'L·L', 'l·l'],
  ])('turns the %s letter %s into the tile %s', (locale, letter, tile) => {
    const board = createBoard(createCells(15, 15, { '7,7': letter }), getConfig(Game.Scrabble, locale));

    expect(board.center.tile.character).toBe(tile);
    expect(board.center.tile.isBlank).toBe(false);
  });

  it.each([
    ['along a row', { '5,7': 'C', '6,7': 'A', '7,7': 'L', '8,7': 'L', '9,7': 'E' }],
    ['along a column', { '7,5': 'C', '7,6': 'A', '7,7': 'L', '7,8': 'L', '7,9': 'E' }],
    ['next to another one', { '7,7': 'L', '7,8': 'L', '8,7': 'L', '8,8': 'L' }],
    ['at the edge', { '13,14': 'L', '14,13': 'R', '14,14': 'R' }],
  ])('joins tiles that spell a digraph %s, so that the board can be solved', (_name, tiles) => {
    const spanish = getConfig(Game.Scrabble, Locale.ES_ES);
    const board = createBoard(createCells(15, 15, tiles), spanish);

    expect(isBoardValid(board.toJson(), spanish)).toBe(true);
    expect(board.getTilesCount()).toBeLessThan(Object.keys(tiles).length);
  });

  it('joins a digraph into its first cell, which stays a blank', () => {
    const cells = createCells(15, 15, { '7,7': 'L', '8,7': 'L', '9,7': 'A' });
    cells[7][7].isUsedBlank = true;
    const [, , , , , , , digraph, cleared, next] = createBoard(cells, getConfig(Game.Scrabble, Locale.ES_ES)).rows[7];

    expect(digraph.tile.toJson()).toEqual({ character: 'll', isBlank: true });
    expect(cleared.hasTile()).toBe(false);
    expect(cleared.isEmpty).toBe(true);
    expect(next.tile.character).toBe('a');
  });

  it('marks unread blanks with a character that is a tile in no language', () => {
    const configs = Object.values(Locale).map((locale) => getConfig(Game.Scrabble, locale));

    for (const { character, isBlank } of configs.map(readBlank)) {
      expect(isBlank).toBe(true);
      expect(configs.some((config) => config.hasCharacter(character) || config.isDigraphPart(character))).toBe(false);
    }
  });

  it('puts a letter without a tile on a blank', () => {
    const board = createBoard(createCells(15, 15, { '7,7': 'Ö' }), getConfig(Game.Scrabble, Locale.NB_NO));

    expect(board.center.tile.toJson()).toEqual({ character: 'ö', isBlank: true });
  });

  it('keeps the letters of used blanks', () => {
    const cells = createCells(15, 15, { '7,7': 'A' });
    cells[7][7].isUsedBlank = true;

    expect(createBoard(cells, english).center.tile.toJson()).toEqual({ character: 'a', isBlank: true });
  });
});

function createCells(columns: number, rows: number, tiles: Record<string, string>): RecognizedCell[][] {
  return Array.from({ length: rows }, (_row, y) => {
    return Array.from({ length: columns }, (_column, x) => {
      return { confidence: 1, isUsedBlank: false, value: tiles[`${x},${y}`] ?? EMPTY };
    });
  });
}

function readBlank(config: Config) {
  return createBoard(createCells(15, 15, { '7,7': BLANK_TILE }), config).center.tile;
}

function readReason(callback: () => void): string | undefined {
  try {
    callback();
    return undefined;
  } catch (error) {
    return (error as BoardImageError).reason;
  }
}
