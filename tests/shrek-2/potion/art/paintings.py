"""Oil paintings for act 2's walls.
Portraits are painted over renders of the game's own cast (sitters.mjs). Still lifes and landscapes are
CC0 works from the Cleveland Museum of Art, cropped and regraded. Used by deco2.py and deco.py."""
import os, json, math, random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageOps
from scipy import ndimage
from texlib import *
from fetch import get, SRC

# id -> (accession number, credit)
MUSEUM = {
    120286: ('1941.14', 'Pierre-Auguste Renoir, Roses in a Vase (c. 1890)'),
    149562: ('1979.137', 'Henri Fantin-Latour, Roses in a Vase (1878)'),
    173480: ('1915.687', 'Martin Johnson Heade, Apple Blossoms (1873)'),
    115067: ('1935.233', 'Odilon Redon, Vase of Flowers (c. 1905)'),
    136207: ('1960.108', 'Ambrosius Bosschaert, Flowers in a Glass (1606)'),
    150840: ('1982.246', 'Simon Verelst, Flowers in a Vase (c. 1669)'),
    150038: ('1980.251', 'Antoine-Claude Ponthus-Cinier, Châteauvieux-sur-Suran (1848)'),
    147464: ('1973.2', 'Salomon van Ruysdael, Castle on a River (1644)'),
    125093: ('1946.73', 'Claude Lorrain, Italian Landscape (c. 1630)'),
    135483: ('1958.472', 'Salvator Rosa, Ruins in a Rocky Landscape (c. 1640)'),
    166510: ('2008.290', 'Follower of Cornelis de Heem, Still-Life with Crayfish, Oysters, and Fruit'),
}


def museum(i):
    p = f'{SRC}/art/{i}.jpg'
    if not os.path.exists(p):
        a = json.loads(get(f'https://openaccess-api.clevelandart.org/api/artworks/{i}'))['data']
        assert a['share_license_status'] == 'CC0', i
        get(a['images']['web']['url'], p)
    return Image.open(p).convert('RGB')


def fit(im, w, h, cx=.5, cy=.5, zoom=1.0):
    k = max(w / im.width, h / im.height) * zoom; cw, ch = w / k, h / k
    x = min(max(cx * im.width - cw / 2, 0), im.width - cw); y = min(max(cy * im.height - ch / 2, 0), im.height - ch)
    return np.asarray(im.resize((w, h), Image.LANCZOS, box=(x, y, x + cw, y + ch)), np.float32) / 255


def arr(im): return np.asarray(im.convert('RGB'), np.float32) / 255


def canvas(c, seed=0, k=1.0):
    """Varnish, weave and a soft vignette."""
    H, W = c.shape[:2]; yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    weave = (np.sin(xx * 2.1) * np.sin(yy * 2.1)) * .012 * k
    n = fbm(max(H, W), 5, 4, seed)[:H, :W]
    d = np.hypot((xx / W - .5) * 2, (yy / H - .5) * 2)
    c = c * (1 + weave + (n - .5) * .08 * k)[..., None] * (1 - .35 * k * np.clip(d - .6, 0, 1))[..., None]
    return np.clip(c, 0, 1)


def kuwahara(c, r=3):
    l = lum(c); s = r + 1
    m = ndimage.uniform_filter(l, s); v = ndimage.uniform_filter(l * l, s) - m * m
    mc = np.stack([ndimage.uniform_filter(c[..., i], s) for i in range(3)], -1)
    o = r // 2 + 1; best = np.full(l.shape, 1e9, np.float32); out = c.copy()
    for dy, dx in ((-o, -o), (-o, o), (o, -o), (o, o)):
        vv = np.roll(v, (dy, dx), (0, 1)); cc = np.roll(mc, (dy, dx), (0, 1)); sel = vv < best
        best[sel] = vv[sel]; out[sel] = cc[sel]
    return out


def strokes(c, seed=0, sizes=(14, 8, 4), keep=None, jit=.04):
    """Repaints an image in layers of brush strokes that follow its edges. keep: mask where fine strokes gather."""
    H, W = c.shape[:2]; r = random.Random(seed)
    l = ndimage.gaussian_filter(lum(c), 2); gy, gx = np.gradient(l)
    jxx, jyy, jxy = [ndimage.gaussian_filter(a, 6) for a in (gx * gx, gy * gy, gx * gy)]
    ang = .5 * np.arctan2(2 * jxy, jxx - jyy) + np.pi / 2; coh = np.hypot(jxx - jyy, 2 * jxy) / (jxx + jyy + 1e-7)
    out = img(ndimage.gaussian_filter(c, (sizes[0] / 2, sizes[0] / 2, 0))); d = ImageDraw.Draw(out)
    flow = fbm(max(H, W), 3, 2, seed)[:H, :W] * 6
    for li, s in enumerate(sizes):
        src = ndimage.gaussian_filter(c, (s / 3, s / 3, 0))
        cur = arr(out); err = np.abs(cur - src).mean(-1)
        n = int(W * H / (s * s) * (1.6 if li == 0 else 1.2))
        for _ in range(n):
            x, y = r.randrange(W), r.randrange(H)
            if li and err[y, x] < .025 and not (keep is not None and keep[y, x] > .5 and r.random() < .5): continue
            if li == len(sizes) - 1 and keep is not None and keep[y, x] < .5 and r.random() < .7: continue
            a = ang[y, x] if coh[y, x] > .3 and jxx[y, x] + jyy[y, x] > 1e-6 else flow[y, x]
            a += r.uniform(-.25, .25); L = s * r.uniform(.8, 1.8); dx, dy = math.cos(a) * L, math.sin(a) * L
            col = np.clip(src[y, x] * (1 + r.uniform(-jit, jit)) * 255, 0, 255).astype(int)
            d.line([(x - dx, y - dy), (x + dx, y + dy)], fill=tuple(col), width=max(1, int(s * .8)))
    return arr(out)


