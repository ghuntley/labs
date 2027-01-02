"""Builds the surface library textures.
Each set has three maps in assets/render/tex/:
  <set>.webp    base colour (sRGB)
  <set>_n.webp  normal x, normal y (OpenGL), roughness
  <set>_h.webp  height, occlusion, metalness (or a crest mask where wear gathers)
python3 build_tex.py [set ...]"""
import os, sys, json, math
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from texlib import *
from sources import SCANS

OUT = os.path.join(GAME, 'assets/render/tex')
META = os.path.join(GAME, 'js/render/meta.js')
meta = {}

# set: dict(S colour size, N data size, sat, to (mean colour), con, r roughness, rs spread, n least normal strength,
#           rel (swell, joint, face) for parallax relief, metal)
P = {
    'asphalt': dict(S=768, q=68, sat=.3, to='#4a4948', con=1.1, r=.86, rs=.05, n=.12, rel=(8, .3, .6)),
    'asphalt_worn': dict(S=768, q=68, sat=.4, to='#5a5856', con=1.2, r=.88, rs=.05, n=.12, rel=(10, .6, .75)),
    'concrete': dict(S=512, sat=.5, to='#a39d94', con=1.3, r=.82, rs=.05, n=.05),
    'pavers': dict(S=1024, q=70, sat=.75, to='#a58c74', r=.78, rs=.07, n=.1, rel=(12, .6, .82)),
    'stucco': dict(S=512, q=70, sat=.3, to='#d9cbb2', con=1.0, r=.88, rs=.04, n=.14, rel=(16, .3, .65)),
    'brick': dict(S=1024, N=768, sat=.85, to='#9a5a44', r=.85, rs=.06, n=.1, rel=(24, .8, .82)),
    'sandstone': dict(S=1024, sat=.9, to='#c4a47c', r=.84, rs=.06, n=.1, rel=(12, .8, .82)),
    'marble': dict(S=1024, N=256, sat=.8, to='#d8cdbb', con=.85, r=.14, rs=.03, n=.012),
    'marble_dark': dict(S=512, N=256, sat=.6, to='#2a2827', con=.8, r=.14, rs=.03, n=.012),
    'granite': dict(S=512, N=256, sat=.7, to='#8a847e', r=.2, rs=.04, n=.015),
    'terrazzo': dict(S=512, N=256, sat=.5, to='#cfc6b6', con=.6, r=.22, rs=.04, n=.015),
    'plaster': dict(S=512, N=256, sat=.2, to='#d8d0c2', con=.4, r=.85, rs=.04, n=.03),
    'plaster_rough': dict(S=512, sat=.3, to='#cfc6b6', r=.9, rs=.04, n=.12, rel=(12, .3, .7)),
    'wood_dark': dict(S=512, sat=.75, to='#4e3020', con=.8, r=.38, rs=.05, n=.03),
    'wood_light': dict(S=512, sat=.9, to='#b89268', con=1.1, r=.45, rs=.05, n=.03),
    'wood_floor': dict(S=768, sat=.8, to='#8a6040', r=.36, rs=.06, n=.05, rel=(12, .4, .85)),
    'parquet': dict(S=1024, sat=.85, to='#94683f', r=.34, rs=.05, n=.05, rel=(12, .4, .85)),
    'ceiling_tile': dict(S=512, N=256, sat=.3, to='#d6d3cc', con=1.6, r=.92, rs=.03, n=.08, rel=(8, .5, .8)),
    'carpet': dict(S=512, N=256, sat=.6, to='#8a7a66', con=1.3, r=.95, rs=.02, n=.14),
    'carpet_plush': dict(S=256, sat=0, to='#9c8c78', con=1.0, r=.96, rs=.02, n=.16),
    'tile_white': dict(S=512, sat=.2, to='#dcdad4', con=1.5, r=.16, rs=.03, n=.06, rel=(8, .5, .9)),
    'terracotta': dict(S=512, sat=.85, to='#a8603e', r=.6, rs=.08, n=.08, rel=(12, .6, .85)),
    'roof_tile': dict(S=512, sat=.9, to='#a85a3c', r=.7, rs=.07, n=.12, rel=(8, .6, .6)),
    'velvet': dict(S=256, sat=0, to='#8a8a8a', r=.85, rs=.04, n=.06),
    'linen': dict(S=256, sat=0, to='#b0b0b0', r=.9, rs=.03, n=.1),
    'leather': dict(S=512, N=256, sat=0, to='#8a8a8a', con=1.2, r=.45, rs=.07, n=.1),
    'fabric': dict(S=256, sat=0, to='#a0a0a0', r=.9, rs=.03, n=.1),
    'upholstery': dict(S=256, sat=0, to='#a0a0a0', r=.88, rs=.04, n=.12),
    'brushed': dict(S=256, sat=0, to='#a8a8a8', r=.34, rs=.05, n=.03),
    'metal': dict(S=512, N=256, sat=0, to='#a8a8a8', con=.8, r=.3, rs=.05, n=.015),
    'iron': dict(S=512, N=256, sat=.3, to='#4a4846', r=.5, rs=.08, n=.05),
    'rust': dict(S=512, N=256, sat=.9, to='#7a4426', r=.8, rs=.08, n=.1, metal=True),
    'corrugated': dict(S=512, sat=.3, to='#a4a6a6', r=.42, rs=.07, n=.15, metal=True, rel=(4, 0, .55)),
    'cardboard': dict(S=256, sat=.7, to='#a8845a', r=.85, rs=.04, n=.05),
    'paper': dict(S=256, sat=0, to='#e4e2dc', con=.6, r=.8, rs=.04, n=.02),
    'rubber': dict(S=256, sat=0, to='#2c2c2c', con=.6, r=.75, rs=.05, n=.05),
    'sand': dict(S=1024, sat=.8, to='#c2a67e', r=.92, rs=.03, n=.1, rel=(10, .3, .6)),
    'dirt': dict(S=1024, q=62, sat=.8, to='#9a8064', r=.92, rs=.03, n=.12, rel=(12, .4, .6)),
    'gravel': dict(S=768, q=68, sat=.7, to='#9a8a78', r=.85, rs=.05, n=.18, rel=(16, .6, .6)),
    'dry_lake': dict(S=1024, q=70, sat=.55, to='#b8a88e', con=.45, r=.9, rs=.04, n=.1, rel=(16, .6, .82)),
    'rock': dict(S=1024, q=70, sat=.8, to='#8e7460', r=.88, rs=.05, n=.16, rel=(8, .5, .6)),
    'grass': dict(S=768, q=65, sat=.9, to='#5c7434', r=.85, rs=.05, n=.14, rel=(16, .4, .6)),
    'bark': dict(S=512, q=68, sat=.8, to='#6a5a4a', r=.92, rs=.03, n=.18, rel=(12, .8, .65)),
    'palm_bark': dict(S=512, sat=.9, to='#8a7864', r=.92, rs=.03, n=.14, rel=(12, .6, .7)),
}


