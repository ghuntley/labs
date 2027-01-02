# Builds mat/<k>_h.webp, the height field each surface's parallax occlusion mapping marches through.
# White is the top of the relief. Also paints the cinder-block wall. python3 heights.py <cache dir>
import sys, os
import numpy as np
from PIL import Image
from scipy import ndimage
sys.path.insert(0, os.path.dirname(__file__))
from pack import ROOT
from fetch import TEX

SRC = sys.argv[1]
# Broad relief that reads at room scale gets a larger map; shallow surfaces get a small one.
BIG = {'brick', 'panels', 'ribbed', 'paving', 'leaves'}
SMALL = {'walnut', 'oak', 'terrazzo', 'lino', 'polish', 'cfloor', 'metal', 'plaster', 'carpet', 'fabric', 'wool', 'leather', 'snow', 'ceiling', 'plywood', 'corr', 'deck', 'dtiles', 'cord', 'rubble', 'gravel', 'dry'}
# How much of the slow swell to drop, and how firmly faces flatten toward the top.
SWELL = {'brick': .9, 'ybrick': .9, 'paving': .9, 'tiles': .9, 'facade': .9, 'grate': .9, 'planks': .9, 'asphalt': .8, 'terrazzo': .9, 'concrete': .7}
FIRM = {'brick': .6, 'ybrick': .6, 'paving': .7, 'tiles': .8, 'facade': .6, 'grate': .6, 'planks': .7, 'panels': .4, 'ribbed': .3}

def img(a): return Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8))
def save(h, k): img(h).save(f'{ROOT}/mat/{k}_h.webp', quality=70, method=6)
def load(f, s, mode='RGB'): return np.asarray(Image.open(f'{SRC}/tex/{f}.jpg').convert(mode).resize((s, s), Image.LANCZOS), np.float32) / 255

def from_normals(n):
    # Frankot-Chellappa integration, for the few scans without displacement.
    gx, gy = -(n[..., 0] * 2 - 1), (n[..., 1] * 2 - 1)
    wx, wy = np.meshgrid(np.fft.fftfreq(n.shape[1]) * 2 * np.pi, np.fft.fftfreq(n.shape[0]) * 2 * np.pi)
    d = wx ** 2 + wy ** 2; d[0, 0] = 1
    z = (-1j * wx * np.fft.fft2(gx) - 1j * wy * np.fft.fft2(gy)) / d; z[0, 0] = 0
    return np.real(np.fft.ifft2(z))

for k in TEX:
    if k == 'block': continue
    s = 1024 if k in BIG else 256 if k in SMALL else 512
    f = f'{SRC}/tex/{k}_h.jpg'
    h = load(k + '_h', s, 'L') if os.path.exists(f) else from_normals(load(k + '_n', s))
    h = h - SWELL.get(k, .6) * ndimage.gaussian_filter(h, s / (10 if k in SWELL else 6), mode='wrap')
    lo, hi = np.percentile(h, [1, 95])
    h = np.clip((h - lo) / max(hi - lo, 1e-4), 0, 1)
    firm = FIRM.get(k, 0)
    if firm: t = np.clip(h / .8, 0, 1); h = h * (1 - firm) + t * t * (3 - 2 * t) * firm
    save(ndimage.gaussian_filter(h, 0.8, mode='wrap'), k)

S = 512
def tiles(k, gap, holes=False):
    y, x = np.mgrid[0:S, 0:S] / S * 2; fx, fy = x % 1, y % 1
    edge = np.minimum(np.minimum(fx, 1 - fx), np.minimum(fy, 1 - fy))
    h = np.clip(edge / (gap * 1.6), 0, 1); h = h * h * (3 - 2 * h)
    if holes:
        u, v = (x * 24) % 1 - .5, (y * 24) % 1 - .5
        h = h - np.clip(1 - np.hypot(u, v) / .3, 0, 1) * (edge > .08) * .7
    save(h, k)
tiles('raised', .012); tiles('acoustic', .02, True)

# Painted cinder block: 400 x 200 mm units in running bond over 1.6 m, pitted with scanned concrete.
rs = np.random.default_rng(11)
def grain(s, f):
    g = ndimage.gaussian_filter(rs.standard_normal((s, s)), f, mode='wrap'); return g / g.std()
def normals(h, k):
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k
    n = np.dstack([-dx, dy, np.ones_like(h)]); n /= np.linalg.norm(n, axis=-1, keepdims=True); return n[..., :2] * .5 + .5
s = 1024
y, x = np.mgrid[0:s, 0:s] / s
row = (y * 8).astype(int); u = x * 4 + (row % 2) * .5; col = u.astype(int) % 4
fu, fv = u % 1, (y * 8) % 1
edge = np.minimum(np.minimum(fu, 1 - fu) * .4, np.minimum(fv, 1 - fv) * .2)  # metres from the joint
edge = edge + grain(s, 6) * .0008
face = np.clip((edge - .004) / .008, 0, 1); face = face * face * (3 - 2 * face)
scan = load('cfloor_d', s, 'L'); scan = (scan - ndimage.gaussian_filter(scan, 20, mode='wrap')); scan /= scan.std()
pits = np.clip((grain(s, 1.3) - 1.6) * 2, 0, 1)
cell = rs.random((8, 4))[row, col]
h = face * (.86 + cell * .08 + scan * .02 - pits * .12) + (1 - face) * (.1 + grain(s, 2) * .04)
h = ndimage.gaussian_filter(h, .8, mode='wrap')
l = .5 * (1 + (cell - .5) * .08 + scan * .05 + grain(s, 30) * .03 - pits * .25) * (.62 + .38 * face)
c = np.where(l <= .0031308, l * 12.92, 1.055 * np.maximum(l, 0) ** (1 / 2.4) - .055)
img(np.dstack([c, c, c])).save(f'{ROOT}/mat/block.webp', quality=74, method=6)
r = np.clip(.62 + scan * .06 + pits * .2 + (1 - face) * .2, 0, 1)
img(np.dstack([normals(h, 5.0), r])).save(f'{ROOT}/mat/block_n.webp', quality=80, method=6)
save(h, 'block')
