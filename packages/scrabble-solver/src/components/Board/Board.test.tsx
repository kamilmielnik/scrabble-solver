/* eslint-disable max-lines */

import { type Action } from '@reduxjs/toolkit';
import { getConfig } from '@scrabble-solver/configs';
import { Board as BoardModel, Game, Locale } from '@scrabble-solver/types';
import { act, fireEvent, screen } from '@testing-library/react';

import english from '../../i18n/languages/english.json';
import { boardSlice } from '../../state/board';
import { cellFiltersSlice } from '../../state/cellFilters';
import { hoveredTileSlice } from '../../state/hoveredTile';
import { resultsInitialState, resultsSlice } from '../../state/results';
import { settingsInitialState, settingsSlice } from '../../state/settings';
import { solveInitialState } from '../../state/solve';
import type { RootState } from '../../state/types';
import { verifyInitialState } from '../../state/verify';
import { flushEffects } from '../../test/async';
import { createResult, createVerifiedWord } from '../../test/fixtures';
import { setLayout } from '../../test/media';
import { renderWithStore } from '../../test/render';
import { type TestStore } from '../../test/store';

import { Board } from './Board';

describe('rendering', () => {
  it('renders one cell per board square', () => {
    setup();

    expect(document.querySelectorAll('input')).toHaveLength(225);
  });

  it('labels columns with letters and rows with numbers by default', () => {
    setup();

    expect(readCoordinates().slice(0, 3)).toEqual(['A', 'B', 'C']);
    expect(screen.getByLabelText('Board: tile O15')).toBeDefined();
  });

  it('swaps letters and numbers in alternative mode', () => {
    setup({ settings: { ...settingsInitialState, showCoordinates: 'alternative' } });

    expect(readCoordinates().slice(0, 3)).toEqual(['1', '2', '3']);
    expect(screen.getByLabelText('Board: tile 15O')).toBeDefined();
  });

  it('shows tiles with their points', () => {
    setup({ board: createBoard({ 0: 'a' }) });

    expect(getCell('A1').value).toBe('a');
    expect(getCell('A1').parentElement?.textContent).toBe('a1');
  });

  it('applies the board background', () => {
    setup();

    expect(screen.getByTestId('board').style.backgroundImage).toContain('data:image/svg+xml');
  });

  it('sizes to the game', () => {
    setup({
      board: BoardModel.create(21, 21),
      settings: { ...settingsInitialState, game: Game.SuperScrabble },
    });

    expect(document.querySelectorAll('input')).toHaveLength(21 * 21);
  });

  it('marks tiles outside the active alphabet as invalid', () => {
    setup({ board: createBoard({ 0: 'ą' }) });

    expect(getCell('A1').parentElement?.className).toContain('invalid');
  });

  it('shows the candidate cells', () => {
    const candidate = createResult({ word: 'at', x: 0, y: 0 });

    setup({ results: { ...resultsInitialState, candidate } });

    expect(getCell('A1').value).toBe('a');
    expect(getCell('A1').parentElement?.getAttribute('role')).toBe('mark');
  });
});

describe('highlighting', () => {
  it('does not highlight anything by default', () => {
    setup({ board: createBoard({ 0: 'a' }) });

    expect(document.querySelectorAll('[role="mark"]')).toHaveLength(0);
  });

  /**
   * #91 - Hovering remaining tile highlights all same tiles on the board and rack
   * @see https://github.com/kamilmielnik/scrabble-solver/issues/91
   */
  it('highlights tiles of the hovered character only (#91)', () => {
    const { store } = setup({ board: createBoard({ 0: 'a', 1: 'b' }) });

    dispatch(store, hoveredTileSlice.actions.set('a'));

    expect(getCell('A1').parentElement?.getAttribute('role')).toBe('mark');
    expect(getCell('B1').parentElement?.getAttribute('role')).toBeNull();
  });

  it('does not highlight a blank played as the hovered letter', () => {
    const board = createBoard({ 0: 'a' });
    board.rows[0][0].tile.isBlank = true;

    const { store } = setup({ board });

    dispatch(store, hoveredTileSlice.actions.set('a'));

    expect(document.querySelectorAll('[role="mark"]')).toHaveLength(0);
  });

  /**
   * #91 - Hovering remaining tile highlights all same tiles on the board and rack
   * @see https://github.com/kamilmielnik/scrabble-solver/issues/91
   */
  it('highlights played blanks when the blank tile is hovered (#91)', () => {
    const board = createBoard({ 0: 'a', 1: 'b' });
    board.rows[0][0].tile.isBlank = true;

    const { store } = setup({ board });

    dispatch(store, hoveredTileSlice.actions.set(' '));

    expect(document.querySelectorAll('[role="mark"]')).toHaveLength(1);
    expect(getCell('A1').parentElement?.getAttribute('role')).toBe('mark');
  });

  /**
   * #427 - Highlight created words on board on hover
   * @see https://github.com/kamilmielnik/scrabble-solver/issues/427
   */
  it('highlights the cells of the hovered word (#427)', () => {
    const board = createBoard({ 0: 'a', 1: 't' });

    setup({
      board,
      hoveredWord: { word: createVerifiedWord({ word: 'at', x: 0, y: 0 }) },
      verify: { ...verifyInitialState, lastSolvedParameters: { board } },
    });

    expect(document.querySelectorAll('[role="mark"]')).toHaveLength(2);
  });

  it('combines every highlight source', () => {
    const board = createBoard({ 0: 'a', 1: 't', 5: 'x' });
    const candidate = createResult({ word: 'q', x: 9, y: 9 });

    const { store } = setup({
      board,
      hoveredWord: { word: createVerifiedWord({ word: 'at', x: 0, y: 0 }) },
      results: { ...resultsInitialState, candidate },
      verify: { ...verifyInitialState, lastSolvedParameters: { board } },
    });

    dispatch(store, hoveredTileSlice.actions.set('x'));

    expect(document.querySelectorAll('[role="mark"]')).toHaveLength(4);
  });

  /**
   * #198 - Highlight unreachable cells
   * @see https://github.com/kamilmielnik/scrabble-solver/issues/198
   */
  it('dims unreachable cells when the setting is on (#198)', () => {
    setup({
      board: createBoard({ 112: 'a' }),
      rack: ['a'],
      settings: { ...settingsInitialState, highlightUnreachableCells: true },
    });

    expect(getCell('A1').parentElement?.className).toContain('unreachable');
    expect(getCell('H7').parentElement?.className).not.toContain('unreachable');
  });
});

