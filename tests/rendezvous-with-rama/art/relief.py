# python3 relief.py <outdir> [ground] [layers] [wear] [decals]
# Relief for parallax occlusion mapping, surface imperfections and decals.
#   <name>.webp    albedo of a ground surface
#   <name>_h.webp  height (1 = top), roughness, wear mask. The game derives normals and occlusion from the height.
#   relief.webp    4 x 4 sheet of model relief: normal xy + height
#   reliefm.webp   the same layers: tone, roughness shift, cavity occlusion
#   wear.webp      scratches, smudges, run-off streaks
#   decals.webp    4 x 4 sheet of decals (RGBA); decals_n.webp their normal xy + roughness
import sys, os, math
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage
from fetch import ph
from noise import spectral, worley, norm01, to8, normal_map, warp

out = sys.argv[1]; os.makedirs(out, exist_ok=True)
which = sys.argv[2:] or ['ground', 'layers', 'wear', 'decals']

def save(a, name, q=86):
    p = os.path.join(out, name); Image.fromarray(to8(a)).save(p, quality=q, method=6); print(name, os.path.getsize(p) // 1024, 'KB', flush=True)
def load(p, n=1024): return np.asarray(Image.open(p).convert('RGB').resize((n, n), Image.LANCZOS)).astype(np.float32) / 255
def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def lum(c): return c @ np.array([.3, .59, .11], np.float32)
def blur(a, s): return ndimage.gaussian_filter(a, s, mode='wrap')
def zs(a): return (a - a.mean()) / (a.std() + 1e-5)
def grid(n): y, x = (np.mgrid[0:n, 0:n] + .5) / n; return x.astype(np.float32), y.astype(np.float32)
def scan(src, n=1024, hp=None):
    """Colour, height, roughness, occlusion and normal of a scanned surface."""
    f = ph(src); c = load(f['diff'], n); arm = load(f['arm'], n); h = lum(load(f['disp'], n)); nm = load(f['nor'], n)
    if hp: h = h - blur(h, n * hp)
    return dict(c=c, h=norm01(h, .5, 99.5), r=norm01(arm[..., 1], 2, 98), ao=arm[..., 0], nm=nm)

def cavity(h, n=None):
    """Occlusion of hollows from the height field at three scales."""
    n = n or h.shape[0]; o = np.zeros_like(h)
    for s, k in ((n / 256, 1.6), (n / 64, 1.4), (n / 16, 1.0)): o += np.maximum(blur(h, s) - h, 0) * k
    return np.clip(1 - o, .15, 1)
def crest(h):
    n = h.shape[0]; return np.clip((h - blur(h, n / 96)) * 5, 0, 1)

def normals(h, depth, extra=None):
    """Normal map of a height field whose full range is `depth` tile widths."""
    n = h.shape[0]; nm = normal_map(h * depth * n, 1.0) * 2 - 1
    if extra is not None:
        e, k = extra; nm[..., :2] += (e[..., :2] * 2 - 1) * k; nm /= np.linalg.norm(nm, axis=-1, keepdims=True)
    return nm * .5 + .5

# ------------------------------------------------------------ drawing helpers on a wrapping tile
class Tile:
    def __init__(s, n, base=.8, seed=0):
        s.n = n; s.h = np.full((n, n), base, np.float32); s.t = np.zeros((n, n), np.float32); s.r = np.zeros((n, n), np.float32)
        s.g = np.random.default_rng(seed); s.x, s.y = grid(n)
    def win(s, cx, cy, rx, ry):
        """Wrapped window around a point: index pair and offsets in tile units."""
        n = s.n; ix = np.arange(int((cx - rx) * n) - 2, int((cx + rx) * n) + 3); iy = np.arange(int((cy - ry) * n) - 2, int((cy + ry) * n) + 3)
        dx = (ix + .5) / n - cx; dy = (iy + .5) / n - cy
        return np.ix_(iy % n, ix % n), *np.meshgrid(dx.astype(np.float32), dy.astype(np.float32))
    def rect(s, cx, cy, w, h, rad=0.):
        I, dx, dy = s.win(cx, cy, w / 2 + .02, h / 2 + .02)
        qx, qy = np.abs(dx) - w / 2 + rad, np.abs(dy) - h / 2 + rad
        d = np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0) - rad
        return I, d, dx, dy
    def disc(s, cx, cy, r):
        I, dx, dy = s.win(cx, cy, r + .02, r + .02); return I, np.hypot(dx, dy) - r, dx, dy
    def put(s, I, d, level, bev=.006, tone=None, rough=None, mode='set'):
        k = ss(0, -bev, d); cur = s.h[I]
        new = cur * (1 - k) + level * k if mode == 'set' else cur + level * k
        s.h[I] = new
        if tone is not None: s.t[I] = s.t[I] * (1 - k) + tone * k
        if rough is not None: s.r[I] = s.r[I] * (1 - k) + rough * k
    def groove(s, I, d, w=.004, depth=.3):
        s.h[I] = s.h[I] - depth * ss(w * 1.8, w * .4, np.abs(d))
    def bolt(s, cx, cy, r=.006, up=.12):
        I, d, dx, dy = s.disc(cx, cy, r); q = np.clip(1 + d / r, 0, 1)
        s.h[I] = s.h[I] + up * np.sqrt(np.clip(1 - q * q, 0, 1)) - up * .5 * ss(r * .6, 0, np.abs(d - r * .3))
        s.r[I] = np.where(d < 0, -.2, s.r[I])