def emit(name, col, nor, rough, h, ao=None, metal=None, N=512, q=74, alpha=None, shallow=False):
    S = col.shape[0]; N = min(N, S)
    occ = ao if shallow else cavity(h) if ao is None else np.minimum(ao, .35 + .65 * cavity(h))
    mask = metal if metal is not None else np.clip(.5 + .22 * z(blur(h, S / 200) - blur(h, S / 20)), 0, 1)
    if alpha is not None:
        col = bleed(col, alpha); save(np.dstack([col, alpha]), f'{OUT}/{name}.webp', q, exact=True)
    else: save(col, f'{OUT}/{name}.webp', q)
    save(np.dstack([resize(nor, N)[..., :2], resize(rough, N)]), f'{OUT}/{name}_n.webp', 80)
    save(np.dstack([resize(h, N), resize(occ, N), resize(mask, N)]), f'{OUT}/{name}_h.webp', 74)
    w = (alpha > .5) if alpha is not None else np.ones(h.shape, bool)
    lin = np.where(col <= .04045, col / 12.92, ((col + .055) / 1.055) ** 2.4)
    meta[name] = {'avg': [round(float(c), 4) for c in lin[w].mean(0)], 'r': round(float(rough.mean()), 3), 'h': round(float(h.mean()), 3)}
    if metal is not None: meta[name]['m'] = round(float(metal.mean()), 3)
    print(name, sum(os.path.getsize(f'{OUT}/{name}{s}.webp') for s in ('', '_n', '_h')) // 1024, 'KB', flush=True)


def relief(h, ao, swell, joint, face):
    """Height for parallax: slow swell removed, joints deepened, faces levelled toward the outer plane."""
    S = h.shape[0]
    h = z(h - blur(h, S / swell))
    if ao is not None and joint and ao.std() > .01: h = h + joint * z(ao - blur(ao, S / swell))
    h = span(blur(h, S / 800), .5, 97)
    med = float(np.clip(np.median(h), .15, .92))
    return h ** (math.log(face) / math.log(med))


def from_scan(name):
    p = P[name]; S = p['S']; s = scan(SCANS[name], S)
    col, nor, h, ao = s['col'], s['nor'], span(s['h'], .5, 99.5), s['ao']
    if name == 'asphalt_worn':
        g = scan(SCANS['asphalt'], S // 2); t = lambda a: np.tile(a, (2, 2, 1) if a.ndim == 3 else (2, 2))
        crack = ss(.1, .5, 1 - span(h, 2, 60))
        col = grade(col, .4, to='#5a5856') * (.75 + .5 * span(lum(t(g['col']))))[..., None]
        col = col * (1 - .45 * crack)[..., None]
        nor = blend_n(nor, t(g['nor']), .8); h = span(z(h) + .4 * z(t(g['h'])))
    if ao is not None and ao.std() > .01: col = col * (.55 + .45 * ao[..., None])
    col = grade(col, p.get('sat', 1), to=p.get('to'), contrast=p.get('con', 1))
    flat = h.std() < .03 or 'rel' not in p and name in ('marble', 'marble_dark', 'granite', 'terrazzo', 'wood_dark', 'wood_light', 'plaster', 'metal', 'concrete')
    if flat:
        L = lum(col); h = span(.5 * z(h) + z(blur(L, S / 400)) + .5 * z(blur(L, S / 80)))
    elif 'rel' in p: h = relief(h, ao, *p['rel'])
    else: h = span(h - .6 * blur(h, S / 8), .5, 99)
    nor = strengthen(nor, p.get('n', .05), .32)
    rough = calibrate(s['rough'], p['r'], p['rs'], h)
    if name in ('tile_white', 'wood_floor', 'parquet', 'terracotta'): rough = np.clip(rough + (1 - ss(.3, .7, h)) * .45, 0, 1)
    if name == 'ceiling_tile' and s['metal'] is not None: rough = mix(rough, .5, s['metal'])
    metal = None
    if name == 'rust':
        sat_ = s['col'].max(-1) - s['col'].min(-1); metal = np.clip((.45 - span(blur(sat_, 1.5))) * 2.0 + .05, 0, .7)
    if name == 'corrugated': metal = np.clip(.9 - (1 - h) * .3 + .05 * z(lum(col)), .4, 1)
    if 'rel' not in p:  # shallow surfaces: only the faintest occlusion
        ao = 1 - (1 - (cavity(h) if ao is None else np.minimum(ao, cavity(h)))) * (.15 if flat else .4)
        emit(name, col, nor, rough, h, ao, metal, p.get('N', 512), p.get('q', 76), shallow=True); return
    emit(name, col, nor, rough, h, ao, metal, p.get('N', 512), p.get('q', 76))


# ------------------------------------------------------------ composed and painted sets
def slabs(base, S, nx, ny, joint, bond=0.0, vary=.06, seed=1, shift=True):
    """Cuts a scan into slabs with recessed joints. Returns col, joint mask (1 in the joint), bevel height, id."""
    u, v, e, i = tiles(S, nx, ny, bond, seed)
    col = base.copy()
    if shift:
        x, y = grid(S)
        for k in np.unique(i):
            m = i == k; r = np.random.default_rng(int(k * 1e6))
            col[m] = np.roll(base, tuple(r.integers(0, S, 2)), (0, 1))[m]
    col = col * (1 + (i[..., None] - .5) * 2 * vary)
    j = 1 - ss(joint * .6, joint * 1.2, e)
    bev = ss(joint * .5, joint * 3, e)
    return col, j, bev, i


def sidewalk():
    S = 768; s = scan(SCANS['sidewalk'], S)
    base = grade(s['col'], .4, to='#b0a99e', contrast=1.2)
    col, j, bev, i = slabs(base, S, 2, 2, .006, vary=.05)
    x, y = grid(S); broom = noise(S, 4, 5, 2, fy=256)
    col = col * (.96 + .08 * broom)[..., None]
    col = mix(col, C('#5a544c'), j * .8)
    h = np.clip(.15 + .7 * bev + .12 * (span(s['h']) - .5) + .05 * (broom - .5) + (i - .5) * .06, 0, 1)
    nor = blend_n(normal_from(blur(h, 1.2), 10), strengthen(s['nor'], .06))
    emit('sidewalk', col, nor, calibrate(s['rough'], .85, .05, h), h, N=512, q=66)


def limestone():
    S = 1024; s = scan(SCANS['limestone'], S)
    base = grade(s['col'], .7, to='#cfc0a4', contrast=.7)
    col, j, bev, i = slabs(base, S, 2, 4, .012, bond=.5, vary=.05, seed=3)
    f1, f2, _ = voronoi(S, 48, 4); pits = (1 - ss(.05, .22, f1)) * ss(.55, .7, noise(S, 24, 6, 2))
    col = col * (1 - .25 * pits)[..., None]; col = mix(col, C('#8a7c66'), j * .75)
    h = np.clip(.1 + .78 * bev + .1 * (span(s['h']) - .5) - .25 * pits + (i - .5) * .05, 0, 1)
    nor = blend_n(normal_from(blur(h, 1), 9), strengthen(s['nor'], .04))
    emit('limestone', col, nor, calibrate(s['rough'], .62, .07, h) + pits * .2, h, N=512)


def marble_floor():
    S = 1024; a = scan(SCANS['marble'], S)['col']; b = scan(SCANS['marble_dark'], S)['col']
    base = grade(a, .8, to='#d6cab6', contrast=.75)
    col, j, bev, i = slabs(base, S, 2, 2, .004, vary=.03, seed=8)
    u, v, e, _ = tiles(S, 2, 2)
    # dark inlay diamonds where four slabs meet
    d = np.minimum(u, 1 - u) + np.minimum(v, 1 - v)
    dia = 1 - ss(.1, .104, d); rim = (1 - ss(.003, .006, np.abs(d - .102)))
    col = mix(col, grade(b, .7, to='#6a5646', contrast=1.0), dia)
    j = np.maximum(j * (1 - dia), rim)
    col = mix(col, C('#6a6054'), j * .7)
    h = np.clip(1 - j * .8 + (i - .5) * .08, 0, 1)
    rough = np.clip(.12 + .03 * z(noise(S, 6, 9)) + .5 * j, .05, 1)
    emit('marble_floor', col, normal_from(blur(h, 1), 3), rough, h, N=512, q=70)


def wood_panel():
    """Raised-panel wainscot: one panel per tile."""
    S = 1024; s = scan(SCANS['wood_dark'], S)
    g1 = grade(s['col'], .75, to='#5a3622', contrast=.9); g2 = np.rot90(g1)
    x, y = grid(S)
    ex, ey = np.minimum(x, 1 - x), np.minimum(y, 1 - y); e = np.minimum(ex, ey)
    stile = .11
    frame = e < stile
    col = np.where((ex < ey)[..., None] | ~frame[..., None], g2, g1)
    t = e - stile
    # profile: flat frame, ogee down into a groove, bevel up to the raised field
    prof = np.interp(t, [-1, -.012, 0, .012, .025, .04, .05, .06, .13, .14, 2], [1, 1, .92, .7, .62, .3, .25, .3, .82, .85, .85])
    seam = (1 - ss(.001, .004, np.abs(ex - ey))) * frame
    h = np.clip(prof - .2 * seam + .02 * z(lum(g2)), 0, 1)
    h = blur(h, 1.2)
    col = col * (.7 + .3 * cavity(h, 1.5))[..., None]
    nor = blend_n(normal_from(h, 40), normal_from(blur(lum(col), 1), 6), .5)
    emit('wood_panel', col, nor, np.clip(.36 + .05 * z(lum(col)) + .1 * (1 - h), 0, 1), h, N=512)


def motif(S, draw, k=2):
    """Draws a wrapping motif at k times the size; draw(d, cx, cy, r)."""
    im = Image.new('L', (S * k, S * k), 0); d = ImageDraw.Draw(im); W = S * k
    for cx, cy in ((.5, .5), (0, 0), (1, 0), (0, 1), (1, 1)): draw(d, cx * W, cy * W, W * .25)
    return arr(im.resize((S, S), Image.LANCZOS))


def damask_motif(d, cx, cy, r):
    def leaf(a, L, w, ox=0, oy=0, fill=255):
        for sgn in (1, -1):
            ca, sa = math.cos(a), math.sin(a); pts = []
            for side in (1, -1):
                for i in (range(13) if side > 0 else range(12, -1, -1)):
                    t = i / 12; ww = w * math.sin(math.pi * t ** .8) * side; bend = .25 * L * t * t
                    px, py = t * L, ww + bend
                    pts.append((cx + sgn * (ox + px * ca - py * sa) * r, cy + (oy + px * sa + py * ca) * r))
            d.polygon(pts, fill=fill)
    for i in range(7): leaf(-1.45 + i * .42, .95 - abs(i - 2) * .07, .13, 0, .35)
    for i in range(4): leaf(.5 + i * .3, .55, .08, .05, .45)
    for i in range(5): leaf(-1.3 + i * .45, .5, .05, .05, .3, 0)
    for sgn in (1, -1):
        for i in range(40):  # ogee frame
            t = i / 39; px = .95 * math.sin(math.pi * t) ** 1.3; py = -1.25 + 2.5 * t; q = .035 * r
            d.ellipse([cx + sgn * px * r - q, cy + py * r - q, cx + sgn * px * r + q, cy + py * r + q], fill=255)
        for i in range(30):  # scrolls
            t = i / 29; a = t * 7; rr = .28 * (1 - t * .8); q = .04 * r * (1 - t * .5)
            px, py = .62 + rr * math.cos(a), .75 + rr * math.sin(a)
            d.ellipse([cx + sgn * px * r - q, cy + py * r - q, cx + sgn * px * r + q, cy + py * r + q], fill=255)
    d.polygon([(cx, cy - 1.05 * r), (cx + .16 * r, cy - .5 * r), (cx, cy + .1 * r), (cx - .16 * r, cy - .5 * r)], fill=255)
    d.ellipse([cx - .2 * r, cy + .2 * r, cx + .2 * r, cy + .6 * r], fill=255); d.ellipse([cx - .1 * r, cy + .3 * r, cx + .1 * r, cy + .5 * r], fill=0)
    d.polygon([(cx, cy + .6 * r), (cx + .1 * r, cy + .8 * r), (cx, cy + 1.1 * r), (cx - .1 * r, cy + .8 * r)], fill=255)


def weave(S, n):
    x, y = grid(S); a = np.sin(x * n * 2 * np.pi); b = np.sin(y * n * 2 * np.pi)
    return (.5 + .25 * a * np.sign(np.sin(y * n * np.pi)) + .25 * b * np.sign(np.sin(x * n * np.pi))).astype(np.float32)


def damask():
    S = 1024; m = motif(S, damask_motif)
    w = weave(S, 256); n = noise(S, 8, 21)
    col = mix(np.ones((S, S, 3), np.float32) * C('#6e2a22'), C('#b08a4a'), m)
    col = col * (.9 + .12 * w + .08 * n)[..., None]
    h = np.clip(.3 + .5 * blur(m, 1.5) + .15 * w, 0, 1)
    emit('damask', col, normal_from(h, 3), np.clip(.75 - .35 * m + .05 * w, 0, 1), h, N=512)


def wallpaper():
    S = 512; x, y = grid(S)
    def small(d, cx, cy, r):
        for i in range(8):
            a = i * math.pi / 4; px, py = cx + math.cos(a) * r * .35, cy + math.sin(a) * r * .35; q = r * .16
            d.ellipse([px - q, py - q, px + q, py + q], fill=255)
        q = r * .15; d.ellipse([cx - q, cy - q, cx + q, cy + q], fill=0)
        d.polygon([(cx, cy - r * .9), (cx + r * .7, cy), (cx, cy + r * .9), (cx - r * .7, cy)], outline=255, width=int(r * .05))
    m = np.tile(motif(256, small), (2, 2))
    stripe = ss(.0, .1, np.sin(x * 8 * np.pi)) * .5
    n = noise(S, 64, 22, 2)
    col = mix(np.ones((S, S, 3), np.float32) * C('#b9ab8c'), C('#a8987a'), stripe)
    col = mix(col, C('#8c7a58'), m * .8) * (.97 + .06 * n)[..., None]
    h = np.clip(.4 + .3 * m + .2 * n, 0, 1)
    emit('wallpaper', col, normal_from(h, 2), .7 - .15 * m + .05 * n, h, N=256)


def pile(S, seed=0):
    s = scan(SCANS['carpet_plush'], S)
    return z(lum(s['col'])), span(s['h']), s['nor']


def carpet_casino():
    """Loud interlocking casino carpet."""
    S = 1024; x, y = grid(S); g, ph, pn = pile(S)
    col = np.ones((S, S, 3), np.float32) * C('#5a1420')
    wx = x + .04 * np.sin(y * 4 * np.pi); wy = y + .04 * np.sin(x * 4 * np.pi)
    sw = np.sin((wx * 3 + wy * 3) * 2 * np.pi + 2 * np.sin(wy * 4 * np.pi))
    col = mix(col, C('#1e2a5a'), ss(.3, .4, sw))
    col = mix(col, C('#b8862e'), ss(.92, .95, sw))
    for cx, cy, R in ((.25, .25, .2), (.75, .75, .2), (.75, .25, .13), (.25, .75, .13)):
        dx, dy = (x - cx + .5) % 1 - .5, (y - cy + .5) % 1 - .5
        r = np.hypot(dx, dy) / R; a = np.arctan2(dy, dx)
        pet = r + .18 * np.cos(a * 8)
        col = mix(col, C('#c89a3a'), 1 - ss(.98, 1.02, pet))
        col = mix(col, C('#8e1c24'), 1 - ss(.86, .9, pet))
        col = mix(col, C('#1f6a5a'), 1 - ss(.6, .64, r + .15 * np.cos(a * 8 + .4)))
        col = mix(col, C('#d8b060'), 1 - ss(.3, .34, r + .08 * np.cos(a * 6)))
        col = mix(col, C('#3a0c14'), 1 - ss(.12, .16, r))
        ring = (1 - ss(.03, .06, np.abs(r - 1.3))) * ss(0, .3, np.cos(a * 24))
        col = mix(col, C('#c89a3a'), ring)
    col = grade(blur(col, 1.5), .72, .85) * np.clip(1 + .07 * g, .7, 1.3)[..., None]
    h = span(.7 * z(ph) + .3 * z(blur(lum(col), 3)))
    emit('carpet_casino', col, strengthen(pn, .12), np.clip(.95 + .02 * g, 0, 1), h, N=256, q=70)


def rug():
    """A Persian-style rug filling the tile once (meant for 0..1 mapping, but it also repeats)."""
    S = 1024; x, y = grid(S); g, ph, pn = pile(S)
    e = np.minimum(np.minimum(x, 1 - x), np.minimum(y, 1 - y))
    red, navy, ivory, gold, teal = C('#7a1e1c'), C('#1c2440'), C('#cbb894'), C('#b08040'), C('#3a5a5a')
    col = np.ones((S, S, 3), np.float32) * red
    # all-over herati-like lattice in the field
    u, v = (x + y) * 14, (x - y) * 14; fu, fv = u % 1 - .5, v % 1 - .5
    rr = np.hypot(fu, fv); aa = np.arctan2(fv, fu)
    col = mix(col, navy, (1 - ss(.22, .26, rr + .07 * np.cos(aa * 6))) * .9)
    col = mix(col, ivory, 1 - ss(.08, .11, rr))
    col = mix(col, gold, (1 - ss(.03, .05, np.minimum(np.abs(fu), np.abs(fv)))) * ss(.3, .35, rr))
    # medallion and corners
    dx, dy = np.abs(x - .5), np.abs(y - .5); a = np.arctan2(y - .5, x - .5)
    m = (dx + dy) * 1.25 + .5 * np.hypot(dx, dy) + .012 * np.cos(a * 16)
    for t, c in ((.36, ivory), (.345, navy), (.22, gold), (.205, red), (.1, ivory), (.085, teal)): col = mix(col, c, 1 - ss(t, t + .006, m))
    col = mix(col, gold, (1 - ss(.1, .13, rr)) * (m < .34) * (m > .22))
    c = (np.abs(dx - .36) + np.abs(dy - .36)) + .01 * np.cos(a * 40)
    col = mix(col, ivory, 1 - ss(.2, .206, c)); col = mix(col, navy, 1 - ss(.185, .19, c))
    # borders
    along = np.where(dx > dy, y, x)
    for t, cc in ((.15, ivory), (.14, navy), (.125, red), (.12, navy), (.045, red), (.04, ivory), (.03, navy), (.02, red)): col = mix(col, cc, 1 - ss(t, t + .003, e))
    bu = (along * 12) % 1 - .5; bv = (e - .0825) / .075; br = np.hypot(bu, bv); ba = np.arctan2(bv, bu)
    inb = (e > .045) & (e < .12)
    col = mix(col, gold, inb * (1 - ss(.04, .07, np.abs(bv - .25 * np.sin(along * 12 * 2 * np.pi)))))
    col = mix(col, red, inb * (1 - ss(.3, .33, br + .06 * np.cos(ba * 8)))); col = mix(col, ivory, inb * (1 - ss(.12, .15, br)))
    guard = ((e > .125) & (e < .14)) | ((e > .03) & (e < .04))
    col = mix(col, red, guard * ss(.4, .6, np.sin(along * 400)))
    abrash = noise(S, 1, 31, 3, fy=24)
    col = blur(col, 1.0) * (np.clip(1 + .06 * g, .8, 1.2) * (.9 + .18 * abrash))[..., None]
    col = grade(col, .85, .95)
    emit('rug', col, strengthen(pn, .12), np.clip(.93 + .02 * g, 0, 1), span(.8 * z(ph) + .2 * z(lum(col))), N=256, q=72)


def tile_pool():
    S = 512; r = np.random.default_rng(5); u, v, e, i = tiles(S, 16, 16, seed=5); _, _, _, j2 = tiles(S, 16, 16, seed=6)
    pal = np.array([C('#2f8fb0'), C('#3aa6c0'), C('#5cbcce'), C('#2678a4'), C('#8ad0d8')])
    col = pal[(i * 4.99).astype(int)] * (.9 + .2 * noise(S, 32, 7, 2))[..., None]
    g = 1 - ss(.05, .09, e); h = ss(.04, .16, e) * (.9 + .1 * j2)
    col = mix(col, C('#c8ccc8'), g)
    emit('tile_pool', col, normal_from(blur(h, .8), 4), mix(.12 + .06 * j2, .85, g), h, N=256)


def tile_mosaic():
    S = 1024; n = 32; r = np.random.default_rng(12)
    u, v, e, i = tiles(S, n, n, seed=12)
    x, y = grid(S); cx, cy = (np.floor(x * n) + .5) / n, (np.floor(y * n) + .5) / n
    dx, dy = np.abs((cx * 2) % 1 - .5), np.abs((cy * 2) % 1 - .5)
    d = dx + dy; q = np.maximum(dx, dy)
    cream, ochre, brown, black = C('#d8ccb4'), C('#b88a48'), C('#7a4a30'), C('#2e2a28')
    col = np.ones((S, S, 3), np.float32) * cream
    col = np.where(((d > .3) & (d < .4))[..., None], ochre, col)
    col = np.where((d < .16)[..., None], brown, col)
    col = np.where((d < .07)[..., None], black, col)
    col = np.where((q > .44)[..., None], black, col)
    col = np.where(((dx > .3) & (dy > .3) & (q < .44))[..., None], brown, col)
    col = col * (.88 + .2 * i + .08 * (noise(S, 64, 3, 2) - .5))[..., None]
    g = 1 - ss(.05, .1, e); h = ss(.04, .18, e) * (.85 + .15 * i)
    col = mix(col, C('#8a8070'), g)
    emit('tile_mosaic', col, normal_from(blur(h, 1), 5), mix(.3 + .1 * i, .9, g), h, N=512)


def linoleum():
    S = 512; u, v, e, i = tiles(S, 4, 4, seed=2); x, y = grid(S)
    chk = ((np.floor(x * 4) + np.floor(y * 4)) % 2)
    fl = noise(S, 48, 14, 3, fy=160); fl2 = fl.T
    f = np.where(i > .5, fl, fl2)
    col = mix(np.ones((S, S, 3), np.float32) * C('#c4c6bc'), C('#9aa8a4'), chk) * (.9 + .16 * f)[..., None]
    col = mix(col, C('#6a706c'), ss(.72, .8, f) * .5)
    g = 1 - ss(.002, .006, e); col = col * (1 - .3 * g)[..., None]
    h = np.clip(.8 - .6 * g + .05 * f, 0, 1)
    emit('linoleum', col, normal_from(h, 2), np.clip(.35 + .08 * z(noise(S, 5, 3)) + .3 * g, 0, 1), h, N=256)


def curtain():
    """Heavy drapery: vertical folds over a weave."""
    S = 512; x, y = grid(S); s = scan(SCANS['linen'], 256)
    w = np.tile(z(lum(s['col'])), (2, 2))
    ph = x * 2 * np.pi * 6 + .5 * np.sin(x * 4 * np.pi + 1) + .25 * np.sin(y * 2 * np.pi)
    f = .5 + .5 * np.sin(ph); f = f * (.8 + .2 * np.sin(x * 6 * np.pi + 2))
    f = span(f, 0, 100)
    col = np.ones((S, S, 3), np.float32) * .62 * (.72 + .35 * f + .05 * w)[..., None]
    h = np.clip(f * .95 + .02 * w, 0, 1)
    emit('curtain', col, normal_from(h, 30), np.clip(.85 + .03 * w, 0, 1), h, np.clip(.45 + .6 * f, 0, 1), N=256)


def felt():
    S = 256; r = np.random.default_rng(3)
    f = z(blur(r.random((S, S)).astype(np.float32), .8)) * .6 + z(noise(S, 16, 4, 3)) * .4
    col = np.ones((S, S, 3), np.float32) * np.clip(.6 + .04 * f, 0, 1)[..., None]
    h = span(f); emit('felt', col, normal_from(h, 1.2), np.clip(.95 + .02 * f, 0, 1), h, N=128)


def smooth():
    """Near-smooth finish shared by plastic, paint, chrome, glass and screens: faint orange peel and handling marks."""
    S = 256; peel = noise(S, 24, 40, 2); sm = load(fetch.folder('SurfaceImperfections003') + '/alpha.jpg', S, 'L')
    f = z(blur(sm, 1)); h = span(z(peel) * .7 + f * .3)
    col = np.ones((S, S, 3), np.float32) * np.clip(.7 + .015 * f, 0, 1)[..., None]
    emit('smooth', col, normal_from(h, .8), np.clip(.5 + .12 * z(f + .5 * z(noise(S, 4, 41))), 0, 1), h, np.ones_like(h), N=256)


def foliage_sets(only):
    leaves = sprites('LeafSet024'); long_ = sprites('LeafSet022')
    def stamp(canvas, hgt, spr, cx, cy, size, ang, tint, level, wrap=True):
        S = canvas.shape[0]; im = img(spr); k = size / max(im.size)
        im = im.resize((max(2, int(im.width * k)), max(2, int(im.height * k))), Image.LANCZOS).rotate(ang, expand=True, resample=Image.BICUBIC)
        a = arr(im); hh, ww = a.shape[:2]
        ys = (np.arange(hh) + int(cy - hh / 2)); xs = (np.arange(ww) + int(cx - ww / 2))
        if wrap: ys, xs = ys % S, xs % S
        else:
            my, mx = (ys >= 0) & (ys < S), (xs >= 0) & (xs < S); a = a[my][:, mx]; ys, xs = ys[my], xs[mx]
        al = a[..., 3]; ix = np.ix_(ys, xs)
        c = a[..., :3] * tint
        canvas[ix] = canvas[ix] * (1 - al[..., None]) + c * al[..., None]
        hgt[ix] = hgt[ix] * (1 - al) + (level + .1 * lum(a[..., :3])) * al
        return ix, al
    r = np.random.default_rng(8)
    if only('hedge'):
        S = 1024; col = np.ones((S, S, 3), np.float32) * C('#101a0a'); h = np.zeros((S, S), np.float32)
        for i in range(1500):
            t = i / 1500; b = .35 + .75 * t
            tint = np.array([.75, .85, .6]) * b * r.uniform(.85, 1.15, 3)
            stamp(col, h, leaves[r.integers(len(leaves))], r.uniform(0, S), r.uniform(0, S), r.uniform(70, 110), r.uniform(0, 360), tint, t * .85)
        col = grade(col, .9, to='#3c5424')
        emit('hedge', col, normal_from(blur(h, 1.5), 14), np.clip(.75 - .25 * h, 0, 1), h, np.clip(.3 + .8 * h, 0, 1), N=512)
    if only('foliage'):
        # a cluster of leaves on twigs, cut out by alpha; fills 0..1
        S = 1024; col = np.zeros((S, S, 3), np.float32); h = np.zeros((S, S), np.float32); A = np.zeros((S, S), np.float32)
        tw = Image.new('L', (S, S), 0); d = ImageDraw.Draw(tw); tips = []
        c0 = (S / 2, S * .52)
        for k in range(11):
            a = k / 11 * 2 * math.pi + r.normal(0, .15); x, y = c0; L = S * r.uniform(.3, .38)
            for st in range(8):
                a += r.normal(0, .1); nx, ny = x + math.cos(a) * L / 8, y + math.sin(a) * L / 8
                d.line([(x, y), (nx, ny)], fill=255, width=max(2, 8 - st)); x, y = nx, ny
                if st > 1: tips.append((x, y, a))
        A = arr(tw).copy(); col[:] = C('#4a3a2a')
        for i in range(420):
            x, y, a = tips[r.integers(len(tips))]; x += r.normal(0, 45); y += r.normal(0, 45)
            dd = math.hypot(x - c0[0], y - c0[1])
            if dd > S * .4: x, y = c0[0] + (x - c0[0]) * S * .4 / dd, c0[1] + (y - c0[1]) * S * .4 / dd
            lv = i / 420
            tint = np.array([.62, .78, .5]) * (.5 + .55 * lv) * r.uniform(.85, 1.15, 3)
            pool = leaves if i % 3 else long_
            ix, al = stamp(col, h, pool[r.integers(len(pool))], x, y, r.uniform(100, 160), -math.degrees(a) - 90 + r.normal(0, 40), tint, .2 + .7 * lv, False)
            A[ix] = np.maximum(A[ix], al)
        emit('foliage', col, normal_from(blur(h, 1.5, 'nearest'), 10, 'nearest'), np.clip(.7 - .2 * h, 0, 1), h, np.clip(.5 + .6 * h, 0, 1), N=512, alpha=A)


def water():
    S = 512; x, y = grid(S); r = np.random.default_rng(2); h = np.zeros((S, S), np.float32)
    for _ in range(40):
        kx, ky = r.integers(-14, 15, 2)
        if kx == 0 and ky == 0: continue
        h += np.sin(2 * np.pi * (kx * x + ky * y) + r.uniform(0, 6.3)) / math.hypot(kx, ky) ** 1.3
    h = span(h + .3 * z(noise(S, 8, 5, 3)) * h.std())
    col = np.ones((S, S, 3), np.float32) * .5 * (.9 + .2 * h)[..., None]
    emit('water', col, normal_from(h, 40), np.full_like(h, .06), h, np.ones_like(h), N=512)


def screen():
    """A lit display: soft abstract interface over a pixel grid."""
    S = 256; x, y = grid(S); r = np.random.default_rng(4)
    im = Image.new('RGB', (S, S), (30, 60, 110)); d = ImageDraw.Draw(im)
    for i in range(S): d.line([(0, i), (S, i)], fill=(int(40 + 60 * i / S), int(80 + 50 * i / S), 150))
    for _ in range(14):
        a, b = r.integers(10, 200, 2); d.rounded_rectangle([a, b, a + r.integers(20, 90), b + r.integers(8, 50)], 4, fill=tuple(int(v) for v in r.integers(90, 255, 3)))
    col = blur(arr(im), 1.5, 'nearest') * (.85 + .15 * ((np.arange(S) % 2)[:, None, None]))
    h = np.full((S, S), .5, np.float32) + .1 * ((np.arange(S) % 4 < 2)[None, :])
    emit('screen', col, normal_from(h, .5), np.full_like(h, .12), h, np.ones_like(h), N=128)


def shared():
    """Maps every surface draws on.
    noise: three even noises. grime: R smudges, G scratches, B chipping. weather: R streaks, G blotches, B speckle."""
    save(np.dstack([even(noise(256, 4, 20 + i, 5)) for i in range(3)]), f'{OUT}/noise.webp', 90)
    S = 768; R = np.random.default_rng(77)
    al = lambda a: load(fetch.folder(a) + '/alpha.jpg', S, 'L')
    smudge = even(.6 * z(noise(S, 5, 60, 5)) + .5 * z(blur(al('SurfaceImperfections003'), 2)) + .3 * z(blur(al('Fingerprints002'), 3)), .2)
    im = Image.new('L', (S * 3, S * 3), 0); dr = ImageDraw.Draw(im)
    for i in range(380):
        x, y = R.uniform(0, S, 2); a = R.normal(.4, .6) if i % 3 else R.uniform(0, 6.3); L = R.uniform(15, 150); bend = R.normal(0, .004); pts = [(x, y)]
        for _ in range(8): a += bend * L / 8; x += math.cos(a) * L / 8; y += math.sin(a) * L / 8; pts.append((x, y))
        val = int(R.uniform(70, 255))
        for ox in (0, S, 2 * S):
            for oy in (0, S, 2 * S): dr.line([(p[0] + ox, p[1] + oy) for p in pts], fill=val, width=1 if i % 6 else 2)
    scr = np.maximum(arr(im.crop((S, S, 2 * S, 2 * S))), al('Scratches003') * .8)
    fl = scan('rusty_metal_04', S)
    chip = span(.5 * z(fl['metal']) + .5 * z(noise(S, 16, 61, 5)))
    save(np.dstack([smudge, scr, chip]), f'{OUT}/grime.webp', 80)
    fall = ndimage.gaussian_filter(R.random((S, S)).astype(np.float32), (90, 2.5), mode='wrap')
    streak = span(.7 * z(fall) + .4 * z(al('Leaking003')))
    blot = span(z(noise(S, 6, 62, 6)))
    speck = span(z(blur(R.random((S, S)).astype(np.float32), 1.2)) * .7 + .5 * z(noise(S, 40, 63, 3)))
    save(np.dstack([streak, blot, speck]), f'{OUT}/weather.webp', 75)


MADE = dict(sidewalk=sidewalk, limestone=limestone, marble_floor=marble_floor, wood_panel=wood_panel, damask=damask, wallpaper=wallpaper,
            carpet_casino=carpet_casino, rug=rug, tile_pool=tile_pool, tile_mosaic=tile_mosaic, linoleum=linoleum, curtain=curtain,
            felt=felt, smooth=smooth, water=water, screen=screen, shared=shared)


def read_meta():
    return json.loads(open(META).read().split('=', 1)[1].rstrip().rstrip(';')) if os.path.exists(META) else {}


def write_meta(m):
    with open(META, 'w') as f: f.write('// Generated by tests/the-hangover/render/build_*.py\nexport const META = ' + json.dumps(m, separators=(',', ':')) + ';\n')


def job(n):
    meta.clear()
    (MADE[n] if n in MADE else lambda: from_scan(n))(); return dict(meta)


if __name__ == '__main__':
    from multiprocessing import Pool
    only = sys.argv[1:]
    names = [n for n in list(P) + list(MADE) if not only or n in only]
    with Pool(4) as pool: done = pool.map(job, names, chunksize=1)
    for d in done: meta.update(d)
    foliage_sets(lambda n: not only or n in only)
    m = read_meta(); m.setdefault('tex', {}).update(meta); write_meta(m)
    print('total', sum(os.path.getsize(f'{OUT}/{f}') for f in os.listdir(OUT)) // 1024, 'KB')
