# Fetches CC0 scanned materials and skies from Poly Haven and packs them for the game.
#   python3 tests/feed/art/textures.py <cache dir>
# Materials: <name>.webp colour (occlusion folded in), <name>_n.webp = normal x, normal y, roughness,
# <name>_h.webp = height for parallax occlusion mapping (js/gfx/relief.js lists which have one).
# Skies: <name>.webp holds sqrt(radiance / range) of the upper hemisphere; js/gfx/baked.js keeps sun and horizon data.
import sys, os, json, urllib.request, math
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.join(HERE, '../../../games/feed')
CACHE = sys.argv[1] if len(sys.argv) > 1 else '/tmp/feed/src'

TEX = {
    # ground
    'moon': ('moon_02', 1024), 'moondust': ('moon_meteor_02', 1024), 'moonfar': ('moon_macro_01', 1024), 'moonrock': ('moon_meteor_01', 512),
    'grass': ('acg:Grass004', 1024), 'lawn': ('leafy_grass', 512), 'stubble': ('withered_grass', 512), 'forest': ('forest_ground_04', 512),
    'needles': ('forest_leaves_02', 1024), 'mud': ('brown_mud_rocks_01', 512), 'sand': ('coast_sand_01', 1024), 'wet': ('damp_beach_sand', 512),
    'gravel': ('gravel_floor_02', 512), 'asphalt': ('asphalt_02', 512), 'scree': ('rocks_ground_02', 512), 'rock': ('rock_face_04', 1024),
    'cragface': ('aerial_rocks_02', 1024), 'meadow': ('aerial_grass_rock', 1024), 'snow': ('snow_02', 512), 'drift': ('acg:Snow010A', 512),
    'firn': ('snow_field_aerial', 512), 'paving': ('brick_pavement_02', 512), 'pavers': ('concrete_tiles_02', 512),
    # floors and walls
    'terrazzo': ('terrazzo_tiles', 1024), 'marble': ('marble_01', 512), 'slab': ('large_floor_tiles_02', 1024), 'tile': ('interior_tiles', 512),
    'white': ('long_white_tiles', 512), 'lino': ('gen:lino', 512), 'rubber': ('gen:quilt', 512), 'granite': ('granite_tile', 512),
    'laminate': ('laminate_floor_02', 1024), 'boards': ('wood_floor', 512), 'oldboards': ('old_wood_floor', 512), 'deck': ('wood_floor_worn', 512),
    'carpet': ('acg:Carpet012', 512), 'ceiling': ('ceiling_interior', 512), 'plaster': ('painted_plaster_wall', 512), 'stucco': ('white_stucco', 512),
    'concrete': ('concrete_wall_008', 512), 'ribbed': ('ribbed_concrete_wall', 512), 'floor': ('concrete_floor_worn_001', 512),
    'facade': ('rectangular_facade_tiles', 512), 'brick': ('brick_wall_001', 512), 'siding': ('gen:siding', 512), 'oldsiding': ('weathered_plank_siding', 512),
    'roof': ('grey_roof_tiles', 512), 'stone': ('rustic_stone_wall', 512), 'wallpaper': ('gen:paper', 512), 'hullp': ('gen:panels', 1024), 'meat': ('gen:meat', 1024), 'books': ('gen:books', 512), 'goods': ('gen:goods', 512),
    'scanA': ('mod:moon_rock_01', 512), 'scanB': ('mod:rock_moss_set_01', 512), 'scanC': ('mod:namaqualand_boulder_04', 512),
    # wood, cloth, metal
    'wood': ('fine_grained_wood', 512), 'panel': ('wooden_panels', 512), 'timber': ('rough_wood', 512), 'raw': ('raw_plank_wall', 512),
    'bark': ('pine_bark', 512), 'wool': ('poly_wool_herringbone', 512), 'fleece': ('knitted_fleece', 512), 'leather': ('leather_white', 512),
    'velvet': ('velour_velvet', 512), 'brocade': ('quatrefoil_jacquard_fabric', 512), 'metal': ('metal_plate', 512),
    'iron': ('corrugated_iron', 512), 'rust': ('rusty_metal_02', 512), 'shutter': ('painted_metal_shutter', 512),
}
# mean linear albedo each surface is brought to, so that tints behave predictably
LEVEL = {'wool': .5, 'fleece': .45, 'brocade': .35, 'carpet': .35, 'leather': .5, 'velvet': .4, 'metal': .3, 'plaster': .55, 'stucco': .6, 'ceiling': .5,
         'concrete': .35, 'ribbed': .3, 'floor': .25, 'facade': .3, 'oldsiding': .35, 'roof': .25, 'shutter': .35, 'slab': .3, 'granite': .15, 'terrazzo': .4,
         'marble': .55, 'tile': .5, 'white': .6, 'paving': .3, 'pavers': .3, 'wood': .25, 'panel': .15, 'oldboards': .15, 'asphalt': .12, 'scanA': .3, 'scanB': .25, 'scanC': .25,
         'moon': .25, 'moondust': .25, 'moonfar': .25, 'moonrock': .25, 'iron': .4, 'timber': .2, 'deck': .2, 'grass': .16, 'lawn': .14, 'meadow': .14, 'rock': .15}