def sitter(k):
    b, w = [arr(Image.open(f'{SRC}/sitters/{k}_{i}.png')) for i in (0, 1)]
    a = np.clip(1 - (w - b).mean(-1), 0, 1)
    a = np.clip((a - .04) / .9, 0, 1)
    c = np.clip(b / np.maximum(a[..., None], .05), 0, 1)
    return c, a


def sky(W, H, top, bot, cloud, seed, src=147464, box=(.0, .0, .6, .55)):
    """A painted sky borrowed from an old landscape and recoloured."""
    im = museum(src); x0, y0, x1, y1 = box
    im = im.crop((int(x0 * im.width), int(y0 * im.height), int(x1 * im.width), int(y1 * im.height)))
    l = norm01(lum(fit(im, W, H)), 2, 98)
    t = np.linspace(0, 1, H)[:, None, None]
    base = hexc(top) * (1 - t) + hexc(bot) * t
    return np.clip(base * (.75 + .5 * l[..., None]) * (1 - .5 * l[..., None]) + hexc(cloud) * .6 * l[..., None] ** 2, 0, 1)


def drape_bg(W, H, bg, cloth, seed):
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32) / np.array([H, W], np.float32)[:, None, None]
    n = fbm(max(H, W), 4, 5, seed)[:H, :W]
    glow = np.exp(-(((xx - .45) / .45) ** 2 + ((yy - .4) / .45) ** 2))
    c = hexc(bg) * (.35 + 1.1 * glow[..., None]) * (.8 + .4 * n[..., None])
    # a column on the right and a swagged curtain on the left
    col = (xx > .8) & (xx < .95); sh = np.cos((xx - .85) * 14).clip(0, 1)
    c = np.where(col[..., None], hexc(bg) * (.5 + .8 * sh[..., None]) * (.85 + .3 * n[..., None]), c)
    edge = .34 - .26 * np.sin(np.clip(yy, 0, .75) / .75 * 1.57) + .12 * np.clip(yy - .75, 0, 1)
    f = np.sin((xx / np.maximum(edge, .05)) * 16 + yy * 5 + n * 2) * .5 + .5
    f2 = np.sin(yy * 30 - xx * 22 + n * 3) * .5 + .5
    fold = np.where(yy < .3, f2, f)
    cl = hexc(cloth) * (.3 + .9 * fold[..., None] ** 1.5)
    m = smooth(0, .015, edge - xx)[..., None]
    top = smooth(0, .02, .1 + .06 * np.sin(xx * 9) - yy)[..., None]
    return np.clip(c * (1 - np.maximum(m, top)) + cl * np.maximum(m, top), 0, 1)


def portrait(k, bg, W=384, H=480, seed=1, scale=1.0, dy=0.0, warm=(1.04, .98, .9), sat=.9, sparkle=False):
    c, a = sitter(k)
    sw, sh_ = int(W * scale), int(W * scale * c.shape[0] / c.shape[1])
    rs = lambda q: np.asarray(img(q).resize((sw, sh_), Image.LANCZOS), np.float32) / 255
    c, a = rs(c), rs(a)
    C_ = np.zeros((H, W, 3), np.float32); A = np.zeros((H, W), np.float32)
    ox, oy = (W - sw) // 2, H - sh_ + int(dy * H)
    ys, xs = slice(max(0, oy), min(H, oy + sh_)), slice(max(0, ox), min(W, ox + sw))
    sy, sx = slice(ys.start - oy, ys.stop - oy), slice(xs.start - ox, xs.stop - ox)
    C_[ys, xs] = c[sy, sx]; A[ys, xs] = a[sy, sx]
    if oy + sh_ < H: C_[oy + sh_:] = C_[oy + sh_ - 1]; A[oy + sh_:] = A[oy + sh_ - 1]
    # soften the studio light into something painted
    l = lum(C_)[..., None]; C_ = l + (C_ - l) * sat
    yy_, xx_ = np.mgrid[0:H, 0:W].astype(np.float32); side = np.clip(1.12 - .45 * (xx_ / W) - .3 * smooth(.5, 1, yy_ / H), .5, 1.2)
    C_ = np.clip(C_ * np.array(warm) * side[..., None], 0, 1); C_ = C_ * C_ * (3 - 2 * C_) * .5 + C_ * .5
    shadow = ndimage.gaussian_filter(np.roll(A, (8, 14), (0, 1)), 12)
    comp = bg * (1 - .35 * shadow[..., None]) * (1 - A[..., None]) + C_ * A[..., None]
    if sparkle:
        r = random.Random(seed); im = img(comp); d = ImageDraw.Draw(im, 'RGBA')
        for _ in range(40):
            x, y = r.uniform(0, W), r.uniform(0, H * .8)
            if A[int(y), int(x)] > .2: continue
            q = r.uniform(1, 3.5); d.ellipse([x - q, y - q, x + q, y + q], fill=(255, 240, 200, 200))
            if q > 3: d.line([(x - q * 3, y), (x + q * 3, y)], fill=(255, 240, 200, 150)); d.line([(x, y - q * 3), (x, y + q * 3)], fill=(255, 240, 200, 150))
        comp = arr(im)
    p = strokes(comp, seed, (12, 6, 3), keep=A)
    yy = np.linspace(0, 1, H)[:, None]
    fine = (A * (1 - smooth(.45, .8, yy)))[..., None]  # faces stay crisp
    fine = ndimage.gaussian_filter(fine, (6, 6, 0))
    out = p * (1 - .65 * fine) + kuwahara(comp, 2) * .65 * fine
    return canvas(out, seed)