describe('cell filters', () => {
  it('shows a flag on an included cell and a ban on an excluded one', () => {
    setup({
      cellFilters: [
        { type: 'include', x: 1, y: 2 },
        { type: 'exclude', x: 3, y: 4 },
      ],
    });

    const icons = Array.from(document.querySelectorAll('.iconContainer svg')).map((icon) => {
      return icon.getAttribute('data-icon');
    });

    expect(icons).toEqual(['FlagFill.svg', 'Ban.svg']);
  });

  it('positions filter icons from the left in LTR', () => {
    setup({ cellFilters: [{ type: 'include', x: 1, y: 2 }] });

    const icon = document.querySelector<HTMLElement>('.iconContainer');

    expect(icon?.style.left).toContain('1 *');
    expect(icon?.style.right).toBe('');
  });

  it('positions filter icons from the right in RTL', () => {
    setup({
      cellFilters: [{ type: 'include', x: 1, y: 2 }],
      settings: { ...settingsInitialState, locale: Locale.FA_IR },
    });

    const icon = document.querySelector<HTMLElement>('.iconContainer');

    expect(icon?.style.right).toContain('1 *');
    expect(icon?.style.left).toBe('');
  });
});

describe('typing', () => {
  it('writes a letter and moves right', () => {
    const { store } = setup();

    type('A1', 'a');

    expect(readBoard(store, 0, 0)).toBe('a');
    expect(document.activeElement).toBe(getCell('B1'));
  });

  it('moves down in vertical mode', () => {
    setup();

    press('A1', 'ArrowDown');
    type('A1', 'a');

    expect(document.activeElement).toBe(getCell('A2'));
  });

  it('does not walk off the board', () => {
    setup();

    fireEvent.focus(getCell('O1'));
    type('O1', 'a');

    expect(document.activeElement).toBe(getCell('O1'));
  });

  /**
   * #3 - "X" tile is allowed in Polish
   * @see https://github.com/kamilmielnik/scrabble-solver/issues/3
   */
  it('ignores characters outside the alphabet (#3)', () => {
    const { store } = setup();

    type('A1', '1');

    expect(readBoard(store, 0, 0)).toBe(' ');
  });

  describe('letters without a tile', () => {
    const norwegian = { settings: { ...settingsInitialState, locale: Locale.NB_NO } };

    it('puts them on the board as blanks', () => {
      const { store } = setup(norwegian);

      paste('A1', 'taxi');

      const tiles = store
        .getState()
        .board.rows[0].slice(0, 4)
        .map(({ tile }) => tile.toJson());
      expect(tiles).toEqual([
        { character: 't', isBlank: false },
        { character: 'a', isBlank: false },
        { character: 'x', isBlank: true },
        { character: 'i', isBlank: false },
      ]);
      expect(getCell('C1').parentElement?.className).not.toContain('invalid');
    });

    it('replaces them with ordinary tiles', () => {
      const { store } = setup(norwegian);

      type('A1', 'x');
      type('A1', 'a');

      expect(store.getState().board.rows[0][0].tile.toJson()).toEqual({ character: 'a', isBlank: false });
    });

    it('marks them as invalid when they are not blanks', () => {
      setup({ ...norwegian, board: createBoard({ 0: 'x' }) });

      expect(getCell('A1').parentElement?.className).toContain('invalid');
    });
  });

  it('clears the cell and moves back when the input is emptied', () => {
    const { store } = setup({ board: createBoard({ 1: 'a' }) });

    fireEvent.focus(getCell('B1'));
    fireEvent.change(getCell('B1'), { target: { value: '' } });

    expect(readBoard(store, 1, 0)).toBe(' ');
    expect(document.activeElement).toBe(getCell('A1'));
  });

  it('toggles blank when space replaces a tile', () => {
    const { store } = setup({ board: createBoard({ 0: 'a' }) });

    fireEvent.change(getCell('A1'), { target: { value: ' ' } });

    expect(store.getState().board.rows[0][0].tile.isBlank).toBe(true);
    expect(readBoard(store, 0, 0)).toBe('a');
  });

  it('keeps moving when the same letter is typed over itself', () => {
    setup({ board: createBoard({ 0: 'a' }) });

    fireEvent.focus(getCell('A1'));
    press('A1', 'a');

    expect(document.activeElement).toBe(getCell('B1'));
  });

  it('does not move on a different key press, leaving it to the change event', () => {
    setup({ board: createBoard({ 0: 'a' }) });

    focus('A1');
    press('A1', 'b');

    expect(document.activeElement).toBe(getCell('A1'));
  });
});

