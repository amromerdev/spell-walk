import { gardenerBot } from '../bot/bots';
import { isLegal, type Action } from '../engine';
import type { BoardView } from '../ui/fx/view';
import { NAME_LENGTH, type ClientMessage, type RoomInfo, type SeatKind, type ServerMessage } from './protocol';
import { cuesFor, openingFor, stepCues, viewFor, type Viewer } from './redact';
import { activeSeat, applyToTable, createTable, seatsIn, tossFirst, type Mode, type Seat, type Table } from './table';

/** One screen's connection. The server wraps a WebSocket; tests use an array. */
export interface Link {
  send(message: ServerMessage): void;
  close(): void;
}

interface Person {
  token: string;
  name: string;
  link: Link | null;
}
interface Chair {
  kind: SeatKind;
  /** Kept when the host lets the bot cover for someone, so they can come back. */
  token: string | null;
}

export interface RoomTools {
  token: () => string;
  seed: () => number;
  /** Runs something later and returns a way to call it off. */
  later: (ms: number, run: () => void) => () => void;
  now: () => number;
  addresses: () => string[];
}

const MAX_PEOPLE = 12;
const BOT_NAMES = ['Trowel', 'Dibber', 'Hoe', 'Sieve'] as const;
const BOT_DELAY = 1400;

export function cleanName(raw: unknown): string {
  return typeof raw === 'string' ? raw.replace(/[\p{C}\s]+/gu, ' ').trim().slice(0, NAME_LENGTH).trim() : '';
}

/** A room: one TV, up to four players, one match at a time. Has the real game state; screens only get redacted copies. */
export class Room {
  readonly hostToken: string;
  private host: Link | null = null;
  private people = new Map<string, Person>();
  private chairs: Chair[] = [0, 1, 2, 3].map(() => ({ kind: 'empty', token: null }));
  private mode: Mode = '1v1';
  private phase: RoomInfo['phase'] = 'lobby';
  private table: Table | null = null;
  private seq = 0;
  private cancelBot: (() => void) | null = null;
  touched: number;

  constructor(readonly code: string, private tools: RoomTools) {
    this.hostToken = tools.token();
    this.touched = tools.now();
  }

  get isEmpty(): boolean {
    return !this.host && [...this.people.values()].every((p) => !p.link);
  }

  // ------------------------------------------------------------ coming and going

  connectHost(link: Link): void {
    if (this.host && this.host !== link) {
      this.host.send({ t: 'error', reason: 'replaced' });
      this.host.close();
    }
    this.host = link;
    link.send({ t: 'welcome', role: 'host', token: this.hostToken, addresses: this.tools.addresses() });
    this.tellRoom();
    this.sync(link, 'tv');
  }

  /** Returns the person's token, or null if they were turned away. */
  connectPlayer(link: Link, rawName: unknown, token?: string): string | null {
    const known = token ? this.people.get(token) : undefined;
    const name = cleanName(rawName) || known?.name || '';
    if (!known) {
      if (!name) return this.refuse(link, 'bad-name');
      if (this.people.size >= MAX_PEOPLE) {
        const idle = [...this.people.values()].find((p) => !p.link && this.seatOf(p.token) === null);
        if (!idle) return this.refuse(link, 'room-full');
        this.people.delete(idle.token);
      }
    }
    const person: Person = known ?? { token: this.tools.token(), name: this.unique(name), link: null };
    if (person.link && person.link !== link) {
      person.link.send({ t: 'error', reason: 'replaced' });
      person.link.close();
    }
    person.link = link;
    this.people.set(person.token, person);
    // Coming back takes the seat back from the bot that was covering.
    const seat = this.seatOf(person.token);
    if (seat !== null) this.chairs[seat]!.kind = 'player';
    link.send({ t: 'welcome', role: 'player', token: person.token, addresses: [] });
    this.tellRoom();
    this.sync(link, seat ?? 'tv');
    this.wakeBot();
    return person.token;
  }

  disconnect(link: Link): void {
    if (this.host === link) this.host = null;
    for (const p of this.people.values()) {
      if (p.link !== link) continue;
      p.link = null;
      // Someone who never sat down leaves nothing behind.
      if (this.seatOf(p.token) === null) this.people.delete(p.token);
    }
    this.tellRoom();
  }

