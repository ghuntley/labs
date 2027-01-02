"""Every hand prop, packed into assets/folk/props.glb.
Props are modelled upright here (+Y along the handle out of the thumb side, +Z toward the knuckles, origin in the fist)
and turned into the grip frame (+Z along the handle, +Y along the knuckles) on export."""
import sys, os, math
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../heroes/kit'))
from figure import *

WOOD, DWOOD, LWOOD, STEEL, IRON, GOLD, BRASS, LEATHER, PAPER = '#7a5434', '#4a3020', '#a8845a', '#b4b8be', '#55565a', '#d0a848', '#b08a40', '#5a3620', '#e2d4b0'
PROPS = {}
rng = np.random.default_rng(5)


def prop(name, mode=None, **meta):
    def deco(fn): PROPS[name] = (fn, dict(meta, **({'mode': mode} if mode else {}))); return fn
    return deco


# ------------------------------------------------------------------ helpers
def C(m, col, mat='plain'): return m.paint(col, mat)


def turn(prof, col, mat='plain', n=16, at=(0, 0, 0), sz=1.0, smooth_=0, R=None, sharp=0):
    """Lathe about Y. prof runs bottom to top on the outside."""
    P = A(prof)
    if smooth_: P = spline(P, per=smooth_); P[:, 0] = np.maximum(P[:, 0], 0)
    m = lathe(P, n, sz=sz)
    if sharp: m = m.flat(sharp)
    return C(m.tf(R, at), col, mat)


def rod(a, b, r, col, mat='wood', n=8, r2=None, caps=True):
    return C(sweep(np.array([a, b], float), [r, r if r2 is None else r2], n, caps=(0.3, 0.3) if caps else False), col, mat)


def tube(pts, r, col, mat='plain', n=6, per=4, closed=False, **kw):
    P = A(pts); Cc = spline(P, per=per, closed=closed) if per > 1 and len(P) > 2 else P
    if not np.isscalar(r) and len(r) == len(P) and len(Cc) != len(P): r = np.interp(np.linspace(0, len(P) - 1, len(Cc)), np.arange(len(P)), r)
    return C(sweep(Cc, r, n, closed=closed, **kw), col, mat)


def box(c, h, col, mat='wood', r=0.006, R=None, n=1): return C(rbox(c, h, r, n, R), col, mat)
def orb(c, r, col, mat='plain', n=12, m=None, R=None): return C(ball(c, r, n, m, R), col, mat)
def hoop(c, R1, r, col, mat='metal', n=20, k=6, R=None, sy=1.0):
    t = np.arange(n) / n * TAU
    return C(sweep(np.stack([np.cos(t) * R1, 0 * t, np.sin(t) * R1 * sy], 1), r, k, closed=True).tf(R, c), col, mat)


def slab2(pts, th, col, mat='metal', bevel=0.003, at=(0, 0, 0), R=None, holes=()):
    """Extruded outline drawn in (z, y): the plane of a blade, thickness along X."""
    m = extrude(A(pts), th, bevel, holes=holes)
    m.tf(np.array([[0, 0, -1], [0, 1, 0], [1, 0, 0]], float))
    return C(m.tf(R, at), col, mat)


def blade(y0, y1, w, th, col=STEEL, tip=0.15, taper=0.8, fuller=True, n=10):
    """Double-edged blade with a diamond section, edges along Z."""
    t = np.linspace(0, 1, n); y = y0 + (y1 - y0) * t
    ww = w * (1 - (1 - taper) * t) * np.where(t > 1 - tip, np.clip((1 - t) / tip, 0.02, 1) ** 0.8, 1)
    tt = th * (1 - 0.5 * t) * np.where(t > 1 - tip, np.clip((1 - t) / tip, 0.1, 1), 1)
    sec = A([(0, 1), (0.7, 0.35), (0.55 if fuller else 1, 0), (0.7, -0.35), (0, -1), (-0.7, -0.35), (-0.55 if fuller else -1, 0), (-0.7, 0.35)])
    G = np.stack([sec[None, :, 0] * tt[:, None], np.broadcast_to(y[:, None], (n, 8)), sec[None, :, 1] * ww[:, None]], -1)
    m = grid(G, close_u=True, cap0=True, cap1=True).outward((0, (y0 + y1) / 2, 0)).flat(30)
    C(m, col, 'metal'); m.shade(0.75 + 0.35 * np.clip(np.abs(m.v[:, 2]) / w, 0, 1))
    return m


def wrap(y0, y1, r, col=LEATHER, turns=8):
    t = np.linspace(0, turns * TAU, turns * 8); y = np.linspace(y0, y1, len(t))
    return join([rod((0, y0, 0), (0, y1, 0), r, hexc(col) * 0.8, 'leather', 10), C(sweep(np.stack([np.cos(t) * r, y, np.sin(t) * r], 1), (y1 - y0) / turns * 0.45, 4), col, 'leather')])


def shaft(y0, y1, r, col=WOOD, r2=None, n=10, wob=0.0, k=8):
    t = np.linspace(0, 1, k); y = y0 + (y1 - y0) * t
    Cc = np.stack([wob * np.sin(t * 7 + 1), y, wob * np.sin(t * 5 + 2)], 1)
    m = C(sweep(Cc, r + ((r2 or r) - r) * t, n, caps=(0.4, 0.4)), col, 'wood')
    return m.shade(0.9 + 0.15 * noise(m.v * [30, 4, 30], 2))


def petal(c, d, nrm, L, W, col, lift=0.2, mat='plain', n=4):
    d = unit(d); nrm = unit(nrm); c = A(c)
    Cc = np.array([c, c + d * L * 0.35 + nrm * L * lift * 0.3, c + d * L * 0.7 + nrm * L * lift * 0.6, c + d * L + nrm * L * lift])
    m = C(sweep(Cc, [W * 0.3, W, W * 0.8, W * 0.1], n, up=nrm, ry=max(W * 0.12, 0.0015), caps=(False, 0.5)), col, mat)
    m.a['ao'] = 0.55 + 0.45 * m['t']; return m


def bloom(c, nrm, r, col, mid='#e8b020', k=6, layers=1, cup=0.3):
    F = look(nrm); out = [orb((0, 0, r * 0.1), (r * 0.3, r * 0.3, r * 0.2), mid, n=8, m=5)]
    for l in range(layers):
        for i in range(k):
            a = (i + 0.5 * l) / k * TAU
            out.append(petal((0, 0, 0), (math.cos(a), math.sin(a), 0), (0, 0, 1), r * (1 - 0.3 * l), r * min(0.45, 2.2 / k), hexc(col) * rng.uniform(0.92, 1.05) * (1 - 0.08 * l), cup + 0.5 * l))
    return join(out).tf(F, c)


