# Pictures and surfaces for the beach, the false cave, the stacks and the hangar.
import math, random
import numpy as np, cv2
from common import *
import surf, art, tex, fetch
from strayart import made, sheet, relief, img, M, lit, dec, sub
from art import rs, lum, nrm, nz, arr, canvas, rgb8
from gentex import h2n, pnoise, blur, sstep, mix, col, uv as guv


def _cut(c, lo=0.86, hi=0.95):
    return sstep(hi, lo, c.min(-1)).astype(np.float32)


def _grey(c, k=0.2):
    l = lum(c)[..., None]; return l + (c - l) * k


@made('sl_ruins', 4.0, sheet='city2')
def _ruins():
    a = sheet('city2'); m = a.min(-1) < 0.85; rows = np.nonzero(m.mean(1) > 0.003)[0]
    c = rs(a[max(0, rows[0] - 8):rows[-1] - 10], 1024, 256)
    o = _cut(c, 0.8, 0.93); l = lum(c)
    g = np.clip(0.25 + l * 1.1, 0, 1)
    # haze gathers at the foot
    y = np.linspace(0, 1, 256)[:, None]; g = g + (0.75 - g) * sstep(0.6, 1.0, y) * 0.6
    return dict(c=np.repeat(g[..., None], 3, 2).astype(np.float32), o=o, r=0.95, q=75)


@made('sl_wrack', sheet='wrack', ver='2')
def _wrack():
    c = rs(sheet('wrack'), 512, 512); o = _cut(c, 0.82, 0.93)
    c = _grey(c, 0.45) * 0.6
    return dict(c=c, o=o, n=nrm(blur(lum(c), 1, False), 4), r=0.6, q=70)


@made('sl_sand', ver='3')
def _sand():
    """Tide-combed sand: scanned grain over wandering ripples."""
    S = 1024; f = fetch.ph_tex('coast_sand_01')
    c = load_img(f['c'], 'RGB', S); n0 = load_img(f['n'], 'RGB', S)[..., :2] * 2 - 1; l = lum(c)
    x, y = guv(S); w1 = pnoise(S, 3, 11, 3); w2 = pnoise(S, 6, 12, 3); mask = sstep(0.45, 0.7, pnoise(S, 3, 13, 4))
    ph = (x * 26 + (w1 - 0.5) * 4 + (w2 - 0.5) * 1.6) * math.tau
    rip = (np.sin(ph) + 0.3 * np.sin(2 * ph + 1.0)) * 0.5 + 0.5
    h0 = load_img(f['h'], 'L', S) if 'h' in f else l; h0 = (h0 - h0.min()) / np.ptp(h0)
    h = (rip * (0.1 + 0.5 * mask) + 0.6 * h0).astype(np.float32); h = (h - h.min()) / np.ptp(h)
    n = h2n(blur((rip * mask).astype(np.float32), 3), 4)[..., :2] * 2 - 1 + n0
    v = 0.62 * (1 + (l / l.mean() - 1) * 0.9) * (0.96 + 0.06 * h)
    return dict(c=np.repeat(v[..., None], 3, 2).astype(np.float32), n=np.clip(n, -1, 1), r=(0.92 - 0.1 * h).astype(np.float32), h=h, d=0.008, tile=True, size=5.0, mode='sand', q=75, src='ph:coast_sand_01')


@made('sl_foam', 0.5)
def _foam():
    """A band of broken surf, for decals laid along the shore; u runs across, v along."""
    w, h = 256, 512; n = rs(pnoise(512, 16, 21, 5), w, h); f = rs(pnoise(512, 64, 22, 3), w, h)
    y, x = np.mgrid[0:h, 0:w] / np.array([h, w], np.float32)[:, None, None]
    e = 0.7 + 0.08 * np.sin(y * math.tau * 2) + (n - 0.5) * 0.3
    band = sstep(0.05, -0.05, x - e) * sstep(e - 0.6, e, x)
    lace = sstep(0.45, 0.6, f * 0.6 + n * 0.5 + band * 0.25)
    o = np.clip(band * lace * sstep(0, 0.15, y) * sstep(1, 0.85, y), 0, 1).astype(np.float32)
    return dict(c=np.ones((h, w, 3), np.float32) * 0.9, o=o, r=0.7)


@made('sl_mist', 4.0)
def _mist():
    """A low bank of sea mist."""
    w, h = 512, 128; n = rs(pnoise(512, 6, 31, 5), w, h); y, x = np.mgrid[0:h, 0:w] / np.array([h, w], np.float32)[:, None, None]
    o = sstep(0.0, 0.3, x) * sstep(1, 0.7, x) * sstep(0.05, 0.7, y + (n - 0.5) * 0.6) * sstep(1.0, 0.85, y) * (0.5 + 0.7 * n)
    return dict(c=np.ones((h, w, 3), np.float32), o=np.clip(o, 0, 1).astype(np.float32), r=1.0)


@made('sl_print', 0.5)
def _print():
    """A footprint pressed in damp sand."""
    w, h = 64, 128; y, x = np.mgrid[0:h, 0:w] / np.array([h, w], np.float32)[:, None, None]
    d = np.minimum(np.hypot((x - 0.5) / 0.36, (y - 0.3) / 0.24), np.minimum(np.hypot((x - 0.5) / 0.26, (y - 0.78) / 0.16), np.hypot((x - 0.56) / 0.2, (y - 0.55) / 0.25)))
    o = (sstep(1.05, 0.8, d) * (0.7 + 0.3 * (np.sin(y * 60) > 0))).astype(np.float32)
    return dict(c=np.ones((h, w, 3), np.float32) * 0.2, o=o, r=0.8)
