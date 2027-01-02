"""Craft, weapons, growths and settlements, modelled in Blender.
blender -b --python props.py -- [kit ...] [preview]
Craft and weapons point down -Z. Growths root at the origin and reach along +Z."""
import os, sys, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
from kit import M as XF
import geo
from cards import Cards, clump, grow, along, spray
from pack import args
from sdf import Sculpt

KITS = {}
def kit(group):
    def deco(f): KITS.setdefault(group, []).append(f); return f
    return deco
A = lambda *a: np.array(a, float)
def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def mix(a, b, m): return hexc(a) * (1 - m[..., None]) + hexc(b) * m[..., None]


def surf(m, P, mat, col='#ffffff', cols=None, center=None, inward=False, uv=None, uvs=1.0):
    v, t, u = geo.grid(P); t = geo.outward(v, t, center)
    if inward: t = t[:, ::-1]
    c = cols.reshape(-1, 3) if cols is not None else None
    if uv is not None: return m.raw((v, t, uv.reshape(-1, 2)), mat, col, uv='keep', cols=c)
    return m.raw((v, t, u), mat, col, cols=c, uvs=uvs)


def zlathe(m, prof, at=(0, 0, 0), mat='hull', col='#ffffff', seg=16, **kw):
    """Lathe whose axis runs along +Z: prof is [(r, z)]."""
    return m.lathe(prof, at, mat, col, seg, rot=(90, 0, 0), **kw)


def rbox(L, W, H, e=4.0, n=24, k=16, taper=None):
    """Rounded superellipsoid hull along Z."""
    a = np.linspace(0, 2 * np.pi, n + 1); b = np.linspace(-1, 1, k + 1); Aa, Bb = np.meshgrid(a, b, indexing='ij')
    f = lambda x, p: np.sign(x) * np.abs(x) ** (2 / p)
    bb = Bb * np.pi / 2; r = f(np.cos(bb), e)
    x = f(np.cos(Aa), e) * r * W; y = f(np.sin(Aa), e) * r * H; z = f(np.sin(bb), e) * L
    if taper: s = taper(z / L); x = x * s; y = y * s
    return np.stack([x, y, z], -1)


def bell(m, at, r, L, d=1):
    zlathe(m, [(r * 0.4, 0), (r * 0.5, L * 0.2), (r * 0.8, L * 0.6), (r, L), (r * 0.92, L), (r * 0.7, L * 0.6), (r * 0.3, L * 0.25)], at, 'metal', '#6a6460', 16)
    zlathe(m, [(0, L * 0.3), (r * 0.45, L * 0.32)], at, 'glow', '#ffb060', 12)


