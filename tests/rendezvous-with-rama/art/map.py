# python3 map.py <outdir> : the unrolled map of Rama's interior.
# Columns run around the circumference (angle 0..2pi), rows run south from the stair foot to the southern dome.
# map.webp: albedo. mapm.webp: R = water, G = shallows or broad variation, B = ice cracks.
# The ground is pieced together from Landsat imagery (NASA WELD, public domain), regraded into
# the muted metals and minerals of a made world.
import sys, os, json, math, colorsys
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage
from noise import spectral, worley, to8
from fetch import gibs

out = sys.argv[1]; os.makedirs(out, exist_ok=True)
W = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'world.json')))
NX, NY = 4096, 3072
Z0, Z1 = W['footZ'], W['domeZ']
C = 2 * math.pi * W['R']
rng = np.random.default_rng(11)

def X(a): return (a / (2 * math.pi)) % 1 * NX
def Y(z): return (z - Z0) / (Z1 - Z0) * NY
def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def rs(a, w, h): return np.asarray(Image.fromarray(a.astype(np.float32)).resize((w, h), Image.BICUBIC))
def noise(beta, seed, lo=2, n=1024): return rs(spectral(n, beta, seed, lo=lo), NX, NY)
def lum(a): return a @ np.array([.3, .59, .11], np.float32)
def blur(a, s): return ndimage.gaussian_filter(a, (s, s, 0) if a.ndim == 3 else s)

# ---------------------------------------------------------------- source imagery: lon, lat, km across
SRC = {
    'iowa': (-94.3, 42.6, 50), 'kansas': (-100.9, 37.7, 50), 'dakota': (-98.5, 46.8, 50), 'sask': (-106.5, 51.5, 50), 'manitoba': (-97.8, 49.6, 50),
    'illinois': (-88.8, 40.3, 50), 'lubbock': (-102.0, 33.7, 50), 'montana': (-110.5, 48.3, 50), 'nebraska': (-98.5, 40.8, 50), 'scab': (-118.8, 47.3, 60),
    'france': (1.6, 48.3, 50), 'pampas': (-62.0, -34.5, 50), 'delta': (-90.8, 33.6, 50), 'imperial': (-115.5, 32.95, 30), 'sjv': (-120.3, 36.6, 50),
    'lakes': (-89.7, 46.0, 50), 'lakes2': (-94.5, 47.3, 50), 'woods': (-95.5, 47.0, 60), 'ozark': (-92.5, 38.0, 50), 'ridge': (-77.5, 40.8, 50), 'cut': (-123.0, 43.8, 50),
    'city': (-118.2, 34.0, 40), 'city2': (-112.1, 33.5, 30), 'city3': (-95.4, 29.75, 40), 'city4': (-105.0, 39.72, 30), 'wells': (-102.3, 31.9, 40),
    'badlands': (-102.3, 43.85, 40), 'dunes': (137.5, -25.5, 40), 'dunes2': (15.0, -24.7, 40), 'salt': (25.5, -20.7, 60), 'salt2': (-67.6, -20.2, 60), 'salt3': (70.5, 23.8, 60),
    'braid': (126.5, 72.8, 60), 'braid2': (127.5, 72.5, 40), 'tundra': (-156.0, 70.9, 40), 'canyon': (-112.2, 36.2, 50), 'mesa': (-112.2, 37.6, 50), 'lava': (-113.5, 43.3, 40),
    'richat': (-11.4, 21.12, 50), 'swamp': (22.8, -19.3, 60), 'red': (118.5, -22.3, 50), 'dry': (137.6, -29.6, 50), 'mine': (-112.15, 40.52, 15), 'glass': (-2.72, 36.78, 12),
    'ponds': (-122.1, 37.5, 20), 'circles': (38.3, 30.0, 40), 'ash': (-18.0, 63.9, 40),
}
def fetch(k):
    lon, lat, km = SRC[k]; dy = km / 111 / 2; dx = dy / math.cos(math.radians(lat)); n = min(1400, int(km * 1000 / 30))
    a = gibs('Landsat_WELD_CorrectedReflectance_TrueColor_Global_Annual', [round(lon - dx, 3), round(lat - dy, 3), round(lon + dx, 3), round(lat + dy, 3)], n, n, '2000-12-01')
    bad = a.max(-1) < 0.02
    if bad.any() and not bad.all(): a = a[tuple(ndimage.distance_transform_edt(bad, return_distances=False, return_indices=True))]
    return k, a
with ThreadPoolExecutor(10) as ex: IMG = dict(ex.map(fetch, SRC))

