"""Shared surfaces for Los Angeles: stucco, concrete, clay tile, bleached asphalt, terrazzo, panelling and the rest.
Poly Haven (CC0) scans, regraded, plus a few surfaces painted here.
Writes assets/tex/<name>*.webp, their tones in js/gfx/meta.js and the table in js/gfx/citysurf.js.
The same table is mirrored into js/ext/early.js so that kit.py learns each tile size and tone in every build.
python own/early/city_tex.py [names...]"""
import os, sys, json, math
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage
from concurrent.futures import ThreadPoolExecutor

HERE = os.path.dirname(os.path.abspath(__file__)); ART = os.path.normpath(os.path.join(HERE, '../..'))
GAME = os.path.normpath(os.path.join(ART, '../../../games/big-lebowski'))
SRC = os.environ.get('BL_SRC', '/tmp/bl/src'); OUT = f'{GAME}/assets'
only = sys.argv[1:]
sys.path.insert(0, ART); sys.argv = ['build_tex', SRC, OUT]
import build_tex as B
import fetch, extkit
from build_tex import load, save, lum, normal_from, noise, z, blur, span, cavity, C

# name: (scan, size, saturation, mean sRGB level or None, tint, roughness, spread, least normal, relief mode)
SCANS = {
    'stucco': ('white_stucco_02', 512, .3, .74, (1.03, 1.0, .96), .9, .04, .07, None),
    'concrete': ('brushed_concrete', 512, .35, .58, (1.03, 1.0, .95), .82, .06, .04, None),
    'sidewalk': ('brushed_concrete', 768, .3, .64, (1.04, 1.0, .94), .85, .05, .04, None),
    'claytile': ('clay_roof_tiles_02', 1024, .62, .38, (1.0, 1.0, 1.04), .72, .08, .1, (12, .6, .6)),
    'shingles': ('grey_roof_01', 512, .5, .36, (1.05, 1.0, .95), .88, .05, .06, (16, .5, .65)),
    'tarmac': ('asphalt_04', 1024, .3, .36, (1.03, 1.0, .97), .86, .06, .06, None),
    'terrazzo': ('terrazzo_tiles', 512, .55, .66, (1.04, 1.0, .94), .26, .05, .012, None),
    'panelling': ('walnut_veneer', 512, .9, .34, (1.05, .98, .9), .5, .06, .02, None),
    'shag': ('curly_teddy_natural', 512, .2, .62, None, .97, .02, .1, None),
    'palmbark': ('palm_bark', 512, .9, .44, (1.06, 1.0, .92), .9, .04, .08, (12, .5, .65)),
    'gumbark': ('eucalyptus_bark', 512, .6, .6, (1.04, 1.0, .95), .7, .08, .04, (12, .3, .7)),
    'chaparral': ('dry_ground_rocks', 768, .7, .46, (1.0, 1.0, 1.0), .93, .03, .08, None),
    'drygrass': ('withered_grass', 768, 1.0, .48, (1.1, 1.0, .8), .93, .03, .07, None),
    'lawn': ('leafy_grass', 768, 1.0, .34, (.86, 1.1, .8), .9, .03, .07, None),
    'terracotta': ('terracotta_floor_tiles', 512, .85, .36, (1.0, 1.05, 1.0), .55, .08, .03, (12, .6, .8)),
    'shutter': ('painted_metal_shutter', 512, .3, .6, None, .5, .08, .08, (12, .4, .65)),
    'warehouse': ('factory_brick', 768, .85, .38, None, .86, .06, .07, (20, .8, .8)),
    'corduroy': ('ribbed_corduroy', 512, 0, .62, None, .92, .03, .07, None),
    'hide': ('fabric_leather_02', 512, .15, .6, None, .45, .08, .04, None),
    'hardwood': ('wood_floor', 512, .95, .42, (1.04, 1.0, .95), .42, .07, .03, None),
    'cement': ('concrete_floor_worn_001', 512, .4, .5, (1.02, 1.0, .97), .55, .1, .03, None),
}

