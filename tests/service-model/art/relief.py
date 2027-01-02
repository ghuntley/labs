"""Height fields for parallax occlusion mapping: assets/mat/<name>_h.webp.
White is the face of the geometry and black the floor of the relief. The
shader reads occlusion and worn ridges from the coarser mips.

Scans use their measured displacement. Surfaces without one are integrated
from their normal maps, coursed masonry is rebuilt joint by joint, and the
painted surfaces hand over the heights they were drawn from."""
import os, sys, glob
import numpy as np
from PIL import Image
from scipy import ndimage
import textures as T
from pack import ASSETS

N = 512
M = ASSETS + '/mat'

# surfaces carried over from games/inception, matched to their Poly Haven scans
BORROWED = {'aerial': 'aerial_rocks_02', 'asphalt': 'asphalt_02', 'board': 'wood_textured_concrete', 'brick': 'red_brick',
            'cobble': 'cobblestone_04', 'concrete': 'concrete_wall_006', 'corrugated': 'corrugated_iron', 'leather': 'brown_leather',
            'metal': 'blue_metal_plate', 'parquet': 'herringbone_parquet', 'paving': 'concrete_pavement', 'planks': 'weathered_planks',
            'plate': 'metal_plate_02', 'rock': 'rock_face_03', 'rock2': 'cliff_side', 'rubble': 'rubble', 'sand': 'coast_sand_01',
            'slab': 'concrete_slab_wall', 'stone': 'sandstone_blocks_08', 'velvet': 'velour_velvet', 'walnut': 'natural_walnut_veneer'}
SOURCE = {**BORROWED, **{k: v[0] for k, v in T.SCANS.items()}}
SOURCE.pop('castle')  # its displacement map is blank
COURSED = {'ashlar': (3.5, .12, 120, 60), 'castle': (3.5, .35, 75, 80), 'marble': (2, .03, 120, 80), 'panels': (2.5, .02, 120, 120),
           'checker': (2.5, .06, 80, 80), 'flag': (2.5, .15, 120, 120), 'stone': (2.5, .25, 60, 70)}  # joint width px, face relief, least block width and course
FIND = {'flag': (.2, .5), 'castle': (.27, .38)}  # how faint a course and a perpend may be
SKIP = {'waves', 'binary', 'aerial', 'snow'}
MASONRY = {'brick', 'redbrick', 'mossbrick', 'stone', 'paving', 'flag', 'checker', 'tiles', 'cracks', 'planks', 'parquet', 'boards', 'marble', 'slate', 'cobble'}


def blur(a, s): return ndimage.gaussian_filter(a, s, mode='wrap')
def norm(a, lo=1, hi=99):
    l, h = np.percentile(a, [lo, hi]); return np.clip((a - l) / max(h - l, 1e-9), 0, 1)
def resize(a, n=N): return np.asarray(Image.fromarray(a.astype(np.float32)).resize((n, n), Image.BOX)).astype(float)


def normals(k):
    a = T.load(f'{M}/{k}_n.webp', N).astype(float)
    x, y = a[..., 0] * 2 - 1, a[..., 1] * 2 - 1
    z = np.sqrt(np.maximum(1 - x * x - y * y, .1))
    return -x / z, y / z, a[..., 2]


def integrate(gx, gy, cut=1.5):
    """Frankot-Chellappa integration of a periodic gradient field."""
    fx = np.fft.fftfreq(N)[None, :] * 2 * np.pi; fy = np.fft.fftfreq(N)[:, None] * 2 * np.pi
    den = fx ** 2 + fy ** 2 + (2 * np.pi / N * cut) ** 2
    H = (-1j * fx * np.fft.fft2(gx) - 1j * fy * np.fft.fft2(gy)) / den; H[0, 0] = 0
    return np.fft.ifft2(H).real


def displacement(a):
    f = T.files(a)
    for kk in f:
        if kk.lower() in ('displacement', 'disp') and '1k' in f[kk]:
            e = f[kk]['1k']; x = e.get('png') or e.get('jpg')
            d = np.asarray(Image.open(T.get(x['url'], os.path.basename(x['url'])))).astype(float)
            return resize(d[..., 0] if d.ndim == 3 else d)


def peaks(p, gap, k=.35):
    p = p - np.median(p); thr = p.max() * k; out = []
    for i in np.argsort(-p):
        if p[i] < thr: break
        if all(min(abs(i - j), N - abs(i - j)) >= gap for j in out): out.append(int(i))
    return sorted(out)