def split(g, x0, y0, x1, y1, k, lo=.12, stop=.3, depth=5):
    w, h = x1 - x0, y1 - y0
    if k >= depth or (k > 1 and g.random() < stop) or max(w, h) < lo * 2:
        yield x0, y0, x1, y1; return
    f = g.uniform(.35, .65)
    if w > h: m = x0 + w * f; yield from split(g, x0, y0, m, y1, k + 1, lo, stop, depth); yield from split(g, m, y0, x1, y1, k + 1, lo, stop, depth)
    else: m = y0 + h * f; yield from split(g, x0, y0, x1, m, k + 1, lo, stop, depth); yield from split(g, x0, m, x1, y1, k + 1, lo, stop, depth)

def vents(T, cx, cy, w, h, k=6, depth=.35):
    I, d, dx, dy = T.rect(cx, cy, w, h, .004)
    sl = (dy / h + .5) * k; f = sl - np.floor(sl)
    inside = ss(0, -.004, d)
    T.h[I] = T.h[I] - inside * depth * ss(0, .25, f) * (1 - .6 * f)
    T.t[I] = T.t[I] - inside * .25 * ss(0, .3, f)

# ------------------------------------------------------------ ground surfaces
def ground(name, c, h, r, wear=None, ao=None, n=1024, fine=.0):
    h = np.asarray(h, np.float32)
    if fine: h = h + fine * np.clip(zs(lum(c) - blur(lum(c), 6)), -3, 3)  # grain the scan's height misses
    h = np.clip(h, 0, 1)
    w = np.clip(crest(h) if wear is None else wear, 0, 1)
    if ao is not None: c = c * (.75 + .25 * ao)[..., None]
    d = np.dstack([h, np.clip(r, 0, 1), w])
    if n != h.shape[0]:
        c, d = [np.asarray(Image.fromarray(to8(q)).resize((n, n), Image.LANCZOS)).astype(np.float32) / 255 for q in (c, d)]
    save(c, name + '.webp', 82); save(d, name + '_h.webp', 80)

def neutral(c, target, contrast, grey=.9, h=None, flat=.6):
    n = c.shape[0]; l = lum(c); b = blur(l, n / 10); c = c * ((l.mean() / np.maximum(b, .02)) ** flat)[..., None]
    l = lum(c)[..., None]; c = c * (1 - grey) + l * grey; l = lum(c)
    z = zs(l) * .75 + (zs(h) * .45 if h is not None else 0)
    ch = np.clip(ndimage.uniform_filter(c / np.maximum(l, .02)[..., None], (3, 3, 1)), .5, 1.6)
    return ch * (target * np.clip(1 + contrast * z, .4, 1.8))[..., None]
def g3(a): return np.dstack([a, a, a])

def slabs(n, nx, ny, seed, gap=.004, bev=.012, stagger=.5, tilt=.08, chip=.5):
    """Fitted slabs: height, per-slab random values and distance to the joint."""
    g = np.random.default_rng(seed); x, y = grid(n)
    row = np.floor(y * ny).astype(int); xs = x * nx + (row % 2) * stagger; col = np.floor(xs).astype(int) % nx
    fx, fy = xs % 1, (y * ny) % 1
    R = g.random((ny, nx, 4)).astype(np.float32)[row, col]
    d = np.minimum(np.minimum(fx, 1 - fx) / nx, np.minimum(fy, 1 - fy) / ny)
    d = d - chip * .006 * np.maximum(spectral(n, 2.2, seed + 1, lo=12), 0) * ss(.2, 1.2, spectral(n, 2.4, seed + 2, lo=4))
    h = ss(gap * .5, gap + bev, d) * (.85 + tilt * (R[..., 0] - .5) * 2 + tilt * ((fx - .5) * (R[..., 1] - .5) + (fy - .5) * (R[..., 2] - .5)) * 2)
    return h, R, d

