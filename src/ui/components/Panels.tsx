import { useState, useSyncExternalStore, type ReactNode } from 'react';
import { audio } from '../../audio/manager';
import { getCard, RULES, type Action, type PlayerId } from '../../engine';
import { clock } from '../fx/clock';
import { inspect } from '../inspect';
import { isMyMove, type Snapshot, type SoloStage, type Stage } from '../stage';
import { textOf } from '../../game/words';
import { CardBack, CardFace, kindOf, Rules, toneOf } from './CardFace';
import { cx, Glyph, Lino } from './Lino';
import { Portrait } from './Portrait';
import { Tutorial, tutorialSeen } from '../tutorial/Tutorial';

export function Bar({ player, snap }: { player: PlayerId; snap: Snapshot }) {
  const side = snap.view.sides[player];
  const walks = Math.max(side.walks, RULES.walksPerTurn);
  return (
    <div className={cx('bar', player === 0 ? 'mine' : 'rival', snap.view.active === player && snap.view.turn > 0 && 'is-active')} data-bar={player}>
      {snap.party && side.seat !== undefined && <Portrait seat={side.seat} className={`team-${side.seat % 2}`} />}
      <span className="who">{snap.party?.sides[player] ?? (player === 0 ? 'You' : 'Rival')}</span>
      <span className="health" data-health={player} aria-label={`${side.health} health`}>
        <Glyph id="ui-health" />{Math.max(0, side.health)}
      </span>
      <span className="spacer" />
      {player === 0 ? (
        <>
          <span className="stat" aria-label={`${side.actions} actions left`}>
            <span className="stat-label">Actions</span>
            <span className="pips" data-pips="0">
              {Array.from({ length: Math.max(side.actionsMax, side.actions) }, (_, i) => (
                <i key={i} className={cx('pip', i >= side.actions && 'is-out')}><Glyph id="ui-flame" /></i>
              ))}
            </span>
          </span>
          <span className="stat" aria-label={`${side.walks} walks left`}>
            <span className="stat-label">Walk</span>
            <span className="pips" data-walks="0">
              {Array.from({ length: walks }, (_, i) => (
                <i key={i} className={cx('pip walk', i >= side.walks && 'is-out')}><Glyph id="ui-walk" /></i>
              ))}
            </span>
          </span>
        </>
      ) : (
        <span className="stat" aria-label={`${side.hand.length} cards in hand`}>
          <span className="stat-label">{snap.party && snap.view.seats?.length === 4 ? snap.party.names[side.seat ?? 0] : 'Hand'}</span>
          <span className="minis" data-hand="1">
            {side.hand.map((card) => (
              <i className="mini" key={card.key} data-card={card.key}><span data-flight><CardBack seed={card.key} /></span></i>
            ))}
          </span>
          <b>{side.hand.length}</b>
        </span>
      )}
      <span className="stat" aria-label={`${side.deck} cards in deck`}>
        <span className="deck" data-deck={player}><CardBack seed={90 + player} /></span>
        <b>{side.deck}</b>
      </span>
    </div>
  );
}

