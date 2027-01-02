"""Paints the sprite atlas and the tiling noise used by the effects.

    pip install numpy pillow scipy opencv-python-headless
    python3 tests/shrek-2/fx/atlas.py

assets/fx/atlas.webp  8x8 cells. R coverage (density for smoke), G shading (0.5 neutral), B highlight or accent.
assets/fx/noise.webp  tileable. R broad fbm, G billows, B vertical streaks.
games/shrek-2/fx/cells.js  cell indices by name.
"""
import os, math
import numpy as np, cv2
from PIL import Image
from scipy import ndimage

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../games/shrek-2')
OUT = os.path.join(ROOT, 'assets/fx')
C, GRID = 192, 8
S = C * 2  # supersampled canvas


def ss(a, b, x):
    d = np.asarray(b, np.float32) - a
    d = np.where(np.abs(d) < 1e-6, 1e-6, d)
    t = np.clip((x - a) / d, 0, 1)
    return t * t * (3 - 2 * t)


def grid(n=S):
    v = (np.arange(n) + .5) / n * 2 - 1
    x, y = np.meshgrid(v, -v)
    return x.astype(np.float32), y.astype(np.float32)


X, Y = grid()
R = np.hypot(X, Y)
A = np.arctan2(Y, X)
AA = 3 / S


def fbm(n, seed, base=4, octaves=5, gain=.5, ax=1, ay=1):
    """Tileable value-noise fbm in 0..1."""
    rng = np.random.default_rng(seed)
    out = np.zeros((n, n), np.float32); amp = 1; tot = 0
    for o in range(octaves):
        fx, fy = max(1, int(base * ax) << o), max(1, int(base * ay) << o)
        if fx > n or fy > n: break
        g = rng.random((fy, fx)).astype(np.float32)
        g = np.pad(g, 2, mode='wrap')
        sx, sy = n / fx, n / fy
        up = cv2.resize(g, (int((fx + 4) * sx), int((fy + 4) * sy)), interpolation=cv2.INTER_CUBIC)
        ox, oy = int(2 * sx), int(2 * sy)
        out += up[oy:oy + n, ox:ox + n] * amp; tot += amp; amp *= gain
    return norm(out / tot)


def norm(a, lo=1, hi=99):
    l, h = np.percentile(a, [lo, hi])
    return np.clip((a - l) / max(h - l, 1e-6), 0, 1).astype(np.float32)


def worley(n, cells, seed):
    rng = np.random.default_rng(seed)
    pts = (np.stack(np.meshgrid(range(cells), range(cells)), -1).reshape(-1, 2) + rng.random((cells * cells, 2))) / cells
    from scipy.spatial import cKDTree
    t = cKDTree(pts, boxsize=1.0)
    v = (np.arange(n) + .5) / n
    q = np.stack(np.meshgrid(v, v), -1).reshape(-1, 2)
    d, _ = t.query(q, k=1)
    return (d.reshape(n, n) * cells).astype(np.float32)


def blur(a, s):
    return cv2.GaussianBlur(a.astype(np.float32), (0, 0), s * S / 2) if s > 0 else a


def warp(a, dx, dy):
    n = a.shape[0]
    gx, gy = np.meshgrid(np.arange(n, dtype=np.float32), np.arange(n, dtype=np.float32))
    return cv2.remap(a.astype(np.float32), gx + dx * n / 2, gy - dy * n / 2, cv2.INTER_LINEAR, borderMode=cv2.BORDER_WRAP)


def edge(d, w=AA):
    """Coverage from a signed distance (negative inside)."""
    return ss(w, -w, d)


def poly(pts, n=S):
    img = np.zeros((n, n), np.uint8)
    p = np.array([[(x * .5 + .5) * n, (.5 - y * .5) * n] for x, y in pts], np.float32)
    cv2.fillPoly(img, [np.round(p * 8).astype(np.int32)], 255, cv2.LINE_AA, shift=3)
    return img.astype(np.float32) / 255


def lines(paths, width, n=S):
    img = np.zeros((n, n), np.uint8)
    for pts in paths:
        p = np.array([[(x * .5 + .5) * n, (.5 - y * .5) * n] for x, y in pts], np.float32)
        cv2.polylines(img, [np.round(p * 8).astype(np.int32)], False, 255, max(1, int(width * n / 2)), cv2.LINE_AA, shift=3)
    return img.astype(np.float32) / 255


def sdf(mask):
    m = (mask > .5).astype(np.uint8)
    return (ndimage.distance_transform_edt(1 - m) - ndimage.distance_transform_edt(m)).astype(np.float32) * 2 / S


def relief(h, k=1.0, light=(-.5, .7, .6)):
    gy, gx = np.gradient(h.astype(np.float32))
    nx, ny = -gx * k * S / 2, gy * k * S / 2
    l = np.sqrt(nx * nx + ny * ny + 1)
    L = np.array(light, np.float32); L /= np.linalg.norm(L)
    return np.clip((nx * L[0] + ny * L[1] + L[2]) / l, 0, 1)