if 'ground' in which:
    n = 1024; x, y = grid(n)
    # The plain: hard, nearly smooth, with sparse fine pitting and long faint machining.
    S = scan('concrete_floor_worn_001', n, .08); P = scan('scuffed_cement', n, .06)
    d1, _, pid = worley(n, 64, 103); pick = (np.random.default_rng(104).random(64 * 64) < .06)[pid]
    pits = ss(.28, .05, d1) * pick
    turn = spectral(n, 2.4, 102, lo=6, hi=90, aniso=(10, 1))
    swell = spectral(n, 3, 105, lo=2, hi=10)
    soft = lambda a: np.tanh(zs(a) * .6) * .5
    h = .8 + soft(blur(S['h'], 2.5)) * .12 + soft(blur(P['h'], 3)) * .12 + swell * .04 - pits * .3 + turn * .025
    c = neutral(S['c'], .5, .10, .9, S['h']) * (1 - .08 * pits)[..., None]
    c = .5 + np.tanh((c - .5) / .07) * .07  # tame the strongest scuffs
    ground('plain', c, h, .4 + .28 * S['r'] + pits * .15)
    # Town floors: broad fitted plates over worn concrete, with fine seams.
    S = scan('hangar_concrete_floor', n, .1); D = scan('concrete_floor_damaged_01', n, .1)
    sh, R, d = slabs(n, 2, 2, 111, gap=.0015, bev=.005, stagger=.5, tilt=.05, chip=.4)
    face = .85 + (blur(S['h'], 1.5) - .5) * .2 + (blur(D['h'], 2) - .5) * .15
    h = .35 + (sh / .85) * (face - .35)
    c = neutral(S['c'], .5, .12, .85, S['h']) * (.96 + .08 * R[..., 3])[..., None] * (.72 + .28 * ss(0, .5, sh))[..., None]
    ground('worn', c, h, .42 + .32 * S['r'] + (R[..., 3] - .5) * .1)
    # Cliff and pit walls.
    S = scan('rock_face_03', n, .15)
    ground('rock', neutral(S['c'], .32, .3, .75, S['h']), S['h'], .5 + .4 * S['r'], ao=S['ao'], fine=.02)
    S = scan('farm_soil', n, .15)
    ground('soil', neutral(S['c'], .25, .26, .3, S['h']), blur(S['h'], 2.5), .82 + .18 * S['r'], ao=S['ao'])
    S = scan('coast_sand_03', n, .1)
    ground('sand', neutral(S['c'], .55, .14, .4, S['h']), S['h'], .7 + .3 * S['r'], ao=S['ao'], n=512)
    S = scan('moon_01', n, .2)
    ground('regolith', neutral(S['c'], .45, .14, 1, S['h']), S['h'], .85 + .15 * S['r'], ao=S['ao'], n=512)
    S = scan('metal_plate_02', n, .2)
    ground('plate', neutral(S['c'], .45, .12, .9, S['h']), S['h'], .3 + .3 * S['r'], ao=S['ao'], n=512)
    # Stair treads: one dressed mass with a fine grip texture and a rare hairline seam.
    S = scan('scuffed_cement', n, .06); P = scan('chipped_concrete', n, .04)
    sh, R, d = slabs(n, 1, 2, 121, gap=.0012, bev=.004, stagger=0, tilt=.03, chip=.3)
    grip = spectral(n, 3, 122, lo=40, hi=110)
    h = .5 + (sh / .85) * (.35 + (blur(P['h'], 3) - .5) * .15) + grip * .02
    c = neutral(S['c'], .5, .08, .9, P['h']) * (.97 + .06 * R[..., 3])[..., None] * (.8 + .2 * ss(0, .5, sh))[..., None]
    ground('tread', c, h, .45 + .28 * S['r'] + grip * .02)
    # Ice: pressure ridges, cracks and frost.
    w1 = spectral(n, 2.5, 51, lo=3); w2 = spectral(n, 2.5, 52, lo=3)
    d1, d2, i1 = worley(n, 7, 53); e1, e2, _ = worley(n, 19, 54)
    k1 = warp(1 - ss(0, .05, d2 - d1), w1 * 12, w2 * 12); k2 = warp(1 - ss(0, .05, e2 - e1), w2 * 8, w1 * 8) * ss(0, 1, w1)
    frost = norm01(spectral(n, 2.6, 55, lo=2)); Sn = scan('snow_02', n, .1)
    cellv = warp(np.random.default_rng(57).random(49).astype(np.float32)[i1], w1 * 12, w2 * 12)
    fr = ss(.5, .85, frost)
    h = .6 + (cellv - .5) * .25 - k1 * .45 - k2 * .15 + fr * (.1 + .2 * Sn['h']) + spectral(n, 2.5, 56, lo=4) * .03
    ice = .62 + .2 * frost + .25 * k1 + .15 * k2
    ground('ice', np.dstack([ice * .88, ice * .96, ice * 1.04]), blur(h, 1), .12 + .45 * fr + .3 * k1)
    # The chequerboard of the southern continent.
    # hexagonal tiles
    nx, ny = 6, 7; best = np.full((n, n), 9.); sec = best.copy(); idm = np.zeros((n, n), int)
    for j in range(ny):
        for i in range(nx):
            cx, cy = (i + .5 * (j % 2)) / nx, j / ny
            dx = (x - cx + .5) % 1 - .5; dy = (y - cy + .5) % 1 - .5; dd = np.hypot(dx, dy * 1.0)
            cl = dd < best; sec = np.where(cl, best, np.minimum(sec, dd)); idm = np.where(cl, j * nx + i, idm); best = np.where(cl, dd, best)
    e = (sec - best) * .5; g = np.random.default_rng(131); hue = g.permutation((np.arange(nx * ny) + g.random(nx * ny)) / (nx * ny))[idm]; lv = g.random(nx * ny)[idm]
    col = .5 + .5 * np.cos(6.283 * (hue[..., None] + np.array([0, .33, .67])))
    col = col * .8 + .1; glaze = norm01(spectral(n, 3, 132, lo=3, hi=16))
    top = ss(.001, .005, e); h = .4 + top * (.44 + .06 * lv + .06 * ss(.005, .04, e))
    c = (col * (.92 + .12 * glaze[..., None])) * (.3 + .7 * ss(0, .6, top))[..., None]
    ground('hex', c, h, .16 + .12 * glaze + (1 - top) * .6, wear=hue, n=512)
    # woven wire
    k = 16; u, v = x * k, y * k; iu, iv = np.floor(u), np.floor(v); fu, fv = u - iu - .5, v - iv - .5
    prof = lambda f: np.sqrt(np.clip(1 - (f / .4) ** 2, 0, 1))
    ph_u = np.cos(np.pi * (u - .5) + np.pi * iv); ph_v = -np.cos(np.pi * (v - .5) + np.pi * iu)
    hu = np.where(prof(fv) > 0, .5 + .25 * ph_u + .25 * prof(fv), 0); hv = np.where(prof(fu) > 0, .5 + .25 * ph_v + .25 * prof(fu), 0)
    strand = .01 * np.sin((u + v) * 20)
    h = np.maximum(hu, hv); over = (hu > hv).astype(np.float32)
    tarn = norm01(spectral(n, 2.4, 141, lo=3))
    c = (np.array([.62, .48, .32]) * over[..., None] + np.array([.72, .64, .52]) * (1 - over[..., None])) * (.7 + .4 * tarn[..., None]) * (.3 + .7 * ss(0, .5, h))[..., None]
    ground('weave', c, blur(h + strand * (h > 0), 1), .28 + .3 * tarn, wear=over, n=512)
    # sponge
    S = scan('coral_ground_02', n, .1); a1, _, _ = worley(n, 14, 151); a2, _, _ = worley(n, 31, 152)
    holes = np.minimum(ss(.15, .5, a1 + .15 * spectral(n, 2, 153, lo=10)), ss(.1, .4, a2 + .1 * spectral(n, 2, 154, lo=20)) * .5 + .5)
    h = holes * (.6 + .4 * S['h'])
    c = np.array([.62, .55, .38]) * (.35 + .75 * h[..., None]) * (.85 + .3 * norm01(lum(S['c']))[..., None])
    ground('sponge', c, h, .85 + .15 * S['r'], n=512)
    # furrowed earth
    # ploughed along v, to follow the ridges of the mesh
    F = scan('farm_soil', n, .1)
    wob = spectral(n, 3, 171, lo=2, hi=12) * .06; drag = spectral(n, 2.4, 172, lo=8, hi=120, aniso=(1, 8))
    ridge = .5 + .5 * np.cos(2 * np.pi * (x * 6 + wob))
    clod = 1 - ss(0, .6, worley(n, 40, 173)[0])
    h = norm01(ridge ** .8 * .7 + blur(F['h'], 2) * .25 + clod * .08 + drag * .02)
    c = neutral(F['c'], .3, .28, .5, h) * (.8 + .3 * ridge)[..., None]
    ground('furrow', c, blur(h, 2), .78 + .22 * F['r'] - (1 - ridge) * .1, ao=F['ao'], n=512)
    # dark fitted plating of the southern cliff
    sh, R, d = slabs(n, 2, 4, 161, gap=.002, bev=.005, stagger=.5, tilt=.1, chip=0)
    M_ = scan('blue_metal_plate', n); st = norm01(spectral(n, 2.2, 162, lo=4, aniso=(1, 8)))
    ground('slab', g3(.5 * (.9 + .2 * R[..., 3]) * (.9 + .2 * st) * (.5 + .5 * ss(0, .5, sh))), sh, .25 + .3 * st * M_['r'] + .1 * R[..., 3], n=512)

