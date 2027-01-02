# Modelling helpers shared by the orbital pieces and sets. Works on any Geo.
import math, random
import numpy as np
import scene
from scene import *
import orbitart as oa
from art import sub

LK = 6.0
def lc(c): return tuple(float(v) for v in lin2srgb(kelvin(c))) if isinstance(c, (int, float)) else hexc(c)
def L(g, p, c=3000, i=3, **k): g.point(p, c, i * LK, **k)

WIRE = ['#1a1a1a', '#1a1a1a', '#2a2a2c', '#6a2018', '#8a6a20', '#1e3050', '#5a5a55', '#2a4a30']
RASTA = ['#a8281e', '#d0a020', '#2a7038']
def wire(c='#1a1a1a'): return Mat('rubber', c, 0.55, 0)
def tape(c='#9a9a96'): return Mat('plain', c, 0.6, 0)
def bit(i, c='#ffffff'): return oa.M('ob_bits', c), sub(i, 4, 4, 0.02)
def face(g, i, x, y, z, w, h, c='#ffffff', ry=0.0):
    m, uv = bit(i, c); g.panel(m, x, y, z, w, h, ry, uv)
def leds(g, i, x, y, z, w, h, e=2.0, mode='emit'):
    g.panel(oa.lit('ob_leds', e, mode=mode, x=(i * 0.37) % 1), x, y, z, w, h, 0, sub(i, 4, 4, 0.02))
def screen(g, i, x, y, z, w, h, e=1.6, c='#ffffff'):
    g.panel(oa.scr('ob_screens', e, c, x=(i * 0.29) % 1), x, y, z, w, h, 0, sub(i, 2, 2, 0.01))

def sideext(g, mat, prof, w, x=0.0, **k): return g.ext(mat, [(-a, b) for a, b in prof], w, x=x - w / 2, axis='x', **k)
def slope(g, mat, a, b, w, off=0.004, uv=(0, 0, 1, 1), x=0.0):
    d = norm(A((b[0] - a[0], b[1] - a[1]))); n = A((d[1], -d[0])) * off
    g.add(mat, quad((x - w / 2, a[1] + n[1], a[0] + n[0]), (w, 0, 0), (0, b[1] - a[1], b[0] - a[0]), uv=uv))
def two(g, mat, m, M_=None): g.add(mat, m, M_); g.add(mat, m.flip(), M_)
def tinted(m, c):
    m = m.copy(); m.C = np.tile(A(c), (len(m.P), 1)) if np.ndim(c) < 2 else A(c); return m

def strip(g, a, b, w=0.05, c='#9a9a96', z=0.0, n=(0, 0, 1)):
    """A strip of tape lying on a surface."""
    a, b, n = A(a), A(b), A(n); d = b - a; s = norm(np.cross(n, d)) * w
    g.add(oa.M('ob_tape', c, mode='cut'), quad(a - s / 2, d, s, uv=(0, 0, 1, 1)))

def loom(g, pts, n=5, r=0.012, spread=0.04, seed=0, cols=WIRE, k=4, ties=0, sides=5):
    """A bundle of cables following a path, each wandering a little."""
    R = random.Random(seed); P = spline(pts, k) if len(pts) > 2 else np.array([A(pts[0]) + (A(pts[1]) - A(pts[0])) * t for t in np.linspace(0, 1, k * 2)])
    t, S, U = frames(P)
    for i in range(n):
        a = i * 2.4 + R.random(); q = spread * math.sqrt((i + 0.5) / n); ph = R.uniform(0, 6); tw = R.uniform(-1.5, 1.5)
        s = np.linspace(0, 1, len(P)); ang = a + tw * s; wob = q * (1 + 0.5 * np.sin(s * 9 + ph))
        Q = P + S * (np.cos(ang) * wob)[:, None] + U * (np.sin(ang) * wob)[:, None]
        g.tube(wire(R.choice(cols)), Q, r * R.uniform(0.6, 1.4), sides, caps=False)
    for j in range(ties):
        i = int((j + 0.5) / ties * (len(P) - 1)); g.rod(tape('#8a8a84'), P[i] - t[i] * 0.025, P[i] + t[i] * 0.025, spread * 1.2 + r, 8, caps=False)
    return P

def droop(g, a, b, n=3, sag=0.3, r=0.01, spread=0.06, seed=0, cols=WIRE, seg=8):
    R = random.Random(seed)
    for _ in range(n):
        o = lambda: np.array([R.uniform(-spread, spread) for _ in range(3)])
        g.tube(wire(R.choice(cols)), catenary(A(a) + o(), A(b) + o(), sag * R.uniform(0.7, 1.4), seg), r * R.uniform(0.6, 1.5), 4, caps=False)