def star_poly(n, r0, r1, rot=math.pi / 2, jitter=0, seed=0):
    rng = np.random.default_rng(seed)
    pts = []
    for i in range(n * 2):
        a = rot + i * math.pi / n + rng.uniform(-jitter, jitter) * .3
        r = (r0 if i % 2 == 0 else r1) * (1 - rng.uniform(0, jitter))
        pts.append((r * math.cos(a), r * math.sin(a)))
    return pts


def heart_d(x, y):
    x = np.abs(x) * 1.15; y = y * 1.15 + .55
    a = np.hypot(x - .25, y - .75) - math.sqrt(2) / 4
    m = .5 * np.maximum(x + y, 0)
    b = np.sqrt(np.minimum((x) ** 2 + (y - 1) ** 2, (x - m) ** 2 + (y - m) ** 2)) * np.sign(x - y)
    return np.where(y + x > 1, a, b) / 1.15


CELLS = []


def cell(name):
    def deco(f):
        CELLS.append((name, f)); return f
    return deco


Z = np.zeros_like(X); H = Z + .5; O = Z + 1
fall = lambda r, p=2: np.clip(1 - r, 0, 1) ** p

# ---------------------------------------------------------------- light
cell('glow')(lambda: (fall(R, 2.2), H, fall(R * 2.2, 2)))
cell('dot')(lambda: (ss(.95, .25, R), H, ss(.6, .1, R)))
cell('mote')(lambda: (np.clip(ss(.4, .15, R) + fall(R, 3) * .6, 0, 1), H, ss(.35, .1, R)))
cell('halo')(lambda: (np.exp(-R * R * 5) * ss(1, .7, R), H, np.exp(-R * R * 18)))


@cell('glint')
def _():
    ax, ay = np.abs(X), np.abs(Y)
    cross = np.maximum(np.exp(-ax * 40 * (1 + ay * 3)) * fall(ay, 1.2), np.exp(-ay * 40 * (1 + ax * 3)) * fall(ax, 1.2))
    u, v = np.abs(X + Y) * .707, np.abs(X - Y) * .707
    diag = np.maximum(np.exp(-u * 50) * fall(v * 1.8, 1.5), np.exp(-v * 50) * fall(u * 1.8, 1.5)) * .6
    core = fall(R * 1.6, 3)
    return np.clip(cross * 1.4 + diag + core, 0, 1), H, np.clip(fall(R * 2.5, 1.5) + cross * .5, 0, 1)


@cell('glint6')
def _():
    a = np.abs(((A + math.pi / 6) % (math.pi / 3)) - math.pi / 6)
    d = R * np.sin(a)
    rays = np.exp(-d * 45) * fall(R, 1.3)
    return np.clip(rays * 1.3 + fall(R * 1.8, 3), 0, 1), H, fall(R * 2.6, 1.5)


@cell('flare')
def _():
    # camera flash: long horizontal streak and a hot core
    h = np.exp(-np.abs(Y) * 30) * fall(np.abs(X), 1.5)
    v = np.exp(-np.abs(X) * 40) * fall(np.abs(Y) * 1.4, 1.5)
    core = fall(R * 1.5, 2.5)
    return np.clip(h * 1.2 + v + core * 1.2, 0, 1), H, fall(R * 2.4, 1.2)


@cell('rays')
def _():
    # shafts of light fanning out from a source
    rng = np.random.default_rng(3)
    acc = Z.copy()
    for i in range(34):
        a = (i + rng.uniform(-.4, .4)) / 34 * 2 * math.pi; w = rng.uniform(.025, .11); l = rng.uniform(.6, 1.25)
        d = np.abs((A - a + math.pi) % (2 * math.pi) - math.pi)
        acc += np.exp(-(d / w) ** 2) * fall(R / l, 1.3) * rng.uniform(.35, 1)
    return np.clip(acc * 1.1 + fall(R * 2.5, 2), 0, 1) * ss(1, .7, R), H, fall(R * 2.5, 2)


@cell('streak')
def _():
    # along Y, head at the top
    t = (Y + 1) / 2
    w = .25 + .5 * t
    a = np.exp(-(X / w) ** 2 * 6) * ss(0, .8, t) * ss(1, .85, t)
    return np.clip(a * 1.3, 0, 1), H, np.exp(-(X / w) ** 2 * 20) * ss(.3, .9, t) * ss(1, .88, t)


@cell('ring')
def _():
    return np.exp(-((R - .82) / .05) ** 2) + fall(np.abs(R - .82) * 5) * .25, H, np.exp(-((R - .82) / .025) ** 2) * .6


@cell('shock')
def _():
    n = fbm(S, 21, 6, 4)
    r = R + (n - .5) * .08
    a = ss(.5, .85, r) ** 2.5 * ss(.96, .84, r)
    return a * (.55 + .6 * n), H, np.exp(-((r - .85) / .03) ** 2) * .6