# ------------------------------------------------------------ model relief
def L_hull(n):
    T = Tile(n, .45, 1); g = T.g
    for x0, y0, x1, y1 in split(g, 0, 0, 1, 1, 0, .14, .3, 5):
        cx, cy, w, h = (x0 + x1) / 2, (y0 + y1) / 2, x1 - x0, y1 - y0
        lv = .8 + g.uniform(-.05, .05); I, d, _, _ = T.rect(cx, cy, w - .004, h - .004, .006)
        T.put(I, d, lv, .006, g.uniform(-.07, .07), g.uniform(-.15, .15))
        q = g.random()
        if q < .25 and min(w, h) > .12:
            I, d, _, _ = T.rect(cx, cy, w * .7, h * .7, .015); T.groove(I, d, .003, .2); T.put(I, d + .006, -.06, .005, mode='add')
        elif q < .4 and min(w, h) > .12: vents(T, cx, cy, w * .6, h * .5, int(h * 40) + 3)
        elif q < .55 and min(w, h) > .1:
            I, d, _, _ = T.rect(cx, cy, w * .5, h * .4, .01); T.put(I, d, .1, .008, .04, mode='add')
        if g.random() < .7:
            for sx in (-1, 1):
                for sy in (-1, 1): T.bolt(cx + sx * (w / 2 - .018), cy + sy * (h / 2 - .018), .006, .1)
            if w > .25:
                for i in range(1, int(w / .06)): T.bolt(x0 + i * .06, y0 + .016, .004, .07); T.bolt(x0 + i * .06, y1 - .016, .004, .07)
    S = scan('blue_metal_plate', n); T.h += (norm01(lum(S['c'])) - .5) * .03; T.r += (S['r'] - .5) * .3; T.t += (norm01(lum(S['c'])) - .5) * .15
    return T, .012
def L_panel(n):
    T = Tile(n, .5, 2); g = T.g
    for i in range(2):
        for j in range(2):
            cx, cy = i / 2 + .25, j / 2 + .25
            I, d, _, _ = T.rect(cx, cy, .488, .488, .02); T.put(I, d, .8, .012, g.uniform(-.04, .04), g.uniform(-.08, .08))
            I, d, _, _ = T.rect(cx, cy, .40, .40, .03); T.put(I, d, -.1, .015, mode='add')
            for sx in (-1, 1):
                for sy in (-1, 1): T.bolt(cx + sx * .222, cy + sy * .222, .007, .08)
            if (i + j) % 3 == 1: vents(T, cx, cy + .08, .26, .14, 7, .3)
            if (i, j) == (1, 0):
                I, d, _, _ = T.rect(cx - .06, cy - .05, .16, .2, .01); T.groove(I, d, .003, .25)
                I, d, _, _ = T.rect(cx - .06, cy + .02, .06, .015, .006); T.put(I, d, -.2, .004, -.3, mode='add')
    T.h += spectral(n, 1.6, 3, lo=40) * .004
    return T, .012
def L_quilt(n):
    """Padded wall liners: soft diamond quilting held by stitched seams."""
    T = Tile(n, 0, 3); k = 5
    u, v = (T.x + T.y) * k, (T.x - T.y) * k
    fu, fv = u % 1 - .5, v % 1 - .5
    e = (.5 - np.maximum(np.abs(fu), np.abs(fv))) / k
    puff = (np.cos(fu * np.pi) * np.cos(fv * np.pi)) ** .6
    knot = ss(.012, 0, np.hypot(.5 - np.abs(fu), .5 - np.abs(fv)) / k)
    stitch = ss(.003, 0, np.abs(e - .006)) * ((np.floor((u + v) * 24) % 2))
    S = scan('rough_linen', n, .05)
    wr = spectral(n, 3, 4, lo=6, hi=30) * .025
    T.h = .45 + .45 * puff + wr * puff - stitch * .03 - knot * .08 + (blur(S['h'], 2) - .5) * .04
    T.t = (puff - .6) * .05 - stitch * .04 - knot * .06; T.r = (S['r'] - .5) * .15
    return T, .01
