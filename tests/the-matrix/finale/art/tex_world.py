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
    if 'Displacement' in info: out['d'] = get(info['Displacement']['1k']['png']['url'], f'{CACHE}/{pid}_d.png')
    return out


def depth(p, n):
    im = Image.open(p); a = np.asarray(im).astype(np.float32)
    if a.ndim == 3: a = a[..., 0]
    return resize(a, n)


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
#   rel: relief for parallax mapping. dict(flat, gamma, lo, hi, src='n' to integrate the normals, mix, size, gain)
#   groove, face: joints cut down from faces near the top. src='d' finds them in the displacement, src='mortar' in the colour.
#   gain: normal strength. seams: (cols, rows, bond, width, depth) cut into the surface; soft_seams scales how dark they read.
SET = {
    'board': ('wood_planks_grey', 1024, dict(sat=0.7, mean=0.42, tint='#a8a48a', con=1.25, grime=0.35, streak=0.25, rough=0.85, gain=1.6, rel=dict(groove=.03, face=.3, size=768, budget=180))),
    'timber': ('weathered_peeling_timber', 512, dict(sat=0.55, mean=0.36, tint='#9a9a80', con=1.1, grime=0.3, gain=1.5, rel=dict(groove=.04, face=.35, budget=90))),
    'ply': ('plywood', 512, dict(sat=0.2, mean=0.5, tint='#a8aa90', con=1.6, grime=0.45, streak=0.3, rough=0.8, rep=2, gain=1.6)),
    'floor': ('concrete_floor_02', 768, dict(sat=0.5, mean=0.4, tint='#a8aa98', con=0.8, grime=0.3, flat=0.8, rough=(0.6, 0.95), gain=2.0, seams=(1, 1, 0, .003, .6), soft_seams=.5, rel=dict(flat=.08, mix=.5, amt=.6, budget=90))),
    'conc': ('dirty_concrete', 512, dict(sat=0.6, mean=0.5, tint='#aaa898', con=1.3, grime=0.4, streak=0.35, flat=0.4, gain=1.4, seams=(1, 2, 0, .003, .5), soft_seams=.4, rel=dict(flat=.06, mix=.5, amt=.6, budget=90))),
    'plaster': ('worn_plaster_wall', 1024, dict(sat=0.55, mean=0.55, tint='#b4b49a', con=1.3, grime=0.45, streak=0.4, flat=0.3, gain=2.2, rel=dict(src='n', flat=.05, gamma=.8, budget=80))),
    'paint': ('worn_plaster_wall', 512, dict(sat=0.3, mean=0.62, tint='#b8b8a0', con=0.28, grime=0.18, streak=0.1, flat=0.9, bump=0.3, gain=1.0)),
    'peel': ('damaged_plaster', 768, dict(sat=0.5, mean=0.52, tint='#b0ac94', con=1.1, grime=0.35, streak=0.3, gain=1.3, rel=dict(flat=.1, lo=2, hi=90, mix=.3, budget=120))),
    'brick': ('brick_wall_02', 1024, dict(sat=0.75, mean=0.4, con=1.1, grime=0.35, streak=0.3, flat=0.5, gain=1.4, rel=dict(groove=.03, face=.35, src='mortar', size=768, budget=260))),
    'brick2': ('yellow_brick', 768, dict(sat=0.6, mean=0.52, tint='#b8ac90', con=1.1, grime=0.35, streak=0.3, flat=0.5, gain=1.3, rel=dict(groove=.03, face=.4, src='d', budget=150))),
    'asphalt': ('asphalt_02', 768, dict(sat=0.5, mean=0.24, con=1.3, grime=0.3, flat=0.6, rough=(0.5, 0.9), gain=1.3, rel=dict(flat=.04, mix=.5, budget=100))),
    'pave': ('concrete_pavement', 768, dict(sat=0.5, mean=0.4, tint='#a8aa9e', con=1.2, grime=0.25, flat=0.9, gain=1.5, rel=dict(groove=.04, face=.35, src='d', budget=130))),
    'rust': ('rusty_metal_02', 512, dict(sat=0.7, mean=0.45, con=1.1, grime=0.3, metal=0.3, gain=1.4, rel=dict(src='n', flat=.05, budget=60, size=384))),
    'plate': ('metal_plate', 512, dict(sat=0.4, mean=0.4, con=1.1, grime=0.3, metal=0.7, gain=1.3, rel=dict(flat=.02, mix=.5, budget=90, mid=0))),
    'shutter': ('painted_metal_shutter', 512, dict(sat=0.3, mean=0.5, con=1.4, grime=0.4, streak=0.3, metal=0.4, gain=1.2, rel=dict(flat=0, lo=1, hi=99, mid=.65))),
    'corr': ('worn_corrugated_iron', 512, dict(sat=0.5, mean=0.45, con=1.2, grime=0.3, metal=0.5, rel=dict(flat=.1, lo=1, hi=99, mid=.6))),
    'paper': ('decrepit_wallpaper', 512, dict(sat=0.7, mean=0.5, tint='#b8b088', con=1.3, grime=0.3, flat=0.4, gain=2.5, rel=dict(flat=.05, mix=.4, budget=60, size=384))),
    'wood': ('old_wood_floor', 768, dict(sat=0.8, mean=0.36, con=1.2, grime=0.2, flat=0.5, rough=(0.4, 0.8), gain=1.8, rel=dict(src='ao', mix=.2, lo=2, hi=80, budget=90))),
    'carpet': ('dirty_carpet', 256, dict(sat=0.3, mean=0.45, con=1.4, grime=0.3, rep=2, gain=1.2)),
    'lino': ('old_linoleum_flooring_01', 512, dict(sat=0.5, mean=0.5, tint='#b0a888', con=1.0, grime=0.35, rough=(0.35, 0.7), gain=4)),
    'cloth': ('rough_linen', 512, dict(sat=0.0, mean=0.7, con=1.5, grime=0.2, rep=2, rough=0.95, gain=2.0)),
    'gravel': ('bicolour_gravel', 512, dict(sat=0.4, mean=0.35, con=1.3, grime=0.3, gain=1.4, rel=dict(flat=.03, mix=.5, budget=110))),
    'slab': ('large_floor_tiles_02', 512, dict(sat=0.4, mean=0.45, tint='#a4a89c', con=1.3, grime=0.4, flat=0.5, rough=(0.35, 0.8), gain=3, rel=dict(groove=.04, face=.15, ghi=98.5, budget=60))),
    'block': ('concrete_block_wall', 768, dict(sat=0.4, mean=0.45, con=1.1, grime=0.4, streak=0.3, flat=0.5, gain=1.2, rel=dict(groove=.05, face=.4, src='d', budget=120))),
    'cobble': ('square_cobblestone', 768, dict(sat=0.4, mean=0.36, tint='#a8aa9e', con=1.3, grime=0.3, flat=0.8, rough=(0.55, 0.95), gain=1.2, rel=dict(groove=.025, face=.3, src='d', ghi=98, soft=1.5, budget=150))),
    'ashlar': ('concrete_wall_008', 768, dict(sat=0.4, mean=0.52, tint='#aeaa9c', con=1.6, grime=0.3, streak=0.25, flat=0.6, gain=2.0, seams=(3, 6, .5, .0045, 1.0), rel=dict(flat=.06, mix=.5, amt=.3, budget=90))),
    'bark': ('tree_bark_03', 512, dict(sat=0.5, mean=0.3, con=1.2, grime=0.2, gain=1.2, rel=dict(flat=.08, mix=.3, budget=80, size=384))),
}