def coursed(k, gx, gy):
    """Find bed joints and perpends, then sink them and round each arris."""
    w, face, gw, gh = COURSED[k]
    # a groove rises on one lip and falls on the other
    vy = np.roll(gy, 2, 0) - np.roll(gy, -2, 0); vx = np.roll(gx, 2, 1) - np.roll(gx, -2, 1)
    vy, vx = blur(-vy, 1), blur(-vx, 1)
    if k in SOURCE:  # measured joints are valleys in the displacement
        d = displacement(SOURCE[k]); v = blur(d, 8) - blur(d, 1); vy = vx = v
    kr, kc = FIND.get(k, (.35, .35))
    rows = peaks(vy.mean(1), gh, kr)
    joint = np.zeros((N, N)); tone = np.zeros((N, N)); R = np.random.default_rng(len(k))
    for i, r0 in enumerate(rows):
        r1 = rows[(i + 1) % len(rows)]; span = (r1 - r0) % N or N
        ys = (r0 + np.arange(span)) % N
        cols = peaks(vx[ys[6:-6]].mean(0), gw, kc)
        joint[r0] = 1
        for j, c0 in enumerate(cols):
            c1 = cols[(j + 1) % len(cols)]; xs = (c0 + np.arange((c1 - c0) % N or N)) % N
            joint[ys, c0] = 1; tone[np.ix_(ys, xs)] = R.random()
    d = ndimage.distance_transform_edt(np.tile(joint, (3, 3)) == 0)[N:2 * N, N:2 * N]
    chip = (T.noise(N, 48, 5, 3) - .5) * w * (1.6 if k == 'castle' else .7)
    t = np.clip((d + chip - w * .3) / w, 0, 1); prof = t * t * (3 - 2 * t)
    fine = norm(integrate(gx, gy, 16)) - .5
    return prof * (.88 + .08 * tone + fine * face)


def painted():
    got = {}; hn, sv = T.hnorm, T.save; last = []
    T.hnorm = lambda h, k=4: (last.append(np.asarray(h, float)), hn(h, k))[1]
    T.save = lambda name, *a, **o: got.__setitem__(name, resize(last[-1]))
    for f in (T.books, T.junk, T.racks, T.damask, T.persian, T.carpet): f()
    T.hnorm, T.save = hn, sv
    return got


def facade(k, gx, gy, rough):
    """Glazing sits back behind the mullions."""
    glass = np.clip((.4 - rough) / .22, 0, 1)
    if k.startswith('ruin'):
        lum = T.load(f'{M}/{k}.webp', N).mean(-1).astype(float)
        frame = norm(blur(lum, 1.5), 30, 92)
        h = np.maximum(frame * .9, .15) * (1 - glass) + .1 * glass
    else:
        h = (1 - glass) * (.75 + .25 * norm(integrate(gx, gy, 6))) + .1
    return blur(h, 1.0)


def build(k, P):
    gx, gy, rough = normals(k)
    if k in P: h = norm(P[k], .5, 99.5)
    elif k in COURSED: h = np.clip(coursed(k, gx, gy), 0, 1)
    elif k.startswith(('fac', 'ruin')): h = facade(k, gx, gy, rough)
    elif k in SOURCE:
        d = displacement(SOURCE[k])
        # take out the broad swell of the scan so the tile sits flush
        if k in ('stone', 'flag', 'checker', 'marble'): d = d - blur(d, 40) * .9
        elif k in MASONRY: d = d - blur(d, 22) * .95
        elif k in ('metal', 'corrugated', 'corrust', 'grate', 'panelw', 'slab'): pass
        else: d = d - blur(d, 60) * .85
        h = norm(d, 1.5, 97)
    else: h = norm(integrate(gx, gy, 4), 1.5, 98)
    if k in MASONRY and k not in ('slate', 'cobble'):
        # faces stay near the plane; the joints do the receding
        h = np.clip(h / max(np.percentile(h, 70), .3) * .95, 0, 1) ** .85
    if k in ('zinc', 'metal', 'grate'):  # raised ribs: keep most of the sheet near the plane
        h = .45 + .55 * h if k != 'grate' else .3 + .7 * h
    if k == 'books': h = np.where(h > .97, 1, h * .85)
    h = blur(h, .7)
    Image.fromarray(T.u8(h)).convert('RGB').save(f'{M}/{k}_h.webp', quality=80, method=5)
    print('relief', k, f'{h.mean():.2f}', flush=True)


if __name__ == '__main__':
    names = sys.argv[1:] or sorted(os.path.basename(p)[:-7] for p in glob.glob(M + '/*_n.webp'))
    P = painted()
    for k in names:
        if k not in SKIP: build(k, P)
