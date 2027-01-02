# Packs the four layers of the tunnelling cut-away into two stacked strips.
#   strata.webp    colour, with occlusion folded in and each layer brought to a known mean
#   strata_n.webp  normal x, normal y (OpenGL), height
# usage: strata.py <work dir> <assets dir>
import sys, os
import numpy as np
from scipy import ndimage
from PIL import Image
sys.path.insert(0, os.path.dirname(__file__))
import fetch

S = 640
# layer: source, target mean linear colour, share of the source's own hue kept
LAYERS = [
    ('excavated_soil_wall', (0.27, 0.165, 0.095), 0.8),   # soil
    ('marble_cliff_05', (0.25, 0.235, 0.21), 0.6),        # limestone
    ('dark_rock', (0.05, 0.056, 0.075), 0.5),             # hard rock
    ('rock_face_04', (0.24, 0.2, 0.16), 0.5),             # walls of the workings
    ('cliff_side', (0.25, 0.2, 0.15), 0.7),
    ('red_mud_stones', (0.3, 0.2, 0.13), 0.8),
]


def rd(work, k, s, mode='RGB'):
    p = f'{work}/tex/{k}_{s}.jpg'
    if not os.path.exists(p): return None
    return np.asarray(Image.open(p).convert(mode).resize((S, S), Image.LANCZOS)).astype(np.float32) / 255


def norm(a, lo=1, hi=99):
    l, h = np.percentile(a, [lo, hi]); return np.clip((a - l) / max(h - l, 1e-6), 0, 1)


def load(work, k, mean, keep):
    fetch.tex(work, k, k)
    c = rd(work, k, 'c') ** 2.2
    n = rd(work, k, 'n') * 2 - 1
    h = rd(work, k, 'h', 'L'); o = rd(work, k, 'o', 'L')
    blur = lambda x, s: ndimage.gaussian_filter(x, s, mode='wrap')
    h = norm(h - 0.8 * blur(h, S / 10))
    cav = np.clip(1 - np.maximum(blur(h, 6) - h, 0) * 1.8 - (1 - h) * 0.25, 0.3, 1)
    occ = np.minimum(o, cav) if o is not None else cav
    lum = c @ np.array([.3, .59, .11], np.float32)
    # flatten broad swings so tiling hides, then lift contrast
    rel = lum / (0.35 * blur(lum, S / 8) + 0.65 * lum.mean())
    rel = np.clip(rel, 0.2, 3) ** 1.25
    hue = c / np.maximum(lum[..., None], 1e-3); hue = hue / hue.reshape(-1, 3).mean(0)
    hue = 1 + (np.clip(hue, 0.4, 2) - 1) * keep
    col = np.array(mean, np.float32) * rel[..., None] * hue * (0.45 + 0.55 * occ[..., None])
    col *= np.array(mean, np.float32) / col.reshape(-1, 3).mean(0)
    return col, n[..., :2], h


def mix(a, b, k):
    k3 = k[..., None]
    return a[0] * (1 - k3) + b[0] * k3, a[1] * (1 - k3) + b[1] * k3, a[2] * (1 - k) + b[2] * k


def main(work, out):
    soil, lime, hard, wall, bed, stones = [load(work, *l) for l in LAYERS]
    # pebbles sit in the soil; bedding runs through the limestone
    soil = mix(soil, stones, np.clip((stones[2] - 0.62) * 5, 0, 1) * 0.8)
    lime = mix(lime, (bed[0] * np.array([1.0, 1.15, 1.35], np.float32), bed[1], bed[2]), np.full((S, S), 0.35, np.float32))
    lime = (lime[0], lime[1] * 1.5, lime[2])
    L = [soil, lime, hard, wall]
    os.makedirs(out, exist_ok=True)
    col = np.concatenate([l[0] for l in L], 0)
    Image.fromarray((np.clip(col, 0, 1) ** (1 / 2.2) * 255 + .5).astype(np.uint8)).save(f'{out}/strata.webp', quality=80, method=6)
    dat = np.concatenate([np.dstack([l[1] * 0.5 + 0.5, l[2]]) for l in L], 0)
    Image.fromarray((np.clip(dat, 0, 1) * 255 + .5).astype(np.uint8)).save(f'{out}/strata_n.webp', quality=82, method=6)


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
