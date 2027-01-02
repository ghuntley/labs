# Surfaces made for the act sets.
import numpy as np, math, random, cv2
from common import rnd
from gentex import gen, pnoise, blur, cavity, uv, col, sstep, mix, h2n
import fetch, tex
from common import load_img

def grey(v): return np.repeat(np.asarray(v, np.float32)[..., None], 3, 2)

def scan(src, S=1024):
    """Raw maps of a CC0 scan, to build on."""
    return tex._maps(src) if S == 1024 else {k: tex.resize(v, S) for k, v in tex._maps(src).items()}
def lum(c): return c @ np.array([0.3, 0.59, 0.11], np.float32)
def rel(c):
    l = lum(c); return l / max(l.mean(), 1e-3)

def domes(S, pts, r, amp=1.0):
    """A height field of round rivet heads at pixel positions, wrapping at the edges."""
    H = np.zeros((S, S), np.float32); R = int(math.ceil(r)) + 1
    y, x = np.mgrid[-R:R + 1, -R:R + 1].astype(np.float32)
    for px, py in pts:
        cx, cy = int(round(px)), int(round(py)); d = np.sqrt((x - (px - cx)) ** 2 + (y - (py - cy)) ** 2) / r
        k = np.sqrt(np.clip(1 - d * d, 0, 1)) * amp
        ys, xs = (np.arange(cy - R, cy + R + 1) % S), (np.arange(cx - R, cx + R + 1) % S)
        H[np.ix_(ys, xs)] = np.maximum(H[np.ix_(ys, xs)], k)
    return H

def stipple(S, seed):
    """The pebbled skin of moulded fibreglass scenery."""
    a = pnoise(S, 128, seed, 2); b = pnoise(S, 256, seed + 1, 1); c = pnoise(S, 48, seed + 2, 2)
    return (a * 0.5 + b * 0.3 + c * 0.2).astype(np.float32)

@gen('moulded', 1.6, n=0.7, res=512, uses='acg:Metal032', v=2)
def _moulded():
    S = 512; st = stipple(S, 3); m = pnoise(S, 4, 8, 5); sc = rel(scan('acg:Metal032', S)['c'])
    v = 0.7 * (0.95 + 0.1 * st) * (0.94 + 0.12 * m) * (0.9 + 0.1 * sc)
    return dict(c=grey(v), h=st, bump=2.5, r=0.4 + 0.18 * m + 0.06 * (st - 0.5))

@gen('riveted', 2.4, n=0.7, d=0.012, v=2)
def _riveted():
    """Tall moulded plates, 1.2 m wide, edged and crossed with rows of rivets."""
    S = 1024; x, y = uv(S); st = stipple(S, 5); m = pnoise(S, 5, 9, 5); streak = pnoise(S, (40, 3), 12, 3)
    fx = (x * 2) % 1; fy = y % 1
    ex = np.minimum(fx, 1 - fx) * 512; ey = np.minimum(fy, 1 - fy) * 1024
    seam = sstep(0.5, 3.5, np.minimum(ex, ey))
    pts = []
    for p in range(2):
        for k in range(16):
            yy = (k + 0.5) * 64
            pts += [(p * 512 + 20, yy), (p * 512 + 492, yy)]
        for k in range(1, 7):
            xx = p * 512 + 20 + k * 472 / 7
            pts += [(xx, 32), (xx, 992)]
            if k % 1 == 0: pts += [(xx, 480), (xx, 544)]
    rv = domes(S, pts, 7.5)
    tone = np.where(x < 0.5, 1.0, 0.96)
    H = seam * 0.5 + rv * 0.6 + st * 0.04
    ao = cavity(H, 5, 2.0)
    ring = np.clip(blur(rv, 6) * 3 - rv, 0, 1)
    v = 0.7 * tone * (0.95 + 0.1 * st) * (0.92 + 0.16 * m) * (0.95 + 0.1 * streak) * (0.55 + 0.45 * seam) * (1 - 0.3 * ring) * (1 + 0.25 * rv)
    return dict(c=grey(v), h=H, bump=10, ao=ao, r=np.clip(0.42 + 0.18 * m - 0.15 * rv + 0.06 * (st - 0.5), 0, 1))

