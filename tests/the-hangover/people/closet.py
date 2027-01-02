"""Ready-made garments and whole outfits, built on wear.py."""
import glob, math
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from lib import *
from human import *
from mesh import *
from wear import Outfit, label, NEUTRAL, FONT


def colour(c, col, mask=None, contrast=1., kind=None, rough=None):
    """col: a colour, or 1 / 2 for a slot dyed at runtime."""
    if col is None: return c
    if isinstance(col, int):
        c.tintable(col, contrast, mask)
        if kind: c.dye([NEUTRAL] * 3, mask, contrast, kind=kind, rough=rough)
        return c
    return c.dye(col, mask, contrast, kind=kind, rough=rough)


def finish(c, o, crease=.5, rumple=0., wear=.3, stains=0, dust=None, weave=None):
    if weave and o.hero: c.weave(weave, 10, .35, .15)
    if crease or rumple: c.creases(crease, o.seed, rumple)
    if wear or stains: c.worn(wear, o.seed, dust, stains)
    return c


def alt(name):
    return glob.glob(f'{MH}/system_clothes_materials01/clothes/*/*/*_{name}.png')[0]


# ------------------------------------------------------------------ shape edits
def short_sleeve(at=.17):
    return lambda o: (lambda P: np.abs(P[:, 0]) > o.b.J['upperArmL'][0] + at * o.u)


def tuck_in(y=.07, k=.12):
    """Draws the hem of a top in toward the waist so that trousers cover it."""
    def w(v, o):
        hy = o.b.J['hips'][1] + y * o.u; f = ss(hy + .06 * o.u, hy - .01, v[:, 1]) * (np.abs(v[:, 0]) < .3 * o.u) * k
        v[:, 0] *= 1 - f; v[:, 2] = o.cz + (v[:, 2] - o.cz) * (1 - f); return v
    return w


def loosen(k=.08, below=.3, legs=False):
    """Lets cloth hang away from the body."""
    def w(v, o):
        b = o.b; hy = b.J['hips'][1]
        if legs:
            cx = np.sign(v[:, 0]) * b.J['thighL'][0]; f = 1 + k * ss(hy - .05, hy - .3 * o.u, v[:, 1])
            v[:, 0] = cx + (v[:, 0] - cx) * f; v[:, 2] = o.cz + (v[:, 2] - o.cz) * f; return v
        f = 1 + k * ss(hy + below * o.u, hy, v[:, 1]) * (np.abs(v[:, 0]) < .32 * o.u)
        v[:, 0] *= f; v[:, 2] = o.cz + (v[:, 2] - o.cz) * f; return v
    return w


def lengthen(d=.05, below=.25):
    def w(v, o):
        hy = o.b.J['hips'][1]; f = ss(hy + below * o.u, hy, v[:, 1]) * (np.abs(v[:, 0]) < .32 * o.u); v[:, 1] -= d * o.u * f; return v
    return w


def chain(*ws):
    def w(v, o):
        for f in ws:
            if f: v = f(v, o)
        return v
    return w


def rumpled(a=.004, seed=3):
    return lambda v, o: v + np.stack([noise3(v * 14, seed + i) for i in range(3)], 1) * a


def open_neck(depth=.1, w=.05):
    """Cuts a V below the collar."""
    def f(o):
        ny = o.b.J['neck'][1]; u = o.u
        return lambda P: (P[:, 2] > o.cz + .02) & (np.abs(P[:, 0]) < (P[:, 1] - (ny - depth * u)) * (w / depth))
    return f


def either(*cs):
    return lambda P: np.any([c(P) for c in cs if c], 0)


# ------------------------------------------------------------------ garments
def shoes(o, name='shoes04', col=None, socks='#1c1c1e', kind='leather'):
    if name == 'brown': name, col = 'shoes01', col or '#4a3020'
    c = o.wear(name, px=256 if o.hero else 128, budget=1100 if o.hero else 500, kind=kind)
    sk = o.piece(c, lambda i: i.hi[1] > .16 * o.u and i.n < 600 and lum(i.col) > .4)
    if col is not None: colour(c, col, 1 - sk, .8)
    if socks and sk.any(): c.dye(socks, sk, .6, kind='knit')
    c.p.v[:, 1] = np.maximum(c.p.v[:, 1], 0.)
    return c


def trousers(o, col=None, name='mindfront_male_trousers_1', crease=.6, loose=0., kind='cloth', **k):
    pick = 'bottom' if 'suit' in name else None
    c = o.wear(name, pick=pick, kind=kind, warp=loosen(loose, legs=True) if loose else None, budget=3500 if o.hero else 1400, px=700 if o.hero else 320)
    c.p.nrm = c.p.nrm * .45
    if 'jeans' in name or 'casualsuit' in name: c.p.kind = kind = 'denim' if kind == 'cloth' and col is None else kind
    if col is not None:
        if 'casualsuit' in name: c.flat(.5)
        colour(c, col, contrast=.7, kind=kind)
    return finish(c, o, crease, **k)


def raise_waist(o, c, y):
    """Draws the waistband of trousers up to a height above the hips all the way round."""
    v = c.p.v; hy = o.b.J['hips'][1]; want = hy + y * o.u; y0 = hy - .15 * o.u
    a = np.arctan2(v[:, 0], v[:, 2] - o.cz); nb = 24; b = ((a + np.pi) / (2 * np.pi) * nb).astype(int) % nb
    top_ = np.full(nb, -9.); np.maximum.at(top_, b, v[:, 1]); top_ = ndimage.uniform_filter1d(top_, 3, mode='wrap')
    lift = np.maximum(want - np.interp(a, (np.arange(nb) + .5) / nb * 2 * np.pi - np.pi, top_, period=2 * np.pi), 0)
    f = np.clip((v[:, 1] - y0) / np.maximum(want - lift - y0, .05), 0, 1); v[:, 1] += lift * f
    return c


def jeans(o, col=None, **k):
    c = o.wear('male_casualsuit04', pick='bottom', kind='denim', budget=2000, px=600 if o.hero else 300)
    if col is not None: c.dye(col, contrast=.8)
    return finish(c, o, .5, **k)