describe('keyboard navigation', () => {
  it('moves right and left along a horizontal line', () => {
    setup();

    fireEvent.focus(getCell('C3'));
    press('C3', 'ArrowRight');
    expect(document.activeElement).toBe(getCell('D3'));

    press('D3', 'ArrowLeft');
    expect(document.activeElement).toBe(getCell('C3'));
  });

  it('turns vertical on the first ArrowDown without moving, then moves', () => {
    setup();

    fireEvent.focus(getCell('C3'));
    focus('C3');
    press('C3', 'ArrowDown');
    expect(document.activeElement).toBe(getCell('C3'));

    press('C3', 'ArrowDown');
    expect(document.activeElement).toBe(getCell('C4'));
  });

  it('turns vertical and moves on ArrowUp', () => {
    setup();

    fireEvent.focus(getCell('C3'));
    press('C3', 'ArrowUp');

    expect(document.activeElement).toBe(getCell('C2'));
    expect(screen.queryByTestId('toggle-direction-button')?.getAttribute('data-direction')).toBe('vertical');
  });

  it('turns horizontal without moving on ArrowRight', () => {
    setup();

    fireEvent.focus(getCell('C3'));
    focus('C3');
    press('C3', 'ArrowDown');
    press('C3', 'ArrowRight');

    expect(document.activeElement).toBe(getCell('C3'));
    expect(screen.queryByTestId('toggle-direction-button')?.getAttribute('data-direction')).toBe('horizontal');
  });

  it('turns horizontal and moves back on ArrowLeft', () => {
    setup();

    fireEvent.focus(getCell('C3'));
    press('C3', 'ArrowDown');
    press('C3', 'ArrowLeft');

    expect(document.activeElement).toBe(getCell('B3'));
  });

  it('stops at the edges', () => {
    setup();

    fireEvent.focus(getCell('A1'));
    focus('A1');
    press('A1', 'ArrowLeft');
    expect(document.activeElement).toBe(getCell('A1'));

    press('A1', 'ArrowUp');
    expect(document.activeElement).toBe(getCell('A1'));
  });

  describe('right-to-left', () => {
    const settings = { ...settingsInitialState, locale: Locale.FA_IR };

    it('mirrors the left and right arrows', () => {
      setup({ settings });

      fireEvent.focus(getCell('C3'));
      press('C3', 'ArrowLeft');
      expect(document.activeElement).toBe(getCell('D3'));

      press('D3', 'ArrowRight');
      expect(document.activeElement).toBe(getCell('C3'));
    });

    it('turns horizontal without moving on ArrowLeft', () => {
      setup({ settings });

      fireEvent.focus(getCell('C3'));
      focus('C3');
      press('C3', 'ArrowDown');
      press('C3', 'ArrowLeft');

      expect(document.activeElement).toBe(getCell('C3'));
    });

    it('turns horizontal and moves back on ArrowRight', () => {
      setup({ settings });

      fireEvent.focus(getCell('C3'));
      press('C3', 'ArrowDown');
      press('C3', 'ArrowRight');

      expect(document.activeElement).toBe(getCell('B3'));
    });
  });

  it('prevents the default scroll of arrow keys', () => {
    setup();

    for (const key of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']) {
      expect(fireEvent.keyDown(getCell('C3'), { key })).toBe(false);
    }
  });
});

describe('removing tiles', () => {
  it('clears and moves back on Backspace', () => {
    const { store } = setup({ board: createBoard({ 1: 'a' }) });

    fireEvent.focus(getCell('B1'));
    press('B1', 'Backspace');

    expect(readBoard(store, 1, 0)).toBe(' ');
    expect(document.activeElement).toBe(getCell('A1'));
  });

  it('clears and moves forward on Delete', () => {
    const { store } = setup({ board: createBoard({ 1: 'a' }) });

    fireEvent.focus(getCell('B1'));
    press('B1', 'Delete');

    expect(readBoard(store, 1, 0)).toBe(' ');
    expect(document.activeElement).toBe(getCell('C1'));
  });
});

describe('blank and filter keys', () => {
  it('toggles blank with space', () => {
    const { store } = setup({ board: createBoard({ 0: 'a' }) });

    press('A1', ' ');

    expect(store.getState().board.rows[0][0].tile.isBlank).toBe(true);
  });

  it('toggles a cell filter with ctrl+g on an empty cell', () => {
    const { store } = setup();

    press('A1', 'g', { ctrlKey: true });

    expect(store.getState().cellFilters).toEqual([{ type: 'include', x: 0, y: 0 }]);
  });

  it('toggles a cell filter with cmd+g', () => {
    const { store } = setup();

    press('A1', 'g', { metaKey: true });

    expect(store.getState().cellFilters).toHaveLength(1);
  });

  it('does not filter a cell that has a tile', () => {
    const { store } = setup({ board: createBoard({ 0: 'a' }) });

    press('A1', 'g', { ctrlKey: true });

    expect(store.getState().cellFilters).toEqual([]);
  });
});

describe('blanks read from an image', () => {
  it.each([
    ['a letter', Locale.EN_US, () => type('A1', 'e'), 'e'],
    ['a digraph', Locale.ES_ES, () => press('A1', 'c', { ctrlKey: true }), 'ch'],
  ])('stay blanks when %s replaces the placeholder', (_name, locale, enter, expected) => {
    const board = createBoard({ 0: '?' });
    board.rows[0][0].tile.isBlank = true;
    const { store } = setup({ board, settings: { ...settingsInitialState, locale } });

    enter();

    expect(store.getState().board.rows[0][0].tile.toJson()).toEqual({ character: expected, isBlank: true });
  });
});

