import { applyAction, createGame, type GameEvent, type GameOptions, type GameState, type PlayerId } from '../engine';
import type { Bot } from './bots';

/** Plays a whole match. `watch` sees every batch of events, including the opening deal. */
export function playMatch(
  options: GameOptions, bots: [Bot, Bot], watch?: (events: GameEvent[], by: PlayerId) => void,
): GameState {
  let { state, events } = createGame(options);
  watch?.(events, state.active);
  for (let steps = 0; state.winner === null; steps++) {
    if (steps > 20_000) throw new Error(`Match did not finish (seed ${options.seed})`);
    const by = state.active;
    ({ state, events } = applyAction(state, bots[by](state)));
    watch?.(events, by);
  }
  return state;
}
