"""Spray-painted graffiti: handstyles, throw-ups and pieces built from stroke skeletons."""
import math, random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage
from texlib import fbm, sstep, hexc, mix, img, arr

# Single-stroke capitals in a unit box, y down.
G = {
    'A': [[(0, 1), (.5, 0), (1, 1)], [(.2, .65), (.8, .65)]],
    'B': [[(0, 0), (0, 1)], [(0, 0), (.7, 0), (.95, .22), (.7, .47), (0, .47)], [(.7, .47), (1, .72), (.75, 1), (0, 1)]],
    'C': [[(1, .15), (.6, 0), (.2, .1), (0, .5), (.2, .9), (.6, 1), (1, .85)]],
    'D': [[(0, 0), (0, 1)], [(0, 0), (.55, 0), (1, .3), (1, .7), (.55, 1), (0, 1)]],
    'E': [[(.9, 0), (0, 0), (0, 1), (.9, 1)], [(0, .5), (.7, .5)]],
    'F': [[(.9, 0), (0, 0), (0, 1)], [(0, .5), (.7, .5)]],
    'G': [[(1, .15), (.6, 0), (.2, .1), (0, .5), (.2, .9), (.65, 1), (1, .8), (1, .55), (.55, .55)]],
    'H': [[(0, 0), (0, 1)], [(1, 0), (1, 1)], [(0, .5), (1, .5)]],
    'I': [[(.5, 0), (.5, 1)], [(.25, 0), (.75, 0)], [(.25, 1), (.75, 1)]],
    'J': [[(.8, 0), (.8, .75), (.55, 1), (.2, .95), (0, .7)]],
    'K': [[(0, 0), (0, 1)], [(1, 0), (.05, .55)], [(.35, .4), (1, 1)]],
    'L': [[(0, 0), (0, 1), (.9, 1)]],
    'M': [[(0, 1), (.05, 0), (.5, .65), (.95, 0), (1, 1)]],
    'N': [[(0, 1), (0, 0), (1, 1), (1, 0)]],
    'O': [[(.5, 0), (.1, .15), (0, .5), (.1, .85), (.5, 1), (.9, .85), (1, .5), (.9, .15), (.5, 0)]],
    'P': [[(0, 1), (0, 0), (.7, 0), (1, .25), (.7, .52), (0, .52)]],
    'R': [[(0, 1), (0, 0), (.7, 0), (1, .25), (.7, .5), (0, .5)], [(.45, .5), (1, 1)]],
    'S': [[(.95, .12), (.55, 0), (.15, .08), (.05, .3), (.5, .5), (.95, .7), (.85, .93), (.45, 1), (0, .88)]],
    'T': [[(0, 0), (1, 0)], [(.5, 0), (.5, 1)]],
    'U': [[(0, 0), (0, .75), (.25, 1), (.75, 1), (1, .75), (1, 0)]],
    'V': [[(0, 0), (.5, 1), (1, 0)]],
    'W': [[(0, 0), (.25, 1), (.5, .35), (.75, 1), (1, 0)]],
    'X': [[(0, 0), (1, 1)], [(1, 0), (0, 1)]],
    'Y': [[(0, 0), (.5, .5), (1, 0)], [(.5, .5), (.5, 1)]],
    'Z': [[(0, 0), (1, 0), (0, 1), (1, 1)]],
}
ROUND = set('BCDGJOPRSU')


def curve(P, n=8, closed=False):
    P = np.asarray(P, float)
    if len(P) < 3: return np.linspace(P[0], P[-1], n * 2)
    Q = np.vstack([P[-1], P, P[0], P[1]]) if closed else np.vstack([P[0] * 2 - P[1], P, P[-1] * 2 - P[-2]])
    out = []
    for i in range(len(Q) - 3):
        a, b, c, d = Q[i:i + 4]
        for t in np.linspace(0, 1, n, endpoint=False):
            out.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    out.append(Q[-2]); return np.array(out)


def dense(P, step=3.0):
    P = np.asarray(P, float); out = [P[0]]
    for a, b in zip(P, P[1:]):
        n = max(1, int(np.linalg.norm(b - a) / step)); out += [a + (b - a) * (i / n) for i in range(1, n + 1)]
    return np.array(out)


def mask(w, h):
    im = Image.new('L', (w, h), 0); return im, ImageDraw.Draw(im)


def M(im): return np.asarray(im, np.float32) / 255