@cell('ripple')
def _():
    a = sum(np.exp(-((R - r) / w) ** 2) * k for r, w, k in [(.85, .035, 1), (.62, .03, .6), (.42, .03, .35)])
    return a, H, a * .5


@cell('swirl')
def _():
    # soft spiral arms streaked along their length
    n = fbm(S, 5, 4, 4)
    st = fbm(S, 6, 2, 5, ax=1, ay=6)
    lr = np.log(R + .1)
    ang = ((A / 6.2832 + lr * .35) % 1).astype(np.float32)
    streak = cv2.remap(st, (ang * (S - 1)).astype(np.float32), (np.clip(R, 0, .999) * (S - 1)).astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_WRAP)
    s = np.sin(A * 3 + lr * 6.6 + n * 1.5) * .5 + .5
    a = (s ** 2 * .7 + .15) * (.4 + streak) * ss(1, .45, R) * ss(.05, .35, R)
    return np.clip(a * 1.4, 0, 1), H, ss(.6, 1, streak * s) * ss(.9, .4, R)


@cell('sigil')
def _():
    # a soft ring of drifting light on the ground
    n = fbm(S, 8, 5, 4)
    ang = (A / 6.2832 + .5).astype(np.float32)
    st = fbm(S, 9, 2, 5, ax=1, ay=8)
    streak = cv2.remap(st, (ang * (S - 1)).astype(np.float32), (np.clip(R, 0, 1) * (S - 1)).astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_WRAP)
    band = np.exp(-((R - .72) / .13) ** 2)
    a = band * ss(.25, .85, streak) * 1.3 + np.exp(-((R - .8) / .02) ** 2) * .5 * ss(.3, .7, n) + fall(R, 2) * .25
    return np.clip(a, 0, 1) * ss(1, .9, R), H, ss(.7, 1, streak) * band


@cell('arc')
def _():
    # a sound wave: one curved band
    d = np.hypot(X, Y + .9)
    ang = np.arctan2(X, Y + .9)
    m = sum(np.exp(-((d - r) / .05) ** 2) * k for r, k in [(1.5, 1), (1.15, .7), (.8, .45)])
    m = m * ss(.62, .4, np.abs(ang))
    return m, H, m


@cell('disc')
def _():
    return ss(.95, .75, R) * (.6 + .4 * ss(0, .9, R)), H, Z


# ---------------------------------------------------------------- smoke
def puff(seed, lobes=11, soft=.0, rough=1.0, spread=.5):
    rng = np.random.default_rng(seed)
    h = Z.copy() - 1
    balls = [(0, 0, .5)]
    for i in range(lobes):
        a = i / lobes * 6.283 + rng.uniform(-.3, .3); d = rng.uniform(.25, spread)
        balls.append((math.cos(a) * d, math.sin(a) * d, rng.uniform(.2, .36)))
    for i in range(lobes):
        a = rng.uniform(0, 6.283); d = rng.uniform(0, .55)
        balls.append((math.cos(a) * d, math.sin(a) * d, rng.uniform(.1, .2)))
    for i, (bx, by, br) in enumerate(balls):
        q = br * br - (X - bx) ** 2 - (Y - by) ** 2
        z = np.where(q > 0, np.sqrt(np.maximum(q, 0)) - (0 if i == 0 else rng.uniform(0, .15)), -1)
        k = .08
        m = np.clip(.5 + .5 * (z - h) / k, 0, 1)
        h = h * (1 - m) + z * m + k * m * (1 - m)
    n1, n2, n3 = fbm(S, seed + 1, 4, 5), fbm(S, seed + 2, 4, 5), fbm(S, seed + 3, 8, 5)
    inside = (h > -0.5).astype(np.float32)
    hh = np.maximum(h, 0)
    hh = warp(hh, (n1 - .5) * .18 * rough, (n2 - .5) * .18 * rough)
    d = sdf(inside) * .5
    d = warp(d, (n1 - .5) * .18 * rough, (n2 - .5) * .18 * rough)
    dens = np.clip(.35 - d * 3.2 + (n3 - .5) * .45 * rough + hh * .6, 0, 1) * ss(.98, .7, R)
    if soft: dens = blur(dens, soft)
    height = blur(hh, .02) + (n3 - .5) * .08 * rough
    lit = relief(blur(height, .015), 1.1)
    big = relief(blur(hh, .12), 1.4)
    cav = np.clip(1 + (hh - blur(hh, .08)) * 5, .6, 1.2)
    shade = np.clip((.25 + .75 * (lit * .55 + big * .45)) * cav, 0, 1)
    return dens, shade, np.clip(n3 * .6 + hh, 0, 1)


for i in range(4):
    cell(f'smoke{i}')(lambda i=i: puff(100 + i * 7))
for i in range(2):
    cell(f'dust{i}')(lambda i=i: puff(200 + i * 7, lobes=14, soft=.03, rough=1.6, spread=.55))


