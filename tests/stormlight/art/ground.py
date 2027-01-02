"""Scans for the ground underfoot, written to assets/ground/ and loaded per place (js/ground.js).

  python ground.py [OUT_DIR [name,name]]

Sources are CC0 scans from Poly Haven and ambientCG. <name>.webp is colour, <name>_n.webp normal xy + roughness and
<name>_h.webp height. Scans named after a shared surface keep its mean colour, so tints chosen for it still hold.
bed_*.webp and bed_*2.webp hold the lay of the land over some twenty metres.
"""
import io, os, sys, json, subprocess, zipfile, concurrent.futures as cf
import numpy as np
from PIL import Image
from scipy import ndimage

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.environ.get('SL_SRC', '/tmp/src') + '/ground'
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '../../../games/stormlight/assets/ground')
ONLY = sys.argv[2].split(',') if len(sys.argv) > 2 else None
OLD = os.path.join(HERE, '../../../games/stormlight/assets/tex')

# a: asset; like: shared surface whose mean colour is kept; k: gain on it; sat, con: saturation and contrast;
# broad: share of broad blotching kept; r: roughness range; wide: how broad the relief kept is
SCANS = {
    'ground': dict(a='marble_cliff_06', sat=0.75, con=0.72, broad=0.5, r=(0.62, 0.92), bump=0.17, wide=10),
    'cracked': dict(a='marble_rock_01', sat=0.75, con=0.7, broad=0.5, r=(0.7, 0.95)),
    'dirt': dict(a='dry_ground_rocks', sat=1.0, con=1.1, broad=0.7, r=(0.8, 1.0), bump=0.22),
    'ash': dict(a='burned_ground_01', sat=0.95, con=1.0, broad=0.5, r=(0.75, 1.0), N=768),
    'mud': dict(a='brown_mud_rocks_01', sat=1.0, con=0.95, broad=0.5, r=(0.55, 0.9), N=768),
    'moss': dict(a='mossy_rock', sat=1.0, con=1.0, broad=0.5, r=(0.8, 1.0), N=768),
    # loose stuff that settles between the others
    'grit': dict(a='rocks_ground_09', like='ground', k=0.95, sat=0.7, con=0.9, broad=0.5, r=(0.8, 1.0), N=768),
    'scree': dict(a='rocks_ground_08', like='dirt', k=0.95, sat=0.8, con=0.9, broad=0.5, r=(0.75, 1.0), N=768),
}


def curl(url, dst=None):
    a = ['curl', '-sfL', '--retry', '3', '-A', 'stormlight-art/1.0', url]
    return subprocess.check_output(a + (['-o', dst] if dst else []))


def fetch(a, res=1):
    d = f'{SRC}/{a}_{res}k'
    if os.path.exists(f'{d}/h.jpg'): return d
    os.makedirs(d, exist_ok=True)
    if a[0].isupper():
        zf = zipfile.ZipFile(io.BytesIO(curl(f'https://ambientcg.com/get?file={a}_{res}K-JPG.zip')))
        for tag, n in (('Color', 'd'), ('NormalGL', 'n'), ('Roughness', 'r'), ('AmbientOcclusion', 'o'), ('Displacement', 'h')):
            hit = [f for f in zf.namelist() if f.endswith(f'_{tag}.jpg')]
            if hit: open(f'{d}/{n}.jpg', 'wb').write(zf.read(hit[0]))
    else:
        f = json.loads(curl(f'https://api.polyhaven.com/files/{a}'))
        for m, n in (('Diffuse', 'd'), ('nor_gl', 'n'), ('arm', 'a'), ('Displacement', 'h')): curl(f[m][f'{res}k']['jpg']['url'], f'{d}/{n}.jpg')
    return d


def load(p, S, mode='RGB'): return np.asarray(Image.open(p).convert(mode).resize((S, S), Image.LANCZOS), float) / 255
def img(a): return Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8))
def lum(a): return a @ np.array([0.3, 0.59, 0.11])
def blur(a, s): return ndimage.gaussian_filter(a, s, mode='wrap')
def z(v): return (v - v.mean()) / (v.std() + 1e-6)
def spread(h, lo=1.0, hi=99.0):
    a, b = np.percentile(h, [lo, hi]); return np.clip((h - a) / (b - a + 1e-6), 0, 1)