def shorts(o, col='#8a7a60', name='mindfront_male_swimming_trunks_01', long=.06, **k):
    def w(v, o):
        hy = o.b.J['hips'][1]; v[:, 1] -= long * o.u * ss(hy - .1 * o.u, hy - .3 * o.u, v[:, 1]); return v
    c = o.wear(name, warp=chain(w, loosen(.06, legs=True)), budget=2500 if o.hero else 1000, px=500 if o.hero else 256)
    c.flat(.8); colour(c, col, contrast=.6); o.expose('legs')
    return finish(c, o, .5, **k)


def shirt(o, col, short=False, tucked=False, tie=None, neck=0., loose=0., rumple=0., crease=.6, pattern=None, **k):
    """A buttoned shirt."""
    cuts = [short_sleeve()(o) if short else None, open_neck(neck, neck * .55)(o) if neck else None]
    cut = either(*cuts) if any(cuts) else None
    if tucked:
        c = o.wear('elvs_male_shirt_tie_tucked1', pick=(lambda i: i.rank == 0 or (tie is not None and i.rank == 3)), cut=cut, warp=rumpled() if rumple else None)
        if tie is not None:
            m = o.piece(c, lambda i: np.ptp(c_x(i)) < .14 * o.u); colour(c, col, 1 - m, .8); c.dye(tie, m, .6, kind='satin')
        else: colour(c, col, contrast=.8)
    else:
        c = o.wear('elvs_male_shirt_untucked_bd1', pick=lambda i: i.rank == 0, cut=cut, warp=chain(loosen(loose) if loose else None, rumpled() if rumple else None))
        colour(c, col, contrast=.8)
    if pattern: pattern(c)
    if not tucked: placket(c, col)
    return finish(c, o, crease, rumple, **k)


def c_x(i): return [i.lo[0], i.hi[0]]


def placket(c, col, y0=-.1, y1=.5, buttons=True):
    x = c.x / c.u; y = (c.y - c.hy) / c.u; f = (c.front > .5) & (c.arm < .5) & (y > y0) & (y < y1)
    c.seam((np.abs(np.abs(x) - .016) < .0015) & f, .6)
    if buttons:
        d = np.hypot(x, ((y + .02) % .09) - .045); c.paint(ss(.0065, .005, d) * f, '#e8e4dc' if not isinstance(col, str) or lum(hexc(col)) > .3 else '#55555a', .9, .3, 1.5, .3)


def casual(o, top, bottom=None, crease=.5, rumple=0., pattern=None, short=False, **k):
    """Tucked shirt and trousers in one piece, with a belt."""
    c = o.wear('male_casualsuit01', cut=short_sleeve()(o) if short else None, budget=9000 if o.hero else 3500, px=1200 if o.hero else 600)
    low = o.piece(c, lambda i: i.lo[1] < .5 * o.u)
    colour(c, top, 1 - low, .7)
    if pattern: pattern(c, 1 - low)
    if bottom is not None: c.flat(.6, mask=low); colour(c, bottom, low, .7)
    else: c.dye(c.src, low, 0, amt=0, kind='denim')
    return finish(c, o, crease, rumple, **k)


def tee(o, col, art=None, at=(0, .3), w=.26, tucked=False, loose=.04, crease=.5, rumple=0., fade=0., pattern=None, **k):
    if tucked: c = o.wear('toigo_basic_tucked_t-shirt', warp=tuck_in(.1, .1))
    else: c = o.wear('male_casualsuit06', pick='top', warp=chain(loosen(loose) if loose else None, rumpled(.005) if rumple else None)); c.flat(.9)
    colour(c, col, contrast=.8, kind='knit', rough=.9)
    if pattern: pattern(c)
    if art is not None: c.decal(art, at[0] * o.u, o.b.J['hips'][1] + at[1] * o.u, w * o.u, wear=fade)
    return finish(c, o, crease, rumple, **k)


def polo(o, col, bands=(), crease=.4, rumple=0., tucked=True, **k):
    c = o.wear('namuhekam_male_polo_shirt', warp=chain(tuck_in(.1, .16) if tucked else None, rumpled(.005) if rumple else None))
    colour(c, col, contrast=.8, kind='knit', rough=.88)
    for y0, y1, bc in bands: c.paint(c.band(y0, y1) * (c.arm < .5), bc, .95)
    return finish(c, o, crease, rumple, **k)


SUITS = {'open': 'mindfront_m_suit_01', 'tie': 'toigo_male_suit_3', 'tie2': 'toigo_male_suit_tie_and_jacket', 'tux': 'toigo_suit_with_jacket_and_bowtie',
         'double': 'toigo_male_double-breasted_suit', 'dinner': 'toigo_suit_with_dinner_jacket'}


def suit(o, col='#1c1d22', shirt_='#e6e6e2', tie='#5a1a20', style='tie', legs=None, only=None, crease=.4, rumple=0., kind='cloth', **k):
    """Jacket, shirt, tie and trousers. only='top' leaves the trousers off."""
    name = SUITS[style]; hy = o.b.J['hips'][1]
    def role(i):
        ext = i.hi - i.lo; L = lum(i.col); ch = i.col.max() - i.col.min()
        if i.lo[1] < .5 * o.u: return 'legs'
        if style == 'tux' and ch > .08: return 'tie'
        if style == 'dinner':
            if ext[0] > .5 * o.u: return 'coat'
            if i.hi[0] < .07 * o.u and i.lo[0] > -.07 * o.u and i.lo[1] > hy + .45 * o.u and L < .3: return 'tie'
            return 'shirt' if L > .6 else 'button'
        if ext[0] > .5 * o.u: return 'coat'
        if L > .6 and ch < .2: return 'shirt'
        if np.abs([i.lo[0], i.hi[0]]).max() < .06 * o.u and i.lo[1] > hy + .2 * o.u and ext[1] > .03 * o.u: return 'tie'
        return 'button'
    def pick(i):
        r = role(i)
        return not (r == 'tie' and tie is None) and not (only == 'top' and r == 'legs') and not (r == 'button' and not o.hero)
    c = o.wear(name, pick=pick, budget=9000 if o.hero else 3600, px=1300 if o.hero else 640, warp=rumpled(.004) if rumple else None)
    M = {r: o.piece(c, lambda i, r=r: role(i) == r) for r in ('coat', 'legs', 'shirt', 'tie', 'button')}
    c.roles = M
    if style == 'dinner': c.flat(.7, mask=M['coat'])
    colour(c, col, M['coat'] if legs is not None else np.maximum(M['coat'], M['legs']), .7, kind)
    if legs is not None and M['legs'].any(): colour(c, legs, M['legs'], .7)
    if M['shirt'].any(): colour(c, shirt_, M['shirt'], .6)
    if tie is not None and M['tie'].any(): c.flat(.6, mask=M['tie']); colour(c, tie, M['tie'], .6, 'satin')
    if M['button'].any(): c.dye('#151517' if isinstance(col, int) or lum(hexc(col)) < .5 else '#6a5a48', M['button'], .5, kind='gloss')
    if style == 'tux':   # satin lapels
        y = (c.y - hy) / o.u; x = c.ax / o.u; edge = (y - .2) * .28
        lap = ss(edge - .01, edge, x) * ss(edge + .07, edge + .06, x) * ss(.2, .24, y) * ss(.56, .52, y) * (c.front > .5) * M['coat']
        c.dye(hexc(col) * 1.3 if isinstance(col, str) else [NEUTRAL] * 3, lap, .5, rough=.32)
    return finish(c, o, crease, rumple, weave='poly_wool_herringbone', **k)


