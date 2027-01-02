"""Packs the Blender props into one file, gathers scanned props and cards from
the shared kits into a single atlas with newly painted foliage, and writes
js/gfx/manifest.js."""
import re, glob, os, json, math, random
from urllib import request
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from pack import Pack, read, arr, ASSETS, WORK, GAME

SRC = os.path.normpath(os.path.join(GAME, '../inception'))
man = open(SRC + '/js/gfx/manifest.js').read()
OLD_ENV = json.loads(re.search(r'ENVS = (.*);', man).group(1)); OLD_KIT = json.loads(re.search(r'KITS = (.*);', man).group(1))

# ---------------------------------------------------------------- blender props
pk = Pack(); meta = {}; sizes = {}
for f in sorted(glob.glob(WORK + '/props/*.bin')):
    n = os.path.basename(f)[:-4]; m, b = read(f)
    v = arr(b, m['v'], 'u1').reshape(-1, 20)[:, :16].copy(); idx = arr(b, m['i'], '<u2')
    hi, lo = [], []
    for g, two, a, na, c, nc in m['r']:
        for (o, k, out) in ((a, na, hi), (c, nc, lo)):
            t = idx[o:o + k].reshape(-1, 3); out.append(t)
            if two: out.append(t[:, ::-1])
    hi, lo = np.concatenate(hi).ravel(), np.concatenate(lo).ravel()
    meta[n] = dict(sc=m['sc'], n=m['n'], v=pk.add(v.ravel()), i=pk.add(hi, '<u2'), l=pk.add(lo, '<u2'))
    sizes[n] = m['lo'] + m['hi']
