import { describe, expect, it } from 'vitest';
import { gardenerBot } from '../src/bot/bots';
import { applyAction, attackOf, CARDS, createGame, getCard, healthOf, legalActions, starterDeck, type Action, type GameState } from '../src/engine';
import { laneKey, optionsFor } from '../src/game/options';
import { withPreviews } from '../src/game/preview';
import { linesOf } from '../src/game/words';
import { toCues } from '../src/ui/fx/cues';
import { blankGame, put } from './helpers';

const end = { type: 'endTurn' } as const;
const walk = (from: number, to: number): Action => ({ type: 'walk', from, to });
const play = (s: GameState, id: string, lane?: number) => {
  s.players[0].hand = [id];
  return applyAction(s, { type: 'play', hand: 0, lane });
};
const attack = (s: GameState, player: 0 | 1, lane: number) => attackOf(s.players[player].lanes[lane]!, s.players[player === 0 ? 1 : 0].lanes[lane]!);

describe('on walk', () => {
  it('goes off in the lane the walker arrives in', () => {
    const s = blankGame();
    put(s, 0, 3, 'toad-hopper');
    put(s, 1, 3, 'turnip-brute');
    put(s, 1, 2, 'turnip-brute');
    const { state } = applyAction(s, walk(3, 2));
    expect(state.players[1].lanes[2]!.creature!.damage).toBe(1);
    expect(state.players[1].lanes[3]!.creature!.damage).toBe(0);
  });
  it('gives Briar Stag +2 attack for this turn only', () => {
    const s = blankGame();
    put(s, 0, 2, 'briar-stag');
    const { state } = applyAction(s, walk(2, 1));
    expect(attack(state, 0, 1)).toBe(5);
    expect(attack(applyAction(state, end).state, 0, 1)).toBe(3);
  });
  it('is for the walker, not the friend it swaps with, and not for a shove', () => {
    const s = blankGame();
    put(s, 0, 1, 'mulch-mole');
    put(s, 0, 2, 'lantern-moth');
    expect(applyAction(s, walk(1, 2)).events.some((e) => e.type === 'triggered')).toBe(false);
    const t = blankGame();
    put(t, 1, 3, 'toad-hopper');
    put(t, 0, 2, 'mulch-mole');
    const { state, events } = play(t, 'ripple-trap', 3);
    expect(state.players[1].lanes[2]!.creature!.cardId).toBe('toad-hopper');
    expect(events.some((e) => e.type === 'triggered')).toBe(false);
  });
});

describe('on death', () => {
  it('hurts the opposing creature, whoever is playing', () => {
    const s = blankGame();
    put(s, 1, 0, 'spore-runner', { damage: 1 });
    put(s, 0, 0, 'turnip-brute');
    const { state } = play(s, 'slug-rain', 0);
    expect(state.players[1].lanes[0]!.creature).toBeNull();
    expect(state.players[0].lanes[0]!.creature!.damage).toBe(2);
  });
  it('can set off another, and always settles', () => {
    const s = blankGame();
    for (const p of [0, 1] as const) put(s, p, 0, 'spore-runner', { damage: 1 });
    const { state, events } = play(s, 'slug-rain', 0);
    expect(state.players.map((p) => p.lanes[0]!.creature)).toEqual([null, null]);
    expect(events.filter((e) => e.type === 'triggered')).toHaveLength(2);
  });
  it('fills a hand from the Worm Bin, but not when a creature is replaced', () => {
    const s = blankGame();
    s.players[0].lanes[0]!.building = 'worm-bin';
    put(s, 0, 0, 'spore-runner', { damage: 1 });
    put(s, 1, 0, 'turnip-brute');
    expect(applyAction(s, end).state.players[0].hand).toHaveLength(2);
    expect(play(s, 'mulch-mole', 0).state.players[0].hand).toHaveLength(0);
  });
});

