"""HDR environments from Poly Haven (CC0), stored square-root encoded against a ceiling `range`.
Every map is a full equirectangular panorama. python build_sky.py"""
import subprocess
from texlib import *
from sources import HDRIS


def read_hdr(path):
    head = open(path, 'rb').read(400); i = head.index(b'\n\n') + 2
    _, H, _, W = head[i:head.index(b'\n', i)].split(); H, W = int(H), int(W)
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-f', 'rawvideo', '-pix_fmt', 'gbrpf32le', '-'], capture_output=True, check=True).stdout
    g, b, r = np.frombuffer(raw, '<f4').reshape(3, H, W)
    return np.nan_to_num(np.stack([r, g, b], -1))


def half(a): H, W, C = a.shape; return a.reshape(H // 2, 2, W // 2, 2, C).mean((1, 3))


info = {}
for name, a in HDRIS.items():
    h = read_hdr(f'{SRC}/ph/{a}.hdr'); sky = a.endswith('_puresky')
    if not sky: h = half(h)
    H, W, _ = h.shape; L = lum(h); up = slice(0, H // 2)
    sm = ndimage.uniform_filter(L[up], 5); sy, sx = np.unravel_index(np.argmax(sm), sm.shape)
    lat = (0.5 - (np.arange(H) + .5) / H) * np.pi; wgt = (np.cos(lat)[:, None] * np.ones(W)).astype(np.float32)
    reg = up if sky else slice(0, H)
    # the sun itself is drawn by the key light; lamps in the other maps keep their sparkle
    cap = np.percentile(L[reg], 99.0) * 1.5 if sky and name != 'stars' else np.percentile(L[reg], 99.7) * 6
    e = h * np.minimum(1, cap / np.maximum(L, 1e-8))[..., None]
    avg = (e[reg] * wgt[reg][..., None]).sum((0, 1)) / wgt[reg].sum()
    k = (.5 if sky else .3) / max(float(lum(avg)), 1e-8)
    e = e * k
    RANGE = float(min(cap * k, 10.0 if not sky else 8.0))
    if sky:  # below the horizon of a pure sky, hold the horizon
        e[H // 2 + H // 64:] = e[H // 2 + H // 64 - 1]
    save(np.sqrt(np.clip(e / RANGE, 0, 1)), f'{OUT}/env/{name}.webp', 88)
    r3 = lambda v: [round(float(c), 4) for c in v]
    info[name] = dict(u=round(sx / W, 4), el=round(float(lat[sy]), 3), hor=r3(e[int(H * .46):int(H * .5)].mean((0, 1))), zen=r3(e[:H // 8].mean((0, 1))),
                      avg=r3(avg * k), range=round(RANGE, 3), sky=1 if sky else 0)
    print(name, info[name])
m = read_meta(); m['env'] = info; write_meta(m)