def leafm(c, d, nrm, L, col='#4c7a2c', W=0.3): return petal(c, d, nrm, L, L * W, col, -0.15)


def sheet2(G, col, mat='linen', th=0.003):
    m = C(grid(G), col, mat); return m.solid(th)


def grime(m, amt=0.1, f=12): return m.shade(1 + amt * noise(m.v * f, 2))


# ------------------------------------------------------------------ arms
@prop('sword')
def sword():
    g = tube([(0, 0.1, -0.12), (0, 0.085, -0.06), (0, 0.08, 0), (0, 0.085, 0.06), (0, 0.1, 0.12)], [0.012, 0.014, 0.02, 0.014, 0.012], BRASS, 'gold', 8)
    return [blade(0.09, 0.92, 0.03, 0.007), wrap(-0.09, 0.07, 0.016), g, orb((0, 0.1, 0.125), 0.016, BRASS, 'gold', 8), orb((0, 0.1, -0.125), 0.016, BRASS, 'gold', 8),
            orb((0, -0.115, 0), (0.02, 0.03, 0.03), BRASS, 'gold', 12), rod((0, 0.065, 0), (0, 0.08, 0), 0.02, BRASS, 'gold')]


@prop('dagger')
def dagger():
    return [blade(0.07, 0.36, 0.022, 0.006, tip=0.35, taper=0.7), wrap(-0.06, 0.06, 0.014, turns=6), tube([(0, 0.08, -0.06), (0, 0.065, 0), (0, 0.08, 0.06)], [0.008, 0.014, 0.008], BRASS, 'gold'), orb((0, -0.075, 0), 0.02, BRASS, 'gold', 10)]


@prop('spear', mode='pole')
def spear():
    out = [shaft(-1.0, 1.05, 0.018), turn([(0.018, 0.98), (0.024, 1.0), (0.022, 1.1), (0.012, 1.14), (0, 1.15)], IRON, 'metal', 10), blade(1.12, 1.45, 0.04, 0.012, tip=0.7, taper=1.0, fuller=False),
           turn([(0, -1.06), (0.02, -1.0), (0.021, -0.94), (0, -0.94)], IRON, 'metal', 10), wrap(-0.08, 0.08, 0.02, turns=6)]
    # pennant
    u, v = np.meshgrid(np.linspace(0, 1, 8), np.linspace(0, 1, 4))
    G = np.stack([0.02 * np.sin(u * 7), 0.97 - v * 0.16 * (1 - u * 0.9) - 0.08 * u * 0.9 - 0.03 * u, -0.02 - u * 0.32], -1)
    f = sheet2(G, '#2a4a8a', 'cloth'); f.tint('#d0c8b0', (f['t'] > 0.5) * 1.0); out.append(f)
    return out


@prop('axe')
def axe():
    head = [(0.0, 0.50), (0.06, 0.52), (0.13, 0.47), (0.19, 0.40), (0.225, 0.50), (0.235, 0.60), (0.225, 0.70), (0.19, 0.80), (0.13, 0.72), (0.06, 0.68), (0.0, 0.70)]
    b = slab2(head, 0.022, STEEL, 'metal', 0.008); b.v[:, 0] *= 1.3 - 0.9 * sstep(0.05, 0.23, b.v[:, 2]); b.a.pop('n', None)
    b.shade(0.7 + 0.4 * sstep(0.1, 0.23, b.v[:, 2]))
    b2 = b.copy().tf(rot(0, 180, 0))
    return [shaft(-0.25, 0.78, 0.022, DWOOD), wrap(-0.12, 0.12, 0.025, turns=8), b, b2, turn([(0.03, 0.48), (0.036, 0.5), (0.036, 0.7), (0.03, 0.72), (0.015, 0.74), (0, 0.86)], IRON, 'metal', 10), orb((0, -0.26, 0), 0.03, IRON, 'metal', 8)]


@prop('pitchfork', mode='pole')
def pitchfork():
    out = [shaft(-0.9, 0.75, 0.018, LWOOD, wob=0.004), turn([(0.02, 0.68), (0.024, 0.7), (0.016, 0.8), (0, 0.81)], IRON, 'metal', 10),
           tube([(-0.11, 0.9, 0), (-0.09, 0.82, 0), (0, 0.79, 0), (0.09, 0.82, 0), (0.11, 0.9, 0)], 0.009, IRON, 'metal')]
    for x in (-0.11, -0.037, 0.037, 0.11): out.append(tube([(x, 0.81 if abs(x) < 0.1 else 0.88, 0), (x, 1.0, 0.005), (x, 1.15, 0.04)], [0.008, 0.007, 0.002], IRON, 'metal'))
    return out


@prop('shield', mode='shield')
def shield():
    # authored facing +Z; turned to face outward from the arm at export
    t = np.linspace(0, 1, 12)
    right = np.stack([0.27 * np.where(t < 0.4, 1, np.cos((t - 0.4) / 0.6 * math.pi / 2) ** 0.8), 0.3 - 0.68 * t], 1)
    rows, cols = 12, 12; u = np.linspace(-1, 1, cols)
    G = np.stack([right[:, 0][:, None] * u[None], np.broadcast_to(right[:, 1][:, None], (rows, cols)), 0.06 * (1 - u[None] ** 2) * np.ones((rows, 1)) + 0.05], -1)
    m = grid(G).outward((0, 0, -1))
    back = m.copy().flip(); back.v[:, 2] -= 0.02; C(back, WOOD, 'wood')
    # four crisp quarters
    quads = []
    for i, (r0, r1) in enumerate(((0, 5), (5, 11))):
        for j, (c0, c1) in enumerate(((0, 6), (6, 11))):
            Q = G[r0:r1 + 1, c0:c1 + 1].copy(); Q[..., 0] = np.linspace([-1, 0][j], [0, 1][j], c1 - c0 + 1)[None] * right[r0:r1 + 1, 0][:, None]
            uu = Q[..., 0] / np.maximum(right[r0:r1 + 1, 0][:, None], 1e-4); Q[..., 2] = 0.06 * (1 - uu ** 2) + 0.05
            quads.append(grime(C(grid(Q).outward((0, 0, -1)), '#2a4a8a' if (i + j) % 2 else '#d8d4c8', 'wood'), 0.08))
    edge = np.concatenate([G[0], G[1:, -1], G[-2::-1, 0]])
    out = quads + [back, C(sweep(edge, 0.016, 6, closed=True), STEEL, 'metal'), orb((0, 0.02, 0.11), (0.06, 0.06, 0.035), GOLD, 'gold'), rod((0, -0.07, 0), (0, 0.07, 0), 0.015, LEATHER, 'leather')]
    for y in (-0.07, 0.07): out.append(rod((0, y, 0), (0, y, 0.09), 0.01, LEATHER, 'leather'))
    return out


