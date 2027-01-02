"""Palette and small fittings shared by every compartment of Theseus."""
import math, random
import numpy as np
from model import *
import atlas

# palette: pale composite, brushed alloy, graphite structure, a few signal colours
BONE = comp('#bcb8ae', w=0.3); BONE2 = comp('#a09d95', w=0.35); PALE = paint('#aeada6', w=0.45); GREY = paint('#787a7a', w=0.5); SLATE = worn('#55585a', w=0.6)
GRAPH = dark('#34373a'); BLACK = rubber('#1b1c1d'); ALU = alloy('#b8bab9'); STEEL = steel('#8d9092'); GUN = steel('#55585c', 0.4)
CHROME = chrome(); BRASS = alloy('#b08d57', 0.35); COPPER = alloy('#b87350', 0.35)
ORANGE = paint('#c4622a', w=0.6); YELLOW = paint('#c79a2c', w=0.6); RED = paint('#9c2f26', w=0.5); TEAL = paint('#3f6f73', w=0.4); BLUE = paint('#3d5878', w=0.4)
OLIVE = worn('#6b6d5c'); WHITE = comp('#cfcfc9', 0.35, 0.15); CARBON = Mat('carbon', '#3a3c3e', 0.35, 0.2, 0.1)
SCREENBG = gloss('#0c0e10', 0.15)
WEB = cloth('#4a4a44', 'webbing', w=0.1); WEB2 = cloth('#8a5a2c', 'webbing', w=0.1); WEB3 = cloth('#6d6a5e', 'webbing', w=0.1)
CABLES = [rubber('#1c1d1f', 0.55), rubber('#2b2d30', 0.55), rubber('#5a2a22', 0.5), rubber('#2c3c52', 0.5), rubber('#8a8478', 0.6), rubber('#7a5a22', 0.5)]


def lamp(ch='key', e=5.0, c='#ffffff', anim=0): return glow(c, e, ch, anim)
def led(c='#60e090', e=3.0, anim=0): return glow(c, e, 'fixed', anim)
def scr(name, e=1.6, ch='screen', anim=6): return Mat('plain', '#ffffff', 0.12, mode=ATLAS, e=e, g=ch, anim=anim, rect=name)
def pic(name, r=0.6, c='#ffffff'): return Mat('plain', c, r, mode=ATLAS, e=0, g='fixed', rect=name)
def dec(name, c='#ffffff', a=0.85, r=0.6): return Mat('plain', c, r, cls=DECAL, rect=name, a=a, cast=False)


def decal(g, name, x, y, z, w, c='#ffffff', a=0.85, h=None, rot=0.0, ry=0.0):
    """A marking on a wall facing +z."""
    h = h or w / atlas.aspect(name)
    g.add(dec(name, c, a), quad((-w / 2, -h / 2, 0), (w, 0, 0), (0, h, 0), uv=(0, 0, 1, 1)), xf(x, y, z + 0.004, ry, rz=rot))
def fdecal(g, name, x, y, z, w, c='#ffffff', a=0.7, rot=0.0, d=None):
    g.top(dec(name, c, a), x, y + 0.006, z, w, d or w / atlas.aspect(name), rot)


def screen(g, name, x, y, z, w, h=None, e=1.6, body=GRAPH, t=0.03, bez=0.025, light=0.0, ch='screen'):
    """A framed display facing +z, its back at z."""
    h = h or w / atlas.aspect(name)
    g.cc(body, x, y, z + t / 2, w + bez * 2, h + bez * 2, t, bev=min(0.008, t / 3))
    g.panel(scr(name, e, ch), x, y, z + t + 0.002, w, h)
    if light:
        col = {'s_fab': '#f0a848', 's_orbit': '#f0a848', 's_tac': '#f0a848', 's_b': '#f0a848', 's_med': '#8fd8a0', 's_spec': '#8fd8a0', 's_c': '#8fd8a0', 's_warn': '#f05848', 's_red': '#f05848'}.get(name, '#8ccce8')
        g.area((x, y, z + t + 0.05), (w / 2, 0, 0), (0, h / 2, 0), light, 'screen', c=col, d=(0, 0, 1), rng=5, key=False)


