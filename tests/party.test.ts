import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { attachParty } from '../server/attach';
import { gardenerBot, randomBot, type Bot } from '../src/bot/bots';
import { applyAction, CARDS, createGame, RULES, type Action } from '../src/engine';
import { Lobby } from '../src/party/lobby';
import { cleanCode } from '../src/party/lobby-code';
import type { ClientMessage, RoomInfo, ServerMessage } from '../src/party/protocol';
import { cuesFor, openingFor, stepCues, viewFor, type Viewer } from '../src/party/redact';
import { cleanAction, cleanName, type Link, type RoomTools } from '../src/party/room';
import { activeSeat, applyToTable, createTable, packOf, seatsIn, slotSeat, TEAM_RULES, teamOf, type Mode, type Seat, type Table } from '../src/party/table';
import { applyCue } from '../src/ui/fx/cues';
import { comparable, type BoardView } from '../src/ui/fx/view';

const viewersOf = (mode: Mode): Viewer[] => ['tv', ...seatsIn(mode)];

/** Plays a match and hands every step to `watch`. */
function playTable(mode: Mode, seed: number, bot: Bot, watch: (before: Table | null, action: Action | null, step: ReturnType<typeof createTable>) => void): Table {
  let step = createTable(mode, seed, (seed % 2) as 0 | 1);
  watch(null, null, step);
  while (step.table.game.winner === null) {
    const before = step.table;
    const action = bot(before.game);
    step = applyToTable(before, action);
    watch(before, action, step);
  }
  return step.table;
}

describe('2v2 seating', () => {
  it('leaves 1v1 exactly as the engine plays it', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const first = (seed % 2) as 0 | 1;
      let { state } = createGame({ seed, first });
      let { table } = createTable('1v1', seed, first);
      while (state.winner === null) {
        expect(table.game).toEqual(state);
        const action = gardenerBot(state);
        state = applyAction(state, action).state;
        table = applyToTable(table, action).table;
      }
      expect(table.game).toEqual(state);
    }
  });
  it('alternates teams and gives each teammate every other turn', () => {
    let { table } = createTable('2v2', 5, 1);
    const seen: Seat[] = [];
    for (let i = 0; i < 8; i++) {
      seen.push(activeSeat(table));
      expect(teamOf(activeSeat(table))).toBe(table.game.active);
      table = applyToTable(table, { type: 'endTurn' }).table;
    }
    expect(seen).toEqual([1, 0, 3, 2, 1, 0, 3, 2]);
  });
  it('deals 5 cards each, one extra to the second player, and shares health', () => {
    const { table } = createTable('2v2', 9, 0);
    expect(seatsIn('2v2').map((s) => packOf(table, s).hand.length)).toEqual([6, 6, 5, 5]); // seat 0 has drawn for its turn
    expect(table.game.players.map((p) => p.health)).toEqual([TEAM_RULES.maxHealth, TEAM_RULES.maxHealth]);
    expect(table.game.players[0].actions).toBe(RULES.firstTurnActions);
  });
  it('lets a teammate use a creature planted last team turn', () => {
    let { table } = createTable('2v2', 1, 0);
    table.game.players[0].lanes[0]!.creature = { uid: 99, cardId: 'pane-fox', damage: 0, boost: 0, drowsy: true, sparked: false };
    expect(() => applyToTable(table, { type: 'spark', lane: 0 })).toThrow();
    table = applyToTable(applyToTable(table, { type: 'endTurn' }).table, { type: 'endTurn' }).table;
    expect(activeSeat(table)).toBe(2);
    const { health } = table.game.players[1];
    expect(applyToTable(table, { type: 'spark', lane: 0 }).table.game.players[1].health).toBe(health - 2);
  });
  it('keeps every card with its owner through whole matches', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const end = playTable('2v2', seed, randomBot(seed), (_, __, { table }) => {
        for (const team of [0, 1] as const) expect(teamOf(slotSeat(table, team))).toBe(team);
        expect(Object.keys(table.resting)).toHaveLength(2);
      });
      for (const team of [0, 1] as const) {
        const cards = seatsIn('2v2').filter((s) => teamOf(s) === team).map((s) => packOf(end, s));
        const held = cards.reduce((n, p) => n + p.deck.length + p.hand.length, 0);
        const board = end.game.players[team].lanes.reduce((n, l) => n + (l.creature ? 1 : 0) + (l.building ? 1 : 0), 0);
        expect(held + board + end.game.players[team].discard.length).toBe(128);
      }
    }
  });
});

