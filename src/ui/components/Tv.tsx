import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react';
import { encode } from 'uqr';
import { audio } from '../../audio/manager';
import type { PlayerId } from '../../engine';
import type { PartyClient } from '../../party/client';
import { TEAM_NAMES, type RoomInfo, type SeatInfo } from '../../party/protocol';
import { clock } from '../fx/clock';
import { horizonPrint } from '../table/prints';
import { teamLabel, type PartyStage } from '../partyStage';
import type { Snapshot } from '../stage';
import { Field } from './Board';
import { CardBack } from './CardFace';
import { cx, Glyph, Lino } from './Lino';
import { Tutorial } from '../tutorial/Tutorial';
import { CREDIT, LogLines, Poster, SoundControls, StageCardView, Switch } from './Panels';
import { Portrait } from './Portrait';

function Qr({ text }: { text: string }) {
  const { path, size } = useMemo(() => {
    const qr = encode(text, { ecc: 'M', border: 3 });
    return { size: qr.size, path: qr.data.map((row, y) => row.map((on, x) => (on ? `M${x} ${y}h1v1h-1z` : '')).join('')).join('') };
  }, [text]);
  return (
    <svg className="qr" viewBox={`0 0 ${size} ${size}`} shapeRendering="crispEdges" role="img" aria-label={`QR code for ${text}`}>
      <rect width={size} height={size} fill="#fffaf0" /><path d={path} fill="#10201f" />
    </svg>
  );
}

/** Where phones should go. A laptop can have several network addresses, so the host can step through them. */
function useJoinAddress(addresses: string[], code: string) {
  const [pick, setPick] = useState(0);
  const local = /^(localhost|127\.|\[::1\])/.test(location.hostname);
  const list = local ? addresses : [location.origin];
  const base = list[pick % Math.max(1, list.length)];
  return { base, url: base ? `${base}/?join=${code}` : null, next: list.length > 1 ? () => setPick(pick + 1) : null };
}

function SeatRow({ info, client, lobby }: { info: SeatInfo; client: PartyClient; lobby: boolean }) {
  const { seat, kind, name, online } = info;
  return (
    <li className={cx('seat', `is-${kind}`, !online && kind === 'player' && 'is-away')}>
      <Portrait seat={seat} />
      <b>{kind === 'empty' ? 'Empty' : name}</b>
      {kind === 'player' && !online && <em>reconnecting…</em>}
      {lobby && kind !== 'player' && (
        <button className="btn small" aria-label={kind === 'empty' ? 'Add bot' : `Remove ${name}`} onClick={() => client.say({ t: 'bot', seat, on: kind === 'empty' })}>{kind === 'empty' ? 'Add bot' : 'Remove'}</button>
      )}
    </li>
  );
}

/** Browsers keep a page silent until someone clicks it. */
function SoundHint() {
  useSyncExternalStore(audio.subscribe, audio.snapshot);
  return !audio.ready && !audio.prefs.muted ? <p className="toast sound-hint">Click anywhere to turn the sound on</p> : null;
}

