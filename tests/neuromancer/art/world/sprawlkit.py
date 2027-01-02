# Building blocks for the Sprawl, hotel and Istanbul sets.
import math, random
import numpy as np
from tk import *
from tk import LK, lc
import art, bl, sprawlart


def shade(s, x, z, w, d, a=0.5, ry=0.0, y=0.0):
    """Soft contact shade under furniture."""
    s.fdecal('sp_soft', x, z, w, d, y=y, ry=ry, a=a)


def footgrime(s, x0, x1, h=0.5, a=0.5, z=0.0):
    """Dirt gathered along the foot of the current wall."""
    n = max(1, round((x1 - x0) / (h * 4))); w = (x1 - x0) / n
    for i in range(n): s.panel(art.dec('sp_edge', a), x0 + (i + 0.5) * w, h / 2, z + 0.004, w, h)


def talkkey(s, mark, off, c=3200, i=4, cone=55, y=1.4, **k):
    """A shaped key from the side onto a mark where people talk."""
    x, z = (s.mk(mark)[:2] if isinstance(mark, str) else mark)
    k.setdefault('vol', 0.0); k.setdefault('rad', 0.25)
    return s.key((x + off[0], off[1], z + off[2]), (x, y, z), c, i, cone, key=True, **k)


def graze(s, x0, x1, y, c=3000, i=2.0, out=0.25, down=True, n=None):
    """Light grazing down (or up) the current wall."""
    n = n or max(1, round((x1 - x0) / 1.2))
    for j in range(n):
        x = x0 + (j + 0.5) * (x1 - x0) / n
        s.spot((x, y, out), (0, -1 if down else 1, -0.18), c, i * LK, 70, 20, rad=0.04, key=False)


def outlook(s, name, x, y, w, dist=30, e=1.0, c='#ffffff', curve=1.4, fog=1.0):
    s.backdrop(name, x, y, -dist, w, 0, e, c, curve=curve, fog=fog)


def mist(s, x, y, z, w, h, c='#c0d8e8', e=0.3, ry=0.0, name='sp_mist'):
    s.panel(art.M(name, c, e=e, mode='add', z=1.0), x, y, z, w, h, ry)


# ------------------------------------------------------------------ architecture
def roundcorner(s, mat, x, z, sx, sz, r, h, y=0.0, n=10):
    """Fill an inside corner at (x, z) with a cove. sx, sz point into the room."""
    cx, cz = x + sx * r, z + sz * r
    a = np.linspace(0, PI / 2, n + 1)
    P = np.array([[(cx - sx * r * math.cos(t), yy, cz - sz * r * math.sin(t)) for t in a] for yy in (y, y + h)])
    m = grid(P); c = A((cx, y + h / 2, cz))
    if ((c - m.P) * m.N).sum() < 0: m = m.flip()
    s.add(mat, m, lit='lm')


def rib_arch(s, mat, hw, h, r, z, w=0.2, d=0.25, y0=0.0, x=0.0, n=8):
    """A portal rib across x with rounded shoulders, standing in the plane z."""
    path = [(-hw, y0)] + [(-hw + r - r * math.cos(t), h - r + r * math.sin(t)) for t in np.linspace(0, PI / 2, n)] + \
           [(hw - r + r * math.sin(t), h - r + r * math.cos(t)) for t in np.linspace(0, PI / 2, n)] + [(hw, y0)]
    P = [(x + a, b, z) for a, b in path]
    s.sweep(mat, rrect(d, w, min(d, w) * 0.3, 2), P, closed=True, up=(0, 0, 1), caps=False)


def flutes(s, mat, x0, x1, y0, y1, r=0.04, z=0.0, n=6):
    """Half-round reeding on the current wall."""
    k = max(1, int((x1 - x0) / (2 * r))); ms = []
    for i in range(k): ms.append(lathe([(r, y0), (r, y1)], n, -PI / 2, PI / 2).xf(T(x0 + (i + 0.5) * (x1 - x0) / k, 0, z)))
    s.add(mat, join(ms))


def slatwall(s, mat, x0, x1, y0, y1, w=0.05, gap=0.04, d=0.05, z=0.0, back=None, vary=0.0):
    if back is not None: s.quad(back, (x0, y0, z + 0.003), (x1 - x0, 0, 0), (0, y1 - y0, 0))
    k = max(1, int((x1 - x0) / (w + gap)))
    for i in range(k):
        x = x0 + (i + 0.5) * (x1 - x0) / k; dd = d * (1 + vary * math.sin(i * 0.7))
        s.box(mat, x - w / 2, y0, z, x + w / 2, y1, z + dd, 0.006, skip='z')


