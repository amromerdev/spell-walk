import { useMemo, type CSSProperties, type HTMLAttributes, type ReactNode } from 'react';
import { roughClip, shapeClip, type Shape } from '../lino';

export const cx = (...names: (string | false | null | undefined)[]): string => names.filter(Boolean).join(' ');

interface LinoProps extends HTMLAttributes<HTMLDivElement> {
  seed: number;
  radius?: number;
  cuts?: number;
  /** A card outline instead of the usual rounded block. */
  shape?: Shape;
  /** Class for the inked block inside the paper gap. */
  ink?: string;
  children?: ReactNode;
}

/**
 * A printed block. Two hand-cut outlines, one just inside the other: the sliver
 * between them is the unprinted paper that separates shapes in a lino print.
 */
export function Lino({ seed, radius = 10, cuts = 5, shape, ink, className, style, children, ...rest }: LinoProps) {
  const [outer, inner] = useMemo(
    () => shape ? [shapeClip(shape, seed), shapeClip(shape, seed + 1)] : [roughClip(seed * 2 + 1, radius + 2, 1.1, cuts), roughClip(seed * 2 + 2, radius, 2.1, cuts)],
    [seed, radius, cuts, shape],
  );
  return (
    <div className={cx('lino', className)} style={{ ...style, clipPath: outer }} {...rest}>
      <div className={cx('lino-ink', ink)} style={{ clipPath: inner }}>{children}</div>
    </div>
  );
}

/** A game-icons.net glyph, drawn as a mask so it takes the text colour and stays sharp at any size. */
export function Glyph({ id, className, style }: { id: string; className?: string; style?: CSSProperties }) {
  const url = `url("${import.meta.env.BASE_URL}icons/${id}.svg")`;
  return <span className={cx('glyph', className)} style={{ ...style, WebkitMaskImage: url, maskImage: url }} aria-hidden="true" />;
}