def crop(k, w, h, zoom=1.0, turn=True):
    """A w x h window of a source, mirrored at its edges."""
    a = IMG[k]
    if turn:
        a = np.rot90(a, int(rng.integers(4)))
        if rng.random() < .5: a = a[:, ::-1]
    sw, sh = min(a.shape[1], max(8, int(w / zoom))), min(a.shape[0], max(8, int(h / zoom)))
    x, y = int(rng.integers(0, a.shape[1] - sw + 1)), int(rng.integers(0, a.shape[0] - sh + 1))
    c = a[y:y + sh, x:x + sw]
    return c if (sw, sh) == (w, h) else np.asarray(Image.fromarray(to8(c)).resize((w, h), Image.LANCZOS)).astype(np.float32) / 255

def grade(a, mean, sd, tint=(1, 1, 1), keep=0.35, sharp=0.5):
    """Re-expose a patch to a chosen level and contrast, keeping a little of its own colour."""
    l = lum(a); s = max(l.std(), 0.02)
    v = mean + np.clip((l - l.mean()) / s, -3, 3) * sd
    if sharp: v = v + (v - blur(v, 2.0)) * sharp
    # keep the cast of the source, halved, and its local variation
    chroma = (a - l[..., None]) / max(l.mean(), .1) * mean; cast = chroma.mean((0, 1))
    chroma = np.clip(chroma - cast, -.08, .08) * .8 + cast * .6
    chroma[..., 1] = np.maximum(chroma[..., 1], np.minimum(chroma[..., 0], chroma[..., 2]))  # no magenta
    return np.clip(v[..., None] * np.array(tint, np.float32) + chroma * keep, 0.02, 0.95).astype(np.float32)

n1, n2, n3 = noise(2.8, 1), noise(2.2, 2, 6), noise(1.6, 3, 24)
ys0, ys1 = Y(W['sea0']), Y(W['sea1'])
col = np.zeros((NY, NX, 3), np.float32)
yy, xx = np.mgrid[0:NY, 0:NX].astype(np.float32)

# ---------------------------------------------------------------- northern plain: "mottled with areas of light and shade
# that could have been forests, fields, frozen lakes or towns"
HN = int(math.ceil(ys0)) + 4
# kind: sources, level, contrast, tint, colour kept
KINDS = {
    'fields': (['iowa', 'kansas', 'dakota', 'manitoba', 'illinois', 'nebraska', 'france', 'pampas', 'delta'], .37, .06, (1.0, 1.0, .97), .3),
    'dry':    (['sask', 'lubbock', 'montana', 'scab', 'sjv'], .42, .05, (1.05, 1.0, .93), .3),
    'woods':  (['woods', 'ozark', 'ridge', 'cut', 'lakes2'], .29, .05, (.95, 1.02, .98), .3),
    'works':  (['city', 'city2', 'city3', 'city4', 'wells'], .40, .065, (.97, 1.0, 1.05), .22),
    'waste':  (['badlands', 'mesa', 'dry', 'salt', 'swamp'], .38, .055, (1.03, .99, .96), .22),
    'lakes':  (['lakes', 'lakes2', 'tundra', 'braid'], .33, .055, (.95, 1.0, 1.05), .22),
}
def patch(kind, w, h):
    src, mean, sd, tint, keep = KINDS[kind]; k = src[int(rng.integers(len(src)))]
    a = crop(k, w, h, rng.uniform(.8, 1.3))
    w_ = rng.normal(0, .025); t = np.array(tint) * np.array([1 + w_, 1, 1 - w_])
    g = grade(a, mean + rng.normal(0, .02), sd * rng.uniform(.85, 1.15), t, keep)
    if kind == 'lakes':  # frozen water, pale and blue
        l = lum(a); wet = ss(.5, .8, 1 - (l - np.percentile(l, 3)) / max(np.percentile(l, 60) - np.percentile(l, 3), .02))
        wet = blur(wet, 1.0)[..., None]
        g = g * (1 - wet) + grade(crop('salt2', w, h), .46, .025, (.93, 1.0, 1.08), .1, .2) * wet
    return g