def niche(s, mat, x, y0, w, h, d=0.3, back=None, side=0.3, top=None, glowc=None, i=0.6, arch=False, e=1.0):
    """A recess built out from the current wall: a surround of depth d around an opening."""
    top = top or y0 + h + 0.3
    if arch:
        r = w / 2; sp = y0 + h - r
        arc_ = [(x + r * math.cos(a), sp + r * math.sin(a)) for a in np.linspace(0, PI, 15)]
        hole = [(x - r, y0)] + arc_[::-1] + [(x + r, y0)]
        s.ext(mat, [(x - r - side, 0), (x + r + side, 0), (x + r + side, top), (x - r - side, top)], d, holes=[hole], bev=0.015, caps='t')
        if back is not None: s.add(back, cap(hole, 0.01))
    else:
        s.box(mat, x - w / 2 - side, 0, 0, x - w / 2, top, d, 0.01, skip='z'); s.box(mat, x + w / 2, 0, 0, x + w / 2 + side, top, d, 0.01, skip='z')
        s.box(mat, x - w / 2, 0, 0, x + w / 2, y0, d, 0.01, skip='z'); s.box(mat, x - w / 2, y0 + h, 0, x + w / 2, top, d, 0.01, skip='z')
        if back is not None: s.quad(back, (x - w / 2, y0, 0.01), (w, 0, 0), (0, h, 0))
    if glowc is not None:
        yy = y0 + h - (w * 0.25 if arch else 0.05)
        s.spot((x, yy, d * 0.7), (0, -1, -0.1), glowc, i * LK * 1.5, 100, 40, key=False, rad=0.05)


def shoji(s, x, y0, w, h, z=0.05, frame=None, e=0.0, c='#ffd8a8', cols=3, rows=6, paper='#f0e6d0'):
    """A paper screen with a real timber lattice."""
    frame = frame or wood('#3a2818')
    pm = art.lit('sp_washi', e, c, z=1.0) if e else art.M('sp_washi', paper, x=0.6)
    s.panel(pm, x, y0 + h / 2, z, w, h)
    s.rectframe(frame, x, y0 + h / 2, w - 0.08, h - 0.08, 0.04, 0.04, z - 0.02, bev=0.004)
    ms = []
    for i in range(1, cols): ms.append(rbox(0.014, h - 0.08, 0.02).xf(T(x - w / 2 + w * i / cols, y0 + h / 2, z + 0.008)))
    for j in range(1, rows): ms.append(rbox(w - 0.08, 0.014, 0.02).xf(T(x, y0 + h * j / rows, z + 0.008)))
    if ms: s.add(frame, join(ms))


def blinds(s, x, y0, w, h, drop=0.6, z=0.05, c='#c8c4b8', tilt=0.6, step=0.06):
    m = paint(c, 0.5); n = int(h * drop / step); ms = []
    for j in range(n): ms.append(rbox(w, 0.004, step * 0.9).xf(xf(x, y0 + h - (j + 0.5) * step, z, rx=tilt)))
    ms.append(rbox(w, 0.04, 0.06).xf(T(x, y0 + h, z))); ms.append(rbox(w, 0.015, step).xf(T(x, y0 + h - n * step, z)))
    s.add(m, join(ms))


def sheers(s, x, w, h, c='#f0e8dc', a=0.35, z=0.15, y=0.0):
    m = drape(w, h, max(4, int(w * 6)), 0.05, nx=max(4, int(w * 6)) * 4, ny=4, seed=int(x * 10) & 63)
    s.add(glass(c, a, 0.9), m, T(x, y, z))


def ceilring(s, mat, x, z, y, rx, rz, drop=0.3, outer=None, c=3000, i=3, n=48, e=0.5):
    """A dropped ceiling with a rounded opening, hiding a strip of light."""
    a = np.linspace(0, TAU, n, endpoint=False); f = lambda v: np.sign(v) * np.abs(v) ** e
    hole = np.c_[x + f(np.cos(a)) * rx, z + f(np.sin(a)) * rz]
    x0, z0, x1, z1 = outer
    s.poly(mat, [(x0, z0), (x1, z0), (x1, z1), (x0, z1)], y - drop, [hole], down=True, lit='lm')
    ring = np.vstack([hole, hole[:1]])
    G = np.array([[(p[0], yy, p[1]) for p in ring] for yy in (y - drop, y)])
    m = grid(G); cc = A((x, y - drop / 2, z))
    if ((cc - m.P) * m.N).sum() < 0: m = m.flip()
    s.add(mat, m, lit='lm')
    if i:
        s.tube(lampglow(lc(c), 3), [(p[0] * 0.995 + x * 0.005, y - drop + 0.03, p[1] * 0.995 + z * 0.005) for p in hole], 0.015, 4, loop=True)
        s.wash((x, y - 0.08, z), rx * 1.4, rz * 1.4, (0, -1, 0), c, i, key=False)


def inlay(s, mat, pts, w=0.03, y=0.004, loop=True):
    """A flat strip let into the floor."""
    P = A(pts); P = np.vstack([P, P[:1]]) if loop else P
    for a, b in zip(P[:-1], P[1:]):
        d = b - a; L_ = np.linalg.norm(d)
        if L_ < 1e-4: continue
        n = A((-d[1], d[0])) / L_ * w / 2
        q = [a - n, b - n, b + n, a + n]; s.poly(mat, q, y)


def floorring(s, mat, x, z, r0, r1, y=0.004, n=64): s.add(mat, disc(r1, n, r0), T(x, y, z))


