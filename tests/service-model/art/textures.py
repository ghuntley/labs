"""Bakes CC0 Poly Haven scans and light probes, plus a few painted surfaces,
into the formats read by js/gfx/render.js."""
import os, sys, json, math, random, subprocess
from urllib import request
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage
from pack import ASSETS, WORK, GAME

CACHE = os.path.join(WORK, 'ph'); os.makedirs(CACHE, exist_ok=True)


def get(url, name):
    p = os.path.join(CACHE, name)
    if not os.path.exists(p) or os.path.getsize(p) < 50:
        for i in range(4):
            try: d = request.urlopen(request.Request(url, headers={'User-Agent': 'service-model-art/1.0'}), timeout=120).read(); break
            except Exception:
                if i == 3: raise
        open(p, 'wb').write(d)
    return p


def files(a): return json.load(open(get(f'https://api.polyhaven.com/files/{a}', a + '.json')))
def lin(c): return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
def srgb(c): c = np.clip(c, 0, 1); return np.where(c <= .0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - .055)
def u8(a): return (np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)


def save(name, alb, nrm, rough, size=768, raw=False, chroma=.25, gain=1.0, contrast=1.0, tint=None, bump=1.0):
    """alb in sRGB 0..1, nrm in -1..1 (OpenGL), rough 0..1."""
    L = lin(alb)
    if contrast != 1.0:
        m = L.reshape(-1, 3).mean(0); L = m * (np.maximum(L, 1e-4) / m) ** contrast
    if tint: L = L * np.array(tint)
    if not raw:
        lum = (L * [.2126, .7152, .0722]).sum(-1, keepdims=True)
        L = lum + (L - lum) * chroma
        L = L / L.reshape(-1, 3).mean(0) * .25 if chroma < .5 else L / lum.mean() * .25
        L = L * gain
    Image.fromarray(u8(srgb(L))).resize((size, size), Image.LANCZOS).save(f'{ASSETS}/mat/{name}.webp', quality=75, method=5)
    nrm = nrm * bump
    d = np.dstack([nrm[..., 0] * .5 + .5, nrm[..., 1] * .5 + .5, rough])
    Image.fromarray(u8(d)).resize((512, 512), Image.LANCZOS).save(f'{ASSETS}/mat/{name}_n.webp', quality=80, method=5)


def load(p, n=1024): return np.asarray(Image.open(p).convert('RGB').resize((n, n), Image.LANCZOS)).astype(np.float32) / 255


SCANS = {  # name: (asset, options)
    'grass': ('leafy_grass', dict(chroma=.8, size=768, tint=(.8, 1.15, .7))),
    'drygrass': ('withered_grass', dict(chroma=.8, size=768, tint=(.85, 1.1, .75))),
    'dirt': ('dry_ground_rocks', dict(chroma=.6, size=768, contrast=.8)),
    'cracks': ('mud_cracked_dry_03', dict(chroma=.6, size=768, contrast=.6, bump=.7)),
    'gravel': ('gravel_floor', {}),
    'leaves': ('forest_leaves_02', dict(chroma=.8, size=768)),
    'rust': ('rust_coarse_01', dict(chroma=.8, size=512)),
    'corrust': ('rusty_corrugated_iron', dict(chroma=.6, size=512, contrast=.7)),
    'bark': ('bark_brown_02', dict(size=512)),
    'tiles': ('long_white_tiles', dict(size=512)),
    'lino': ('terrazzo_tiles', dict(size=512, contrast=.7)),
    'castle': ('medieval_blocks_03', dict(contrast=.7, bump=.8)),
    'flag': ('large_grey_tiles', dict(contrast=.8, bump=.8)),
    'slate': ('roof_slates_03', dict(size=512)),
    'panelw': ('dark_paneled_wood', dict(size=512, contrast=.7)),
    'boards': ('wood_floor_worn', dict(size=512, contrast=.6)),
    'grate': ('metal_grate_rusty', dict(size=512)),
    'debris': ('concrete_debris', {}),
    'road': ('worn_asphalt', {}),
    'mossbrick': ('mossy_brick', dict(chroma=.6, size=512, contrast=.6)),
    'cliff': ('cliff_side', {}),
    'thatch': ('thatch_roof_angled', dict(size=512)),
    'peel': ('worn_cracked_plaster', dict(size=512, contrast=.55)),
    'ash': ('burned_ground_01', dict(chroma=.5, size=768, contrast=.6, bump=.8)),
    'redbrick': ('red_brick_03', dict(chroma=.8, size=512, contrast=.7)),
    'cracked': ('concrete_floor_damaged_01', dict(contrast=.8)),
    'cfloor': ('hangar_concrete_floor', dict(contrast=.6)),
    'plaster': ('beige_wall_001', dict(size=512)),
    'checker': ('floor_tiles_08', dict(size=512, contrast=.8)),
}