describe('two-letter tiles', () => {
  const settings = { ...settingsInitialState, locale: Locale.ES_ES };

  it('inserts the digraph with ctrl and its first letter', () => {
    const { store } = setup({ settings });

    fireEvent.focus(getCell('A1'));
    press('A1', 'c', { ctrlKey: true });

    expect(readBoard(store, 0, 0)).toBe('ch');
    expect(document.activeElement).toBe(getCell('B1'));
  });

  describe('blanks', () => {
    /**
     * A shortcut inserts a whole tile in place of a blank, the way typing a letter that joins no digraph does,
     * even when the blank is the first letter of that digraph: only joining a typed letter into a blank keeps it.
     */
    it.each([
      ['ctrl and the first letter of a digraph', () => press('A1', 'c', { ctrlKey: true }), 'ch'],
      ['a letter that joins no digraph', () => type('A1', 'a'), 'a'],
    ])('replaces a blank with a tile that is no blank on %s', (_name, insert, expected) => {
      const board = createBoard({ 0: 'c' });
      board.rows[0][0].tile.isBlank = true;

      const { store } = setup({ board, settings });

      fireEvent.focus(getCell('A1'));
      insert();

      expect(readBoard(store, 0, 0)).toBe(expected);
      expect(store.getState().board.rows[0][0].tile.isBlank).toBe(false);
    });

    it('joins with a blank tile into a blank digraph', () => {
      const board = createBoard({ 0: 'c' });
      board.rows[0][0].tile.isBlank = true;

      const { store } = setup({ board, settings });

      type('B1', 'h');

      expect(readBoard(store, 0, 0)).toBe('ch');
      expect(store.getState().board.rows[0][0].tile.isBlank).toBe(true);
      expect(readBoard(store, 1, 0)).toBe(' ');
    });

    it.each([
      ['horizontally', { x: 1, y: 0 }, { x: 0, y: 1 }, []],
      ['vertically', { x: 0, y: 1 }, { x: 1, y: 0 }, ['ArrowDown']],
    ])(
      'makes no blank of the blank it types over when joining the following tile %s',
      (_name, consumed, kept, keys) => {
        const board = createBoard({ 0: 'a', 1: 'h', 15: 'h' });
        board.rows[0][0].tile.isBlank = true;

        const { store } = setup({ board, settings });

        fireEvent.focus(getCell('A1'));
        keys.forEach((key) => press('A1', key));
        type('A1', 'c');

        expect(readBoard(store, 0, 0)).toBe('ch');
        expect(store.getState().board.rows[0][0].tile.isBlank).toBe(false);
        expect(readBoard(store, consumed.x, consumed.y)).toBe(' ');
        expect(readBoard(store, kept.x, kept.y)).toBe('h');
      },
    );

    it.each([
      ['along the typing direction', 1],
      ['across the typing direction', 15],
    ])('makes no blank of a typed letter that takes in a following blank %s', (_name, index) => {
      const board = createBoard({ [index]: 'h' });
      board.rows[Math.floor(index / 15)][index % 15].tile.isBlank = true;

      const { store } = setup({ board, settings });

      type('A1', 'c');

      expect(readBoard(store, 0, 0)).toBe('ch');
      expect(store.getState().board.rows[0][0].tile.isBlank).toBe(false);
      expect(readBoard(store, index % 15, Math.floor(index / 15))).toBe(' ');
    });

    it('joins a typed letter into a blank in the current cell, keeping the blank', () => {
      const board = createBoard({ 0: 'c' });
      board.rows[0][0].tile.isBlank = true;

      const { store } = setup({ board, settings });

      fireEvent.focus(getCell('A1'));
      press('A1', 'h');

      expect(readBoard(store, 0, 0)).toBe('ch');
      expect(store.getState().board.rows[0][0].tile.isBlank).toBe(true);
    });
  });

  it('joins a typed letter into the current cell', () => {
    const { store } = setup({ board: createBoard({ 0: 'c' }), settings });

    fireEvent.focus(getCell('A1'));
    press('A1', 'h');

    expect(readBoard(store, 0, 0)).toBe('ch');
    expect(document.activeElement).toBe(getCell('B1'));
  });

  it('joins the same letter typed over itself, which fires no change event', () => {
    const { store } = setup({ board: createBoard({ 0: 'l' }), settings });

    fireEvent.focus(getCell('A1'));
    press('A1', 'l');

    expect(readBoard(store, 0, 0)).toBe('ll');
    expect(document.activeElement).toBe(getCell('B1'));
  });

  it('joins with the tile on the left on key press, the way the change event does', () => {
    const { store } = setup({ board: createBoard({ 0: 'c' }), settings });

    fireEvent.focus(getCell('B1'));

    expect(fireEvent.keyDown(getCell('B1'), { key: 'h' })).toBe(false);
    expect(readBoard(store, 0, 0)).toBe('ch');
    expect(readBoard(store, 1, 0)).toBe(' ');
    expect(document.activeElement).toBe(getCell('B1'));
  });

  it('leaves ctrl and a letter that joins a digraph to the browser', () => {
    const { store } = setup({ board: createBoard({ 0: 'c' }), settings });

    expect(fireEvent.keyDown(getCell('B1'), { ctrlKey: true, key: 'h' })).toBe(true);
    expect(readBoard(store, 0, 0)).toBe('c');
  });

  it('joins with the tile on the left when typing', () => {
    const { store } = setup({ board: createBoard({ 0: 'c' }), settings });

    type('B1', 'h');

    expect(readBoard(store, 0, 0)).toBe('ch');
    expect(readBoard(store, 1, 0)).toBe(' ');
  });

  it('joins with the tile on the right when typing', () => {
    const { store } = setup({ board: createBoard({ 1: 'h' }), settings });

    type('A1', 'c');

    expect(readBoard(store, 0, 0)).toBe('ch');
    expect(readBoard(store, 1, 0)).toBe(' ');
    expect(document.activeElement).toBe(getCell('B1'));
  });

  it('joins with the tile on the right rather than the tile below', () => {
    const { store } = setup({ board: createBoard({ 1: 'h', 15: 'h' }), settings });

    type('A1', 'c');

    expect(readBoard(store, 0, 0)).toBe('ch');
    expect(readBoard(store, 1, 0)).toBe(' ');
    expect(readBoard(store, 0, 1)).toBe('h');
  });

  it('joins with the tile above when typing', () => {
    const { store } = setup({ board: createBoard({ 15: 'c' }), settings });

    type('A3', 'h');

    expect(readBoard(store, 0, 1)).toBe('ch');
    expect(readBoard(store, 0, 2)).toBe(' ');
  });

  it('joins with a tile in the first row when typing in the second row', () => {
    const { store } = setup({ board: createBoard({ 0: 'c' }), settings });

    type('A2', 'h');

    expect(readBoard(store, 0, 0)).toBe('ch');
    expect(readBoard(store, 0, 1)).toBe(' ');
  });

  it('joins with the tile below when typing', () => {
    const { store } = setup({ board: createBoard({ 15: 'h' }), settings });

    type('A1', 'c');

    expect(readBoard(store, 0, 0)).toBe('ch');
    expect(readBoard(store, 0, 1)).toBe(' ');
    expect(document.activeElement).toBe(getCell('B1'));
  });

  it('keeps focus in its cell when the letter joins the tile across the typing direction', () => {
    const { store } = setup({ board: createBoard({ 1: 'c', 2: 'a', 3: 's', 4: 'a' }), settings });

    type('A2', 'a');
    type('B2', 'h');

    expect(readRow(store, 0).slice(0, 5)).toEqual([' ', 'ch', 'a', 's', 'a']);
    expect(readRow(store, 1).slice(0, 2)).toEqual(['a', ' ']);
    expect(document.activeElement).toBe(getCell('B2'));

    type('B2', 'o');

    expect(readRow(store, 1).slice(0, 3)).toEqual(['a', 'o', ' ']);
    expect(document.activeElement).toBe(getCell('C2'));
  });

  it('keeps the tile it types over and focus on it when the letter joins the tile before it', () => {
    const { store } = setup({ board: createBoard({ 0: 'c', 1: 'a', 2: 's' }), settings });

    type('B1', 'h');

    expect(readRow(store, 0).slice(0, 3)).toEqual(['ch', 'a', 's']);
    expect(document.activeElement).toBe(getCell('B1'));
  });

  it('joins the letters of a word typed over itself', () => {
    const { store } = setup({ board: createBoard({ 0: 'l', 1: 'o' }), settings });

    fireEvent.focus(getCell('A1'));
    press('A1', 'l');
    press('B1', 'o');

    expect(readRow(store, 0).slice(0, 3)).toEqual(['ll', 'o', ' ']);
    expect(document.activeElement).toBe(getCell('C1'));
  });

  it('joins inside the same cell at the last column', () => {
    const { store } = setup({ board: createBoard({ 14: 'c' }), settings });

    fireEvent.focus(getCell('O1'));
    paste('O1', 'h');

    expect(readBoard(store, 14, 0)).toBe('ch');
  });

  it('pastes a word as digraphs', () => {
    const { store } = setup({ settings });

    paste('A1', 'CHALLA');

    expect(readRow(store, 0).slice(0, 4)).toEqual(['ch', 'a', 'll', 'a']);
  });
});

