import { Gaddag } from '@kamilmielnik/gaddag';
import { getConfig } from '@scrabble-solver/configs';
import { type Config, Board, Game, Locale, Tile } from '@scrabble-solver/types';
import { afterEach, describe, expect, it, spyOn } from 'bun:test';

import { getWasmTraversal, loadGaddag } from './loadGaddag';
import { solve } from './solve';

const WORDS = ['at', 'cat', 'chat', 'tac'];

const { WebAssembly: originalWebAssembly } = globalThis;

describe('loadGaddag', () => {
  afterEach(() => {
    globalThis.WebAssembly = originalWebAssembly;
  });

  it('reads the same dictionary as Gaddag.deserialize', () => {
    const bytes = Gaddag.fromArray(WORDS).serialize();

    expect(loadGaddag(bytes).serialize()).toEqual(bytes);
  });

  it('reads a dictionary that takes more memory than the module starts with', () => {
    const words = Array.from({ length: 60_000 }, (_, index) =>
      (index * 7919 + 26 ** 4).toString(26).replace(/\d/g, (digit) => 'qrstuvwxyz'[Number(digit)]),
    );
    const gaddag = loadGaddag(Gaddag.fromArray(words).serialize());

    expect(getWasmTraversal(gaddag)).toBeDefined();
    expect(words.every((word) => gaddag.has(word))).toBe(true);
  });

  it('throws on a malformed dictionary', () => {
    expect(() => loadGaddag(new Uint8Array(100))).toThrow('unexpected magic number');
  });

  it('solves in WebAssembly', () => {
    expect(countWasmPasses(getConfig(Game.Scrabble, Locale.EN_US))).toBe(2);
  });

  it('solves in WebAssembly when a tile has several letters', () => {
    expect(countWasmPasses(getConfig(Game.Scrabble, Locale.ES_ES))).toBe(2);
  });

  it('solves in turns with and without digraphs', () => {
    const gaddag = loadGaddag(Gaddag.fromArray(WORDS).serialize());
    const english = getConfig(Game.Scrabble, Locale.EN_US);
    const spanish = getConfig(Game.Scrabble, Locale.ES_ES);
    const rack = ['c', 'h', 'ch', 'a', 't'];

    for (let turn = 0; turn < 2; ++turn) {
      expect(solveWords(gaddag, english, ['c', 'h', 'a', 't'])).toEqual(['at', 'cat', 'chat', 'tac']);
      expect(solveTiles(gaddag, spanish, rack)).toEqual(['a|t', 'ch|a|t', 'c|a|t', 't|a|c']);
    }
  });

  it('keeps the results of dictionaries loaded at the same time apart', () => {
    const config = getConfig(Game.Scrabble, Locale.EN_US);
    const [first, second] = [['at'], ['ta']].map((words) => loadGaddag(Gaddag.fromArray(words).serialize()));

    expect(solveWords(first, config)).toEqual(['at']);
    expect(solveWords(second, config)).toEqual(['ta']);
    expect(solveWords(first, config)).toEqual(['at']);
  });

  it('solves in TypeScript where there is no WebAssembly', () => {
    const config = getConfig(Game.Scrabble, Locale.EN_US);
    const bytes = Gaddag.fromArray(WORDS).serialize();
    const expected = solveWords(loadGaddag(bytes), config);
    // @ts-expect-error Some browsers turn it off, for example iOS in Lockdown Mode.
    delete globalThis.WebAssembly;
    const gaddag = loadGaddag(bytes);

    expect(getWasmTraversal(gaddag)).toBeUndefined();
    expect(solveWords(gaddag, config)).toEqual(expected);
  });
});

function countWasmPasses(config: Config): number {
  const gaddag = loadGaddag(Gaddag.fromArray(WORDS).serialize());
  const runPass = spyOn(getWasmTraversal(gaddag)!, 'runPass');
  expect(solveWords(gaddag, config)).toContain('at');
  return runPass.mock.calls.length;
}

function solveWords(gaddag: Gaddag, config: Config, rack?: string[]): string[] {
  return solveTiles(gaddag, config, rack).map((tiles) => tiles.replaceAll('|', ''));
}

function solveTiles(gaddag: Gaddag, config: Config, rack = ['a', 't']): string[] {
  const tiles = rack.map((character) => new Tile({ character }));
  const results = solve(gaddag, config, Board.create(config.boardWidth, config.boardHeight), tiles);
  return Array.from(new Set(results.map((result) => result.tiles.join('|')))).sort();
}
