"""Bakes groomed strands into the shared card atlas assets/folk/strands.webp.
Channels: R coverage, G strand tone, B depth within the clump (1 = on top).
Strands run down each tile, root at the top. TILES gives (x0, y0, x1, y1) in uv."""
import os, sys, math
import numpy as np
from scipy import ndimage
from PIL import Image, ImageDraw
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import OUT, sstep, lerp

N = 1024
# name: (col, row, cols, rows) on an 8 x 4 grid
GRID = dict(dense=(0, 0, 1, 2), dense2=(1, 0, 1, 2), mid=(2, 0, 1, 2), mid2=(3, 0, 1, 2), wisp=(4, 0, 1, 2), wave=(5, 0, 1, 2),
            wave2=(6, 0, 1, 2), blunt=(7, 0, 1, 2),
            tuft=(0, 2, 1, 1), tuft2=(1, 2, 1, 1), tuftw=(2, 2, 1, 1), fine=(3, 2, 1, 1), fly=(4, 2, 1, 1), edge=(5, 2, 1, 1), beard=(6, 2, 1, 1), plume=(7, 2, 1, 1),
            brow=(0, 3, 2, 1), brow2=(2, 3, 2, 1), lash=(4, 3, 2, 1), lash2=(6, 3, 2, 1))
PAD = 4


def tile(name, flip=False):
    c, r, w, h = GRID[name]; cw, ch = N / 8, N / 4
    x0, y0, x1, y1 = (c * cw + PAD) / N, (r * ch + PAD) / N, ((c + w) * cw - PAD) / N, ((r + h) * ch - PAD) / N
    return (x1, y0, x0, y1) if flip else (x0, y0, x1, y1)


