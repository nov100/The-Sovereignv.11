import { test } from 'node:test';
import assert from 'node:assert/strict';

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

const { GameHistory } = await import('../src/engine/history');
const { EndKind } = await import('../src/types/game');

const good = { white: true, thinkMs: 800, auto: false, bot: false, capture: false };
const base = { endedAt: 1, durationMs: 5000, local: true, fide: true, kind: EndKind.CHECKMATE, side: 1, p1White: true };

test('valid history records load, records with malformed moves are dropped', () => {
  mem['sovereign_history_v1'] = JSON.stringify([
    { ...base, moves: [good, good] },
    { ...base, endedAt: 2, moves: [good, 'oops'] },
    { ...base, endedAt: 3, moves: [{ white: true }] },
    { ...base, endedAt: 4, kind: 'NOT_A_KIND', moves: [] },
  ]);
  const list = GameHistory.load();
  assert.equal(list.length, 1);
  assert.equal(list[0].endedAt, 1);
});

test('garbage storage never throws', () => {
  mem['sovereign_history_v1'] = '{broken';
  assert.deepEqual(GameHistory.load(), []);
  mem['sovereign_history_v1'] = '"a string"';
  assert.deepEqual(GameHistory.load(), []);
});
