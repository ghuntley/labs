"""Surfaces, skies and effects for the worlds of Three Body. Writes games/three-body-problem/assets/trisolaris/.
<name>.webp albedo; <name>_n.webp normal X/Y + roughness; <name>_h.webp height, occlusion, mask.
Ground and rock come from CC0 Poly Haven scans, neutralised so that each set can colour them.
Masonry, carvings, alien panelling, the moon, smoke and flame are made here.
  $PY tests/three-body-problem/art/trisolaris_tex.py [name ...]"""
import json, os, sys, math
from urllib import request
import numpy as np, cv2
from PIL import Image, ImageDraw
from scipy.spatial import cKDTree

SRC = os.environ.get('AM_PH', '/tmp/am/ph')
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../games/three-body-problem/assets/trisolaris')
os.makedirs(SRC, exist_ok=True); os.makedirs(OUT, exist_ok=True)
f32 = np.float32


def get(url, path):
    if not os.path.exists(path):
        b = request.urlopen(request.Request(url, headers={'User-Agent': 'labs-three-body-problem/1.0'}), timeout=90).read()
        open(path, 'wb').write(b)
    return path


def scan(pid, S=1024):
    files = json.load(open(get(f'https://api.polyhaven.com/files/{pid}', f'{SRC}/{pid}.json')))
    def fetch(*keys):
        for k in keys:
            if k in files:
                f = files[k]['1k']; f = f.get('jpg') or f.get('png')
                im = Image.open(get(f['url'], f'{SRC}/{pid}_{k}' + os.path.splitext(f['url'])[1]))
                a = np.asarray(im).astype(f32)
                a /= 65535 if a.max() > 255 else 255
                return cv2.resize(a, (S, S), interpolation=cv2.INTER_AREA)
    g = lambda a: a if a is None or a.ndim == 2 else a[..., 0]
    return dict(c=fetch('Diffuse', 'diff')[..., :3], n=fetch('nor_gl')[..., :3] * 2 - 1, r=g(fetch('Rough', 'rough')), h=g(fetch('Displacement')), ao=g(fetch('AO')))


def save(a, name, q=80, size=None):
    a = np.clip(a, 0, 1).astype(f32)
    if size and size != a.shape[0]: a = cv2.resize(a, (size, size), interpolation=cv2.INTER_AREA)
    Image.fromarray((a * 255 + .5).astype(np.uint8)).save(f'{OUT}/{name}.webp', quality=q, method=6)


def blur(x, s):
    p = int(s * 3) + 1; x = x.astype(f32)
    pad = ((p, p), (p, p)) + ((0, 0),) * (x.ndim - 2)
    return cv2.GaussianBlur(np.pad(x, pad, mode='wrap'), (0, 0), s)[p:-p, p:-p]


def nrm(h, k=1.0):
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k
    n = np.dstack([-gx, gy, np.ones_like(h)]); return n / np.linalg.norm(n, axis=-1, keepdims=True)


def fbm(S, seed, beta=1.8, lo=2, hi=1e9):
    rng = np.random.default_rng(seed)
    f = np.fft.fftfreq(S) * S; fx, fy = np.meshgrid(f, f); r = np.hypot(fx, fy); r[0, 0] = 1
    amp = 1 / r ** (beta / 2 + .4); amp[r < lo] = 0; amp[r > hi] = 0
    z = np.fft.ifft2(np.fft.fft2(rng.standard_normal((S, S))) * amp).real
    return ((z - z.mean()) / z.std()).astype(f32)


def streak(S, seed, sx, sy):
    rng = np.random.default_rng(seed)
    f = np.fft.fftfreq(S) * S; fx, fy = np.meshgrid(f, f)
    amp = 1 / (1 + (fx / sx) ** 2 + (fy / sy) ** 2) ** 1.1; amp[0, 0] = 0
    z = np.fft.ifft2(np.fft.fft2(rng.standard_normal((S, S))) * amp).real
    return (z / z.std()).astype(f32)


