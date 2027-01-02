# Builds the foliage atlas from scanned CC0 leaves and the rendered impostors.
#   python foliage.py <cards dir>
import sys, os, json, math, glob, random
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage
from common import CACHE, GAME, out
from meshio import dilate

cards = sys.argv[1]
R = random.Random(11)


def cutouts(diff, alpha, min_area=800):
    c = Image.open(glob.glob(f'{CACHE}/ph/{diff}')[0]).convert('RGB'); a = Image.open(glob.glob(f'{CACHE}/ph/{alpha}')[0])
    a = np.asarray(a).astype(np.float32); a = a / a.max()
    if a.ndim == 3: a = a[..., 0]
    lab, n = ndimage.label(a > 0.4); res = []
    rgba = np.dstack([np.asarray(c), (a * 255).astype(np.uint8)])
    for i, sl in enumerate(ndimage.find_objects(lab)):
        if (lab[sl] == i + 1).sum() < min_area: continue
        piece = rgba[sl].copy(); piece[..., 3] = piece[..., 3] * ndimage.binary_dilation(lab[sl] == i + 1, iterations=3)
        res.append(Image.fromarray(piece))
    return res


def tint(im, k=1.0, hue=(1, 1, 1)):
    a = np.asarray(im).astype(np.float32); a[..., :3] *= np.array(hue) * k
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))