@prop('crossbow', mode='gun')
def crossbow():
    # authored with +Z forward and +Y up
    out = [box((0, 0.03, 0.2), (0.025, 0.03, 0.36), WOOD, r=0.01), box((0, 0.0, -0.2), (0.025, 0.05, 0.1), WOOD, r=0.012, R=rot(-8, 0, 0)), box((0, -0.03, 0.0), (0.018, 0.05, 0.025), DWOOD, R=rot(15, 0, 0)),
           box((0, 0.062, 0.3), (0.008, 0.004, 0.25), IRON, 'metal', 0.002)]
    xs = np.linspace(-0.36, 0.36, 13); arc = np.stack([xs, 0.04 + 0 * xs, 0.52 - 0.14 * (xs / 0.36) ** 2], 1)
    out.append(C(sweep(arc, 0.018 - 0.01 * np.abs(xs) / 0.36, 6), IRON, 'metal'))
    out.append(tube([arc[0], (0, 0.07, 0.12), arc[-1]], 0.003, '#d8ccb0', 'rope', 4, per=1))
    out.append(rod((0, 0.075, 0.12), (0, 0.075, 0.52), 0.006, LWOOD, n=6)); out.append(rod((0, 0.075, 0.52), (0, 0.075, 0.57), 0.012, STEEL, 'metal', 6, 0.001))
    out.append(hoop((0, 0.03, 0.6), 0.05, 0.007, IRON, n=12, k=4)); out.append(rod((0, 0.0, 0.1), (0, -0.06, -0.1), 0.006, IRON, 'metal', 5))
    return out


@prop('bow')
def bow():
    t = np.linspace(-1, 1, 21); y = t * 0.7; z = -0.16 * np.abs(t) ** 1.6 + 0.04 * sstep(0.8, 1, np.abs(t))
    Cc = np.stack([0 * t, y, z], 1)
    return [C(sweep(Cc, 0.02 - 0.012 * np.abs(t), 8, up=(0, 0, 1), ry=0.014 - 0.007 * np.abs(t)), '#6a4426', 'wood'), wrap(-0.06, 0.06, 0.021, turns=6), rod(Cc[1], Cc[-2], 0.0025, '#e0d8c0', 'rope', 4)]


@prop('arrow')
def arrow():
    out = [rod((0, -0.35, 0), (0, 0.38, 0), 0.005, LWOOD, n=6), turn([(0.006, 0.37), (0.016, 0.38), (0, 0.44)], STEEL, 'metal', 4, sharp=30)]
    for i in range(3):
        out.append(slab2([(0.004, -0.33), (0.022, -0.34), (0.02, -0.26), (0.004, -0.21)], 0.002, '#c83a2a' if i else '#e8e0d0', 'feather', 0, R=rot(0, i * 120, 0)))
    return out


# ------------------------------------------------------------------ tools and household
@prop('torch', flame=(0, 0.5, 0))
def torch():
    head = turn([(0.02, 0.32), (0.04, 0.36), (0.05, 0.42), (0.048, 0.48), (0.03, 0.52), (0, 0.53)], '#3a2c22', 'cloth', 12, smooth_=2)
    head.v[:, [0, 2]] *= (1 + 0.1 * noise(head.v * 40, 2))[:, None]; head.tint('#1a1410', sstep(0.4, 0.5, head.v[:, 1]))
    emb = orb((0, 0.515, 0), (0.035, 0.02, 0.035), '#2a1a14', 'plain', 10)
    return [shaft(-0.2, 0.4, 0.02, DWOOD, 0.026, wob=0.004), head, emb, wrap(0.34, 0.42, 0.045, '#6a5a40', 4)]


@prop('rolling_pin')
def rolling_pin():
    return [turn([(0, -0.08), (0.016, -0.075), (0.018, 0.0), (0.015, 0.06), (0.035, 0.08), (0.038, 0.1), (0.038, 0.42), (0.035, 0.44), (0.015, 0.46), (0.018, 0.52), (0.016, 0.58), (0, 0.59)], LWOOD, 'wood', 14)]


@prop('chair', mode='two')
def chair():
    # upright, centred between the hands
    out = [box((0, -0.05, 0), (0.22, 0.02, 0.21), WOOD, r=0.01)]
    for x in (-0.19, 0.19):
        out.append(rod((x, -0.5, 0.18), (x, -0.05, 0.18), 0.022, DWOOD)); out.append(rod((x, -0.5, -0.18), (x, 0.45, -0.2), 0.022, DWOOD))
        out.append(rod((x, -0.32, -0.18), (x, -0.32, 0.18), 0.013, DWOOD, n=6)); out.append(orb((x, 0.46, -0.2), 0.03, DWOOD, 'wood', 8))
    out.append(rod((-0.19, -0.36, 0.18), (0.19, -0.36, 0.18), 0.013, DWOOD, n=6))
    out.append(box((0, 0.36, -0.197), (0.2, 0.06, 0.015), WOOD)); out.append(box((0, 0.12, -0.187), (0.2, 0.025, 0.012), WOOD))
    for x in (-0.09, 0, 0.09): out.append(rod((x, 0.12, -0.187), (x, 0.32, -0.195), 0.012, WOOD, n=6))
    return out


def cup(r, h, col, mat, fill, handle=True, n=16):
    y0 = -h * 0.45; z = r + 0.035
    out = [turn([(0, y0), (r * 0.95, y0), (r, y0 + 0.01), (r * 0.92, y0 + h), (r * 0.8, y0 + h), (r * 0.8, y0 + h - 0.03), (0, y0 + h - 0.03)], col, mat, n, (0, 0, z), sharp=50),
           turn([(r * 0.82, y0 + h - 0.018), (0, y0 + h - 0.015)], fill, 'gloss', n, (0, 0, z))]
    if handle: out.append(tube([(0, y0 + h * 0.85, z - r * 0.85), (0, y0 + h * 0.85, 0.005), (0, 0, -0.008), (0, y0 + h * 0.2, 0.005), (0, y0 + h * 0.2, z - r * 0.9)], 0.011, col, mat, 8))
    return out


@prop('mug')
def mug(): return cup(0.045, 0.11, '#9a6a48', 'plain', '#4a2a18') + [hoop((0, 0.0, 0.08), 0.044, 0.004, '#d8c8a0', 'plain')]


