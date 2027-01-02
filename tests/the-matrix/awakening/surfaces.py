"""Physically based surface sets for act 1's own materials. Run with python3 + Pillow + numpy after textures.py.

Each surface is built from a height field and written to assets/awakening/tex/:
  <name>_c.webp  base colour (with alpha for decals)
  <name>_n.webp  R,G tangent-space normal; B height (1 = top) when the surface has relief, else normal z
  <name>_o.webp  R occlusion, G roughness, B metalness
and listed in acts/awakening/view/surfacelist.js, which view/surfaces.js reads.
  python3 surfaces.py [name ...]
"""
import os, sys, json, math, random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import textures as tx

GAME = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../games/the-matrix')
OUT = os.path.join(GAME, 'assets/awakening/tex'); os.makedirs(OUT, exist_ok=True)
LIST = os.path.join(GAME, 'acts/awakening/view/surfacelist.js')
F32 = np.float32


# ---------------------------------------------------------------- tools
def noise(w, h, fx, fy=None, octaves=4, seed=0, gain=0.5):
    """Tileable band-limited noise in 0..1. fx, fy: cycles across the tile."""
    fy = fy or fx; g = np.random.default_rng(seed)
    ky = np.fft.fftfreq(h)[:, None] * h; kx = np.fft.rfftfreq(w)[None, :] * w
    r = np.sqrt((kx / fx) ** 2 + (ky / fy) ** 2) + 1e-6
    amp = np.where((r > 0.7) & (r < 2 ** octaves), r ** (math.log2(gain) - 0.8), 0)
    spec = (g.standard_normal(r.shape) + 1j * g.standard_normal(r.shape)) * amp
    n = np.fft.irfft2(spec, (h, w)).astype(F32)
    return np.clip(0.5 + n / (n.std() + 1e-9) * 0.18, 0, 1)


def blur(a, s, wrap=True):
    if s <= 0: return a
    if not wrap:
        p = int(s * 3) + 1; b = np.pad(a, p, mode='edge'); return blur(b, s)[p:-p, p:-p]
    h, w = a.shape; ky = np.fft.fftfreq(h)[:, None]; kx = np.fft.rfftfreq(w)[None, :]
    return np.fft.irfft2(np.fft.rfft2(a) * np.exp(-2 * (math.pi * s) ** 2 * (kx ** 2 + ky ** 2)), (h, w)).astype(F32)


def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def mix(a, b, t):
    a, b = np.asarray(a, F32), np.asarray(b, F32); t = np.asarray(t, F32)
    if t.ndim == 2 and (a.ndim in (1, 3) or b.ndim in (1, 3)): t = t[..., None]
    return a + (b - a) * t


def grid(w, h):
    y, x = np.mgrid[0:h, 0:w].astype(F32); return x / w, y / h


def col(c): return np.array([int(c[i:i + 2], 16) / 255 for i in (1, 3, 5)], F32)


def mask(w, h, draw, wrap=True, k=2):
    """Antialiased mask from PIL drawing in pixel units."""
    im = Image.new('L', (w * k, h * k)); d = Pen(ImageDraw.Draw(im), k, w, h, wrap); draw(d)
    return np.asarray(im.resize((w, h), Image.LANCZOS), F32) / 255


class Pen:
    def __init__(s, d, k, w, h, wrap): s.d, s.k, s.w, s.h, s.wrap = d, k, w, h, wrap
    def _each(s, pts):
        o = [(0, 0)] if not s.wrap else [(i, j) for i in (-1, 0, 1) for j in (-1, 0, 1)]
        for i, j in o: yield [((x + i * s.w) * s.k, (y + j * s.h) * s.k) for x, y in pts]
    def poly(s, pts, v=255):
        for p in s._each(pts): s.d.polygon(p, fill=v)
    def line(s, pts, w=2, v=255):
        for p in s._each(pts): s.d.line(p, fill=v, width=max(1, int(w * s.k)), joint='curve')
    def dot(s, x, y, r, v=255, ry=None):
        ry = ry or r
        for p in s._each([(x - r, y - ry), (x + r, y + ry)]): s.d.ellipse(p, fill=v)
    def rect(s, x0, y0, x1, y1, v=255):
        for p in s._each([(x0, y0), (x1, y1)]): s.d.rectangle(p, fill=v)
    def text(s, x, y, t, f, size, v=255, anchor='mm'):
        s.d.text((x * s.k, y * s.k), t, font=tx.font(f, int(size * s.k)), fill=v, anchor=anchor)


def leaf(x, y, a, L, W, bend=0.0, n=12):
    """Outline of a pointed leaf from (x, y) along angle a."""
    L1, R1 = [], []
    for i in range(n + 1):
        t = i / n; aa = a + bend * t; cx = x + math.cos(a + bend * t / 2) * L * t; cy = y + math.sin(a + bend * t / 2) * L * t
        w = W * math.sin(math.pi * t ** 0.8) ** 0.9
        L1.append((cx - math.sin(aa) * w, cy + math.cos(aa) * w)); R1.append((cx + math.sin(aa) * w, cy - math.cos(aa) * w))
    return L1 + R1[::-1]


def scroll(x, y, a, L, curl, n=40):
    pts = []
    for i in range(n + 1):
        t = i / n; pts.append((x, y)); a += curl * (0.3 + 2.5 * t * t) / n * 4; x += math.cos(a) * L / n; y += math.sin(a) * L / n
    return pts


def normals(hgt, depth, tile_w, tile_h=None, wrap=True):
    """Tangent-space normals (OpenGL: +y up the image) from a height field `depth` metres deep."""
    h, w = hgt.shape; tile_h = tile_h or tile_w * h / w
    z = hgt * depth
    if wrap: dx = (np.roll(z, -1, 1) - np.roll(z, 1, 1)) / 2; dy = (np.roll(z, -1, 0) - np.roll(z, 1, 0)) / 2
    else: dy, dx = np.gradient(z)
    nx = -dx / (tile_w / w); ny = dy / (tile_h / h); nz = np.ones_like(z)
    l = np.sqrt(nx * nx + ny * ny + 1); return nx / l, ny / l, nz / l


def cavity(hgt, s=6, k=1.0, wrap=True):
    return np.clip(1 - np.maximum(0, blur(hgt, s, wrap) - hgt) * 4 * k - (1 - hgt) * 0.15 * k, 0.3, 1)