def joints(n, cols, rows, bond, width, seed=0):
    """Distance field of panel joints: 1 inside a joint, 0 on the panel. Also a random value per panel."""
    y, x = np.mgrid[0:n, 0:n].astype(np.float32) / n
    wob = (fbm(n, 16, 3, seed + 77) - .5) * width * 1.2
    row = (y * rows).astype(int); xx = x * cols + (row % 2) * bond; col = xx.astype(int) % cols
    fx, fy = xx % 1, (y * rows) % 1
    e = np.minimum(np.minimum(fx, 1 - fx) / cols, np.minimum(fy, 1 - fy) / rows) + wob
    return 1 - sstep(width * .3, width * 1.6, e), rng(seed).random((rows, cols))[row, col].astype(np.float32), fx, fy


def mortar(c, h, soft=1.0):
    """Joints of coursed brick whose mortar lies nearly flush, 1 in a joint. Mortar is pale and grey; bed joints
    run across the whole tile and head joints stand upright within a course, which keeps stains out."""
    n = c.shape[0]; u = n / 1024; z = lambda v: (v - v.mean()) / (v.std() + 1e-9)
    s = blur(z(lum(c)) * .7 - z(c[..., 0] - c[..., 2]) * .6 - z(level(h, flat=.02)) * .5, 2 * u)
    bed = sstep(.5, 1.2, z(s.mean(1)))[:, None] * (.5 + .5 * sstep(-1, .5, s))
    v = ndimage.uniform_filter1d(s, int(25 * u), axis=0, mode='wrap')
    head = sstep(.4, 1.2, v - blur(v, 40 * u))
    m = blur(np.clip(np.maximum(bed, head) * .75 + sstep(0, 1.2, s) * .35, 0, 1), 2.5 * soft * u)
    return np.clip(m / np.percentile(m, 97), 0, 1).astype(np.float32)


