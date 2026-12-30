import type { Terrain } from '../../engine';
import { seeded } from '../lino';

/** Every print here is drawn by this file: no pictures to load, and the same on every visit. */

const uri = (w: number, h: number, body: string, fit = 'none') =>
  `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="${fit}">${body}</svg>`)}")`;

const n = (v: number) => v.toFixed(1);
const range = (count: number) => Array.from({ length: count }, (_, i) => i);
const cache = new Map<string, string>();
const once = (key: string, make: () => string): string => {
  if (!cache.has(key)) cache.set(key, make());
  return cache.get(key)!;
};

const W = 400;
const H = 330;

/** Dug earth: ridges of heaped compost, clods and straw. */
function compost(r: () => number): string {
  let out = `<rect width="${W}" height="${H}" fill="#54391f"/>`;
  for (const row of range(7)) {
    const y = 18 + row * 48;
    let d = `M-20 ${n(y + 30)}`;
    for (let x = -20; x < W + 20; ) {
      const w = 34 + r() * 30;
      d += `q${n(w / 2)} ${n(-22 - r() * 14)} ${n(w)} ${n((r() - 0.5) * 3)}`;
      x += w;
    }
    out += `<path d="${d}V${H + 40}H-20z" fill="${row % 2 ? '#4a3119' : '#5f4124'}"/><path d="${d}" fill="none" stroke="#d39a66" stroke-width="3.4" stroke-opacity=".62"/>`;
  }
  for (const _ of range(26)) out += `<path d="M${n(r() * W)} ${n(r() * H)}l${n(5 + r() * 8)} ${n(-4 + r() * 3)}l${n(4 + r() * 5)} ${n(4 + r() * 6)}l${n(-9 - r() * 5)} ${n(3 + r() * 3)}z" fill="${r() > 0.5 ? '#2c1d0f' : '#8a5d35'}"/>`;
  for (const _ of range(20)) out += `<path d="M${n(r() * W)} ${n(r() * H)}l${n(10 + r() * 14)} ${n((r() - 0.5) * 12)}" stroke="#f2cf8e" stroke-opacity=".5" stroke-width="2.4" stroke-linecap="round"/>`;
  return out;
}

/** The glasshouse floor: glazed tiles with the light sliding off them. */
function glasshouse(r: () => number): string {
  let out = `<rect width="${W}" height="${H}" fill="#123840"/>`;
  const cols = 5;
  const rows = 5;
  const w = W / cols;
  const h = H / rows;
  const j = () => (r() - 0.5) * 4;
  for (const row of range(rows)) for (const col of range(cols)) {
    const x = col * w;
    const y = row * h;
    const shade = ['#1c5059', '#226069', '#1f5760', '#2b6f79'][Math.floor(r() * 4)];
    out += `<path d="M${n(x + 4 + j())} ${n(y + 4 + j())}L${n(x + w - 4 + j())} ${n(y + 4 + j())}L${n(x + w - 4 + j())} ${n(y + h - 4 + j())}L${n(x + 4 + j())} ${n(y + h - 4 + j())}z" fill="${shade}" stroke="#86dbe6" stroke-opacity=".34" stroke-width="2"/>`;
    if (r() > 0.45) {
      const sx = x + 14 + r() * 18;
      out += `<path d="M${n(sx)} ${n(y + h - 16)}L${n(sx + 24)} ${n(y + 14)}M${n(sx + 13)} ${n(y + h - 14)}L${n(sx + 31)} ${n(y + 22)}" stroke="#d4f5f8" stroke-opacity=".34" stroke-width="3.4" stroke-linecap="round"/>`;
    }
  }
  return out;
}

