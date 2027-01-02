"""Packs painted artwork into texture atlases for the quest sets.

  pip install --target /tmp/py numpy scipy pillow
  PYTHONPATH=/tmp/py Q_ART=/path/to/sources python3 tests/shrek-the-third/quest/build/art.py [stage] [...]

Sources are original paintings made with an image generator from written prompts (see CREDITS.md). Cut-outs are
painted on flat magenta. Each atlas becomes assets/quest/art/<name>.webp, and the rectangles go to
story/quest/kit/artmap.js. Atlases not rebuilt keep their rectangles.
"""
import json, os, re, sys
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage as nd

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.normpath(os.path.join(HERE, '../../../../games/shrek-the-third'))
OUT = os.path.join(GAME, 'assets/quest/art')
MAP = os.path.join(GAME, 'story/quest/kit/artmap.js')
SRC = os.environ.get('Q_ART', '/tmp/o/gen')


def load(name):
    for e in ('.png', '.jpg', '.webp'):
        p = os.path.join(SRC, name + e)
        if os.path.exists(p): return np.asarray(Image.open(p).convert('RGB')).astype(np.float32) / 255
    raise FileNotFoundError(name)


def key(img, lo=.3, hi=.65, clean=False):
    """Alpha and despilled colour for art painted on magenta."""
    r, g, b = img[..., 0], img[..., 1], img[..., 2]
    m = np.minimum(r, b) - g
    edge = np.concatenate([m[:6].ravel(), m[-6:].ravel(), m[:, :6].ravel(), m[:, -6:].ravel()])
    bg = max(.3, float(np.median(edge)))
    a = 1 - np.clip((m / bg - lo) / (hi - lo), 0, 1)
    a = nd.grey_erosion(a, size=(3, 3))
    a = nd.gaussian_filter(a, .7)
    a = np.clip((a - .25) / .5, 0, 1)
    solid = a > .9
    # drop specks
    lab, n = nd.label(a > .5)
    if n:
        sizes = nd.sum(np.ones_like(a), lab, range(1, n + 1))
        keep = np.isin(lab, [i + 1 for i, s in enumerate(sizes) if s > 60])
        a = a * nd.binary_dilation(keep, iterations=3)
        solid &= keep
    out = img.copy()
    # pull magenta spill out of the rim
    rim = np.ones_like(a) if clean else (~nd.binary_erosion(solid, iterations=4)).astype(np.float32)
    spill = np.clip(np.minimum(out[..., 0], out[..., 2]) - out[..., 1], 0, 1) * rim
    out[..., 0] -= spill; out[..., 2] -= spill
    if clean:  # foliage and timber carry no pink at all
        out[..., 2] = np.minimum(out[..., 2], out[..., 1] * 1.02)
        out[..., 0] = np.where(spill > .02, np.minimum(out[..., 0], out[..., 1] * 1.15), out[..., 0])
    inner = nd.binary_erosion(solid, iterations=2 if clean else 1)
    return bleed(out, inner if inner.any() else solid), a


def bleed(rgb, solid):
    """Extend colour outward from the solid pixels so filtering never shows the key colour."""
    idx = nd.distance_transform_edt(~solid, return_distances=False, return_indices=True)
    return rgb[idx[0], idx[1]]


def pieces(img, grid, names, **k):
    """Split a keyed sheet laid out on a (cols, rows) grid. Each blob goes to the cell holding its centre. clean=True strips pink from foliage."""
    rgb, a = key(img, **k)
    H, W = a.shape; cols, rows = grid
    lab, n = nd.label(nd.binary_dilation(a > .5, iterations=6))
    cen = nd.center_of_mass(np.ones_like(a), lab, range(1, n + 1))
    out = {}
    for i, name in enumerate(names):
        if not name: continue
        cx, cy = i % cols, i // cols
        ids = [j + 1 for j, (y, x) in enumerate(cen) if int(x * cols / W) == cx and int(y * rows / H) == cy]
        m = np.isin(lab, ids); al = a * m
        ys, xs = np.where(al > .1)
        y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
        out[name] = np.dstack([rgb[y0:y1, x0:x1], al[y0:y1, x0:x1]])
    return out