@cell('wisp')
def _():
    n1, n2, n3 = fbm(S, 31, 2, 4), fbm(S, 32, 2, 4), fbm(S, 33, 3, 4)
    w = warp(n3, (n1 - .5) * .5, (n2 - .5) * .5)
    w = blur(warp(w, (n2 - .5) * .3, (n1 - .5) * .3), .01)
    ridge = 1 - np.abs(w * 2 - 1)
    a = (ridge ** 4 * .7 + ss(.3, .9, w) * .4) * fall(R, 1.2)
    return np.clip(a * 1.6, 0, 1), .45 + .3 * w, ridge ** 8


@cell('mist')
def _():
    n1, n2 = fbm(S, 41, 3, 5), fbm(S, 42, 6, 4)
    r = np.hypot(X, Y * 1.1)
    a = fall(r + (n1 - .5) * .4, 1.2) * (.55 + .6 * n2) * ss(1, .8, R)
    return np.clip(a * 1.6, 0, 1), .45 + .3 * Y + .2 * n1, n2


# ---------------------------------------------------------------- fire
def flame(seed, width=.5, tongues=1):
    n1, n2, n3 = fbm(S, seed, 4, 4), fbm(S, seed + 1, 4, 4), fbm(S, seed + 2, 4, 5, ax=2)
    t = np.clip((Y + .85) / 1.75, 0, 1)
    x = X + (n1 - .5) * .7 * t
    y = Y + (n2 - .5) * .3 * t
    body = Z.copy()
    rng = np.random.default_rng(seed)
    for i in range(tongues):
        off = 0 if i == 0 else rng.uniform(-.4, .4); hgt = 1 if i == 0 else rng.uniform(.5, .8)
        tt = np.clip(t / hgt, 0, 1)
        w = width * (1 if i == 0 else .6) * np.sqrt(np.clip(tt * 5, 0, 1)) * (1 - tt) ** .8
        body = np.maximum(body, np.clip(1 - np.abs(x - off * (1 - tt * .5)) / (w + 1e-3), 0, 1) * (t < hgt))
    d = np.clip(body * 1.3 - (n3 - .35) * 1.1 * t, 0, 1) * ss(-.9, -.75, Y)
    return d, np.clip(d * 1.2 - t * .5, 0, 1), n3


cell('flame0')(lambda: flame(300))
cell('flame1')(lambda: flame(310, .45, 3))
cell('flame2')(lambda: flame(320, .6, 4))


@cell('fireball')
def _():
    d, s, n = puff(400, lobes=12, rough=1.5)
    heat = np.clip(d * .9 - R * .8 + (n - .5) * .9 + (s - .6) * .5, 0, 1)
    return d, heat, n


@cell('candle')
def _():
    t = np.clip((Y + .7) / 1.5, 0, 1)
    w = .32 * np.sqrt(np.clip(t * 4, 0, 1)) * (1 - t) ** .9
    d = np.clip(1 - np.abs(X) / (w + 1e-3), 0, 1)
    return np.clip(blur(ss(0, .5, d), .03) + fall(R, 3) * .25, 0, 1), ss(.2, .9, d), d


# ---------------------------------------------------------------- cartoon shapes
@cell('star')
def _():
    d = sdf(poly(star_poly(5, .82, .42))) - .06
    h = blur(ss(0, -.25, d), .03)
    return edge(d), .25 + .6 * relief(h, .25), ss(-.08, -.3, d) * .6 + np.exp(-((X + .2) ** 2 + (Y - .25) ** 2) * 40)


@cell('heart')
def _():
    d = heart_d(X * .78, Y * .78 + .02)
    h = blur(np.sqrt(ss(0, -.3, d)), .04)
    spec = np.exp(-(((X + .38) * 1.0) ** 2 + ((Y - .35) * 1.4) ** 2) * 60)
    return edge(d), .25 + .65 * relief(h, .3), spec


@cell('burst')
def _():
    d = sdf(poly(star_poly(11, .95, .5, jitter=.35, seed=4)))
    inner = sdf(poly(star_poly(11, .62, .36, jitter=.3, seed=4)))
    return edge(d), .35 + .4 * edge(inner, .02), edge(inner, .02)


@cell('burst2')
def _():
    d = sdf(poly(star_poly(7, .97, .3, jitter=.4, seed=9)))
    inner = sdf(poly(star_poly(7, .6, .22, jitter=.3, seed=9)))
    return edge(d), .35 + .4 * edge(inner, .02), edge(inner, .02)


@cell('spikes')
def _():
    rng = np.random.default_rng(12); m = Z.copy()
    for i in range(14):
        a = i / 14 * 6.283 + rng.uniform(-.15, .15); r0 = rng.uniform(.35, .55); r1 = rng.uniform(.75, .97); w = rng.uniform(.04, .08)
        c, s = math.cos(a), math.sin(a)
        m = np.maximum(m, poly([(c * r0 - s * w, s * r0 + c * w), (c * r1, s * r1), (c * r0 + s * w, s * r0 - c * w)]))
    return m, H, m * .6


