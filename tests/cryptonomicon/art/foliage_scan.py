# Composes the foliage atlas from photographed leaves (CC0 scans fetched by land_fetch.py).
# Sprays, fronds, tufts and distant trees are assembled leaf by leaf, back to front, with
# each leaf's own normal map turned along with it and soft shade cast on the leaves behind.
#   foliage_scan.py <work dir> <assets dir> <cards.js>
import sys, os, json, math, random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage

work, out, man = sys.argv[1:4]
R = random.Random(7)
U = R.uniform

def load(p, mode='RGB'):
    im = Image.open(p)
    if im.mode.startswith('I'): return (np.asarray(im).astype(np.float32) / 65535)
    return np.asarray(im.convert(mode)).astype(np.float32) / 255

def source(name, part=''):
    if name.startswith(('LeafSet', 'Foliage')):
        d = f'{work}/acg/{name}/'; c, a, n = load(d + 'Color.jpg'), load(d + 'Opacity.jpg', 'L'), load(d + 'NormalGL.jpg')
    else:
        d = f'{work}/ph/{name}/' + (part + '_' if part else '')
        c, a, n = load(d + ('diff.jpg' if part else 'diffuse.jpg')), load(d + 'alpha.png', 'L'), load(d + 'nor_gl.jpg')
    n = n[..., :2] * 2 - 1; n[..., 1] *= -1  # y down
    return c, a, n

def turn(c, a, n, k):
    """Rotate counter-clockwise by k quarter turns."""
    k %= 4
    if not k: return c, a, n
    n = n.copy()
    for _ in range(k): n = np.stack([n[..., 1], -n[..., 0]], -1)
    return np.rot90(c, k).copy(), np.rot90(a, k).copy(), np.rot90(n, k).copy()

# where the stem is: 0 bottom, 1 left, 2 top, 3 right
class Sprite:
    def __init__(s, c, a, n):
        s.c, s.a, s.n = c, a, n; s.h, s.w = a.shape; s.cache = {}
    def at(s, L):
        L = max(6, int(L / 4) * 4 if L > 40 else int(L))
        if L not in s.cache:
            w = max(2, round(s.w * L / s.h))
            rs = lambda x: np.asarray(Image.fromarray((np.clip(x, 0, 1) * 255).astype(np.uint8)).resize((w, L), Image.LANCZOS)).astype(np.float32) / 255
            s.cache[L] = (rs(s.c), rs(s.a), rs(s.n * .5 + .5) * 2 - 1)
        return s.cache[L]

def cut(name, stem=0, part='', least=.004, keep=None, box=None, grow=0, tint=None, gain=1.0, sat=1.0):
    c, a, n = source(name, part)
    if box:
        H, W = a.shape; x0, y0, x1, y1 = [int(v * s) for v, s in zip(box, (W, H, W, H))]
        c, a, n = c[y0:y1, x0:x1], a[y0:y1, x0:x1], n[y0:y1, x0:x1]
    m = a > .4
    lab, k = ndimage.label(ndimage.binary_dilation(m, iterations=grow) if grow else m)
    res = []
    for i, sl in enumerate(ndimage.find_objects(lab)):
        reg = lab[sl] == i + 1
        if reg.sum() < least * a.size: continue
        sl = tuple(slice(max(0, q.start - 2), q.stop + 2) for q in sl)
        reg = ndimage.binary_dilation(lab[sl] == i + 1, iterations=2)
        cc, aa, nn = turn(c[sl].copy(), a[sl] * reg, n[sl], stem)
        g = cc.mean(2, keepdims=True); cc = (g + (cc - g) * sat) * gain
        if tint is not None: cc = cc * np.array(tint, np.float32)
        res.append(Sprite(np.clip(cc, 0, 1), aa, nn))
    res.sort(key=lambda s: -(s.w * s.h))
    if not res: raise SystemExit(f'no leaves in {name}')
    return res[:keep] if keep else res