describe('lane auras', () => {
  it('Hedge Snare takes 1 attack from whoever stands opposite, never below 0', () => {
    const s = blankGame();
    put(s, 1, 0, 'pane-fox');
    expect(attack(s, 1, 0)).toBe(3);
    s.players[0].lanes[0]!.building = 'hedge-snare';
    expect(attack(s, 1, 0)).toBe(2);
    s.players[1].lanes[0]!.creature = null;
    put(s, 1, 0, 'moth-witch', { boost: -1 });
    expect(attack(s, 1, 0)).toBe(0);
  });
  it('changes the damage dealt in combat both ways', () => {
    const s = blankGame();
    s.players[0].lanes[0]!.building = 'hedge-snare';
    put(s, 0, 0, 'mulch-mole');
    put(s, 1, 0, 'pane-fox');
    expect(applyAction(s, end).state.players[0].lanes[0]!.creature!.damage).toBe(2);
  });
});

describe('walk-in buildings', () => {
  it('Sluice Gate hits the opposing creature each time a friend walks in', () => {
    const s = blankGame();
    s.players[0].lanes[1]!.building = 'sluice-gate';
    put(s, 0, 0, 'mulch-mole');
    put(s, 1, 1, 'turnip-brute');
    expect(applyAction(s, walk(0, 1)).state.players[1].lanes[1]!.creature!.damage).toBe(2);
  });
  it('Bell Cloche shields the walker; the shield stops one hit and breaks', () => {
    const s = blankGame();
    s.players[0].lanes[1]!.building = 'bell-cloche';
    put(s, 0, 0, 'mulch-mole');
    put(s, 1, 1, 'turnip-brute');
    const shielded = applyAction(s, walk(0, 1)).state;
    expect(shielded.players[0].lanes[1]!.creature!.shield).toBe(true);
    const { state } = applyAction(shielded, end);
    expect(state.players[0].lanes[1]!.creature).toMatchObject({ damage: 0, shield: false });
    expect(applyAction(state, end).state.players[0].lanes[1]!.creature!.damage).toBe(3);
  });
});

describe('new spells', () => {
  it('Nightsoil Surge lets a freshly planted creature attack', () => {
    const s = blankGame();
    put(s, 0, 1, 'pane-fox', { drowsy: true });
    const { state } = applyAction(play(s, 'nightsoil-surge', 1).state, end);
    expect(state.players[1].health).toBe(25 - 5);
  });
  it('Ripple Trap swaps left, or right from the first lane, and leaves the fallen where they fell', () => {
    const s = blankGame();
    put(s, 1, 0, 'turnip-brute');
    put(s, 1, 1, 'mulch-mole');
    const ids = (g: GameState) => g.players[1].lanes.slice(0, 2).map((l) => l.creature?.cardId);
    expect(ids(play(s, 'ripple-trap', 1).state)).toEqual(['mulch-mole', 'turnip-brute']);
    expect(ids(play(s, 'ripple-trap', 0).state)).toEqual(['mulch-mole', 'turnip-brute']);
    s.players[1].lanes[1]!.creature!.damage = 3;
    expect(ids(play(s, 'ripple-trap', 1).state)).toEqual(['turnip-brute', undefined]);
  });
  it('Thorn Lash and Sunburst Lens do both halves', () => {
    const s = blankGame();
    put(s, 1, 0, 'turnip-brute');
    const lash = play(s, 'thorn-lash', 0).state;
    expect([lash.players[1].lanes[0]!.creature!.damage, lash.players[0].walks]).toEqual([2, s.players[0].walks + 1]);
    const lens = play(s, 'sunburst-lens', 0).state;
    expect([lens.players[1].lanes[0]!.creature!.drowsy, lens.players[0].hand.length]).toEqual([true, 1]);
  });
});

