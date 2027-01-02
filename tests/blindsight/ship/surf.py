"""Tiling surface layers for the ship's single material. Every layer is neutral and tinted per vertex.
Ships two sheets of layers: surf_a (r albedo, g roughness offset, b height) and surf_b (r,g normal, b metal mask).
  python surf.py
"""
import os, sys, math, random
import numpy as np, cv2
from common import *
from model import LAYERS, NPROC, PHOTO
import photo
import src as fetch

S = 512
Y, X = (np.mgrid[0:S, 0:S].astype(np.float32) + 0.5) / S


def noise(cells, seed=0, oct=4, gain=0.5, n=S):
    R = rnd(seed); out = np.zeros((n, n), np.float32); a = 1; tot = 0
    cx, cy = (cells, cells) if np.isscalar(cells) else cells
    for o in range(oct):
        if cx > n or cy > n: break
        g = R.random((cy, cx)).astype(np.float32)
        g3 = np.tile(g, (3, 3)); up = cv2.resize(g3, (n * 3, n * 3), interpolation=cv2.INTER_CUBIC)[n:2 * n, n:2 * n]
        out += a * up; tot += a; a *= gain; cx *= 2; cy *= 2
    out /= tot; return np.clip((out - out.min()) / (out.max() - out.min() + 1e-6), 0, 1)
def blur(a, s):
    if s <= 0: return a
    p = min(int(s * 3) + 1, a.shape[0] - 1); b = np.pad(a, ((p, p), (p, p)) + ((0, 0),) * (a.ndim - 2), mode='wrap')
    return cv2.GaussianBlur(b, (0, 0), s)[p:-p, p:-p]
def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def cav(h, s=5, k=3.0): return np.clip(1 - np.maximum(blur(h, s) - h, 0) * k, 0, 1)
def edge(h, s=3, k=5.0): return np.clip((h - blur(h, s)) * k, 0, 1)
def h2n(h, k):
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * 0.5; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * 0.5
    n = np.dstack([-dx * k, dy * k, np.ones_like(h)]); n /= np.linalg.norm(n, axis=-1, keepdims=True); return n[..., :2]
def full(v): return np.full((S, S), v, np.float32)
def fr(v): return v - np.floor(v)


def scratches(seed, n=60, L=(20, 120), ang=None, spread=3.14, w=1):
    R = random.Random(seed); im = np.zeros((S * 3, S * 3), np.float32)
    for _ in range(n):
        x, y = R.uniform(S, 2 * S), R.uniform(S, 2 * S); a = (ang if ang is not None else 0) + R.uniform(-spread, spread); l = R.uniform(*L); v = R.uniform(0.3, 1)
        pts = []; bend = R.uniform(-0.3, 0.3)
        for t in np.linspace(0, 1, 8): pts.append((x + math.cos(a + bend * t) * l * t, y + math.sin(a + bend * t) * l * t))
        cv2.polylines(im, [np.int32(pts)], False, v, w, cv2.LINE_AA)
    return sum(im[j * S:(j + 1) * S, i * S:(i + 1) * S] for i in range(3) for j in range(3)).clip(0, 1)


def scan(src):
    kind, i = src.split(':'); f = fetch.ph_tex(i) if kind == 'ph' else fetch.acg(i)
    c = load_img(f['c'], 'L', S); n = load_img(f['n'], 'RGB', S)[..., :2] * 2 - 1 if 'n' in f else np.zeros((S, S, 2), np.float32)
    if 'arm' in f: a = load_img(f['arm'], 'RGB', S); ao, r = a[..., 0], a[..., 1]
    else:
        r = load_img(f['r'], 'L', S) if 'r' in f else full(0.5); ao = load_img(f['ao'], 'L', S) if 'ao' in f else full(1)
    h = load_img(f['h'], 'L', S) if 'h' in f else c
    return c * (0.4 + 0.6 * ao), n, r, h
def rel(c, con=1.0): return np.clip(1 + (c / max(c.mean(), 1e-3) - 1) * con, 0, 2)
def drough(r, amp=0.12):
    lo_, hi = np.percentile(r, [2, 98]); return (np.clip((r - lo_) / max(hi - lo_, 1e-3), 0, 1) - 0.5) * 2 * amp
def nrm01(h): lo_, hi = np.percentile(h, [0.5, 99.5]); return np.clip((h - lo_) / max(hi - lo_, 1e-3), 0, 1)