def plate(g, mat, x, y, z, w, h, t=0.02, c=0.0, bev=0.006):
    """A panel on the wall plane z, standing out by t."""
    if c: g.ext(mat, chamfer_rect(w, h, c, x, y), t, z=z, bev=bev, caps='t')
    else: g.box(mat, x - w / 2, y - h / 2, z, x + w / 2, y + h / 2, z + t, bev=bev, skip='z')

def frame(g, mat, x, y, z, w, h, b=0.05, t=0.05, c=0.0, bev=0.008):
    o = chamfer_rect(w, h, c, x, y) if c else rrect(w, h, 0, cx=x, cy=y); i = chamfer_rect(w - 2 * b, h - 2 * b, c * 0.6, x, y) if c else rrect(w - 2 * b, h - 2 * b, 0, cx=x, cy=y)
    g.ext(mat, o, t, z=z, holes=[i], bev=bev, caps='t')

def bolts(g, pts, z, r=0.012, mat=STEEL):
    with g.mode(fine=True):
        for x, y in pts: g.cyl(mat, x, y, z, r, r * 0.6, n=6, axis='z', caps='t')
def corners(g, x, y, z, w, h, i=0.04, r=0.012): bolts(g, [(x + a * (w / 2 - i), y + b * (h / 2 - i)) for a in (-1, 1) for b in (-1, 1)], z, r)

def vent(g, x, y, z, w, h, mat=GREY, n=None):
    frame(g, mat, x, y, z, w, h, 0.03, 0.03, bev=0.005)
    g.panel(BLACK, x, y, z + 0.004, w - 0.05, h - 0.05, uv=None)
    n = n or max(3, int(h / 0.05)); s = (h - 0.06) / n
    for i in range(n):
        yy = y - h / 2 + 0.03 + (i + 0.5) * s
        with g.at(x, yy, z + 0.015, rx=0.7): g.cc(mat.k(0.8), 0, 0, 0, w - 0.06, s * 1.1, 0.006, bev=0)

def handle(g, x, y, z, L=0.4, vert=False, mat=YELLOW, r=0.016, out=0.07):
    """A grab handle on the wall."""
    with g.at(x, y, z, rz=PI / 2 if vert else 0):
        g.pipe(mat, [(-L / 2, 0, 0), (-L / 2, 0, out), (L / 2, 0, out), (L / 2, 0, 0)], r, bend=0.03, n=8)
        for s in (-1, 1): g.cyl(GRAPH, s * L / 2, 0, 0, r * 2, 0.015, n=8, axis='z', caps='t')

def buckle(g, x, y, z, s=1.0, mat=ALU):
    with g.mode(fine=True):
        g.cc(mat, x, y, z, 0.06 * s, 0.045 * s, 0.012 * s, bev=0.003); g.cc(GRAPH, x, y, z + 0.007 * s, 0.03 * s, 0.02 * s, 0.004, bev=0)

def latch(g, x, y, z, mat=STEEL):
    with g.mode(fine=True): g.cc(GRAPH, x, y, z + 0.006, 0.05, 0.09, 0.012, bev=0.003); g.cc(mat, x, y + 0.005, z + 0.016, 0.03, 0.06, 0.01, bev=0.003)

def leds(g, x, y, z, n=4, dx=0.03, cols=('#60e090', '#60e090', '#f0a040', '#60c0f0'), s=0.012):
    for i in range(n): g.cc(led(g.rng.choice(cols), 2.5, g.rng.choice([0, 0, 1, 4, 5])), x + i * dx, y, z, s, s, 0.006, bev=0)

def strip(g, a, b, ch='key', i=0.0, w=0.05, e=5.0, d=(0, -1, 0), housing=GRAPH, rng=None, **k):
    """A light bar from a to b shining along d."""
    a, b, d = A(a), A(b), norm(d); L = np.linalg.norm(b - a)
    with g.at(m=align(a, b, d)):
        if housing is not None: g.box(housing, -w * 0.8, -0.04, 0, w * 0.8, 0.0, L, bev=0.006)
        g.box(lamp(ch, e), -w / 2, -0.005, 0.02, w / 2, 0.012, L - 0.02, bev=0)
    if i: g.bar(a + d * 0.08, b + d * 0.08, i, ch, rng=rng, d=d, **k)

