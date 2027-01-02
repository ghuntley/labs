"""Adds surfaces of your own (tiles, picture atlases, uniquely textured props, decals, lit screens) without touching shared files.

    import more
    more.surface('north', 'n_tiles', colour, tile=1.2, kind='tile', rough=.3, height=h, depth=.006)
    more.surface('north', 'n_props', atlas, tile=0, kind='scan', normal=n, rough=r, ao=ao, metal=m, atlas=1, metalMap=1)
    more.surface('south', 's_marks', rgba, tile=0, kind='decal')
    more.surface('south', 's_screen', img, tile=0, lit=1.5)
    more.polyhaven('south', 's_brick', 'red_brick_03', tile=2, kind='stone', depth=.02, clip=1)

Inputs are file paths, PIL images or float arrays in 0..1 (sRGB for colour). Normals are OpenGL style (+Y up).
`tile` is metres per repeat, 0 for explicit UVs. `kind` and the other options are those of js/gfx/surfaces.js.
Names start with n_ (north), s_ (south) or l_ (lead). Maps go to assets/tex/, the table to js/gfx/more/<owner>.js.
Keep each surface to 1024 px (2048 for an atlas shared by many props)."""
import os, json, urllib.request
import numpy as np
from PIL import Image, ImageFilter

GAME = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../games/trainspotting'))
PREFIX = {'north': 'n_', 'south': 's_', 'lead': 'l_'}


def table(owner):
    p = f'{GAME}/js/gfx/more/{owner}.js'
    return json.loads(open(p).read().split('export default', 1)[1].strip().rstrip(';'))


def _write(owner, T):
    body = ',\n'.join(f'  {json.dumps(k)}: {json.dumps(v)}' for k, v in sorted(T.items()))
    open(f'{GAME}/js/gfx/more/{owner}.js', 'w').write(f'// Surfaces added by {owner}. Written by tests/trainspotting/art/more.py.\nexport default {{\n{body}\n}};\n')


def _img(a, size=None, mode='RGB'):
    if isinstance(a, str): im = Image.open(a)
    elif isinstance(a, Image.Image): im = a
    else:
        a = np.asarray(a, np.float32)
        if a.ndim == 0: a = np.full((8, 8), float(a), np.float32)
        im = Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8))
    im = im.convert(mode)
    if size and im.size != size: im = im.resize(size, Image.LANCZOS)
    return np.asarray(im, np.float32) / 255


def _blur(h, r):
    return np.asarray(Image.fromarray((np.clip(h, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r)), np.float32) / 255


def _save(a, name, q):
    Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)).save(f'{GAME}/assets/tex/{name}.webp', 'WEBP', quality=q, method=5)


