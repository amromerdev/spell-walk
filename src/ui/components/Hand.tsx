import { motion } from 'motion/react';
import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { getCard } from '../../engine';
import type { HandCard as HandCardView } from '../fx/view';
import type { Snapshot, Stage } from '../stage';
import { useDragTap } from '../useDragTap';
import { CardFace } from './CardFace';
import { cx } from './Lino';

/** `vis` is the share of the card's width not covered by the next card. */
interface Spot { x: number; y: number; rotate: number; w: number; h: number; vis: number }

function HandCard({ card, index, spot, selected, playable, stage }: {
  card: HandCardView; index: number; spot: Spot; selected: boolean; playable: boolean; stage: Stage;
}) {
  const drag = useDragTap({
    canDrag: () => stage.canPlay(index),
    onTap: () => stage.tapCard(index),
    onDragStart: () => stage.select({ kind: 'hand', index }),
    onDrop: (x, y) => stage.dropCard(index, x, y),
  });
  const lifted = selected || drag.dragging;
  const info = getCard(card.id);
  return (
    <motion.div
      className={cx('hand-card', selected && 'is-selected', drag.dragging && 'is-lifted')}
      data-card={card.key} role="button" tabIndex={0} aria-pressed={selected}
      aria-label={`${info.name}, costs ${info.cost}${playable ? '' : ', cannot be played now'}`}
      style={{ width: spot.w, height: spot.h, left: `calc(50% - ${spot.w / 2}px)`, zIndex: lifted ? 100 : index + 1, '--vis': lifted ? 1 : spot.vis } as CSSProperties}
      initial={false}
      animate={{ x: spot.x, y: lifted ? -spot.h * 0.2 : spot.y, rotate: lifted ? 0 : spot.rotate, scale: lifted ? 1.1 : 1 }}
      transition={{ type: 'spring', stiffness: 460, damping: 34 }}
      {...drag.bind}
    >
      <motion.div className="card-drag" style={{ x: drag.x, y: drag.y }}>
        <motion.div className="card-lift" whileHover={playable && !lifted ? { y: -spot.h * 0.07, scale: 1.04 } : undefined}>
          <div className="card-flight" data-flight>
            <CardFace id={card.id} dim={!playable} />
          </div>
        </motion.div>
      </motion.div>
    </motion.div>
  );
}

/** Your hand, fanned. Cards slide to make room as the hand grows and shrinks. */
export function Hand({ snap, stage }: { snap: Snapshot; stage: Stage }) {
  const ref = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = ref.current!;
    const measure = () => setBox({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const cards = snap.view.sides[0].hand;
  const n = cards.length;
  const h = box.h * 0.86;
  const w = Math.min(h * 0.72, box.w / 3.6);
  const stride = n > 1 ? Math.min(w * 1.05, (box.w - w - 10) / (n - 1)) : 0;
  const turn = Math.min(4, 20 / Math.max(n, 1));
  const mine = snap.view.active === 0 && !snap.busy;

  return (
    <div className="hand" ref={ref} data-hand="0">
      {box.h > 0 && cards.map((card, i) => {
        const d = i - (n - 1) / 2;
        const vis = i < n - 1 ? Math.min(1, stride / w) : 1;
        const arc = n > 1 ? (d * d) / (((n - 1) / 2) ** 2) : 0; // 0 in the middle of the fan, 1 at its ends
        const spot: Spot = { x: d * stride, y: box.h * (0.05 + 0.045 * arc), rotate: d * turn, w, h, vis };
        const selected = snap.selection?.kind === 'hand' && snap.selection.index === i;
        const playable = mine && getCard(card.id).cost <= snap.view.sides[0].actions;
        return <HandCard key={card.key} card={card} index={i} spot={spot} selected={selected} playable={playable} stage={stage} />;
      })}
    </div>
  );
}
