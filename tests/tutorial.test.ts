import { describe, expect, it } from 'vitest';
import { applyAction, getCard, isLegal, RULES, type GameEvent, type GameState } from '../src/engine';
import { PAGES } from '../src/ui/tutorial/pages';

/** Runs a page's demo on the engine alone. */
function run(id: string): { states: GameState[]; events: GameEvent[][] } {
  const { scene } = PAGES.find((p) => p.id === id)!;
  const states = [scene!.start()];
  const events: GameEvent[][] = [];
  for (const beat of scene!.beats) {
    if (!('act' in beat)) continue;
    const step = applyAction(states.at(-1)!, beat.act);
    states.push(step.state);
    events.push(step.events);
  }
  return { states, events };
}

describe('tutorial', () => {
  it('has seven pages, each with a headline and at most two sentences', () => {
    expect(PAGES.map((p) => p.id)).toEqual(['goal', 'plant', 'walk', 'wait', 'actions', 'cards', 'party']);
    for (const p of PAGES) {
      expect(p.title.length).toBeLessThan(30);
      expect(p.text.match(/[.!?](\s|$)/g)!.length, p.id).toBeLessThanOrEqual(2);
    }
  });
  it('only ever shows and offers legal moves', () => {
    for (const { id, scene } of PAGES) {
      if (!scene) continue;
      expect(() => run(id), id).not.toThrow();
      if (scene.turn) expect(scene.turn.moves.length).toBeGreaterThan(0);
      expect(scene.start()).toEqual(scene.start());
    }
  });
  it('goal: the open lane finishes the rival', () => {
    expect(run('goal').states.at(-1)!.winner).toBe(0);
  });
  it('plant: the fox has 3 attack on its card and only one legal plot', () => {
    expect(getCard('pane-fox')).toMatchObject({ attack: 3, terrain: 'glasshouse' });
    const start = run('plant').states[0]!;
    expect([0, 1, 2, 3].filter((lane) => isLegal(start, { type: 'play', hand: 0, lane }))).toEqual([1]);
    expect(RULES.homeAttack).toBe(1);
  });
  it('walk: both neighbours are open, and it is once a turn', () => {
    const { states } = run('walk');
    for (const to of [0, 2]) expect(isLegal(states[0]!, { type: 'walk', from: 1, to })).toBe(true);
    expect(states[1]!.players[0].walks).toBe(0);
  });
  it('wait: one creature attacks the first time, both the next', () => {
    const attacks = run('wait').events.map((list) => list.filter((e) => e.type === 'attacked' && e.player === 0).length);
    expect(attacks).toEqual([0, 1, 0, 2]);
  });
  it('actions: rummaging and planting spend the two actions', () => {
    expect(run('actions').states.map((s) => s.players[0].actions)).toEqual([2, 1, 0]);
  });
  it('cards: the spell fells the hound, blows are traded, and the shed heals 3', () => {
    const { states, events } = run('cards');
    expect(states[1]!.players[1].lanes[2]!.creature).toBeNull();
    expect(events[2]!.filter((e) => e.type === 'creatureDamaged')).toHaveLength(2);
    expect(events[3]).toContainEqual({ type: 'creatureHealed', player: 0, lane: 0, amount: 3 });
  });
});