def cheap_suit(o, col=1, shirt_='#e4e4e0', tie='#6a1c24', **k):
    """A lighter suit for background people."""
    c = o.wear('male_elegantsuit01', by_uv=True, budget=5000 if o.hero else 3000, px=1000 if o.hero else 560)
    sh = o.piece(c, lambda i: lum(i.col) > .35)
    L = c.L; t = sh * ss(.5, .42, L) * (c.ax < .05 * o.u)
    s_ = sh * (1 - t)
    colour(c, col, 1 - sh, .7); c.flat(.5, mask=s_); colour(c, shirt_, s_, .5)
    colour(c, tie if tie is not None else shirt_, t, .5, 'satin' if tie is not None else None)
    return finish(c, o, .3, **k)


def jacket(o, col, inner, legs=None, **k):
    """An open casual jacket over a shirt."""
    c = o.wear('male_casualsuit05', budget=6000 if o.hero else 3400, px=1100 if o.hero else 560)
    low = o.piece(c, lambda i: i.lo[1] < .5 * o.u); sh = o.piece(c, lambda i: i.col[0] > i.col[1] * 1.2)
    coat = np.clip(1 - low - sh, 0, 1)
    colour(c, col, coat, .8); c.flat(.9, mask=sh); colour(c, inner, sh, .6)
    if legs is not None: c.flat(.6, mask=low); colour(c, legs, low, .7)
    return finish(c, o, .5, **k)


def vest(o, col, shirt_='#e6e6e2', tie=None, bow=None, **k):
    """A waistcoat over a tucked shirt."""
    s = shirt(o, shirt_, tucked=True, tie=tie, crease=.4)
    b = o.b; hy = b.J['hips'][1]; u = o.u; x0 = b.J['upperArmL'][0]
    base_ = o.region(bottom=.04)
    def reg(P, W):
        y = (P[:, 1] - hy) / u; ax = np.abs(P[:, 0]) / u; fr = P[:, 2] > o.cz
        vee = fr & (ax < (y - .3) * .42)
        arm = (np.abs(P[:, 0]) > x0 - .035 * u - .03 * u * ss(.3, .45, y)) & (y > .28)
        return base_(P, W) & ~vee & ~arm
    v = o.shell('vest', reg, None, off=.016, loose=10, drape=.5, px=600 if o.hero else 300)
    colour(v, col, contrast=.6); o.lift(v, s, .006); o.tuck(s, v, .005)
    for i in range(4):
        d = np.hypot(v.x / u, (v.y - hy) / u - (.1 + i * .06)); v.paint(ss(.008, .006, d) * (v.front > .5), '#1a1a1c', 1, .3, 1.5, .3)
    for sg in (1, -1): v.seam(v.box(sg * .09, .14, .08, .006), .8)
    if bow: o.bowtie(bow)
    return finish(v, o, .3, **k)


def gown(o, col, length=.75, sleeve=.9, kind='knit', belt=None, flare=.07, weave='terry_cloth', lapel=True, top_off=.02, **k):
    """A closed, belted robe."""
    b = o.b; u = o.u
    t = o.shell('robe', o.region(bottom=.02, sleeve=sleeve, neck=.0), None, off=top_off, loose=14, drape=.7, kind=kind, px=800 if o.hero else 400)
    colour(t, col, contrast=.6, kind=kind)
    s = o.skirt('skirt', None, top=.1, length=length, flare=flare, folds=9, amp=.012, off=.02, kind=kind, stiff=.35, px=700 if o.hero else 360)
    colour(s, col, contrast=.6, kind=kind)
    dark = hexc(col) * .86 if isinstance(col, str) else [NEUTRAL * .86] * 3
    if lapel:
        y = (t.y - t.hy) / u; x = t.x / u; e = (y - .12) * .3
        m = ss(.035, .028, np.abs(x - e * .5 - .0)) * (t.front > .5) * (y > .1) * (t.arm < .5)
        t.paint(m, dark, .8, relief=2.)
        s.seam((np.abs(s.x / u - .03) < .003) & (s.front > .5), .8)
    for c in (t, s):
        if weave: c.weave(weave, 8, .6, .25)
        finish(c, o, .4, **k)
    if belt: o.belt(belt, y=.1, h=.04, buckle=None)
    return t, s


def coat_tails(o, col, length=.45, gap=.25, **k):
    return finish(o.skirt('tails', col, top=.1, length=length, flare=.05, folds=7, amp=.008, off=.022, gap=gap, stiff=.4), o, .3, **k)


def dress(o, name, col=None, kind='cloth', flat=.8, contrast=.7, crease=.2, pattern=None, **k):
    c = o.wear(name, kind=kind, budget=8000 if o.hero else 3200, px=1100 if o.hero else 560)
    if col is not None:
        if flat: c.flat(flat)
        colour(c, col, contrast=contrast, kind=kind)
    if pattern: pattern(c)
    o.expose('arms', 'shoulders', 'chest', 'legs', 'upper')
    return finish(c, o, crease, **k)