function LobbyScreen({ room, client, addresses }: { room: RoomInfo; client: PartyClient; addresses: string[] }) {
  const join = useJoinAddress(addresses, room.code);
  const [learning, setLearning] = useState(false);
  const missing = room.seats.filter((s) => s.kind === 'empty').length;
  return (
    <main className="tv tv-lobby">
      <div className="lobby-scene" aria-hidden="true" style={{ backgroundImage: horizonPrint() }} />
      <header><h1>Spell Walk</h1><button className="btn learn" onClick={() => setLearning(true)}>How to play</button><SoundControls /></header>
      {learning && <Tutorial onClose={() => setLearning(false)} />}
      <section className="join-card">
        <Lino seed={701} radius={18} cuts={7} className="poster" ink="poster-ink">
          <p className="center">Join on your phone, on the same Wi-Fi</p>
          <div className="join-row">
            {join.url && <Qr text={join.url} />}
            <div>
              <span className="code-label">Room code</span>
              <span className="code" data-code>{room.code}</span>
              {join.base ? <span className="address">{join.base.replace(/^http:\/\//, '')}</span> : <span className="address">No Wi-Fi address found</span>}
              {join.next && <button className="link" onClick={join.next}>Phones can't connect? Try another address</button>}
            </div>
          </div>
        </Lino>
      </section>
      <section className="tables">
        <div className="modes" role="group" aria-label="Mode">
          {(['1v1', '2v2'] as const).map((mode) => (
            <button key={mode} className={cx('btn', room.mode === mode && 'primary')} aria-pressed={room.mode === mode} onClick={() => client.say({ t: 'mode', mode })}>
              {mode}<span className="mode-note">{mode === '1v1' ? 'Classic duel' : 'Shared garden'}</span>
            </button>
          ))}
        </div>
        <div className="teams">
          {([0, 1] as const).map((team) => (
            <Lino key={team} seed={710 + team} radius={14} className={cx('panel team', `team-${team}`)} ink="panel-ink">
              <h2>{TEAM_NAMES[team]}</h2>
              <ul>{room.seats.filter((s) => s.seat % 2 === team).map((s) => <SeatRow key={s.seat} info={s} client={client} lobby />)}</ul>
            </Lino>
          ))}
        </div>
        {room.standing.length > 0 && <p className="standing">{`Choosing a seat: ${room.standing.join(', ')}`}</p>}
        <button className="btn primary go" disabled={missing > 0} onClick={() => client.say({ t: 'start' })}>
          {missing > 0 ? `Waiting for ${missing} more` : 'Start the match'}
        </button>
      </section>
      <footer><p className="credit">{CREDIT}</p><SoundHint /></footer>
    </main>
  );
}

/** A garden's name board: whose it is and how healthy they are. */
function Sign({ team, snap, room }: { team: PlayerId; snap: Snapshot; room: RoomInfo }) {
  const { view } = snap;
  const { health } = view.sides[team];
  const active = view.active === team && view.turn > 0 && view.winner === null;
  return (
    <div className={cx('sign', `team-${team}`, team === 0 ? 'mine' : 'rival', active && 'is-active')} data-bar={team}>
      <span className="sign-name">{teamLabel(room, team)}</span>
      <span className="health" data-health={team} aria-label={`${health} health`}><Glyph id="ui-health" />{Math.max(0, health)}</span>
    </div>
  );
}

/** One gardener at the table: portrait, name, whether it is their turn, and how many cards they hold. Never which. */
function Medallion({ info, snap, client }: { info: SeatInfo; snap: Snapshot; client: PartyClient }) {
  const { view } = snap;
  const team = (info.seat % 2) as PlayerId;
  const side = view.sides[team];
  const playing = view.active === team && view.seat === info.seat && view.turn > 0 && view.winner === null;
  const count = view.seats?.[info.seat] ?? { hand: 0, deck: 0 };
  // Cards fly to and from whoever holds this side's hand now.
  const shown = side.seat === info.seat;
  return (
    <section className={cx('medallion', `team-${team}`, playing && 'is-up', !info.online && 'is-away')} aria-label={`${info.name}, ${TEAM_NAMES[team]}${playing ? ', now playing' : ''}`}>
      <div className="roundel">
        <Portrait seat={info.seat} />
        {playing && (
          <span className="lamps">
            <span className="pips" data-pips={team} aria-label={`${side.actions} actions left`}>
              {Array.from({ length: Math.max(side.actionsMax, side.actions) }, (_, i) => <i key={i} className={cx('pip', i >= side.actions && 'is-out')}><Glyph id="ui-flame" /></i>)}
            </span>
            <span className="pips" data-walks={team} aria-label={`${side.walks} walks left`}>
              {Array.from({ length: Math.max(side.walks, 1) }, (_, i) => <i key={i} className={cx('pip walk', i >= side.walks && 'is-out')}><Glyph id="ui-walk" /></i>)}
            </span>
          </span>
        )}
      </div>
      <b className="nameplate" data-now={playing || undefined} style={{ '--letters': info.name.length } as CSSProperties}>{info.name}</b>
      {info.online ? (
        <span className="holding">
          <span className="minis" data-hand={shown ? team : undefined}>
            {shown ? side.hand.map((c) => <i className="mini" key={c.key} data-card={c.key}><span data-flight><CardBack seed={c.key} /></span></i>)
              : Array.from({ length: count.hand }, (_, i) => <i className="mini" key={i}><CardBack seed={i + 3} /></i>)}
          </span>
          <span className="count" aria-label={`${count.hand} cards in hand`}>{count.hand}</span>
          <span className="deck" data-deck={shown ? team : undefined}><CardBack seed={90 + info.seat} /></span>
          <span className="count" aria-label={`${count.deck} cards in deck`}>{count.deck}</span>
        </span>
      ) : <button className="btn small" onClick={() => client.say({ t: 'bot', seat: info.seat, on: true })}>Away: let the bot play</button>}
    </section>
  );
}

/** The last thing that happened, in a line or two. Tap it for the whole story. */
function Ticker({ log, onOpen }: { log: string[]; onOpen: () => void }) {
  const [before, latest] = [log.at(-2), log.at(-1)];
  const words = (line: string) => line.replace(/—/g, '').trim();
  return (
    <button className="tick" onClick={onOpen} aria-label="Open the almanac: everything that has happened">
      <Glyph id="ui-almanac" />
      <span className="tick-lines" role="log">
        {before && <span className="tick-line">{words(before)}</span>}
        <motion.span key={log.length} className={cx('tick-line is-new', latest?.startsWith('—') && 'turn')} initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.16 }}>
          {latest ? words(latest) : 'Dealing the cards…'}
        </motion.span>
      </span>
    </button>
  );
}

function Almanac({ log, onClose }: { log: string[]; onClose: () => void }) {
  const lines = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const el = lines.current!;
    el.scrollTop = el.scrollHeight;
  }, [log]);
  useEffect(() => {
    button.current?.focus();
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onClose]);
  return (
    <motion.aside className="almanac" aria-label="Almanac" initial={{ x: '104%' }} animate={{ x: 0 }} exit={{ x: '104%' }} transition={{ duration: 0.24, ease: [0.2, 0.8, 0.2, 1] }}>
      <header><Glyph id="ui-almanac" /><h2>Almanac</h2><button className="btn small" ref={button} onClick={onClose}>Close</button></header>
      <div className="almanac-lines" ref={lines} tabIndex={0}>{log.length > 0 ? <LogLines log={log} /> : <p>Nothing has happened yet.</p>}</div>
    </motion.aside>
  );
}