def resize(h, S): return np.asarray(Image.fromarray(h.astype(np.float32)).resize((S, S), Image.LANCZOS), float)


def fbm(n, base=4, octaves=5, seed=0, aniso=1):
    r = np.random.default_rng(seed); out = np.zeros((n, n)); amp = 1
    for o in range(octaves):
        f = base * 2 ** o; g = r.random((f * aniso, f))
        out += ndimage.zoom(g, (n / (f * aniso), n / f), order=3, mode='grid-wrap', grid_mode=True) * amp; amp *= 0.5
    return spread(out, 0.5, 99.5)


def scan(a, S, res=1):
    d = fetch(a, res)
    c, n, h = load(f'{d}/d.jpg', S), load(f'{d}/n.jpg', S), load(f'{d}/h.jpg', S, 'L')
    if os.path.exists(f'{d}/a.jpg'):
        arm = load(f'{d}/a.jpg', S); o, r = arm[..., 0], arm[..., 1]
    else:
        r = load(f'{d}/r.jpg', S, 'L'); o = load(f'{d}/o.jpg', S, 'L') if os.path.exists(f'{d}/o.jpg') else np.ones((S, S))
    return c, n, o, r, h


def build(k, P=None, like=None):
    P = P or SCANS[k]; S = P.get('S', 1024)
    c, n, o, r, h = scan(P['a'], S, P.get('res', 2 if S > 1024 else 1))
    want = load(f'{OLD}/{like or P.get("like", k)}.webp', 256).reshape(-1, 3).mean(0) * P.get('k', 1)
    # broad blotches give the repeat away; the shader puts variation back at a larger scale
    b = blur(lum(c), S / 10); c = c * ((b.mean() / np.maximum(b, 0.03)) ** (1 - P['broad']))[..., None]
    c = c * (0.6 + 0.4 * o[..., None])
    l = lum(c)[..., None]; c = l + (c - l) * P['sat']
    m = c.reshape(-1, 3).mean(0); c = np.maximum(m + (c - m) * P['con'], 0.01)
    for _ in range(4): c = np.clip(c * (want / c.reshape(-1, 3).mean(0)), 0, 1)
    img(c).save(f'{OUT}/{k}.webp', quality=P.get('q', 74), method=5)
    rr = P['r'][0] + (P['r'][1] - P['r'][0]) * spread(r, 2, 98)
    # level each scan and bring all to a like strength, or turned patches would show as facets
    v = n * 2 - 1; t = v[..., :2] / np.maximum(v[..., 2:], 0.3)
    for i in (0, 1): t[..., i] -= blur(t[..., i], S / 8)
    t *= P.get('bump', 0.2) / (t.std() + 1e-6)
    v = np.concatenate([t, np.ones((S, S, 1))], -1); v /= np.linalg.norm(v, axis=-1, keepdims=True)
    N = P.get('N', 1024); img(np.stack([v[..., 0] * 0.5 + 0.5, v[..., 1] * 0.5 + 0.5, rr], -1)).resize((N, N), Image.LANCZOS).save(f'{OUT}/{k}_n.webp', quality=75, method=5)
    H = 512; hh = resize(h, H)
    f = spread(blur(hh - blur(hh, H / P.get('wide', 8)), 0.8), 1.5, 98.5) ** 0.85
    img(f).save(f'{OUT}/{k}_h.webp', quality=85, method=5)
    return k


def detail():
    """Close grain of stone laid over the wider scans: colour about mid grey, and normals."""
    S = 512; c, n, o, r, h = scan('Rock042S', S)
    g = lum(c); g = z(g - blur(g, 12))
    img(0.5 + 0.1 * g).save(f'{OUT}/detail.webp', quality=80, method=5)
    v = n * 2 - 1; t = v[..., :2] / np.maximum(v[..., 2:], 0.3)
    for i in (0, 1): t[..., i] -= blur(t[..., i], 12)
    t *= 0.25 / (t.std() + 1e-6); v = np.concatenate([t, np.ones((S, S, 1))], -1); v /= np.linalg.norm(v, axis=-1, keepdims=True)
    img(np.stack([v[..., 0] * 0.5 + 0.5, v[..., 1] * 0.5 + 0.5, np.full((S, S), 0.8)], -1)).save(f'{OUT}/detail_n.webp', quality=80, method=5)
    