def u8(a): return Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8))


def half(a, n):
    im = u8(a); w, h = im.size; k = min(1, n / max(w, h))
    return im if k == 1 else im.resize((round(w * k), round(h * k)), Image.LANCZOS)


REG = {}
def surface(name, **meta):
    def deco(f): REG[name] = (f, meta); return f
    return deco


def emit(name, meta, c, hgt, rough, ao=None, metal=None, tile=1.0, bump=None, wrap=True, orm=512, nq=92, cq=86, nsize=None):
    """Write one set. `bump` is the depth the normals are derived from (defaults to the relief depth)."""
    depth = meta.get('pom', 0); bump = bump or depth or 0.002
    tw, th = (tile, None) if not isinstance(tile, tuple) else tile
    nx, ny, nz = normals(hgt, bump, tw, th, wrap)
    if depth: n = np.dstack([nx * 0.5 + 0.5, ny * 0.5 + 0.5, hgt])
    else: n = np.dstack([nx * 0.5 + 0.5, ny * 0.5 + 0.5, nz * 0.5 + 0.5])
    ao = cavity(hgt, wrap=wrap) if ao is None else ao
    o = np.dstack([ao, np.broadcast_to(rough, hgt.shape), np.broadcast_to(0 if metal is None else metal, hgt.shape)])
    u8(c).save(f'{OUT}/{name}_c.webp', quality=cq, alpha_quality=70, method=6)
    (half(n, nsize) if nsize else u8(n)).save(f'{OUT}/{name}_n.webp', quality=nq, method=6)
    half(o, orm).save(f'{OUT}/{name}_o.webp', quality=85, method=6)
    if os.environ.get('PREVIEW'):
        L = np.array([-0.6, 0.5, 0.6]); L /= np.linalg.norm(L); sh = np.clip(nx * L[0] + ny * L[1] + nz * L[2], 0, 1)
        lit = c[..., :3] * (0.25 + 1.1 * sh[..., None]) * ao[..., None]
        u8(np.hstack([c[..., :3], lit, np.dstack([hgt] * 3)])).save(f"{os.environ['PREVIEW']}/{name}.jpg", quality=85)
    avg = c[..., :3].reshape(-1, 3).mean(0) ** 2.2
    return {**meta, 'avg': [round(float(v), 3) for v in avg], **({'metal': 1} if metal is not None else {}), **({} if wrap else {'clamp': 1})}


# ---------------------------------------------------------------- damask wallpaper
@surface('damask', pom=0.006, shadow=0.6, cut=0, kind='fabric', tile=1.6)
def damask(meta):
    S = 1024; x, y = grid(S, S)

    def motif(d, cx, cy, k):
        P = lambda u, v, s=1: (cx + s * u * k, cy + v * k)
        for s in (1, -1):
            A = lambda a: a if s > 0 else math.pi - a
            # ogee frame
            fr = [P(0.02, -1.0, s), P(0.18, -0.82, s), P(0.42, -0.55, s), P(0.62, -0.15, s), P(0.6, 0.25, s), P(0.4, 0.6, s), P(0.15, 0.85, s), P(0.0, 1.0, s)]
            d.line(tx_spline(fr), 7 * k / 200, 255)
            fr2 = [P(0.06, -0.86, s), P(0.36, -0.5, s), P(0.52, -0.12, s), P(0.5, 0.24, s), P(0.32, 0.56, s), P(0.05, 0.84, s)]
            d.line(tx_spline(fr2), 3 * k / 200, 200)
            # acanthus leaves springing from the stem
            for (u, v, a, L, W, b) in ((0.04, 0.55, -0.5, 0.42, 0.09, -0.9), (0.05, 0.3, -0.35, 0.4, 0.085, -1.0), (0.05, 0.05, -0.6, 0.32, 0.075, -0.8),
                                       (0.08, -0.45, -0.9, 0.28, 0.06, 0.8), (0.1, 0.72, -0.1, 0.3, 0.06, -1.2), (0.55, 0.0, 0.9, 0.25, 0.05, 1.0), (0.5, -0.35, -1.2, 0.25, 0.05, 0.9)):
                px, py = P(u, v, s); d.poly(leaf(px, py, A(a), L * k, W * k, b * s), 230)
                d.line(scroll(px, py, A(a), L * k * 0.8, b * s * 0.25, 12), 2.2 * k / 200, 60)
            for (u, v, a, L, c) in ((0.1, -0.2, -0.2, 0.5, -1.6), (0.2, 0.45, 0.3, 0.4, 1.6), (0.3, -0.7, -0.4, 0.35, 1.8)):
                px, py = P(u, v, s); d.line(scroll(px, py, A(a), L * k, c * s), 4.5 * k / 200, 240)
            for i in range(5):
                px, py = P(0.72 - i * 0.02, -0.5 + i * 0.25, s); d.dot(px, py, 4 * k / 200, 220)
        # central palmette and rosette
        for i in range(-3, 4):
            px, py = P(0, -0.18); d.poly(leaf(px, py, -math.pi / 2 + i * 0.3, (0.55 - abs(i) * 0.08) * k, 0.06 * k, i * 0.15), 255)
        px, py = P(0, 0.12)
        for i in range(10): d.poly(leaf(px, py, i * math.pi / 5, 0.2 * k, 0.06 * k), 255)
        d.dot(px, py, 0.07 * k, 80); d.dot(px, py, 0.04 * k, 255)
        d.line([P(0, 0.3), P(0, 0.95)], 6 * k / 200, 255)
        px, py = P(0, 0.62); d.poly(leaf(px, py, math.pi / 2, 0.36 * k, 0.09 * k), 255)

    def small(d, cx, cy, k):
        for i in range(8): d.poly(leaf(cx, cy, i * math.pi / 4, k, k * 0.28), 230)
        d.dot(cx, cy, k * 0.25, 70); d.dot(cx, cy, k * 0.13, 255)
        for i in range(4): d.poly(leaf(cx + math.cos(i * math.pi / 2) * k * 1.1, cy + math.sin(i * math.pi / 2) * k * 1.1, i * math.pi / 2, k * 0.9, k * 0.2), 200)

    def draw(d):
        motif(d, S * 0.25, S * 0.25, S * 0.25); motif(d, S * 0.75, S * 0.75, S * 0.25)
        small(d, S * 0.75, S * 0.25, S * 0.07); small(d, S * 0.25, S * 0.75, S * 0.07)
    m = mask(S, S, draw)
    flock = ss(0.3, 0.7, blur(m, 1.2)); dome = blur(m, 4)
    # Three drops of paper per tile, with seams and a few lifted edges.
    drop = (x * 3) % 1; seam = np.minimum(drop, 1 - drop) / 3 * S
    seam_g = 1 - ss(0.5, 3.0, seam)
    lift = ss(0.55, 0.7, noise(S, S, 3, 5, 3, 11)) * np.exp(-seam / 22)
    # Paper torn away down to the plaster.
    tear_n = noise(S, S, 2, 2, 5, 8) + (noise(S, S, 24, 24, 3, 9) - 0.5) * 0.08
    t0 = np.quantile(tear_n, 0.965)
    torn = ss(t0, t0 + 0.01, tear_n); lip = np.exp(-((tear_n - t0 + 0.008) / 0.012) ** 2)
    blister = ss(0.6, 0.8, noise(S, S, 5, 4, 2, 21))
    weave = (np.sin(x * S * math.pi / 2) * np.sin(y * S * math.pi / 2)) * 0.5 + 0.5
    fibre = noise(S, S, 96, 96, 2, 4)
    plaster = noise(S, S, 16, 16, 5, 5)
    paper = 0.42 + 0.2 * flock + 0.12 * dome + 0.02 * fibre + 0.015 * weave * (1 - flock) + 0.14 * lift + 0.1 * blister - 0.12 * seam_g
    hgt = mix(paper + 0.2 * lip, 0.15 + 0.15 * plaster, torn)
    hgt = np.clip(blur(hgt, 0.7), 0, 1)

    age = noise(S, S, 2, 2, 5, 5); streak = noise(S, S, 14, 1.5, 3, 6); damp = ss(0.55, 0.75, noise(S, S, 2, 3, 5, 31))
    base, fg = np.array([0.40, 0.37, 0.28], F32), np.array([0.53, 0.475, 0.34], F32)
    c = mix(base, fg, flock) * (0.82 + 0.3 * age[..., None]) * (0.9 + 0.18 * streak[..., None]) * (0.95 + 0.1 * fibre[..., None])
    c = c * mix(np.ones(3, F32), np.array([0.75, 0.71, 0.63], F32), damp * 0.7)
    c = mix(c, np.array([0.55, 0.52, 0.45], F32), lip * 0.6)
    c = mix(c, np.array([0.40, 0.38, 0.33], F32) * (0.8 + 0.35 * plaster[..., None]), torn)
    rough = mix(0.62, 0.9, flock) + (age - 0.5) * 0.15 - damp * 0.08
    rough = mix(rough, 0.92, torn)
    return emit('damask', meta, c, hgt, np.clip(rough, 0.3, 1), cavity(hgt, 5, 0.9), tile=1.6, bump=0.006)


