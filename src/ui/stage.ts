import { flushSync } from 'react-dom';
import { isLegal, legalActions, type Action, type PlayerId } from '../engine';
import { Match } from '../game/match';
import { laneKey, optionsFor, type Options, type Selection } from '../game/options';
import { clock } from './fx/clock';
import { applyCue, toCues, type Cue } from './fx/cues';
import { playCue } from './fx/play';
import { comparable, comparableState, openingView, viewOf, type BoardView } from './fx/view';

export interface StageCard {
  cardId: string;
  owner: PlayerId;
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
}

const NOTHING: Options = { lanes: new Map() };
const newSeed = () => Math.floor(Math.random() * 2 ** 31);

/**
 * Runs the match for the screen. The engine state lives in `match`; `view` is
 * what is shown, moved forward one cue at a time while each animation plays.
 */
export class Stage {
  match: Match;
  snapshot: Snapshot;
  private listeners = new Set<() => void>();
  private started = false;
  /** Goes up with every new match so animations from the old one stop. */
  private run = 0;

  constructor(seed?: number) {
    this.match = new Match(seed || newSeed());
    this.snapshot = this.fresh(true);
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getSnapshot = (): Snapshot => this.snapshot;

  private fresh(help: boolean): Snapshot {
    return {
      view: openingView(this.match.state), busy: true, selection: null, options: NOTHING,
      stageCard: null, help, log: [...this.match.log],
    };
  }

  private set(patch: Partial<Snapshot>, now = false): void {
    this.snapshot = { ...this.snapshot, ...patch };
    const emit = () => this.listeners.forEach((l) => l());
    if (now) flushSync(emit);
    else emit();
  }

  private optionsNow(selection: Selection | null): Options {
    return this.snapshot.busy ? NOTHING : optionsFor(this.match.state, selection);
  }

  // ------------------------------------------------------------ flow

  closeHelp(): void {
    this.set({ help: false });
    if (!this.started) void this.begin();
  }

  openHelp(): void {
    this.set({ help: true });
  }

  newMatch(): void {
    this.run++;
    this.match = new Match(newSeed());
    this.started = false;
    this.set(this.fresh(false));
    void this.begin();
  }

  private async begin(): Promise<void> {
    this.started = true;
    const run = this.run;
    await clock.wait(250);
    await this.play(toCues(null, null, this.match.state, this.match.opening), run);
    await this.settle(run);
  }

  /** Makes a move for the player. Returns false if it was not allowed right now. */
  perform(action: Action): boolean {
    const { state } = this.match;
    if (this.snapshot.busy || this.snapshot.help || state.active !== 0 || !isLegal(state, action)) return false;
    const run = this.run;
    this.set({ busy: true, selection: null, options: NOTHING });
    const step = this.match.apply(action);
    void this.play(toCues(step.pre, action, step.post, step.events), run).then(() => this.settle(run));
    return true;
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
    if (run !== this.run) return;
    this.snapshot = { ...this.snapshot, busy: false };
    this.set({ options: this.optionsNow(this.snapshot.selection) });
  }

  private async play(cues: Cue[], run: number): Promise<void> {
    const context = {
      view: () => this.snapshot.view,
      commit: (cue: Cue) => this.set({ view: applyCue(this.snapshot.view, cue) }, true),
      setStageCard: (stageCard: StageCard | null) => this.set({ stageCard }, true),
    };
    for (const cue of cues) {
      if (run !== this.run) return;
      await playCue(cue, context);
    }
  }

  /** The cues should have brought the view level with the engine. If not, say so and trust the engine. */
  private reconcile(): void {
    const { state } = this.match;
    const { view } = this.snapshot;
    const level = JSON.stringify(comparable(view)) === JSON.stringify(comparableState(state));
    if (!level) console.error('Spell Walk: the screen fell out of step with the rules and was reset.');
    this.set({ view: level ? view : viewOf(state, view.nextKey), log: [...this.match.log] });
  }

  // ------------------------------------------------------------ input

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
    if (this.snapshot.busy || this.match.state.active !== 0) return false;
    return legalActions(this.match.state).some((a) => a.type === 'walk' && a.from === lane);
  }

  canPlay(index: number): boolean {
    if (this.snapshot.busy || this.match.state.active !== 0) return false;
    return legalActions(this.match.state).some((a) => a.type === 'play' && a.hand === index);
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

function laneAt(x: number, y: number): string | undefined {
  return document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-lane]')?.dataset.lane;
}
