"""Tiling surface layers shared by every craft, and the grime sheet.
  python surfaces.py
Each layer is stored twice, stacked top to bottom:
  surf_a.webp  r albedo multiplier (0.5 = 1x), g roughness offset (0.5 = 0), b wear/exposed metal
  surf_n.webp  rg normal (GL), b height
grime.webp     r broad mottling, g chips, b streaks, (a unused)
"""
import env, os, math, random, sys
import numpy as np, cv2
from PIL import Image
from scipy import ndimage
from gentex import blur, cavity, sstep, h2n
from noise import spectral, worley, norm01, warp

S = 1024
# name: (tile in metres at scale 1, relief depth as a share of the tile)
LAYERS = [('paint', 1.0, 0.0), ('hull', 4.0, 0.006), ('works', 2.5, 0.012), ('metal', 1.0, 0.0), ('ribs', 1.0, 0.012),
          ('foil', 1.5, 0.0), ('tread', 1.0, 0.01), ('rock', 4.0, 0.03), ('chitin', 4.0, 0.015), ('tiles', 2.0, 0.006)]
INDEX = {n: i for i, (n, _, _) in enumerate(LAYERS)}


def N(beta=2.5, seed=0, lo=1, hi=None, aniso=(1, 1)): return spectral(S, beta, seed, lo, hi, aniso).astype(np.float32)
def grid(): y, x = np.mgrid[0:S, 0:S].astype(np.float32) / S; return x, y


class Canvas:
    """Height, tone, roughness and exposure fields drawn with wrapping rectangles."""
    def __init__(s, h=0.5):
        s.h = np.full((S, S), h, np.float32); s.v = np.ones((S, S), np.float32); s.r = np.zeros((S, S), np.float32); s.m = np.zeros((S, S), np.float32)
    def sl(s, x, y, w, h):
        return np.ix_((np.arange(int(y), int(y + h)) % S), (np.arange(int(x), int(x + w)) % S))
    def rect(s, x, y, w, h, H=None, V=None, R=None, M=None):
        if w < 1 or h < 1: return
        q = s.sl(x, y, w, h)
        for a, val in ((s.h, H), (s.v, V), (s.r, R), (s.m, M)):
            if val is not None: a[q] = val
    def frame(s, x, y, w, h, t, **k):
        s.rect(x, y, w, t, **k); s.rect(x, y + h - t, w, t, **k); s.rect(x, y, t, h, **k); s.rect(x + w - t, y, t, h, **k)
    def dot(s, x, y, r, H=None, V=None, R=None, M=None):
        x, y = int(x) % S, int(y) % S
        for ox in (-S, 0, S):
            for oy in (-S, 0, S):
                if -r < x + ox < S + r and -r < y + oy < S + r:
                    for a, val in ((s.h, H), (s.v, V), (s.r, R), (s.m, M)):
                        if val is not None: cv2.circle(a, (x + ox, y + oy), int(r), float(val), -1, cv2.LINE_AA)