def L_cloth(n):
    T = Tile(n, 0, 4); k = 64
    u, v = T.x * k, T.y * k; tw = ((np.floor(u) + np.floor(v)) % 4 < 2)
    a = np.sin((u % 1) * np.pi); b = np.sin((v % 1) * np.pi)
    S = scan('denim_fabric', n, .2)
    fold = spectral(n, 3.0, 5, lo=2, hi=10)
    T.h = norm01(.12 * np.where(tw, a, b) + .6 * fold + .5 * blur(S['h'], 1.5))
    T.t = (norm01(lum(S['c'])) - .5) * .3 + (T.h - .5) * .15; T.r = (S['r'] - .5) * .2
    return T, .008
def L_chitin(n):
    T = Tile(n, 0, 5)
    w1, w2 = spectral(n, 3, 6, lo=2, hi=8), spectral(n, 3, 7, lo=2, hi=8)
    # overlapping scales in staggered rows, finely pitted
    k = 8; v = T.y * k + w1 * .12; row = np.floor(v); u = T.x * k + (row % 2) * .5; col = np.floor(u) % k
    fu, fv = u % 1 - .5, v % 1
    body = np.clip(1 - (fu * 2) ** 2 * .8, 0, 1) ** .5
    scale = (.25 + .75 * fv ** .8) * ss(1, .9, fv) * (.55 + .45 * body)
    cell = np.random.default_rng(10).random((k, k))[row.astype(int) % k, col.astype(int)]
    e1, _, _ = worley(n, 32, 9); dimple = ss(.05, .3, e1)
    growth = .5 + .5 * np.sin(fv * 18 + w2)
    T.h = .2 + .75 * norm01(blur(scale, 1.5) * .9 + dimple * .05 + growth * .04)
    T.t = (cell - .5) * .25 + (scale - .6) * .25; T.r = (cell - .5) * .2 + (.6 - scale) * .3
    return T, .012
def L_alloy(n):
    """Raman alloy: broad seamless-looking courses parted by hairline seams, with a fine turned grain."""
    T = Tile(n, .85, 6); g = T.g
    y0 = 0; rows = [.3, .14, .36, .2]
    for j, hh in enumerate(rows):
        k = int(g.integers(1, 3)); off = g.random()
        for i in range(k):
            cx, cy = (off + (i + .5) / k) % 1, y0 + hh / 2
            I, d, dx, dy = T.rect(cx, cy, 1 / k - .003, hh - .003, .01)
            T.h[I] = np.where(d < .006, .5, T.h[I])
            T.put(I, d, .85 + g.uniform(-.03, .03), .006, g.uniform(-.04, .04), g.uniform(-.1, .1))
            q = g.random()
            if q < .35 and hh > .15:
                I, d, _, _ = T.rect(cx, cy, min(.3, 1 / k * .5), hh * .3, hh * .15); T.put(I, d, -.12, .008, -.04, mode='add')
            elif q < .6:
                for m in (-1, 0, 1):
                    I, d, _, _ = T.rect(cx, cy + m * hh * .18, 1 / k * .7, .006, .003); T.put(I, d, -.1, .004, -.03, mode='add')
        y0 += hh
    grain = spectral(n, 2.4, 11, lo=8, hi=120, aniso=(16, 1)); S = scan('scuffed_cement', n, .05)
    T.h = T.h + grain * .008 + (blur(S['h'], 2) - .5) * .05
    T.t += grain * .015; T.r += (S['r'] - .5) * .3
    return T, .008
def L_deck(n):
    T = Tile(n, .4, 7); S = scan('rubber_tiles', n)
    for i in range(2):
        for j in range(2):
            cx, cy = i / 2 + .25, j / 2 + .25
            I, d, dx, dy = T.rect(cx, cy, .49, .49, .01); T.put(I, d, .7, .008, T.g.uniform(-.06, .06))
            k = 16; fu, fv = (dx * k * 2) % 1 - .5, (dy * k * 2) % 1 - .5
            stud = ss(.32, .15, np.hypot(fu, fv)) * ss(-.03, -.04, d)
            T.h[I] = T.h[I] + stud * .08
            for sx in (-1, 1):
                for sy in (-1, 1): T.bolt(cx + sx * .225, cy + sy * .225, .008, .1)
    T.r += (S['r'] - .5) * .3; T.t += (norm01(lum(S['c'])) - .5) * .15
    return T, .012
def L_wood(n):
    T = Tile(n, 0, 8); S = scan('walnut_veneer', n, .1)
    T.h = .3 + .6 * S['h']; T.t = np.clip(zs(lum(S['c'])) * .18, -.5, .5); T.r = (S['r'] - .5) * .3
    return T, .004
def L_brushed(n):
    T = Tile(n, 0, 9)
    b = spectral(n, 1.6, 12, lo=6, aniso=(30, 1)); b2 = spectral(n, 2.2, 13, lo=3, aniso=(6, 1))
    S = scan('metal_plate_02', n)
    T.h = norm01(b * .6 + b2 * .4) * .5 + .25; T.r = np.clip(b * .08 + b2 * .1 + (S['r'] - .5) * .3, -.5, .5); T.t = b2 * .05
    return T, .001
def L_foil(n):
    T = Tile(n, 0, 10); h = np.zeros((n, n))
    for i, (c, a) in enumerate(((5, 1), (11, .5), (21, .2))):
        d1, d2, _ = worley(n, c, 20 + i); h += a * (d1 * .8 + np.abs(spectral(n, 3, 30 + i, lo=c, hi=c * 3)))
    k = 2; fu, fv = (T.x * k) % 1 - .5, (T.y * k) % 1 - .5
    seam = ss(.5, .48, np.maximum(abs(fu), abs(fv)))
    h = norm01(blur(h, 1.2))
    T.h = .3 + h * .6 * seam; T.r = (h - .5) * .4; T.t = (seam - 1) * .2
    return T, .01