/** Bramble: canes looping over each other, with thorns, leaves and fruit. */
function bramble(r: () => number): string {
  let out = `<rect width="${W}" height="${H}" fill="#3c1f39"/>`;
  for (const _ of range(16)) {
    const x = r() * W;
    const y = r() * H;
    out += `<path transform="translate(${n(x)} ${n(y)}) rotate(${n(r() * 360)})" d="M0 0Q12-15 30-4Q20 12 0 0zM4-1L25-3" fill="#5c3557" stroke="#2a1428" stroke-width="1.6"/>`;
  }
  for (const k of range(5)) {
    let y = 20 + k * 68 + r() * 20;
    let x = -30;
    let cane = `M${x} ${n(y)}`;
    let thorns = '';
    while (x < W + 30) {
      const dx = 58 + r() * 34;
      const dy = (r() - 0.5) * 62;
      const lift = (r() > 0.5 ? 1 : -1) * (24 + r() * 26);
      cane += `q${n(dx / 2)} ${n(lift + dy / 2)} ${n(dx)} ${n(dy)}`;
      const mx = x + dx / 2;
      const my = y + dy / 2 + lift / 2;
      const side = lift > 0 ? 1 : -1;
      thorns += `M${n(mx - 6)} ${n(my)}l${n(9)} ${n(side * 15)}l4 ${n(-side * 15)}z`;
      x += dx;
      y = Math.min(H - 12, Math.max(12, y + dy));
    }
    out += `<path d="${cane}" fill="none" stroke="#1d0d1c" stroke-width="13"/><path d="${cane}" fill="none" stroke="#a9629c" stroke-width="7"/><path d="${thorns}" fill="#e093cf"/>`;
  }
  for (const _ of range(11)) {
    const x = 14 + r() * (W - 28);
    const y = 14 + r() * (H - 28);
    out += `<g fill="#e093cf" stroke="#1d0d1c" stroke-width="1.6">${[[0, 0], [7, 1], [3.5, 6], [-2, 6], [9, 7], [3.5, 12]].map(([a, b]) => `<circle cx="${n(x + a!)}" cy="${n(y + b!)}" r="4.3"/>`).join('')}</g>`;
  }
  return out;
}

/** Pond: rings on dark water, and lily pads. */
function pond(r: () => number): string {
  let out = `<rect width="${W}" height="${H}" fill="#1b3566"/>`;
  for (const k of range(17)) {
    const y = 10 + k * 20;
    let d = `M-10 ${n(y)}`;
    for (let x = -10; x < W + 10; x += 40) d += `q10 ${n(-4 - r() * 4)} 20 0t20 0`;
    out += `<path d="${d}" fill="none" stroke="#3a62a8" stroke-width="${n(1.6 + r() * 2.4)}" stroke-dasharray="${n(40 + r() * 70)} ${n(14 + r() * 40)}"/>`;
  }
  for (const [cx, cy] of [[110 + r() * 40, 90 + r() * 30], [290 + r() * 40, 210 + r() * 40]] as const) {
    for (const k of range(4)) out += `<ellipse cx="${n(cx)}" cy="${n(cy)}" rx="${18 + k * 23}" ry="${11 + k * 15}" fill="none" stroke="#86b0f5" stroke-opacity="${n(0.8 - k * 0.16)}" stroke-width="3.2" stroke-dasharray="${60 + k * 40} ${10 + k * 6}"/>`;
  }
  for (const _ of range(7)) {
    const s = 17 + r() * 17;
    out += `<g transform="translate(${n(20 + r() * (W - 40))} ${n(20 + r() * (H - 40))}) rotate(${n(r() * 360)}) scale(${n(s / 20)})"><path d="M0 0L19-7A20 20 0 1 0 19 7z" fill="#3b7a6c" stroke="#0d1d3a" stroke-width="2.6"/><path d="M0 0L-16 0M0 0L-8-14M0 0L-8 14M0 0L7-16M0 0L7 16" stroke="#8fc7b0" stroke-opacity=".6" stroke-width="1.6"/></g>`;
  }
  return out;
}

const GROUND: Record<Terrain, (r: () => number) => string> = { compost, glasshouse, bramble, pond };

/** The ground of one plot, seen from above. */
export const groundPrint = (terrain: Terrain, seed: number): string =>
  once(`g${terrain}${seed}`, () => uri(W, H, GROUND[terrain](seeded(seed * 97 + 11))));

