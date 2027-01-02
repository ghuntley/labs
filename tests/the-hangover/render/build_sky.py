"""Builds the skies and interior light probes from CC0 HDRIs.
Each is an equirectangular WebP holding log2(1 + K * radiance) / log2(1 + K * range). Outdoor skies keep the upper half
plus a sliver below the horizon and have the sun disc removed; the sun's place and colour go to meta.js.
python3 build_sky.py"""
import os, sys, subprocess, math
import numpy as np
from scipy import ndimage
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from texlib import GAME, save, lum, resize, img, arr
from sources import SKIES
from build_tex import read_meta, write_meta
import fetch
from PIL import Image

OUT = os.path.join(GAME, 'assets/render/sky')
FULL = {'city_night', 'city_day'}
K = 24.0
# how far each probe is pulled toward neutral white
BALANCE = {'room_day': .6, 'room_warm': .5, 'room_night': .6, 'room_cool': .9, 'room_home': .6, 'city_night': .4, 'night': .8}


def read_hdr(path):
    head = open(path, 'rb').read(600); i = head.index(b'\n\n') + 2
    _, H, _, W = head[i:head.index(b'\n', i)].split(); H, W = int(H), int(W)
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-f', 'rawvideo', '-pix_fmt', 'gbrpf32le', '-'], capture_output=True, check=True).stdout
    g, b, r = np.frombuffer(raw, '<f4').reshape(3, H, W)
    return np.stack([r, g, b], -1).astype(np.float32)


def down(a, w):
    H, W, _ = a.shape; f = W // w
    return a.reshape(H // f, f, W // f, f, 3).mean((1, 3)) if f > 1 else a


def r3(v): return [round(float(c), 4) for c in v]


def build(name, a):
    h = read_hdr(fetch.hdri(a)); H, W, _ = h.shape
    indoor = name.startswith('room'); full = indoor or name in FULL
    L = lum(h)
    lat = (0.5 - (np.arange(H) + .5) / H) * np.pi; wgt = (np.cos(lat)[:, None] * np.ones(W)).astype(np.float32)
    up = slice(0, H // 2)
    sm = ndimage.uniform_filter(L[:H // 2], 7); sy, sx = np.unravel_index(np.argmax(sm), sm.shape)
    mean = lambda x, s: (x[s] * wgt[s][..., None]).sum((0, 1)) / wgt[s].sum()
    info = {'u': round(float((sx + .5) / W), 4), 'el': round(float(lat[sy]), 4)}
    if full:
        L0 = lum(h); cap = np.percentile(L0, 99.5) * 3
        h = h * np.minimum(1, cap / np.maximum(L0, 1e-6))[..., None]
        avg = mean(h, slice(None)); h = h * (.4 / lum(avg))
        b = BALANCE.get(name, 0); wb = (lum(avg) / np.maximum(avg, 1e-6)) ** b; h = h * wb; h = h * (.4 / lum(mean(h, slice(None))))
        RANGE = 16.0
        # soften the very brightest points so that they survive 8 bits
        L1 = lum(h); soft = np.where(L1 > 6, 6 + 10 * (1 - np.exp(-(L1 - 6) / 10)), L1); h = h * (soft / np.maximum(L1, 1e-6))[..., None]
        small = down(h, 1024)
        info.update(avg=r3(mean(h, slice(None))), hor=r3(h[int(H * .45):int(H * .5)].mean((0, 1))), zen=r3(mean(h, slice(0, H // 6))), low=r3(mean(h, slice(H // 2, H))), full=1)
    else:
        med = float(np.median(L[up]))
        cap = max(np.percentile(L[up], 99.0) * 1.2, med * 4)
        yy, xx = np.mgrid[0:H, 0:W]
        dx = np.minimum(abs(xx - sx), W - abs(xx - sx)) * math.cos(lat[sy]); dist = np.hypot(dx, yy - sy) / W * 2 * math.pi
        near = dist < .12
        excess = np.maximum(h - cap, 0) * near[..., None]
        sun = (excess * wgt[..., None]).sum((0, 1)) * (2 * math.pi / W) * (math.pi / H)
        knee = cap * .5; soft = np.where(L > knee, knee + knee * (1 - np.exp(-(L - knee) / knee)), L)
        sky = h * (soft / np.maximum(L, 1e-6))[..., None]
        avg = mean(sky, up); k = .5 / lum(avg); sky = sky * k
        b = BALANCE.get(name, 0)
        if b: sky = sky * (lum(avg) / avg) ** b; sky = sky * (.5 / lum(mean(sky, up))); avg = mean(sky, up) / k
        RANGE = float(min(max(cap * k, 2), 8))
        n = H // 2; top = sky[:n + n // 32].copy(); top[n:] = top[n - 2]
        small = down(top, 2048)
        sc = sun / max(float(sun.max()), 1e-6)
        info.update(avg=r3(avg * k), hor=r3(sky[int(H * .465):int(H * .495)].mean((0, 1))), zen=r3(mean(sky, slice(0, H // 8))), sun=r3(sc), sunE=round(float(lum(sun * k)), 3))
    info['range'] = round(RANGE, 3)
    enc = np.log2(1 + K * np.clip(small, 0, RANGE)) / math.log2(1 + K * RANGE)
    size = save(enc, f'{OUT}/{name}.webp', 92)
    print(name, size // 1024, 'KB', info, flush=True)
    return info


if __name__ == '__main__':
    m = read_meta(); m['sky'] = {n: build(n, a) for n, a in SKIES.items()}; write_meta(m)
