import { useEffect, useState, useSyncExternalStore, type FormEvent } from 'react';
import { savedSeat, type PartyClient } from '../../party/client';
import { cleanCode, CODE_LENGTH } from '../../party/lobby-code';
import { NAME_LENGTH, TEAM_NAMES, type ErrorReason } from '../../party/protocol';
import { teamLabel, type PartyStage } from '../partyStage';
import { Field } from './Board';
import { Hand } from './Hand';
import { cx, Lino } from './Lino';
import { Portrait } from './Portrait';
import { Tutorial } from '../tutorial/Tutorial';
import { Bar, Context, Controls, MenuPoster, Poster, StageCardView } from './Panels';

const ERRORS: Record<ErrorReason, string> = {
  'no-room': 'No party has that code. Check the TV and try again.',
  'room-full': 'That party is full.',
  'seat-taken': 'Someone just took that seat.',
  busy: 'The server is too busy for another room.',
  'bad-name': 'Type a name first.',
  replaced: 'You are now playing on another screen.',
  ended: 'That party has ended.',
};

export function JoinForm({ code: given, error, onJoin, onExit }: {
  code: string; error: ErrorReason | null; onJoin: (code: string, name: string) => void; onExit: () => void;
}) {
  const [code, setCode] = useState(given);
  const [name, setName] = useState(() => savedSeat()?.name ?? '');
  const ready = code.length === CODE_LENGTH && name.trim().length > 0;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (ready) onJoin(code, name.trim());
  };
  return (
    <Poster>
      <h1>Join a party</h1>
      <form className="join-form" onSubmit={submit}>
        <label>Room code<input className="code-input" value={code} onChange={(e) => setCode(cleanCode(e.target.value))} placeholder="On the TV" autoCapitalize="characters" autoComplete="off" autoCorrect="off" spellCheck={false} autoFocus={!given} /></label>
        <label>Your name<input value={name} onChange={(e) => setName(e.target.value)} maxLength={NAME_LENGTH} autoComplete="nickname" autoFocus={!!given} /></label>
        {error && <p className="form-error" role="alert">{ERRORS[error]}</p>}
        <button className="btn primary" disabled={!ready}>Join</button>
      </form>
      <button className="link" onClick={onExit}>Play the bot instead</button>
    </Poster>
  );
}

interface PhoneProps { client: PartyClient; stage: PartyStage; onLeave: () => void }

/** The tutorial sits beside the screens, so it keeps its page when the lobby turns into a match. */
export function Phone(props: PhoneProps) {
  const { client, stage } = props;
  const { room } = useSyncExternalStore(client.subscribe, client.getState);
  const snap = useSyncExternalStore(stage.subscribe, stage.getSnapshot);
  const [learning, setLearning] = useState<'lobby' | 'match' | null>(null);
  const phase = room?.phase;
  const alert = snap.party?.myTurn && stage.live ? 'It\'s your turn' : learning === 'lobby' && phase === 'playing' ? 'The match has started' : null;
  return (
    <>
      <Screens {...props} learning={learning !== null} learn={() => setLearning(phase === 'lobby' ? 'lobby' : 'match')} />
      {learning && <Tutorial alert={alert} onClose={() => { setLearning(null); stage.closeHelp(); }} />}
    </>
  );
}

