"""Composes the foliage atlas of Merlin's woods from CC0 scanned leaves (ambientCG).

  PYTHONPATH=/tmp/py python3 tests/shrek-the-third/quest/build/leaves.py

Writes assets/quest/hero/leaves.webp, 4 x 2 cells. Leaves are stored near neutral so each tree takes its own colour:
R brightness, G warm/cool shift, B a value per leaf (0 marks twigs), A coverage.
Cells: 0 dense crown, 1 feathery crown, 2 loose spray, 3 maple crown, 4 grass, 5 fern, 6 fallen leaves, 7 shrub.
"""
import os, sys, math, random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage as nd
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import fetch
from skin import OUT, read, luma, dilate

C, SS = 512, 2
W = C * SS
SRC = ['LeafSet024', 'LeafSet027', 'LeafSet013', 'LeafSet014', 'LeafSet030', 'Foliage001', 'Foliage006']


def sprites(asset, upright=True, most=12):
    """Single leaves cut from a scanned sheet, stem at the bottom. -> [(rgba float image)]"""
    f = fetch.acg(asset)
    c = read(f['d']); a = read(f['a'], mode='L')
    lab, n = nd.label(a > .5)
    objs = nd.find_objects(lab); sizes = nd.sum(np.ones_like(a), lab, range(1, n + 1))
    out = []
    for i in np.argsort(-sizes)[:most]:
        if sizes[i] < sizes.max() * .25: break
        sl = objs[i]; m = nd.binary_dilation(lab[sl] == i + 1, iterations=3)
        im = np.dstack([c[sl], a[sl] * m])
        if upright:  # turn the long axis upright with the thinner end (the stem) down
            ys, xs = np.nonzero(im[..., 3] > .5); P = np.stack([xs - xs.mean(), ys - ys.mean()], 1).astype(float)
            w, v = np.linalg.eigh(np.cov(P.T)); ax = v[:, 1]
            if w[1] > w[0] * 1.25:
                ang = math.degrees(math.atan2(ax[0], ax[1]))
                im = np.asarray(toim(im).rotate(-ang, Image.BICUBIC, expand=True)).astype(np.float32) / 255
                rows = im[..., 3].sum(1); k = len(rows) // 4
                if rows[:k].sum() > rows[-k:].sum(): im = im[::-1, ::-1]
        ys, xs = np.nonzero(im[..., 3] > .3)
        out.append(np.ascontiguousarray(im[ys.min():ys.max() + 1, xs.min():xs.max() + 1]))
    return out


def toim(a): return Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8), 'RGBA')


def neutral(s):
    """Brightness and warmth of one scanned leaf, normalised."""
    c, a = s[..., :3], s[..., 3]; m = a > .5
    l = luma(c); l = np.clip(.62 + (l / max(l[m].mean(), .05) - 1) * .75, .15, 1)
    warm = c[..., 0] / np.maximum(c[..., 1], .03); warm = np.clip(.5 + (warm - warm[m].mean()) * 1.2, .1, .9)
    return l, warm, a


