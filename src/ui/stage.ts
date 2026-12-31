import { flushSync } from 'react-dom';
import { audio } from '../audio/manager';
import { isLegal, legalActions, type Action, type GameState, type PlayerId } from '../engine';
import { Match } from '../game/match';
import { withPreviews } from '../game/preview';
import { laneKey, optionsFor, type Options, type Selection } from '../game/options';
import { clock } from './fx/clock';
import { applyCue, toCues, type Cue } from './fx/cues';
import { playCue, type PlayContext } from './fx/play';
import { comparable, comparableState, openingView, viewOf, type BoardView } from './fx/view';

export interface StageCard {
  cardId: string;
  owner: PlayerId;
  seat?: number;
}

/** Names and turn text for a party game. Without it, components say "You" and "Rival". */
export interface PartyLabels {
  /** By side: 0 is the bottom of the screen. */
  sides: [string, string];
  names: string[];
  status: string;
  myTurn: boolean;
}

/** Everything the components draw from. Replaced, never changed in place. */
export interface Snapshot {
  view: BoardView;
  /** Animations are playing or the rival is moving: look, but no moves. */
  busy: boolean;
  selection: Selection | null;
  options: Options;
  stageCard: StageCard | null;
  help: boolean;
  log: string[];
  party?: PartyLabels;
}

/** Is the person at this screen the one to move? */
export const isMyMove = (snap: Snapshot): boolean =>
  !snap.busy && snap.view.winner === null && (snap.party ? snap.party.myTurn : snap.view.active === 0);

export const NOTHING: Options = { lanes: new Map() };
const newSeed = () => Math.floor(Math.random() * 2 ** 31);

/**
 * What a board on a screen needs, whoever runs the match: `view` is what is
 * shown, moved forward one cue at a time while each animation plays. Taps and
 * drops become actions here, using the engine's own list of legal moves.
 */
export abstract class Stage {
  abstract snapshot: Snapshot;
  private listeners = new Set<() => void>();
  /** Goes up whenever the board jumps, so animations from before it stop. */
  protected run = 0;

  /** The state moves are judged against. Hidden cards in it may be blank. */
  protected abstract rules(): GameState | null;
  /** Makes a move that has already been found legal. */
  protected abstract send(action: Action): void;
  protected abstract myTurn(): boolean;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getSnapshot = (): Snapshot => this.snapshot;

  protected set(patch: Partial<Snapshot>, now = false): void {
    this.snapshot = { ...this.snapshot, ...patch };
    const emit = () => this.listeners.forEach((l) => l());
    if (now) flushSync(emit);
    else emit();
  }

  protected get free(): boolean {
    return !this.snapshot.busy && this.myTurn();
  }

  protected optionsNow(selection: Selection | null): Options {
    const state = this.free ? this.rules() : null;
    return state ? withPreviews(state, optionsFor(state, selection)) : NOTHING;
  }

  protected settleInput(): void {
    this.snapshot = { ...this.snapshot, busy: false };
    this.set({ options: this.optionsNow(this.snapshot.selection) });
  }

  protected context(): PlayContext {
    return {
      view: () => this.snapshot.view,
      commit: (cue) => this.set({ view: applyCue(this.snapshot.view, cue) }, true),
      setStageCard: (stageCard) => this.set({ stageCard }, true),
      turnTitle: (cue) => (cue.player === 0 ? 'Your turn' : 'Rival\'s turn'),
      isMine: (cue) => cue.player === 0,
      won: (winner) => winner === 0,
    };
  }

  protected async play(cues: Cue[], run: number): Promise<void> {
    const context = this.context();
    for (const cue of cues) {
      if (run !== this.run) return;
      await playCue(cue, context);
    }
  }

  closeHelp(): void { this.set({ help: false }); }
  openHelp(): void { this.set({ help: true }); }

  /** Makes a move for the player. Returns false if it was not allowed right now. */
  perform(action: Action): boolean {
    const state = this.free && !this.snapshot.help ? this.rules() : null;
    if (!state || !isLegal(state, action)) return false;
    this.set({ busy: true, selection: null, options: NOTHING });
    this.send(action);
    return true;
  }

  select(selection: Selection | null): void {
    this.set({ selection, options: this.optionsNow(selection) });
  }

  tapCard(index: number): void {
    const { selection } = this.snapshot;
    this.select(selection?.kind === 'hand' && selection.index === index ? null : { kind: 'hand', index });
  }