north = np.zeros((HN, NX, 3), np.float32)
edge = np.zeros((HN, NX), np.float32)
names = list(KINDS); weights = np.array([.34, .18, .2, .1, .1, .08])
def district(x0, y0, x1, y1, depth, kind):
    w, h = x1 - x0, y1 - y0
    if max(w, h) < 260 or (depth > 2 and max(w, h) < 700 and rng.random() < .45):
        north[y0:y1, x0:x1] = patch(kind, w, h)
        if rng.random() < .6: edge[y0:y1, x0:x0 + 2] = 1; edge[y0:y0 + 2, x0:x1] = 1
        return
    f = rng.uniform(.35, .65); other = names[rng.choice(len(names), p=weights)] if rng.random() < .7 else kind
    if w > h * rng.uniform(.8, 1.25):
        m = int(x0 + w * f); district(x0, y0, m, y1, depth + 1, kind); district(m, y0, x1, y1, depth + 1, other)
    else:
        m = int(y0 + h * f); district(x0, y0, x1, m, depth + 1, kind); district(x0, m, x1, y1, depth + 1, other)
cuts = [0]
while cuts[-1] < NX - 900: cuts.append(cuts[-1] + int(rng.integers(500, 900)))
cuts.append(NX)
for a, b in zip(cuts, cuts[1:]): district(a, 0, b, HN, 1, names[rng.choice(len(names), p=weights)])
north *= (1 - .18 * blur(edge, .7))[..., None]
# broad modulation so that the plain reads at a distance
north *= (1 + .07 * n1[:HN] + .03 * n2[:HN])[..., None]

def stamp(img, cx, cy, p, alpha):
    """Blend a patch into the wrapped map."""
    h, w = alpha.shape; xs = (np.arange(w) + int(cx - w / 2)) % NX; y0 = int(cy - h / 2)
    a, b = max(0, y0), min(img.shape[0], y0 + h)
    if b <= a: return
    al = alpha[a - y0:b - y0, :, None]; img[a:b, xs] = img[a:b, xs] * (1 - al) + p[a - y0:b - y0] * al

def blob(w, h, rough=.25, soft=.04, boxy=0.0):
    y, x = np.mgrid[0:h, 0:w].astype(np.float32); x = (x / w - .5) * 2; y = (y / h - .5) * 2
    r = (1 - boxy) * np.hypot(x, y) + boxy * np.maximum(abs(x), abs(y))
    nz = rs(spectral(128, 2.6, int(rng.integers(1e6)), lo=1), w, h)
    return ss(.72 + soft, .72 - soft, r + nz * rough * .5)

T = [(X(t['a']), Y(t['z']), t['s'] / C * NX) for t in W['towns']]
def clear(x, y, r):
    if any(min(abs(x - tx) % NX, NX - abs(x - tx) % NX) < r + tr * 1.6 and abs(y - ty) < r + tr * 1.4 for tx, ty, tr in T): return False
    return all(min(abs(x - X(v)) % NX, NX - abs(x - X(v)) % NX) > r + 20 for v in W['valleys'])

# organic intrusions of wild ground and frozen lakes
for i in range(70):
    w, h = int(rng.integers(120, 420)), int(rng.integers(100, 320)); x, y = rng.uniform(0, NX), rng.uniform(60, HN - 60)
    if not clear(x, y, max(w, h) / 2): continue
    kind = ['woods', 'waste', 'dry', 'woods'][i % 4]
    stamp(north, x, y, patch(kind, w, h), blob(w, h, .5, .12, rng.uniform(0, .5)))
for i in range(14):
    w, h = int(rng.integers(160, 420)), int(rng.integers(120, 300)); x, y = rng.uniform(0, NX), rng.uniform(100, HN - 100)
    if not clear(x, y, max(w, h) / 2): continue
    if i % 3 == 0:  # reservoirs in stepped basins
        m = np.zeros((h, w), np.float32)
        for _ in range(int(rng.integers(3, 7))):
            bw, bh = int(w * rng.uniform(.15, .4)), int(h * rng.uniform(.15, .45)); bx, by = int(rng.integers(8, w - bw - 8)), int(rng.integers(8, h - bh - 8)); m[by:by + bh, bx:bx + bw] = 1
        m = blur(m, .7)
    else:  # the outline of real water
        l = lum(crop(['lakes', 'tundra', 'braid2', 'lakes2'][i % 4], w, h, rng.uniform(.8, 1.4))); lo, hi = np.percentile(l, [4, 55])
        m = blur(ss(.55, .8, 1 - (l - lo) / max(hi - lo, .02)), .8) * blob(w, h, .4, .1)
    rim = np.clip(blur(m, 2.5) * 1.6, 0, 1)
    stamp(north, x, y, np.full((h, w, 3), .22, np.float32), rim * .5)
    stamp(north, x, y, grade(crop('salt2', w, h), .46, .03, (.93, 1.0, 1.08), .1, .3), m)