def top(o, name, col=None, kind='cloth', flat=.8, contrast=.7, crease=.3, pattern=None, long=0., **k):
    c = o.wear(name, kind=kind, budget=5000 if o.hero else 2000, px=800 if o.hero else 400, warp=lengthen(long) if long else None)
    for inner in o.cloth[:-1]: o.lift(c, inner, .008)
    if col is not None:
        if flat: c.flat(flat)
        colour(c, col, contrast=contrast, kind=kind)
    if pattern: pattern(c)
    o.expose('arms', 'chest', 'shoulders')
    return finish(c, o, crease, **k)


def badge(o, x=.1, y=.4, col='#d8b048', r=.025):
    yy = o.b.J['hips'][1] + y * o.u; xx = x * o.u; z = o.frontz(xx, yy)[0]
    a = np.linspace(0, 2 * np.pi, 15)[:-1]; rr = np.where(np.arange(14) % 2, r * .6, r) * o.u
    ring = np.stack([xx + np.sin(a) * rr, yy + np.cos(a) * rr, np.full(14, z + .004)], 1)
    v = np.concatenate([[[xx, yy, z + .012]], ring, ring - [0, 0, .012]]); i = np.arange(14); j = (i + 1) % 14
    t = np.concatenate([np.stack([0 * i, i + 1, j + 1], 1), np.stack([i + 1, i + 15, j + 15], 1), np.stack([i + 1, j + 15, j + 1], 1)])
    t = outward(v, t, np.array([xx, yy, z - .02])); o.add('badge', (v, t, np.zeros((len(v), 2))), col, 'metal', 'upperChest')


def tag(o, x=-.1, y=.4, col='#d8b048'):
    yy = o.b.J['hips'][1] + y * o.u; xx = x * o.u; z = o.frontz(xx, yy)[0]
    o.add('tag', blob([xx, yy, z + .003], (.03 * o.u, .009 * o.u, .004), 10, 6, .3), col, 'metal', 'upperChest')


def flower(o, col='#f2efe6', x=.1, y=.4):
    yy = o.b.J['hips'][1] + y * o.u; xx = x * o.u; z = o.frontz(xx, yy)[0]
    o.add('flower', merge([blob([xx + dx * o.u, yy + dy * o.u, z + .012], (.014 * o.u, .014 * o.u, .01 * o.u), 8, 6) for dx, dy in ((0, 0), (.012, .008), (-.01, .01), (0, -.012))]), col, 'cloth', 'upperChest')
    o.add('leaf', blob([xx + .012 * o.u, yy - .025 * o.u, z + .008], (.008 * o.u, .02 * o.u, .004), 8, 4), '#3c6a34', 'cloth', 'upperChest')


def pocket_square(o, col='#f0f0f0', x=.11, y=.36):
    yy = o.b.J['hips'][1] + y * o.u; xx = x * o.u; z = o.frontz(xx, yy)[0]
    o.add('square', blob([xx, yy, z + .002], (.025 * o.u, .01 * o.u, .006), 8, 4, .5), col, 'satin', 'upperChest')


def uniform(o, shirt_='#1e2433', legs='#1a1e2a', tie='#8a94a8', short=False, patch='#c8a040'):
    l = trousers(o, legs, 'mindfront_male_trousers_1')
    s = shirt(o, shirt_, tucked=True, tie=tie, short=short, crease=.4)
    o.tuck(s, l, .004)
    for sg in (1, -1):
        s.seam(np.clip(s.box(sg * .1, .36, .1, .11) - s.box(sg * .1, .36, .094, .104), 0, 1), .8); s.seam(s.box(sg * .1, .39, .1, .004), .8)
    s.paint(ss(.035, .03, np.hypot((s.along / o.u - .1), s.sleeve / o.u * 1.0 - .07)) * (s.arm > .5), patch, .9)
    o.belt('#121214', y=.08, h=.05, buckle='#c0c0c0')
    bvh = o.torso_bvh(); P, d = o.ring(o.b.J['hips'][1] + .08 * o.u, 16, bvh, .02)
    o.add('kit', merge([blob(P[i], (.03 * o.u, .04 * o.u, .03 * o.u), 8, 6, .4) for i in (3, 5, 11, 13)]), '#141416', 'leather', 'hips')
    badge(o, .1, .44); tag(o, -.1, .44)
    shoes(o, 'shoes04')
    return s


# ------------------------------------------------------------------ more of the wardrobe
def shade(col, k):
    """A lighter or darker version of a colour; runtime-dyed cloth stays neutral."""
    return np.clip((np.array([NEUTRAL] * 3, np.float32) if isinstance(col, int) else hexc(col)) * k, 0, 1)


def pair(o, top_, bottom=None, name='male_casualsuit04', flat=.9, crease=.4, pattern=None, kind='knit', lowkind='cloth', cut=None, warp=None, **k):
    """Top and bottom in one garment. bottom=None keeps the denim."""
    c = o.wear(name, cut=cut, warp=warp, budget=7000 if o.hero else 3400, px=1100 if o.hero else 600)
    low = o.piece(c, lambda i: i.c[1] < o.b.J['hips'][1]); up = 1 - low
    if top_ is not None: c.flat(flat, mask=up); colour(c, top_, up, .7, kind)
    if pattern: pattern(c, up)
    if bottom is not None: c.flat(.6, mask=low); colour(c, bottom, low, .7, lowkind)
    else: c.dye(c.src, low, 0, amt=0, kind='denim')
    c.up, c.low = up, low
    return finish(c, o, crease, **k)


