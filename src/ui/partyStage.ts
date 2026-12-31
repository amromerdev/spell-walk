import { audio } from '../audio/manager';
import { getCard, type Action, type GameState } from '../engine';
import type { PartyClient } from '../party/client';
import { TEAM_NAMES, type RoomInfo, type ServerMessage } from '../party/protocol';
import type { Seat } from '../party/table';
import { clock } from './fx/clock';
import type { Cue } from './fx/cues';
import type { PlayContext } from './fx/play';
import { comparable, type BoardView } from './fx/view';
import { NOTHING, Stage, type PartyLabels, type Snapshot } from './stage';

type Step = Extract<ServerMessage, { t: 'step' }>;

/** Enough for a long 2v2 match from first turn to last. */
const LOG_LINES = 600;

const BLANK: BoardView = {
  turn: 0, active: 0, winner: null, nextUid: 1, nextKey: 1,
  sides: [0, 1].map(() => ({
    health: 0, actions: 0, actionsMax: 0, walks: 0, deck: 0, hand: [],
    lanes: (['compost', 'glasshouse', 'bramble', 'pond'] as const).map((terrain) => ({ terrain, creature: null, building: null })),
  })) as unknown as BoardView['sides'],
};

/**
 * A board run by the party server. It plays the cues it is sent and sends taps
 * back as intents. It knows only what its screen may show: other hands are blank.
 */
export class PartyStage extends Stage {
  snapshot: Snapshot = { view: BLANK, busy: true, selection: null, options: NOTHING, stageCard: null, help: false, log: [] };
  /** A match is on the board. */
  live = false;
  private queue: Step[] = [];
  private playing = false;
  /** The last step played on this screen. Moves are made against it. */
  private seq = 0;

  constructor(private client: PartyClient, readonly role: 'tv' | 'player') {
    super();
    client.onBoard = (message) => (message.t === 'sync' ? this.jump(message.seq, message.view) : this.enqueue(message));
    client.subscribe(() => this.relabel());
  }

  // ------------------------------------------------------------ from the server

  private jump(seq: number, view: BoardView): void {
    this.run++;
    this.queue = [];
    this.playing = false;
    this.live = true;
    this.seq = seq;
    clock.setHurry(1);
    const fresh = view.turn === 0;
    if (fresh) audio.play('shuffle');
    this.set({ view, busy: true, selection: null, options: NOTHING, stageCard: null, log: fresh ? [] : this.snapshot.log, party: this.labels(view) });
    if (!fresh) this.settleInput();
  }

  private enqueue(step: Step): void {
    this.queue.push(step);
    if (!this.playing) void this.pump();
  }

  private async pump(): Promise<void> {
    this.playing = true;
    const { run } = this;
    for (let step = this.queue.shift(); step; step = this.queue.shift()) {
      // Two people can tap faster than one screen can animate, so catch up when behind.
      clock.setHurry(this.queue.length >= 3 ? 4 : this.queue.length >= 1 ? 2 : 1);
      this.set({ busy: true, options: NOTHING });
      await this.play(step.cues, run);
      if (run !== this.run) return;
      this.seq = step.seq;
      const level = JSON.stringify(comparable(this.snapshot.view)) === JSON.stringify(comparable(step.view));
      if (!level) console.error('Spell Walk: this screen fell out of step with the server and was reset.');
      const view = level ? this.snapshot.view : step.view;
      this.set({ view, party: this.labels(view) });
    }
    clock.setHurry(1);
    this.playing = false;
    this.settleInput();
  }

  // ------------------------------------------------------------ playing

  protected myTurn(): boolean {
    const { view } = this.snapshot;
    return this.role === 'player' && this.live && view.winner === null && view.seat !== undefined && view.seat === this.client.state.you;
  }

  /** Enough of a game state to list legal moves. Everything this screen does not know is blank. */
  protected rules(): GameState {
    const { view } = this.snapshot;
    return {
      rng: 0, turn: view.turn, active: view.active, nextUid: view.nextUid, winner: view.winner,
      players: view.sides.map((s) => ({
        health: s.health, actions: s.actions, walks: s.walks, fatigue: 1, discard: [], lanes: s.lanes,
        deck: Array.from({ length: s.deck }, () => ''), hand: s.hand.map((c) => c.id),
      })) as unknown as GameState['players'],
    };
  }