def stroke(d, P, w0, w1=None, swell=0.0, step=None):
    """Stamp a round nib along a path, tapering from w0 to w1."""
    w1 = w0 if w1 is None else w1; P = dense(P, step or max(1.0, min(w0, w1) * .25)); n = len(P)
    for i, (x, y) in enumerate(P):
        t = i / max(1, n - 1); r = (w0 + (w1 - w0) * t) * (1 + swell * math.sin(t * math.pi)) / 2
        d.ellipse([x - r, y - r, x + r, y + r], fill=255)


def grow(m, r):
    """Dilate (r > 0) or erode a mask with rounded corners."""
    if r >= 0: return sstep(r + .8, r - .8, ndimage.distance_transform_edt(m < .5))
    return sstep(-r - .8, -r + .8, ndimage.distance_transform_edt(m >= .5))


def shift(m, dx, dy): return ndimage.shift(m, (dy, dx), order=1, mode='constant')


def soft(m, s): return ndimage.gaussian_filter(m, s)


class Wall:
    def __init__(self, w, h, seed):
        self.w, self.h = w, h; self.c = np.zeros((h, w, 3), np.float32); self.a = np.zeros((h, w), np.float32); self.seed = seed
        self.grain = np.random.default_rng(seed).random((h, w)).astype(np.float32)

    def paint(self, m, col, k=1.0, spray=1.0):
        """Lay colour through a mask with a soft, speckled aerosol edge."""
        s = max(.6, self.h / 400) * spray
        e = soft(m, s); halo = soft(m, s * 5)
        a = np.clip(e + halo * .35 * (self.grain > .55) * spray * .8 + halo * .12 * spray, 0, 1) * k
        col = hexc(col) if isinstance(col, str) else np.asarray(col, np.float32)
        na = a + self.a * (1 - a)
        self.c = (col * a[..., None] + self.c * (self.a * (1 - a))[..., None]) / np.maximum(na, 1e-4)[..., None]; self.a = na

    def done(self, worn=.35, sat=.8, k=.9, alpha=.95):
        h, w = self.h, self.w
        n = fbm(h, 5, 5, self.seed, m=w); f = fbm(h, 48, 3, self.seed + 1, m=w); st = fbm(h, (2, 24), 3, self.seed + 2, m=w)
        c = self.c; l = c.mean(-1, keepdims=True); c = (l + (c - l) * sat) * k
        c = c * (1 - worn * .5 * (sstep(.45, .9, st) + sstep(.5, 1, n) * .6))[..., None] * (.93 + .1 * f)[..., None]
        a = self.a * alpha * (1 - worn * (sstep(.55, .95, n) * .7 + sstep(.62, .8, f) * .8)) * (.9 + .1 * f)
        y, x = np.mgrid[0:h, 0:w]; edge = np.minimum.reduce([x, y, w - 1 - x, h - 1 - y]) / (h * .03)
        # bleed colour outward so filtering leaves no dark fringe
        idx = ndimage.distance_transform_edt(self.a < .05, return_distances=False, return_indices=True)
        c = c[idx[0], idx[1]]
        return img(np.dstack([np.clip(c, 0, 1), np.clip(a * np.clip(edge, 0, 1), 0, 1)]))


def drips(m, R, n, L, wd):
    """Runs of paint hanging from the lower edges of a mask."""
    h, w = m.shape; im, d = mask(w, h)
    ys, xs = np.nonzero((m[:-2] > .5) & (m[2:] < .5))
    if not len(ys): return M(im)
    for _ in range(n):
        i = R.randrange(len(ys)); x, y = xs[i], ys[i]; l = L * R.uniform(.25, 1); r = wd * R.uniform(.6, 1.3)
        stroke(d, [(x, y - r), (x + R.uniform(-1, 1), y + l)], r * 1.3, r * .7); d.ellipse([x - r * .6, y + l - r * .6, x + r * .6, y + l + r * .8], fill=255)
    return M(im)