@prop('tankard')
def tankard():
    r, h = 0.06, 0.17; z = r + 0.035; y0 = -h * 0.45
    out = cup(r, h, WOOD, 'wood', '#c88a20', n=14)
    for y in (0.15, 0.8): out.append(turn([(r * 1.0, y0 + h * y), (r * 1.05, y0 + h * y + 0.003), (r * 1.03, y0 + h * y + 0.02), (r * 0.95, y0 + h * y + 0.022)], IRON, 'metal', 14, (0, 0, z)))
    for i in range(7):
        a = i / 7 * TAU; out.append(orb((math.cos(a) * 0.03, y0 + h - 0.005, z + math.sin(a) * 0.03), 0.026, '#f0e8d0', 'plain', 8, 5))
    out.append(orb((0, y0 + h + 0.005, z), 0.035, '#f4ecdc', 'plain', 8, 5))
    return out


@prop('milk_glass')
def milk_glass():
    return [turn([(0, -0.06), (0.032, -0.06), (0.04, 0.08), (0.036, 0.08), (0.035, 0.06), (0, 0.06)], '#c8d4d8', 'gloss', 16, (0, 0, 0.02), sharp=50), turn([(0.036, 0.062), (0, 0.064)], '#f8f6f0', 'plain', 16, (0, 0, 0.02))]


@prop('broom', mode='pole')
def broom():
    # bristles down, below the hand
    b = turn([(0.0, -1.15), (0.16, -1.15), (0.15, -1.05), (0.08, -0.85), (0.035, -0.75), (0.02, -0.72)], '#c0a050', 'straw', 14, sz=0.5)
    b.v[:, 0], b.v[:, 2] = b.v[:, 2].copy(), b.v[:, 0].copy(); b.flip()
    out = [shaft(-0.8, 0.5, 0.017, LWOOD), b, hoop((0, -0.8, 0), 0.06, 0.01, '#7a2a20', 'rope', sy=1.6), hoop((0, -0.9, 0), 0.1, 0.008, '#7a2a20', 'rope', sy=1.6)]
    out[-2].tf(rot(0, 90, 0)); out[-1].tf(rot(0, 90, 0))
    return out


def spoonish(L, r, depth, col, mat):
    bowl = turn([(0, -depth), (r * 0.6, -depth * 0.8), (r, 0), (r * 0.93, 0.002), (r * 0.55, -depth * 0.7), (0, -depth * 0.88)], col, mat, 14, sz=1.3)
    bowl.tf(rot(0, 0, 90), (0, L, 0))
    return [rod((0, -0.08, 0), (0, L - r * 1.1, 0), 0.01, col, mat, 8, 0.008), bowl]


@prop('spoon')
def spoon(): return spoonish(0.3, 0.035, 0.015, LWOOD, 'wood')


@prop('ladle')
def ladle(): return spoonish(0.36, 0.055, 0.05, IRON, 'metal') + [hoop((0, -0.09, 0), 0.015, 0.004, IRON, n=10, k=4, R=rot(0, 0, 90))]


@prop('egg_pan', mode='level')
def egg_pan():
    c = (0, 0.36, 0)
    pan = turn([(0, -0.03), (0.12, -0.03), (0.15, 0.02), (0.143, 0.022), (0.115, -0.022), (0, -0.022)], '#2e2e30', 'metal', 20, sharp=50)
    parts = [pan]
    for dx, dz in ((-0.045, 0.02), (0.05, -0.03)):
        w = turn([(0.06, -0.022), (0.058, -0.016), (0, -0.014)], '#f6f2e6', 'gloss', 12); w.v[:, [0, 2]] *= (1 + 0.15 * np.sin(np.arctan2(w.v[:, 0], w.v[:, 2]) * 3 + dx * 50))[:, None]
        parts += [w.tf(t=(dx, 0, dz)), orb((dx, -0.012, dz), (0.022, 0.012, 0.022), '#f0a010', 'gloss', 10)]
    return [rod((0, -0.1, 0), (0, 0.22, 0), 0.016, DWOOD, n=8), join(parts).tf(rot(90, 0, 0), c)]


@prop('stick')
def stick(): return [shaft(-0.15, 0.7, 0.02, '#6a4a30', 0.014, 7, 0.015), rod((0, 0.4, 0), (0.01, 0.5, 0.08), 0.01, '#6a4a30', r2=0.005, n=6)]


@prop('branch')
def branch():
    out = [shaft(-0.2, 0.9, 0.03, '#5a4030', 0.015, 8, 0.03, 10)]
    for i, (y, a) in enumerate(((0.45, 0.3), (0.6, 2.5), (0.72, 4.2), (0.85, 1.2))):
        d = unit([math.cos(a) * 0.7, 0.8, math.sin(a) * 0.7]); p = A([0, y, 0]); e = p + d * 0.28
        out.append(rod(p, e, 0.013, '#5a4030', r2=0.005, n=6))
        for k in range(6): out.append(leafm(mix(p, e, 0.5 + 0.1 * k), unit(d + rng.normal(0, 0.6, 3)), unit(rng.normal(0, 1, 3) + [0, 1, 0]), 0.09, '#4a6a28' if k % 2 else '#5e7a30'))
    return out


@prop('rock')
def rock():
    m = ball((0, 0, 0), (0.07, 0.055, 0.065), 12, 8); m.v *= (1 + 0.25 * noise(m.v * 18, 2))[:, None]
    return [grime(C(m.tf(t=(0, 0.02, 0.02)), '#7a746c', 'stone'), 0.2, 30)]


@prop('cane', mode='hang')
def cane(): return [shaft(-0.85, 0.05, 0.014, DWOOD, 0.016), tube([(0, 0.04, 0), (0, 0.1, 0.02), (0, 0.11, 0.08), (0, 0.06, 0.11)], 0.016, DWOOD, 'wood', 8), orb((0, -0.85, 0), 0.016, BRASS, 'gold', 8)]


@prop('rope_end', mode='hang')
def rope_end():
    t = np.linspace(0, 1, 40); a = t * 3 * TAU
    coil = np.stack([0.01 * t * 3, 0.12 * np.cos(a) - 0.1, 0.1 * np.sin(a)], 1)
    return [C(sweep(coil, 0.012, 6), '#a88a58', 'rope'), tube([(0, 0.02, 0), (0, 0.1, 0.03), (0.02, 0.05, 0.12), (0.03, -0.3, 0.14)], 0.012, '#a88a58', 'rope')]


# ------------------------------------------------------------------ food
@prop('onion')
def onion():
    m = turn([(0, -0.06), (0.03, -0.055), (0.06, -0.03), (0.068, 0.0), (0.058, 0.035), (0.03, 0.06), (0.01, 0.085), (0.004, 0.11), (0, 0.115)], '#c8964a', 'gloss', 20, smooth_=3)
    a = np.arctan2(m.v[:, 0], m.v[:, 2]); m.tint('#8a5a2a', (0.5 + 0.5 * np.sin(a * 10)) * 0.5); m.tint('#e8d8b0', sstep(0.07, 0.1, m.v[:, 1]) * 0.6)
    out = [m] + [rod((0, -0.058, 0), (math.cos(i) * 0.015, -0.08, math.sin(i) * 0.015), 0.002, '#d8c8a0', 'plain', 3) for i in range(6)]
    return [join(out).tf(t=(0, 0.065, 0.02), s=1.15)]