def from_scan(src, con=0.6, k=0.8, amp=0.1, flat=0):
    c, n, r, h = scan(src)
    if flat: c = c - blur(c, flat) + c.mean(); r = r - blur(r, flat) + r.mean()
    return dict(a=rel(c, con), r=drough(r, amp), h=nrm01(h), n=n * k)


def made(h, a, r, k=6.0, m=None, ao=0.8, grain=0.04, seed=0):
    """Finish a height-based layer."""
    h = np.asarray(h, np.float32); g = noise(64, seed + 50, 3); big = noise(4, seed + 60, 4)
    o = cav(h, 6, 2.5) * cav(h, 2, 2.0)
    dc, dn, dr = detail()
    a = (a if not np.isscalar(a) else full(a)) * (1 - ao + ao * o) * (1 + (g - 0.5) * grain * 2 + (big - 0.5) * grain * 2) * dc
    r = (r if not np.isscalar(r) else full(r)) + dr + (1 - o) * 0.15
    return dict(a=a, r=r, h=nrm01(h), n=h2n(h, k) + dn, m=m)


_detail = []
def detail():
    """Photographed wear laid over every drawn layer."""
    if not _detail:
        c, n, r, _ = scan('acg:Metal032'); _detail.append((rel(c - blur(c, 60) + c.mean(), 0.5), n * 0.35, drough(r, 0.1)))
    return _detail[0]