describe('digraphs longer than two letters', () => {
  const settings = { ...settingsInitialState, locale: Locale.CA_ES };

  it('keeps the typed letters until the last one joins them into the first cell', () => {
    const { store } = setup({ settings });

    type('A1', 'l');
    type('B1', '·');

    expect(readRow(store, 0).slice(0, 3)).toEqual(['l', '·', ' ']);

    type('C1', 'l');

    expect(readRow(store, 0).slice(0, 3)).toEqual(['l·l', ' ', ' ']);
    expect(document.activeElement).toBe(getCell('B1'));
  });

  it('keeps a letter that is no tile when the next letter does not complete the digraph', () => {
    const { store } = setup({ settings });

    type('A1', 'q');
    type('B1', 'a');
    type('D1', 'l');
    type('E1', '·');
    type('F1', 'a');

    expect(readRow(store, 0).slice(0, 6)).toEqual(['q', 'a', ' ', 'l', '·', 'a']);
    expect(getCell('A1').parentElement?.className).toContain('invalid');
    expect(getCell('E1').parentElement?.className).toContain('invalid');
  });

  it('reads a whole word typed letter by letter', () => {
    const { store } = setup({ settings });

    type('A1', 'c');
    type('B1', 'e');
    type('C1', 'l');
    type('D1', '·');
    type('E1', 'l');
    type('D1', 'a');

    expect(readRow(store, 0).slice(0, 5)).toEqual(['c', 'e', 'l·l', 'a', ' ']);
    expect(document.activeElement).toBe(getCell('E1'));
  });

  it('joins downwards when typing downwards', () => {
    const { store } = setup({ settings });

    fireEvent.focus(getCell('A1'));
    press('A1', 'ArrowDown');
    type('A1', 'l');
    type('A2', '·');
    type('A3', 'l');

    expect(readBoard(store, 0, 0)).toBe('l·l');
    expect(readBoard(store, 0, 1)).toBe(' ');
    expect(readBoard(store, 0, 2)).toBe(' ');
    expect(document.activeElement).toBe(getCell('A2'));
  });

  describe('across the typing direction', () => {
    it('joins with the tiles above, staying in the cell', () => {
      const { store } = setup({ board: createBoard({ 0: 'l', 15: '·' }), settings });

      type('A3', 'l');

      expect(readBoard(store, 0, 0)).toBe('l·l');
      expect(readBoard(store, 0, 1)).toBe(' ');
      expect(document.activeElement).toBe(getCell('A3'));
    });

    it('joins a letter that is no tile with the tile below', () => {
      const { store } = setup({ board: createBoard({ 37: 'u' }), settings });

      type('H2', 'q');

      expect(readBoard(store, 7, 1)).toBe('qu');
      expect(readBoard(store, 7, 2)).toBe(' ');
      expect(document.activeElement).toBe(getCell('I2'));
    });

    /**
     * Intentional: the board cannot know the keys that come next. "q" typed above "una" joins its "u" at once, so the
     * "u" of "equip" typed next becomes a tile of its own and "una" loses its "u".
     */
    it('joins as soon as a key spells a digraph, before the next key arrives', () => {
      const { store } = setup({ board: createBoard({ 22: 'u', 37: 'n', 52: 'a' }), settings });

      type('G1', 'e');
      type('H1', 'q');

      expect(readRow(store, 0).slice(6, 9)).toEqual(['e', 'qu', ' ']);
      expect([0, 1, 2, 3].map((y) => readBoard(store, 7, y))).toEqual(['qu', ' ', 'n', 'a']);
      expect(document.activeElement).toBe(getCell('I1'));

      type('I1', 'u');

      expect(readRow(store, 0).slice(6, 9)).toEqual(['e', 'qu', 'u']);
    });
  });

  it('keeps two l tiles apart, so that cella stays a word', () => {
    const { store } = setup({ settings });

    type('A1', 'l');
    type('B1', 'l');

    expect(readRow(store, 0).slice(0, 2)).toEqual(['l', 'l']);
  });

  it('joins a missing letter between two tiles', () => {
    const { store } = setup({ board: createBoard({ 0: 'l', 2: 'l' }), settings });

    type('B1', '·');

    expect(readRow(store, 0).slice(0, 3)).toEqual(['l·l', ' ', ' ']);
    expect(document.activeElement).toBe(getCell('B1'));
  });

  it('joins with a blank tile into a blank digraph', () => {
    const board = createBoard({ 0: 'l' });
    board.rows[0][0].tile.isBlank = true;

    const { store } = setup({ board, settings });

    type('B1', '·');
    type('C1', 'l');

    expect(readRow(store, 0).slice(0, 3)).toEqual(['l·l', ' ', ' ']);
    expect(store.getState().board.rows[0][0].tile.isBlank).toBe(true);
  });

  describe('in the last column, where focus cannot move on', () => {
    it('joins with the tiles before it', () => {
      const { store } = setup({ board: createBoard({ 13: 'l', 14: '·' }), settings });

      fireEvent.focus(getCell('O1'));
      paste('O1', 'l');

      expect(readBoard(store, 13, 0)).toBe('l·l');
      expect(readBoard(store, 14, 0)).toBe(' ');
    });

    it('types a digraph letter by letter inside the cell', () => {
      const { store } = setup({ board: createBoard({ 14: 'l' }), settings });

      fireEvent.focus(getCell('O1'));
      paste('O1', '·');
      paste('O1', 'l');

      expect(readBoard(store, 14, 0)).toBe('l·l');
    });

    it('joins the parts of a digraph pasted apart inside the cell, like anywhere else on the board', () => {
      const { store } = setup({ settings });

      paste('A1', 'l· l');
      paste('O1', 'l· l');

      expect(readBoard(store, 0, 0)).toBe('l·l');
      expect(readBoard(store, 14, 0)).toBe('l·l');
    });

    it('drops a pasted letter that does not continue the cell, even if it joins the tiles before it', () => {
      const { store } = setup({ settings });

      paste('N1', 'nay');

      expect(readRow(store, 0).slice(13)).toEqual(['n', 'a']);
    });
  });

  it('accepts a look-alike of the middle dot', () => {
    const { store } = setup({ settings });

    type('A1', 'l');
    type('B1', '.');
    type('C1', 'l');

    expect(readBoard(store, 0, 0)).toBe('l·l');
  });

  it.each([
    ['qu', 'q', 'u'],
    ['ny', 'n', 'y'],
  ])('joins %s, even though one of its letters is no tile', (digraph, first, second) => {
    const { store } = setup({ settings });

    type('A1', first);
    type('B1', second);

    expect(readRow(store, 0).slice(0, 2)).toEqual([digraph, ' ']);
    expect(document.activeElement).toBe(getCell('B1'));
  });

  /**
   * Intentional: the letter is kept in the board state, not in a buffer outside it, so that the user sees what they
   * type and the app reacts to every key.
   */
  it('keeps a letter that is no tile on the board, marked as invalid, until it is joined', () => {
    const { store } = setup({ settings });

    type('A1', 'q');

    expect(readBoard(store, 0, 0)).toBe('q');
    expect(getCell('A1').parentElement!.className).toContain('invalid');

    type('B1', 'u');

    expect(getCell('A1').parentElement!.className).not.toContain('invalid');
  });

  it.each(['·', 'y'])('drops %s when it continues no digraph', (character) => {
    const { store } = setup({ settings });

    type('A1', character);

    expect(readBoard(store, 0, 0)).toBe(' ');
    expect(document.activeElement).not.toBe(getCell('B1'));
  });

  it.each([
    ['l', 'l·l'],
    ['y', 'ny'],
    ['u', 'qu'],
  ])('inserts with ctrl and %s the digraph %s', (key, digraph) => {
    const { store } = setup({ settings });

    fireEvent.focus(getCell('A1'));
    press('A1', key, { ctrlKey: true });

    expect(readBoard(store, 0, 0)).toBe(digraph);
    expect(document.activeElement).toBe(getCell('B1'));
  });

  it.each(['n', 'q'])('leaves ctrl and %s to the browser', (key) => {
    const { store } = setup({ settings });

    expect(fireEvent.keyDown(getCell('A1'), { ctrlKey: true, key })).toBe(true);
    expect(readBoard(store, 0, 0)).toBe(' ');
  });

  it('pastes a word as digraphs', () => {
    const { store } = setup({ settings });

    paste('A1', 'CEL·LA');

    expect(readRow(store, 0).slice(0, 4)).toEqual(['c', 'e', 'l·l', 'a']);
    expect(document.activeElement).toBe(getCell('E1'));
  });

  it('pastes a word without the digraph as separate tiles', () => {
    const { store } = setup({ settings });

    paste('A1', 'cella');

    expect(readRow(store, 0).slice(0, 5)).toEqual(['c', 'e', 'l', 'l', 'a']);
  });

  it('pastes a word that loses its accents and keeps its cedilla', () => {
    const { store } = setup({ settings });

    paste('A1', 'cançó');

    expect(readRow(store, 0).slice(0, 5)).toEqual(['c', 'a', 'n', 'ç', 'o']);
  });

  it('drops a pasted part of a digraph that continues nothing', () => {
    const { store } = setup({ settings });

    paste('A1', 'a·b');

    expect(readRow(store, 0).slice(0, 3)).toEqual(['a', 'b', ' ']);
  });
});