@prop('apple')
def apple():
    m = turn([(0, -0.035), (0.025, -0.042), (0.042, -0.015), (0.044, 0.015), (0.03, 0.038), (0.01, 0.036), (0, 0.028)], '#b02a20', 'gloss', 16, smooth_=2)
    m.tint('#d8a040', sstep(0.0, 0.04, m.v[:, 0]) * 0.5)
    return [join([m, rod((0, 0.025, 0), (0.005, 0.06, 0), 0.003, DWOOD, n=5), leafm((0.004, 0.05, 0), (1, 0.3, 0), (0, 1, 0), 0.04)]).tf(t=(0, 0.06, 0.015), s=1.2)]


@prop('skewer', mode='food', bite=0.39)
def skewer():
    out = [rod((0, -0.1, 0), (0, 0.6, 0), 0.007, LWOOD, n=6, r2=0.004)]
    for i, y in enumerate((0.3, 0.39, 0.48)):
        r = orb((0, y, 0), (0.035, 0.05, 0.04), '#7a4a2a', 'leather', 10, 7); grime(r, 0.25, 40); out.append(r)
        out.append(tube([(0, y - 0.04, -0.02), (0.02, y - 0.1, -0.05), (0.0, y - 0.16, -0.04)], [0.006, 0.004, 0.002], '#a87a6a', 'skin', 5))
        for s in (1, -1): out.append(orb((s * 0.02, y + 0.04, 0.02), (0.012, 0.012, 0.004), '#a87a6a', 'skin', 6, 4))
    return out


@prop('drumstick', mode='food', bite=0.17)
def drumstick():
    m = turn([(0, 0.03), (0.018, 0.04), (0.03, 0.08), (0.055, 0.14), (0.058, 0.18), (0.04, 0.22), (0, 0.235)], '#a8602a', 'leather', 14, smooth_=2); grime(m, 0.2, 30)
    return [m, rod((0, -0.06, 0), (0, 0.05, 0), 0.012, '#e8dcc0', 'horn'), orb((0.01, -0.065, 0), 0.016, '#e8dcc0', 'horn', 8), orb((-0.01, -0.065, 0), 0.016, '#e8dcc0', 'horn', 8)]


@prop('cookie')
def cookie():
    out = [orb((0, 0.09, 0.03), (0.03, 0.03, 0.01), '#a8683a', 'cookie'), orb((0, 0.03, 0.03), (0.03, 0.04, 0.01), '#a8683a', 'cookie')]
    for s in (1, -1):
        out += [orb((s * 0.04, 0.05, 0.03), (0.025, 0.013, 0.009), '#a8683a', 'cookie', 8), orb((s * 0.018, -0.015, 0.03), (0.014, 0.025, 0.009), '#a8683a', 'cookie', 8), orb((s * 0.01, 0.095, 0.04), 0.005, '#ffffff', n=6, m=4), orb((0, 0.02 + s * 0.012, 0.04), 0.007, '#7a3aa0', 'gloss', 6, 4)]
    return out


@prop('web_candy', mode='food', bite=0.3)
def web_candy():
    out = [rod((0, -0.08, 0), (0, 0.25, 0), 0.008, LWOOD, n=6, r2=0.02)]
    m = ball((0, 0.3, 0), (0.11, 0.13, 0.11), 18, 12); m.v = (m.v - [0, 0.3, 0]) * (1 + 0.2 * noise(m.v * 14, 3))[:, None] + [0, 0.3, 0]
    C(m, '#e8e4ec', 'fur'); m.tint('#c8b8d8', sstep(-0.2, 0.4, noise(m.v * 10, 2)) * 0.6); out.append(m)
    for i in range(5):
        a = i * 1.3; out.append(orb((math.cos(a) * 0.11, 0.25 + 0.03 * i, math.sin(a) * 0.11), (0.012, 0.008, 0.008), '#2a3a2a', 'gloss', 6, 4))
    return out


# ------------------------------------------------------------------ paper
def writing(w, h, y0, z, lines=8, col='#5a4632'):
    out = []
    for i in range(lines):
        y = y0 + h * (0.8 - 0.6 * i / max(lines - 1, 1)); l = w * (0.36 if i % 4 != 3 else 0.22)
        q = grid(np.array([[[-w * 0.36, y - 0.003, z], [-w * 0.36 + 2 * l, y - 0.003, z]], [[-w * 0.36, y + 0.003, z], [-w * 0.36 + 2 * l, y + 0.003, z]]])).outward((0, y, z - 1))
        out.append(C(q, col))
    return out


def page_sheet(w, h, curl=0.01, col=PAPER):
    u, v = np.meshgrid(np.linspace(-0.5, 0.5, 6), np.linspace(0, 1, 6))
    G = np.stack([u * w, v * h, -curl * (u * 2) ** 2 - curl * v ** 2], -1)
    return C(grid(G).outward((0, h / 2, -1)), col, 'linen').solid(0.002)


@prop('page', mode='read')
def page(): return [page_sheet(0.2, 0.27)] + writing(0.2, 0.27, 0, 0.002)


@prop('book', mode='read')
def book():
    out = []
    for s in (1, -1):
        R = rot(0, -s * 20, 0); half = [box((s * 0.085, 0.12, -0.012), (0.085, 0.12, 0.006), '#6a1e1a', 'leather', 0.003), box((s * 0.08, 0.12, 0.004), (0.078, 0.112, 0.01), PAPER, 'linen', 0.003)]
        half += [w.tf(t=(s * 0.08, 0.01, 0)) for w in writing(0.15, 0.22, 0, 0.016, 7)]
        out.append(join(half).tf(R))
    return out


def scroll_(w, h, seal=False):
    out = [page_sheet(w, h, 0.004)] + writing(w, h, 0.02 if seal else 0, 0.002, 9)
    for y in (0, h):
        out.append(rod((-w / 2 - 0.005, y, -0.012), (w / 2 + 0.005, y, -0.012), 0.018, '#d4c49c', 'linen', 10))
        out.append(rod((-w / 2 - 0.04, y, -0.012), (w / 2 + 0.04, y, -0.012), 0.008, DWOOD, n=6))
        for s in (1, -1): out.append(orb((s * (w / 2 + 0.045), y, -0.012), 0.014, GOLD if seal else DWOOD, 'gold' if seal else 'wood', 8))
    if seal:
        out.append(orb((w * 0.25, 0.05, 0.006), (0.025, 0.025, 0.008), '#a01c1c', 'gloss', 12)); out.append(box((w * 0.25, -0.02, 0.004), (0.01, 0.06, 0.002), '#a01c1c', 'silk', 0.001))
        out.append(box((0, h - 0.035, 0.003), (w * 0.3, 0.008, 0.001), '#8a6a20', 'gold', 0.0005))
    return out