describe('what each screen is sent', () => {
  for (const mode of ['1v1', '2v2'] as const) {
    it(`${mode}: playing the cues always lands on the server's board, on every screen`, () => {
      for (let seed = 1; seed <= 25; seed++) {
        const screens = new Map<Viewer, BoardView>();
        playTable(mode, seed, seed % 2 ? gardenerBot : randomBot(seed), (before, action, { table, events }) => {
          if (table.game.turn >= RULES.maxTurns) return;
          const cues = stepCues(before, action, table, events);
          for (const viewer of viewersOf(mode)) {
            let view = before ? screens.get(viewer)! : openingFor(table, viewer);
            for (const cue of cuesFor(cues, viewer)) view = applyCue(view, cue);
            expect(comparable(view), `seed ${seed}, ${viewer}, ${JSON.stringify(action)}`).toEqual(comparable(viewFor(table, viewer)));
            screens.set(viewer, view);
          }
        });
      }
    });
  }

  /** Swaps the cards a viewer must not know for others. If anything sent changes, something leaked. */
  function scramble(table: Table, viewer: Viewer): Table {
    const copy = structuredClone(table);
    for (const seat of seatsIn(table.mode)) {
      const pack = packOf(copy, seat);
      const swap = (id: string) => CARDS[(CARDS.findIndex((c) => c.id === id) + 7) % CARDS.length]!.id;
      if (seat !== viewer) pack.hand = pack.hand.map(swap);
      pack.deck = pack.deck.map(swap);
      if (!copy.resting[seat]) Object.assign(copy.game.players[teamOf(seat)], { hand: pack.hand, deck: pack.deck });
    }
    return copy;
  }
  for (const mode of ['1v1', '2v2'] as const) {
    it(`${mode}: nothing sent depends on a card the viewer should not know`, () => {
      for (let seed = 1; seed <= 15; seed++) {
        playTable(mode, seed, gardenerBot, (before, action, { table, events }) => {
          for (const viewer of viewersOf(mode)) {
            expect(viewFor(scramble(table, viewer), viewer)).toEqual(viewFor(table, viewer));
            for (const [i, cue] of cuesFor(stepCues(before, action, table, events), viewer).entries()) {
              if (cue.type === 'CARD_DRAWN' || cue.type === 'CARD_BURNED') {
                expect(cue.cardId !== '', `cue ${i} for ${viewer}`).toBe(cue.seat === viewer);
              }
            }
          }
        });
      }
    });
  }
  it('shows a player their own hand and nobody else\'s, and the TV none', () => {
    const { table } = createTable('2v2', 3, 0);
    for (const viewer of viewersOf('2v2')) {
      const { sides } = viewFor(table, viewer);
      const own = viewer === 'tv' ? [] : packOf(table, viewer).hand;
      expect(sides.flatMap((s) => s.hand.map((c) => c.id)).filter(Boolean)).toEqual(own);
    }
  });
});

// ---------------------------------------------------------------- rooms

class Screen implements Link {
  inbox: ServerMessage[] = [];
  closed = false;
  send(m: ServerMessage) { this.inbox.push(structuredClone(m)); }
  close() { this.closed = true; }
  last<T extends ServerMessage['t']>(t: T) { return this.inbox.filter((m): m is Extract<ServerMessage, { t: T }> => m.t === t).at(-1); }
  get room(): RoomInfo { return this.last('room')!.room; }
  get token(): string { return this.last('welcome')!.token; }
}

function party() {
  let n = 0;
  let clock = 0;
  const waiting = new Set<() => void>();
  const tools: RoomTools = {
    token: () => `token-${++n}`, seed: () => 11, now: () => clock, addresses: () => ['http://192.168.1.5:4321'],
    later: (_, run) => { waiting.add(run); return () => waiting.delete(run); },
  };
  const lobby = new Lobby(tools);
  const say = (s: Screen, m: ClientMessage) => lobby.receive(s, JSON.stringify(m));
  const open = () => { const s = new Screen(); lobby.open(s); return s; };
  const host = open();
  say(host, { t: 'host' });
  const join = (name: string, seat?: Seat, token?: string) => {
    const s = open();
    say(s, { t: 'join', code: host.room.code, name, token });
    if (seat !== undefined) say(s, { t: 'sit', seat });
    return s;
  };
  const tick = () => { const runs = [...waiting]; waiting.clear(); runs.forEach((r) => r()); return runs.length; };
  return { lobby, say, open, host, join, tick, pass: (ms: number) => { clock += ms; } };
}