/** The trodden path between the gardens. */
export const pathPrint = (): string => once('path', () => {
  const r = seeded(77);
  let out = '<rect width="1600" height="90" fill="#2a3a34"/>';
  for (const _ of range(120)) {
    const w = 22 + r() * 34;
    out += `<path transform="translate(${n(r() * 1600)} ${n(r() * 90)})" d="M0 0q${n(w / 2)} ${n(-9 - r() * 7)} ${n(w)} 0q${n(-w / 2)} ${n(11 + r() * 6)} ${n(-w)} 0z" fill="${['#3a4d45', '#33443d', '#4a5f55'][Math.floor(r() * 3)]}" stroke="#15221f" stroke-width="2.4"/>`;
  }
  return uri(1600, 90, out);
});

/** Something growing at the edge of a plot, standing up. 100 wide, 100 high, rooted at the bottom. */
export const sprigPrint = (terrain: Terrain, seed: number): string => once(`s${terrain}${seed}`, () => {
  const r = seeded(seed * 53 + 7);
  const blade = (x: number, h: number, lean: number, w: number, fill: string) =>
    `<path d="M${n(x - w)} 100Q${n(x + lean * 0.25)} ${n(100 - h * 0.6)} ${n(x + lean)} ${n(100 - h)}Q${n(x + lean * 0.35 + w)} ${n(100 - h * 0.5)} ${n(x + w)} 100z" fill="${fill}" stroke="#0a1514" stroke-width="1.6" stroke-linejoin="round"/>`;
  const tuft = (count: number, height: number, fills: string[]) =>
    range(count).map((i) => blade(12 + (76 * i) / Math.max(1, count - 1) + (r() - 0.5) * 8, height * (0.6 + r() * 0.5), (r() - 0.5) * 36, 3.4 + r() * 2, fills[i % fills.length]!)).join('');
  let out = '';
  if (terrain === 'pond') {
    for (const i of range(3)) {
      const x = 24 + i * 26 + (r() - 0.5) * 8;
      const h = 62 + r() * 30;
      const lean = (r() - 0.5) * 14;
      out += `<path d="M${n(x)} 100Q${n(x)} ${n(100 - h / 2)} ${n(x + lean)} ${n(100 - h)}" fill="none" stroke="#0a1514" stroke-width="6"/><path d="M${n(x)} 100Q${n(x)} ${n(100 - h / 2)} ${n(x + lean)} ${n(100 - h)}" fill="none" stroke="#6fae9a" stroke-width="3"/>`;
      out += `<rect x="${n(x + lean - 5)}" y="${n(100 - h - 2)}" width="10" height="26" rx="5" fill="#d39a66" stroke="#0a1514" stroke-width="2.2"/>`;
    }
    out += tuft(6, 46, ['#4d8f7d', '#6fae9a']);
  } else if (terrain === 'bramble') {
    for (const i of range(2)) {
      const flip = i ? -1 : 1;
      const x = i ? 78 : 22;
      out += `<g transform="translate(${x} 100) scale(${flip} 1)"><path d="M0 0Q6-${n(70 + r() * 14)} 52-${n(48 + r() * 18)}" fill="none" stroke="#0a1514" stroke-width="8"/><path d="M0 0Q6-${n(72)} 52-${n(56)}" fill="none" stroke="#a9629c" stroke-width="4.4"/><path d="M1-24l-11-6 12-3zM8-44l-9-10 14 2zM22-57l-2-13 9 9z" fill="#e093cf"/></g>`;
    }
    out += tuft(5, 34, ['#7b4a74', '#935c8a']);
  } else if (terrain === 'glasshouse') {
    out += `<path d="M26 98V60Q26 26 50 26T74 60V98z" fill="#2b6f79" fill-opacity=".75" stroke="#0a1514" stroke-width="7"/><path d="M26 98V60Q26 26 50 26T74 60V98z" fill="none" stroke="#c4eef3" stroke-width="3.4"/><circle cx="50" cy="20" r="6" fill="#c4eef3" stroke="#0a1514" stroke-width="2.4"/><path d="M36 82V60Q37 44 46 38" fill="none" stroke="#fff" stroke-opacity=".75" stroke-width="4" stroke-linecap="round"/><path d="M50 98Q50 78 44 68M50 88Q56 78 60 74" stroke="#9fe0b0" stroke-width="4" fill="none" stroke-linecap="round"/>`;
    out += tuft(4, 24, ['#4d8f7d', '#6fae9a']);
  } else {
    for (const [x, h, s] of [[34, 44, 1], [62, 30, 0.75]] as const) {
      out += `<g transform="translate(${x} 100) scale(${s})"><path d="M-6 0Q-3-${h / 2}-5-${h}H6Q4-${h / 2} 7 0z" fill="#f6eeda" stroke="#0a1514" stroke-width="2.6"/><path d="M-24-${h}Q-22-${h + 28} 0-${h + 28}T24-${h}Q0-${h - 8}-24-${h}z" fill="#d39a66" stroke="#0a1514" stroke-width="2.8"/><circle cx="-8" cy="-${h + 12}" r="3.6" fill="#f6eeda"/><circle cx="7" cy="-${h + 18}" r="3" fill="#f6eeda"/><circle cx="12" cy="-${h + 7}" r="2.6" fill="#f6eeda"/></g>`;
    }
    out += tuft(6, 34, ['#7f8f4a', '#9aa95c']);
  }
  return uri(100, 100, out, 'xMidYMax meet');
});