@cell('glitter')
def _():
    # a loose cluster of fine sparks; B marks the brightest
    rng = np.random.default_rng(17); m = Z.copy(); core = Z.copy()
    n = S
    for i in range(60):
        a = rng.uniform(0, 6.283); r = min(.85, abs(rng.normal(0, .4)))
        cx, cy = math.cos(a) * r, math.sin(a) * r
        s = rng.uniform(.02, .045) * (1.4 if i < 8 else 1); k = rng.uniform(.6, 1)
        px, py = int((cx * .5 + .5) * n), int((.5 - cy * .5) * n); w = int(s * 5 * n / 2) + 2
        x0, x1, y0, y1 = max(px - w, 0), min(px + w, n), max(py - w, 0), min(py + w, n)
        dx, dy = X[y0:y1, x0:x1] - cx, Y[y0:y1, x0:x1] - cy
        q = (dx * dx + dy * dy) / (s * s)
        g = np.exp(-q) + .25 * np.exp(-q / 6)
        if i < 8: g = g + .7 * np.maximum(np.exp(-(dx / (s * .4)) ** 2 - (dy / (s * 3)) ** 2), np.exp(-(dy / (s * .4)) ** 2 - (dx / (s * 3)) ** 2))
        m[y0:y1, x0:x1] = np.maximum(m[y0:y1, x0:x1], g * k)
        core[y0:y1, x0:x1] = np.maximum(core[y0:y1, x0:x1], np.exp(-q * 2) * k)
    return np.clip(m, 0, 1) * ss(1, .85, R), H, core


@cell('note')
def _():
    head = np.hypot((X + .2) / .3, (Y + .5) / .22) - 1
    m = np.maximum(edge(head * .25), poly([(.02, -.5), (.12, -.5), (.12, .8), (.02, .8)]))
    m = np.maximum(m, poly([(.05, .85), (.55, .45), (.5, .2), (.4, .4), (.05, .55)]))
    return m, H, Z


# ---------------------------------------------------------------- liquids
@cell('drop')
def _():
    t = np.clip((Y + .8) / 1.7, 0, 1)
    w = .45 * np.where(t < .3, np.sqrt(np.clip(1 - ((.3 - t) / .3) ** 2, 0, 1)), (1 - (t - .3) / .7) ** 1.3)
    d = np.abs(X) - w
    m = edge(d) * (w > .002)
    h = np.sqrt(np.clip(1 - (X / (w + 1e-3)) ** 2, 0, 1)) * m
    return m, .3 + .6 * relief(blur(h, .03), .3), np.exp(-((X + .15) ** 2 * 150 + (Y + .3) ** 2 * 60))


@cell('blob')
def _():
    n = fbm(S, 51, 3, 3)
    r = R + (n - .5) * .25
    m = edge(r - .62)
    h = np.sqrt(np.clip(1 - (r / .62) ** 2, 0, 1))
    return m, .3 + .6 * relief(h, .4), np.exp(-((X + .22) ** 2 + (Y - .25) ** 2) * 50)


def splat(seed, arms=11):
    rng = np.random.default_rng(seed)
    n = fbm(S, seed, 6, 4)
    d = R - .42 - (n - .5) * .25
    for i in range(arms):
        a = rng.uniform(0, 6.283); L = rng.uniform(.5, .85); w = rng.uniform(.03, .08)
        c, s = math.cos(a), math.sin(a)
        u = X * c + Y * s; v = -X * s + Y * c
        arm = np.maximum(np.abs(v) - w * (1.3 - u), u - L)
        arm = np.where(u > 0, arm, 1)
        tip = np.hypot(u - L, v) - w * 1.3
        d = np.minimum(d, np.minimum(arm, tip))
    for i in range(10):
        a = rng.uniform(0, 6.283); L = rng.uniform(.6, .9)
        d = np.minimum(d, np.hypot(X - math.cos(a) * L, Y - math.sin(a) * L) - rng.uniform(.02, .05))
    d = sdf(blur((d < 0).astype(np.float32), .015))
    h = blur(ss(0, -.12, d), .03)
    return edge(d), .4 + .4 * relief(h, .08) + (n - .5) * .2, ss(.85, 1, relief(h, .15)) * .6


cell('splat0')(lambda: splat(500))
cell('splat1')(lambda: splat(510, 16))


@cell('spray')
def _():
    rng = np.random.default_rng(61); m = Z.copy()
    for i in range(70):
        a = rng.uniform(0, 6.283); r = abs(rng.normal(0, .38)); s = rng.uniform(.015, .07) * (1.1 - r)
        if r > .9: continue
        m = np.maximum(m, ss(s, s * .4, np.hypot(X - math.cos(a) * r, Y - math.sin(a) * r)))
    n = fbm(S, 62, 8, 4)
    return np.clip(m + fall(R * 1.2, 1.5) * n * .9, 0, 1), .5 + .3 * n, m * .5


