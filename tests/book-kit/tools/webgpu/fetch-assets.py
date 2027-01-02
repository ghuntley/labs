#!/usr/bin/env python3
"""Regenerates the sample textures of the webgpu test scene (assets/webgpu/) from CC0 Poly Haven scans.
Packing matches the surface module: _a albedo, _n normal xy + roughness, _h height + ao + cavity.
  PYTHONPATH=tests/book-kit/py /tmp/kit/venv/bin/python tests/book-kit/tools/webgpu/fetch-assets.py"""
import io, json, os, sys, urllib.request
import numpy as np
from PIL import Image, ImageFilter
from kitpack import Pack

KIT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../..'))
OUT = os.path.join(KIT, 'assets/webgpu')
CACHE = '/tmp/kit/src/webgpu'
# id: (polyhaven id, kind, depth m, albedo px, target mean luminance, saturation)
SET = {
    'floor': ('floor_tiles_06', 'marble', 0.003, 1024, 0.2, 0.8),
    'stone': ('white_sandstone_blocks_02', 'stone', 0.02, 1024, 0.36, 0.7),
    'plaster': ('plastered_wall_04', 'plaster', 0.0, 1024, 0.5, 0.8),
    'wood': ('wood_table_001', 'wood', 0.0, 1024, 0.07, 0.75),
    'marble': ('marble_01', 'marble', 0.0, 1024, 0.5, 0.45),
    'leather': ('brown_leather', 'leather', 0.0, 512, 0.08, 0.7),
    'velvet': ('velour_velvet', 'fabric', 0.0, 512, 0.06, 0.6),
}

def get(url):
    os.makedirs(CACHE, exist_ok=True)
    f = os.path.join(CACHE, url.replace('https://', '').replace('/', '_'))
    if not os.path.exists(f):
        req = urllib.request.Request(url, headers={'User-Agent': 'book-kit-webgpu'})
        open(f, 'wb').write(urllib.request.urlopen(req, timeout=120).read())
    return open(f, 'rb').read()

def img(files, key, px, mode='RGB'):
    if key not in files: return None
    e = files[key]['1k']; e = e.get('jpg') or e.get('png')
    im = Image.open(io.BytesIO(get(e['url'])))
    if im.mode in ('I;16', 'I'): im = Image.fromarray((np.asarray(im) / 257).astype(np.uint8))
    return im.convert(mode).resize((px, px), Image.LANCZOS)

lin = lambda c: np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
srgb = lambda c: np.where(c <= 0.0031308, c * 12.92, 1.055 * np.maximum(c, 0) ** (1 / 2.4) - 0.055)
u8 = lambda a: Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8))

def tile_noise(px, seed):
    r = np.random.default_rng(seed); out = []
    fy = np.fft.fftfreq(px)[:, None] * px; fx = np.fft.fftfreq(px)[None, :] * px; f = np.hypot(fx, fy)
    for c in (4, 12, 40):
        s = np.fft.fft2(r.standard_normal((px, px))) * np.exp(-((f - c) / (c * 0.6)) ** 2)
        n = np.fft.ifft2(s).real; out.append(n.ravel().argsort().argsort().reshape(px, px) / (px * px))
    return np.stack(out, -1)

os.makedirs(OUT, exist_ok=True)
items, credits = {}, []
for k, (src, kind, depth, px, target, sat) in SET.items():
    info = json.loads(get(f'https://api.polyhaven.com/info/{src}')); files = json.loads(get(f'https://api.polyhaven.com/files/{src}'))
    a = lin(np.asarray(img(files, 'Diffuse', px)) / 255.0)
    L = (a @ [0.2126, 0.7152, 0.0722]).mean()
    g = (a @ [0.2126, 0.7152, 0.0722])[..., None]; a = g + (a - g) * sat
    if target: a = np.clip(a * target / L, 0, 0.9)
    dp = min(px, 1024 if depth else 512) if k != 'floor' else 1024
    n = np.asarray(img(files, 'nor_gl', dp)) / 255.0
    arm = img(files, 'arm', dp)
    arm = np.asarray(arm) / 255.0 if arm else np.dstack([np.ones((dp, dp)), np.asarray(img(files, 'Rough', dp, 'L')) / 255.0, np.zeros((dp, dp))])
    hp = 512 if depth else 128
    h = img(files, 'Displacement', hp, 'L')
    h = np.asarray(h) / 255.0 if h else np.full((hp, hp), 0.5)
    lo, hi = np.percentile(h, [1, 99]); h = np.clip((h - lo) / max(hi - lo, 1e-3), 0, 1)
    blur = np.asarray(u8(h).filter(ImageFilter.GaussianBlur(hp / 64))) / 255.0
    cav = np.clip((blur - h) * 4, 0, 1)
    ao = np.asarray(u8(arm[..., 0]).resize((hp, hp), Image.LANCZOS)) / 255.0
    u8(srgb(a)).save(f'{OUT}/{k}_a.webp', quality=88, method=6)
    u8(np.dstack([n[..., 0], n[..., 1], arm[..., 1]])).save(f'{OUT}/{k}_n.webp', quality=85, method=6)
    u8(np.dstack([h, ao, cav])).save(f'{OUT}/{k}_h.webp', quality=85, method=6)
    items[k] = dict(id=k, kind=kind, sizeM=round(info['dimensions'][0] / 1000, 3), depthM=depth, avg=[round(float(x), 4) for x in a.reshape(-1, 3).mean(0)],
                    rough=round(float(arm[..., 1].mean()), 3), metal=0.0, aux='cavity')
    credits.append(f"| {k} | {info['name']} | {', '.join(info['authors'])} | CC0 1.0 | https://polyhaven.com/a/{src} |")
    print(k, items[k], file=sys.stderr)

u8(tile_noise(256, 7)).save(f'{OUT}/noise.webp', quality=80)
Pack(kind='webgpu-samples', v=1, items=items).save(f'{OUT}/manifest.bin')
open(f'{OUT}/CREDITS.md', 'w').write('# webgpu sample textures\n\nResized and repacked from Poly Haven.\n\n| id | asset | author | licence | source |\n| --- | --- | --- | --- | --- |\n' + '\n'.join(credits) + '\n')
