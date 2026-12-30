import { RULES, type GameState, type Lane, type PlayerId } from '../../engine';

/** A card in a hand. `key` stays with the card so the screen can follow it as the hand shifts. */
export interface HandCard {
  key: number;
  id: string;
}

export interface SideView {
  health: number;
  actions: number;
  /** Actions this turn started with, so spent pips can be drawn. */
  actionsMax: number;
  walks: number;
  deck: number;
  hand: HandCard[];
  lanes: Lane[];
  /** Party games: whose hand and deck these are. */
  seat?: number;
  /** Party games: show whichever teammate is playing, instead of staying on one seat. */
  follow?: boolean;
}

/** Party games: how many cards each seat holds, which everyone may know. */
export interface SeatCount {
  hand: number;
  deck: number;
}

/**
 * What the screen shows. It trails the engine state while animations play and
 * is moved forward one cue at a time (see cues.ts). It never decides a rule.
 */
export interface BoardView {
  turn: number;
  active: PlayerId;
  winner: GameState['winner'];
  nextUid: number;
  nextKey: number;
  sides: [SideView, SideView];
  /** Party games only. `seat` is whose turn it is. */
  seat?: number;
  seats?: SeatCount[];
}

const cloneLanes = (lanes: Lane[]): Lane[] => lanes.map((l) => ({ ...l, creature: l.creature && { ...l.creature } }));

export const turnActions = (turn: number): number => (turn === 1 ? RULES.firstTurnActions : RULES.actionsPerTurn);

/** The board before the opening deal: full decks, empty hands. */
export function openingView(state: GameState): BoardView {
  const side = (p: PlayerId): SideView => {
    const s = state.players[p];
    return {
      health: state.maxHealth ?? RULES.maxHealth, actions: 0, actionsMax: 0, walks: 0,
      deck: s.deck.length + s.hand.length, hand: [], lanes: cloneLanes(s.lanes),
    };
  };
  return { turn: 0, active: state.active, winner: null, nextUid: 1, nextKey: 1, sides: [side(0), side(1)] };
}

/** A view built straight from the engine state. Used to recover if the two ever disagree. */
export function viewOf(state: GameState, nextKey = 1): BoardView {
  const side = (p: PlayerId): SideView => {
    const s = state.players[p];
    return {
      health: s.health, actions: s.actions, actionsMax: Math.max(s.actions, turnActions(state.turn)), walks: s.walks,
      deck: s.deck.length, hand: s.hand.map((id) => ({ key: nextKey++, id })), lanes: cloneLanes(s.lanes),
    };
  };
  const sides: [SideView, SideView] = [side(0), side(1)];
  return { turn: state.turn, active: state.active, winner: state.winner, nextUid: state.nextUid, nextKey, sides };
}

/** The parts of a view that must match the engine, in a form that can be compared. */
export function comparable(view: BoardView): unknown {
  return {
    turn: view.turn, active: view.active, winner: view.winner, seat: view.seat, seats: view.seats,
    sides: view.sides.map((s) => ({
      health: s.health, actions: s.actions, walks: s.walks, deck: s.deck,
      hand: s.hand.map((c) => c.id), lanes: s.lanes, seat: s.seat, follow: s.follow,
    })),
  };
}

export const comparableState = (state: GameState): unknown => comparable(viewOf(state));
