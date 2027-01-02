"""Packs the maps of scanned props into one atlas for scans.atlas(). Needs numpy and pillow."""
import sys, json, os
import numpy as np
from PIL import Image

S = json.load(open(sys.argv[1])); px, g = S['px'], S['grid']; n = px // g
C = np.full((px, px, 3), 0.5, np.float32); N = np.zeros((px, px, 3), np.float32); N[...] = (0.5, 0.5, 1); O = np.zeros((px, px, 3), np.float32); O[...] = (1, 0.6, 0)
rd = lambda f: np.asarray(Image.open(f).convert('RGB').resize((n, n), Image.LANCZOS)).astype(np.float32) / 255
for j in S['jobs']:
    sl = (slice(j['y'] * n, (j['y'] + 1) * n), slice(j['x'] * n, (j['x'] + 1) * n))
    c = rd(j['c'])
    t = j.get('tint')
    if t:   # [saturation, gain, (r, g, b)]
        l = (c @ np.array([0.3, 0.59, 0.11], np.float32))[..., None]
        c = np.clip((l + (c - l) * t[0]) * t[1] * np.array(t[2] if len(t) > 2 else (1, 1, 1), np.float32), 0, 1)
    C[sl] = c
    if 'n' in j: N[sl] = rd(j['n'])
    if 'o' in j:
        o = rd(j['o'])
        if 'arm' not in os.path.basename(j['o']).lower(): o = np.stack([np.ones_like(o[..., 0]), o[..., 1], np.zeros_like(o[..., 0])], -1)
        O[sl] = o
for k, a, size, q in (('c', C, px, 82), ('n', N, px // 2 if px > 1024 else px, 88), ('o', O, px // 2, 80)):
    im = Image.fromarray((a * 255 + 0.5).astype(np.uint8))
    if size != px: im = im.resize((size, size), Image.LANCZOS)
    f = f"{S['out']}_{k}.webp"; im.save(f, quality=q, method=5); print('==', os.path.basename(f), os.path.getsize(f) // 1024, 'KiB')