# a few great engineered works: concentric basins and terraced courts
for i in range(9):
    s = int(rng.integers(90, 200)); x, y = rng.uniform(0, NX), rng.uniform(120, HN - 120)
    if not clear(x, y, s / 2): continue
    q, p = (np.mgrid[0:s, 0:s].astype(np.float32) / s - .5) * 2; r = np.hypot(p, q); ang = np.arctan2(q, p)
    k = rng.integers(3, 6); tex = grade(crop(['city', 'richat', 'salt'][i % 3], s, s, .7), .39, .05, (1, 1, 1.03))
    ring = ss(.12, .0, np.abs((r * k) % 1 - .5)); spoke = ss(.05, .0, np.abs(np.sin(ang * 1.5 * (1 + i % 3))))
    v = (1 + .06 * (np.floor(r * k) % 2)) * (1 - .25 * ring) * (1 + .2 * spoke)
    stamp(north, x, y, tex * v[..., None], ss(.98, .95, r) * .85)
    stamp(north, x, y, np.full((s, s, 3), .5, np.float32), ss(.03, .0, abs(r - .96)) * .7)

# the ground at the foot of each stairway and along the shore where the crew walks is plain grey metal
def calm(img, cx, cy, r, level=.36):
    s = int(r * 2.4); q, p = np.mgrid[0:s, 0:s].astype(np.float32) - s / 2
    stamp(img, cx, cy, np.full((s, s, 3), level, np.float32) * np.array([1, 1, 1.01], np.float32), ss(r * 1.2, r * .5, np.hypot(p, q)) * .85)
for a in W['stairs']: calm(north, X(a), 0, 45)
calm(north, X(.02), ys0, 40); calm(north, X(W['valleyA']), Y(W['valleyN'][0] + 120), 40)
north *= np.array([1.0, .99, 1.02], np.float32)
col[:HN] = north

# ---------------------------------------------------------------- southern chequerboard: "totally conflicting environments,
# as if a mad landscape gardener had been given a free hand"
Cs = 2 * math.pi * W['southR']
ncell = round(Cs / W['cell'])
nrow = int(math.ceil((Z1 - W['sea1']) / W['cell']))
S0 = int(ys1); HS = NY - S0
cw, ch = NX / ncell, W['cell'] / (Z1 - Z0) * NY
N = 96
v, u = (np.mgrid[0:N, 0:N].astype(np.float32) + .5) / N
rad = np.hypot(u - .5, v - .5)
def tri(x): return np.abs((x % 1) - .5) * 2
def hue(h, s, l): return np.array(colorsys.hsv_to_rgb(h % 1, s, l), np.float32)
def tinted(l, c): return l[..., None] * (c / max(lum(c), .05))

# mineral and metal hues, with the odd brighter one
HUES = [(.08, .35), (.1, .2), (.02, .4), (.55, .3), (.5, .25), (.6, .15), (.3, .2), (.13, .35), (.75, .2), (.45, .3), (.0, .0), (.07, .5), (.58, .4)]
def pick(boost=1.0):
    h, s = HUES[int(rng.integers(len(HUES)))]; return hue(h + rng.normal(0, .02), min(.8, s * boost * rng.uniform(.7, 1.3)), 1)
def nz(beta=2.2, lo=2): return spectral(N, beta, int(rng.integers(1e6)), lo=lo).astype(np.float32)
def grain(l, k=.04): return l * (1 + k * nz(1.4, 8))

LAND = ['badlands', 'dunes', 'dunes2', 'salt', 'salt2', 'salt3', 'braid', 'braid2', 'tundra', 'canyon', 'mesa', 'lava', 'swamp', 'red', 'dry', 'mine', 'glass', 'ponds', 'circles', 'ash', 'city', 'city3', 'wells', 'cut', 'ridge', 'lakes', 'richat', 'imperial']
def c_land():
    k = LAND[int(rng.integers(len(LAND)))]; a = crop(k, N, N, rng.uniform(.35, .9))
    return grade(a, rng.uniform(.26, .42), rng.uniform(.05, .085), pick(), rng.uniform(.2, .5), .8)
def c_flat():
    l = grain(np.full((N, N), rng.uniform(.2, .45), np.float32), .03) * (1 + .05 * nz())
    return tinted(l, pick(.6))
def c_quartz():
    a = grade(crop('salt2', N, N, .5), .46, .04, (1.03, 1, .95), .2); sp = (rng.random((N, N)) > .97).astype(np.float32)
    return a + blur(sp, .5)[..., None] * .8