def tx_spline(pts, n=10):
    P = [np.array(p, float) for p in pts]; P = [P[0] * 2 - P[1]] + P + [P[-1] * 2 - P[-2]]; out = []
    for i in range(1, len(P) - 2):
        a, b, c, d = P[i - 1], P[i], P[i + 1], P[i + 2]
        for j in range(n):
            t = j / n; out.append(tuple(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)))
    out.append(tuple(P[-2])); return out


# ---------------------------------------------------------------- painted joinery
def cells(w, h, n, seed, sx=1.0, sy=1.0):
    """Tileable Worley: distance to the nearest edge and a random value per cell."""
    g = np.random.default_rng(seed); pts = g.random((n, 2)).astype(F32); val = g.random(n).astype(F32)
    x, y = grid(w, h); d1 = np.full((h, w), 9, F32); d2 = d1.copy(); idv = np.zeros((h, w), F32)
    for (px, py), v in zip(pts, val):
        dx = np.abs(x - px); dx = np.minimum(dx, 1 - dx) * sx; dy = np.abs(y - py); dy = np.minimum(dy, 1 - dy) * sy
        d = np.sqrt(dx * dx + dy * dy); closer = d < d1
        d2 = np.where(closer, d1, np.minimum(d2, d)); idv = np.where(closer, v, idv); d1 = np.where(closer, d, d1)
    return d2 - d1, idv


@surface('paint', pom=0.004, shadow=0.5, cut=0, kind='painted', tile=1.0)
def paint(meta):
    """Old gloss paint over timber: brush marks, crazing and flakes lifted off the grain."""
    S = 768; x, y = grid(S, S)
    grain = noise(S, S, 40, 2, 4, 31); brush = noise(S, S, 90, 3, 2, 32); broad = noise(S, S, 3, 3, 5, 33)
    warp = noise(S, S, 6, 6, 3, 34)
    rings = 0.5 + 0.5 * np.sin((x * 18 + warp * 3 + grain) * 2 * math.pi)
    e, idv = cells(256, 256, 90, 3, 1.0, 0.45)
    up = lambda a: np.asarray(Image.fromarray(a).resize((S, S), Image.BILINEAR), F32)
    e = up(e); idv = np.asarray(Image.fromarray(idv).resize((S, S), Image.NEAREST), F32)
    craze = (1 - ss(0.0, 0.005, e)) * ss(0.45, 0.65, noise(S, S, 3, 3, 3, 35)) * 0.7
    chipn = noise(S, S, 4, 2, 5, 36) * 0.85 + idv * 0.15 + (grain - 0.5) * 0.1
    t0 = np.quantile(chipn, 0.95)
    chip = ss(t0, t0 + 0.01, chipn); under = ss(t0 - 0.03, t0 - 0.02, chipn) * (1 - chip); lip = np.exp(-((chipn - t0 + 0.035) / 0.008) ** 2)
    wood = 0.15 + 0.25 * rings * 0.6 + 0.2 * grain
    coat = 0.72 + 0.08 * brush + 0.08 * grain + 0.1 * lip - 0.18 * craze
    hgt = mix(mix(coat, 0.55 + 0.05 * brush, under), wood, chip)
    hgt = np.clip(blur(hgt, 0.8), 0, 1)
    c = np.array([0.59, 0.555, 0.455], F32) * (0.86 + 0.22 * broad[..., None]) * (0.96 + 0.08 * brush[..., None])
    c = c * (1 - 0.25 * craze[..., None])
    c = mix(c, np.array([0.46, 0.46, 0.39], F32), under)
    c = mix(c, np.array([0.33, 0.26, 0.19], F32) * (0.7 + 0.5 * (rings * 0.5 + grain * 0.5)[..., None]), chip)
    rough = mix(mix(0.42 + (broad - 0.5) * 0.3 + (brush - 0.5) * 0.1, 0.65, under), 0.85, chip) + craze * 0.2
    return emit('paint', meta, c, hgt, np.clip(rough, 0.25, 1), cavity(hgt, 4, 1.0), tile=1.0, bump=0.005, orm=384)