def scan(name):
    a, o = SCANS[name]; f = files(a)
    def pick(*ks):
        for k in ks:
            for kk in f:
                if kk.lower() == k.lower() and '1k' in f[kk]:
                    e = f[kk]['1k']; x = e.get('jpg') or e.get('png')
                    return get(x['url'], os.path.basename(x['url']))
    alb = load(pick('Diffuse', 'diff', 'col_1', 'col1'))
    nrm = load(pick('nor_gl')) * 2 - 1
    r = pick('Rough'); arm = pick('arm')
    rough = load(r)[..., 0] if r else load(arm)[..., 1] if arm else np.full(alb.shape[:2], .8)
    if arm: alb = srgb(lin(alb) * (.4 + .6 * load(arm)[..., :1]))
    save(name, alb, nrm, rough, **o); print('scan', name, flush=True)


# ------------------------------------------------------------ painted
def noise(n, f, seed, oct=4):
    rng = np.random.default_rng(seed); acc = np.zeros((n, n)); a = 1
    for _ in range(oct):
        g = rng.random((f, f)); x = np.arange(n) / n * f; i = x.astype(int); t = x - i; t = t * t * (3 - 2 * t); j = (i + 1) % f
        acc += a * ((g[i][:, i] * (1 - t) + g[i][:, j] * t) * (1 - t)[:, None] + (g[j][:, i] * (1 - t) + g[j][:, j] * t) * t[:, None]); a *= .5; f *= 2
    return (acc - acc.min()) / (acc.max() - acc.min())


def hnorm(h, k=4):
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k
    n = np.dstack([-gx, gy, np.ones_like(h)]); return n / np.linalg.norm(n, axis=-1, keepdims=True)


def books():
    """Rows of shelved spines, 2 m square."""
    N = 1024; R = random.Random(5)
    im = Image.new('RGB', (N, N), (14, 10, 8)); d = ImageDraw.Draw(im)
    hm = Image.new('L', (N, N), 0); hd = ImageDraw.Draw(hm)
    pal = [(92, 30, 26), (34, 58, 44), (36, 44, 74), (110, 78, 44), (60, 42, 30), (130, 112, 80), (70, 30, 50), (40, 70, 76), (150, 140, 120), (28, 26, 26)]
    rows = 5; rh = N // rows
    for r in range(rows):
        y1 = (r + 1) * rh - 16; x = 0
        while x < N - 8:
            w = R.randint(12, 34); w = min(w, N - x); h = R.randint(int(rh * .62), rh - 26)
            c = R.choice(pal); k = R.uniform(.7, 1.25); c = tuple(int(min(255, v * k)) for v in c)
            for i in range(w):
                s = math.sin((i + .5) / w * math.pi); cc = tuple(int(v * (.45 + .65 * s)) for v in c)
                d.line([(x + i, y1 - h), (x + i, y1)], fill=cc); hd.line([(x + i, y1 - h), (x + i, y1)], fill=int(90 + 120 * s))
            g = (170, 135, 70)
            for b in R.sample([.08, .14, .3, .7, .86, .92], R.randint(1, 4)):
                yy = int(y1 - h * b); d.rectangle([x + 2, yy, x + w - 3, yy + 2], fill=g)
            if R.random() < .4 and w > 16: d.rectangle([x + 4, y1 - h * .8, x + w - 5, y1 - h * .65], fill=R.choice([(20, 18, 16), (150, 130, 100), (110, 30, 25)]))
            x += w + (R.randint(10, 40) if R.random() < .03 else 1)
        d.rectangle([0, y1, N, y1 + 16 + 5], fill=(70, 44, 28)); d.line([(0, y1 + 1), (N, y1 + 1)], fill=(110, 74, 48), width=2)
        hd.rectangle([0, y1, N, y1 + 21], fill=255)
    a = np.asarray(im).astype(np.float32) / 255 * (.8 + .4 * noise(N, 16, 3))[..., None]
    h = ndimage.gaussian_filter(np.asarray(hm).astype(np.float32) / 255, 1.5)
    save('books', a, hnorm(h, 6), .55 + .3 * (h < .3), raw=True)


