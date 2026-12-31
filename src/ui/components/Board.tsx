import { motion } from 'motion/react';
import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react';
import { attackOf, getCard, getCreature, healthOf, type Lane, type PlayerId } from '../../engine';
import { laneKey } from '../../game/options';
import { readyMoves, type Ready } from '../../game/ready';
import { inspect } from '../inspect';
import { isMyMove, type Snapshot, type Stage } from '../stage';
import { tableFor, TILTS, type Box, type TiltName } from '../table/geometry';
import { useDragTap } from '../useDragTap';
import { CardFace, TERRAIN_NAME, toneOf } from './CardFace';
import { cx, Glyph } from './Lino';
import { Ground, Horizon, Sprigs } from './Scene';
import { Cast, Figure } from './Standee';

const awake = (lane: Lane): boolean => !!lane.creature && !lane.creature.drowsy && !lane.creature.sparked;
const pct = (v: number) => `${(v * 100).toFixed(3)}%`;
const place = (box: Box): CSSProperties => ({ left: pct(box.left), top: pct(box.top), width: pct(box.width), height: pct(box.height) });

/** A creature standing on its plot: the cut-out, its name on the base, and its numbers. */
function Token({ lane, opposite, ready, x, y }: { lane: Lane; opposite: Lane; ready: Ready | null; x: ReturnType<typeof useDragTap>['x']; y: ReturnType<typeof useDragTap>['y'] }) {
  const creature = lane.creature!;
  const card = getCreature(creature.cardId);
  const home = card.terrain === lane.terrain;
  return (
    <div className={cx('token', `t-${card.terrain}`, creature.drowsy && 'is-waiting', creature.sparked && 'is-spent', creature.shield && 'is-shielded')} data-token={creature.uid}>
      <motion.div className="token-drag" style={{ x, y }}>
        <Cast id={card.id} />
        <div className="token-body" data-token-body>
          <div className="stand" data-stamp><Figure id={card.id} /></div>
          {creature.shield && <span className="dome" data-shield />}
          <span className="token-name">{card.name}</span>
          <span className={cx('badge atk', creature.boost > 0 && 'is-up')} data-atk>
            <Glyph id="ui-attack" />{attackOf(lane, opposite)}
            {home && <i className="home"><Glyph id="ui-plant" /></i>}
          </span>
          <span className={cx('badge hp', creature.damage > 0 && 'is-hurt')} data-hp>
            <Glyph id="ui-health" />{healthOf(creature)}
          </span>
          <span className="tags">
            {creature.drowsy && <span className="tag zz" data-zz aria-label="Drowsy"><b>Zz</b><em>Drowsy</em></span>}
            {creature.shield && <span className="tag shield" aria-label="Shield"><Glyph id="ui-shield" /><em>Shield</em></span>}
            {creature.sparked && !creature.drowsy && <span className="tag spent"><Glyph id="ui-spark" /><em>Sparked</em></span>}
            {creature.damage > 0 && <span className="tag wound" aria-label={`${creature.damage} damage taken`}>-{creature.damage}</span>}
          </span>
          {ready && (ready.walk || ready.spark) && (
            <span className="chips">
              {ready.walk && <span className="act"><Glyph id="ui-walk" /><em>Walk</em></span>}
              {ready.spark && <span className="act spark"><Glyph id="ui-spark" /><em>Spark</em></span>}
            </span>
          )}
        </div>
      </motion.div>
    </div>
  );
}

/** Mouse only: rest on a piece and its full card comes up beside it. */
function usePeek(on: boolean) {
  const [peek, setPeek] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const stop = () => { clearTimeout(timer.current); setPeek(false); };
  useEffect(() => () => clearTimeout(timer.current), []);
  return {
    peek: peek && on,
    bind: {
      onPointerEnter: (e: PointerEvent) => { if (e.pointerType === 'mouse') timer.current = setTimeout(() => setPeek(true), 420); },
      onPointerLeave: stop,
      onPointerDownCapture: stop,
    },
  };
}