SAT = {'moon': .1, 'moondust': .1, 'moonfar': .1, 'moonrock': .15, 'scanA': .1, 'scanC': .5, 'rock': .5, 'scree': .5, 'wool': .1, 'fleece': .1, 'brocade': .1, 'leather': .15,
       'carpet': .1, 'velvet': .05, 'plaster': .1, 'stucco': .1, 'ceiling': .1, 'concrete': .3, 'ribbed': .3, 'firn': .3, 'cragface': .4,
       'panel': .7, 'metal': .2, 'shutter': .2, 'facade': .3, 'slab': .4, 'oldsiding': .3, 'roof': .3, 'tile': .3, 'terrazzo': .3, 'marble': .5, 'white': .3, 'paving': .5, 'floor': .3}
# name: (source, exposure target for mean sky luminance)
SKY = {
    'day': ('kloofendal_48d_partly_cloudy_puresky', 0.55), 'clear': ('pizzo_pernice_puresky', 0.5),
    'overcast': ('kloofendal_overcast_puresky', 0.5), 'storm': ('snow_field_puresky', 0.38), 'golden': ('kloppenheim_06_puresky', 0.42),
    'sunset': ('belfast_sunset_puresky', 0.36), 'dusk': ('qwantani_dusk_1_puresky', 0.2), 'night': ('kloppenheim_02_puresky', 0.05),
    'broken': ('kloppenheim_03_puresky', 0.5),
}
ROOM = {'hall': 'rostock_laage_airport', 'hearth': 'hotel_room', 'works': 'surgery', 'neon': 'neon_photostudio', 'shop': 'cinema_lobby', 'studio': 'studio_small_09'}


def get(url, path=None):
    if path and os.path.exists(path) and os.path.getsize(path):
        return path
    req = urllib.request.Request(url, headers={'User-Agent': 'feed-build/1.0'})
    for i in range(4):
        try:
            data = urllib.request.urlopen(req, timeout=120).read(); break
        except Exception:
            if i == 3: raise
    if not path: return json.loads(data)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    open(path, 'wb').write(data)
    return path


def files(a): return get(f'https://api.polyhaven.com/files/{a}')


def acg(src):
    import zipfile, io
    d = f'{CACHE}/tex/{src}'
    if not os.path.isdir(d):
        z = get(f'https://ambientcg.com/get?file={src}_1K-JPG.zip', d + '.zip'); zipfile.ZipFile(z).extractall(d)
    keys = {'Diffuse': 'Color', 'nor_gl': 'NormalGL', 'Rough': 'Roughness', 'AO': 'AmbientOcclusion'}
    def m(k):
        p = f'{d}/{src}_1K-JPG_{keys.get(k, k)}.jpg'
        return Image.open(p).convert('RGB') if os.path.exists(p) else None
    return m


