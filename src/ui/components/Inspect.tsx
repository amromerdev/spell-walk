import { useEffect, useRef, useSyncExternalStore } from 'react';
import { getCard } from '../../engine';
import { inspect } from '../inspect';
import { linesOf, TRIGGER_HELP } from '../../game/words';
import { CardFace, Trigger } from './CardFace';

/** Full cards, up close. A tap anywhere, or Esc, puts them back. */
export function Inspect() {
  const ids = useSyncExternalStore(inspect.subscribe, inspect.get);
  const ref = useRef<HTMLDialogElement>(null);
  const open = ids.length > 0;
  useEffect(() => {
    if (open) ref.current?.showModal();
  }, [open]);
  if (!open) return null;
  const close = () => inspect.show([]);
  return (
    <dialog className="inspect" ref={ref} aria-label={ids.map((id) => getCard(id).name).join(' and ')} onClick={close} onCancel={(e) => { e.preventDefault(); close(); }}>
      <div className="inspect-cards">{ids.map((id) => <div className="inspect-card" key={id}><CardFace id={id} big /></div>)}</div>
      <div className="inspect-help">
        {[...new Map(ids.flatMap(linesOf).map((l) => [l.trigger, l])).values()].map((l) => <p key={l.trigger}><Trigger line={l} /> {TRIGGER_HELP[l.trigger]}</p>)}
      </div>
      <button className="btn primary">Close</button>
    </dialog>
  );
}