/** The allotments beyond the table: sheds, canes and fences against the night. */
export const horizonPrint = (): string => once('horizon', () => {
  const r = seeded(5);
  let out = '';
  for (const _ of range(46)) out += `<circle cx="${n(r() * 1600)}" cy="${n(r() * 150)}" r="${n(0.9 + r() * 1.7)}" fill="#f6eeda" fill-opacity="${n(0.25 + r() * 0.5)}"/>`;
  out += '<path d="M0 214Q200 168 420 204T860 190T1260 208T1600 182V320H0z" fill="#14292a"/>';
  const shed = (x: number, w: number, h: number, lit: boolean) => `<path d="M${x} 262V${262 - h}L${x + w * 0.46} ${262 - h * 1.5}L${x + w} ${262 - h}V262z" fill="#0d1c1c"/>${lit ? `<path d="M${x + w * 0.3} ${262 - h * 0.78}h${w * 0.22}v${h * 0.34}h-${w * 0.22}z" fill="#ffd45e" fill-opacity=".7"/>` : ''}`;
  const canes = (x: number) => [0, 1, 2, 3].map((i) => `<path d="M${x + i * 17} 262L${x + 34 - i * 5} 168" stroke="#0d1c1c" stroke-width="4"/>`).join('');
  const glass = (x: number) => `<path d="M${x} 262V214L${x + 52} 184L${x + 104} 214V262z" fill="#1a3a3d" stroke="#0d1c1c" stroke-width="5"/><path d="M${x + 26} 262V198M${x + 52} 262V184M${x + 78} 262V198M${x} 214H${x + 104}" stroke="#0d1c1c" stroke-width="4"/>`;
  out += shed(110, 100, 58, false) + canes(260) + glass(420) + shed(640, 78, 46, true) + canes(800) + canes(880) + shed(1010, 112, 62, false) + glass(1190) + canes(1350) + shed(1450, 90, 52, false);
  let fence = '';
  for (let x = -6; x < 1600; x += 24) {
    const h = 34 + r() * 9;
    fence += `M${x} 300V${n(290 - h)}l8-9 8 9V300z`;
  }
  out += `<path d="${fence}" fill="#0b1817"/><path d="M0 268H1600M0 284H1600" stroke="#0b1817" stroke-width="6"/>`;
  return uri(1600, 300, out, 'xMidYMax slice');
});