function MatchScreen({ room, snap, stage, client, addresses }: { room: RoomInfo; snap: Snapshot; stage: PartyStage; client: PartyClient; addresses: string[] }) {
  const join = useJoinAddress(addresses, room.code);
  const speed = useSyncExternalStore(clock.subscribe, () => clock.speed);
  const [reading, setReading] = useState(false);
  const [closeAlmanac] = useState(() => () => setReading(false));
  const { winner, turn } = snap.view;
  const at = (seat: number) => {
    const info = room.seats.find((s) => s.seat === seat);
    return info ? <Medallion info={info} snap={snap} client={client} /> : <span />;
  };
  // Far garden at the top, near garden at the bottom. A duel faces off corner to corner.
  const duel = room.mode === '1v1';
  return (
    <main className={cx('tv tv-match', duel && 'is-duel')}>
      <div className="rail left">
        {at(1)}
        {duel ? <span /> : at(0)}
        <div className="dock">
          {join.url && <Qr text={join.url} />}
          <span className="code" aria-label={`Room code ${room.code}`}>{room.code}</span>
        </div>
      </div>
      <div className="tv-main">
        <Field snap={snap} stage={stage} passive tilt="tv">
          <Sign team={1} room={room} snap={snap} />
          <Sign team={0} room={room} snap={snap} />
          <StageCardView snap={snap} />
        </Field>
        <Ticker log={snap.log} onOpen={() => setReading(true)} />
      </div>
      <div className="rail right">
        {duel ? <span /> : at(3)}
        {duel ? at(0) : at(2)}
        <div className="switchboard">
          <SoundControls />
          <div className="tv-tools">
            <Switch icon="ui-speed" label={`${speed}× speed`} on={speed === 2} says={`Animation speed ${speed}x. Tap to change`} onClick={() => clock.setSpeed(speed === 1 ? 2 : 1)} />
            <Switch icon="ui-almanac" label="Almanac" on={reading} onClick={() => setReading(!reading)} />
            <Switch plain icon="ui-lobby" label="Lobby" on={false} onClick={() => { if (room.phase === 'over' || confirm('End this match and go back to the lobby?')) client.say({ t: 'lobby' }); }} />
          </div>
        </div>
      </div>
      <AnimatePresence>{reading && <Almanac key="almanac" log={snap.log} onClose={closeAlmanac} />}</AnimatePresence>
      {winner !== null && !snap.busy && (
        <Poster seed={601}>
          <h1>{winner === 'draw' ? 'A draw' : `${teamLabel(room, winner)} ${room.mode === '2v2' ? 'win' : 'wins'}!`}</h1>
          {winner !== 'draw' && <div className={cx('winners', `team-${winner}`)}>{room.seats.filter((s) => s.seat % 2 === winner).map((s) => <Portrait key={s.seat} seat={s.seat} />)}</div>}
          {winner !== 'draw' && room.mode === '2v2' && <p className="center">{room.seats.filter((s) => s.seat % 2 === winner).map((s) => s.name).join(' and ')}</p>}
          <p className="center">The match took {turn} turns.</p>
          <button className="btn primary" onClick={() => client.say({ t: 'start' })}>Play again</button>
          <div className="choices"><button className="btn" onClick={() => client.say({ t: 'lobby' })}>Change players</button></div>
        </Poster>
      )}
    </main>
  );
}

