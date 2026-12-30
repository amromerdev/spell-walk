import { randomBytes, randomInt } from 'node:crypto';
import type { Server } from 'node:http';
import { networkInterfaces } from 'node:os';
import { WebSocketServer, type WebSocket } from 'ws';
import { Lobby } from '../src/party/lobby';
import { SOCKET_PATH } from '../src/party/protocol';
import type { Link } from '../src/party/room';

const HEARTBEAT_MS = 8000;
/** Messages allowed per connection per second. Far above what tapping can do. */
const RATE = 30;

/**
 * Addresses a phone could use, best guess first. Real Wi-Fi and Ethernet come
 * before the virtual networks made by Docker, OrbStack, VPNs and the like.
 */
export function addresses(port: number): string[] {
  if (process.env.PUBLIC_URL) return [process.env.PUBLIC_URL.replace(/\/+$/, '')];
  const found: { url: string; rank: number }[] = [];
  for (const [name, list] of Object.entries(networkInterfaces())) {
    for (const a of list ?? []) {
      if (a.family !== 'IPv4' || a.internal || a.address.startsWith('169.254.')) continue;
      const rank = /^(en|eth|wl|wi-?fi|ethernet)/i.test(name) ? 0 : /^(bridge|docker|br-|veth|utun|tun|tap|vmnet|vEthernet)/i.test(name) ? 2 : 1;
      found.push({ url: `http://${a.address}:${port}`, rank });
    }
  }
  return found.sort((a, b) => a.rank - b.rank).map((f) => f.url);
}

/** Adds party rooms to any Node web server: the party server itself, or Vite while developing. */
export function attachParty(server: Server): void {
  const portNow = () => {
    const a = server.address();
    return typeof a === 'object' && a ? a.port : 80;
  };
  const lobby = new Lobby({
    token: () => randomBytes(18).toString('base64url'),
    seed: () => randomInt(2 ** 31),
    later: (ms, run) => {
      const timer = setTimeout(run, ms);
      return () => clearTimeout(timer);
    },
    now: Date.now,
    addresses: () => addresses(portNow()),
  }, () => randomInt(2 ** 30) / 2 ** 30);

  const wss = new WebSocketServer({ noServer: true, maxPayload: 4096 });
  const alive = new WeakMap<WebSocket, boolean>();

  server.on('upgrade', (request, socket, head) => {
    if (request.url?.split('?')[0] !== SOCKET_PATH) return; // Vite has its own socket for reloading
    // Only pages served from here may connect, so another website cannot poke at a room.
    const { origin, host } = request.headers;
    let same = false;
    try { same = !origin || new URL(origin).host === host; } catch { /* malformed: refuse */ }
    if (!same) {
      socket.end('HTTP/1.1 403 Forbidden\r\n\r\n');
      return;
    }
    wss.handleUpgrade(request, socket, head, (ws) => wss.emit('connection', ws, request));
  });

  wss.on('connection', (ws: WebSocket) => {
    const link: Link = {
      send: (message) => { if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(message)); },
      close: () => ws.close(),
    };
    let budget = RATE;
    const refill = setInterval(() => { budget = RATE; }, 1000);
    alive.set(ws, true);
    lobby.open(link);
    ws.on('pong', () => alive.set(ws, true));
    ws.on('message', (data) => {
      if (--budget < 0) return ws.close();
      try {
        lobby.receive(link, data.toString());
      } catch (error) {
        console.error('A message could not be handled:', error);
      }
    });
    ws.on('error', () => ws.terminate());
    ws.on('close', () => {
      clearInterval(refill);
      lobby.shut(link);
    });
  });

  // A phone that goes to sleep or out of range never says goodbye, so ask.
  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      if (!alive.get(ws)) {
        ws.terminate();
        continue;
      }
      alive.set(ws, false);
      ws.ping();
    }
    lobby.sweep();
  }, HEARTBEAT_MS);
  server.on('close', () => {
    clearInterval(heartbeat);
    for (const ws of wss.clients) ws.terminate();
  });
}