def junk():
    """A heap of weathered scrap, 6 m square."""
    N = 1024; R = random.Random(9)
    im = Image.new('RGB', (N, N), (26, 23, 21)); d = ImageDraw.Draw(im); hm = Image.new('L', (N, N), 10); hd = ImageDraw.Draw(hm)
    rm = Image.new('L', (N, N), 230); rd = ImageDraw.Draw(rm)
    pal = [(104, 66, 44), (84, 78, 72), (112, 104, 92), (66, 74, 78), (116, 96, 62), (72, 80, 68), (128, 126, 120), (96, 52, 44), (54, 52, 50), (90, 60, 40)]
    sc = lambda c, k: tuple(int(max(0, min(255, v * k))) for v in c)
    M = 1500
    for i in range(M):
        x, y = R.uniform(0, N), R.uniform(0, N); big = R.random() ** 2
        w, h = 14 + big * 120 + R.uniform(0, 20), 10 + big * 80 + R.uniform(0, 14); a = R.uniform(0, 6.28)
        c = sc(R.choice(pal), (.45 + .7 * i / M) * R.uniform(.8, 1.15)); hv = int(30 + 200 * i / M); rv = R.choice([110, 150, 200, 220, 230])
        kind = R.random(); ca, sa = math.cos(a), math.sin(a)
        jit = [R.uniform(-.15, .15) for _ in range(8)]; ribs = R.random() < .4; holes = R.random() < .3; t = R.randint(4, 12)
        for ox in (-N, 0, N):
            for oy in (-N, 0, N):
                X, Y = x + ox, y + oy
                if not (-260 < X < N + 260 and -260 < Y < N + 260): continue
                T = lambda u, v: (X + ca * u - sa * v, Y + sa * u + ca * v)
                if kind < .6:
                    P = [T(u * w / 2 * (1 + jit[q]), v * h / 2 * (1 + jit[q + 4])) for q, (u, v) in enumerate(((-1, -1), (1, -1), (1, 1), (-1, 1)))]
                    d.polygon([(p[0] + 4, p[1] + 5) for p in P], fill=(14, 12, 11))
                    d.polygon(P, fill=c); hd.polygon(P, fill=hv); rd.polygon(P, fill=rv)
                    d.polygon([P[0], P[1], T(w * .1, h * .1)], fill=sc(c, 1.15)); hd.polygon([P[0], P[1], T(w * .1, h * .1)], fill=min(255, hv + 12))
                    d.line([P[3], P[0], P[1]], fill=sc(c, 1.35), width=2); d.line([P[1], P[2], P[3]], fill=sc(c, .55), width=2)
                    if ribs:
                        for s in range(-int(w / 2) + 6, int(w / 2) - 4, 8):
                            q = [T(s, -h / 2 + 5), T(s, h / 2 - 5)]; d.line(q, fill=sc(c, .7), width=3); hd.line(q, fill=hv - 14, width=3)
                    elif holes:
                        for s in (-.3, 0, .3):
                            px, py = T(s * w, 0); rr = max(2, h * .12); d.ellipse([px - rr, py - rr, px + rr, py + rr], fill=(16, 14, 13)); hd.ellipse([px - rr, py - rr, px + rr, py + rr], fill=hv - 25)
                elif kind < .72:
                    r = w / 3; tyre = ribs
                    cc = (34, 33, 32) if tyre else c
                    d.ellipse([X - r + 4, Y - r + 5, X + r + 4, Y + r + 5], fill=(14, 12, 11))
                    d.ellipse([X - r, Y - r, X + r, Y + r], fill=cc); d.arc([X - r, Y - r, X + r, Y + r], 180, 300, fill=sc(cc, 1.5), width=3)
                    d.ellipse([X - r * .5, Y - r * .5, X + r * .5, Y + r * .5], fill=sc(c, .5) if not tyre else (70, 66, 62))
                    hd.ellipse([X - r, Y - r, X + r, Y + r], fill=hv); hd.ellipse([X - r * .5, Y - r * .5, X + r * .5, Y + r * .5], fill=hv - 30); rd.ellipse([X - r, Y - r, X + r, Y + r], fill=230 if tyre else rv)
                else:
                    L = w * 1.8 + 30; q = [T(0, 0), T(L, 0)]
                    d.line([(p[0] + 4, p[1] + 5) for p in q], fill=(14, 12, 11), width=t)
                    d.line(q, fill=sc(c, .8), width=t); d.line([(p[0] - 1, p[1] - 1) for p in q], fill=sc(c, 1.25), width=max(1, t // 3)); hd.line(q, fill=hv, width=t); rd.line(q, fill=rv, width=t)
    a = np.asarray(im).astype(np.float32) / 255
    n1 = noise(N, 6, 4, 5)[..., None]; n2 = noise(N, 48, 8, 3)[..., None]; n3 = noise(N, 200, 3, 2)[..., None]
    rust = np.array([.33, .2, .12]) * (.6 + .8 * n2)
    a = a * (.75 + .4 * n2) * (.85 + .3 * n3); m = np.clip((n1 - .4) * 2.5, 0, .6); a = a * (1 - m) + rust * m * (.5 + a.mean(-1, keepdims=True) * 2)
    h = ndimage.gaussian_filter(np.asarray(hm).astype(np.float32) / 255, 1.5, mode='wrap')
    ao = np.clip(1 + (h - ndimage.gaussian_filter(h, 10, mode='wrap')) * 5, .35, 1.15)[..., None]
    rough = np.clip(np.asarray(rm).astype(np.float32) / 255 + m[..., 0] * .5, 0, 1)
    save('junk', a * ao * 1.15, hnorm(h + n2[..., 0] * .04, 12), rough, 1024, raw=True)


def racks():
    """Server racks."""
    N = 512; R = random.Random(2); im = Image.new('RGB', (N, N), (18, 20, 24)); d = ImageDraw.Draw(im); hm = Image.new('L', (N, N), 60); hd = ImageDraw.Draw(hm)
    for c in range(2):
        y = 6; x0 = c * 256 + 14
        d.rectangle([c * 256, 0, c * 256 + 10, N], fill=(50, 52, 56)); hd.rectangle([c * 256, 0, c * 256 + 10, N], fill=255)
        while y < N - 20:
            h = R.choice([14, 14, 28, 42]); h = min(h, N - 6 - y); g = R.randint(30, 70)
            d.rectangle([x0, y, x0 + 228, y + h - 2], fill=(g, g + 2, g + 6)); hd.rectangle([x0, y, x0 + 228, y + h - 2], fill=180)
            for i in range(x0 + 30, x0 + 200, 8): d.rectangle([i, y + 4, i + 4, y + h - 6], fill=(10, 10, 12))
            for i in range(3): d.rectangle([x0 + 6 + i * 7, y + 5, x0 + 9 + i * 7, y + 8], fill=R.choice([(80, 255, 120), (80, 180, 255), (255, 170, 40), (40, 40, 40)]))
            y += h
    a = np.asarray(im).astype(np.float32) / 255; h = ndimage.gaussian_filter(np.asarray(hm).astype(np.float32) / 255, 1)
    save('racks', a, hnorm(h, 4), np.full((N, N), .4), 512, raw=True)


def binary():
    """Columns of zeros and ones."""
    from PIL import ImageFont
    N = 512; im = Image.new('RGB', (N, N), (6, 10, 12)); d = ImageDraw.Draw(im); R = random.Random(1)
    f = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf', 26)
    for j in range(16):
        for i in range(16):
            v = R.randint(90, 255); d.text((i * 32 + 8, j * 32 + 2), R.choice('01'), font=f, fill=(v // 2, v, v * 3 // 4))
    save('binary', np.asarray(im).astype(np.float32) / 255, hnorm(np.zeros((N, N))), np.full((N, N), .3), 512, raw=True)


def damask():
    """Tone-on-tone damask wallpaper: ogee lattice with mirrored foliage."""
    N = 1024; C = 512
    cell = Image.new('L', (C, C), 0); d = ImageDraw.Draw(cell)
    def leaf(x, y, ang, L, W, v=255):
        P = []
        for s in (1, -1):
            for i in (range(13) if s > 0 else range(12, -1, -1)):
                t = i / 12; w = W * math.sin(math.pi * t) ** .8 * (1 + .18 * math.sin(t * 18)); b = .25 * L * t * t
                u, q = t * L, s * w + b
                P.append((x + math.cos(ang) * u - math.sin(ang) * q, y + math.sin(ang) * u + math.cos(ang) * q))
        d.polygon(P, fill=v)
    cx, cy = C / 2, C / 2
    # ogee frame
    for s in (-1, 1):
        for o in (0, 14):
            P = [(cx + s * (C / 2 - o) * (.5 - .5 * math.cos(2 * math.pi * i / 64)) ** .8, i / 64 * C) for i in range(65)]
            d.line(P, fill=255, width=7 if not o else 3)
    # half motif, mirrored
    d.line([(cx, 90), (cx, 430)], fill=255, width=6)
    leaf(cx, 200, -math.pi / 2, 110, 22)
    for k, (y, a, L, W) in enumerate(((170, -.9, 70, 14), (215, -.45, 105, 20), (270, -.1, 120, 22), (320, .3, 105, 20), (370, .7, 80, 15))):
        leaf(cx, y + 30, a, L, W); leaf(cx, y + 30, a, L * .7, W * .3, 90)
    for i in range(7):
        a = -math.pi / 2 + i * math.pi / 6; leaf(cx, 270, a, 62, 15); leaf(cx, 270, a, 40, 4, 60)
    d.ellipse([cx - 16, 254, cx + 16, 286], fill=255); d.ellipse([cx - 7, 263, cx + 7, 277], fill=60)
    for y, r in ((380, 26), (150, 16)):
        d.arc([cx + 10, y - r, cx + 10 + 2 * r, y + r], 90, 400, fill=255, width=6)
    leaf(cx, 400, math.pi / 2 - .5, 50, 10)
    m = np.asarray(cell).astype(np.float32) / 255; m[:, :C // 2] = m[:, :C // 2 - 1:-1]
    big = np.tile(m, (2, 2)); big[:, C:] = np.roll(big[:, C:], C // 2, 0)
    big = ndimage.gaussian_filter(big, 1.6, mode='wrap')
    n = noise(N, 128, 3, 2); w = noise(N, 4, 8, 3)
    a = (.5 + .09 * big) * (.95 + .1 * n) * (.94 + .12 * w)
    save('damask', np.dstack([a] * 3), hnorm(big * .5 + n * .2, 3), .75 - .25 * big, 768)


def persian():
    """A whole woven rug: borders, field and medallion. Mapped once across each rug."""
    N = 1024; y, x = (np.mgrid[0:N, 0:N] + .5) / N
    e = np.minimum(np.minimum(x, 1 - x), np.minimum(y, 1 - y))
    along = np.where(np.minimum(x, 1 - x) < np.minimum(y, 1 - y), y, x)
    red, navy, gold, ivory, teal, dark = [np.array(c) / 255 for c in ((100, 40, 34), (40, 44, 60), (132, 104, 68), (140, 128, 106), (58, 76, 74), (62, 28, 26))]
    c = np.ones((N, N, 3)) * red
    u, v = (x - .5) * 2, (y - .5) * 2
    # field lattice
    g = 12; fu, fv = ((u + v) * g) % 1 - .5, ((u - v) * g) % 1 - .5
    fr = np.hypot(fu, fv); fa = np.arctan2(fv, fu)
    c[(np.abs(fu) > .47) | (np.abs(fv) > .47)] = red * .8
    c[fr < .2 + .07 * np.cos(fa * 6)] = red * .5 + navy * .5; c[fr < .08] = gold * .8
    c[(np.abs(fu) + np.abs(fv)) > .86] = gold * .7
    # spandrels and medallion
    def med(r, a, R):
        k = r / (R * (1 + .07 * np.cos(a * 12)))
        for lim, col in ((1.08, ivory), (1.03, navy), (.8, gold), (.76, red), (.5, teal), (.3, ivory), (.24, navy), (.1, gold)): c[k < lim] = col
        c[(k > .82) & (k < 1) & (np.cos(a * 24) > .6) & (np.abs(k - .91) < .05)] = gold
        c[(k > .52) & (k < .74) & (np.abs(np.sin(a * 8)) < .25)] = navy
    for sx in (-.72, .72):
        for sy in (-.72, .72): med(np.hypot(u - sx, v - sy), np.arctan2(v - sy, u - sx), .3)
    for sy in (-.5, .5): med(np.hypot(u, v - sy), np.arctan2(v - sy, u), .09)
    med(np.hypot(u, v * .95), np.arctan2(v, u), .4)
    # borders
    b = e < .14; c[b] = navy
    t = (along * 14) % 1 - .5; s = (e - .075) * 14
    br = np.hypot(t, s); ba = np.arctan2(s, t)
    c[b & (br < .3 + .1 * np.cos(ba * 8))] = red; c[b & (br < .16)] = gold; c[b & (br < .07)] = ivory
    c[b & (np.abs(s - .3 * np.sin(along * 14 * math.pi)) < .04) & (br > .4)] = gold * .8
    for lo, hi, col in ((0, .012, dark), (.012, .02, gold), (.02, .035, red), (.035, .04, ivory), (.11, .115, ivory), (.115, .132, red), (.132, .14, gold)): c[(e >= lo) & (e < hi)] = col
    c[(((e > .02) & (e < .035)) | ((e > .115) & (e < .132))) & ((along * 80) % 1 < .4)] = ivory * .8
    n = noise(N, 256, 1, 2); w = noise(N, 4, 2, 4); ab = noise(N, 16, 5, 2).mean(1, keepdims=True)
    c = c * (.8 + .3 * n[..., None]) * (.82 + .3 * w[..., None]) * (.7 + .6 * ab[..., None])
    c = ndimage.gaussian_filter(c, (1.3, 1.3, 0))
    save('persian', c, hnorm(n, 2), np.full((N, N), .95), 1024, raw=True)


def carpet():
    """Low-pile office carpet in quarter-turned tiles."""
    N = 512; y, x = np.mgrid[0:N, 0:N]
    r = np.random.default_rng(4).random((N, N)); n = ndimage.gaussian_filter(r, .8, mode='wrap')
    q = ((x // 128 + y // 128) % 2).astype(float)
    st = ndimage.gaussian_filter(r, (6, .6), mode='wrap'); st = np.where(q > 0, st, st.T)
    w = noise(N, 4, 6, 3)
    a = .5 * (1 + (n - .5) * .5 + (st - .5) * 1.6 + (q - .5) * .06) * (.92 + .16 * w)
    save('carpet', np.dstack([a] * 3), hnorm(n + st, 2), np.full((N, N), .95), 512)


# ------------------------------------------------------------ probes
SKIES = {'day': 'kloofendal_48d_partly_cloudy_puresky', 'dusk': 'kloppenheim_06_puresky', 'waste': 'wasteland_clouds_puresky',
         'night': 'qwantani_moonrise_puresky', 'dawn': 'belfast_sunset_puresky', 'gold': 'evening_road_01_puresky', 'storm': 'farm_field_puresky'}
ROOMS = {'hall': 'reading_room', 'works': 'empty_warehouse_01', 'clinic': 'hospital_room', 'nave': 'small_cathedral', 'foundry': 'industrial_workshop_foundry'}


def hdr(a, res='2k'):
    f = files(a)['hdri'][res]['hdr']; p = get(f['url'], os.path.basename(f['url']))
    w, h = (2048, 1024) if res == '2k' else (1024, 512)
    raw = subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', p, '-f', 'rawvideo', '-pix_fmt', 'gbrpf32le', '-'], capture_output=True, check=True).stdout
    g, b, r = np.frombuffer(raw, '<f4').reshape(3, h, w)
    return np.dstack([r, g, b]).astype(np.float32)


def small(a, w, h): return np.dstack([np.asarray(Image.fromarray(a[..., i]).resize((w, h), Image.BOX)) for i in range(3)])


def sh(a):
    h, w, _ = a.shape
    th = (np.arange(h) + .5) / h * math.pi; ph = ((np.arange(w) + .5) / w - .5) * 2 * math.pi
    T, P = np.meshgrid(th, ph, indexing='ij')
    x, y, z = np.sin(T) * np.sin(P), np.cos(T), -np.sin(T) * np.cos(P)
    dw = np.sin(T) * (math.pi / h) * (2 * math.pi / w)
    B = [.282095 + 0 * x, .488603 * y, .488603 * z, .488603 * x, 1.092548 * x * y, 1.092548 * y * z, .315392 * (3 * z * z - 1), 1.092548 * x * z, .546274 * (x * x - y * y)]
    K = [1, 2 / 3, 2 / 3, 2 / 3, .25, .25, .25, .25, .25]  # cosine convolution / pi
    return [[round(float(v), 4) for v in (a * (b * dw)[..., None]).sum((0, 1)) * k] for b, k in zip(B, K)]


def enc(a, r): return u8((np.clip(a / r, 0, 1)) ** (1 / 2.4))


def probe(item):
    name, a, sky = item
    img = hdr(a, '2k' if sky else '1k'); h, w, _ = img.shape
    lum = (img * [.2126, .7152, .0722]).sum(-1)
    out = {}
    if sky:
        top = lum[:int(h * .49)]; j, i = np.unravel_index(np.argmax(ndimage.uniform_filter(top, 9)), top.shape)
        med = np.median(top); img = img / med * .4
        # roll the highlights off so the disc and its halo keep their shape
        l2 = (img * [.2126, .7152, .0722]).sum(-1, keepdims=True) + 1e-5
        img = img * np.where(l2 > 1, (1 + np.log(np.maximum(l2, 1)) * .9) / l2, 1)
        th = (j + .5) / h * math.pi; ph = ((i + .5) / w - .5) * 2 * math.pi
        out['sun'] = [round(math.sin(th) * math.sin(ph), 3), round(math.cos(th), 3), round(-math.sin(th) * math.cos(ph), 3)]
        hor = img[int(h * .46):int(h * .5)].reshape(-1, 3).mean(0)
        img[h // 2:] = hor * .35
        sr = float(min(5, np.percentile(img[:h // 2], 99.95)))
        S = img[:int(round(h * .56))]
        Image.fromarray(enc(S, sr)).save(f'{ASSETS}/env/{name}_s.webp', quality=88, method=6); out['sr'] = round(sr, 3)
        e = small(np.minimum(img, 3), 512, 256)
    else:
        img = img / np.median(lum) * .3
        img = np.minimum(img, 12)
        img = img / ((img * [.2126, .7152, .0722]).sum(-1).mean()) * .3
        e = small(img, 512, 256); hor = e[110:140].reshape(-1, 3).mean(0)
    er = float(min(16, np.percentile(e, 99.8)))
    Image.fromarray(enc(e, er)).save(f'{ASSETS}/env/{name}_e.webp', quality=85, method=6)
    out.update(sh=sh(small(e, 128, 64)), er=round(er, 3), hor=[round(float(v), 3) for v in hor])
    print('probe', name, out.get('sun'), out['sh'][0], flush=True)
    return name, out


if __name__ == '__main__':
    what = sys.argv[1:] or ['scans', 'paint', 'env']
    PAINT = {f.__name__: f for f in (books, junk, racks, binary, persian, damask, carpet)}
    for w in what:
        if w in PAINT: PAINT[w]()
    with ThreadPoolExecutor(6) as ex: list(ex.map(scan, [w for w in what if w in SCANS]))
    if 'scans' in what:
        with ThreadPoolExecutor(6) as ex: list(ex.map(scan, SCANS))
    if 'paint' in what:
        for f in PAINT.values(): f()
    if 'env' in what:
        with ThreadPoolExecutor(4) as ex: E = dict(ex.map(probe, [(k, v, 1) for k, v in SKIES.items()] + [(k, v, 0) for k, v in ROOMS.items()]))
        json.dump(E, open(os.path.join(WORK, 'envs.json'), 'w'))