  close(): void {
    this.cancelBot?.();
    this.host?.close();
    for (const p of this.people.values()) p.link?.close();
  }

  private refuse(link: Link, reason: 'bad-name' | 'room-full'): null {
    link.send({ t: 'error', reason });
    return null;
  }

  private unique(name: string): string {
    const taken = new Set([...this.people.values()].map((p) => p.name.toLowerCase()));
    let out = name;
    for (let n = 2; taken.has(out.toLowerCase()); n++) out = `${name.slice(0, NAME_LENGTH - 2)} ${n}`;
    return out;
  }

  private seatOf(token: string): Seat | null {
    const i = this.chairs.findIndex((c) => c.token === token);
    return i < 0 ? null : (i as Seat);
  }

  // ------------------------------------------------------------ messages

  fromHost(message: ClientMessage): void {
    this.touched = this.tools.now();
    const lobby = this.phase === 'lobby';
    switch (message.t) {
      case 'mode':
        if (!lobby || (message.mode !== '1v1' && message.mode !== '2v2')) return;
        this.mode = message.mode;
        for (const seat of [0, 1, 2, 3] as const) if (!seatsIn(this.mode).includes(seat)) this.chairs[seat] = { kind: 'empty', token: null };
        break;
      case 'bot': {
        const chair = seatsIn(this.mode).includes(message.seat) ? this.chairs[message.seat] : undefined;
        if (!chair) return;
        if (lobby) {
          if (chair.kind === 'player') return;
          chair.kind = message.on ? 'bot' : 'empty';
        } else if (message.on && chair.kind === 'player' && !this.online(chair)) {
          chair.kind = 'bot';
        } else return;
        break;
      }
      case 'start':
        if (this.phase === 'playing' || !seatsIn(this.mode).every((s) => this.chairs[s]!.kind !== 'empty')) return;
        this.deal();
        return;
      case 'lobby':
        this.cancelBot?.();
        this.phase = 'lobby';
        this.table = null;
        for (const chair of this.chairs) if (chair.kind === 'bot' && chair.token) chair.token = null;
        break;
      default: return;
    }
    this.tellRoom();
    this.wakeBot();
  }

  fromPlayer(token: string, message: ClientMessage): void {
    const person = this.people.get(token);
    if (!person?.link) return;
    this.touched = this.tools.now();
    const seat = this.seatOf(token);
    switch (message.t) {
      case 'sit': {
        const chair = seatsIn(this.mode).includes(message.seat) ? this.chairs[message.seat] : undefined;
        if (!chair || seat === message.seat) return;
        // Mid-match, a newcomer may only take over a seat the host has given to the bot.
        const open = this.phase === 'lobby' ? chair.kind !== 'player' : seat === null && chair.kind === 'bot';
        if (!open) return person.link.send({ t: 'error', reason: 'seat-taken' });
        if (seat !== null) this.chairs[seat] = { kind: 'empty', token: null };
        this.chairs[message.seat] = { kind: 'player', token };
        this.tellRoom();
        this.sync(person.link, message.seat);
        break;
      }
      case 'stand':
        if (seat === null || this.phase !== 'lobby') return;
        this.chairs[seat] = { kind: 'empty', token: null };
        this.tellRoom();
        break;
      case 'leave': {
        if (seat !== null) this.chairs[seat] = { kind: this.phase === 'lobby' ? 'empty' : 'bot', token: null };
        const { link } = person;
        this.people.delete(token);
        link.close();
        this.tellRoom();
        this.wakeBot();
        break;
      }
      case 'act': {
        const { table } = this;
        const action = cleanAction(message.action);
        if (!table || seat === null || !action) return;
        const ok = this.phase === 'playing' && message.seq === this.seq && activeSeat(table) === seat && isLegal(table.game, action);
        if (ok) this.play(action);
        else this.sync(person.link, seat);
        break;
      }
      default:
    }
  }

  // ------------------------------------------------------------ the match