  tapLane(player: PlayerId, lane: number): void {
    const { selection, options, view } = this.snapshot;
    const action = options.lanes.get(laneKey(player, lane));
    if (action && this.perform(action)) return;
    const spot = view.sides[player].lanes[lane]!;
    const same = selection?.kind === 'lane' && selection.player === player && selection.lane === lane;
    this.select(same || !(spot.creature || spot.building) ? null : { kind: 'lane', player, lane });
  }

  /** Can the creature in this lane of yours walk right now? Decides whether it can be dragged. */
  canWalk(lane: number): boolean {
    const state = this.free ? this.rules() : null;
    return !!state && legalActions(state).some((a) => (a.type === 'walk' && a.from === lane) || (a.type === 'spark' && a.lane === lane && a.target !== undefined));
  }

  canPlay(index: number): boolean {
    const state = this.free ? this.rules() : null;
    return !!state && legalActions(state).some((a) => a.type === 'play' && a.hand === index);
  }

  /** A hand card was dragged and let go at this point on the screen. */
  dropCard(index: number, x: number, y: number): boolean {
    const options = this.optionsNow({ kind: 'hand', index });
    const key = laneAt(x, y);
    const action = key ? options.lanes.get(key) : undefined;
    if (action) return this.perform(action);
    const hand = document.querySelector('[data-hand="0"]')?.getBoundingClientRect();
    if (options.cast && hand && y < hand.top) return this.perform(options.cast);
    return false;
  }

  /** One of your creatures was dragged and let go at this point on the screen. */
  dropToken(lane: number, x: number, y: number): boolean {
    const options = this.optionsNow({ kind: 'lane', player: 0, lane });
    const key = laneAt(x, y);
    if (!key) return false;
    const walk = [options.walkLeft, options.walkRight].find((a) => a?.type === 'walk' && laneKey(0, a.to) === key);
    const action = walk ?? options.lanes.get(key);
    return action ? this.perform(action) : false;
  }
}

/** One player against the bot, all in this browser. The engine state lives in `match`. */
export class SoloStage extends Stage {
  match: Match;
  snapshot: Snapshot;
  started = false;

  constructor(seed?: number) {
    super();
    this.match = new Match(seed || newSeed());
    this.snapshot = this.fresh(true);
  }

  protected rules(): GameState { return this.match.state; }
  protected myTurn(): boolean { return this.match.state.active === 0 && this.match.state.winner === null; }

  private fresh(help: boolean): Snapshot {
    return {
      view: openingView(this.match.state), busy: true, selection: null, options: NOTHING,
      stageCard: null, help, log: [...this.match.log],
    };
  }

  override closeHelp(): void {
    super.closeHelp();
    if (!this.started) void this.begin();
  }

  newMatch(): void {
    this.run++;
    this.match = new Match(newSeed());
    this.started = false;
    this.set(this.fresh(false));
    void this.begin();
  }

  /** Leaving for a party: stop whatever is playing. */
  stop(): void { this.run++; }

  private async begin(): Promise<void> {
    this.started = true;
    const run = this.run;
    audio.play('shuffle');
    await clock.wait(450);
    await this.play(toCues(null, null, this.match.state, this.match.opening), run);
    await this.settle(run);
  }

  protected send(action: Action): void {
    const run = this.run;
    const step = this.match.apply(action);
    void this.play(toCues(step.pre, action, step.post, step.events), run).then(() => this.settle(run));
  }

  /** After a batch of cues: check the view, then let the rival move until it is the player's turn. */
  private async settle(run: number): Promise<void> {
    while (run === this.run) {
      this.reconcile();
      const { state } = this.match;
      if (state.winner !== null || state.active === 0) break;
      await clock.wait(520);
      if (run !== this.run) return;
      const action = this.match.botAction();
      const step = this.match.apply(action);
      await this.play(toCues(step.pre, action, step.post, step.events), run);
    }
    if (run === this.run) this.settleInput();
  }

  /** The cues should have brought the view level with the engine. If not, say so and trust the engine. */
  private reconcile(): void {
    const { state } = this.match;
    const { view } = this.snapshot;
    const level = JSON.stringify(comparable(view)) === JSON.stringify(comparableState(state));
    if (!level) console.error('Spell Walk: the screen fell out of step with the rules and was reset.');
    this.set({ view: level ? view : viewOf(state, view.nextKey), log: [...this.match.log] });
  }
}

function laneAt(x: number, y: number): string | undefined {
  return document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-lane]')?.dataset.lane;
}