@prop('scroll', mode='read')
def scroll(): return scroll_(0.24, 0.3)


@prop('deed', mode='read')
def deed(): return scroll_(0.3, 0.4, True)


@prop('card', mode='sign')
def card():
    out = [box((0, 0.14, 0), (0.26, 0.14, 0.006), '#efe8d6', 'linen', 0.003)]
    for i, x in enumerate(np.linspace(-0.18, 0.18, 6)): out.append(box((x, 0.14, 0.007), (0.018, 0.055 if i % 2 else 0.065, 0.0015), '#2a2a3a', 'plain', 0.001))
    return out


@prop('handkerchief', mode='hang')
def handkerchief():
    # a square of cloth pinched by one corner, falling in soft folds
    t, u = np.meshgrid(np.linspace(0, 1, 12), np.linspace(-1, 1, 17), indexing='ij')
    w = 0.015 + 0.09 * np.sin(np.pi * np.clip(t * 0.85 + 0.05, 0, 1)) ** 0.8 * (1 - 0.5 * t)
    G = np.stack([u * w, 0.01 - t * 0.26 + 0.05 * u ** 2 * t, (0.006 + 0.022 * t) * np.sin(u * 7.5 + t * 2) + 0.02 * t * t], -1)
    m = C(grid(G).outward((0, -0.1, -1)), '#f2eee6', 'linen')
    edge = np.maximum(sstep(0.8, 0.95, np.abs(u)), sstep(0.88, 0.97, t)).ravel(); m.tint('#d89aa8', edge)
    m.a['ao'] = 0.8 + 0.2 * (0.5 + 0.5 * np.sin(u * 7.5 + t * 2)).ravel()
    return [m.solid(0.002), orb((0, 0.015, 0), 0.018, '#f2eee6', 'linen', 8)]


# ------------------------------------------------------------------ flowers
@prop('sunflower')
def sunflower():
    c = A([0, 0.5, 0.04]); n = unit([0, 0.35, 1]); F = look(n)
    disc = turn([(0.07, -0.01), (0.072, 0.0), (0.05, 0.015), (0, 0.022)], '#4a2a14', 'cookie', 18); disc.tint('#7a4a1a', sstep(0.03, 0.07, np.hypot(disc.v[:, 0], disc.v[:, 2])))
    head = [disc.tf(rot(90, 0, 0)), orb((0, 0, -0.015), (0.06, 0.06, 0.025), '#4c7a2c')]
    for l in range(2):
        for i in range(16):
            a = (i + 0.5 * l) / 16 * TAU
            head.append(petal((math.cos(a) * 0.055, math.sin(a) * 0.055, -0.004 * l), (math.cos(a), math.sin(a), 0), (0, 0, 1), 0.085 - 0.01 * l, 0.017, '#f0b010' if l else '#e89a10', 0.1 + 0.1 * l))
    return [tube([(0, -0.15, 0), (0, 0.2, 0), (0, 0.45, 0.0), c - n * 0.02], 0.011, '#4c7a2c'), join(head).tf(F, c), leafm((0, 0.2, 0), (1, 0.4, 0.2), (0, 1, 0.3), 0.14, W=0.35), leafm((0, 0.3, 0), (-1, 0.4, 0.3), (0, 1, 0.3), 0.12, W=0.35)]


@prop('flower')
def flower():
    return [tube([(0, -0.08, 0), (0.005, 0.1, 0), (0, 0.24, 0.02)], 0.005, '#4c7a2c', n=5), bloom((0, 0.25, 0.025), (0, 0.7, 0.7), 0.045, '#3a6ad8', k=5, layers=2, cup=0.5), leafm((0, 0.08, 0), (1, 0.6, 0), (0, 1, 0.5), 0.07)]


@prop('bouquet')
def bouquet():
    out = [turn([(0.015, -0.1), (0.025, 0.0), (0.03, 0.08), (0.1, 0.19), (0.095, 0.19), (0, 0.12)], '#f2ece0', 'lace', 14), turn([(0.028, 0.0), (0.032, 0.005), (0.034, 0.05), (0.03, 0.055)], '#e8a0b0', 'silk', 12),
           orb((0, 0.21, 0), (0.1, 0.07, 0.1), '#3e6a28', n=10, m=6)]
    cols = ['#f6f0e6', '#e88aa0', '#f6f0e6', '#c83a4a', '#f0c0c8']
    for i in range(14):
        a = i * 2.4; rr = 0.0 if i == 0 else (0.6 if i < 6 else 1.25); d = unit([math.cos(a) * rr, 1, math.sin(a) * rr])
        out.append(bloom(A([0, 0.19, 0]) + d * [0.11, 0.085, 0.11], d, 0.05, cols[i % 5], k=6, layers=2, cup=0.6))
    for i in range(10):
        a = i / 10 * TAU; out.append(leafm((math.cos(a) * 0.07, 0.18, math.sin(a) * 0.07), (math.cos(a), 0.3, math.sin(a)), (0, 1, 0), 0.11))
    for s in (1, -1): out.append(tube([(0, 0.03, 0.03), (s * 0.03, -0.05, 0.05), (s * 0.05, -0.16, 0.04)], 0.01, '#e8a0b0', 'silk', 4, up=(0, 0, 1), ry=0.002))
    return out


# ------------------------------------------------------------------ headwear
@prop('helmet', mode='hang')
def helmet():
    # hangs below the fist, which holds the crown
    c = (0, -0.2, 0)
    dome = turn([(0.17, -0.16), (0.18, -0.05), (0.185, 0.04), (0.16, 0.12), (0.1, 0.18), (0, 0.2)], STEEL, 'metal', 20, c, smooth_=2)
    inner = turn([(0, 0.1), (0.15, 0.05), (0.165, -0.16)], '#2a2a2c', 'metal', 14, c)
    out = [dome, inner, hoop((0, -0.36, 0), 0.172, 0.012, '#8a8c90'), box((0, -0.17, 0.175), (0.12, 0.012, 0.02), '#151515', 'plain', 0.004)]
    for x in (-0.08, -0.04, 0, 0.04, 0.08): out.append(box((x, -0.26, 0.178 - abs(x) * 0.25), (0.008, 0.035, 0.012), '#151515', 'plain', 0.003))
    out.append(tube([(0, -0.1, 0.16), (0, -0.01, 0.05), (0, -0.01, -0.08), (0, -0.12, -0.17)], 0.012, '#8a8c90', 'metal'))
    return out