def gen(kind):
    """Surfaces no scan library has: cultured beef, hull panels, quilting, stocked shelves."""
    if kind in _gen: return _gen[kind]
    from scipy import ndimage
    N = 1024; r = np.random.default_rng(sum(map(ord, kind)))
    def nz(sc, seed=0):
        a = ndimage.gaussian_filter(np.random.default_rng(seed + 11).standard_normal((N, N)), sc, mode='wrap'); return a / a.std()
    yy, xx = np.mgrid[0:N, 0:N] / N
    def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
    ao = np.ones((N, N)); bump = 6.
    if kind == 'meat':
        w1, w2 = nz(40, 1), nz(40, 2)
        def warped(sc, seed, k=60):
            return ndimage.map_coordinates(nz(sc, seed), [yy * N + w1 * k, xx * N + w2 * k], order=1, mode='wrap')
        vein = np.exp(-(warped(22, 3) * 5) ** 2) * .9 + np.exp(-(warped(9, 4) * 6) ** 2) * .5 + np.exp(-(warped(4, 5) * 7) ** 2) * .25
        lobe = warped(60, 6, 80); fat = ss(1.9, 2.6, lobe + nz(10, 12) * .4) * .6
        fib = ndimage.map_coordinates(nz((1.2, 9), 7), [yy * N + w1 * 30, xx * N + w2 * 30], order=1, mode='wrap')
        base = np.array([.52, .09, .1]) * (1 + .18 * nz(50, 8)[..., None] + .08 * fib[..., None])
        base = base * (1 - .35 * ss(.2, 1.6, -lobe)[..., None])
        f = np.clip(vein * .5 + fat, 0, 1)[..., None]
        C = base * (1 - f) + np.array([.93, .78, .72]) * f
        H = .5 * nz(30, 9) + .25 * fib + f[..., 0] * .8; R = .28 + .1 * nz(8, 10) + f[..., 0] * .15; bump = 5
    elif kind == 'panels':
        C = np.full((N, N, 3), .78); H = np.ones((N, N)); R = np.full((N, N), .38)
        def split(x, y, w, h, d):
            if d and (w > 200 or h > 200) and r.random() < .9:
                if w >= h: c = int(w * r.uniform(.3, .7)); split(x, y, c, h, d - 1); split(x + c, y, w - c, h, d - 1)
                else: c = int(h * r.uniform(.3, .7)); split(x, y, w, c, d - 1); split(x, y + c, w, h - c, d - 1)
                return
            sl = (slice(y, y + h), slice(x, x + w)); C[sl] = .78 * r.uniform(.93, 1.04); R[sl] = r.uniform(.3, .5)
            H[y:y + 3, x:x + w] = 0; H[y:y + h, x:x + 3] = 0
            if r.random() < .25 and w > 120 and h > 120:
                for i in range(6): H[y + 30 + i * 12:y + 36 + i * 12, x + 30:x + w - 30] = .3
        split(0, 0, N, N, 5)
        H = ndimage.gaussian_filter(H, 1.5, mode='wrap'); C = C * (.55 + .45 * H[..., None]) * (1 + .03 * nz(60)[..., None]); ao = .6 + .4 * H; bump = 3
    elif kind == 'quilt':
        q = np.minimum(np.abs(np.sin((xx + yy) * math.pi * 6)), np.abs(np.sin((xx - yy) * math.pi * 6)))
        H = q ** .5; C = np.full((N, N, 3), .8) * (.6 + .4 * H[..., None]) * (1 + .04 * nz(1)[..., None]); R = .45 + .1 * (1 - H); bump = 25
    elif kind == 'lino':
        t = ((xx * 4).astype(int) + (yy * 4).astype(int)) % 2; e = np.minimum(abs((xx * 4) % 1 - .5), 1)
        edge = np.maximum(abs((xx * 4) % 1 - .5), abs((yy * 4) % 1 - .5)); H = 1 - ss(.49, .5, edge)
        C = np.full((N, N, 3), .75) * (1 - .05 * t[..., None]) * (1 + .03 * nz(3)[..., None] + .04 * nz(50, 2)[..., None]); R = .3 + .1 * nz(20, 3); bump = 2
    elif kind == 'siding':
        u = (yy * 10) % 1; H = 1 - u; C = np.full((N, N, 3), .85) * (.75 + .25 * ss(0, .25, u))[..., None] * (1 + .03 * nz((1, 30))[..., None]); R = np.full((N, N), .55); bump = 20
    elif kind == 'paper':
        st = ss(.4, .6, np.sin(xx * math.pi * 16) * .5 + .5); dm = np.exp(-(((xx * 8) % 1 - .5) ** 2 + ((yy * 8) % 1 - .5) ** 2) * 60)
        C = np.array([.72, .66, .55]) * (1 - .1 * st[..., None] - .15 * dm[..., None]) * (1 + .06 * nz(60)[..., None]); H = nz(2) * .05; R = np.full((N, N), .8)
    else:  # rows of book spines or packaged goods
        C = np.zeros((N, N, 3)) + .06; H = np.zeros((N, N)); R = np.full((N, N), .6 if kind == 'books' else .35)
        pal = np.array([[.45, .12, .1], [.15, .25, .4], [.2, .32, .2], [.55, .45, .3], [.3, .2, .12], [.7, .65, .55], [.2, .2, .22]]) if kind == 'books' else \
            np.array([[.95, .2, .4], [.1, .7, .9], [1, .75, .1], [.5, .9, .2], [.6, .3, .95], [1, .45, .1], [.95, .95, .95]])
        rows = 4; rh = N // rows
        for j in range(rows):
            x = 0
            while x < N - 10:
                w = int(r.integers(22, 60) if kind == 'books' else r.integers(70, 150)); w = min(w, N - x)
                h = int(rh * r.uniform(.68, .95) if kind == 'books' else rh * r.uniform(.5, .9)); y1 = (j + 1) * rh - 8; y0 = y1 - h
                c = pal[r.integers(len(pal))] * r.uniform(.7, 1.15); prof = np.sin(np.linspace(.2, 2.94, w)) ** .5
                blk = c[None, None] * (.6 + .4 * prof)[None, :, None] * np.ones((h, 1, 1))
                if kind == 'books':
                    for b in (.12, .8): blk[int(h * b):int(h * b) + 5] = [.75, .62, .35]
                    blk[int(h * .3):int(h * .5), w // 3:w * 2 // 3] *= 1.6
                else:
                    blk[int(h * .25):int(h * .6), int(w * .15):int(w * .85)] = [.97, .97, .95]; blk[int(h * .35):int(h * .48), int(w * .25):int(w * .75)] = c * .6
                C[y0:y1, x:x + w] = blk; H[y0:y1, x:x + w] = prof[None] * r.uniform(.7, 1); x += w + (0 if kind == 'books' else 6)
            C[(j + 1) * rh - 8:(j + 1) * rh] = .3 if kind == 'books' else .8
        H = ndimage.gaussian_filter(H, 1.2); bump = 4
    gy, gx = np.gradient(H); n = np.stack([-gx * bump, gy * bump, np.ones_like(H)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    im = lambda a: Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8))
    D = H
    if kind == 'meat':  # swollen lobes of muscle between creases
        D = np.sqrt(np.clip(np.abs(warped(45, 21, 50)) * .9, 0, 1)) * .7 + .3 * ss(-1.5, 1.5, lobe) + .04 * fib
    elif kind == 'panels': D = ndimage.gaussian_filter(H, 2.5, mode='wrap')
    elif kind in ('books', 'goods'):
        D = H.copy()
        for j in range(4): D[(j + 1) * (N // 4) - 8:(j + 1) * (N // 4)] = 1
    D = (D - D.min()) / (D.max() - D.min() + 1e-6)
    _gen[kind] = {'Diffuse': im(C), 'nor_gl': im(n * .5 + .5), 'arm': im(np.stack([ao, R, R], -1)), 'Displacement': im(np.repeat(D[..., None], 3, -1))}
    return _gen[kind]
_gen = {}


def tex(item):
    name, (src, size) = item
    f = {} if ':' in src else files(src)
    def m(k):
        if src.startswith('acg:'): return acg(src[4:])(k)
        if src.startswith('gen:'): return gen(src[4:]).get(k)
        if src.startswith('mod:'):
            a = src[4:]; key = {'Diffuse': 'diff', 'nor_gl': 'nor_gl', 'arm': 'arm'}[k]
            return Image.open(get(f'https://dl.polyhaven.org/file/ph-assets/Models/jpg/1k/{a}/{a}_{key}_1k.jpg', f'{CACHE}/mod/{a}/textures/{a}_{key}_1k.jpg')).convert('RGB')
        if k not in f: return None
        return Image.open(get(f[k]['1k']['jpg']['url'], f'{CACHE}/tex/{src}_{k}.jpg')).convert('RGB')
    d, n, arm = m('Diffuse'), m('nor_gl'), m('arm')
    if arm is None:
        r = m('Rough') or Image.new('RGB', d.size, (200, 200, 200)); ao = m('AO') or Image.new('RGB', d.size, (255, 255, 255))
        arm = Image.merge('RGB', (ao.split()[0], r.split()[0], r.split()[0]))
    D = np.asarray(d.resize((size, size), Image.LANCZOS), np.float32) / 255
    A = np.asarray(arm.resize((size, size), Image.LANCZOS), np.float32) / 255
    D = D * (0.45 + 0.55 * A[..., :1])
    g = D.mean(-1, keepdims=True); D = g + (D - g) * SAT.get(name, 1.0)
    if name in LEVEL:
        lin = D.clip(0, 1) ** 2.2; D = (lin * (LEVEL[name] / (lin.mean() + 1e-4))).clip(0, 1) ** (1 / 2.2)
    out = f'{GAME}/assets/tex/{name}'
    Image.fromarray((D.clip(0, 1) * 255).astype(np.uint8)).save(out + '.webp', quality=78, method=6)
    ns = 512 if size >= 1024 else 256 if name in ('wood', 'plaster', 'leather', 'wool', 'fleece', 'brocade', 'carpet', 'concrete', 'velvet', 'stucco', 'marble', 'ceiling', 'books', 'goods', 'wallpaper') else 384
    N = np.asarray(n.resize((ns, ns), Image.LANCZOS), np.float32)
    R = np.asarray(arm.resize((ns, ns), Image.LANCZOS), np.float32)
    P = np.stack([N[..., 0], N[..., 1], R[..., 1]], -1).astype(np.uint8)
    Image.fromarray(P).save(out + '_n.webp', quality=78, method=6)
    mean = [round(float(v), 3) for v in D.reshape(-1, 3).mean(0) ** 2.2]
    return name, mean


# Relief depth as a share of one texture repeat, for every surface worth marching through.
RELIEF = {
    'brick': .026, 'stone': .045, 'paving': .02, 'pavers': .01, 'roof': .03, 'siding': .016, 'oldsiding': .02, 'ribbed': .02, 'facade': .012,
    'bark': .04, 'timber': .012, 'raw': .016, 'deck': .01, 'oldboards': .01, 'boards': .005, 'panel': .012, 'laminate': .004,
    'iron': .025, 'shutter': .02, 'metal': .012, 'hullp': .006, 'rubber': .02, 'meat': .035, 'books': .05, 'goods': .05,
    'concrete': .006, 'stucco': .006, 'tile': .006, 'white': .006, 'slab': .005, 'floor': .006, 'granite': .004, 'rock': .04, 'moonrock': .04,
    'gravel': .035, 'scree': .035, 'mud': .025, 'forest': .02, 'needles': .02, 'sand': .012, 'wet': .01, 'snow': .015, 'asphalt': .006,
    'grass': .015, 'lawn': .015, 'stubble': .015, 'moon': .025, 'moondust': .02, 'fleece': .012, 'leather': .006, 'wool': .006,
}


def height(name):
    from scipy import ndimage
    src, size = TEX[name]
    if src.startswith('acg:'): im = acg(src[4:])('Displacement')
    elif src.startswith('gen:'): im = gen(src[4:])['Displacement']
    else:
        f = files(src).get('Displacement')
        im = Image.open(get(f['1k']['jpg']['url'], f'{CACHE}/tex/{src}_Displacement.jpg')) if f else None
    if im is None: return None
    n = 512 if size >= 1024 or RELIEF[name] >= .02 else 256
    a = np.asarray(im.convert('L').resize((n, n), Image.LANCZOS), np.float32) / 255
    if not src.startswith('gen:'):
        a = a - ndimage.gaussian_filter(a, n / 6, mode='wrap') * .6  # broad swells only waste depth
    lo, hi = np.percentile(a, [1, 99.5]); a = np.clip((a - lo) / (hi - lo + 1e-6), 0, 1)
    a = ndimage.gaussian_filter(a, .7, mode='wrap')
    Image.fromarray((a * 255).astype(np.uint8)).save(f'{GAME}/assets/tex/{name}_h.webp', quality=82, method=6)
    return name


def heights():
    with ThreadPoolExecutor(8) as ex: done = [n for n in ex.map(height, RELIEF) if n]
    with open(f'{GAME}/js/gfx/relief.js', 'w') as o:
        o.write('// Generated by tests/feed/art/textures.py: relief depth of each surface as a share of one repeat.\n')
        o.write('export const DEPTH = ' + json.dumps({n: RELIEF[n] for n in done}) + ';\n')
    print(len(done), 'height maps; missing', sorted(set(RELIEF) - set(done)))


def read_hdr(path):
    b = open(path, 'rb').read()
    i = b.index(b'\n\n') + 2; j = b.index(b'\n', i)
    _, h, _, w = b[i:j].split(); h, w = int(h), int(w)
    buf = memoryview(b); p = j + 1
    img = np.zeros((h, 4, w), np.uint8)
    for y in range(h):
        p += 4
        for c in range(4):
            x = 0; row = bytearray()
            while x < w:
                n = buf[p]; p += 1
                if n > 128: n -= 128; row += bytes([buf[p]]) * n; p += 1
                else: row += buf[p:p + n]; p += n
                x += n
            img[y, c] = np.frombuffer(row, np.uint8)
    e = img[:, 3].astype(np.float32)
    s = np.where(e > 0, np.ldexp(1.0, (e - 136).astype(np.int32)), 0)
    return np.stack([img[:, c] * s for c in range(3)], -1).astype(np.float32)


def lum(a): return a[..., 0] * .2126 + a[..., 1] * .7152 + a[..., 2] * .0722


def encode(a, rng, path, q=80):
    e = np.sqrt(np.clip(a / rng, 0, 1))
    e = e * 255 + np.random.default_rng(1).uniform(-.5, .5, e.shape)
    Image.fromarray(e.clip(0, 255).astype(np.uint8)).save(path, quality=q, method=6)


def sky(item):
    name, (src, target) = item
    f = files(src)
    a = read_hdr(get(f['hdri']['2k']['hdr']['url'], f'{CACHE}/sky/{src}.hdr'))
    H, W, _ = a.shape
    up = a[:H // 2]
    L = lum(up)
    # brightest region
    small = L.reshape(H // 16, 8, W // 8, 8).mean((1, 3))
    y, x = np.unravel_index(np.argmax(small), small.shape)
    th = (y + .5) / (H // 8) * math.pi; ph = (x + .5) / (W // 8) * 2 * math.pi
    med = np.median(L)
    k = target / np.minimum(L, med * 20).mean()
    up = up * k
    rng = target * 10
    L2 = lum(up)
    yy, xx = np.mgrid[0:H // 2, 0:W]
    dx = np.minimum(abs(xx - x * 8), W - abs(xx - x * 8)); near = (dx ** 2 + (yy - y * 8) ** 2) < (W * .03) ** 2
    sun = up[near & (L2 > np.percentile(L2[near], 70))].mean(0)
    strength = float(lum(sun) / target)
    sun = [round(float(v), 3) for v in sun / sun.max()]
    cap = np.minimum(1, rng / np.maximum(L2, 1e-6))[..., None]
    up = up * cap
    # roll so the sun sits at u = 0.5
    up = np.roll(up, W // 2 - x * 8, axis=1)
    hor = up[int(H * .47):].reshape(-1, 3).mean(0); zen = up[:H // 8].reshape(-1, 3).mean(0)
    encode(up, rng, f'{GAME}/assets/sky/{name}.webp', 90)
    return name, {'range': rng, 'el': round(math.pi / 2 - th, 3), 'sun': sun, 'pow': round(strength, 1),
                  'hor': [round(float(v), 3) for v in hor], 'zen': [round(float(v), 3) for v in zen]}


def room(item):
    name, src = item
    f = files(src)
    a = read_hdr(get(f['hdri']['1k']['hdr']['url'], f'{CACHE}/sky/{src}.hdr'))
    a = a.reshape(128, 4, 256, 4, 3).mean((1, 3))
    L = lum(a); a = a * (0.3 / np.minimum(L, np.median(L) * 20).mean())
    encode(a, 6.0, f'{GAME}/assets/sky/{name}.webp', 75)
    return name, {'range': 6.0, 'room': 1}


def weave():
    """Detail for garments: r wool, g leather, b fur."""
    from scipy import ndimage
    def ch(src, crop):
        a = np.asarray(Image.open(f'{CACHE}/tex/{src}_Diffuse.jpg').convert('L'), np.float32) / 255
        a = a[:crop, :crop]; a = a - ndimage.gaussian_filter(a, 24, mode='wrap')
        return np.asarray(Image.fromarray(((a / (a.std() * 5) + .5).clip(0, 1) * 255).astype(np.uint8)).resize((256, 256), Image.LANCZOS))
    r = np.random.default_rng(4).standard_normal((256, 256))
    fur = ndimage.gaussian_filter(r, (7, .9), mode='wrap') + .04 * ndimage.gaussian_filter(r, 3, mode='wrap')
    fur = ((fur / (fur.std() * 4.5) + .5).clip(0, 1) * 255).astype(np.uint8)
    Image.fromarray(np.stack([ch('poly_wool_herringbone', 384), ch('leather_white', 512), fur], -1)).save(f'{GAME}/assets/tex/weave.webp', quality=85)


def grime():
    """Wear shared by every surface: r smudges and fingerprints, g scratches, b chipping and grime."""
    from scipy import ndimage
    from PIL import ImageDraw
    N = 512; r = np.random.default_rng(21)
    def nz(sc):
        a = ndimage.gaussian_filter(r.standard_normal((N, N)), sc, mode='wrap'); return a / a.std()
    yy, xx = np.mgrid[0:N, 0:N]
    smudge = .5 + .18 * nz(30) + .1 * nz(8)
    for _ in range(26):  # wiped arcs and prints
        cx, cy, rad = r.uniform(0, N), r.uniform(0, N), r.uniform(12, 60)
        dx, dy = (xx - cx + N / 2) % N - N / 2, (yy - cy + N / 2) % N - N / 2; d = np.hypot(dx, dy * 1.3)
        smudge += np.exp(-(d / rad) ** 2) * (.25 + .1 * np.sin(d * 1.6)) * r.uniform(.4, 1)
    im = Image.new('L', (N * 3, N * 3)); dr = ImageDraw.Draw(im)
    for _ in range(140):
        x, y = r.uniform(N, 2 * N, 2); a = r.normal(.6, .5) if r.random() < .7 else r.uniform(0, 6.3); L = r.uniform(15, 120); bend = r.normal(0, .15)
        pts = [(x + math.cos(a + bend * t) * L * t, y + math.sin(a + bend * t) * L * t) for t in np.linspace(0, 1, 8)]
        dr.line(pts, fill=int(r.uniform(90, 255)), width=1 if r.random() < .8 else 2)
    s = np.asarray(im, np.float32).reshape(3, N, 3, N).max((0, 2)) / 255
    s = np.maximum(s, ndimage.gaussian_filter(s, .6, mode='wrap'))
    chip = .5 + .16 * nz(10) + .12 * nz(3) + .08 * nz(1)
    out = np.stack([smudge, s, chip], -1).clip(0, 1)
    Image.fromarray((out * 255).astype(np.uint8)).save(f'{GAME}/assets/tex/grime.webp', quality=85, method=6)


if __name__ == '__main__':
    os.makedirs(f'{GAME}/assets/tex', exist_ok=True); os.makedirs(f'{GAME}/assets/sky', exist_ok=True)
    if sys.argv[2:] == ['--heights']: heights(); grime(); sys.exit()
    if len(sys.argv) > 2:  # refresh only the named materials
        src = open(f'{GAME}/js/gfx/baked.js').read().split('\n')
        means = json.loads(src[2][len('export const ALBEDO = '):-1])
        with ThreadPoolExecutor(6) as ex: means.update(ex.map(tex, [(n, TEX[n]) for n in sys.argv[2:]]))
        src[2] = 'export const ALBEDO = ' + json.dumps(means) + ';'
        open(f'{GAME}/js/gfx/baked.js', 'w').write('\n'.join(src)); sys.exit()
    with ThreadPoolExecutor(8) as ex:
        means = dict(ex.map(tex, TEX.items()))
    weave(); heights(); grime()
    with ThreadPoolExecutor(4) as ex:
        skies = dict(ex.map(sky, SKY.items())); skies.update(ex.map(room, ROOM.items()))
    with open(f'{GAME}/js/gfx/baked.js', 'w') as o:
        o.write('// Generated by tests/feed/art/textures.py\n')
        o.write('export const SKIES = ' + json.dumps(skies) + ';\n')
        o.write('export const ALBEDO = ' + json.dumps(means) + ';\n')
    print(json.dumps(skies))