/** Something is being aimed, so lanes that are no use for it step back. */
const isAiming = ({ selection, options }: Snapshot): boolean => {
  if (selection?.kind === 'hand') return options.lanes.size > 0 || !!options.touched?.size;
  return [...options.lanes.values()].some((a) => a.type === 'spark') || !!options.touched?.size;
};

function LaneCell({ player, index, box, snap, stage, passive, ready }: {
  player: PlayerId; index: number; box: Box; snap: Snapshot; stage: Stage; passive: boolean; ready: Ready | null;
}) {
  const lane = snap.view.sides[player].lanes[index]!;
  const opposite = snap.view.sides[player === 0 ? 1 : 0].lanes[index]!;
  const key = laneKey(player, index);
  const action = snap.options.lanes.get(key);
  const sel = snap.selection;
  const selected = sel?.kind === 'lane' && sel.player === player && sel.lane === index;
  const cards = [lane.creature?.cardId, lane.building].filter((id): id is string => !!id);
  const drag = useDragTap({
    canDrag: () => !passive && player === 0 && !!lane.creature && stage.canWalk(index),
    onTap: () => (passive ? inspect.show(cards) : stage.tapLane(player, index)),
    onDragStart: () => stage.select({ kind: 'lane', player: 0, lane: index }),
    onDrop: (x, y) => stage.dropToken(index, x, y),
  });
  const { peek, bind } = usePeek(cards.length > 0 && !snap.busy && !drag.dragging && !snap.selection);

  let mark: { glyph: string; label: string } | null = null;
  if (action?.type === 'walk') mark = { glyph: 'ui-walk', label: 'Walk' };
  else if (action?.type === 'spark') mark = { glyph: 'ui-aim', label: 'Spark' };
  else if (action?.type === 'play') {
    const kind = getCard(snap.view.sides[0].hand[action.hand]!.id).type;
    if (kind === 'spell') mark = { glyph: 'ui-aim', label: 'Cast' };
    else if (kind === 'creature') mark = { glyph: 'ui-plant', label: lane.creature ? 'Replace' : 'Plant' };
    else mark = { glyph: 'ui-building', label: lane.building ? 'Replace' : 'Build' };
  }

  const chips = snap.options.marks?.get(key);
  const touched = snap.options.touched?.get(key);
  const aiming = isAiming(snap);

  const what = lane.creature ? getCard(lane.creature.cardId).name : 'empty';
  // On the TV a piece is only something to look at, and an empty plot not even that.
  const role = passive && cards.length === 0 ? { role: 'img' } : { role: 'button', tabIndex: 0, ...drag.bind };
  return (
    <div
      className={cx('lane', `t-${lane.terrain}`, selected && 'is-selected', mark && 'is-target', !mark && touched && 'is-touched', aiming && !mark && !touched && !selected && 'is-dimmed', lane.creature && 'has-creature', lane.building && 'has-building', drag.dragging && 'is-lifted', peek && 'is-peeked')}
      data-lane={key}
      style={{ ...place(box), '--out': index - 1.5 } as CSSProperties}
      aria-label={`${snap.party ? `${snap.party.sides[player]},` : player === 0 ? 'Your' : 'Rival'} ${TERRAIN_NAME[lane.terrain]} lane, ${what}${mark ? `. ${mark.label} here${chips ? `: ${chips.map((c) => c.text).join(', ')}` : ''}` : ''}`}
      {...role}
      {...bind}
    >
      <Sprigs terrain={lane.terrain} seed={player * 8 + index * 2} />
      <span className="terrain-tag"><Glyph id={`t-${lane.terrain}`} /><b>{TERRAIN_NAME[lane.terrain]}</b></span>
      {lane.building && (
        <span className={cx('bld', toneOf(getCard(lane.building)))} data-building><Figure id={lane.building} /><b>{getCard(lane.building).name}</b></span>
      )}
      {lane.creature && <Token key={lane.creature.uid} lane={lane} opposite={opposite} ready={sel ? null : ready} x={drag.x} y={drag.y} />}
      {(mark ? chips : touched) && (
        <span className={cx('mark', !mark && 'is-soft')}>
          {mark && <Glyph id={mark.glyph} />}
          {(mark ? chips : touched)!.map((chip, i) => <b key={i} className={`tone-${chip.tone}`}>{chip.text}</b>)}
        </span>
      )}
      {peek && (
        <span className={cx('peek', index < 2 ? 'to-right' : 'to-left', player === 0 ? 'is-low' : 'is-high')}>
          {cards.map((id) => <span className="peek-card" key={id}><CardFace id={id} big /></span>)}
        </span>
      )}
    </div>
  );
}

