"""Detail layers for the shared props material, cut from the same CC0 scans as the render library.
assets/props/detail.webp is a 4x4 sheet; each cell holds normal x, normal y and tone (0.5 neutral).
Order matches LAYERS in kit.py.   python3 build_detail.py"""
import os, sys
import numpy as np
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../render'))
from texlib import *

S = 256
x, y = grid(S)


def from_scan(a, k=.2, tone=.16):
    d = scan(a, S); return strengthen(d['nor'], k, k * 1.3), even(lum(d['col']), tone)


def proc(h, k=3, tone=.16): return normal_from(h, k), even(h, tone)


L = []
L.append((np.full((S, S, 3), .5, np.float32), np.full((S, S), .5, np.float32)))
f1, f2, _ = voronoi(S, 48, 3); L.append(proc(blur(ss(0, .5, f2 - f1) * .7 + noise(S, 64, 1, 2) * .3, .7), 1.6, .08))   # grain
L.append(from_scan('leather_white', .2, .12))
L.append(from_scan('Fabric030', .22, .14))
L.append(from_scan('Metal009', .08, .12))
L.append(from_scan('white_oak_veneer', .08, .2))
L.append(from_scan('Carpet016', .25, .2))
L.append(from_scan('Rubber004', .15, .1))
L.append(from_scan('Paper001', .08, .08))
L.append(from_scan('Metal032', .1, .14))
# knit: columns of V stitches
u, v = (x * 16) % 1, (y * 20) % 1; w = abs(u - .5) * 2
L.append(proc(blur(np.sin(np.pi * ((v + w * .7) % 1)) * (1 - w * .5) + .1 * noise(S, 64, 5, 2), .8), 5, .18))
d = scan('Marble014', S); L.append((strengthen(d['nor'], .02, .03), np.clip(.5 + (lum(d['col']) - lum(d['col']).mean()) * 1.6, 0, 1)))
L.append(from_scan('Cardboard002', .1, .12))
L.append(proc(noise(S, 96, 8, 2) * .6 + noise(S, 12, 9, 3) * .4, 2.5, .12))   # felt
f1, f2, _ = voronoi(S, 20, 4); L.append(proc(blur(ss(.1, .7, f1), 1.2) + .3 * noise(S, 32, 2, 2), 5, .18))   # foam
# tread: blocks and grooves running around the tyre (x around, y across)
g = ss(.06, .14, abs(((y * 4) % 1) - .5) * 2); b = ss(.05, .12, abs(((x * 8 + y * 2) % 1) - .5) * 2)
L.append(proc(blur(np.minimum(g, b), 1.0) + .08 * noise(S, 64, 3, 2), 6, .2))

sheet = np.zeros((S * 4, S * 4, 3), np.float32)
for i, (n, t) in enumerate(L):
    r, c = divmod(i, 4); sheet[r * S:(r + 1) * S, c * S:(c + 1) * S] = np.dstack([n[..., 0], n[..., 1], t])
print(save(sheet, os.path.join(GAME, 'assets/props/detail.webp'), 88) // 1024, 'KB')