def surface(owner, name, colour, tile=1.0, kind='paint', rough=.7, normal=None, height=None, ao=None, metal=None, size=1024, nsize=None, bumpk=2.0, q=80, lit=None, **opts):
    assert name.startswith(PREFIX[owner]), f'{name} must start with {PREFIX[owner]}'
    src = Image.open(colour) if isinstance(colour, str) else colour
    shape = src.size if isinstance(src, Image.Image) else (np.shape(src)[1], np.shape(src)[0])
    k = min(1, size / max(shape)); S = (max(4, round(shape[0] * k)), max(4, round(shape[1] * k)))
    decal = kind == 'decal'
    col = _img(src, S, 'RGBA' if decal else 'RGB'); _save(col, name, q)
    T = table(owner)
    if lit:
        T[name] = dict(tex=name, tile=tile, emit=lit, lit=1); _write(owner, T); return name
    nsize = nsize or min(max(S), 1024 if opts.get('atlas') else 512)
    k2 = min(1, nsize / max(S)); N = (max(4, round(S[0] * k2)), max(4, round(S[1] * k2)))
    L = _img(col[..., :3], N) @ np.array([.3, .59, .11], np.float32)
    nrm = _img(normal, N) if normal is not None else None
    if height is not None: h = _img(height, N, 'L')
    elif nrm is not None:  # height recovered from the slopes
        gx, gy = -(nrm[..., 0] * 2 - 1), (nrm[..., 1] * 2 - 1)
        fy, fx = np.meshgrid(np.fft.fftfreq(N[1]) * 2 * np.pi, np.fft.fftfreq(N[0]) * 2 * np.pi, indexing='ij')
        den = fx ** 2 + fy ** 2 + (2 * np.pi / (max(N) / 6)) ** 2
        h = np.real(np.fft.ifft((-1j * fx * np.fft.fft2(gx) - 1j * fy * np.fft.fft2(gy)) / den)); h = np.clip(.5 + h / max(h.std(), 1e-5) * .18, 0, 1)
    else:
        h = _blur(L, max(N) / 400); lo, hi = np.percentile(h, [1, 99]); h = np.clip((h - lo) / max(hi - lo, 1e-4), 0, 1)
    if nrm is None:
        dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * bumpk * 2; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * bumpk * 2
        nrm = np.stack([-dx, dy, np.ones_like(h)], -1); nrm = nrm / np.linalg.norm(nrm, axis=-1, keepdims=True) * .5 + .5
    r = _img(rough, N, 'L')
    cav = np.clip(1 - (np.maximum(_blur(h, max(N) / 64) - h, 0) * 2.2 + np.maximum(_blur(h, max(N) / 16) - h, 0) * 1.2), .35, 1)
    occ = cav if ao is None else _img(ao, N, 'L')
    if metal is not None: mt = _img(metal, N, 'L'); opts.setdefault('metalMap', 1)
    elif opts.get('metalMap') or decal: mt = np.zeros_like(h)
    else:
        c = _blur(h, max(N) / 200) - _blur(h, max(N) / 20); mt = np.clip(.5 + .22 * c / max(c.std(), 1e-4), 0, 1)
    _save(np.dstack([nrm[..., 0], nrm[..., 1], r]), name + '_n', 82); _save(np.dstack([h, occ, mt]), name + '_h', 80)
    if decal: opts.setdefault('metalMap', 1)
    if not tile: opts.setdefault('atlas', 1)
    T[name] = {**dict(tex=name, tile=tile, kind=kind, depth=0, bump=1, metal=0, avg=[round(float(c), 3) for c in col[..., :3].reshape(-1, 3).mean(0) ** 2.2]), **opts}
    _write(owner, T); return name


def remove(owner, name):
    T = table(owner); T.pop(name, None); _write(owner, T)
    for s in ('', '_n', '_h'):
        p = f'{GAME}/assets/tex/{name}{s}.webp'
        if os.path.exists(p): os.remove(p)


def fetch(url, path):
    if not os.path.exists(path):
        os.makedirs(os.path.dirname(path), exist_ok=True)
        d = urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'trainspotting-asset-build/1.0'}), timeout=120).read()
        open(path, 'wb').write(d)
    return path


def polyhaven(owner, name, asset, tile=2.0, kind='stone', res='1k', gain=1.0, sat=1.0, **opts):
    """A CC0 surface from polyhaven.com. Credit it in your credits file."""
    src = os.environ.get('TS_SRC', '/tmp/ts/src') + f'/more/{asset}'
    f = json.load(open(fetch(f'https://api.polyhaven.com/files/{asset}', src + '/files.json')))
    get = lambda k: fetch(f[k][res]['jpg']['url'], f'{src}/{k}_{res}.jpg') if k in f and res in f[k] and 'jpg' in f[k][res] else None
    d = next((k for k in ('Diffuse', 'diff', 'col_1', 'Color') if k in f), None) or next(k for k in f if 'col' in k.lower() or 'diff' in k.lower())
    col = _img(get(d)); arm = get('arm'); arm = _img(arm, (col.shape[1], col.shape[0])) if arm else None
    if arm is not None: col = col * (.35 + .65 * arm[..., :1])
    L = (col @ np.array([.3, .59, .11], np.float32))[..., None]; col = np.clip((L + (col - L) * sat) * gain, 0, 1)
    h = get('Displacement')
    if h:
        h = _img(h, mode='L'); lo, hi = np.percentile(h, [1, 99]); h = np.clip((h - lo) / max(hi - lo, 1e-4), 0, 1)
    metal = arm[..., 2] if arm is not None and arm[..., 2].mean() > .05 else None
    return surface(owner, name, col, tile, kind, rough=opts.pop('rough', arm[..., 1] if arm is not None else (get('Rough') or .7)), normal=get('nor_gl'), height=h,
                   ao=arm[..., 0] if arm is not None else None, metal=metal, **opts)
