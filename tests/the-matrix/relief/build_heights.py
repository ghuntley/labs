"""Build clean height fields for the shared library materials.

    pip install --target /tmp/py numpy scipy pillow
    PYTHONPATH=/tmp/py python3 tests/the-matrix/relief/build_heights.py [key ...]

Reads the same CC0 displacement scans and procedural sources as tests/the-matrix/gfx/build_textures.py,
removes the broad tilt that would make parallax swim, and writes greyscale maps to
games/the-matrix/assets/relief/h/<set>.webp plus games/the-matrix/relief/heights.js.
1 is the top of the surface, 0 the bottom.
"""
import io, json, os, sys
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image
from scipy import ndimage

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '../gfx'))
sys.dont_write_bytecode = True
import build_textures as B
from texlib import load_source, source_info, blur, norm01, normal_from_height, ao_from_height, resize, sstep, luma, REPO

OUT = os.path.join(REPO, 'games/the-matrix/assets/relief')


def H(res=512, hp=0, keep=0.0, mix=0.0, soft=0.7, lo=1.0, hi=97.0, gamma=1.0, kb=None, mode=None, q=90, **kw):
    """hp: high-pass radius as a share of the tile; keep: share of the removed band left in.
    mix: share of height integrated from the normal map. gamma < 1 lifts the middle toward the top."""
    return dict(res=res, hp=hp, keep=keep, mix=mix, soft=soft, lo=lo, hi=hi, gamma=gamma, kb=kb, mode=mode, q=q, **kw)


R = {
    'concrete': H(512, hp=0.08, keep=0.3, hi=90, soft=0.9),
    'concrete_dark': H(512, hp=0.08, keep=0.3, hi=92, soft=1.0),
    'concrete_rough': H(512, hp=0.1, keep=0.4, hi=92, soft=0.9),
    'asphalt': H(768, hp=0.008, keep=0.1, mix=0.7, hi=95, soft=1.0, kb=150, even=True),
    'pavement': H(768, hp=0.02, keep=0.15, hi=88, lo=0.7, kb=130),
    'brick': H(1024, hp=0.12, keep=0.35, hi=96, lo=0.7, gamma=0.85, kb=260),
    'brick_dark': H(1024, hp=0.15, keep=0.5, hi=96, lo=0.7, kb=260),
    'brick_painted': H(768, hp=0.1, keep=0.4, hi=96, lo=0.7, kb=170),
    'plaster': H(512, hp=0.06, keep=0.2, hi=93, soft=1.6, kb=60),
    'plaster_peeling': H(768, hp=0.12, keep=0.4, hi=95, lo=0.5, kb=120),
    'plaster_dirty': H(768, mode='normal', hp=0.03, hi=88, lo=0.7, soft=1.0, kb=110, tame=True),
    'wallpaper_old': H(512, hi=80, lo=0.5, soft=1.0),
    'ceiling_tile': H(768, mode='ceiling', kb=70),
    'carpet': H(256, hi=95, soft=1.5, kb=25),
    'carpet_dirty': H(256, hi=95, soft=1.5, kb=25),
    'wood_floor': H(768, hp=0.05, keep=0.3, hi=80, lo=0.4, soft=0.6, kb=90),
    'wood_worn': H(768, hp=0.06, keep=0.4, hi=88, lo=0.4, soft=0.6, kb=110),
    'tatami': H(512, hi=95, lo=0.5, soft=0.8),
    'stone_tile': H(768, mode='slabs', kb=110, face=0.3, wide=2.0),
    'tile_white': H(512, mode='domes', kb=60),
    'tile_green': H(512, hi=90, lo=1.0, soft=0.6),
    'tile_dirty': H(768, mode='grid', kb=100, face=0.12, cells=6, wide=5.0),
    'tile_check': H(512, hi=70, lo=0.5, soft=0.8, kb=30),
    'metal_dark': H(768, mode='slabs', kb=120, face=0.35, wide=1.5),
    'metal_rust': H(512, hp=0.06, keep=0.3, hi=96, soft=0.9),
    'metal_diamond': H(512, hi=99, lo=2, soft=0.8, kb=50),
    'corrugated': H(256, hi=99.5, lo=0.5, soft=0.5, kb=20),
    'roof_tar': H(512, hp=0.1, keep=0.4, hi=95, soft=0.9),
    'roof_gravel': H(768, hp=0.06, keep=0.4, hi=97, soft=1.1, gamma=0.9, kb=170),
    'curtain': H(256, hi=99.5, lo=0.5, kb=15),
    'rock': H(1024, hp=0.15, keep=0.5, mix=0.25, hi=97, soft=0.9, kb=240),
    'dirt': H(512, hp=0.12, keep=0.5, hi=96, soft=1.0),
    'scorched': H(512, hp=0.1, keep=0.4, mix=0.4, hi=96, soft=1.0),
    'organic': H(768, hi=98, lo=0.5, soft=0.7, kb=160),
    'flesh_pod': H(256, hp=0.15, keep=0.5, hi=97, soft=1.5, kb=15),
    'foliage': H(512, hi=97, soft=1.0),
}