@cell('splash')
def _():
    # a crown of water seen from the side
    rng = np.random.default_rng(71); n = fbm(S, 72, 6, 4, ax=2)
    m = Z.copy()
    for i in range(13):
        a = (i / 12 - .5) * 2.2 + rng.uniform(-.1, .1); L = rng.uniform(.9, 1.6) * (1 - abs(a) * .25)
        dx, dy = X, Y + .8
        u = dx * math.sin(a) + dy * math.cos(a); v = dx * math.cos(a) - dy * math.sin(a)
        w = .16 * np.clip(1 - u / L, 0, 1) + .01
        m = np.maximum(m, ss(w, w * .3, np.abs(v) + (n - .5) * .1) * (u > 0) * (u < L))
        m = np.maximum(m, ss(.06, .03, np.hypot(u - L - .08, v)))
    m = np.maximum(m, ss(1, .6, np.hypot(X / .6, (Y + .75) / .25)))
    m = m * ss(1, .9, np.maximum(abs(X), abs(Y)))
    return m * (.6 + .5 * n), .4 + .4 * n, ss(.6, .9, n) * m


@cell('foam')
def _():
    rng = np.random.default_rng(81)
    h = Z.copy(); m = Z.copy(); rim = Z.copy()
    for i in range(60):
        a = rng.uniform(0, 6.283); r = math.sqrt(rng.random()) * .62; s = rng.uniform(.08, .24) * (1.15 - r * .6)
        q = np.hypot(X - math.cos(a) * r, Y - math.sin(a) * r) / s
        b = np.sqrt(np.clip(1 - q * q, 0, 1)) * s
        h = np.maximum(h, b + (1 - r) * .3 * (q < 1))
        m = np.maximum(m, ss(1, .9, q))
    lit = relief(blur(h, .01), .8)
    cav = np.clip(1 + (h - blur(h, .06)) * 6, .5, 1.2)
    return blur(m, .008), np.clip((.3 + .6 * lit) * cav, 0, 1), ss(.9, 1, lit)


@cell('bubble')
def _():
    # R film, G hue coordinate, B specular
    r = R / .9
    z = np.sqrt(np.clip(1 - r * r, 0, 1))
    n = fbm(S, 91, 3, 4)
    inside = ss(1, .97, r)
    film = np.clip(.08 + 1.3 * (1 - z) ** 2.2 + .08 * n, 0, 1) * inside
    hue = np.clip(.5 + .35 * np.sin(Y * 4 + n * 5) * .8 + (1 - z) * .3, 0, 1)
    spec = np.exp(-(((X + .38) / .16) ** 2 + ((Y - .42) / .1) ** 2)) + .5 * np.exp(-(((X - .4) / .1) ** 2 + ((Y + .45) / .07) ** 2))
    spec += np.exp(-((r - .8) / .05) ** 2) * ss(.3, .9, np.cos(A - 2.3)) * .5
    return film, hue, np.clip(spec, 0, 1) * inside


@cell('puddle')
def _():
    n = fbm(S, 95, 3, 4); n2 = fbm(S, 96, 8, 3)
    r = R + (n - .5) * .45
    m = ss(.72, .66, r) * ss(1, .9, R)
    return m, .4 + .3 * n2 + .3 * ss(.5, .7, r), ss(.55, .7, r) * m


# ---------------------------------------------------------------- bits
@cell('leaf')
def _():
    t = np.clip((Y + .85) / 1.75, 0, 1)
    w = .45 * np.clip(np.sin(t * math.pi), 0, 1) ** .8 * (1 + .06 * np.sin(t * 40))
    x = X - .08 * np.sin(t * 3)
    m = edge(np.abs(x) - w) * (w > .003)
    vein = np.exp(-(x / .015) ** 2) + np.exp(-(((t * 7 - np.abs(x) * 3) % 1 - .5) / .06) ** 2) * .5
    return m, .45 + .2 * np.sign(x) * .5 - vein * .2 + t * .15, vein * m


@cell('leaf2')
def _():
    r = .55 + .25 * np.cos(A * 5 - 1.57 * 5) + .05 * np.cos(A * 25)
    m = edge(R - r)
    vein = np.exp(-(np.sin((A - 1.5708) * 2.5) * R / .02) ** 2)
    return m, .55 - vein * .2 + R * .2, vein * m


@cell('petal')
def _():
    t = np.clip((Y + .8) / 1.6, 0, 1)
    w = .62 * np.sin(np.clip(t, 0, 1) * math.pi * .92 + .05) ** .7
    notch = .12 * np.exp(-(X / .15) ** 2)
    m = edge(np.maximum(np.abs(X) - w, Y - (.8 - notch - X * X * .8))) * (t > 0)
    return m, .35 + .4 * t + .1 * X, ss(.3, 1, t) * .4


