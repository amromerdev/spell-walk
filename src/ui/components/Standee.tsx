import type { CSSProperties } from 'react';
import { artFor, standeeFor } from '../art';
import { cx } from './Lino';

const mask = (id: string, part: 'cut' | 'body' | 'ink'): CSSProperties => {
  const url = `url("${import.meta.env.BASE_URL}standees/${id}-${part}.svg")`;
  return { WebkitMaskImage: url, maskImage: url };
};

/**
 * A creature or building cut out of the print and stood on the ground: cream
 * card, the creature in its own ink, dark carving on top. Finished art takes
 * over when it exists; see art/README.md.
 */
export function Figure({ id, className }: { id: string; className?: string }) {
  const standee = standeeFor(id);
  const art = artFor(id);
  if (standee) return <span className={cx('figure is-art', className)}><img src={standee} alt="" draggable={false} /></span>;
  if (art) return <span className={cx('figure is-arch', className)}><img src={art} alt="" draggable={false} /></span>;
  return (
    <span className={cx('figure', className)}>
      <i className="cut" style={mask(id, 'cut')} />
      <i className="body" style={mask(id, 'body')} />
      <i className="ink" style={mask(id, 'ink')} />
    </span>
  );
}

/** The dark shape a piece throws on the ground, away from the lantern. */
export const Cast = ({ id }: { id: string }) => <i className="cast" style={mask(id, 'cut')} />;