def cells(S, n, seed, warp=None):
    rng = np.random.default_rng(seed); p = rng.random((n, 2)) * S
    y, x = np.mgrid[0:S, 0:S].astype(f32)
    if warp is not None: x, y = (x + warp[0]) % S, (y + warp[1]) % S
    d, i = cKDTree(p, boxsize=S).query(np.stack([x.ravel(), y.ravel()], 1) % S, 2)
    k = S / np.sqrt(n)
    return (d[:, 0].reshape(S, S) / k).astype(f32), ((d[:, 1] - d[:, 0]).reshape(S, S) / k).astype(f32), i[:, 0].reshape(S, S)


def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def lum(c): return c @ np.float32([.3, .59, .11])
def norm01(h, lo=1, hi=97): a, b = np.percentile(h, [lo, hi]); return np.clip((h - a) / (b - a), 0, 1).astype(f32)
def cav(h, k=1.6): S = h.shape[0]; return np.clip(1 - np.maximum(blur(h, S / 50) - h, 0) * k - (1 - h) * .2, 0, 1)
def mixn(a, b, k=1.0):
    n = a.copy(); n[..., :2] += b[..., :2] * k; return n / np.linalg.norm(n, axis=-1, keepdims=True)


def pack(name, c, n, r, h, ao=None, mask=None, s2=512):
    ao = cav(h) if ao is None else ao
    save(c, name, 78)
    save(np.dstack([n[..., 0] * .5 + .5, n[..., 1] * .5 + .5, r]), name + '_n', 78, s2)
    save(np.dstack([h, ao, np.ones_like(h) if mask is None else mask]), name + '_h', 78, s2)


def neutral(c, mean=.6, keep=.25, contrast=1.0):
    l = lum(c); m = l.mean()
    out = l[..., None] + (c - l[..., None]) * keep
    out = out - out.mean((0, 1)) + m
    return np.clip(mean + (out - m) / m * mean * contrast, 0, 1)


# ---------------------------------------------------------------- land
def land():
    """Three natural layers. Each: <n> = albedo (neutral), <n>_n = normal + height in B."""
    for name, pid, con in (('crust', 'mud_cracked_dry_03', 1.0), ('strata', 'marble_cliff_03', 1.0), ('scree', 'rock_boulder_cracked', 1.0)):
        s = scan(pid); c = neutral(s['c'], .62, .35, con)
        h = norm01(s['h'] - blur(s['h'], 90) * .6)
        if s['ao'] is not None: c = c * (.7 + .3 * s['ao'][..., None] / np.percentile(s['ao'], 95))
        save(c, name, 76)
        save(np.dstack([s['n'][..., 0] * .5 + .5, s['n'][..., 1] * .5 + .5, h]), name + '_n', 80, 512)
    # wind-rippled sand over scanned grit
    S = 1024; y, x = (np.mgrid[0:S, 0:S] + .5) / S
    s = scan('aerial_ground_rock', S); g = lum(s['c']); g = g / g.mean()
    w = fbm(S, 130, 2.6, 1); ph = (y * 14 + x * 3 + w * .5) % 1
    rip = np.where(ph < .7, ph / .7, (1 - ph) / .3); rip = blur(rip, 3) * (.4 + .6 * ss(-1, 1, fbm(S, 131, 2.4, 2)))
    h = norm01(rip + fbm(S, 132, 1.2, 60) * .04 + (g - 1) * .3)
    c = (.64 + (rip - .5) * .1 + (g - 1) * .25 + fbm(S, 133, 1, 80) * .015)[..., None] * np.ones(3, f32)
    n = mixn(nrm(h, 5), s['n'], .3)
    save(c, 'dune', 76); save(np.dstack([n[..., 0] * .5 + .5, n[..., 1] * .5 + .5, h]), 'dune_n', 80, 512)
    # broad variation: R fbm, G ridged, B cell edges
    S = 512
    a = fbm(S, 101, 2.4, 2); w = (fbm(S, 102, 2.2, 3) * 14, fbm(S, 103, 2.2, 3) * 14)
    rid = np.zeros((S, S), f32)
    for i, (lo, k) in enumerate(((3, 1), (7, .5), (15, .25), (31, .12))): rid += k * (1 - np.abs(fbm(S, 110 + i, 2, lo, lo * 3)))
    _, e, _ = cells(S, 70, 120, w)
    save(np.dstack([a * .18 + .5, norm01(rid), ss(0, .12, e)]), 'macro', 82)