  protected send(action: Action): void {
    // If the line is down the board stays locked until the server sends it afresh.
    this.client.say({ t: 'act', action, seq: this.seq });
  }

  protected override context(): PlayContext {
    const base = super.context();
    return {
      ...base,
      commit: (cue) => {
        // The almanac is written as things happen, so the TV's ticker keeps time with the board.
        const line = this.describe(cue);
        if (line) this.snapshot = { ...this.snapshot, log: [...this.snapshot.log, line].slice(-LOG_LINES) };
        base.commit(cue);
        // Say whose turn it is as it changes, not once everything has played.
        if (cue.type === 'TURN_STARTED' || cue.type === 'GAME_OVER') this.set({ party: this.labels(this.snapshot.view) }, true);
      },
      turnTitle: (cue) => (cue.seat === this.client.state.you && this.role === 'player' ? 'Your turn!' : `${this.name(cue.seat)}'s turn`),
      isMine: (cue) => this.role === 'player' && cue.seat === this.client.state.you,
      won: (winner) => this.role === 'tv' || winner === 0,
    };
  }

  // ------------------------------------------------------------ words

  private name(seat: number | undefined): string {
    return this.client.state.room?.seats.find((s) => s.seat === seat)?.name || 'Player';
  }

  private relabel(): void {
    const { room } = this.client.state;
    if (room?.phase === 'lobby' && this.live) {
      this.run++;
      this.live = false;
      this.queue = [];
      this.playing = false;
      this.set({ view: BLANK, busy: true, selection: null, options: NOTHING, stageCard: null, log: [] });
    }
    this.set({ party: this.labels(this.snapshot.view) });
  }

  private labels(view: BoardView): PartyLabels | undefined {
    const { room, you } = this.client.state;
    if (!room) return undefined;
    const flip = this.role === 'player' && you !== null && you % 2 === 1;
    const side = (team: 0 | 1) => teamLabel(room, team);
    const myTurn = view.seat !== undefined && view.seat === you && view.winner === null && view.turn > 0;
    const turn = room.seats.find((s) => s.seat === view.seat);
    const status = view.winner !== null ? 'Match over' : view.turn === 0 ? 'Dealing…'
      : myTurn ? 'Your turn' : turn && !turn.online ? `${turn.name} has dropped out` : `Waiting for ${this.name(view.seat)}`;
    return { sides: flip ? [side(1), side(0)] : [side(0), side(1)], names: [0, 1, 2, 3].map((s) => this.name(s)), status, myTurn };
  }

  private describe(cue: Cue): string | null {
    const who = this.name(cue.seat);
    const team = 'player' in cue ? this.snapshot.party?.sides[cue.player] ?? '' : '';
    switch (cue.type) {
      case 'TURN_STARTED': return `— ${who}'s turn —`;
      case 'CARD_RESOLVED': return `${who} played ${getCard(cue.cardId).name}`;
      case 'CARD_BURNED': return `${who}'s hand is full`;
      case 'SPARK_USED': return `${getCard(cue.cardId).name} Sparked`;
      case 'ABILITY': return `${getCard(cue.cardId).name}: ${{ walk: 'on walk', walkIn: 'walk-in', death: 'on death', deathHere: 'death here' }[cue.trigger]}`;
      case 'BUILDING_WORKED': return `${team}: ${getCard(cue.cardId).name}`;
      case 'CREATURE_FELL': return `${team}'s ${getCard(cue.cardId).name} fell`;
      case 'COMBAT_STRIKE': return cue.face > 0 ? `${this.snapshot.party?.sides[cue.player === 0 ? 1 : 0]} took ${cue.face}` : null;
      case 'GARDENER_HURT': return `${team} took ${cue.amount}${cue.reason === 'fatigue' ? ' (empty deck)' : ''}`;
      case 'GARDENER_HEALED': return `${team} gained ${cue.amount} health`;
      default: return null;
    }
  }
}

/** In 1v1 a side is its player. In 2v2 it is its team. */
export function teamLabel(room: RoomInfo, team: 0 | 1): string {
  return room.mode === '2v2' ? TEAM_NAMES[team] : room.seats.find((s) => (s.seat as Seat) === team)?.name || TEAM_NAMES[team];
}