class Cell:
    def __init__(s, seed):
        s.r = random.Random(seed); s.layers = [Image.new('RGBA', (W, W), (0, 0, 0, 0)) for _ in range(7)]

    def twig(s, pts, w, d=.3):
        dr = ImageDraw.Draw(s.layers[int(d * 6)])
        for i, (p, q) in enumerate(zip(pts, pts[1:])):
            k = 1 - i / len(pts) * .7
            dr.line([(p[0] * W, p[1] * W), (q[0] * W, q[1] * W)], fill=(90, 128, 0, 255), width=max(2, int(w * W * k)))

    def leaf(s, spr, x, y, ang, L, d, gain=1., squash=1., warm=0.):
        """Place a leaf with its stem at (x, y), pointing along `ang` (0 = up, clockwise)."""
        l, wm, a = spr; h = max(6, int(L * W)); w = max(3, int(h * l.shape[1] / l.shape[0] * squash))
        var = s.r.uniform(.12, 1.); wm = np.clip(wm + warm + s.r.uniform(-.2, .2), .05, .95)
        im = toim(np.dstack([np.clip(l * gain * s.r.uniform(.82, 1.15), 0, 1), wm, np.full_like(l, var), a])).resize((w, h), Image.BILINEAR)
        pad = Image.new('RGBA', (max(w, h) * 2, max(w, h) * 2), (0, 0, 0, 0)); o = pad.size[0] // 2
        pad.paste(im, (o - w // 2, o - h)); pad = pad.rotate(-math.degrees(ang), Image.BILINEAR)
        s.layers[min(6, max(0, int(d * 7)))].paste(pad, (int(x * W) - o, int(y * W) - o), pad)

    def done(s, shade=.55):
        acc = np.zeros((W, W, 4), np.float32)
        for i, L in enumerate(s.layers):
            a = np.asarray(L).astype(np.float32) / 255; al = a[..., 3:]
            if not al.any(): continue
            sh = nd.gaussian_filter(al[..., 0], W / 90)[..., None]
            acc[..., :1] *= 1 - sh * shade
            k = .62 + .5 * i / 6
            rgb = a[..., :3].copy(); rgb[..., :1] = np.clip(rgb[..., :1] * k, 0, 1)
            acc[..., :3] = acc[..., :3] * (1 - al) + rgb * al; acc[..., 3:] = al + acc[..., 3:] * (1 - al)
        out = acc.reshape(C, SS, C, SS, 4).mean((1, 3))
        return out


def curve(r, x, y, ang, L, bend=.3, n=8):
    pts = [(x, y)]; b = r.uniform(-bend, bend)
    for i in range(n):
        ang += b / n; x += math.sin(ang) * L / n; y -= math.cos(ang) * L / n; pts.append((x, y))
    return pts


def spray(c, S, x, y, ang, L, size, n, d, spread=.9, depth=1, squash=(.6, 1.), warm=0.):
    r = c.r; pts = curve(r, x, y, ang, L, .8); c.twig(pts, .012 * (L / .4) + .003, d)
    for i in range(n):
        t = (i + 1) / n; k = min(len(pts) - 2, int(t * (len(pts) - 1))); p, q = pts[k], pts[k + 1]
        a = math.atan2(q[0] - p[0], p[1] - q[1]); side = 1 if i % 2 else -1
        c.leaf(r.choice(S), p[0], p[1], a + side * r.uniform(.3, 1.2) * spread * (1 - t * .5), size * r.uniform(.75, 1.2), min(.99, max(0, d + r.uniform(-.15, .2))), squash=r.uniform(*squash), warm=warm)
        if depth and i % 3 == 1 and t < .8: spray(c, S, p[0], p[1], a + side * r.uniform(.6, 1.1), L * .5, size * .9, max(4, n // 2), d + .05, spread, depth - 1, squash, warm)
    c.leaf(r.choice(S), *pts[-1], ang + r.uniform(-.3, .3), size, min(.99, d + .1), warm=warm)


def crown(seed, S, size, count, per, lobes=7, flat=1., spread=1.):
    """A rounded mass of sprays, the outer ones pointing outward."""
    c = Cell(seed); r = c.r
    R = .47 - size * .6
    lump = [(k / lobes * math.tau + r.uniform(-.3, .3), r.uniform(.17, .26)) for k in range(lobes)]
    for i in range(count):
        a, d0 = r.choice(lump)
        # sprays gather in lobes round a filled middle
        if r.random() < .4: cx, cy, rad = 0, 0, .22
        else: cx, cy, rad = math.sin(a) * d0, -math.cos(a) * d0, .12
        b, q = r.uniform(0, math.tau), rad * math.sqrt(r.random())
        ox, oy = cx + math.sin(b) * q, cy - math.cos(b) * q
        d = math.hypot(ox, oy); out = math.atan2(ox, -oy)
        L = min(r.uniform(.08, .14), max(.05, R - d)); ang = out + r.uniform(-1., 1.) if d > .12 else r.uniform(0, math.tau)
        x, y = .5 + ox - math.sin(ang) * L * .5, .5 + oy * flat + math.cos(ang) * L * .5
        spray(c, S, x, y, ang, L, size, per, .05 + .9 * i / count, spread, depth=0)
    return c.done()


def loose(seed, S):
    c = Cell(seed); r = c.r
    for k, a in enumerate((-.7, .6, -.25, .2, 0)):
        spray(c, S, .5 + r.uniform(-.03, .03), .97, a, .62 if abs(a) > .5 else .8, .085, 16, .2 + k * .15, 1., depth=1)
    return c.done(.4)


def grass(seed, S):
    c = Cell(seed); r = c.r
    for i in range(150):
        x = .5 + r.gauss(0, .15); x = min(.82, max(.18, x)); L = r.uniform(.4, .92) * (1 - abs(x - .5) * .8)
        c.leaf(r.choice(S), x, .995, (x - .5) * 1.2 + r.uniform(-.25, .25), L, i / 150, squash=r.uniform(.8, 1.5))
    o = c.done(.35); o[..., 0] *= np.linspace(1.15, .55, C)[:, None]; return o


def fern(seed, S):
    c = Cell(seed); r = c.r
    pts = [(.5 + math.sin(t * 2) * .03, .99 - t * .95) for t in np.linspace(0, 1, 30)]; c.twig(pts, .014, .5)
    for i in range(5, 29, 3):
        t = i / 29; L = .04 + .26 * math.sin(min(1, t * 1.05 + .05) * math.pi) ** .8
        for sd in (-1, 1):
            a = sd * (1.35 - t * .7); x, y = pts[i]
            sub = curve(r, x, y, a, L, .1, 6); c.twig(sub, .006, .5)
            m = int(L * 70)
            for j in range(m):
                u = (j + .5) / m; k = min(5, int(u * 6)); f = u * 6 - k; p = (sub[k][0] + (sub[k + 1][0] - sub[k][0]) * f, sub[k][1] + (sub[k + 1][1] - sub[k][1]) * f)
                c.leaf(r.choice(S), p[0], p[1], a + (1 if j % 2 else -1) * .8, .05 * (1 - u * .5) + .015, .4 + r.random() * .5, squash=1.6)
    return c.done(.3)


def litter(seed, S):
    c = Cell(seed); r = c.r
    for i in range(80):
        a = r.uniform(0, math.tau); d = math.sqrt(r.random()) * .36
        c.leaf(r.choice(S), .5 + math.cos(a) * d, .5 + math.sin(a) * d, r.uniform(0, math.tau), r.uniform(.09, .14), i / 80, squash=r.uniform(.7, 1))
    return c.done(.3)


def main():
    get = lambda n, **k: [neutral(s) for s in sprites(n, **k)]
    beech, maple, small, elm, oak = get('LeafSet024'), get('LeafSet027', upright=False), get('LeafSet013'), get('LeafSet014'), get('LeafSet030')
    blades = get('Foliage001') + get('Foliage006')
    cells = [
        crown(1, beech + elm, .045, 420, 11),
        crown(2, small + elm[:2], .045, 460, 16, flat=.8, spread=1.2),
        loose(3, beech + elm),
        crown(4, maple + oak[:6], .06, 380, 9),
        grass(5, blades),
        fern(6, small),
        litter(7, maple + oak + beech),
        crown(8, elm + beech, .075, 200, 9, lobes=5),
    ]
    sheet = np.zeros((C * 2, C * 4, 4), np.float32)
    for i, c in enumerate(cells):
        m = c[..., 3] > .35
        c[..., 3][:3] = c[..., 3][-3:] = 0; c[..., 3][:, :3] = c[..., 3][:, -3:] = 0
        c[..., :3] = dilate(c[..., :3], m)
        sheet[i // 4 * C:i // 4 * C + C, i % 4 * C:i % 4 * C + C] = c
    path = f'{OUT}/leaves.webp'
    toim(sheet).save(path, quality=62, method=5, exact=True, alpha_quality=60)
    print(f'leaves.webp {os.path.getsize(path) // 1024} KB')
    if len(sys.argv) > 1: Image.fromarray((np.clip(sheet[..., 0] * sheet[..., 3], 0, 1) * 255).astype(np.uint8)).save(sys.argv[1])


if __name__ == '__main__': main()
