# Converts scanned textures and HDRIs into the game's compact formats.
# python3 textures.py <cache dir>
# mat/<k>.webp colour; mat/<k>_n.webp = normal x, normal y, roughness.
import sys, os, json, subprocess
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(__file__))
from pack import ROOT
from fetch import TEX, HDRI

SRC = sys.argv[1]
# neutralised so vertex colour can tint them (mean linear 0.5)
NEUTRAL = {'concrete', 'plaster', 'fabric', 'velvet', 'carpet', 'leather', 'metal', 'corr', 'shutter', 'gravel', 'polish', 'cfloor', 'sand', 'grate', 'facade', 'rock', 'grass', 'asphalt', 'siding', 'cinder', 'ceiling', 'clay', 'lino', 'dtiles'}
BIG = {'asphalt', 'concrete', 'brick', 'paving', 'floorw', 'panels', 'desert', 'snow', 'leaves', 'forest'}

lin = lambda a: np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4)
srgb = lambda a: np.where(a <= 0.0031308, a * 12.92, 1.055 * np.maximum(a, 0) ** (1 / 2.4) - 0.055)
load = lambda f, s: np.asarray(Image.open(f).convert('RGB').resize((s, s), Image.LANCZOS), np.float32) / 255
save = lambda a, f, q=78: Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)).save(f, quality=q, method=5)

os.makedirs(ROOT + '/mat', exist_ok=True); os.makedirs(ROOT + '/env', exist_ok=True)
for k in TEX:
    s = 1024 if k in BIG else 512
    d = lin(load(f'{SRC}/tex/{k}_d.jpg', s))
    def arm(s):
        if os.path.exists(f'{SRC}/tex/{k}_a.jpg'): return load(f'{SRC}/tex/{k}_a.jpg', s)
        r = load(f'{SRC}/tex/{k}_r.jpg', s)[..., 0] if os.path.exists(f'{SRC}/tex/{k}_r.jpg') else np.full((s, s), .8, np.float32)
        return np.dstack([np.ones_like(r), r, r * 0])
    a = arm(s)
    d = d * (0.35 + 0.65 * a[..., :1])
    if k in NEUTRAL:
        l = d @ np.array([.3, .59, .11], np.float32)
        keep = 0.5 if k in ('grass', 'rock', 'sand', 'dtiles', 'lino') else 0.15
        d = l[..., None] * (1 - keep) + d * keep
        d = d / d.mean() * 0.5
        d = np.where(d > 0.8, 0.8 + (d - 0.8) * 0.3, d)
    save(srgb(np.clip(d, 0, 1)), f'{ROOT}/mat/{k}.webp', 72 if s == 1024 else 78)
    ns = 512
    n = load(f'{SRC}/tex/{k}_n.jpg', ns); a = arm(ns)
    save(np.dstack([n[..., 0], n[..., 1], a[..., 1]]), f'{ROOT}/mat/{k}_n.webp', 80)

# HDRIs: sqrt-encoded into 8 bits with a per-file range.
def read_hdr(f):
    b = open(f, 'rb').read(); i = b.index(b'\n\n') + 2; j = b.index(b'\n', i)
    _, h, _, w = b[i:j].split(); h, w = int(h), int(w); p = j + 1
    out = np.zeros((h, w, 4), np.uint8)
    for y in range(h):
        p += 4; row = bytearray()
        while len(row) < 4 * w:
            c = b[p]; p += 1
            if c > 128: row += bytes([b[p]]) * (c - 128); p += 1
            else: row += b[p:p + c]; p += c
        out[y] = np.frombuffer(row, np.uint8).reshape(4, w).T
    e = out[..., 3].astype(np.float32)
    return out[..., :3].astype(np.float32) * np.where(e > 0, np.ldexp(1.0, (e - 136).astype(int)), 0)[..., None]

env = {}
for k in HDRI:
    h = read_hdr(f'{SRC}/hdri/{k}.hdr')
    h = h.reshape(256, 2, 512, 2, 3).mean((1, 3))
    l = h @ np.array([.3, .59, .11], np.float32)
    h = h / np.median(l) * 0.5  # normalise exposure
    if k == 'night':  # tame the sodium cast and the hottest lamps
        l = (h @ np.array([.3, .59, .11], np.float32))[..., None]; h = np.minimum(l * .75 + h * .25, 6) * np.array([.9, .95, 1.1], np.float32)
    r = 24.0
    save(np.sqrt(np.clip(h / r, 0, 1)), f'{ROOT}/env/{k}.webp', 90)
    env[k] = r
print(env)
