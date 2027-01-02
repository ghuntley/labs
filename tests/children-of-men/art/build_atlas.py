"""Packs the scanned props' textures into one atlas: colour, normal and roughness, height, occlusion and metalness."""
import os, sys, json, glob
import numpy as np
from PIL import Image
from scipy import ndimage

SRC, OUT = sys.argv[1], sys.argv[2]
BIG = ['armchair', 'sofa', 'bust', 'statue', 'bed', 'cabinet', 'rocker', 'gchair']
names = sorted(os.path.basename(f)[:-4] for f in glob.glob(f'{SRC}/scans/*.npz'))
S = 2048
col = Image.new('RGB', (S, S), (90, 80, 70)); nor = Image.new('RGB', (S, S), (128, 128, 200)); hgt = Image.new('RGB', (S, S), (128, 255, 0))
slots = [(i % 4 * 512, i // 4 * 512, 512) for i in range(8)] + [(i % 8 * 256, 1024 + i // 8 * 256, 256) for i in range(32)]
order = BIG + [n for n in names if n not in BIG]
atlas = {}


def relief(n):
    """Height recovered from a normal map by integrating its slopes in the frequency domain."""
    gx, gy = -(n[..., 0] * 2 - 1), (n[..., 1] * 2 - 1); s = n.shape[0]
    fy, fx = np.meshgrid(np.fft.fftfreq(s) * 2 * np.pi, np.fft.fftfreq(s) * 2 * np.pi, indexing='ij')
    den = fx ** 2 + fy ** 2 + (2 * np.pi / (s / 6)) ** 2
    h = np.real(np.fft.ifft((-1j * fx * np.fft.fft2(gx) - 1j * fy * np.fft.fft2(gy)) / den))
    return np.clip(.5 + h / max(h.std(), 1e-5) * .18, 0, 1)


im8 = lambda a: Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8))
for n, (x, y, s) in zip(order, slots):
    d = np.load(f'{SRC}/scans/{n}.npz')
    L = lambda p: Image.open(str(p)).convert('RGB').resize((s, s), Image.LANCZOS)
    c = np.asarray(L(d['diff']), np.float32) / 255
    nm = np.asarray(L(d['nor']), np.float32) / 255 if str(d['nor']) else np.full((s, s, 3), [.5, .5, 1.])
    arm = np.asarray(L(d['arm']), np.float32) / 255 if str(d['arm']) else np.full((s, s, 3), [1, .7, 0.], np.float32)
    h = relief(nm)
    if '_rough' in str(d['arm']):  # a lone roughness map: no occlusion or metalness came with it
        ao = np.clip(1 - np.maximum(ndimage.gaussian_filter(h, s / 40) - h, 0) * 2, .5, 1)
        arm = np.dstack([ao, arm[..., 1], np.zeros_like(h)])
    c = c * (.4 + .6 * arm[..., :1])
    col.paste(im8(c), (x, y)); nor.paste(im8(np.dstack([nm[..., :2], arm[..., 1:]])), (x, y)); hgt.paste(im8(np.dstack([h, arm[..., 0], arm[..., 2]])), (x, y))
    e = 1.5 / S
    atlas[n] = [x / S + e, 1 - (y + s) / S + e, s / S - 2 * e, 0]
col.save(f'{OUT}/tex/scan.webp', 'WEBP', quality=82, method=5); nor.resize((1536, 1536), Image.LANCZOS).save(f'{OUT}/tex/scan_n.webp', 'WEBP', quality=80)
hgt.resize((1024, 1024), Image.LANCZOS).save(f'{OUT}/tex/scan_h.webp', 'WEBP', quality=80)
json.dump(atlas, open(f'{SRC}/scans/atlas.json', 'w'))