def integrate(n):
    """Height whose slopes best fit a tileable normal map (Frankot-Chellappa)."""
    nz = np.maximum(n[..., 2], 0.25)
    gx, gy = -n[..., 0] / nz, n[..., 1] / nz
    N = n.shape[0]
    fx = np.fft.fftfreq(N)[None, :] * 2 * np.pi
    fy = np.fft.fftfreq(N)[:, None] * 2 * np.pi
    d = fx ** 2 + fy ** 2
    d[0, 0] = 1
    F = (-1j * fx * np.fft.fft2(gx) - 1j * fy * np.fft.fft2(gy)) / d
    F[0, 0] = 0
    return np.real(np.fft.ifft2(F)).astype(np.float32)


def highpass(h, r, keep=0.0):
    low = blur(h, r * h.shape[0])
    return h - low * (1 - keep)


def joints(ao, n, wide):
    """Joint mask of a slab layout, read from the occlusion scan and widened a little."""
    d = np.clip(np.percentile(ao, 80) - ao, 0, None)
    d = np.clip(d / max(np.percentile(d, 99), 1e-4), 0, 1)
    d = ndimage.grey_dilation(np.pad(d, 8, mode='wrap'), size=(3, 3))[8:-8, 8:-8]
    return sstep(0.1, 0.6, blur(d, wide))


