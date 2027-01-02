"""Packs Poly Haven scans into game textures and encodes skies.
  <name>.webp    albedo
  <name>_n.webp  R,G = tangent normal, B = roughness
Skies are stored as c' = sqrt(c / (c + 1)) so that HDR survives an 8-bit file."""
import json, os, sys
import numpy as np, cv2
from PIL import Image
from scipy import ndimage
from fetch import SRC, TEX, SKY

OUT = os.environ.get('AN_OUT', '../../../games/anathem/assets')
os.makedirs(OUT, exist_ok=True)
BIG = {'ashlar', 'flag', 'grass', 'rock', 'block', 'cobble', 'planks'}


def save(a, name, q=80, size=None):
    im = Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8))
    if size: im = im.resize(size if isinstance(size, tuple) else (size, size), Image.LANCZOS)
    im.save(f'{OUT}/{name}.webp', quality=q, method=6)


def load(p): return np.asarray(Image.open(p).convert('RGB').resize((1024, 1024), Image.LANCZOS), np.float32) / 255


meta = {'tex': {}, 'sky': {}}
for name, a in TEX.items():
    d = f'{SRC}/tex/{a}'
    c, n = load(f'{d}/diff.jpg'), load(f'{d}/nor.jpg')
    if os.path.exists(f'{d}/arm.jpg'): arm = load(f'{d}/arm.jpg'); ao, r = arm[..., 0], arm[..., 1]
    else: r = load(f'{d}/rough.jpg')[..., 0]; ao = np.ones_like(r)
    c = c * (0.55 + 0.45 * ao[..., None])
    if name in ('cloth', 'plaster', 'marble', 'ashlar'):
        # neutral, so materials can tint them
        g = c.mean(-1, keepdims=True); k = {'cloth': 1, 'plaster': 0.8, 'marble': 0.6, 'ashlar': 0.35}[name]
        c = c * (1 - k) + g * k
        if name == 'cloth': c = np.clip(0.72 + (c - c.mean()) * 1.6, 0, 1)
    if name == 'grass':
        c = np.clip(c * [0.78, 0.98, 0.62], 0, 1)
    if name == 'block':  # weathered grey-brown
        g = c.mean(-1, keepdims=True); c = g + (c - g) * 0.6; c = np.clip(c * (np.array([0.46, 0.41, 0.34]) / c.reshape(-1, 3).mean(0)), 0, 1)
    gain = {'snow': 1.6, 'plaster': 1.6, 'basalt': 1.8, 'wood': 1.3, 'planks': 1.35, 'gravel': 1.3, 'marble': 1.25}.get(name)
    if gain: c = np.clip(c * gain, 0, 1)
    meta['tex'][name] = [round(float(v), 3) for v in c.reshape(-1, 3).mean(0)]
    save(c, name, 74, 1024 if name in BIG else 768)
    nn = np.stack([n[..., 0], n[..., 1], r], -1)
    save(nn, name + '_n', 72, 768 if name in BIG else 512)

for name, a in SKY.items():
    im = cv2.imread(f'{SRC}/sky/{a}.hdr', cv2.IMREAD_UNCHANGED)[..., ::-1].astype(np.float32)
    im = np.nan_to_num(im)
    H, W = im.shape[:2]
    lum = im @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    top = lum[:H // 2]
    y, x = np.unravel_index(np.argmax(ndimage.gaussian_filter(top, 3)), top.shape)
    # normalise so the median upper sky sits near 0.35
    med = np.median(top[: H // 2 - H // 20])
    k = 0.32 / med
    sun = im[max(0, y - 6):y + 7, max(0, x - 6):x + 7].reshape(-1, 3).mean(0)
    im = im * k
    # rotate so the sun is always at u = 0.5
    im = np.roll(im, W // 2 - x, axis=1)
    elev = (0.5 - y / H) * np.pi
    avg = im[:H // 2].reshape(-1, 3); avg = np.minimum(avg, 2).mean(0)
    hor = np.minimum(im[H // 2 - H // 16:H // 2], 3).reshape(-1, 3).mean(0)
    zen = im[:H // 6].reshape(-1, 3).mean(0)
    # below the horizon: fade to a dim ground tone
    if name != 'hall':
        t = np.clip((np.arange(H) - H / 2) / (H * 0.06), 0, 1)[:, None, None]
        g = np.array([0.16, 0.15, 0.13]) * (0.5 + avg.mean() * 1.5)
        im = im * (1 - t) + g * t
    im = np.minimum(im, 24)
    enc = np.sqrt(im / (im + 1))
    save(enc, 'sky_' + name, 86, (2048, 1024) if name in ('day', 'gold', 'dusk', 'grey') else (1024, 512))
    meta['sky'][name] = dict(elev=round(float(elev), 3), sun=[round(float(v), 3) for v in sun / sun.max()],
                             avg=[round(float(v), 3) for v in avg], hor=[round(float(v), 3) for v in hor], zen=[round(float(v), 3) for v in zen])
    print(name, meta['sky'][name])

# tileable noise
N = 256; rng = np.random.default_rng(7)
def fbm(base, oct=5):
    out = np.zeros((N, N)); amp = 1
    for o in range(oct):
        f = base * 2 ** o; g = rng.random((f, f)); c = np.arange(N) * f / N
        out += ndimage.map_coordinates(g, np.meshgrid(c, c, indexing='ij'), order=3, mode='grid-wrap') * amp; amp *= 0.5
    return (out - out.min()) / (out.max() - out.min())
save(np.stack([fbm(4), fbm(8), fbm(32, 3)], -1), 'noise', 90)
# water normals
h = fbm(6, 5); dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * 9; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * 9
save(np.stack([0.5 - dx * 0.5, 0.5 + dy * 0.5, h], -1), 'water_n', 90)
json.dump(meta, open(f'{SRC}/texmeta.json', 'w'))