# ---------------------------------------------------------------- masonry
def courses(S, rows, seed, wmin=.16, wmax=.34, vary=.25):
    """Tileable ashlar: returns distance to joint (px), block id, and per-block randoms."""
    rng = np.random.default_rng(seed)
    hs = 1 + rng.uniform(-vary, vary, rows); hs = np.round(hs / hs.sum() * S).astype(int); hs[-1] += S - hs.sum()
    D = np.zeros((S, S), f32); I = np.zeros((S, S), int); U = np.zeros((S, S), f32); V = np.zeros((S, S), f32)
    y0 = 0; k = 0
    for h in hs:
        ws = []
        while sum(ws) < S: ws.append(int(rng.uniform(wmin, wmax) * S))
        ws = np.array(ws) * S / sum(ws); edges = np.round(np.concatenate([[0], np.cumsum(ws)])).astype(int)
        off = int(rng.uniform(0, S))
        yy = np.arange(h)[:, None] + .5
        for a, b in zip(edges[:-1], edges[1:]):
            w = b - a; xx = np.arange(w)[None] + .5
            cols = (np.arange(a, b) + off) % S
            D[y0:y0 + h, cols] = np.minimum(np.minimum(xx, w - xx), np.minimum(yy, h - yy))
            I[y0:y0 + h, cols] = k; U[y0:y0 + h, cols] = xx / w; V[y0:y0 + h, cols] = yy / h; k += 1
        y0 += h
    return D, I, U, V, rng.random((k, 6)).astype(f32)


def detail(pid, S, I, R):
    """Scan detail shifted per block so that no two blocks match."""
    s = scan(pid, S); y, x = np.mgrid[0:S, 0:S]
    ox = (R[I, 0] * S).astype(int); oy = (R[I, 1] * S).astype(int)
    yy, xx = (y + oy) % S, (x + ox) % S
    return lum(s['c'])[yy, xx], s['n'][yy, xx], s['h'][yy, xx]


def ashlar():
    """Great hewn blocks of the pyramids: 6 m tile, six courses."""
    S = 1024
    D, I, U, V, R = courses(S, 6, 7, .2, .42)
    l, n, h0 = detail('rock_face', S, I, R)
    chip = fbm(S, 201, 1.8, 8) * 5 + fbm(S, 202, 2.4, 3) * 4
    d = D + chip
    bev = ss(2, 16 + R[I, 2] * 14, d)
    # each face bulges and tilts a little
    tilt = (U - .5) * (R[I, 3] - .5) * .25 + (V - .5) * (R[I, 4] - .5) * .25
    face = .72 + R[I, 5] * .16 + tilt + (norm01(h0) - .5) * .14
    h = np.clip(bev * face, 0, 1).astype(f32); h = blur(h, 1.0)
    N = mixn(nrm(h, 9), n, .7)
    tone = .82 + R[I, 1] * .3
    warm = (R[I, 3] - .5)[..., None] * np.float32([.08, 0, -.08])
    grain = (l / l.mean()) ** .8
    st = ss(.8, 2.6, streak(S, 203, 8, 1.5))
    c = (.6 * tone * grain * (.45 + .55 * ss(0, 10, d)) * (1 - st * .1))[..., None] * (1 + warm)
    c = c + (ss(14, 6, d) * ss(2, 6, d) * .05)[..., None]
    pack('ashlar', c, N, np.clip(.82 + (grain - 1) * .3 + (1 - bev) * .1, 0, 1), h, cav(h, 2.2))


