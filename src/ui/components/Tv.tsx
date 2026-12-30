import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { encode } from 'uqr';
import { audio } from '../../audio/manager';
import type { PlayerId } from '../../engine';
import type { PartyClient } from '../../party/client';
import { TEAM_NAMES, type RoomInfo, type SeatInfo } from '../../party/protocol';
import { clock } from '../fx/clock';
import { teamLabel, type PartyStage } from '../partyStage';
import type { Snapshot } from '../stage';
import { Field } from './Board';
import { CardBack } from './CardFace';
import { cx, Glyph, Lino } from './Lino';
import { Tutorial } from '../tutorial/Tutorial';
import { CREDIT, Log, Poster, SoundControls, StageCardView } from './Panels';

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
      <b>{kind === 'empty' ? 'Empty seat' : name}</b>
      {kind === 'player' && !online && <em>reconnecting…</em>}
      {lobby && kind !== 'player' && (
        <button className="btn small" onClick={() => client.say({ t: 'bot', seat, on: kind === 'empty' })}>{kind === 'empty' ? 'Add bot' : 'Remove bot'}</button>
      )}
    </li>
  );
}

function LobbyScreen({ room, client, addresses }: { room: RoomInfo; client: PartyClient; addresses: string[] }) {
  const join = useJoinAddress(addresses, room.code);
  const [learning, setLearning] = useState(false);
  const missing = room.seats.filter((s) => s.kind === 'empty').length;
  return (
    <main className="tv tv-lobby">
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
        <p className="standing">{room.standing.length > 0 ? `Choosing a seat: ${room.standing.join(', ')}` : '\u00a0'}</p>
        <button className="btn primary go" disabled={missing > 0} onClick={() => client.say({ t: 'start' })}>
          {missing > 0 ? `Waiting for ${missing} more` : 'Start the match'}
        </button>
      </section>
      <p className="credit">{CREDIT}</p>
    </main>
  );
}

/** One garden's strip: health, whose turn, and how many cards each player holds. Never which. */
function TeamBar({ team, room, snap, client }: { team: PlayerId; room: RoomInfo; snap: Snapshot; client: PartyClient }) {
  const { view } = snap;
  const side = view.sides[team];
  const active = view.active === team && view.turn > 0 && view.winner === null;
  return (
    <div className={cx('bar', active && 'is-active')} data-bar={team}>
      <span className="who">{room.mode === '2v2' ? TEAM_NAMES[team] : ''}</span>
      <span className="health" data-health={team} aria-label={`${side.health} health`}><Glyph id="ui-health" />{Math.max(0, side.health)}</span>
      {room.seats.filter((s) => s.seat % 2 === team).map((s) => {
        const count = view.seats?.[s.seat] ?? { hand: 0, deck: 0 };
        const shown = side.seat === s.seat;
        return (
          <span key={s.seat} className={cx('player', active && view.seat === s.seat && 'is-up', !s.online && 'is-away')}>
            <b className="player-name">{s.name}</b>
            <span className="minis" data-hand={shown ? team : undefined}>
              {shown ? side.hand.map((c) => <i className="mini" key={c.key} data-card={c.key}><span data-flight><CardBack seed={c.key} /></span></i>)
                : Array.from({ length: count.hand }, (_, i) => <i className="mini" key={i}><CardBack seed={i + 3} /></i>)}
            </span>
            <span className="count">{count.hand}</span>
            <span className="deck" data-deck={shown ? team : undefined}><CardBack seed={90 + s.seat} /></span>
            <span className="count">{count.deck}</span>
            {!s.online && <button className="btn small" onClick={() => client.say({ t: 'bot', seat: s.seat, on: true })}>Away: let the bot play</button>}
          </span>
        );
      })}
      <span className="spacer" />
      {active && (
        <span className="stat">
          <span className="pips" data-pips={team} aria-label={`${side.actions} actions left`}>
            {Array.from({ length: Math.max(side.actionsMax, side.actions) }, (_, i) => <i key={i} className={cx('pip', i >= side.actions && 'is-out')}><Glyph id="ui-flame" /></i>)}
          </span>
          <span className="pips" data-walks={team} aria-label={`${side.walks} walks left`}>
            {Array.from({ length: Math.max(side.walks, 1) }, (_, i) => <i key={i} className={cx('pip walk', i >= side.walks && 'is-out')}><Glyph id="ui-walk" /></i>)}
          </span>
        </span>
      )}
    </div>
  );
}

function MatchScreen({ room, snap, stage, client, addresses }: { room: RoomInfo; snap: Snapshot; stage: PartyStage; client: PartyClient; addresses: string[] }) {
  const join = useJoinAddress(addresses, room.code);
  const speed = useSyncExternalStore(clock.subscribe, () => clock.speed);
  const { winner, turn } = snap.view;
  return (
    <main className="tv tv-match">
      <div className="tv-main">
        <TeamBar team={1} room={room} snap={snap} client={client} />
        <Field snap={snap} stage={stage} passive><StageCardView snap={snap} /></Field>
        <TeamBar team={0} room={room} snap={snap} client={client} />
      </div>
      <aside>
        <Lino seed={720} radius={14} className="panel now" ink="panel-ink"><p>Now playing</p><h2 data-now>{turn === 0 ? 'Dealing…' : snap.party?.names[snap.view.seat ?? 0]}</h2></Lino>
        <Log snap={snap} />
        <div className="rejoin">{join.url && <Qr text={join.url} />}<span><span className="code-label">Room</span><span className="code">{room.code}</span></span></div>
        <SoundControls />
        <div className="tv-tools">
          <button className="btn small" aria-label={`Animation speed ${speed}x. Tap to change`} onClick={() => clock.setSpeed(speed === 1 ? 2 : 1)}>{speed}× speed</button>
          <button className="btn small" onClick={() => { if (room.phase === 'over' || confirm('End this match and go back to the lobby?')) client.say({ t: 'lobby' }); }}>Lobby</button>
        </div>
      </aside>
      {winner !== null && !snap.busy && (
        <Poster seed={601}>
          <h1>{winner === 'draw' ? 'A draw' : `${teamLabel(room, winner)} ${room.mode === '2v2' ? 'win' : 'wins'}!`}</h1>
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
      {!audio.ready && !audio.prefs.muted && <p className="toast sound-hint">Click anywhere to turn the sound on</p>}
    </>
  );
}