describe('card pool', () => {
  it('adds three cards to each terrain and leaves the first twenty as they were', () => {
    const fresh = CARDS.slice().filter((c) => ['toad-hopper', 'ripple-trap', 'sluice-gate', 'briar-stag', 'thorn-lash', 'hedge-snare', 'spore-runner', 'nightsoil-surge', 'worm-bin', 'lantern-moth', 'sunburst-lens', 'bell-cloche'].includes(c.id));
    for (const terrain of ['pond', 'bramble', 'compost', 'glasshouse']) {
      expect(fresh.filter((c) => c.terrain === terrain).map((c) => c.type).sort()).toEqual(['building', 'creature', 'spell']);
    }
    expect(getCard('slug-rain')).toMatchObject({ cost: 1, effects: [{ op: 'damage', who: 'chosen', amount: 3 }] });
    expect(getCard('potting-shed')).toMatchObject({ cost: 1, effects: [{ op: 'heal', who: 'here', amount: 3 }] });
  });
  it('gives each player three of every creature and one of everything else', () => {
    const deck = starterDeck();
    for (const c of CARDS) expect(deck.filter((id) => id === c.id)).toHaveLength(c.type === 'creature' ? 3 : 1);
  });
  it('says what every card does in one short line each', () => {
    for (const c of CARDS) {
      const lines = linesOf(c.id);
      expect(lines, c.id).toHaveLength(1);
      expect(lines[0]!.text.split(' ').length, `${c.name}: ${lines[0]!.text}`).toBeLessThanOrEqual(12);
      expect(lines[0]!.text).toMatch(/^[A-Z+−].*\.$/);
    }
  });
});

describe('target previews', () => {
  const chips = (s: GameState, index = 0) => withPreviews(s, optionsFor(s, { kind: 'hand', index }));
  it('show the real outcome: a shield blocks, a kill is a KO, a backfire points home', () => {
    const s = blankGame();
    put(s, 0, 0, 'turnip-brute');
    put(s, 1, 0, 'spore-runner', { damage: 1 });
    put(s, 1, 1, 'pane-fox', { shield: true });
    s.players[0].hand = ['slug-rain'];
    const { marks } = chips(s);
    expect(marks!.get('1:0')!.map((c) => c.text)).toEqual(['3 DMG', 'KO', '▼ 2 DMG']);
    expect(marks!.get('1:1')!.map((c) => c.text)).toEqual(['Blocked']);
  });
  it('never mark a lane that cannot be picked, and never change the game', () => {
    for (let seed = 1; seed <= 25; seed++) {
      let { state } = createGame({ seed });
      for (let i = 0; i < 60 && state.winner === null; i++) {
        if (state.active === 0) {
          const before = JSON.stringify(state);
          state.players[0].hand.forEach((_, index) => {
            const lanes = new Set(legalActions(state).flatMap((a) => (a.type === 'play' && a.hand === index && a.lane !== undefined ? [a.lane] : [])));
            const { marks } = chips(state, index);
            expect(new Set([...marks!.keys()].map((k) => Number(k.split(':')[1])))).toEqual(lanes);
            for (const list of marks!.values()) expect(list.length).toBeGreaterThan(0);
          });
          expect(JSON.stringify(state)).toBe(before);
        }
        state = applyAction(state, gardenerBot(state)).state;
      }
    }
  });
  it('warn about lost home attack before a walk', () => {
    const s = blankGame();
    put(s, 0, 1, 'pane-fox');
    const { marks } = withPreviews(s, optionsFor(s, { kind: 'lane', player: 0, lane: 1 }));
    expect(marks!.get(laneKey(0, 2))!.map((c) => c.text)).toEqual(['Walk', '3 ATK']);
  });
});

describe('cues', () => {
  it('blame dawn damage on the hive, not on what its victim did in return', () => {
    const s = blankGame();
    s.active = 1;
    s.players[0].lanes[0]!.building = 'bottle-hive';
    put(s, 0, 0, 'turnip-brute', { drowsy: true });
    put(s, 1, 0, 'spore-runner', { damage: 1, sparked: true });
    const { state, events } = applyAction(s, end);
    const cues = toCues(s, end, state, events);
    expect(cues.filter((c) => c.type === 'BUILDING_WORKED')).toHaveLength(1);
    expect(cues.filter((c) => c.type === 'ABILITY')).toHaveLength(1);
    expect(healthOf(state.players[0].lanes[0]!.creature!)).toBe(4);
  });
});