def blooms(c, cols, scale=.07, mask=1., amt=.95, seed=0, leaf=None, petals=5, fill_=.8):
    """Scattered flowers, each with a centre, over optional leaves."""
    a, d = c.coords(); a = a / scale; d = d / scale
    def cell(i, j, s): return np.modf(np.abs(np.sin(i * 127.1 + j * 311.7 + s * 74.7 + seed) * 43758.5453))[0]
    if leaf is not None:
        A, D = a * 1.3 + .37, d * 1.3 + .61; i, j = np.floor(A), np.floor(D); x, y = A - i - .5, D - j - .5
        th = cell(i, j, 7) * 6.28; u = x * np.cos(th) + y * np.sin(th); v = -x * np.sin(th) + y * np.cos(th)
        c.paint(ss(1, .9, (u / .42) ** 2 + (v / (.16 * (1 - (u / .5) ** 2).clip(0) + .01)) ** 2) * (cell(i, j, 8) < .7) * mask, leaf, amt)
    i, j = np.floor(a), np.floor(d); x = a - i - .5 - (cell(i, j, 1) - .5) * .25; y = d - j - .5 - (cell(i, j, 2) - .5) * .25
    r = np.hypot(x, y); th = np.arctan2(y, x) + cell(i, j, 3) * 6.28; R = (.26 + .1 * cell(i, j, 4)) * (.72 + .28 * np.cos(th * petals))
    on = (cell(i, j, 5) < fill_) * mask; which = np.floor(cell(i, j, 6) * len(cols))
    for n, col in enumerate(cols): c.paint(ss(R + .02, R - .02, r) * on * (which == n), col, amt)
    c.paint(ss(.08, .06, r) * on, shade(cols[0], .55), amt * .8)
    return c


def hem(c, o, to=None, flare=0., stiff=None):
    """Lengthens (or shortens) a skirt to `to` metres above the floor and widens it. stiff re-hangs it from the hips."""
    p = c.p; hy = o.b.J['hips'][1]; y0 = hy - .1 * o.u; v = p.v.copy()
    low = v[:, 1].min(); body = wsum(p.W, ARMS + HANDS) < .3
    if low > y0 - .05: return c
    t = np.clip((y0 - v[:, 1]) / max(y0 - low, .05), 0, 1) * body
    if to is not None: v[:, 1] -= (low - to * o.u) * t
    if flare:
        f = 1 + flare * t ** 1.3; v[:, 0] *= f; v[:, 2] = o.cz + (v[:, 2] - o.cz) * f
    p.v = v
    if stiff is not None:
        W = o.hang(v, hy, stiff); m = ss(hy + .02, hy - .12 * o.u, v[:, 1])[:, None] * body[:, None]; p.W = (p.W * (1 - m) + W * m).astype(np.float32)
        p.aux = np.maximum(p.aux, t * .4)
    if to is not None or flare: p.n = seamnorm(v, p.t)
    else: p.v = v
    return c


def frock(o, name, col=None, to=None, flare=0., stiff=None, pick=None, trim=None, **k):
    """A dress, optionally lengthened. trim colours its small separate pieces."""
    kind = k.pop('kind', 'cloth'); flat = k.pop('flat', .8); contrast = k.pop('contrast', .7); crease = k.pop('crease', .2); pattern = k.pop('pattern', None)
    c = o.wear(name, kind=kind, pick=pick, budget=8000 if o.hero else 3400, px=1100 if o.hero else 560, drop_small=k.pop('drop_small', 0))
    small = None
    if trim is not None:
        cnt = np.bincount(c.piece); big = cnt.max()
        small = o.piece(c, lambda i: cnt[i.id] < big * .2)
    if col is not None:
        if flat: c.flat(flat)
        colour(c, col, contrast=contrast, kind=kind)
    if pattern: pattern(c)
    if small is not None and small.any(): c.dye(trim, small, .5, kind='satin')
    hem(c, o, to, flare, .2 if stiff is None else stiff)
    o.expose('arms', 'shoulders', 'chest', 'legs', 'upper')
    return finish(c, o, crease, **k)


def flats(o, col='#1c1a1a'):
    c = shoes(o, 'toigo_ballet_flats', col, None); o.expose('feet'); return c


def sneakers(o, col='#d8d8d4', socks='#e8e8e8'): return shoes(o, 'shoes05', col, socks, 'cloth')


def womansuit(o, col, shirt_='#e8e8e4', tie=None, legs=None, skirt=False, **k):
    name = 'toigo_female_suit' if skirt else 'toigo_female_suit_2'
    def role(i):
        ext = i.hi - i.lo; L = lum(i.col)
        if i.lo[1] < .7 * o.u: return 'legs'
        if ext[0] > .5 * o.u: return 'coat'
        if not skirt and np.abs([i.lo[0], i.hi[0]]).max() < .04 * o.u and ext[1] > .1 * o.u: return 'tie'
        return 'shirt' if L > .7 else 'button'
    c = o.wear(name, pick=lambda i: role(i) in ('legs', 'coat', 'shirt') or (role(i) == 'tie' and tie is not None), budget=9000 if o.hero else 3600, px=1200 if o.hero else 600)
    M = {r: o.piece(c, lambda i, r=r: role(i) == r) for r in ('coat', 'legs', 'shirt', 'tie')}
    colour(c, col, M['coat'] if legs is not None else np.maximum(M['coat'], M['legs']), .7)
    if legs is not None: colour(c, legs, M['legs'], .7)
    colour(c, shirt_, M['shirt'], .6)
    if tie is not None and M['tie'].any(): colour(c, tie, M['tie'], .6, 'satin')
    c.roles = M
    if skirt: o.expose('legs')
    return finish(c, o, .3, **k)


def robe(o, col, belt=None, to=.45, under='#d8d4cc', kind='knit', weave='terry_cloth', flare=.12, crease=.4, **k):
    """A belted dressing gown. `under` is the colour of what shows at the open neck."""
    u_ = undershirt(o, under) if under is not None else None
    c = o.wear('mindfront_kimono', kind=kind, budget=7000 if o.hero else 3600, px=1100 if o.hero else 600)
    b = o.piece(c, lambda i: i.hi[1] - i.lo[1] < .6 * o.u)
    c.flat(.7); colour(c, col, 1 - b, .8, kind); colour(c, belt if belt is not None else (shade(col, .85) if isinstance(col, str) else col), b, .7, kind)
    if weave: c.weave(weave, 8, .7, .3)
    hem(c, o, to, flare, .3)
    if u_ is not None: o.tuck(u_, c, .006)
    for inner in o.cloth:
        if inner is not c and inner is not u_:
            p = inner.p; p.keep(p.v[p.t].mean(1)[:, 1] < to * o.u + .08 * o.u); o.tuck(inner, c, .01, .1)
    o.expose('legs')
    return finish(c, o, crease, **k)