@surface('panelling', pom=0.012, shadow=0.7, cut=0, kind='painted', tile=1.0)
def panelling(meta):
    """Tongue-and-groove wainscot boards with a bead at each joint."""
    S = 768; x, y = grid(S, S); N = 8
    u = (x * N) % 1; i = np.floor(x * N)
    g = np.random.default_rng(5); off = g.random(N).astype(F32)[i.astype(int)]
    grain = noise(S, S, 60, 2, 4, 41); brush = noise(S, S, 120, 3, 2, 42); broad = noise(S, S, 3, 3, 5, 43)
    edge = np.minimum(u, 1 - u)
    groove = ss(0.0, 0.035, edge)
    bead = np.exp(-((u - 0.1) / 0.035) ** 2); quirk = np.exp(-((u - 0.16) / 0.015) ** 2)
    cup = 0.06 * np.sin(u * math.pi)
    chipn = noise(S, S, 6, 4, 6, 44) + (1 - ss(0, 0.12, edge)) * 0.08
    t0 = np.quantile(chipn, 0.96); chip = ss(t0, t0 + 0.01, chipn)
    hgt = (0.62 + cup + 0.25 * bead - 0.25 * quirk + 0.05 * brush + 0.04 * (off - 0.5) - 0.08 * chip) * groove
    hgt = np.clip(blur(hgt, 1.0), 0, 1)
    c = np.array([0.59, 0.555, 0.46], F32) * (0.86 + 0.22 * broad[..., None]) * (0.95 + 0.1 * off[..., None]) * (0.96 + 0.08 * brush[..., None])
    c = mix(c, np.array([0.33, 0.26, 0.19], F32) * (0.7 + 0.6 * grain[..., None]), chip)
    rough = mix(0.48 + (broad - 0.5) * 0.3, 0.85, chip)
    return emit('panelling', meta, c, hgt, np.clip(rough, 0.3, 1), cavity(hgt, 8, 1.3), tile=1.0, bump=0.012, orm=384)