def c_pipes():
    d1, d2, _ = worley(N, int(rng.integers(10, 18)), int(rng.integers(1e6)), .8); d1 = d1.astype(np.float32)
    l = .16 + .3 * ss(.45, .3, d1) - .25 * ss(.22, .15, d1) + .08 * (np.roll(d1, 2, 0) - d1) * 5
    return tinted(l, pick(.5))
def c_wire():
    k = rng.integers(12, 24); i, j = (u * k).astype(int), (v * k).astype(int); o = (i + j) % 2
    s = np.where(o, np.sin((v * k % 1) * math.pi), np.sin((u * k % 1) * math.pi))
    return tinted(grain(.18 + .22 * s), hue(rng.choice([.07, .11, .58]), .4, 1))
def c_tiles():
    k = rng.integers(7, 14); q = u * k; r = v * k * 1.1547; row = np.floor(r); cc = np.floor(q + (row % 2) * .5)
    tab = rng.random((40, 40)).astype(np.float32); t = tab[row.astype(int) % 40, cc.astype(int) % 40]
    c = .5 + .5 * np.cos(6.283 * (t[..., None] + np.array([0, .33, .67], np.float32)))
    g = c.mean(-1, keepdims=True); return (.32 + (c - g) * .12 + (t[..., None] - .5) * .08).astype(np.float32)
def c_swirl():
    a, b = nz(3.0, 1), nz(2.6, 2); f = (a * 1.5 + b * .6 + u * 2) * 3
    c1, c2 = pick(1.1), pick(.8); m = (.5 + .5 * np.sin(f * 2))[..., None]
    return tinted(np.full((N, N), .3, np.float32), np.ones(3, np.float32)) * (c1 / lum(c1) * m + c2 / lum(c2) * (1 - m)) * (.8 + .3 * m)
def c_black(): return np.full((N, N, 3), .08, np.float32) + .01 * nz()[..., None]
def c_cage():
    k = rng.integers(8, 14); m = np.maximum(ss(.12, .04, tri(u * k)), ss(.12, .04, tri(v * k)))
    base = grade(crop(LAND[int(rng.integers(len(LAND)))], N, N, .6), .24, .05, pick(), .4)
    tent = .85 + .3 * (1 - np.maximum(abs(u - .5), abs(v - .5)) * 2) + .1 * np.sign(u - v)
    return base * tent[..., None] + m[..., None] * .16
def c_furrows():
    k = rng.integers(10, 22); w = [u, v, (u + v) * .7, rad * 1.4][int(rng.integers(4))]
    ph = (w * k + (nz(3, 1) * .4 if rng.random() < .4 else 0)) * 6.283
    return tinted(grain(.3 + .09 * np.sin(ph), .05), pick())
def c_sponge():
    d1, _, _ = worley(N, int(rng.integers(8, 16)), int(rng.integers(1e6))); return tinted(grain(.14 + .26 * ss(.2, .7, d1.astype(np.float32)), .08), pick())
def c_works():
    k = int(rng.integers(3, 9)); i, j = (u * k).astype(int), (v * k).astype(int); fu, fv = u * k % 1, v * k % 1
    tab = rng.random((9, 9)).astype(np.float32)[i, j]
    if rng.random() < .5:
        r = np.hypot(fu - .5, fv - .5); l = .24 + .18 * ss(.4, .36, r) * (.6 + .6 * tab) + .1 * (fu - fv) * ss(.4, .36, r)
    else:
        inside = ((fu > .12) & (fu < .88) & (fv > .12) & (fv < .88)).astype(np.float32); sh = ((fu > .2) & (fu < .97) & (fv > .2) & (fv < .97)).astype(np.float32)
        l = .26 - .1 * sh * (1 - inside) + inside * (.05 + .2 * tab)
    return tinted(grain(l.astype(np.float32)), pick(.6))
def c_court():
    k = int(rng.integers(3, 7)); r = [rad * 2, np.maximum(abs(u - .5), abs(v - .5)) * 2, (abs(u - .5) + abs(v - .5)) * 1.6][int(rng.integers(3))]
    st = np.floor(r * k); l = .22 + .05 * (st % 3) + .06 * ss(.15, 0, tri(r * k)) * -1 + .04 * np.sin(np.arctan2(v - .5, u - .5) * 3 * int(rng.integers(1, 4)))
    return tinted(grain(l.astype(np.float32)), pick())
def c_farm():
    a = grade(crop('lubbock', N, N, .4), rng.uniform(.26, .34), .025, (1.15, 1.0, .86), .3)
    return a * (.94 + .08 * tri(u * 16))[..., None]
def c_trellis():
    a = c_farm() * .9; m = np.maximum(ss(.1, .03, tri(u * 12)), ss(.1, .03, tri(v * 6))); return a * (1 - .5 * m[..., None]) + m[..., None] * .08

