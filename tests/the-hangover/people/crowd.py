"""Low-detail figures for background crowds: one shared atlas and one small mesh each, drawn by js/people/crowd.js."""
import numpy as np
from lib import *
from human import *
from mesh import *
from head import Head
from wear import Outfit
from closet import *
import hair as groomer

FRAMES = {'m': ('male', 1.78, macro('male', 35, weight=.1, ideal=.5)), 'f': ('female', 1.67, macro('female', 32, ideal=.5))}
# Fingers, eyes and helpers ride on the bone they hang from.
FOLD = np.arange(NB)
for i in range(22, NB):
    j = i
    while j >= 22: j = PAR[j]
    FOLD[i] = j


def fall(h, length=.2, width=.095):
    """A solid fall of hair down the back, standing in for loose cards."""
    k = h.k; c = h.skull; rows, cols = 8, 12; G = np.zeros((rows, cols, 3))
    for r in range(rows):
        t = r / (rows - 1); y = c[1] + .02 * k - (length + .02) * k * t
        w = mix(h.skullR[0] * 1.02, width * k, ss(0, .5, t)) * (1 - .45 * ss(.6, 1, t)); d = mix(.05, .035, t) * k * (1 - .6 * ss(.7, 1, t))
        zc = c[2] - h.skullR[2] * .55 - .035 * k * ss(.3, 1, t)
        for i in range(cols):
            a = i / cols * 2 * np.pi; G[r, i] = [np.sin(a) * w, y + .02 * k * t * np.cos(a * 3), zc + np.cos(a) * d]
    v, t, uv = grid(G, True); t = outward(v, t, np.array([0, G[rows // 2, 0, 1], G[rows // 2, :, 2].mean()]))
    g, _ = groomer.locks(128, h.seed, .8)
    p = Part('fall', v, t, uv, h.hang(v, 0 * v[:, 0]), None, np.clip(h.haircol * (.55 + .9 * g)[..., None], 0, 1), 'hair', px=64); h.add(p)


def figure(b, name, sex, src, steps, hair=None, skin=None, long=0, seed=1, tris=1500):
    h = Head(b, name, src, False, sex, seed, res=256)
    h.skin(skin, .6 if skin else 1.)
    if hair: h.hair(hair)
    h.nocards()
    if long: fall(h, long)
    o = Outfit(b, name, h.full, False, seed); o.head = h; o.S = 256; o.q = .5
    for f in steps: f(o)
    for c in o.cloth: c.budget = min(c.budget, 900); c.two = False
    body = o.build(); hp = [p for p in h.build() if p.name != 'mouth']
    if getattr(o, 'covered', False):
        for p in body:
            if p.kind == 'skin': p.keep(p.v[p.t].mean(1)[:, 1] > b.J['hips'][1] - .2)
    for p in hp:
        p.E = {}; p.lock = None
        if p.name == 'skin': p.px = 256; p.crop = True
    total = sum(len(p.t) for p in body)
    for p, top in [(p, False) for p in body] + [(p, True) for p in hp]:
        p.lock = None; p.E = {}
        want = {'skin': 320, 'eyes': 40, 'fall': 200}.get(p.name, 120) if top else max(40, int(len(p.t) * min(1, (tris - 380) / total)))
        if p.flat is not None and np.ptp(p.v, 0).max() < .04: p.t = p.t[:0]; continue
        if len(p.t) > want:
            t = simplify(p.v, p.t, want, np.concatenate([p.n * .5, p.uv * 2], 1), [.3, .3, .3, 1, 1], None, .15, ['Permissive', 'Prune'])
            p.take(*sub(t))
        if not top and p.col is not None: p.px = min(p.px, 256 if p.kind != 'skin' else 64)
        W = np.zeros_like(p.W); np.add.at(W.T, FOLD, p.W.T); p.W = W
        # two bones a vertex
        idx = np.argsort(-W, 1)[:, 2:]; np.put_along_axis(p.W, idx, 0, 1)
        p.aux = np.zeros(len(p.v)); p.aux2 = np.zeros(len(p.v))
    return h.used + o.used, [p for p in body + hp if len(p.t)]


def do(fn, *a, **k): return lambda o: fn(o, *a, **k)


def vest_only(o, col):
    """A waistcoat over whatever is already worn."""
    b = o.b; hy = b.J['hips'][1]; u = o.u; x0 = b.J['upperArmL'][0]; base_ = o.region(bottom=.06); inner = o.cloth[-1]
    reg = lambda P, W: base_(P, W) & ~((P[:, 2] > o.cz) & (np.abs(P[:, 0]) < ((P[:, 1] - hy) / u - .28) * .42 * u)) & ~((np.abs(P[:, 0]) > x0 - .05 * u) & ((P[:, 1] - hy) / u > .28))
    v = o.shell('vest', reg, None, off=.02, loose=10, drape=.5, px=300, hide=False); colour(v, col, contrast=.6); o.lift(v, inner, .008); o.tuck(inner, v, .005)


BLACK, BROWN, WHITE = do(shoes, 'shoes04'), do(shoes, 'brown'), do(sneakers, '#dcdcd8')
FL = do(flats, '#1e1a1a')


def slacks(o):
    """Dark trousers that fully hide the legs."""
    trousers(o, '#1c1c20', 'toigo_wool_pants'); o.covered = True
# name: frame, source head, hair, long hair, steps
FIGS = {
    'm_tee': ('m', 'Male_Adult_08', None, 0, [do(pair, 1, None, 'male_casualsuit04'), WHITE]),
    'm_long': ('m', 'Male_Adult_12', None, 0, [do(pair, 1, 2, 'male_casualsuit02'), do(sneakers, '#4a4a50')]),
    'm_jack': ('m', 'Male_Adult_16', None, 0, [do(jacket, 1, '#c8c4bc', None), BROWN]),
    'm_tour': ('m', 'Male_Adult_13', None, 0, [do(shorts, 2), do(shirt, 1, short=True, loose=.06, pattern=lambda c: blooms(c, ['#f4f0e4', '#e8c860'], .1, leaf='#3a6a4a')), WHITE]),
    'm_polo': ('m', 'Business_Male_05', None, 0, [do(shorts, 2), do(polo, 1, tucked=False), lambda o: o.lift(o.cloth[-1], o.cloth[0], .008), WHITE]),
    'm_shirt': ('m', 'Male_Adult_03', None, 0, [do(casual, 1, 2, short=True), BROWN]),
    'm_suit': ('m', 'Business_Male_06', None, 0, [do(cheap_suit, 1, '#e8e8e4', 2), BLACK]),
    'm_suit2': ('m', 'Male_Adult_01', None, 0, [do(suit, 1, 2, None, 'open'), BLACK]),
    'm_suit3': ('m', 'Business_Male_07', None, 0, [do(cheap_suit, 1, '#e8e8e4', 2), BLACK]),
    'm_deal': ('m', 'Sports_Male_04', None, 0, [do(trousers, '#1a1a1e'), do(vest, '#1e1e24', '#eeeeea', bow='#7a1a20'), BLACK]),
    'f_tee': ('f', 'Female_Adult_05', None, 0, [do(pair, 1, None, 'female_casualsuit01'), WHITE]),
    'f_knit': ('f', 'Female_Adult_08', None, .22, [do(trousers, 2, 'toigo_wool_pants'), do(top, 'toigo_fisherman_sweater', 1, kind='knit', long=.05), FL]),
    'f_tour': ('f', 'Female_Adult_01', None, .16, [do(frock, 'mindfront_f_dress_02', 1, pattern=lambda c: c.dots('#f0f0f0', .07, .22)), do(flats, '#c8a070')]),
    'f_shorts': ('f', 'Business_Female_01', None, 0, [do(pair, 1, None, 'female_casualsuit02'), WHITE]),
    'f_blouse': ('f', 'Female_Adult_14', '#a8a49c', 0, [do(pair, 1, 2, 'female_elegantsuit01', kind='cloth'), FL]),
    'f_dress': ('f', 'Female_Adult_15', None, .2, [do(frock, 'punkduck_black_cocktail_dress', 1, kind='satin'), FL]),
    'f_dress2': ('f', 'Female_Adult_03', None, .16, [do(frock, 'toigo_shift_dress', 1, to=.35, kind='satin'), FL]),
    'f_dress3': ('f', 'Female_Adult_13', None, 0, [do(frock, 'mindfront_f_dress_11', 1, to=.3, flare=.3, kind='satin'), FL]),
    'f_suit': ('f', 'Female_Adult_09', None, 0, [do(womansuit, 1, '#ece6dc', skirt=True), FL]),
    # hotel staff
    'm_wait': ('m', 'Male_Adult_04', None, 0, [do(trousers, '#1a1a1e'), do(shirt, '#ecece8', tucked=True), lambda o: o.bowtie('#141416'), do(apron, '#141416'), BLACK]),
    'm_valet': ('m', 'Male_Adult_11', None, 0, [do(trousers, '#1e1e22'), do(vest, 1, '#ecece8', bow='#141416'), BLACK]),
    'm_valet2': ('m', 'Business_Male_02', None, 0, [do(trousers, '#1e1e22'), do(shirt, '#ecece8', tucked=True, tie='#1a1a1e'), do(vest_only, 1), BLACK]),
    'f_wait': ('f', 'Female_Adult_04', None, 0, [slacks, do(shirt, '#ecece8', tucked=True), lambda o: o.bowtie('#141416'), do(apron, '#141416', .55), FL]),
    'f_valet': ('f', 'Female_Adult_11', None, 0, [slacks, do(vest, 1, '#ecece8', bow='#141416'), FL]),
}


def build():
    bodies = {k: Body(sp, ht) for k, (_, ht, sp) in FRAMES.items()}
    allp, figs, used = [], [], []
    for i, (name, (fr, src, hair, long, steps)) in enumerate(FIGS.items()):
        u, parts = figure(bodies[fr], name, FRAMES[fr][0], src, steps, hair, None, long, i + 1)
        figs.append((name, fr, parts)); allp += parts; used += u
        print(name, sum(len(p.t) for p in parts), flush=True)
    C, _ = atlas(allp, 1536, 3)
    size = save(C[..., :3], 'crowd.webp', 78)
    pk = Pack(frames={k: dict(J=r4([b.J[n] for n in BONES]), h=b.h) for k, b in bodies.items()}, figs={})
    for name, fr, parts in figs:
        m = emit(pk, name, parts, (), .4); pk.meta['figs'][name] = dict(f=fr, **m)
    return used, size + pk.save('crowd.bin')
