import { createGame, type Creature, type GameState, type PlayerId } from '../src/engine';

/** A blank, predictable board: lanes in terrain order, empty hands, 2 actions, player 0 to move. */
export function blankGame(): GameState {
  const { state } = createGame({ seed: 1 });
  const terrains = ['compost', 'glasshouse', 'bramble', 'pond'] as const;
  for (const p of state.players) {
    p.hand = [];
    p.discard = [];
    p.lanes = terrains.map((terrain) => ({ terrain, creature: null, building: null }));
  }
  state.players[0].actions = 2;
  state.turn = 3;
  return state;
}

export function put(state: GameState, player: PlayerId, lane: number, cardId: string, over: Partial<Creature> = {}): Creature {
  const creature: Creature = { uid: state.nextUid++, cardId, damage: 0, boost: 0, drowsy: false, sparked: false, ...over };
  state.players[player].lanes[lane]!.creature = creature;
  return creature;
}
