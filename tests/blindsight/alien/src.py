"""CC0 photographic scans from Poly Haven, cached under $BS_SRC/ph. Run directly to fetch them all."""
import os, sys
from alib import *
import numpy as np
from PIL import Image
from fetch import get, files, CACHE

SCANS = ['cliff_side', 'dark_rock', 'dark_rock_02', 'quarry_wall_02', 'metasequoia_bark', 'coral_ground_02', 'burned_ground_01', 'rock_wall_10', 'seaside_rock', 'fabric_leather_02', 'metal_plate']


def scan(a, res='1k'):
    f = files(a); out = {}
    diff = next((k for k in ('Diffuse', 'diff', 'col_1', 'col1', 'Color') if k in f), None) or next(k for k in f if 'diff' in k.lower() or 'col' in k.lower())
    for key, k, ext in (('a', diff, 'jpg'), ('n', 'nor_gl', 'jpg'), ('arm', 'arm', 'jpg'), ('h', 'Displacement', 'png')):
        if k in f: out[key] = get(f[k][res][ext]['url'], f'{CACHE}/{a}/{res}_{key}.{ext}')
    return out


def load(a, key, n=1024, res='1k'):
    p = scan(a, res)[key]; im = Image.open(p)
    if key == 'h':
        x = np.asarray(im).astype(np.float32); x = x[..., 0] if x.ndim == 3 else x; x /= 65535 if x.max() > 255 else 255
        return np.asarray(Image.fromarray(x).resize((n, n), Image.BILINEAR), float)
    return np.asarray(im.convert('RGB').resize((n, n), Image.LANCZOS), float) / 255


if __name__ == '__main__':
    from concurrent.futures import ThreadPoolExecutor
    list(ThreadPoolExecutor(8).map(scan, SCANS)); print('fetched', len(SCANS))