# name: (tile metres, kind, options for js/gfx/surfaces.js)
TABLE = {
    'stucco': (2.2, 'plaster', dict(depth=.004, bump=.8)),
    'concrete': (3, 'stone', dict(depth=.006, seams=[3, 1.5])),
    'sidewalk': (3, 'floor', dict(depth=.012)),
    'claytile': (3.2, 'roof', dict(depth=.08, clip=1)),
    'shingles': (3, 'roof', dict(depth=.025, clip=1)),
    'tarmac': (4, 'tar', dict(depth=.012)),
    'terrazzo': (1.6, 'floor', dict(depth=.001, bump=.5, coat=.5, seams=[1.6, 1.6])),
    'panelling': (2.4, 'polish', dict(depth=.008)),
    'shag': (1.0, 'cloth', dict(depth=.02, sheen=.7)),
    'formica': (.6, 'glaze', dict(depth=.001, bump=.3, coat=.5)),
    'cinder': (1.6, 'stone', dict(depth=.02, clip=1)),
    'palmbark': (1.4, 'bark', dict(depth=.025, clip=1)),
    'gumbark': (1.6, 'bark', dict(depth=.012, clip=1)),
    'chaparral': (3.5, 'ground', dict(depth=.05)),
    'drygrass': (3, 'ground', dict(depth=.04)),
    'lawn': (2.5, 'ground', dict(depth=.03)),
    'terracotta': (2.4, 'floor', dict(depth=.01, clip=1)),
    'shutter': (2.5, 'paint', dict(depth=.03, clip=1)),
    'warehouse': (2.6, 'stone', dict(depth=.022, clip=1)),
    'corduroy': (.5, 'cloth', dict(depth=.004, sheen=.7)),
    'hide': (.9, 'leather', dict(depth=.003)),
    'hardwood': (2.4, 'polish', dict(depth=.003)),
    'cement': (4, 'floor', dict(depth=.004)),
    'tile': (1.2, 'glaze', dict(depth=.004, coat=.6)),
    'lino': (2.4, 'floor', dict(depth=.002, coat=.3)),
    'acoustic': (2.4, 'chalk', dict(depth=.008)),
    'chainlink': (.8, 'metal', dict(depth=0, metal=.6, cut=1)),
    'facade': (0, 'glass', dict(glaze=1)),
    'tower': (24, 'glass', dict(glaze=1, tiled=1)),
    'marking': (2, 'tar', dict(depth=.002, bump=.6)),
}


def scan(a, S):
    d = f'{SRC}/ph/{a}'; col = load(d + '/diff.jpg', S); nor = load(d + '/nor.jpg', S); ao = None
    if os.path.exists(d + '/arm.jpg'):
        arm = load(d + '/arm.jpg', S); col = col * (.35 + .65 * arm[..., :1]); rough = arm[..., 1]; ao = arm[..., 0]
    elif os.path.exists(d + '/rough.jpg'): rough = load(d + '/rough.jpg', S)[..., 0]
    else: rough = np.full((S, S), .8, np.float32)
    h = span(load(d + '/disp.jpg', S)[..., 0]) if os.path.exists(d + '/disp.jpg') else span(blur(lum(col), 1))
    return col, nor, rough, h, ao


def grade(col, sat, level, tint):
    L = lum(col)[..., None]; col = L + (col - L) * sat
    if level: col = col * (level / max(float(lum(col).mean()), 1e-3))
    if tint: col = col * np.array(tint, np.float32)
    return np.clip(col, 0, 1)


def mixn(n1, n2):
    a = n1[..., :2] * 2 - 1 + n2[..., :2] * 2 - 1; a = np.clip(a, -.95, .95)
    return np.dstack([a * .5 + .5, np.ones(a.shape[:2], np.float32)])


