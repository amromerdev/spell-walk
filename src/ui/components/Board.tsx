import { motion } from 'motion/react';
import type { ReactNode } from 'react';
import { attackOf, getCard, getCreature, healthOf, type Lane, type PlayerId } from '../../engine';
import { laneKey } from '../../game/options';
import { artFor } from '../art';
import type { Snapshot, Stage } from '../stage';
import { useDragTap } from '../useDragTap';
import { TERRAIN_NAME } from './CardFace';
import { cx, Glyph, Lino } from './Lino';

const awake = (lane: Lane): boolean => !!lane.creature && !lane.creature.drowsy && !lane.creature.sparked;

function Token({ lane, x, y }: { lane: Lane; x: ReturnType<typeof useDragTap>['x']; y: ReturnType<typeof useDragTap>['y'] }) {
  const creature = lane.creature!;
  const card = getCreature(creature.cardId);
  const art = artFor(card.id);
  const home = card.terrain === lane.terrain;
  return (
    <div className={cx('token', `t-${card.terrain}`, creature.drowsy && 'is-waiting', creature.sparked && 'is-spent')} data-token={creature.uid}>
      <motion.div className="token-drag" style={{ x, y }}>
        <div className="token-body" data-token-body>
          <Lino seed={creature.uid * 13 + 5} radius={13} className="stamp" ink="stamp-ink" data-stamp>
            {art ? <img src={art} alt="" draggable={false} /> : <Glyph id={card.id} />}
          </Lino>
          <span className={cx('badge atk', creature.boost > 0 && 'is-up')} data-atk>
            <Glyph id="ui-attack" />{attackOf(lane)}
            {home && <i className="home"><Glyph id="ui-plant" /></i>}
          </span>
          <span className={cx('badge hp', creature.damage > 0 && 'is-hurt')} data-hp>
            <Glyph id="ui-health" />{healthOf(creature)}
          </span>
          {creature.drowsy && <span className="zz" data-zz><Glyph id="ui-drowsy" /><em>drowsy</em></span>}
          {creature.sparked && !creature.drowsy && <span className="zz spent"><Glyph id="ui-spark" /><em>Sparked</em></span>}
          <span className="token-name">{card.name}</span>
        </div>
      </motion.div>
    </div>
  );
}

function LaneCell({ player, index, snap, stage, passive }: { player: PlayerId; index: number; snap: Snapshot; stage: Stage; passive: boolean }) {
  const lane = snap.view.sides[player].lanes[index]!;
  const key = laneKey(player, index);
  const action = snap.options.lanes.get(key);
  const sel = snap.selection;
  const selected = sel?.kind === 'lane' && sel.player === player && sel.lane === index;
  const drag = useDragTap({
    canDrag: () => player === 0 && !!lane.creature && stage.canWalk(index),
    onTap: () => stage.tapLane(player, index),
    onDragStart: () => stage.select({ kind: 'lane', player: 0, lane: index }),
    onDrop: (x, y) => stage.dropToken(index, x, y),
  });

  let mark: { glyph: string; label: string } | null = null;
  if (action?.type === 'walk') mark = { glyph: 'ui-walk', label: 'Walk' };
  else if (action?.type === 'spark') mark = { glyph: 'ui-aim', label: 'Spark' };
  else if (action?.type === 'play') {
    const kind = getCard(snap.view.sides[0].hand[action.hand]!.id).type;
    if (kind === 'spell') mark = { glyph: 'ui-aim', label: 'Cast' };
    else if (kind === 'creature') mark = { glyph: 'ui-plant', label: lane.creature ? 'Replace' : 'Plant' };
    else mark = { glyph: 'ui-building', label: lane.building ? 'Replace' : 'Build' };
  }

  const what = lane.creature ? getCard(lane.creature.cardId).name : 'empty';
  return (
    <div
      className={cx('lane', `t-${lane.terrain}`, selected && 'is-selected', mark && 'is-target', lane.creature && 'has-creature', drag.dragging && 'is-lifted')}
      data-lane={key}
      aria-label={`${snap.party ? `${snap.party.sides[player]},` : player === 0 ? 'Your' : 'Rival'} ${TERRAIN_NAME[lane.terrain]} lane, ${what}${mark ? `. ${mark.label} here` : ''}`}
      {...(passive ? { role: 'img' } : { role: 'button', tabIndex: 0, ...drag.bind })}
    >
      <Lino seed={player * 40 + index * 7 + 3} radius={12} cuts={6} className="plot" ink="plot-ink">
        <span className="terrain-tag"><Glyph id={`t-${lane.terrain}`} /><b>{TERRAIN_NAME[lane.terrain]}</b></span>
        <Glyph id={`t-${lane.terrain}`} className="terrain-ghost" />
      </Lino>
      {lane.creature && <Token key={lane.creature.uid} lane={lane} x={drag.x} y={drag.y} />}
      {lane.building && (
        <span className="bld" data-building><Glyph id={lane.building} /><b>{getCard(lane.building).name}</b></span>
      )}
      {mark && <span className="mark"><Glyph id={mark.glyph} />{mark.label}</span>}
    </div>
  );
}

/** The strip between the two gardens: the lantern, and what each lane is about to do. */
function Path({ snap }: { snap: Snapshot }) {
  const { view } = snap;
  return (
    <div className="path">
      {[0, 1, 2, 3].map((i) => {
        const theirs = view.sides[1].lanes[i]!;
        const mine = view.sides[0].lanes[i]!;
        return (
          <div className="path-col" key={i}>
            {awake(theirs) && <span className={cx('intent', view.active !== 1 && 'is-later')} title="Rival attack">▼ {attackOf(theirs)}</span>}
            {awake(mine) && <span className={cx('intent', view.active !== 0 && 'is-later')} title="Your attack">▲ {attackOf(mine)}</span>}
          </div>
        );
      })}
      <span className="lantern"><Glyph id="ui-lantern" /></span>
    </div>
  );
}

/** `passive` is for the TV, which only shows the board. */
export function Field({ snap, stage, children, passive = false }: { snap: Snapshot; stage: Stage; children?: ReactNode; passive?: boolean }) {
  const lit = snap.view.turn === 0 ? 'none' : snap.view.active === 0 ? 'mine' : 'rival';
  return (
    <section className={cx('field', `lit-${lit}`)} data-field>
      {([1, 0] as const).map((player) => (
        <div className={cx('row', player === 0 ? 'mine' : 'rival')} key={player}>
          {[0, 1, 2, 3].map((i) => <LaneCell key={i} player={player} index={i} snap={snap} stage={stage} passive={passive} />)}
        </div>
      )).flatMap((row, i) => (i === 0 ? [row, <Path key="path" snap={snap} />] : [row]))}
      <div className="light" />
      <div className="hurt mine" data-hurt="0" />
      <div className="hurt rival" data-hurt="1" />
      {children}
    </section>
  );
}