def hose(g, pts, r, mat, pitch=0.05, n=8):
    """Corrugated flexible duct."""
    P = spline(pts, 12); L_ = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    m = max(4, int(L_[-1] / pitch) * 2); s = np.linspace(0, L_[-1], m + 1)
    Q = np.stack([np.interp(s, L_, P[:, i]) for i in range(3)], 1)
    g.add(mat, tube(Q, np.where(np.arange(m + 1) % 2, r, r * 0.88), n, caps=False))

def valve(g, x, y, z, r=0.08, c='#a02a20'):
    """Hand wheel facing +z."""
    m = enamel(c); g.torus(m, x, y, z, r, r * 0.12, 16, 5, axis='z'); g.cyl(steel(), x, y, z - r, r * 0.2, r * 1.1, 8, axis='z')
    for i in range(3): a = i * TAU / 3; g.rod(m, (x, y, z), (x + math.cos(a) * r, y + math.sin(a) * r, z), r * 0.08, 4, caps=False)

def soft(w, h, d, e=0.35, seed=0, amp=0.0, n=12, m=8):
    q = superellipsoid(w, h, d, e, n=n, m=m)
    return displace(q, amp, 6 / max(w, h, d), seed, 2) if amp else q

def fit_uv(m, w, h, uv=(0, 0, 1, 1), cx=0.0, cy=0.0):
    """Project a picture onto a mesh lying in xy."""
    m = m.copy(); u = np.clip((m.P[:, 0] - cx) / w + 0.5, 0, 1); v = np.clip((m.P[:, 1] - cy) / h + 0.5, 0, 1)
    m.UV = np.c_[uv[0] + u * (uv[2] - uv[0]), uv[1] + v * (uv[3] - uv[1])]; return m
def fit_top(m, w, d, uv=(0, 0, 1, 1)):
    m = m.copy(); u = np.clip(m.P[:, 0] / w + 0.5, 0, 1); v = np.clip(0.5 - m.P[:, 2] / d, 0, 1)
    m.UV = np.c_[uv[0] + u * (uv[2] - uv[0]), uv[1] + v * (uv[3] - uv[1])]; return m

def hanging(w, h, seed=0, folds=5, depth=0.06, sag=0.1, nx=None, ny=8, pins=0, uv=(0, 0, 1, 1), flare=0.0, rag=0.0):
    """Cloth hanging in xy from y=h down to 0, with picture UVs. pins>0 scallops the top edge between ties."""
    nx = nx or max(12, folds * 6); u, v = np.meshgrid(np.linspace(0, 1, nx + 1), np.linspace(0, 1, ny + 1))
    ph = fbm(np.stack([u * 2.5, v * 0.8, u * 0 + seed], -1), 2, seed) * 5
    amp = 0.5 + fbm(np.stack([u * 4, v * 0.5, u * 0 + 3], -1), 2, seed + 7)
    z = np.sin(u * folds * TAU + ph) * depth * amp * (0.45 + 0.75 * (1 - v)) + (fbm(np.stack([u * 10, v * 3, u * 0], -1), 3, seed + 5) - 0.5) * depth * 1.5
    drop = sag * 4 * u * (1 - u)
    if pins: drop = drop + sag * 0.5 * np.sin((u * pins % 1) * PI)
    y = v * h - drop * v ** 1.5
    if rag: y = y + rag * (fbm(np.stack([u * 6, u * 0, u * 0 + 1], -1), 2, seed + 2) - 0.5) * 2 * (1 - v)
    x = (u - 0.5) * w * (1 + flare * (1 - v))
    return grid(np.stack([x, y, z], -1), np.stack([uv[0] + u * (uv[2] - uv[0]), uv[1] + v * (uv[3] - uv[1])], -1))

def bolts4(g, x0, y0, x1, y1, z, r=0.012, mat=None):
    for (a, b) in ((x0, y0), (x1, y0), (x0, y1), (x1, y1)): g.cyl(mat or steel('#808080'), a, b, z, r, r * 0.7, 6, axis='z', caps='t')

def text(g, t, x, y, z, h, c='#d8d0b8', f='stencil', a=0.85, maxw=None):
    n, ar = oa.label(t, c, f)
    if maxw and h * ar > maxw: h = maxw / ar
    g.panel(oa.dec(n, a), x, y, z + 0.004, h * ar, h); return h * ar
def sign(g, t, x, y, z, h, fg='#ffffff', bg='#202020', f='cond', e=0.0, d=0.03, maxw=None, **k):
    n, ar = oa.board(t, fg, bg, f, **k)
    if maxw and h * ar > maxw: h = maxw / ar
    w = h * ar
    if d: g.box(paint(bg, 0.5), x - w / 2, y - h / 2, z, x + w / 2, y + h / 2, z + d, 0.005)
    g.panel(oa.lit(n, e) if e else oa.M(n), x, y, z + d + 0.003, w, h); return w