/** What is selected, what it does, and the buttons for it. */
export function Context({ snap, stage }: { snap: Snapshot; stage: Stage }) {
  const { view, selection: sel, options, party } = snap;
  const mine = isMyMove(snap);
  const lane = sel?.kind === 'lane' ? view.sides[sel.player].lanes[sel.lane] : null;
  const id = sel?.kind === 'hand' ? view.sides[0].hand[sel.index]?.id : lane?.creature?.cardId ?? lane?.building ?? undefined;

  if (!sel || !id) {
    const over = view.winner !== null;
    const title = party ? party.status : over ? 'Match over' : view.turn === 0 ? 'Dealing…' : view.active === 0 ? 'Your turn' : 'Rival\'s turn';
    const hint = over || view.turn === 0 ? '' : party && !party.myTurn ? 'Tap a card to read it and plan ahead.' : view.active === 0
      ? 'Drag a card onto a glowing plot, or tap it and then the plot. Tap a creature to walk or Spark.'
      : 'The rival is thinking…';
    return (
      <Lino seed={501} radius={12} className="panel context" ink="panel-ink">
        <h2>{title}</h2>
        <p className="muted">{hint}</p>
        <p className="ticker">{snap.log.slice(-2).join(' · ')}</p>
      </Lino>
    );
  }

  const card = getCard(id);
  const creature = lane?.creature;
  const notes: string[] = [];
  if (creature && lane) {
    if (card.type === 'creature' && lane.terrain === card.terrain) notes.push('At home: +1 attack.');
    if (creature.drowsy) notes.push('Drowsy: cannot attack or Spark this turn.');
    else if (creature.sparked) notes.push('Sparked: will not attack this turn.');
    if (creature.shield) notes.push('Shield: ignores the next damage.');
    if (lane.building) notes.push(`${getCard(lane.building).name}. ${textOf(lane.building)}`);
  }

  let hint = '';
  if (mine && sel.kind === 'hand') {
    if (card.cost > view.sides[0].actions) hint = 'Not enough actions.';
    else if (options.cast) hint = 'Cast it, or drag it onto the board.';
    else if (options.lanes.size === 0) hint = card.type === 'spell' ? 'No creature to target.' : 'No plot for this.';
    else hint = card.type === 'spell' ? 'Tap or drop on a glowing creature.' : 'Tap or drop on a glowing plot.';
  } else if (mine && sel.kind === 'lane' && sel.player === 0 && creature && !creature.drowsy) {
    if ([...options.lanes.values()].some((a) => a.type === 'spark')) hint = 'Tap a glowing rival creature to Spark.';
  }

  const walkLabel = (action: Action | undefined, arrow: string, left: boolean): string => {
    const swap = action?.type === 'walk' && !!view.sides[0].lanes[action.to]?.creature;
    return left ? `${arrow} ${swap ? 'Swap' : 'Walk'}` : `${swap ? 'Swap' : 'Walk'} ${arrow}`;
  };
  const buttons: { label: string; says?: string; action: Action; primary?: boolean }[] = [];
  if (options.walkLeft) buttons.push({ label: walkLabel(options.walkLeft, '◀', true), says: options.walkSays?.[0].join(' · '), action: options.walkLeft });
  if (options.spark) buttons.push({ label: 'Spark', action: options.spark, primary: true });
  if (options.cast) buttons.push({ label: 'Cast', action: options.cast, primary: true });
  if (options.walkRight) buttons.push({ label: walkLabel(options.walkRight, '▶', false), says: options.walkSays?.[1].join(' · '), action: options.walkRight });

  return (
    <Lino seed={501} radius={12} className={cx('panel context', toneOf(card))} ink="panel-ink">
      <div className="context-text">
        <div className="context-head">
          <h2>{card.name}</h2>
          <button className="look" onClick={() => inspect.show(lane ? [lane.creature?.cardId, lane.building].filter((x): x is string => !!x) : [id])}>See card</button>
          <span className="cost">Cost {card.cost}</span>
        </div>
        <p className="kind"><Glyph id={card.type === 'creature' ? `t-${card.terrain}` : `ui-${card.type}`} />{kindOf(card)}</p>
        <p className="rules"><Rules id={id} /></p>
        {notes.map((note) => <p className="muted note" key={note}>{note}</p>)}
        {hint && <p className="hint">{hint}</p>}
      </div>
      {buttons.length > 0 && (
        <div className="context-actions">
          {buttons.map((b) => (
            <button key={b.label} className={cx('btn', b.primary && 'primary wide')} onClick={() => stage.perform(b.action)}>{b.label}{b.says && <small>{b.says}</small>}</button>
          ))}
        </div>
      )}
    </Lino>
  );
}

export function LogLines({ log }: { log: string[] }) {
  return <ol>{log.map((line, i) => <li key={i} className={cx(line.startsWith('—') && 'turn')}>{line}</li>)}</ol>;
}

export function Log({ snap }: { snap: Snapshot }) {
  return (
    <Lino seed={502} radius={12} className="panel log" ink="panel-ink">
      <h3>Almanac</h3>
      <LogLines log={snap.log.slice(-40)} />
    </Lino>
  );
}

export function Controls({ snap, stage }: { snap: Snapshot; stage: Stage }) {
  const speed = useSyncExternalStore(clock.subscribe, () => clock.speed);
  useSyncExternalStore(audio.subscribe, audio.snapshot);
  const { view } = snap;
  const mine = isMyMove(snap);
  const canRummage = mine && view.sides[0].actions >= RULES.rummageCost && view.sides[0].deck > 0;
  return (
    <div className="controls">
      <button className="btn primary end" disabled={!mine} onClick={() => stage.perform({ type: 'endTurn' })}>End turn<span className="roomy"> · attack</span></button>
      <button className="btn rummage" disabled={!canRummage} onClick={() => stage.perform({ type: 'rummage' })} title="Spend 1 action to draw a card">
        Rummage <i className="pip roomy"><Glyph id="ui-flame" /></i>
      </button>
      <button className="btn small" aria-label={`Animation speed ${speed}x. Tap to change`} onClick={() => clock.setSpeed(speed === 1 ? 2 : 1)}>{speed}×</button>
      <MuteButton />
      <button className="btn small" aria-label="Menu and how to play" onClick={() => stage.openHelp()}>?</button>
    </div>
  );
}

/** The card being played, shown large over the board while it resolves. Moved by play.ts. */
export function StageCardView({ snap }: { snap: Snapshot }) {
  if (!snap.stageCard) return null;
  return (
    <div className="stage-card" data-stage-card>
      {(snap.party || snap.stageCard.owner === 1) && (
        <span className="stage-tag">{snap.party ? snap.party.names[snap.stageCard.seat ?? 0] : 'Rival'} plays</span>
      )}
      <CardFace id={snap.stageCard.cardId} big />
    </div>
  );
}