def L_stone(n):
    T = Tile(n, 0, 11); S = scan('dark_rock_02', n, .12)
    T.h = S['h']; T.t = np.clip(zs(lum(S['c'])) * .15, -.5, .5); T.r = (S['r'] - .5) * .3
    return T, .04
def L_fur(n):
    T = Tile(n, 0, 12); w = spectral(n, 2.5, 40, lo=3)
    a = warp(spectral(n, 2.2, 41, lo=16, hi=160, aniso=(1, 8)), w * 12, w * 6); b = spectral(n, 2.6, 42, lo=6, hi=80, aniso=(1, 3))
    T.h = norm01(a + b * .7); T.t = (T.h - .5) * .5; T.r = np.zeros((n, n))
    return T, .008
def L_leather(n):
    T = Tile(n, 0, 13); S = scan('fabric_leather_02', n, .1); d1, d2, _ = worley(n, 40, 43)
    T.h = norm01(blur(S['h'], 1.5) * .7 + ss(0, .3, d2 - d1) * .3); T.t = (T.h - .5) * .25; T.r = (S['r'] - .5) * .3 - (T.h - .5) * .2
    return T, .012
def L_marble(n):
    T = Tile(n, 0, 14); sh, R, d = slabs(n, 2, 2, 44, gap=.002, bev=.005, stagger=0, tilt=.03, chip=0)
    w1, w2 = spectral(n, 2.6, 45, lo=2), spectral(n, 2.6, 46, lo=2)
    v = np.abs(np.sin((T.x * 2 + T.y) * 2 * np.pi + w1 * 2.5 + R[..., 3] * 6)); vein = ss(.12, 0, v) * .7 + ss(.05, 0, np.abs(np.sin((T.x - T.y * 3) * 2 * np.pi + w2 * 3))) * .4
    T.h = sh * .9 + .05; T.t = -vein * .25 + (R[..., 3] - .5) * .1 + w1 * .03; T.r = vein * .1 + (1 - sh) * .4 + w2 * .05
    return T, .006
def L_tread(n):
    T = Tile(n, 0, 15); S = scan('metal_plate', n, .05)
    T.h = S['h']; T.t = np.clip(zs(lum(S['c'])) * .12, -.5, .5); T.r = (S['r'] - .5) * .4
    return T, .015
def L_works(n):
    """Dense machinery under the skin of the great structures."""
    T = Tile(n, .2, 16); g = T.g
    for x0, y0, x1, y1 in split(g, 0, 0, 1, 1, 0, .06, .15, 7):
        cx, cy, w, h = (x0 + x1) / 2, (y0 + y1) / 2, x1 - x0, y1 - y0
        q = g.random(); I, d, dx, dy = T.rect(cx, cy, w - .008, h - .008, .01)
        lv = g.uniform(.5, .9); T.put(I, d, lv, .008, g.uniform(-.12, .12), g.uniform(-.2, .2))
        if q < .3:  # ribs
            f = ((dx if w > h else dy) * 60) % 1; T.h[I] = T.h[I] - .2 * ss(.3, .5, f) * ss(.8, .6, f) * ss(-.008, -.014, d)
        elif q < .45:
            r = min(w, h) * .35; I, d, _, _ = T.disc(cx, cy, r); T.put(I, d, .12, r * .5, .06, -.1, mode='add'); T.groove(I, d + r * .4, .003, .15)
        elif q < .6:
            I, d, _, _ = T.rect(cx, cy, w * .6, h * .6, .01); T.put(I, d, -.25, .01, -.15, mode='add')
    for i in range(3):  # conduits
        cy = g.random(); I, dx, dy = T.win(.5, cy, .5, .03); r = g.uniform(.008, .016)
        tube = np.sqrt(np.clip(1 - (dy / r) ** 2, 0, 1)); T.h[I] = np.where(tube > 0, np.maximum(T.h[I], .6 + .35 * tube), T.h[I])
    return T, .03

