import { gardenerBot } from '../bot/bots';
import { applyAction, createGame, getCard, type Action, type GameEvent, type GameState, type PlayerId } from '../engine';

/** One match between you (player 0) and the bot. Lives outside the scene, so it survives a screen rotation. */
export class Match {
  state: GameState;
  log: string[] = [];

  constructor(readonly seed: number) {
    const { state } = createGame({ seed, first: (Math.abs(seed) % 2) as PlayerId });
    this.state = state;
    this.log.push(state.active === 0 ? 'You go first, with 1 action.' : 'The rival goes first.');
  }

  apply(action: Action): GameEvent[] {
    const { state, events } = applyAction(this.state, action);
    this.state = state;
    for (const e of events) {
      const line = describe(e);
      if (line) this.log.push(line);
    }
    return events;
  }

  botAction(): Action {
    return gardenerBot(this.state);
  }
}

function describe(e: GameEvent): string | null {
  const you = 'player' in e && e.player === 0;
  const who = you ? 'You' : 'Rival';
  const name = 'cardId' in e ? getCard(e.cardId).name : '';
  switch (e.type) {
    case 'turnStarted': return you ? '-- Your turn --' : '-- Rival\'s turn --';
    case 'cardPlayed': return `${who} played ${name}`;
    case 'cardBurned': return you ? `Hand full: ${name} discarded` : 'Rival\'s hand is full';
    case 'sparked': return `${you ? 'Your' : 'Rival\'s'} ${name} Sparked`;
    case 'creatureDied': return `${you ? 'Your' : 'Rival\'s'} ${name} fell`;
    case 'playerDamaged': return `${who} took ${e.amount}${e.reason === 'fatigue' ? ' (empty deck)' : ''}`;
    case 'playerHealed': return `${who} gained ${e.amount} health`;
    default: return null;
  }
}