def grid(S, nx, ny=None, off=0.):
    """Cell coordinates of an nx by ny grid: id x, id y, fx, fy."""
    ny = ny or nx; y, x = (np.mgrid[0:S, 0:S].astype(np.float32) + .5) / S
    gy = y * ny; iy = np.floor(gy).astype(int); gx = x * nx + off * (iy % 2); ix = np.floor(gx).astype(int) % nx
    return ix, iy, gx % 1, gy % 1


def joint(fx, fy, w):
    e = np.minimum(np.minimum(fx, 1 - fx), np.minimum(fy, 1 - fy)); return np.clip(e / w, 0, 1)


def rnd(ix, iy, n, seed):
    r = np.random.default_rng(seed).random((n, n)).astype(np.float32); return r[iy % n, ix % n]


def cracks(S, n, seed, w=2):
    r = np.random.default_rng(seed); im = Image.new('L', (S * 3, S * 3)); d = ImageDraw.Draw(im)
    for _ in range(n):
        x, y = r.uniform(0, S, 2); a = r.uniform(0, 6.3); pts = [(x, y)]
        for _ in range(int(r.integers(10, 40))):
            a += r.normal(0, .45); x += math.cos(a) * 12; y += math.sin(a) * 12; pts.append((x, y))
        for ox in (0, S, 2 * S):
            for oy in (0, S, 2 * S): d.line([(p[0] + ox, p[1] + oy) for p in pts], fill=255, width=w)
    return np.asarray(im.crop((S, S, 2 * S, 2 * S)), np.float32) / 255


