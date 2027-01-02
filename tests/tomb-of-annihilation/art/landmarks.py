"""Set pieces for particular places, modelled in Blender.
  blender -b --python landmarks.py -- [preview] [names]"""
import os, sys, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bl
import numpy as np
import fast_simplification
from scipy.spatial import cKDTree
import geo
from geo import norm, hexc
from kit import Model, export, SCALE
from pack import args
from sdf import Sculpt
from trees import crown, hangers, grow, along, UP
from props import V, ring, hoop, sculpt, skull, goblinhut, GOLD, IRON, OAK, WALNUT

REG = {}
def model(f): REG[f.__name__] = f; return f
ROPE = '#a89878'
def grey(c, k): return tuple(np.clip(hexc(c) * k, 0, 1))
def sstep(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def sheet(m, P, mat, col='#ffffff', uv=None, out=None, both=False, cols=None, keep=None, smooth=True):
    """A surface through a grid of points. `out` is a point the faces should look away from."""
    v, t, u = geo.grid(P)
    if out is not None: t = geo.outward(v, t, out)
    if keep is not None: t = t[keep(v[t].mean(1))]
    k = SCALE.get(mat, 1.0)
    if uv is None: m.raw((v, t, u), mat, col, cols=cols, smooth=smooth)
    else: m.raw((v, t, np.asarray(uv).reshape(-1, 2) / k), mat, col, uv='keep', cols=cols, smooth=smooth)
    if both: m.raw((v, t[:, ::-1], u if uv is None else np.asarray(uv).reshape(-1, 2) / k), mat, col, uv='box' if uv is None else 'keep', cols=cols, smooth=smooth)


def rock(m, sc, cell, tris, disp, mat='cragrock', col='#a8a090', paint=None, uvs=1.0):
    v, t = sc.mesh(cell, disp, pad=cell * 6)
    if len(t) > tris: v, t = fast_simplification.simplify(v.astype(np.float32), t.astype(np.int32), 1 - tris / len(t))
    v = np.asarray(v, float); t = np.asarray(t)
    cols = np.clip(paint(v, geo.seam_normals(v, t)), 0, 1) if paint else None
    m.raw((v, t, v[:, :2]), mat, col, cols=cols, uvs=uvs); return v, t


def strata(f=0.25, a=1.0, seed=2):
    return lambda p: geo.noise3(p * f, seed) * a + (np.abs(geo.noise3(p * f * 3, seed + 1)) - .3) * a * .5 + np.sin(p[:, 1] * 2.0 + geo.noise3(p * .2, 9) * 3) * a * .15


def rope(m, a, b, sag=0.0, r=0.025, col=ROPE, n=8):
    a, b = np.asarray(a, float), np.asarray(b, float)
    pts = [a + (b - a) * t - UP * sag * 4 * t * (1 - t) for t in np.linspace(0, 1, n if sag else 2)]
    m.tube(pts, r, 'plain', col, 4, caps=False)


def sail(m, c, w, h, belly=1.0, col='#e8dcc0', taper=0.85, stripe=None, n=14):
    """A square sail hanging from its head at c, bellied toward -z."""
    u, v = np.meshgrid(np.linspace(-1, 1, n), np.linspace(0, 1, n), indexing='ij')
    W = w / 2 * (taper + (1 - taper) * v)
    b = (1 - u ** 2) ** .7 * np.sin(np.minimum(v * 1.15, 1) * math.pi * .85) * belly
    P = np.stack([u * W, -v * h + (1 - u ** 2) * v ** 3 * h * .08, -b - np.sin(u * 9) * .03 * v], -1) + c
    base = np.tile(hexc(col), (n * n, 1)); U, Vv = u.ravel(), v.ravel()
    base *= (0.9 + 0.1 * (np.floor((U + 1) * 5) % 2))[:, None]  # sewn cloths
    base *= (1 - 0.18 * Vv ** 3)[:, None]
    if stripe: base[np.abs(Vv - .5) < .12] = hexc(stripe)
    sheet(m, P, 'cloth2', uv=np.stack([u * w / 2, v * h], -1), cols=base)
    for e in (P[0], P[-1], P[:, -1]): m.tube(e, .035, 'plain', ROPE, 4, caps=False)
    return P


def tri_sail(m, a, b, c, belly, col='#e8dcc0', n=10):
    a, b, c = (np.asarray(q, float) for q in (a, b, c)); nrm = norm(np.cross(b - a, c - a))
    u, v = np.meshgrid(np.linspace(0, 1, n), np.linspace(0, .98, n), indexing='ij')
    base = a + (b - a) * u[..., None]; P = base + (c - base) * v[..., None]
    P = P + nrm * (np.sin(u * math.pi) * np.sin(v * math.pi) * belly)[..., None]
    sheet(m, P, 'cloth2', col, uv=np.stack([u * np.linalg.norm(b - a), v * np.linalg.norm(c - a)], -1))


def hull(L, W, D, n=28, k=15, sheer=1.0, stern=.7, top=1.0):
    """Grid of a hull running along z, bow at -z. Returns points and a width function."""
    def width(z):
        t = np.asarray(z) / (L / 2)
        fore = np.clip(1 - (np.clip(-t - .2, 0, 1) / .8) ** 2, 0, 1) ** .65
        aft = 1 - (1 - stern) * (np.clip(t - .3, 0, 1) / .7) ** 1.5
        return W * fore * aft + .03
    z = np.linspace(-L / 2, L / 2, n); a = np.linspace(-1, 1, k); Z, A = np.meshgrid(z, a, indexing='ij')
    w = width(Z); t = Z / (L / 2); lift = sheer * t ** 2
    depth = D * (0.35 + 0.65 * np.sqrt(np.clip(w / W, 0, 1)))
    ang = A * math.pi / 2
    x = np.sign(A) * w * np.abs(np.sin(ang)) ** .6; y = top + lift - (depth + top) * np.cos(ang) ** 1.2
    return np.stack([x, y, Z], -1), width, (lambda zz: sheer * (np.asarray(zz) / (L / 2)) ** 2)


# ================================================================== at sea
@model
def sloop(m):
    """The sloop that carries the company across the bay. Deck at y=0, bow toward -z."""
    L, W = 30, 4.6
    P, width, lift = hull(L, W, 4.2, 40, 21, 1.3, .72, 1.05)
    uv = np.stack([P[..., 2], np.cumsum(np.linalg.norm(np.diff(P, axis=1, prepend=P[:, :1]), axis=-1), 1)], -1)
    cols = np.tile(hexc('#e0c8b0'), (P.shape[0] * P.shape[1], 1)); y = P[..., 1].ravel() - lift(P[..., 2].ravel())
    cols[y < -1.6] = hexc('#8a6a58'); cols[(y > -.7) & (y < -.1)] = hexc('#5aa0b0')
    sheet(m, P, 'planks', uv=uv, out=(0, 0, 0), cols=cols)
    Q = P.copy(); Q[..., 0] *= .96; Q[..., 1] += .05
    v, t, _ = geo.grid(Q); t = geo.outward(v, t, (0, 0, 0))[:, ::-1]; m.raw((v, t, uv.reshape(-1, 2) / 2), 'planks', '#c8b098', uv='keep')
    # transom
    e = P[-1]; m.prism([(p[0], p[1]) for p in e], .2, 'planks', '#c8b098', (0, 0, L / 2))
    for s in (0, -1):
        m.tube(P[:, s], .14, 'darkwood', seg=6); m.tube(P[:, 2 if s == 0 else -3] * [1.02, 1, 1], .09, 'darkwood', seg=5)
        for i in range(4, 38, 2): q = P[i, s]; m.box((q[0] * .95, .5 + lift(q[2]) * .5, q[2]), (.14, 1.0 + lift(q[2]), .18), 'darkwood')
    # deck
    z = np.linspace(-L / 2 + .6, L / 2 - .1, 30); u = np.linspace(-1, 1, 5); Z, U = np.meshgrid(z, u, indexing='ij')
    D = np.stack([U * width(Z) * .985, np.maximum(lift(Z) - .5, 0) * .8 + .0 * U, Z], -1)
    sheet(m, D, 'planks', '#f0e0d0', uv=np.stack([Z, U * W], -1), out=(0, -5, 0))
    # quarterdeck and helm
    qz = 9.5; qw = float(width(qz)) * .96
    m.box((0, .8, 12), (qw * 1.7, 1.6, 5), 'planks', '#d8c0a8'); m.box((0, 1.62, 12), (qw * 1.75, .1, 5.2), 'planks')
    m.box((0, .75, qz - .02), (1.1, 1.4, .08), 'darkwood')
    for g in (-1, 1):
        m.box((g * 1.6, .9, qz - .02), (.7, .5, .08), 'lamp', '#a06830', 0)
        for i in range(5): m.box((g * 2.9, .15 + i * .3, qz - 1.3 + i * .28), (.9, .08, .3), 'darkwood')
        for i in range(8): m.cyl((g * (.8 + i * .4), 1.65, qz + .05), .04, .8, 'wood', OAK, 6)
        m.box((g * 2.2, 2.48, qz + .05), (3.1, .08, .14), 'darkwood')
    m.box((0, 2.1, 11), (.2, .9, .3), 'darkwood'); hoop(m, V(0, 2.75, 11.2), .55, .04, 'wood', OAK, 'z', 20)
    for i in range(8): a = i * .785; m.tube([(0, 2.75, 11.2), (math.cos(a) * .72, 2.75 + math.sin(a) * .72, 11.2)], .025, 'wood', OAK, 4)
    for g in (-1, 1): m.cyl((g * 2.6, 1.6, 14), .06, 1.8, 'darkwood', seg=6); m.ball((g * 2.6, 3.55, 14), (.16, .22, .16), 'lamp', '#ffb060', 8); m.cyl((g * 2.6, 3.72, 14), .2, .2, 'bronze', seg=8, r2=.02)
    # bowsprit, capstan, hatch
    m.tube([(0, 1.6, -12), (0, 2.6, -16), (0, 4.2, -22)], [.25, .2, .1], 'wood', '#a07850', 8)
    m.lathe([(.5, 0), (.4, .2), (.32, .6), (.45, .8), (.45, .95), (0, .95)], (0, .25, -10.5), 'darkwood', seg=12)
    for i in range(6): a = i * 1.047; m.tube([(0, 1.05, -10.5), (math.cos(a) * 1.1, 1.05, -10.5 + math.sin(a) * 1.1)], .04, 'wood', OAK, 4)
    m.box((0, .12, -4.5), (2.2, .24, 2.6), 'darkwood'); m.box((0, .245, -4.5), (1.9, .02, 2.3), 'plain', '#0c0a08', 0)
    for i in range(8): m.box((-.84 + i * .24, .26, -4.5), (.07, .05, 2.3), 'wood', OAK, 0)
    for i in range(9): m.box((0, .27, -5.5 + i * .25), (1.9, .05, .07), 'wood', OAK, 0)
    # mast, yards and rigging
    mz = 4.5
    m.cyl((0, 0, mz), .38, 24, 'wood', '#a07850', 12, r2=.14); m.cyl((0, 0, mz), .5, .5, 'darkwood', seg=12)
    for y in (2, 5, 8, 11): m.cyl((0, y, mz), .4 - y * .01, .12, 'steel', IRON, 12)
    m.cyl((0, 14.5, mz), 1.3, .15, 'planks', seg=12); hoop(m, V(0, 15.5, mz), 1.25, .05, 'darkwood', '#ffffff', n=16)
    for p in ring(8, 1.25, 14.6): m.cyl(p + [0, 0, mz], .04, .9, 'darkwood', seg=4)
    for y, w, h in ((13.6, 11, 7.2), (21.5, 7.5, 5.6)):
        m.tube([(-w / 2 - .6, y, mz - .5), (0, y, mz - .5), (w / 2 + .6, y, mz - .5)], [.08, .17, .08], 'wood', '#a07850', 8)
        S = sail(m, V(0, y - .15, mz - .6), w, h, 1.6, '#efe4cc', .9, '#b04a30' if h > 6 else None)
        for g, e in ((-1, S[0, -1]), (1, S[-1, -1])): rope(m, e, (g * 4.2, 1.2, mz + 3.5)); rope(m, (g * w / 2, y, mz - .5), (g * 3.4, 2.2, 13))
    m.tube([(0, 26, mz), (0, 23, mz)], .06, 'darkwood', seg=5)
    u, v = np.meshgrid(np.linspace(0, 1, 10), np.linspace(-1, 1, 3), indexing='ij')
    sheet(m, np.stack([u * 3.5, 25.4 + v * .4 * (1 - u), mz + np.sin(u * 8) * .25 * u], -1), 'cloth2', '#c8a030', uv=np.stack([u * 3, v], -1))
    rope(m, (0, 22, mz), (0, 4.2, -22), r=.035); rope(m, (0, 14, mz), (0, 2.8, -16.5), r=.035); rope(m, (0, 23, mz), (0, 3, 14.5), r=.03)
    m.tube([(0, 3.0, -16.5), (0, 3.7, -19), (0, 4.3, -21.5)], [.1, .28, .08], 'linen', '#e0d4b8', 8)  # the jib is stowed
    for g in (-1, 1):
        feet = [V(g * 4.65, 1.0, mz + d) for d in (-.8, .4, 1.6, 2.8)]; head = V(g * .5, 14.5, mz)
        for f in feet: rope(m, f, head, r=.035, col='#5a4c3a')
        for i in range(1, 22): k = i / 26; rope(m, feet[0] + (head - feet[0]) * k, feet[-1] + (head - feet[-1]) * k, r=.015, col='#5a4c3a')
        m.box((g * 4.7, .6, mz + 1), (.3, .15, 4.4), 'darkwood')
    m.bake = dict(ground=False, rays=8, dist=3)


@model
def coil(m):
    """A coil of rope."""
    a = np.linspace(0, 6.283 * 6, 70); R = .18 + a / 38 * .25
    m.tube(np.stack([np.cos(a) * R, .04 + (a > 25) * .06, np.sin(a) * R], 1), .035, 'linen', ROPE, 4); m.bake = dict(rays=4)


@model
def seastack(m):
    """A wave-cut stack crowned with green."""
    sc = Sculpt(); sc.limb((0, -6, 0), (1, 20, 0), 8, 5, 1.5); sc.limb((7, -6, 2), (8, 9, 2), 5, 2.8, 1.5); sc.limb((-7, -6, -2), (-8, 13, -2), 4.5, 3, 1.2)
    sc.ball((1, 21, 0), (5.4, 2.4, 5), 1.5); sc.ball((0, 10, 4), (4, 6, 3), 1.5)
    for i in range(16): a = i * .39; sc.ball((math.cos(a) * 12.5, 0, math.sin(a) * 8.5), (1.6, 1.4, 1.6), .8, sub=True)
    def paint(v, n):
        c = np.tile(hexc('#b0a898'), (len(v), 1)) * (.85 + .15 * np.sin(v[:, 1:2] * 1.3))
        c *= (.55 + .45 * sstep(0, 5, v[:, 1]))[:, None]; g = sstep(.45, .75, n[:, 1] + geo.noise3(v * .3, 4) * .3)[:, None] * sstep(6, 10, v[:, 1])[:, None]
        return c * (1 - g) + hexc('#5a7a38') * g
    v, t = rock(m, sc, .6, 3500, strata(.2, 1.4, 5), paint=paint, uvs=1.5)
    crown(m, (1, 23, 0), (5.2, 2.4, 5), 'spray', 50, 3.8, 3); crown(m, (-8, 16, -2), (3, 1.6, 3), 'spray2', 18, 3, 4); crown(m, (8, 11.8, 2), (2.8, 1.5, 2.8), 'spray', 14, 3, 5)
    hangers(m, [(1 + math.cos(a) * 5.4, 21, math.sin(a) * 5) for a in np.linspace(0, 6, 7)], 3, 5)
    m.bake = dict(ground=False, rays=6)


# ================================================================== Kir Sabal
LIME, WARM = '#d8ccb4', '#c8b498'


def archway(m, w, h, d, mat='blocks', col=LIME, at=(0, 0, 0), rot=(0, 0, 0), fill='#120e0a', fmat='plain'):
    """An arched opening on a wall facing +z."""
    with m(at, rot):
        r = w / 2; s = h - r
        poly = [(-r, 0), (r, 0)] + [(math.cos(a) * r, s + math.sin(a) * r) for a in np.linspace(0, math.pi, 11)]
        m.prism(poly, .1, fmat, fill, (0, 0, .02))
        n = 9
        for i in range(n):
            a = math.pi * (i + .5) / n; m.box((math.cos(a) * (r + d / 2), s + math.sin(a) * (r + d / 2), d * .4), (math.pi * (r + d / 2) / n * .96, d * (1.3 if i == 4 else 1), d), mat, col, d * .08, rot=(0, 0, math.degrees(a) - 90))
        for g in (-1, 1): m.box((g * (r + d / 2), s / 2, d * .4), (d, s, d), mat, col, d * .08); m.box((g * (r + d / 2), s, d * .45), (d * 1.3, d * .6, d * 1.25), mat, col, d * .08)


def labyrinth(m, c, R, mat='gold', col=GOLD, back='carved', t=None):
    """Ubtao's maze in relief, facing +z."""
    t = t or R * .035
    with m(c):
        m.cyl((0, 0, 0), R * 1.08, R * .06, back, '#e0d0b0', 40, rot=(90, 0, 0)); hoop(m, V(0, 0, R * .07), R * 1.06, t * 1.8, mat, col, 'z', 48, 6)
        for i in range(6):
            r = R * (.92 - i * .15); a0 = i * 1.7; A = np.linspace(a0, a0 + 5.6, 36 - i * 4)
            pts = [V(math.cos(a) * r, math.sin(a) * r, R * .07) for a in A]
            if i < 5: pts.append(V(math.cos(A[-1]) * (r - R * .15), math.sin(A[-1]) * (r - R * .15), R * .07))
            m.tube(pts, t, mat, col, 5, up=(0, 0, 1))
        m.ball((0, 0, R * .08), (R * .09, R * .09, R * .05), mat, col, 12)


def perch(m, at, ry, L=2.5, col='#3a7a8a'):
    with m(at, (0, ry, 0)):
        m.tube([(0, 0, -.2), (0, .1, L)], [.12, .08], 'darkwood', seg=6); m.tube([(0, -1.2, 0), (0, 0, L * .6)], .07, 'darkwood', seg=5)
        m.drape((0, -.9, L * .7), .6, 1.8, 'cloth2', col, 3, .04, (0, 90, 0))


def totem_feathers(m, at, n=7, s=1.0):
    for i in range(n):
        a = (i - (n - 1) / 2) * .28; d = V(math.sin(a), math.cos(a), 0); w = V(math.cos(a), -math.sin(a), 0) * .09 * s; p = np.asarray(at, float); L = (.9 - abs(a) * .3) * s
        sheet(m, np.array([[p, p + d * L * .5 - w, p + d * L], [p + w * .1, p + d * L * .5 + w, p + d * L + w * .1]]), 'cloth2', ['#c84a2a', '#e0a030', '#2a8a80'][i % 3], uv=np.zeros((2, 3, 2)) + .3)


@model
def monastery(m):
    """The great hall of Kir Sabal, its gable carved with the maze of Ubtao."""
    r = np.random.default_rng(1); W, D, H = 16, 11, 9
    m.box((0, .5, 0), (W + 2, 1, D + 2), 'blocks', WARM, .06); m.box((0, 1.15, 0), (W + 1, .3, D + 1), 'blocks', LIME, .04)
    for i in range(5): m.box((0, .13 + i * .26, D / 2 + 2.6 - i * .4), (6, .26 + i * .0, .42), 'blocks', LIME, .03); m.box((0, i * .13, D / 2 + 2.6 - i * .4), (6, i * .26 + .01, .42), 'blocks', WARM, 0)
    m.box((0, 1.3 + H / 2, 0), (W, H, D), 'blocks', WARM, .08)
    m.box((0, 1.3 + H, 0), (W + .8, .6, D + .8), 'carved', '#ffffff', .05); m.box((0, 1.3 + H + .5, 0), (W + 1.3, .4, D + 1.3), 'blocks', LIME, .05)
    for x in (-W / 2, -4.2, 4.2, W / 2):  # buttresses
        m.box((x, 1.3 + H / 2, D / 2 + .3), (1.1, H, 1.0), 'blocks', LIME, .05, taper=(.8, .6)); m.box((x, 1.3 + H + 1.4, D / 2 + .2), (.9, 1.6, .9), 'blocks', LIME, .04, taper=(.3, .3))
    for z in (-3.5, 0, 3.5):
        for g in (-1, 1):
            archway(m, 1.5, 4.2, .3, at=(g * W / 2, 4, z), rot=(0, g * 90, 0), fill='#7a5028' if z == 0 else '#1a1410', fmat='lamp' if z == 0 else 'plain')
    for g in (-1, 1):
        archway(m, 1.8, 4.6, .35, at=(g * 6.1, 3.6, D / 2), fill='#8a5a2a', fmat='lamp')
        m.drape((g * 4.2, 6.2, D / 2 + .95), 1.0, 4.5, 'cloth2', '#2a7a88', 4, .05)
    archway(m, 3.6, 6.2, .6, at=(0, 1.3, D / 2), fill='#0e0a08')
    for g in (-1, 1): m.box((g * 1.5, 3.4, D / 2 + .5), (.15, 4.2, 1.2), 'darkwood', rot=(0, g * 20, 0))
    # gable and roof
    y0 = 1.3 + H + .7; rh = 8
    m.prism([(-W / 2, 0), (W / 2, 0), (0, rh)], D, 'blocks', WARM, (0, y0, 0))
    ang = math.degrees(math.atan2(rh, W / 2)); Lr = math.hypot(W / 2, rh)
    for g in (-1, 1):
        m.box((g * (W / 4 + .3), y0 + rh / 2 + .05, 0), (Lr + 1.6, .4, D + 1.6), 'roof', '#e0c0a0', .05, rot=(0, 0, -g * ang))
        m.box((g * (W / 4 + .2), y0 + rh / 2 - .2, D / 2 + .5), (Lr + .8, .5, .5), 'blocks', LIME, .04, rot=(0, 0, -g * ang))
    m.tube([(0, y0 + rh + .3, -D / 2 - .8), (0, y0 + rh + .3, D / 2 + .8)], .3, 'blocks', LIME, 8)
    labyrinth(m, (0, y0 + 2.9, D / 2), 2.7)
    # bell cote
    m.box((0, y0 + rh + 1.2, D / 2 - 1), (2, 3, 2), 'blocks', LIME, .05); archway(m, .9, 1.5, .2, at=(0, y0 + rh + 1, D / 2))
    with m((0, y0 + rh + 2.7, D / 2 - 1), (0, 45, 0)): m.cyl((0, 0, 0), 1.7, 3, 'roof', '#e0c0a0', 4, r2=0)
    m.ball((0, y0 + rh + 5.8, D / 2 - 1), .25, 'gold', GOLD, 8)
    for g in (-1, 1): perch(m, (g * W / 2, 9.5, 1.8), g * 90, 3); perch(m, (g * 6.1, 9.4, D / 2), 0, 2.4, '#b0502a')
    hangers(m, [(-7.5, 10, D / 2 + .9), (7.2, 10, D / 2 + .9), (W / 2 + .7, 10, -2)], 5, 4.5)
    for i in range(8): s = r.uniform(.3, .7); m.box((r.choice([-1, 1]) * r.uniform(4, 9), s * .3, D / 2 + r.uniform(1.2, 2.4)), (s * 1.5, s * .8, s), 'blocks', grey(WARM, r.uniform(.8, 1)), .04, rot=tuple(r.uniform(-20, 20, 3)))
    m.bake = dict(rays=8, dist=4)


@model
def eyrie(m):
    """A round dwelling tower of the aarakocra, ringed with perches."""
    m.cyl((0, -.5, 0), 3.0, 1.5, 'blocks', WARM, 16, r2=2.7)
    m.lathe([(2.6, 1), (2.4, 5), (2.2, 10)], (0, 0, 0), 'blocks', WARM, 20)
    for y, R in ((4.6, 2.5), (9.8, 2.35)): m.cyl((0, y, 0), R + .1, .4, 'carved', seg=20)
    archway(m, 1.4, 2.6, .28, at=(0, 1, 2.5)); m.box((0, .5, 3.1), (2.2, 1, 1), 'blocks', LIME, .04)
    for i, a in enumerate((0, 110, 230)):
        with m((0, 0, 0), (0, a + 40, 0)):
            archway(m, 1.1, 2.0, .22, at=(0, 6, 2.3), fill='#8a5a2a' if i == 0 else '#120e0a', fmat='lamp' if i == 0 else 'plain')
            m.box((0, 5.9, 3.0), (1.8, .15, 1.6), 'planks'); m.tube([(0, 4.8, 2.3), (0, 5.85, 3.5)], .08, 'darkwood', seg=5)
            perch(m, (1.4, 8.8, 1.8), 30, 2.4, ['#3a7a8a', '#c08a2a', '#a84a3a'][i])
    # open gallery and conical roof
    m.cyl((0, 10.2, 0), 3.1, .25, 'planks', seg=20)
    for p in ring(10, 2.9, 10.4): m.cyl(p, .07, .9, 'darkwood', seg=5)
    hoop(m, V(0, 11.3, 0), 2.9, .07, 'darkwood', '#ffffff', n=24)
    for p in ring(6, 2.1, 10.4): m.cyl(p, .16, 3, 'darkwood', seg=6)
    m.cyl((0, 10.4, 0), 1.2, 3, 'blocks', WARM, 12)
    m.lathe([(3.6, 13.1), (3.4, 13.4), (2.2, 14.6), (1.0, 16.4), (.1, 18.6)], (0, 0, 0), 'thatch', '#e8d8b8', 20, mod=lambda A, R, Y: (R * (1 + .025 * np.sin(A * 10)), Y))
    m.lathe([(0, 13.6), (3.55, 13.1)], (0, 0, 0), 'thatch', '#806850', 20)
    m.cyl((0, 18.4, 0), .05, 2.2, 'darkwood', seg=5); m.ball((0, 18.7, 0), .2, 'gold', GOLD, 8); totem_feathers(m, (0, 20.2, 0), 5, 1.2)
    m.bake = dict(rays=6, dist=3)


@model
def windtotem(m):
    """A post hung with feathers and shells."""
    m.cyl((0, 0, 0), .1, 3.6, 'darkwood', seg=7, r2=.07); m.tube([(-.8, 3.1, 0), (.8, 3.1, 0)], .05, 'darkwood', seg=5)
    totem_feathers(m, (0, 3.5, 0)); hoop(m, V(0, 2.4, .1), .35, .04, 'wood', OAK, 'z', 16)
    for i in range(5):
        x = -.7 + i * .35; L = .5 + (i % 3) * .25
        if abs(x) < .1: continue
        rope(m, (x, 3.1, 0), (x, 3.1 - L, 0), r=.01); m.ball((x, 3.05 - L, 0), (.06, .08, .05), 'bone', '#f0e0d0', 6)
        m.box((x, 2.75 - L, 0), (.1, .4, .01), 'cloth2', ['#c84a2a', '#2a8a80', '#e0a030'][i % 3], 0)
    for p in ring(6, .3): m.ball(p + [0, .1, 0], (.2, .15, .18), 'cragrock', '#a09888', 7, bump=.2)


@model
def planter(m):
    """A raised garden bed."""
    m.box((0, .3, 0), (3.2, .6, 1.4), 'blocks', WARM, .04); m.box((0, .62, 0), (3.4, .12, 1.6), 'blocks', LIME, .03); m.box((0, .69, 0), (3.0, .04, 1.2), 'soil', '#a08060', 0)
    for i, x in enumerate((-1, 0, 1)): crown(m, (x, 1.05, 0), (.55, .4, .5), 'flowers' if i != 1 else 'spray', 12, .8, i + 20)


# ================================================================== Heart of Ubtao
def gnarl(m, at, h, spread, seed, mat='cragrock', col='#c8c0b8', girth=.08, limbs=7, depth=3):
    """A twisted, leafless tree."""
    r = np.random.default_rng(seed); at = np.asarray(at, float); tr = h * girth
    def branch(p, d, L, w, k):
        pts = grow(r, p, d, L, 5, .25, .22); m.tube(pts, np.linspace(w, w * .45, 6), mat, col, max(4, 4 + k * 2), caps=False)
        if k == 0: m.tube([pts[-1], pts[-1] + norm(pts[-1] - pts[-2]) * L * .3], [w * .45, w * .05], mat, col, 4, caps=False); return
        for j in range(2 if k < depth else 3):
            q, e = along(pts, .6 + .4 * r.random() if j else .99); branch(q, norm(e + r.normal(0, .8, 3) + UP * .2), L * r.uniform(.6, .8), w * .55, k - 1)
    trunk = grow(r, at - UP * tr, UP, h * .45, 6, .2, .12); m.tube(trunk, np.linspace(tr * 1.5, tr * .8, 7), mat, col, 12, caps=False)
    for i in range(limbs):
        a = i * 2.4; p, _ = along(trunk, .6 + .4 * i / limbs); branch(p, norm([math.cos(a), .7 + r.random() * .5, math.sin(a)]), spread * .6, tr * .5, depth - 1)
    return trunk


def heart_paint(v, n):
    c = np.tile(hexc('#a89888'), (len(v), 1)) * (.8 + .25 * (geo.noise3(v * .3, 3)[:, None] + .5))
    red = sstep(.1, .6, geo.noise3(v * [.5, .08, .5], 8))[:, None] * sstep(2, -8, v[:, 1])[:, None]
    c = c * (1 - red * .8) + hexc('#8a3a28') * red * .8
    g = sstep(.5, .8, n[:, 1])[:, None] * .7
    return c * (1 - g) + hexc('#6a7a48') * g


@model
def heartmote(m):
    """The Heart of Ubtao: a heart of stone adrift, crowned by a petrified tree."""
    r = np.random.default_rng(5); sc = Sculpt()
    for g in (-1, 1): sc.ball((g * 5, 1, 0), (7.5, 6.5, 8), 2.5)
    sc.limb((0, -1, 0), (1.5, -17, 0), 9, 1.2, 3); sc.limb((-4, -2, 1), (0, -13, 0), 5, 1.5, 2)
    sc.ball((0, 12, 0), (9, 7.5, 9), 1.5, sub=True)
    sc.ball((0, -3, 8.5), (2.2, 2.8, 4), .6, sub=True)  # cave mouth
    hv, _ = rock(m, sc, .55, 5000, strata(.22, 1.1, 7), paint=heart_paint, uvs=1.3)
    hang, hrad = np.arctan2(hv[:, 2], hv[:, 0]), np.hypot(hv[:, 0], hv[:, 2])
    m.ball((0, -3, 5.2), (2.3, 2.9, 1), 'plain', '#080606', 12); m.ball((0, -3.5, 6.1), (.5, .7, .2), 'glow', '#a02818', 8)
    gnarl(m, (0, 4, 0), 17, 11, 9, girth=.09)
    for i in range(11):  # roots spilling over the flanks
        a = i * .57 + r.uniform(0, .3); d = V(math.cos(a), 0, math.sin(a)); s = V(-d[2], 0, d[0])
        pts = [d * 1 + UP * 5.5, d * 6 + UP * 6.3 + s * r.normal(0, 1), d * (10.5 if abs(d[0]) > .6 else 8.3) + UP * 3, d * 9.3 * [1.1, 1, .95] - UP * 3 + s * r.normal(0, 1.5), d * 6 - UP * 9, d * 3.5 - UP * 14 + s, d * 2 - UP * r.uniform(17, 22) + [1.5, 0, 0]]
        if abs(a % 6.283 - 1.57) < .35: continue
        m.tube(pts, [1.0, .8, .65, .5, .35, .2, .04], 'cragrock', '#c0b8b0', 7, n=22)
    for i in range(60):  # the carved stair winding up the outside
        t = i / 59; a = 1.57 + .35 + t * 4.6; y = -5.5 + t * 10; near = (np.abs((hang - a + math.pi) % (2 * math.pi) - math.pi) < .15) & (np.abs(hv[:, 1] - y) < 1); R = (hrad[near].max() if near.any() else 9) + .3
        m.box((math.cos(a) * R, y, math.sin(a) * R), (2.6, .5, 1.3), 'blocks', '#b8ac98', 0, rot=(0, -math.degrees(a), 0))
    for i in range(7):
        a = i * .9; d = r.uniform(12, 17); s = r.uniform(.6, 1.8); m.ball((math.cos(a) * d, r.uniform(-12, 2), math.sin(a) * d), (s, s * 1.4, s), 'cragrock', '#a09080', 9, bump=.3, seed=i)
    m.bake = dict(ground=False, rays=6, dist=5)


@model
def stonetree(m):
    """The petrified tree seen from the ledge beneath it."""
    r = np.random.default_rng(12); gnarl(m, (0, 0, 0), 20, 13, 21, girth=.1, limbs=8)
    for i in range(10):
        a = i * .63 + r.uniform(0, .3); d = V(math.cos(a), 0, math.sin(a)); s = V(-d[2], 0, d[0]) * r.normal(0, 1.2)
        m.tube([d * .8 + UP * 4, d * 2.6 + UP * 1.2, d * 5 + s + UP * .4, d * 8 + s * 2 - UP * .2, d * 11 + s - UP * 1.5], [1.3, 1.0, .7, .45, .15], 'cragrock', '#c0b8b0', 8, n=14)
    m.ball((0, 2.2, 2.0), (.9, 1.3, .5), 'plain', '#0a0808', 10)
    m.bake = dict(rays=6, dist=4)


@model
def shard(m):
    """A drifting splinter of rock."""
    sc = Sculpt(); sc.limb((0, 0, 0), (.3, -3, 0), 1.5, .2, .4); sc.ball((0, .2, 0), (1.8, .7, 1.5), .4)
    rock(m, sc, .18, 500, strata(.8, .3, 3), paint=lambda v, n: np.tile(hexc('#a89888'), (len(v), 1)) * (1 - sstep(.5, .8, n[:, 1])[:, None] * .6) + hexc('#6a7a48') * sstep(.5, .8, n[:, 1])[:, None] * .6)
    m.bake = dict(ground=False, rays=4)


# ================================================================== Jahaka Anchorage
@model
def hulltavern(m):
    """Bosco's Bilge: a tavern under an upturned hull. Runs along x, door toward +z."""
    L, W = 16, 4.2; P, width, lift = hull(L, W, 4.6, 30, 19, .6, .75, 0)
    Q = np.stack([P[..., 2], -P[..., 1] + .0, P[..., 0]], -1)
    uv = np.stack([P[..., 2], np.cumsum(np.linalg.norm(np.diff(P, axis=1, prepend=P[:, :1]), axis=-1), 1)], -1)
    cols = np.tile(hexc('#d0b8a0'), (len(Q.reshape(-1, 3)), 1)); cols[Q[..., 1].ravel() > 2.8] = hexc('#9a8a78')
    sheet(m, Q, 'planks', uv=uv, out=(0, 1, 0), cols=cols)
    m.tube(Q[:, 9] + [0, .1, 0], .22, 'darkwood', seg=6)
    for i in range(3, 28, 3): m.tube(Q[i] * [1, 1.02, 1.02], .1, 'darkwood', seg=5)
    e = Q[-1]; m.prism([(-p[2], p[1]) for p in e], .2, 'planks', '#b09880', (L / 2, 0, 0), (0, 90, 0))
    m.box((1, 1.3, 3.9), (2.6, 2.6, 1.2), 'planks', '#c0a890'); m.box((1, 1.1, 4.52), (1.5, 2.2, .06), 'lamp', '#b06a28', 0)
    for g in (-1, 1): m.box((1 + g * .85, 1.2, 4.55), (.2, 2.4, .2), 'darkwood')
    m.box((1, 2.75, 4.6), (3.4, .15, 2.2), 'thatch', rot=(18, 0, 0))
    for g in (-1, 1): m.cyl((1 + g * 1.5, 0, 5.5), .08, 2.45, 'darkwood', seg=6)
    for x in (-3.5, 4.8):
        z = float(width(x)) * .97; m.cyl((x, 1.3, z - .3), .4, .5, 'lamp', '#b06a28', 12, rot=(90, 0, 0)); hoop(m, V(x, 1.3, z + .2), .42, .07, 'bronze', '#ffffff', 'z', 14)
    m.cyl((-2, 3.6, -.8), .3, 2.4, 'rust', seg=10); m.cyl((-2, 6, -.8), .5, .3, 'rust', seg=10, r2=.05); m.mark('smoke', (-2, 6.3, -.8))
    m.tube([(3.2, 3, 3.2), (3.2, 3, 5.4)], .07, 'darkwood', seg=5); m.box((3.2, 2.4, 4.9), (.08, .8, 1.0), 'wood', '#c09868')
    for x in (-6, -1.5, 6.5): m.tube([(x, 0, float(width(x)) + 1.2), (x, 2.2, float(width(x)) * .9)], .1, 'darkwood', seg=5)
    m.bake = dict(rays=6, dist=3)


@model
def warehouse(m):
    """A plank warehouse patched together from salvage."""
    r = np.random.default_rng(4); W, D, H = 9, 6, 4.2
    m.box((0, H / 2, 0), (W, H, D), 'planks', '#c8b098', .04)
    for x in np.linspace(-W / 2, W / 2, 5):
        for g in (-1, 1): m.box((x, H / 2, g * D / 2), (.3, H + .2, .3), 'darkwood')
    for g in (-1, 1): m.box((0, H, g * D / 2), (W + .3, .3, .35), 'darkwood'); m.box((g * W / 2, H, 0), (.35, .3, D), 'darkwood')
    for i in range(10): m.box((r.uniform(-4, 4), r.uniform(.6, 3.6), D / 2 + .04), (r.uniform(.8, 1.8), .25, .05), 'planks', grey('#e0c8b0', r.uniform(.6, 1)), 0, rot=(0, 0, r.uniform(-8, 8)))
    rh = 2.4; ang = math.degrees(math.atan2(rh, D / 2))
    for g in (-1, 1): m.box((0, H + rh / 2, g * (D / 4 + .25)), (W + 1.2, .18, math.hypot(D / 2, rh) + 1), 'planks', '#a89888', .03, rot=(g * ang, 0, 0))
    m.prism([(-D / 2, 0), (D / 2, 0), (0, rh)], W, 'planks', '#b8a088', (0, H, 0), (0, 90, 0))
    m.box((0, 1.5, D / 2 + .06), (3, 3, .1), 'darkwood')
    for g in (-1, 1):
        for y in (.7, 2.3): m.box((g * .75, y, D / 2 + .13), (1.4, .12, .05), 'steel', IRON, 0)
        m.box((g * 3.2, 2.4, D / 2 + .08), (.9, .8, .06), 'lamp', '#a06830', 0)
    m.box((0, 1.4, D / 2 + .2), (.25, .3, .12), 'steel', '#6a6a60')
    # the sign: a skull in an eye patch
    m.box((0, 3.75, D / 2 + .2), (2.4, 1.1, .1), 'wood', '#3a2c24'); skull(m, (0, 3.3, D / 2 + .35), 5.2, col='#f0e8d8')
    m.ball((.16, 3.75, D / 2 + .8), (.14, .13, .05), 'plain', '#050505', 8); m.box((0, 3.9, D / 2 + .72), (.9, .04, .05), 'plain', '#050505', 0, rot=(0, 0, -20))
    m.bake = dict(rays=6, dist=3)


@model
def crane(m):
    """A dockside derrick with a load on the hook. The jib reaches toward +z."""
    m.box((0, .2, 0), (2.4, .4, 2.4), 'darkwood'); m.box((0, 3.5, 0), (.4, 7, .4), 'wood', WALNUT)
    for p in ring(4, 1.3, .3, .78): m.tube([p, (0, 3, 0)], .1, 'darkwood', seg=5)
    m.tube([(0, 2.5, 0), (0, 7.5, 5.5)], [.18, .12], 'wood', WALNUT, 6); rope(m, (0, 7, 0), (0, 7.5, 5.5), r=.04); rope(m, (0, 7, 0), (0, .3, -2.5), r=.04)
    rope(m, (0, 7.5, 5.5), (0, 3.6, 5.5), r=.03); m.box((0, 3.0, 5.5), (1.1, 1.0, 1.1), 'planks', '#e0c8a8', rot=(0, 20, 0))
    for g in (-1, 1): rope(m, (0, 3.9, 5.5), (g * .5, 3.5, 5.5 + g * .3), r=.02)
    m.cyl((-.6, 1.3, -.4), .3, 1.2, 'darkwood', seg=10, rot=(0, 0, -90)); hoop(m, V(.8, 1.3, -.4), .6, .05, 'wood', OAK, 'x', 14)
    m.bake = dict(rays=6)


@model
def jollyroger(m):
    """A black flag on a spar."""
    m.cyl((0, 0, 0), .1, 7, 'darkwood', seg=7, r2=.06); m.ball((0, 7.05, 0), .12, 'gold', GOLD, 8)
    u, v = np.meshgrid(np.linspace(0, 1, 12), np.linspace(0, 1, 6), indexing='ij')
    P = np.stack([.08 + u * 2.6, 5.2 + v * 1.6 - u * .15, np.sin(u * 7) * .18 * sstep(.6, 1, u)], -1)
    sheet(m, P, 'cloth2', '#2a2a30', uv=np.stack([u * 2.6, v * 1.6], -1))
    m.ball((1.0, 6.1, 0), (.3, .3, .03), 'plain', '#e8e4d8', 10); m.box((1.0, 5.82, 0), (.3, .16, .04), 'plain', '#e8e4d8', 0)
    for s in (-1, 1): m.ball((1.0 + s * .11, 6.1, 0), (.07, .08, .05), 'plain', '#111111', 6); m.box((1.0, 5.75, 0), (1.2, .09, .03), 'plain', '#e8e4d8', 0, rot=(0, 0, s * 35))
    m.bake = dict(rays=4)


@model
def stalactites(m):
    """Teeth of dripstone hanging from a cave roof at y=0."""
    r = np.random.default_rng(8)
    for i in range(14):
        p = V(r.normal(0, 4), 1, r.normal(0, 4)); L = r.uniform(2, 9); R = L * r.uniform(.12, .2)
        m.lathe([(0, -L), (R * .3, -L * .6), (R * .6, -L * .25), (R, 0), (R * 1.6, 1)], p, 'cragrock', grey('#8a8478', r.uniform(.7, 1)), 8, mod=lambda A, R_, Y: (R_ * (1 + .15 * np.sin(A * 3 + Y)), Y))
    m.bake = dict(ground=False, rays=4)


@model
def logpen(m):
    """A holding pen of lashed logs."""
    r = np.random.default_rng(6)
    for k in range(4):
        with m((0, 0, 0), (0, k * 90, 0)):
            for i in range(10):
                if k == 0 and i in (4, 5): continue
                m.cyl((-1.8 + i * .4, -.2, 2), .11, r.uniform(2.6, 3.1), 'palmbark', '#c8b8a0', 6)
            for y in (.6, 2.2): m.box((0, y, 2.12), (4.1, .12, .1), 'darkwood')
    for i in range(6): m.box((-1.6 + i * .64, 2.75, 0), (.12, .12, 4.2), 'darkwood')


# ================================================================== Nsi Wastes
@model
def shellpalace(m):
    """The shell of a colossal turtle, still carrying the ruin of Ras Nsi's palace. Faces +z."""
    r = np.random.default_rng(3); R = V(9, 6.5, 11)
    seeds = norm(r.normal(size=(300, 3))); seeds = np.array([[math.sin(a) * c, math.sqrt(max(0, 1 - c * c)), math.cos(a) * c] for c, n, o in ((0, 1, 0), (.5, 6, 0), (.85, 11, .3), (1, 18, 0)) for a in np.arange(n) / n * 6.283 + o]); tree = cKDTree(seeds * R)
    a, e = np.meshgrid(np.linspace(0, 6.2832, 81), np.linspace(-.08, 1.5708, 32), indexing='ij')
    d = np.stack([np.cos(e) * np.sin(a), np.sin(e), np.cos(e) * np.cos(a)], -1)
    dist, idx = tree.query((d * R).reshape(-1, 3), 2); g = (dist[:, 1] - dist[:, 0]).reshape(a.shape)
    k = 1 + .09 * sstep(0, 1.6, g) + .1 * np.exp(-((e - .05) / .1) ** 2) * (1 + .5 * np.cos(a * 18))
    P = d * R * k[..., None] - [0, .5, 0]
    tone = (np.sin(idx[:, 0] * 7.1) * .5 + .5)[:, None]; cols = (hexc('#b0a48c') * (.75 + .4 * tone)) * (.25 + .75 * sstep(.1, 1.1, g.ravel()))[:, None] * (.9 + .1 * np.sin(g.ravel() * 5))[:, None]
    hole = lambda c: ~((np.linalg.norm(c - [6.5, 2.5, 5.5], axis=1) < 3.2 + geo.noise3(c * .8, 2) * 1.5) | (np.linalg.norm(c - [-5, 4.5, -4], axis=1) < 2.5))
    sheet(m, P, 'cragrock', out=(0, -2, 0), cols=np.clip(cols, 0, 1), keep=hole)
    for s in seeds[1:7]:
        c = s * R * 1.06 - [0, .5, 0]; m.tube([c, c + s * 1.8], [.7, .05], 'bone', '#a8a090', 6)
    v, t, u = geo.grid(P * .95); t = geo.outward(v, t, (0, -2, 0)); t = t[hole(P.reshape(-1, 3)[t].mean(1))][:, ::-1]; m.raw((v, t, u), 'cragrock', '#3a3630')
    for z in (-5, -1.5, 2, 5.5):  # ribs inside
        w = R[0] * math.sqrt(1 - (z / R[2]) ** 2) * .9; h = R[1] * math.sqrt(1 - (z / R[2]) ** 2) * .9
        m.tube([(math.cos(q) * w, math.sin(q) * h - .5, z) for q in np.linspace(0, math.pi, 13)], .25, 'bone', '#b0a898', 6)
    # skull and neck bones
    for i in range(4): m.ball((math.sin(i) * .3, 1.4 - i * .1, 10.5 + i * 1.1), (1.3, .9, .7), 'bone', '#b8b0a0', 8)
    sc = Sculpt(); sc.ball((0, 1.6, 17), (2.0, 1.5, 2.4), .5); sc.limb((0, 1.5, 18), (0, .8, 20.5), 1.4, .5, .5); sc.limb((0, .5, 17), (0, .3, 20), .9, .4, .2)
    for s in (-1, 1): sc.ball((s * 1.5, 2.1, 18), .7, .15, sub=True); sc.ball((s * 1.6, 1.5, 15.8), .8, .2, sub=True)
    sc.ball((0, 1.4, 20.6), .3, .1, sub=True); sculpt(m, sc, .18, 2200, 'bone', '#b8b0a0', (0, -.3, -9.5), 1.5, bump=.05)
    for s in (-1, 1):
        for z in (-6, 6):
            b = V(s * 7, 1, z); c = V(s * 11.5, .6, z * 1.25); m.tube([b, c], [.7, .5], 'bone', '#b0a898', 7)
            for j in range(4): m.tube([c, c + V(s * 2.2, -.6, (j - 1.5) * .9)], [.25, .05], 'bone', '#b0a898', 5)
    # the palace above
    y = 5.2; m.box((0, y, 0), (11, 1.2, 13), 'blocks', '#6a6870', .08); m.box((0, y + .8, 0), (9.5, .5, 11.5), 'carved', '#a0a0b0', .05)
    for i in range(6):
        for s in (-1, 1):
            z = -5 + i * 2; h = (6 if i < 4 else r.uniform(1.5, 5)) if r.random() < .9 else 0
            if h: m.cyl((s * 4.2, y + 1, z), .45, h, 'blocks', '#7a7880', 10); m.box((s * 4.2, y + 1.2, z), (1.2, .4, 1.2), 'blocks', '#6a6870')
            if h > 4.5: m.box((s * 4.2, y + 1 + h, z), (1.3, .4, 1.3), 'blocks', '#7a7880')
    for s in (-1, 1): m.box((s * 4.2, y + 7.6, -2), (1.3, .8, 7.4), 'carved', '#b0b0c0', .05)
    for i in range(9):
        h = 2 + 5 * abs(math.sin(i * .7)) * r.uniform(.6, 1); m.box((-4 + i, y + 1 + h / 2, -5.2), (1, h, .8), 'blocks', grey('#74727a', r.uniform(.8, 1.1)), .04)
    with m((0, y + 1, -1), (4, 0, -6)):
        m.box((0, 4, 0), (4.4, 8, 4.4), 'blocks', '#8a8890', .06, taper=(.8, .8)); m.box((0, 8.2, 0), (4.4, .7, 4.4), 'carved', '#b0b0c0', .05)
        for p in ring(4, 2.6, 8.5, .785): m.cyl(p, .4, 2.2, 'blocks', '#7a7880', 5, r2=.05)
        with m((0, 8.5, 0), (0, 45, 0)): m.cyl((0, 0, 0), 2.3, 5, 'blocks', '#6a6870', 4, r2=.1)
        for q in range(4):
            with m((0, 0, 0), (0, q * 90, 0)):
                with m((0, 4.6, 1.98), (-3.2, 0, 0)):
                    m.tube([(-1.1, 0, 0), (1.1, 0, 0), (0, 1.9, 0), (-1.1, 0, 0)], .1, 'glow', '#1838c0', 4, up=(0, 0, 1)); m.ball((0, .65, 0), .25, 'glow', '#1838c0', 8)
    for i in range(14): s = r.uniform(.4, 1.1); m.box((r.uniform(-4, 4), y + 1.2, r.uniform(-4, 5)), (s * 1.5, s, s), 'blocks', '#706e76', .05, rot=tuple(r.uniform(-30, 30, 3)))
    for i in range(6): m.box((0, y - .4 - i * .5, 6.8 + i * .55), (3, .5, .6), 'blocks', '#6a6870', .04)
    m.bake = dict(rays=6, dist=4)


# ================================================================== Yellyark
@model
def catapult(m):
    """Yellyark: a village in a net, slung from a tree bent like a spring. The net hangs over the origin."""
    r = np.random.default_rng(7); tip = V(0, 15, 0)
    trunk = [V(-20, -1, -3), V(-19, 6, -3), V(-15, 13, -2), V(-8, 16.5, -1), tip, V(4, 13.5, .5)]
    path = geo.spline(trunk, 24); rad = np.linspace(1.9, .35, 24); rad[0] = 2.8
    m.tube(path, rad, 'bark', '#d0c4b0', 12)
    for i in range(7):
        a = i * .9; d = V(math.cos(a), 0, math.sin(a)); b = trunk[0]
        m.tube([b + UP * 4, b + d * 2.5 + UP * 1.5, b + d * 5.5], [1.0, .7, .2], 'bark', '#c0b4a0', 7, n=6)
    for i, k in enumerate((7, 10, 13, 16)):
        p = path[k]; d = norm([r.uniform(-.5, .3), 1, -.7 if i % 2 else -.2]); br = grow(r, p, d, 7, 4, .2, .15)
        m.tube(br, np.linspace(.5, .1, 5), 'bark', '#c8bca8', 6); crown(m, br[-1], (3.2, 2, 3), 'spray' if i % 2 else 'spray2', 30, 3.4, i)
        hangers(m, [br[2]], i, 3)
    # the net
    R, y0 = 7.5, 4.5
    def net(a, t):  # t 0 centre .. 1 rim
        rr = R * math.sin(t * 1.5708); return V(math.cos(a) * rr, y0 + 2.6 * (1 - math.cos(t * 1.5708)) ** 1.2, math.sin(a) * rr)
    N = 20
    for i in range(N):
        a = i / N * 6.2832; m.tube([net(a + t * .5, t) for t in np.linspace(.05, 1, 8)], .06, 'plain', '#8a7a58', 4, caps=False); m.tube([net(a - t * .5, t) for t in np.linspace(.05, 1, 8)], .06, 'plain', '#8a7a58', 4, caps=False)
        if i % 2 == 0: rope(m, net(a, 1), tip - UP * .3, .3, .07, '#6a7a40')
    for t in (.3, .5, .7, .85, 1): hoop(m, V(0, net(0, t)[1], 0), R * math.sin(t * 1.5708), .12 if t == 1 else .05, 'plain', '#8a7a58', n=28, seg=4)
    m.ball(tip - UP * .2, (.8, .8, .8), 'plain', '#6a7a40', 8)
    m.cyl((0, y0 + .9, 0), 5.6, .2, 'thatch', '#d8c8a8', 18)
    for i, (x, z, s) in enumerate(((-2.6, -1.5, 1.1), (2.4, -2, 1.0), (0, 2.2, 1.25), (3.4, 1.6, .7), (-3.4, 1.8, .75))):
        with m((x, y0 + 1.05, z), (0, math.degrees(math.atan2(x, z)) * .5, 0), s): goblinhut(m)
    # the launch vine and the ladder
    m.tube([path[-1], (9, 8, 1), (13, 0, 1.5)], .14, 'bark', '#90a060', 6, n=10); m.cyl((13, -.5, 1.5), .5, 2, 'bark', '#c0b0a0', 8)
    for i in range(3): hoop(m, V(13, .8 + i * .25, 1.5), .55, .1, 'bark', '#90a060', n=12)
    for g in (-1, 1): rope(m, (g * .4, y0 + 2.6, R), (g * .4, 0, R + 1), r=.03)
    for i in range(14): k = (i + .5) / 14; m.tube([(-.4, (y0 + 2.6) * k, R + 1 - k), (.4, (y0 + 2.6) * k, R + 1 - k)], .04, 'wood', OAK, 4)
    for i in range(8):
        a = .4 + i * .33; p = net(a, 1); rope(m, p, p - UP * 1.2, r=.015); skull(m, p - UP * 1.6, 2.2, math.degrees(math.atan2(p[0], p[2])))
    m.bake = dict(ground=False, rays=5, dist=4)


# ================================================================== wrecks
@model
def galleon(m):
    """The Narwhal, keel to the sky. Runs along x."""
    r = np.random.default_rng(2); L, W = 26, 5; P, width, lift = hull(L, W, 6.5, 36, 23, 1.5, .7, 0)
    Q = np.stack([P[..., 2], -P[..., 1] + 1.2, P[..., 0]], -1)
    uv = np.stack([P[..., 2], np.cumsum(np.linalg.norm(np.diff(P, axis=1, prepend=P[:, :1]), axis=-1), 1)], -1)
    keep = lambda c: ~((np.linalg.norm((c - [3, 3, 4.5]) * [.7, 1, 1], axis=1) < 3 + geo.noise3(c * .7, 3) * 1.2) | (np.linalg.norm(c - [-7, 5.5, 2.5], axis=1) < 2 + geo.noise3(c * .9, 4)))
    y = Q[..., 1].ravel(); cols = np.tile(hexc('#c8b8a8'), (len(y), 1)); g = sstep(4.5, 7, y + geo.noise3(Q.reshape(-1, 3) * .4, 1) * 1.5)[:, None]
    cols[(y > 1.6) & (y < 3.0)] = hexc('#c08050'); cols = cols * (1 - g * .45) + hexc('#7a9a58') * g * .45
    sheet(m, Q, 'planks', uv=uv, out=(0, 2, 0), cols=cols, keep=keep)
    v, t, _ = geo.grid(Q * [.99, .98, .96]); t = geo.outward(v, t, (0, 2, 0)); t = t[keep(Q.reshape(-1, 3)[t].mean(1))][:, ::-1]; m.raw((v, t, uv.reshape(-1, 2) / 2), 'planks', '#6a5a4a', uv='keep')
    for i in range(2, 35, 2): m.tube(Q[i] * [1, .97, .95], .16, 'darkwood', seg=5)
    m.tube(Q[:, 11] + [0, .15, 0], .3, 'darkwood', seg=6)
    e = Q[-1]; m.prism([(-p[2], p[1]) for p in e], .25, 'planks', '#a89888', (L / 2, 0, 0), (0, 90, 0))
    for z in (-1.5, 0, 1.5): m.box((L / 2 + .15, 2.6, z), (.1, 1.1, .9), 'plain', '#0c0a08', 0)
    m.tube([(-L / 2 + 1, 2.5, 0), (-L / 2 - 6, 1.0, .5)], [.3, .12], 'darkwood', seg=8)
    A = np.linspace(0, 1, 40); tusk = np.stack([-L / 2 + .5 - A * 8, 4.2 + A * 4.5, A * 0], 1)  # the narwhal's tusk
    m.tube(tusk, (.5 * (1 - A) + .03) * (1 + .15 * np.sin(A * 60)), 'bone', '#f0e8d8', 8); m.ball((-L / 2 + .6, 4.1, 0), (1.3, 1.0, .9), 'gold', '#c0a060', 10)
    m.prism([(0, 0), (2.2, 0), (1.6, 6.5), (0, 6)], .3, 'darkwood', '#ffffff', (L / 2 + .1, .5, 0))  # rudder
    m.box((0, 7.85, 0), (14, .5, .4), 'darkwood')
    for j in (2, 20, 4, 18): m.tube(Q[2:-1, j] * [1, 1.01, 1.02], .14, 'darkwood', seg=4)
    for i in range(8, 33, 3):
        for j, g in ((3, -1), (19, 1)):
            p = Q[i, j]
            if keep(p[None])[0]: m.box(p, (.9, .8, .3), 'plain', '#0c0a08', 0); m.box(p + [0, .55, g * .2], (1, .1, .6), 'wood', '#a04030', 0, rot=(g * 30, 0, 0))
    m.tube([(6, .4, 7), (14, .6, 10)], [.35, .25], 'wood', '#8a7058', 8); m.tube([(9, .5, 5.5), (11, .9, 12)], .15, 'wood', '#8a7058', 6)
    u, w = np.meshgrid(np.linspace(0, 1, 10), np.linspace(0, 1, 8), indexing='ij')
    sheet(m, np.stack([-4 + u * 5, 7.2 - w * 6.5 + 0 * u, 1.5 + np.sqrt(w) * 4.2 + np.sin(u * 12) * .15], -1), 'cloth2', '#b8ac90', uv=np.stack([u * 5, w * 6], -1), keep=lambda c: geo.noise3(c * .8, 5) > -.3)
    for i in range(60):
        p = Q[r.integers(3, 33), r.integers(4, 19)]
        if keep(p[None])[0]: s = r.uniform(.06, .18); m.cyl(p - [0, .05, 0], s, s, 'bone', '#c8c0b0', 6, r2=s * .5)
    for i in range(4): crown(m, Q[7 + i * 7, 11 + (i % 3 - 1) * 2], (1.3, .5, 1.1), 'fern', 7, 1.6, i)
    hangers(m, [Q[i, 16] for i in range(5, 33, 5)], 4, 3.5)
    m.bake = dict(rays=6, dist=4)


@model
def skyship(m):
    """The Star Goddess, a Halruaan sky ship broken in the canopy. Runs along x."""
    L, W = 20, 3.4; P, width, lift = hull(L, W, 3.6, 32, 19, 1.8, .6, .8)
    Q = np.stack([-P[..., 2], P[..., 1], P[..., 0]], -1)
    uv = np.stack([P[..., 2], np.cumsum(np.linalg.norm(np.diff(P, axis=1, prepend=P[:, :1]), axis=-1), 1)], -1)
    keep = lambda c: ~((c[:, 0] < -3) & (geo.noise3(c * .5, 3) + (c[:, 0] + 6) * .25 < 0))
    cols = np.tile(hexc('#f0dcc0'), (Q.shape[0] * Q.shape[1], 1)); yy = (P[..., 1] - lift(P[..., 2])).ravel(); cols[(yy > -.6)] = hexc('#7090e0'); cols[(yy < -1.4) & (yy > -2.0)] = hexc('#e0c070')
    sheet(m, Q, 'planks', uv=uv, out=(0, 0, 0), cols=cols, keep=keep)
    v, t, _ = geo.grid(Q * [.99, 1, .95] + [0, .1, 0]); t = geo.outward(v, t, (0, 0, 0)); t = t[keep(Q.reshape(-1, 3)[t].mean(1))][:, ::-1]; m.raw((v, t, uv.reshape(-1, 2) / 2), 'planks', '#a08870', uv='keep')
    for s in (0, -1): m.tube(Q[:22, s], .16, 'gold', GOLD, 5)
    for s in (3, 15): m.tube(Q[1:21, s] * [1, 1, 1.03], .1, 'gold', GOLD, 4)
    for i in range(8, 20, 3):
        for s in (2, 16): m.ball(Q[i, s], (.3, .3, .2), 'glow', '#4060a0', 8)
    m.box((5, 1.3, 0), (3.4, 1.8, 3.2), 'planks', '#e0c8b0', .04); m.box((5, 2.3, 0), (3.8, .2, 3.6), 'gold', GOLD, .03)
    for g in (-1, 1): m.box((5, 1.4, g * 1.62), (2.2, .7, .05), 'lamp', '#8060c0', 0)
    for i in range(18, 31, 2): m.tube(Q[i], .12, 'darkwood', seg=5)
    z = np.linspace(-9.5, 4, 14); u = np.linspace(-1, 1, 3); Z, U = np.meshgrid(z, u, indexing='ij')
    sheet(m, np.stack([-Z, np.maximum(lift(Z) - .6, 0) + 0 * U, U * width(Z) * .95], -1), 'planks', uv=np.stack([Z, U * W], -1), out=(0, -5, 0))
    m.tube([(0, 0, 0), (.3, 10, .3)], [.3, .2], 'wood', '#a07850', 8); m.tube([(-4.5, 8, -1.5), (4.5, 9, 2)], .14, 'wood', '#a07850', 6)
    a, b = np.meshgrid(np.linspace(-1, 1, 12), np.linspace(0, 1, 10), indexing='ij')
    sc_ = np.tile(hexc('#e0d8f0'), (a.size, 1)); sc_[np.hypot(a.ravel() * 4, (b.ravel() - .4) * 5.5) < 1.2] = hexc('#e0b040')
    sheet(m, np.stack([a * 4.2, 8.5 + a * .47 - b * 5.5, .25 + a * 1.6 + (1 - a ** 2) * np.sin(b * 3) * 1.0], -1), 'cloth2', uv=np.stack([a * 4, b * 5], -1), cols=sc_, keep=lambda c: geo.noise3(c * .6, 8) + (c[:, 1] - 5) * .3 > -.4)
    for g in (-1, 1):  # outrigger vanes
        for x in (4, -1):
            if g > 0 and x < 0: continue
            root = V(x, 0, g * 3); tipp = V(x - 3, 2.5, g * 10); m.tube([root, (root + tipp) / 2 + UP, tipp], [.15, .1, .05], 'gold', GOLD, 6, n=8)
            tri_sail(m, root, root + V(-4, -.5, 0), tipp, .5 * g, '#c8b8e0')
    hoop(m, V(-10.5, 0, 0), 2.2, .2, 'gold', GOLD, 'x', 28, 6); m.ball((-10.5, 0, 0), .6, 'crystal', '#80c0ff', 10)
    m.tube([(9.5, 2.4, 0), (14, 4, 0)], [.2, .06], 'gold', GOLD, 6); m.ball((14, 4, 0), .3, 'crystal', '#80c0ff', 8)
    for g in (-1, 1): rope(m, (.3, 10, .3), (7, 1.4, g * 2.4)); rope(m, (.3, 10, .3), (13, 3.7, 0))
    m.bake = dict(ground=False, rays=6, dist=3)


# ================================================================== the Nursery
@model
def strut(m):
    """An adamantine brace, 20 m along +y from its foot."""
    m.box((0, .4, 0), (2.4, .8, 2.4), 'blocks', '#4a4448', .06); m.box((0, 10, 0), (.6, 20, .6), 'metal', '#8a8c98', .05)
    for g in (-1, 1): m.box((g * .42, 10, 0), (.12, 20, .9), 'metal', '#7a7c88', .03)
    for i in range(6):
        y = 1.5 + i * 3.2; m.box((0, y, 0), (1.1, .3, 1.1), 'bronze', '#c0a080', .03)
        for g in (-1, 1): m.tube([(0, y, g * .5), (0, y + 3.0, -g * .5)], .07, 'metal', '#6a6c78', 4)
    m.bake = dict(ground=False, rays=4)


@model
def phylacteries(m):
    """A shelf of soul jars on a balcony rail."""
    r = np.random.default_rng(9)
    m.box((0, .5, 0), (6, 1, .8), 'marble', '#4a444c', .04); m.box((0, 1.05, 0), (6.3, .12, 1.0), 'marble', '#5a545c', .03)
    for i in range(7):
        x = -2.5 + i * .83; s = r.uniform(.8, 1.3)
        with m((x, 1.1, 0), (0, i * 40, 0), s):
            m.lathe([(0, 0), (.14, 0), (.2, .2), (.16, .4), (.07, .5), (.1, .58), (0, .62)], (0, 0, 0), 'gold' if i % 2 else 'bronze', GOLD if i % 2 else '#ffffff', 10)
            m.ball((0, .25, .17), .06, 'glow', '#50ff90', 6)


if __name__ == '__main__':
    a = args(); names = [n for n in a if n in REG] or list(REG)
    bl.reset(); ms = []
    for n in names:
        m = Model(n); REG[n](m); ms.append(m); print('built', n, flush=True)
    export('landmarks', ms, preview='preview' in a, rays=8)