def downlight(g, p, d=(0, -1, 0), ch='key', i=10, r=0.08, cone=80, e=8, rng=None, **k):
    p, d = A(p), norm(d)
    with g.at(m=align(p, p + d)):
        g.lathe(GRAPH, 0, 0, 0, [(0, -0.08), (r * 1.3, -0.08), (r * 1.35, 0.0), (r * 1.1, 0.01), (r, -0.01)], 16, axis='z')
        g.cyl(lamp(ch, e), 0, 0, -0.012, r, 0.006, n=16, axis='z', caps='t')
    if i: g.spot(p + d * 0.06, d, i, ch, cone=cone, rng=rng, rad=r, **k)

def beacon(g, p, d=(0, 1, 0), ch='emerg', i=6, rng=9):
    p, d = A(p), norm(d)
    with g.at(m=align(p, p + d)):
        g.cyl(GRAPH, 0, 0, 0, 0.09, 0.04, n=12, axis='z'); g.lathe(lamp(ch, 8), 0, 0, 0.04, [(0.065, 0), (0.065, 0.07), (0.04, 0.11), (0, 0.12)], 12, axis='z')
        for a in range(3):
            with g.at(rz=a * TAU / 3): g.box(GRAPH, 0.065, -0.006, 0.04, 0.078, 0.006, 0.15, bev=0)
    if i: g.point(p + d * 0.25, i, ch, rng=rng, rad=0.1)


def flange(g, p, d, r, mat=STEEL):
    p, d = A(p), norm(d); t = max(0.02, r * 0.5)
    g.rod(mat, p - d * t / 2, p + d * t / 2, r * 1.35, n=10)

def run(g, mat, pts, r, every=0.0, fl=STEEL, bend=None):
    """A pipe with collars along its straight lengths."""
    pts = A(pts); g.pipe(mat, pts, r, bend=bend)
    if every:
        for a, b in zip(pts[:-1], pts[1:]):
            L = np.linalg.norm(b - a); n = int(L / every)
            for i in range(n): flange(g, a + (b - a) * (i + 0.5) / n, b - a, r, fl)

def loom(g, pts, n=5, r=0.012, spread=0.05, sag=0.0, seed=0, mats=None, ties=0.0, k=6):
    """A bundle of cables wandering along a path."""
    R = random.Random(seed); path = spline(pts, k) if len(pts) > 2 else np.linspace(A(pts[0]), A(pts[1]), k * 2 + 1)
    t, S, U = frames(path); L = len(path); u = np.linspace(0, 1, L)
    for i in range(n):
        a = i / n * TAU + R.random(); rr = r * R.uniform(0.7, 1.4); ph = R.random() * 6; f = R.uniform(1, 3)
        o = spread * (0.6 + 0.4 * np.sin(u * f * TAU + ph)) * np.sin(u * PI) ** 0.5 + r
        ang = a + u * R.uniform(-2, 2)
        q = path + (S * np.cos(ang)[:, None] + U * np.sin(ang)[:, None]) * o[:, None]
        if sag: q = q + np.c_[u * 0, -sag * R.uniform(0.6, 1.3) * np.sin(u * PI), u * 0]
        g.tube((mats or CABLES)[R.randrange(len(mats or CABLES))], q, rr, n=5, caps=False)
    if ties:
        tot = np.linalg.norm(np.diff(path, axis=0), axis=1).sum(); m = max(1, int(tot / ties))
        for j in range(m):
            i = int((j + 0.5) / m * (L - 1)); g.rod(GRAPH, path[i] - t[i] * 0.015, path[i] + t[i] * 0.015, spread * 0.8 + r * 1.5, n=8)

def hose(g, mat, pts, r=0.03, k=8):
    g.tube(mat.but(layer='ribbed', s_=max(0.3, r * 12)), spline(pts, k), r, n=8, caps=False)

