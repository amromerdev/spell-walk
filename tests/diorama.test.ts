import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { gardenerBot } from '../src/bot/bots';
import { applyAction, CARDS, createGame, legalActions } from '../src/engine';
import { viewOf } from '../src/ui/fx/view';
import { readyMoves } from '../src/game/ready';
import { tableFor, TILTS, type TiltName } from '../src/ui/table/geometry';

describe('the tilted table', () => {
  for (const name of Object.keys(TILTS) as TiltName[]) {
    it(`${name}: lands its edges where it was told to, and shrinks towards the back`, () => {
      const table = tableFor(name);
      expect(table.y(0)).toBeCloseTo(TILTS[name].bottom, 6);
      expect(table.y(1)).toBeCloseTo(TILTS[name].top, 6);
      expect(table.scale(0)).toBe(1);
      expect(table.scale(1)).toBeLessThan(1);
      expect(table.scale(1)).toBeGreaterThan(0.7);
    });
  }

  it('keeps plots inside the board, in order, and never overlapping', () => {
    for (const name of ['tv', 'hand'] as const) {
      const { plots: [near, far], path } = tableFor(name);
      for (const row of [near, far]) {
        row.forEach((box, i) => {
          expect(box.left).toBeGreaterThanOrEqual(0);
          expect(box.left + box.width).toBeLessThanOrEqual(1);
          if (i > 0) expect(box.left).toBeCloseTo(row[i - 1]!.left + row[i - 1]!.width, 6);
        });
      }
      expect(far[0]!.top + far[0]!.height).toBeLessThan(path.y - path.height / 2 + 1e-6);
      expect(near[0]!.top).toBeGreaterThan(path.y + path.height / 2 - 1e-6);
      expect(far[0]!.width).toBeLessThan(near[0]!.width);
    }
  });
});

describe('signs for what a creature can do', () => {
  it('match the engine exactly, whoever is playing, without seeing a hand', () => {
    let { state } = createGame({ seed: 12 });
    for (let i = 0; i < 160 && state.winner === null; i++) {
      const legal = legalActions(state);
      const view = viewOf(state);
      // The TV's view has every hand card blanked.
      const blind = { ...view, sides: view.sides.map((s) => ({ ...s, hand: s.hand.map((c) => ({ ...c, id: '' })) })) };
      expect(readyMoves(blind)).toEqual([0, 1, 2, 3].map((lane) => ({
        walk: legal.some((a) => a.type === 'walk' && a.from === lane),
        spark: legal.some((a) => a.type === 'spark' && a.lane === lane),
      })));
      state = applyAction(state, gardenerBot(state)).state;
    }
    if (state.winner !== null) expect(readyMoves(viewOf(state)).some((r) => r.walk || r.spark)).toBe(false);
  });
});

describe('pieces', () => {
  it('has a cut-out for every card that stands on the board, credited to its author', () => {
    const credits = readFileSync('CREDITS.md', 'utf8');
    expect(credits).toContain('public/standees/');
    for (const card of CARDS.filter((c) => c.type !== 'spell')) {
      for (const part of ['cut', 'body', 'ink']) expect(existsSync(`public/standees/${card.id}-${part}.svg`), `${card.id}-${part}`).toBe(true);
      expect(credits).toContain(`\`${card.id}.svg\``);
    }
  });
});