MAKERS = [(c_land, 52), (c_flat, 8), (c_quartz, 3), (c_pipes, 3), (c_wire, 3), (c_tiles, 1.5), (c_swirl, 5), (c_black, .8), (c_cage, 4), (c_furrows, 7), (c_sponge, 3), (c_works, 6), (c_court, 3)]
mw = np.array([m[1] for m in MAKERS], float); mw /= mw.sum()
# "Much of this region was a checkerboard": elsewhere larger, plainer tracts
region = ndimage.gaussian_filter(rng.normal(size=(nrow, ncell)), (2.5, 3.5), mode=('nearest', 'wrap')); region = (region - region.mean()) / region.std()
cellof = lambda a, z: (int((a / (2 * math.pi)) % 1 * ncell), int((z - W['sea1']) / W['cell']))
pit = W['pits'][0]
fixed = {}
for a, z in ((pit['a'] - .012, pit['z'] + 700), (pit['a'] - .012, pit['z'] + 450), (pit['a'] + .08, pit['z'] - 2200), (.05, W['sea1'] + 50)): fixed[cellof(a, z)] = 'plain'
fi, _ = cellof(pit['a'] + .1, 0)
for j in range(0, 5):
    for i in (fi, fi + 1): fixed[(i, j)] = 'farm' if j < 2 else 'trellis'
for _ in range(5):  # other runs of prepared fields
    i0, j0 = int(rng.integers(ncell)), int(rng.integers(0, 3))
    for j in range(j0, j0 + int(rng.integers(4, 9))):
        for i in range(i0, i0 + int(rng.integers(1, 4))): fixed.setdefault((i % ncell, j), 'farm' if rng.random() < .6 else 'trellis')
for j in range(nrow):  # Jimmy's route is all chequerboard
    for i in range(-4, 6): region[j, (fi + i) % ncell] = 1
south = np.zeros((HS, NX, 3), np.float32)
def box(i, j, ni=1, nj=1): return int(round(i * cw)), int(round(ys1 + j * ch)) - S0, int(round((i + ni) * cw)), min(HS, int(round(ys1 + (j + nj) * ch)) - S0)
def put(i, j, img, ni=1, nj=1):
    x0, y0, x1, y1 = box(i, j, ni, nj)
    if y1 <= y0: return
    t = np.asarray(Image.fromarray(to8(img)).resize((x1 - x0, y1 - y0), Image.LANCZOS)).astype(np.float32) / 255
    e = np.ones(t.shape[:2], np.float32); e[0, :] = e[:, 0] = 0
    south[y0:y1, x0:x1] = t * e[..., None] + (1 - e[..., None]) * np.array([.24, .24, .25], np.float32)
done = set()
for j in range(nrow):
    for i in range(ncell):
        if (i, j) in done: continue
        f = fixed.get((i, j))
        if f == 'plain': put(i, j, tinted(grain(np.full((N, N), .33, np.float32), .02), np.array([1, 1, 1.02], np.float32))); continue
        if f: put(i, j, c_farm() if f == 'farm' else c_trellis()); continue
        if region[j, i] < -.9:
            ni, nj = int(rng.integers(2, 5)), int(rng.integers(2, 4)); ni = min(ni, ncell - i); nj = min(nj, nrow - j)
            span = [(a, b) for a in range(i, i + ni) for b in range(j, j + nj)]
            if not any(s in done or s in fixed for s in span):
                done.update(span); x0, y0, x1, y1 = box(i, j, ni, nj)
                k = ['badlands', 'mesa', 'salt', 'lava', 'dry', 'red', 'dunes', 'ash', 'swamp', 'city2', 'wells'][int(rng.integers(11))]
                south[y0:y1, x0:x1] = grade(crop(k, x1 - x0, y1 - y0, .8), rng.uniform(.28, .37), .05, pick(.6), .3, .6)
                south[y0, x0:x1] = south[y0:y1, x0] = .2
                continue
        put(i, j, MAKERS[rng.choice(len(MAKERS), p=mw)][0]())
south *= np.array([.99, 1.0, 1.03], np.float32)
g = lum(south)[..., None]; south = g + (south - g) * .65
col[S0:] = south * (1 + .05 * n1[S0:])[..., None]

# ---------------------------------------------------------------- roads and towns
def layer(): im = Image.new('L', (NX, NY), 0); return im, ImageDraw.Draw(im)
def wline(d, pts, width, fill=255):
    for o in (-NX, 0, NX): d.line([(x + o, y) for x, y in pts], fill=fill, width=width, joint='curve')