describe('rooms', () => {
  it('uses short codes with no vowels or look-alikes', () => {
    for (let i = 0; i < 50; i++) expect(party().host.room.code).toMatch(/^[BCDFGHJKMNPQRTVWXY346789]{4}$/);
    expect(cleanCode(' k4-m9 ')).toBe('K4M9');
  });
  it('turns away wrong codes, empty names and taken seats', () => {
    const { open, say, join, host } = party();
    const lost = open();
    say(lost, { t: 'join', code: 'ZZZZ', name: 'Sam' });
    expect(lost.last('error')?.reason).toBe('no-room');
    expect(join('   ').last('error')?.reason).toBe('bad-name');
    join('Sam', 0);
    expect(join('Noor', 0).last('error')?.reason).toBe('seat-taken');
    expect(host.room.seats[0]!.name).toBe('Sam');
  });
  it('cleans names and tells two Sams apart', () => {
    const { join, host } = party();
    join('  Sam\n\u0000 ', 0);
    join('sam', 1);
    expect(host.room.seats.map((s) => s.name)).toEqual(['Sam', 'sam 2']);
    expect(cleanName('x'.repeat(99))).toHaveLength(14);
  });
  it('starts only when every seat is filled, and only for the host', () => {
    const { join, host, say } = party();
    const sam = join('Sam', 0);
    say(host, { t: 'start' });
    expect(host.room.phase).toBe('lobby');
    say(host, { t: 'bot', seat: 1, on: true });
    say(sam, { t: 'start' });
    expect(host.room.phase).toBe('lobby');
    say(host, { t: 'start' });
    expect(host.room.phase).toBe('playing');
  });
  it('plays whole matches, 1v1 and 2v2, refusing moves out of turn', () => {
    for (const mode of ['1v1', '2v2'] as const) {
      const { join, host, say, lobby } = party();
      say(host, { t: 'mode', mode });
      const players = seatsIn(mode).map((seat) => join(`P${seat}`, seat));
      say(host, { t: 'start' });
      const room = [...lobby.rooms.values()][0]!;
      for (let guard = 0; room.info().phase === 'playing'; guard++) {
        expect(guard).toBeLessThan(2000);
        const { table, seq } = room.peek();
        const seat = activeSeat(table!);
        const wrong = players[(seat + 1) % players.length]!;
        say(wrong, { t: 'act', action: { type: 'endTurn' }, seq });
        expect(room.peek().seq).toBe(seq);
        expect(wrong.last('sync')!.seq).toBe(seq);
        say(players[seat]!, { t: 'act', action: gardenerBot(table!.game), seq });
        expect(room.peek().seq).toBe(seq + 1);
      }
      expect(host.last('step')!.view.winner).not.toBeNull();
      say(host, { t: 'start' });
      expect(host.room.phase).toBe('playing');
    }
  });
  it('refuses a move made on an old board, so a double tap plays once', () => {
    const { join, host, say, lobby } = party();
    const players = [join('A', 0), join('B', 1)];
    say(host, { t: 'start' });
    const room = [...lobby.rooms.values()][0]!;
    const { table, seq } = room.peek();
    const me = players[activeSeat(table!)]!;
    say(me, { t: 'act', action: { type: 'rummage' }, seq });
    say(me, { t: 'act', action: { type: 'endTurn' }, seq });
    expect(room.peek().seq).toBe(seq + 1);
  });
  it('gives a refreshed phone its seat and hand back, and nobody else', () => {
    const { join, host, say, lobby } = party();
    const sam = join('Sam', 0);
    join('Noor', 1);
    say(host, { t: 'start' });
    const hand = sam.last('step')!.view.sides[0].hand.map((c) => c.id);
    lobby.shut(sam);
    expect(host.room.seats[0]).toMatchObject({ name: 'Sam', online: false });
    const thief = join('Sam', 0, 'token-guess');
    expect(thief.last('error')?.reason).toBe('seat-taken');
    expect(JSON.stringify(thief.inbox)).not.toContain(sam.token);
    expect(thief.last('sync')!.view.sides.flatMap((s) => s.hand.map((c) => c.id)).filter(Boolean)).toEqual([]);
    const back = join('', undefined, sam.token);
    expect(back.last('room')!.you).toBe(0);
    expect(back.last('sync')!.view.sides[0].hand.map((c) => c.id)).toEqual(hand);
    expect(host.room.seats[0]).toMatchObject({ name: 'Sam', online: true });
  });
  it('lets the bot cover for someone who has gone, until they return', () => {
    const { join, host, say, lobby, tick } = party();
    const players = [join('A', 0), join('B', 1)];
    say(host, { t: 'start' });
    const room = [...lobby.rooms.values()][0]!;
    const seat = activeSeat(room.peek().table!) as 0 | 1;
    say(host, { t: 'bot', seat, on: true });
    expect(host.room.seats[seat]!.kind).toBe('player'); // still connected, so no
    lobby.shut(players[seat]!);
    say(host, { t: 'bot', seat, on: true });
    const { seq } = room.peek();
    expect(tick()).toBe(1);
    expect(room.peek().seq).toBe(seq + 1);
    join('', undefined, players[seat]!.token);
    expect(host.room.seats[seat]!.kind).toBe('player');
  });
  it('gives a refreshed TV its room back', () => {
    const { host, open, say, lobby } = party();
    lobby.shut(host);
    const again = open();
    say(again, { t: 'host', token: host.token });
    expect(again.room.code).toBe(host.room.code);
  });
  it('forgets empty rooms after half an hour', () => {
    const { host, lobby, pass } = party();
    pass(60 * 60_000);
    lobby.sweep();
    expect(lobby.rooms.size).toBe(1);
    lobby.shut(host);
    lobby.sweep();
    expect(lobby.rooms.size).toBe(0);
  });
  it('ignores nonsense', () => {
    const { host, lobby } = party();
    for (const raw of ['', '{', 'null', '7', '{"t":"nope"}', '{"t":"mode","mode":"9v9"}', '{"t":"bot","seat":99,"on":true}']) lobby.receive(host, raw);
    expect(host.room.mode).toBe('1v1');
    for (const bad of [null, 'x', { type: 'play' }, { type: 'play', hand: -1 }, { type: 'walk', from: 0.5, to: 1 }, { type: 'spark', lane: '0' }]) expect(cleanAction(bad)).toBeNull();
    expect(cleanAction({ type: 'play', hand: 1, lane: 2, extra: 'x' })).toEqual({ type: 'play', hand: 1, lane: 2 });
  });
});

