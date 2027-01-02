"""Turns scanned PBR sets into normalised, tileable ground and bark textures.

  python -m nature.textures [ids...] [--res 1024] [--out dir]

Writes tex/<id>_a.webp (sRGB albedo), tex/<id>_n.webp (normal x, y, roughness),
tex/<id>_h.webp (height, occlusion, cavity). Same packing and ids as the surface module.
"""
import argparse, json, os
import numpy as np
import cv2
from .common import load, save, srgb_to_lin, lin_to_srgb, lum, blur_wrap, resize, out_path, normal_from_height, OUT
from . import sources

# id: source, sizeM (tile size used in game), depthM (relief), albedo (target mean linear rgb or luminance),
# keep (how much of the source hue survives), flat (low-frequency removal), surface (footstep class)
T = {
    # temperate
    'grass':       dict(src='Grass004', sizeM=2.6, depthM=0.05, albedo=(0.075, 0.105, 0.028), keep=0.3, flat=0.7, surface='grass', rough=0.85),
    'turf':        dict(src='forrest_ground_01', sizeM=3.0, depthM=0.06, albedo=(0.11, 0.115, 0.05), keep=0.5, flat=0.6, surface='grass'),
    'forest_floor': dict(src='forest_leaves_02', sizeM=3.2, depthM=0.07, albedo=(0.10, 0.075, 0.04), keep=0.6, flat=0.6, surface='leaves'),
    'dirt_path':   dict(src='rocky_trail', sizeM=2.6, depthM=0.06, albedo=(0.20, 0.155, 0.11), keep=0.6, flat=0.6, surface='dirt'),
    'rock_grey':   dict(src='rock_face_03', sizeM=4.5, depthM=0.25, albedo=(0.20, 0.185, 0.165), keep=0.4, flat=0.5, surface='rock'),
    'rock_mossy':  dict(src='mossy_rock', sizeM=4.0, depthM=0.2, albedo=(0.12, 0.125, 0.09), keep=0.8, flat=0.5, surface='rock'),
    'rock_aerial': dict(src='aerial_rocks_02', sizeM=60, depthM=1.5, albedo=(0.17, 0.165, 0.14), keep=0.6, flat=0.4, surface='rock'),
    'gravel':      dict(src='rocks_ground_02', sizeM=2.4, depthM=0.08, albedo=(0.17, 0.155, 0.13), keep=0.6, flat=0.5, surface='gravel'),
    'snow':        dict(src='snow_02', sizeM=4.0, depthM=0.12, albedo=(0.78, 0.80, 0.84), keep=0.5, flat=0.6, surface='snow', rough=0.6),
    # desert
    'sand_dune':   dict(tile='shift', src='Ground080', sizeM=4.0, depthM=0.05, albedo=(0.36, 0.19, 0.10), keep=0.2, flat=0.7, surface='sand', rough=0.9),
    'soil_dry':    dict(src='dry_ground_rocks', sizeM=4.0, depthM=0.08, albedo=(0.30, 0.17, 0.10), keep=0.5, flat=0.6, surface='sand'),
    'rock_layered': dict(tile='shift', src='cliff_side', sizeM=7.0, depthM=0.5, albedo=(0.30, 0.15, 0.085), keep=0.6, flat=0.4, surface='rock'),
    'rock_sandstone': dict(src='Rock029', sizeM=4.0, depthM=0.2, albedo=(0.28, 0.15, 0.09), keep=0.5, flat=0.5, surface='rock'),
    'scree':       dict(src='Ground108', sizeM=3.0, depthM=0.12, albedo=(0.25, 0.15, 0.10), keep=0.3, flat=0.6, surface='gravel'),
    # coast
    'sand':        dict(tile='shift', src='Ground097', sizeM=4.0, depthM=0.04, albedo=(0.42, 0.36, 0.27), keep=0.4, flat=0.7, surface='sand', rough=0.85),
    'shingle':     dict(src='coast_sand_01', sizeM=6.0, depthM=0.08, albedo=(0.26, 0.23, 0.19), keep=0.6, flat=0.6, surface='gravel'),
    'rock_coastal': dict(tile='shift', src='Rock022', sizeM=8.0, depthM=0.6, albedo=(0.17, 0.16, 0.15), keep=0.5, flat=0.4, surface='rock'),
    'rock_dark':   dict(src='Rock028', sizeM=4.0, depthM=0.25, albedo=(0.14, 0.135, 0.125), keep=0.5, flat=0.5, surface='rock'),
    # bark
    'bark_oak':    dict(src='bark_willow_02', sizeM=1.6, depthM=0.04, albedo=(0.13, 0.11, 0.09), keep=0.7, flat=0.5, surface='wood'),
    'bark_pine':   dict(src='pine_bark', sizeM=1.8, depthM=0.04, albedo=(0.14, 0.10, 0.075), keep=0.7, flat=0.5, surface='wood'),
    'bark_rough':  dict(src='jolcham_oak_bark_01', sizeM=1.4, depthM=0.04, albedo=(0.12, 0.105, 0.085), keep=0.7, flat=0.5, surface='wood'),
    'bark_smooth': dict(src='Bark006', sizeM=1.5, depthM=0.015, albedo=(0.16, 0.155, 0.14), keep=0.6, flat=0.5, surface='wood'),
}