def route(p, q, off=0, bend=.5):
    (x0, y0), (x1, y1) = p[:2], q[:2]
    if x1 - x0 > NX / 2: x1 -= NX
    if x0 - x1 > NX / 2: x1 += NX
    mx = x0 + (x1 - x0) * bend; c = min(40, abs(y1 - y0) / 2, abs(x1 - x0) / 4); sx, sy = math.copysign(c, x1 - x0), math.copysign(c, y1 - y0)
    return [(x0, y0 + off), (mx - sx + off, y0 + off), (mx + off, y0 + sy + off), (mx + off, y1 - sy + off), (mx + sx + off, y1 + off), (x1, y1 + off)]
def lay(im, colour, k=1.0, soft=.6):
    global col
    m = (np.asarray(im.filter(ImageFilter.GaussianBlur(soft))).astype(np.float32) / 255 * k)[..., None]
    col = col * (1 - m) + np.array(colour, np.float32) * m

# the faint geometrical network seen by flare light
net, dn = layer(); canal, dc = layer()
for i in range(36):
    if rng.random() < .45: x = (i + rng.uniform(-.3, .3)) * NX / 36; y0 = rng.uniform(0, ys0 * .5); wline(dc if i % 5 == 0 else dn, [(x, y0), (x, min(ys0, y0 + rng.uniform(300, 1200)))], 3 if i % 5 == 0 else 2)
for j in range(1, 10):
    y = j * ys0 / 10 + rng.uniform(-20, 20); x = rng.uniform(0, NX); wline(dc if j % 4 == 0 else dn, [(x, y), (x + rng.uniform(500, 2400), y)], 3 if j % 4 == 0 else 2)
lay(net, (.5, .5, .48), .3); lay(canal, (.18, .2, .22), .6)

verge, dv = layer(); road, dr = layer(); rail, dl = layer()
order = sorted(T)
for i, p in enumerate(order):
    q = order[(i + 1) % len(order)]; b = rng.uniform(.35, .65)
    wline(dv, route(p, q, 0, b), 9); wline(dr, route(p, q, 0, b), 4); wline(dl, route(p, q, 8, b), 2)
    r = route(p, order[(i + 2) % len(order)], -12, .5); wline(dv, r, 6); wline(dr, r, 2)
for a in W['stairs']:
    x = X(a); wline(dv, [(x, 0), (x, ys0)], 9); wline(dr, [(x, 0), (x, ys0)], 4); wline(dl, [(x + 8, 0), (x + 8, ys0)], 2)
for z in (W['sea0'] - 600,): wline(dv, [(0, Y(z)), (NX, Y(z))], 6); wline(dr, [(0, Y(z)), (NX, Y(z))], 3)
lay(verge, (.26, .26, .27), .4, 1.5); lay(road, (.5, .49, .47), .7); lay(rail, (.19, .2, .22), .65)

# towns: outskirts of dense works around the built core
for (x, y, r), t in zip(T, W['towns']):
    s = int(r * 4.4); q, p = (np.mgrid[0:s, 0:s].astype(np.float32) - s / 2) / r
    d2 = np.maximum(abs(p), abs(q) / .85) * .6 + np.hypot(p, q) * .4
    nzz = rs(spectral(128, 2.4, int(t['z']), lo=2), s, s)
    stamp(col, x, y, grade(crop(['city', 'city3', 'city4'][int(t['z']) % 3], s, s, .9), .4, .075, (1, 1, 1.03), .25, .8), ss(1.9, 1.2, d2 + nzz * .25) * .9)
    core = ss(1.08, 1.0, np.maximum(abs(p), abs(q) / .8))
    stamp(col, x, y, grade(crop('city2', s, s, .7), .36, .06, (1, 1, 1.02), .2), core)
    ringm = ss(.05, .02, abs(np.hypot(p, q / .9) - 1.45)); stamp(col, x, y, np.full((s, s, 3), .5, np.float32), ringm * .7)
# pits
for pt in W['pits']:
    x, y = X(pt['a']), Y(pt['z']); rx = W['pitR'] / Cs * NX; s = int(rx * 6)
    q, p = (np.mgrid[0:s, 0:s].astype(np.float32) - s / 2) / rx; r = np.hypot(p, q)
    stamp(col, x, y, np.full((s, s, 3), .34, np.float32), ss(2.8, 1.4, r))
    stamp(col, x, y, np.full((s, s, 3), .44, np.float32), ss(1.2, 1.15, r))
    stamp(col, x, y, (np.array([.1, .14, .12], np.float32) + .1 * ss(.3, 1, r)[..., None]).astype(np.float32), ss(1.02, .97, r))