def apron(o, col='#1c1c20', length=.6, **k):
    """A waiter's apron tied at the waist."""
    c = o.skirt('apron', None, top=.1, length=length, flare=.02, folds=6, amp=.005, off=.02, gap=2.0, stiff=.3)
    # the skirt opens at the front; turn it round
    p = c.p; p.v[:, 0] *= -1; p.v[:, 2] = 2 * o.cz - p.v[:, 2] + .02 * o.u; p.n = seamnorm(p.v, p.t)
    p.W = o.hang(p.v, o.b.J['hips'][1] + .1 * o.u, .3)
    colour(c, col, contrast=.3); c.budget = 900
    o.belt(col, y=.1, h=.03, buckle=None)
    return finish(c, o, .3, **k)


def undershirt(o, col, neck=-.05, bottom=.15, kind='knit', off=.004):
    """A plain layer seen through an opening."""
    c = o.shell('under', o.region(bottom=bottom, neck=neck), None, off=off, loose=4, kind=kind, px=200, hem=False)
    colour(c, col, contrast=.5, kind=kind); c.budget = 900
    return c


def tracksuit(o, col, trim='#e8e8e8', **k):
    """Velour zip jacket and trousers with stripes down the sides."""
    c = o.wear('male_casualsuit02', kind='knit', warp=chain(loosen(.07), loosen(.1, legs=True)), inflate=.006, budget=7000 if o.hero else 4000, px=1100 if o.hero else 600)
    c.flat(.8); colour(c, col, contrast=.7, kind='knit', rough=.72)
    b = o.b; u = o.u; sh = b.J['upperArmL']; th = b.J['thighL']
    low = o.piece(c, lambda i: i.c[1] < b.J['hips'][1]); up = 1 - low
    # two stripes along the outside of each sleeve and leg
    ang = np.arctan2(c.z - sh[2], c.y - sh[1])
    c.paint(ss(.1, .07, np.abs(np.abs(ang) - .17)) * (c.arm > .5) * ss(.0, .04, c.along / u), trim, .95)
    lx = np.abs(c.x) - th[0]; la = np.arctan2(c.z - th[2], lx)
    c.paint(ss(.08, .06, np.abs(np.abs(la) - .14)) * low * ss(.05, -.02, (c.y - c.hy) / u), trim, .95)
    # zip, cuffs and hem
    fr = (c.front > .5) & (c.arm < .5)
    c.paint(ss(.014, .011, c.ax / u) * fr * up, shade(col, .6), .8)
    c.paint(ss(.006, .004, c.ax / u) * fr * up, trim, 1, relief=1.5, rough=.35)
    c.paint(ss(.05, .045, (b.J['handL'][0] - c.ax) / u) * (c.arm > .5), trim, .9)
    top_v = c.p.v[sample(up, c.p.uv) > .5]; y0 = (top_v[:, 1].min() - c.hy) / u
    c.paint(c.band(y0 - .05, y0 + .045) * up * (c.arm < .5), shade(col, .7), .9)
    c.weave('velour_velvet', 8, .5, .3)
    o.collar(shade(col, .8), h=.03, open_=.5, kind='knit', flare=.004)
    return finish(c, o, .5, **k)


def labcoat(o, col='#eceeec', legs='#3c4654', inner='#7aa0b8', tie=None, **k):
    """A doctor's coat: a white suit jacket with tails, worn over scrubs or a shirt."""
    c = suit(o, col, inner, tie, 'open' if tie is None else 'tie', legs=legs, crease=.5, **k)
    u = o.u
    for sg in (1, -1):
        m = np.clip(c.box(sg * .11, .02, .13, .14) - c.box(sg * .11, .02, .124, .134), 0, 1) * c.roles['coat']; c.seam(m, .8)
    c.seam(np.clip(c.box(.1, .33, .09, .1) - c.box(.1, .33, .085, .095), 0, 1) * c.roles['coat'], .8)
    c.paint(c.box(.09, .39, .008, .05) * c.roles['coat'], '#2a4a90', 1); c.paint(c.box(.11, .39, .008, .04) * c.roles['coat'], '#a02020', 1)
    t = o.skirt('tails', col, top=.06, length=.5, flare=.04, folds=8, amp=.008, off=.02, gap=.12, stiff=.35)
    t.seam(np.clip(t.box(.11, -.02, .13, .14) - t.box(.11, -.02, .124, .134), 0, 1), .8); t.seam(np.clip(t.box(-.11, -.02, .13, .14) - t.box(-.11, -.02, .124, .134), 0, 1), .8)
    finish(t, o, .4)
    return c


def stethoscope(o, col='#20242c'):
    b = o.b; u = o.u; nk = b.J['neck']; bvh = o.torso_bvh()
    pts = []
    for sg, L in ((1, .3), (-1, .24)):
        yy = np.linspace(nk[1] - .03 * u, nk[1] - L * u, 7); xx = sg * np.linspace(.075, .1, 7) * u
        z = ndimage.maximum_filter1d(o.frontz(xx, yy, bvh), 3) + .012
        pts.append(np.stack([xx, yy, z], 1))
    a = np.linspace(1.2, 2 * np.pi - 1.2, 9); back = np.stack([np.sin(a) * .085 * u, np.full(9, nk[1] + .0), nk[2] + np.cos(a) * .085 * u], 1)
    P = spline(np.concatenate([pts[0][::-1], back, pts[1]]), 40)
    o.add('scope', tube(P, .006 * u, 6), col, 'gloss', allow=TORSO + ['neck'])
    o.add('bell', blob(P[0] + [0, -.02 * u, .004], (.022 * u, .022 * u, .007), 12, 6, .6), '#c0c4c8', 'metal', 'upperChest')


def patient(o, col='#a8c4d4', **k):
    """A closed hospital gown."""
    c = frock(o, 'wdg_mycenaean_tunic', col, to=.42, flare=.12, stiff=.3, pattern=lambda c: c.dots(shade(col, .6), .035, .14, amt=.8), crease=.6, **k)
    return c