describe('pasting', () => {
  it('writes letters along the current direction, lowercased', () => {
    const { store } = setup();

    paste('A1', 'CAT');

    expect(readRow(store, 0).slice(0, 3)).toEqual(['c', 'a', 't']);
    expect(document.activeElement).toBe(getCell('D1'));
  });

  /**
   * #380 - No transliteration when pasting
   * @see https://github.com/kamilmielnik/scrabble-solver/issues/380
   */
  it.each([
    [Locale.RO_RO, 'abordaserăți', 'abordaserati'],
    [Locale.ES_ES, 'bañó', 'baño'],
    [Locale.FR_FR, 'pâtisserie', 'patisserie'],
  ])('transliterates the letters that %s has no tiles for (#380)', (locale, word, expected) => {
    const { store } = setup({ settings: { ...settingsInitialState, locale } });

    paste('A1', word);

    expect(readRow(store, 0).slice(0, expected.length).join('')).toBe(expected);
  });

  it('lower-cases using the casing rules of the game', () => {
    const { store } = setup({ settings: { ...settingsInitialState, locale: Locale.TR_TR } });

    paste('A1', 'KIŞ');

    expect(readRow(store, 0).slice(0, 3)).toEqual(['k', 'ı', 'ş']);
  });

  it('moves on when the same letter is typed over itself using the casing rules of the game', () => {
    setup({ settings: { ...settingsInitialState, locale: Locale.TR_TR } });

    type('A1', 'ı');
    focus('A1');
    press('A1', 'I');

    expect(document.activeElement).toBe(getCell('B1'));
  });

  it('writes downwards in vertical mode', () => {
    const { store } = setup();

    fireEvent.focus(getCell('A1'));
    press('A1', 'ArrowDown');
    paste('A1', 'cat');

    expect(readBoard(store, 0, 1)).toBe('a');
    expect(readBoard(store, 0, 2)).toBe('t');
  });

  it('drops what does not fit on the board', () => {
    const { store } = setup();

    paste('N1', 'cat');

    expect(readBoard(store, 13, 0)).toBe('c');
    expect(readBoard(store, 14, 0)).toBe('a');
    expect(store.getState().board.getTilesCount()).toBe(2);
  });

  it('skips spaces in pasted text', () => {
    const { store } = setup();

    paste('A1', 'a b');

    expect(readRow(store, 0).slice(0, 2)).toEqual(['a', 'b']);
  });

  it('clears the cell for an empty paste', () => {
    const { store } = setup({ board: createBoard({ 0: 'a' }) });

    paste('A1', '');

    expect(readBoard(store, 0, 0)).toBe(' ');
  });
});