def valve(g, p, d=(0, 0, 1), r=0.08, mat=RED):
    p, d = A(p), norm(d)
    with g.at(m=align(p, p + d)):
        g.rod(STEEL, (0, 0, 0), (0, 0, 0.1), 0.015); g.torus(mat, 0, 0, 0.1, r, 0.012, 16, 6, axis='z')
        for a in range(3): g.rod(mat, (0, 0, 0.1), (math.cos(a * 2.1) * r, math.sin(a * 2.1) * r, 0.1), 0.008, n=4)

def greebles(g, x0, x1, y0, y1, z, n=10, dmax=0.08, mats=(GREY, SLATE, GRAPH, STEEL, BONE2), seed=0, smax=0.3):
    R = random.Random(seed)
    for _ in range(n):
        w, h = R.uniform(0.04, smax), R.uniform(0.03, smax * 0.7)
        if w > x1 - x0 or h > y1 - y0: continue
        x, y, d = R.uniform(x0, x1 - w), R.uniform(y0, y1 - h), R.uniform(0.015, dmax); m = R.choice(mats)
        if R.random() < 0.25: g.cyl(m, x + w / 2, y + h / 2, z, min(w, h) / 2, d, n=10, axis='z', caps='t')
        else: g.box(m, x, y, z, x + w, y + h, z + d, bev=0.005, skip='z')

def net(g, x0, x1, y0, y1, z, step=0.2, bulge=0.08, mat=WEB, w=0.025):
    """Cargo netting over a rectangle on the wall."""
    nx, ny = max(2, round((x1 - x0) / step)), max(2, round((y1 - y0) / step))
    def P(u, v): return (x0 + (x1 - x0) * u, y0 + (y1 - y0) * v, z + bulge * math.sin(u * PI) * math.sin(v * PI))
    for i in range(nx + 1): g.strap(mat, [P(i / nx, j / ny) for j in range(ny + 1)], w, up=(0, 0, 1))
    for j in range(ny + 1): g.strap(mat, [P(i / nx, j / ny) for i in range(nx + 1)], w, up=(0, 0, 1))


# ------------------------------------------------------------------ small things
def _crate(g, c, w=1.0, h=0.8, d=0.7, lab='l0', tint='#ffffff', k=1.0):
    m = worn(c, 0.55, 0.6); b = min(0.03, h * 0.1); sk = photo('p_case', tint, 0.6, k=k)
    g.cb(m.k(0.7), 0, 0, 0, w, h, d, bev=b, seg=2)
    for ry, ww, dd in ((0, w, d), (PI, w, d), (PI / 2, d, w), (-PI / 2, d, w)):
        with g.at(ry=ry): g.skin(sk, 0, h / 2, dd / 2 + 0.003, ww - 2 * b, h - 2 * b)
    with g.at(0, h + 0.003, 0, rx=-PI / 2): g.skin(sk, 0, 0, 0, w - 2 * b, d - 2 * b, (0.3, 0.42, 0.7, 0.68))
    for sx in (-1, 1):
        for sz in (-1, 1): g.cb(BLACK, sx * (w / 2 - b), 0, sz * (d / 2 - b), b * 2.6, b * 2.6, b * 2.6, bev=b * 0.5)
    decal(g, lab, w * 0.0, h * 0.55, d / 2 + 0.004, min(0.2, w * 0.25))
for i, (c, t, k) in enumerate((('#6b6d5c', '#ffffff', 1.0), ('#8a8c88', '#e8f0ff', 1.7), ('#9a6a3a', '#ffb070', 1.8), ('#4f5d66', '#a8c8ff', 1.2))): family(f'crate{i}', _crate, c, 1.0, 0.8, 0.7, f'l{i}', t, k)
family('case0', _crate, '#3c3f42', 0.55, 0.22, 0.4, 'l4', '#e0e8ff', 0.5); family('case1', _crate, '#b8b6ae', 0.5, 0.3, 0.36, 'l5', '#f0f4ff', 2.0); family('case2', _crate, '#a8552a', 0.45, 0.35, 0.35, 'l2', '#ff9050', 2.0)

