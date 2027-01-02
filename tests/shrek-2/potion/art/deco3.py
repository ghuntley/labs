"""Third decoration atlas, with relief: tooled book spines, carved panels, woven carpets and tapestries,
botanical plates, labels and far shelves of bottles.
Output: assets/potion/tex/deco3.webp, deco3_n.webp, deco3_r.webp and deco3.json."""
import json, math, random, os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage
from texlib import *
from deco import Pic, C, sh, mix, SS, font
from paintings import museum, fit, arr, old, royals, portrait, sky

N = 2048

ART3 = {
    135597: ('1959.14', 'Pierre-Joseph Redouté, Cabbage Rose (1817–24)'),
    380082: ('2020.164', 'De Gouy after Pierre-Joseph Redouté, Turban Lily (1802–16)'),
    118182: ('1939.287', 'Henri Joseph Redouté, Crown Imperial Fritillary (1827)'),
    128284: ('1951.276', 'Robert John Thornton, The Pontic Rhododendron (1799–1807)'),
    172571: ('2015.61', 'Classical Turkish Carpet with the Lotto Pattern (1600–1650)'),
    108857: ('1926.533', 'Royal Carpet with Silk and Metal Thread (1600–1625)'),
    137340: ('1962.263', 'Carpet, Herat (1500s)'),
    122570: ('1942.824', 'Millefleurs Tapestry with Medici Coat of Arms (1520s)'),
    136290: ('1960.176.2', 'Youth, from the Château de Chaumont set (1512–15)'),
    124763: ('1946.247', 'Savonnerie Panel: Autumn (c. 1717)'),
}


class Piece:
    def __init__(s, c, a=None, h=None, rough=.6, metal=0.0, k=3.0):
        s.c = np.clip(c, 0, 1).astype(np.float32); H, W = s.c.shape[:2]; s.H, s.W = H, W
        full = lambda v: np.broadcast_to(np.asarray(v, np.float32), (H, W)).copy()
        s.a = full(1.0 if a is None else a); s.h = full(.5 if h is None else h); s.r = full(rough); s.m = full(metal); s.k = k


def nz(H, W, base=6, oct=4, seed=0, aniso=(1, 1)): return fbm(max(H, W), base, oct, seed, aniso)[:H, :W]


def grid(H, W): return np.mgrid[0:H, 0:W].astype(np.float32)