def old(i, W, H, cx=.5, cy=.5, zoom=1.0, lift=1.0, sat=1.0, tint=(1, 1, 1)):
    c = fit(museum(i), W, H, cx, cy, zoom)
    lo, hi = np.percentile(lum(c), [1, 99.5]); c = np.clip((c - lo * .7) / (hi - lo * .7 + 1e-3), 0, 1) ** (1 / lift)
    l = lum(c)[..., None]; c = np.clip((l + (c - l) * sat) * np.array(tint), 0, 1)
    return canvas(c * .92 + .03, i % 97, .6)


def portraits(W=384, H=480):
    return {
        'oil_fairy0': portrait('fairy0', sky(W, H, '#6a8ab8', '#e8c0a8', '#fff0e0', 1), W, H, 1, sparkle=True, sat=1.0, warm=(1.05, 1, .97)),
        'oil_fairy1': portrait('fairy1', sky(W, H, '#8a78a8', '#f0b890', '#ffe8d8', 2, 125093, (.45, 0, 1, .5)), W, H, 2, sparkle=True, sat=1.0, warm=(1.06, .99, .96)),
        'oil_fairy2': portrait('fairy2', drape_bg(W, H, '#6a5a78', '#7a2a4a', 3), W, H, 3, sparkle=True, warm=(1.04, 1, .98)),
    }


def royals(W=384, H=480):
    return {
        'oil_king': portrait('king', drape_bg(W, H, '#5a4a38', '#7a1c20', 4), W, H, 4),
        'oil_queen': portrait('queen', drape_bg(W, H, '#44504e', '#5a2a4a', 5), W, H, 5),
        'oil_prince': portrait('prince', drape_bg(W, H, '#5a4a60', '#8a2a2a', 6), W, H, 6),
    }


def gallery():
    return {
        **portraits(),
        'oil_fl0': old(149562, 224, 288, lift=1.35, sat=1.1),
        'oil_fl1': old(173480, 224, 288, lift=1.3, sat=1.2),
        'oil_fl2': old(115067, 224, 288, cy=.6, lift=1.05),
        'oil_fl3': old(120286, 224, 288, cx=.45, lift=1.2, sat=1.1),
        'oil_fl4': old(136207, 224, 288, lift=1.4),
        'oil_fl5': old(150840, 224, 288, lift=1.5, sat=1.1),
    }


def classics():
    """Replacements for the first atlas's paintings, at their old sizes."""
    W, H = 384, 512
    R = {**royals(W, H), 'oil_fairy0': portrait('fairy0', sky(W, H, '#6a8ab8', '#e8c0a8', '#fff0e0', 1), W, H, 1, sparkle=True, sat=1.0, warm=(1.05, 1, .97))}
    sm = lambda c, w=192, h=256: arr(img(c).resize((w, h), Image.LANCZOS))
    return {'king': sm(R['oil_king']), 'queen': sm(R['oil_queen']), 'prince': sm(R['oil_prince']), 'fairy': sm(R['oil_fairy0']),
            'lord': old(166510, 192, 256, cx=.45, lift=1.4), 'flowers0': old(149562, 192, 256, lift=1.35, sat=1.1), 'flowers1': old(136207, 192, 256, lift=1.4),
            'land0': old(150038, 256, 192, lift=1.2), 'land1': old(135483, 256, 192, lift=1.3, tint=(1.05, 1, .92))}


if __name__ == '__main__':
    import sys
    G = {**portraits(), **royals()} if 'r' in sys.argv else gallery()
    ims = [img(v).resize((256, 320)) for v in G.values()]
    s = Image.new('RGB', (256 * min(5, len(ims)), 320 * ((len(ims) + 4) // 5)))
    for i, im in enumerate(ims): s.paste(im, (i % 5 * 256, i // 5 * 320))
    s.save('/tmp/w/oil.jpg', quality=88)