def flags_():
    """Worn flagstones."""
    S = 1024
    D, I, U, V, R = courses(S, 4, 11, .2, .36, .15)
    l, n, h0 = detail('rock_face', S, I, R)
    d = D + fbm(S, 211, 1.8, 10) * 2.5
    bev = ss(1.5, 10, d)
    _, e, _ = cells(S, 14, 212, (fbm(S, 213, 2, 4) * 20, fbm(S, 214, 2, 4) * 20))
    crack = (1 - ss(0, .02, e)) * (R[I, 2] > .55)
    h = np.clip(bev * (.8 + R[I, 5] * .12 + (norm01(h0) - .5) * .08) - crack * .3, 0, 1).astype(f32)
    grain = (l / l.mean()) ** .6
    wear = ss(-.5, 1.5, fbm(S, 215, 2.4, 2))
    c = (.58 * (.85 + R[I, 1] * .25) * grain * (.5 + .5 * bev) * (1 - crack * .4) * (1 + wear * .08))[..., None] * (1 + (R[I, 3] - .5)[..., None] * np.float32([.06, 0, -.06]))
    pack('slabs', c, mixn(nrm(blur(h, 1), 6), n, .45), np.clip(.62 - wear * .12 + (1 - bev) * .2, 0, 1), h, cav(h, 2))


def checker():
    """Cathedral and palace floor: polished slabs of two stones."""
    S = 1024; y, x = (np.mgrid[0:S, 0:S] + .5) / S * 4
    u, v = (x + y), (x - y)
    i, j = np.floor(u), np.floor(v); fu, fv = u - i, v - j
    d = np.minimum(np.minimum(fu, 1 - fu), np.minimum(fv, 1 - fv)) * S / 4 / 1.41
    dark = ((i + j) % 2).astype(f32)
    w = fbm(S, 221, 2.2, 2)
    vein = 1 - ss(0, .08, np.abs(np.sin((x * .5 + y * .25 + w * .35) * math.pi * 2)))
    vein2 = 1 - ss(0, .05, np.abs(fbm(S, 222, 2.4, 4)))
    cloud = fbm(S, 223, 2.2, 3) * .06
    light = .62 + cloud - vein * .12 - vein2 * .06
    deep = .2 + cloud * .6 + vein * .14 + vein2 * .05
    bev = ss(1, 5, d)
    c = (light * (1 - dark) + deep * dark) * (.5 + .5 * bev)
    c = c[..., None] * np.where(dark[..., None] > 0, np.float32([.95, 1, 1.08]), np.float32([1.04, 1, .94]))
    h = (bev * .9 + .1 * (1 - vein2 * .3)).astype(f32)
    wear = ss(-.5, 1.5, fbm(S, 224, 2.4, 2))
    pack('checker', c, nrm(blur(h, 1), 2.5), np.clip(.28 + wear * .25 + (1 - bev) * .5, 0, 1), h, cav(h))


def canvas(S, bg=0):
    im = Image.new('L', (S, S), bg); return im, ImageDraw.Draw(im)


def arr(im): return np.asarray(im).astype(f32) / 255


def fret(d, x, y, s, w, fill=255):
    """A squared thunder spiral (leiwen)."""
    p = [(0, 1), (0, 0), (1, 0), (1, .8), (.25, .8), (.25, .25), (.75, .25), (.75, .55), (.5, .55), (.5, .45)]
    d.line([(x + a * s, y + b * s) for a, b in p], fill=fill, width=w, joint='curve')


