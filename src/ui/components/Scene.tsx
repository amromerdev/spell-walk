import type { CSSProperties } from 'react';
import type { Terrain } from '../../engine';
import { laneKey } from '../../game/options';
import { groundPrint, horizonPrint, pathPrint, sprigPrint } from '../table/prints';
import type { Table, Tilt } from '../table/geometry';
import { cx } from './Lino';

const pct = (v: number) => `${(v * 100).toFixed(3)}%`;

/** The table itself, tilted: printed ground, planks with rivets, and the trodden path. */
export function Ground({ table, tilt, terrains, lit }: {
  table: Table; tilt: Tilt; terrains: Terrain[][]; lit: (player: number, lane: number) => string | false;
}) {
  const { plane, bands } = table;
  const rows = [[0, bands.near], ...(bands.far[1] > bands.far[0] ? [[1, bands.far]] : [])] as [number, readonly [number, number]][];
  return (
    <div className="table" aria-hidden="true" style={{ perspective: `${tilt.eye * 100}cqh`, perspectiveOrigin: `50% ${tilt.horizon * 100}%` }}>
      <div className="plane" style={{ left: pct(plane.left), width: pct(plane.width), bottom: pct(plane.bottom), height: `${(plane.length * 100).toFixed(3)}cqh`, transform: `rotateX(${tilt.deg}deg)` }}>
        {rows.map(([player, [front, back]]) => (
          <div key={player} className="band" style={{ bottom: pct(front), height: pct(back - front) }}>
            {terrains[player]!.map((terrain, i) => (
              <i key={i} className={cx('tile', `t-${terrain}`, lit(player, i))} data-tile={laneKey(player, i)} style={{ backgroundImage: groundPrint(terrain, player * 4 + i) }} />
            ))}
            {[0, 1, 2, 3, 4].map((i) => <b key={i} className="plank" style={{ left: `${i * 25}%` }} />)}
          </div>
        ))}
        {bands.path[1] > bands.path[0] && <div className="walkway" style={{ bottom: pct(bands.path[0]), height: pct(bands.path[1] - bands.path[0]), backgroundImage: pathPrint() }} />}
        <div className="light" />
        <div className="lamplight" style={{ top: pct(1 - (bands.path[0] + bands.path[1]) / 2) }} />
      </div>
    </div>
  );
}

export const Horizon = ({ table }: { table: Table }) => (
  <div className="skyline" aria-hidden="true" style={{ bottom: pct(1 - table.y(1) - 0.012), backgroundImage: horizonPrint() }} />
);

/** What grows at the back corners of a plot. */
export function Sprigs({ terrain, seed }: { terrain: Terrain; seed: number }) {
  return (
    <>
      <i className="sprig left" style={{ backgroundImage: sprigPrint(terrain, seed) } as CSSProperties} />
      <i className="sprig right" style={{ backgroundImage: sprigPrint(terrain, seed + 1) } as CSSProperties} />
    </>
  );
}
