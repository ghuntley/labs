"""Surface textures (Poly Haven CC0 plus a few painted here) and skies.
Each surface gets three maps: <name>.webp base colour, <name>_n.webp normal xy and roughness,
<name>_h.webp height, occlusion and metalness (or, for dielectrics, a mask of where wear gathers).
python build_tex.py SRC OUT [tex|sky|painted|wear|<names>]"""
import os, sys, json, math
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage
from sources import TEXTURES, HDRIS, WEAR

SRC, OUT = sys.argv[1], sys.argv[2]
os.makedirs(f'{OUT}/tex', exist_ok=True); os.makedirs(f'{OUT}/sky', exist_ok=True)
rng = np.random.default_rng(11)

# name: (size, saturation, gain, tint)
ADJ = {
    'grass': (1024, 1.25, 1.0, (0.82, 1.08, 0.7)), 'meadow': (1024, 1.1, 1.0, (0.9, 1.05, 0.8)), 'leaves': (1024, 1.0, 1.0, (1.05, 0.95, 0.85)),
    'forest': (1024, 1, 1, None), 'road': (1024, .2, .88, None), 'ashlar': (1024, .9, 1.05, (1.06, 1.0, .88)), 'rubble': (1024, .9, 1, (1.05, 1.0, .9)),
    'oldstone': (1024, .9, 1, None), 'cobble': (1024, .8, 1, None), 'brick': (1024, .85, 1, None), 'flag': (1024, .8, 1, None),
    'parquet': (1024, .9, .9, None), 'boards': (1024, .9, 1, None), 'panel': (1024, .9, 1.3, None), 'planks': (1024, .9, 1, None),
    'bark': (1024, .9, 1, None), 'shingle': (1024, .7, 1, None), 'path': (1024, .9, 1, None), 'mud': (1024, .9, 1, None),
    'wood': (512, .7, 1, None), 'marble': (512, .3, 1.15, None), 'velvet': (256, 0, 1.6, None), 'linen': (256, 0, 1.3, None), 'tweed': (512, 0, 1.5, None),
    'knit': (256, 0, 1.8, None), 'fleece': (256, 0, 1.2, None), 'carpet': (512, 0, 2.2, None), 'leather': (512, .6, 1.2, None),
    'plaster': (512, .5, 1.05, None), 'siding': (512, .3, 1.1, None), 'iron': (512, .5, 1, None), 'path': (512, .9, 1, None), 'forest': (512, 1, 1, None), 'mud': (512, .9, 1, None), 'boards': (512, .9, 1, None), 'flag': (512, .8, 1, None), 'slab': (512, .7, 1, None),
    'wool': (512, 0, 1.6, None), 'dressed': (512, .5, 1, None),
}

# name: (mean roughness, least spread of roughness, least strength of the normal map)
# Scans arrive with whatever range their author chose; these bring them to plausible values.
FINISH = {
    'parquet': (.36, .05, .02), 'checker': (.38, .05, .02), 'marble': (.24, .04, .012), 'wood': (.46, .05, .012), 'oak': (.5, .05, .012),
    'panel': (.5, .06, .05), 'boards': (.62, .07, .04), 'leather': (.5, .07, .04), 'flag': (.68, .08, .06), 'slab': (.6, .08, .03),
    'plaster': (.86, .04, .022), 'dressed': (.82, .05, .04), 'velvet': (.9, .03, .03), 'tweed': (.88, .04, .04), 'linen': (.88, .04, .035),
    'knit': (.92, .03, .04), 'fleece': (.95, .02, .03), 'wool': (.9, .04, .035), 'carpet': (.95, .02, .06),
    'rust': (.72, .1, .03), 'iron': (.48, .08, .1), 'gravel': (.85, .05, .08), 'siding': (.6, .06, .03), 'planks': (.8, .07, .05),
    'blackwood': (.75, .07, .04), 'road': (.82, .06, .05), 'asphalt': (.82, .06, .05), 'slate': (.55, .08, .04), 'paving': (.75, .08, .04),
    'cobble': (.65, .1, .07), 'brick': (.85, .06, .06), 'ashlar': (.8, .06, .06),
}
METALLIC = {'rust', 'iron'}
# name: (swell removed above 1/n of the tile, share of the occlusion map, height of the median face)
RELIEF = {
    'ashlar': (10, .3, .8), 'rubble': (14, .8, .75), 'oldstone': (16, 1.0, .72), 'brick': (24, .8, .8), 'cobble': (24, .8, .7),
    'paving': (10, .3, .8), 'flag': (8, .3, .78), 'drystone': (24, .5, .65), 'mossstone': (20, .6, .68), 'slab': (10, .3, .8),
    'planks': (12, .3, .8), 'blackwood': (12, .3, .8), 'panel': (8, .2, .7), 'siding': (10, .2, .65),
    'slate': (24, .6, .65), 'tiles': (16, .4, .62), 'thatch': (20, 1.0, .65), 'bark': (16, 1.0, .65), 'bark2': (12, .5, .65), 'decay': (16, .5, .8),
}