def frieze():
    """Carved bands, 1024 square in four rows: thunder fret, taotie masks, trigrams, dentils and scales."""
    S = 1024; im, d = canvas(S, 60)
    # row 0: fret
    d.rectangle([0, 0, S, 22], 230); d.rectangle([0, 234, S, 256], 230)
    for i in range(8):
        x = i * 128; fret(d, x + 14, 78, 100, 14, 220)
        for k in range(4): d.ellipse([x + 10 + k * 32, 40, x + 26 + k * 32, 56], 220); d.ellipse([x + 10 + k * 32, 200, x + 26 + k * 32, 216], 220)
    # row 1: taotie masks
    y = 256; d.rectangle([0, y, S, y + 16], 230); d.rectangle([0, y + 240, S, y + 256], 230)
    for m in range(2):
        cx = m * 512 + 256
        d.rectangle([cx - 9, y + 30, cx + 9, y + 226], 245)
        for s in (1, -1):
            P = lambda a, b: (cx + s * a, y + b)
            d.polygon([P(20, 60), P(150, 70), P(190, 120), P(170, 200), P(90, 215), P(60, 180), P(20, 190)], 150)
            ex, ey = P(85, 135); d.ellipse([ex - 34, ey - 24, ex + 34, ey + 24], 235); d.ellipse([ex - 13, ey - 13, ex + 13, ey + 13], 90)
            d.line([P(40, 100), P(90, 92), P(140, 108)], 230, 12)
            d.line([P(60, 62), P(70, 36), P(170, 34), P(215, 60), P(215, 110), P(200, 110)], 215, 14, joint='curve')
            d.line([P(30, 205), P(60, 225), P(150, 228)], 210, 10)
            d.line([P(200, 140), P(240, 140), P(240, 220), P(205, 220), P(205, 170), P(222, 170)], 200, 9)
            d.line([P(120, 170), P(150, 160), P(150, 190), P(125, 190)], 215, 8)
    # row 2: trigrams in roundels between suns
    y = 512; d.rectangle([0, y, S, y + 18], 230); d.rectangle([0, y + 238, S, y + 256], 230)
    for i in range(4):
        cx, cy = i * 256 + 128, y + 128
        d.ellipse([cx - 100, cy - 100, cx + 100, cy + 100], 220); d.ellipse([cx - 86, cy - 86, cx + 86, cy + 86], 70)
        code = [7, 2, 5, 0][i]
        for b in range(3):
            by = cy - 48 + b * 38
            if code >> b & 1: d.rectangle([cx - 52, by, cx + 52, by + 22], 235)
            else: d.rectangle([cx - 52, by, cx - 10, by + 22], 235); d.rectangle([cx + 10, by, cx + 52, by + 22], 235)
        for o in (-S, 0, S):
            bx = i * 256 + o
            d.polygon([(bx, cy - 70), (bx + 24, cy), (bx, cy + 70), (bx - 24, cy)], 200)
    # row 3: dentils over scales
    y = 768; d.rectangle([0, y, S, y + 20], 240)
    for i in range(16): d.rectangle([i * 64 + 10, y + 30, i * 64 + 50, y + 90], 225)
    d.rectangle([0, y + 100, S, y + 116], 240)
    for r in range(3):
        for i in range(-1, 17):
            cx, cy = i * 64 + (r % 2) * 32, y + 130 + r * 36
            d.pieslice([cx - 32, cy - 40, cx + 32, cy + 40], 0, 180, 200 - r * 10); d.pieslice([cx - 22, cy - 30, cx + 22, cy + 30], 0, 180, 120)
    d.rectangle([0, y + 240, S, S], 240)
    h = arr(im); s = scan('rock_face', S)
    wear = fbm(S, 231, 2.0, 6)
    h = np.clip(blur(h, 2.2) - np.maximum(wear - 1.2, 0) * .25 + (norm01(s['h']) - .5) * .1, 0, 1)
    l = lum(s['c']); grain = (l / l.mean()) ** .6
    c = (.62 * grain * (.45 + .55 * ss(.2, .9, h)))[..., None] * np.ones(3, f32)
    pack('frieze', c, mixn(nrm(blur(h, 1.2), 8), s['n'], .35), np.clip(.85 - h * .15, 0, 1), h, cav(h, 2))