def letters(word, R, box, slant=.15, jit=.06, bounce=.06, overlap=.0, first=1.15, last=1.1, tilt=.12):
    """Place glyph skeletons in a box. Returns [(char, [paths], (cx, cy, cw, ch))]."""
    x0, y0, x1, y1 = box; H = y1 - y0
    ws = [(.55 if c == 'I' else 1.15 if c in 'MW' else 1.0) * (first if i == 0 else last if i == len(word) - 1 else 1) for i, c in enumerate(word)]
    u = (x1 - x0) / (sum(ws) - overlap * (len(word) - 1)); x = x0; out = []
    for i, c in enumerate(word):
        cw = ws[i] * u; ch = H * (1.08 if i == 0 else R.uniform(.88, 1.04)); cy = (y0 + y1) / 2 + R.uniform(-bounce, bounce) * H; cx = x + cw / 2
        a = R.uniform(-tilt, tilt); ca, sa = math.cos(a), math.sin(a); paths = []
        J = {}
        for s in G[c]:
            P = []
            for px, py in s:
                j = J.setdefault((px, py), (R.uniform(-jit, jit), R.uniform(-jit, jit)))
                lx, ly = (px + j[0] - .5) * cw, (py + j[1] - .5) * ch; lx -= ly * slant
                P.append((cx + lx * ca - ly * sa, cy + lx * sa + ly * ca))
            paths.append(np.array(P))
        out.append((c, paths, (cx, cy, cw, ch))); x += cw - overlap * u
    return out


def overshoot(P, e0, e1):
    P = np.array(P, float)
    for i, j, e in ((0, 1, e0), (-1, -2, e1)):
        d = P[i] - P[j]; d /= np.linalg.norm(d) + 1e-9; P[i] = P[i] + d * e
    return P


# ------------------------------------------------------------------ handstyle
def handstyle(W, word, box, R, col, wd=None, k=1.0, drip=3, flourish=True):
    x0, y0, x1, y1 = box; H = y1 - y0; wd = wd or H * .09
    im, d = mask(W.w, W.h)
    L = letters(word, R, box, slant=R.uniform(.2, .45), jit=.09, bounce=.08, overlap=.12, first=1.3, last=1.2, tilt=.1)
    prev = None
    for c, paths, (cx, cy, cw, ch) in L:
        for s in paths:
            P = overshoot(s, ch * R.uniform(0, .12), ch * R.uniform(.05, .25))
            if c in ROUND: P = curve(P, 6)
            else: P = dense(P, 4)
            if prev is not None and R.random() < .3: stroke(d, curve([prev, (prev + P[0]) / 2 + (0, ch * .12), P[0]], 6), wd * .6, wd * .8)
            stroke(d, P, wd * 1.25, wd * .55, .3); prev = P[-1]
    if flourish:
        a = np.array([x0 - H * .05, y1 + H * .12]); b = np.array([x1 + H * .15, y1 - H * .02])
        stroke(d, curve([prev, b + (H * .05, H * .1), (a + b) / 2 + (0, H * .06), a], 10), wd * 1.1, wd * .35, .3)
        if R.random() < .5:  # arrow head
            t = L[-1][2]; p = np.array([t[0] + t[2] * .5, y0 + H * .1]); q = p + (H * .3, -H * .18)
            stroke(d, [p, q], wd, wd * .8); stroke(d, [q + (-H * .16, -H * .04), q, q + (-H * .06, H * .14)], wd * .9, wd * .7)
        else:  # crown
            t = L[0][2]; p = np.array([t[0] - t[2] * .2, y0 - H * .12]); s = H * .3
            stroke(d, [p, p + (-s * .1, -s * .6), p + (s * .3, -s * .25), p + (s * .5, -s * .75), p + (s * .7, -s * .25), p + (s * 1.1, -s * .6), p + (s, 0), p], wd * .7)
    m = M(im); m = np.maximum(m, drips(m, R, drip, H * .45, wd * .45))
    W.paint(m, col, k, 1.2)


def tag(seed, word, w=384, h=192, col='#151515'):
    R = random.Random(seed); S = 2; W = Wall(w * S, h * S, seed)
    handstyle(W, word, (w * S * .12, h * S * .3, w * S * .8, h * S * .72), R, col)
    return W.done(.3, .8, 1, .92).resize((w, h), Image.LANCZOS)