def bsp(R, x, y, w, h, depth, out, mn):
    if depth <= 0 or (w < mn * 2 and h < mn * 2) or (depth < 3 and R.random() < 0.3): out.append((x, y, w, h)); return
    if (w > h and w >= mn * 2) or h < mn * 2:
        k = max(mn, min(w - mn, int(w * R.uniform(0.3, 0.7)) // 16 * 16)); bsp(R, x, y, k, h, depth - 1, out, mn); bsp(R, x + k, y, w - k, h, depth - 1, out, mn)
    else:
        k = max(mn, min(h - mn, int(h * R.uniform(0.3, 0.7)) // 16 * 16)); bsp(R, x, y, w, k, depth - 1, out, mn); bsp(R, x, y + k, w, h - k, depth - 1, out, mn)


def plating(seed, mn=64, depth=5, greeble=0.5, bolts=True, wear=0.5, gap=2, base_m=0.0):
    R = random.Random(seed); H = full(0); V = full(1); Ro = full(0); M = full(base_m); rects = []; bsp(R, 0, 0, S, S, depth, rects, mn)
    for x, y, w, h in rects:
        lv = R.uniform(0.6, 0.9); H[y + gap:y + h - gap, x + gap:x + w - gap] = lv; V[y:y + h, x:x + w] = R.uniform(0.9, 1.08); Ro[y:y + h, x:x + w] = R.uniform(-0.08, 0.08)
        i = 10; x0, y0, x1, y1 = x + i, y + i, x + w - i, y + h - i
        if x1 - x0 > 24 and y1 - y0 > 24 and R.random() < greeble:
            k = R.random()
            if k < 0.28:
                H[y0:y1, x0:x1] = 0.15; V[y0:y1, x0:x1] = 0.3
                for yy in range(y0 + 2, y1 - 5, 7): H[yy:yy + 4, x0 + 2:x1 - 2] = np.linspace(0.35, 0.7, 4)[:, None]; V[yy:yy + 4, x0 + 2:x1 - 2] = 0.85
            elif k < 0.55:
                H[y0:y1, x0:x1] = lv - 0.25; H[y0 + 2:y1 - 2, x0 + 2:x1 - 2] = lv - 0.08
                cx = (x0 + x1) // 2; H[y1 - 12:y1 - 7, cx - 8:cx + 8] = 0.2; V[y1 - 12:y1 - 7, cx - 8:cx + 8] = 0.3
            elif k < 0.82:
                for _ in range(R.randint(2, 6)):
                    bw, bh = R.randint(6, max(7, (x1 - x0) // 2)), R.randint(6, max(7, (y1 - y0) // 2)); bx, by = R.randint(x0, max(x0, x1 - bw)), R.randint(y0, max(y0, y1 - bh))
                    H[by:by + bh, bx:bx + bw] = lv + R.uniform(0.08, 0.3); V[by:by + bh, bx:bx + bw] = R.uniform(0.55, 1.15); M[by:by + bh, bx:bx + bw] = R.choice([0, 0, 1])
            else:
                for xx in range(x0, x1 - 4, 9): H[y0:y1, xx:xx + 4] = lv + 0.15
        if bolts:
            for bx, by in ((x + 6, y + 6), (x + w - 7, y + 6), (x + 6, y + h - 7), (x + w - 7, y + h - 7)):
                cv2.circle(H, (bx, by), 2, float(lv + 0.15), -1, cv2.LINE_AA); cv2.circle(M, (bx, by), 2, 1.0, -1)
    Hb = blur(H, 1.0); e = edge(Hb, 3, 6); n2 = noise(32, seed + 1, 3); n1 = noise(6, seed + 2, 5)
    wr = ss(0.35, 0.6, e * (0.2 + n2) * wear * 1.6)
    a = np.where(H < 0.05, 0.25, V) * (1 - 0.18 * wear * ss(0.5, 0.9, n1))
    return made(Hb, a, Ro + 0.1 * ss(0.5, 0.9, n1) - wr * 0.15, 5, np.maximum(M, wr), seed=seed)


def greeble(seed=3):
    """Dense machinery: pipes, blocks, fins over a dark backing."""
    R = random.Random(seed); H = full(0.1); V = full(0.45); M = full(0.5); Ro = full(0.05)
    for _ in range(14):  # pipes
        p = R.randrange(S); w = R.randint(5, 16); prof = np.sqrt(np.clip(1 - np.linspace(-1, 1, w) ** 2, 0, 1)) * (0.2 + w / 40) + 0.2
        idx = (np.arange(w) + p) % S; v = R.uniform(0.7, 1.3); m = R.choice([0, 1, 1])
        if R.random() < 0.6: H[idx, :] = np.maximum(H[idx, :], prof[:, None]); V[idx, :] = v; M[idx, :] = m
        else: H[:, idx] = np.maximum(H[:, idx], prof[None, :]); V[:, idx] = v; M[:, idx] = m
    for _ in range(46):
        w, h = R.randint(16, 90), R.randint(12, 70); x, y = R.randrange(S - w), R.randrange(S - h); lv = R.uniform(0.5, 1.0)
        H[y:y + h, x:x + w] = lv; V[y:y + h, x:x + w] = R.uniform(0.6, 1.4); M[y:y + h, x:x + w] = R.choice([0, 0.3, 1]); Ro[y:y + h, x:x + w] = R.uniform(-0.15, 0.1)
        k = R.random()
        if k < 0.35:
            for xx in range(x + 3, x + w - 4, 6): H[y + 3:y + h - 3, xx:xx + 3] = lv - 0.2
        elif k < 0.6: H[y + 4:y + h - 4, x + 4:x + w - 4] = lv + 0.1
        elif k < 0.8:
            cx, cy, rr = x + w // 2, y + h // 2, max(3, min(w, h) // 3); cv2.circle(H, (cx, cy), rr, float(lv + 0.2), -1); cv2.circle(V, (cx, cy), rr, 0.5, -1)
    return made(blur(H, 1.0), V, Ro, 7, M, ao=1.0, seed=seed)


def deck():
    """Deck plates 1 m square with a fine anti-slip pattern, seams and fasteners."""
    u, v = fr(X * 2), fr(Y * 2); d = np.minimum(np.minimum(u, 1 - u), np.minimum(v, 1 - v)) * 256
    H = ss(1.0, 4.0, d) * 0.8
    inner = ss(14, 17, d)
    # staggered slots
    a = fr(X * 32 + (np.floor(Y * 32) % 2) * 0.5) - 0.5; b = fr(Y * 32) - 0.5
    slot = ss(0.2, 0.12, np.maximum(np.abs(a) * 0.6, np.abs(b) * 1.4)) * inner
    H = H - slot * 0.25
    M = full(0.0)
    for cx in (0, 256):
        for cy in (0, 256):
            for ox, oy in ((9, 9), (247, 9), (9, 247), (247, 247)):
                cv2.circle(H, (cx + ox, cy + oy), 3, 0.55, -1, cv2.LINE_AA); cv2.circle(M, (cx + ox, cy + oy), 3, 1.0, -1)
    sc = scratches(4, 90, (10, 90)); wear = ss(0.45, 0.8, noise(5, 8, 5))
    tone = np.where((np.floor(X * 2) + np.floor(Y * 2)) % 2 == 0, 1.0, 0.95)
    a = tone * (1 - slot * 0.3) * (1 + sc * 0.12) * np.where(d < 2, 0.3, 1)
    return made(blur(H, 0.8), a, 0.05 - wear * 0.2 - sc * 0.1 + slot * 0.1, 5, np.maximum(M, sc * 0.4 * wear), seed=4)


def build(name):
    if name == 'plain': return dict(a=full(1), r=full(0), h=full(0.5), n=np.zeros((S, S, 2), np.float32))
    if name == 'paint':
        d = from_scan('acg:PaintedMetal004', 0.4, 0.5, 0.12, flat=80); sc = scratches(1, 25, (10, 60)); d['a'] = d['a'] * (1 + sc * 0.06); d['r'] = d['r'] + sc * 0.08; return d
    if name == 'plastic': return from_scan('acg:Plastic010', 0.4, 0.7, 0.12, flat=80)
    if name == 'worn':
        d = from_scan('acg:PaintedMetal009', 0.6, 0.7, 0.15, flat=60); return d
    if name == 'brushed':
        d = from_scan('acg:Metal009', 0.6, 0.6, 0.14, flat=80); return d
    if name == 'scuffed':
        d = from_scan('acg:Metal032', 0.7, 0.8, 0.16, flat=60); sc = scratches(2, 70, (10, 80)); d['r'] = d['r'] - sc * 0.12; d['a'] = d['a'] * (1 + sc * 0.15); return d
    if name == 'cast': return from_scan('acg:Metal046B', 0.7, 1.0, 0.12, flat=60)
    if name == 'rubber': return from_scan('acg:Rubber004', 0.5, 0.7, 0.08, flat=40)
    if name == 'fabric': return from_scan('acg:Fabric036', 0.8, 1.0, 0.05, flat=40)
    if name == 'leather': return from_scan('ph:leather_white', 0.8, 1.0, 0.12, flat=60)
    if name == 'foil': return from_scan('acg:Foil002', 0.5, 1.0, 0.12)
    if name == 'webbing':
        a = np.sin(X * 2 * np.pi * 24) * 0.5 + 0.5; b = np.sin(Y * 2 * np.pi * 48 + np.floor(X * 24) * 3.14) * 0.5 + 0.5
        h = a * 0.6 + b * 0.4; return made(h, 0.8 + 0.3 * h, 0.0, 3, ao=0.5, grain=0.08)
    if name == 'quilt':
        # diamond quilting with stitched seams
        u, v = fr((X + Y) * 4), fr((X - Y) * 4); d = np.minimum(np.minimum(u, 1 - u), np.minimum(v, 1 - v))
        h = np.sqrt(np.clip(d / 0.5, 0, 1)) * 0.9 + (noise(16, 3, 3) - 0.5) * 0.15
        c, n, r, _ = scan('acg:Fabric036'); o = made(blur(h, 1.5), (0.75 + 0.3 * ss(0, 0.12, d)) * rel(c, 0.5), 0.0, 14, ao=0.6)
        o['n'] = o['n'] + n * 0.4; return o
    if name == 'carbon':
        n_ = 32; i, j = np.floor(X * n_), np.floor(Y * n_); u, v = fr(X * n_), fr(Y * n_); t = ((i + j) % 4) < 2
        h = np.where(t, np.sin(u * np.pi), np.sin(v * np.pi)); return made(h * 0.5, np.where(t, 1.15, 0.8) * (0.85 + 0.2 * h), np.where(t, -0.06, 0.06), 3, ao=0.3)
    if name == 'deck': return deck()
    if name == 'grate':
        a = np.abs(fr(X * 16) - 0.5); b = np.abs(fr(Y * 4) - 0.5); h = np.maximum(ss(0.28, 0.36, a), ss(0.455, 0.475, b) * 0.8)
        return made(blur(h, 0.8), 0.08 + h * 1.0, 0.0, 6, ao=0.5)
    if name == 'louver':
        f = fr(Y * 12); h = f * ss(1.0, 0.9, f) + 0.0; return made(blur(h, 0.8), 0.25 + 0.9 * f, 0.0, 10, ao=0.6)
    if name == 'perf':
        u = fr(X * 20 + (np.floor(Y * 20) % 2) * 0.5) - 0.5; v = fr(Y * 20) - 0.5; h = ss(0.24, 0.32, np.sqrt(u * u + v * v))
        return made(h, 0.1 + 0.95 * h, 0.0, 4, ao=0.4)
    if name == 'plating': return plating(21, 64, 5, 0.55, True, 0.5)
    if name == 'clean': return plating(33, 128, 3, 0.3, False, 0.1, gap=1)
    if name == 'greeble': return greeble(5)
    if name == 'ribbed':
        h = np.sqrt(np.clip(1 - (fr(Y * 16) * 2 - 1) ** 2, 0, 1)); return made(h, 0.6 + 0.5 * h, 0.0, 12, ao=0.5)
    if name == 'braid':
        u, v = fr((X + Y) * 16), fr((X - Y) * 16); c = (np.floor((X + Y) * 16) + np.floor((X - Y) * 16)) % 2
        h = np.where(c > 0, np.sin(u * np.pi), np.sin(v * np.pi)) * (0.8 + 0.2 * np.sin((u + v) * 20)); return made(h, 0.6 + 0.5 * h, 0.0, 5, ao=0.5)
    if name == 'tread':
        n_ = 10; i, j = np.floor(X * n_), np.floor(Y * n_); u, v = fr(X * n_) - 0.5, fr(Y * n_) - 0.5; alt = ((i + j) % 2) * 2 - 1
        a = (u + v * alt) * 0.707; b = (u - v * alt) * 0.707; h = ss(0.13, 0.06, np.abs(a)) * ss(0.48, 0.36, np.abs(b))
        return made(blur(h, 1), 0.85 + 0.3 * h, 0.08 - 0.18 * h, 6, grain=0.1)
    if name == 'ripstop':
        c, n, r, _ = scan('ph:rough_linen')
        g = np.maximum(ss(0.06, 0.0, np.abs(fr(X * 32) - 0.5)), ss(0.06, 0.0, np.abs(fr(Y * 32) - 0.5)))
        wr = noise((3, 10), 7, 4); wr2 = noise(5, 9, 4); h = wr * 0.6 + wr2 * 0.4
        seam = ss(6, 2, np.minimum(Y, 1 - Y) * S)
        return dict(a=rel(c, 0.35) * (1 - g * 0.05) * (1 - seam * 0.25) * (0.96 + 0.08 * h), r=drough(r, 0.08), h=h, n=h2n(h + g * 0.01 - seam * 0.1, 40) + n * 0.3)
    if name == 'frost':
        n1 = noise(8, 11, 6); n2 = noise(48, 12, 3); ridge = 1 - np.abs(noise(12, 13, 4) * 2 - 1)
        h = n1 * 0.5 + ridge ** 4 * 0.3 + n2 * 0.2; return made(h, 0.85 + 0.3 * h, (n2 - 0.5) * 0.3, 10, ao=0.3)
    if name == 'mesh':
        u = fr(X * 24 + (np.floor(Y * 24) % 2) * 0.5) - 0.5; v = fr(Y * 24) - 0.5; h = ss(0.2, 0.4, np.sqrt(u * u + v * v))
        return made(blur(h, 1), 0.3 + 0.8 * h, 0.0, 4, ao=0.3)
    if name == 'velcro':
        h = noise(128, 3, 2); return made(h, 0.8 + 0.4 * h, 0.0, 3, ao=0.3)
    if name == 'hazard':
        st = ss(0.48, 0.52, np.abs(fr((X + Y) * 4) - 0.5) * 2); n2 = noise(16, 4, 5); chip = ss(0.68, 0.72, n2 + scratches(8, 40) * 0.5)
        return dict(a=np.where(chip > 0.5, 0.7, 0.12 + 0.95 * st) * (0.9 + 0.2 * noise(32, 2, 3)), r=full(0.05) - chip * 0.15, h=1 - chip, n=h2n(blur(1 - chip, 1), 2), m=chip)
    if name == 'knurl':
        u, v = np.abs(fr((X + Y) * 16) - 0.5), np.abs(fr((X - Y) * 16) - 0.5); h = 1 - np.maximum(u, v) * 2; return made(h, 0.7 + 0.4 * h, 0.0, 8, ao=0.3)
    if name == 'cells':
        # hexagonal acoustic liner
        nx, ny = 12, 14; best = full(9)
        for o in (0, 0.5):
            u = fr(X * nx + o) - 0.5; v = (fr(Y * ny / 2 + o) - 0.5) * (nx / (ny / 2)); best = np.minimum(best, np.sqrt(u * u + v * v))
        h = ss(0.3, 0.42, best); return made(blur(h, 1), 0.2 + 0.9 * h, 0.0, 6, ao=0.5)
    if name == 'wrap':
        f = fr(Y * 6 + X); h = np.sin(f * np.pi) ** 0.5 * 0.8 + f * 0.2 + (noise(12, 5, 3) - 0.5) * 0.3
        c, n, r, _ = scan('ph:rough_linen'); o = made(blur(h, 1.5), (0.8 + 0.25 * f) * rel(c, 0.5), 0.0, 10, ao=0.6); o['n'] = o['n'] + n * 0.4; return o
    raise KeyError(name)


# Relief depth in metres for parallax, and whether the layer's metal mask replaces the vertex value.
DEPTH = dict(deck=0.008, grate=0.03, louver=0.02, perf=0.004, plating=0.015, greeble=0.05, ribbed=0.008, quilt=0.012, tread=0.004, clean=0.006, cells=0.01, wrap=0.006)
MMASK = {'deck', 'plating', 'greeble', 'clean', 'hazard'}


def main():
    from concurrent.futures import ThreadPoolExecutor
    names = [n for n, _ in LAYERS[:NPROC]]
    with ThreadPoolExecutor(4) as ex: L = list(ex.map(build, names))
    T_ = photo.tiles(S); C_ = []
    for n in PHOTO:
        c, d = photo.layer(n, T_[n]); C_.append(c); L.append(d); names.append(n)
        if photo.SPEC[n][2]: DEPTH[n] = photo.SPEC[n][2]
        if photo.SPEC[n][5]: MMASK.add(n)
    A_, B_ = [], []
    for n, d in zip(names, L):
        a = np.clip(d['a'] * 0.5, 0, 1); r = np.clip(d['r'] + 0.5, 0, 1); h = np.clip(d['h'], 0, 1)
        m = d.get('m'); m = full(0) if m is None else np.clip(m, 0, 1)
        A_.append(np.dstack([a, r, h])); B_.append(np.dstack([np.clip(d['n'], -1, 1) * 0.5 + 0.5, m]))
    cols = 4
    def sheet(T): return np.vstack([np.hstack(T[j * cols:(j + 1) * cols]) for j in range(len(T) // cols)])
    print(save_img(sheet(A_), f'{OUT}/surf_a.webp', 78), save_img(sheet(B_), f'{OUT}/surf_b.webp', 72), save_img(sheet(C_), f'{OUT}/surf_c.webp', 86))
    # preview
    pv = []
    for d in L[:NPROC]:
        n = d['n']; l = np.clip(0.6 - n[..., 0] * 0.8 + n[..., 1] * 0.8, 0, 1.5); pv.append(cv2.resize((d['a'] * l * 0.6).astype(np.float32), (192, 192), interpolation=cv2.INTER_AREA))
    save_img(np.vstack([np.hstack(pv[j * 8:(j + 1) * 8]) for j in range(4)]), f'{WORK}/surf.png')
    # macro grime: r broad, g streaks, b chips, shared by all layers
    # macro variation taken from photographed wear
    c1, _, r1, _ = scan('acg:Metal032'); c2, _, r2, _ = scan('acg:PaintedMetal009')
    g = np.dstack([nrm01(noise(4, 100, 6) * 0.5 + nrm01(blur(r1, 3)) * 0.5), nrm01(noise((24, 3), 101, 4) * 0.6 + nrm01(r2) * 0.4),
                   np.clip(noise(24, 102, 4) * 0.5 + nrm01(c2) * 0.35 + scratches(103, 120, (8, 60)) * 0.6, 0, 1)])
    print(save_img(g, f'{OUT}/grime.webp', 80))
    # manifest for the runtime
    js = '// Written by tests/blindsight/ship/surf.py: per layer [relief depth in tiles, metal mask]. Layers from PHOTO on carry colour.\nexport const LAYERS = ' + json.dumps(
        [[round(DEPTH.get(n, 0) / s, 4), 1 if n in MMASK else 0] for n, s in LAYERS]) + f';\nexport const PHOTO = {NPROC};\n'
    open(os.path.join(REPO, 'games/blindsight/js/gfx/ship/layers.js'), 'w').write(js)


if __name__ == '__main__': main()