def _bag(g, c, w=0.6, h=0.4, d=0.4, seed=0):
    """A soft stowage bag with straps."""
    m = fabric(c, 1.9, 0.15, s_=0.6)
    s = superellipsoid(w, h, d, 0.35, 0.3, 16, 10); s = displace(s, 0.012, 6, seed, 2); g.add(m, s, T(0, h / 2, 0))
    for sx in (-0.25, 0.25):
        x = sx * w; g.strap(WEB, [(x, 0.02, d / 2 - 0.02), (x, h * 0.3, d / 2 + 0.008), (x, h * 0.75, d / 2 + 0.008), (x, h + 0.004, d * 0.3), (x, h + 0.004, -d * 0.3), (x, h * 0.75, -d / 2 - 0.008)], 0.035, up=(0, 0, 1))
        buckle(g, x, h * 0.55, d / 2 + 0.015, 0.8)
    g.panel(pic(f'l{seed % 6}'), 0, h * 0.55, d / 2 + 0.012, 0.12, 0.06)
    g.tube(WEB, [(-0.08, h - 0.01, 0), (-0.05, h + 0.04, 0), (0.05, h + 0.04, 0), (0.08, h - 0.01, 0)], 0.01, n=4)
for i, (c, s) in enumerate((('#b8b2a2', (0.6, 0.4, 0.4)), ('#7c8070', (0.8, 0.45, 0.45)), ('#c8c4b8', (0.45, 0.45, 0.45)), ('#5d6670', (0.7, 0.35, 0.5)), ('#a8744a', (0.5, 0.3, 0.35)))): family(f'bag{i}', _bag, c, *s, i)

@mod()
def duffel(g):
    m = cloth('#5c6258', 'fabric', w=0.15)
    s = superellipsoid(0.8, 0.34, 0.36, 0.7, 0.5, 18, 10); g.add(m, displace(s, 0.015, 5, 3, 2), T(0, 0.16, 0))
    for x in (-0.18, 0.18): g.add(WEB, torus(0.175, 0.012, 16, 4), xf(x, 0.165, 0, rz=PI / 2, s=(1, 1, 1.06)))
    g.tube(WEB, spline([(-0.18, 0.3, 0.08), (0, 0.42, 0.1), (0.18, 0.3, 0.08)], 5), 0.012, n=4)

@mod()
def medkit(g):
    g.cb(WHITE, 0, 0, 0, 0.42, 0.16, 0.3, bev=0.02); g.cb(RED, 0, 0.07, 0, 0.425, 0.02, 0.305, bev=0.005); g.top(pic('crossym'), 0, 0.162, 0, 0.14, 0.14)
    g.cc(GRAPH, 0, 0.08, 0.16, 0.14, 0.03, 0.03)

def _bottle(g, c, h=0.9, r=0.11):
    g.lathe(paint(c, 0.35, 0.5), 0, 0, 0, [(0, 0), (r * 0.8, 0), (r, 0.04), (r, h * 0.78), (r * 0.8, h * 0.9), (r * 0.35, h * 0.96), (r * 0.3, h)], 16)
    g.cyl(BRASS, 0, h, 0, 0.025, 0.07, n=8); g.cyl(GRAPH, 0, h + 0.07, 0, 0.04, 0.02, n=8)
    for y in (0.25, 0.6): g.cyl(GRAPH, 0, h * y, 0, r + 0.008, 0.04, n=16, caps='')
    g.cyl(WHITE, 0, h * 0.4, 0, r + 0.002, 0.1, n=16, caps='')
family('bottle0', _bottle, '#4c6e58'); family('bottle1', _bottle, '#b8b8b0', 0.7, 0.1); family('bottle2', _bottle, '#8c3a2c', 0.6, 0.09)

@mod(ground=False)
def extinguisher(g):
    g.lathe(paint('#a82a20', 0.3, 0.4), 0, 0, 0.1, [(0, 0), (0.07, 0), (0.08, 0.03), (0.08, 0.42), (0.05, 0.48), (0.02, 0.5)], 14)
    g.cb(GRAPH, 0, 0.5, 0.1, 0.04, 0.06, 0.04); g.cc(GRAPH, 0.04, 0.57, 0.1, 0.14, 0.015, 0.03)
    g.tube(BLACK, spline([(0, 0.53, 0.12), (-0.1, 0.5, 0.14), (-0.11, 0.25, 0.14)], 4), 0.012); g.cc(GRAPH, 0, 0.25, 0.02, 0.1, 0.3, 0.04)
    g.cyl(WHITE, 0, 0.18, 0.1, 0.081, 0.12, n=14, caps='')