print('props', pk.write(ASSETS + '/kit/props.bin', dict(m=meta)) // 1024, 'KB')

# ---------------------------------------------------------------- atlas pieces
pieces = []  # dict(img RGBA, nrm RGB, place callback)


def flatn(w, h, r=200): return Image.new('RGB', (w, h), (128, 128, r))


kits = {}
for k in ('city', 'hotel', 'snow'):
    A = Image.open(f'{SRC}/assets/kit/{k}.webp').convert('RGBA'); N = Image.open(f'{SRC}/assets/kit/{k}_n.webp').convert('RGB').resize(A.size, Image.BILINEAR)
    kits[k] = (A, N, *read(f'{SRC}/assets/kit/{k}.bin'))

cards = {}


def crop(k, r):
    A, N = kits[k][:2]; W, H = A.size; bx = (round(r[0] * W), round(r[1] * H), round(r[2] * W), round(r[3] * H))
    return A.crop(bx), N.crop(bx)


def card(name, img, nrm=None, extra=None, scale=1.0):
    if scale != 1: img = img.resize((max(4, int(img.width * scale)), max(4, int(img.height * scale))), Image.LANCZOS)
    nrm = (nrm or flatn(*img.size)).resize(img.size)
    pieces.append(dict(img=img, nrm=nrm, cb=lambda r, name=name, e=extra or [round(img.width / img.height, 3)]: cards.__setitem__(name, r + e)))


def desnow(img):
    a = np.asarray(img).astype(np.float32) / 255; c = a[..., :3]; l = c.mean(-1); s = c.max(-1) - c.min(-1)
    w = np.clip((l - .3) * 4, 0, 1) * np.clip(1 - s * 5, 0, 1)
    g = np.stack([l * .32, l * .45, l * .26], -1); a[..., :3] = c * (1 - w[..., None]) + g * w[..., None]
    return Image.fromarray((a * 255).astype(np.uint8))


for n in ('tree0', 'tree1', 'tree2'):
    r = OLD_KIT['city']['cards'][n]; i, nn = crop('city', r); card(n, i, nn, r[4:], .8)
for n in ('leaf0', 'rail', 'rail2'):
    r = OLD_KIT['city']['cards'][n]; i, nn = crop('city', r); card(n, i, nn, r[4:], 1 if n == 'leaf0' else .6)
for j in range(8):
    r = OLD_KIT['hotel']['cards'][f'art{j}']; i, nn = crop('hotel', r); card(f'art{j}', i, None, r[4:], .7)
for n in ('fir0', 'fir1'):
    r = OLD_KIT['snow']['cards'][n]; i, nn = crop('snow', r); card(n, desnow(i), nn, r[4:], .7)
r = OLD_KIT['snow']['cards']['bough0']; i, nn = crop('snow', r); card('bough0', desnow(i), None, r[4:], .6)

# painted foliage, drawn at 2x
def canvas(w, h): im = Image.new('RGBA', (w * 2, h * 2), (0, 0, 0, 0)); return im, ImageDraw.Draw(im)
def done(im): return im.resize((im.width // 2, im.height // 2), Image.LANCZOS)
def shade(c, k): return tuple(int(max(0, min(255, v * k))) for v in c) + (255,)


def grass(seed, base, n=140, tall=1.0, flowers=None, dry=(150, 136, 92), mix=.15, spread=1.0):
    """A swath of fine blades, broad at the root and uneven along the top."""
    R = random.Random(seed); W = H = 512; im, d = canvas(256, 256)
    clumps = [(R.uniform(.2, .8) * W, R.uniform(.55, 1.0)) for _ in range(5)]
    for i in range(int(n * 1.7)):
        cx, ch = R.choice(clumps); x = R.gauss(cx, W * .09 * spread) if R.random() < .75 else R.gauss(W / 2, W * .2 * spread)
        x = min(max(x, 30), W - 30); env = max(.25, 1 - (abs(x - W / 2) / (W / 2)) ** 2.2)
        L = R.uniform(.35, 1.0) * H * tall * env * ch; lean = (x - cx) * .5 + R.uniform(-110, 110); w = R.uniform(3.2, 6.5)
        c = base if R.random() > mix else dry; c = [v * R.uniform(.92, 1.08) for v in c]
        k = R.uniform(.7, 1.25) * (.75 + .35 * i / (n * 1.7)); pts_l, pts_r = [], []
        for s in range(7):
            t = s / 6; px = x + lean * t * t; py = H - L * t + abs(lean) * .35 * t * t; ww = w * (1 - t * .92)
            pts_l.append((px - ww, py)); pts_r.append((px + ww, py))
        for s in range(6): d.polygon([pts_l[s], pts_r[s], pts_r[s + 1], pts_l[s + 1]], fill=shade(c, k * (.62 + .09 * s)))
        if flowers and i % 16 == 0:
            px, py = pts_l[-1]; fc = R.choice(flowers)
            for q in range(5): a = q * 1.256; d.ellipse([px + math.cos(a) * 5 - 5, py + math.sin(a) * 5 - 5, px + math.cos(a) * 5 + 5, py + math.sin(a) * 5 + 5], fill=shade(fc, .9))
            d.ellipse([px - 3, py - 3, px + 3, py + 3], fill=(200, 160, 50, 255))
    return done(im)


def leaf(d, x, y, L, a, c, wide=.45):
    ca, sa = math.cos(a), math.sin(a); P = lambda u, v: (x + ca * u * L - sa * v * L, y + sa * u * L + ca * v * L)
    up = [P(t, wide * .5 * math.sin(t * math.pi) ** .8) for t in np.linspace(0, 1, 8)]; dn = [P(t, -wide * .5 * math.sin(t * math.pi) ** .8) for t in np.linspace(0, 1, 8)]
    d.polygon(up, fill=shade(c, 1.1)); d.polygon(dn, fill=shade(c, .85)); d.line([P(0, 0), P(.95, 0)], fill=shade(c, 1.3), width=2)


def cluster(seed, base, n=160, L=(40, 70), wide=.45, spread=.42):
    R = random.Random(seed); im, d = canvas(256, 256)
    for i in range(7): a = i * .9; d.line([(256, 256), (256 + math.cos(a) * 180, 256 + math.sin(a) * 180)], fill=(60, 48, 36, 255), width=5)
    for i in range(n):
        a = R.uniform(0, 6.28); r = math.sqrt(R.random()) * 512 * spread * (.85 + .15 * math.sin(a * 5 + seed))
        c = tuple(v + R.uniform(-10, 10) for v in base)
        leaf(d, 256 + math.cos(a) * r, 256 + math.sin(a) * r, R.uniform(*L), a + R.uniform(-1, 1), shade(c, .55 + .7 * i / n)[:3], wide)
    return done(im)


def ivy(seed):
    R = random.Random(seed); im, d = canvas(256, 384)
    for s in range(9):
        x, y = R.uniform(120, 390), 10; L = R.uniform(300, 720)
        for j in range(int(L / 14)):
            nx = x + R.uniform(-9, 9) + (x - 256) * .01; d.line([(x, y), (nx, y + 14)], fill=(60, 50, 35, 255), width=4); x, y = nx, y + 14
            for q in (-1, 1):
                if R.random() < .8: leaf(d, x, y, R.uniform(26, 44), math.pi / 2 + q * R.uniform(.4, 1.4), shade((62, 88, 44), R.uniform(.6, 1.3))[:3], .8)
    return done(im)


def fern(seed):
    R = random.Random(seed); im, d = canvas(256, 256)
    for f in range(9):
        a0 = -math.pi / 2 + (f - 4) * .3; x, y = 256, 505; L = R.uniform(260, 400); a = a0
        for j in range(24):
            t = j / 24; a += (f - 4) * .012; x += math.cos(a) * L / 24; y += math.sin(a) * L / 24
            for q in (-1, 1): leaf(d, x, y, 60 * math.sin(min(1, t + .1) * math.pi) + 8, a + q * 1.1, shade((70, 105, 48), .6 + .5 * t)[:3], .3)
    return done(im)


def twigs(seed):
    R = random.Random(seed); im, d = canvas(256, 256)
    def br(x, y, a, L, w, n):
        X, Y = x + math.cos(a) * L, y + math.sin(a) * L; d.line([(x, y), (X, Y)], fill=shade((92, 78, 62), R.uniform(.7, 1.2)), width=max(2, int(w)))
        if n:
            for _ in range(3): br(X, Y, a + R.uniform(-.8, .8), L * .72, w * .7, n - 1)
    for i in range(5): br(256, 505, -math.pi / 2 + (i - 2) * .4, 120, 9, 4)
    return done(im)


def fence():
    im, d = canvas(256, 256)
    for i in range(-16, 32):
        d.line([(i * 32, 0), (i * 32 + 512, 512)], fill=(130, 132, 134, 255), width=5); d.line([(i * 32, 0), (i * 32 - 512, 512)], fill=(110, 112, 114, 255), width=5)
    return done(im)


def grate():
    im, d = canvas(128, 128)
    for i in range(0, 256, 32): d.rectangle([i, 0, i + 10, 256], fill=(70, 70, 72, 255))
    for i in range(0, 256, 64): d.rectangle([0, i, 256, i + 8], fill=(60, 60, 62, 255))
    return done(im)


def tapestry(src, box):
    """A woven hanging made from a painting: muted dyes, a border and a visible weave."""
    im, _ = crop('hotel', OLD_KIT['hotel']['cards'][src]); W, H = 256, 384
    w, h = im.size; im = im.crop((int(box[0] * w), int(box[1] * h), int(box[2] * w), int(box[3] * h))).convert('RGB').resize((W - 48, H - 48), Image.LANCZOS)
    a = np.asarray(im).astype(np.float32) / 255; l = a.mean(-1, keepdims=True); l = (l - l.min()) / (l.max() - l.min() + 1e-3)
    dye = np.array([.16, .2, .2]) * (1 - l) + np.array([.72, .62, .45]) * l
    a = dye * .65 + a * .35 * 1.3
    out = np.ones((H, W, 3)) * [.36, .12, .1]; out[24:-24, 24:-24] = a
    y, x = np.mgrid[0:H, 0:W]; e = np.minimum(np.minimum(x, W - 1 - x), np.minimum(y, H - 1 - y))
    out[(e == 8) | (e == 9) | (e == 20) | (e == 21)] = [.62, .5, .3]
    out[(e > 11) & (e < 18) & (((x + y) // 6) % 2 == 0)] = [.5, .4, .25]
    out *= (.86 + .14 * ((x // 2 + y // 2) % 2) + .1 * np.sin(x * .07))[..., None]
    return Image.fromarray((np.clip(out, 0, 1) * 255).astype(np.uint8)).convert('RGBA')


def glassw(seed=3):
    """A lancet of leaded glass: diamond quarries, a border, a rose and the scales of justice."""
    rng = np.random.default_rng(seed); W, H = 256, 640
    y, x = np.mgrid[0:H, 0:W].astype(np.float32); u = (x - W / 2) / (W / 2); v = y / (W / 2)  # v in half widths from the top
    r = 1.0; spring = 1.25
    # distance inside a pointed arch
    side = 1 - np.abs(u)
    arch = 1.6 - np.hypot(np.abs(u) + .6, np.maximum(spring - v, 0))
    d = np.minimum(np.where(v < spring, arch, side), (H - 1 - y) / (W / 2))
    def nz(s): return ndimage.gaussian_filter(rng.random((H, W)), s)
    def norm(a): return (a - a.mean()) / (a.std() + 1e-6)
    # diamond quarries
    a, b = (u + v * .7) * 3.2, (u - v * .7) * 3.2
    ia, ib = np.floor(a), np.floor(b); fa, fb = a - ia, b - ib
    lead = np.minimum(np.minimum(fa, 1 - fa), np.minimum(fb, 1 - fb)) < .045
    h = np.sin(ia * 12.9898 + ib * 78.233 + seed) * 43758.5453; h -= np.floor(h)
    base = np.array([[.78, .70, .52], [.70, .66, .56], [.62, .66, .62], [.82, .72, .50]]) if seed == 3 else np.array([[.55, .62, .72], [.62, .66, .70], [.70, .68, .58], [.50, .58, .66]])
    img = base[(h * 4).astype(int) % 4] * (.8 + .3 * h[..., None])
    accent = (h > .93)[..., None]; img = np.where(accent, np.array([.75, .45, .18]) * (.8 + .3 * h[..., None]), img)
    # border
    seg = np.floor(np.where(v < spring, np.arctan2(spring - v, u) * 6, v * 5)); bd = d < .16
    bc = np.where((seg % 2 == 0)[..., None], [.62, .14, .12], [.16, .26, .58])
    img = np.where(bd[..., None], bc, img)
    lead = np.where(bd, (np.abs(np.where(v < spring, np.arctan2(spring - v, u) * 6, v * 5) - seg - .5) > .44), lead) | (np.abs(d - .16) < .018) | (d < .04)
    def disc(cy, R, cols, petals=12):
        nonlocal img, lead
        rr = np.hypot(u, v - cy) / R; th = np.arctan2(v - cy, u) / (2 * np.pi) * petals
        k = np.floor(th); ring = np.floor(rr * 3)
        c = np.array(cols)[((k + ring) % len(cols)).astype(int)]
        ins = rr < 1
        img = np.where(ins[..., None], c, img)
        ln = (np.abs(th - k - .5) > .45) | (np.abs(rr * 3 - np.round(rr * 3)) < .07)
        lead = np.where(ins, ln, lead) | (np.abs(rr - 1) < .04)
    disc(1.35, .62, [[.70, .16, .12], [.85, .62, .22], [.18, .30, .62], [.85, .70, .35]])
    disc(3.3, .7, [[.16, .26, .55], [.20, .32, .60], [.14, .22, .50]], 16)
    # saddle bars
    lead |= (np.abs((v * 1.25) % 1 - .5) > .485)
    # the scales, drawn over the lower medallion
    em = Image.new('L', (W, H)); g = ImageDraw.Draw(em); cx, cy, s = W / 2, 3.3 * W / 2, 70
    P = lambda px, py: (cx + px * s, cy + py * s)
    g.line([P(0, -.8), P(0, .7)], fill=255, width=7); g.line([P(-.7, -.5), P(.7, -.5)], fill=255, width=6); g.polygon([P(-.35, .8), P(.35, .8), P(0, .6)], fill=255)
    for q in (-.7, .7):
        g.line([P(q, -.5), P(q - .25, .1)], fill=255, width=3); g.line([P(q, -.5), P(q + .25, .1)], fill=255, width=3); g.pieslice([*P(q - .28, -.15), *P(q + .28, .35)], 0, 180, fill=255)
    e = np.asarray(em) > 100
    img = np.where(e[..., None], [.95, .75, .32], img); lead = (lead & ~e) | (ndimage.binary_dilation(e, iterations=2) & ~e)
    # mottling, grime toward the leads, a few missing panes
    mot = 1 + .12 * norm(nz(6)) + .06 * norm(nz(1.5))
    near = ndimage.gaussian_filter(lead.astype(np.float32), 4)
    img = img * mot[..., None] * (1 - .5 * near[..., None])
    gone = (h < .025) & ~bd & (np.hypot(u, v - 1.35) > .7) & (np.hypot(u, v - 3.3) > .78)
    img = np.where(gone[..., None], [.08, .08, .09], img)
    img = np.where(lead[..., None], [.05, .05, .05], img)
    g_ = img.mean(-1, keepdims=True); img = (g_ + (img - g_) * .7) * [.95, .92, .88]
    alpha = np.clip(d * 60, 0, 1)
    return Image.fromarray((np.dstack([np.clip(img, 0, 1), alpha]) * 255).astype(np.uint8))


card('grass0', grass(1, (96, 112, 58))); card('grass1', grass(2, (142, 128, 88), 110, dry=(112, 108, 70), mix=.35)); card('grass2', grass(3, (92, 110, 56), 110, .9, [(225, 222, 205), (200, 170, 70), (150, 130, 190)]))
card('reeds', grass(4, (120, 120, 70), 60, 1.0))
card('leaf1', cluster(5, (66, 92, 44), 420, (34, 56), .5, .4)); card('leaf2', cluster(6, (110, 98, 52), 300, (34, 56), .5, .4)); card('leaf3', cluster(7, (55, 82, 44), 160, (60, 100), .5, .34))
card('ivy', ivy(8)); card('fern', fern(9)); card('twigs', twigs(10)); card('fence', fence()); card('grate', grate())
for i, (s_, b_) in enumerate((('art1', (.1, .1, .9, .9)), ('art0', (.3, 0, .75, 1)), ('art2', (.3, 0, .7, 1)))): card(f'tap{i}', tapestry(s_, b_), flatn(8, 8, 230))
card('glassw', glassw(), flatn(8, 8, 60)); card('glassw2', glassw(8), flatn(8, 8, 60))


# oil portraits from The Metropolitan Museum of Art's open access collection (CC0):
# file, horizontal centre and top of the crop
def portrait(name, cx=.5, top=.02, zoom=1.0):
    os.makedirs(WORK + '/met', exist_ok=True); p = f'{WORK}/met/{name}.jpg'
    if not os.path.exists(p):
        open(p, 'wb').write(request.urlopen(request.Request(f'https://images.metmuseum.org/CRDImages/ep/web-large/{name}.jpg', headers={'User-Agent': 'service-model-art/1.0'}), timeout=120).read())
    im = Image.open(p).convert('RGB'); W, H = im.size
    w = min(W * .96, H * .96 * .8) * zoom; h = w / .8
    x0 = min(max(cx * W - w / 2, 0), W - w); y0 = min(top * H, H - h)
    a = np.asarray(im.crop((int(x0), int(y0), int(x0 + w), int(y0 + h))).resize((208, 260), Image.LANCZOS)).astype(np.float32) / 255
    yy, xx = np.mgrid[0:260, 0:208]; edge = np.minimum.reduce([xx, yy, 207 - xx, 259 - yy]).astype(np.float32)
    a = a * (.55 + .45 * np.clip(edge / 14, 0, 1))[..., None] * (.9 + .1 * np.clip(1 - np.hypot(xx / 208 - .5, yy / 260 - .45), 0, 1))[..., None]
    return Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).convert('RGBA')


for i, spec in enumerate((('DP-14286-011',), ('DP320086',), ('DP-27908-001', .55), ('DP-18371-001',), ('DP-14286-001',), ('DP-16592-001', .45), ('DP151185',), ('DP164836',))):
    card(f'face{i}', portrait(*spec), flatn(8, 8, 150))

# scanned models, split into UV islands
dt = np.dtype([('p', '<i2', 3), ('e', 'u1', 2), ('n', 'i1', 4), ('uv', '<u2', 2)])
WANT = {'city': dict(lamp='klamp', bench='kbench', hydrant='hydrant', utility='utility', bin='bin', bag='bag', ac='ac', barrier='barrier', crate='kcrate', barrel='barrel', shutter='shutter'),
        'hotel': dict(armchair='karmchair', chair='kchair', sofa='ksofa', ottoman='ottoman', side='kside', console='kconsole', plant='plant', case='kcase', bust='bust', vase='vase', clock='kclock', cabinet='kcabinet'),
        'snow': dict(crate='lcrate', mcrate='mcrate', jerry='jerry', shelf='shelf', desk='kdesk', radio='radio', cart='cart', lamp='hlamp', wlamp='wlamp', rock='rock', wheel='wheelchair')}
models = {}; ksizes = {}
for k, want in WANT.items():
    A, N, m, b = kits[k]; W, H = A.size
    for src, name in want.items():
        d = m['m'][src]; v = arr(b, d['v'], 'u1').view(dt).copy(); idx = arr(b, d['i'], '<u2').astype(int)
        T = idx.reshape(-1, 3); uv = v['uv'] / 65535 * [W, H]
        # group triangles whose uv boxes touch on a coarse grid
        G = 8; occ = np.zeros((H // G + 2, W // G + 2), bool); cells = []
        for t in T:
            lo = (uv[t].min(0) // G).astype(int); hi = (uv[t].max(0) // G).astype(int); occ[lo[1]:hi[1] + 1, lo[0]:hi[0] + 1] = True; cells.append(lo)
        lab, nl = ndimage.label(ndimage.binary_dilation(occ, iterations=1))
        tl = np.array([lab[c[1], c[0]] for c in cells])
        outv, outi, base = [], [], 0
        M = dict(sc=d['sc'], parts=[]); models[name] = M; ksizes[name] = OLD_KIT[k]['models'][src]
        for L in range(1, nl + 1):
            tt = T[tl == L]
            if not len(tt): continue
            used, inv = np.unique(tt, return_inverse=True); vv = v[used].copy(); u = uv[used]
            x0, y0 = np.floor(u.min(0)).astype(int) - 2; x1, y1 = np.ceil(u.max(0)).astype(int) + 2
            x0, y0, x1, y1 = max(x0, 0), max(y0, 0), min(x1, W), min(y1, H)
            sc = .75 if max(x1 - x0, y1 - y0) > 200 else 1.0
            img = A.crop((x0, y0, x1, y1)); nn = N.crop((x0, y0, x1, y1))
            if sc != 1: sz = (int(img.width * sc), int(img.height * sc)); img = img.resize(sz, Image.LANCZOS); nn = nn.resize(sz)
            rel = (u - [x0, y0]) / [x1 - x0, y1 - y0]
            M['parts'].append((vv, inv.reshape(-1, 3) + base)); base += len(vv)
            def cb(r, vv=vv, rel=rel): vv['uv'] = np.round(np.stack([r[0] + rel[:, 0] * (r[2] - r[0]), r[1] + rel[:, 1] * (r[3] - r[1])], 1) * 65535)
            pieces.append(dict(img=img, nrm=nn, cb=cb))

# shelf packing
AW, PAD = 2048, 4
pieces.sort(key=lambda p: -p['img'].height)
x = y = rowh = 0
for p in pieces:
    w, h = p['img'].size
    if x + w + PAD * 2 > AW: x = 0; y += rowh; rowh = 0
    p['at'] = (x + PAD, y + PAD); x += w + PAD * 2; rowh = max(rowh, h + PAD * 2)
AH = int(math.ceil((y + rowh) / 64) * 64); print('atlas', AW, AH)
atlas = np.zeros((AH, AW, 4), np.uint8); natlas = np.zeros((AH, AW, 3), np.uint8); natlas[:] = (128, 128, 200)
for p in pieces:
    a = np.asarray(p['img']).copy(); n = np.asarray(p['nrm'])
    solid = a[..., 3] > 100
    if solid.any() and not solid.all():  # bleed colour under the cut-out
        ii = ndimage.distance_transform_edt(~solid, return_distances=False, return_indices=True); a[..., :3] = a[..., :3][ii[0], ii[1]]
    X, Y = p['at']; h, w = a.shape[:2]
    atlas[Y - PAD:Y + h + PAD, X - PAD:X + w + PAD] = np.pad(a, ((PAD, PAD), (PAD, PAD), (0, 0)), mode='edge')
    natlas[Y - PAD:Y + h + PAD, X - PAD:X + w + PAD] = np.pad(n, ((PAD, PAD), (PAD, PAD), (0, 0)), mode='edge')
    p['cb']([round(X / AW, 5), round(Y / AH, 5), round((X + w) / AW, 5), round((Y + h) / AH, 5)])
Image.fromarray(atlas).save(ASSETS + '/kit/world.webp', quality=82, exact=True, method=5)
Image.fromarray(natlas).resize((AW // 2, AH // 2), Image.BILINEAR).save(ASSETS + '/kit/world_n.webp', quality=80, method=5)
pk = Pack(); meta = {}
for name, M in models.items():
    v = np.concatenate([p[0] for p in M['parts']]); i = np.concatenate([p[1] for p in M['parts']]).ravel()
    meta[name] = dict(sc=M['sc'], n=len(v), v=pk.add(v.view('u1').ravel()), i=pk.add(i, '<u2'))
pk.write(ASSETS + '/kit/world.bin', dict(m=meta))

# ---------------------------------------------------------------- manifest
env = {k: dict(v) for k, v in OLD_ENV.items()}
env['hotel'].pop('vr', None); env['snow'].pop('pr', None)
env.update(json.load(open(WORK + '/envs.json')))
bots = {}
for f in sorted(glob.glob(ASSETS + '/bot/*.bin')):
    m, _ = read(f); bots[os.path.basename(f)[:-4]] = dict(hi=m['hi'], lo=m['lo'], g=list(m.get('groups', {})), h=int(m['human']))
J = lambda o: json.dumps(o, separators=(',', ':'))
open(GAME + '/js/gfx/manifest.js', 'w').write(
    '// Generated by tests/service-model/art/atlas.py: light probes, atlas layout and model bounds.\n'
    f'export const ENVS = {J(env)};\nexport const KITS = {J(dict(world=dict(cards=cards, models=ksizes)))};\n'
    f'export const PROPS = {J(sizes)};\nexport const BOTS = {J(bots)};\n')