def load(p, S): return np.asarray(Image.open(p).convert('RGB').resize((S, S), Image.LANCZOS), np.float32) / 255


def save(a, p, q=80): Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)).save(p, 'WEBP', quality=q, method=5)


def lum(a): return a @ np.array([.3, .59, .11], np.float32)


def normal_from(h, k=2.0):
    dx = ndimage.sobel(h, 1, mode='wrap') * k; dy = ndimage.sobel(h, 0, mode='wrap') * k
    n = np.stack([-dx, dy, np.ones_like(h)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return n * .5 + .5


def noise(S, f, seed=0, octaves=4):
    r = np.random.default_rng(seed); out = np.zeros((S, S), np.float32); amp = 1; tot = 0
    for o in range(octaves):
        n = max(2, int(f * 2 ** o)); g = r.random((n, n)).astype(np.float32)
        c = (np.arange(S) + .5) * n / S  # sampled so that the result wraps exactly
        out += amp * ndimage.map_coordinates(g, np.meshgrid(c, c, indexing='ij'), order=3, mode='grid-wrap'); tot += amp; amp *= .5
    out /= tot; return (out - out.min()) / (out.max() - out.min())


def tiled():
    """Noise with an even spread in every channel, wrapping on both axes."""
    nz = np.stack([noise(256, 4, 20 + i, 5) for i in range(3)], -1)
    return np.clip(.5 + (nz - nz.mean((0, 1))) / nz.std((0, 1)) * .17, 0, 1)


meta = {}
pbr = {}


def rs(a, N):
    if a.shape[0] == N: return a
    return np.asarray(Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)).resize((N, N), Image.LANCZOS), np.float32) / 255


def z(a): return (a - a.mean()) / max(float(a.std()), 1e-4)


def blur(a, s): return ndimage.gaussian_filter(a, s, mode='wrap')


def span(h, lo=1, hi=99):
    a, b = np.percentile(h, [lo, hi]); return np.clip((h - a) / max(b - a, 1e-4), 0, 1)


def cavity(h):
    """Occlusion of the hollows in a height field."""
    S = h.shape[0]; c = np.maximum(blur(h, S / 64) - h, 0) * 2.2 + np.maximum(blur(h, S / 16) - h, 0) * 1.2
    return np.clip(1 - c, .35, 1)


def emit(name, col, nor, rough, S, height=None, ao=None, metal=None):
    save(col, f'{OUT}/tex/{name}.webp', 78)
    N = min(S, 512)
    if height is None: height = span(blur(lum(col), S / 400))
    occ = cavity(height) if ao is None else np.minimum(ao, .4 + .6 * cavity(height))
    if metal is None: metal = np.clip(.5 + .22 * z(blur(height, S / 200) - blur(height, S / 20)), 0, 1)  # raised edges take the wear
    pk = np.concatenate([rs(nor, N)[..., :2], rs(rough, N)[..., None]], -1)
    save(pk, f'{OUT}/tex/{name}_n.webp', 82)
    M = min(S, 512)
    save(np.stack([rs(height, M), rs(occ, M), rs(metal, M)], -1), f'{OUT}/tex/{name}_h.webp', 80)
    meta[name] = [round(float(c), 3) for c in (col.reshape(-1, 3).mean(0) ** 2.2)]
    pbr[name] = [round(float(np.mean(rough)), 2), round(float(np.mean(height)), 2)]


