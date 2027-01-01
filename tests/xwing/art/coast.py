# python3 coast.py <outdir> <coredir> : the coastal battlefield, an invented archipelago
# assembled from real island relief (Madeira, Dominica, Tahiti, Moorea, Raiatea, Ua Pou).
import sys, os, zlib, json, math, base64
import numpy as np
from PIL import Image
from scipy import ndimage
from fetch import tiles, tile_xy
from noise import spectral, worley, norm01, warp, to8

out, core = sys.argv[1:3]
SIZE = 14000.0          # metres across
HMAX = 900.0
SUN = np.array([-0.78, 0.52, -0.34]); SUN /= np.linalg.norm(SUN)   # must match js/gfx/env.js

def save(a, name, q=85):
    p = os.path.join(out, name); Image.fromarray(to8(a)).save(p, quality=q, method=6); print(name, os.path.getsize(p) // 1024, 'KB')
def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def rs(a, n):
    if a.ndim == 2: return np.asarray(Image.fromarray(a.astype(np.float32)).resize((n, n), Image.BICUBIC))
    return np.stack([rs(a[..., i], n) for i in range(a.shape[2])], -1)
def mix(a, b, t): return a + (b - a) * t[..., None]
def deflate(b):
    c = zlib.compressobj(9, zlib.DEFLATED, -15); return c.compress(b) + c.flush()

SRC = {'madeira': (-17.0, 32.75, 12, 6), 'tahiti': (-149.45, -17.66, 12, 6), 'moorea': (-149.83, -17.54, 12, 4),
       'raiatea': (-151.44, -16.82, 12, 4), 'uapou': (-140.07, -9.4, 13, 4), 'dominica': (-61.36, 15.42, 12, 6)}
_cache = {}
def island(k):
    if k in _cache: return _cache[k]
    lo, la, zm, n = SRC[k]
    d = np.clip(tiles('dem', lo, la, zm, n), 0, 3000)
    cx, cy = tile_xy(lo, la, zm); x0, y0 = int(cx - n / 2 + .5), int(cy - n / 2 + .5)
    lab, _ = ndimage.label(d > 12)
    m = ndimage.binary_dilation(lab == lab[int((cy - y0) * 256), int((cx - x0) * 256)], iterations=4)
    ys, xs = np.nonzero(m)
    d = (d * m)[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    _cache[k] = np.minimum(d / np.percentile(d[d > 0], 99.7), 1.1)
    return _cache[k]

N = 1024
mpp = SIZE / N
z, x = ((np.mgrid[0:N, 0:N] + 0.5) / N - 0.5) * SIZE
wx, wz = spectral(N, 3.4, 71, lo=2) * 120, spectral(N, 3.4, 70, lo=2) * 120

def place(k, cx, cz, width, ang, peak, flip=False, sink=0.03):
    d = island(k)
    if flip: d = d[:, ::-1]
    hh, w = d.shape; s = max(hh, w) / width
    if s * mpp > 1.2: d = ndimage.gaussian_filter(d, s * mpp * 0.5)
    ca, sa = math.cos(ang), math.sin(ang); u, v = x + wx - cx, z + wz - cz
    pu = (u * ca - v * sa) * s + w / 2; pv = (u * sa + v * ca) * s + hh / 2
    r = ndimage.map_coordinates(d, [pv, pu], order=1, mode='constant')
    return np.maximum(r - sink, 0) / (1 - sink) * peak

LAYOUT = [('madeira', -1200, -3900, 9000, 0.18, 640),
          ('dominica', 4300, -1500, 6800, 0.6, 560),
          ('tahiti', -4500, 1500, 5000, 2.0, 520),
          ('moorea', 3500, 4300, 3600, 1.0, 400, False, 0.05),
          ('uapou', -2300, 5000, 2600, 0.3, 340, False, 0.06),
          ('raiatea', -1500, 150, 2600, 0.5, 300, False, 0.05),
          ('uapou', 2200, -500, 1700, 2.0, 220, True, 0.08),
          ('moorea', -900, 3100, 1600, 3.0, 170, True, 0.08)]
h = np.zeros((N, N))
for a in LAYOUT: h = np.maximum(h, place(*a))
edge = np.maximum(np.abs(x), np.abs(z)) / (SIZE / 2)
h = h - ss(0.86, 0.98, edge) * 600
arena = np.hypot(x - 200, z - 700)
h = np.maximum(h, 0)
detail = spectral(N, 2.4, 72, lo=32)
h = h + detail * 1.2 * ss(30, 300, h)
land = h > 3
lab, nl = ndimage.label(land)
sizes = ndimage.sum(land, lab, range(1, nl + 1))
land = np.isin(lab, 1 + np.nonzero(sizes > 30)[0])
land = ndimage.binary_fill_holes(land)
dist = ndimage.distance_transform_edt(~land) * mpp
inl = ndimage.distance_transform_edt(land) * mpp
h = np.where(land, np.maximum(h, 1.5 + np.minimum(inl, 200) * 0.06), -np.minimum(dist * 0.3, 80) - 1.5)
h = ndimage.gaussian_filter(h, 0.8)
if os.environ.get('PREVIEW'):
    gy, gx = np.gradient(h, mpp); s_ = np.clip(0.6 + (gx + gy) * 0.6, 0, 1)
    c = np.repeat(s_[..., None], 3, -1); c[~land] = [0.05, 0.1, 0.2]
    c[np.abs(arena - 3200) < 15] = [1, 1, 0]
    for a_, b_, r_ in [(1500, 1300, 500), (-300, -900, 250), (900, -1500, 250), (300, 2300, 100)]: c[np.abs(np.hypot(x - a_, z - b_) - r_) < 15] = [1, 0, 0]
    Image.fromarray(to8(c)).save(os.environ['PREVIEW']); print(h.max(), land.mean()); sys.exit()

# ---- runtime heightfield (512) and collision field (128)
def enc(a): return np.round(np.clip((a + 100) / (HMAX + 100), 0, 1) * 65535).astype(np.uint16)
hm = rs(h, 512)
q = enc(hm).astype(np.int32)
dq = np.diff(q, axis=1, prepend=0).astype(np.int16)   # delta along rows compresses better
b = dq.astype('<i2').view(np.uint8).reshape(-1, 2)
open(os.path.join(out, 'coast.bin'), 'wb').write(deflate(b[:, 0].tobytes() + b[:, 1].tobytes()))
print('coast.bin', os.path.getsize(os.path.join(out, 'coast.bin')) // 1024, 'KB')
cm = ndimage.maximum_filter(np.maximum(h, 0), 9)[4::8, 4::8]
cq = np.clip(np.round(cm / 4), 0, 255).astype(np.uint8)

# ---- shading maps
gz, gx = np.gradient(h, mpp)
nrm = np.stack([-gx, np.ones_like(h), -gz], -1); nrm /= np.linalg.norm(nrm, axis=-1, keepdims=True)
slope = 1 - nrm[..., 1]
hh = np.maximum(h, 0)
# horizon-based sky visibility
vis = np.zeros_like(h)
for k in range(12):
    a = k / 12 * 2 * math.pi; dx, dz = math.cos(a), math.sin(a); mx = np.zeros_like(h)
    for s in (1, 2, 3, 5, 8, 12, 18, 27, 40):
        o = ndimage.shift(hh, (-dz * s, -dx * s), order=1, mode='nearest', prefilter=False)
        mx = np.maximum(mx, (o - hh) / (s * mpp))
    vis += 1 - mx / np.sqrt(1 + mx * mx)
ao = np.clip((vis / 12) ** 1.6 * 1.08, 0.15, 1)
ao[~land] = 1
shadow = np.ones_like(h)
hor = math.hypot(SUN[0], SUN[2]); dx, dz, rise = SUN[0] / hor, SUN[2] / hor, SUN[1] / hor * mpp
for s in list(range(1, 40)) + list(range(40, 160, 3)):
    o = ndimage.shift(hh, (-dz * s, -dx * s), order=1, mode='constant', cval=0, prefilter=False)
    shadow = np.minimum(shadow, np.clip(1 - (o - (hh + rise * s + 3)) / (5 + s * 0.7), 0, 1))
shadow = ndimage.gaussian_filter(shadow, 1.0)
curv = hh - ndimage.gaussian_filter(hh, 5)   # >0 on ridges, <0 in gullies

# ---- albedo at 2048 (sRGB encoded)
M = 2048
H2, S2, I2, C2, A2 = rs(h, M), rs(slope, M), rs(inl, M), rs(curv, M), rs(ao, M)
n1 = rs(norm01(spectral(N, 2.6, 74, lo=4)), M); n2 = norm01(spectral(M, 2.2, 75, lo=30)); n3 = spectral(M, 1.6, 76, lo=200)
n4 = rs(norm01(spectral(N, 2.8, 87, lo=10)), M)
d1, d2, cid = worley(M, 400, 77)
crown = np.clip(1 - d1 * 1.25, 0, 1)
cr = np.random.default_rng(1).random(400 * 400)[cid]
# vegetation clings to gentler ground and gullies; ridges and cliffs are bare
forest = ss(0.55, 0.36, S2 + (n2 - 0.5) * 0.16 + C2 * 0.008) * ss(640, 400, H2 + (n1 - 0.5) * 220) * ss(3, 12, H2)
grass = np.array([0.30, 0.32, 0.17]); dryg = np.array([0.42, 0.36, 0.25])
tree = np.array([0.12, 0.17, 0.09]); tree2 = np.array([0.20, 0.24, 0.12]); tree3 = np.array([0.30, 0.25, 0.15])
rock = np.array([0.46, 0.43, 0.39]); rock2 = np.array([0.25, 0.24, 0.23]); sand = np.array([0.42, 0.40, 0.35])
strata = 0.5 + 0.5 * np.sin(H2 * 0.18 + n1 * 14 + n2 * 3)
rc = mix(np.broadcast_to(rock2, (M, M, 3)), rock, np.clip(n2 * 0.6 + strata * 0.2 + C2 * 0.02 + 0.1, 0, 1)) * (0.85 + 0.3 * n4)[..., None]
rc = mix(rc, rc * np.array([1.08, 0.98, 0.88]), ss(0.4, 0.7, n1))
gc = mix(np.broadcast_to(grass, (M, M, 3)), dryg, ss(0.45, 0.8, n1 + C2 * 0.01))
tc = mix(np.broadcast_to(tree, (M, M, 3)), tree2, np.clip(cr * 0.6 + (n4 - 0.5), 0, 1))
tc = mix(tc, tree3, ss(0.62, 0.8, n4 * 0.7 + cr * 0.3) * 0.7) * (0.55 + 0.65 * crown)[..., None]
cover = ss(0.30, 0.50, n1 + (n2 - 0.5) * 0.4 + 0.22 - C2 * 0.012 - H2 / 2500)
veg = mix(gc * (0.85 + 0.3 * n2)[..., None], tc, cover)
c = mix(rc, veg, forest)
c = c * (1 + 0.07 * n3)[..., None] * (0.7 + 0.3 * A2)[..., None]
c = mix(c, sand * (0.8 + 0.4 * n2)[..., None], ss(12, 4, H2 + n2 * 5) * ss(0.2, 0.06, S2) * ss(150, 50, I2))
c = mix(c, c * 0.6, ss(10, 0, H2))
# burn scars where the battle reached the shore
Y, X = np.mgrid[0:N, 0:N].astype(np.float32)
arena = np.hypot(x - 200, z - 700)
fires = []
rng = np.random.default_rng(12)
cand = np.argwhere((h > 40) & (h < 320) & (inl < 700) & (inl > 120) & (arena < 3800) & (slope < 0.45))
scar = np.zeros((N, N))
# nearest shores burn first
cand = cand[np.argsort(arena[cand[:, 0], cand[:, 1]] + rng.random(len(cand)) * 900)]
for j, i in cand:
    if len(fires) < 6 and all(math.hypot(i - a, j - b) > 110 for a, b in fires): fires.append((i, j))
for i, j in fires:
    scar = np.maximum(scar, np.exp(-(((X - i) ** 2 + (Y - j) ** 2) / (2 * 10.0 ** 2))))
sc2 = ss(0.25, 0.7, rs(scar, M) + (n2 - 0.5) * 0.5) * (rs(scar, M) > 0.02)
c = mix(c, np.array([0.07, 0.06, 0.055]) * (0.6 + 0.8 * n2)[..., None], sc2 * 0.9)
c[H2 < -6] = [0.12, 0.12, 0.11]
save(c, 'coast_a.webp', 80)
nrm2 = nrm.copy(); nrm2[h < -10] = [0, 1, 0]
save(np.stack([nrm2[..., 0] * .5 + .5, nrm2[..., 2] * .5 + .5, ao], -1), 'coast_n.webp', 88)
# shore map: r shallows, g sun shadow on land and sea, b forest cover
shore = np.where(land, 1.0, np.exp(-dist / 180.0))
shore = ndimage.gaussian_filter(shore, 1.5)
f1 = rs(forest * cover * (1 - sc2), N)
save(np.stack([shore, shadow, f1], -1), 'coast_m.webp', 88)

# tileable detail for close views: r canopy height, g rock height, b variation
T = 512
a1, a2, _ = worley(T, 24, 81); b1, _, _ = worley(T, 48, 82)
can = np.sqrt(np.clip(1 - a1 * 1.3, 0, 1)) * 0.7 + np.clip(1 - b1 * 1.2, 0, 1) * 0.3 + spectral(T, 1.5, 83, lo=30) * 0.08
rk = norm01(spectral(T, 2.2, 84, lo=4) + 1.5 * (1 - np.abs(spectral(T, 2.4, 85, lo=6))))
save(np.stack([norm01(can), rk, norm01(spectral(T, 2.4, 86, lo=3))], -1), 'ground.webp', 85)

fl = [[round((i + 0.5) / N * SIZE - SIZE / 2), round(float(h[j, i])), round((j + 0.5) / N * SIZE - SIZE / 2)] for i, j in fires]
open(os.path.join(core, 'coast.js'), 'w').write(
    '// Generated by tests/xwing/art/coast.py: collision heights (4 m steps) and shore fires.\n'
    f'export const COAST = {{ size: {SIZE:.0f}, n: 128, step: 4, hmax: {HMAX:.0f}, fires: {json.dumps(fl)}, h: "{base64.b64encode(cq.tobytes()).decode()}" }};\n')
print('fires', fl, 'max', h.max())
