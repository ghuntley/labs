"""Shared surface textures for the finale sets, graded from CC0 Poly Haven scans plus procedural wear.
PYTHONPATH=/tmp/py python3 tests/the-matrix/finale/art/tex_world.py [names...]
Downloads are cached in $PH_CACHE (default /tmp/ph/dl)."""
import os, sys, json, urllib.request
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from texlib import *
from concurrent.futures import ThreadPoolExecutor

CACHE = os.environ.get('PH_CACHE', '/tmp/ph/dl'); os.makedirs(CACHE, exist_ok=True)


def get(url, path):
    if not os.path.exists(path):
        req = urllib.request.Request(url, headers={'User-Agent': 'labs-finale-build'})
        data = urllib.request.urlopen(req, timeout=120).read(); open(path, 'wb').write(data)
    return path


def scan(pid):
    info = json.load(open(get(f'https://api.polyhaven.com/files/{pid}', f'{CACHE}/{pid}.json')))
    out = {}
    for key, names in (('c', ['Diffuse', 'diff']), ('n', ['nor_gl']), ('o', ['arm']), ('r', ['Rough', 'rough'])):
        for n in names:
            if n in info:
                f = info[n]['1k']; f = f.get('jpg') or f.get('png')
                out[key] = get(f['url'], f'{CACHE}/{pid}_{key}.jpg'); break
    return out


def load(p, n):
    return arr(Image.open(p).convert('RGB').resize((n, n), Image.LANCZOS))


def lum(c): return c @ np.array([0.3, 0.59, 0.11], np.float32)


def grade(c, sat=1.0, mean=None, tint=None, con=1.0):
    l = lum(c)[..., None]; c = l + (c - l) * sat
    m = lum(c).mean()
    if con != 1: c = m + (c - m) * con
    if mean: c = c * (mean / max(m, 1e-3))
    if tint is not None:
        t = hexc(tint); t = t / lum(t); c = c * t
    return np.clip(c, 0, 1)


def grime(c, n, amt=0.3, seed=1, streak=0.0, col='#3a3428'):
    g = sstep(0.45, 0.85, fbm(n, 3, 6, seed)) * amt
    if streak: g = g + sstep(0.55, 0.9, fbm(n, (2, 24), 4, seed + 9)) * streak * sstep(0.3, 0.7, fbm(n, 2, 3, seed + 4))
    return mix(c, c * hexc(col) * 1.6, np.clip(g, 0, 1))


def flatten(c, k=0.5):
    """Remove some low-frequency variation so tiling is less obvious."""
    l = lum(c); lo = blur(l, c.shape[0] / 8); return np.clip(c * ((l.mean() / np.maximum(lo, 0.03)) ** k)[..., None], 0, 1)


