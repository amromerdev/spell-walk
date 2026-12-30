import { legalActions, type GameState, type Lane, type PlayerId } from '../engine';

/** The public half of a game: what anyone looking at the board can see. */
export interface OpenBoard {
  turn: number;
  active: PlayerId;
  nextUid: number;
  winner: GameState['winner'];
  sides: readonly { health: number; actions: number; walks: number; lanes: readonly Lane[] }[];
}

export interface Ready { walk: boolean; spark: boolean }

/**
 * What the creatures of the player to move could do now, by lane. It reads only
 * the board, so the TV can show it without knowing anyone's hand.
 */
export function readyMoves(board: OpenBoard): Ready[] {
  const out: Ready[] = [0, 1, 2, 3].map(() => ({ walk: false, spark: false }));
  if (board.turn === 0 || board.winner !== null) return out;
  const state = {
    rng: 0, turn: board.turn, active: board.active, nextUid: board.nextUid, winner: null,
    players: board.sides.map((s) => ({ health: s.health, actions: s.actions, walks: s.walks, fatigue: 1, deck: [], hand: [], discard: [], lanes: s.lanes })),
  } as unknown as GameState;
  for (const a of legalActions(state)) {
    if (a.type === 'walk') out[a.from]!.walk = true;
    if (a.type === 'spark') out[a.lane]!.spark = true;
  }
  return out;
}