def scanned(name):
    a, S, sat, level, tint, rm, sp, least, rel = SCANS[name]
    col, nor, rough, h, ao = scan(a, S)
    if rel:
        swell, jt, face = rel; h = z(h - blur(h, S / swell))
        if ao is not None and jt: h = h + jt * z(ao - blur(ao, S / swell))
        h = span(blur(h, S / 700), .5, 97); med = float(np.clip(np.median(h), .2, .9)); h = h ** (math.log(face) / math.log(med))
    else:
        if h.std() < .03 or name in ('terrazzo', 'panelling', 'cement', 'stucco'): h = span(.6 * z(h) + z(blur(lum(col), S / 400)) + .5 * z(blur(lum(col), S / 100)))
        h = span(h - .7 * blur(h, S / 8), .5, 98)
    col = grade(col, sat, level, tint); rough = B.calibrate(rough, rm, sp, h); nor = B.strengthen(nor, least, h)
    if name == 'stucco':  # hand-trowelled swirls over the grit
        sw = noise(S, 12, 101, 4); grit = noise(S, 90, 102, 2); trow = span(sw)
        h = span(.5 * z(h) + .5 * z(trow) + .5 * z(grit)); nor = normal_from(blur(h, .8), 1.6)
        mu = col.mean((0, 1)); col = mu + (col - mu) * .45; col = col * (.975 + .05 * trow)[..., None]
    elif name == 'sidewalk':  # broom-finished slabs with tooled joints and the odd crack
        ix, iy, fx, fy = grid(S, 2); j = joint(fx, fy, .008); tone = .94 + .1 * rnd(ix, iy, 2, 5)
        broom = ndimage.gaussian_filter(np.random.default_rng(3).random((S, S)).astype(np.float32), (.6, 30), mode='wrap')
        cr = cracks(S, 1, 8, 2); gum = span(noise(S, 60, 7, 2), 99.3, 99.9)
        col = col * (tone * (.55 + .45 * j) * (1 + .03 * z(broom)) * (1 - .3 * cr) * (1 - .3 * gum))[..., None]
        h = np.clip(.75 * j + .2 * h + .04 * z(broom) - .5 * cr, 0, 1); nor = mixn(nor, normal_from(blur(h, 1.5), 3)); ao = .5 + .5 * j
    elif name == 'tarmac':  # sun-bleached, with tar snakes and patches of newer mix
        c2, n2, r2, h2, _ = scan('worn_asphalt', S); c2 = grade(c2, .3, .3, (1.02, 1, .98))
        patch = np.clip((noise(S, 3, 21, 3) - .55) * 12, 0, 1)[..., None]
        col = col * (1 - patch * .6) + c2 * patch * .6
        cr = blur(cracks(S, 3, 4, 5), 1.2); col = col * (1 - .5 * cr)[..., None]; rough = rough - .35 * cr
        h = np.clip(h * .8 + .25 * cr, 0, 1)
    elif name == 'terrazzo':  # chips of marble in a pale matrix
        r = np.random.default_rng(12); im = Image.new('RGBA', (S, S)); d = ImageDraw.Draw(im)
        pal = [(235, 228, 215), (90, 84, 80), (160, 90, 60), (190, 170, 140), (120, 130, 120), (60, 60, 64), (210, 190, 160)]
        for _ in range(1500):
            x, y = r.uniform(0, S, 2); s = r.uniform(1.5, 4.5) if r.random() < .9 else r.uniform(5, 9); c = pal[r.integers(len(pal))]
            k = r.uniform(.85, 1.1); c = tuple(int(min(255, v * k)) for v in c) + (255,)
            pts = [(math.cos(t) * s * r.uniform(.6, 1.2), math.sin(t) * s * r.uniform(.6, 1.2)) for t in np.linspace(0, 6.28, 6)[:-1] + r.uniform(0, 1)]
            for ox in (-S, 0, S):
                for oy in (-S, 0, S):
                    if -20 < x + ox < S + 20 and -20 < y + oy < S + 20: d.polygon([(x + ox + p, y + oy + q) for p, q in pts], fill=c)
        ch = np.asarray(im.filter(ImageFilter.GaussianBlur(.6)), np.float32) / 255
        base = np.ones((S, S, 3), np.float32) * C('#cfc4b0') * (.94 + .1 * noise(S, 40, 3, 3))[..., None]
        base = base * .75 + col * .25
        col = base * (1 - ch[..., 3:] * .85) + ch[..., :3] * ch[..., 3:] * .85
        h = span(.7 * ch[..., 3] + .3 * h); rough = np.clip(.22 + .08 * noise(S, 6, 4) - .04 * ch[..., 3], .1, 1); nor = normal_from(blur(h, 2), .3)
    elif name == 'panelling':  # seventies grooved sheet panelling
        r = np.random.default_rng(9); edges = np.cumsum([0] + [r.choice([3, 4, 5, 6, 8]) for _ in range(40)]); edges = edges[edges <= 64]; edges[-1] = 64
        x = (np.arange(S) + .5) / S * 64; idx = np.searchsorted(edges, x, 'right') - 1; idx = np.minimum(idx, len(edges) - 2)
        dist = np.minimum(x - edges[idx], edges[idx + 1] - x); g = np.clip(dist / .22, 0, 1).astype(np.float32)
        tone = r.uniform(.82, 1.15, len(edges)).astype(np.float32)[idx]; shift = r.integers(0, S, len(edges))[idx]
        rows = (np.arange(S)[:, None] + shift[None]) % S; cols = np.broadcast_to(np.arange(S), (S, S))
        col = col[rows, cols] * (tone * (.45 + .55 * g))[None, :, None]; G = np.broadcast_to(g, (S, S))
        h = np.clip(.8 * G + .2 * h[rows, cols], 0, 1); nor = mixn(nor[rows, cols], normal_from(blur(h, 1), 3)); ao = .55 + .45 * G
        rough = rough + .2 * (1 - G)
    elif name == 'shag':  # long loose pile
        r = np.random.default_rng(2); im = Image.new('L', (S, S), 60); d = ImageDraw.Draw(im)
        for _ in range(9000):
            x, y = r.uniform(0, S, 2); a = r.uniform(0, 6.3); L = r.uniform(8, 22); v = int(r.uniform(90, 255)); pts = []
            for k in range(5): a += r.normal(0, .5); x += math.cos(a) * L / 5; y += math.sin(a) * L / 5; pts.append((x, y))
            for ox in (-S, 0, S):
                for oy in (-S, 0, S):
                    if -30 < x + ox < S + 30 and -30 < y + oy < S + 30: d.line([(p + ox, q + oy) for p, q in pts], fill=v, width=3)
        f = np.asarray(im, np.float32) / 255; f = blur(f, .8)
        h = span(.7 * z(f) + .4 * z(h) + .3 * z(noise(S, 8, 5))); nor = normal_from(blur(h, 1), 3)
        col = np.repeat((.42 + .35 * h)[..., None], 3, -1); ao = None
    elif name == 'gumbark':  # pale peeling ribbons
        st = ndimage.zoom(np.random.default_rng(4).random((8, 48)), (S / 8, S / 48), order=3, mode='grid-wrap')
        peel = np.clip((st + .3 * noise(S, 6, 2) - .6) * 6, 0, 1)[..., None]
        col = col * (1 - peel * .6) + C('#c8b8a0') * peel * .6 * (.8 + .3 * h)[..., None]
    elif name == 'lawn':
        col = col * (.85 + .3 * noise(S, 4, 3))[..., None]
    B.emit(name, np.clip(col, 0, 1), nor, np.clip(rough, .05, 1), S, h, ao)