class Card:
    def __init__(s, w, h):
        s.w, s.h = w, h; s.c = np.zeros((h, w, 3), np.float32); s.a = np.zeros((h, w), np.float32); s.n = np.zeros((h, w, 2), np.float32)
    def paste(s, c, a, n, x, y, shade=.35):
        h, w = a.shape; x0, y0, x1, y1 = max(0, x), max(0, y), min(s.w, x + w), min(s.h, y + h)
        if x1 <= x0 or y1 <= y0: return
        q = (slice(y0 - y, y1 - y), slice(x0 - x, x1 - x)); d = (slice(y0, y1), slice(x0, x1))
        aa = a[q][..., None]
        if shade:
            k = max(1, min(w, h) // 10)
            sh = ndimage.uniform_filter(np.roll(a, (k, k // 2), (0, 1)), k * 2 + 1)[q]
            s.c[d] *= (1 - shade * sh)[..., None]
        s.c[d] = s.c[d] * (1 - aa) + c[q] * aa; s.n[d] = s.n[d] * (1 - aa) + n[q] * aa
        s.a[d] = np.maximum(s.a[d], a[q])
    def leaf(s, sp, x, y, ang, L, k=1.0, tilt=.35, squeeze=1.0, col=(1, 1, 1), shade=.35, flip=None):
        """Base at x,y; ang in radians clockwise from straight up."""
        c, a, n = sp.at(L)
        if squeeze != 1:
            w = max(2, int(a.shape[1] * squeeze)); idx = (np.arange(w) / w * a.shape[1]).astype(int); c, a, n = c[:, idx], a[:, idx], n[:, idx]
        if flip if flip is not None else R.random() < .5: c, a, n = c[:, ::-1], a[:, ::-1], n[:, ::-1] * np.array([-1, 1], np.float32)
        deg = -math.degrees(ang)
        h, w = a.shape
        buf = np.dstack([np.clip(c, 0, 1) * 255, a * 255]).astype(np.uint8)
        nb = np.dstack([np.clip(n * .5 + .5, 0, 1) * 255, np.zeros_like(a)]).astype(np.uint8)
        r1 = np.asarray(Image.fromarray(buf).rotate(deg, Image.BILINEAR, expand=True)).astype(np.float32) / 255
        r2 = np.asarray(Image.fromarray(nb).rotate(deg, Image.BILINEAR, expand=True, fillcolor=(128, 128, 128))).astype(np.float32)[..., :2] / 255 * 2 - 1
        ca, sa = math.cos(ang), math.sin(ang)
        nn = np.stack([r2[..., 0] * ca - r2[..., 1] * sa + U(-tilt, tilt), r2[..., 0] * sa + r2[..., 1] * ca + U(-tilt, tilt)], -1)
        ys, xs = np.nonzero(r1[..., 3] > .02)
        if not len(ys): return
        y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
        col = np.array(col, np.float32) * k
        s.paste(r1[y0:y1, x0:x1, :3] * col, r1[y0:y1, x0:x1, 3], nn[y0:y1, x0:x1], int(x + sa * h / 2 - r1.shape[1] / 2 + x0), int(y - ca * h / 2 - r1.shape[0] / 2 + y0), shade)
    def stem(s, pts, w0, w1, col=(.30, .24, .17)):
        im = Image.new('L', (s.w, s.h)); d = ImageDraw.Draw(im)
        for i in range(len(pts) - 1):
            w = w0 + (w1 - w0) * i / max(1, len(pts) - 2); d.line([tuple(pts[i]), tuple(pts[i + 1])], fill=255, width=max(1, round(w)))
            if w > 3: d.ellipse((pts[i][0] - w / 2, pts[i][1] - w / 2, pts[i][0] + w / 2, pts[i][1] + w / 2), fill=255)
        a = np.asarray(im).astype(np.float32) / 255
        ys, xs = np.nonzero(a > 0)
        if not len(ys): return
        q = (slice(ys.min(), ys.max() + 1), slice(xs.min(), xs.max() + 1)); a = a[q]
        g = np.random.default_rng(len(ys)).uniform(.8, 1.15, a.shape)[..., None]
        s.paste(np.ones((*a.shape, 3), np.float32) * np.array(col, np.float32) * g, a, np.zeros((*a.shape, 2), np.float32), xs.min(), ys.min(), .2)
    def blade(s, x, y, ang, L, W, bend, c0, c1, n=8, tex=None, taper=.8):
        """A curved blade from base to tip, shaded across its width."""
        px, py, a = x, y, ang; left, right, mid = [], [], []
        for i in range(n + 1):
            t = i / n; w = W * (1 - t ** 1.6) * taper + W * (1 - taper) * math.sin(math.pi * min(1, t + .1))
            nx, ny = math.cos(a), math.sin(a)
            left.append((px - nx * w, py - ny * w)); right.append((px + nx * w, py + ny * w)); mid.append((px, py))
            a += bend / n; px += math.sin(a) * L / n; py -= math.cos(a) * L / n
        xs = [p[0] for p in left + right]; ys = [p[1] for p in left + right]
        x0, y0 = int(min(xs)) - 1, int(min(ys)) - 1; w, h = int(max(xs)) - x0 + 2, int(max(ys)) - y0 + 2
        im = Image.new('RGBA', (w, h)); d = ImageDraw.Draw(im); nm = Image.new('RGB', (w, h), (128, 128, 128)); dn = ImageDraw.Draw(nm)
        o = lambda p: (p[0] - x0, p[1] - y0)
        for i in range(n):
            t = i / n; col = [c0[j] + (c1[j] - c0[j]) * t for j in range(3)]
            for side, f, sg in ((left, 1.08, -1), (right, .82, 1)):
                poly = [o(mid[i]), o(side[i]), o(side[i + 1]), o(mid[i + 1])]
                d.polygon(poly, fill=tuple(int(min(1, v * f) * 255) for v in col) + (255,))
                dn.polygon(poly, fill=(128 + sg * 50, 110, 128))
        r = np.asarray(im).astype(np.float32) / 255; c = r[..., :3]
        if tex is not None:
            T = tex.shape[0]; c = c * tex[(np.arange(h)[:, None] + y0) % T, (np.arange(w)[None, :] + x0) % T][..., None]
        s.paste(c, r[..., 3], np.asarray(nm).astype(np.float32)[..., :2] / 255 * 2 - 1, x0, y0, .25)
        return mid

def grain(n=256, seed=1, amp=.25):
    g = np.random.default_rng(seed).normal(0, 1, (n, n)).astype(np.float32)
    g = ndimage.gaussian_filter(g, (6, .7), mode='wrap'); g2 = ndimage.gaussian_filter(np.random.default_rng(seed + 1).normal(0, 1, (n, n)), 12, mode='wrap')
    return 1 + amp * (g / g.std() * .5 + g2 / g2.std() * .5).astype(np.float32)
GR = grain()

def jit(a=.12): return (U(1 - a, 1 + a), U(.95, 1.05), U(1 - a, 1 + a))

def spray(w, h, leaves, L, n=5, per=9, spread=1.1, sq=(.6, 1), col=(1, 1, 1), dry=None, sub=3, depth=.45, fill=0, stemc=(.28, .22, .16)):
    """A branching spray growing up from the bottom centre."""
    C = Card(w, h); todo = []
    def twig(x, y, ang, ln, dep, wd):
        pts = [(x, y)]; seg = 6
        for i in range(seg):
            ang += U(-.15, .15); x += math.sin(ang) * ln / seg; y -= math.cos(ang) * ln / seg; pts.append((x, y))
        C.stem(pts, wd, max(1, wd * .3), stemc)
        for i in range(per):
            t = .25 + .75 * (i + R.random()) / per; j = min(seg - 1, int(t * seg)); f = t * seg - j
            px, py = pts[j][0] + (pts[j + 1][0] - pts[j][0]) * f, pts[j][1] + (pts[j + 1][1] - pts[j][1]) * f
            todo.append((R.random(), px, py, ang + (1 if i % 2 else -1) * U(.3, 1.2)))
        todo.append((R.random(), x, y, ang))
        if dep:
            for i in range(sub):
                j = 2 + (i * 3) // sub + (i % 2); j = min(j, seg - 1)
                twig(*pts[j], ang + (1 if i % 2 else -1) * U(.5, 1.0), ln * .62, dep - 1, wd * .6)
    for i in range(n):
        a = (i / (n - 1) - .5) * 2 * spread + U(-.1, .1)
        twig(w / 2 + U(-8, 8), h - 4, a, (h - L * 1.1) * U(.75, .95) * (1 - abs(a) * .25), 1, w / 70)
    for i in range(fill):
        a, r = U(0, 6.28), math.sqrt(R.random())
        todo.append((R.random() * .8, w / 2 + math.cos(a) * r * (w / 2 - L), h * .47 + math.sin(a) * r * (h / 2 - L), math.atan2(math.cos(a), -math.sin(a)) + U(-.8, .8)))
    todo.sort()
    for z, x, y, a in todo:
        l = L * U(.7, 1.2)
        tx, ty = x + math.sin(a) * l, y - math.cos(a) * l
        if not (4 < tx < w - 4 and 4 < ty < h - 4):
            a = math.atan2(w / 2 - x, -(h / 2 - y)) + U(-1.3, 1.3)
            tx, ty = x + math.sin(a) * l, y - math.cos(a) * l
            if not (2 < tx < w - 2 and 2 < ty < h - 2) or not (0 < x < w and 0 < y < h): continue
        sp = R.choice(dry) if dry and R.random() < .05 else R.choice(leaves)
        j = jit(); C.leaf(sp, x, y, a, l, k=(1 - depth) + depth * 1.15 * z, squeeze=U(*sq), col=tuple(c * q for c, q in zip(col, j)))
    return C

def frond(w, h, n, L, W, c0, c1, lean=.9, bend=.3, start=.08, prof=lambda t: math.sin(math.pi * min(1, t * 1.0 + .08)) ** .6, stemc=(.45, .45, .25)):
    C = Card(w, h); cx = w / 2
    items = []
    for i in range(n):
        t = start + (1 - start - .03) * i / n
        for sd in (-1, 1): items.append((R.random(), t, sd))
    items.sort()
    for z, t, sd in items:
        l = L * prof(t) * U(.85, 1.05) + 10; k = U(.75, 1.1)
        a = sd * (lean * (1 - t * .55) + U(-.08, .08))
        C.blade(cx, h - 6 - t * (h - 30), a, l, W * U(.8, 1.2), -sd * bend * U(.5, 1.4), [v * k * .8 for v in c0], [v * k for v in c1], n=7, tex=GR, taper=.5)
    C.stem([(cx, h - 1), (cx, h / 2), (cx, 20)], w / 28, 2, stemc)
    return C

def bough(w, h):
    """A conifer spray: a woody axis with side shoots clothed in needles."""
    C = Card(w, h)
    def shoot(x, y, a, L, k, nl):
        pts = [(x, y)]; n = max(6, int(L / 5))
        for i in range(n):
            a += U(-.04, .04); x += math.sin(a) * L / n; y -= math.cos(a) * L / n; pts.append((x, y))
        im = Image.new('RGBA', (w, h)); d = ImageDraw.Draw(im)
        d.line(pts, fill=(70, 52, 36, 255), width=3)
        for i, (px, py) in enumerate(pts):
            t = i / n; l = nl * (1 - t * .5) * U(.8, 1.2); g = k * (.8 + .4 * t)
            for sd in (-1, 1, -1, 1):
                b = a + sd * U(.5, 1.1); q = U(.75, 1.2) * g
                d.line([(px, py), (px + math.sin(b) * l, py - math.cos(b) * l)], fill=(int(48 * q), int(78 * q), int(40 * q), 255), width=3)
        r = np.asarray(im).astype(np.float32) / 255
        C.paste(r[..., :3], r[..., 3], np.full((h, w, 2), U(-.3, .3), np.float32), 0, 0, .3)
    items = []
    for i in range(22):
        t = .06 + .88 * i / 22; sd = 1 if i % 2 else -1
        items.append((R.random(), w / 2, h - 6 - t * h * .9, sd * U(.7, 1.0), w * .5 * (1 - t * .8) * U(.8, 1.05)))
        items.append((R.random(), w / 2, h - 20 - t * h * .9, -sd * U(.3, .6), w * .3 * (1 - t * .7)))
    items.sort()
    C.stem([(w / 2, h), (w / 2, 20)], 7, 2)
    for z, x, y, a, L in items: shoot(x, y, a, L, .6 + .6 * z, w * .06)
    shoot(w / 2, h * .4, 0, h * .36, 1.1, w * .06)
    return C

def sprite_of(C): return Sprite(C.c.copy(), C.a.copy(), C.n.copy())

def banana(w, h, tears=.5, base=(.24, .36, .12)):
    """A paddle leaf with parallel veins, torn along them by the wind."""
    C = Card(w, h); yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    t = 1 - yy / h; u = (xx - w / 2) / (w / 2 * .96)
    tt = np.clip((t - .1) / .9, 0, 1)
    prof = np.where(t > .1, np.minimum(1, np.maximum(0, np.sin(np.pi * tt ** .8)) ** .6 * 1.1), 0)
    rng = np.random.default_rng(int(tears * 100))
    vein = (yy + np.abs(u) * w * .35)  # veins run outward and up
    mask = (np.abs(u) < prof * (1 + .03 * np.sin(t * 40))).astype(np.float32)
    for _ in range(int(30 * tears)):
        v0 = U(0, h); sd = R.choice((-1, 1)); depth = U(.05, .7); wd = U(1.5, 4)
        mask[(np.sign(u) == sd) & (np.abs(u) > depth) & (np.abs(vein - v0) < 1 + wd * (np.abs(u) - depth) * 1.3)] = 0
    fine = np.sin(vein * .9) * .5 + np.sin(vein * .23 + 1) * .5
    blot = ndimage.gaussian_filter(rng.normal(0, 1, (h, w)), 18); blot /= blot.std()
    k = 1 + .09 * fine + .13 * blot - .25 * np.abs(u) ** 2 + .12 * (u > 0) + .08 * np.sin(vein * .07)
    c = np.array(base, np.float32) * k[..., None]
    edge = np.clip((np.abs(u) / np.maximum(prof, .05) - .85) * 5, 0, 1) * np.clip(blot + .3, 0, 1)
    c = c * (1 - edge[..., None] * .6) + np.array([.42, .36, .16]) * edge[..., None] * .6
    rib = np.abs(xx - w / 2) < (w * .022 * (1 - t * .8) + 1)
    c[rib] = np.array([.55, .58, .32]) * (.9 + .1 * t[rib, None]); mask[rib & (t < .97)] = 1
    C.c, C.a = c.astype(np.float32), ndimage.gaussian_filter(mask, .7)
    C.n = np.stack([np.sign(u) * .25 + fine * .08, fine * .12], -1).astype(np.float32)
    return C

def single(w, h, sp, stalk=.0, col=(1, 1, 1), k=1.0):
    C = Card(w, h); L = min(h * (1 - stalk) - 8, (w - 8) * sp.h / sp.w)
    if stalk: C.stem([(w / 2, h), (w / 2 + 3, h - h * stalk - 20)], w / 30, w / 45, (.32, .4, .18))
    C.leaf(sp, w / 2, h - 4 - h * stalk, 0, L, k=k, tilt=0, col=col, flip=False, shade=0)
    return C

def tuft(w, h, blades, n, L, spread=.5, col=(1, 1, 1), extra=None, ne=0, seeds=None, ns=0, fan=.6, es=.3, wide=1.6):
    C = Card(w, h)
    for i in range(n):
        z = i / n; x = w / 2 + R.gauss(0, w * .15); x = min(w * .8 - 10, max(w * .2 + 10, x))
        a = (x - w / 2) / (w / 2) * fan + U(-spread, spread) * .6
        l = L * U(.45, 1.0) * (1 - abs(x - w / 2) / w * 1.1)
        l = min(l, (w / 2 - abs(x - w / 2) - 8) / max(.2, abs(math.sin(a))) if (a > 0) == (x > w / 2) else l)
        j = jit(.15)
        C.leaf(R.choice(blades), x, h + 2, a, l, k=.5 + .6 * z, col=tuple(c * q for c, q in zip(col, j)), shade=.25, squeeze=U(1, wide))
        if extra and i % max(1, n // max(1, ne)) == 0:
            C.leaf(R.choice(extra), w / 2 + R.gauss(0, w * .15), h - U(0, h * .2), U(-1.2, 1.2), L * es * U(.8, 1.3), k=.6 + .5 * z, shade=.3)
    for i in range(ns):
        C.leaf(R.choice(seeds), w / 2 + R.gauss(0, w * .08), h, U(-.3, .3), L * U(.8, 1.0), k=U(.8, 1.1), col=col)
    return C

def whole(w, h, leaves, kind):
    """A distant tree seen from the side."""
    C = Card(w, h); bark = (.30, .26, .22)
    def clump(cx, cy, r, n, L, top):
        pts = []
        for _ in range(n):
            a, d = U(0, 6.283), math.sqrt(R.random()); z = U(0, 1)
            pts.append((z, cx + math.cos(a) * d * r, cy + math.sin(a) * d * r * .7))
        pts.sort()
        for z, x, y in pts:
            up = (cy - y) / r; k = .3 + .4 * z + .45 * up + .7 * top - .3
            C.leaf(R.choice(leaves), x, y, U(-3, 3), L * U(.7, 1.3), k=k, col=jit(.1), shade=.3, tilt=.5)
    if kind in ('broad', 'jungle', 'round'):
        cx = w / 2; fork = h * (.55 if kind == 'jungle' else .7)
        C.stem([(cx, h + 5), (cx, h * .93), (cx + 3, h * .85), (cx + 5, (h + fork) / 2), (cx - 3, fork), (cx, fork - h * .15)], w * .06, w * .02, (.2, .18, .15))
        cl = []
        for i in range(30):
            a = i * 2.4; d = math.sqrt((i + .5) / 30)
            ry = .24 if kind == 'jungle' else .3
            x, y = cx + math.cos(a) * d * w * .36 + U(-14, 14), h * (.36 if kind == 'jungle' else .42) + math.sin(a) * d * h * ry + U(-14, 14)
            cl.append((U(0, 1), x, y))
        for _, x, y in cl[::2]: C.stem([(cx, fork + U(0, 40)), ((cx + x) / 2, (fork + y) / 2 + 6), (x, y)], w * .022, 2, bark)
        for _, x, y in sorted(cl): clump(x, y, w * U(.09, .14), 130, w * .04, 1 - y / h)
        if kind == 'jungle':
            for i in range(7): clump(w * (.15 + i * .117), h * U(.8, .9), w * .13, 110, w * .045, .3)
    elif kind == 'pine':
        cx = w / 2; C.stem([(cx, h), (cx, h * .7)], w * .08, w * .06, bark)
        for i in range(56):
            t = i / 56; y = h * (.84 - .78 * t); L = w * .47 * (1 - t) ** .85 + 16
            for sd, f in ((-1, .6), (1, .6), (-1, 1), (1, 1), (1, .8)):
                C.leaf(leaves[0], cx, y + U(-5, 5), sd * U(1.5, 2.1) * (1 - t * .35) * (1 if f != .8 else .5), L * U(.8, 1.0) * (f if f < 1 else 1), k=U(.6, 1.0) * (.75 + .35 * t) * (.7 + .3 * f), shade=.3, squeeze=.7)
        C.leaf(leaves[0], cx, h * .16, 0, h * .14, squeeze=.6)
    elif kind == 'palm':
        top = (w * .53, h * .33); pts = [(w * .45 + (top[0] - w * .45) * (i / 8) ** 2, h + (top[1] - h) * i / 8) for i in range(9)]
        C.stem(pts, w * .04, w * .028, (.36, .32, .27))
        for i in range(13):
            a = (i / 12 - .5) * 3.6 + U(-.1, .1); a = a if abs(a) > .25 else .3; sd = 1 if a > 0 else -1; x, y = top; L = w * U(.3, .42); bend = sd * U(1.0, 1.6)
            k = U(.6, 1.05)
            for j in range(16):
                t = j / 16; nx, ny = x + math.sin(a) * L / 16, y - math.cos(a) * L / 16
                C.stem([(x, y), (nx, ny)], 3, 2, (.35, .38, .2))
                l = L * .28 * math.sin(math.pi * (t * .9 + .08)) + 4
                for s2 in (-1, 1): C.blade(x, y, (a + s2 * .8) * .75 + sd * 2.7 * .25, l * .8, 2.4, sd * .3, (.2 * k, .3 * k, .1 * k), (.36 * k, .46 * k, .16 * k), n=3)
                x, y, a = nx, ny, a + bend / 16
    return C

def vines(w, h, leaves):
    C = Card(w, h)
    for i in range(6):
        x0 = U(w * .2, w * .8); L = h * U(.5, .97); ph = U(0, 6)
        pts = [(x0 + math.sin(j * .5 + ph) * 10, j / 20 * L) for j in range(21)]
        C.stem(pts, 4, 2, (.25, .22, .15))
        for j in range(int(L / 9)):
            t = R.random() ** 1.4; q = pts[min(20, int(t * 20))]
            C.leaf(R.choice(leaves), q[0], q[1], math.pi + U(-1.4, 1.4), U(22, 40) * (1.1 - t * .5), k=U(.6, 1.1))
    return C

def litter(w, h, leaves, n=110):
    C = Card(w, h)
    for i in range(n):
        a, d = U(0, 6.28), math.sqrt(R.random()) * w * .36
        C.leaf(R.choice(leaves), w / 2 + math.cos(a) * d, h / 2 + math.sin(a) * d, U(-3.1, 3.1), w * U(.09, .17), k=U(.6, 1.1), col=jit(.15))
    return C

def patch(w, h, leaves, n=160, L=.13, flowers=None):
    """Ground cover seen from above."""
    C = Card(w, h)
    for i in range(n):
        a, d = U(0, 6.28), (R.random() ** .8) * w * .38
        C.leaf(R.choice(leaves), w / 2 + math.cos(a) * d, h / 2 + math.sin(a) * d, a + 1.57 + U(-1, 1), w * L * U(.7, 1.3), k=.5 + .6 * i / n, col=jit())
    return C

def wall(w, h, sets):
    """A bank of undergrowth that closes the view between trunks."""
    C = Card(w, h)
    for i in range(420):
        x = U(60, w - 60); top = h * (.12 + .2 * (math.sin(x * .017) * .5 + .5) + .55 * (abs(x - w / 2) / (w / 2 - 50)) ** 2.5)
        y = U(min(h, top + 50), h + 10); z = i / 420
        k = (.4 + .65 * z) * (1.15 - .5 * (y - top) / h)
        C.leaf(R.choice(R.choice(sets)), x, y, U(-1.6, 1.6), U(36, 70), k=k, col=jit(), squeeze=U(.6, 1))
    return C

# ---------------------------------------------------------------- sources
print('cutting leaves', flush=True)
trop = cut('LeafSet018', 0, sat=.9, gain=.95)
trop2 = cut('LeafSet022', 0)
small = cut('LeafSet024', 0, gain=.9)
olive = cut('LeafSet013', 0, tint=(.95, 1.0, 1.05), sat=.6, gain=1.1)
maple = cut('LeafSet027', 0, sat=.8)
brown = cut('LeafSet011', 0, sat=.55, tint=(.95, 1.0, .8))
ivy = cut('LeafSet017', 0, sat=.8, gain=1.1)
heart = cut('LeafSet023', 1)
isl = cut('island_tree_01', 2, 'leaves', keep=8)
pach = cut('pachira_aquatica_01', 0, 'leaves', keep=4)
jac = cut('jacaranda_tree', 1, 'leaves', grow=6, keep=3, gain=1.2, tint=(.85, 1.05, .9))
fern = cut('fern_02', 0, grow=4, keep=4)
cala = cut('calathea_orbifolia_01', 0, keep=4)
sorrel = cut('shrub_sorrel_01', 0, box=(0, 0, .7, .5), keep=4)
bloom = cut('shrub_sorrel_01', 0, box=(.5, .5, 1, .85), keep=4)
g1 = cut('Foliage001', 0, least=.0008, sat=.85); g6 = cut('Foliage006', 0, least=.0008, sat=.85)
seed = cut('Foliage002', 0, grow=3, keep=4); weed = cut('Foliage003', 0, grow=3, keep=4); 

cards = {}
def add(name, c): cards[name] = c; print(name, flush=True)
add('leaf', spray(512, 512, trop + isl[:4], 80, n=5, per=10, fill=90, dry=brown))
add('leaf2', spray(512, 512, small + trop2, 52, n=6, per=16, fill=160, sub=4))
add('leaf3', spray(448, 448, pach, 115, n=5, per=4, sub=2, fill=34, sq=(.75, 1)))
add('leaf4', spray(384, 384, jac, 130, n=5, per=5, sub=2, fill=40, sq=(.8, 1.1)))
add('autumn', spray(384, 384, maple, 62, n=5, per=9, fill=70))
add('olive', spray(320, 320, olive, 46, n=6, per=16, fill=140, sub=4))
add('bough', bough(384, 384))
add('tree_far', whole(448, 448, small + trop2, 'broad'))
add('tree_far2', whole(448, 448, trop2 + small, 'jungle'))
add('palm_far', whole(384, 384, None, 'palm'))
add('pine_far', whole(256, 512, [sprite_of(cards['bough'])], 'pine'))
add('frond', frond(320, 640, 46, 165, 5, (.22, .32, .10), (.36, .44, .15), lean=1.05, bend=.35))
add('deadfrond', frond(128, 320, 30, 62, 4, (.30, .24, .15), (.45, .37, .24), lean=.9, bend=.4, stemc=(.4, .33, .22)))
add('banana', banana(192, 512, .5))
add('banana2', banana(192, 512, 1.1, (.27, .36, .12)))
add('fern', single(192, 448, fern[0]))
add('taro', single(256, 320, heart[0], .3, k=.9))
add('calathea', single(256, 256, cala[0], .2, k=1.1))
add('vine', vines(192, 512, ivy + heart))
add('grass', tuft(512, 256, g1 + g6, 300, 250, col=(.95, 1, .9), fan=.35, spread=.4, wide=2.2))
add('grass2', tuft(384, 256, g1 + g6, 90, 240, extra=sorrel + small, ne=30, seeds=weed, ns=4, es=.22))
add('drygrass', tuft(384, 256, g1 + g6, 100, 250, col=(1.45, 1.05, .8), seeds=seed, ns=10))
add('reeds', tuft(256, 448, g1 + g6, 60, 440, spread=.2, fan=.25, seeds=seed, ns=8, wide=2.2))
add('flowers', tuft(256, 256, g1, 80, 220, extra=bloom + sorrel, ne=26, es=.16))
add('litter', litter(256, 256, brown + trop2[:2] + small[:2], n=70))
add('cover', patch(320, 320, sorrel + heart + trop2, n=120, L=.16))
add('ivy', patch(320, 320, ivy, n=200, L=.12))
add('wall', wall(640, 320, [trop, trop2, pach, heart, fern]))

# ---------------------------------------------------------------- pack
W = H = 2048; G = 64; occ = np.zeros((H // G, W // G), bool); A = np.zeros((H, W, 4), np.float32); N = np.zeros((H, W, 3), np.float32); N[..., :2] = .5; N[..., 2] = .5
M = {}
TARGET = {'litter': .2, 'deadfrond': .30, 'autumn': .32, 'drygrass': .33, 'flowers': .29, 'olive': .32, 'bough': .22, 'pine_far': .2, 'tree_far': .23, 'tree_far2': .22, 'wall': .24, 'grass': .24, 'grass2': .24}
for name in sorted(cards, key=lambda k: -cards[k].w * cards[k].h):
    C = cards[name]; gw, gh = math.ceil(C.w / G), math.ceil(C.h / G)
    pos = next(((x, y) for y in range(H // G - gh + 1) for x in range(W // G - gw + 1) if not occ[y:y + gh, x:x + gw].any()), None)
    if pos is None: raise SystemExit(f'atlas full at {name}')
    occ[pos[1]:pos[1] + gh, pos[0]:pos[0] + gw] = True; x, y = pos[0] * G, pos[1] * G
    solid = C.a > .5
    ii = ndimage.distance_transform_edt(~solid, return_distances=False, return_indices=True)
    c = C.c[ii[0], ii[1]]; n = C.n[ii[0], ii[1]]
    mean = C.c[solid].mean(); c = np.clip(c * (TARGET.get(name, .27) / max(mean, .01)), 0, 1)
    a = C.a.copy(); a[:3] = 0; a[-3:] = 0; a[:, :3] = 0; a[:, -3:] = 0
    A[y:y + C.h, x:x + C.w, :3] = c; A[y:y + C.h, x:x + C.w, 3] = a
    thick = np.clip(ndimage.gaussian_filter(a, 8) * 1.1 - .1, 0, 1)
    N[y:y + C.h, x:x + C.w] = np.dstack([np.clip(n, -1, 1) * .5 + .5, thick])
    M[name] = [round(v, 5) for v in ((x + 2) / W, (y + 2) / H, (x + C.w - 2) / W, (y + C.h - 2) / H, C.w / C.h)]
Image.fromarray((A * 255 + .5).astype(np.uint8)).save(f'{out}/foliage.webp', quality=80, method=6, exact=True, alpha_quality=90)
Image.fromarray((N * 255 + .5).astype(np.uint8)).resize((1024, 1024), Image.LANCZOS).save(f'{out}/foliage_n.webp', quality=72, method=6)
open(man, 'w').write('// Generated by tests/cryptonomicon/art/foliage_scan.py\nexport const CARDS = ' + json.dumps(M) + ';\n')
print(os.path.getsize(f'{out}/foliage.webp') // 1024, 'KB')
