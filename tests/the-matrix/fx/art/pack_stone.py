# Builds the textures of freshly broken stone used inside craters and on loose chunks (fx/craters.js).
#   python3 pack_stone.py [workdir] [outdir] [module]
# Sources (CC0, Poly Haven), fetched into <workdir> when missing:
#   rock_06            broad fractured faces
#   rock_face_03       crushed, chipped detail
#   marble_rock_01     ragged outline of a break
#   marble_rock_02     hairline cracks
# One repeat covers 1.6 m.
# Output, tileable, opaque and linear. Image rows run along +v (up the wall), so G points down the image.
#   stone_n.webp  R, G tangent normal, B height
#   stone_c.webp  R albedo with occlusion and light from above folded in (0.5 = mean),
#                 G breakup for the outline of a break, B cracks
#   fx/stonemap.js  the same height at low resolution, so carved geometry follows the texture
import base64
import json, os, subprocess, sys
import numpy as np
from PIL import Image
from scipy import ndimage
from scipy.spatial import cKDTree

here = os.path.dirname(os.path.abspath(__file__))
work = sys.argv[1] if len(sys.argv) > 1 else '/tmp/stone'
out = sys.argv[2] if len(sys.argv) > 2 else os.path.join(here, '../../../../games/the-matrix/assets/fx')
os.makedirs(work, exist_ok=True)
N = 1024

def fetch(url): return subprocess.run(['curl', '-sSL', '--retry', '3', '-A', 'fx-texture-build', url], capture_output=True, check=True).stdout
def src(name, kind, n=N):
    p = os.path.join(work, f'{name}_{kind}.jpg')
    if not os.path.exists(p):
        files = json.loads(fetch(f'https://api.polyhaven.com/files/{name}'))
        e = files[kind]['1k']; open(p, 'wb').write(fetch((e.get('jpg') or e['png'])['url']))
    return np.asarray(Image.open(p).convert('RGB').resize((n, n), Image.LANCZOS)).astype(np.float32) / 255

def blur(a, s): return ndimage.gaussian_filter(a, s, mode='wrap')
def norm(a, lo=1, hi=99):
    l, h = np.percentile(a, [lo, hi]); return np.clip((a - l) / (h - l), 0, 1)
def z(a): return (a - a.mean()) / (a.std() + 1e-6)
lum = lambda c: c @ np.array([0.3, 0.59, 0.11], np.float32)
def hp(a, s): return a - blur(a, s)
def tile2(a): return np.tile(a, (2, 2))
def fbm(scales, seed):
    r = np.random.default_rng(seed); acc = np.zeros((N, N), np.float32)
    for s, w in scales: acc += z(blur(r.standard_normal((N, N)).astype(np.float32), s)) * w
    return z(acc)

yy, xx = np.mgrid[0:N, 0:N].astype(np.float32)

def voronoi(count, seed, warp=None, k=2):
    r = np.random.default_rng(seed); pts = r.random((count, 2)) * N
    q = np.stack([xx, yy], -1).reshape(-1, 2)
    if warp is not None: q = q + warp.reshape(-1, 2)
    q = np.minimum(np.mod(q, N), N - 1e-3)
    d, i = cKDTree(pts, boxsize=N).query(q, k=k)
    off = q - pts[i[:, 0]]; off -= N * np.round(off / N)
    return d.reshape(N, N, k).astype(np.float32), i.reshape(N, N, k), off.reshape(N, N, 2).astype(np.float32), r

# ---------------------------------------------------------------- scanned relief
def sn(name, n=N):
    v = src(name, 'nor_gl', n) * 2 - 1
    return v[..., 0] / np.maximum(v[..., 2], 0.3), -v[..., 1] / np.maximum(v[..., 2], 0.3)
def disp(name, n=N, s=90): return z(hp(src(name, 'Displacement', n)[..., 0], s))
ax, ay = sn('rock_06'); bx, by = sn('rock_face_03')
ha, hb = disp('rock_06'), disp('rock_face_03', s=60)
# the crushed layer comes and goes in patches
mixk = np.clip(0.55 + fbm([(70, 1), (20, 0.3)], 5) * 0.3, 0.2, 0.95)
H = z(ha * (1.1 - mixk * 0.6) + hb * mixk)
h = np.clip(0.5 + H * 0.18, 0, 1)
ka, kb = 1.5 - mixk * 0.6, 0.5 + mixk
nx = ax * ka + bx * kb; ny = ay * ka + by * kb
l = np.sqrt(nx * nx + ny * ny + 1)
nx, ny, nz = nx / l, ny / l, 1 / l