def even(v):
    """Ranks spread evenly over 0..1, so that a threshold covers a known share."""
    o = np.argsort(v, axis=None); r = np.empty(v.size); r[o] = np.linspace(0, 1, v.size); return r.reshape(v.shape)


def save_bed(k, h, tone, fill, expo, slope, swell=None):
    """bed_k: height, tone, where loose stuff settles. bed_k2: slope along x and z, where the second surface shows."""
    S = h.shape[0]; g = blur(h if swell is None else swell, 6); fill, expo = even(fill), even(expo); tone = 0.5 + (tone - tone.mean()) * 0.17 / tone.std()
    dx = (np.roll(g, -1, 1) - np.roll(g, 1, 1)) * S / 2; dy = (np.roll(g, -1, 0) - np.roll(g, 1, 0)) * S / 2
    s = slope / (np.sqrt((dx ** 2 + dy ** 2).mean()) + 1e-9)
    img(np.stack([h, tone, fill], -1)).save(f'{OUT}/{k}.webp', quality=80, method=5)
    img(np.stack([0.5 - dx * s, 0.5 - dy * s, expo], -1)).resize((512, 512), Image.LANCZOS).save(f'{OUT}/{k}2.webp', quality=85, method=5)


def bed_rock():
    """Worn tableland: broad slabs parted by fissures, scoured in streaks by the storms."""
    S = 1024
    c, n, o, r, h = scan('marble_cliff_06', S)
    c5, _, _, _, h5 = scan('marble_cliff_05', S)
    slab = z(h - 0.5 * blur(h, S / 6)); broad = z(h5 - 0.5 * blur(h5, S / 6))
    hh = spread(0.6 * slab + 0.6 * broad + 0.5 * z(fbm(S, 3, 4, 3)), 0.5, 99.5)
    l5, l6 = lum(c5), lum(c)
    streak = z(fbm(S, 3, 5, 8, aniso=4))
    tone = spread(0.8 * z(l5 - 0.5 * blur(l5, S / 6)) + 0.5 * z(blur(l6, 2)) + 0.3 * streak, 1, 99)
    hollow = z(blur(hh, S / 24) - blur(hh, 2))
    fill = spread(hollow * 0.9 + z(fbm(S, 4, 5, 21, aniso=2)) * 0.8 - 0.4 * z(hh), 2, 98)
    expo = spread(z(fbm(S, 3, 5, 31)) + 0.5 * z(blur(h5, 8)), 2, 98)
    save_bed('bed_rock', hh, tone, fill, expo, 0.05, 0.3 * blur(slab, 8) + broad + z(fbm(S, 4, 3, 3)))


def bed_earth():
    """Trodden earth: soft swells, scoured runs and drifts of looser stuff."""
    S = 1024
    c, n, o, r, h = scan('aerial_ground_rock', S)
    c2, _, _, _, h2 = scan('dirt_aerial_02', S)
    hh = spread(0.8 * z(blur(h, 3) - 0.6 * blur(h, S / 6)) + 0.3 * z(blur(h2, 6) - 0.6 * blur(h2, S / 6)) + 0.7 * z(fbm(S, 3, 4, 5)), 0.5, 99.5)
    l, l2 = lum(c), lum(c2)
    tone = spread(0.8 * z(l - 0.5 * blur(l, S / 6)) + 0.35 * z(blur(l2, 4) - 0.5 * blur(l2, S / 6)), 1, 99)
    hollow = z(blur(hh, S / 16) - blur(hh, 3))
    fill = spread(hollow * 0.7 + z(fbm(S, 4, 6, 23)) * 0.8 + 0.5 * z(blur(l2, 4)), 2, 98)
    expo = spread(z(fbm(S, 3, 5, 33)) + 0.6 * z(blur(hh, 8)), 2, 98)
    save_bed('bed_earth', hh, tone, fill, expo, 0.04)


BEDS = {'bed_rock': bed_rock, 'bed_earth': bed_earth, 'detail': detail}


def bed(k): BEDS[k](); return k


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    todo = [k for k in [*SCANS, *BEDS] if not ONLY or k in ONLY]
    with cf.ThreadPoolExecutor(6) as ex: list(ex.map(lambda k: fetch(SCANS[k]['a']), [k for k in todo if k in SCANS]))
    with cf.ProcessPoolExecutor(4) as ex: print(list(ex.map(build, [k for k in todo if k in SCANS])) + list(ex.map(bed, [k for k in todo if k in BEDS])))