def scrubs(o, col, **k):
    l = trousers(o, col, 'toigo_wool_pants', loose=.08)
    t = o.wear('elvs_crude_t-shirt_male', warp=chain(lengthen(.1), loosen(.1)), budget=3000 if o.hero else 1800, px=700 if o.hero else 360)
    colour(t, col, contrast=.7); o.lift(t, l, .008)
    y = (t.ny - t.y) / t.u; x = t.ax / t.u; fr = (t.front > .5) & (t.arm < .5)
    t.paint(ss(.012, .008, np.abs(x - (.16 - y) * .45)) * fr * (y < .17), shade(col, .8), .9, relief=1.)
    t.seam(np.clip(t.box(.09, .36, .1, .11) - t.box(.09, .36, .094, .104), 0, 1), .8)
    for sg in (1, -1): t.seam(np.clip(t.box(sg * .1, .06, .13, .13) - t.box(sg * .1, .06, .124, .124), 0, 1), .8)
    tag(o, -.1, .4, '#e8e8e8')
    return finish(t, o, .5, **k)


def hivis(o, col='#e8c020', band='#d8dce0'):
    """A reflective safety vest over whatever is worn."""
    b = o.b; hy = b.J['hips'][1]; u = o.u; x0 = b.J['upperArmL'][0]; base_ = o.region(bottom=.0)
    def reg(P, W):
        y = (P[:, 1] - hy) / u; ax = np.abs(P[:, 0]) / u; fr = P[:, 2] > o.cz
        return base_(P, W) & ~(fr & (ax < (y - .28) * .45)) & ~((np.abs(P[:, 0]) > x0 - .04 * u) & (y > .28))
    v = o.shell('hivis', reg, None, off=.022, loose=10, drape=.6, px=500 if o.hero else 280); v.budget = 1600
    colour(v, col, contrast=.5)
    for c in o.cloth[:-1]: o.lift(v, c, .008)
    y = (v.y - hy) / u; x = v.ax / u
    m = np.maximum(np.maximum(v.band(.08, .13), v.band(.2, .25)), ss(.025, .02, np.abs(x - .1)) * (y > .25))
    v.paint(m, band, 1, .3, 1., .35)
    v.seam((x < .004) & (v.front > .5), 1.)
    return finish(v, o, .3)


def bodice(o, col, y0=.1, y1=.4, heart=.02, kind='satin', off=.008):
    """A strapless bodice with a clean sweetheart edge. Heights above the hips."""
    b = o.b; u = o.u; hy = b.J['hips'][1]; bvh = o.torso_bvh(); n, rows = 48, 12
    a = np.linspace(0, 2 * np.pi, n, endpoint=False); d = np.stack([np.sin(a), 0 * a, np.cos(a)], 1)
    fr = np.maximum(np.cos(a), 0); edge = y1 + heart * (np.exp(-((np.abs(np.sin(a)) - .5) / .3) ** 2) * fr - .6 * (1 - fr))
    R = np.zeros((rows, n)); Y = np.zeros((rows, n))
    for r in range(rows):
        t = r / (rows - 1); Y[r] = hy + mix(edge, y0, t) * u; c = np.stack([0 * a, Y[r], np.full(n, o.cz)], 1)
        dist, h, _ = bvh.cast(c + d * .5, -d, .5); R[r] = np.where(h >= 0, .5 - dist, .12)
        R[r] = np.minimum(R[r], (b.J['upperArmL'][0] - .01 * u) / np.maximum(np.abs(d[:, 0]), .3))
    R = ndimage.gaussian_filter(ndimage.maximum_filter(R, (3, 5), mode=('nearest', 'wrap')), (1.2, 2.), mode=('nearest', 'wrap')) + off * u
    G = np.stack([d[None, :, 0] * R, Y, o.cz + d[None, :, 2] * R], -1)
    v, t, uv = grid(G, True); t = outward(v, t, np.array([0, Y.mean(), o.cz]))
    c = o.sheet('bodice', v, t, o.near_w(v, TORSO), None, kind, 600 if o.hero else 360, uv=uv * [.96, .5] + .02)
    colour(c, col, contrast=.5, kind=kind); o.cover(v, t, .03)
    return c


def ballgown(o, col='#f2efe8', sash='#e2d8c6', to=.02, flare=.26, **k):
    """A strapless bodice over a full skirt."""
    b = o.b; u = o.u; hy = b.J['hips'][1]; top_ = (b.J['upperArmL'][1] - hy) / u - .075
    t = bodice(o, col, .1, top_)
    for x in (.05, .1): t.seam((np.abs(t.ax / u - x) < .002), .5)
    blooms(t, [shade(col, .9)], .035, amt=.7, fill_=.6)
    length = (hy + .17 * u) / u - to
    s = o.skirt('skirt', None, top=.17, length=length, flare=flare, folds=13, amp=.035, off=.014, kind='satin', stiff=.8, seg=72, rows=20, px=900 if o.hero else 480, bell=.75)
    colour(s, col, contrast=.5, kind='satin'); s.weave('crepe_satin', 6, .4, .15)
    y = s.y / u; blooms(s, [shade(col, .9)], .05, mask=ss(.3, .15, y), amt=.7, fill_=.7, seed=3)
    # a train behind
    v = s.p.v; tt = np.clip((hy - v[:, 1]) / hy, 0, 1); back = np.clip(-(v[:, 2] - o.cz) / .3, 0, 1)
    v[:, 2] -= .3 * u * tt ** 2 * back; v[:, 1] = np.maximum(v[:, 1], .01)
    o.belt(sash, y=.165, h=.045, buckle=None)
    o.expose('arms', 'shoulders', 'chest', 'upper')
    for c in (t, s): finish(c, o, .2, wear=.1, **k)
    return t, s