@cell('feather')
def _():
    t = np.clip((Y + .9) / 1.8, 0, 1)
    x = X - .15 * np.sin(t * 2.5)
    n = fbm(S, 111, 8, 3)
    w = .3 * np.sin(np.clip((t - .12) / .88, 0, 1) * math.pi).clip(0) ** .6
    barb = np.sin((t * 30 - np.abs(x) * 14)) * .5 + .5
    m = ss(w, w * .7, np.abs(x) + (n - .5) * .12 * (t < .5)) * (w > .003)
    shaft = np.exp(-(x / .018) ** 2) * (t > 0) * (t < 1)
    return np.maximum(m * (.75 + .25 * barb), shaft), .6 + .2 * barb, shaft


@cell('paper')
def _():
    n = fbm(S, 121, 8, 3)
    d = np.maximum(np.abs(X) - .6, np.abs(Y) - .8) + (n - .5) * .12
    d = np.maximum(d, (X + Y - 1.05))
    txt = ((Y * 9) % 1 < .3) & (np.abs(X) < .45) & (np.abs(Y) < .65) & (fbm(S, 122, 16, 1) > .3)
    return edge(d), .7 - txt * .35 + .1 * np.sign(X + Y * .3), Z


@cell('confetti')
def _():
    return edge(np.maximum(np.abs(X) - .8, np.abs(Y) - .5)), .6 + .2 * X, Z


@cell('coin')
def _():
    m = edge(R - .85)
    st = poly(star_poly(5, .45, .2))
    h = blur(ss(.85, .8, R) - ss(.72, .68, R) * .5 + st * .4, .02)
    return m, .3 + .6 * relief(h, .1) + .15 * Y, ss(.8, 1, relief(h, .1))


@cell('chip')
def _():
    rng = np.random.default_rng(131)
    pts = [(math.cos(a) * r, math.sin(a) * r) for a, r in zip(np.linspace(0, 6.283, 8)[:-1], rng.uniform(.5, .9, 7))]
    d = sdf(poly(pts)); n = fbm(S, 132, 6, 3)
    h = blur(ss(0, -.4, d), .05) + n * .3
    return edge(d), .2 + .7 * relief(h, .3), Z


@cell('splinter')
def _():
    pts = [(-.12, -.9), (.05, -.7), (.16, -.85), (.18, .5), (.05, .95), (-.05, .6), (-.16, .75)]
    n = fbm(S, 141, 4, 3, ax=6)
    return poly(pts), .35 + .4 * n, Z


@cell('shard')
def _():
    d = sdf(poly([(-.5, -.8), (.6, -.3), (-.1, .9)]))
    return edge(d) * (.55 + .45 * ss(-.12, 0, d)), .5 + .4 * X, ss(-.08, 0, d)


@cell('flake')
def _():
    a = np.abs(((A + math.pi / 6) % (math.pi / 3)) - math.pi / 6)
    u, v = R * np.cos(a), R * np.sin(a)
    d = np.maximum(v - .05, u - .85)
    for k in (.35, .6):
        bu, bv = u - k, v
        d = np.minimum(d, np.maximum(np.abs(bu - bv * .8) - .04, bv - .25))
    return np.clip(edge(d, .02) + fall(R, 2) * .4, 0, 1), H, Z


@cell('crumb')
def _():
    rng = np.random.default_rng(151); m = Z.copy(); h = Z.copy()
    for i in range(6):
        cx, cy, s = rng.uniform(-.5, .5), rng.uniform(-.5, .5), rng.uniform(.15, .3)
        q = np.hypot(X - cx, Y - cy) / s + (fbm(S, 152 + i, 8, 2) - .5) * .6
        m = np.maximum(m, ss(1, .85, q)); h = np.maximum(h, np.sqrt(np.clip(1 - q * q, 0, 1)) * s)
    return m, .3 + .6 * relief(blur(h, .02), .6), Z


@cell('stink')
def _():
    t = (Y + 1) / 2
    x = X - .3 * np.sin(t * 9)
    w = .09 * np.sin(t * math.pi)
    m = ss(w + .04, w * .3, np.abs(x)) * (w > .001)
    return m, H, m * .5


@cell('crack')
def _():
    rng = np.random.default_rng(161); m = np.zeros((S, S), np.float32)
    def branch(x, y, a, L, w, depth):
        steps = 8
        for i in range(steps):
            a += rng.uniform(-.4, .4); nx, ny = x + math.cos(a) * L / steps, y + math.sin(a) * L / steps
            ww = w * (1 - i / steps * .8)
            nonlocal m
            m = np.maximum(m, lines([[(x, y), (nx, ny)]], ww))
            if depth < 2 and rng.random() < .25: branch(nx, ny, a + rng.choice([-1, 1]) * .7, L * .45, ww * .7, depth + 1)
            x, y = nx, ny
    for i in range(8): branch(0, 0, i / 8 * 6.283 + rng.uniform(-.3, .3), rng.uniform(.6, .9), .06, 0)
    m = np.maximum(m, ss(.15, .05, R))
    return m * ss(1, .9, R), .3 + 0 * m, blur(m, .02)