def ovalrug(s, name, x, z, w, d, c='#ffffff', e=0.6, edge='#5a4a40', ry=0.0):
    a = np.linspace(0, TAU, 48, endpoint=False); f = lambda v: np.sign(v) * np.abs(v) ** e
    o = np.c_[f(np.cos(a)) * w / 2, f(np.sin(a)) * d / 2]
    with s.at(x, 0, z, ry):
        s.slab(cloth(edge, 'carpet'), o * 1.03, 0.012, caps='t')
        m = cap(np.c_[o[:, 0], -o[:, 1]], 0.016); m.UV = np.c_[m.P[:, 0] / w + 0.5, m.P[:, 1] / d + 0.5]
        s.add(art.M(name, c, mode='cloth'), m, Rx(-PI / 2))


def picture(s, name, x, y, w, h, z=0.0, frame=None, light=0, c=3200, crop=True):
    """A canvas cropped to w x h."""
    ar = art.aspect(name); t = w / h; uv = (0, 0, 1, 1)
    if crop:
        if t > ar: k = ar / t; uv = (0, 0.5 - k / 2, 1, 0.5 + k / 2)
        else: k = t / ar; uv = (0.5 - k / 2, 0, 0.5 + k / 2, 1)
    fm = frame or paint('#1a1816', 0.4)
    s.box(fm, x - w / 2, y - h / 2, z, x + w / 2, y + h / 2, z + 0.03, 0.005, skip='z')
    s.rectframe(fm, x, y, w, h, 0.03, 0.045, z)
    s.panel(art.M(name), x, y, z + 0.033, w, h, 0, uv)
    if light: s.spot_at((x, y + h / 2 + 0.6, z + 0.9), (x, y, z), c, light * LK * 1.5, 75, inner=30, key=False)


def globecluster(s, x, y, z, top, n=7, R_=0.6, c=2700, i=4, r=0.11, spread=0.5, seed=1):
    R = random.Random(seed); s.cyl(brass('#a08050'), x, top - 0.03, z, R_ * 0.8, 0.03, 24)
    for k in range(n):
        a = k * 2.4; d = R_ * math.sqrt((k + 0.5) / n); px, pz, py = x + math.cos(a) * d, z + math.sin(a) * d, y + R.uniform(0, spread)
        rr = r * R.uniform(0.7, 1.3)
        s.rod(brass('#a08050'), (px, py, pz), (px, top, pz), 0.004, 4, caps=False); s.ball(lampglow(lc(c), 1.8), px, py, pz, rr, 14)
    if i: s.lamp(x, y + spread / 2, z, c, i, rad=R_ * 0.6)


def bottles(s, x0, x1, y, z, n=6, seed=0):
    R = random.Random(seed)
    for i in range(n): s.put(f'bottle{R.choice([0, 2, 3, 6, 7, 8, 9])}', x0 + (i + 0.5) * (x1 - x0) / n + R.uniform(-0.02, 0.02), y, z + R.uniform(-0.03, 0.03), R.uniform(0, 6), lod=0 if i % 2 else 1)


def glassshelf(s, x0, x1, y, d=0.25, c=2800, i=0.3):
    s.box(glass('#c0d0d0', 0.25), x0, y - 0.015, 0.01, x1, y, d, 0)
    s.led((x0 + 0.03, y - 0.02, 0.03), (x1 - 0.03, y - 0.02, 0.03), c, 2.5, 0.012, i=i, d=(0, 0.5, 1), key=False)


def cabinet(s, x0, x1, h, d, body, top=None, n=None, y0=0.1, handle=None, kind='door'):
    """Built-in cabinetry against the current wall."""
    top = top or body; n = n or max(1, round((x1 - x0) / 0.6)); w = (x1 - x0) / n
    s.box(paint('#141210', 0.8), x0 + 0.03, 0, 0, x1 - 0.03, y0, d - 0.06, 0, skip='z')
    s.box(body, x0, y0, 0, x1, h - 0.03, d - 0.02, 0.006, skip='z'); s.box(top, x0 - 0.01, h - 0.03, 0, x1 + 0.01, h, d + 0.01, 0.008)
    for i in range(n):
        a = x0 + i * w
        if kind == 'door':
            s.box(body, a + 0.006, y0 + 0.01, d - 0.02, a + w - 0.006, h - 0.04, d, 0.005, skip='z')
            if handle: s.box(handle, a + w / 2 - 0.08, h - 0.12, d, a + w / 2 + 0.08, h - 0.105, d + 0.02, 0.003)
        else:
            for j in range(3):
                b = y0 + 0.01 + j * (h - 0.05 - y0) / 3; hh = (h - 0.05 - y0) / 3
                s.box(body, a + 0.006, b + 0.005, d - 0.02, a + w - 0.006, b + hh - 0.005, d, 0.005, skip='z')
                if handle: s.box(handle, a + w / 2 - 0.08, b + hh / 2, d, a + w / 2 + 0.08, b + hh / 2 + 0.015, d + 0.02, 0.003)