class Canvas:
    def __init__(self, w, h, ss=3):
        self.w, self.h, self.ss = w, h, ss
        self.im = [Image.new('L', (w * ss, h * ss), 0) for _ in range(3)]; self.d = [ImageDraw.Draw(i) for i in self.im]

    def strand(self, P, width, tone, depth, taper=0.5, root=0.0, alpha=1.0):
        """P: (n, 2) in 0..1 tile coords. width in output pixels."""
        n = len(P); Q = P * [self.w * self.ss, self.h * self.ss]; t = np.linspace(0, 1, n)
        k = np.minimum(1, (1 - t) / max(taper, 1e-3)) ** 0.7
        if root: k = k * np.minimum(1, t / root + 0.15)
        W = width * self.ss * k
        seg = max(1, n // 24)
        for i in range(0, n - 1, seg):
            j = min(n - 1, i + seg); ww = max(1, int(round(W[i])))
            pts = [tuple(q) for q in Q[i:j + 1]]
            a = alpha * (0.35 + 0.65 * min(1, k[i] * 1.5))
            self.d[0].line(pts, fill=int(255 * a), width=ww)
            self.d[1].line(pts, fill=int(255 * np.clip(tone * (0.85 + 0.3 * t[i]), 0, 1)), width=ww)
            self.d[2].line(pts, fill=int(255 * np.clip(depth, 0.02, 1)), width=ww)

    def out(self):
        A_, T, D = [np.asarray(i, float) / 255 for i in self.im]
        f = lambda X: X.reshape(self.h, self.ss, self.w, self.ss).mean((1, 3))
        a = f(A_); wsum = np.maximum(a, 1e-3)
        # tone and depth were drawn at full strength wherever coverage was drawn
        m = f((A_ > 0) * 1.0); t = f(T) / np.maximum(m, 1e-3); d = f(D) / np.maximum(m, 1e-3)
        return a, np.clip(t, 0, 1), np.clip(d, 0, 1)


def clump(cv, rng, n=300, clumps=4, pull=0.7, spread=0.42, length=(0.75, 1.0), width=1.6, wave=0.0, freq=1.5, frizz=0.01, root=0.08, taper=0.35,
          start=0.0, gather=1.0, tipw=0.0, stray=0.05, lean=0.0, fill=0.0, vary=0.16, rag=0.18):
    """A lock of hair: strands leave a spread of roots and gather into `clumps` sub-locks."""
    S = 60; t = np.linspace(0, 1, S)
    cx = 0.5 + (np.linspace(-1, 1, clumps) * spread * 0.75 if clumps > 1 else np.zeros(1)) + rng.uniform(-0.03, 0.03, clumps)
    cl = rng.uniform(*length, clumps); cph = rng.uniform(0, 6.28, clumps); ctone = rng.uniform(0.3, 0.7, clumps)
    ctip = 0.5 + (cx - 0.5) * gather + rng.uniform(-0.06, 0.06, clumps) + lean
    order = np.sort(rng.random(n))
    if fill:
        # an opaque heart under the strands
        for i in range(80):
            y = i / 80; hw = spread * fill * (0.6 + 0.4 * sstep(0, 0.15, y)) * (1 - sstep(length[0] * 0.6, length[0] * 0.95, y))
            if hw < 0.01: continue
            box = [(0.5 - hw) * cv.w * cv.ss, y * cv.h * cv.ss, (0.5 + hw) * cv.w * cv.ss, (y + 1 / 80) * cv.h * cv.ss + 1]
            cv.d[0].rectangle(box, fill=255); cv.d[1].rectangle(box, fill=115); cv.d[2].rectangle(box, fill=90)
    for dep in order:
        x0 = 0.5 + np.clip(rng.normal(0, spread * 0.55), -spread, spread) if clumps == 1 else rng.uniform(0.5 - spread, 0.5 + spread)
        c = np.argmin(np.abs(cx - x0 + rng.normal(0, 0.03)))
        edge = abs(x0 - 0.5) / spread
        L = cl[c] * rng.uniform(1 - rag, 1.0) * (1 - 0.18 * edge ** 2 * (1 - tipw))
        s0 = start * rng.random() + 0.03 * rng.random() + 0.06 * edge ** 2 * rng.random()
        tt = t * L
        g = pull * sstep(0.0, 0.85, t)
        off = (x0 - cx[c])
        centre = lerp(cx[c], ctip[c], t ** 1.3)
        x = centre + off * (1 - g) + rng.normal(0, 0.004 + tipw * 0.05) * t
        ph = cph[c] + rng.normal(0, 0.25)
        x = x + wave * np.sin(tt * freq * 2 * np.pi + ph) * sstep(0, 0.3, t)
        x = x + frizz * np.sin(t * rng.uniform(5, 12) + rng.uniform(0, 6)) * t
        if rng.random() < stray: x = x + rng.normal(0, 0.12) * t ** 1.5
        y = s0 + tt * (1 - s0)
        cv.strand(np.stack([np.clip(x, 0.02, 0.98), y], 1), width * rng.uniform(0.7, 1.3), ctone[c] + rng.normal(0, vary), 0.15 + 0.85 * dep, taper, root)


def brow(cv, rng, n=1100, thick=0.24, width=1.6, bushy=0.0):
    """Brow hairs along x (inner end at 0), flowing outward and converging on the spine."""
    S = 8; t = np.linspace(0, 1, S)
    def env(u): return thick * (0.55 + 0.45 * math.sin(min(1, max(u, 0) / 0.22) * math.pi / 2)) * (1 - 0.6 * float(sstep(0.5, 1.0, u)))
    # a solid core keeps the shape readable at a distance
    xs = np.linspace(0.06, 0.93, 80)
    for a, b in zip(xs[:-1], xs[1:]):
        e = env(a) * 0.78 * float(sstep(0.05, 0.16, a)) * float(sstep(0.95, 0.82, a))
        box = [a * cv.w * cv.ss, (0.5 - e) * cv.h * cv.ss, b * cv.w * cv.ss + 1, (0.5 + e) * cv.h * cv.ss]
        cv.d[0].rectangle(box, fill=255); cv.d[1].rectangle(box, fill=105); cv.d[2].rectangle(box, fill=120)
    for dep in np.sort(rng.random(n)):
        u = 0.04 + 0.9 * rng.random()
        e = env(u); o = np.clip(rng.normal(0, 0.55), -1.0, 1.0)
        y0 = 0.5 + o * e * 0.95
        ang = float(lerp(0.55, 0.0, sstep(0.0, 0.3, u))) + o * 0.35 * float(sstep(0.05, 0.35, u)) + rng.normal(0, 0.06 + bushy)
        L = rng.uniform(0.06, 0.10) * (1 + bushy)
        dx, dy = math.cos(ang) * L, -math.sin(ang) * L * 0.9
        x = u + dx * (t - 0.4); y = y0 + dy * (t - 0.4)
        lim = np.array([env(q) for q in x]) * (1.12 + bushy * 2)
        y = 0.5 + np.clip(y - 0.5, -lim, lim)
        cv.strand(np.stack([np.clip(x, 0.01, 0.99), np.clip(y, 0.05, 0.95)], 1), width * rng.uniform(0.8, 1.3), rng.uniform(0.3, 0.75), 0.5 + 0.5 * dep, 0.6, 0.2)


def lash(cv, rng, n=130, clumps=26, width=2.0, length=1.0):
    """Lashes rooted along the top edge; x runs from the inner to the outer corner."""
    S = 12; t = np.linspace(0, 1, S); cc = (np.arange(clumps) + rng.uniform(0.1, 0.9, clumps)) / clumps; cl = rng.uniform(0.75, 1.0, clumps)
    for i in range(n):
        u = rng.uniform(0.04, 0.96); j = np.argmin(np.abs(cc - u)); c = cc[j]
        L = length * cl[j] * (0.4 + 0.6 * math.sin(min(1, u / 0.7) * math.pi / 2)) * (1 - 0.4 * max(0, u - 0.82) / 0.18) * rng.uniform(0.8, 1.0)
        fan = (u - 0.35) * 0.10
        x = u + (c - u) * 0.7 * t ** 1.1 + fan * t ** 1.5
        cv.strand(np.stack([np.clip(x, 0.01, 0.99), t * min(L, 0.97)], 1), width * rng.uniform(0.8, 1.3), rng.uniform(0.3, 0.7), rng.uniform(0.5, 1), 0.85)
    xs = np.linspace(0.02, 0.98, 40)
    for a, b in zip(xs[:-1], xs[1:]):
        th = 0.07 * math.sin(math.pi * min(1, a * 1.0) ** 1.3) + 0.01
        box = [a * cv.w * cv.ss, 0, b * cv.w * cv.ss + 1, th * cv.h * cv.ss]
        cv.d[0].rectangle(box, fill=255); cv.d[1].rectangle(box, fill=90); cv.d[2].rectangle(box, fill=110)


def plume(cv, rng):
    """A soft feather: a quill down the middle with barbs sweeping toward the tip."""
    t = np.linspace(0, 1, 16)
    env = lambda y: 0.46 * math.sin(math.pi * min(1, max(0, (y - 0.04) / 0.96)) ** 0.8) ** 0.6
    for i in range(150):
        y0 = 0.05 + 0.85 * i / 150
        for s in (-1, 1):
            L = env(y0 + 0.08) * rng.uniform(0.75, 1.05); rise = rng.uniform(0.10, 0.2)
            gap = 0.03 * math.sin(y0 * 40 + s)
            x = 0.5 + s * L * t ** 0.8; y = y0 + rise * t ** 1.4 + gap * t + 0.01 * np.sin(t * 6 + i)
            cv.strand(np.stack([np.clip(x, 0.02, 0.98), np.clip(y, 0, 0.99)], 1), 3.2 * rng.uniform(0.8, 1.2), rng.uniform(0.4, 0.7), rng.uniform(0.6, 1), 0.5, 0.0)
    cv.strand(np.stack([np.full(16, 0.5), t * 0.95], 1), 4, 0.8, 1.0, 0.8)


def build():
    rng = np.random.default_rng(11)
    img = np.zeros((N, N, 3))
    R = dict(
        dense=lambda c: clump(c, rng, 420, 3, 0.5, 0.46, (0.85, 1.0), 2.2, 0.01, 1.2, 0.005, gather=0.7, fill=0.85, vary=0.12, stray=0.02),
        dense2=lambda c: clump(c, rng, 420, 2, 0.65, 0.46, (0.85, 1.0), 2.2, 0.015, 1.0, 0.005, gather=0.5, fill=0.8, vary=0.12, stray=0.02),
        mid=lambda c: clump(c, rng, 200, 3, 0.75, 0.42, (0.75, 1.0), 2.0, 0.015, 1.3, 0.006, start=0.1, gather=0.8, vary=0.12, stray=0.03),
        mid2=lambda c: clump(c, rng, 180, 2, 0.8, 0.40, (0.8, 1.0), 2.0, 0.02, 1.5, 0.006, start=0.12, gather=0.6, vary=0.12, stray=0.03),
        wisp=lambda c: clump(c, rng, 70, 2, 0.8, 0.36, (0.7, 1.0), 1.9, 0.04, 1.4, 0.02, start=0.15, stray=0.15),
        wave=lambda c: clump(c, rng, 360, 3, 0.6, 0.38, (0.85, 1.0), 2.2, 0.05, 2.0, 0.005, gather=0.7, fill=0.7, vary=0.12, stray=0.02),
        wave2=lambda c: clump(c, rng, 160, 2, 0.85, 0.32, (0.75, 1.0), 2.0, 0.08, 2.5, start=0.1, gather=0.7),
        blunt=lambda c: clump(c, rng, 420, 5, 0.25, 0.47, (0.92, 1.0), 2.2, 0.008, 1.0, 0.005, tipw=1.0, taper=0.15, stray=0.01, fill=0.9, vary=0.12, rag=0.08),
        tuft=lambda c: clump(c, rng, 240, 3, 0.75, 0.46, (0.8, 1.0), 2.4, 0.02, 0.8, 0.006, taper=0.5, gather=0.6, start=0.15, fill=0.6, vary=0.1, stray=0.02),
        tuft2=lambda c: clump(c, rng, 220, 2, 0.85, 0.46, (0.85, 1.0), 2.4, 0.03, 0.7, 0.006, taper=0.5, gather=0.5, start=0.15, fill=0.55, vary=0.1, stray=0.02),
        tuftw=lambda c: clump(c, rng, 220, 3, 0.8, 0.40, (0.8, 1.0), 2.4, 0.06, 1.0, 0.006, taper=0.5, gather=0.6, start=0.15, fill=0.5, vary=0.1, stray=0.02),
        fine=lambda c: clump(c, rng, 90, 3, 0.7, 0.42, (0.7, 1.0), 2.0, 0.04, 1.0, 0.03, taper=0.5, start=0.2, stray=0.15),
        fly=lambda c: clump(c, rng, 9, 3, 0.3, 0.40, (0.6, 1.0), 1.5, 0.08, 1.3, 0.05, taper=0.5, start=0.2, stray=0.5),
        edge=lambda c: clump(c, rng, 160, 6, 0.5, 0.46, (0.5, 1.0), 1.5, 0.02, 1.0, 0.02, root=0.5, taper=0.4, start=0.35, tipw=1.0),
        beard=lambda c: clump(c, rng, 260, 5, 0.6, 0.46, (0.7, 1.0), 2.4, 0.05, 2.2, 0.02, taper=0.5, gather=0.8, start=0.2, fill=0.6, vary=0.14, stray=0.06),
        plume=lambda c: plume(c, rng),
        brow=lambda c: brow(c, rng, 900, 0.24, 2.0), brow2=lambda c: brow(c, rng, 1300, 0.26, 2.2, 0.04),
        lash=lambda c: lash(c, rng), lash2=lambda c: lash(c, rng, 60, 30, 1.8, 0.8))
    for k, (c, r, w, h) in GRID.items():
        cw, ch = N // 8, N // 4; W, H = w * cw - 2 * PAD, h * ch - 2 * PAD
        cv = Canvas(W, H); R[k](cv)
        a, t, d = cv.out()
        # bleed tone and depth outward so filtering never darkens the edges
        m = a > 0.05; idx = ndimage.distance_transform_edt(~m, return_distances=False, return_indices=True)
        t = t[idx[0], idx[1]]; d = d[idx[0], idx[1]]
        blk = np.pad(np.stack([a, t, d], 2), ((PAD, PAD), (PAD, PAD), (0, 0)), mode='edge'); blk[:PAD, :, 0] = blk[-PAD:, :, 0] = 0; blk[:, :PAD, 0] = blk[:, -PAD:, 0] = 0
        img[r * ch:(r + h) * ch, c * cw:(c + w) * cw] = blk
    return img


if __name__ == '__main__':
    img = build()
    im = Image.fromarray((np.clip(img, 0, 1) * 255 + 0.5).astype(np.uint8))
    im.save(os.path.join(OUT, 'strands.webp'), quality=82, method=6)
    if os.path.isdir('/tmp/s'):
        a, t, d = img[..., 0:1], img[..., 1:2], img[..., 2:3]
        col = np.array([0.75, 0.4, 0.2]) * (0.4 + 0.8 * d) * (0.7 + 0.6 * t)
        Image.fromarray((np.clip(col * a + 0.15 * (1 - a), 0, 1) * 255).astype(np.uint8)).save('/tmp/s/strands.jpg')
    print(os.path.getsize(os.path.join(OUT, 'strands.webp')))