@mod(ground=False)
def jbox(g):
    """Junction box on a wall."""
    g.cc(GREY, 0, 0, 0.07, 0.36, 0.46, 0.14, bev=0.015); plate(g, SLATE, 0, 0.02, 0.14, 0.28, 0.34, 0.012)
    leds(g, -0.08, 0.12, 0.155, 4); decal(g, 'p_hv', 0, -0.04, 0.152, 0.2)
    for x in (-0.1, 0, 0.1): g.cyl(BRASS, x, 0.23, 0.07, 0.022, 0.04, n=6); g.rod(CABLES[1], (x, 0.26, 0.07), (x, 0.9, 0.04), 0.014, caps=False)
    g.rod(CABLES[0], (0.05, -0.23, 0.07), (0.05, -0.9, 0.04), 0.02, caps=False)

@mod(ground=False)
def keypadbox(g):
    g.cc(GRAPH, 0, 0, 0.03, 0.24, 0.32, 0.06, bev=0.01); g.panel(scr('s_a', 1.4), 0, 0.06, 0.062, 0.18, 0.12)
    for i in range(3):
        for j in range(3): g.cc(led('#c8d0d0', 0.6) if (i + j) % 4 else led('#f0a040', 2), -0.05 + i * 0.05, -0.04 - j * 0.035, 0.062, 0.035, 0.022, 0.008, bev=0)

@mod(ground=False)
def wallpanel(g):
    g.cc(SLATE, 0, 0, 0.04, 0.7, 0.45, 0.08, bev=0.012); g.panel(scr('k1', 0.5, anim=0), 0, 0, 0.082, 0.62, 0.31); leds(g, -0.28, 0.19, 0.082, 6)

def _bulb(g, c):
    """A squeezebulb."""
    g.lathe(comp(c, 0.35, 0), 0, 0, 0, [(0, 0), (0.025, 0), (0.04, 0.03), (0.042, 0.07), (0.03, 0.12), (0.014, 0.15), (0.012, 0.17)], 12, angle=70)
    g.cyl(WHITE, 0, 0.165, 0, 0.015, 0.025, n=8); g.cyl(WHITE, 0, 0.05, 0, 0.0425, 0.03, n=12, caps='')
for i, c in enumerate(('#3f6f9a', '#b8742e', '#5d8a4a', '#8a3a30', '#6a5040')): family(f'bulb{i}', _bulb, c, lit='volume', aor=0.1)

def _brick(g, c):
    g.cb(Mat('foil', '#c8c8c8', 0.35, 1.0, 0), 0, 0, 0, 0.12, 0.035, 0.06, bev=0.008); g.cb(comp(c, 0.5, 0), 0, -0.001, 0, 0.05, 0.037, 0.062, bev=0.004)
for i, c in enumerate(('#a8552a', '#4c6e58', '#3d5878')): family(f'brick{i}', _brick, c, lit='volume')

@mod(lit='volume')
def tablet(g):
    g.cb(GRAPH, 0, 0, 0, 0.26, 0.012, 0.18, bev=0.004); g.top(scr('s_list', 1.0), 0, 0.013, 0, 0.23, 0.155)

@mod(lit='volume')
def mug(g):
    """An insulated coffee flask."""
    g.lathe(ALU, 0, 0, 0, [(0, 0), (0.035, 0), (0.04, 0.01), (0.04, 0.13), (0.036, 0.14)], 14); g.cyl(rubber('#6a3a2a'), 0, 0.03, 0, 0.041, 0.07, n=14, caps='')
    g.lathe(BLACK, 0, 0.14, 0, [(0.037, 0), (0.037, 0.02), (0.02, 0.035), (0, 0.035)], 14)

@mod()
def coil(g):
    for i in range(4): g.torus(CABLES[5 if i % 2 else 0], 0.01 * i, 0.015 + i * 0.022, 0, 0.22 - i * 0.01, 0.013, 20, 5)

@mod(lit='volume')
def ball(g): g.ball(rubber('#c8d040', 0.8), 0, 0.035, 0, 0.035, 12)
