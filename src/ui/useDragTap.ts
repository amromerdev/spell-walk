import { animate, useMotionValue, type MotionValue } from 'motion/react';
import { useCallback, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';

interface Handlers {
  canDrag: () => boolean;
  onTap: () => void;
  onDragStart?: () => void;
  /** Return true if the drop did something. Otherwise the piece springs back. */
  onDrop: (x: number, y: number) => boolean;
}

export interface DragTap {
  x: MotionValue<number>;
  y: MotionValue<number>;
  dragging: boolean;
  bind: { onPointerDown: (e: ReactPointerEvent) => void; onKeyDown: (e: KeyboardEvent) => void };
}

const SLOP = 8;

/**
 * One pointer gesture for both ways of playing: a press that stays put is a
 * tap; a press that travels is a drag. Works the same for mouse and touch.
 */
export function useDragTap(handlers: Handlers): DragTap {
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const [dragging, setDragging] = useState(false);
  const live = useRef(handlers);
  live.current = handlers;

  const onPointerDown = useCallback((down: ReactPointerEvent) => {
    if (down.button !== 0 || !down.isPrimary) return;
    const id = down.pointerId;
    const start = { x: down.clientX, y: down.clientY };
    let state: 'press' | 'drag' | 'strayed' = 'press';

    const move = (e: PointerEvent) => {
      if (e.pointerId !== id) return;
      const dx = e.clientX - start.x;
      const dy = e.clientY - start.y;
      if (state === 'press' && Math.hypot(dx, dy) >= SLOP) {
        state = live.current.canDrag() ? 'drag' : 'strayed';
        if (state === 'drag') {
          setDragging(true);
          document.body.classList.add('is-dragging');
          live.current.onDragStart?.();
        }
      }
      if (state === 'drag') {
        x.set(dx);
        y.set(dy);
      }
    };
    const end = (e: PointerEvent) => {
      if (e.pointerId !== id) return;
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      if (state === 'press' && e.type === 'pointerup') live.current.onTap();
      if (state !== 'drag') return;
      setDragging(false);
      document.body.classList.remove('is-dragging');
      const used = e.type === 'pointerup' && live.current.onDrop(e.clientX, e.clientY);
      if (!used) {
        animate(x, 0, { type: 'spring', stiffness: 520, damping: 36 });
        animate(y, 0, { type: 'spring', stiffness: 520, damping: 36 });
      }
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  }, [x, y]);

  const onKeyDown = useCallback((e: KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      live.current.onTap();
    }
  }, []);

  return { x, y, dragging, bind: { onPointerDown, onKeyDown } };
}