export function Tv({ client, stage, onExit }: { client: PartyClient; stage: PartyStage; onExit: () => void }) {
  const party = useSyncExternalStore(client.subscribe, client.getState);
  const snap = useSyncExternalStore(stage.subscribe, stage.getSnapshot);
  useSyncExternalStore(audio.subscribe, audio.snapshot);
  const { room, status, unreachable, error, addresses } = party;

  // A chime as people sit down or drop out.
  const here = room?.seats.filter((s) => s.kind === 'player' && s.online).length ?? 0;
  const [before, setBefore] = useState(here);
  useEffect(() => {
    if (here === before) return;
    audio.play(here > before ? 'join' : 'leave');
    setBefore(here);
  }, [here, before]);

  if (status === 'stopped') {
    return <Poster><h1>{error === 'replaced' ? 'Moved to another screen' : 'Party closed'}</h1>
      <p className="center">{error === 'replaced' ? 'This party is now showing in another tab or window.' : 'The server is too busy for another room.'}</p>
      <button className="btn primary" onClick={onExit}>Back to the start</button></Poster>;
  }
  if (!room) {
    return <Poster><h1>{unreachable ? 'No party server' : 'Setting the table…'}</h1>
      {unreachable && <p className="center">Parties need the server running on this computer. Stop this page's server, run <code>npm run party</code>, and open the TV address it prints.</p>}
      <button className="btn" onClick={onExit}>Back to the start</button></Poster>;
  }
  return (
    <>
      {room.phase === 'lobby' || !stage.live ? <LobbyScreen room={room} client={client} addresses={addresses} />
        : <MatchScreen room={room} snap={snap} stage={stage} client={client} addresses={addresses} />}
      {status === 'offline' && <p className="toast">Lost the party server. Trying again…</p>}
      {room.phase !== 'lobby' && stage.live && <SoundHint />}
    </>
  );
}