describe('focus and floating actions', () => {
  it('shows no actions before focus', () => {
    setup();

    expect(screen.queryByLabelText('Toggle direction')).toBeNull();
  });

  it('shows direction and filter actions on an empty cell in keyboard mode', () => {
    setup();

    fireEvent.focus(getCell('A1'));

    expect(screen.getByTestId('toggle-direction-button')).toBeDefined();
    expect(screen.getByLabelText(englishLabel('cell.filter-cell.include'))).toBeDefined();
    expect(screen.queryByLabelText(englishLabel('cell.enter-word'))).toBeNull();
  });

  it('offers to set blank on a filled cell', () => {
    setup({ board: createBoard({ 0: 'a' }) });

    fireEvent.focus(getCell('A1'));
    fireEvent.click(screen.getByLabelText(englishLabel('cell.set-blank')));

    expect(screen.getByLabelText(englishLabel('cell.set-not-blank'))).toBeDefined();
  });

  it('toggles a filter from the actions and returns focus in keyboard mode', () => {
    const { store } = setup();

    fireEvent.focus(getCell('A1'));
    fireEvent.click(screen.getByLabelText(englishLabel('cell.filter-cell.include')));

    expect(store.getState().cellFilters).toMatchObject([{ type: 'include', x: 0, y: 0 }]);
    expect(document.activeElement).toBe(getCell('A1'));
    expect(screen.getByLabelText(englishLabel('cell.filter-cell.exclude'))).toBeDefined();
  });

  it('toggles direction from the actions', () => {
    setup();

    fireEvent.focus(getCell('A1'));
    fireEvent.click(screen.getByTestId('toggle-direction-button'));

    expect(screen.getByTestId('toggle-direction-button').getAttribute('data-direction')).toBe('vertical');
    expect(document.activeElement).toBe(getCell('A1'));
  });

  it('keeps actions open when focus stays inside the board', () => {
    setup();

    fireEvent.focus(getCell('A1'));
    fireEvent.blur(getCell('A1'), { relatedTarget: getCell('B1') });

    expect(screen.getByTestId('toggle-direction-button')).toBeDefined();
  });

  it('closes actions when focus leaves the board', () => {
    setup();

    fireEvent.focus(getCell('A1'));
    fireEvent.blur(getCell('A1'), { relatedTarget: document.body });

    expect(screen.queryByTestId('toggle-direction-button')).toBeNull();
  });

  it('closes actions on a click outside', async () => {
    setup();

    fireEvent.focus(getCell('A1'));
    await flushEffects();
    fireEvent.mouseDown(document.body);

    expect(screen.queryByTestId('toggle-direction-button')).toBeNull();
  });

  it('keeps the active cell inside a smaller board after the game changes', () => {
    const { store } = setup({
      board: BoardModel.create(21, 21),
      settings: { ...settingsInitialState, game: Game.SuperScrabble },
    });

    fireEvent.focus(getCell('U21'));
    dispatch(store, settingsSlice.actions.changeGame(Game.Scrabble));

    expect(screen.getByTestId('toggle-direction-button')).toBeDefined();
    expect(document.querySelectorAll('input')).toHaveLength(225);
  });
});