@gen('deck', 3.0, n=0.65, d=0.005, mode='floor', uses='ph:metal_plate', v=2)
def _deck():
    """Smooth, scuffed deck plates with fine seams."""
    S = 1024; x, y = uv(S); M = scan('ph:metal_plate'); sc = rel(M['c'])
    f = np.maximum(np.abs((x * 2) % 1 - 0.5), np.abs((y * 2) % 1 - 0.5)); seam = 1 - sstep(0.496, 0.499, f)
    R = rnd(4); tone = R.uniform(0.95, 1.05, (2, 2))[(y * 2).astype(int), (x * 2).astype(int)]
    m = pnoise(S, 4, 21, 5); scuff = pnoise(S, (6, 60), 22, 3)
    v = 0.65 * tone * (0.85 + 0.15 * np.clip(sc, 0.5, 1.6)) * (0.92 + 0.16 * m) * (0.55 + 0.45 * seam)
    r0 = M['r']; r0 = (r0 - r0.mean()) / (r0.std() + 1e-3)
    r = np.clip(0.3 + 0.05 * r0 + 0.1 * (scuff - 0.5) + 0.1 * (m - 0.5) + (1 - seam) * 0.3, 0.15, 0.9)
    return dict(c=grey(v), h=blur(seam.astype(np.float32), 1.2) + (sc - 1) * 0.03, bump=4, r=r)

@gen('bars2', 1.5, n=0.6, d=0.03, m=0.3, v=4)
def _bars2():
    """Open bar grating over a dark pit: bearing bars across, thin ties along."""
    S = 1024; x, y = uv(S); a = np.abs((y * 12) % 1 - 0.5); b = np.abs((x * 2) % 1 - 0.5)
    bar = sstep(0.3, 0.36, a); cross = sstep(0.485, 0.49, b); h = np.maximum(bar, cross * 0.9).astype(np.float32)
    crown = 1 - 0.35 * sstep(0.44, 0.36, a) * (1 - cross)
    n = pnoise(S, 8, 4); f = pnoise(S, (8, 96), 5, 2)
    return dict(c=grey((0.2 + h * 0.45 * crown) * (0.85 + 0.3 * n) * (0.92 + 0.16 * f)), h=blur(h, 2.5), bump=7, r=np.where(h > 0.5, 0.45 + 0.15 * n, 0.9))

def stone_grain(src, S=1024):
    """Neutral luminance and height of a scanned stone."""
    M = scan(src, S); l = rel(M['c']); h = M.get('h', l); h = (h - h.min()) / (np.ptp(h) + 1e-6)
    return l, h, M['r']