LAYERS = [L_hull, L_panel, L_quilt, L_cloth, L_chitin, L_alloy, L_deck, L_wood, L_brushed, L_foil, L_stone, L_fur, L_leather, L_marble, L_tread, L_works]
if 'layers' in which:
    n = 512; A = np.zeros((n * 4, n * 4, 3), np.float32); B = A.copy()
    for i, fn in enumerate(LAYERS):
        T, depth = fn(n); h = np.clip(T.h, 0, 1).astype(np.float32)
        nm = normals(blur(h, .6), depth * 1.5); occ = cavity(h)
        ys, xs = slice(i // 4 * n, i // 4 * n + n), slice(i % 4 * n, i % 4 * n + n)
        A[ys, xs] = np.dstack([nm[..., 0], nm[..., 1], h]); B[ys, xs] = np.dstack([np.clip(T.t + .5, 0, 1), np.clip(T.r + .5, 0, 1), occ])
        print(fn.__name__, round(float(h.mean()), 2), flush=True)
    save(A, 'relief.webp', 86); save(B, 'reliefm.webp', 80)

# ------------------------------------------------------------ imperfections
def strokes(n, count, g, length, width=1, curve=.3, val=(.3, 1), ang=None):
    im = Image.new('L', (n, n), 0); d = ImageDraw.Draw(im)
    for _ in range(count):
        x, y = g.uniform(0, n, 2); a = g.uniform(0, 6.283) if ang is None else g.normal(ang, .25); L = g.uniform(*length); c = g.normal(0, curve)
        pts = []
        for k in range(9):
            t = k / 8; aa = a + c * t; pts.append((x, y)); x += math.cos(aa) * L / 8; y += math.sin(aa) * L / 8
        v = int(255 * g.uniform(*val))
        for ox in (-n, 0, n):
            for oy in (-n, 0, n): d.line([(p[0] + ox, p[1] + oy) for p in pts], fill=v, width=width)
    return np.asarray(im).astype(np.float32) / 255

if 'wear' in which:
    n = 1024; g = np.random.default_rng(7); x, y = grid(n)
    scr = np.maximum(strokes(n, 160, g, (30, 220), 1), strokes(n, 500, g, (6, 40), 1, val=(.2, .7)))
    scr = np.maximum(scr, strokes(n, 40, g, (60, 300), 2, .6, (.4, .9)))
    scr = np.clip(blur(scr, .6) * 1.6, 0, 1) * (.4 + .6 * ss(-1, 1, spectral(n, 2.4, 71, lo=3)))
    # smudges and handling marks
    sm = norm01(warp(spectral(n, 2.6, 72, lo=3), spectral(n, 2.5, 73, lo=3) * 30, spectral(n, 2.5, 74, lo=3) * 30))
    wipe = norm01(spectral(n, 2.2, 75, lo=4, aniso=(5, 1)))
    S = scan('scuffed_cement', n)
    smudge = norm01(ss(.45, .9, sm) * .6 + wipe * .25 + S['r'] * .35)
    # run-off: streaks that begin at a point and fade downward
    st = np.zeros((n, n), np.float32); fine = norm01(spectral(n, 1.8, 76, lo=10, aniso=(1, 20)))
    for _ in range(70):
        cx, cy, L, w = g.integers(0, n), g.integers(0, n), int(g.uniform(80, 500)), g.uniform(2, 14)
        ix = np.arange(-int(w * 3), int(w * 3) + 1); iy = np.arange(L)
        prof = np.exp(-(ix / w) ** 2)[None] * ((1 - iy / L) ** 1.5 * ss(0, 12, iy))[:, None] * g.uniform(.3, 1)
        I = np.ix_((cy + iy) % n, (cx + ix) % n); st[I] = np.maximum(st[I], prof)
    st = np.clip(st * (.4 + fine) + .25 * ss(.6, 1, fine), 0, 1)
    save(np.dstack([scr, smudge, st]), 'wear.webp', 80)

# ------------------------------------------------------------ decals
def font(sz, bold=True):
    for p in ('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf'):
        if os.path.exists(p): return ImageFont.truetype(p, sz)
    return ImageFont.load_default()

if 'decals' in which:
    n = 512; x, y = grid(n); g = np.random.default_rng(11)
    edge = ss(.5, .36, np.maximum(abs(x - .5), abs(y - .5))); rr = np.hypot(x - .5, y - .5); disc = ss(.49, .3, rr)
    nz = lambda s, b=2.4, lo=3: norm01(spectral(n, b, s, lo=lo))
    cells = []
    def add(col, a, h=None, r=.7):
        col = np.broadcast_to(np.asarray(col, np.float32), (n, n, 3)) if np.ndim(col) == 1 else col
        a = np.clip(a, 0, 1).astype(np.float32); h = a * .5 if h is None else h
        r = np.broadcast_to(np.asarray(r, np.float32), (n, n)); cells.append((col, a, h.astype(np.float32), r))
    def canvas(): im = Image.new('L', (n, n), 0); return im, ImageDraw.Draw(im)
    A_ = lambda im: np.asarray(im).astype(np.float32) / 255
    worn = lambda s, k=.5: ss(.25, .45, nz(s, 2.0, 6) * .7 + nz(s + 50, 1.5, 30) * .3 + (.5 - k) * .5)
    def text(lines, sizes, ys):
        im, d = canvas()
        for t, sz, yy in zip(lines, sizes, ys): d.text((n / 2, yy), t, fill=255, font=font(sz), anchor='mm')
        return A_(im)
    # 0 grime stain
    m = norm01(spectral(n, 3, 200, lo=2, hi=60)); add([.16, .14, .12], ss(.3, .9, m * .6 + disc * .5) * disc * .7, r=.85)
    # 1 oil
    m = nz(201, 3.2, 2); a = ss(.55, .75, m * .7 + disc * .45) * (.5 + .5 * nz(221)); add([.04, .04, .045], a * .6, r=.15)
    # 2 boot prints
    im, d = canvas()
    for i in range(6):
        cx, cy = n / 2 + (-38 if i % 2 else 38) + g.normal(0, 4), 60 + i * 78
        d.ellipse([cx - 17, cy - 34, cx + 17, cy + 8], fill=255); d.ellipse([cx - 13, cy + 12, cx + 13, cy + 36], fill=255)
        for k in range(5): d.line([cx - 18, cy - 26 + k * 8, cx + 18, cy - 26 + k * 8], fill=90, width=3)
    a = blur(A_(im), 1.2) * (.5 + .6 * nz(202, 2, 8)); add([.2, .18, .16], a * .6, h=-a, r=.9)
    # 3 cracks
    im, d = canvas()
    def crack(px, py, a, L, w):
        for _ in range(L):
            a += g.normal(0, .35); qx, qy = px + math.cos(a) * 9, py + math.sin(a) * 9; d.line([px, py, qx, qy], fill=255, width=max(1, int(w))); px, py, w = qx, qy, w * .96
            if g.random() < .12 and w > 1.5: crack(px, py, a + g.choice([-1, 1]) * .8, L // 2, w * .7)
    for i in range(5): crack(n / 2, n / 2, i * 1.26 + g.random(), 26, 5)
    a = blur(A_(im), .8); add([.05, .05, .05], np.clip(a * 1.3 + blur(a, 6) * .8, 0, 1) * disc, h=-a * 2, r=.9)
    # 4 scorch
    m = nz(205, 2.2, 4)
    a = ss(.48, .1, rr + (m - .5) * .25); add(np.dstack([.05 + .1 * m, .04 + .06 * m, .035 + .03 * m]), a * .92, r=.95)
    # 5 gouge along v
    wob = (nz(206, 2.5, 2) - .5) * .1; across = np.abs(x - .5 + wob); along = ss(0, .2, y) * ss(1, .7, y)
    lines = norm01(spectral(n, 1.8, 207, lo=16, aniso=(1, 30)))
    a = ss(.14, .06, across * (1.8 - along) + (nz(222, 2, 8) - .5) * .06) * along * (.25 + 1.1 * lines); add(np.dstack([.08 + .3 * lines ** 2] * 3), a, h=-a * 1.5, r=.5)
    # 6 scuffs
    a = strokes(n, 90, g, (30, 160), 2, .5, (.3, 1), ang=.3); add([.1, .1, .1], blur(a, .8) * disc * .7, r=.6)
    # 7 hazard stripes
    band = ((x > .04) & (x < .96) & (abs(y - .5) < .1)).astype(np.float32); s_ = ((x + y) * 8 % 1 < .5).astype(np.float32)
    add(np.dstack([.08 + .8 * s_, .08 + .55 * s_, .06 + .02 * s_]), band * worn(208, .35), r=.5)
    # 8 survey roundel
    im, d = canvas(); d.ellipse([40, 40, 472, 472], outline=255, width=22); d.ellipse([206, 186, 306, 286], fill=255)
    for i in range(12):
        a = i * math.pi / 6; d.line([256 + 66 * math.cos(a), 236 + 66 * math.sin(a), 256 + 100 * math.cos(a), 236 + 100 * math.sin(a)], fill=255, width=10)
    d.arc([110, 180, 402, 292], 0, 360, fill=255, width=9)
    d.text((256, 378), 'SURVEY', fill=255, font=font(44), anchor='mm')
    add([.85, .4, .12], A_(im) * worn(209, .25), r=.45)
    # 9 ship name
    a = text(['ENDEAVOUR', 'SOLAR SURVEY'], [74, 40], [228, 312])
    add([.12, .13, .15], a * worn(210, .2), r=.45)
    # 10 camp stencil
    im, d = canvas(); d.rectangle([40, 150, 472, 362], outline=255, width=10)
    a = np.maximum(A_(im), text(['ENDEAVOUR', 'STORES  04-A'], [54, 40], [225, 305])); add([.9, .88, .8], a * worn(211, .4), r=.6)
    # 11 warning
    im, d = canvas(); d.polygon([(256, 70), (440, 390), (72, 390)], fill=255); o = A_(im)
    im2, d2 = canvas(); d2.polygon([(256, 110), (405, 370), (107, 370)], fill=255); i_ = A_(im2)
    t = text(['!'], [200], [270]); k = np.clip(i_ - t, 0, 1)
    add(np.dstack([.06 + .85 * k, .06 + .62 * k, .05 + .05 * k]), o * worn(212, .2), r=.45)
    # 12 chalk survey mark: cross and arrow
    im, d = canvas(); d.line([256, 120, 256, 392], fill=255, width=16); d.line([120, 256, 392, 256], fill=255, width=16); d.ellipse([150, 150, 362, 362], outline=255, width=12)
    d.polygon([(256, 40), (300, 110), (212, 110)], fill=255)
    add([.95, .45, .1], blur(A_(im), 1.5) * (.55 + .6 * nz(213, 1.6, 20)) * .9, r=.8)
    # 13 drip / leak running down
    st = np.zeros((n, n), np.float32)
    for _ in range(26):
        cx = g.normal(.5, .1); L = g.uniform(.3, .85); w = g.uniform(.004, .02); t = (y - .08) / L
        st = np.maximum(st, np.exp(-((x - cx) / (w * (1 - .5 * np.clip(t, 0, 1)))) ** 2) * np.clip(1 - t, 0, 1) * (t > 0) * g.uniform(.4, 1))
    st = np.maximum(st, np.exp(-((x - .5) / .22) ** 2 - ((y - .1) / .04) ** 2) * .8)
    add([.14, .12, .1], st * (.6 + .5 * nz(214, 2, 6)) * .8, r=.5)
    # 14 Raman glyph: three nested arcs, inlaid
    im, d = canvas()
    for i in range(3):
        for k, rad in enumerate((200, 150, 100)): d.arc([256 - rad, 256 - rad, 256 + rad, 256 + rad], i * 120 + 12, i * 120 + 108, fill=255, width=14 - k * 3)
        a = i * 2.0944; d.ellipse([256 + 50 * math.cos(a) - 16, 256 + 50 * math.sin(a) - 16, 256 + 50 * math.cos(a) + 16, 256 + 50 * math.sin(a) + 16], fill=255)
    a = blur(A_(im), 1.5); add([.08, .085, .09], a * .85, h=-a * 2, r=.35)
    # 15 dust drift
    m = nz(215, 2.6, 2); f = nz(216, 1.4, 40); add([.68, .66, .62], ss(.4, .9, m * .7 + disc * .6) * (.6 + .4 * f) * .6, r=1)
    C = np.zeros((n * 4, n * 4, 4), np.float32); N = np.zeros((n * 2, n * 2, 3), np.float32)
    for i, (col, a, h, r) in enumerate(cells):
        a = a * ss(0, .02, np.minimum(np.minimum(x, 1 - x), np.minimum(y, 1 - y)))
        ys, xs = slice(i // 4 * n, i // 4 * n + n), slice(i % 4 * n, i % 4 * n + n)
        C[ys, xs] = np.dstack([col, a])
        nm = normal_map(blur(h, 1.5) * 6, 1); q = np.dstack([nm[..., 0], nm[..., 1], r])[::2, ::2]
        N[i // 4 * 256:i // 4 * 256 + 256, i % 4 * 256:i % 4 * 256 + 256] = q
    p = os.path.join(out, 'decals.webp'); Image.fromarray(to8(C), 'RGBA').save(p, quality=72, alpha_quality=70, method=6, exact=True); print('decals', os.path.getsize(p) // 1024)
    save(N, 'decals_n.webp', 85)
