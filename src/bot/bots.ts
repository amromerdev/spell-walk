import {
  applyAction, attackOf, healthOf, legalActions, nextRandom, other,
  type Action, type GameState, type PlayerId, type PlayerState,
} from '../engine';

export type Bot = (state: GameState) => Action;

/** Plays any legal move. Used to shake out crashes, not to judge balance. */
export function randomBot(seed: number): Bot {
  let rng = seed;
  return (state) => {
    const actions = legalActions(state);
    const r = nextRandom(rng);
    rng = r.seed;
    return actions[Math.floor(r.value * actions.length)]!;
  };
}

/**
 * Looks one move ahead: tries each move, imagines ending the turn there, and
 * keeps whichever leaves it best off. It only counts cards in hands and never
 * reads what a drawn card is, so it does not cheat.
 */
export const gardenerBot: Bot = (state) => {
  const me = state.active;
  let best: Action = { type: 'endTurn' };
  let bestScore = scoreAfterTurn(state, me);
  for (const action of legalActions(state)) {
    if (action.type === 'endTurn') continue;
    const next = applyAction(state, action).state;
    const score = scoreAfterTurn(next, me) - 0.01;
    if (score > bestScore) {
      bestScore = score;
      best = action;
    }
  }
  return best;
};

function scoreAfterTurn(state: GameState, me: PlayerId): number {
  const end = state.winner === null ? applyAction(state, { type: 'endTurn' }).state : state;
  if (end.winner === me) return 1000;
  if (end.winner === other(me)) return -1000;
  if (end.winner === 'draw') return -200;
  return side(end, me) - side(end, other(me));
}

const BUILDING_VALUE = 4;

function side(state: GameState, player: PlayerId): number {
  const p: PlayerState = state.players[player];
  let score = p.health * (p.health < 10 ? 1.3 : 1) + (p.health < 10 ? -3 : 0) + p.hand.length * 1.2;
  p.lanes.forEach((lane, i) => {
    // Buildings pay out every turn, which one move of lookahead cannot see.
    if (lane.building) score += BUILDING_VALUE;
    if (!lane.creature) return;
    const across = state.players[other(player)].lanes[i]!;
    const attack = Math.max(0, attackOf(lane, across) - lane.creature.boost);
    score += 1 + attack * 1.2 + healthOf(lane.creature) * 0.8;
    if (lane.creature.drowsy) score -= attack * 0.8;
    // An unopposed creature threatens the gardener directly.
    if (!across.creature) score += attack * 0.5;
    // A shield is worth about one hit.
    if (lane.creature.shield) score += 1.6;
  });
  return score;
}
