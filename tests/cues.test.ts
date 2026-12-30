import { describe, expect, it } from 'vitest';
import { gardenerBot, randomBot, type Bot } from '../src/bot/bots';
import { applyAction, createGame, RULES, type Action } from '../src/engine';
import { hitStop, scaled } from '../src/ui/fx/clock';
import { applyCue, toCues, type Cue } from '../src/ui/fx/cues';
import { comparable, comparableState, openingView, viewOf } from '../src/ui/fx/view';
import { blankGame, put } from './helpers';

/** Plays a match, moving a view forward by cues alone, and checks it against the engine after every move. */
function followMatch(seed: number, bots: [Bot, Bot]): { cues: Cue[]; moves: number } {
  const all: Cue[] = [];
  let { state, events } = createGame({ seed, first: (seed % 2) as 0 | 1 });
  let view = openingView(state);
  const advance = (cues: Cue[]) => {
    for (const cue of cues) view = applyCue(view, cue);
    all.push(...cues);
  };
  advance(toCues(null, null, state, events));
  expect(comparable(view)).toEqual(comparableState(state));

  let moves = 0;
  while (state.winner === null) {
    const action: Action = bots[state.active](state);
    const pre = state;
    ({ state, events } = applyAction(pre, action));
    advance(toCues(pre, action, state, events));
    // At the turn limit the engine wakes creatures without starting a turn; nothing is shown after that.
    if (state.winner === 'draw' && state.turn >= RULES.maxTurns) break;
    expect(comparable(view), `seed ${seed}, move ${moves}: ${JSON.stringify(action)}`).toEqual(comparableState(state));
    moves++;
  }
  return { cues: all, moves };
}

describe('cues keep the screen in step with the engine', () => {
  it('through whole matches between gardener bots', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 60; seed++) {
      for (const cue of followMatch(seed, [gardenerBot, gardenerBot]).cues) seen.add(cue.type);
    }
    for (const type of [
      'TURN_STARTED', 'ACTION_SPENT', 'WALK_SPENT', 'WALK_GAINED', 'CARD_DRAWN', 'CARD_RESOLVED', 'CREATURE_PLANTED',
      'BUILDING_RAISED', 'ATTACK_WAIT', 'CREATURE_WALKED', 'SPARK_USED', 'COMBAT_STRIKE', 'CREATURE_HURT',
      'CREATURE_HEALED', 'CREATURE_BOOSTED', 'CREATURE_FELL', 'GARDENER_HURT', 'GARDENER_HEALED', 'GAME_OVER',
    ]) expect(seen, type).toContain(type);
  });
  it('through whole matches between random bots, including burned cards and empty decks', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 60; seed++) {
      for (const cue of followMatch(seed, [randomBot(seed), randomBot(seed + 500)]).cues) {
        seen.add(cue.type === 'GARDENER_HURT' ? `${cue.type}:${cue.reason}` : cue.type);
      }
    }
    expect(seen).toContain('CARD_BURNED');
    expect(seen).toContain('GARDENER_HURT:fatigue');
  });
});

describe('cue order', () => {
  it('planting spends the action, resolves the card, plants, then waits', () => {
    const pre = blankGame();
    pre.players[0].hand = ['turnip-brute'];
    const action: Action = { type: 'play', hand: 0, lane: 0 };
    const { state, events } = applyAction(pre, action);
    expect(toCues(pre, action, state, events).map((c) => c.type))
      .toEqual(['ACTION_SPENT', 'CARD_RESOLVED', 'CREATURE_PLANTED', 'ATTACK_WAIT']);
  });
  it('folds each lane\'s damage into its strike', () => {
    const pre = blankGame();
    put(pre, 0, 0, 'pane-fox');
    put(pre, 1, 0, 'worm-council');
    put(pre, 0, 3, 'heron-magistrate');
    const { state, events } = applyAction(pre, { type: 'endTurn' });
    const strikes = toCues(pre, { type: 'endTurn' }, state, events).filter((c) => c.type === 'COMBAT_STRIKE');
    expect(strikes).toEqual([
      { type: 'COMBAT_STRIKE', player: 0, lane: 0, amount: 3, face: 0,
        hits: [{ player: 1, lane: 0, amount: 3 }, { player: 0, lane: 0, amount: 3 }] },
      { type: 'COMBAT_STRIKE', player: 0, lane: 3, amount: 4, face: 4, hits: [] },
    ]);
  });
  it('reports the extra walk from Midnight Stroll', () => {
    const pre = blankGame();
    put(pre, 0, 0, 'turnip-brute');
    pre.players[0].hand = ['midnight-stroll'];
    const action: Action = { type: 'play', hand: 0, lane: 0 };
    const { state, events } = applyAction(pre, action);
    expect(toCues(pre, action, state, events).at(-1)).toEqual({ type: 'WALK_GAINED', player: 0, amount: 1 });
  });
  it('does not change the view it was given', () => {
    const view = viewOf(blankGame());
    const before = structuredClone(view);
    applyCue(view, { type: 'CREATURE_PLANTED', player: 0, lane: 1, cardId: 'pane-fox' });
    expect(view).toEqual(before);
  });
});

describe('timing', () => {
  it('halves durations at 2x', () => {
    expect(scaled(400, 2, false)).toBe(200);
  });
  it('shortens long moves for reduced motion but keeps a beat', () => {
    expect(scaled(900, 1, true)).toBeLessThanOrEqual(140);
    expect(scaled(900, 1, true)).toBeGreaterThan(0);
  });
  it('keeps the hit-stop between 40 and 80 ms, and drops it for reduced motion', () => {
    for (const s of [1, 2] as const) {
      expect(hitStop(s, false)).toBeGreaterThanOrEqual(40);
      expect(hitStop(s, false)).toBeLessThanOrEqual(80);
    }
    expect(hitStop(1, true)).toBe(0);
  });
});