def grade(p, sat=1., gain=1., tint=(1, 1, 1), lift=0.):
    c = p[..., :3]; l = (c * [.3, .59, .11]).sum(-1, keepdims=True)
    c = np.clip((l + (c - l) * sat) * gain * np.array(tint) + lift, 0, 1)
    return np.dstack([c, p[..., 3:]]) if p.shape[-1] == 4 else c


def resize(p, w, h):
    ch = [np.asarray(Image.fromarray((np.clip(p[..., i], 0, 1) * 255).astype(np.uint8)).resize((w, h), Image.LANCZOS)) for i in range(p.shape[-1])]
    return np.dstack(ch).astype(np.float32) / 255


def save(p, name, q=82):
    os.makedirs(OUT, exist_ok=True)
    im = Image.fromarray((np.clip(p, 0, 1) * 255 + .5).astype(np.uint8), 'RGBA' if p.shape[-1] == 4 else 'RGB')
    path = os.path.join(OUT, name + '.webp'); im.save(path, quality=q, method=6, exact=True, alpha_quality=90)
    print(f'  {name}.webp {im.size[0]}x{im.size[1]} {os.path.getsize(path) // 1024} KB')


def pack(name, items, size=2048, pad=8, q=72, weight=None):
    """Shelf-pack pieces into one square atlas at the largest scale that fits."""
    weight = weight or {}
    order = sorted(items, key=lambda k: -items[k].shape[0] * weight.get(k, 1))

    def attempt(s):
        x = y = pad; row = 0; at = {}
        for k in order:
            f = s * weight.get(k, 1); h, w = int(items[k].shape[0] * f), int(items[k].shape[1] * f)
            if w + 2 * pad > size: return None
            if x + w + pad > size: x = pad; y += row + pad; row = 0
            if y + h + pad > size: return None
            at[k] = (x, y, w, h); x += w + pad; row = max(row, h)
        return at
    lo, hi = .1, 4.
    for _ in range(18):
        mid = (lo + hi) / 2
        if attempt(mid): lo = mid
        else: hi = mid
    at = attempt(lo); sheet = np.zeros((size, size, 4), np.float32)
    for k, (x, y, w, h) in at.items():
        p = resize(items[k], w, h); e = pad // 2
        big = np.pad(p, ((e, e), (e, e), (0, 0)), mode='edge'); big[:e, :, 3] = 0; big[-e:, :, 3] = 0; big[:, :e, 3] = 0; big[:, -e:, 3] = 0
        sheet[y - e:y + h + e, x - e:x + w + e] = big
    save(sheet, name, q)
    return {k: [round(x / size, 5), round(y / size, 5), round(w / size, 5), round(h / size, 5)] for k, (x, y, w, h) in sorted(at.items())}


def opaque(p): return np.dstack([p, np.ones(p.shape[:2], np.float32)])


