"""Surfaces for the Potion Room, the study and the farm: a laid stone floor, damask, hay and more scans.
Same packing as textures.py. Usage: python3 textures4.py [name...]"""
import sys, os, json, math
import numpy as np
from PIL import Image
from scipy import ndimage
from texlib import *
from fetch import maps
from textures import grade
from textures3 import pack2

SCANS4 = {
    'keepwall': ('castle_wall_slates', dict(mean='#b0aaa0', sat=.4, con=.95, flat=.5), dict(ao=.5, rough=(.65, 1), size=896, nsize=640)),
}
SRC4 = {k: v[0] for k, v in SCANS4.items()}
SRC4['grain in vaultfloor'] = 'acg:Rock030'
ART4 = {131722: ('1954.302', 'Length of Silk Damask (late 1600s–early 1700s)')}


def scanned(name):
    src, g, o = SCANS4[name]; m = maps(src); N = o.get('size', 1024)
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


def grain(src, N, s=14, lo=.65, hi=1.4):
    d = lum(load(maps(src)['diff'], N)); return np.clip(d / (blur(d, s) + 1e-3), lo, hi)


def vaultfloor():
    """The Potion Room floor: a rosette of tumbling cubes inside rings of setts, laid stone by stone."""
    N = 1536; rng = np.random.default_rng(21)
    yy, xx = (np.mgrid[0:N, 0:N].astype(np.float32) / N - .5) * 2
    w1, w2 = fbm(N, 24, 3, 3) - .5, fbm(N, 24, 3, 4) - .5
    X, Y = xx + w1 * .012, yy + w2 * .012
    r = np.hypot(X, Y); a = np.arctan2(Y, X)
    ID = np.zeros((N, N), np.int32); E = np.ones((N, N), np.float32); TONE = np.ones((N, N), np.float32)

    def cubes(mask, s, base, tones):
        # tumbling-block pattern: hexagons split into three rhombi
        q = (X * 2 / 3) / s; rr = (-X / 3 + math.sqrt(3) / 3 * Y) / s
        cx, cz = q, rr; cy = -cx - cz
        rx, ry, rz = np.round(cx), np.round(cy), np.round(cz)
        dx, dy, dz = abs(rx - cx), abs(ry - cy), abs(rz - cz)
        fx = (dx > dy) & (dx > dz); fy = ~fx & (dy > dz)
        rx = np.where(fx, -ry - rz, rx); rz = np.where(~fx & ~fy, -rx - ry, rz)
        hx = s * 1.5 * rx; hy = s * math.sqrt(3) * (rz + rx / 2)
        px, py = X - hx, Y - hy
        ang = (np.arctan2(py, px) + math.pi / 3) % (2 * math.pi); sec = np.floor(ang / (2 * math.pi / 3)).astype(int) % 3
        # distance to the three spokes and to the hexagon edge
        la = ang % (2 * math.pi / 3); rad = np.hypot(px, py)
        spoke = rad * np.sin(np.minimum(la, 2 * math.pi / 3 - la))
        ha = (np.arctan2(py, px)) % (math.pi / 3) - math.pi / 6
        edge = s * math.sqrt(3) / 2 - rad * np.cos(ha)
        e = np.minimum(spoke, edge)
        ID[mask] = (base + (rx * 131 + rz * 977 + sec * 17).astype(np.int32))[mask]; E[mask] = e[mask]; TONE[mask] = np.array(tones, np.float32)[sec][mask]

    def rings(mask, r0, r1, n, w, base, tone=1.0, jit=.3):
        t = (r - r0) / (r1 - r0) * n; k = np.floor(t); fr = t - k
        mid = r0 + (k + .5) / n * (r1 - r0); cnt = np.maximum(6, np.round(2 * np.pi * mid / w))
        u = (a / (2 * np.pi) + .5) * cnt + k * .37 + jit * np.sin(a * 5 + k * 2.1) * .3
        seg = np.floor(u); fs = u - seg
        e = np.minimum(np.minimum(fr, 1 - fr) * (r1 - r0) / n, np.minimum(fs, 1 - fs) * 2 * np.pi * mid / cnt)
        ID[mask] = (base + (k * 211 + (seg % cnt) * 7).astype(np.int32))[mask]; E[mask] = e[mask]; TONE[mask] = tone

    rings(r < .2, 0, .2, 3, .09, 100, 1.02)
    rings((r >= .2) & (r < .235), .2, .235, 1, .07, 900, 1.12, 0)
    cubes((r >= .235) & (r < .56), .1, 5000, (1.1, .98, .86))
    rings((r >= .56) & (r < .6), .56, .6, 1, .07, 20000, 1.15, 0)
    rings(r >= .6, .6, 1.05, 5, .14, 30000, .95)
    for b in (.2, .235, .56, .6): E = np.minimum(E, np.abs(r - b))
    key = ((ID.astype(np.int64) * 2654435761) >> 7) % 4093
    jit = rng.uniform(.92, 1.07, 4093).astype(np.float32)[key]; hue = rng.uniform(-.04, .04, 4093).astype(np.float32)[key]
    lift = rng.uniform(-.12, .12, 4093).astype(np.float32)[key]
    det = 1 + (blur(np.tile(grain('acg:Rock030', 768, 24, .7, 1.3), (2, 2)), 1.5) - 1) * .8
    chip = fbm(N, 64, 3, 8)
    e = E + (chip - .5) * .008
    seam = smooth(.0005, .005, e)
    wear = fbm(N, 5, 5, 9); dirt = smooth(.45, .8, fbm(N, 9, 4, 10))
    k = TONE * jit * det * (.7 + .3 * seam) * (.86 + .26 * wear) * (1 - .15 * dirt)
    base = hexc('#b0a898')
    col = base * k[..., None] * np.stack([1 + hue, np.ones_like(hue), 1 - hue], -1)
    col = grade(col, dict(mean='#aaa294'))
    h = seam * (.7 + lift) + (det - 1) * .35 + wear * .15
    ao = .65 + .35 * smooth(0, .01, e)
    rough = .62 + .3 * (1 - seam) + .15 * wear - .12 * (1 - smooth(.2, .7, r))
    return pack2('vaultfloor', col, normal_from(blur(h, 1.5), 3), h, ao, np.clip(rough, 0, 1), 1024, 640)