def blob(m, c, r, mat, col='#ffffff', seg=16, bump=0.15, seed=0, f=1.5, cols=None, flat=None):
    r = np.broadcast_to(np.asarray(r, float), 3)
    v, t, u = geo.ellipsoid((0, 0, 0), 1, seg, max(6, seg * 2 // 3))
    d = norm(v); w = d * (1 + bump * geo.noise3(d * f, seed, 4))[:, None] * r
    if flat is not None: w[:, 1] = np.maximum(w[:, 1], flat)
    cc = cols(d, w) if cols else None
    return m.raw((w + c, t, u), mat, col, cols=cc)


def crag(m, r, mat, seed, seg=40, c=(0, 0, 0), cuts=9):
    """A broken rock: a lumpy body sliced by fracture planes, wrapped in one continuous skin."""
    rng = np.random.default_rng(seed); r = np.asarray(r, float)
    v, t, u = geo.ellipsoid((0, 0, 0), 1, seg, seg * 2 // 3); d = norm(v)
    k = 1 + 0.2 * geo.noise3(d * 1.1, seed, 3) + 0.06 * geo.noise3(d * 4, seed + 1, 2)
    w = d * k[:, None]
    for _ in range(cuts):
        n = norm(rng.normal(size=3)); off = rng.uniform(0.62, 0.85); e = w @ n - off
        w = w - np.maximum(e, 0)[:, None] * n * 0.92
    w = w * (1 + 0.035 * geo.noise3(d * 7, seed + 2, 2))[:, None]
    rad = np.linalg.norm(w, axis=1); shade = 0.7 + 0.3 * ss(np.percentile(rad, 5), np.percentile(rad, 80), rad)
    rep = max(1, round(2 * np.pi * r.mean() / SCALE[mat]))
    uv = u * [rep, max(1, round(rep / 2))]
    return m.raw((w * r + c, t, uv), mat, uv='keep', cols=np.tile(shade[:, None], (3,)).reshape(-1, 3) * [1, .98, .96])


def bough(r, p, d, L, n=7, wob=0.25):
    pts = [np.asarray(p, float)]; d = norm(np.asarray(d, float))
    for _ in range(n):
        d = norm(d + r.normal(0, wob, 3)); pts.append(pts[-1] + d * L / n)
    return np.array(pts)


# ================================================================== craft
@kit('craft')
def carm():
    m = Model('carm')
    P = rbox(7, 3.4, 2.8, 5, 32, 24, lambda z: 1 - 0.18 * ss(-0.4, -1, z))
    z = P[..., 2]; cols = np.where((np.abs(z - 1.5) < 0.5)[..., None], hexc('#c8642a'), hexc('#d8d4c8'))
    cols = cols * (0.8 + 0.2 * ss(-3, 0, P[..., 1]))[..., None]
    surf(m, P, 'hull', cols=cols)
    # bow window
    G = rbox(2.2, 2.7, 1.5, 3.5, 24, 12) + A(0, 0.5, -5.6); surf(m, G, 'glass', '#1a2838', center=(0, 0.5, -5.6))
    m.box((0, 0.5, -7.75), (0.15, 2.2, 0.3), 'metal', '#555a60')
    for s in (-1, 1):
        m.box((s * 3.35, -0.3, 0.5), (0.5, 1.6, 8), 'hull', '#b8b4aa', 0.15)
        m.box((s * 3.62, -0.3, 0.5), (0.1, 0.5, 6), 'panel', '#ffffff')
        m.box((s * 3.45, 0.2, -2.8), (0.3, 2.2, 1.6), 'metal', '#8a8e94', 0.08)  # airlock
        m.box((s * 3.62, 1.5, -2.8), (0.1, 0.15, 1.2), 'glow', '#ffd040')
        m.tube([(s * 2.2, 2.75, -4), (s * 2.2, 2.95, 0), (s * 2.2, 2.75, 5)], 0.12, 'metal', '#777777', 6)
        m.box((s * 1.2, 2.8, 1), (1.8, 0.12, 5), 'gloss', '#1c2a48', 0.03)  # solar skin
        m.box((s * 2.0, -2.9, 0), (0.4, 0.3, 9), 'metal', '#555555', 0.08)
        for zz in (-3, 3): m.box((s * 2.0, -2.6, zz), (0.3, 0.8, 0.4), 'metal', '#666666')
        m.ball((s * 3.6, 0.8, 4.5), 0.15, 'glow', '#ff3020' if s < 0 else '#30ff60', 8)
    bell(m, (0, 0, 6.6), 1.7, 2.6)
    for sx in (-1, 1):
        for sy in (-1, 1):
            c = A(sx * 2.7, sy * 2.1, 5.6); m.box(c, (1.3, 1.3, 2.2), 'hull', '#a8a49a', 0.2)
            for i in range(4): bell(m, c + A((i % 2 - .5) * 0.6, (i // 2 - .5) * 0.6, 1.0), 0.24, 0.6)
            m.box((sx * 2.9, sy * 2.2, -4.2), (0.8, 0.8, 1.2), 'metal', '#777b80', 0.15)
    m.tube([(0, 2.8, 3.5), (0, 4.6, 4.2)], [0.08, 0.03], 'metal', '#999999', 5); m.ball((0, 4.6, 4.2), 0.1, 'glow', '#ff4020', 6)
    r = np.random.default_rng(6)
    for z in (-3.5, -1, 2.6, 4.4):  # panel seams
        m.box((0, 2.79, z), (4.4, 0.05, 0.06), 'metal', '#2a2c30'); m.box((0, -2.79, z), (4.4, 0.05, 0.06), 'metal', '#2a2c30')
    for s in (-1, 1):
        for z in (-1.5, 0.5, 2.5): m.box((s * 3.61, -0.3, z), (0.04, 1.5, 0.05), 'metal', '#2a2c30')
        for i in range(7):  # greebles along the flanks and spine
            m.box((s * r.uniform(2.5, 2.9), 2.45 + r.uniform(0, .15), -3.5 + i * 1.2), (r.uniform(.3, .6), r.uniform(.2, .5), r.uniform(.4, .9)), 'metal', '#8a8e94', 0.04)
        m.tube([(s * 3.0, 1.9, -4), (s * 3.15, 1.8, 0), (s * 3.0, 1.9, 5)], 0.07, 'rust', '#b0a090', 6)
        m.tube([(s * 1.6, 2.7, -4.5), (s * 1.9, 3.8, -4.2)], [0.05, 0.015], 'metal', '#999999', 4)
        for i in range(5): m.box((s * 0.0 + s * 3.2, -1.6, 1 + i * 0.35), (0.3, 0.5, 0.12), 'metal', '#44484e')
        m.box((s * 3.66, -0.9, 3.6), (0.06, 0.2, 1.2), 'gloss', '#d8a020')
    m.box((0, 2.95, 3.8), (1.2, 0.4, 1.4), 'hull', '#b8b4aa', 0.08)
    m.lathe([(0, 0), (0.7, 0.3), (0.65, 0.35), (0, 0.1)], (0, 3.3, -3.6), 'metal', '#c0c0c0', 14, rot=(-30, 0, 0)); m.tube([(0, 2.7, -3.6), (0, 3.35, -3.6)], 0.06, 'metal', '#777777', 5)
    m.mark('drive', (0, 0, 9.2))
    return m


@kit('craft')
def gunship():
    """A war-pod: a great seed husk rigged with spars and a burner."""
    m = Model('gunship')
    prof = [(0, -6), (0.6, -5), (1.5, -3), (2.0, -0.5), (1.9, 2), (1.3, 4), (0.8, 4.6)]
    zlathe(m, prof, mat='chitin', col='#a8b060', seg=24, mod=lambda a, r, y: (r * (1 + 0.06 * np.cos(a * 6)), y))
    for z in (-2.5, 0, 2.5): zlathe(m, [(2.0 - abs(z) * 0.08, z - 0.15), (2.12 - abs(z) * 0.08, z), (2.0 - abs(z) * 0.08, z + 0.15)], mat='leather', col='#5a3a24', seg=20)
    m.ball((0, 1.8, -1), (0.9, 0.6, 1.6), 'glass', '#203040', 14)
    for i in range(3):
        a = i * 2.094 + math.pi / 2 + math.pi; d = A(math.cos(a), math.sin(a), 0)
        m.tube([d * 1.6 + A(0, 0, 0), d * 3.5 + A(0, 0, 1), d * 4.5 + A(0, 0, 3)], [0.25, 0.18, 0.08], 'wood', '#7a5a3a', 6, n=8)
        U, W = np.meshgrid(np.linspace(0, 1, 6), np.linspace(0, 1, 4), indexing='ij')
        P = d * (1.7 + U * 2.7)[..., None] + A(0, 0, 1) * (0.2 + U * 2.6 + W * 3.2 * (1 - U * 0.8))[..., None]
        surf(m, P, 'cloth2', '#e8e0d0')
    bell(m, (0, 0, 4.4), 0.9, 1.4)
    for s in (-1, 1): m.tube([(s * 1.8, -0.6, -1), (s * 1.8, -0.6, -5)], [0.2, 0.12], 'metal', '#666666', 8)
    for i in range(6):  # husk seams and thorns
        a = i * 1.047; d = A(math.cos(a), math.sin(a), 0)
        m.tube([d * rr * 1.06 + A(0, 0, z) for rr, z in prof[1:]], 0.05, 'wood', '#4a4028', 4)
        for z in (-1.2, 1.2): m.tube([d * 1.9 + A(0, 0, z), d * 2.6 + A(0, 0, z + 0.6)], [0.14, 0.01], 'chitin', '#d8c8a0', 5)
    m.mark('drive', (0, 0, 5.8))
    return m


@kit('craft')
def pod():
    """Riding jet pod: a ribbed seed with a saddle, reins and a vent."""
    m = Model('pod')
    prof = geo.spline(np.array([(0.0, -1.6), (0.22, -1.35), (0.42, -0.9), (0.54, -0.3), (0.55, 0.25), (0.45, 0.85), (0.28, 1.3), (0.2, 1.5)]), 18); prof[:, 0] = np.maximum(prof[:, 0], 0)
    rad = lambda z: float(np.interp(z, prof[:, 1], prof[:, 0]))
    zlathe(m, prof, mat='flesh', col='#b8c458', seg=32, mod=lambda a, r, y: (r * (1 + 0.05 * np.cos(a * 8)), y))
    for i in range(8):
        a = i * 0.7854 + 0.3927; d = A(math.sin(a), -math.cos(a), 0)
        m.tube([d * rad(z) * 0.96 + A(0, 0, z) for z in np.linspace(-1.45, 1.4, 12)], [0.01] + [0.022] * 10 + [0.01], 'wood', '#6a6a30', 5)
    for z in (-0.7, 0.55): band(m, z, rad(z) * 1.03, 0.14, 'leather', '#5a3a24', seg=24)
    zlathe(m, [(0.24, 1.4), (0.22, 1.5), (0.27, 1.68), (0.3, 1.74), (0.24, 1.72), (0.16, 1.6)], mat='chitin', col='#6a5030', seg=16)
    zlathe(m, [(0, 1.66), (0.2, 1.68)], mat='glow', col='#ffc060', seg=12)
    m.tube([(0, 0, -1.55), (0, 0.02, -1.75), (0.04, 0.08, -1.9)], [0.07, 0.04, 0.02], 'wood', '#6a5030', 6, n=5)
    m.ball((0, 0.52, 0.0), (0.3, 0.1, 0.5), 'leather', '#6a4430', 14)
    m.ball((0, 0.6, 0.45), (0.22, 0.12, 0.1), 'leather', '#5a3a24', 10)
    m.tube([(-0.4, 0.75, -0.75), (-0.15, 0.72, -0.85), (0.15, 0.72, -0.85), (0.4, 0.75, -0.75)], 0.03, 'wood', '#7a5a3a', 6, n=8)
    m.tube([(0, 0.4, -0.85), (0, 0.72, -0.85)], 0.035, 'wood', '#7a5a3a', 6)
    for s in (-1, 1):
        m.tube([(s * 0.3, 0.74, -0.78), (s * 0.45, 0.76, -0.72)], 0.042, 'leather', '#3e2818', 8)
        m.tube([(s * 0.25, 0.5, -0.1), (s * 0.6, 0.1, -0.1), (s * 0.62, -0.3, -0.05)], 0.02, 'leather', '#5a3a24', 5, n=6)
        m.box((s * 0.64, -0.32, -0.05), (0.16, 0.04, 0.22), 'wood', '#7a5a3a', 0.01)
    for i in range(3):
        a = i * 2.094 + 3.1416 * 0.5 + 1.047; d = A(math.cos(a), math.sin(a), 0)
        U, W = np.meshgrid(np.linspace(0, 1, 6), np.linspace(0, 1, 4), indexing='ij')
        r0 = 0.42 - 0.2 * W; rr = r0 + U * (0.5 + 0.1 * np.sin(W * 3)) * (0.4 + 0.6 * W)
        surf(m, d * rr[..., None] + A(0, 0, 1) * (0.7 + W * 0.75 + U * 0.45)[..., None], 'cloth2', '#8aa048')
        m.tube([d * 0.4 + A(0, 0, 0.75), d * 0.62 + A(0, 0, 1.2), d * 0.78 + A(0, 0, 1.85)], [0.03, 0.02, 0.008], 'wood', '#6a6a30', 5, n=6)
    m.mark('drive', (0, 0, 1.7))
    return m


@kit('big')
def discipline():
    """The seeder ramship. Built at 1/4 scale."""
    m = Model('discipline')
    zlathe(m, [(0, -80), (3, -70), (6, -50), (6, 40), (9, 55), (14, 75), (12, 75), (6, 60)], mat='hull', col='#b8bcc4', seg=24)
    for z in (-30, -10, 10):
        a = np.linspace(0, 2 * np.pi, 48, endpoint=False)
        m.raw(geo.tube(np.stack([np.cos(a) * 22, np.sin(a) * 22, np.full(48, z)], 1), 3.2, 10, closed=True, up=(0, 0, 1)), 'hull', '#d0ccc0')
        m.raw(geo.tube(np.stack([np.cos(a) * 25.2, np.sin(a) * 25.2, np.full(48, z)], 1), 0.5, 4, closed=True, up=(0, 0, 1)), 'glow', '#ffd8a0')
        for i in range(6):
            t = i * 1.047 + z; m.tube([(0, 0, z), (math.cos(t) * 20, math.sin(t) * 20, z)], 1.0, 'metal', '#888888', 6)
    a = np.linspace(0, 2 * np.pi, 64, endpoint=False)
    m.raw(geo.tube(np.stack([np.cos(a) * 45, np.sin(a) * 45, np.full(64, -85)], 1), 1.2, 6, closed=True, up=(0, 0, 1)), 'metal', '#a0a8b0')
    m.raw(geo.tube(np.stack([np.cos(a) * 44, np.sin(a) * 44, np.full(64, -85)], 1), 0.4, 4, closed=True, up=(0, 0, 1)), 'glow', '#60a0ff')
    for i in range(8):
        t = i * 0.785; m.tube([(math.cos(t) * 5, math.sin(t) * 5, -55), (math.cos(t) * 45, math.sin(t) * 45, -85)], 0.5, 'metal', '#888888', 4)
    for i in range(4):
        with m((0, 0, 40), (0, 0, i * 90 + 45)): m.box((20, 0, 0), (28, 0.5, 16), 'gloss', '#20304a')
    zlathe(m, [(0, 62), (7, 64)], mat='glow', col='#80b0ff')
    r = np.random.default_rng(2)
    for i in range(40):
        a = r.uniform(0, 6.28); z = r.uniform(-48, 40)
        with m((math.cos(a) * 6, math.sin(a) * 6, z), (0, 0, math.degrees(a))): m.box((0.4, 0, 0), (r.uniform(.6, 2), r.uniform(1, 3), r.uniform(2, 8)), 'metal', '#8a8e96', 0.2)
    for z in (-40, -20, 0, 20, 32): zlathe(m, [(6, z - .4), (6.5, z), (6, z + .4)], mat='metal', col='#55585e', seg=24)
    for i in range(6):
        a = i * 1.047; m.tube([(math.cos(a) * 6, math.sin(a) * 6, 25), (math.cos(a) * 16, math.sin(a) * 16, 30)], [0.4, 0.1], 'metal', '#999999', 4)
    m.bake = dict(dist=12, rays=8)
    return m


@kit('craft')
def raft():
    m = Model('raft'); r = np.random.default_rng(3)
    U, W = np.meshgrid(np.linspace(-1, 1, 20), np.linspace(-1, 1, 12), indexing='ij')
    edge = 1 - 0.15 * np.abs(geo.noise3(np.stack([U * 3, W * 3, U * 0], -1), 2))
    X, Z = U * 5 * edge, W * 2.6 * edge; Y = -0.25 * W ** 2 + 0.08 * geo.noise3(np.stack([X, W, Z], -1), 1)
    top = np.stack([X, Y, Z], -1); bot = np.stack([X * 0.97, Y - 0.5, Z * 0.95], -1)
    surf(m, top, 'bark', '#ffffff', center=(0, -5, 0)); surf(m, bot, 'wood', '#b08a60', center=(0, 5, 0))
    ring = lambda P: np.concatenate([P[:, 0], P[-1, 1:], P[::-1, -1][1:], P[0, ::-1][1:]])
    surf(m, np.stack([ring(top), ring(bot)], 1), 'wood', '#8a6a48', center=(0, -0.3, 0))
    for x in (-3, 0, 3):
        m.tube([(x, 0.1, -2.6), (x, 0.12, 0), (x, 0.1, 2.6)], 0.05, 'linen', '#b0a080', 5)
        m.tube([(x, 0, 2.2), (x, 0.5, 2.2)], 0.06, 'wood', '#6a4a30', 5)
    return m


@kit('craft')
def liftcar():
    m = Model('liftcar')
    m.box((0, 0, 0), (5, 0.4, 5), 'planks', '#c0a080', 0.05)
    for x in (-2.4, 2.4):
        for z in (-2.4, 2.4): m.tube([(x, 0, z), (x, 4.5, z)], 0.15, 'wood', '#7a5a3a', 6)
    for y in (1.2, 4.5):
        for s in (-1, 1): m.box((0, y, s * 2.4), (5, 0.2, 0.2), 'wood', '#7a5a3a'); m.box((s * 2.4, y, 0), (0.2, 0.2, 5), 'wood', '#7a5a3a')
    m.box((0, 4.7, 0), (5.4, 0.3, 5.4), 'planks', '#a08060')
    m.cyl((0, 4.8, 0), 0.5, 1.2, 'rust', '#aaaaaa', 10)
    m.ball((2.4, 3.5, 2.6), 0.25, 'glow', '#ffc070', 8)
    return m


# ================================================================== weapons (held at origin, pointing -Z)
def shaft(m, z0, z1, r=0.015, col='#8a6a48', mat='wood', seg=6): m.tube([(0, 0, z0), (0, 0, z1)], r, mat, col, seg)

def fine(m, k=3.0):
    """Hand-held things are seen up close, so their grain is drawn finer."""
    m.chunks = [(c[0], c[1], c[2], c[3] * k, c[4]) for c in m.chunks]; m.bake = dict(dist=0.08, rays=16); return m

def stock(m, secs, mat='wood', col='#7a5434', seg=16, e=3.0, n=0):
    """A shaped body along Z through sections (z, y, half width, half height)."""
    S = np.asarray(secs, float)
    if n: S = geo.spline(S, n)
    a = np.linspace(0, 2 * np.pi, seg + 1); f = lambda x: np.sign(x) * np.abs(x) ** (2 / e)
    cx, cy = f(np.cos(a)), f(np.sin(a))
    P = np.stack([cx[None] * S[:, 2:3], S[:, 1:2] + cy[None] * S[:, 3:4], np.repeat(S[:, 0:1], seg + 1, 1)], -1)
    P = np.concatenate([P[:1] * [0, 0, 0] + [0, S[0, 1], S[0, 0]], P, P[-1:] * 0 + [0, S[-1, 1], S[-1, 0]]])
    v, t, u = geo.grid(P); t = geo.outward(v, t)
    k = SCALE.get(mat, 1.0); L = np.abs(P[:, 0, 2] - S[0, 0])
    uv = np.stack(np.meshgrid(L / k, a * S[:, 2].mean() / k, indexing='ij'), -1).reshape(-1, 2)
    return m.raw((v, t, uv), mat, col, uv='keep')

def lash(m, z, r, n=4, w=0.008, mat='linen', col='#c0b090', at=(0, 0), seg=12, sy=1.0):
    """Turns of cord or thong around a shaft."""
    prof = []
    for i in range(n):
        q = z + i * w; prof += [(r, q), (r + w * 0.45, q + w * 0.5)]
    prof.append((r, z + n * w))
    zlathe(m, prof, (at[0], at[1], 0), mat, col, seg, sc=(1, 1, sy))

def band(m, z, r, w=0.02, mat='metal', col='#8a8478', at=(0, 0), seg=14, sy=1.0):
    zlathe(m, [(r * 0.98, z), (r * 1.08, z + w * 0.15), (r * 1.08, z + w * 0.85), (r * 0.98, z + w)], (at[0], at[1], 0), mat, col, seg, sc=(1, 1, sy))

def blade(m, z0, L, w, th=0.25, mat='chitin', col='#e8dcc0', at=(0, 0, 0), n=8):
    """A leaf-shaped point reaching toward -Z."""
    t = np.linspace(0, 1, n); ww = w * np.sin(np.pi * (0.18 + 0.82 * t)) ** 0.9 * (1 - t * 0.5) + 0.0005
    secs = [(z0 - L * a, 0, b, b * th + 0.0005) for a, b in zip(t, ww)]
    with m(at): stock(m, secs, mat, col, 8, 1.3)

def pin(m, c, r=0.006, mat='metal', col='#b09a70'): m.ball(c, r, mat, col, 8)

def handle(m, z=0.05, col='#5a3a26', mat='leather'):
    m.tube([(0, -0.02, z - 0.01), (0, -0.07, z + 0.005), (0, -0.12, z + 0.03), (0, -0.15, z + 0.05)], [0.02, 0.019, 0.02, 0.022], mat, col, 12, n=8, flat=1.25, up=(0, 0, 1))
    m.ball((0, -0.152, z + 0.052), (0.022, 0.01, 0.028), 'metal', '#8a7a60', 10)
    m.tube([(0, -0.03, z - 0.11), (0, -0.085, z - 0.09), (0, -0.09, z - 0.04), (0, -0.07, z - 0.005)], 0.004, 'metal', '#6a6660', 6, n=10)
    m.tube([(0, -0.03, z - 0.045), (0, -0.055, z - 0.05), (0, -0.072, z - 0.04)], [0.005, 0.004, 0.003], 'metal', '#9a948a', 6, n=5)

@kit('arms')
def harpoon():
    m = Model('harpoon')
    z = np.linspace(0.9, -1.0, 14); m.tube(np.stack([0.003 * np.sin(z * 5), 0.003 * np.cos(z * 4), z], 1), 0.017 + 0.002 * np.sin(z * 3), 'wood', '#c09a70', 12)
    blade(m, -1.0, 0.36, 0.05, 0.35)
    for s in (-1, 1):
        for k in range(2): m.tube([(s * 0.02, 0, -1.14 + k * 0.07), (s * 0.05, 0, -1.08 + k * 0.07), (s * 0.065, 0, -1.01 + k * 0.07)], [0.011, 0.008, 0.002], 'chitin', '#e8dcc0', 6, n=5)
    lash(m, -1.04, 0.019, 9, 0.01, 'leather', '#6a4430')
    lash(m, -0.12, 0.019, 16, 0.016, 'leather', '#6a3a28')
    lash(m, 0.3, 0.02, 8, 0.014, 'linen', '#c8b898')
    m.tube([(0.02, 0, 0.36), (0.06, -0.05, 0.5), (0.05, -0.12, 0.7), (0.02, -0.1, 0.85)], 0.005, 'linen', '#c8b898', 5, n=10)
    for i, c in enumerate(('#b83a2a', '#d8a040')):
        m.tube([(0, -0.02, -0.96), (0.01 * (i * 2 - 1), -0.07, -0.9), (0.02 * (i * 2 - 1), -0.1, -0.8)], [0.006, 0.014, 0.003], 'linen', c, 5, n=6, flat=0.3)
    return fine(m)

def bowshape(m, L=0.75, col='#a87c50', mat='wood', r=0.018):
    t = np.linspace(-1, 1, 31); u = np.abs(t)
    P = np.stack([t * 0, t * L, 0.22 * t ** 2 - 0.09 * ss(0.8, 1.0, u)], 1)
    m.tube(P, r * (1.5 - 1.0 * u), mat, col, 10, flat=0.6, up=(0, 0, 1))
    m.tube(P[15 - 9:15 + 10] * [1, 1, 1] + [0, 0, -0.008], r * (0.9 - 0.8 * u[6:25]), 'chitin', '#d8c8a0', 8, flat=0.5, up=(0, 0, 1))
    m.tube([P[0], (0, 0, 0.3), P[-1]], 0.0025, 'plain', '#e0d8c0', 4, caps=False)
    for i in range(9): m.cyl((0, -0.08 + i * 0.018, 0), r * 1.55, 0.016, 'leather', '#5a3220', 12)
    for s in (-1, 1):
        for k in (5, 10):
            i = 15 + s * k; m.tube([P[i] - [0, 0.012, 0], P[i] + [0, 0.012, 0]], r * (1.5 - u[i]) * 1.12, 'linen', '#b8a078', 10, flat=0.7, up=(0, 0, 1))
        m.ball(P[15 + s * 15], 0.011, 'chitin', '#e0d0b0', 8)

def arrowshape(m, z0=0.3, z1=-0.55, tip='#d8d0c0', fl='#d8b030', seg=5):
    shaft(m, z0, z1, 0.006, '#b09060', seg=seg + 1); zlathe(m, [(0, z1 - 0.08), (0.016, z1 - 0.01), (0.006, z1)], mat='chitin', col=tip, seg=seg)
    for i in range(3):
        a = i * 2.094; d = A(math.cos(a), math.sin(a), 0)
        surf(m, np.array([[A(0, 0, z0 - 0.14), A(0, 0, z0 - 0.08), A(0, 0, z0 - 0.02)], [d * 0.012 + A(0, 0, z0 - 0.12), d * 0.026 + A(0, 0, z0 - 0.06), d * 0.03 + A(0, 0, z0)]]), 'cloth2', fl)

@kit('arms')
def bow(): m = Model('bow'); bowshape(m); arrowshape(m, seg=8); return fine(m)
@kit('arms')
def fire():
    m = Model('fire'); bowshape(m, col='#5a3a28'); arrowshape(m, fl='#d03020', seg=8); lash(m, -0.54, 0.012, 5, 0.012, 'linen', '#4a3a2a', seg=8)
    m.ball((0, 0, -0.52), (0.024, 0.024, 0.045), 'glow', '#ff7020', 10); return fine(m)
@kit('arms')
def arrow(): m = Model('arrow'); arrowshape(m, 0.5, -0.5); return m
@kit('arms')
def spear():
    m = Model('spear'); shaft(m, 0.8, -0.7, 0.025); zlathe(m, [(0, -1.05), (0.06, -0.75), (0.025, -0.7)], mat='chitin', col='#e8dcc0', seg=6); return m

def crossbow(m, L=0.7, span=0.36, col='#b88a5c', limb='#d8c8a0'):
    zf, zb = -0.1 - L / 2, -0.1 + L / 2
    stock(m, [(zf - 0.03, 0.0, 0.012, 0.014), (zf, 0.0, 0.026, 0.03), (zf + 0.12, 0.0, 0.024, 0.028), (-0.1, 0.0, 0.026, 0.032), (0.05, -0.005, 0.027, 0.036),
              (zb - 0.1, -0.015, 0.022, 0.03), (zb, -0.03, 0.026, 0.05), (zb + 0.03, -0.03, 0.022, 0.045)], 'wood', col, 16, 3.2, 24)
    m.box((0, -0.03, zb + 0.035), (0.05, 0.1, 0.016), 'metal', '#8a7a60', 0.005)
    handle(m)
    t = np.linspace(-1, 1, 25); u = np.abs(t); zl = zf + 0.05
    P = np.stack([t * span, t * 0 + 0.015, zl + 0.15 * u ** 1.8 - 0.05 * ss(0.82, 1, u)], 1)
    m.tube(P, 0.022 * (1.15 - 0.75 * u), 'chitin', limb, 10, flat=1.3)
    m.tube(P[5:20] + [0, 0, -0.012], 0.016 * (1.1 - 0.9 * u[5:20]), 'metal', '#6e6a64', 8, flat=1.2)
    for s in (-1, 1):
        for k in (3, 7):
            i = 12 + s * k; d = norm(P[i + 1] - P[i - 1]) * 0.012; m.tube([P[i] - d, P[i] + d], 0.022 * (1.15 - 0.75 * u[i]) * 1.15, 'leather', '#5a3220', 10, flat=1.3)
        m.ball(P[12 + s * 12], 0.011, 'metal', '#a08860', 8)
        pin(m, (s * 0.028, 0.0, -0.06)); pin(m, (s * 0.028, 0.0, 0.02)); pin(m, (s * 0.026, 0.0, zf + 0.14))
    m.tube([P[0], (0, 0.04, -0.04), P[-1]], 0.0028, 'plain', '#e0d8c0', 4, caps=False)
    m.box((0, 0.012, zl), (0.09, 0.07, 0.06), 'metal', '#7a746a', 0.01, seg=2)
    m.box((0, 0.038, -0.03), (0.04, 0.02, 0.07), 'metal', '#6a6660', 0.005)
    m.cyl((-0.03, 0.03, -0.03), 0.012, 0.06, 'metal', '#a08860', 10, rot=(0, 0, -90))
    return zf, zb

@kit('arms')
def bolt():
    """A repeating crossbow: a magazine of bolts over the stock and a lever to work it."""
    m = Model('bolt'); zf, zb = crossbow(m)
    for s in (-1, 1):
        m.box((s * 0.022, 0.075, -0.19), (0.008, 0.07, 0.3), 'wood', '#d0a878', 0.003)
        m.tube([(s * 0.03, 0.0, -0.3), (s * 0.036, 0.07, -0.12), (s * 0.036, 0.1, 0.06), (s * 0.03, 0.1, 0.14)], 0.007, 'metal', '#7a746a', 8, n=10, flat=1.4, up=(0, 1, 0))
        pin(m, (s * 0.04, 0.0, -0.3), 0.009)
    for z in (-0.335, -0.045): m.box((0, 0.075, z), (0.052, 0.07, 0.012), 'wood', '#b88a5c', 0.003)
    for z in (-0.28, -0.1): m.box((0, 0.075, z), (0.058, 0.076, 0.014), 'metal', '#8a7a60', 0.003)
    m.tube([(-0.03, 0.1, 0.14), (0.03, 0.1, 0.14)], 0.012, 'leather', '#5a3220', 10)
    for i in range(3):
        with m(((i - 1) * 0.011, 0.108 - abs(i - 1) * 0.006, 0)):
            shaft(m, -0.06, -0.32, 0.005, '#c0a070'); zlathe(m, [(0, -0.37), (0.008, -0.33), (0.005, -0.32)], mat='steel', col='#c8ccd0', seg=6)
    lash(m, -0.36, 0.027, 5, 0.01, 'leather', '#6a3a28', sy=1.15)
    return fine(m)
@kit('arms')
def footbow():
    m = Model('footbow'); zf, zb = crossbow(m, 1.0, 0.5, '#9a7454', '#a89c88')
    a = np.linspace(0, 6.283, 16, endpoint=False); m.raw(geo.tube(np.stack([np.cos(a) * 0.07, np.sin(a) * 0.06, np.full(16, zf - 0.08)], 1), 0.009, 8, closed=True, up=(0, 0, 1)), 'metal', '#888888')
    m.tube([(0, 0, zf - 0.02), (0, 0.06, zf - 0.08)], 0.01, 'metal', '#888888', 8)
    zlathe(m, [(0.016, -0.42), (0.024, -0.41), (0.024, -0.36), (0.017, -0.33), (0.017, -0.16), (0.022, -0.13), (0.022, -0.09), (0.015, -0.085)], (0, 0.085, 0), 'metal', '#5e6268', 16)
    for z in (-0.34, -0.17): m.box((0, 0.055, z), (0.02, 0.05, 0.02), 'metal', '#6a6660', 0.004)
    zlathe(m, [(0, -0.084), (0.015, -0.084)], (0, 0.085, 0), 'glass', '#203040', 12)
    m.cyl((-0.05, 0.0, 0.12), 0.03, 0.1, 'metal', '#7a746a', 14, rot=(0, 0, -90))
    m.tube([(0.05, 0, 0.12), (0.06, -0.06, 0.16), (0.09, -0.06, 0.16)], 0.007, 'metal', '#a08860', 6)
    return fine(m)
@kit('arms')
def podgun():
    """A sling-thrower grown and carved around a burst pod."""
    m = Model('podgun')
    stock(m, [(-0.3, 0.0, 0.03, 0.03), (-0.26, 0.0, 0.045, 0.045), (-0.15, -0.005, 0.036, 0.04), (0.0, -0.01, 0.03, 0.038), (0.12, -0.015, 0.024, 0.032), (0.24, -0.035, 0.028, 0.055), (0.28, -0.035, 0.022, 0.048)], 'wood', '#b88a5c', 18, 2.6, 24)
    m.box((0, -0.035, 0.285), (0.052, 0.105, 0.016), 'metal', '#8a7a60', 0.005)
    handle(m)
    zlathe(m, [(0.04, -0.33), (0.062, -0.32), (0.066, -0.29), (0.05, -0.25), (0.044, -0.24)], mat='metal', col='#8a7a60', seg=20)
    band(m, -0.16, 0.04, 0.025, sy=1.1); band(m, 0.1, 0.028, 0.02, at=(0, -0.015), sy=1.3)
    lash(m, -0.12, 0.036, 6, 0.012, 'leather', '#6a3a28', at=(0, -0.006), sy=1.15, seg=16)
    for i in range(4):
        a = i * 1.5708 + 0.785; d = A(math.cos(a), math.sin(a), 0)
        m.tube([d * 0.05 + A(0, 0, -0.28), d * 0.095 + A(0, 0, -0.36), d * 0.1 + A(0, 0, -0.45), d * 0.065 + A(0, 0, -0.54)], [0.016, 0.014, 0.01, 0.003], 'chitin', '#d8c8a0', 8, n=10)
    zlathe(m, [(0, -0.53), (0.04, -0.51), (0.07, -0.46), (0.078, -0.41), (0.065, -0.35), (0.03, -0.32)], mat='flesh', col='#e8803a', seg=24, mod=lambda a, r, y: (r * (1 + 0.08 * np.cos(a * 6)), y))
    for i in range(6):
        a = i * 1.0472 + 0.5236; d = A(math.sin(a), -math.cos(a), 0)
        m.tube([d * 0.04 + A(0, 0, -0.505), d * 0.068 + A(0, 0, -0.455), d * 0.074 + A(0, 0, -0.41), d * 0.062 + A(0, 0, -0.355)], [0.004, 0.007, 0.007, 0.004], 'glow', '#ffb040', 5, n=8)
    m.ball((0, 0, -0.525), 0.02, 'glow', '#ffb040', 10)
    for s in (-1, 1):
        m.tube([(s * 0.04, 0.02, -0.25), (s * 0.05, 0.03, -0.15), (s * 0.04, 0.03, -0.02), (s * 0.03, 0.02, 0.06)], 0.006, 'metal', '#a08860', 6, n=10)
        m.ball((s * 0.036, 0.0, -0.2), (0.012, 0.02, 0.03), 'glow', '#ff9030', 8)
    m.box((0, 0.045, -0.2), (0.008, 0.03, 0.02), 'metal', '#6a6660', 0.002); m.box((0, 0.035, 0.08), (0.03, 0.016, 0.012), 'metal', '#6a6660', 0.003)
    return fine(m)
@kit('arms')
def mortar():
    m = Model('mortar'); zlathe(m, [(0.09, -0.3), (0.105, -0.65), (0.125, -0.66), (0.13, -0.64), (0.105, -0.5), (0.1, 0.18), (0.09, 0.24), (0.06, 0.3), (0, 0.3)], mat='bamboo', col='#e8dcc0', seg=24)
    for z in (0.1, -0.2, -0.45): band(m, z, 0.105, 0.04, col='#7a746a', seg=24)
    for z in (-0.05, -0.33): band(m, z, 0.104, 0.015, 'wood', '#7a6a40', seg=24)
    lash(m, -0.14, 0.106, 5, 0.014, 'leather', '#6a3a28', seg=20)
    for i in range(6):
        a = i * 1.047; pin(m, (math.cos(a) * 0.114, math.sin(a) * 0.114, -0.18), 0.008)
    m.box((0, 0.12, -0.1), (0.012, 0.04, 0.03), 'metal', '#6a6660', 0.003)
    zlathe(m, [(0.0, -0.56), (0.06, -0.57), (0.09, -0.6)], mat='glow', col='#80ff60', seg=16)
    for i in range(3):
        a = 1.2 + i * 0.7; m.ball((math.cos(a) * 0.104, math.sin(a) * 0.104, 0.03), (0.014, 0.014, 0.03), 'glow', '#80ff60', 8)
    return fine(m, 2)
@kit('arms')
def torch():
    m = Model('torch'); z = np.linspace(0.4, -0.5, 8); m.tube(np.stack([0.004 * np.sin(z * 9), 0.004 * np.cos(z * 7), z], 1), 0.02 + 0.004 * np.sin(z * 11), 'wood', '#6a4a34', 10)
    lash(m, -0.1, 0.022, 10, 0.016, 'leather', '#5a3220'); lash(m, -0.5, 0.024, 4, 0.01)
    blob(m, (0, 0, -0.56), (0.055, 0.055, 0.09), 'linen', '#4a3a2a', 14, 0.25, 3); m.ball((0, 0, -0.62), (0.045, 0.045, 0.07), 'glow', '#ff6010', 10); return fine(m)
@kit('arms')
def dart():
    m = Model('dart'); m.box((0, 0, -0.1), (0.07, 0.1, 0.4), 'metal', '#9aa0a8', 0.02); zlathe(m, [(0.02, -0.5), (0.025, -0.3)], mat='metal', col='#555a60', seg=8)
    m.box((0, -0.1, 0.02), (0.04, 0.13, 0.06), 'plain', '#333333', 0.01); m.box((0, 0.055, -0.1), (0.02, 0.01, 0.2), 'glow', '#40c0ff'); return m
@kit('arms')
def sword():
    m = Model('sword'); m.prism([(-0.03, 0), (0.03, 0), (0.025, 0.8), (0, 0.95), (-0.025, 0.8)], 0.01, 'steel', '#c8ccd0', rot=(-90, 0, 0), at=(0, 0, -0.08))
    m.box((0, 0, -0.08), (0.2, 0.03, 0.03), 'metal', '#a08040'); shaft(m, 0.1, -0.08, 0.018, '#3a2a20', 'leather'); return m
@kit('arms')
def hand():
    """First-person forearm and gripping hand, long-fingered."""
    m = Model('grip'); skin = '#c89878'
    m.tube([(0.07, -0.16, 0.6), (0.05, -0.12, 0.42), (0.03, -0.07, 0.2), (0.022, -0.04, 0.06)], [0.05, 0.045, 0.037, 0.028], 'hide', skin, 16, n=12, flat=0.85)
    m.tube([(0.072, -0.165, 0.62), (0.05, -0.12, 0.42), (0.036, -0.082, 0.25), (0.03, -0.064, 0.17)], [0.06, 0.054, 0.046, 0.038], 'leather', '#6a4630', 16, n=12, flat=0.9)
    for k, (c, r) in enumerate((((0.031, -0.066, 0.18), 0.041), ((0.036, -0.082, 0.25), 0.049), ((0.042, -0.098, 0.32), 0.053))):
        d = norm(A(-0.04, 0.1, -0.44)) * 0.012; m.tube([A(*c) - d, A(*c) + d], r, 'leather' if k else 'linen', '#3e2818' if k else '#b8a480', 16, flat=0.9)
    m.ball((0.022, -0.035, 0.02), (0.024, 0.046, 0.052), 'hide', skin, 16)
    m.ball((0.03, -0.036, 0.03), (0.02, 0.044, 0.045), 'leather', '#5a3a26', 14)
    for i in range(4):
        y = -0.004 - i * 0.021; k = 1 - abs(i - 1.2) * 0.06
        m.tube([(0.026, y, 0.0), (0.012, y, -0.04 * k), (-0.018, y, -0.046 * k), (-0.034, y, -0.024), (-0.03, y, 0.004)], [0.0115, 0.011, 0.0105, 0.0095, 0.007], 'hide', skin, 10, n=12)
        m.ball((0.03, y, -0.012), 0.012, 'hide', skin, 8)
    m.tube([(0.02, 0.0, 0.045), (0.0, 0.014, 0.02), (-0.018, 0.014, -0.005), (-0.026, 0.01, -0.03)], [0.015, 0.013, 0.011, 0.008], 'hide', skin, 10, n=10)
    return fine(m, 2)


# ================================================================== pickups
@kit('arms')
def items():
    out = []
    def I(n): m = Model('i_' + n); out.append(m); return m
    m = I('pack'); blob(m, (0, 0, 0), (0.5, 0.6, 0.4), 'linen', '#8a6a48', 12, 0.12); m.tube([(-0.6, 0.6, 0), (0.6, 0.6, 0)], 0.2, 'linen', '#a89878', 10); m.box((0, 0, 0.4), (0.4, 0.4, 0.15), 'leather', '#5a3a24', 0.05)
    m = I('reader'); m.box((0, 0, 0), (0.6, 0.42, 0.06), 'metal', '#b0b4b8', 0.02); m.box((0, 0.02, 0.032), (0.48, 0.3, 0.01), 'glow', '#60c8ff')
    m = I('cassette'); m.box((0, 0, 0), (0.36, 0.24, 0.06), 'gloss', '#e8e4d8', 0.015); m.box((0, 0.03, 0.032), (0.26, 0.1, 0.01), 'glow', '#ffb040')
    m = I('meat'); blob(m, (0, 0, 0), (0.6, 0.35, 0.35), 'flesh', '#7a3a28', 12, 0.15); m.tube([(-0.9, 0, 0), (0.9, 0, 0)], 0.07, 'plain', '#e8e0c8', 6)
    # an inward-rimmed bowl of stew, made for low tide
    m = I('meal'); m.lathe([(0, -0.22), (0.16, -0.22), (0.18, -0.19), (0.3, -0.15), (0.4, -0.05), (0.43, 0.06), (0.4, 0.15), (0.33, 0.2), (0.3, 0.19), (0.31, 0.16), (0.37, 0.08), (0.3, -0.08), (0, -0.14)], mat='wood', col='#9a7450', seg=24)
    m.ball((0, 0.1, 0), (0.36, 0.05, 0.36), 'flesh', '#8a4a24', 16)
    rr = np.random.default_rng(4)
    for i in range(9):
        a = i * 2.4; o = 0.08 + 0.17 * rr.random(); blob(m, A(math.cos(a) * o, 0.14, math.sin(a) * o), (0.06, 0.04, 0.05), 'flesh', ['#5a2c18', '#c8782c', '#6a8a30', '#d8c090'][i % 4], 8, 0.2, i)
    m.tube([(0.05, 0.1, 0), (0.3, 0.28, 0.1), (0.5, 0.4, 0.18)], [0.02, 0.018, 0.025], 'wood', '#b08a60', 6)
    # salmon bird wrapped around a falling onion
    m = I('bird'); blob(m, A(0, 0, 0), (0.2, 0.2, 0.2), 'flesh', '#d8c8e0', 14, 0.06)
    m.tube([(0, 0.15, 0), (0.02, 0.32, 0.01), (0.08, 0.5, 0.03)], [0.06, 0.03, 0.012], 'flesh', '#7aa048', 6, n=6)
    for i in range(5):
        a = i * 1.2566; pts = [A(math.cos(a + k * 0.3) * 0.21 * math.cos(e), 0.21 * math.sin(e), math.sin(a + k * 0.3) * 0.21 * math.cos(e)) for k, e in enumerate(np.linspace(-1.2, 0.9, 6))]
        m.tube(pts, [0.03, 0.07, 0.085, 0.085, 0.07, 0.03], 'flesh', '#e8806a' if i % 2 else '#d86a58', 8, n=10)
    m.tube([(-0.5, -0.05, 0), (0.5, 0.05, 0)], [0.012, 0.02], 'wood', '#8a6a48', 5)
    m = I('gourd'); m.lathe([(0, -0.5), (0.3, -0.4), (0.38, -0.15), (0.2, 0.15), (0.15, 0.3), (0.18, 0.4), (0.06, 0.55), (0, 0.56)], mat='flesh', col='#c8a040', seg=14)
    m = I('fungus'); fan(m, 0.7, '#b8b4ac', '#c02828', 12, 5)
    m = I('kindling')
    for i in range(6): a = i * 1.05; m.tube([(math.cos(a) * .12, math.sin(a) * .12, -0.6), (math.cos(a + 1) * .12, math.sin(a + 1) * .12, 0.6)], 0.06, 'bark2', '#c0a080', 5)
    m = I('knot'); a = np.linspace(0, 6.283, 16, endpoint=False)
    for k in range(3): m.raw(geo.tube(np.stack([np.cos(a) * 0.3, np.full(16, k * 0.08), np.sin(a) * 0.3], 1), 0.045, 6, closed=True), 'linen', '#c0a878')
    m = I('anchor'); m.tube([(0, 0, -0.5), (0, 0, 0.8)], [0.02, 0.08], 'metal', '#888888', 6); m.raw(geo.tube(np.stack([np.cos(a) * 0.25, np.sin(a) * 0.25, np.full(16, 1.0)], 1), 0.05, 6, closed=True, up=(0, 0, 1)), 'metal', '#c0a060')
    m = I('copter'); m.tube([(0, -0.6, 0), (0, 0.2, 0)], [0.05, 0.03], 'wood', '#6a8a40', 5)
    for i in range(7):
        a = i * 0.9; c = A(math.cos(a) * 0.3, 0.1 + (i % 3) * 0.15, math.sin(a) * 0.3); m.tube([(0, -0.2, 0), c], 0.02, 'wood', '#6a8a40', 4); m.ball(c, 0.07, 'flesh', '#e8c040', 6)
        for k in range(3): b = k * 2.09; m.box(c + A(math.cos(b) * 0.1, 0.06, math.sin(b) * 0.1), (0.2, 0.01, 0.06), 'plain', '#f0e0a0', rot=(0, -math.degrees(b), 10))
    m = I('seed'); m.ball((0, 0, 0), 0.08, 'plain', '#c8a040', 6)
    for k in range(3): b = k * 2.09; m.box((math.cos(b) * 0.2, 0.05, math.sin(b) * 0.2), (0.4, 0.01, 0.1), 'plain', '#f0e8c0', rot=(0, -math.degrees(b), 0))
    m = I('bomb'); m.ball((0, 0, 0), (0.35, 0.35, 0.45), 'flesh', '#e07a30', 10); m.ball((0, 0, 0.4), 0.15, 'glow', '#ffb040', 6)
    m = I('lore'); m.box((0, 0, 0), (0.5, 0.7, 0.08), 'metal', '#c8b080', 0.03)
    for s in (-1, 1): m.box((0, 0, s * 0.045), (0.38, 0.55, 0.01), 'glow', '#ffd890')
    for n, c in (('Blue', '#3070ff'), ('Green', '#30e070'), ('Yellow', '#ffd030'), ('White', '#f0f0ff'), ('Red', '#ff3020')):
        m = I('btn' + n); m.box((0, 0, 0), (0.34, 0.16, 0.06), 'metal', '#40444a', 0.02); m.box((0, 0, 0.035), (0.26, 0.09, 0.03), 'glow', c, 0.01)
    m = I('carve'); m.box((0, 0, 0), (1.6, 0.5, 0.3), 'wood', '#e0c090', 0.1, rot=(0, 0, 30)); m.box((0, 0, 0), (1.6, 0.5, 0.3), 'wood', '#e0c090', 0.1, rot=(0, 0, -30))
    m = I('vote'); m.lathe([(0, -0.6), (0.3, 0), (0, 0.6)], mat='glow', col='#ffd890', seg=6)
    m = I('crop'); c = Cards(); r = np.random.default_rng(1)
    for i in range(8): d = norm(r.normal(size=3) * [1, 0.5, 1] + [0, 0.6, 0]); clump(c, r, d * 0.4, d, 1.0, 'fern', 1, (1, 1, 1), 1)
    c.emit(m)
    m = I('foliage'); c = Cards()
    for i in range(10): d = norm(r.normal(size=3)); clump(c, r, d * 0.4, d, 1.2, 'cotton', 1, (1, 1, 1), 1)
    c.emit(m)
    return out


# ================================================================== growths
def fan(m, s=1.0, top='#b8b4ac', rim='#c02828', n=28, k=10, seed=0, lobes=0.06):
    """Bracket fungus reaching along +Z to s, about 1.6 s wide."""
    a = np.linspace(-1.45, 1.45, n); f = np.linspace(0.02, 1, k); Aa, F = np.meshgrid(a, f, indexing='ij')
    R = s * (0.95 + lobes * np.sin(Aa * 7 + seed) + lobes * 0.6 * np.sin(Aa * 13 + seed * 2)) * (1 - 0.15 * np.abs(Aa) / 1.45)
    X = np.sin(Aa) * R * F * 0.95; Z = np.cos(Aa) * R * F * 1.05
    th = s * 0.16 * (1 - F) ** 0.7 + s * 0.015; wave = s * 0.03 * np.sin(Aa * 9 + seed) * F
    rings = 0.9 + 0.1 * np.sin(F * 30)
    T = np.stack([X, th + wave + s * 0.05 * np.sin(F * 3), Z], -1); B = np.stack([X, -th * 0.6 + wave, Z], -1)
    col = mix(top, rim, ss(0.8, 0.9, F)) * rings[..., None] * (0.6 + 0.4 * ss(0, 0.4, F))[..., None]
    under = mix('#8a8070', rim, ss(0.85, 0.95, F)) * (0.75 + 0.25 * np.sin(Aa * 80))[..., None]
    surf(m, T, 'flesh', cols=col, center=(0, -s, s * 0.4)); surf(m, B, 'flesh', cols=under, center=(0, s, s * 0.4))
    surf(m, np.stack([T[:, -1], B[:, -1]], 1), 'flesh', rim, center=(0, 0, 0))


@kit('nature')
def growths():
    out = []
    def I(n, s=10): m = Model(n); m.bake = dict(dist=s * 0.3); out.append(m); return m
    m = I('fan'); fan(m, 10)
    m = I('fan2'); fan(m, 10, '#a89880', '#d06a20', seed=3, lobes=0.1)
    m = I('hand'); fan(m, 10, '#f0ece4', '#d01818', 48, 14, 1, 0.02)
    for i in range(5):  # five fingers with red nails
        a = -1.0 + i * 0.5; d = A(math.sin(a), 0, math.cos(a))
        with m(d * 7.5, (0, math.degrees(a), 0)): fan(m, 3.6 if i not in (0, 4) else 2.8, '#f0ece4', '#d01818', 16, 6, i, 0.03)
    m = I('ledge'); crag(m, (8.5, 2.0, 6.5), 'trunk', 4, 28, (0, 0, 4.5), 5)
    for i in range(3):
        m = I(f'rock{i}'); mat = 'crag' if i != 1 else 'crag2'
        crag(m, (10.5, 8.5 + i, 9.5), mat, 10 + i)
        rr = np.random.default_rng(20 + i)
        for k in range(5):  # shards breaking the outline
            d = norm(rr.normal(size=3)); crag(m, np.full(3, rr.uniform(1.6, 3.2)) * [1, 0.8, 1.2], mat, 30 + k + i * 7, 14, d * 8.6, 6)
    m = I('knot', 3); r = np.random.default_rng(12)  # burls and lifted plates of bark for trunk silhouettes
    blob(m, (0, 0, -0.5), (3.2, 6, 2.6), 'trunk', '#e0d8d0', 16, 0.25, 7)
    for i in range(2):
        p = A(r.uniform(-2.5, 2.5), r.uniform(-5, 5), -0.5); L = r.uniform(3, 6); sg = 1 if i % 2 else -1
        pts = [p, p + A(0, sg * L * .5, 1.8), p + A(r.uniform(-.6, .6), sg * L, 2.6 + r.uniform(0, 1))]
        m.tube(pts, [1.5, 1.1, 0.4], 'trunk', '#d0c8c0', 6, n=6, flat=0.5, up=(0, 0, 1))
    m = I('slab'); r = np.random.default_rng(5)
    U, W = np.meshgrid(np.linspace(-1, 1, 14), np.linspace(-1, 1, 10), indexing='ij'); e = 1 - 0.2 * np.abs(geo.noise3(np.stack([U * 2, W * 2, U], -1), 5))
    T = np.stack([U * 10 * e, 1 - W ** 2 * 0.6 + 0.3 * geo.noise3(np.stack([U * 4, W, W * 4], -1), 6), W * 10 * e], -1); B = T * [0.95, 1, 0.95] - [0, 2, 0]
    surf(m, T, 'bark', '#e0d8d0', center=(0, -9, 0), uvs=2); surf(m, B, 'wood', '#a08060', center=(0, 9, 0))
    ring = lambda P: np.concatenate([P[:, 0], P[-1, 1:], P[::-1, -1][1:], P[0, ::-1][1:]]); surf(m, np.stack([ring(T), ring(B)], 1), 'wood', '#806040', center=(0, 0, 0))
    m = I('parasol'); r = np.random.default_rng(7)
    for i in range(7):
        a = i * 0.9; d = norm(A(math.cos(a) * 0.7, math.sin(a) * 0.7, 1)); L = r.uniform(5, 10); tip = d * L
        m.tube([(0, 0, -0.5), d * L * 0.5 + r.normal(0, 0.5, 3), tip], [0.35, 0.25, 0.15], 'wood', '#8a9a60', 5, n=6)
        col = ['#b8505a', '#d09a48', '#8a6aa8', '#c87048', '#5a8aa8'][i % 5]
        R = r.uniform(1.8, 3); th = np.linspace(0, 6.283, 25); F, Th = np.meshgrid(np.linspace(0, 1, 6), th, indexing='ij')
        u1 = norm(np.cross(d, [0, 1, 0.1])); u2 = np.cross(d, u1); rr = R * F * (1 + 0.12 * np.cos(Th * 8))
        P = tip + (np.cos(Th)[..., None] * u1 + np.sin(Th)[..., None] * u2) * rr[..., None] + d * (R * 0.35 * (1 - F ** 2))[..., None]
        surf(m, P, 'cloth2', cols=mix('#fff0c0', col, ss(0.1, 0.6, F)), center=tip - d * 3)
    m = I('podbush'); r = np.random.default_rng(8)
    for i in range(26):
        d = norm(r.normal(size=3)); d[2] = abs(d[2]) + 0.2; d = norm(d); c = d * r.uniform(2, 6) * [1.3, 1.3, 0.9]; s = r.uniform(0.8, 1.8)
        m.ball(c, (s, s, s * 1.3), 'flesh', ['#b4c050', '#98b048', '#c8c060'][i % 3], 10)
    for i in range(6): a = i; m.tube([(0, 0, -0.5), (math.cos(a) * 4, math.sin(a) * 4, 3)], [0.4, 0.1], 'wood', '#6a5a40', 5)
    m = I('hair', 4); c = Cards(); r = np.random.default_rng(9)
    # old-man's-hair: a shaggy grey beard of lichen clinging to the bark
    for i in range(70):
        a = r.uniform(0, 6.283); rr = r.uniform(0, 2.6) ** 1.0; root = A(math.cos(a) * rr * 1.2, math.sin(a) * rr + 1.0, r.uniform(-1.5, 1.2) * (1 - rr / 3.5))
        d = norm(A(math.cos(a) * 0.5, -0.6 + math.sin(a) * 0.3, 0.8)); L = r.uniform(2.2, 4.2)
        s = norm(np.cross(d, r.normal(size=3))); w = r.uniform(1.0, 1.7); rows, N, C = [], [], []
        g = r.uniform(0.75, 1.0)
        for t in (0, .33, .66, 1):
            p = root + d * L * 0.7 * t + A(0, -L * 0.6 * t * t, 0)
            rows.append((p - s * w, p + s * w)); N.append(norm(A(root[0] * .3, root[1] * .3, 1.5))); C.append(np.array([1, 1, .93]) * g * (.7 + .3 * t))
        c.strip(rows[::-1], 'hair', N[::-1], C[::-1])
    c.emit(m); blob(m, (0, 0.6, -0.8), (2.4, 2.2, 1.0), 'knit', '#8a8c80', 10, 0.35)
    m = I('plug', 5); c = Cards()
    for i in range(50): d = norm(r.normal(size=3)); clump(c, r, d * 3.8, d, 4, 'lush' if i % 3 else 'bloom', 0.9, (1, 1, 1), 1)
    c.emit(m); blob(m, (0, 0, 0), 3.2, 'moss', '#809060', 10, 0.2)
    # foliage masses, radius 10
    for name, tiles, core, n, size in (('clump', ['cotton', 'cotton2', 'cotton', 'teal'], 'canopy', 200, 5.0), ('clumpdry', ['dry', 'dry2', 'dry', 'twigs'], 'canopydry', 200, 5.0),
                                       ('clumpbloom', ['lush', 'lush', 'teal', 'cotton2', 'lush', 'bloom', 'lush', 'teal', 'bloom2', 'cotton'], 'canopy', 200, 5.0), ('clumpfar', ['cotton', 'cotton2'], 'canopy', 60, 9)):
        m = I(name); c = Cards(); r = np.random.default_rng(len(name))
        lobes = [norm(r.normal(size=3)) * r.uniform(3.5, 5.5) for _ in range(7)]
        for i in range(n):
            L = lobes[i % 7]; d = norm(r.normal(size=3)); p = L + d * r.uniform(2.6, 4.6); o = norm(p)
            if np.linalg.norm(p) < 4: p = o * 5
            clump(c, r, p, norm(o + d * 0.6), size * r.uniform(0.8, 1.25), tiles[int(r.integers(len(tiles)))], np.clip(0.35 + np.linalg.norm(p) / 12, 0.5, 1.05), (1, 1, 1), 1)
        c.emit(m)
        for j, L in enumerate([A(0, 0, 0)] + lobes[:3 if n > 60 else 0]): blob(m, L * 0.8, 5.0 if j == 0 else 3.2, core, '#b0b8a8', 10 if j == 0 else 7, 0.3, 3 + j)
        if n > 60:
            for L in lobes[:4]: m.tube(bough(r, L * 0.5, L, 6, 4, 0.3), np.linspace(0.4, 0.04, 5), 'bark2', '#c0b0a0', 4, caps=False)
        m.bake = dict(rays=4)
    for name, tile in (('spray', 'cotton'), ('spraydry', 'dry'), ('spraylush', 'lush'), ('spraybloom', 'bloom'), ('sprayteal', 'teal'), ('fronds', 'fern'), ('yfern', 'yfern'), ('weed', 'weed'), ('hang', 'hair')):
        m = I(name, 2); c = Cards(); r = np.random.default_rng(len(tile))
        for i in range(9):
            a = i * 2.4; d = norm(A(math.cos(a), math.sin(a), 0.5 + (i % 3) * 0.5)); s = norm(np.cross(d, [0, 0, 1])); L = r.uniform(1.5, 2.3)
            if tile in ('weed', 'hair'):
                rows = [(d * 0.3 * (1 + t) - s * .8 + A(0, 0, L * (1 - t)), d * 0.3 * (1 + t) + s * .8 + A(0, 0, L * (1 - t))) for t in (0, .5, 1)]
                c.strip(rows, tile, [A(0, 0, 1)] * 3, [np.ones(3)] * 3)
            elif tile in ('fern', 'yfern'):
                fl = norm(A(math.cos(a), math.sin(a), 0)); rows = []
                for t in np.linspace(0, 1, 5):
                    p = fl * L * t + A(0, 0, L * (1.1 * t - 0.8 * t * t)); rows.append((p - s * L * .45, p + s * L * .45))
                c.strip(rows, tile, [norm(fl * t + A(0, 0, 1)) for t in np.linspace(0, 1, 5)], [np.ones(3) * (.55 + .45 * t) for t in np.linspace(0, 1, 5)])
            else:
                t2 = tile if tile != 'bloom' or i % 3 == 0 else ('bloom2' if i % 3 == 1 else 'lush')
                if tile == 'cotton' and i % 2: t2 = 'cotton2'
                if tile == 'dry' and i % 2: t2 = 'dry2'
                spray(c, r, d * 0.2 - A(0, 0, 0.3), d, L, t2, 1.0, bend=0.5, n=2)
        c.emit(m)
    m = I('den', 10)
    th = np.linspace(0, 6.283, 41); F, Th = np.meshgrid(np.linspace(0, 1, 12), th, indexing='ij')
    wob = 1 + 0.1 * np.sin(Th * 5) + 0.05 * np.sin(Th * 11 + 1)
    R = 10 * (1.35 - 0.75 * F) * wob; Z = 4.5 * np.sin(np.minimum(F * 1.6, 1) * 1.57) - 2.5 - 1.6 * ss(0.6, 1, F)
    P = np.stack([np.cos(Th) * R, np.sin(Th) * R * 1.15, Z], -1)
    surf(m, P, 'trunk', cols=np.ones(P.shape) * (1 - ss(0.55, 1, F) * 0.9)[..., None], center=(0, 0, -20))
    G, Th2 = np.meshgrid(np.linspace(0, 1, 5), th, indexing='ij'); R2 = 6 * wob[:1] * (1 - G) ** 0.6
    Q = np.stack([np.cos(Th2) * R2, np.sin(Th2) * R2 * 1.15, 0.4 - 0.3 * G], -1)
    surf(m, Q, 'plain', cols=np.ones(Q.shape) * (0.06 * (1 - G))[..., None] * [1, .8, .6], center=(0, 0, -20))
    m = I('brazier', 3); m.lathe([(0.2, -2), (0.4, -0.5), (1.4, 0), (1.6, 0.6), (1.4, 0.6), (0, 0.2)], mat='rust', col='#a08070'); m.ball((0, 0.5, 0), (1.2, 0.4, 1.2), 'glow', '#ff6010', 10, bump=0.3)
    for i in range(3): a = i * 2.09; m.tube([(0, -1, 0), (math.cos(a) * 1.5, -3, math.sin(a) * 1.5)], 0.12, 'wood', '#5a4030', 5)
    return out


# ================================================================== settlements
def hut(m, s=1.0, roof='#c8b088', wall='#b09878', glow='#ffb060'):
    with m(sc=s):
        m.lathe([(3.2, -3), (3.6, -1), (3.5, 1.5), (3.0, 2.5)], mat='weave', col=wall, seg=18)
        m.lathe([(4.6, 1.8), (3.5, 3.2), (1.8, 4.8), (0.3, 6), (0, 6.2)], mat='thatch', col=roof, seg=18)
        m.lathe([(0, -4.5), (2, -4), (3.3, -3)], mat='wood', col='#6a5040', seg=14)
        m.box((0, -0.8, 3.5), (1.6, 3.2, 0.4), 'plain', '#1a120c', 0.1)
        for a in (1.2, -1.2, 2.6): m.ball((math.sin(a) * 3.55, 0.3, math.cos(a) * 3.55), 0.45, 'glow', glow, 8)
        for i in range(8): a = i * 0.785; m.tube([(math.cos(a) * 3.4, -3.2, math.sin(a) * 3.4), (math.cos(a) * 3.75, 0, math.sin(a) * 3.75), (math.cos(a) * 3.3, 2.4, math.sin(a) * 3.3)], 0.14, 'wood', '#5a4030', 5, n=5)


@kit('town')
def town():
    out = []
    def I(n, d=3): m = Model(n); m.bake = dict(dist=d); out.append(m); return m
    m = I('hut'); hut(m)
    m = I('hutL')
    m.box((0, 0, 0), (8, 6, 7), 'planks', '#c8b8a0', 0.1); m.prism([(-4.8, 3), (4.8, 3), (0, 6.5)], 8, 'planks', '#5a7a9a')
    for x in (-4, 4):
        for z in (-3.5, 3.5): m.box((x, 0, z), (0.5, 6.4, 0.5), 'wood', '#5a4030')
    m.box((0, -1, 3.55), (1.8, 3.6, 0.2), 'wood', '#3a2a20')
    for x in (-2.6, 2.6): m.box((x, 0.6, 3.55), (1.2, 1.2, 0.2), 'glow', '#ffc070')
    m.box((4.05, 0.6, 0), (0.2, 1.2, 2), 'glow', '#ffc070')
    m.box((0, 3, 0), (8.6, 0.4, 7.6), 'wood', '#5a4030'); m.box((0, -3, 0), (8.6, 0.5, 7.6), 'wood', '#4a3424'); m.box((0, 6.5, 0), (0.4, 0.4, 8.6), 'wood', '#5a4030')
    for x in (-2.6, 2.6):
        m.box((x, 0.6, 3.66), (0.1, 1.3, 0.1), 'wood', '#3a2a20'); m.box((x, 0.6, 3.66), (1.3, 0.1, 0.1), 'wood', '#3a2a20'); m.box((x, -0.1, 3.7), (1.6, 0.15, 0.4), 'wood', '#6a4a30')
    m.box((0, 1, 3.7), (2.3, 0.3, 0.4), 'wood', '#5a4030'); m.box((2.2, 6, -1.5), (0.8, 3, 0.8), 'rust', '#aaaaaa'); m.box((2.2, 7.6, -1.5), (1.1, 0.2, 1.1), 'metal', '#666666')
    for s in (-1, 1): m.tube([(s * 4.1, -2.8, -3.3), (s * 4.1, 2.8, -0.8)], 0.12, 'wood', '#5a4030', 5)
    m = I('deck', 4)  # 20 x 2 x 20
    m.box((0, 0, 0), (20, 1.2, 20), 'planks', '#c0a888', 0.1)
    for i in range(-2, 3): m.box((i * 4.8, -1.1, 0), (0.8, 1.2, 21), 'wood', '#6a4a30'); m.box((0, -2, i * 4.8), (21, 0.7, 0.7), 'wood', '#5a3a28')
    for x in (-9.8, 9.8):
        for z in (-9.8, 0, 9.8): m.box((x, 1.5, z), (0.4, 3, 0.4), 'wood', '#5a3a28'); m.ball((x, 3.2, z), 0.3, 'glow', '#ffc070', 6)
    for i in range(-9, 10, 2): m.box((i, 0.61, 0), (0.06, 0.03, 19.8), 'wood', '#2a1c12')  # plank seams
    for s in (-1, 1):
        m.box((s * 10, 0.2, 0), (0.4, 1.0, 20.4), 'wood', '#6a4a30'); m.box((0, 0.2, s * 10), (20.4, 1.0, 0.4), 'wood', '#6a4a30')
        m.tube([(s * 9.8, 2.4, -9.8), (s * 9.8, 1.9, -5), (s * 9.8, 2.4, 0)], 0.05, 'linen', '#b0a080', 4, n=6)
    m = I('stand')
    m.lathe([(3, 0), (2.6, 0.6), (1.2, 1.2), (0.8, 3), (1.6, 3.6), (1.4, 3.8), (0, 3.4)], mat='metal', col='#a0a0a0', seg=20)
    m.lathe([(2.7, 0.5), (2.75, 0.7), (2.5, 0.8)], mat='teamglow', seg=20)
    for i in range(3): a = i * 2.09; m.tube([(math.cos(a) * 2.4, 0.5, math.sin(a) * 2.4), (math.cos(a) * 3, 3, math.sin(a) * 3), (math.cos(a) * 1.8, 5.5, math.sin(a) * 1.8)], [0.25, 0.2, 0.08], 'metal', '#c0c0c0', 6, n=8)
    m = I('standard', 1)
    m.tube([(0, -2.5, 0), (0, 2.5, 0)], 0.08, 'metal', '#c0a060', 6); m.lathe([(0, 2.3), (0.5, 2.8), (0, 3.6)], mat='teamglow', seg=6)
    U, W = np.meshgrid(np.linspace(0, 1, 10), np.linspace(0, 1, 5), indexing='ij')
    surf(m, np.stack([U * 3, 2.2 - W * 1.8 * (1 - U * 0.5) - U * 0.3, 0.25 * np.sin(U * 7) * U], -1), 'cloth2', '#ffffff')
    m = I('gen', 3)
    m.lathe([(4, -6), (4.2, -5), (3, -4), (2.5, 3), (3.2, 4), (1, 6), (0, 6.2)], mat='hull', col='#b0b0a8', seg=20)
    m.ball((0, 0, 0), (3.3, 2.6, 3.3), 'teamglow', seg=16)
    for i in range(6): a = i * 1.047; d = A(math.cos(a), 0, math.sin(a)); m.tube([d * 3 + A(0, -4, 0), d * 4.3, d * 3 + A(0, 4, 0)], 0.35, 'metal', '#707070', 6, n=8)
    for i in range(6):
        with m((0, 0, 0), (0, i * 60 + 30, 0)): m.box((3.4, -4.6, 0), (1.2, 1.6, 1.4), 'metal', '#80848a', 0.1); m.box((2.2, 4.6, 0), (0.2, 1.4, 1.0), 'metal', '#60646a')
    m.tube([(0, 6, 0), (0, 8.5, 0)], [0.15, 0.04], 'metal', '#999999', 5)
    for y in (-3, 3): m.lathe([(3, y - 0.3), (3.8, y), (3, y + 0.3)], mat='metal', col='#c09050', seg=20)
    m = I('turret', 2)
    m.ball((0, 0, 0), 1.8, 'hull', '#a8a8a0', 14)
    for s in (-1, 1): m.tube([(s * 1.2, 0, 0), (s * 1.2, 0, -4.5)], [0.35, 0.22], 'metal', '#555a60', 8); m.ball((s * 1.2, 0, -4.5), 0.2, 'teamglow', seg=6)
    m.box((0, 0.3, -1.6), (1.2, 0.4, 0.5), 'teamglow'); m.tube([(-3.5, 0, -1.5), (0, 0, -2.8), (3.5, 0, -1.5)], [0.1, 0.3, 0.1], 'wood', '#6a4a30', 6, n=8)
    m = I('mast', 2); m.tube([(0, -22, 0), (0, -2, 0)], [1.2, 0.6], 'wood', '#6a4a30', 8); m.lathe([(0.6, -3), (2.5, -2.2), (2.5, -1.8), (0, -1.8)], mat='planks', seg=12)
    for i in range(3): a = i * 2.09; m.tube([(0, -12, 0), (math.cos(a) * 2.3, -2.2, math.sin(a) * 2.3)], 0.2, 'wood', '#5a3a28', 5)
    m = I('station', 2); m.lathe([(2, 0), (2, 0.5), (1, 1), (0.7, 3.5), (1.4, 4), (0, 4.6)], mat='hull', col='#c0c0b8', seg=14); m.lathe([(0.75, 1.5), (0.9, 2.2), (0.75, 3)], mat='teamglow', seg=14)
    for s in (-1, 1): m.box((s * 1.6, 1.2, 0), (0.8, 1.4, 1), 'wood', '#8a6a48', 0.05)
    m = I('pad', 2); a = np.linspace(0, 6.283, 32, endpoint=False)
    m.raw(geo.tube(np.stack([np.cos(a) * 6, a * 0, np.sin(a) * 6], 1), 0.4, 6, closed=True), 'metal', '#909090'); m.raw(geo.tube(np.stack([np.cos(a) * 5.5, a * 0 + 0.2, np.sin(a) * 5.5], 1), 0.12, 4, closed=True), 'teamglow')
    for i in range(4): b = i * 1.571; m.tube([(math.cos(b) * 6, 0, math.sin(b) * 6), (0, -4, 0)], 0.25, 'metal', '#707070', 5)
    m = I('cookpot', 1); m.lathe([(0, -1.5), (1.2, -1.3), (1.8, -0.3), (1.7, 0.8), (1.9, 1.0)], mat='glass', col='#a0c0c8', seg=20); m.ball((0, -0.4, 0), (1.5, 0.9, 1.5), 'flesh', '#8a5a30', 12)
    for i in range(3): a = i * 2.09; m.tube([(math.cos(a) * 3, -4, math.sin(a) * 3), (0, 4, 0)], 0.12, 'wood', '#5a4030', 5)
    m.ball((0, -3.2, 0), (1.2, 0.4, 1.2), 'glow', '#ff6010', 10, bump=0.3)
    m = I('vat', 1); m.lathe([(0, 0), (2.5, 0), (3, 2.5), (2.8, 2.5), (2.4, 0.3), (0, 0.3)], mat='planks', col='#b09878', seg=18); m.cyl((0, 1.9, 0), 2.7, 0.05, 'gloss', '#6a8a90', 18)
    m = I('hammock', 1); U, W = np.meshgrid(np.linspace(-1, 1, 10), np.linspace(-1, 1, 5), indexing='ij')
    surf(m, np.stack([U * 2, -0.6 * (1 - U ** 2) + 0.3 * W ** 2 * (1 - U ** 2), W * 0.7 * (1 - U ** 2 * 0.95)], -1), 'cloth2', '#b8a888', center=(0, 3, 0))
    m = I('crops', 1); c = Cards(); r = np.random.default_rng(2)
    m.box((0, -0.3, 0), (2.5, 0.8, 14), 'soil', '#c0a080', 0.3)
    for i in range(14):
        for k in range(2):
            z = -6.5 + i; a = k * 1.57 + i; d = A(math.cos(a), 0, math.sin(a)) * 0.9; b = A(0, 0, z)
            c.add([b - d, b + d, b + d + A(0, 1.8, 0), b - d + A(0, 1.8, 0)], 'crop', A(0, 1, 0), np.ones(3))
    c.emit(m)
    m = I('pump', 1); m.cyl((0, 0, 0), 0.6, 2.5, 'metal', '#9098a0', 12); m.tube([(0, 2.5, 0), (1.5, 3.2, 0)], 0.08, 'wood', '#6a4a30', 5); m.tube([(0, 1, 0), (-2, 0.5, 1), (-5, 3, 2)], 0.2, 'leather', '#4a4038', 6, n=8)
    m = I('nest', 2); blob(m, (0, 0, 0), (3, 2.4, 3), 'weave', '#a08860', 14, 0.15); m.ball((0, 0, 2.6), (1, 1.2, 0.6), 'glow', '#ffb050', 8)
    m = I('comlink', 1); m.box((0, 0, 0), (1.6, 1.2, 1), 'hull', '#a0a0a0', 0.1); m.box((0, 0, 0.52), (1.2, 0.8, 0.05), 'panel'); m.tube([(0.5, 0.6, 0), (0.8, 3, 0)], 0.04, 'metal', '#888888', 4); m.ball((0.8, 3, 0), 0.12, 'glow', '#ff3020', 6)
    m = I('heartroot', 4); r = np.random.default_rng(4)
    blob(m, (0, 0, 0), (6, 7, 6), 'roots', '#c8a890', 20, 0.2, 2)
    for i in range(12):
        d = norm(r.normal(size=3)); m.tube(grow(r, d * 4, d, 22, 6, 0, 0.2), np.linspace(2.2, 0.8, 7), 'roots', '#b09880', 8)
    for i in range(14): d = norm(r.normal(size=3)); m.ball(d * 6.3, 0.5, 'glow', '#a0ff80', 6)
    m = I('campfire', 1)
    for i in range(6): a = i * 1.05; m.tube([(math.cos(a) * 1.5, -1, math.sin(a) * 1.5), (0, 1, 0)], 0.15, 'bark2', '#806050', 5)
    m.ball((0, 0, 0), 0.8, 'glow', '#ff6010', 8, bump=0.3)
    m = I('strut', 2); m.tube([(0, 0, 0), (0, 0, 10)], 0.5, 'wood', '#6a4a30', 6)
    m = I('cable', 1); m.tube([(0, -6, 0), (0, 6, 0)], 0.7, 'linen', '#c0a878', 8); m.cyl((0, -1, 0), 1.1, 2, 'rust', '#ffffff', 10)
    # clutter, scattered procedurally over decks and camps
    m = I('crate', 1); m.box((0, 0.6, 0), (1.2, 1.2, 1.2), 'planks', '#c8a880', 0.03)
    for x in (-.58, .58):
        for z in (-.58, .58): m.box((x, .6, z), (.14, 1.24, .14), 'wood', '#6a4a30')
    for y in (.06, 1.14):
        for s in (-.58, .58): m.box((0, y, s), (1.24, .14, .14), 'wood', '#6a4a30'); m.box((s, y, 0), (.14, .14, 1.24), 'wood', '#6a4a30')
    m = I('barrel', 1); m.lathe([(0, 0), (.45, 0), (.58, .7), (.45, 1.4), (0, 1.4)], mat='planks', col='#b89878', seg=14)
    for y in (.3, 1.1): m.lathe([(.52, y - .05), (.55, y), (.52, y + .05)], mat='rust', seg=14)
    m = I('coil', 1); a = np.linspace(0, 6.283 * 5, 80); rr = .2 + a / 31 * .45
    m.raw(geo.tube(np.stack([np.cos(a) * rr, .07 + .02 * np.sin(a * 3), np.sin(a) * rr], 1), .06, 5), 'linen', '#b0a080')
    m = I('sacks', 1)
    for i, (x, y, z) in enumerate(((0, .3, 0), (.8, .28, .2), (.4, .75, .1))): blob(m, (x, y, z), (.5, .3, .35), 'linen', '#a89878', 10, .12, i)
    m = I('logs', 1)
    for i in range(7): m.tube([(-1, .15 + (i // 4) * .26, (i % 4) * .3 - .45 + (i // 4) * .15), (1, .15 + (i // 4) * .26, (i % 4) * .3 - .45 + (i // 4) * .15)], .15, 'bark2', '#c0a890', 7)
    m = I('case', 1); m.box((0, .4, 0), (1.4, .8, .9), 'hull', '#9aa0a8', .06); m.box((0, .55, 0), (1.43, .04, .93), 'metal', '#30343a'); m.box((0, .4, .46), (.3, .15, .04), 'metal', '#555555')
    for x in (-.5, .5): m.box((x, .4, 0), (.08, .84, .94), 'metal', '#60646a')
    m = I('lamp', 1); m.tube([(0, 0, 0), (0, 3, 0), (.6, 3.2, 0)], .06, 'wood', '#5a4030', 5); m.ball((.6, 2.8, 0), .2, 'glow', '#ffb060', 8); m.cyl((.6, 2.95, 0), .25, .15, 'metal', '#444444', 8, r2=.05)
    m = I('rack', 1)
    for x in (-1, 1): m.tube([(x, 0, 0), (x, 1.8, 0)], .07, 'wood', '#5a4030', 5)
    m.tube([(-1.1, 1.5, 0), (1.1, 1.5, 0)], .06, 'wood', '#5a4030', 5)
    for i in range(5): m.tube([(-.7 + i * .35, 0, .4), (-.7 + i * .35, 2.6, -.2)], .025, 'wood', '#a08060', 4); m.tube([(-.7 + i * .35, 2.6, -.2), (-.7 + i * .35, 2.9, -.27)], [.05, .005], 'chitin', '#e0d8c0', 4)
    m = I('dq', 1)
    def stroke(pts, w=0.09):
        pts = np.asarray(pts, float); T = norm(np.gradient(pts, axis=0)); N = np.stack([-T[:, 1], T[:, 0]], 1) * w
        P = np.stack([np.c_[pts - N, np.zeros(len(pts))], np.c_[pts, np.full(len(pts), 0.06)], np.c_[pts + N, np.zeros(len(pts))]], 1); surf(m, P, 'wood', '#f0d8a8', center=(*pts.mean(0), -5))
    t = np.linspace(-1.57, 1.57, 14); stroke(np.r_[[[-0.9, 0.6], [-0.9, -0.6]]]); stroke(np.c_[-0.9 + np.cos(t) * 0.6, np.sin(t) * 0.6])
    t = np.linspace(0, 6.283, 24); stroke(np.c_[0.55 + np.cos(t) * 0.5, np.sin(t) * 0.6]); stroke([[0.7, -0.3], [1.15, -0.8]])
    return out


@kit('big')
def big():
    out = []
    m = Model('petal'); out.append(m); m.bake = dict(rays=4)
    # a silvered petal of the jungle's flower, ribbed and faintly iridescent
    U, W = np.meshgrid(np.linspace(0, 1, 28), np.linspace(-1, 1, 17), indexing='ij')
    w = 11 * np.sin(np.pi * np.clip(U * 0.94 + 0.05, 0, 1)) ** 0.65
    rib = np.cos(W * 22) * 0.35 * np.sin(U * 3.14)
    P = np.stack([W * w, U * 50, 9 * U ** 2 - 4 * W ** 2 * np.sin(U * 3.14) + rib + 0.8 * np.exp(-(W * 8) ** 2)], -1)
    col = mix('#8c86a8', '#f4f6ff', ss(0.0, 0.6, U)) * (0.82 + 0.18 * np.cos(W * 22))[..., None]
    col = col * (1 - 0.25 * ss(0.75, 1, np.abs(W)))[..., None] + np.array([0.06, 0.0, 0.08]) * ss(0.6, 1, U)[..., None]
    surf(m, P, 'mirror', cols=np.clip(col, 0, 1), center=(0, 25, -40))
    m = Model('funnel'); out.append(m); m.bake = dict(dist=10, rays=6)
    prof = np.array([(9, -40), (11, -20), (13, -6), (18, 6), (26, 16), (30, 20), (28, 21), (22, 15), (14, 5), (9, -8), (4, -18), (0, -20)], float)
    th = np.linspace(0, 2 * np.pi, 97); K = np.linspace(0, 1, len(prof))
    R_, Th = np.meshgrid(prof[:, 0], th, indexing='ij'); Y_, _ = np.meshgrid(prof[:, 1], th, indexing='ij'); K_, _ = np.meshgrid(K, th, indexing='ij')
    fl = np.cos(Th * 24); R2 = R_ * (1 + 0.05 * fl + 0.03 * np.sin(Th * 7 + Y_ * 0.2))
    P = np.stack([np.sin(Th) * R2, Y_, np.cos(Th) * R2], -1)
    outer = mix('#4e6a48', '#a89ab8', ss(0.05, 0.45, K_)); inner = mix('#e8d8c8', '#ffb070', ss(0.6, 1, K_))
    col = np.where((K_ < 0.52)[..., None], outer, inner) * (0.8 + 0.2 * fl)[..., None]
    v, t, u = geo.grid(P)
    # the profile runs up the outside and down the inside
    fn = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]); cen = v[t].mean(1); low = cen[:, 1] < -30
    if ((fn[low] * cen[low])[:, [0, 2]].sum() < 0): t = t[:, ::-1]
    m.raw((v, t, u * [12, 6]), 'flesh', uv='keep', cols=col.reshape(-1, 3))
    m.lathe([(0, -17), (7, -12)], mat='glow', col='#ffe0a0', seg=16)
    g = np.random.default_rng(4); c = Cards()
    for i in range(12):  # sepals and growth clasping the stalk
        a = i * 0.5236 + 0.26; d = A(math.sin(a), 0, math.cos(a))
        m.tube([d * 12 + A(0, -12, 0), d * 20 + A(0, 4, 0), d * 31 + A(0, 14, 0), d * 36 + A(0, 16, 0)], [2.2, 2.4, 1.4, 0.2], 'flesh', '#5c7a50', 6, n=8, flat=0.5)
    for i in range(90):
        a = g.uniform(0, 6.283); y = g.uniform(-40, -8); d = A(math.sin(a), 0, math.cos(a))
        clump(c, g, d * g.uniform(11, 17) + A(0, y, 0), norm(d + A(0, .4, 0)), g.uniform(8, 13), ['cotton', 'lush', 'teal'][i % 3], g.uniform(.7, 1), (1, 1, 1), 1)
    c.emit(m)
    m = Model('treemouth'); out.append(m)
    m.lathe([(14, 4), (9, 1), (5, -3), (2, -8), (0, -10)][::-1], mat='roots', col='#a08870', seg=24, mod=lambda a, r, y: (r * (1 + 0.1 * np.sin(a * 9 + y)), y))
    for name, seed, sweep, girth in (('fartree', 8, 1.0, 1.0), ('fartree2', 21, 0.85, 1.15)):
        m = Model(name); out.append(m); m.bake = dict(rays=6, dist=4)
        # an integral tree seen from afar: 100 long, a slender trunk bent like an integral sign, tufts swept opposite ways
        g = np.random.default_rng(seed)
        half = [(0, 0), (0.3, 12), (1.0, 24), (2.6, 34), (5.8, 41.5), (11, 46.5), (18, 49), (26, 50), (34, 50.3)]
        half = [(x * sweep, y) for x, y in half]
        path = geo.spline([(-x, -y, 0) for x, y in half[:0:-1]] + [(x, y, 0) for x, y in half], 101)
        path[:, 2] += np.sin(np.linspace(0, 9, 101) + seed) * 0.3
        u = np.abs(np.linspace(-1, 1, 101))
        rad = (1.15 - 0.3 * ss(0, 0.55, u)) * (1 - 0.9 * ss(0.6, 1, u)) * girth
        v, t, uv = geo.tube(path, rad, 10, up=(0, 0, 1))
        L = np.linalg.norm(np.diff(path, axis=0), axis=1).sum()
        m.raw((v, t, uv[:, ::-1] * [1, L / 10]), 'trunk', '#d8ccbe', uv='keep')
        c = Cards()
        for s in (-1, 1):
            P = path[50:] if s > 0 else path[50::-1]
            # the brush: a long tapering mass combed downwind
            K = np.linspace(0.56, 0.999, 30); E = (K - 0.56) / 0.44
            spine = np.array([along(P, k)[0] for k in K])
            prof = 0.7 + 4.0 * np.sin(np.pi * np.clip(E * 0.92 + 0.05, 0, 1) ** 0.75) ** 1.0
            T_, N_, B_ = geo.frames(spine, (0, 0, 1))
            ang = np.linspace(0, 2 * np.pi, 13)
            ring = np.cos(ang)[None, :, None] * N_[:, None] * 1.1 + np.sin(ang)[None, :, None] * B_[:, None] * 0.8
            lump = 1 + 0.35 * geo.noise3(spine[:, None] * 0.25 + ring * 1.2, seed + s, 3)
            G = spine[:, None] + ring * (prof[:, None] * lump * 0.8)[..., None]
            vv, tt, uu = geo.grid(G); tt = geo.outward(vv, tt, spine.mean(0))
            m.raw((vv, tt, uu * [6, 3]), 'canopy', '#98a088', uv='keep')
            for i in range(280):
                e = g.random(); k = 0.56 + 0.439 * e; p, d = along(P, k)
                r = np.interp(e, E, prof); a = g.uniform(0, 6.283)
                j = min(29, int(e * 29)); o = norm(np.cos(a) * N_[j] * 1.1 + np.sin(a) * B_[j] * 0.8)
                q = p + o * r * g.uniform(0.6, 1.15)
                size = g.uniform(1.8, 3.2) * (0.6 + 0.15 * r)
                # cards lean downwind
                f = norm(o + g.normal(0, 0.5, 3)); ax = norm(d - f * (d @ f) + g.normal(0, 0.25, 3)); bx = np.cross(f, ax)
                hl, hw = size * 0.9, size * 0.5
                V = [q - ax * hl - bx * hw, q + ax * hl - bx * hw, q + ax * hl + bx * hw, q - ax * hl + bx * hw]
                sh = g.uniform(0.65, 1.0)
                c.add(V, ['cotton', 'cotton2', 'cotton', 'teal'][i % 4], [norm(o + (w_ - q) / size * 0.6) for w_ in V], np.array([0.88, 0.94, 0.84]) * sh, g.random() < .5)
            # spine branches trailing downwind
            for i in range(7):
                p, d = along(P, g.uniform(0.62, 0.9)); o = norm(g.normal(size=3) * [0.2, 0.45, 0.7] + [s * 1.8, 0, 0])
                Lb = g.uniform(6, 11); pts = np.array([p + (o * (f - 0.4 * f * f) + A(s * 0.6 * f * f, 0, 0)) * Lb for f in np.linspace(0, 1, 6)])
                m.tube(pts, np.linspace(0.25, 0.03, 6), 'bark2', '#c0b0a0', 4, caps=False)
                for f in (0.3, 0.5, 0.7, 0.85, 1.0):
                    q, dd = along(pts, f)
                    for j in range(2):
                        n_ = norm(np.cross(dd, g.normal(size=3))); bx = np.cross(n_, dd); hl = 2.4 * (1.2 - f * 0.6); hw = hl * 0.6
                        c.add([q - dd * hl - bx * hw, q + dd * hl - bx * hw, q + dd * hl + bx * hw, q - dd * hl + bx * hw], 'cotton2', norm(o + [0, s * .5, 0] + g.normal(0, .5, 3)), np.array([0.85, 0.9, 0.8]) * g.uniform(.75, 1))
        c.emit(m)
    return out


@kit('town')
def cabin():
    """Inside the CARM. Bow window toward -Z."""
    m = Model('cabin'); m.bake = dict(dist=2.5, rays=12)
    z = np.linspace(-8.6, 12, 30); a = np.linspace(0, 6.283, 41); Aa, Z = np.meshgrid(a, z, indexing='ij')
    f = lambda x: np.sign(x) * np.abs(x) ** 0.6
    R = 4.0 * np.where(Z < -5, np.sqrt(np.clip(1 - ((Z + 5) / 4.2) ** 2, 0.05, 1)) * 0.5 + 0.5, 1) * np.where(Z > 6, 1 - 0.15 * ss(6, 8, Z), 1)
    P = np.stack([f(np.cos(Aa)) * R * 1.05, f(np.sin(Aa)) * R * 0.95, Z], -1)
    # shell without the window
    v, t, u = geo.grid(P); c = v[t].mean(1); win = (c[:, 2] < -6.6) & (c[:, 1] > -1.0)
    t = geo.outward(v, t, (0, 0, 0))[:, ::-1]; c = v[t].mean(1); win = (c[:, 2] < -6.3) & (c[:, 1] > -1.1)
    m.raw((v, t[~win], u), 'hull', '#a8a498', uvs=1.6)
    for zz in (-6.3, -3.8, -1.25, 1.25, 3.8, 6.2, 8.5):
        k = np.argmin(abs(z - zz)); ringp = P[:-1, k] * [0.975, 0.975, 1]; ringp[:, 2] = zz
        if zz == -6.3: ringp = np.stack([f(np.cos(a[:-1])) * 3.9, f(np.sin(a[:-1])) * 3.55, np.full(40, zz)], 1)
        m.raw(geo.tube(ringp, 0.11, 8, closed=True, up=(0, 0, 1)), 'metal', '#6a6e76')
    for ang in (0.5, 1.57, 2.64):
        m.tube([(math.cos(ang) * 3.8, math.sin(ang) * 3.5, -6.3), (math.cos(ang) * 3.0, math.sin(ang) * 2.8, -7.8), (math.cos(ang) * 2.0, math.sin(ang) * 1.9, -8.6)], 0.06, 'metal', '#5a5e66', 6)
    m.raw(geo.tube(np.stack([f(np.cos(a[:-1])) * 2.1, f(np.sin(a[:-1])) * 1.9, np.full(40, -8.6)], 1), 0.1, 6, closed=True, up=(0, 0, 1)), 'metal', '#5a5e66')
    # console
    m.box((0, -1.6, -7.6), (4.6, 0.9, 1.2), 'hull', '#6a6e76', 0.1); m.box((0, -1.12, -7.6), (4.3, 0.06, 0.9), 'panel', rot=(10, 0, 0))
    m.box((0, -2.6, -7.4), (3.6, 1.4, 1.0), 'metal', '#4a4e56', 0.05); m.box((0, -0.98, -8.05), (4.4, 0.12, 0.2), 'leather', '#3a3430', 0.05)
    for x in (-1.2, 1.2): m.tube([(x, -1.1, -7.2), (x, -0.85, -7.0)], 0.03, 'metal', '#888888', 6); m.ball((x, -0.83, -7.0), 0.06, 'leather', '#2a2a2a', 8)
    r = np.random.default_rng(31)
    for s in (-1, 1):
        m.box((s * 4.0, 0.9, 0), (0.3, 1.3, 2.2), 'hull', '#70747c', 0.06); m.box((s * 3.84, 0.9, 0), (0.05, 1.0, 1.9), 'panel')
        m.box((s * 1.5, 3.62, 0), (0.5, 0.12, 9.4), 'metal', '#55585e'); m.box((s * 1.5, 3.55, 0), (0.22, 0.08, 9), 'glow', '#a8b8d0')
        for zz in (-2.5, 0, 2.5): seat(m, (s * 2.9, -1.9, zz), s)
        seat(m, (s * 1.2, -1.9, -5.6), 0, low=True)
        # conduits, lockers and fittings along the walls
        for j, (yy, rr, col) in enumerate(((2.75, .09, '#8a6a50'), (2.95, .06, '#707880'), (2.55, .05, '#a08040'))):
            xx = 3.45 - j * 0.12 if j < 2 else 3.62
            m.tube([(s * xx, yy, -6), (s * xx, yy, 6)], rr, 'metal', col, 8)
            for zz in (-4.5, -2, 0.5, 3, 5): m.box((s * xx, yy, zz), (rr * 2.8, rr * 2.8, 0.08), 'metal', '#44484e')
        m.tube([(s * 3.3, -2.6, -6), (s * 3.3, -2.6, 6)], 0.12, 'metal', '#8a6a50', 8)
        for zz in (-2.5, 2.5):
            for j in range(3): m.box((s * 3.95, 1.2, zz - 0.7 + j * 0.7), (0.4, 1.3, 0.64), 'hull', '#8a8e90' if j != 1 else '#9a8a70', 0.04); m.box((s * 3.74, 1.2, zz - 0.5 + j * 0.7), (0.05, 0.3, 0.05), 'metal', '#333333')
        for j in range(10):
            zz = r.uniform(-5.5, 5.5); m.box((s * r.uniform(2.2, 2.8), 3.3, zz), (r.uniform(.3, .6), r.uniform(.15, .35), r.uniform(.4, 1.2)), 'metal' if j % 2 else 'hull', '#6a6e74', 0.03, rot=(0, 0, -s * 25))
        m.tube([(s * 2.4, 2.9, -4), (s * 2.4, 2.9, 4)], 0.035, 'metal', '#c0a040', 6)
        for zz in (-4, 0, 4): m.tube([(s * 2.4, 2.9, zz), (s * 2.5, 3.4, zz)], 0.03, 'metal', '#c0a040', 5)
        m.cyl((s * 3.6, -0.4, 4.9), 0.14, 0.8, 'gloss', '#a02820', 10); m.cyl((s * 3.6, 0.4, 4.9), 0.05, 0.15, 'metal', '#333333', 6)
        m.box((s * 3.7, 0.2, -4.9), (0.5, 1.6, 1.2), 'hull', '#70747c', 0.05); m.box((s * 3.44, 0.4, -4.9), (0.05, 0.8, 0.9), 'panel')
    # deck plates with seams
    m.box((0, -3.35, 1.5), (5.4, 0.3, 17), 'metal', '#3a3c40')
    for i in range(11):
        for x in (-1.75, 0, 1.75): m.box((x, -3.17, -6.2 + i * 1.55), (1.68, 0.06, 1.48), 'metal', '#5c5e62' if (i + int(x)) % 3 else '#55575a', 0.015)
    zlathe(m, [(0, 11.8), (3.6, 11.8)], mat='hull', col='#80848a', seg=24)
    zlathe(m, [(1.6, 11.7), (1.7, 11.6), (1.8, 11.7)], mat='glow', col='#c08020', seg=24)
    zlathe(m, [(0, 11.6), (1.5, 11.75)], mat='metal', col='#70747c', seg=24)
    for i in range(6): m.box((0, 0, 11.6), (2.6, 0.12, 0.1), 'metal', '#50545a', rot=(0, 0, i * 30))
    for i in range(4): m.box((-2.2 + (i % 2) * 0.2, -2.6 + (i // 2) * 1.05, 9 + (i % 2) * 1.2), (1, 1, 1), 'hull', '#a89878', 0.05)
    m.cyl((2.3, -3.15, 10), 0.55, 2.8, 'metal', '#6a8aa0', 14)
    for y in (-2.5, -1.2): m.cyl((2.3, y, 10), 0.58, 0.1, 'metal', '#444444', 14)
    return m


def seat(m, at, s, low=False):
    # the backrest lies at local +Z; sitters face -Z, or inward from the walls
    with m(at, (0, 90 * s, 0)):
        h = 0.6 if low else 1.0
        m.box((0, 0, 0), (0.95, 0.22, 0.95), 'leather', '#4a4038', 0.08); m.box((0, -0.14, 0), (1.0, 0.08, 1.0), 'hull', '#55585e', 0.02)
        m.box((0, h / 2 + 0.05, 0.5), (0.85, h, 0.18), 'leather', '#4a4038', 0.08, rot=(8, 0, 0)); m.box((0, h / 2 + 0.05, 0.61), (0.75, h * 0.95, 0.06), 'hull', '#5a5e66', 0.02, rot=(8, 0, 0))
        for x in (-0.2, 0.2): m.box((x, h / 2 + 0.08, 0.4), (0.07, h * 0.95, 0.03), 'linen', '#8a7a50', rot=(8, 0, 0))
        if not low: m.box((0, h + 0.22, 0.6), (0.45, 0.28, 0.16), 'leather', '#4a4038', 0.07)
        for x in (-0.52, 0.52): m.box((x, 0.35, 0.05), (0.1, 0.08, 0.7), 'leather', '#2e2a28', 0.03); m.box((x, 0.15, 0.2), (0.05, 0.4, 0.08), 'metal', '#55585e')
        m.box((0, -0.7, 0), (0.25, 1.2, 0.25), 'metal', '#555555'); m.box((0, -1.22, 0), (0.7, 0.06, 0.7), 'metal', '#444444')


def gear(m, at, r, teeth, w=0.3, mat='rust', col='#b8a898', spokes=6):
    """A spoked cog turning about X."""
    with m(at, (0, 90, 0)):
        a = np.linspace(0, 2 * np.pi, 24 if r > 1 else 12, endpoint=False)
        m.raw(geo.tube(np.stack([np.cos(a) * r * 0.9, np.sin(a) * r * 0.9, a * 0], 1), w * 0.55, 5, closed=True, up=(0, 0, 1), flat=1.3), mat, col)
        for i in range(teeth):
            t = i / teeth * 2 * np.pi; m.box((math.cos(t) * r * 1.02, math.sin(t) * r * 1.02, 0), (r * 0.16, 2 * np.pi * r / teeth * 0.5, w), mat, col, 0.01, rot=(0, 0, math.degrees(t)))
        for i in range(spokes):
            t = i / spokes * 2 * np.pi; m.box((math.cos(t) * r * 0.48, math.sin(t) * r * 0.48, 0), (r * 0.85, r * 0.12, w * 0.6), mat, col, 0.01, rot=(0, 0, math.degrees(t)))
        m.cyl((0, 0, -w * 0.8), r * 0.2, w * 1.6, 'metal', '#8a8078', 12, rot=(90, 0, 0))
        for i in range(6 if r > 1 else 0): t = i * 1.047; m.cyl((math.cos(t) * r * 0.14, math.sin(t) * r * 0.14, w * 0.8), r * 0.025, w * 0.2, 'metal', '#504840', 6, rot=(90, 0, 0))


@kit('works')
def winch():
    """The elevator winch of London Tree, driven by three bicycles. Riders face -Z."""
    W, D = '#7a5a3c', '#5a4030'
    m = Model('winch'); m.bake = dict(dist=2)
    for s in (-1, 1):
        x = s * 3.4
        m.box((x, 0.2, 0), (0.5, 0.4, 5.4), 'wood', D)
        for z in (-1, 1):
            m.box((x, 2.3, z * 1.1), (0.4, 4.8, 0.4), 'wood', W, rot=(-z * 26, 0, 0))
            m.box((x, 0.5, z * 2.1), (0.5, 0.3, 0.6), 'rust', '#a09080')
        m.box((x, 1.6, 0), (0.3, 0.3, 3.0), 'wood', W); m.box((x, 2.9, 0), (0.28, 0.28, 1.8), 'wood', W)
        m.box((x, 4.4, 0), (0.6, 0.8, 0.9), 'rust', '#a09080', 0.06)
    for z in (-2.3, 2.3): m.box((0, 0.15, z), (7.4, 0.3, 0.4), 'wood', D)
    for s in (-1, 1): m.box((s * 1.6, 1.2, -2.3), (3.6, 0.22, 0.22), 'wood', W, rot=(0, 0, s * 30))
    # the line leaving the drum
    m.tube([(0, 4.4, -1.75), (0, 12, -0.6), (0, 30, 0)], 0.3, 'knit', '#a89878', 8)
    # drive shaft and bicycles
    m.tube([(-4.4, 0.55, 3.9), (4.4, 0.55, 3.9)], 0.08, 'metal', '#807870', 8)
    for s in (-1, 1):
        m.box((s * 4.3, 0.4, 3.9), (0.4, 0.8, 0.5), 'wood', D)
        for o in (-1, 1): m.tube([(s * 4.1, 0.55 + o * 0.5, 3.9 + o * 0.3), (s * 4.1, 4.4 + o * 1.6, o * 1.3)], 0.06, 'leather', '#3a2c20', 5)
    for x in (-2.2, 0, 2.2):
        with m((x, 0, 4.2)):
            m.box((0, 0.06, 0), (0.7, 0.12, 1.8), 'planks', '#b09878')
            for a_, b_ in (((0, 0.1, 0.7), (0, 1.15, 0.1)), ((0, 0.1, -0.8), (0, 1.5, -0.55)), ((0, 0.55, -0.3), (0, 1.15, 0.1)), ((0, 0.55, -0.3), (0, 1.4, -0.57)), ((0, 1.05, 0.05), (0, 1.3, -0.58))):
                m.tube([a_, b_], 0.04, 'metal', '#6a7078', 6)
            m.box((0, 1.2, 0.1), (0.3, 0.1, 0.42), 'leather', '#4a3020', 0.04)
            m.tube([(-0.35, 1.6, -0.45), (-0.2, 1.55, -0.58), (0.2, 1.55, -0.58), (0.35, 1.6, -0.45)], 0.03, 'metal', '#6a7078', 6)
            for s in (-1, 1): m.tube([(s * 0.24, 1.57, -0.54), (s * 0.36, 1.6, -0.44)], 0.045, 'leather', '#2e2420', 6)
            m.cyl((-0.03, 0.55, -0.3), 0.28, 0.06, 'metal', '#909090', 12, rot=(0, 0, -90))
            for s in (-1, 1): m.box((s * 0.2, 0.55 + s * 0.16, -0.3 + s * 0.1), (0.16, 0.05, 0.14), 'metal', '#404040')
            m.tube([(-0.2, 1.25, 0.25), (0, 1.6, 0.3), (0.2, 1.25, 0.25)], 0.025, 'leather', '#6a4a30', 4, n=8)
    d = Model('drum'); d.bake = dict(dist=1.5)
    d.cyl((-4.6, 0, 0), 0.2, 9.2, 'metal', '#807870', 10, rot=(0, 0, -90))
    d.cyl((-2.6, 0, 0), 1.3, 5.2, 'planks', '#b09878', 20, rot=(0, 0, -90))
    for s in (-1, 1):
        d.cyl((s * 2.6 - 0.12, 0, 0), 2.1, 0.24, 'planks', '#a08868', 24, rot=(0, 0, -90))
        for i in range(6): t = i * 1.047; d.box((s * 2.75, math.cos(t) * 1.1, math.sin(t) * 1.1), (0.1, 1.9, 0.25), 'rust', '#a09080', rot=(math.degrees(t), 0, 0))
        gear(d, (s * 4.1, 0, 0), 2.0, 24, 0.3)
        d.cyl((s * 3.0 - 0.1, 0, 0), 0.45, 0.2, 'metal', '#8a847c', 10, rot=(0, 0, -90))
    n = 12 * 14; t = np.linspace(0, 1, n); a = t * 12 * 2 * np.pi
    rr = 1.5 + 0.06 * np.sin(t * 40)
    d.raw(geo.tube(np.stack([-2.3 + 4.6 * t, np.cos(a) * rr, np.sin(a) * rr], 1), 0.2, 5), 'knit', '#a89878')
    p = Model('pinion'); p.bake = dict(dist=0.5)
    for s in (-1, 1): gear(p, (s * 4.1, 0, 0), 0.55, 10, 0.25, 'metal', '#8a847c', 4)
    return [m, d, p]


if __name__ == '__main__':
    a = args(); pv = 'preview' in a
    for g in [x for x in a if x in KITS] or list(KITS):
        bl.reset(); ms = []
        for f in KITS[g]:
            r = f(); ms += r if isinstance(r, list) else [r]
        export(g, ms, pv)