describe('the real server', () => {
  let server: Server;
  let url: string;
  beforeAll(async () => {
    server = createServer();
    attachParty(server);
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
    url = `ws://127.0.0.1:${(server.address() as AddressInfo).port}/party-socket`;
  });
  afterAll(() => { server.close(); server.closeAllConnections(); });

  const until = (ws: WebSocket, t: string) => new Promise<ServerMessage>((done) => {
    const hear = (data: WebSocket.RawData) => {
      const m = JSON.parse(data.toString()) as ServerMessage;
      if (m.t === t) { ws.off('message', hear); done(m); }
    };
    ws.on('message', hear);
  });
  it('hosts and joins over a WebSocket', async () => {
    const tv = new WebSocket(url);
    tv.on('open', () => tv.send(JSON.stringify({ t: 'host' })));
    const { room } = await until(tv, 'room') as Extract<ServerMessage, { t: 'room' }>;
    const phone = new WebSocket(url);
    phone.on('open', () => phone.send(JSON.stringify({ t: 'join', code: room.code.toLowerCase(), name: 'Sam' })));
    const seen = await until(tv, 'room') as Extract<ServerMessage, { t: 'room' }>;
    expect(seen.room.standing).toEqual(['Sam']);
    tv.close();
    phone.close();
  });
  it('refuses pages from other websites', async () => {
    const ws = new WebSocket(url, { origin: 'https://example.com' });
    const error = await new Promise<Error>((done) => ws.on('error', done));
    expect(error.message).toContain('403');
  });
});
