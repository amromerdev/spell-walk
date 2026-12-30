import { cleanCode } from './lobby-code';
import { SOCKET_PATH, type ClientMessage, type ErrorReason, type RoomInfo, type ServerMessage } from './protocol';
import type { Seat } from './table';

export type Status = 'connecting' | 'online' | 'offline' | 'stopped';

export interface PartyState {
  status: Status;
  room: RoomInfo | null;
  you: Seat | null;
  addresses: string[];
  error: ErrorReason | null;
  /** Nothing has ever answered: the page is probably not being served by the party server. */
  unreachable: boolean;
}

type Hello = { as: 'host' } | { as: 'player'; code: string; name: string };
const KEY = 'spell-walk:party';
interface Saved { token: string; code: string; name: string }

function load(slot: string): Saved | null {
  try { return JSON.parse(localStorage.getItem(`${KEY}:${slot}`) ?? 'null') as Saved | null; } catch { return null; }
}
function save(slot: string, value: Saved | null): void {
  try {
    if (value) localStorage.setItem(`${KEY}:${slot}`, JSON.stringify(value));
    else localStorage.removeItem(`${KEY}:${slot}`);
  } catch { /* private mode: a refresh will lose the seat */ }
}
/** The room this phone was last in, so a refresh can go straight back. */
export const savedSeat = (): Saved | null => load('player');

/** One screen's line to the server. Reconnects by itself and gets its seat back with a saved token. */
export class PartyClient {
  state: PartyState = { status: 'connecting', room: null, you: null, addresses: [], error: null, unreachable: false };
  onBoard: (message: Extract<ServerMessage, { t: 'sync' | 'step' }>) => void = () => {};
  private socket: WebSocket | null = null;
  private listeners = new Set<() => void>();
  private tries = 0;
  private retry: ReturnType<typeof setTimeout> | undefined;
  private everOpen = false;
  private slot: 'host' | 'player';

  constructor(private hello: Hello) {
    this.slot = hello.as;
    this.connect();
    document.addEventListener('visibilitychange', this.hurry);
    window.addEventListener('online', this.hurry);
  }

  subscribe = (l: () => void): (() => void) => { this.listeners.add(l); return () => this.listeners.delete(l); };
  getState = (): PartyState => this.state;
  private set(patch: Partial<PartyState>): void {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((l) => l());
  }

  /** Phones drop the line when they sleep. Try again the moment they wake. */
  private hurry = (): void => {
    if (document.hidden || this.state.status === 'stopped' || (this.socket && this.socket.readyState <= WebSocket.OPEN)) return;
    this.tries = 0;
    this.connect();
  };

  private connect(): void {
    clearTimeout(this.retry);
    const url = new URL(SOCKET_PATH, location.href);
    url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
    const socket = new WebSocket(url);
    this.socket = socket;
    socket.onopen = () => {
      this.everOpen = true;
      this.tries = 0;
      const saved = load(this.slot);
      if (this.hello.as === 'host') this.say({ t: 'host', token: saved?.token });
      else {
        const { code, name } = this.hello;
        this.say({ t: 'join', code, name, token: saved?.code === cleanCode(code) ? saved.token : undefined });
      }
    };
    socket.onmessage = (event) => { if (this.socket === socket) this.hear(JSON.parse(event.data as string) as ServerMessage); };
    socket.onclose = () => {
      if (this.socket !== socket) return;
      this.socket = null;
      if (this.state.status === 'stopped') return;
      this.set({ status: 'offline', unreachable: !this.everOpen && this.tries >= 1 });
      this.retry = setTimeout(() => this.connect(), Math.min(400 * 2 ** this.tries++, 5000));
    };
  }

  private hear(message: ServerMessage): void {
    switch (message.t) {
      case 'welcome':
        this.token = message.token;
        this.set({ status: 'online', addresses: message.addresses, error: null, unreachable: false });
        break;
      case 'room':
        this.remember(message.room, message.you);
        this.set({ room: message.room, you: message.you, error: null });
        break;
      case 'error':
        // Except for a taken seat, the server has turned this screen away.
        if (message.reason !== 'seat-taken') {
          if (message.reason === 'no-room') save(this.slot, null);
          this.set({ error: message.reason, status: 'stopped' });
          this.close();
        } else this.set({ error: message.reason });
        break;
      default: this.onBoard(message);
    }
  }
  private token = '';

  private remember(room: RoomInfo, you: Seat | null): void {
    const name = you === null ? '' : room.seats[room.seats.findIndex((s) => s.seat === you)]?.name ?? '';
    save(this.slot, { token: this.token, code: room.code, name: name || (this.hello.as === 'player' ? this.hello.name : '') });
  }

  say(message: ClientMessage): boolean {
    if (this.socket?.readyState !== WebSocket.OPEN) return false;
    this.socket.send(JSON.stringify(message));
    return true;
  }

  /** Give up the seat and forget the room. */
  leave(): void {
    this.say({ t: 'leave' });
    save(this.slot, null);
    this.stop();
  }

  /** Hang up without giving anything up. */
  stop(): void {
    this.set({ status: 'stopped' });
    this.close();
    document.removeEventListener('visibilitychange', this.hurry);
    window.removeEventListener('online', this.hurry);
  }

  private close(): void {
    clearTimeout(this.retry);
    const { socket } = this;
    this.socket = null;
    socket?.close();
  }
}