def damask():
    """A tileable damask taken from a scanned length of silk, mirrored about its own axis."""
    from paintings import museum
    im = museum(131722); W, H = im.size
    l = lum(np.asarray(im, np.float32) / 255)
    # find the axis of symmetry and the vertical repeat
    band = ndimage.gaussian_filter(l, 2)[int(H * .1):int(H * .9)]
    best, ax = 1e9, W // 2
    for c in range(int(W * .4), int(W * .6), 2):
        hw = int(W * .3); err = np.abs(band[:, c - hw:c] - band[:, c:c + hw][:, ::-1]).mean()
        if err < best: best, ax = err, c
    hw = min(ax, W - ax) - int(W * .06)
    strip = band[:, ax - hw:ax + hw]; strip = strip - ndimage.gaussian_filter(strip, 40)
    best, per = 1e9, int(H * .4)
    for p in range(int(H * .2), int(H * .6), 2):
        err = np.abs(strip[:-p] - strip[p:]).mean()
        if err < best: best, per = err, p
    # mirrored both ways about the quietest rows, so the tile has no seam
    per = min(per, int(hw * 1.1)); y0 = int(H * .2)
    q = l[y0:y0 + per, ax - hw:ax]; q = q - ndimage.gaussian_filter(q, 60)
    half = np.concatenate([q, q[::-1]], 0)
    tile = np.concatenate([half, half[:, ::-1]], 1)
    N = 512; tile = np.asarray(img(norm01(tile, .5, 99.5)).resize((N, N), Image.LANCZOS), np.float32) / 255
    tile = tile - blur(tile, 50); pat = smooth(.35, .65, norm01(blur(tile, 1.2), 3, 97))
    yy, xx = np.mgrid[0:N, 0:N].astype(np.float32)
    weave = (np.sin(xx * 2.4) * .5 + np.sin(yy * 2.4) * .5) * .5
    n = fbm(N, 6, 4, 31)
    k = .76 + .1 * pat + (n - .5) * .06 + weave * .02
    col = np.stack([k, k * .985, k * .97], -1)
    h = pat * .6 + weave * .1 + n * .2
    return pack2('damask', col, normal_from(blur(h, .8), 2.5), h, .85 + .15 * pat, .75 - .35 * pat + .1 * n, 512, 512)


ALL = {**{k: (lambda k=k: scanned(k)) for k in SCANS4}, 'vaultfloor': vaultfloor, 'damask': damask}

if __name__ == '__main__':
    p = os.path.join(HERE, 'texmeta.json'); meta = json.load(open(p))
    for k in sys.argv[1:] or ALL:
        r = ALL[k](); meta[r[0]] = r[1]
    json.dump(meta, open(p, 'w'))