def build(key):
    o, rc = R[key], B.RECIPES[key]
    src = rc['src']
    m = load_source(src, 1024) if isinstance(src, str) else src(1024 if rc['res'] > 512 else 512)
    N = m['c'].shape[0]
    h = m['h'] if m['h'] is not None else integrate(m['n'])
    m['h'] = norm01(h, 0.5, 99.5) if isinstance(src, str) else np.clip(h, 0, 1)
    if m['n'] is None:
        m['n'] = normal_from_height(m['h'], 4)
    if m['ao'] is None:
        m['ao'] = ao_from_height(m['h'], 6, 1.5)
    if m['r'] is None:
        m['r'] = np.full((N, N), 0.7, np.float32)
    if rc.get('post'):
        m = rc['post'](m)
    h, n = m['h'].astype(np.float32), m['n']
    mode = o['mode']
    if mode == 'slabs':
        j = joints(m['ao'], n, o['wide'])
        fine = highpass(h, 0.015)
        fine = np.clip(fine / max(fine[j < 0.1].std(), 1e-5), -3, 2)
        out = np.clip((1 - o['face'] * 0.4 + o['face'] * 0.2 * fine) * (1 - j), 0, 1)
        out = blur(out, 0.7)
    elif mode == 'grid':
        c = (np.arange(N) + 0.5) / N * o['cells']
        d = np.abs((c + 0.5) % 1 - 0.5) / o['cells'] * N
        d = np.minimum(d[None, :], d[:, None])
        j = 1 - sstep(o['wide'] * 0.3, o['wide'] * 1.4, d)
        fine = highpass(h, 0.01)
        fine = np.clip(fine / max(fine.std(), 1e-5), -3, 2)
        out = np.clip((1 - o['face'] * 0.4 + o['face'] * 0.2 * fine) * (1 - j), 0, 1)
    elif mode == 'domes':
        g = norm01(highpass(h, 0.03), 0.5, 99.5)
        out = sstep(0.05, 0.55, g) * 0.8 + 0.2 * g
        out = norm01(blur(out, 0.8), 0.5, 99)
    elif mode == 'ceiling':
        # T-bars stand proud of the tiles. Rebuild them from the row and column profiles.
        def bars(p):
            return sstep(0.55, 0.7, p)
        g = np.maximum(bars(np.median(h, 0))[None, :], bars(np.median(h, 1))[:, None])
        g = blur(g, 1.3)
        out = np.clip(0.12 * norm01(blur(np.minimum(h, 0.6), 2.0)) + 0.88 * g, 0, 1)
    else:
        if mode == 'normal':
            if o.get('tame'):
                # calm the one strong seam that runs down this scan
                n = n.copy(); e = blur(np.abs(n[..., 0]).mean(0), 12); k = np.clip(np.median(e) * 1.3 / np.maximum(e, 1e-4), 0.15, 1)
                n[..., 0] *= k[None, :]
            h = integrate(n)
        if o['hp']:
            h = highpass(h, o['hp'], o['keep'])
        if o['mix']:
            i = highpass(integrate(n), o['hp'] or 0.1, o['keep'])
            h = (h - h.mean()) / h.std() * (1 - o['mix']) + (i - i.mean()) / i.std() * o['mix']
        if o.get('even'):
            # even out contrast between smooth patches and coarse aggregate, keeping the cracks
            e = np.sqrt(blur(h * h, N / 40)) + 1e-5
            h = h / (0.5 + 0.5 * e / e.mean())
        out = norm01(blur(h, o['soft'] * N / 1024), o['lo'], o['hi']) ** o['gamma']
    out = np.clip(resize(out.astype(np.float32), o['res']), 0, 1)
    im = Image.fromarray((out * 255 + 0.5).astype(np.uint8), 'L')
    kb = (o['kb'] or {256: 25, 512: 80, 768: 140, 1024: 220}[o['res']]) * 1024
    for q in (o['q'], 82, 75, 68, 60):
        if q > o['q']:
            continue
        b = io.BytesIO()
        im.save(b, 'WEBP', quality=q, method=5)
        if b.tell() <= kb:
            break
    os.makedirs(os.path.join(OUT, 'h'), exist_ok=True)
    open(os.path.join(OUT, 'h', key + '.webp'), 'wb').write(b.getvalue())
    print(f'{key:16s} {o["res"]:5d} {b.tell() / 1024:5.0f} KiB q{q} mean {out.mean():.2f}', flush=True)
    return key, round(float(out.mean()), 3)


def main(keys):
    man = os.path.join(REPO, 'games/the-matrix/relief/heights.js')
    have = {}
    if keys and os.path.exists(man):
        t = open(man).read()
        have = json.loads(t[t.index('{'):t.rindex('}') + 1])
    with ThreadPoolExecutor(4) as ex:
        for k, v in ex.map(build, keys or list(R)):
            have[k] = v
    with open(man, 'w') as f:
        f.write('// Generated by tests/the-matrix/relief/build_heights.py. Mean height of each map in assets/relief/h.\n')
        f.write('export const HEIGHTS = {\n' + ',\n'.join(f'  "{k}": {have[k]}' for k in R if k in have) + '\n};\n')
    lines = ['# Credits: relief assets', '',
             'The height maps in `h/` are derived from the CC0 1.0 (public domain) displacement and normal scans below,',
             'filtered and re-encoded by `tests/the-matrix/relief/build_heights.py`. All other height maps and the',
             'surface detail texture are original procedural work.', '',
             '| Height map | Source | Author | Licence |', '| --- | --- | --- | --- |']
    for k in R:
        src = B.RECIPES[k]['src']
        if isinstance(src, str):
            i = source_info(src)
            lines.append(f'| {k} | [{i["site"]}: {i["name"]}]({i["url"]}) | {i["authors"]} | CC0 1.0 |')
    open(os.path.join(OUT, 'CREDITS.md'), 'w').write('\n'.join(lines) + '\n')
    print(f'total {sum(os.path.getsize(os.path.join(OUT, "h", f)) for f in os.listdir(os.path.join(OUT, "h"))) / 2 ** 20:.2f} MiB')


if __name__ == '__main__':
    main(sys.argv[1:])