def from_pic(p):
    a = np.asarray(p.im.resize((p.w // SS, p.h // SS), Image.LANCZOS), np.float32) / 255
    return a[..., :3], a[..., 3]


def mask(W, H, draw, ss=3):
    im = Image.new('L', (W * ss, H * ss), 0); draw(ImageDraw.Draw(im), ss)
    return np.asarray(im.resize((W, H), Image.LANCZOS), np.float32) / 255


def dome(m, r):
    """Rounds a flat mask into a raised cushion."""
    d = ndimage.distance_transform_edt(m > .5); return np.sqrt(np.clip(d / r, 0, 1)) * m


def cavity(h, s=4, k=3.0): return np.clip(1 + (h - ndimage.gaussian_filter(h, s)) * k, .45, 1.25)


# ------------------------------------------------------------------ books
SPINES = ['#7a2a24', '#8a3a2a', '#5a1e22', '#2e4a6a', '#34506a', '#26384e', '#3a5a34', '#4a6a3a', '#2a4434', '#8a5a2a', '#a07a40', '#6a4426',
          '#5a2e4a', '#7a3a5a', '#4a3a6a', '#b08a48', '#c0a878', '#3a2a20', '#a04a30', '#2e5a5a', '#9a6a2a', '#6a2a3a', '#445a7a', '#7a6a3a']


def spine(i, W=32, H=192):
    r = random.Random(100 + i); base = hexc(SPINES[i % len(SPINES)]) * r.uniform(.9, 1.1)
    yy, xx = grid(H, W); u = (xx + .5) / W * 2 - 1; v = yy / H
    curve = np.sqrt(np.clip(1 - u * u * .9, 0, 1))
    n = nz(H, W, 12, 4, i); fine = np.random.default_rng(i).random((H, W)).astype(np.float32)
    c = np.ones((H, W, 3), np.float32) * base * (.85 + .3 * n[..., None]) * (.95 + .1 * fine[..., None])
    h = curve * .6 + n * .05; gold = np.zeros((H, W), np.float32)
    style = i % 6
    ribs = [.12, .3, .48, .66, .84] if style in (0, 3) else [.1, .9] if style in (1, 4) else [.08, .14, .86, .92] if style == 2 else [.2, .5, .8]
    for t in ribs:
        b = np.exp(-((v - t) / .012) ** 2); h += b * .25; c *= (1 + .15 * b)[..., None]
        if style != 4: gold = np.maximum(gold, ((np.abs(np.abs(v - t) - .025) < .005) & (np.abs(u) < .8)).astype(np.float32))
    # title label
    if style in (0, 1, 3, 5):
        t0, t1 = (.15, .27) if style in (0, 3) else (.16, .4) if style == 1 else (.24, .46)
        lab = (v > t0) & (v < t1) & (np.abs(u) < .78)
        lc = hexc(r.choice(['#1e1a18', '#5a1a1a', '#1e3a2a', '#c8b890', '#2a2a4a']))
        c[lab] = lc * (.9 + .2 * n[lab][:, None]); h += lab * .05
        for j in range(3 if t1 - t0 > .15 else 2):
            tv = t0 + (t1 - t0) * (j + 1) / (4 if t1 - t0 > .15 else 3); w = r.uniform(.35, .6)
            line = (np.abs(v - tv) < .008) & (np.abs(u) < w) & ((xx.astype(int) // 2 + j) % 4 != 0)
            if lc.mean() > .5: c[line] = hexc('#2a2018')
            else: gold[line] = 1
    # ornaments in the compartments
    if style in (0, 2, 3):
        for t in ((.39, .57, .75) if style != 2 else (.5,)):
            d = np.abs(u) * .5 + np.abs(v - t) * 6; gold = np.maximum(gold, ((d < .28) & (d > .12) | (d < .06)).astype(np.float32))
    if style == 4:
        t = (v > .3) & (v < .7) & (np.abs(u) < .12) & ((yy.astype(int) // 5) % 5 != 0); gold[t] = 1
    wear = smooth(.82, 1, np.abs(u)) * .5 + (1 - smooth(0, .05, np.minimum(v, 1 - v))) * .6
    c = c + (hexc('#b8a080') - c) * (wear * n * .6)[..., None]
    gold *= smooth(.2, .5, n + .2)
    c = c * (1 - gold[..., None]) + hexc('#d0a850') * gold[..., None]
    c *= (.55 + .5 * curve)[..., None]
    return Piece(c, None, h + gold * .05, .55 - .25 * gold, gold * .8, 4)


def shelfrow(seed, W=768, H=160, pal=SPINES):
    """A whole shelf of spines on transparency, for upper shelves."""
    r = random.Random(seed); c = np.zeros((H, W, 3), np.float32); a = np.zeros((H, W), np.float32); h = np.zeros((H, W), np.float32); g = np.zeros((H, W), np.float32)
    x = 2; cache = {}
    def get(i, w, hh):
        s = cache.setdefault(i, spine(i)); rs = lambda q: np.asarray(img(q).resize((w, hh), Image.BILINEAR), np.float32) / 255
        return rs(s.c), rs(s.h), rs(s.m)
    while x < W - 12:
        if r.random() < .07 and x < W - 110:
            y = H
            for j in range(r.randint(2, 4)):
                t = r.randint(14, 22); L = r.randint(80, 100); o = r.randint(0, 8); cc, hh, gg = get(r.randrange(24), t, L)
                c[y - t:y, x + o:x + o + L] = np.rot90(cc); h[y - t:y, x + o:x + o + L] = np.rot90(hh); g[y - t:y, x + o:x + o + L] = np.rot90(gg); a[y - t:y, x + o:x + o + L] = 1; y -= t
            x += 110; continue
        if r.random() < .04: x += r.randint(6, 20); continue
        run = r.randint(1, 5) if r.random() < .3 else 1; i0 = r.randrange(24); w0 = r.randint(12, 30); h0 = int(H * r.uniform(.66, .98))
        for _ in range(run):
            if x + w0 > W - 2: break
            cc, hh, gg = get(i0, w0, h0); k = r.uniform(.8, 1.1)
            c[H - h0:, x:x + w0] = cc * k; h[H - h0:, x:x + w0] = hh; g[H - h0:, x:x + w0] = gg; a[H - h0:, x:x + w0] = 1; x += w0
    return Piece(c, a, h, .6 - .3 * g, g, 4)


def pages(W=128, H=64):
    rng = np.random.default_rng(5); l = rng.uniform(.8, 1, H)[:, None] * np.ones((1, W)); n = nz(H, W, 4, 3, 5)
    return Piece(hexc('#d8c8a4') * (l * (.9 + .15 * n))[..., None], None, l * .3, .85, 0, 1.5)


def cover(i, title, col, emblem, W=192, H=240):
    p = Pic(W, H, col, i); g = Pic(W, H, '#000000', i)
    g.rect(.07, .055, .93, .945, None, '#ffffff', 3); g.rect(.11, .085, .89, .915, None, '#ffffff', 1.2)
    for x in (.11, .89):
        for y in (.085, .915): g.star(x, y, .05, '#ffffff', 4, .4)
    g.text(title, .5, .27, .12, '#ffffff', 'italic', .66)
    if emblem == 'star': g.star(.5, .6, .17, '#ffffff'); g.ell(.5, .6, .24, None, None, '#ffffff', 2)
    elif emblem == 'crown': g.crown(.5, .6, .17, '#ffffff', '#ffffff'); g.ell(.5, .6, .26, None, None, '#ffffff', 2)
    elif emblem == 'heart': g.heart(.5, .6, .16, '#ffffff'); g.ell(.5, .6, .25, None, None, '#ffffff', 2)
    else: g.fleur(.5, .6, .18, '#ffffff'); g.ell(.5, .6, .26, None, None, '#ffffff', 2)
    g.rect(.3, .84, .7, .85, '#ffffff')
    gm = from_pic(g)[0][..., 0]; n = nz(H, W, 8, 5, 40 + i); f = np.random.default_rng(i).random((H, W)).astype(np.float32)
    yy, xx = grid(H, W); e = np.minimum(np.minimum(xx, W - 1 - xx), np.minimum(yy, H - 1 - yy)) / W
    c = hexc(col) * (.8 + .35 * n[..., None]) * (.94 + .12 * f[..., None])
    c = c + (hexc('#a08a70') - c) * ((1 - smooth(0, .05, e)) * n * .7)[..., None]
    gm = gm * smooth(.15, .45, n + .15)
    c = c * (1 - gm[..., None]) + hexc('#d8b058') * gm[..., None]
    hinge = np.exp(-((xx / W - .05) / .01) ** 2); c *= (1 - .35 * hinge)[..., None]
    return Piece(c, None, .5 + n * .1 - gm * .15 - hinge * .3, .55 - .25 * gm, gm * .8, 3)


def spread(seed, art=None, W=384, H=256):
    """An open storybook: hand-set type, a rubric initial and a plate."""
    p = Pic(W, H, '#e4d6b4', seed); r = p.r
    for s in (0, 1):
        x0 = .07 + s * .5; x1 = x0 + .36
        if s == 0 and art is not None:
            im = img(fit(museum(art), int(p.w * .34), int(p.h * .72), zoom=1.25)).convert('RGBA'); p.im.paste(im, (int(p.w * (x0 + .01)), int(p.h * .12))); p.d = ImageDraw.Draw(p.im, 'RGBA')
            p.rect(x0 + .01, .12, x0 + .35, .84, None, '#6a4a2a', 1.5); continue
        p.text(r.choice(['Once upon a time', 'The Glass Slipper', 'Happily Ever After']), (x0 + x1) / 2, .13, .06, '#7a2a20', 'italic', .34)
        p.rect(x0, .2, x0 + .07, .31, '#8a2a20'); p.text(r.choice('OTAI'), x0 + .035, .255, .09, '#e8c060')
        for j in range(22):
            y = .21 + j * .031; x = x0 + (.08 if j < 4 else 0); end = x1 - (r.uniform(.05, .2) if r.random() < .12 else 0)
            while x < end - .01:
                L = min(end - x, r.uniform(.012, .04)); p.rect(x, y, x + L, y + .008, (90, 70, 52, 255)); x += L + .008
    c = from_pic(p)[0]; n = nz(H, W, 5, 4, seed); yy, xx = grid(H, W); u = (xx / W - .5) * 2
    e = np.minimum(np.minimum(xx, W - xx), np.minimum(yy, H - yy)) / H
    c = c * hexc('#fff4e0') * (.9 + .15 * n[..., None]) * (1 - .45 * np.exp(-(u / .05) ** 2))[..., None] * (.8 + .2 * smooth(0, .08, e))[..., None]
    return Piece(c, None, .5 + n * .1, .8, 0, 1)


# ------------------------------------------------------------------ carving
def relief(m, base='#c8c0b8', r=6, k=5, rough=.5, seed=0, frame=None, metal=0.0, gilt=None):
    """Turns a mask into a carved panel. gilt: colour for the raised ornament."""
    H, W = m.shape; n = nz(H, W, 8, 4, seed)
    h = dome(m, r) * .7 + .15
    if frame is not None: h = np.maximum(h, frame)
    h = ndimage.gaussian_filter(h, 1.0) + n * .04
    c = hexc(base) * (cavity(h, r * .8, 2.2) * (.75 + .3 * h) * (.95 + .1 * n))[..., None]
    mt = np.full((H, W), metal, np.float32); ro = np.full((H, W), rough, np.float32)
    if gilt:
        g = smooth(.4, .7, m)[..., None]; c = c * (1 - g) + hexc(gilt) * (cavity(h, 3, 2.5) * (.7 + .4 * h))[..., None] * g; mt = g[..., 0] * .85; ro = rough - .2 * g[..., 0]
    return Piece(c, None, h, ro, mt, k)


def scroll(d, ss, cx, cy, R, a0, turn, sg, w, n=60):
    pts = []
    for i in range(n + 1):
        t = i / n; a = a0 + sg * t * turn * 2 * math.pi; rr = R * (1 - .85 * t)
        pts.append((cx + rr * math.cos(a), cy + rr * math.sin(a), w * (1 - .6 * t)))
    for x, y, ww in pts: d.ellipse([(x - ww) * ss, (y - ww) * ss, (x + ww) * ss, (y + ww) * ss], fill=255)


def leafm(d, ss, x, y, L, a, wd=.3, fill=255):
    pts = []
    for sg in (1, -1):
        for i in (range(13) if sg > 0 else range(12, -1, -1)):
            u = i / 12; w = math.sin(u * math.pi) ** .8 * L * wd * sg * (1 + .12 * math.sin(u * 18))
            pts.append(((x + u * L * math.cos(a) - w * math.sin(a)) * ss, (y + u * L * math.sin(a) + w * math.cos(a)) * ss))
    d.polygon(pts, fill=fill)


def border(H, W, b=.08):
    yy, xx = grid(H, W); e = np.minimum(np.minimum(xx, W - 1 - xx), np.minimum(yy, H - 1 - yy)) / min(H, W)
    return np.where(e < b, .55 + .4 * np.sin(np.clip(e / b, 0, 1) * math.pi), 0).astype(np.float32)


def cartouche(W=320, H=200, gilt='#d0a048', base='#b8b0b8'):
    """A rococo cartouche: a shield between C-scrolls."""
    def draw(d, ss):
        cx, cy = W / 2, H / 2
        d.ellipse([(cx - 34) * ss, (cy - 44) * ss, (cx + 34) * ss, (cy + 44) * ss], fill=255)
        for s in (-1, 1):
            for t in (-1, 1):
                scroll(d, ss, cx + s * 78, cy + t * 26, 30, math.pi if s > 0 else 0, 1.1, s * t, 6)
                scroll(d, ss, cx + s * 122, cy + t * 8, 16, math.pi if s > 0 else 0, 1.0, -s * t, 4)
                leafm(d, ss, cx + s * 40, cy + t * 30, 46, math.atan2(t * .8, s), .22)
            leafm(d, ss, cx + s * 90, cy, 50, 0 if s > 0 else math.pi, .16)
        for i in range(-2, 3): leafm(d, ss, cx, cy - 40, 34 - abs(i) * 5, -math.pi / 2 + i * .4, .2); leafm(d, ss, cx, cy + 40, 30 - abs(i) * 5, math.pi / 2 + i * .4, .2)
    m = mask(W, H, draw)
    yy, xx = grid(H, W); inner = (((xx - W / 2) / 26) ** 2 + ((yy - H / 2) / 36) ** 2 < 1).astype(np.float32)
    st = mask(W, H, lambda d, ss: d.polygon([((W / 2 + (20 if i % 2 == 0 else 8) * math.cos(i * math.pi / 5 - math.pi / 2)) * ss, (H / 2 + (20 if i % 2 == 0 else 8) * math.sin(i * math.pi / 5 - math.pi / 2)) * ss) for i in range(10)], fill=255))
    m = np.clip(m - inner + st, 0, 1)
    return relief(m, base, 5, 5, .45, 3, border(H, W, .1), gilt=gilt)


def rosette(S=160, n=8, base='#c8c0b8'):
    def draw(d, ss):
        c = S / 2
        for i in range(n): leafm(d, ss, c, c, S * .44, i * 2 * math.pi / n, .3)
        d.ellipse([(c - S * .13) * ss, (c - S * .13) * ss, (c + S * .13) * ss, (c + S * .13) * ss], fill=255)
    m = mask(S, S, draw); yy, xx = grid(S, S); rr = np.hypot(xx - S / 2, yy - S / 2) / (S / 2); a = np.arctan2(yy - S / 2, xx - S / 2)
    h = dome(m, S * .08) * (.7 + .3 * np.cos(a * n * 2) * .5) + np.clip(1 - rr / .26, 0, 1) * .5
    h = ndimage.gaussian_filter(h, 1.2)
    c = hexc(base) * (cavity(h, 5, 2.5) * (.7 + .4 * h))[..., None]
    return Piece(c, m, h, .45, 0, 6)


def frieze(W=512, H=96, base='#c8c0b8', gilt=None):
    """A running vine scroll."""
    def draw(d, ss):
        P = [(x, H / 2 + H * .2 * math.sin(x / W * 8 * math.pi)) for x in range(-4, W + 5, 2)]
        for x, y in P: d.ellipse([(x - 3.5) * ss, (y - 3.5) * ss, (x + 3.5) * ss, (y + 3.5) * ss], fill=255)
        for i in range(8):
            x = (i + .5) * W / 8; s = 1 if i % 2 else -1
            scroll(d, ss, x, H / 2 + s * 8, 17, -s * math.pi / 2, 1.2, s, 3.5)
            leafm(d, ss, x - 22, H / 2 - s * 4, 24, -s * .9, .3); leafm(d, ss, x + 18, H / 2 + s * 12, 20, s * .6 + .2, .3)
    m = mask(W, H, draw); yy, _ = grid(H, W); e = np.minimum(yy, H - 1 - yy) / H
    fr = np.where(e < .12, .5 + .4 * np.sin(np.clip(e / .12, 0, 1) * math.pi), 0)
    return relief(m, base, 4, 5, .5, 7, fr, gilt=gilt)


def tracery(W=192, H=256, base='#c8c0b8'):
    """A blind gothic panel with a trefoil."""
    def draw(d, ss):
        S = lambda pts: [(x * ss, y * ss) for x, y in pts]
        def arch(inset, fill):
            x0, x1, y0, y1 = inset, W - inset, inset, H - inset; hw = (x1 - x0) / 2; R = hw * 1.7; sp = y0 + hw * 1.4
            L = [(x0 + R - R * math.cos(t), sp - R * math.sin(t)) for t in np.linspace(0, math.acos((R - hw) / R), 16)]
            d.polygon(S([(x0, y1)] + L + [(W - x, y) for x, y in L[::-1]] + [(x1, y1)]), fill=fill)
        arch(18, 255); arch(30, 0)
        cx, cy = W / 2, 92
        for i in range(3):
            a = -math.pi / 2 + i * 2.094; d.ellipse([(cx + 16 * math.cos(a) - 20) * ss, (cy + 16 * math.sin(a) - 20) * ss, (cx + 16 * math.cos(a) + 20) * ss, (cy + 16 * math.sin(a) + 20) * ss], outline=255, width=7 * ss)
        d.rectangle([(cx - 4) * ss, 120 * ss, (cx + 4) * ss, (H - 28) * ss], fill=255)
        for s in (-1, 1):
            x = cx + s * 33; d.arc([(x - 32) * ss, 128 * ss, (x + 32) * ss, 200 * ss], 180, 360, fill=255, width=7 * ss)
    return relief(mask(W, H, draw), base, 4, 5, .5, 9, border(H, W, .07))


def quatrefoil(S=160, base='#c8c0b8', gilt='#d0a048'):
    def draw(d, ss):
        c = S / 2
        for i in range(4):
            a = i * math.pi / 2; x, y = c + S * .14 * math.cos(a), c + S * .14 * math.sin(a); R = S * .15
            d.ellipse([(x - R) * ss, (y - R) * ss, (x + R) * ss, (y + R) * ss], outline=255, width=int(S * .05 * ss))
        for i in range(4): leafm(d, ss, c, c, S * .2, i * math.pi / 2, .35)
        for i in range(4):
            a = math.pi / 4 + i * math.pi / 2; leafm(d, ss, c + S * .26 * math.cos(a), c + S * .26 * math.sin(a), S * .16, a, .3)
    return relief(mask(S, S, draw), base, 4, 5, .5, 11, border(S, S, .1), gilt=gilt)


def tufted(S=192, base='#b0b0b0'):
    """Buttoned upholstery."""
    yy, xx = grid(S, S) ; u, v = xx / S * 4, yy / S * 4
    a, b = (u + v), (u - v); fa, fb = a - np.round(a), b - np.round(b)
    d = np.hypot(fa, fb); puff = np.sin(np.clip(np.abs(fa) * 2, 0, 1) * math.pi / 2) * np.sin(np.clip(np.abs(fb) * 2, 0, 1) * math.pi / 2)
    btn = smooth(.12, .08, d); n = nz(S, S, 8, 3, 4)
    h = puff * .8 + btn * .3 + n * .05
    c = hexc(base) * (.55 + .5 * puff + .1 * n)[..., None] * (1 - .3 * btn)[..., None]
    return Piece(c, None, h, .85, 0, 8)


# ------------------------------------------------------------------ textiles and plates
def crop(i, box):
    im = museum(i); W, H = im.size; return im.crop((int(box[0] * W), int(box[1] * H), int(box[2] * W), int(box[3] * H)))


def woven(i, W, H, box=(0, 0, 1, 1), lift=1.1, sat=1.0, tint=(1, 1, 1), rot=0, seed=0, trim=True):
    im = crop(i, box)
    if trim: im = autocrop(im)
    if rot: im = im.rotate(rot, expand=True)
    c = arr(im.resize((W, H), Image.LANCZOS))
    lo, hi = np.percentile(lum(c), [1, 99.5]); c = np.clip((c - lo * .6) / (hi - lo * .6 + 1e-3), 0, 1) ** (1 / lift)
    l = lum(c)[..., None]; c = np.clip((l + (c - l) * sat) * np.array(tint), 0, 1) * .9
    yy, xx = grid(H, W); weave = (np.sin(xx * 2.2) * np.sin(yy * 2.2)) * .5 + .5; n = nz(H, W, 5, 4, seed)
    c = c * (.93 + .1 * weave + .12 * (n - .5))[..., None]
    l = lum(c); h = .5 + (l - ndimage.gaussian_filter(l, 6)) * 1.5 + weave * .08
    return Piece(c, None, np.clip(h, 0, 1), .95, 0, 2.5)


def autocrop(im):
    """Drops the pale studio surround of a museum photograph."""
    a = arr(im); bg = np.median(np.concatenate([a[0], a[-1], a[:, 0], a[:, -1]]), 0)
    m = np.abs(a - bg).max(-1) > .12
    rows = np.where(m.mean(1) > .8)[0]; cols = np.where(m.mean(0) > .8)[0]
    if len(rows) < 10 or len(cols) < 10: return im
    y0, y1, x0, x1 = int(rows[0]), int(rows[-1]), int(cols[0]), int(cols[-1]); dy, dx = int((y1 - y0) * .015), int((x1 - x0) * .015)
    return im.crop((x0 + dx, y0 + dy, x1 - dx, y1 - dy))


def plate(i, W=224, H=304, box=(.06, .05, .94, .95), lift=1.0, sat=1.15):
    c = fit(crop(i, box), W, H)
    lo, hi = np.percentile(lum(c), [.5, 90]); c = np.clip((c - lo * .5) / (hi - lo * .5 + 1e-3), 0, 1) ** (1 / lift)
    l = lum(c)[..., None]; c = np.clip(l + (c - l) * sat, 0, 1) * hexc('#f4ecdc')
    n = nz(H, W, 6, 4, i % 50); yy, xx = grid(H, W); e = np.minimum(np.minimum(xx, W - xx), np.minimum(yy, H - yy)) / W
    c = c * (.94 + .08 * n)[..., None] * (.82 + .18 * smooth(0, .06, e))[..., None]
    return Piece(c, None, .5 + n * .05, .6, 0, 1)


def oil(c):
    l = lum(c); return Piece(c, None, .5 + (l - ndimage.gaussian_filter(l, 3)) * .8, .45, 0, 1.5)


def banner(col, emblem, W=160, H=384, seed=0):
    """An embroidered hanging with a swallow tail."""
    p = Pic(W, H, None, seed); g = Pic(W, H, '#000000', seed)
    out = [(.02, 0), (.98, 0), (.98, .99), (.5, .86), (.02, .99)]; p.poly(out, col)
    inn = [(.1, .03), (.9, .03), (.9, .92), (.5, .81), (.1, .92), (.1, .03)]
    g.line(inn, '#ffffff', 5); g.line([(.16, .055), (.84, .055), (.84, .87), (.5, .775), (.16, .87), (.16, .055)], '#ffffff', 1.5)
    for i in range(12):
        y = .1 + i * .065
        for x in (.13, .87): g.ell(x, y, .012, None, '#ffffff')
    if emblem == 'crown': g.crown(.5, .25, .2, '#ffffff', '#ffffff'); g.fleur(.5, .52, .2, '#ffffff')
    elif emblem == 'fleur':
        g.fleur(.5, .42, .26, '#ffffff'); g.star(.5, .17, .08, '#ffffff', 8, .5); g.star(.5, .68, .08, '#ffffff', 8, .5)
    elif emblem == 'heart': g.heart(.5, .45, .22, '#ffffff'); g.star(.5, .2, .12, '#ffffff'); g.crown(.5, .66, .12, '#ffffff', '#ffffff')
    else:
        g.star(.5, .42, .28, '#ffffff', 8, .45); g.ell(.5, .42, .3, None, None, '#ffffff', 3); g.fleur(.5, .17, .1, '#ffffff'); g.fleur(.5, .68, .1, '#ffffff')
    c, a = from_pic(p); gm = from_pic(g)[0][..., 0]
    dam = lum(load(OUT + '/tex/damask.webp', 256)); dam = np.tile(dam, (2, 1))[:H, :W]; dam = (dam - dam.mean()) * 4
    yy, xx = grid(H, W); weave = np.sin(xx * 2.5) * np.sin(yy * 2.5) * .5 + .5; n = nz(H, W, 5, 4, seed + 60)
    thread = (np.sin((xx + yy) * 1.8) * .5 + .5)
    c = c * (.9 + dam + .2 * (n - .5) + .08 * weave)[..., None]
    c = c * (1 - gm[..., None]) + hexc('#d8ac50') * (.75 + .35 * thread)[..., None] * gm[..., None]
    return Piece(c, a, .3 + dome(gm, 3) * .5 + weave * .05 + dam * .1, .85 - .5 * gm, gm * .7, 4)


# ------------------------------------------------------------------ glass and labels
def tag(i, W=96, H=64):
    r = random.Random(i); p = Pic(W, H, r.choice(['#d8c8a0', '#cbb890', '#e0d4b8', '#c8b088']), i)
    ink = r.choice(['#3a2414', '#5a1a14', '#1e2a44', '#2a3a1e'])
    p.rect(.05, .08, .95, .92, None, ink, 1.5)
    p.text(r.choice(['Warts', 'Toad', 'Giggle', 'Snore', 'Hiccup', 'Itch', 'Frog', 'Yawn', 'Sneeze', 'Charm']), .5, .36, .3, ink, 'italic', .8)
    p.scribble(.15, .58, .85, .84, 3, ink, 1)
    c = from_pic(p)[0]; n = nz(H, W, 4, 3, i); yy, xx = grid(H, W); e = np.minimum(np.minimum(xx, W - xx), np.minimum(yy, H - yy)) / H
    return Piece(c * (.8 + .3 * n)[..., None] * (.75 + .25 * smooth(0, .15, e))[..., None], None, .5, .8, 0, 1)


POTS = ['#d030b0', '#30c060', '#3070e8', '#e8b020', '#e04028', '#9048e8', '#28c0c8', '#e870a8', '#80d028']


def flaskrow(seed, W=768, H=192, gap=(.2, .9)):
    """Shaded bottles on transparency for shelves seen from afar."""
    r = random.Random(seed); c = np.zeros((H, W, 3), np.float32); a = np.zeros((H, W), np.float32)
    x = 20
    while x < W - 40:
        h = int(H * r.uniform(.45, .95)); kind = r.randrange(5); col = hexc(r.choice(POTS)) * r.uniform(.55, 1.1)
        t = np.linspace(0, 1, h)[:, None]  # 0 top .. 1 bottom
        if kind == 0: R = .3; prof = np.where(t < .45, .07, np.sqrt(np.clip(1 - ((t - .72) / .3) ** 2, 0, 1)) * R); prof = np.maximum(prof, .07); f = .62
        elif kind == 1: R = .16; prof = .06 + (R - .06) * smooth(.25, .45, t); f = .5
        elif kind == 2: R = .3; prof = .06 + (R - .06) * np.clip((t - .3) / .7, 0, 1); f = .62
        elif kind == 3: R = .24; prof = .18 + (R - .18) * smooth(.1, .25, t); f = .4
        else: R = .2; prof = .05 + (R - .05) * np.sin(np.clip((t - .3) / .7, 0, 1) * math.pi * .85) ** 1.5; f = .6
        prof = prof * h; hw = int(R * h) + 2
        if x + 2 * hw > W: break
        xx = (np.arange(2 * hw) - hw + .5)[None, :]; u = xx / np.maximum(prof, .5)
        inside = (np.abs(u) < 1).astype(np.float32)
        body = np.sqrt(np.clip(1 - u * u, 0, 1))
        liq = (t > f).astype(np.float32)
        glass = np.array([.16, .15, .14]) * (.5 + body[..., None]) + col * .08
        L = col * (.35 + .9 * body[..., None] ** 1.5) * (.8 + .4 * (t - f)[..., None] / (1 - f))
        L = L + col * .5 * (np.abs(t - f) < .02)[..., None]
        px = glass * (1 - liq[..., None]) + L * liq[..., None]
        px = px + (np.exp(-((u + .5) / .12) ** 2) * .5 * (t > .15))[..., None]
        cork = (t < .09) & (np.abs(xx) < max(3, prof[int(h * .1), 0] * .9))
        px = np.where(cork[..., None], np.array([.45, .32, .2]) * (.6 + .5 * body[..., None]), px)
        if r.random() < .35:
            lab = (t > f + .1) & (t < f + .28) & (np.abs(u) < .6); px = np.where(lab[..., None], np.array([.6, .54, .42]) * (.6 + .4 * body[..., None]), px)
        sl = (slice(H - h, H), slice(x, x + 2 * hw))
        c[sl] = px * inside[..., None]; a[sl] = inside
        x += 2 * hw + int(hw * r.uniform(*gap) * 2)
    return Piece(c, a, .5, .3, 0, 1)


def stained(W=160, H=384, seed=3):
    """Pale leaded glass with a floral medallion."""
    r = random.Random(seed); yy, xx = grid(H, W)
    s = 32; a = (xx + yy) / s; b = (xx - yy) / s
    ia, ib = np.floor(a), np.floor(b); key = ((ia * 31 + ib * 17) % 97).astype(int)
    rng = np.random.default_rng(seed); pal = np.array([hexc(q) for q in ('#f0d8c8', '#e8c8d0', '#f4e4c8', '#d8c8e0', '#ecd0c0')])
    c = pal[rng.integers(0, 5, 97)][key] * rng.uniform(.85, 1.05, 97)[key][..., None]
    e = np.minimum(np.minimum(a - ia, 1 - a + ia), np.minimum(b - ib, 1 - b + ib)) * s
    cx, cy = W / 2, H * .42; rr = np.hypot(xx - cx, yy - cy); an = np.arctan2(yy - cy, xx - cx)
    pet = 40 + 12 * np.cos(an * 6); med = rr < 60
    c[med] = hexc('#a8b8d8'); c[rr < pet] = hexc('#e08aa8'); c[rr < 18] = hexc('#f0c860')
    e = np.where(med, np.minimum(np.minimum(abs(rr - 60), abs(rr - pet)), np.minimum(abs(rr - 18), np.where((rr > 18) & (rr < pet), abs(np.cos(an * 3)) * rr / 3, 99))), np.minimum(e, abs(rr - 60)))
    bd = np.minimum(np.minimum(xx, W - xx), np.minimum(yy, H - yy)); c[bd < 14] = hexc('#c8a0c8'); e = np.minimum(e, abs(bd - 14))
    n = nz(H, W, 10, 4, seed); lead = smooth(1.0, 2.4, e)
    c = c * (.8 + .3 * n)[..., None] * (.08 + .92 * lead)[..., None]
    return Piece(c, None, 1 - lead, .3, 0, 2)


def items():
    R = royals(256, 320)
    it = {f'sp{i}': spine(i) for i in range(24)}
    it.update({
        'row0': shelfrow(1), 'row1': shelfrow(2), 'leaves': pages(),
        'bk0': cover(0, 'Fables', '#2a4478', 'star'), 'bk1': cover(1, 'Tales', '#7a2428', 'crown'), 'bk2': cover(2, 'Legends', '#2a5a3a', 'fleur'), 'bk3': cover(3, 'Romance', '#7a3a6a', 'heart'),
        'spread0': spread(1, 135597), 'spread1': spread(2),
        'cartouche': cartouche(), 'rosette': rosette(), 'vine': frieze(), 'vinegilt': frieze(gilt='#d0a048', base='#b8b0b8'), 'tracery': tracery(), 'quatre': quatrefoil(), 'tuft': tufted(),
        'bot0': plate(135597), 'bot1': plate(380082), 'bot2': plate(118182, box=(.08, .04, .92, .96)), 'bot3': plate(128284, box=(.08, .08, .92, .9), lift=1.15),
        **{f'tag{i}': tag(i) for i in range(8)},
        'far0': flaskrow(1, H=160), 'far1': flaskrow(2, H=160, gap=(.1, .5)),
        'glazing': stained(),
        'o_fairy': oil(portrait('fairy1', sky(320, 400, '#8a78a8', '#f0b890', '#ffe8d8', 2, 125093, (.45, 0, 1, .5)), 320, 400, 2, sparkle=True, sat=1.0, warm=(1.06, .99, .96))),
        'o_flowers': oil(old(115067, 256, 328, cy=.6, lift=1.05)),
        'o_king': oil(R['oil_king']), 'o_queen': oil(R['oil_queen']), 'o_prince': oil(R['oil_prince']),
    })
    it.update(more())
    return it


def more():
    return {
        'carpet0': woven(172571, 288, 448, lift=1.15, sat=.95, seed=1),
        'carpet1': woven(108857, 288, 448, lift=1.1, sat=1.0, seed=2),
        'runner2': woven(137340, 640, 240, lift=1.1, sat=1.1, seed=3),
        'tap0': woven(136290, 448, 320, box=(0, .14, 1, 1), lift=1.15, sat=1.1, seed=4),
        'tap1': woven(122570, 320, 272, box=(0, 0, .52, 1), lift=1.3, sat=1.3, seed=5),
        'tap2': woven(124763, 256, 352, lift=1.1, seed=6),
        'ban0': banner('#7a1c22', 'crown', seed=1), 'ban1': banner('#26386e', 'fleur', seed=2), 'ban2': banner('#5a2a6a', 'heart', seed=3),
    }


def pack(items, name='deco3'):
    pad, G = 4, 8; used = np.zeros((N // G, N // G), bool)
    path = os.path.join(HERE, name + '.json'); prev = json.load(open(path)) if os.path.exists(path) else {}
    place = {}; cellsz = lambda p: (-(-(p.W + 2 * pad) // G), -(-(p.H + 2 * pad) // G))
    for k, (u0, v0, u1, v1) in prev.items():
        if k not in items: continue
        p = items[k]
        if abs((u1 - u0) * N + 1 - p.W) > 1 or abs((v1 - v0) * N + 1 - p.H) > 1: continue
        x, y = round((u0 * N - .5 - pad) / G), round(((1 - v1) * N - .5 - pad) / G); w, h = cellsz(p)
        used[y:y + h, x:x + w] = True; place[k] = (x * G, y * G)
    for k in sorted(items, key=lambda k: (-items[k].W * items[k].H, k)):
        if k in place: continue
        w, h = cellsz(items[k]); S = np.pad(used.cumsum(0).cumsum(1), ((1, 0), (1, 0)))
        tot = S[h:, w:] - S[:-h, w:] - S[h:, :-w] + S[:-h, :-w]
        free = np.argwhere(tot == 0); assert len(free), 'atlas full at ' + k
        y, x = free[0]; used[y:y + h, x:x + w] = True; place[k] = (int(x) * G, int(y) * G)
    A = np.zeros((N, N, 4), np.float32); NM = np.zeros((N, N, 3), np.float32); NM[:] = (.5, .5, .5); RM = np.zeros((N, N, 3), np.float32); RM[:] = (1, .7, 0)
    table = {}
    for k, p in items.items():
        x, y = place[k]; c = p.c
        if (p.a < .5).any() and (p.a >= .5).any():
            idx = ndimage.distance_transform_edt(p.a < .5, return_distances=False, return_indices=True); c = c[idx[0], idx[1]]
        hh = np.pad(p.h, 2, mode='edge'); nrm_ = normal_from(hh, p.k)[2:-2, 2:-2]
        ao = np.clip(cavity(p.h, 4, 1.5), .6, 1)
        P = lambda q: np.pad(q, ((pad, pad), (pad, pad), (0, 0)), mode='edge')
        sl = (slice(y, y + p.H + 2 * pad), slice(x, x + p.W + 2 * pad))
        A[sl] = P(np.concatenate([c, p.a[..., None]], -1)); NM[sl] = P(np.concatenate([nrm_, np.clip(p.h, 0, 1)[..., None]], -1)); RM[sl] = P(np.stack([ao, p.r, p.m], -1))
        u0, v0 = x + pad, y + pad
        table[k] = [round((u0 + .5) / N, 5), round(1 - (v0 + p.H - .5) / N, 5), round((u0 + p.W - .5) / N, 5), round(1 - (v0 + .5) / N, 5)]
    print(name, 'fill', round(sum(p.W * p.H for p in items.values()) / N / N, 2))
    tot = save(A, 'tex/' + name, 80) + save(NM, f'tex/{name}_n', 70, 1024) + save(RM, f'tex/{name}_r', 70, 512)
    print(name, tot // 1024, 'KB')
    json.dump(table, open(path, 'w'))
    im = img(A); bg = Image.new('RGBA', (N, N), (70, 90, 110, 255)); bg.alpha_composite(im); bg.convert('RGB').save(f'/tmp/{name}.jpg', quality=85)


if __name__ == '__main__': pack(items())