/** What each lane is about to do, along the path between the gardens, and the lantern that lights it. */
function Path({ snap, table }: { snap: Snapshot; table: ReturnType<typeof tableFor> }) {
  const { view } = snap;
  const { path } = table;
  return (
    <div className="path" style={{ top: pct(path.y - path.height / 2), height: pct(path.height) }}>
      {path.x.map((x, i) => {
        const theirs = view.sides[1].lanes[i]!;
        const mine = view.sides[0].lanes[i]!;
        return (
          <div className="path-col" key={i} style={{ left: pct(x) }}>
            {awake(theirs) && <span className={cx('intent', view.active !== 1 && 'is-later')} title="Attack from the far garden">▼{attackOf(theirs, mine)}</span>}
            {awake(mine) && <span className={cx('intent', view.active !== 0 && 'is-later')} title="Attack from the near garden">▲{attackOf(mine, theirs)}</span>}
          </div>
        );
      })}
      <span className="lantern"><Glyph id="ui-lantern" /></span>
    </div>
  );
}

/**
 * The board: a tilted table with the pieces standing on it. `passive` is for the
 * TV, which only shows the board. `tilt` picks how it is seen.
 */
export function Field({ snap, stage, children, passive = false, tilt = 'hand' }: {
  snap: Snapshot; stage: Stage; children?: ReactNode; passive?: boolean; tilt?: TiltName;
}) {
  const { view, busy, options } = snap;
  const table = useMemo(() => tableFor(tilt), [tilt]);
  const lit = view.turn === 0 ? 'none' : view.active === 0 ? 'mine' : 'rival';
  const mayAct = !busy && (passive || isMyMove(snap));
  const ready = useMemo(() => (mayAct ? readyMoves(view) : null), [mayAct, view]);
  const row = (player: PlayerId) => table.plots[player].map((box, i) => (
    <LaneCell key={laneKey(player, i)} player={player} index={i} box={box} snap={snap} stage={stage} passive={passive} ready={view.active === player ? ready?.[i] ?? null : null} />
  ));
  const both = tilt !== 'half';
  const terrains = view.sides.map((s) => s.lanes.map((l) => l.terrain));
  return (
    <section className={cx('field', `lit-${lit}`, `tilt-${tilt}`)} data-field style={{ '--front': pct(1 - table.y(0)) } as CSSProperties}>
      <Horizon table={table} />
      <Ground table={table} tilt={TILTS[tilt]} terrains={terrains} lit={(player, i) => {
        if (options.lanes.has(laneKey(player, i))) return 'is-target';
        if (options.touched?.has(laneKey(player, i))) return 'is-touched';
        const sel = snap.selection;
        if (sel?.kind === 'lane' && sel.player === player && sel.lane === i) return 'is-selected';
        return isAiming(snap) && 'is-dimmed';
      }} />
      <div className="apron" aria-hidden="true" />
      {both && row(1)}
      {both && <Path snap={snap} table={table} />}
      {row(0)}
      <div className="hurt mine" data-hurt="0" />
      <div className="hurt rival" data-hurt="1" />
      {children}
    </section>
  );
}