def strengthen(nor, least, h=None):
    """Lifts faint relief to a visible strength, borrowing from the height field where the scan has none."""
    n = nor[..., :2] * 2 - 1; s = float(n.std()) / 2
    if s >= least: return nor
    if h is not None and s < least * .5:
        d = normal_from(blur(h, .7), 1)[..., :2] * 2 - 1
        n = n / max(s * 2, 1e-3) * .5 + d / max(float(d.std()), 1e-4) * .7
        s = float(n.std()) / 2
    n = np.clip(n * min(least / max(s, 1e-4), 8), -.95, .95)
    zz = np.sqrt(np.maximum(1 - (n ** 2).sum(-1, keepdims=True), .05))
    o = np.concatenate([n, zz], -1); return o / np.linalg.norm(o, axis=-1, keepdims=True) * .5 + .5


def calibrate(rough, mean, spread, h):
    d = rough - rough.mean(); s = float(d.std())
    if s < spread: d = d / max(s, 1e-3) * .6 - z(h) * .6; d = z(d) * spread  # hollows hold dust
    return np.clip(mean + d, .05, 1)


def surfaces(only=None):
    for name, a in TEXTURES.items():
        if only and name not in only: continue
        S, sat, gain, tint = ADJ.get(name, (512, 1, 1, None))
        d = f'{SRC}/ph/{a}'
        col = load(d + '/diff.jpg', S); nor = load(d + '/nor.jpg', S)
        ao = metal = None
        if os.path.exists(d + '/arm.jpg'):
            arm = load(d + '/arm.jpg', S); col = col * (.35 + .65 * arm[..., :1]); rough = arm[..., 1]; ao = arm[..., 0]
            if name in METALLIC: metal = arm[..., 2]
        elif os.path.exists(d + '/rough.jpg'): rough = load(d + '/rough.jpg', S)[..., 0]
        else: rough = np.full((S, S), .8, np.float32)
        h = span(load(d + '/disp.jpg', S)[..., 0]) if os.path.exists(d + '/disp.jpg') else span(blur(lum(col), 1))
        if name == 'checker': h = span(np.minimum(ao, 1) * 4 + .05 * z(blur(lum(col), 1) - blur(lum(col), 6)), .5, 90)
        elif h.std() < .02 or name in ('marble', 'wood', 'oak', 'parquet', 'plaster'):
            h = span(.5 * z(h) + z(blur(lum(col), S / 500)) + .5 * z(blur(lum(col), S / 100)))
        elif name in RELIEF:
            # Relief for parallax: the slow swell of the scan is taken out, joints are deepened from the occlusion map,
            # and the faces of the stones are levelled toward the outer plane.
            swell, joint, face = RELIEF[name]
            h = z(h - blur(h, S / swell))
            if ao is not None and joint: h = h + joint * z(ao - blur(ao, S / swell))
            h = span(blur(h, S / 700), .5, 97)
            med = float(np.clip(np.median(h), .2, .9)); h = h ** (math.log(face) / math.log(med))
        elif name != 'iron': h = span(h - .7 * blur(h, S / 8), .5, 98)  # relief, without the slow swell of the scan
        if name == 'road':  # worn tarmac: the patches of one surface over the grain of another
            g = f'{SRC}/ph/{TEXTURES["asphalt"]}'
            gc, gn, ga, gh = (np.tile(load(f'{g}/{k}.jpg', S // 2), (2, 2, 1)) for k in ('diff', 'nor', 'arm', 'disp'))
            col = col / lum(col).mean() * lum(gc).mean() * .45 + gc * .55; nor = gn
            rough = ga[..., 1] * .7 + rough * .3; h = span(.65 * z(gh[..., 0]) + .35 * z(h)); ao = ga[..., 0]
        if name == 'rust':  # bare steel shows through where the scale is thin and grey
            sat_ = col.max(-1) - col.min(-1); metal = np.clip((.5 - span(blur(sat_, 1.5)) ) * 2.2 + .1, 0, .85)
        if name == 'iron':  # galvanised sheet, dulled in the troughs
            metal = np.clip(.95 - (1 - h) * .5 + .1 * z(blur(lum(col), 2)), .3, 1)
        if name == 'wood':  # calm the figure of the grain, which tints would otherwise magnify
            mu = col.mean((0, 1)); col = mu * np.clip(col / mu, .3, 3) ** .6
        if name == 'dressed':  # tooled limestone: the grain of rock at the tone the sets were tinted for
            L0 = lum(col); L0 = .565 + (L0 - .5 * blur(L0, S / 8) - .5 * L0.mean()) * .45; col = L0[..., None] * np.array([1.08, 1.0, .92], np.float32)
        L = lum(col)[..., None]; col = (L + (col - L) * sat) * gain
        if tint: col = col * np.array(tint, np.float32)
        mean, spread, least = FINISH.get(name, (float(np.clip(rough.mean(), .3, .95)), .05, .04))
        rough = calibrate(rough, mean, spread, h); nor = strengthen(nor, least, h)
        if name == 'rust': rough = np.clip(rough - metal * .3, .3, 1)
        emit(name, col, nor, rough, S, h, ao, metal)


def C(h): return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], np.float32) / 255


def painted():
    S = 1024
    # --- books on a shelf: one row, tileable in x
    W, H = 1024, 256
    im = Image.new('RGB', (W, H), (18, 12, 8)); hm = Image.new('L', (W, H), 0); gm = Image.new('L', (W, H), 0); rm = Image.new('L', (W, H), 240)
    dr, dh, dg, dR = ImageDraw.Draw(im), ImageDraw.Draw(hm), ImageDraw.Draw(gm), ImageDraw.Draw(rm)
    pal = ['#5a1e1a', '#3b2416', '#1f3326', '#23304a', '#6b4a22', '#7a2f1c', '#2b2b2b', '#8a7448', '#4a1f2e', '#35452e', '#a08a60', '#5c3b22']
    x = 0
    while x < W:
        w = int(rng.integers(14, 40)); w = min(w, W - x)
        if w < 6: break
        h = int(rng.integers(170, 250)); c = C(pal[rng.integers(len(pal))]) * rng.uniform(.7, 1.2)
        for i in range(w):
            s = .55 + .45 * math.sin(math.pi * (i + .5) / w)
            dr.line([(x + i, H - h), (x + i, H)], fill=tuple(int(v) for v in np.clip(c * s * 255, 0, 255)))
            dh.line([(x + i, H - h), (x + i, H)], fill=int(120 + 130 * s))
        gold = (176, 140, 70); dR.rectangle([x, H - h, x + w, H], fill=int(110 + (w * 37) % 90))
        for yy in (H - h + 14, H - h + 22, H - 24, H - 16):
            if rng.random() < .8:
                for q, f in ((dr, gold), (dg, 255), (dR, 80)): q.line([(x + 2, yy), (x + w - 3, yy)], fill=f, width=2)
        if rng.random() < .6: dr.rectangle([x + 3, H - h + 40, x + w - 4, H - h + 70], fill=tuple(int(v) for v in c * 120))
        for k in range(4):
            for q, f in ((dr, gold), (dg, 255), (dR, 80)): q.line([(x + 5, H - h + 46 + k * 6), (x + w - 6, H - h + 46 + k * 6)], fill=f)
        x += w
    a = np.asarray(im, np.float32) / 255; hh = np.asarray(hm, np.float32) / 255
    a *= (.8 + .3 * noise(1024, 16, 3)[:H])[..., None]
    # stack four rows into a square
    rows = [np.roll(a, int(s), 1) for s in (0, 300, 610, 850)]; hr = [np.roll(hh, int(s), 1) for s in (0, 300, 610, 850)]
    stack = lambda i: np.concatenate([np.roll(np.asarray(i, np.float32) / 255, s, 1) for s in (0, 300, 610, 850)])
    emit('books', np.concatenate(rows), normal_from(ndimage.gaussian_filter(np.concatenate(hr), 1), 3), stack(rm), S, np.concatenate(hr), None, stack(gm))

    # --- textiles and glass from museum photographs
    def art(k, box=(0, 0, 1, 1)):
        im = Image.open(f'{SRC}/art/{k}.jpg').convert('RGB'); w, h = im.size
        return im.crop((int(box[0] * w), int(box[1] * h), int(box[2] * w), int(box[3] * h)))
    def arr(im, S=512): return np.asarray(im.resize((S, S), Image.LANCZOS), np.float32) / 255
    def mirrored(a):
        t = np.concatenate([a, a[:, ::-1]], 1); return np.concatenate([t, t[::-1]], 0)
    def flat(name, a, r=.85, k=1.0, weave='linen', amt=.5):
        # the photographed pattern rides on the weave of a scanned cloth
        n = a.shape[0]; t = 256 if n > 256 else n; rep = n // t
        g = f'{SRC}/ph/{TEXTURES[weave]}'
        wh = np.tile(span(load(g + '/disp.jpg', t)[..., 0]), (rep, rep)); wn = np.tile(strengthen(load(g + '/nor.jpg', t), .04, None), (rep, rep, 1))
        L = lum(a); pat = span(blur(L, n / 400) - .6 * blur(L, n / 12))
        h = span((1 - amt) * z(pat) + amt * z(wh))
        nn = (normal_from(pat, k)[..., :2] - .5) + (wn[..., :2] - .5) * amt * 1.6
        nn = np.dstack([nn + .5, np.ones_like(L)])
        emit(name, a, nn, np.clip(r + .05 * z(wh) - .04 * z(pat), .1, 1), n, h)
    flat('morris', mirrored(arr(art('peacock', (.1, .1, .6, .6)), 256)) * 1.1, .82, 1.0, 'tweed')
    ch = mirrored(arr(art('chintz', (.15, .15, .55, .6)), 256)); ch = ch * .55 + lum(ch)[..., None] * .45
    flat('chintz', ch.mean((0, 1)) + (ch - ch.mean((0, 1))) * .5, .7)  # faded by years of sun
    flat('rug', arr(art('carpet', (.05, .05, .95, .95)), 1024), .93, 1.5, 'carpet')
    q = arr(art('quilt', (.15, .15, .85, .85)))
    flat('quilt', q, .85, 1.0, 'linen', .3)
    gl = arr(art('saints', (.06, .12, .94, .95))); lead = np.clip((.16 - lum(gl)) / .1, 0, 1)  # lead cames stand proud of rippled glass
    gh = span(.6 * blur(lead, 1) + .4 * noise(512, 12, 31))
    emit('glass', gl, normal_from(gh, 2.5), .12 + .45 * lead + .06 * noise(512, 20, 32), 512, gh, None, lead * .8)
    flat('tapestry', arr(art('tapestry', (.02, .02, .98, .98))), .92, 1.0, 'tweed')
    S2 = 512

    # --- birch bark
    n = noise(S2, 8, 8); st = ndimage.zoom(rng.random((128, 16)), (4, 32), order=1, mode='grid-wrap')
    a = np.ones((S2, S2, 3)) * C('#cfcac0') * (.8 + .25 * n)[..., None]
    m = np.clip((st - .72) * 6, 0, 1)[..., None]; a = a * (1 - m) + .08 * m
    emit('birch', a, normal_from(1 - m[..., 0] + n * .3, 2), .62 + .3 * m[..., 0] + .1 * (n - .5), S2, span(1 - m[..., 0] + n * .5))

    # --- water ripples
    h = noise(S2, 6, 9, 5) + .5 * noise(S2, 12, 10, 3)
    save(normal_from(ndimage.gaussian_filter(h, 1.5, mode='wrap'), 14), f'{OUT}/tex/water_n.webp', 90)
    # --- generic noise
    save(tiled(), f'{OUT}/tex/noise.webp', 90)

    # --- paintings atlas 4x4
    crops = {'beatrix': (.2, .1, .8, .9), 'leave': (.27, .27, .73, .73), 'country': (.1, .13, .9, .85), 'spring': (.38, .34, .62, .62), 'lilies': (.2, .15, .8, .9), 'mosaic': (.25, .3, .75, .9)}
    order = ['binsey', 'stoke', 'boats', 'battle', 'rumbold', 'dupont', 'beatrix', 'virgin', 'frith', 'cottages', 'terrace', 'parliament', 'leave', 'country', 'naval', 'lilies']
    atlas = Image.new('RGB', (1536, 1536))
    for i, k in enumerate(order): atlas.paste(art(k, crops.get(k, (.01, .01, .99, .99))).resize((384, 384), Image.LANCZOS), ((i % 4) * 384, (i // 4) * 384))
    atlas.save(f'{OUT}/tex/paintings.webp', 'WEBP', quality=80, method=5)
    # impasto and the tooth of canvas under old varnish
    a = np.asarray(atlas.resize((1024, 1024), Image.LANCZOS), np.float32) / 255; L = lum(a)
    yy, xx = np.mgrid[0:1024, 0:1024]; weave = (np.sin(xx * 1.57) * np.sin(yy * 1.57)).astype(np.float32)
    h = span(z(L - blur(L, 4)) + .35 * weave + .5 * z(noise(1024, 60, 40, 2)))
    save(np.dstack([normal_from(h, 1.2)[..., :2], np.clip(.42 + .1 * z(blur(L, 6)) * .6 + .05 * z(h), .2, .8)]), f'{OUT}/tex/paintings_n.webp', 80)
    save(np.dstack([h, cavity(h), np.full_like(h, .5)]), f'{OUT}/tex/paintings_h.webp', 75)
    pbr['paintings'] = [.42, round(float(h.mean()), 2)]


def wear():
    """Shared maps for plain finishes and for the marks every surface gathers."""
    S = 512
    def src(k, m='diff', n=S): return load(f'{SRC}/ph/{WEAR[k]}/{m}.jpg', n)
    def detail(a, s=S / 10): return z(a - blur(a, s))
    # scuffed paint and handled metal
    sc = detail(lum(src('scuff'))); fl = src('flake', 'arm'); sm = detail(lum(src('smear')), S / 6)
    h = span(blur(.6 * detail(src('scuff', 'disp')[..., 0], S / 16) + .4 * z(noise(S, 32, 51, 2)), 2.0))
    r = np.clip(.5 + .16 * z(blur(detail(fl[..., 1], S / 8), 3) + sm), 0, 1)
    sc = z(blur(sc, 1.2))
    emit('scuff', np.repeat(np.clip(.8 + .05 * sc + .04 * sm, 0, 1)[..., None], 3, -1), strengthen(normal_from(h, 1), .02), r, S, h)
    # the tooth of chalk, clay and rubber
    th = detail(lum(src('tooth')), S / 12); g = z(noise(S, 64, 52, 2))
    h = span(.6 * z(src('tooth', 'disp')[..., 0]) + .5 * g + .4 * th)
    emit('tooth', np.repeat(np.clip(.8 + .07 * th + .03 * g, 0, 1)[..., None], 3, -1), strengthen(normal_from(h, 1), .06), np.clip(.5 + .16 * z(.6 * th - .6 * z(h)), 0, 1), S, h)

    # grime: R smudges and fingerprints, G scratches, B chipping
    S = 1024; R = np.random.default_rng(77)
    smudge = span(.6 * z(noise(S, 5, 60, 5)) + .5 * z(src('smear', 'arm', S)[..., 1]))
    yy, xx = np.mgrid[0:S, 0:S].astype(np.float32)
    prints = np.zeros((S, S), np.float32)
    for _ in range(26):
        cx, cy, a = R.uniform(0, S), R.uniform(0, S), R.uniform(0, 3.14); rad = R.uniform(14, 30)
        dx = (xx - cx + S / 2) % S - S / 2; dy = (yy - cy + S / 2) % S - S / 2
        u = (dx * np.cos(a) + dy * np.sin(a)) / rad; v = (-dx * np.sin(a) + dy * np.cos(a)) / (rad * 1.4); q = np.hypot(u, v)
        prints = np.maximum(prints, np.clip(1 - q, 0, 1) ** .5 * (.6 + .4 * np.sin(q * 40)))
    smudge = np.clip(smudge * .8 + prints * .35, 0, 1)
    im = Image.new('L', (S * 3, S * 3), 0); dr = ImageDraw.Draw(im)
    for i in range(420):
        x, y = R.uniform(0, S, 2); a = R.normal(.4, .5) if i % 3 else R.uniform(0, 6.3); L = R.uniform(15, 160) * (1.6 if i % 10 == 0 else 1); bend = R.normal(0, .004)
        pts = [(x, y)]
        for _ in range(8): a += bend * L / 8; x += np.cos(a) * L / 8; y += np.sin(a) * L / 8; pts.append((x, y))
        val = int(R.uniform(70, 255)); w = 1 if i % 6 else 2
        for ox in (0, S, 2 * S):
            for oy in (0, S, 2 * S): dr.line([(p[0] + ox, p[1] + oy) for p in pts], fill=val, width=w)
    scr = np.asarray(im.crop((S, S, 2 * S, 2 * S)), np.float32) / 255
    chip = span(.55 * z(src('flake', 'arm', S)[..., 2]) + .45 * z(noise(S, 16, 61, 5)))
    save(np.dstack([smudge, scr, chip]), f'{OUT}/tex/grime.webp', 85)
    # weather: R rain streaks running down v, G blotches of damp and moss, B fine speckle
    st = src('streak', 'diff', S); st = z(st[..., 0] - st[..., 2])
    col1 = R.random(S // 4); col1 = np.interp(np.arange(S), np.arange(0, S + 4, 4), np.r_[col1, col1[0]])
    fall = ndimage.gaussian_filter(R.random((S, S)).astype(np.float32), (90, 2.5), mode='wrap')
    streak = span(.6 * z(fall) + .25 * z(col1)[None] + .3 * st)
    blot = span(z(noise(S, 6, 62, 6)))
    speck = span(z(blur(R.random((S, S)).astype(np.float32), 1.2)) * .7 + .5 * z(noise(S, 40, 63, 3)))
    save(np.dstack([streak, blot, speck]), f'{OUT}/tex/weather.webp', 82)


# ---------------------------------------------------------------- skies
def read_hdr(path):
    import subprocess
    head = open(path, 'rb').read(400); i = head.index(b'\n\n') + 2
    _, H, _, W = head[i:head.index(b'\n', i)].split(); H, W = int(H), int(W)
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-f', 'rawvideo', '-pix_fmt', 'gbrpf32le', '-'], capture_output=True, check=True).stdout
    g, b, r = np.frombuffer(raw, '<f4').reshape(3, H, W)
    return np.stack([r, g, b], -1)


def half(a): H, W, C = a.shape; return a.reshape(H // 2, 2, W // 2, 2, C).mean((1, 3))


def skies(only=None):
    """Each sky is stored square-root encoded against its own ceiling `range`.
    Outdoor skies keep the upper half and a sliver below; `_hd` is the sharper copy."""
    info = {}
    for name, a in HDRIS.items():
        if only and name not in only: continue
        indoor = name in ('room', 'chapel')
        big = read_hdr(f'{SRC}/ph/{a}.hdr' if indoor else f'{SRC}/ph/{a}_4k.hdr')
        h = big if indoor else half(big); H, W, _ = h.shape
        L = lum(h)
        # sun = brightest region of the upper hemisphere
        sm = ndimage.uniform_filter(L[:H // 2], 9); sy, sx = np.unravel_index(np.argmax(sm), sm.shape)
        lat = (0.5 - (np.arange(H) + .5) / H) * np.pi; wgt = np.cos(lat)[:, None] * np.ones(W)
        upper = slice(0, H // 2)
        # clamp the sun so that the map carries only sky light
        cap = np.percentile(L[upper], 99.0 if not indoor else 99.9) * (1.5 if not indoor else 4)
        sky = np.minimum(h, cap)
        avg = (sky[upper] * wgt[upper][..., None]).sum((0, 1)) / wgt[upper].sum()
        k = (0.5 if not indoor else 0.35) / max(lum(avg), 1e-6)
        sky = sky * k
        hor = avg * k if indoor else sky[int(H * .47):int(H * .495)].mean((0, 1))
        RANGE = min(float(cap * k), 8.0)
        def enc(x): return np.sqrt(np.clip(x / RANGE, 0, 1))
        def crop(x):
            n = x.shape[0] // 2; top = x[:n + n // 64].copy(); top[n:] = top[n - 1]; return top
        if indoor:
            small = half(half(sky)); save(enc(small), f'{OUT}/sky/{name}.webp', 88)
        else:
            save(enc(crop(sky)), f'{OUT}/sky/{name}.webp', 90)
            save(enc(crop(np.minimum(big, cap) * k)), f'{OUT}/sky/{name}_hd.webp', 86)
        zen = sky[:H // 8].mean((0, 1))
        r3 = lambda v: [round(float(c), 3) for c in v]
        info[name] = dict(u=round(sx / W, 4), hor=r3(hor), zen=r3(zen), avg=r3(avg * k), range=round(RANGE, 3))
        print(name, info[name], flush=True)
    return info


if __name__ == '__main__':
    what = sys.argv[3:] or ['tex', 'sky']
    mp = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../games/children-of-men/js/gfx/meta.js')
    old = json.loads(open(mp).read().split('=', 1)[1].rstrip().rstrip(';')) if os.path.exists(mp) else {}
    if 'tex' in what: surfaces(); painted(); wear(); old['tex'] = meta
    elif set(what) & set(TEXTURES): surfaces(set(what)); old['tex'].update(meta)
    if 'painted' in what: painted(); old['tex'].update(meta)
    if 'wear' in what: wear(); old['tex'].update(meta)
    old['pbr'] = {**old.get('pbr', {}), **pbr}
    if 'sky' in what: old['sky'] = skies()
    elif set(what) & set(HDRIS): old['sky'].update(skies(set(what)))
    open(mp, 'w').write('// Generated by tests/children-of-men/art/build_tex.py\nexport const META = ' + json.dumps(old, separators=(',', ':')) + ';\n')