# ------------------------------------------------------------------ letter bodies
def body(W, c, paths, g, R, wd, style):
    im, d = mask(W.w, W.h); cx, cy, cw, ch = g
    for s in paths:
        if style == 'bubble':
            P = curve(s, 8) if c in ROUND else s
            stroke(d, P, wd * 1.05, wd * 1.05, .12, wd * .1)
        else:
            P = overshoot(s, wd * .35, wd * .35)
            if c in ROUND: P = curve(P, 5)
            # chisel nib: a slanted bar dragged along the path
            nib = np.array([wd * .42, -wd * .5]); Q = dense(P, wd * .3)
            for a, b in zip(Q, Q[1:]):
                t = b - a; n = np.array([-t[1], t[0]]) / (np.linalg.norm(t) + 1e-9) * wd * .42
                d.polygon([tuple(a + n), tuple(b + n), tuple(b - n), tuple(a - n)], fill=255)
                d.polygon([tuple(a + nib), tuple(b + nib), tuple(b - nib), tuple(a - nib)], fill=255)
                r = wd * .42; d.ellipse([b[0] - r, b[1] - r, b[0] + r, b[1] + r], fill=255)
            if style == 'wild':
                for p, q in ((P[0], P[1]), (P[-1], P[-2])):
                    if R.random() < .55:
                        t = p - q; t /= np.linalg.norm(t) + 1e-9; ang = R.uniform(-.9, .9); ca, sa = math.cos(ang), math.sin(ang)
                        t2 = np.array([t[0] * ca - t[1] * sa, t[0] * sa + t[1] * ca]); n = np.array([-t2[1], t2[0]])
                        e = p + t2 * ch * R.uniform(.1, .2); e = np.clip(e, (W.h * .16, W.h * .16), (W.w - W.h * .16, W.h * .84)); tip = e + t2 * wd * 1.2
                        stroke(d, [p, e], wd * .6, wd * .45)
                        d.polygon([tuple(tip), tuple(e + n * wd * .95 - t2 * wd * .3), tuple(e + t2 * wd * .1), tuple(e - n * wd * .95 - t2 * wd * .3)], fill=255)
    m = M(im)
    if style == 'bubble': m = sstep(.4, .6, soft(grow(m, wd * .1), wd * .12))
    else: m = sstep(.4, .6, soft(m, wd * .06))
    return m


def extrude(m, dx, dy, n=14):
    out = m.copy()
    for i in range(1, n + 1): out = np.maximum(out, shift(m, dx * i / n, dy * i / n))
    return out


def star(d, x, y, r):
    d.polygon([(x + math.cos(a) * (r if i % 2 == 0 else r * .18), y + math.sin(a) * (r if i % 2 == 0 else r * .18)) for i, a in enumerate(np.arange(8) * math.pi / 4)], fill=255)


def cloud(W, R, box, col, col2):
    x0, y0, x1, y1 = box; im, d = mask(W.w, W.h); H = y1 - y0
    for _ in range(26):
        x, y = R.uniform(x0, x1), R.uniform(y0 + H * .1, y1 - H * .1); r = H * R.uniform(.18, .34)
        d.ellipse([x - r * 1.3, y - r, x + r * 1.3, y + r], fill=255)
    for _ in range(40):
        a = R.uniform(0, 6.28); x = (x0 + x1) / 2 + math.cos(a) * (x1 - x0) * R.uniform(.5, .62); y = (y0 + y1) / 2 + math.sin(a) * H * R.uniform(.6, .85); r = H * R.uniform(.01, .04)
        d.ellipse([x - r, y - r, x + r, y + r], fill=255)
    m = M(im); n = fbm(W.h, 6, 4, R.randrange(999), m=W.w)
    W.paint(m, mix(hexc(col) * np.ones((W.h, W.w, 3), np.float32), hexc(col2), sstep(.35, .7, n)), .92, 2.5)