def tape(o, col='#e0c040'):
    """A tailor's tape measure around the neck."""
    b = o.b; u = o.u; nk = b.J['neck']; bvh = o.torso_bvh(); pts = []
    for sg, L in ((1, .42), (-1, .36)):
        yy = np.linspace(nk[1] - .03 * u, nk[1] - L * u, 8); xx = sg * np.full(8, .085) * u
        pts.append(np.stack([xx, yy, ndimage.maximum_filter1d(o.frontz(xx, yy, bvh), 3) + .008], 1))
    a = np.linspace(1.3, 2 * np.pi - 1.3, 9); back = np.stack([np.sin(a) * .08 * u, np.full(9, nk[1]), nk[2] + np.cos(a) * .08 * u], 1)
    o.add('tape', tube(spline(np.concatenate([pts[0][::-1], back, pts[1]]), 40), .01 * u, 6, .2, (0, 0, 1)), col, 'cloth', allow=TORSO)


def backpack(o, col='#8a2a2a'):
    b = o.b; u = o.u; y = b.J['chest'][1] + .02 * u; bvh = o.torso_bvh(); z = o.frontz(0, y, bvh, True)[0]
    o.add('pack', blob([0, y, z - .07 * u], (.15 * u, .2 * u, .08 * u), 14, 10, .5), col, 'cloth', 'chest')
    o.add('pocket', blob([0, y - .08 * u, z - .15 * u], (.1 * u, .08 * u, .03 * u), 10, 8, .5), shade(col, .7), 'cloth', 'chest')
    sh = b.J['upperArmL']
    for sg in (1, -1):
        x = sg * .1 * u; yy = np.array([y - .12 * u, y, sh[1] - .05 * u, sh[1]]); zf = o.frontz(np.full(4, x), yy, bvh) + .008
        P = np.concatenate([np.stack([np.full(4, x), yy, zf], 1), [[x, sh[1] + .075 * u, sh[2]], [x, sh[1] + .02 * u, z]]])
        o.add('strap', tube(spline(P, 16), .02 * u, 6, .3, (0, 0, 1)), '#26262a', 'cloth', allow=TORSO)


def fannypack(o, col='#303848'):
    u = o.u; y = o.b.J['hips'][1] + .06 * u; o.belt('#1c1c1e', y=.06, h=.025, buckle=None); z = o.frontz(0, y)[0]
    o.add('pouch', blob([0, y - .01, z + .035 * u], (.12 * u, .06 * u, .045 * u), 12, 8, .6), col, 'cloth', 'hips')


def lanyard(o, col='#b02a2a'):
    b = o.b; u = o.u; nk = b.J['neck']; bvh = o.torso_bvh(); y1 = nk[1] - .3 * u
    for sg in (1, -1):
        t = np.linspace(0, 1, 8); yy = mix(nk[1] - .02 * u, y1, t); xx = sg * mix(.06, .005, t) * u
        o.add('lanyard', tube(np.stack([xx, yy, ndimage.maximum_filter1d(o.frontz(xx, yy, bvh), 3) + .008], 1), .007 * u, 5, .3, (0, 0, 1)), col, 'cloth', allow=TORSO)
    z = o.frontz(0, y1 - .04 * u, bvh)[0]
    o.add('card', blob([0, y1 - .04 * u, z + .01], (.028 * u, .04 * u, .003), 8, 6, .25), '#f0f0f0', 'gloss', 'chest')


# ------------------------------------------------------------------ prints
def canvas(w=512, h=512):
    im = Image.new('RGBA', (w, h), (0, 0, 0, 0)); return im, ImageDraw.Draw(im)
def font(px): return ImageFont.truetype(FONT, px)
def arr(im): return np.asarray(im, np.float32) / 255


def art_sunset():
    """A striped sun setting behind pines."""
    im, d = canvas(); cx, cy, R = 300, 200, 150
    d.ellipse([cx - R, cy - R, cx + R, cy + R], fill=(214, 104, 52, 255))
    for i in range(6):
        y = cy + 10 + i * 24; d.rectangle([0, y, 512, y + 6 + i * 2], fill=(0, 0, 0, 0))
    ink = (44, 50, 62, 255)
    def pine(x, base, h, w):
        for i in range(5):
            t = i / 5; y = base - h * t * .85; ww = w * (1 - t * .8)
            d.polygon([(x - ww, y), (x + ww, y), (x, y - h * .38)], fill=ink)
        d.rectangle([x - w * .1, base - 5, x + w * .1, base + 30], fill=ink)
    pine(150, 440, 400, 95); pine(250, 450, 250, 65); pine(330, 455, 170, 48); pine(80, 460, 200, 55); pine(400, 460, 120, 40)
    d.polygon([(20, 470), (140, 430), (300, 445), (490, 470), (300, 490), (120, 490)], fill=ink)
    return arr(im)


def art_forecast():
    """'Weekend forecast': a little table of drinks and sunshine."""
    im, d = canvas(); ink = (60, 66, 84, 255)
    d.text((256, 70), 'Weekend', font=font(78), fill=ink, anchor='mm'); d.text((256, 150), 'Outlook', font=font(78), fill=ink, anchor='mm')
    x0, y0, s = 76, 210, 90
    for r in range(3):
        for c in range(4):
            x, y = x0 + c * s, y0 + r * s; d.rectangle([x, y, x + s - 6, y + s - 6], outline=ink, width=6)
            mx, my = x + s / 2 - 3, y + s / 2 - 3; k = (r * 4 + c) % 3
            if k == 0:
                d.ellipse([mx - 14, my - 14, mx + 14, my + 14], fill=ink)
                for a in range(8): d.line([mx + 20 * math.cos(a * .785), my + 20 * math.sin(a * .785), mx + 30 * math.cos(a * .785), my + 30 * math.sin(a * .785)], fill=ink, width=5)
            elif k == 1:
                d.polygon([(mx - 24, my - 24), (mx + 24, my - 24), (mx, my + 4)], fill=ink); d.line([mx, my, mx, my + 26], fill=ink, width=6); d.line([mx - 14, my + 26, mx + 14, my + 26], fill=ink, width=6)
            else:
                d.rounded_rectangle([mx - 22, my - 22, mx + 22, my + 22], 8, outline=ink, width=6)
                for q in (-10, 0, 10): d.ellipse([mx + q - 5, my + q - 5, mx + q + 5, my + q + 5], fill=ink)
    return arr(im)