def sharpen(p, r=2, amt=60):
    im = Image.fromarray((np.clip(p, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.UnsharpMask(r, amt, 2))
    return np.asarray(im).astype(np.float32) / 255


# ---------------------------------------------------------------- the theatre
def stage():
    M = {}
    # backdrop: the moon is lifted out because a separate disc hangs in front of it
    b = load('q3-backdrop'); H, W = b.shape[:2]
    yy, xx = np.mgrid[:H, :W]; cx, cy, R = W * .5, H * .242, H * .2
    d = np.hypot(xx - cx, yy - cy) / R
    ring = (d > 1.25) & (d < 1.6) & (yy < H * .4)
    base = np.median(b[ring], axis=0)
    sky = b[int(H * .02):int(H * .24), int(W * .14):int(W * .34)]
    det = sky - nd.gaussian_filter(sky, (12, 12, 0))
    det = np.concatenate([det, det[::-1]], 0); det = np.concatenate([det, det[:, ::-1]], 1)
    fill = base + np.tile(det, (H // det.shape[0] + 1, W // det.shape[1] + 1, 1))[:H, :W]
    k = np.clip((1.5 - d) / .45, 0, 1)[..., None] * np.clip((H * .56 - yy) / (H * .06), 0, 1)[..., None]
    b = np.clip(b * (1 - k) + fill * k, 0, 1)
    # the cloth darkens toward its top and side edges
    ex = np.minimum(xx, W - 1 - xx) / W; ey = yy / H
    b = b * (np.clip(.25 + np.minimum(ex * 6, ey * 4), 0, 1) ** 1.5)[..., None]
    save(sharpen(resize(grade(b, .72, 1., (1.02, 1.03, .95)), 2048, 1152), 2, 40), 'stage-sky', 72)

    nat = {}
    nat.update({k: grade(v, .8, .95, (1.04, 1, .9)) for k, v in pieces(load('q3-plants'), (2, 2), ['willow', 'agave', 'reeds', 'fern'], clean=True).items()})
    nat.update({k: grade(v, .85, .95) for k, v in pieces(load('q3-trees'), (3, 1), ['deadtree', 'oak', None], clean=True, lo=.2, hi=.5).items()})
    nat.update({k: grade(v, .8, .95, (1.05, 1, .88)) for k, v in pieces(load('q3-fronds'), (2, 1), ['canopy', 'swords'], clean=True).items()})
    d = pieces(load('q3-drape2'), (1, 1), ['drape'], clean=True)['drape']
    nat['drape'] = grade(np.dstack([np.clip((d[..., :3] - .3) * 1.15 + .3, 0, 1), d[..., 3]]), .7, 1., (1.08, 1, .9))
    del nat['canopy']
    cl = pieces(load('q3-clouds2'), (2, 2), [f'cloud{i}' for i in range(4)])
    nat.update({k: grade(v, .6) for k, v in cl.items()})
    M['stage-flats'] = pack('stage-flats', nat, weight={'drape': 1.15, 'swords': 1.2, 'cloud0': .75, 'cloud1': .75, 'cloud2': .75, 'cloud3': .75})

    show = pieces(load('q3-flats1'), (2, 2), ['griffin', 'deer', 'cactus', 'wave'])
    show.update(pieces(load('q3-flats2'), (1, 2), ['waves', 'hills']))
    show.update(pieces(load('q3-flats3'), (2, 1), ['dunes', 'rocks']))
    show.update(pieces(load('q3-flats4'), (2, 1), ['sun', 'moon']))
    show = {k: grade(v, .88) for k, v in show.items()}
    mo = show['moon']; c = mo[..., :3]; l = c.mean(-1, keepdims=True)
    c = .66 + (c - .66) * .42  # soften the monogram
    show['moon'] = grade(np.dstack([c, mo[..., 3]]), .6, 1., (.95, .97, 1.05))
    M['stage-show'] = pack('stage-show', show, weight={'moon': 1., 'rocks': 1.1, 'dunes': 1.7, 'sun': .8})

    f = load('q3-floor2'); rgb, a = key(f, lo=.15, hi=.4, clean=True)
    ys, xs = np.where(a > .5); y0, y1, x0, x1 = ys.min(), ys.max(), xs.min(), xs.max()
    f = resize(rgb[y0:y1, x0:x1], 1024, 1024)
    l = (f * [.3, .59, .11]).sum(-1, keepdims=True); l = 1 + (l / np.median(l) - 1) * .8
    f = np.clip(l * np.array([.5, .45, .35]), 0, 1)  # the tone of the deck around it
    save(f, 'stage-floor', 82)
    # relief from the carving: dark grooves sit low
    l = (f * [.3, .59, .11]).sum(-1); h = l - nd.gaussian_filter(l, 14); h = nd.gaussian_filter(h, 1.2)
    h = np.clip(.5 + h * 6, 0, 1)
    gy, gx = np.gradient(h * 6)
    n = np.dstack([-gx, gy, np.ones_like(h)]); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    save(resize(np.dstack([n[..., 0] * .5 + .5, n[..., 1] * .5 + .5, h]), 512, 512), 'stage-floor-n', 85)
    return M


SETS = {'stage': stage}

if __name__ == '__main__':
    cur = {}
    if os.path.exists(MAP): cur = json.loads(re.search(r'= (\{.*\});', open(MAP).read(), re.S).group(1))
    for s in sys.argv[1:] or SETS: cur.update(SETS[s]())
    body = ',\n'.join(f'"{k}": {{\n' + ',\n'.join(f'  "{n}": {json.dumps(r)}' for n, r in v.items()) + '\n}' for k, v in sorted(cur.items()))
    open(MAP, 'w').write('// Written by tests/shrek-the-third/quest/build/art.py: [x, y, w, h] of each painting in its atlas, top row first.\nexport const ART = {\n' + body + '\n};\n')