@prop('crown')
def crown():
    r = 0.1; out = [turn([(r, 0), (r + 0.008, 0.005), (r + 0.01, 0.05), (r + 0.004, 0.055), (r - 0.004, 0.05), (r - 0.004, 0.005), (r, 0)], GOLD, 'gold', 24),
                    turn([(r - 0.005, 0.03), (r, 0.08), (r * 0.6, 0.13), (0, 0.14)], '#7a1030', 'velvet', 16, smooth_=2), orb((0, 0.155, 0), 0.018, GOLD, 'gold', 8)]
    for i in range(8):
        a = i / 8 * TAU; d = A([math.sin(a), 0, math.cos(a)])
        out.append(tube([d * r + [0, 0.05, 0], d * (r + 0.02) + [0, 0.1, 0], d * r * 0.6 + [0, 0.145, 0], [0, 0.15, 0]], 0.008, GOLD, 'gold', 5))
        out.append(orb(d * (r + 0.012) + [0, 0.028, 0], 0.012, '#b01828' if i % 2 else '#2a8a4a', 'gloss', 6, 4))
    return [join(out).tf(t=(0, 0.0, 0.1))]


@prop('tiara')
def tiara():
    a = np.linspace(-1.6, 1.6, 21); base = np.stack([np.sin(a) * 0.08, 0 * a, np.cos(a) * 0.09], 1)
    top = base + np.stack([0 * a, 0.01 + 0.06 * np.exp(-(a / 0.5) ** 2) * (0.7 + 0.3 * np.cos(a * 12)), 0 * a], 1)
    out = [C(sweep(base, 0.005, 6), GOLD, 'gold'), C(sweep(top, 0.004, 6), GOLD, 'gold'), orb(top[10], 0.01, '#3a8a5a', 'gloss', 8)]
    for i in range(4, 17, 3): out.append(rod(base[i], top[i], 0.003, GOLD, 'gold', 4))
    return [join(out).tf(t=(0, 0.02, 0.0))]


# ------------------------------------------------------------------ lights and magic
@prop('candle', flame=(0, 0.2, 0.06))
def candle():
    z = 0.06
    return [turn([(0, -0.03), (0.06, -0.03), (0.07, -0.015), (0.065, -0.012), (0.02, -0.02), (0.022, 0.01), (0, 0.01)], BRASS, 'gold', 16, (0, 0, z)),
            turn([(0.016, 0.0), (0.016, 0.17), (0.012, 0.18), (0, 0.175)], '#efe6cc', 'plain', 12, (0, 0, z)), rod((0, 0.17, z), (0, 0.195, z), 0.002, '#201810', 'plain', 4),
            hoop((0, -0.01, 0.0), 0.022, 0.005, BRASS, 'gold', 12, 5, rot(0, 0, 90))]


@prop('earwax_candle', flame=(0, 0.2, 0))
def earwax_candle():
    m = turn([(0, -0.06), (0.025, -0.06), (0.027, 0.05), (0.024, 0.15), (0.02, 0.18), (0, 0.175)], '#c89a30', 'gloss', 12, smooth_=2)
    m.v[:, [0, 2]] *= (1 + 0.15 * noise(m.v * 40, 2))[:, None]
    return [m, rod((0, 0.17, 0), (0, 0.195, 0), 0.002, '#201810', 'plain', 4)]


@prop('lantern', mode='hang', flame=(0, -0.2, 0))
def lantern():
    out = [hoop((0, -0.03, 0), 0.035, 0.005, IRON, n=12, k=4, R=rot(90, 0, 0)), turn([(0.09, -0.12), (0.03, -0.08), (0.01, -0.065), (0, -0.065)], IRON, 'metal', 6, sharp=40),
           turn([(0, -0.3), (0.085, -0.3), (0.09, -0.28), (0, -0.28)], IRON, 'metal', 6, sharp=40), turn([(0.07, -0.28), (0.07, -0.12)], '#ffc060', 'glow', 6, sharp=40)]
    for i in range(6):
        a = i / 6 * TAU; x, z = math.sin(a) * 0.078, math.cos(a) * 0.078; out.append(rod((x, -0.29, z), (x, -0.11, z), 0.006, IRON, 'metal', 4))
    return out


@prop('wand')
def wand():
    st = extrude(star(0.06, 0.026, 5), 0.015, 0.005, c=(0, 0.36, 0)); C(st, '#ffe080', 'glow')
    return [rod((0, -0.08, 0), (0, 0.32, 0), 0.008, '#e8e0f0', 'gloss', 8, 0.005), st]


# ------------------------------------------------------------------ music and odds
@prop('accordion', mode='two')
def accordion():
    out = []
    for s in (1, -1):
        out.append(box((s * 0.17, 0, 0), (0.045, 0.15, 0.1), '#8a1c1c', 'gloss', 0.015, n=2)); out.append(box((s * 0.125, 0, 0), (0.006, 0.152, 0.102), GOLD, 'gold', 0.003))
        for i in range(6): out.append(orb((s * 0.17, -0.1 + i * 0.04, 0.102), 0.011, '#f0ece0', 'gloss', 6, 4))
    for i in range(10):
        x = -0.11 + i * 0.0245; k = 1.0 if i % 2 else 0.9
        out.append(box((x, 0, 0), (0.012, 0.14 * k, 0.092 * k), '#2a2420' if i % 2 else '#d8ccb0', 'leather', 0.004))
    return out


@prop('pipe', mode='pipe')
def pipe():
    out = [rod((0, -0.15, 0), (0, 0.3, 0), 0.013, LWOOD, n=10, r2=0.011), turn([(0.011, 0.28), (0.02, 0.32), (0, 0.32)], LWOOD, 'wood', 10)]
    for i in range(6): out.append(orb((0, 0.02 + i * 0.04, 0.012), 0.005, '#201810', n=6, m=3))
    return out


@prop('mirror_hand')
def mirror_hand():
    t = np.arange(24) / 24 * TAU; ring = np.stack([np.cos(t) * 0.07, 0.2 + np.sin(t) * 0.09, 0 * t], 1)
    return [turn([(0, -0.08), (0.014, -0.07), (0.011, 0.05), (0.02, 0.11), (0, 0.12)], GOLD, 'gold', 10), C(sweep(ring, 0.01, 6, closed=True), GOLD, 'gold'),
            orb((0, 0.2, 0.002), (0.068, 0.088, 0.006), '#d0dce4', 'metal', 16), orb((0, 0.2, -0.006), (0.07, 0.09, 0.008), GOLD, 'gold', 16)]


