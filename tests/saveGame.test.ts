import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BotLevel, SavedGame } from '../src/types/game';

const mem: Record<string, string> = {};
(globalThis as unknown as { localStorage: unknown }).localStorage = {
  getItem: (k: string) => mem[k] ?? null,
  setItem: (k: string, v: string) => {
    mem[k] = v;
  },
  removeItem: (k: string) => {
    delete mem[k];
  },
};

const { SavedGameStore } = await import('../src/engine/saveGame');

const back = ['R', 'N', 'B', 'Q', 'K', 'B', 'N', 'R'] as const;
function makeGame(): SavedGame {
  const board = Array.from({ length: 8 }, () => Array(8).fill(null)) as SavedGame['board'];
  for (let c = 0; c < 8; c++) {
    board[0][c] = { white: false, kind: back[c] };
    board[1][c] = { white: false, kind: 'P' };
    board[6][c] = { white: true, kind: 'P' };
    board[7][c] = { white: true, kind: back[c] };
  }
  return {
    v: 1, savedAt: 1, botMode: true, playerWhite: true, botLevel: BotLevel.HARD, fide: true, flipped: false,
    elapsedMs: 1234, board, turnWhite: false, castleRights: [true, true, true, true], epTarget: null,
    lastFrom: [6, 4], lastTo: [4, 4], plies: 1, halfmove: 0, posHistory: ['a', 'b'], moveLog: [], notationLog: [],
    capturedByWhite: [], capturedByBlack: [], undo: [],
  };
}

test('valid game round-trips', () => {
  SavedGameStore.save(makeGame());
  assert.equal(SavedGameStore.load()?.plies, 1);
});

test('corrupted / tampered data is rejected and removed', () => {
  const g = makeGame();
  g.board[0][4] = null; // king missing
  SavedGameStore.save(g);
  assert.equal(SavedGameStore.load(), null);
  assert.equal(Object.keys(mem).length, 0);

  mem['sovereign.savedGame.v1'] = '{not json';
  assert.equal(SavedGameStore.load(), null);

  const bad = makeGame();
  (bad.board[3][3] as unknown) = { white: true, kind: 'X' };
  SavedGameStore.save(bad);
  assert.equal(SavedGameStore.load(), null);
});

test('clear removes the saved game', () => {
  SavedGameStore.save(makeGame());
  SavedGameStore.clear();
  assert.equal(SavedGameStore.load(), null);
});

test('log / captured-piece entries with the wrong shape are rejected', () => {
  const badCaptured = makeGame();
  (badCaptured.capturedByWhite as unknown[]).push('Z');
  SavedGameStore.save(badCaptured);
  assert.equal(SavedGameStore.load(), null);

  const badNotation = makeGame();
  (badNotation.notationLog as unknown[]).push({ ply: 1, white: true, san: 42 });
  SavedGameStore.save(badNotation);
  assert.equal(SavedGameStore.load(), null);

  const badMoveRec = makeGame();
  (badMoveRec.moveLog as unknown[]).push('not a move');
  SavedGameStore.save(badMoveRec);
  assert.equal(SavedGameStore.load(), null);
});

test('an undo step cannot point past the position history', () => {
  const g = makeGame();
  g.undo = [
    {
      board: g.board, turnWhite: true, castleRights: [true, true, true, true], epTarget: null, lastFrom: null,
      lastTo: null, plies: 0, halfmove: 0, posLen: 99, moveLog: [], notationLog: [], capturedByWhite: [], capturedByBlack: [],
    },
  ];
  SavedGameStore.save(g);
  assert.equal(SavedGameStore.load(), null);
});

test('a realistic save with logs still round-trips', () => {
  const g = makeGame();
  g.moveLog = [{ white: true, thinkMs: 1500, auto: false, bot: false, capture: false }];
  g.notationLog = [{ ply: 1, white: true, san: 'e4', capture: false, check: false, thinkMs: 1500 }];
  g.capturedByBlack = ['P'];
  SavedGameStore.save(g);
  assert.equal(SavedGameStore.load()?.notationLog[0].san, 'e4');
});