def build(name):
    pid, n, o = SET[name]; f = scan(pid)
    def tile(a):
        if o.get('rep'):
            r = o['rep']; s = resize(a, n // r); a = np.tile(s, (r, r, 1) if a.ndim == 3 else (r, r))
        return a
    def L(k):
        a = load(f[k], n)
        if o.get('rep'):
            r = o['rep']; s = arr(img(a).resize((n // r, n // r), Image.LANCZOS)); a = np.tile(s, (r, r, 1))
        return a
    c = L('c'); raw = L('c'); nm = L('n'); full = nm.copy()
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
    # scans with an even sheen get some breakup from their own colour and broad wear
    q = orm[..., 1]; lack = .035 - float(q.std())
    if lack > 0:
        zs = lambda v: (v - v.mean()) / (v.std() + 1e-6)
        wear = zs(zs(blur(lum(raw), n / 256)) * .6 + zs(fbm(n, 5, 5, seed + 5)) * .8)
        orm[..., 1] = np.clip(np.clip(q, .1, .9) + wear * lack * 1.3, .05, 1)
    if 'metal' in o:
        # bare metal where the scan is grey and clean, oxide and paint elsewhere
        chroma = raw.max(-1) - raw.min(-1); bare = orm[..., 2] if orm[..., 2].std() > .05 else 1 - chroma * 4 + (lum(raw) - lum(raw).mean())
        bare = blur(bare + (fbm(n, 6, 3, seed) - .5) * .3, n / 256); cut = np.percentile(bare, 100 * (1 - o['metal']))
        w = bare.std() * .35 + 1e-4; orm[..., 2] = sstep(cut - w, cut + w, bare) * .95
    else: orm[..., 2] = 0
    orm[..., 0] = 0.4 + 0.6 * orm[..., 0]
    xy = tilt(nm, o.get('gain', 1.0))
    rel = o.get('rel')
    if rel is not None:
        kw = dict(lo=rel.get('lo', 1.5), hi=rel.get('hi', 97), flat=rel.get('flat', .06), gamma=rel.get('gamma', 1.0))
        raw_n = height_from(full); hn = level(raw_n, **kw); src = rel.get('src', 'd' if 'd' in f else 'n'); mx = rel.get('mix', 0)
        if 'groove' in rel:
            # jointed surfaces: faces near the top, joints cut down
            base = tile(depth(f['d'], n)) if rel.get('src') == 'd' else raw_n
            g = mortar(raw, base, rel.get('soft', 1.0)) if src == 'mortar' else grooves(base, rel['groove'] * n, rel.get('ghi', 97), soft=rel.get('soft', 1.0) * n / 512)
            face = rel.get('face', .35); h = 1 - face * (1 - level(raw_n, flat=.02)) * (1 - g) - g
            h = np.clip(h, 0, 1); xy = xy + slope(blur(g, n / 400) * -1, 1.5 * n / 512)
        elif src == 'ao': h = level(L('o')[..., 0], kw['lo'], kw['hi']) * (1 - mx) + hn * mx
        elif src == 'n': h = hn
        else: h = level(tile(depth(f['d'], n)), **kw) * (1 - mx) + hn * mx
        h = level(h, .5, 99.5)
        if 'seams' in o:
            cols, rows, bond, width, dep = o['seams']; j, var, fx, fy = joints(n, cols, rows, bond, width, seed)
            amt = rel.get('amt', .5); h = (1 - amt) + amt * h - var * .08
            cut = j * dep; h = np.clip(h - cut, 0, 1); q = o.get('soft_seams', 1.0)
            xy = xy + slope(blur(cut, n / 400) * -1, 3.0 * n / 512 * q)
            c = c * (1 - .35 * q * j)[..., None] * (1 + .1 * q * (var - .5))[..., None]
            orm[..., 0] *= 1 - .5 * q * j; orm[..., 1] = np.maximum(orm[..., 1], j * .95)
        # a little occlusion in the hollows the scan's own map misses
        cav = np.clip((blur(h, n / 64) - h) * 2.5, 0, 1); orm[..., 0] = np.minimum(orm[..., 0], 1 - .6 * cav)
    save(name + '_c', c, 66 if n > 512 else 70)
    nm = normals(xy)
    if rel is not None: pack(name, nm, h, rel.get('size', 512), rel.get('budget', 110), mid=rel.get('mid', .8))
    else: save(name + '_n', nm, 85, min(n, 512))
    save(name + '_o', np.clip(orm, 0, 1), 78, 256)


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
    # cushioned edges, each tile set a little proud or shy of its neighbours, and a faint craze in the glaze
    bevel = sstep(1.0, 9, e) ** .6; seat = R.random((rows, cols))[row, col]
    h = blur(bevel * (.9 + .1 * seat) * (1 - chip * .55), 1.0) + fbm(n, 16, 2, 4) * 0.06 + (1 - face) * fbm(n, 128, 2, 6) * .05
    rough = np.clip(0.22 + 0.5 * (1 - face) + 0.4 * sstep(0.5, 0.9, dirt) + 0.6 * chip + 0.2 * streak, 0, 1)
    pbr(name, c, h, rough, 0.0, ao=0.55 + 0.45 * face, k=3.5, q=74, nsize=768, osize=512, pom=np.clip(h / 1.03, 0, 1))


def facade(name, kind, seed, n=512):
    """Tileable facade for distant buildings: 4 bays x 4 floors, with recessed glazing and projecting sills."""
    R = rng(seed); y, x = np.mgrid[0:n, 0:n] / n; B = 4 if kind != 'glass' else 8; F = 4 if kind != 'glass' else 8
    bx, fy = (x * B).astype(int), (y * F).astype(int); u, v = (x * B) % 1, (y * F) % 1
    var = R.random((F, B))[fy, bx]; var2 = R.random((F, B))[fy, bx]
    nz = fbm(n, 8, 5, seed); fine = fbm(n, 64, 3, seed + 40)
    box = lambda u0, u1, v0, v1: ((u > u0) & (u < u1) & (v > v0) & (v < v1)).astype(np.float32)
    blind = np.zeros((n, n), np.float32)
    if kind == 'glass':
        hole = box(0.06, 2, 0.18, 2); win = hole.copy()
        wall = hexc('#5c6668') * np.ones((n, n, 1)); gl = mix(hexc('#2c3c44') * np.ones((n, n, 1)), hexc('#7c9098'), np.clip(0.5 - v * 0.5 + var * 0.5, 0, 1))
        h = .55 - .3 * hole + .45 * (u < .06) + .2 * ((v > .1) & (v < .18)); wr, wm = .45, .8
    elif kind == 'stone':
        hole = box(0.22, 0.78, 0.22, 0.8); win = hole.copy()
        wall = hexc('#a39c8c') * (0.85 + 0.25 * nz)[..., None]; wall = wall * (1 - 0.25 * ((v > 0.9) | ((v > 0.8) & (v < 0.84) & (u > 0.18) & (u < 0.82))))[..., None]
        gl = mix(hexc('#1c2224') * np.ones((n, n, 1)), hexc('#56646a'), np.clip(var * 0.7 - v * 0.3 + 0.2, 0, 1))
        blind = ((var2 > 0.6) & (v < 0.3 + var2 * 0.4)) * 0.8; gl = mix(gl, hexc('#8a8474'), blind)
        win = win * ~((abs(u - 0.5) < 0.015) | (abs(v - 0.45) < 0.015))
        course = ((v * 8) % 1 < .06) * .06
        h = .7 - .7 * hole + .3 * box(.18, .82, .8, .85) + .2 * box(.19, .81, .16, .22) + .2 * (v > .92) - course * (1 - hole); wr, wm = .85, 0
    elif kind == 'office':
        hole = box(0.08, 0.92, 0.3, 0.85); win = hole.copy()
        wall = hexc('#8c8c86') * (0.85 + 0.25 * nz)[..., None]; wall = wall * (1 - 0.3 * (v < 0.08))[..., None]
        gl = mix(hexc('#20282a') * np.ones((n, n, 1)), hexc('#66747a'), np.clip(var * 0.8 - v * 0.4 + 0.3, 0, 1))
        blind = ((var2 > 0.7) & (v < 0.6)) * 0.7; gl = mix(gl, hexc('#9a968a'), blind)
        win = win * ~(abs(u - 0.5) < 0.012)
        h = .7 - .7 * hole + .3 * (v < .08) + .15 * ((u < .03) | (u > .97)); wr, wm = .85, 0
    else:  # brick
        hole = box(0.25, 0.75, 0.2, 0.78); win = hole.copy()
        br = ((y * 128).astype(int) % 2) * 0.04 + R.random((128, 64))[(y * 128).astype(int), ((x * 64 + (y * 128).astype(int) % 2 * 0.5).astype(int)) % 64] * 0.15
        wall = hexc('#7a5444') * (0.8 + br + 0.2 * nz)[..., None]
        trim = box(.22, .78, .15, .2) + box(.22, .78, .78, .82)
        wall = np.where(trim[..., None] > 0, hexc('#a09888'), wall)
        gl = mix(hexc('#1a1e20') * np.ones((n, n, 1)), hexc('#4e5a5e'), np.clip(var * 0.7 - v * 0.3 + 0.2, 0, 1))
        blind = ((var2 > 0.55) & (v < 0.3 + var * 0.4)) * 0.8; gl = mix(gl, hexc('#8c8470'), blind)
        win = win * ~(abs(v - 0.49) < 0.015)
        h = .7 - .7 * hole + .3 * trim + br * .3 * (1 - hole); wr, wm = .9, 0
    lit = (var2 < 0.12) * win
    gl = mix(gl, hexc('#c8b888') * (0.6 + 0.5 * (1 - v))[..., None], lit * 0.8)
    c = mix(wall, gl, win); c = grime(c, n, 0.25, seed, 0.25)
    save(name + '_c', c, 76)
    h = np.clip(h + (hole - win) * .25 + (fine - .5) * .04 * (1 - hole), 0, 1).astype(np.float32)
    # each pane leans a degree or two, so reflections break up across the wall
    lean = (R.random((F, B, 2)) - .5)[fy, bx] * .12 * win[..., None]
    hs = blur(h, 1.0)
    pack(name, normals(slope(hs, 6) + lean), np.clip(hs / (.55 if kind == 'glass' else .7), 0, 1), n, 90, .4, 0)
    ao = 1 - .45 * np.clip(blur(h, 4) - h, 0, 1) * 1.5
    rough = wr * (1 - win) + (.1 + .7 * blind) * win + (fine - .5) * .1 * (1 - win)
    save(name + '_o', np.dstack([np.clip(ao, 0, 1), np.clip(rough, 0, 1), wm * (1 - win)]), 80)


def roof(n=512):
    R = rng(3); f = fbm(n, 6, 6, 31); c = hexc('#6a6862') * (0.75 + 0.4 * f)[..., None]
    im = img(c); d = ImageDraw.Draw(im)
    H = Image.new('L', (n, n), 40); dh = ImageDraw.Draw(H); M = Image.new('L', (n, n), 0); dm = ImageDraw.Draw(M)
    for i in range(0, n, 32): dh.line([0, i, n, i], fill=52, width=2)
    for _ in range(26):
        x, y, w, h = R.integers(10, 440), R.integers(10, 440), R.integers(12, 60), R.integers(12, 50); g = int(R.integers(90, 170))
        d.rectangle([x + 6, y + 6, x + w + 8, y + h + 8], fill=(40, 40, 40)); d.rectangle([x, y, x + w, y + h], fill=(g, g, g - 6))
        dh.rectangle([x, y, x + w, y + h], fill=120 + g // 2); dm.rectangle([x, y, x + w, y + h], fill=255)
        if R.random() < 0.5:
            e = [x + 3, y + 3, x + min(w, h) - 3, y + min(w, h) - 3]; d.ellipse(e, fill=(50, 50, 52)); dh.ellipse(e, fill=100)
    save('roof_c', im, 74)
    hh = blur(arr(H), 1.2); m = arr(M)
    save('roof_n', normal_map(hh + f * .1, 5), 80, 256)
    save('roof_o', np.dstack([1 - .5 * np.clip(blur(hh, 6) - hh, 0, 1) * 2, .92 - .4 * m, .6 * m]), 75, 256)


def grate(n=256):
    y, x = np.mgrid[0:n, 0:n]
    bar, cross = (x % 32) < 8, (y % 128) < 10
    a = (bar | cross).astype(np.float32)
    f = fbm(n, 8, 3, 2)
    c = hexc('#4a4c4c') * (0.7 + 0.5 * f)[..., None]
    save('grate_c', np.dstack([c, a]), 80)
    # rounded bar tops and a twist in the cross rods
    hb = np.sin(np.clip((x % 32 + .5) / 8, 0, 1) * np.pi) * bar; hc = np.sin(np.clip((y % 128 + .5) / 10, 0, 1) * np.pi) * cross * (.8 + .2 * np.sin((x + y) * .8))
    save('grate_n', normal_map(np.maximum(hb, hc * .8).astype(np.float32), 3), 80)
    save('grate_o', np.dstack([np.ones_like(f), .45 + .35 * f, 1 - .8 * sstep(.55, .75, f)]), 75, 128)


def fence(n=256):
    y, x = np.mgrid[0:n, 0:n]
    a = ((((x + y) % 64) < 6) | (((x - y) % 64) < 6)).astype(np.float32)
    f = fbm(n, 8, 3, 2)
    c = hexc('#8a8e8c') * (0.7 + 0.4 * f)[..., None]
    save('fence_c', np.dstack([c, a]), 80)
    w = lambda t: np.sin(np.clip((t % 64 + .5) / 6, 0, 1) * np.pi) * ((t % 64) < 6)
    save('fence_n', normal_map(np.maximum(w(x + y), w(x - y)).astype(np.float32), 3), 80)
    save('fence_o', np.dstack([np.ones_like(f), .4 + .3 * f, np.ones_like(f) * .9]), 75, 128)


def weave(n, k=64, seed=0):
    """Plain weave height, k threads per tile."""
    y, x = np.mgrid[0:n, 0:n].astype(np.float32) / n * k
    over = ((x.astype(int) + y.astype(int)) % 2).astype(np.float32)
    return over * np.sin((x % 1) * np.pi) + (1 - over) * np.sin((y % 1) * np.pi) * .8


def awning(n=512):
    y, x = np.mgrid[0:n, 0:n]
    s = ((x // (n // 4)) % 2).astype(np.float32)
    c = (0.45 + 0.5 * s)[..., None] * np.ones(3) * (0.85 + 0.2 * fbm(n, 8, 4, 3))[..., None]
    # stitched seams between stripes, slack canvas and a coarse weave
    e = np.minimum(x % (n // 4), n // 4 - x % (n // 4)) / n
    seam = np.exp(-(e / .006) ** 2); slack = fbm(n, (3, 6), 4, 11); wv = weave(n, 128)
    c = c * (1 - .12 * seam)[..., None] * (.96 + .08 * wv)[..., None]
    save('awning_c', grime(c, n, 0.3, 4), 76)
    save('awning_n', normal_map(slack * 6 + seam * .8 + wv * .12, 1.8), 70)
    save('awning_o', np.dstack([1 - .2 * seam, .78 + .12 * wv + .12 * slack, np.zeros_like(wv)]), 75, 256)


if __name__ == '__main__':
    want = sys.argv[1:]
    names = [k for k in SET if not want or k in want]
    with ThreadPoolExecutor(6) as ex: list(ex.map(lambda k: scan(SET[k][0]), names))
    with ThreadPoolExecutor(4) as ex: list(ex.map(build, names))
    extra = {'tile': tiles, 'fac1': lambda: facade('fac1', 'stone', 1), 'fac2': lambda: facade('fac2', 'glass', 2), 'fac3': lambda: facade('fac3', 'office', 3),
             'fac4': lambda: facade('fac4', 'brick', 4), 'roof': roof, 'grate': grate, 'fence': fence, 'awning': awning}
    for k, f in extra.items():
        if not want or k in want: f()
    manifest()
