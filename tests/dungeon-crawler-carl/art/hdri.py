"""Fetches CC0 HDRIs from Poly Haven and packs them for image-based lighting.
env_<name>.webp is a 512x256 panorama, normalised to a mean luminance of 1 and stored
logarithmically: value = 2 ** (c * 16 - 10). Each is partly white-balanced and its floor dimmed,
so that js/light.js can grade it to the colours of a set."""
import os, sys, json, concurrent.futures as cf
import numpy as np
from PIL import Image
from textures import get, OUT

ENVS = {
    'cellar': 'rostock_arches', 'vault': 'sepulchral_chapel_basement', 'tunnel': 'concrete_tunnel', 'hearth': 'fireplace',
    'cafe': 'newman_cafeteria', 'lounge': 'warm_bar', 'works': 'industrial_pipe_and_valve_01', 'bunker': 'debris_basement_corridor',
    'gym': 'crossfit_gym', 'stage': 'circus_arena', 'studio': 'studio_small_09', 'cave': 'small_cave',
    'barn': 'hayloft', 'night': 'blaubeuren_church_square', 'neon': 'neon_photostudio', 'grime': 'creepy_bathroom',
    'ruin': 'burnt_warehouse', 'tavern': 'cowboy_town_saloon',
}


def read_hdr(b):
    i = b.index(b'\n\n') + 2; j = b.index(b'\n', i)
    _, H, _, W = b[i:j].split(); H, W = int(H), int(W); p = j + 1
    out = np.zeros((H, W, 4), np.uint8)
    for y in range(H):
        p += 4
        for c in range(4):
            row = bytearray()
            while len(row) < W:
                n = b[p]; p += 1
                if n > 128: row += bytes([b[p]]) * (n - 128); p += 1
                else: row += b[p:p + n]; p += n
            out[y, :, c] = np.frombuffer(row, np.uint8)
    e = out[..., 3].astype(np.float32)
    return out[..., :3] * np.where(e > 0, np.ldexp(1.0, (e - 136).astype(int)), 0)[..., None]


def one(name):
    asset = ENVS[name]
    files = json.loads(get(f'https://api.polyhaven.com/files/{asset}'))
    a = read_hdr(get(files['hdri']['1k']['hdr']['url'])).astype(np.float64)
    H, W, _ = a.shape; k = W // 512
    a = a.reshape(H // k, k, W // k, k, 3).mean((1, 3))
    el = (0.5 - (np.arange(a.shape[0]) + 0.5) / a.shape[0]) * np.pi
    w = np.cos(el)[:, None]
    avg = lambda x: (x * w).sum() / (w.sum() * a.shape[1])
    L = [0.2126, 0.7152, 0.0722]
    a = a / avg(a @ L)
    # clamp the fiercest sources so that no single lamp dominates, then normalise
    for _ in range(3):
        a = a * np.minimum(1, 24 / np.maximum(a @ L, 1e-6))[..., None]
        a = a / avg(a @ L)
    # take out most of the cast of the original lamps
    cast = np.array([avg(a[..., i]) for i in range(3)])
    a = a / cast ** 0.8
    # a floor never outshines the lamps above it
    y = np.sin(el)[:, None]
    low = y[:, 0] < -0.2; ratio = (a @ L)[low].mean() / (a @ L)[~low].mean()
    dim = min(0.8, 0.55 / ratio)
    k = np.clip(-y / 0.35, 0, 1)
    a = a * (1 + (dim - 1) * k)[..., None]
    a = a / avg(a @ L)
    c = np.clip((np.log2(np.maximum(a, 2 ** -10)) + 10) / 16, 0, 1)
    Image.fromarray((c * 255 + 0.5).astype(np.uint8)).save(f'{OUT}/env_{name}.webp', quality=88, method=6)
    return f'{name} <- {asset}'


if __name__ == '__main__':
    with cf.ThreadPoolExecutor(6) as ex:
        for r in ex.map(one, sys.argv[1:] or ENVS): print(r)