img = Image.fromarray(to8(col)); d = ImageDraw.Draw(img)
# valley surrounds
for a in W['valleys']:
    for (za, zb), cc in ((W['valleyN'], C), (W['valleyS'], Cs)):
        x = X(a); hw = 70 / cc * NX
        for o in (-NX, 0, NX): d.rectangle([x + o - hw, Y(za) - 8, x + o + hw, Y(zb) + 8], fill=(112, 114, 117))
# shorelines
d.rectangle([0, ys0 - 4, NX, ys0], fill=(108, 110, 112)); d.rectangle([0, ys1, NX, ys1 + 5], fill=(70, 72, 74))

col = np.asarray(img).astype(np.float32) / 255
# ---------------------------------------------------------------- sea bed / ice pattern (the shader colours the water)
sea = (yy >= ys0) & (yy < ys1)
d1, d2, _ = worley(1024, 40, 5)
cr = rs(1 - ss(0.0, 0.06, d2 - d1), NX, NY)
e1, e2, _ = worley(1024, 12, 6)
cr2 = rs(1 - ss(0.0, 0.03, e2 - e1), NX, NY)
cr = cr * ss(-0.5, 1.0, n2); cr2 = cr2 * ss(-1, 0.5, n1)
ice = 0.70 + 0.06 * n2 + 0.03 * n3 - 0.10 * cr - 0.16 * cr2
ny = W['ny']
dx = ((xx - X(ny['a']) + NX / 2) % NX - NX / 2) / NX * C; dz = (yy / NY * (Z1 - Z0) + Z0) - ny['z']
isl = (dx / (ny['len'] / 2)) ** 2 + (dz / (ny['wid'] / 2)) ** 2
seacol = np.stack([ice * 0.92, ice * 0.97, ice * 1.03], -1)
col = np.where(sea[..., None], seacol, col)
land = isl < 1
icol = np.full_like(col, 0.42)
for k in (-1, 0, 1):
    q = np.hypot(dx - k * 3200, dz); ang = np.arctan2(dz, dx - k * 3200)
    ring = (np.sin(q / 60) > 0.2) * 0.12 + (np.abs(np.sin(ang * 6)) < 0.1) * 0.1
    icol = np.where((q < 1400)[..., None], (0.40 + ring)[..., None] * np.array([1, 1, 1.02]), icol)
col = np.where(land[..., None], icol, col)

Image.fromarray(to8(col)).save(os.path.join(out, 'map.webp'), quality=82, method=6)
# masks: R water, G shallows/variation, B ice cracks
water = (sea & ~land).astype(np.float32)
shallow = np.maximum(ss(1.8, 1.0, isl), np.maximum(ss(ys0 + 40, ys0, yy), ss(ys1 - 30, ys1, yy)))
var = np.clip(0.5 + 0.25 * ndimage.gaussian_filter(n2, 6), 0, 1)
mask = np.stack([water, np.where(sea, np.clip(shallow * 0.8 + var * 0.4, 0, 1), var), np.clip(cr + cr2, 0, 1) * water], -1)
Image.fromarray(to8(mask)).resize((2048, 1536), Image.LANCZOS).save(os.path.join(out, 'mapm.webp'), quality=80, method=6)
for f in ('map.webp', 'mapm.webp'): print(f, os.path.getsize(os.path.join(out, f)) // 1024, 'KB')

# ---------------------------------------------------------------- aerial.webp: tileable fine detail for the ground seen from a few kilometres
def tile(k, n=768):
    a = lum(IMG[k]); m = min(a.shape); a = rs(a[:m, :m], n, n)
    a = a - ndimage.gaussian_filter(a, 16, mode='reflect'); a = a / a.std()
    t = np.linspace(0, 1, n, dtype=np.float32); w1 = ss(0, .5, np.minimum(t, 1 - t) * 2) ; w = np.minimum(w1[:, None], w1[None, :])
    b = np.roll(a, (n // 2, n // 2), (0, 1)); o = (a * w + b * (1 - w)) / np.sqrt(w ** 2 + (1 - w) ** 2)
    return np.clip(.5 + o * .18, 0, 1)
Image.fromarray(to8(np.dstack([tile('city3'), tile('badlands'), tile('cut')]))).save(os.path.join(out, 'aerial.webp'), quality=80, method=6)
print('aerial.webp', os.path.getsize(os.path.join(out, 'aerial.webp')) // 1024, 'KB')
