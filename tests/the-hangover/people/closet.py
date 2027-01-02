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
    c = o.wear('male_casualsuit05', budget=6000, px=1100 if o.hero else 560)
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


def top(o, name, col=None, kind='cloth', flat=.8, contrast=.7, crease=.3, pattern=None, **k):
    c = o.wear(name, kind=kind, budget=5000 if o.hero else 2000, px=800 if o.hero else 400)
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
