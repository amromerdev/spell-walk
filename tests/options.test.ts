import { expect, it } from 'vitest';
import { optionsFor } from '../src/game/options';
import { blankGame, put } from './helpers';

it('offers enemy lanes for targeted spells and own lanes for creatures', () => {
  const s = blankGame();
  s.players[0].hand = ['slug-rain', 'mulch-mole', 'second-helping'];
  put(s, 1, 2, 'pane-fox');
  expect([...optionsFor(s, { kind: 'hand', index: 0 }).lanes.keys()]).toEqual(['1:2']);
  expect([...optionsFor(s, { kind: 'hand', index: 1 }).lanes.keys()]).toEqual(['0:0']);
  expect(optionsFor(s, { kind: 'hand', index: 2 }).cast).toBeDefined();
});

it('lets you tap an empty lane to walk, but keeps swaps on the button', () => {
  const s = blankGame();
  put(s, 0, 1, 'pane-fox');
  put(s, 0, 2, 'moth-witch');
  const o = optionsFor(s, { kind: 'lane', player: 0, lane: 1 });
  expect([...o.lanes.keys()]).toEqual(['0:0']);
  expect(o.walkRight).toBeDefined();
  expect(o.spark).toBeDefined();
});

it('offers nothing on the rival\'s turn', () => {
  const s = blankGame();
  s.players[0].hand = ['mulch-mole'];
  s.active = 1;
  expect(optionsFor(s, { kind: 'hand', index: 0 }).lanes.size).toBe(0);
});