def grade(lin, target, keep=0.5):
    """Moves the mean of a linear image to target, keeping `keep` of its own hue."""
    mean = lin.reshape(-1, 3).mean(0) + 1e-5
    target = np.asarray(target, np.float32)
    if target.ndim == 0:
        return lin * (float(target) / float(lum(mean)))
    full = lin * (target / mean)
    part = lin * (float(lum(target)) / float(lum(mean)))
    return full * (1 - keep) + part * keep


def read_set(src, res):
    m = sources.maps(src, '2k' if res > 1024 else '1k')
    col = srgb_to_lin(load(m['color'], res)[..., :3])
    h = load(m['height'], res, True) if 'height' in m else None
    if 'normal' in m:
        n = load(m['normal'], res)[..., :3] * 2 - 1
    else:
        n = normal_from_height(h if h is not None else lum(col), 8)
    if 'arm' in m:
        arm = load(m['arm'], res); ao, rough = arm[..., 0], arm[..., 1]
    else:
        rough = load(m['rough'], res, True) if 'rough' in m else np.full((res, res), 0.8, np.float32)
        ao = load(m['ao'], res, True) if 'ao' in m else None
    if h is None:
        h = blur_wrap(lum(col), 1.5)
    return col, n, rough, ao, h


def process(id, spec=None, res=1024, root=None):
    s = dict(T.get(id, {}), **(spec or {}))
    col, n, rough, ao, h = read_set(s['src'], res)
    # flatten broad lighting and colour drift so repeats are harder to spot
    L = lum(col) + 1e-4
    low = blur_wrap(L, res / 6)
    col = col * ((L.mean() / low) ** s.get('flat', 0.5))[..., None]
    if 'albedo' in s:
        col = grade(col, s['albedo'], s.get('keep', 0.5))
    col = np.clip(col, 0.01, 0.92)
    lo, hi = np.percentile(h, [0.5, 99.5])
    h = np.clip((h - lo) / max(1e-4, hi - lo), 0, 1).astype(np.float32)
    h = np.clip(h - (blur_wrap(h, res / 5) - 0.5) * 0.6, 0, 1)
    lo, hi = np.percentile(h, [0.5, 99.5]); h = np.clip((h - lo) / max(1e-4, hi - lo), 0, 1)
    cav = np.clip((blur_wrap(h, res / 64) - h) * 5, 0, 1)
    if ao is None:
        ao = np.clip(0.55 + 0.6 * h + (h - blur_wrap(h, res / 24)) * 1.5, 0.2, 1)
    if 'rough' in s:
        rough = np.clip(rough - rough.mean() + s['rough'], 0.05, 1)
    rough = np.clip(rough, s.get('minRough', 0.45), 1)
    n = n / np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-4)
    b = save(out_path(f'tex/{id}_a.webp', root), lin_to_srgb(col), 80)
    b += save(out_path(f'tex/{id}_n.webp', root), resize(np.dstack([n[..., 0] * .5 + .5, n[..., 1] * .5 + .5, rough]).astype(np.float32), s.get('nres', res)), 72)
    hr = min(res, 512)
    b += save(out_path(f'tex/{id}_h.webp', root), resize(np.dstack([h, ao, cav]).astype(np.float32), hr), 80)
    meta = dict(id=id, kind='ground', sizeM=s.get('sizeM', 3), depthM=s.get('depthM', 0.08),
                avg=[round(float(v), 4) for v in col.reshape(-1, 3).mean(0)], rough=round(float(rough.mean()), 3),
                surface=s.get('surface', 'dirt'), res=res, tile=s.get('tile', 'hex'), aux='cavity', bytes=b, files=[f'tex/{id}_{k}.webp' for k in 'anh'],
                credits=[sources.credit(s['src'])])
    json.dump(meta, open(out_path(f'tex/{id}.json', root), 'w'))
    return meta


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('ids', nargs='*'); ap.add_argument('--res', type=int, default=1024); ap.add_argument('--out')
    a = ap.parse_args()
    for i in a.ids or T:
        m = process(i, res=a.res, root=a.out); print(i, m['avg'], m['bytes'] // 1024, 'KB')


if __name__ == '__main__':
    main()