# name: (scan, size, options)
SET = {
    'board': ('wood_planks_grey', 1024, dict(sat=0.7, mean=0.42, tint='#a8a48a', con=1.25, grime=0.35, streak=0.25, rough=0.85)),
    'timber': ('weathered_peeling_timber', 512, dict(sat=0.55, mean=0.36, tint='#9a9a80', con=1.1, grime=0.3)),
    'ply': ('plywood', 512, dict(sat=0.2, mean=0.5, tint='#a8aa90', con=1.6, grime=0.45, streak=0.3, rough=0.8, rep=2)),
    'floor': ('concrete_floor_02', 768, dict(sat=0.5, mean=0.4, tint='#a8aa98', con=0.8, grime=0.3, flat=0.8, rough=(0.6, 0.95))),
    'conc': ('dirty_concrete', 512, dict(sat=0.6, mean=0.5, tint='#aaa898', con=1.3, grime=0.4, streak=0.35, flat=0.4)),
    'plaster': ('worn_plaster_wall', 1024, dict(sat=0.55, mean=0.55, tint='#b4b49a', con=1.3, grime=0.45, streak=0.4, flat=0.3)),
    'paint': ('worn_plaster_wall', 512, dict(sat=0.3, mean=0.62, tint='#b8b8a0', con=0.28, grime=0.18, streak=0.1, flat=0.9, bump=0.3)),
    'peel': ('damaged_plaster', 512, dict(sat=0.5, mean=0.52, tint='#b0ac94', con=1.1, grime=0.35, streak=0.3)),
    'brick': ('brick_wall_02', 1024, dict(sat=0.75, mean=0.4, con=1.1, grime=0.35, streak=0.3, flat=0.5)),
    'brick2': ('yellow_brick', 512, dict(sat=0.6, mean=0.52, tint='#b8ac90', con=1.1, grime=0.35, streak=0.3, flat=0.5)),
    'asphalt': ('asphalt_02', 512, dict(sat=0.5, mean=0.24, con=1.3, grime=0.3, flat=0.6, rough=(0.5, 0.9))),
    'pave': ('concrete_pavement', 512, dict(sat=0.5, mean=0.4, tint='#a8aa9e', con=1.2, grime=0.25, flat=0.9)),
    'rust': ('rusty_metal_02', 512, dict(sat=0.7, mean=0.45, con=1.1, grime=0.3, metal=0.3)),
    'plate': ('metal_plate', 256, dict(sat=0.4, mean=0.4, con=1.3, grime=0.3, metal=0.7)),
    'shutter': ('painted_metal_shutter', 512, dict(sat=0.3, mean=0.5, con=1.4, grime=0.4, streak=0.3, metal=0.4)),
    'corr': ('worn_corrugated_iron', 512, dict(sat=0.5, mean=0.45, con=1.2, grime=0.3, metal=0.5)),
    'paper': ('decrepit_wallpaper', 512, dict(sat=0.7, mean=0.5, tint='#b8b088', con=1.3, grime=0.3, flat=0.4)),
    'wood': ('old_wood_floor', 512, dict(sat=0.8, mean=0.36, con=1.2, grime=0.2, flat=0.5, rough=(0.4, 0.8))),
    'carpet': ('dirty_carpet', 256, dict(sat=0.3, mean=0.45, con=1.4, grime=0.3, rep=2)),
    'lino': ('old_linoleum_flooring_01', 512, dict(sat=0.5, mean=0.5, tint='#b0a888', con=1.0, grime=0.35)),
    'cloth': ('rough_linen', 256, dict(sat=0.0, mean=0.7, con=1.5, grime=0.2, rep=2)),
    'gravel': ('bicolour_gravel', 256, dict(sat=0.4, mean=0.35, con=1.3, grime=0.3)),
    'slab': ('large_floor_tiles_02', 512, dict(sat=0.4, mean=0.45, tint='#a4a89c', con=1.3, grime=0.4, flat=0.5, rough=(0.35, 0.8))),
    'block': ('concrete_block_wall', 512, dict(sat=0.4, mean=0.45, con=1.1, grime=0.4, streak=0.3, flat=0.5)),
}