export const CREDIT = 'Placeholder icons by Lorc, Delapouite, Skoll and Caro Asercion, from game-icons.net, CC BY 3.0. Full credits in CREDITS.md.';

export function MuteButton() {
  const { muted } = audio.prefs;
  return (
    <button className={cx('btn small', muted && 'is-off')} aria-pressed={!muted} aria-label={muted ? 'Sound is off. Tap to turn it on' : 'Sound is on. Tap to mute'}
      onClick={() => audio.set({ muted: !muted })}><Glyph id={muted ? 'ui-mute' : 'ui-sound'} /></button>
  );
}

/** A chunky switch: a picture, a word, and a lamp that glows while it is on. */
export function Switch({ icon, label, on, onClick, disabled = false, says, plain = false }: {
  icon: string; label: string; on: boolean; onClick: () => void; disabled?: boolean; says?: string; plain?: boolean;
}) {
  return (
    <button className={cx('switch', on && 'is-on')} disabled={disabled} aria-label={says} {...(plain ? {} : { 'aria-pressed': on })} onClick={onClick}>
      <Glyph id={icon} /><span>{label}</span>
    </button>
  );
}

/** Effects, music and mute, each on its own. */
export function SoundControls() {
  useSyncExternalStore(audio.subscribe, audio.snapshot);
  const { sfx, music, muted } = audio.prefs;
  return (
    <div className="sound" role="group" aria-label="Sound">
      <Switch icon="ui-effects" label="Effects" on={sfx && !muted} disabled={muted} onClick={() => audio.set({ sfx: !sfx })} />
      <Switch icon="ui-music" label="Music" on={music && !muted} disabled={muted} onClick={() => audio.set({ music: !music })} />
      <Switch icon={muted ? 'ui-mute' : 'ui-sound'} label={muted ? 'Muted' : 'Sound'} on={!muted} says={muted ? 'Sound is off. Turn it on' : 'Sound is on. Mute'} onClick={() => audio.set({ muted: !muted })} />
    </div>
  );
}

export function Poster({ children, seed = 602, className }: { children: ReactNode; seed?: number; className?: string }) {
  return (
    <div className="overlay">
      <Lino seed={seed} radius={16} cuts={7} className={cx('poster', className)} ink="poster-ink">{children}</Lino>
    </div>
  );
}

/** The "?" menu during a match. */
export function MenuPoster({ onClose, onLearn, children }: { onClose: () => void; onLearn: () => void; children?: ReactNode }) {
  return (
    <Poster>
      <h1>Spell Walk</h1>
      <button className="btn primary" onClick={onLearn}>How to play</button>
      <SoundControls />
      {children}
      <p className="credit">{CREDIT}</p>
      <button className="btn" onClick={onClose}>Back to the game</button>
    </Poster>
  );
}

export function Overlays({ snap, stage, go }: { snap: Snapshot; stage: SoloStage; go: (route: 'tv' | 'join') => void }) {
  const { winner, turn } = snap.view;
  const [learning, setLearning] = useState(false);
  if (learning) {
    // Finishing starts the game, or returns to it. Skipping goes back to where the tutorial was opened.
    return <Tutorial onClose={(finished) => { setLearning(false); if (finished) stage.closeHelp(); }} />;
  }
  if (winner !== null && !snap.busy) {
    return (
      <Poster seed={601}>
        <h1>{winner === 0 ? 'You win!' : winner === 1 ? 'The rival wins' : 'A draw'}</h1>
        <p className="center">The match took {turn} turns.</p>
        <button className="btn primary" onClick={() => stage.newMatch()}>Play again</button>
      </Poster>
    );
  }
  if (!snap.help) return null;
  if (stage.started) return <MenuPoster onClose={() => stage.closeHelp()} onLearn={() => setLearning(true)} />;
  const seen = tutorialSeen();
  return (
    <Poster>
      <h1>Spell Walk</h1>
      <p className="center">Rival gardeners duel after dark on haunted allotments.</p>
      <button className={cx('btn', !seen && 'primary')} style={{ order: seen ? 1 : 0 }} onClick={() => setLearning(true)}>Learn to play</button>
      <button className={cx('btn', seen && 'primary')} onClick={() => stage.closeHelp()}>Play</button>
      <div className="choices" style={{ order: 2 }}>
        <button className="btn" onClick={() => go('tv')}>Host a party</button>
        <button className="btn" onClick={() => go('join')}>Join a party</button>
      </div>
      <div style={{ order: 3 }}><SoundControls /></div>
      <p className="credit" style={{ order: 4 }}>{CREDIT}</p>
    </Poster>
  );
}