# ---------------------------------------------------------------- carpets
def rosette(d, cx, cy, r, n, v, inner=None):
    for i in range(n): d.poly(leaf(cx, cy, i * 2 * math.pi / n, r, r * 1.6 / n + r * 0.08), v)
    if inner is not None:
        d.dot(cx, cy, r * 0.4, inner)
        for i in range(n // 2): d.poly(leaf(cx, cy, i * 4 * math.pi / n, r * 0.38, r * 0.1), v)


@surface('rug', pom=0.006, shadow=0.4, cut=0, kind='fabric')
def rug(meta):
    W, H = 1024, 768; x, y = grid(W, H)
    # Index drawing: 0 red, 1 navy, 2 gold, 3 cream, 4 green.
    im = Image.new('L', (W, H), 0); d = Pen(ImageDraw.Draw(im), 1, W, H, False)
    b = 92
    # field: a lattice of vines and blossoms
    for j in range(-1, 9):
        for i in range(-1, 12):
            cx, cy = b + i * 84 + (j % 2) * 42, b + j * 72
            for a in range(4):
                ang = a * math.pi / 2 + math.pi / 4
                d.line(scroll(cx, cy, ang, 60, 1.3 if (i + j) % 2 else -1.3, 16), 2.5, 2)
                d.poly(leaf(cx + math.cos(ang) * 22, cy + math.sin(ang) * 22, ang + 0.9, 16, 5), 4)
            rosette(d, cx, cy, 15 if (i + j) % 2 else 11, 8, 3 if (i + j) % 3 == 0 else 2, 1)
    # spandrels
    for sx in (0, 1):
        for sy in (0, 1):
            cx, cy = (W - b if sx else b), (H - b if sy else b)
            pts = [(cx, cy)] + [(cx + (1 if not sx else -1) * math.cos(t) * (230 + 14 * math.sin(t * 14)), cy + (1 if not sy else -1) * math.sin(t) * (200 + 14 * math.sin(t * 14))) for t in np.linspace(0, math.pi / 2, 60)]
            d.poly(pts, 2); d.poly([(cx + (px - cx) * 0.95, cy + (py - cy) * 0.95) for px, py in pts], 1)
            a0 = (0 if not sx else math.pi / 2) if not sy else (-math.pi / 2 if not sx else math.pi)
            for k in range(7):
                a = a0 + (k + 0.5) / 7 * math.pi / 2; d.poly(leaf(cx + math.cos(a) * 60, cy + math.sin(a) * 60, a, 90, 11), 0 if k % 2 else 2)
            rosette(d, cx + math.cos(a0 + 0.78) * 50, cy + math.sin(a0 + 0.78) * 50, 40, 12, 3, 0)
    # medallion
    cx, cy = W / 2, H / 2
    def med(r, lobes=16, amp=0.08, ex=1.25): return [(cx + math.cos(t) * r * ex * (1 + amp * math.sin(t * lobes)), cy + math.sin(t) * r * (1 + amp * math.sin(t * lobes))) for t in np.linspace(0, 2 * math.pi, 240)]
    for s in (-1, 1):
        d.line([(cx + s * 200, cy), (cx + s * 330, cy)], 6, 2); rosette(d, cx + s * 320, cy, 34, 10, 1, 2); rosette(d, cx + s * 320, cy, 18, 8, 3, 0)
    d.poly(med(190), 2); d.poly(med(182), 1)
    for i in range(16):
        a = i * math.pi / 8; px, py = cx + math.cos(a) * 150 * 1.25, cy + math.sin(a) * 150
        rosette(d, px, py, 17, 8, 0 if i % 2 else 2, 3)
        d.poly(leaf(cx + math.cos(a) * 70 * 1.25, cy + math.sin(a) * 70, a, 55, 9), 2 if i % 2 else 4)
    d.poly(med(90, 12, 0.12), 3); d.poly(med(82, 12, 0.12), 0)
    rosette(d, cx, cy, 70, 12, 2, 1); rosette(d, cx, cy, 26, 8, 3, 0)
    # borders
    for (o0, o1, v) in ((0, 10, 1), (10, 16, 2), (16, 28, 3), (28, 32, 1), (32, 74, 1), (74, 78, 2), (78, 88, 3), (88, 92, 1)):
        d.rect(o0, o0, W - o0, o1, v); d.rect(o0, H - o1, W - o0, H - o0, v); d.rect(o0, o0, o1, H - o0, v); d.rect(W - o1, o0, W - o0, H - o0, v)
    def along(o, step):
        for t in np.arange(o, W - o + 1, step): yield t, o; yield t, H - o
        for t in np.arange(o + step, H - o, step): yield o, t; yield W - o, t
    for k, (px, py) in enumerate(along(53, 46)):
        rosette(d, px, py, 17, 8, 0 if k % 2 else 2, 3 if k % 2 else 0)
        horiz = abs(py - 53) < 1 or abs(py - (H - 53)) < 1
        d.poly(leaf(px + (17 if horiz else 0), py + (0 if horiz else 17), 0 if horiz else math.pi / 2, 13, 5), 4)
    for o in (22, 83):
        for px, py in along(o, 14): d.dot(px, py, 3, 0)
    idx = np.asarray(im)
    pal = np.array([[0.36, 0.13, 0.11], [0.14, 0.14, 0.19], [0.50, 0.39, 0.24], [0.55, 0.49, 0.39], [0.22, 0.27, 0.2]], F32)
    c = pal[idx]; c = np.dstack([blur(c[..., i], 0.8, False) for i in range(3)])
    # Knots, wear along the walking line, and the bound edge.
    g = np.random.default_rng(7)
    knot = np.asarray(Image.fromarray(g.random((H // 3, W // 3)).astype(F32)).resize((W, H), Image.BICUBIC))
    wear = ss(0.55, 0.85, noise(W, H, 2, 2, 5, 12) + 0.12 * np.exp(-((y - 0.5) / 0.2) ** 2)) * 0.8
    abrash = noise(W, H, 0.8, 12, 2, 13)
    e = np.minimum(np.minimum(x, 1 - x) * W, np.minimum(y, 1 - y) * H)
    lum = c.mean(2)
    edge_p = blur(np.abs(np.gradient(lum)[0]) + np.abs(np.gradient(lum)[1]), 1.5, False)
    hgt = 0.55 + 0.25 * (knot - 0.5) * (1 - wear * 0.7) + 0.15 * (lum - 0.3) - edge_p * 3 - 0.3 * wear + 0.1 * noise(W, H, 4, 3, 3, 14)
    hgt = np.clip(hgt * ss(0, 10, e), 0, 1)
    c = c * (0.85 + 0.3 * abrash[..., None]) * (0.9 + 0.2 * knot[..., None])
    c = mix(c, c.mean(2, keepdims=True) * np.ones(3, F32), 0.25) * 0.82
    c = mix(c, mix(c, np.array([0.42, 0.38, 0.32], F32), 0.5), wear)
    rough = 0.95 - 0.15 * wear + (knot - 0.5) * 0.06
    return emit('rug', meta, c, hgt, rough, cavity(hgt, 4, 0.8, False), tile=(5.2, 3.8), bump=0.012, wrap=False, nsize=768, orm=384)


@surface('runner', pom=0.005, shadow=0.4, cut=0, kind='fabric')
def runner(meta):
    """Corridor runner, 1.3 m wide, repeating every 1.3 m along u."""
    S = 512; x, y = grid(S, S)
    im = Image.new('L', (S, S), 0); d = Pen(ImageDraw.Draw(im), 1, S, S, True)
    for j in range(8):
        for i in range(8):
            cx, cy = i * 64 + (j % 2) * 32, j * 64
            d.line(scroll(cx, cy, 0.6, 50, 1.4, 14), 2.5, 2); d.poly(leaf(cx + 10, cy + 6, 1.6, 16, 5), 4); rosette(d, cx, cy, 12, 8, 2 if (i + j) % 2 else 3, 1)
    cx = cy = S / 2
    dia = lambda r: [(cx + r * 1.1, cy), (cx, cy + r), (cx - r * 1.1, cy), (cx, cy - r)]
    d.poly(dia(130), 2); d.poly(dia(122), 1); rosette(d, cx, cy, 80, 12, 0, 2); rosette(d, cx, cy, 30, 8, 3, 1)
    for s in (-1, 1):
        for t in (-1, 1): d.poly(leaf(cx + s * 60, cy + t * 40, math.atan2(t, s), 50, 9), 2)
    for (o0, o1, v) in ((0, 8, 1), (8, 13, 2), (13, 62, 1), (62, 67, 2), (67, 76, 3), (76, 80, 1)):
        d.rect(0, o0, S, o1, v); d.rect(0, S - o1, S, S - o0, v)
    for k in range(8):
        for yy in (37, S - 37): rosette(d, k * 64 + 32, yy, 19, 8, 0 if k % 2 else 2, 3); d.poly(leaf(k * 64 + 54, yy, 0, 20, 6), 4)
    pal = np.array([[0.36, 0.12, 0.10], [0.13, 0.13, 0.17], [0.50, 0.38, 0.22], [0.52, 0.46, 0.36], [0.2, 0.25, 0.19]], F32)
    c = pal[np.asarray(im)]; c = np.dstack([blur(c[..., i], 0.7) for i in range(3)])
    g = np.random.default_rng(8); knot = np.asarray(Image.fromarray(g.random((S // 2, S // 2)).astype(F32)).resize((S, S), Image.BICUBIC))
    wear = ss(0.5, 0.85, noise(S, S, 2, 2, 4, 15) * 0.6 + 0.4 * np.exp(-((y - 0.5) / 0.18) ** 2)) * 0.8
    c = mix(c, c.mean(2, keepdims=True) * np.ones(3, F32), 0.25) * 0.9
    lum = c.mean(2); e = np.minimum(y, 1 - y) * S
    hgt = np.clip((0.55 + 0.18 * (knot - 0.5) * (1 - wear * 0.7) + 0.2 * (lum - 0.3) - 0.3 * wear) * ss(0, 8, e), 0, 1)
    c = mix(c * (0.9 + 0.2 * knot[..., None]), mix(c, np.array([0.4, 0.36, 0.3], F32), 0.5), wear)
    return emit('runner', meta, c, hgt, 0.95 - 0.15 * wear, cavity(hgt, 3, 0.8), tile=1.3, bump=0.01, orm=256, nq=85)


# ---------------------------------------------------------------- cloth
@surface('cloth', kind='fabric', tile=0.8)
def cloth(meta):
    """Plain woven cloth with soft creases. Neutral, tinted per material."""
    S = 512; x, y = grid(S, S); n = 128
    u, v = x * n, y * n; over = ((np.floor(u) + np.floor(v)) % 2)
    warp_t = np.sin((u % 1) * math.pi); weft_t = np.sin((v % 1) * math.pi)
    weave = np.where(over > 0, warp_t * (0.6 + 0.4 * weft_t), weft_t * (0.6 + 0.4 * warp_t))
    cr = noise(S, S, 3, 5, 4, 41); ridge = 1 - np.abs(noise(S, S, 4, 2, 3, 42) * 2 - 1)
    slub = noise(S, S, 64, 4, 2, 43)
    hgt = np.clip(0.5 + (cr - 0.5) * 0.7 + (ridge ** 4) * 0.25 + (weave - 0.5) * 0.12 + (slub - 0.5) * 0.1, 0, 1)
    c = np.ones((S, S, 3), F32) * (0.72 + 0.2 * (cr - 0.5) + 0.1 * (weave - 0.5) + 0.08 * (slub - 0.5))[..., None]
    return emit('cloth', meta, c, hgt, 0.88 + (weave - 0.5) * 0.1 + (cr - 0.5) * 0.1, cavity(hgt, 6, 0.8), tile=0.8, bump=0.012, orm=256, nq=85)


@surface('velvet', kind='fabric', tile=0.8, sss=0.5)
def velvet(meta):
    """Heavy curtain velvet with crushed pile and a faint stripe."""
    S = 512; x, y = grid(S, S)
    crush = noise(S, S, 6, 3, 5, 51); pile = noise(S, S, 128, 64, 2, 52); hang = noise(S, S, 10, 1, 3, 53)
    stripe = ss(0.4, 0.6, 0.5 + 0.5 * np.sin(x * 2 * math.pi * 16))
    hgt = np.clip(0.5 + (hang - 0.5) * 0.6 + (crush - 0.5) * 0.4 + (pile - 0.5) * 0.15 + stripe * 0.06, 0, 1)
    c = np.ones((S, S, 3), F32) * (0.7 + 0.35 * (crush - 0.5) + 0.2 * (hang - 0.5) + 0.06 * stripe)[..., None]
    return emit('velvet', meta, c, hgt, 0.8 + (crush - 0.5) * 0.4 - stripe * 0.08, cavity(hgt, 6, 0.8), tile=0.8, bump=0.01, orm=256, nq=85)


# ---------------------------------------------------------------- checker tiles
@surface('checker', pom=0.005, shadow=0.6, cut=0, kind='tile', tile=1.0)
def checker(meta):
    S = 512; x, y = grid(S, S); N = 4
    u, v = (x * N) % 1, (y * N) % 1; i, j = np.floor(x * N).astype(int), np.floor(y * N).astype(int)
    g = np.random.default_rng(3); tilt = g.uniform(-1, 1, (N, N, 3)).astype(F32)[j, i]
    e = np.minimum(np.minimum(u, 1 - u), np.minimum(v, 1 - v))
    chips = ss(0.62, 0.7, noise(S, S, 12, 12, 4, 61)) * (1 - ss(0.0, 0.08, e))
    face = ss(0.008, 0.03, e) * (1 - chips)
    vein = 1 - np.abs(np.sin((x * 3 + y * 2 + noise(S, S, 4, 4, 5, 62) * 4 + tilt[..., 2]) * math.pi))
    vein = ss(0.9, 1.0, vein)
    crack = (1 - ss(0.0, 0.004, np.abs(noise(S, S, 3, 3, 5, 63) - 0.5))) * (tilt[..., 2] > 0.5)
    hgt = np.clip(face * (0.8 + 0.08 * (tilt[..., 0] * (u - 0.5) + tilt[..., 1] * (v - 0.5)) - 0.3 * crack), 0, 1)
    dark = ((i + j) % 2).astype(F32)
    c = mix(np.array([0.72, 0.70, 0.65], F32), np.array([0.13, 0.13, 0.13], F32), dark)
    c = mix(c, mix(np.array([0.5, 0.5, 0.48], F32), np.array([0.3, 0.3, 0.3], F32), dark), vein * 0.6)
    dirt = noise(S, S, 3, 3, 5, 64)
    c = mix(np.array([0.25, 0.24, 0.22], F32), c * (0.8 + 0.3 * dirt[..., None]), face)
    rough = mix(0.9, 0.22 + ss(0.4, 0.7, dirt) * 0.35, face)
    return emit('checker', meta, c, hgt, rough, cavity(hgt, 3, 1.0), tile=1.0, bump=0.006, orm=256)


# ---------------------------------------------------------------- hoarding in room 303
@surface('hoarding', pom=0.012, shadow=0.8, cut=0, kind='wood')
def hoarding(meta):
    """Pale vertical planks (6.4 x 3.2 m) with a stencilled boarding-house sign."""
    W, H = 1536, 768; x, y = grid(W, H); P = 48
    px = x * W; i = (px // P).astype(int); u = (px % P) / P
    g = np.random.default_rng(3); n = W // P + 1
    tone, lift, cupk = g.uniform(0.9, 1.04, n)[i], g.uniform(-0.12, 0.12, n)[i], g.uniform(-0.1, 0.1, n)[i]
    grain = noise(W, H, 160, 4, 3, 71); fine = noise(W, H, 300, 10, 2, 72)
    e = np.minimum(u, 1 - u)
    gap = ss(0.0, 0.07, e)
    def nails(d):
        for k in range(n):
            for yy in (60, 380, 700):
                for o in (14, 34): d.dot(k * P + o, yy + (k * 7) % 9, 2.2)
    nail = mask(W, H, nails, False, 1)
    def sign(d):
        cx, cy = 900, 350
        d.line([(cx - 150, cy - 62), (cx + 150, cy - 62), (cx + 150, cy + 62), (cx - 150, cy + 62), (cx - 150, cy - 62)], 6)
        d.text(cx, cy - 18, 'CITY BOARDING', 'serif', 36); d.text(cx, cy + 28, 'ROOMS BY THE WEEK', 'serif', 24)
    m = mask(W, H, sign, False, 1) * np.clip(noise(W, H, 12, 6, 5, 9) * 3 - 0.6, 0.25, 1) * gap
    pn = noise(W, H, 12, 4, 5, 73) + (grain - 0.5) * 0.3; t0 = np.quantile(pn, 0.95); peel = ss(t0, t0 + 0.02, pn)
    hgt = gap * (0.7 + lift + cupk * np.sin(u * math.pi) + 0.12 * (grain - 0.5) + 0.06 * (fine - 0.5) - 0.08 * peel + 0.03 * m) + nail * 0.15
    hgt = np.clip(blur(hgt, 0.7, False), 0, 1)
    streak = noise(W, H, 60, 1.5, 3, 74); blot = noise(W, H, 5, 3, 5, 21)
    dirt = np.clip((y - 0.6) * 1.8, 0, 1) * (0.5 + noise(W, H, 6, 3, 4, 5)) + np.clip(streak - 0.5, 0, 1) * 1.2 * (1.1 - y) + np.clip(blot - 0.6, 0, 1) * 1.2
    v = tone * (0.92 + 0.14 * grain) * (0.9 + 0.18 * noise(W, H, 4, 2, 5, 3)) * (1 - 0.4 * np.clip(dirt, 0, 1)) * (0.6 + 0.4 * gap)
    c = np.array([0.68, 0.66, 0.585], F32) * v[..., None]
    c = mix(c, np.array([0.45, 0.38, 0.3], F32) * (0.8 + 0.4 * grain[..., None]), peel * 0.7)
    c = c * (1 - m[..., None] * 0.72) * (1 - nail[..., None] * 0.6)
    rough = np.clip(0.7 + 0.2 * peel + (grain - 0.5) * 0.2 - 0.1 * m - 0.3 * nail, 0.3, 1)
    return emit('hoarding', meta, c, hgt, rough, cavity(hgt, 6, 1.0, False), tile=(6.4, 3.2), bump=0.014, wrap=False, orm=768, nq=90)


# ---------------------------------------------------------------- atlases
def atlas_cells(S, cols, rows, fn):
    w, h = S[0] // cols, S[1] // rows; out = None
    for i in range(cols * rows):
        r = fn(i, w, h)
        if out is None: out = [np.zeros((S[1], S[0]) + a.shape[2:], F32) for a in r]
        for o, a in zip(out, r): o[(i // cols) * h:(i // cols + 1) * h, (i % cols) * w:(i % cols + 1) * w] = a
    return out


@surface('paper', sss=0.3)
def paper(meta):
    """Clippings, notes, posters and framed paintings, matching the 4x4 paper atlas."""
    src = np.asarray(Image.open(os.path.join(tx.OUT, 'paper.png')).convert('RGB'), F32) / 255
    def one(i, w, h):
        x, y = grid(w, h); c = src[(i // 4) * h:(i // 4 + 1) * h, (i % 4) * w:(i % 4 + 1) * w]; lum = c.mean(2)
        g = np.random.default_rng(100 + i); fib = noise(w, h, 48, 48, 2, i)
        e = np.minimum(np.minimum(x, 1 - x), np.minimum(y, 1 - y))
        if i >= 12:  # oil on canvas under varnish, or a print behind glass
            if i >= 14:
                strokes = noise(w, h, 24, 40, 3, i) + (noise(w, h, 60, 20, 2, i + 50) - 0.5)
                weave = np.sin(x * w * 1.6) * np.sin(y * h * 1.6)
                hgt = 0.5 + 0.3 * (strokes - 0.5) + 0.25 * (blur(lum, 1.5, False) - lum.mean()) + 0.04 * weave
                return hgt, 0.38 + 0.25 * (strokes - 0.5) + 0.1 * (1 - lum)
            return 0.5 + 0.02 * (fib - 0.5), np.full_like(x, 0.12) + 0.1 * ss(0.55, 0.8, noise(w, h, 4, 4, 3, i))
        hgt = 0.5 + 0.25 * (noise(w, h, 2, 2, 3, i) - 0.5) + 0.05 * (fib - 0.5)
        if i < 9 or i == 10:  # fold creases
            for k in range(2 if i < 6 else 1):
                a = g.uniform(-0.1, 0.1) + (math.pi / 2 if k else 0); o = g.uniform(0.35, 0.65)
                dd = (x - 0.5) * math.sin(a) + (y - o) * math.cos(a) if not k else (x - o) * math.cos(a - math.pi / 2) + (y - 0.5) * math.sin(a - math.pi / 2)
                hgt = hgt + 0.18 * np.exp(-np.abs(dd) * 30) * (1 if k else -1)
        hgt = hgt + 0.3 * (1 - ss(0, 0.12, e)) * noise(w, h, 3, 3, 2, i + 9)   # curling edges
        if i == 9: rough = 0.35 + 0.1 * fib                                   # glossy poster
        else: rough = 0.88 - 0.12 * (1 - lum) + 0.06 * (fib - 0.5)
        return hgt - 0.03 * (1 - lum), rough
    hgt, rough = atlas_cells((1024, 1024), 4, 4, one)
    hgt = np.clip(hgt, 0, 1)
    return emit('paper', meta, src, hgt, np.clip(rough, 0.1, 1), np.ones_like(hgt), tile=1.2, bump=0.006, wrap=False, nsize=768, orm=512, nq=85)


@surface('signs', kind='painted')
def signs(meta):
    """Enamelled and painted signs with a pressed rim and raised lettering."""
    src = np.asarray(Image.open(os.path.join(tx.OUT, 'signs.png')).convert('RGB'), F32) / 255
    def one(i, w, h):
        t, bg, fg, f = tx.SIGNS[i]; x, y = grid(w, h)
        c = src[(i // 2) * h:(i // 2 + 1) * h, (i % 2) * w:(i % 2 + 1) * w]
        b, k = np.array(bg, F32) / 255, np.array(fg, F32) / 255; dv = k - b
        ink = np.clip(((c - b) @ dv) / (dv @ dv), 0, 1)
        e = np.minimum(np.minimum(x, 1 - x) * w, np.minimum(y, 1 - y) * h)
        screws = sum(np.exp(-(((x - sx) * w) ** 2 + ((y - sy) * h) ** 2) / 10) for sx in (0.035, 0.965) for sy in (0.16, 0.84))
        wear = ss(0.6, 0.75, noise(w, h, 6, 2, 5, 200 + i))
        hgt = ss(0, 6, e) * 0.5 + blur(ink, 1.2, False) * 0.3 + screws * 0.4 - wear * 0.08
        return hgt, 0.35 + 0.1 * ink + 0.4 * wear, wear * 0.5 + screws * 0.8
    hgt, rough, metal = atlas_cells((1024, 1024), 2, 8, one)
    return emit('signs', meta, src, np.clip(hgt, 0, 1), rough, np.ones_like(hgt), np.clip(metal, 0, 1), tile=(3.2, 3.2), bump=0.006, wrap=False, nsize=512, orm=512)


def cover(name, src, kind):
    c = np.asarray(Image.open(os.path.join(tx.OUT, src + '.png')).convert('RGB'), F32) / 255; h, w = c.shape[:2]; x, y = grid(w, h)
    lum = c.mean(2); grain = noise(w, h, 60, 60, 2, 5); e = np.minimum(np.minimum(x, 1 - x), np.minimum(y, 1 - y))
    return c, lum, grain, e, x, y


@surface('book', kind='fabric')
def book(meta):
    c, lum, grain, e, x, y = cover('book', 'book', 'fabric')
    h, w = lum.shape; weave = np.sin(x * w * 2) * np.sin(y * h * 2)
    ink = ss(0.6, 0.8, lum) * (y < 0.58)
    hgt = 0.5 + 0.06 * weave + 0.1 * (grain - 0.5) - 0.25 * blur(ink, 1, False) - 0.3 * np.exp(-((x - 0.06) / 0.012) ** 2)
    return emit('book', meta, c, hgt, 0.7 - 0.3 * ink + 0.1 * (grain - 0.5), np.ones_like(hgt), tile=(0.2, 0.26), bump=0.002, wrap=False, orm=256)


@surface('dossier', kind='leather')
def dossier(meta):
    c, lum, grain, e, x, y = cover('dossier', 'dossier', 'leather')
    h, w = lum.shape; label = ((x * w > 50) & (x * w < 206) & (y * h > 60) & (y * h < 130)).astype(F32)
    peb = noise(w, h, 50, 60, 2, 8)
    hgt = mix(0.4 + 0.2 * (peb - 0.5) - 0.2 * np.exp(-((e - 0.05) / 0.008) ** 2), 0.7, blur(label, 1, False))
    return emit('dossier', meta, c, hgt, mix(0.45 + 0.2 * (peb - 0.5), 0.85, label), np.ones_like(hgt), tile=(0.27, 0.31), bump=0.002, wrap=False, orm=256)


@surface('cash')
def cash(meta):
    c, lum, grain, e, x, y = cover('cash', 'cash', 'fabric')
    h, w = lum.shape; band = ((x * w > 60) & (x * w < 84)).astype(F32)
    hgt = 0.4 + 0.15 * (noise(w, h, 4, 2, 3, 3) - 0.5) + 0.1 * (0.6 - lum) + 0.3 * blur(band, 1, False)
    return emit('cash', meta, c, hgt, 0.8 - 0.2 * band, np.ones_like(hgt), tile=(0.145, 0.06), bump=0.0015, wrap=False, orm=256)


# ---------------------------------------------------------------- shared detail for small props
def detail():
    """Tileable micro surface for untextured props: R,G normal, B roughness breakup."""
    S = 256
    fine = noise(S, S, 32, 32, 3, 81); mid = noise(S, S, 6, 6, 4, 82)
    def scr(d):
        R = random.Random(4)
        for _ in range(40):
            x, y, a, L = R.uniform(0, S), R.uniform(0, S), R.uniform(0, 6.3), R.uniform(10, 60)
            d.line([(x, y), (x + math.cos(a) * L, y + math.sin(a) * L)], R.uniform(0.6, 1.4), R.randint(80, 255))
    s = mask(S, S, scr)
    hgt = 0.5 + (fine - 0.5) * 0.5 + (mid - 0.5) * 0.4 - s * 0.4
    nx, ny, _ = normals(hgt, 0.004, 0.5)
    r = np.clip(0.5 + (mid - 0.5) * 1.4 + (fine - 0.5) * 0.6 + s * 0.4, 0, 1)
    u8(np.dstack([nx * 0.5 + 0.5, ny * 0.5 + 0.5, r])).save(f'{OUT}/detail.webp', quality=92, method=6)


if __name__ == '__main__':
    import decals; decals.register(sys.modules[__name__])
    want = sys.argv[1:]
    old = {}
    if os.path.exists(LIST):
        t = open(LIST).read(); old = json.loads(t[t.index('{'):t.rindex('}') + 1])
    for n, (f, meta) in REG.items():
        if want and n not in want: continue
        old[n] = f(dict(meta)); print(n, sum(os.path.getsize(f'{OUT}/{n}_{k}.webp') for k in 'cno' if os.path.exists(f'{OUT}/{n}_{k}.webp')) // 1024, 'KiB')
    if not want or 'detail' in want: detail()
    old = {k: v for k, v in old.items() if k in REG}
    body = ',\n'.join(f'  {json.dumps(k)}: {json.dumps(v)}' for k, v in sorted(old.items()))
    open(LIST, 'w').write('// Generated by tests/the-matrix/awakening/surfaces.py. pom: relief depth in metres.\nexport const SURFACES = {\n' + body + '\n};\n')