  private deal(): void {
    const seed = this.tools.seed();
    const { table, events } = createTable(this.mode, seed, tossFirst(seed));
    this.table = table;
    this.phase = 'playing';
    this.tellRoom();
    this.each((link, viewer) => link.send({ t: 'sync', seq: this.seq, view: openingFor(table, viewer) }));
    this.seq++;
    const cues = stepCues(null, null, table, events);
    this.each((link, viewer) => link.send({ t: 'step', seq: this.seq, cues: cuesFor(cues, viewer), view: viewFor(table, viewer) }));
    this.wakeBot(5000);
  }

  private play(action: Action): void {
    const before = this.table!;
    const { table, events } = applyToTable(before, action);
    this.table = table;
    this.seq++;
    const cues = stepCues(before, action, table, events);
    this.each((link, viewer) => link.send({ t: 'step', seq: this.seq, cues: cuesFor(cues, viewer), view: viewFor(table, viewer) }));
    if (table.game.winner !== null) {
      this.phase = 'over';
      this.tellRoom();
    }
    this.wakeBot(action.type === 'endTurn' ? 3200 : BOT_DELAY);
  }

  /** Lets the bot move if it is sitting in the seat whose turn it is. */
  private wakeBot(delay = BOT_DELAY): void {
    this.cancelBot?.();
    this.cancelBot = null;
    const { table } = this;
    if (!table || this.phase !== 'playing' || this.chairs[activeSeat(table)]!.kind !== 'bot') return;
    this.cancelBot = this.tools.later(delay, () => {
      if (this.table === table && this.chairs[activeSeat(table)]!.kind === 'bot') this.play(gardenerBot(table.game));
    });
  }

  // ------------------------------------------------------------ telling the screens

  private each(tell: (link: Link, viewer: Viewer) => void): void {
    if (this.host) tell(this.host, 'tv');
    for (const p of this.people.values()) if (p.link) tell(p.link, this.seatOf(p.token) ?? 'tv');
  }

  private sync(link: Link, viewer: Viewer): void {
    if (this.table) link.send({ t: 'sync', seq: this.seq, view: viewFor(this.table, viewer) });
  }

  private online(chair: Chair): boolean {
    return !!chair.token && !!this.people.get(chair.token)?.link;
  }

  info(): RoomInfo {
    return {
      code: this.code, mode: this.mode, phase: this.phase,
      seats: seatsIn(this.mode).map((seat) => {
        const chair = this.chairs[seat]!;
        const person = chair.token ? this.people.get(chair.token) : undefined;
        const name = chair.kind === 'bot' ? `${BOT_NAMES[seat]} (bot)` : person?.name ?? '';
        return { seat, kind: chair.kind, name, online: chair.kind === 'bot' || this.online(chair) };
      }),
      standing: [...this.people.values()].filter((p) => p.link && this.seatOf(p.token) === null).map((p) => p.name),
    };
  }

  private tellRoom(): void {
    const room = this.info();
    this.each((link, viewer) => link.send({ t: 'room', room, you: viewer === 'tv' ? null : viewer }));
  }

  /** For tests. */
  peek(): { table: Table | null; seq: number; view: (viewer: Viewer) => BoardView | null } {
    return { table: this.table, seq: this.seq, view: (v) => (this.table ? viewFor(this.table, v) : null) };
  }
}

/** Rebuilds an action from untrusted input, keeping only what the engine expects. */
export function cleanAction(raw: unknown): Action | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Record<string, unknown>;
  const int = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) < 16;
  switch (r.type) {
    case 'play': return int(r.hand) && (r.lane === undefined || int(r.lane)) ? { type: 'play', hand: r.hand, ...(int(r.lane) ? { lane: r.lane } : {}) } : null;
    case 'spark': return int(r.lane) && (r.target === undefined || int(r.target)) ? { type: 'spark', lane: r.lane, ...(int(r.target) ? { target: r.target } : {}) } : null;
    case 'walk': return int(r.from) && int(r.to) ? { type: 'walk', from: r.from, to: r.to } : null;
    case 'rummage': return { type: 'rummage' };
    case 'endTurn': return { type: 'endTurn' };
    default: return null;
  }
}