def build(name):
    pid, n, o = SET[name]; f = scan(pid)
    def L(k):
        a = load(f[k], n)
        if o.get('rep'):
            r = o['rep']; s = arr(img(a).resize((n // r, n // r), Image.LANCZOS)); a = np.tile(s, (r, r, 1))
        return a
    c = L('c'); nm = L('n')
    if o.get('bump'): nm = nm + (np.array([.5, .5, 1.]) - nm) * (1 - o['bump'])
    if o.get('flat'): c = flatten(c, o['flat'])
    c = grade(c, o.get('sat', 1), o.get('mean'), o.get('tint'), o.get('con', 1))
    seed = sum(map(ord, name))
    c = grime(c, n, o.get('grime', 0.3), seed, o.get('streak', 0))
    if 'o' in f: orm = L('o').copy()
    else:
        r = L('r')[..., 0] if 'r' in f else np.full((n, n), 0.8, np.float32); orm = np.dstack([np.ones_like(r), r, np.zeros_like(r)])
    r = o.get('rough')
    if isinstance(r, tuple):
        q = orm[..., 1]; q = (q - q.min()) / (np.ptp(q) + 1e-6); orm[..., 1] = r[0] + (r[1] - r[0]) * np.clip(q * 0.6 + fbm(n, 4, 4, seed + 3) * 0.6 - 0.1, 0, 1)
    elif r: orm[..., 1] = np.clip(orm[..., 1] * 0.4 + r * 0.6, 0, 1)
    orm[..., 2] = orm[..., 2] * 0.5 + o['metal'] * (0.6 + 0.8 * orm[..., 2].mean() + 0.4 * fbm(n, 6, 3, seed)) if 'metal' in o else 0
    orm[..., 0] = 0.4 + 0.6 * orm[..., 0]
    save(name + '_c', c, 66 if n > 512 else 70)
    save(name + '_n', nm, 60, 512 if n > 512 else 256)
    save(name + '_o', np.clip(orm, 0, 1), 70, 256)


def tiles(name='tile', n=1024, cols=8, rows=16, base='#c8c4a8'):
    """Glazed subway tile in running bond, with grime, chips and missing tiles."""
    R = rng(7); y, x = np.mgrid[0:n, 0:n] / n
    row = (y * rows).astype(int); xx = (x * cols + (row % 2) * 0.5); col = xx.astype(int) % cols
    fx, fy = xx % 1, (y * rows) % 1; tw, th = n / cols, n / rows
    e = np.minimum(np.minimum(fx, 1 - fx) * tw, np.minimum(fy, 1 - fy) * th)
    face = sstep(1.5, 5, e); var = R.random((rows, cols))[row, col]; var2 = R.random((rows, cols))[row, col]
    c = hexc(base) * (0.86 + 0.16 * var[..., None]) * np.ones((n, n, 1))
    c = mix(c, c * hexc('#c8b890'), (var2 > 0.8) * 0.6)
    dirt = fbm(n, 4, 6, 21); streak = sstep(0.55, 0.95, fbm(n, (2, 20), 4, 22)) * sstep(0.35, 0.7, fbm(n, 2, 3, 23))
    c = mix(c, hexc('#5a5444'), np.clip(sstep(0.5, 0.95, dirt) * 0.55 + streak * 0.45 + (1 - sstep(2, 14, e)) * 0.25, 0, 0.85))
    grout = hexc('#4a463c') * (0.7 + 0.5 * fbm(n, 16, 3, 5))[..., None]
    c = mix(grout, c, face)
    chip = (var2 < 0.05) * sstep(0.4, 0.5, fbm(n, 24, 3, 8) + (1 - sstep(0, 20, e)) * 0.3)
    c = mix(c, hexc('#6e6656') * (0.8 + 0.4 * fbm(n, 64, 2, 3))[..., None], chip)
    h = blur(face - chip * 0.6, 1.0) + fbm(n, 16, 2, 4) * 0.15
    rough = np.clip(0.22 + 0.5 * (1 - face) + 0.4 * sstep(0.5, 0.9, dirt) + 0.6 * chip + 0.2 * streak, 0, 1)
    pbr(name, c, h, rough, 0.0, ao=0.55 + 0.45 * face, k=3, q=74, nsize=512, osize=256)


def facade(name, kind, seed, n=512):
    """Tileable facade for distant buildings: 4 bays x 4 floors."""
    R = rng(seed); y, x = np.mgrid[0:n, 0:n] / n; B = 4 if kind != 'glass' else 8; F = 4 if kind != 'glass' else 8
    bx, fy = (x * B).astype(int), (y * F).astype(int); u, v = (x * B) % 1, (y * F) % 1
    var = R.random((F, B))[fy, bx]; var2 = R.random((F, B))[fy, bx]
    nz = fbm(n, 8, 5, seed)
    if kind == 'glass':
        win = ((u > 0.06) & (v > 0.18)).astype(np.float32)
        wall = hexc('#5c6668') * np.ones((n, n, 1)); gl = mix(hexc('#2c3c44') * np.ones((n, n, 1)), hexc('#7c9098'), np.clip(0.5 - v * 0.5 + var * 0.5, 0, 1))
    elif kind == 'stone':
        win = ((u > 0.22) & (u < 0.78) & (v > 0.22) & (v < 0.8)).astype(np.float32)
        wall = hexc('#a39c8c') * (0.85 + 0.25 * nz)[..., None]; wall = wall * (1 - 0.25 * ((v > 0.9) | ((v > 0.8) & (v < 0.84) & (u > 0.18) & (u < 0.82))))[..., None]
        gl = mix(hexc('#1c2224') * np.ones((n, n, 1)), hexc('#56646a'), np.clip(var * 0.7 - v * 0.3 + 0.2, 0, 1))
        gl = mix(gl, hexc('#8a8474'), ((var2 > 0.6) & (v < 0.3 + var2 * 0.4)) * 0.8)
        win = win * ~((abs(u - 0.5) < 0.015) | (abs(v - 0.45) < 0.015))
    elif kind == 'office':
        win = ((u > 0.08) & (u < 0.92) & (v > 0.3) & (v < 0.85)).astype(np.float32)
        wall = hexc('#8c8c86') * (0.85 + 0.25 * nz)[..., None]; wall = wall * (1 - 0.3 * (v < 0.08))[..., None]
        gl = mix(hexc('#20282a') * np.ones((n, n, 1)), hexc('#66747a'), np.clip(var * 0.8 - v * 0.4 + 0.3, 0, 1))
        gl = mix(gl, hexc('#9a968a'), ((var2 > 0.7) & (v < 0.6)) * 0.7)
        win = win * ~(abs(u - 0.5) < 0.012)
    else:  # brick
        win = ((u > 0.25) & (u < 0.75) & (v > 0.2) & (v < 0.78)).astype(np.float32)
        br = ((y * 128).astype(int) % 2) * 0.04 + R.random((128, 64))[(y * 128).astype(int), ((x * 64 + (y * 128).astype(int) % 2 * 0.5).astype(int)) % 64] * 0.15
        wall = hexc('#7a5444') * (0.8 + br + 0.2 * nz)[..., None]
        wall = np.where(((v > 0.15) & (v < 0.2) | (v > 0.78) & (v < 0.82))[..., None] & ((u > 0.22) & (u < 0.78))[..., None], hexc('#a09888'), wall)
        gl = mix(hexc('#1a1e20') * np.ones((n, n, 1)), hexc('#4e5a5e'), np.clip(var * 0.7 - v * 0.3 + 0.2, 0, 1))
        gl = mix(gl, hexc('#8c8470'), ((var2 > 0.55) & (v < 0.3 + var * 0.4)) * 0.8)
        win = win * ~(abs(v - 0.49) < 0.015)
    lit = (var2 < 0.12) * win
    gl = mix(gl, hexc('#c8b888') * (0.6 + 0.5 * (1 - v))[..., None], lit * 0.8)
    c = mix(wall, gl, win); c = grime(c, n, 0.25, seed, 0.25)
    save(name + '_c', c, 76)
    save(name + '_o', np.dstack([np.ones_like(win), 0.85 - 0.7 * win, 0.6 * win]), 70, 256)


def roof(n=512):
    R = rng(3); c = hexc('#6a6862') * (0.75 + 0.4 * fbm(n, 6, 6, 31))[..., None]
    im = img(c); d = ImageDraw.Draw(im)
    for _ in range(26):
        x, y, w, h = R.integers(10, 440), R.integers(10, 440), R.integers(12, 60), R.integers(12, 50); g = int(R.integers(90, 170))
        d.rectangle([x + 6, y + 6, x + w + 8, y + h + 8], fill=(40, 40, 40)); d.rectangle([x, y, x + w, y + h], fill=(g, g, g - 6))
        if R.random() < 0.5: d.ellipse([x + 3, y + 3, x + min(w, h) - 3, y + min(w, h) - 3], fill=(50, 50, 52))
    save('roof_c', im, 74)


def grate(n=256):
    y, x = np.mgrid[0:n, 0:n]
    a = (((x % 32) < 8) | ((y % 128) < 10)).astype(np.float32)
    c = hexc('#4a4c4c') * (0.7 + 0.5 * fbm(n, 8, 3, 2))[..., None]
    save('grate_c', np.dstack([c, a]), 80)


def fence(n=256):
    y, x = np.mgrid[0:n, 0:n]
    a = ((((x + y) % 64) < 6) | (((x - y) % 64) < 6)).astype(np.float32)
    c = hexc('#8a8e8c') * (0.7 + 0.4 * fbm(n, 8, 3, 2))[..., None]
    save('fence_c', np.dstack([c, a]), 80)


def awning(n=256):
    y, x = np.mgrid[0:n, 0:n]
    s = ((x // 64) % 2).astype(np.float32)
    c = (0.45 + 0.5 * s)[..., None] * np.ones(3) * (0.85 + 0.2 * fbm(n, 8, 4, 3))[..., None]
    save('awning_c', grime(c, n, 0.3, 4), 76)


if __name__ == '__main__':
    want = sys.argv[1:]
    names = [k for k in SET if not want or k in want]
    with ThreadPoolExecutor(6) as ex: list(ex.map(lambda k: scan(SET[k][0]), names))
    for k in names: build(k)
    extra = {'tile': tiles, 'fac1': lambda: facade('fac1', 'stone', 1), 'fac2': lambda: facade('fac2', 'glass', 2), 'fac3': lambda: facade('fac3', 'office', 3),
             'fac4': lambda: facade('fac4', 'brick', 4), 'roof': roof, 'grate': grate, 'fence': fence, 'awning': awning}
    for k, f in extra.items():
        if not want or k in want: f()
    # manifest of available maps for the runtime loader
    man = {}
    for f in sorted(os.listdir(OUT)):
        if f.endswith('.webp'): b, s = f[:-5].rsplit('_', 1); man[b] = man.get(b, '') + s
    p = os.path.join(HERE, '../../../../games/the-matrix/acts/finale/view/tex.js')
    open(p, 'w').write('// Generated by tests/the-matrix/finale/art/tex_world.py: maps shipped per texture.\nexport const TEX = ' + json.dumps(man) + ';\n')
