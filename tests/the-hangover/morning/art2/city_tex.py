"""Facades, ground and far views for arch/skyline.js.  /tmp/hgpy/bin/python city_tex.py"""
from img import *

O = 'morning/city/'
N = 480; PAD = 16; CELL = N + 2 * PAD
rng = np.random.default_rng(11)


def src(name, i): return quad(load(gen(name)), i, 2, 0.0).copy()


def flatten(a, s=90):
    """Remove broad light gradients so that a crop repeats cleanly."""
    l = lum(a); b = cv2.GaussianBlur(l, (0, 0), s, borderType=cv2.BORDER_REFLECT)
    return np.clip(a * (l.mean() / np.maximum(b, .05))[..., None], 0, 1)


def fit(a, axis, p, n):
    """Start and length along an axis covering n periods of about p pixels, with the least visible seam."""
    b = a if axis == 1 else a.transpose(1, 0, 2)
    b = cv2.resize(b, (b.shape[1], 96), interpolation=cv2.INTER_AREA); W = b.shape[1]; best = (9, 0, 0)
    for L in range(int(p * n * .95), min(W - 16, int(p * n * 1.05) + 1)):
        d = np.abs(b[:, :W - L] - b[:, L:]).mean((0, 2)); d = np.convolve(d, np.ones(7) / 7, 'same')[5:-5]
        if len(d) and d.min() < best[0]: best = (d.min(), int(d.argmin()) + 5, L)
    return best[1], best[2]


def wrapfade(a, x0, w, y0, h, f=10):
    """Crop with a short cross-fade over the seam where the source allows."""
    H, W = a.shape[:2]; out = a[y0:y0 + h, x0:x0 + w].copy()
    if x0 + w + f <= W:
        t = np.linspace(0, 1, f)[None, :, None]; out[:, :f] = a[y0:y0 + h, x0 + w:x0 + w + f] * (1 - t) + out[:, :f] * t
    if y0 + h + f <= H:
        t = np.linspace(0, 1, f)[:, None, None]; out[:f] = a[y0 + h:y0 + h + f, x0:x0 + w] * (1 - t) + out[:f] * t
    return out


def tiled(name, i, px, nx, py, ny, box=None, flat=True):
    a = src(name, i)
    if flat: a = flatten(a)
    if box: x0, y0, x1, y1 = box; c = a[y0:y1, x0:x1]
    else:
        x0, w = fit(a, 1, px, nx); y0, h = fit(a, 0, py, ny); c = wrapfade(a, x0, w, y0, h)
    return resize(c, N)


def align(a, g, nx, ny):
    """Roll the tile so that room borders fall between windows."""
    def shift(prof, n):
        per = N / n; best = (9, 0)
        for s in range(int(per)):
            v = sum(prof[int((s + k * per) % N)] for k in range(n))
            if v < best[0]: best = (v, s)
        return best[1]
    sx, sy = shift(g.mean(0), nx), shift(g.mean(1), ny)
    return np.roll(a, (-sy, -sx), (0, 1)), np.roll(g, (-sy, -sx), (0, 1))


PAL = [(0, '#ff9a48'), (.35, '#ffc27a'), (.7, '#ffe2b8'), (.88, '#f4f0e6'), (1, '#b8d4ff')]
PAL2 = [(0, '#ffd8a0'), (.5, '#eef0f0'), (1, '#a8ccff')]


def interior(w, h, r, tone):
    """One lit room seen through glass."""
    y, x = np.mgrid[0:h, 0:w].astype(np.float32); x /= max(w - 1, 1); y /= max(h - 1, 1)
    v = (.45 + .55 * r.random() ** 1.2) * (1.15 - .6 * y)
    v = v * (.75 + .35 * np.exp(-((x - r.uniform(.2, .8)) ** 2) / .15))
    if r.random() < .6:  # curtains
        c = r.uniform(.1, .45); k = np.where((x < c) | (x > 1 - c * r.uniform(.5, 1.2)), .5, 1.0); v = v * k * (.92 + .08 * np.sin(x * w * 1.7))
    if r.random() < .35: v = v * np.where(y < r.uniform(.2, .6), .55, 1.0)  # blind
    if r.random() < .5: v = v * np.where((y > .7) & (np.abs(x - r.uniform(.2, .8)) < .25), .4, 1.0)
    if w > 14: v = v * np.where(np.abs(x - .5) < .6 / w + .02, .35, 1.0)
    return tone * v[..., None]


