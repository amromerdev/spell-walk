import type { Action } from '../engine';
import type { Cue } from '../ui/fx/cues';
import type { BoardView } from '../ui/fx/view';
import type { Mode, Seat } from './table';

export const SOCKET_PATH = '/party-socket';
export const NAME_LENGTH = 14;
export const TEAM_NAMES = ['Marigold', 'Foxglove'] as const;

export type SeatKind = 'empty' | 'player' | 'bot';

export interface SeatInfo {
  seat: Seat;
  kind: SeatKind;
  name: string;
  /** Players only: is their phone connected right now? */
  online: boolean;
}

/** What everyone in a room may know about it. */
export interface RoomInfo {
  code: string;
  mode: Mode;
  phase: 'lobby' | 'playing' | 'over';
  seats: SeatInfo[];
  /** Names of people who joined but have not picked a seat. */
  standing: string[];
}

/** Screen to server. */
export type ClientMessage =
  | { t: 'host'; token?: string }
  | { t: 'join'; code: string; name: string; token?: string }
  | { t: 'sit'; seat: Seat }
  | { t: 'stand' }
  /** Host only from here to `lobby`. */
  | { t: 'mode'; mode: Mode }
  | { t: 'bot'; seat: Seat; on: boolean }
  | { t: 'start' }
  | { t: 'lobby' }
  /** `seq` is the last step this phone has seen, so a move made on an old board is refused. */
  | { t: 'act'; action: Action; seq: number }
  | { t: 'leave' };

/** Server to screen. */
export type ServerMessage =
  | { t: 'welcome'; role: 'host' | 'player'; token: string; addresses: string[] }
  | { t: 'room'; room: RoomInfo; you: Seat | null }
  /** Jump straight to this board: a new match, a reconnect, or a refused move. */
  | { t: 'sync'; seq: number; view: BoardView }
  /** Play these cues, after which the board must equal `view`. */
  | { t: 'step'; seq: number; cues: Cue[]; view: BoardView }
  | { t: 'error'; reason: ErrorReason };

export type ErrorReason = 'no-room' | 'room-full' | 'seat-taken' | 'busy' | 'bad-name' | 'replaced' | 'ended';
