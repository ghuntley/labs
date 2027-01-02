# Set-building helpers for Villa Straylight and the beach.
import math, random
import numpy as np
from tk import *
import straygeo as sg
from straygeo import tint, shade, fit, gem, bead, onto, gear, strand, stick, lump, shard, cloth_sheet, hanging, leafcard, card
import strayart as sa

BOXES = [f'sl_box{i}' for i in range(9)]


def look(s, **k):
    o = dict(env='bar', fog=('#0e0a08', 0.008, 0.6), vol=dict(d=0.008), rim=['#ffc080', 0.14], grime=0.25, grade=dict(bloom=0.07, contrast=1.08, vig=0.45, sat=1.0))
    for a, v in k.items():
        if isinstance(v, dict) and a in o: o[a] = {**o[a], **v}
        else: o[a] = v
    s.mood('room', **o)


def dim(s, k, c=None):
    for L_ in s.lights:
        L_['i'] *= k
        if c is not None: L_['c'] = c
    s.emitk *= k


def curiowall(s, x0, x1, y0, y1, z=0.0, names=BOXES, gap=0.04, k=1.0, skip=None, depth=0.12, lod=0):
    """Pack shadow boxes over a stretch of the current wall."""
    R = s.R; y = y0; out = []
    while y < y1 - 0.3:
        x = x0 + R.uniform(0, 0.1); rh = 0
        while x < x1 - 0.3:
            n = R.choice(names); sz = s.size(n); f = k * R.uniform(0.85, 1.2); w, h = sz[0] * f, sz[1] * f
            if x + w > x1: f *= (x1 - x) / w; w, h = sz[0] * f, sz[1] * f
            if f < 0.6 * k: break
            if y + h > y1: f *= (y1 - y) / h; w, h = sz[0] * f, sz[1] * f
            if f < 0.55 * k: x += 0.4; continue
            cx = x + w / 2
            if not (skip and skip(cx, y + h / 2, w, h)):
                out.append(s.put(n, cx, y + R.uniform(0, 0.04), z + R.uniform(0, depth), 0, f, lod=lod))
            x += w + gap * R.uniform(0.5, 2); rh = max(rh, h)
        y += (rh or 0.4) + gap
    return out


def fibre(s, pts, n=6, r=0.012, spread=0.08, cols=('#ff3040', '#3080ff', '#40ffa0', '#ffc060'), e=2.5, dark=0.5):
    """A loose bundle of glowing fibres through the points."""
    R = s.R; P = A(pts)
    for i in range(n):
        j = np.array([[R.uniform(-1, 1) for _ in range(3)] for _ in P]) * spread
        c = R.choice(cols); m = rubber('#15151a', 0.5) if R.random() < dark else Mat('plain', c, e=e, mode='pulse', x=round(R.uniform(0.05, 0.3), 2), z=1.0)
        s.tube(m, spline(P + j, 6), r * R.uniform(0.6, 1.4), 5, caps=False)


def contact(s, x, z, w, d=None, a=0.6, y=0.0, ry=0.0):
    """Soft darkening under something standing on the floor."""
    s.fdecal('blob', x, z, w, d or w, y=y + 0.004, ry=ry, a=a)


def candles(s, x, y, z, n=5, r=0.15, i=0.5, wax='#e0d4b8'):
    R = s.R; m = Mat('plain', wax, 0.5, x=0.8); f = lampglow('#ffa040', 12)
    for k in range(n):
        a = k * 2.4; d = r * math.sqrt((k + 0.5) / n); px, pz = x + math.cos(a) * d, z + math.sin(a) * d; h = R.uniform(0.05, 0.25); rr = R.uniform(0.018, 0.035)
        s.cyl(m, px, y, pz, rr, h, 8, caps='t'); s.ball(f, px, y + h + 0.02, pz, 0.009, 6, sy=2.2)
    if i: s.lamp(x, y + 0.4, z, 1900, i, r=4, rad=0.1, key=False)


def embers(s, x, y, z, w, d=None, e=4.0):
    d = d or w; s.floor(sa.M('sl_embers', e=e, mode='add', z=1.0), x - w / 2, z - d / 2, x + w / 2, z + d / 2, y, uv=(0, 0, 1, 1))


def atlas(s, name, i, x, y, z, w, h, n=2, **k):
    c = k.pop('c', '#ffffff'); s.panel(sa.M(name, c, **k), x, y, z, w, h, 0, sa.sub(i, n, n))


def tapestry(s, name, i, x, y, w, h, z=0.05, n=2, c='#ffffff', rod=True):
    m = hanging(w, h, s.R.randrange(99), max(2, int(w * 2.5)), 0.025, ny=6, uv=sa.sub(i, n, n) if i is not None else (0, 0, 1, 1), sag=0.04, ragged=0.06)
    mat = sa.M(name, c, mode='cloth'); s.add(mat, m, T(x, y, z))
    if rod:
        s.rod(brass('#8a6a38', 0.4), (x - w / 2 - 0.08, y + 0.02, z), (x + w / 2 + 0.08, y + 0.02, z), 0.018, 6)
        for sx in (-1, 1): s.ball(brass('#8a6a38', 0.4), x + sx * (w / 2 + 0.1), y + 0.02, z, 0.035, 8)


def keep(s, *names, at=(0, -30, 0)):
    """Library pieces used nowhere else stay referenced, out of sight."""
    for n in names: s.put(n, *at, lod=3, lit='p', nocast=True, light=0)