# ---------------------------------------------------------------- albedo with baked light
# Light comes from above (+v, down the image).
L = np.array([0.35, 0.72, 0.6]); L /= np.linalg.norm(L)
lam = np.clip(nx * L[0] + ny * L[1] + nz * L[2], 0, 1)
ao = src('rock_06', 'arm')[..., 0] * (0.5 + 0.5 * src('rock_face_03', 'arm')[..., 0])
cav = np.clip(-z(hp(H, 6)) * 0.5, 0, 1.5) * 0.5 + np.clip(-z(hp(H, 24)) * 0.5, 0, 1.5) * 0.5
gl = z(hp(lum(src('rock_face_03', 'Diffuse')), 50)); ml = lum(src('marble_rock_02', 'Diffuse'))
dusty = fbm([(50, 1), (14, 0.4)], 51)
shade = (0.3 + lam) * ao * (1 - 0.35 * cav) * (1 + 0.08 * gl + 0.1 * dusty)
alb = np.clip(0.5 + z(shade) * 0.17, 0.05, 0.98)

# ---------------------------------------------------------------- outline breakup
w2 = np.stack([fbm([(20, 1), (6, 0.35), (2, 0.12)], 11), fbm([(20, 1), (6, 0.35), (2, 0.12)], 12)], -1)
def cells(count, seed, wk):
    d, i, off, r = voronoi(count, seed, w2 * wk)
    val = r.standard_normal(count).astype(np.float32); g = r.standard_normal((count, 2)).astype(np.float32) * np.sqrt(count) / N
    c = i[..., 0]
    return val[c] + (off[..., 0] * g[c, 0] + off[..., 1] * g[c, 1]) * 0.8
c1, c2, c3 = cells(50, 21, 6), cells(200, 22, 4), cells(800, 23, 2)
brk = norm(blur(z(c1) * 0.45 + z(c2) * 0.4 + z(c3) * 0.2, 1.0) + disp('marble_rock_01', s=70) * 0.6 + fbm([(60, 1)], 24) * 0.4, 0.5, 99.5)

# ---------------------------------------------------------------- cracks
w3 = np.stack([fbm([(30, 1), (8, 0.3), (2.5, 0.1)], 31), fbm([(30, 1), (8, 0.3), (2.5, 0.1)], 32)], -1)
def crack(count, seed, width, wk):
    d, i, off, r = voronoi(count, seed, w3 * wk)
    e = d[..., 1] - d[..., 0]
    keep = r.random((count, count)) < 0.6
    a, b = np.minimum(i[..., 0], i[..., 1]), np.maximum(i[..., 0], i[..., 1])
    return np.clip(1 - e / width, 0, 1) * keep[a, b]
cr = np.maximum(crack(28, 41, 5.0, 16), crack(110, 42, 3.2, 9) * 0.7)
cr *= np.clip(0.6 + fbm([(25, 1)], 43) * 0.6, 0, 1)
# fine scanned cracks
sc = np.clip(-z(hp(ml, 3)) - 2.0, 0, 1.5) * 0.3 * (np.abs(z(hp(ml, 12))) < 1.5)
cr = np.clip(np.maximum(blur(cr, 0.6) * 1.3, sc), 0, 1)

def save(x, name, q):
    p = os.path.join(out, name); Image.fromarray((np.clip(x, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGB').save(p, quality=q, method=6)
    print(name, os.path.getsize(p) // 1024, 'KB')
save(np.dstack([alb, brk, cr]), 'stone_c.webp', 88)
save(np.dstack([nx * 0.5 + 0.5, ny * 0.5 + 0.5, h]), 'stone_n.webp', 86)

# low-resolution height and breakup for the carved field
M = 128
def low(a):
    a = blur(a, N / M * 0.5).reshape(M, N // M, M, N // M).mean((1, 3))
    return (np.clip(0.5 + z(a) * 0.2, 0, 1) * 255 + 0.5).astype(np.uint8)
mod = sys.argv[3] if len(sys.argv) > 3 else os.path.join(here, '../../../../games/the-matrix/fx/stonemap.js')
enc = lambda a: base64.b64encode(low(a).tobytes()).decode()
open(mod, 'w').write(f"""// Generated by tests/the-matrix/fx/art/pack_stone.py. Height and breakup of the stone textures, {M}x{M}, one byte each.
export const STONE_N = {M};
export const STONE_H = '{enc(H)}';
export const STONE_B = '{enc(brk)}';
""")
if os.environ.get('PREVIEW'):
    im = np.hstack([alb, brk, h])[::-1]
    Image.fromarray((np.clip(im, 0, 1) * 255).astype(np.uint8)).resize((1800, 600)).save(os.environ['PREVIEW'])