def glyphs():
    """Columns of invented seal-script signs cut into a slab."""
    S = 1024; im, d = canvas(S, 255); rng = np.random.default_rng(5)
    for col in range(8):
        x0 = col * 128; d.line([(x0, 0), (x0, S)], 90, 5)
        for row in range(8):
            y0 = row * 128; g = lambda: (x0 + 30 + rng.integers(0, 5) * 17, y0 + 26 + rng.integers(0, 5) * 19)
            kind = rng.integers(0, 4)
            cx, cy = x0 + 64, y0 + 64
            if kind == 0: d.ellipse([cx - 26, cy - 30, cx + 26, cy + 22], outline=0, width=7); d.ellipse([cx - 6, cy - 10, cx + 6, cy + 2], 0)
            elif kind == 1: d.arc([cx - 34, cy - 30, cx + 34, cy + 40], 180, 360, 0, 7); d.line([(cx - 34, cy + 5), (cx + 34, cy + 5)], 0, 7)
            elif kind == 2: d.line([(cx, cy - 38), (cx, cy + 38)], 0, 7); d.line([(cx - 26, cy - 20), (cx, cy), (cx + 26, cy - 20)], 0, 7)
            else: d.rectangle([cx - 24, cy - 32, cx + 24, cy + 30], outline=0, width=7)
            for _ in range(3):
                a = g(); b = (a[0] + int(rng.integers(-2, 3)) * 14, a[1]) if rng.random() < .5 else (a[0], a[1] + int(rng.integers(-2, 3)) * 14)
                d.line([a, b], 0, 6)
    s = scan('rock_face', S); l = lum(s['c'])
    h = np.clip(blur(arr(im), 1.6) * .8 + .1 + (norm01(s['h']) - .5) * .15, 0, 1)
    c = (.6 * (l / l.mean()) ** .7 * (.4 + .6 * ss(.2, .85, h)))[..., None] * np.ones(3, f32)
    pack('glyphs', c, mixn(nrm(h, 6), s['n'], .4), np.full_like(h, .8), h, cav(h, 2))


# ---------------------------------------------------------------- Trisolaris
def tri_panels(S, n):
    """Triangular lattice: distance to edge in px, cell id, barycentric-ish coords."""
    y, x = (np.mgrid[0:S, 0:S] + .5) / S
    rows = n; cols = n
    v = y * rows; r = np.floor(v); fv = v - r
    u = x * cols + (r % 2) * .5; c = np.floor(u); fu = u - c
    # each cell holds an up triangle in the middle and halves of down triangles
    half = np.abs(fu - .5) * 2; up = half < fv
    side = np.where(up, 0, np.where(fu < .5, 0, 1))
    cid = ((r % rows) * 1000 + ((c + side) % cols) * 2 + up).astype(int)
    cw, ch = S / cols, S / rows
    k = ch / math.hypot(cw / 2, ch)
    dslant = np.abs(half - fv) * cw / 2 * k
    dbase = np.where(up, (1 - fv) * ch, fv * ch)
    return np.minimum(dslant, dbase).astype(f32), cid, fu, fv


def alloy():
    """Triangular plates of brushed alloy with inset lines; mask in B carries light seams."""
    S = 1024; d, cid, fu, fv = tri_panels(S, 4)
    rng = np.random.default_rng(3); R = rng.random(5000).astype(f32)[cid]; R2 = rng.random(5000).astype(f32)[cid]
    bev = ss(1.5, 9, d)
    inner = (1 - ss(1, 3.5, np.abs(d - 26))) * (R > .45)
    y, x = np.mgrid[0:S, 0:S]
    ribs = (np.sin(y * math.pi / 6) * .5 + .5) * (R < .2) * ss(18, 24, d)
    h = np.clip(bev * (.85 + R2 * .1) - inner * .35 - ribs * .2, 0, 1).astype(f32)
    brush = streak(S, 301, 1.5, 60) * .025
    c = (.56 + (R2 - .5) * .12 + brush - (R < .2) * .12) * (.35 + .65 * bev) * (1 - inner * .4) * (1 - ribs * .3)
    c = c[..., None] * np.float32([.96, 1, 1.05])
    seam = (1 - ss(1, 4, np.abs(d - 26))) * (R > .8)
    pack('alloy', c, nrm(blur(h, 1), 4), np.clip(.32 + R2 * .18 + brush * 3 + (1 - bev) * .3, 0, 1), h, cav(h), seam.astype(f32))