def piece(seed, word, w=512, h=256, pal=('#d8a030', '#b83a28', '#2a4a7a', '#e8e0c8', '#3a6a5a', '#1e3a3a'), style='wild', bg=True, worn=.35, sat=.75, k=.88, S=2, extra=None):
    """pal: fill top, fill bottom, extrusion, outline/force field, cloud, cloud 2."""
    R = random.Random(seed); W = Wall(w * S, h * S, seed); H, Wd = W.h, W.w
    c1, c2, c3, c4, c5, c6 = pal; ink = '#141414'
    box = {'wild': (Wd * .17, H * .31, Wd * .83, H * .67), 'block': (Wd * .14, H * .28, Wd * .86, H * .69)}.get(style, (Wd * .15, H * .3, Wd * .85, H * .68))
    lh = box[3] - box[1]
    if bg: cloud(W, R, (box[0] - lh * .1, box[1] - lh * .05, box[2] + lh * .1, box[3] + lh * .05), c5, c6)
    if style == 'bubble': L = letters(word, R, box, slant=R.uniform(-.05, .12), jit=.05, bounce=.07, overlap=-.3, first=1.1, tilt=.12); wd = lh * .3
    else: L = letters(word, R, box, slant=R.uniform(.12, .3), jit=.07, bounce=.08, overlap=.12, first=1.25, last=1.2, tilt=.1); wd = lh * .27
    B = [body(W, c, p, g, R, wd, style) for c, p, g in L]
    U = np.maximum.reduce(B); ol = lh * .045
    ex, ey = lh * R.choice([.1, .13, -.1]), lh * .12
    E = extrude(grow(U, ol), ex, ey)
    if style != 'bubble':
        W.paint(grow(E, ol * 1.6), c4, 1, 1.5)
    W.paint(np.maximum(grow(E, ol * .5), drips(E, R, 5, lh * .4, ol * .7)), ink)
    y, x = np.mgrid[0:H, 0:Wd].astype(np.float32); v = (y - box[1]) / lh
    n = fbm(H, 8, 4, seed + 5, m=Wd)
    W.paint(E, mix(hexc(c3) * np.ones((H, Wd, 3), np.float32), hexc(c3) * .45, np.clip(v * .8 + (n - .5), 0, 1)))
    # fill
    if style == 'bubble':
        fill = mix(hexc(c1) * np.ones((H, Wd, 3), np.float32), hexc(c2), np.clip(v * 1.1 - .1 + (n - .5) * .5, 0, 1))
    else:
        band = sstep(.48, .52, v + .08 * np.sin(x / lh * 5 + seed) + (n - .5) * .2)
        top = mix(hexc(c1) * np.ones((H, Wd, 3), np.float32), np.minimum(hexc(c1) * 1.25 + .1, 1), np.clip(1 - v * 2, 0, 1))
        bot = mix(hexc(c2) * np.ones((H, Wd, 3), np.float32), hexc(c1) * .8, np.clip((v - .6) * 1.8, 0, 1) * .7)
        fill = mix(top, bot, band)
        im, d = mask(Wd, H)
        for _ in range(30):
            px, py, r = R.uniform(box[0], box[2]), R.uniform(box[1], box[3]), lh * R.uniform(.015, .06); d.ellipse([px - r, py - r, px + r, py + r], fill=255)
        fill = mix(fill, np.minimum(fill * 1.3 + .12, 1), soft(M(im), 1.5) * .6)
    order = list(range(len(B)))
    if style == 'wild': R.shuffle(order)
    for i in order:
        b = B[i]; W.paint(grow(b, ol), ink, 1, .6)
        inner = soft(shift(grow(b, -wd * .12), -wd * .12, -wd * .12), wd * .15)
        W.paint(b, fill * (.72 + .28 * inner)[..., None], 1, .5)
        # highlights along the upper left edges
        hl = np.clip(grow(b, -wd * .1) - shift(grow(b, -wd * .1), wd * .13, wd * .13), 0, 1) * sstep(.45, .6, n)
        W.paint(hl, '#f4f0e4', .85, .5)
    im, d = mask(Wd, H)
    ys, xs = np.nonzero(U > .5)
    for _ in range(3 if style != 'bubble' else 0):
        j = R.randrange(len(ys)); star(d, xs[j], ys[j], lh * R.uniform(.1, .18))
    W.paint(M(im), '#f8f4e8', .95, 1)
    if extra: extra(W, R)
    return W.done(worn, sat, k).resize((w, h), Image.LANCZOS)


def buff(W, R, box, col='#8a8478'):
    """A rolled-over patch of council paint."""
    x0, y0, x1, y1 = box; im, d = mask(W.w, W.h); H = y1 - y0; r = H * .16; y = y0 + r
    while y < y1 - r * .5:
        a, b = x0 + R.uniform(0, H * .15), x1 - R.uniform(0, H * .15)
        d.rectangle([a, y - r, b, y + r], fill=255); d.ellipse([a - r * .5, y - r, a + r * .5, y + r], fill=255); d.ellipse([b - r * .5, y - r, b + r * .5, y + r], fill=255); y += r * 1.6
    m = M(im); n = fbm(W.h, (30, 6), 3, R.randrange(999), m=W.w)
    W.paint(m, hexc(col) * (.9 + .15 * n)[..., None], .93, 1.5)
