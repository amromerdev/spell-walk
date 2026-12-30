import { useSyncExternalStore } from 'react';
import { getCard, RULES, type Action, type PlayerId } from '../../engine';
import { clock } from '../fx/clock';
import type { Snapshot, Stage } from '../stage';
import { CardBack, CardFace, TERRAIN_NAME } from './CardFace';
import { cx, Glyph, Lino } from './Lino';

export function Bar({ player, snap }: { player: PlayerId; snap: Snapshot }) {
  const side = snap.view.sides[player];
  const walks = Math.max(side.walks, RULES.walksPerTurn);
  return (
    <div className={cx('bar', player === 0 ? 'mine' : 'rival', snap.view.active === player && snap.view.turn > 0 && 'is-active')} data-bar={player}>
      <span className="who">{player === 0 ? 'You' : 'Rival'}</span>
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
          <span className="stat-label">Hand</span>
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
  const { view, selection: sel, options, busy } = snap;
  const mine = view.active === 0 && !busy && view.winner === null;
  const lane = sel?.kind === 'lane' ? view.sides[sel.player].lanes[sel.lane] : null;
  const id = sel?.kind === 'hand' ? view.sides[0].hand[sel.index]?.id : lane?.creature?.cardId ?? lane?.building ?? undefined;

  if (!sel || !id) {
    const over = view.winner !== null;
    const title = over ? 'Match over' : view.turn === 0 ? 'Dealing…' : view.active === 0 ? 'Your turn' : 'Rival\'s turn';
    const hint = over || view.turn === 0 ? '' : view.active === 0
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
  const tone = card.type === 'creature' ? `t-${card.terrain}` : `k-${card.type}`;
  const kind = card.type === 'creature' ? `${TERRAIN_NAME[card.terrain]} creature` : card.type === 'building' ? 'Building, any lane' : 'Spell';
  const creature = lane?.creature;
  const notes: string[] = [];
  if (creature && lane) {
    if (card.type === 'creature' && lane.terrain === card.terrain) notes.push('At home: +1 attack.');
    if (creature.drowsy) notes.push('Drowsy: cannot attack or Spark this turn.');
    else if (creature.sparked) notes.push('Sparked: will not attack this turn.');
    if (lane.building) notes.push(`${getCard(lane.building).name}: ${getCard(lane.building).text}`);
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
  const buttons: { label: string; action: Action; primary?: boolean }[] = [];
  if (options.walkLeft) buttons.push({ label: walkLabel(options.walkLeft, '◀', true), action: options.walkLeft });
  if (options.spark) buttons.push({ label: 'Spark', action: options.spark, primary: true });
  if (options.cast) buttons.push({ label: 'Cast', action: options.cast, primary: true });
  if (options.walkRight) buttons.push({ label: walkLabel(options.walkRight, '▶', false), action: options.walkRight });

  return (
    <Lino seed={501} radius={12} className={cx('panel context', tone)} ink="panel-ink">
      <div className="context-text">
        <div className="context-head">
          <h2>{card.name}</h2>
          <span className="cost">Cost {card.cost}</span>
        </div>
        <p className="kind"><Glyph id={card.type === 'creature' ? `t-${card.terrain}` : `ui-${card.type}`} />{kind}</p>
        <p className="rules">{card.text}</p>
        {notes.map((note) => <p className="muted note" key={note}>{note}</p>)}
        {hint && <p className="hint">{hint}</p>}
      </div>
      {buttons.length > 0 && (
        <div className="context-actions">
          {buttons.map((b) => (
            <button key={b.label} className={cx('btn', b.primary && 'primary wide')} onClick={() => stage.perform(b.action)}>{b.label}</button>
          ))}
        </div>
      )}
    </Lino>
  );
}

export function Log({ snap }: { snap: Snapshot }) {
  return (
    <Lino seed={502} radius={12} className="panel log" ink="panel-ink">
      <h3>Almanac</h3>
      <ol>{snap.log.slice(-40).map((line, i) => <li key={i} className={cx(line.startsWith('—') && 'turn')}>{line}</li>)}</ol>
    </Lino>
  );
}

export function Controls({ snap, stage }: { snap: Snapshot; stage: Stage }) {
  const speed = useSyncExternalStore(clock.subscribe, () => clock.speed);
  const { view, busy } = snap;
  const mine = view.active === 0 && !busy && view.winner === null;
  const canRummage = mine && view.sides[0].actions >= RULES.rummageCost && view.sides[0].deck > 0;
  return (
    <div className="controls">
      <button className="btn primary end" disabled={!mine} onClick={() => stage.perform({ type: 'endTurn' })}>End turn · attack</button>
      <button className="btn rummage" disabled={!canRummage} onClick={() => stage.perform({ type: 'rummage' })} title="Spend 1 action to draw a card">
        Rummage <i className="pip"><Glyph id="ui-flame" /></i>
      </button>
      <button className="btn small" aria-label={`Animation speed ${speed}x. Tap to change`} onClick={() => clock.setSpeed(speed === 1 ? 2 : 1)}>{speed}×</button>
      <button className="btn small" aria-label="How to play" onClick={() => stage.openHelp()}>?</button>
    </div>
  );
}

/** The card being played, shown large over the board while it resolves. Moved by play.ts. */
export function StageCardView({ snap }: { snap: Snapshot }) {
  if (!snap.stageCard) return null;
  return (
    <div className="stage-card" data-stage-card>
      {snap.stageCard.owner === 1 && <span className="stage-tag">Rival plays</span>}
      <CardFace id={snap.stageCard.cardId} big />
    </div>
  );
}

const HELP = [
  'Bring the rival gardener from 25 health to 0.',
  'Plant creatures on their own terrain. They arrive drowsy and wake next turn.',
  'Once a turn, walk a creature to the plot beside it for free. At home it has +1 attack.',
  'Spark uses a creature\'s ability instead of its attack.',
  'End your turn and your creatures attack the plot opposite. An empty plot lets them reach the gardener.',
  'Drag a card or creature where you want it, or tap it and then tap the glowing plot.',
];

export function Overlays({ snap, stage }: { snap: Snapshot; stage: Stage }) {
  const { winner, turn } = snap.view;
  if (winner !== null && !snap.busy) {
    return (
      <div className="overlay">
        <Lino seed={601} radius={16} cuts={7} className="poster" ink="poster-ink">
          <h1>{winner === 0 ? 'You win!' : winner === 1 ? 'The rival wins' : 'A draw'}</h1>
          <p className="center">The match took {turn} turns.</p>
          <button className="btn primary" onClick={() => stage.newMatch()}>Play again</button>
        </Lino>
      </div>
    );
  }
  if (!snap.help) return null;
  return (
    <div className="overlay">
      <Lino seed={602} radius={16} cuts={7} className="poster" ink="poster-ink">
        <h1>Spell Walk</h1>
        <ul>{HELP.map((line) => <li key={line}>{line}</li>)}</ul>
        <p className="credit">
          Placeholder icons by Lorc, Delapouite, Skoll and Caro Asercion, from game-icons.net, CC BY 3.0. Full credits in CREDITS.md.
        </p>
        <button className="btn primary" onClick={() => stage.closeHelp()}>Play</button>
      </Lino>
    </div>
  );
}