def deck():
    """Dark polished floor of long chevron slabs."""
    S = 1024; y, x = (np.mgrid[0:S, 0:S] + .5) / S
    u = x * 4; v = y * 8 + np.abs((u % 2) - 1) * 1.0
    fu, fv = u % 1, v % 1
    d = np.minimum(np.minimum(fu, 1 - fu) * S / 4, np.minimum(fv, 1 - fv) * S / 8 * .9)
    cid = (np.floor(u) * 8 + np.floor(v) % 8).astype(int); R = np.random.default_rng(9).random(64).astype(f32)[cid]
    bev = ss(1, 5, d); grain = fbm(S, 311, 1.6, 20) * .02 + fbm(S, 312, 2.4, 2) * .03
    c = ((.42 + R * .1 + grain) * (.4 + .6 * bev))[..., None] * np.float32([.95, 1, 1.06])
    h = (bev * .9 + .05).astype(f32)
    pack('deck', c, nrm(blur(h, 1), 3), np.clip(.3 + R * .12 + grain * 3 + (1 - bev) * .4, 0, 1), h, cav(h))


# ---------------------------------------------------------------- sky
def moon():
    """The torn companion of Trisolaris: R albedo, G/B slope. Folded ranges like wood grain, a great rift."""
    S = 1024; y, x = (np.mgrid[0:S, 0:S] + .5) / S * 2 - 1
    w1, w2 = fbm(S, 401, 2.6, 1), fbm(S, 402, 2.6, 1)
    flow = x * 1.3 + y * .6 + w1 * .45 + w2 * .2
    grain = np.zeros_like(x)
    for k, a in ((5, 1), (11, .6), (23, .35), (47, .2)): grain += a * (1 - np.abs(np.sin(flow * k + fbm(S, 410 + k, 2, 3) * .5))) ** 3
    land_ = ss(-.6, .5, fbm(S, 403, 2.6, 1))
    rid = np.zeros_like(x)
    for i, (lo, a) in enumerate(((4, 1), (9, .55), (19, .3), (40, .16), (80, .08))): rid += a * (1 - np.abs(fbm(S, 420 + i, 2, lo, lo * 2.5)))
    h = (grain * .5 + rid * .5) * (.25 + land_ * .9)
    # rift
    rift = np.abs(y - .25 * np.sin(x * 2.2) - .15 - x * .35 + fbm(S, 404, 2, 4) * .03)
    h -= (1 - ss(0, .05, rift)) * 1.2
    rng = np.random.default_rng(8)
    for _ in range(90):
        cx, cy = rng.uniform(-1, 1, 2); r = .012 + rng.random() ** 4 * .12
        q = np.hypot(x - cx, y - cy) / r
        h += (np.where(q < 1, (q * q - 1) * .8, 0) + np.exp(-((q - 1) / .18) ** 2) * .35) * min(1, r * 25)
    h = h.astype(f32)
    alb = .5 + land_ * .22 + (h - h.mean()) * .12 + fbm(S, 405, 1.8, 8) * .04 - (1 - ss(0, .04, rift)) * .25
    n = nrm(cv2.GaussianBlur(h, (0, 0), 1.0), 5)
    save(np.dstack([alb, n[..., 0] * .5 + .5, n[..., 1] * .5 + .5]), 'moon', 85)


def skyfx():
    """R billows, G wisps, B granulation."""
    S = 512
    w = (fbm(S, 501, 2.2, 2) * 30, fbm(S, 502, 2.2, 2) * 30)
    b = np.zeros((S, S), f32)
    for i, (n, a) in enumerate(((24, 1), (90, .55), (360, .3), (1400, .15))):
        c, _, _ = cells(S, n, 510 + i, (w[0] * a, w[1] * a)); b += a * (1 - np.clip(c, 0, 1.2))
    b = b / b.std() * .6 + fbm(S, 503, 2.6, 2) * .8; b = (b - b.mean()) / b.std()
    y, x = np.mgrid[0:S, 0:S].astype(f32)
    wisp = cv2.remap(np.tile(streak(S, 504, 1.5, 10), (1, 1)), (x + w[0] * 1.5) % S, (y + w[1] * 1.5) % S, cv2.INTER_LINEAR, borderMode=cv2.BORDER_WRAP)
    wisp = wisp + fbm(S, 505, 2, 6) * .5
    c, e, _ = cells(S, 500, 506, (fbm(S, 507, 2, 8) * 4, fbm(S, 508, 2, 8) * 4))
    g = ss(0, .35, e) * (.7 + .3 * (1 - c)) + fbm(S, 509, 2, 4) * .15
    save(np.dstack([b * .17 + .5, wisp / wisp.std() * .17 + .5, g]), 'skyfx', 85)