def painted(name):
    S = 512; r = np.random.default_rng(len(name) * 13)
    if name == 'formica':  # speckled laminate with a faint boomerang print
        base = np.ones((S, S, 3), np.float32) * .8
        sp = blur(r.random((S, S)).astype(np.float32), .8); fl = (span(sp, 0, 100) > .72).astype(np.float32); fl2 = (span(sp, 0, 100) < .2).astype(np.float32)
        im = Image.new('L', (S, S)); d = ImageDraw.Draw(im)
        for i in range(4):
            for j in range(4):
                cx, cy, a = (i + .5 + .5 * (j % 2)) * S / 4 % S, (j + .5) * S / 4, r.uniform(0, 6.3)
                pts = [(-30, 10), (0, -12), (30, 10), (26, 16), (0, 0), (-26, 16)]
                for ox in (-S, 0, S): d.polygon([(cx + ox + p * math.cos(a) - q * math.sin(a), cy + p * math.sin(a) + q * math.cos(a)) for p, q in pts], fill=255)
        bm = np.asarray(im.filter(ImageFilter.GaussianBlur(1)), np.float32) / 255
        col = base * (1 - .16 * fl - .0 * bm + .08 * fl2)[..., None] * (.97 + .05 * noise(S, 6, 1))[..., None]
        h = noise(S, 30, 2, 2); B.emit(name, col, normal_from(h, .5), .3 + .08 * noise(S, 5, 3), S, h)
    elif name == 'tile':  # glazed square tiles, eight to a side
        ix, iy, fx, fy = grid(S, 8); j = joint(fx, fy, .06); t = .93 + .08 * rnd(ix, iy, 8, 1)
        pil = np.clip(joint(fx, fy, .2), 0, 1) ** .5
        col = (np.ones((S, S, 3), np.float32) * .82 * t[..., None]) * j[..., None] + .5 * (1 - j[..., None])
        h = .1 + .8 * pil + .05 * noise(S, 16, 4); B.emit(name, col, normal_from(blur(h, 1), 2.5), np.clip(.12 + .7 * (1 - j) + .06 * noise(S, 8, 5), 0, 1), S, h, .6 + .4 * j)
    elif name == 'cinder':  # concrete masonry units in running bond, four across and eight high
        c, n, rr, hh, _ = scan('brushed_concrete', S); c = grade(c, .2, .62, (1.02, 1, .97))
        ix, iy, fx, fy = grid(S, 4, 8, .5); e = np.minimum(np.minimum(fx, 1 - fx) * 2, np.minimum(fy, 1 - fy)); j = np.clip(e / .07, 0, 1)
        t = .93 + .12 * rnd(ix, iy, 8, 6); pit = span(blur(r.random((S, S)).astype(np.float32), 1))
        col = c * (t * (.62 + .38 * j) * (.92 + .14 * pit))[..., None]; h = np.clip(.7 * j ** .7 + .2 * hh + .1 * pit, 0, 1)
        B.emit(name, col, mixn(n, normal_from(blur(h, 1), 3)), np.clip(.88 + .08 * pit, 0, 1), S, h, .55 + .45 * j)
    elif name == 'lino':  # vinyl composition tiles with directional mottle
        ix, iy, fx, fy = grid(S, 8); j = joint(fx, fy, .012); o = rnd(ix, iy, 8, 3) > .5
        m = ndimage.gaussian_filter(r.random((S, S)).astype(np.float32), (.8, 4), mode='wrap'); m = span(m)
        m = np.where(o, m, m.T); t = .95 + .08 * rnd(ix, iy, 8, 4)
        col = (np.ones((S, S, 3), np.float32) * C('#cfc8b8')) * ((.88 + .2 * m) * t * (.7 + .3 * j))[..., None]
        h = .6 * j + .2 * m; B.emit(name, col, normal_from(blur(h, 1), 1), np.clip(.3 + .15 * noise(S, 6, 6) + .3 * (1 - j), 0, 1), S, h)
    elif name == 'acoustic':  # suspended ceiling tiles in a T-bar grid
        ix, iy, fx, fy = grid(S, 4); j = joint(fx, fy, .03); bar = (j < .5).astype(np.float32)
        fis = span(noise(S, 50, 8, 3)); fis = np.clip((fis - .62) * 5, 0, 1)
        col = np.ones((S, S, 3), np.float32) * (.78 - .2 * fis)[..., None]; col = col * (1 - bar[..., None]) + .86 * bar[..., None]
        h = np.clip(.5 - .3 * fis + .4 * bar, 0, 1); B.emit(name, col, normal_from(blur(h, 1), 2), .95 - .5 * bar, S, h)
    elif name == 'marking':  # worn road paint over aggregate
        c, n, rr, h, _ = scan('asphalt_04', S); wear = span(z(noise(S, 8, 3, 5)) * .7 + z(h) * .5)
        w = np.clip((wear - .1) * 5, 0, 1)
        col = np.repeat((.55 + .3 * w)[..., None], 3, -1); B.emit(name, col, n, .7 + .2 * (1 - w), S, np.clip(h * .6 + .4 * w, 0, 1))
    elif name == 'chainlink':
        N = 1024; y, x = (np.mgrid[0:N, 0:N].astype(np.float32) + .5) / N * 8
        u, v = x + y, x - y; fu, fv = u % 1 - .5, v % 1 - .5
        over = ((np.floor(u) + np.floor(v)) % 2).astype(np.float32)
        w = .075; a1 = np.clip(1 - np.abs(fu) / w, 0, 1); a2 = np.clip(1 - np.abs(fv) / w, 0, 1)
        h1 = np.sqrt(a1) * (.8 + .2 * over); h2 = np.sqrt(a2) * (1 - .2 * over); h = np.maximum(h1, h2)
        A = (h > 0).astype(np.float32); col = np.repeat((.45 + .3 * h)[..., None], 3, -1) * np.array([.97, 1, 1.03], np.float32)
        im = Image.fromarray((np.dstack([col, A]) * 255).astype(np.uint8), 'RGBA').resize((S, S), Image.LANCZOS)
        im.save(f'{OUT}/tex/{name}.webp', 'WEBP', quality=90, method=5, exact=True)
        B.meta[name] = [.3, .31, .33]
    elif name == 'facade': glazing()
    elif name == 'tower': tower()