def safe(dst, im, x, y, ang, size, k=1.0, hue=(1, 1, 1)):
    s = size / im.height; im = tint(im.resize((max(2, int(im.width * s)), max(2, int(size))), Image.BILINEAR), k, hue)
    D = int(size * 2 + 4); pad = Image.new('RGBA', (D, D)); pad.paste(im, (D // 2 - im.width // 2, D // 2 - im.height))
    pad = pad.rotate(-math.degrees(ang), resample=Image.BILINEAR)
    layer = Image.new('RGBA', dst.size); layer.paste(pad, (int(x - D // 2), int(y - D // 2))); dst.alpha_composite(layer)


leaves = [l for l in cutouts('island_tree_02/textures/*leaves_diff*', 'island_tree_02/*alpha*') if l.height > l.width * 1.5]
twigs = sorted([t for t in cutouts('fir_sapling_medium/textures/*twigs_diff*', 'fir_sapling_medium/*alpha*', 3000) if 0.5 < t.width / t.height < 1.6], key=lambda t: -t.width * t.height)[:4]
print(len(leaves), 'leaves', len(twigs), 'twigs')


def cluster(S=512, n=150, leaf=70, hue=(1, 1, 1), seed=0):
    r = random.Random(seed); im = Image.new('RGBA', (S, S)); d = ImageDraw.Draw(im)
    tips = []
    def branch(x, y, a, L, w, depth):
        x2, y2 = x + math.sin(a) * L, y - math.cos(a) * L
        d.line([(x, y), (x2, y2)], fill=(70, 55, 40, 255), width=max(1, int(w)))
        if depth == 0 or L < S * 0.06: tips.append((x2, y2, a)); return
        for _ in range(3): branch(x2, y2, a + r.uniform(-0.8, 0.8), L * 0.68, w * 0.65, depth - 1)
        tips.append((x2, y2, a))
    for a0 in (-0.9, -0.45, 0, 0.45, 0.9): branch(S / 2, S * 0.8, a0, S * 0.17, 6, 3)
    d.line([(S / 2, S), (S / 2, S * 0.8)], fill=(70, 55, 40, 255), width=8)
    for i in range(n):
        th, rad = r.uniform(0, 6.283), S * 0.36 * math.sqrt(r.random())
        x, y = S / 2 + math.cos(th) * rad, S * 0.47 + math.sin(th) * rad * 0.92
        ang = th + 1.57 + r.uniform(-1.1, 1.1) if rad > S * 0.2 else r.uniform(0, 6.283)
        safe(im, r.choice(leaves), x, y, ang, leaf * r.uniform(0.7, 1.2), 0.5 + 0.6 * i / n, hue)
    return im


def bough(S=512, seed=0):
    r = random.Random(seed); im = Image.new('RGBA', (S, S)); d = ImageDraw.Draw(im)
    d.line([(S / 2, S), (S / 2, S * 0.1)], fill=(60, 45, 35, 255), width=8)
    for i in range(46):
        t = i / 46; y = S * (0.95 - t * 0.8); side = 1 if i % 2 else -1
        safe(im, r.choice(twigs), S / 2, y, side * r.uniform(0.5, 1.1) * (1 - t * 0.5), S * (0.42 - 0.25 * t) * r.uniform(0.8, 1.1), r.uniform(0.8, 1.3))
    safe(im, twigs[0], S / 2, S * 0.3, 0, S * 0.28, 1.2)
    return im


def grass(S=512, n=160, tall=0.9, hue=(1, 1, 1), seed=0, wide=1.0):
    r = random.Random(seed); K = 2; im = Image.new('RGBA', (S * K, S * K)); d = ImageDraw.Draw(im); W = S * K
    for i in range(n):
        x0 = W / 2 + r.gauss(0, W * 0.12); x0 = min(max(x0, W * 0.2), W * 0.8)
        h = W * tall * r.uniform(0.35, 1.0) * (1 - abs(x0 / W - 0.5) * 1.3); bend = r.gauss((x0 / W - 0.5) * 0.9, 0.22) * h
        bend = min(max(bend, W * 0.03 - x0), W * 0.97 - x0)
        w = W * 0.011 * wide * r.uniform(0.7, 1.4); depth = 0.55 + 0.5 * i / n
        base = np.array([r.uniform(70, 110), r.uniform(105, 135), r.uniform(35, 60)]) * hue
        if r.random() < 0.15: base = np.array([150, 140, 85]) * hue
        pts = []
        for j in range(9):
            t = j / 8; pts.append((x0 + bend * t * t, W - h * t * (1 - 0.15 * abs(bend) / h * t), w * (1 - t) + 0.5))
        for j in range(8):
            (ax, ay, aw), (bx, by, bw) = pts[j], pts[j + 1]; k = depth * (0.45 + 0.75 * j / 8)
            d.polygon([(ax - aw, ay), (ax + aw, ay), (bx + bw, by), (bx - bw, by)], fill=tuple(int(min(255, c * k)) for c in base) + (255,))
    return im.resize((S, S), Image.LANCZOS)


def card(n):
    im = Image.open(f'{cards}/{n}.png').convert('RGBA'); return im.crop(im.getbbox())


def fuller(n, cl, count, S=768, seed=0, scale=0.3, crown=0.6):
    """Thicken a sparse impostor crown with leaf clusters."""
    r = random.Random(seed); src = card(n); k = (S * 0.8) / max(src.size); src = src.resize((int(src.width * k), int(src.height * k)), Image.LANCZOS)
    im = Image.new('RGBA', (S, S)); ox, oy = (S - src.width) // 2, S - src.height
    a = np.asarray(src).astype(np.float32); green = (a[..., 3] > 100) & (a[..., 1] > a[..., 0] * 1.02)
    ys, xs = np.nonzero(green[: int(src.height * crown)])
    ca = np.asarray(cl).astype(np.float32); gain = a[green][:, :3].mean(0) / ca[ca[..., 3] > 128][:, :3].mean(0)
    cl = tint(cl, 1.0, gain)
    back = Image.new('RGBA', (S, S))
    for i in range(count):
        j = r.randrange(len(xs)); c = cl.resize((int(S * scale * r.uniform(0.7, 1.1)),) * 2).rotate(r.uniform(0, 360))
        c = tint(c, (1.15 - 0.5 * ys[j] / src.height) * r.uniform(0.8, 1.1)); pos = (int(ox + xs[j] - c.width / 2), int(oy + ys[j] - c.height / 2))
        layer = Image.new('RGBA', (S, S)); layer.paste(c, pos); (back if i % 2 else im).alpha_composite(layer)
    back.alpha_composite(src); back.alpha_composite(im)
    return back.crop(back.getbbox())


def broadleaf(cl, S=768, seed=0):
    r = random.Random(seed); im = Image.new('RGBA', (S, S)); d = ImageDraw.Draw(im); tips = []
    def br(x, y, a, L, w, k):
        x2, y2 = x + math.sin(a) * L, y - math.cos(a) * L
        d.line([(x, y), (x2, y2)], fill=(78, 64, 52, 255), width=max(2, int(w)))
        d.line([(x - w * .2, y), (x2 - w * .2, y2)], fill=(110, 95, 80, 255), width=max(1, int(w * .3)))
        if k == 0: tips.append((x2, y2)); return
        for o in (-0.55, 0.05, 0.55): br(x2, y2, a * 0.8 + o + r.uniform(-.2, .2), L * 0.72, w * 0.62, k - 1)
    br(S / 2, S, 0, S * 0.3, 34, 3)
    for i in range(130):
        x, y = r.choice(tips); x += r.gauss(0, 30); y += r.gauss(0, 25)
        c = tint(cl.resize((int(S * r.uniform(0.13, 0.2)),) * 2).rotate(r.uniform(0, 360)), (1.25 - y / S) * r.uniform(0.8, 1.1))
        layer = Image.new('RGBA', (S, S)); layer.paste(c, (int(x - c.width / 2), int(y - c.height / 2))); im.alpha_composite(layer)
    return im.crop(im.getbbox())


def conifer(S=768, seed=0, b=None):
    r = random.Random(seed); W = int(S * 0.6); im = Image.new('RGBA', (W, S)); d = ImageDraw.Draw(im)
    d.polygon([(W / 2 - 9, S), (W / 2 + 9, S), (W / 2 + 1, 20), (W / 2 - 1, 20)], fill=(70, 52, 40, 255))
    small = b.resize((192, 192), Image.LANCZOS)
    for i in range(190):
        t = i / 190; y = S * (0.84 - t * 0.78); L = (W * 0.42) * (1 - t) ** 0.9 * r.uniform(0.7, 1.1) + 30
        side = r.choice([-1, 1]); front = r.random()
        safe(im, small, W / 2, y, side * (1.9 - t * 0.9) * (0.35 + 0.65 * front) + r.uniform(-.15, .15), L, 0.6 + 0.6 * (1 - front) * r.random() + 0.2 * t)
    return im


def frond(S=512):
    """A palm-like frond assembled from leaves."""
    im = Image.new('RGBA', (S, S)); d = ImageDraw.Draw(im)
    pts = [(S / 2 + math.sin(t * 2) * 20, S - t * S * 0.92) for t in np.linspace(0, 1, 30)]
    d.line(pts, fill=(90, 100, 50, 255), width=6)
    for i, (x, y) in enumerate(pts[4:]):
        t = i / 26
        for s in (-1, 1):
            L = S * 0.4 * math.sin(math.pi * (0.15 + t * 0.8)); a = s * (1.25 - t * 0.7)
            ex, ey = x + math.sin(a) * L, y - math.cos(a) * L + L * 0.25
            mx, my = (x + ex) / 2, (y + ey) / 2 - L * 0.08
            c = tuple(int(v * (0.8 + 0.3 * t) * R.uniform(0.85, 1.1)) for v in (70, 115, 45))
            d.polygon([(x, y), (mx, my - 9), (ex, ey), (mx, my + 9)], fill=c + (255,))
            d.line([(x, y), (mx, my), (ex, ey)], fill=tuple(min(255, v + 30) for v in c) + (255,), width=2)
    return im


cl1, cl2, cl3 = cluster(seed=1, n=320, leaf=62), cluster(seed=2, n=420, leaf=50, hue=(0.9, 1.0, 0.85)), cluster(seed=3, n=110, leaf=110, hue=(0.8, 1.05, 0.8))
b1 = bough(seed=4)
items = {
    'leaves': cl1, 'leaves2': cl2, 'broad': cl3, 'bough': b1, 'frond': frond(),
    'grass': grass(seed=5), 'grass2': grass(seed=6, n=110, tall=0.98, wide=0.8), 'reeds': grass(seed=7, n=70, tall=0.98, wide=1.8, hue=(0.9, 1.0, 1.0)),
    'dry': grass(seed=8, n=120, tall=0.8, hue=(1.5, 1.05, 0.9)),
    'tree1': broadleaf(cl2, seed=12), 'tree2': fuller('treeB0', cl2, 90, seed=2, scale=0.18, crown=0.5), 'tree3': fuller('treeB1', cl2, 90, seed=3, scale=0.18, crown=0.5),
    'pine1': conifer(seed=9, b=b1), 'pine2': conifer(seed=10, b=b1),
    'bush1': card('bushA'), 'bush2': fuller('bushB', cl2, 50, S=512, seed=4, scale=0.25, crown=0.8),
}
# shelf-pack into a 2048x2048 atlas: sixteen 512 cells, tall cards share cells
A = 2048; atlas = Image.new('RGBA', (A, A)); rects = {}
order = ['leaves', 'leaves2', 'broad', 'bough', 'frond', 'grass', 'grass2', 'reeds', 'dry', 'tree1', 'tree2', 'tree3', 'bush1', 'bush2']
for i, n in enumerate(order):
    im = items[n]; k = 504 / max(im.size); im = im.resize((int(im.width * k), int(im.height * k)), Image.LANCZOS)
    x, y = (i % 4) * 512 + (512 - im.width) // 2, (i // 4) * 512 + 508 - im.height
    atlas.paste(im, (x, y)); rects[n] = [x / A, y / A, im.width / A, im.height / A]
for i, n in enumerate(['pine1', 'pine2']):
    im = items[n].resize((302, 504), Image.LANCZOS); x, y = (2 + i) * 512 + 105, 3 * 512 + 4
    atlas.paste(im, (x, y)); rects[n] = [x / A, y / A, im.width / A, im.height / A]
a = np.asarray(atlas).astype(np.float32) / 255
rgb = dilate(a[..., :3], (a[..., 3] > 0.5).astype(np.uint8))
Image.fromarray((np.dstack([rgb, a[..., 3]]) * 255).astype(np.uint8)).save(out('foliage.webp'), 'WEBP', quality=68, alpha_quality=70, method=5, exact=True)
with open(os.path.join(GAME, 'js/gfx/foliagedata.js'), 'w') as f:
    f.write('// Generated by tests/forever-war/art/foliage.py: atlas rectangles [u, v, w, h].\nexport const CARDS = ' + json.dumps({k: [round(v, 4) for v in r] for k, r in rects.items()}) + ';\n')
bg = Image.new('RGBA', (A, A), (110, 130, 150, 255)); bg.alpha_composite(atlas); bg.convert('RGB').resize((1024, 1024)).save(f'{cards}/atlas.jpg')
print(os.path.getsize(out('foliage.webp')) // 1000, 'kB')
