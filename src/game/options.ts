import { getCard, getCreature, legalActions, type Action, type GameState } from '../engine';

export type Selection =
  | { kind: 'hand'; index: number }
  | { kind: 'lane'; player: 0 | 1; lane: number };

/** One thing that would happen, in a word or two. */
export interface Chip { text: string; tone: 'harm' | 'good' | 'sleep' | 'plain' }

export interface Options {
  /** Lanes that do something when tapped, keyed `player:lane`. */
  lanes: Map<string, Action>;
  cast?: Action;
  spark?: Action;
  walkLeft?: Action;
  walkRight?: Action;
  /** What each choice would do, by `player:lane`: the lanes to pick from, and the lanes a card with no target would touch. */
  marks?: Map<string, Chip[]>;
  touched?: Map<string, Chip[]>;
  /** What walking left and walking right would set off, for the buttons. */
  walkSays?: [string[], string[]];
}

export const laneKey = (player: number, lane: number) => `${player}:${lane}`;

/** Turns the engine's legal moves into what the current selection can do. The UI never judges rules itself. */
export function optionsFor(state: GameState, selected: Selection | null): Options {
  const out: Options = { lanes: new Map() };
  if (!selected || state.active !== 0) return out;
  for (const a of legalActions(state)) {
    if (selected.kind === 'hand') {
      if (a.type !== 'play' || a.hand !== selected.index) continue;
      if (a.lane === undefined) out.cast = a;
      else {
        const foe = targetsFoe(state, a.hand);
        out.lanes.set(laneKey(foe ? 1 : 0, a.lane), a);
      }
    } else if (selected.player === 0) {
      if (a.type === 'spark' && a.lane === selected.lane) {
        if (a.target === undefined) out.spark = a;
        else out.lanes.set(laneKey(targetSide(state, a.lane), a.target), a);
      }
      if (a.type === 'walk' && a.from === selected.lane) {
        if (a.to < a.from) out.walkLeft = a;
        else out.walkRight = a;
        // Swapping with a friend needs the button, so tapping a friend still selects it.
        if (!state.players[0].lanes[a.to]!.creature) out.lanes.set(laneKey(0, a.to), a);
      }
    }
  }
  return out;
}

function targetsFoe(state: GameState, hand: number): boolean {
  const card = getCard(state.players[0].hand[hand]!);
  return card.type === 'spell' && card.target === 'enemy';
}

function targetSide(state: GameState, lane: number): 0 | 1 {
  return getCreature(state.players[0].lanes[lane]!.creature!.cardId).target === 'enemy' ? 1 : 0;
}