def glazing():
    """What is seen through windows from outside. 4x4 cells; the alpha channel says how much light each texel gives at night.
    0-3 curtains, 4-7 blinds, 8-11 shop interiors, 12-15 offices and dark rooms."""
    c = 256; S = c * 4; r = np.random.default_rng(91)
    col = np.zeros((S, S, 3), np.float32); em = np.zeros((S, S), np.float32)
    y, x = (np.mgrid[0:c, 0:c].astype(np.float32) + .5) / c
    warm = [C('#e8c890'), C('#d8b088'), C('#c8c0a8'), C('#e0a878')]
    for i in range(16):
        base = warm[i % 4]; room = (.35 + .5 * np.exp(-((x - r.uniform(.3, .7)) ** 2 + (y - .35) ** 2) * 5))[..., None] * base
        room = room * (.8 + .3 * (1 - y))[..., None]
        # furniture silhouettes
        for _ in range(3):
            x0 = r.uniform(0, .8); w = r.uniform(.1, .35); t = r.uniform(.55, .85); room[(x > x0) & (x < x0 + w) & (y > t)] *= .35
        room[(np.abs(x - .6) < .08) & (np.abs(y - .4) < .1)] *= .6
        e = np.ones((c, c), np.float32)
        if i < 4:
            cc = [C('#b86a48'), C('#d8c8a0'), C('#6a8068'), C('#a08060')][i]; open_ = [.22, .5, .3, .15][i]
            fold = .75 + .25 * np.sin(x * 60 + np.sin(y * 3)); cur = ((x < .5 - open_ / 2) | (x > .5 + open_ / 2)).astype(np.float32)
            room = room * (1 - cur[..., None]) + (cc * fold[..., None] * .8) * cur[..., None]; e = 1 - .55 * cur
            if i == 1: room = room * .5 + .35 * (np.sin(x * 90) * .1 + .9)[..., None] * C('#e8e0d0')
        elif i < 8:
            drop = [.55, 1, .3, .8][i - 4]
            if i == 7: sl = .7 + .3 * (np.sin(x * 80) > 0); m = (x < .75).astype(np.float32)
            else: sl = .65 + .35 * ((y * 28) % 1 > .3); m = (y < drop).astype(np.float32)
            room = room * (1 - m[..., None]) + (C('#d8d0c0') * sl[..., None] * .8) * m[..., None]; e = 1 - .5 * m * (1.3 - sl)
        elif i < 12:
            im = Image.new('RGB', (c, c), [(150, 140, 120), (120, 130, 130), (160, 120, 90), (110, 110, 120)][i - 8]); d = ImageDraw.Draw(im)
            d.rectangle([0, 0, c, 40], fill=(200, 200, 190))
            for k in range(4): d.rectangle([10 + k * 64, 12, 54 + k * 64, 20], fill=(255, 255, 250))
            if i == 9:  # laundromat
                for k in range(4): d.rectangle([8 + k * 62, 120, 60 + k * 62, 230], fill=(220, 220, 215)); d.ellipse([18 + k * 62, 140, 50 + k * 62, 172], fill=(50, 60, 70))
            elif i == 10:  # cafe
                d.rectangle([0, 160, c, c], fill=(110, 50, 40)); d.rectangle([0, 150, c, 162], fill=(220, 210, 190))
                for k in range(5): d.rectangle([20 + k * 46, 70, 56 + k * 46, 110], fill=(40, 40, 40)); d.line([(24 + k * 46, 84), (50 + k * 46, 84)], fill=(230, 220, 200), width=3)
                for k in range(4): d.ellipse([20 + k * 64, 200, 50 + k * 64, 214], fill=(200, 40, 40)); d.rectangle([33 + k * 64, 214, 37 + k * 64, c], fill=(150, 150, 150))
            else:
                for row in range(5):
                    yy = 60 + row * 36; xx = 6
                    while xx < c - 10:
                        w = int(r.integers(8, 20)); hh = int(r.integers(14, 28)); cc = tuple(int(v) for v in r.integers(60, 240, 3))
                        if i == 11: w, hh = 7, 26
                        d.rectangle([xx, yy + 30 - hh, xx + w - 2, yy + 30], fill=cc); xx += w
                    d.rectangle([0, yy + 30, c, yy + 34], fill=(60, 55, 50))
            room = np.asarray(im.filter(ImageFilter.GaussianBlur(1.2)), np.float32) / 255 * .85
        else:
            if i < 14:
                room = np.ones((c, c, 3), np.float32) * C('#b8c0c0') * (.5 + .5 * (1 - y))[..., None]
                room[((y * 6) % 1 < .12) & (y < .4) & ((x * 3) % 1 < .7)] = 1.0
                room[(y > .7)] *= .4; e = e * (1.0 if i == 12 else .15)
            else: room = room * .5; e = e * (.5 if i == 14 else .1)
        room = ndimage.gaussian_filter(room, (1, 1, 0))
        sl_ = np.s_[(i // 4) * c:(i // 4 + 1) * c, (i % 4) * c:(i % 4 + 1) * c]; col[sl_] = room; em[sl_] = e
    glow(col, em, 'facade')


def glow(col, em, name):
    save(col, f'{OUT}/tex/{name}.webp', 82); save(np.dstack([em, em, em]), f'{OUT}/tex/{name}_e.webp', 80)
    B.meta[name] = [round(float(v), 3) for v in (col.reshape(-1, 3).mean(0) ** 2.2)]


def tower():
    """Curtain wall of an office tower: 12 bays by 6 floors, some lit."""
    S = 512; ix, iy, fx, fy = grid(S, 12, 6); r = np.random.default_rng(5)
    floor_on = r.random(6)[:, None]; on = ((r.random((6, 12)) < .12 + .4 * (floor_on > .6)) * r.uniform(.5, 1, (6, 12))).astype(np.float32)
    win = ((fy > .22) & (fx > .08)).astype(np.float32)
    tone = r.uniform(.8, 1.2, (6, 12)).astype(np.float32)[iy, ix]
    col = np.where(win[..., None] > 0, C('#8a98a4') * tone[..., None] * (.8 + .3 * (1 - fy))[..., None], C('#4a4c50'))
    glow(col, on[iy, ix] * win * (.6 + .4 * (1 - fy)), 'tower')


def register():
    mp = f'{GAME}/js/gfx/meta.js'; old = json.loads(open(mp).read().split('=', 1)[1].rstrip().rstrip(';'))
    old['tex'].update(B.meta); old['pbr'] = {**old.get('pbr', {}), **B.pbr}
    open(mp, 'w').write('// Generated by tests/big-lebowski/art/build_tex.py\nexport const META = ' + json.dumps(old, separators=(',', ':')) + ';\n')
    tab = {k: dict(tex=k, tile=t, kind=kd, **{'depth': 0, 'bump': 1, 'metal': 0, **o}) for k, (t, kd, o) in TABLE.items()}
    body = ',\n'.join(f'  {k}: {json.dumps(v)}' for k, v in tab.items())
    open(f'{GAME}/js/gfx/citysurf.js', 'w').write('// Generated by tests/big-lebowski/art/own/early/city_tex.py: shared surfaces for Los Angeles.\nexport const CITY = {\n' + body + ',\n};\n')
    e = extkit.load('early')
    for k, v in tab.items(): e['surf'][k] = dict(v, avg=old['tex'][k], **({'unlit': 1} if v.get('glaze') or v.get('cut') else {}))
    extkit.save('early', e)


if __name__ == '__main__':
    with ThreadPoolExecutor(8) as ex: list(ex.map(fetch.tex, sorted({v[0] for v in SCANS.values()} | {'worn_asphalt', 'asphalt_04'})))
    for k in TABLE:
        if only and k not in only: continue
        (scanned if k in SCANS else painted)(k); print(k, B.meta.get(k), flush=True)
    register()