function Screens({ client, stage, onLeave, learning, learn }: PhoneProps & { learning: boolean; learn: () => void }) {
  const party = useSyncExternalStore(client.subscribe, client.getState);
  const snap = useSyncExternalStore(stage.subscribe, stage.getSnapshot);
  const { room, you, status, error, unreachable } = party;
  const myTurn = !!snap.party?.myTurn && stage.live;

  // A buzz when it becomes your turn, on phones that allow it. Not before the first tap: browsers refuse.
  useEffect(() => { if (myTurn && navigator.userActivation?.hasBeenActive) navigator.vibrate?.(60); }, [myTurn]);

  if (status === 'stopped' && error) {
    return <Poster><h1>Not in the party</h1><p className="center">{ERRORS[error]}</p><button className="btn primary" onClick={onLeave}>Try again</button></Poster>;
  }
  if (!room) {
    return <Poster><h1>{unreachable ? 'Cannot reach the party' : 'Joining…'}</h1>
      {unreachable && <p className="center">Check that this phone is on the same Wi-Fi as the TV.</p>}
      <button className="btn" onClick={onLeave}>Back</button></Poster>;
  }

  const offline = status === 'offline' && <p className="toast">Reconnecting…</p>;
  const open = room.phase !== 'lobby' && you === null && room.seats.some((s) => s.kind === 'bot');
  if (room.phase === 'lobby' || open) {
    return (
      <main className="phone-lobby">
        <header><h1>{room.code}</h1><button className="btn small" onClick={() => { client.leave(); onLeave(); }}>Leave</button></header>
        <p className="lobby-status">{you === null ? (open ? 'A match is on. Take over a seat from the bot:' : 'Pick your seat') : 'You\'re in. The match starts on the TV.'}</p>
        {([0, 1] as const).map((team) => (
          <Lino key={team} seed={730 + team} radius={14} className={cx('panel team', `team-${team}`)} ink="panel-ink">
            <h2>{TEAM_NAMES[team]}</h2>
            {room.seats.filter((s) => s.seat % 2 === team).map((s) => {
              const free = room.phase === 'lobby' ? s.kind !== 'player' : s.kind === 'bot';
              return (
                <button key={s.seat} className={cx('btn seat-pick', s.seat === you && 'primary')} disabled={!free && s.seat !== you}
                  aria-pressed={s.seat === you} onClick={() => client.say(s.seat === you ? { t: 'stand' } : { t: 'sit', seat: s.seat })}>
                  <Portrait seat={s.seat} />{s.seat === you ? `${s.name} (you)` : s.kind === 'empty' ? 'Sit here' : s.kind === 'bot' ? `Replace ${s.name}` : s.name}
                </button>
              );
            })}
          </Lino>
        ))}
        <button className="btn learn" onClick={learn}>How to play</button>
        {error === 'seat-taken' && <p className="form-error" role="alert">{ERRORS[error]}</p>}
        {offline}
      </main>
    );
  }
  if (you === null) {
    return <Poster><h1>{room.code}</h1><p className="center">A match is on and every seat is taken. Watch on the TV; you can sit down when it ends.</p>
      <button className="btn" onClick={() => { client.leave(); onLeave(); }}>Leave</button></Poster>;
  }

  const { winner } = snap.view;
  const over = winner !== null && !snap.busy;
  return (
    <>
      <main className="app phone">
        <div className="col-main">
          <p className={cx('turn-strip', myTurn && 'is-mine')} role="status" data-status>{myTurn ? 'Your turn' : snap.party?.status}</p>
          <Bar player={1} snap={snap} />
          <Field snap={snap} stage={stage}><StageCardView snap={snap} /></Field>
          <Bar player={0} snap={snap} />
          <Hand snap={snap} stage={stage} />
        </div>
        <div className="col-side">
          <Context snap={snap} stage={stage} />
          <Controls snap={snap} stage={stage} />
        </div>
      </main>
      {snap.help && !learning && <MenuPoster onClose={() => stage.closeHelp()} onLearn={learn}>
        <button className="link" onClick={() => { if (confirm('Leave the match? The bot will take your seat.')) { client.leave(); onLeave(); } }}>Leave this party</button>
      </MenuPoster>}
      {over && !snap.help && <Poster seed={601}>
        <h1>{winner === 'draw' ? 'A draw' : winner === 0 ? 'You win!' : `${teamLabel(room, ((you % 2) ^ 1) as 0 | 1)} ${room.mode === '2v2' ? 'win' : 'wins'}`}</h1>
        <p className="center">The next match starts on the TV.</p>
      </Poster>}
      {offline}
    </>
  );
}