@gen('courses', 2.0, n=0.7, d=0.02, uses='ph:worn_rock_natural_01', q=60, nq=60, v=1)
def _courses():
    """Coursed ashlar for column shafts: eight courses to the tile, each block its own tone."""
    S = 1024; x, y = uv(S); l, h0, r0 = stone_grain('ph:worn_rock_natural_01'); R = rnd(7)
    rows = 8; row = (y * rows).astype(int); fy = (y * rows) % 1
    tone = np.ones((S, S), np.float32); jx = np.ones((S, S), np.float32); sh = np.zeros((S, S), np.int32)
    for i in range(rows):
        n = 4; cuts = np.sort((np.arange(n) + R.uniform(-0.25, 0.25, n)) / n + R.uniform(0, 1)) % 1
        xs = x[0]; idx = np.searchsorted(cuts, xs) % n
        dist = np.min(np.abs(((xs[:, None] - cuts[None] + 0.5) % 1) - 0.5), 1)
        t = R.uniform(0.9, 1.08, n)[idx]; o = R.integers(0, S, n)[idx]
        m = row[:, 0] == i; tone[m] = t; jx[m] = dist * S; sh[m] = o
    yy, xx = np.mgrid[0:S, 0:S]; g = l[(yy + sh // 2) % S, (xx + sh) % S]; hh = h0[(yy + sh // 2) % S, (xx + sh) % S]
    wob = (pnoise(S, 32, 3, 2) - 0.5) * 5
    jy = np.minimum(fy, 1 - fy) * S / rows
    j = np.minimum(jx, jy) + wob
    face = sstep(1.0, 7.0, j)
    H = face * (0.75 + 0.25 * hh)
    v = 0.7 * tone * (1 + (g - 1) * 0.8) * (0.62 + 0.38 * sstep(0, 6, j))
    return dict(c=grey(v), h=blur(H.astype(np.float32), 1.0), bump=9, r=np.clip(0.75 + 0.2 * (r0 - r0.mean()) + (1 - face) * 0.1, 0, 1))

@gen('fleece', 0.8, n=0.8, res=512, mode='fur', uses='ph:curly_teddy_natural', q=70, nq=50, v=2)
def _fleece():
    """Long sheep's wool seen from above. Colour follows the scanned curls; alpha holds how tall each strand stands."""
    from scipy.spatial import cKDTree
    S = 512; R = rnd(21); M = scan('ph:curly_teddy_natural', S); l = rel(M['c'])
    y, x = np.mgrid[0:S, 0:S].astype(np.float32)
    def near(C, jit, wx, wy, k=1):
        cs = S / C; pts = (np.stack(np.meshgrid(np.arange(C), np.arange(C)), -1).reshape(-1, 2) + R.uniform(0.5 - jit, 0.5 + jit, (C * C, 2))) * cs
        q = np.c_[((x + wx) % S).ravel(), ((y + wy) % S).ravel()].astype(np.float64) % S; q[q >= S] = 0
        d, j = cKDTree(pts, boxsize=S).query(q, k); return (d.reshape(S, S, -1) / cs).astype(np.float32), j.reshape(S, S, -1)
    # locks of uneven size, each gathering its strands toward a wandering centre
    wx = (pnoise(S, 6, 3, 4) - 0.5) * 70; wy = (pnoise(S, 6, 4, 4) - 0.5) * 70
    d, j = near(11, 0.48, wx, wy, 2); d0, j0 = d[..., 0], j[..., 0]
    tall = R.uniform(0.6, 1.0, 121)[j0]; tone = R.uniform(0.84, 1.12, 121)[j0]
    lock = np.clip((d[..., 1] - d0) * 1.6, 0, 1) ** 0.5 * np.clip(1.25 - d0, 0, 1) * tall
    d2, j2 = near(110, 0.4, wx * 0.8, wy * 0.8); d2, j2 = d2[..., 0], j2[..., 0]
    r2 = R.uniform(0.5, 1.0, 110 * 110)[j2]
    strand = np.clip(1 - d2 * 1.05, 0, 1) ** 0.6
    broad = pnoise(S, 3, 8, 3)
    o = np.clip((0.3 + 0.7 * lock) * r2 * (0.4 + 0.7 * strand) * (0.8 + 0.45 * broad), 0.02, 1)
    v = 0.8 * blur(tone.astype(np.float32), 4) * (1 + (l - 1) * 0.8) * (0.78 + 0.3 * lock) * (0.9 + 0.2 * r2) * (0.9 + 0.2 * broad)
    return dict(c=grey(np.clip(v, 0, 1)), o=o.astype(np.float32), h=blur((lock * 0.7 + strand * 0.3).astype(np.float32), 1.5), bump=12, r=0.95)

def layout(S, rows, cols, seed, stagger=0.5, jit=0.0):
    """A bond of panels. Returns (distance to the nearest joint in pixels, panel id, count)."""
    R = rnd(seed); x, y = uv(S); row = (y * rows).astype(int); fy = (y * rows) % 1
    jx = np.zeros((S, S), np.float32); pid = np.zeros((S, S), np.int32); xs = x[0]
    for i in range(rows):
        cuts = np.sort(((np.arange(cols) + (i % 2) * stagger + R.uniform(-jit, jit, cols)) / cols) % 1)
        idx = np.searchsorted(cuts, xs) % cols
        dist = np.min(np.abs(((xs[:, None] - cuts[None] + 0.5) % 1) - 0.5), 1)
        m = row[:, 0] == i; jx[m] = dist * S; pid[m] = i * cols + idx
    jy = np.minimum(fy, 1 - fy) * S / rows
    return np.minimum(jx, jy), pid, rows * cols

def shuffled(a, pid, n, seed):
    """Offset a map differently inside each panel."""
    S = a.shape[0]; R = rnd(seed); o = R.integers(0, S, (n, 2)); yy, xx = np.mgrid[0:S, 0:S]
    return a[(yy + o[pid, 0]) % S, (xx + o[pid, 1]) % S]

@gen('shellpan', 9.0, n=0.7, d=0.025, uses='ph:plastered_wall_04,ph:worn_plaster_wall', q=62, nq=60, v=3)
def _shellpan():
    """The skin of a Spaceball dome: big cast panels with recessed joints, a few hatches and weather streaks."""
    S = 1024; x, y = uv(S); l, h0, r0 = stone_grain('ph:plastered_wall_04'); w = rel(scan('ph:worn_plaster_wall')['c'])
    R = rnd(31); j, pid, n = layout(S, 3, 3, 31, 0.5, 0.2)
    tone = R.uniform(0.97, 1.03, n)[pid]; g = shuffled(l, pid, n, 5)
    face = sstep(1.0, 4.5, j)
    # a chamfered hatch let into some panels
    hatch = np.zeros((S, S), np.float32); im = np.zeros((S, S), np.uint8)
    for k in range(n):
        ys, xs = np.nonzero((pid == k) & (j > 30))
        if R.random() < 0.35 and len(xs) and np.ptp(xs) < 500:
            cx, cy = int(xs.mean() + R.uniform(-40, 40)), int(ys.mean()); a, b, c = R.integers(40, 80), R.integers(35, 60), 18
            pts = np.array([(cx - a + c, cy - b), (cx + a, cy - b), (cx + a, cy + b - c), (cx + a - c, cy + b), (cx - a, cy + b), (cx - a, cy - b + c)], np.int32)
            cv2.polylines(im, [pts], True, 255, 3, cv2.LINE_AA)
    hatch = im / 255.0
    streak = pnoise(S, (48, 3), 12, 4); below = np.zeros((S, S), np.float32)
    fy = (y * 3) % 1; below = np.exp(-fy * 5) * sstep(0.45, 0.8, streak)
    broad = pnoise(S, 3, 14, 5)
    v = 0.7 * tone * (1 + (g - 1) * 1.3) * (1 + (np.clip(w, 0.7, 1.3) - 1) * 0.1) * (0.95 + 0.1 * broad) * (1 - 0.1 * below)
    v = v * (0.62 + 0.38 * sstep(0, 3.0, j)) * (1 - 0.3 * hatch)
    H = face * (0.9 + 0.1 * h0) - hatch * 0.5
    return dict(c=grey(v), h=blur(H.astype(np.float32), 1.0), bump=6, r=np.clip(0.62 + 0.25 * (r0 - r0.mean()) + 0.12 * (broad - 0.5) + 0.2 * (1 - face), 0, 1))

@gen('tarmac', 6.0, n=0.6, d=0.008, uses='ph:asphalt_04,ph:concrete_floor_worn_001', q=60, nq=60, v=2)
def _tarmac():
    """Fine-grained apron surfacing laid in broad bays, with sealed joints and traffic wear."""
    S = 1024; l, h0, r0 = stone_grain('ph:asphalt_04'); w = rel(scan('ph:concrete_floor_worn_001')['c'])
    l2 = np.tile(tex.resize(l, 512), (2, 2)); h2 = np.tile(tex.resize(h0, 512), (2, 2))
    j, pid, n = layout(S, 2, 2, 8, 0.0); tone = rnd(3).uniform(0.96, 1.04, n)[pid]
    face = sstep(0.8, 3.0, j); broad = pnoise(S, 4, 40, 5)
    v = 0.6 * tone * (1 + (l2 - 1) * 1.3) * (1 + (np.clip(w, 0.5, 1.5) - 1) * 0.5) * (0.92 + 0.16 * broad) * (0.8 + 0.2 * face)
    return dict(c=grey(v), h=((0.5 + 0.5 * face) * (0.5 + 0.5 * h2)).astype(np.float32), bump=3, r=np.clip(0.72 + 0.3 * (r0 - r0.mean()) + 0.2 * (broad - 0.5), 0.4, 1))

@gen('castc', 2.5, n=0.7, d=0.008, uses='ph:granular_concrete', res=512, q=60, nq=60, v=2)
def _castc():
    """Cast concrete for kerbs and plinths."""
    S = 512; l, h0, r0 = stone_grain('ph:granular_concrete', S); f = pnoise(S, 4, 5, 4)
    return dict(c=grey(0.7 * (1 + (l - 1) * 0.8) * (0.92 + 0.16 * f)), h=h0.astype(np.float32), bump=3, r=np.clip(0.8 + 0.3 * (r0 - r0.mean()), 0, 1))

@gen('winband', 1.0, res=128, v=1)
def _winband():
    """A row of rounded backlit windows, one to the tile."""
    S = 128; x, y = uv(S); x = x * 2 - 1; y = y * 2 - 1
    q = np.hypot(np.maximum(np.abs(x) - 0.3, 0), np.maximum(np.abs(y) - 0.15, 0)) - 0.5
    m = sstep(0.06, -0.06, q); core = 0.65 + 0.35 * np.exp(-(x * x * 1.2 + y * y * 2.0))
    return dict(c=grey(0.04 + m * core), r=0.5)

@gen('galband', 1.0, res=128, v=1)
def _galband():
    """Two rows of long lit panes between mullions, for distant galleries."""
    S = 128; x, y = uv(S)
    fx = sstep(0.04, 0.08, x) * sstep(0.96, 0.92, x); fy = np.abs((y * 2) % 1 - 0.5); m = fx * sstep(0.42, 0.36, fy)
    return dict(c=grey(0.05 + m * (0.75 + 0.25 * (1 - fy * 2))), r=0.5)