def split(R, x, y, w, h, depth, mn, out, keep=0.2, q=16):
    if depth <= 0 or (w < mn * 2 and h < mn * 2) or (depth < 3 and R.random() < keep): out.append((x, y, w, h)); return
    horiz = (w > h) if R.random() < 0.8 else (w < h)
    if w < mn * 2: horiz = False
    if h < mn * 2: horiz = True
    L = w if horiz else h; k = max(mn, min(L - mn, int(L * R.uniform(0.3, 0.7)) // q * q))
    if horiz: split(R, x, y, k, h, depth - 1, mn, out, keep, q); split(R, x + k, y, w - k, h, depth - 1, mn, out, keep, q)
    else: split(R, x, y, w, k, depth - 1, mn, out, keep, q); split(R, x, y + k, w, h - k, depth - 1, mn, out, keep, q)


def finish(c, seed, soft=1.3, ao=2.2, grime=0.25, wear=0.6, streak=0.0):
    H = blur(c.h, soft)
    occ = cavity(H, 7, ao) * cavity(H, 2, ao * 0.8)
    n1, n2, n3 = N(2.6, seed, 3), N(1.8, seed + 1, 24), N(2.2, seed + 2, 6, aniso=(0.25, 3))
    edge = np.clip((H - blur(H, 4)) * 7, 0, 1)
    w = sstep(0.35, 0.8, edge * np.clip(0.5 + n2 * 0.6 + n1 * 0.3, 0, 2)) * wear
    dirt = np.clip((1 - occ) * 0.8 + sstep(0.4, 1.8, n1) * grime + sstep(0.5, 2.2, n3) * streak, 0, 1)
    v = c.v * (1 + 0.035 * n2 + 0.04 * n1) * (0.35 + 0.65 * occ) * (1 - 0.3 * dirt)
    r = c.r + 0.04 * n2 + 0.18 * dirt - 0.12 * w
    return dict(h=H, v=v, r=r, m=np.maximum(c.m, w))


def paint():
    """Painted composite: orange peel, faint scratches, handling marks."""
    a, b, c = N(1.2, 11, 60), N(2.8, 12, 2), N(2.0, 13, 10)
    R = random.Random(4); sc = np.zeros((S, S), np.float32)
    for _ in range(90):
        x, y, L, t = R.uniform(0, S), R.uniform(0, S), R.uniform(10, 90), R.gauss(0.4, 0.5)
        for ox in (-S, 0, S):
            for oy in (-S, 0, S): cv2.line(sc, (int(x + ox), int(y + oy)), (int(x + ox + L * math.cos(t)), int(y + oy + L * math.sin(t))), R.uniform(0.3, 1), 1, cv2.LINE_AA)
    return dict(h=0.5 + a * 0.012 + c * 0.01 - sc * 0.05, v=1 + 0.03 * b + 0.02 * c + sc * 0.08, r=0.05 * b + 0.03 * c - sc * 0.1, m=sc * 0.35, bump=14)


def hull():
    """Large spacecraft plating: calm fields, a few hatches, fastener rows, fine sub-seams."""
    R = random.Random(21); c = Canvas(0.2); c.v[:] = 0.45; rects = []; split(R, 0, 0, S, S, 5, 128, rects, 0.3, 32)
    for x, y, w, h in rects:
        g = 2; lv = R.uniform(0.62, 0.78); tone = R.choice([1, 1, 1, 0.95, 1.04, 0.9, 0.97]); ro = R.uniform(-0.07, 0.07)
        c.rect(x + g, y + g, w - 2 * g, h - 2 * g, lv, tone, ro)
        t = R.random(); i = 22; x0, y0, iw, ih = x + i, y + i, w - 2 * i, h - 2 * i
        if iw > 60 and ih > 60:
            if t < 0.18:  # access hatch with latch
                hw, hh = int(iw * R.uniform(0.4, 0.8)), int(ih * R.uniform(0.4, 0.8)); hx, hy = x0 + R.randint(0, iw - hw), y0 + R.randint(0, ih - hh)
                c.frame(hx, hy, hw, hh, 2, H=0.35, V=0.6); c.rect(hx + 2, hy + 2, hw - 4, hh - 4, lv - 0.04, tone * 0.97)
                c.rect(hx + hw // 2 - 10, hy + hh - 16, 20, 6, 0.3, 0.4)
                for px, py in ((hx + 8, hy + 8), (hx + hw - 8, hy + 8), (hx + 8, hy + hh - 8), (hx + hw - 8, hy + hh - 8)): c.dot(px, py, 2, lv + 0.05, 0.8, M=0.8)
            elif t < 0.28:  # small vent
                vw, vh = min(iw, R.randint(50, 110)), min(ih, R.randint(30, 60)); vx, vy = x0 + R.randint(0, iw - vw), y0 + R.randint(0, ih - vh)
                c.rect(vx, vy, vw, vh, 0.25, 0.35, 0.2)
                for yy in range(vy + 3, vy + vh - 4, 7): c.rect(vx + 3, yy, vw - 6, 4, lv - 0.1, tone * 0.8)
            elif t < 0.42:  # pressed stiffeners
                n = R.randint(2, 5)
                for k in range(n):
                    if iw > ih: c.frame(x0 + 6, y0 + 6 + k * (ih - 12) // n, iw - 12, (ih - 12) // n - 8, 3, H=lv - 0.08)
                    else: c.frame(x0 + 6 + k * (iw - 12) // n, y0 + 6, (iw - 12) // n - 8, ih - 12, 3, H=lv - 0.08)
            elif t < 0.55:  # fine sub-plating
                sub = []; split(R, x + g, y + g, w - 2 * g, h - 2 * g, 3, 48, sub, 0.2, 8)
                for a, b, cw, ch in sub: c.rect(a + 1, b + 1, cw - 2, ch - 2, lv + R.uniform(-0.03, 0.03), tone * R.uniform(0.94, 1.04), ro + R.uniform(-0.04, 0.04)); c.frame(a, b, cw, ch, 1, H=lv - 0.15, V=0.75)
            elif t < 0.63:  # stencil block
                for k in range(R.randint(2, 4)): c.rect(x0 + 8, y0 + 10 + k * 9, R.randint(14, 50), 4, V=tone * 0.55)
        if R.random() < 0.6:
            step = R.choice([24, 32, 40])
            for px in range(x + 10, x + w - 8, step):
                for py in (y + 9, y + h - 10): c.dot(px, py, 2, lv + 0.06, tone * 0.85, M=0.5)
            for py in range(y + 10 + step, y + h - 12, step):
                for px in (x + 9, x + w - 10): c.dot(px, py, 2, lv + 0.06, tone * 0.85, M=0.5)
    o = finish(c, 30, grime=0.3, wear=0.5, streak=0.25); o['bump'] = 7; return o


def works():
    """Exposed machinery: pipe runs, boxes, heat sinks, cable trays."""
    R = random.Random(5); c = Canvas(0.1); c.v[:] = 0.4; c.r[:] = 0.15
    rects = []; split(R, 0, 0, S, S, 6, 64, rects, 0.15, 16)
    for x, y, w, h in rects:
        g = 3; x, y, w, h = x + g, y + g, w - 2 * g, h - 2 * g; k = R.random(); lv = R.uniform(0.4, 0.85); tone = R.uniform(0.7, 1.15); mt = R.choice([0, 0, 0.7, 1])
        along = w > h
        if k < 0.3:  # pipe run
            span = h if along else w; p = 0
            while p < span - 8:
                d = min(span - p, R.choice([8, 10, 12, 16, 22])); prof = np.sqrt(np.clip(1 - (np.linspace(-1, 1, d)) ** 2, 0, 1)) * 0.25 + lv * 0.6
                tn = R.uniform(0.6, 1.2); mm = R.choice([0.2, 0.8, 1.0])
                if along: c.rect(x, y + p, w, d, prof[:, None], tn, -0.1, mm)
                else: c.rect(x + p, y, d, h, prof[None, :], tn, -0.1, mm)
                p += d + 2
            for q in range(20, (w if along else h) - 10, 70):
                if along: c.rect(x + q, y, 8, h, lv * 0.6 + 0.3, 0.8, 0, 0.5)
                else: c.rect(x, y + q, w, 8, lv * 0.6 + 0.3, 0.8, 0, 0.5)
        elif k < 0.5:  # heat sink
            c.rect(x, y, w, h, 0.25, 0.4)
            for q in range(0, (h if along else w) - 3, 6):
                if along: c.rect(x, y + q, w, 3, lv, tone, -0.1, 1)
                else: c.rect(x + q, y, 3, h, lv, tone, -0.1, 1)
        elif k < 0.85:  # enclosure
            c.rect(x, y, w, h, lv, tone, R.uniform(-0.1, 0.1), mt * 0.6)
            if w > 40 and h > 40:
                c.frame(x + 7, y + 7, w - 14, h - 14, 2, H=lv - 0.08, V=tone * 0.7)
                for _ in range(R.randint(1, 4)):
                    bw, bh = R.randint(6, max(7, w // 3)), R.randint(6, max(7, h // 3)); c.rect(x + R.randint(10, max(10, w - bw - 10)), y + R.randint(10, max(10, h - bh - 10)), bw, bh, lv + R.uniform(-0.2, 0.12), R.uniform(0.4, 1.2), 0, R.choice([0, 1]))
                for px, py in ((x + 4, y + 4), (x + w - 5, y + 4), (x + 4, y + h - 5), (x + w - 5, y + h - 5)): c.dot(px, py, 2, lv + 0.05, 1.1, M=1)
        else:  # cylinders seen end on
            c.rect(x, y, w, h, 0.2, 0.5); d = min(w, h) // 2 - 2; d = min(d, 40)
            for q in range(d + 2, (w if along else h) - d, 2 * d + 4):
                cx, cy = (x + q, y + h // 2) if along else (x + w // 2, y + q)
                c.dot(cx, cy, d, lv, tone, -0.1, 0.8); c.dot(cx, cy, d * 0.6, lv + 0.08, tone * 0.8); c.dot(cx, cy, d * 0.25, lv - 0.1, 0.4)
    o = finish(c, 40, soft=1.2, ao=2.6, grime=0.4, wear=0.7); o['bump'] = 9; return o


def metal():
    """Brushed and scuffed alloy."""
    b, f, m = N(1.6, 51, 8, aniso=(12, 1)), N(1.2, 52, 80, aniso=(20, 1)), N(2.8, 53, 2)
    sm = sstep(0.3, 1.6, N(2.6, 54, 4))
    return dict(h=0.5 + b * 0.01 + f * 0.008, v=1 + 0.05 * b + 0.03 * f - sm * 0.08, r=0.05 * b + 0.04 * m + sm * 0.14, m=np.zeros((S, S)), bump=10)


def ribs():
    """Radiator fins running along v, crossed by manifolds."""
    x, y = grid(); f = (x * 32) % 1; fin = sstep(0.15, 0.3, f) * sstep(0.85, 0.7, f)
    man = sstep(0.035, 0.025, np.abs((y * 2) % 1 - 0.5))
    c = Canvas(); c.h = np.maximum(0.2 + 0.5 * fin, man * 0.85).astype(np.float32); c.v = (0.55 + 0.5 * fin + man * 0.1).astype(np.float32)
    o = finish(c, 60, soft=1.5, grime=0.3, wear=0.4); o['bump'] = 10; return o


def foil():
    """Crinkled multilayer insulation in quilted blankets."""
    x, y = grid(); h = np.zeros((S, S), np.float32)
    for i, cells in enumerate((6, 14, 30)):
        d1, d2, idm = worley(S, cells, 70 + i); R = np.random.default_rng(i)
        gx, gy = R.normal(size=(2, cells * cells)); h += ((d2 - d1) * 0.5 + 0.15 * gx[idm]) * (0.5 ** i)
    h = warp(h, N(3, 75, 2) * 25, N(3, 76, 2) * 25)
    cr = 1 - np.abs(N(2.4, 77, 6)); h = norm01(h + cr * 0.4)
    q = np.minimum(np.abs((x * 2) % 1 - 0.5), 1); e = np.minimum(0.5 - np.abs((x * 2) % 1 - 0.5), 0.5 - np.abs((y * 2) % 1 - 0.5))
    tape = sstep(0.012, 0.008, e); puff = sstep(0, 0.12, e)
    H = blur((h * 0.6 * (0.4 + 0.6 * puff) + puff * 0.3).astype(np.float32), 1.2); H = H * (1 - tape) + tape * 0.35
    return dict(h=H, v=(0.8 + 0.3 * h) * (1 - tape * 0.25), r=(h - 0.5) * 0.15 + tape * 0.2, m=np.zeros((S, S)), bump=16)


def tread():
    """Open grating of a walkway."""
    x, y = grid(); a = np.abs((x * 20) % 1 - 0.5); b = np.abs((y * 40) % 1 - 0.5)
    bar = np.maximum(sstep(0.36, 0.42, a), sstep(0.3, 0.4, b) * 0.8)
    e = np.minimum(0.5 - np.abs((x * 1) % 1 - 0.5), 0.5 - np.abs((y * 2) % 1 - 0.5)); rim = sstep(0.03, 0.025, e)
    c = Canvas(); c.h = np.maximum(bar * 0.8, rim).astype(np.float32); c.v = (0.12 + 0.95 * np.maximum(bar, rim)).astype(np.float32)
    o = finish(c, 80, soft=1.2, grime=0.4, wear=0.9); o['bump'] = 10; return o


def rock():
    """Regolith over fractured rock, from a CC0 scan."""
    fetch = env.art("fetch")
    fetch.TEX['craft_rock'] = 'rock_boulder_cracked'
    f = fetch.tex('craft_rock')
    ld = lambda p, m='L': np.asarray(Image.open(p).convert(m).resize((S, S), Image.LANCZOS), np.float32) / 255
    a = ld(f['a']); h = cv2.resize(cv2.imread(f['h'], cv2.IMREAD_UNCHANGED).astype(np.float32), (S, S), interpolation=cv2.INTER_AREA); h = norm01(h if h.ndim == 2 else h[..., 0])
    n = ld(f['n'], 'RGB')
    v = np.clip(a / a.mean(), 0.3, 1.9)
    return dict(h=norm01(h), v=v, r=(0.5 - h) * 0.2, m=np.zeros((S, S)), n=n)


def chitin():
    """Grown alien plating: long overlapping laminae with fine striation."""
    x, y = grid(); w1, w2, w3 = N(3, 91, 2), N(2.4, 92, 6, aniso=(4, 1)), N(1.8, 93, 20, aniso=(10, 1))
    yy = y + w1 * 0.03 + w2 * 0.006
    lam = (yy * 9) % 1; idx = np.floor(yy * 9) % 9
    tone = np.random.default_rng(3).uniform(0.75, 1.2, 9)[idx.astype(int)]
    seg = (x * 3 + idx * 0.37 + w1 * 0.05) % 1
    cut = sstep(0.0, 0.02, seg) * sstep(1, 0.98, seg)
    h = (lam ** 0.7) * 0.6 * (0.5 + 0.5 * cut) + w3 * 0.04 + w2 * 0.08
    h = blur(norm01(h).astype(np.float32), 1.0); occ = cavity(h, 8, 2.5)
    return dict(h=h, v=tone * (0.4 + 0.6 * occ) * (1 + 0.12 * w3) * (0.7 + 0.5 * lam), r=(0.5 - lam) * 0.25 + w2 * 0.06, m=np.zeros((S, S)), bump=14)


def tiles():
    """Ceramic heat-shield tiles in a staggered bond."""
    x, y = grid(); n = 12; row = np.floor(y * n); xx = x * n + (row % 2) * 0.5; col = np.floor(xx) % n
    u, v = xx % 1, (y * n) % 1; e = np.minimum(np.minimum(u, 1 - u), np.minimum(v, 1 - v))
    R = np.random.default_rng(8); T = R.uniform(0.8, 1.15, (n, n))[row.astype(int), col.astype(int)]; Q = R.uniform(-0.08, 0.08, (n, n))[row.astype(int), col.astype(int)]
    c = Canvas(); c.h = (0.2 + 0.6 * sstep(0.02, 0.08, e) + Q * 0.5).astype(np.float32); c.v = (T * (0.4 + 0.6 * sstep(0.01, 0.05, e))).astype(np.float32); c.r = Q.astype(np.float32)
    o = finish(c, 100, grime=0.3, wear=0.2, streak=0.3); o['bump'] = 6; return o


def grime():
    a = norm01(N(2.6, 201, 2)); b = norm01(N(2.0, 202, 12) * 0.7 + N(2.6, 203, 4) * 0.6)
    c = norm01(N(2.2, 204, 4, aniso=(0.3, 5)) + N(2.4, 205, 3) * 0.5)
    return np.dstack([a, b, c])


def save(a, name, q=85):
    im = Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)); p = os.path.join(env.OUT, name)
    im.save(p, quality=q, method=6); print(name, os.path.getsize(p) // 1000, 'kB')


def build(size=768):
    A, B = [], []
    for name, _, _ in LAYERS:
        o = globals()[name](); h = np.asarray(o['h'], np.float32)
        n = o.get('n')
        if n is None: n = h2n(h, o.get('bump', 8))
        hh = norm01(h, 0.2, 99.8) if np.ptp(h) > 0.2 else np.clip(h, 0, 1)
        A.append(np.dstack([np.clip(o['v'] * 0.5, 0, 1), np.clip(o['r'] + 0.5, 0, 1), np.clip(o['m'], 0, 1)]))
        B.append(np.dstack([n[..., 0], n[..., 1], hh]))
        print(name, flush=True)
    rs = lambda a: cv2.resize(a.astype(np.float32), (size, size), interpolation=cv2.INTER_AREA)
    A, B = [rs(a) for a in A], [rs(b) for b in B]
    save(np.vstack(A), 'surf_a.webp', 72); save(np.vstack(B), 'surf_n.webp', 78)
    save(cv2.resize(grime().astype(np.float32), (512, 512), interpolation=cv2.INTER_AREA), 'grime.webp', 80)
    prev = np.vstack([np.hstack([np.dstack([a[..., 0]] * 3), b]) for a, b in zip(A, B)])
    Image.fromarray((np.clip(prev, 0, 1) * 255).astype(np.uint8)).resize((768, 384 * len(A))).save(env.WORK + '/surf.jpg')


if __name__ == '__main__': build()
