"""Cuts board pieces out of the card icons.

For each creature and building it writes three aligned shapes to public/standees/:
  <id>-cut.svg   the cream card the piece is cut from: the outline, grown outwards
  <id>-body.svg  the coloured ink: the outline with its holes filled
  <id>-ink.svg   the original icon, for the dark lines on top
All three stand on the bottom edge of the same square, so the game can stack them.

Only needed when an icon changes:  pip install potracer scipy pillow cairosvg
                                   python3 scripts/cut-standees.py
"""
import io, json, re
from pathlib import Path

import cairosvg
import numpy as np
import potrace
from PIL import Image
from scipy import ndimage as nd

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'public' / 'standees'
PAD = 64  # room for the outline to grow into


def disk(r):
    y, x = np.ogrid[-r:r + 1, -r:r + 1]
    return x * x + y * y <= r * r


def smooth(mask, sigma=3.0):
    return nd.gaussian_filter(mask.astype(float), sigma) > 0.5


def trace(mask):
    d = []
    for curve in potrace.Bitmap(~mask).trace(turdsize=60, alphamax=1.1, opttolerance=0.6):
        p = lambda q: f'{q.x:.0f} {q.y:.0f}'
        d.append(f'M{p(curve.start_point)}')
        for s in curve.segments:
            d.append(f'L{p(s.c)}L{p(s.end_point)}' if s.is_corner else f'C{p(s.c1)} {p(s.c2)} {p(s.end_point)}')
        d.append('z')
    return ''.join(d)


def cut(card):
    source = (ROOT / 'public' / 'icons' / f'{card}.svg').read_text()
    png = cairosvg.svg2png(source.encode(), output_width=512, output_height=512)
    alpha = np.asarray(Image.open(io.BytesIO(png)).convert('RGBA'))[..., 3] > 127
    ink = np.pad(alpha, PAD)
    body = nd.binary_fill_holes(nd.binary_closing(ink, disk(11)))
    body = smooth(nd.binary_dilation(body, disk(4)))
    back = nd.binary_fill_holes(nd.binary_closing(nd.binary_dilation(body, disk(20)), disk(16)))
    back = smooth(back, 4)
    ys, xs = np.where(back)
    side = max(np.ptp(xs), np.ptp(ys)) + 4
    x0, y0 = (xs.min() + xs.max()) / 2 - side / 2, ys.max() + 2 - side
    box = f'{x0:.0f} {y0:.0f} {side:.0f} {side:.0f}'
    svg = lambda inner: f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{box}">{inner}</svg>\n'
    (OUT / f'{card}-cut.svg').write_text(svg(f'<path fill-rule="evenodd" d="{trace(back)}"/>'))
    (OUT / f'{card}-body.svg').write_text(svg(f'<path fill-rule="evenodd" d="{trace(body)}"/>'))
    paths = ''.join(re.findall(r'<path.*?/>', source, re.S))
    (OUT / f'{card}-ink.svg').write_text(svg(f'<g transform="translate({PAD} {PAD})">{paths}</g>'))


if __name__ == '__main__':
    OUT.mkdir(exist_ok=True)
    cards = json.loads((ROOT / 'src' / 'data' / 'cards.json').read_text())
    for card in cards:
        if card['type'] != 'spell':
            cut(card['id'])
            print(card['id'])
