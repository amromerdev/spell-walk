import { gardenerBot } from '../bot/bots';
import { applyAction, createGame, getCard, type Action, type GameEvent, type GameState, type PlayerId } from '../engine';

export interface Step {
  pre: GameState;
  post: GameState;
  events: GameEvent[];
}

/** One match between you (player 0) and the bot. Holds the real engine state; the screen keeps its own copy. */
export class Match {
  state: GameState;
  /** Events from the opening deal, so the screen can animate it. */
  readonly opening: GameEvent[];
  log: string[] = [];

  constructor(readonly seed: number) {
    const { state, events } = createGame({ seed, first: (Math.abs(seed) % 2) as PlayerId });
    this.state = state;
    this.opening = events;
    this.log.push(state.active === 0 ? 'You go first, with 1 action.' : 'The rival goes first.');
  }

  apply(action: Action): Step {
    const pre = this.state;
    const { state, events } = applyAction(pre, action);
    this.state = state;
    for (const e of events) {
      const line = describe(e);
      if (line) this.log.push(line);
    }
    return { pre, post: state, events };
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
    case 'turnStarted': return you ? '— Your turn —' : '— Rival\'s turn —';
    case 'cardPlayed': return `${who} played ${name}`;
    case 'cardBurned': return you ? `Hand full: ${name} discarded` : 'Rival\'s hand is full';
    case 'sparked': return `${you ? 'Your' : 'Rival\'s'} ${name} Sparked`;
    case 'triggered': return `${you ? 'Your' : 'Rival\'s'} ${name}: ${{ walk: 'on walk', walkIn: 'walk-in', death: 'on death', deathHere: 'death here' }[e.trigger]}`;
    case 'creatureDied': return `${you ? 'Your' : 'Rival\'s'} ${name} fell`;
    case 'playerDamaged': return `${who} took ${e.amount}${e.reason === 'fatigue' ? ' (empty deck)' : ''}`;
    case 'playerHealed': return `${who} gained ${e.amount} health`;
    default: return null;
  }
}