describe('touchscreen input mode', () => {
  const settings = { ...settingsInitialState, inputMode: 'touchscreen' as const };

  it('blurs the input instead of opening the keyboard, but selects the cell', () => {
    setup({ settings });

    focus('A1');

    expect(document.activeElement).not.toBe(getCell('A1'));
    expect(screen.getByLabelText(englishLabel('cell.enter-word'))).toBeDefined();
  });

  it('prevents the default mouse and touch behavior', () => {
    setup({ settings });

    expect(fireEvent.mouseDown(getCell('A1'))).toBe(false);
    expect(fireEvent.touchStart(getCell('A1'))).toBe(false);
  });

  it('keeps default mouse and touch behavior in keyboard mode', () => {
    setup();

    expect(fireEvent.mouseDown(getCell('A1'))).toBe(true);
    expect(fireEvent.touchStart(getCell('A1'))).toBe(true);
  });

  it('enters a word through the prompt, lowercased, then solves', () => {
    const { store } = setup({ settings });

    openPrompt();
    fireEvent.change(screen.getByPlaceholderText('Letters'), { target: { value: 'CAT' } });
    fireEvent.click(screen.getByLabelText(englishLabel('results.insert')));

    expect(readRow(store, 0).slice(0, 3)).toEqual(['c', 'a', 't']);
    expect(store.getState().solve.isLoading).toBe(true);
    expect(screen.queryByPlaceholderText('Letters')).toBeNull();
  });

  it('prefills the prompt with the tile of the cell', () => {
    setup({ board: createBoard({ 0: 'a' }), settings });

    openPrompt();

    expect((screen.getByPlaceholderText('Letters') as HTMLInputElement).value).toBe('a');
  });

  it('clears the cell when the prompt is submitted blank', () => {
    const { store } = setup({ board: createBoard({ 0: 'a' }), settings });

    openPrompt();
    fireEvent.change(screen.getByPlaceholderText('Letters'), { target: { value: '   ' } });
    fireEvent.submit(screen.getByPlaceholderText('Letters').closest('form')!);

    expect(readBoard(store, 0, 0)).toBe(' ');
  });

  it('toggles direction from the prompt without stealing focus back to the cell', () => {
    setup({ settings });

    openPrompt();
    fireEvent.click(screen.getByTestId('toggle-direction-button'));

    expect(screen.getByTestId('toggle-direction-button').getAttribute('data-direction')).toBe('vertical');
    expect(document.activeElement).not.toBe(getCell('A1'));
  });

  it('does not focus the cell when toggling blank or a filter', () => {
    setup({ board: createBoard({ 0: 'a' }), settings });

    fireEvent.focus(getCell('A1'));
    fireEvent.click(screen.getByLabelText(englishLabel('cell.set-blank')));

    expect(document.activeElement).not.toBe(getCell('A1'));
  });

  it('hides the keyboard shortcut in tooltips on touch devices', async () => {
    setLayout({ isCompact: true, isTouch: true });
    setup({ settings });

    fireEvent.focus(getCell('A1'));
    await flushEffects();

    expect(document.body.textContent).not.toContain('Ctrl');
  });
});

describe('external board changes', () => {
  it('renders new tiles without remounting cell inputs', () => {
    const { store } = setup();
    const input = getCell('A1');

    dispatch(store, boardSlice.actions.changeCellValue({ value: 'z', x: 0, y: 0 }));

    expect(getCell('A1')).toBe(input);
    expect(input.value).toBe('z');
  });

  it('shows a candidate over the board and removes it again', () => {
    const { store } = setup();

    dispatch(store, resultsSlice.actions.changeResultCandidate(createResult({ word: 'at', x: 0, y: 0 })));
    expect(getCell('A1').value).toBe('a');

    dispatch(store, resultsSlice.actions.changeResultCandidate(null));
    expect(getCell('A1').value).toBe('');
  });

  it('shows the filter icon as soon as a filter is toggled', () => {
    const { store } = setup();

    dispatch(store, cellFiltersSlice.actions.toggle({ x: 0, y: 0 }));

    expect(document.querySelectorAll('.iconContainer')).toHaveLength(1);
  });
});

function setup(state: Partial<RootState> = {}) {
  return renderWithStore(<Board />, { state: { rack: [null], solve: solveInitialState, ...state } });
}

function createBoard(tiles: Record<number, string>): BoardModel {
  const config = getConfig(Game.Scrabble, Locale.EN_US);
  const characters = Array<string>(config.boardWidth * config.boardHeight).fill(' ');

  for (const [index, character] of Object.entries(tiles)) {
    characters[Number(index)] = character;
  }

  const board = BoardModel.create(config.boardWidth, config.boardHeight);

  characters.forEach((character, index) => {
    if (character !== ' ') {
      const x = index % config.boardWidth;
      const y = Math.floor(index / config.boardWidth);
      const state = boardSlice.reducer(board, boardSlice.actions.changeCellValue({ value: character, x, y }));

      board.updateCell(x, y, () => state.rows[y][x]);
    }
  });

  return board;
}

function getCell(coordinates: string): HTMLInputElement {
  return screen.getByLabelText(`Board: tile ${coordinates}`);
}

function readCoordinates(): string[] {
  return Array.from(document.querySelectorAll('.coordinate'), (element) => element.textContent ?? '');
}

function readBoard(store: TestStore, x: number, y: number): string {
  return store.getState().board.rows[y][x].tile.character;
}

function readRow(store: TestStore, y: number): string[] {
  return store.getState().board.rows[y].map((cell) => cell.tile.character);
}

function type(coordinates: string, value: string): void {
  fireEvent.focus(getCell(coordinates));
  fireEvent.change(getCell(coordinates), { target: { value } });
}

function focus(coordinates: string): void {
  act(() => {
    getCell(coordinates).focus();
  });
}

function press(coordinates: string, key: string, modifiers: KeyboardEventInit = {}): void {
  fireEvent.keyDown(getCell(coordinates), { key, ...modifiers });
}

function paste(coordinates: string, text: string): void {
  fireEvent.paste(getCell(coordinates), { clipboardData: { getData: () => text } });
}

function openPrompt(): void {
  fireEvent.focus(getCell('A1'));
  fireEvent.click(screen.getByLabelText(englishLabel('cell.enter-word')));
}

function dispatch(store: TestStore, action: Action): void {
  act(() => {
    store.dispatch(action);
  });
}

function englishLabel(key: keyof typeof english): string {
  return english[key];
}
