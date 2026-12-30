import type { ClientMessage, ErrorReason } from './protocol';
import { cleanCode, CODE_LENGTH } from './lobby-code';
import { Room, type Link, type RoomTools } from './room';

/** No vowels, so a code never spells anything, and nothing that looks like something else (0/O, 1/I/L, 5/S, 2/Z). */
const LETTERS = 'BCDFGHJKMNPQRTVWXY346789';
const MAX_ROOMS = 50;
const IDLE_MS = 30 * 60_000;

/** What one connection has become since it opened. */
type Role = { room: Room; as: 'host' } | { room: Room; as: 'player'; token: string } | null;

/** Every room on this server, and who each connection is. */
export class Lobby {
  readonly rooms = new Map<string, Room>();
  private roles = new Map<Link, Role>();

  constructor(private tools: RoomTools, private random: () => number = Math.random) {}

  open(link: Link): void {
    this.roles.set(link, null);
  }

  shut(link: Link): void {
    const role = this.roles.get(link);
    this.roles.delete(link);
    role?.room.disconnect(link);
  }

  receive(link: Link, raw: string): void {
    let message: ClientMessage;
    try {
      message = JSON.parse(raw) as ClientMessage;
    } catch { return; }
    if (typeof message !== 'object' || message === null) return;
    const role = this.roles.get(link) ?? null;
    if (role) {
      if (role.as === 'host') role.room.fromHost(message);
      else role.room.fromPlayer(role.token, message);
      return;
    }
    if (message.t === 'host') this.host(link, message.token);
    else if (message.t === 'join') this.join(link, message);
  }

  private host(link: Link, token?: string): void {
    let room = token ? [...this.rooms.values()].find((r) => r.hostToken === token) : undefined;
    if (!room) {
      this.sweep();
      if (this.rooms.size >= MAX_ROOMS) return this.fail(link, 'busy');
      room = new Room(this.newCode(), this.tools);
      this.rooms.set(room.code, room);
    }
    this.roles.set(link, { room, as: 'host' });
    room.connectHost(link);
  }

  private join(link: Link, message: Extract<ClientMessage, { t: 'join' }>): void {
    const room = this.rooms.get(cleanCode(message.code));
    if (!room) return this.fail(link, 'no-room');
    const token = room.connectPlayer(link, message.name, typeof message.token === 'string' ? message.token : undefined);
    if (token) this.roles.set(link, { room, as: 'player', token });
  }

  private fail(link: Link, reason: ErrorReason): void {
    link.send({ t: 'error', reason });
  }

  private newCode(): string {
    for (;;) {
      const code = Array.from({ length: CODE_LENGTH }, () => LETTERS[Math.floor(this.random() * LETTERS.length)]).join('');
      if (!this.rooms.has(code)) return code;
    }
  }

  /** Forgets rooms nobody has been in for half an hour. */
  sweep(): void {
    for (const [code, room] of this.rooms) {
      if (room.isEmpty && this.tools.now() - room.touched > IDLE_MS) {
        room.close();
        this.rooms.delete(code);
      }
    }
  }
}