@prop('key')
def key():
    return [hoop((0, 0, 0), 0.03, 0.007, BRASS, 'gold', 14, 6, rot(0, 0, 90)), rod((0, 0.03, 0), (0, 0.18, 0), 0.007, BRASS, 'gold', 8), box((0, 0.16, 0.02), (0.004, 0.008, 0.018), BRASS, 'gold', 0.002), box((0, 0.135, 0.015), (0.004, 0.006, 0.013), BRASS, 'gold', 0.002)]


@prop('toothbrush')
def toothbrush():
    out = [shaft(-0.08, 0.2, 0.012, '#6a4a30', 0.014, 7, 0.005)]
    for i in range(5): out.append(box((0, 0.12 + i * 0.018, 0.025), (0.012, 0.007, 0.015), '#c8b890', 'straw', 0.003))
    out.append(orb((0.005, 0.16, 0.045), (0.014, 0.04, 0.01), '#8aa040', 'gloss', 8))
    return out


@prop('telescope')
def telescope():
    return [turn([(0, -0.15), (0.02, -0.15), (0.02, -0.05), (0.026, -0.05), (0.026, 0.08), (0.033, 0.08), (0.035, 0.3), (0.03, 0.3), (0, 0.29)], BRASS, 'gold', 14, sharp=40),
            turn([(0.035, 0.12), (0.037, 0.125), (0.037, 0.26), (0.035, 0.265)], LEATHER, 'leather', 14), turn([(0.03, 0.295), (0, 0.3)], '#203040', 'gloss', 14)]


@prop('coin')
def coin(): return [turn([(0, -0.003), (0.025, -0.003), (0.025, 0.003), (0, 0.003)], GOLD, 'gold', 16, sharp=40).tf(rot(90, 0, 0), (0, 0.04, 0.02))]


@prop('sack_small', mode='hang')
def sack_small():
    m = turn([(0, -0.3), (0.08, -0.29), (0.12, -0.22), (0.11, -0.14), (0.04, -0.06), (0.025, -0.03), (0.05, 0.03), (0, 0.02)], '#a08a64', 'linen', 14, smooth_=2)
    m.v[:, [0, 2]] *= (1 + 0.12 * noise(m.v * 12, 2))[:, None]
    return [grime(m, 0.15), hoop((0, -0.035, 0), 0.03, 0.008, '#6a5030', 'rope', 12, 5)]


def string(L): return tube([(0, -0.05, 0), (0.01, L * 0.3, 0), (-0.01, L * 0.7, 0.01), (0, L, 0)], 0.0025, '#e8e0d0', 'rope', 4)


@prop('balloon_toad', mode='hang')
def balloon_toad():
    c = A([0, 0.85, 0]); b = orb(c, (0.2, 0.19, 0.2), '#6a7a3a', 'gloss', 18); b.tint('#c8c088', sstep(0.0, 0.15, b.v[:, 2]) * sstep(0.9, 0.8, b.v[:, 1]))
    out = [string(0.67), b]
    for s in (1, -1):
        out += [orb(c + [s * 0.08, 0.13, 0.1], 0.045, '#6a7a3a', 'gloss', 10), orb(c + [s * 0.085, 0.14, 0.13], 0.028, '#e8c040', 'gloss', 8), orb(c + [s * 0.088, 0.14, 0.155], (0.018, 0.008, 0.006), '#101010', 'gloss', 6, 4)]
        for y in (0.08, -0.1): out.append(tube([c + [s * 0.17, y, 0], c + [s * 0.25, y * 1.3, 0.02], c + [s * 0.28, y * 1.6, 0.04]], [0.025, 0.018, 0.022], '#6a7a3a', 'gloss'))
    out.append(tube([c + [-0.1, 0.03, 0.17], c + [0, 0.01, 0.2], c + [0.1, 0.03, 0.17]], 0.006, '#3a3a20'))
    return out


@prop('balloon_snake', mode='hang')
def balloon_snake():
    t = np.linspace(0, 1, 30); a = t * 2.2 * TAU
    Cc = np.stack([np.cos(a) * 0.16, 0.7 + t * 0.4, np.sin(a) * 0.16], 1); r = 0.02 + 0.045 * np.sin(np.pi * np.clip(t * 1.1, 0, 1)) ** 0.5
    m = C(sweep(Cc, r, 10), '#5a8a3a', 'gloss'); m.tint('#d8c040', (np.sin(m['t'] * 60) > 0.5) * 0.8)
    h = Cc[-1] + [0, 0.03, 0]
    return [tube([(0, -0.05, 0), (0.05, 0.35, 0), Cc[0]], 0.0025, '#e8e0d0', 'rope', 4), m, orb(h, (0.06, 0.05, 0.08), '#5a8a3a', 'gloss'), orb(h + [0.035, 0.03, 0.04], 0.015, '#f0e060', 'gloss', 6), orb(h + [-0.035, 0.03, 0.04], 0.015, '#f0e060', 'gloss', 6)]


# ------------------------------------------------------------------ export
# author (x, y, z) -> grip (-x, z, y)
GRIP = np.array([[-1, 0, 0], [0, 0, 1], [0, 1, 0]], float)
FRAMES = {
    None: GRIP,
    'two': np.eye(3),                                   # kept upright between the hands
    'gun': np.array([[-1, 0, 0], [0, -1, 0], [0, 0, 1]], float),   # forward +Z, top toward -Y
    'shield': np.array([[0, 0, -1], [-1, 0, 0], [0, 1, 0]], float),  # face toward -X (back of the left hand), top +Z
}


def build():
    M = Model('props'); M.bits = 14
    only = [a for a in sys.argv[sys.argv.index('--') + 1:]] if '--' in sys.argv else []
    for name, (fn, meta) in PROPS.items():
        if only and name not in only: continue
        m = merge(fn())
        ext = np.ptp(m.v, 0).max()
        occlude([m], ext * 0.15, 8, strength=0.7, floor=0.45)
        R = FRAMES.get(meta.get('mode'), GRIP); m.tf(R)
        kw = dict(meta)
        if 'flame' in kw: kw['flame'] = (R @ A(kw['flame'])).round(4).tolist()
        kw['lo'] = m.v.min(0).round(3).tolist(); kw['hi'] = m.v.max(0).round(3).tolist()
        M.add(m, 'body', name, lods=(0.4,), **kw)
    M.meta['classes'] = {'metal': {'rough': 0.35, 'scale': 6}, 'glow': {'glow': 1.6}, 'wood': {'scale': 6}}
    M.save(out_file('folk', 'props') + '.glb')


if __name__ == '__main__': build()