# ---------------------------------------------------------------- effects
def smoke():
    """2x2 billowing puffs: R density, G/B the way the surface leans, for lighting in the shader."""
    P = 256; out = np.zeros((P * 2, P * 2, 3), f32)
    y, x = (np.mgrid[0:P, 0:P] + .5) / P * 2 - 1
    for i in range(4):
        rng = np.random.default_rng(600 + i); H = np.zeros((P, P), f32)
        for k in range(46):
            a = rng.uniform(0, 6.283); r = rng.uniform(0, .55) ** 1.0 if k else 0
            s = (.42 if k == 0 else rng.uniform(.12, .3)) * (1 - r * .5)
            cx, cy = math.cos(a) * r, math.sin(a) * r
            q = np.clip(1 - ((x - cx) ** 2 + (y - cy) ** 2) / s ** 2, 0, 1)
            H = np.maximum(H, np.sqrt(q) * s * (1.6 - r))
        w1, w2 = fbm(P, 610 + i, 1.8, 3), fbm(P, 620 + i, 1.8, 3)
        yy, xx = np.mgrid[0:P, 0:P].astype(f32)
        H = cv2.remap(H, xx + w1 * 7, yy + w2 * 7, cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT)
        H = np.clip(H / H.max() + fbm(P, 630 + i, 1.6, 8) * .05 * (H > .02), 0, 1)
        rad = np.hypot(x, y)
        dens = ss(0, .8, cv2.GaussianBlur(H, (0, 0), 2.5)) * ss(1, .75, rad)
        gy, gx = np.gradient(cv2.GaussianBlur(H, (0, 0), 5))
        nx, ny = np.clip(-gx * 25 + x * .6, -1, 1), np.clip(-gy * 25 + y * .6, -1, 1)
        out[(i // 2) * P:(i // 2 + 1) * P, (i % 2) * P:(i % 2 + 1) * P] = np.dstack([dens, nx * .5 + .5, ny * .5 + .5])
    save(out, 'smoke', 85)


def flame():
    """Tileable turbulence for fire: R licking tongues, G fine licks, B broad sway."""
    S = 256
    y, x = np.mgrid[0:S, 0:S].astype(f32)
    w1, w2 = fbm(S, 701, 2.6, 2, 12), fbm(S, 702, 2.6, 2, 12)
    def lick(seed, sx, sy, k, hi):
        t = streak(S, seed, sx, sy); t = blur(t, hi); t /= t.std()
        t = cv2.remap(t, (x + w1 * k) % S, (y + w2 * k) % S, cv2.INTER_LINEAR, borderMode=cv2.BORDER_WRAP)
        return (t - t.mean()) / t.std()
    a = lick(703, 5, 1.6, 9, 3.0) * .8 + fbm(S, 704, 2.6, 3, 24) * .5
    b = lick(705, 11, 4, 6, 1.6) * .8 + fbm(S, 706, 2.4, 8, 48) * .4
    a /= a.std(); b /= b.std()
    save(np.dstack([a * .18 + .5, b * .18 + .5, w1 * .18 + .5]), 'flame', 88)


JOBS = dict(land=land, ashlar=ashlar, slabs=flags_, checker=checker, frieze=frieze, glyphs=glyphs, alloy=alloy, deck=deck, moon=moon, skyfx=skyfx, smoke=smoke, flame=flame)
if __name__ == '__main__':
    for j in sys.argv[1:] or JOBS: JOBS[j](); print(j, flush=True)