@cell('scorch')
def _():
    n = fbm(S, 171, 5, 5)
    streak = fbm(S, 172, 16, 2)
    ang = (A / 6.283 + .5)
    rays = cv2.remap(streak, (ang * (S - 1)).astype(np.float32), (R * .2 * S).astype(np.float32), cv2.INTER_LINEAR)
    a = ss(.95, .2, R + (n - .5) * .4 + (rays - .5) * .4) * ss(1, .85, R)
    return a, .3 + .3 * n, ss(.5, .8, n) * ss(.7, .2, R)


@cell('fly')
def _():
    body = edge((np.hypot(X / .22, Y / .35) - 1) * .25)
    wing = np.maximum(edge((np.hypot((X - .35) / .3, (Y - .1) / .18) - 1) * .2), edge((np.hypot((X + .35) / .3, (Y - .1) / .18) - 1) * .2))
    return np.maximum(body, wing * .45), body * .1 + (1 - body) * .9, wing * (1 - body)


@cell('wings')
def _():
    # fairy wings
    def lobe(cx, cy, rx, ry, rot):
        c, s = math.cos(rot), math.sin(rot); x, y = np.abs(X) - cx, Y - cy
        return (np.hypot((x * c + y * s) / rx, (-x * s + y * c) / ry) - 1) * min(rx, ry)
    d = np.minimum(lobe(.45, .25, .45, .25, .6), lobe(.3, -.35, .3, .17, -.7))
    m = edge(d)
    return m * (.4 + .6 * ss(-.1, 0, d)), H, ss(-.06, 0, d) * m


@cell('bird0')
def _():
    return bird(1)


@cell('bird1')
def _():
    return bird(-.6)


def bird(f):
    x = np.abs(X)
    body = (np.hypot(X / .13, Y / .3) - 1) * .15
    head = np.hypot(X, Y - .3) - .1
    tail = np.maximum(x - (.05 + (-Y - .2) * .5), np.maximum(Y + .2, -Y - .55))
    wy = Y - (x * .55 * f - x * x * .3 * f) - .05
    span = .95
    chord = .2 * (1 - (x / span) ** 2).clip(0) + .02
    wing = np.maximum(np.abs(wy + chord * .4) - chord, x - span)
    d = np.minimum.reduce([body, head, tail, wing])
    return edge(d, .01), .6 + .25 * ss(-.2, .1, wy) - .1 * x, Z


def main():
    assert len(CELLS) <= GRID * GRID, len(CELLS)
    os.makedirs(OUT, exist_ok=True)
    atlas = np.zeros((GRID * C, GRID * C, 3), np.float32)
    names = []
    for i, (name, f) in enumerate(CELLS):
        chans = []
        for k, ch in enumerate(f()):
            ch = np.broadcast_to(np.asarray(ch, np.float32), X.shape)
            assert np.isfinite(ch).all(), name
            ch = cv2.resize(np.clip(ch, 0, 1), (C, C), interpolation=cv2.INTER_AREA)
            chans.append(ch)
        # keep a clear border so mips do not bleed
        b = np.ones((C, C), np.float32); b[:3] = 0; b[-3:] = 0; b[:, :3] = 0; b[:, -3:] = 0
        chans[0] = chans[0] * b
        r, c = divmod(i, GRID)
        atlas[r * C:(r + 1) * C, c * C:(c + 1) * C] = np.dstack(chans)
        names.append(name)
    Image.fromarray((atlas * 255 + .5).astype(np.uint8)).save(os.path.join(OUT, 'atlas.webp'), quality=90, method=6)

    n = 256
    a = fbm(n, 900, 4, 6)
    w = 1 - np.clip(worley(n, 6, 901) * .9, 0, 1)
    w2 = 1 - np.clip(worley(n, 12, 902), 0, 1)
    b = norm(w * .6 + w2 * .3 + fbm(n, 903, 8, 4) * .4)
    s = fbm(n, 904, 2, 6, ax=8, ay=1)
    Image.fromarray((np.dstack([a, b, s]) * 255 + .5).astype(np.uint8)).save(os.path.join(OUT, 'noise.webp'), quality=92, method=6)

    with open(os.path.join(ROOT, 'fx/cells.js'), 'w') as fh:
        fh.write('// Generated by tests/shrek-2/fx/atlas.py. Cell indices in assets/fx/atlas.webp.\n')
        fh.write(f'export const GRID = {GRID};\nexport const CELL = {{ ' + ', '.join(f'{k}: {i}' for i, k in enumerate(names)) + ' };\n')
    print(len(names), 'cells', os.path.getsize(os.path.join(OUT, 'atlas.webp')) // 1024, 'kB')
    if os.environ.get('PREVIEW'):
        p = atlas[..., :1] * (.4 + atlas[..., 1:2]) * np.array([1, .8, .6]) + atlas[..., 2:] * atlas[..., :1] * .4
        Image.fromarray((np.clip(p, 0, 1) * 255).astype(np.uint8)).save(os.environ['PREVIEW'])


if __name__ == '__main__':
    main()
