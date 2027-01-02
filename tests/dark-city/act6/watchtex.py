"""Paints the maps of the watch modelled by watch.py and packs watch.bin.
   python3 watchtex.py"""
import os, sys, json, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage as nd
from common import *

W = np.load(f'{WORK}/watch.npz')
R = json.load(open(f'{HERE}/watch_uv.json'))
N = 2048
rng = np.random.default_rng(12)


def region(k):
    u0, v0, u1, v1 = R[k]; pad = 8
    x0, x1, y0, y1 = int(u0 * N), int(u1 * N), int((1 - v1) * N), int((1 - v0) * N)
    sl = (slice(max(0, y0 - pad), min(N, y1 + pad)), slice(max(0, x0 - pad), min(N, x1 + pad)))
    y, x = np.mgrid[sl].astype(np.float32)
    return sl, (x - x0) / (x1 - x0), 1 - (y - y0) / (y1 - y0)


ao = np.maximum(W['ao'], W['ao_lid'])
ao = resize(ao, (N, N))
col = np.ones((N, N, 3), np.float32) * rgb('d8d6cc')
rough = np.full((N, N), .22, np.float32); hgt = np.zeros((N, N), np.float32); occ = np.ones((N, N), np.float32)

broad = fbm(N, 256, 5, 1); mid = fbm(N, 48, 4, 2); fine = fbm(N, 6, 2, 3)


def scratches(n, count, seed, length=(20, 160)):
    r = np.random.default_rng(seed); im = Image.new('L', (n, n)); d = ImageDraw.Draw(im)
    for _ in range(count):
        x, y = r.random(2) * n; a = r.random() * math.tau; L = r.uniform(*length); bend = r.normal(0, .004)
        pts = []
        for i in range(int(L / 8)):
            pts.append((x, y)); x += math.cos(a) * 8; y += math.sin(a) * 8; a += bend * 8
        d.line(pts, fill=int(r.uniform(60, 255)), width=1)
    return np.asarray(im, np.float32) / 255


scr = scratches(N, 900, 4)


def turned(u, v, rings=46, waves=48):
    """Barleycorn engine turning."""
    return np.sin(v * rings * math.tau + np.sin(u * waves * math.tau) * 2.4) * .5 + .5


for k in R:
    sl, u, v = region(k); h, w = u.shape
    b, m, f = broad[sl], mid[sl], fine[sl]
    brushed = vnoise((h, w), (2, 300), len(k) * 7 + h)
    r0, hh, c = .2, (brushed - .5) * .15, rgb('d6d4ca')
    o = np.clip(ao[sl], 0, 1)
    if k in ('back', 'lidout'):
        t = turned(u, v); inner = ss(.12, .16, v if k == 'lidout' else 1 - v) * ss(.95, .9, v if k == 'lidout' else 1 - v)
        hh = t * inner * 1.2; r0 = .24 + .1 * (1 - t) * inner
    elif k == 'lidin':
        # polished inside, with a ring of fine turning and the maker's marks
        vv = v; t = np.sin(vv * 90 * math.tau) * .5 + .5
        band = ss(.55, .57, vv) * ss(.9, .88, vv)
        hh = t * band * .5 + (brushed - .5) * .1; r0 = .2 + .12 * band; c = rgb('8e8c84')
    elif k == 'coin': r0 = .3
    elif k == 'crown': r0 = .26
    elif k == 'bezel': r0 = .14
    elif k == 'steel':
        c = rgb('1c2438'); r0 = .28; o = np.ones_like(u); hh = (brushed - .5) * .1
    elif k == 'brass': c = rgb('c8a050'); r0 = .25; o = np.ones_like(u)
    elif k in ('plain', 'link'): o = np.ones_like(u) * .9; r0 = .24
    elif k == 'bow': o = np.maximum(o, .75)
    tarnish = np.clip((1 - o) * 1.6 + ss(.62, .9, b) * .35, 0, 1) if k not in ('steel',) else np.zeros_like(u)
    cc = np.ones((h, w, 3), np.float32) * c
    cc = mix(cc, cc * np.array([.62, .52, .38]), tarnish * .8)
    col[sl] = cc * (.94 + .08 * m[..., None])
    rough[sl] = r0 + (m - .5) * .1 + (b - .5) * .08 + tarnish * .2 + scr[sl] * .12
    hgt[sl] = hh - scr[sl] * .25 + (f - .5) * .05 + (b - .5) * (.15 if k == 'lidin' else .4)
    occ[sl] = .3 + .7 * o

save('watch_c', resize(col, (1024, 1024)), 88)
save('watch_n', normal_map(nd.gaussian_filter(hgt, .5), 1.6, tile=False), 90)
save('watch_m', resize(np.stack([occ, np.clip(rough, .06, 1), np.ones_like(occ)], -1), (1024, 1024)), 90)

M = Meshes(chain=W['chain'].round(3).tolist(), hook=W['hook'].round(3).tolist(), hinge=W['hinge'].round(3).tolist(), crown=CROWN, lid=LID_OPEN)
for k in W.files:
    if k.endswith('.t'):
        n = k[:-2]; M.add(n, W[n + '.p'], W[n + '.n'], W[n + '.t'], W[n + '.uv'])
M.save('watch')