def tone_of(r, warm):
    t = np.array([r.random()], np.float32); return (ramp(t, PAL) * warm + ramp(t, PAL2) * (1 - warm))[0]


def windows(g, a, warm=1.0, seed=0, maxw=None, close=5):
    """Light each separate opening of a mask. Returns emission, threshold and the cleaned mask."""
    r = np.random.default_rng(seed)
    m = (g > .5).astype(np.uint8); m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((close, close), np.uint8)); m = cv2.morphologyEx(m, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    if maxw:  # split long ribbons into rooms
        for k in range(0, N, int(maxw)): m[:, k:k + 2] = 0
    cnt, lab, st, _ = cv2.connectedComponentsWithStats(m)
    e = np.zeros((N, N, 3), np.float32); th = np.ones((N, N), np.float32); out = np.zeros((N, N), np.float32)
    if cnt < 2: return e, th, g
    med = np.median(st[1:, 4]); floor = r.random(64)
    for i in range(1, cnt):
        x, y, w, h, ar = st[i]
        if ar < max(12, med * .25) or w < 3 or h < 3: continue
        sel = (lab[y:y + h, x:x + w] == i).astype(np.float32)
        det = .75 + .5 * norm(lum(a[y:y + h, x:x + w]), 5, 95)
        e[y:y + h, x:x + w] += interior(w, h, r, tone_of(r, warm)) * (sel * det)[..., None]
        th[y:y + h, x:x + w][sel > 0] = np.clip(r.random() * .75 + floor[(y + h // 2) * 12 // N] * .3, 0, .98)
        out[y:y + h, x:x + w] += sel
    th = bleed(np.dstack([th, th, th, (out > 0).astype(np.float32)]))[..., 0]
    return np.clip(e, 0, 1), th, cv2.GaussianBlur(out, (0, 0), .7)


def rooms(g, nx, ny, a, warm=1.0, seed=0, group=1):
    """Rooms on a regular grid behind a curtain wall."""
    r = np.random.default_rng(seed); e = np.zeros((N, N, 3), np.float32); th = np.zeros((N, N), np.float32)
    gx = max(1, nx // group); floor = r.random(ny)
    for j in range(ny):
        y0, y1 = round(j * N / ny), round((j + 1) * N / ny)
        for i in range(gx):
            x0, x1 = round(i * N / gx), round((i + 1) * N / gx)
            e[y0:y1, x0:x1] = interior(x1 - x0, y1 - y0, r, tone_of(r, warm)); th[y0:y1, x0:x1] = np.clip(r.random() * .7 + floor[j] * .35, 0, .98)
    return np.clip(e * g[..., None], 0, 1), th


def bands(a, ny, nx, fill=.72, mull=.12):
    """Glass mask for a curtain wall: the phase of the spandrels is read from the picture."""
    l = lum(a); x, y = grid(N)
    def phase(prof, n):
        per = N / n; f = np.zeros(32)
        for i, v in enumerate(prof): f[int((i % per) / per * 32) % 32] += v
        return np.argmax(np.abs(f - f.mean())) / 32
    py, px = phase(l.mean(1), ny), phase(l.mean(0), nx)
    fy = ((y * ny) - py) % 1; fx = ((x * nx) - px) % 1
    g = ss(.0, .06, fy) * (1 - ss(fill, fill + .06, fy)) * ss(0, mull, fx) * (1 - ss(1 - mull, 1, fx))
    return g.astype(np.float32), int(round(py * N / ny)), int(round(px * N / nx))


def dark(a, lo=.45, hi=.7):
    l = lum(a); ref = np.percentile(l, 85); return 1 - ss(lo * ref, hi * ref, l)


def cool(a, k=0.0):
    return ss(k - .03, k + .03, a[..., 2] - a[..., 0])


def relief(a, g):
    """How much floodlight each texel catches: recesses stay dark, ledges catch light from below."""
    l = lum(a); h = blur(norm(l, 3, 97), 1.0) * (1 - g * .8)
    below = np.roll(h, -3, 0) - np.roll(h, 3, 0)
    return np.clip(.55 + (h - blur(h, 8)) * 1.6 + below * 1.2, 0, 1)


cells = []; meta = []


def add(name, a, g, e, th, w, h, trim, glass=0.0, rel=None, mode=0):
    """w, h: metres one tile covers. mode 0 rooms switched in the shader, 1 always lit as baked."""
    rel = relief(a, g) if rel is None else rel
    cells.append((np.clip(a, 0, 1), np.clip(e, 0, 1), np.dstack([g, rel, th])))
    meta.append({'n': name, 'w': round(w, 1), 'h': round(h, 1), 'trim': trim, 'glass': glass, 'mode': mode})


def hexc(c): return '#' + ''.join(f'{int(v * 255):02x}' for v in np.clip(c, 0, 1))


def wall(a, g):
    m = g < .3
    return hexc(np.median(a[m], 0) if m.sum() > 100 else a.reshape(-1, 3).mean(0))


def gen_cell(name, s, i, px, nx, py, ny, glassf, bay=3.6, floor=3.3, box=None, glass=0.0, warm=1.0, grade=None, flat=True, trim=None, split=0, close=5):
    a = tiled(s, i, px, nx, py, ny, box, flat)
    if grade: a = grade(a)
    g = np.clip(glassf(a), 0, 1).astype(np.float32)
    if not box: a, g = align(a, g, nx, ny)
    e, th, g2 = windows(g, a, warm, len(cells) + 3, N / split if split else None, close)
    add(name, a, g2, e, th, nx * bay, ny * floor, trim or wall(a, g2), glass)


def fixed(name, s, i, box, xs, ys, ww, wh, w, h, arch=True, warm=1.0, glass=0.0):
    """A hand-measured elevation: xs, ys are window centres in source pixels."""
    a = tiled(s, i, 0, 0, 0, 0, box, True); x0, y0, x1, y1 = box; kx, ky = N / (x1 - x0), N / (y1 - y0)
    r = np.random.default_rng(len(cells) + 3); e = np.zeros((N, N, 3), np.float32); th = np.ones((N, N), np.float32); g = np.zeros((N, N), np.float32)
    for cy in ys:
        for cx in xs:
            W, H = int(ww * kx), int(wh * ky); X, Y = int((cx - x0) * kx - W / 2), int((cy - y0) * ky - H / 2)
            yy, xx = np.mgrid[0:H, 0:W].astype(np.float32); u = (xx / (W - 1)) * 2 - 1; v = yy / max(W / 2, 1)
            m = ((v > 1) | (u ** 2 + (1 - v) ** 2 < 1)).astype(np.float32) if arch else np.ones((H, W), np.float32)
            m *= .55 + .45 * (1 - ss(.3, .6, lum(a[Y:Y + H, X:X + W])))
            e[Y:Y + H, X:X + W] = interior(W, H, r, tone_of(r, warm)) * m[..., None]; g[Y:Y + H, X:X + W] = m; th[Y:Y + H, X:X + W] = r.random() * .95
    th = bleed(np.dstack([th, th, th, (g > 0).astype(np.float32)]))[..., 0]
    add(name, a, g, e, th, w, h, wall(a, g), glass)


def curtain(name, s, i, px, nx, py, ny, bay=3.2, floor=3.4, glass=.8, warm=1.0, grade=None, trim='#888888', group=1, fill=.72):
    a = tiled(s, i, px, nx, py, ny)
    if grade: a = grade(a)
    g, sy, sx = bands(a, ny, nx, fill); a = np.roll(a, (-sy, -sx), (0, 1)); g = np.roll(g, (-sy, -sx), (0, 1))
    e, th = rooms(g, nx, ny, a, warm, len(cells) + 3, group)
    add(name, a, g, e, th, nx * bay, ny * floor, trim, glass)


def dense(name, s, i, px, nx, py, ny, glassf, wallc, glassc, bay=3.6, floor=3.3, glass=.2, warm=1.0, rep=2):
    """A recoloured, finer repeat of a photographed facade for distant blocks."""
    a = tiled(s, i, px, nx, py, ny); g = np.clip(glassf(a), 0, 1).astype(np.float32); a, g = align(a, g, nx, ny)
    l = lum(a); wm = g < .3; ref = np.median(l[wm]) if wm.any() else .5; gref = np.median(l[~wm]) if (~wm).any() else .3
    day = mix(rgb(wallc) * np.clip(l / ref, .4, 1.4)[..., None], rgb(glassc) * np.clip(l / gref, .5, 1.8)[..., None], g)
    k = N // rep; day, g = tile(resize(day, k), rep), tile(resize(g, k), rep)
    e, th, g2 = windows(g, day, warm, len(cells) + 3, None, 3)
    add(name, day, g2, e, th, nx * bay * rep, ny * floor * rep, wallc, glass)


sat = lambda k: (lambda a: np.clip(mix(lum(a)[..., None].repeat(3, 2), a, k), 0, 1))
gain = lambda k, t=(1, 1, 1): (lambda a: np.clip(a * k * np.array(t, np.float32), 0, 1))

# ---- 0..9 keep the names city.js has always used
curtain('gold', 'facades1', 1, 56, 8, 58, 8, bay=3.4, trim='#b08a48', grade=gain(1.0, (1.02, .98, .9)))
gen_cell('cream', 'facades1', 0, 80, 5, 79, 6, lambda a: cool(a, -.03) * dark(a, .6, .75), bay=4.2, floor=3.8, close=9)
gen_cell('white', 'facades1', 2, 60, 7, 96, 4, lambda a: dark(a, .5, .68), bay=3.0, floor=4.0, warm=.7)
curtain('blue', 'facades2', 0, 37, 12, 40, 11, bay=3.0, glass=.85, warm=.6, group=2, trim='#8a9cb0', grade=gain(.8, (.88, .98, 1.1)), fill=.8)
curtain('bronze', 'facades2', 2, 34, 12, 48, 9, bay=2.6, glass=.6, trim='#5a4a3c', grade=gain(1.25), group=2)
gen_cell('rose', 'facades2', 3, 88, 5, 51, 9, lambda a: 1 - ss(.06, .16, a[..., 0] - a[..., 2]), bay=6.0, trim='#c89a88', grade=sat(.6), split=10)
curtain('teal', 'facades4', 1, 47, 10, 35, 13, bay=4.2, glass=.85, warm=.6, group=2, trim='#6a8a8c', grade=sat(.7), fill=.8)
curtain('dark', 'facades2', 2, 34, 12, 48, 9, bay=2.6, glass=.7, trim='#34343a', grade=lambda a: np.clip(mix(lum(a)[..., None].repeat(3, 2), a, .3) * .8, 0, 1), group=2, warm=.7)
fixed('sand', 'facades1', 3, (12, 6, 424, 374), [53 + 82.5 * k for k in range(5)], [70, 190, 312], 30, 64, 18, 13.8)
dense('silver', 'facades1', 2, 60, 7, 96, 4, lambda a: dark(a, .5, .68), '#a8b0b8', '#34404c', bay=3.0, floor=4.0, glass=.3, warm=.6)
# ---- 10..15
gen_cell('precast', 'facades2', 1, 50, 9, 44, 10, lambda a: dark(a, .6, .78), bay=3.6)
gen_cell('palace', 'facades4', 0, 42, 11, 34, 14, lambda a: dark(a, .6, .78), bay=3.8, close=3)
gen_cell('ribbon', 'facades4', 2, 42, 11, 33.5, 14, lambda a: dark(a, .6, .8), bay=4.0, split=11, close=3)
curtain('stripe', 'facades4', 3, 60, 8, 58, 8, bay=3.6, glass=.4, warm=.6, trim='#9a9ea4', fill=.6)
fixed('crown', 'facades3', 1, (14, 30, 506, 470), [55 + 82 * k for k in range(6)], [160, 380], 46, 112, 24, 18)
fixed('colonnade', 'facades3', 0, (22, 40, 479, 500), [76, 164, 253, 342, 430], [185, 380], 40, 112, 25, 22)
# ---- 16..19
gen_cell('garage', 'facades3', 2, 0, 3, 61, 7, lambda a: dark(a, .4, .6), bay=8, floor=3.2, box=(128, 18, 346, 445), warm=.3, split=3)
a = tiled('facades3', 3, 0, 0, 0, 0, box=(16, 40, 500, 500), flat=False); g = dark(a, .55, .75)
add('podium', a * .9, g, np.clip(a * 1.8, 0, 1) * g[..., None] * rgb('#ffe0b0'), np.zeros_like(g), 20, 12, wall(a, g), .2, mode=1)
dense('office', 'facades2', 1, 50, 9, 44, 10, lambda a: dark(a, .6, .78), '#a89880', '#3a3c40', bay=3.6)
dense('office2', 'facades4', 0, 42, 11, 34, 14, lambda a: dark(a, .6, .78), '#b4b4b0', '#40484e', bay=3.8, warm=.6, rep=1)

# ---- 20..23 plain surfaces that take their colour per vertex
x, y = grid(N); st = norm(lum(scan('Concrete034', size=N)))
Z = np.zeros((N, N), np.float32); Z3 = np.zeros((N, N, 3), np.float32)
# 20 ashlar
row = np.floor(y * 8); u = (x * 4 + row * .5) % 1; v = (y * 8) % 1
j = ss(0, .03, np.minimum(np.minimum(u, 1 - u) * 2, np.minimum(v, 1 - v)))
streak = noise(N, 24, 5, 3, fy=2)
c = (.86 + (st - .5) * .12 - (streak - .5) * .12) * (.8 + .2 * j)
add('stone', np.dstack([c, c, c]), Z, Z3, Z, 8, 8, '#ffffff', rel=np.clip(.6 + (st - .5) * .3 - (1 - j) * .3, 0, 1), mode=2)
# 21 louvers
lv = (y * 24) % 1; c = .35 + .5 * ss(0, .7, lv) * (1 - ss(.8, 1, lv)); c = c * (.75 + .25 * ss(0, .02, np.abs((x * 4) % 1 - .5)))
add('louver', np.dstack([c, c, c]), Z, Z3, Z, 6, 4, '#ffffff', rel=c, mode=2)
# 22 flat roof with plant
r = np.random.default_rng(4); c = .7 + (norm(noise(N, 6, 8, 5)) - .5) * .25
for _ in range(40):
    w_, h_ = r.integers(8, 40, 2); px_, py_ = r.integers(0, N - 50, 2); val = r.uniform(.55, 1.0)
    c[py_ + 5:py_ + h_ + 5, px_ + 5:px_ + w_ + 5] *= .55; c[py_:py_ + h_, px_:px_ + w_] = val
c *= .9 + .1 * ss(0, .02, np.minimum((x * 6) % 1, (y * 6) % 1))
add('roof', np.dstack([c, c * .99, c * .97]), Z, Z3, Z, 40, 40, '#ffffff', rel=Z + .3, mode=2)
# 23 light: a soft band of lamps
c = np.ones((N, N), np.float32) * .8
lamp = .55 + .45 * ss(.1, .5, np.abs(((x * 16) % 1) - .5) * -1 + .5)
add('lamp', np.dstack([c, c, c]), Z, np.dstack([lamp] * 3), Z, 8, 8, '#ffffff', rel=Z + 1, mode=3)

COLS = 6; ROWS = 4
def atlas(k):
    out = np.zeros((ROWS * CELL, COLS * CELL, 3), np.float32)
    for i, cc in enumerate(cells):
        rr, q = divmod(i, COLS); out[rr * CELL:(rr + 1) * CELL, q * CELL:(q + 1) * CELL] = np.pad(cc[k], ((PAD, PAD), (PAD, PAD), (0, 0)), mode='wrap')
    return out
A, E, M = atlas(0), atlas(1), atlas(2)
save(A, O + 'fac_c.webp', 80); save(E, O + 'fac_e.webp', 78, (1536, 1024)); save(M, O + 'fac_m.webp', 80, (1536, 1024))
write_js('morning/arch/cells-city.js', 'CITY', {'cols': COLS, 'rows': ROWS, 'pad': PAD / CELL, 'styles': meta}, 'Facade styles in assets/morning/city/fac_*.webp.')
# preview: day beside night
pv = A * .03 + E * (M[..., 2:3] < .5) + A * M[..., 1:2] * (1 - M[..., :1] * .8) * np.array([.5, .45, .4])
save(np.concatenate([A, pv], 0), f'{WORK}/city_fac.jpg', 85, (1536, 2048))

# ---------------------------------------------------------------- ground
g = load(gen('aerial_day'))
def seamless(a, f=96):
    """Cross-fade opposite edges into a tile."""
    n = a.shape[0] - f; t = ss(0, 1, np.linspace(0, 1, f)).astype(np.float32)
    o = a[:, :n].copy(); o[:, :f] = a[:, n:] * (1 - t[None, :, None]) + a[:, :f] * t[None, :, None]
    b = o[:n].copy(); b[:f] = o[n:] * (1 - t[:, None, None]) + o[:f] * t[:, None, None]; return b
# cut on road centres so that the grid continues
G2 = resize(seamless(g, 48), 1024)
G2 = np.clip(mix(lum(G2)[..., None].repeat(3, 2), G2, .8), 0, 1)
save(G2, O + 'ground.webp', 78)
# night: lamps along the asphalt and scattered over lots
l = lum(G2); s = G2.max(2) - G2.min(2)
road = ((s < .07) & (l > .3) & (l < .5)).astype(np.float32); road = cv2.morphologyEx(road, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
pool = ((G2[..., 2] > G2[..., 0] + .2) & (G2[..., 1] > .45)).astype(np.float32)
E2 = np.zeros_like(G2); r = np.random.default_rng(2)
ys, xs = np.where(road > 0)
for k in r.choice(len(ys), min(len(ys), 2600), replace=False):
    c = [rgb('#ffb060'), rgb('#ffd8a0'), rgb('#e8f0ff'), rgb('#ff4030'), rgb('#fff4e0')][r.choice(5, p=[.4, .25, .15, .08, .12])]
    cv2.circle(E2, (int(xs[k]), int(ys[k])), 1, tuple(float(v) for v in c * r.uniform(.4, 1)), -1)
for _ in range(900):
    c = [rgb('#ffc080'), rgb('#fff0d8'), rgb('#80c8ff'), rgb('#ff60a0')][r.choice(4, p=[.5, .35, .1, .05])]
    cv2.circle(E2, (int(r.integers(1024)), int(r.integers(1024))), int(r.integers(1, 3)), tuple(float(v) for v in c * r.uniform(.2, .9)), -1)
E2 = E2 + blur(E2, 5) * 1.5 + blur(road, 6)[..., None] * rgb('#ff9a40') * .10 + blur(pool, 2)[..., None] * rgb('#30d0e0') * .5
save(np.clip(E2, 0, 1), O + 'ground_e.webp', 78)

# ---------------------------------------------------------------- far views
def sky_key(a, lo=.10, hi=.2):
    """Alpha that removes clear blue sky."""
    b = a[..., 2] - a[..., 0]; return 1 - ss(lo, hi, b)

def mirrorless(a, f=160):
    n = a.shape[1] - f; t = ss(0, 1, np.linspace(0, 1, f)).astype(np.float32)[None, :, None]
    o = a[:, :n].copy(); o[:, :f] = a[:, n:] * (1 - t) + a[:, :f] * t; return o

# night valley: rows 300..720, horizon at 368
n = load(gen('pano_night'))[290:720]
n = mirrorless(n, 200); save(n, O + 'far_night.webp', 84)
# day valley
d = load(gen('pano_day'))[290:720]
al = sky_key(d, .2, .3); al = np.maximum.accumulate(ss(.3, .7, al), 0); al[85:] = 1
al = cv2.GaussianBlur(al, (0, 0), .8)
d = bleed(np.dstack([d, al])); d = mirrorless(d, 200); save(d, O + 'far_day.webp', 84)
# mountains
m = load(gen('range_day'))[270:600]
al = sky_key(m, .12, .26); al = np.maximum.accumulate(al, 0); al[120:] = 1; al = cv2.GaussianBlur(al, (0, 0), .8)
m = bleed(np.dstack([m, al])); m = mirrorless(m, 220); save(m, O + 'range.webp', 84)
record('city_tex')
