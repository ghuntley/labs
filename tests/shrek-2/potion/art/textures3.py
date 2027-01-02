"""Scanned surfaces for act 2's interiors, regraded toward the film's palette, and the factory roundel.
Same packing as textures.py. Usage: python3 textures3.py [name...]"""
import sys, os, json, math
import numpy as np
from scipy import ndimage
from texlib import *
from fetch import maps
from textures import grade, pack

# name: source, grading, options. rot turns the scan a quarter so grain runs up v.
SCANS = {
    'masonry': ('medieval_blocks_05', dict(mean='#b0aca4', sat=.35, con=.85, flat=.5), dict(ao=.5)),
    'setts': ('cobblestone_floor_01', dict(mean='#aeaca8', sat=.35, con=.8, flat=.6), dict(ao=.4, rough=(.5, .95))),
    'staves': ('wood_cabinet_worn_long', dict(mean='#b0a898', sat=.5, con=1.0, flat=.4), dict(ao=.4, rough=(.45, .9))),
    'hewn': ('rough_wood', dict(mean='#b0a898', sat=.5, con=.95, flat=.4), dict(ao=.4, rough=(.6, 1), size=768)),
    'dressed': ('acg:Rock030', dict(mean='#b0aca6', sat=.3, con=.6, flat=.7), dict(ao=.2, rough=(.55, .9), size=512)),
}
SRC3 = {k: v[0] for k, v in SCANS.items()}


def pack2(name, c, n, h, ao, r, size=1024, nsize=640):
    h = norm01(h, 1, 98)
    tot = save(c, f'tex/{name}', 72, size)
    tot += save(np.concatenate([n[..., :2], h[..., None]], -1), f'tex/{name}_n', 72, min(nsize, size))
    tot += save(np.stack([ao, r, r], -1), f'tex/{name}_r', 70, 256)
    print(name, tot // 1024, 'KB', flush=True)
    return name, [round(float(v), 3) for v in ((c.reshape(-1, 3) ** 2.2).mean(0))]


def scanned(name):
    src, g, o = SCANS[name]; m = maps(src); N = o.get('size', 1024)
    L = lambda k, mode='RGB': load(m[k], N, mode)
    c, n, r = L('diff'), L('nor'), L('rough', 'L')
    h = L('disp', 'L') if 'disp' in m else norm01(blur(lum(c), 1.5))
    ao = L('ao', 'L') if 'ao' in m else np.clip(.8 + (h - blur(h, 10)) * 2.5 + .15, .5, 1)
    if o.get('rot'):
        c, n, r, h, ao = [np.rot90(a).copy() for a in (c, n, r, h, ao)]
        n = np.stack([1 - n[..., 1], n[..., 0], n[..., 2]], -1)
    k = o.get('ao', .4); c = grade(c * ((1 - k) + k * ao[..., None]), g)
    if 'rough' in o: lo, hi = o['rough']; r = lo + (hi - lo) * norm01(r, 2, 98)
    return pack2(name, c, n, h, ao, r, N, o.get('nsize', 768))


def roundel():
    """The inlaid roundel on the factory floor, laid in small tesserae."""
    N = 1024; rng = np.random.default_rng(7)
    yy, xx = (np.mgrid[0:N, 0:N] / N - .5) * 2; r = np.hypot(xx, yy); a = np.arctan2(yy, xx)
    gold, gold2, plum, plum2, moss, moss2, slate = map(hexc, ('#c09a50', '#a07c40', '#645c7c', '#565068', '#6a744e', '#5c6646', '#4a4a52'))
    col = np.zeros((N, N, 3), np.float32); col[:] = slate
    def put(mask, c): col[mask] = c
    put(r < .985, gold2); put(r < .95, plum); put(r < .80, gold); put(r < .765, moss)
    # scalloped band
    sc = .5 + .5 * np.cos(a * 32); put((r > .83) & (r < .92) & (np.abs((r - .875) / .045) < sc * 1.1), gold2)
    put((r > .855) & (r < .895) & (sc < .25), moss2)
    # swirling arms
    sw = np.sin(a * 6 + r * 9); put((r < .74) & (sw > .35), plum2); put((r < .74) & (np.abs(sw - .35) < .09), gold2)
    put((r < .74) & (sw < -.6), moss2)
    put(r < .36, gold); put(r < .33, plum)
    st = .16 + .14 * (np.abs(((a / (2 * np.pi) * 8) % 1) - .5) * 2) ** 1.5; put(r < st, gold)
    put(r < .1, moss2); put(r < .05, gold)
    # tesserae in rings
    ring = np.floor(r * 56); cnt = np.maximum(8, np.floor(ring * 6.28)); seg = (a / (2 * np.pi) + .5) * cnt + ring * .37
    fr, fs = r * 56 - ring, seg - np.floor(seg)
    tid = (ring * 977 + np.floor(seg) * 131) % 4096; jit = rng.uniform(.86, 1.12, 4096)[tid.astype(int)]
    e = np.minimum(np.minimum(fr, 1 - fr), np.minimum(fs, 1 - fs)); seam = smooth(.02, .14, e)
    wear = fbm(N, 6, 5, 71)
    col = col * (jit * (.6 + .4 * seam) * (.75 + .4 * wear))[..., None]
    col = col * .85 + lum(col)[..., None] * .15
    sm = maps('cobblestone_floor_01'); det = lum(load(sm['diff'], N)); det = np.clip(det / (blur(det, 12) + 1e-3), .7, 1.3)
    col = col * det[..., None]
    h = seam * .5 + wear * .2 + (det - 1) * .6
    return pack2('roundel', col, normal_from(blur(h, .8), 3), h, .6 + .4 * seam, .5 + .3 * wear + .2 * (1 - seam), 768, 512)


ALL = {**{k: (lambda k=k: scanned(k)) for k in SCANS}, 'roundel': roundel}

if __name__ == '__main__':
    p = os.path.join(HERE, 'texmeta.json'); meta = json.load(open(p))
    for k in sys.argv[1:] or ALL:
        r = ALL[k](); meta[r[0]] = r[1]
    json.dump(meta, open(p, 'w'))
