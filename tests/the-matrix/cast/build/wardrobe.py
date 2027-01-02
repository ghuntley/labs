"""Every garment and accessory in the cast's wardrobe."""
import numpy as np
from outfits import *

ITEMS = {}


def item(name, body='m_avg', **opt):
    def deco(fn): ITEMS[name] = ('wear', body, fn, opt); return fn
    return deco


def head_item(name, **opt):
    def deco(fn): ITEMS[name] = ('head', None, fn, opt); return fn
    return deco


def mhi(name, src, body='m_avg', opt=None, **kw):
    ITEMS[name] = ('wear', body, lambda F, n: mh_item(F, n, src, **kw), opt or {})


def shi(name, src, body='m_avg', **kw):
    ITEMS[name] = ('wear', body, lambda F, n: shoe(F, n, src, **kw), {'hide': 'feet'})


no_skirt = lambda F, P: P[:, 1] > F.y(1.0)
light = lambda c: ss(0.35, 0.5, lum(c))

# ------------------------------------------------------------------ suits
def suit_class(c, only=None):
    """0 jacket, 1 trousers, 2 shirt, 3 tie, 4 buttons"""
    if c['rank'] == 0: k = 0
    elif c['rank'] == 1: k = 1
    elif c['ext'].max() < 0.04: k = 4 if abs(c['c'][0]) < 0.2 else -1
    elif c['lum'] > 0.85: k = 2
    else: k = 3
    return k if only is None or k in only else -1


def suit_fix(g, F):
    layer_fix(g, 2, 0, 0.008); layer_fix(g, 1, 0, 0.008); layer_fix(g, 3, 0, 0.004)
    return g


mhi('suit', 'mindfront_m_suit_01', slots=classify(suit_class), tris=9000, n=1024, contrast=0.6, edit=suit_fix, sub=False)
mhi('trousers', 'mindfront_m_suit_01', keep=pick(1), tris=3500, contrast=0.6)
mhi('shirtfront', 'mindfront_m_suit_01', slots=classify(lambda c: {2: 0, 3: 1}.get(suit_class(c), -1)), tris=1500, contrast=0.6)

# ------------------------------------------------------------------ Neo
item('neo_coat', 'm_lean', hide=no_skirt)(lambda F, n: tailored(F, n, waist=1.10, hem_y=0.14, ease=0.006, flare=0.09, gap=0.30, opening=0.12, seed=3, famp=0.012, nfolds=9, sim=(10, 18)))


def shirt_paint(F, buttons=True):
    def p(B):
        placket(B, F)
        C = B.C; ribbing(B, B.main & (C['arm'] > 0.5) & (C['ta'] > 1.8), C['aa'] * 0.04, 0.05)
        B.seam(np.where(B.main & (C['arm'] > 0.5), (C['ta'] - 1.8) * 0.27, 1), 0.0015, 0.0012, 0.006)
    return p


def dress_shirt(F, n, hem=0.98, ease=0.008, seed=2, v=0.0, sleeve=1.97, col=True):
    g = top(F, hem, sleeve, ease, 0.7, 0.3, 0.6, seed, 5000, front=0.01, v=v)
    parts = [g]
    if col: parts.append(collar(F, g, 0.03, 0.008, 0.0, 0.042, 0.12 if not v else 0.5, point=0.6, spread=0.5))
    ys = np.arange(F.nk['c'][1] - 0.08 - v, F.y(hem) + 0.04, -0.09)
    parts.append(buttons(g, [(0, y) for y in ys], 0.005, 1))
    return finish(F, n, parts, shirt_paint(F), seed, 1.0, 512, 0.003, 'top')


item('shirt', 'm_avg')(lambda F, n: dress_shirt(F, n))
shi('boots', 'mindfront_shoes_biker_boots_male', tris=3600, slots={-2: 1}, contrast=0.6)
shi('oxfords', 'mindfront_shoes_oxford_male', tris=2600, slots={2: 1, 3: 1}, contrast=0.6)

# ------------------------------------------------------------------ Morpheus
def morph_trims(up, F):
    S = surf(up); out = []
    # asymmetric storm flap
    y0, y1 = F.nk['c'][1] - 0.04, F.y(1.08)
    out.append(patch(S, lambda U, V: (lerp(-0.01, 0.07 * (1 - 0.3 * V), U) - 0.02 * V, lerp(y0, y1, V)), 5, 16, 0.006, 0.005, src=up))
    return out


item('morph_coat', 'm_bulk', hide=no_skirt)(lambda F, n: coat(F, n, hem_y=0.12, waist=1.06, ease=0.022, flare=0.09, gap=0.14, sim=(10, 18), gap_top=0.01, shoulder=0.014,
    col=dict(height=0.065, flare=0.012, gap=0.18, taper=0.2), cuff=0.07, seed=5, folds=0.8, famp=0.012, n=1024, trims=[lambda u, F: morph_trims(u, F)[0]], neck=dict(front=0.0)))

# ------------------------------------------------------------------ Trinity
def catsuit_paint(F):
    def p(B):
        C = B.C; x, y, z = B.P.T; zc = F.J['spine'][2]
        front = B.main & (z > zc) & (C['arm'] < 0.3)
        zipper(B, F, front & (y > F.y(0.98)), x, y)
        # corset panel seams
        tor = B.main & (C['arm'] < 0.3) & (y > F.y(0.95))
        B.seam(np.where(tor, C['ax'] - (0.06 + np.abs(y - F.y(1.12)) * 0.25), 1), 0.0015, 0.0015, 0.006, along=y)
        B.seam(np.where(tor & front, y - (F.y(1.22) - 0.03 * np.exp(-((C['ax'] - 0.08) / 0.05) ** 2)), 1), 0.0015, 0.0012, 0.0)
        B.seam(np.where(B.main & (C['leg'] > 0.5), (C['tl'] - 0.95) * 0.42 + 0.02 * np.cos(C['al']), 1), 0.0015, 0.0012, 0.006)
    return p


@item('catsuit', 'f_lean')
def catsuit(F, n):
    g = suit_shell(F, 1.97, 1.6, 0.005, 0.25, 4, 9000, front=0.0)
    c = collar(F, g, 0.045, 0.006, 0.004, 0, 0.0, thick=0.003)
    b = belt(F, 1.03, 0.045, 0.012, g, True, 1, 2)
    return finish(F, n, [g, c, b], catsuit_paint(F), 4, 0.7, 1024, 0.003, 'suit', fscale=1.0)


shi('f_boots', 'punkduck_female_knee_boots', 'f_lean', keep=pick(0, 1), tris=3000, sub=True, contrast=0.5)


# ================================================================== shared menswear
def add(name, body, fn, **opt): ITEMS[name] = ('wear', body, fn, opt)
def hadd(name, fn, **opt): opt.setdefault('nomap', True); ITEMS[name] = ('head', None, fn, opt)
ACC_ = dict(hide=False, keep=True, nomap=True)
def acc(name, body, fn): ITEMS[name] = ('wear', body, lambda F, n: (fn(F), None), dict(ACC_))


def nomap_edit(*fs):
    def e(g, F):
        for f in fs: g = f(g, F) or g
        return g
    return e


small = lambda c: c['ext'].max() < 0.05
main_only = keep_if(lambda c: -1 if small(c) else 0)

# tops
mhi('longtee', 'male_casualsuit02', keep=pick(0), tris=4000, contrast=0.25)
mhi('tee', 'male_casualsuit06', keep=pick(0), tris=3500, contrast=0.3)
mhi('sweater', 'mindfront_knitted_sweater_01', tris=4500, contrast=0.5)
mhi('sweater2', 'mindfront_knitted_sweater_02', tris=4500, contrast=0.5)
mhi('sweater3', 'toigo_fisherman_sweater', opt=dict(hideopt=dict(erode=1, reach=0.08)), tris=4000, contrast=0.5, gap=0.012, ease=0.004)
mhi('tank', 'elvs_male_tankshirt1', tris=3000, contrast=0.4, edit=lambda g, F: extend_down(g, F, 0.95))
mhi('muscle', 'elvs_male_muscle_shirt1', tris=3000, contrast=0.4, edit=lambda g, F: extend_down(g, F, 0.95))
mhi('polo', 'namuhekam_male_polo_shirt', tris=3500, contrast=0.5)
mhi('hoodie', 'elvs_hooded_sweat_jacket1', tris=4500, contrast=0.3, keep=pick(0))
mhi('flannel', 'male_casualsuit03', keep=pick(0), tris=4000, contrast=0.25)
mhi('casualjacket', 'male_casualsuit05', slots={0: 0, 1: -1, 2: 1, 3: 2}, tris=5000, contrast=0.4)
mhi('overalls', 'male_worksuit01', slots=classify(lambda c: 1 if c['lum'] > 0.8 else 0), tris=6000, contrast=0.5)
mhi('coverall', 'elvs_male_coveralls_1', keep=pick(0), tris=7000, contrast=0.5)
mhi('flightsuit', 'elvs_racing_fire_suit_male1', slots={1: 1}, tris=7000, contrast=0.4)

# legs
mhi('jeans', 'male_casualsuit04', keep=pick(0), tris=3000, contrast=0.6)
mhi('cargo', 'mindfront_male_trousers_2', tris=3500, contrast=0.6)
mhi('chinos', 'mindfront_male_trousers_1', tris=3200, contrast=0.6)
mhi('woolpants', 'toigo_wool_pants', tris=3000, contrast=0.5)
mhi('workpants', 'elvs_emt_uniform_pants_male', keep=main_only, tris=3500, contrast=0.5)

# shoes
shi('shoes', 'shoes01', tris=1800, n=256, slots={2: 1, 3: 1}, contrast=0.6)
shi('sneakers', 'shoes05', tris=1800, n=256, slots={2: 1, 3: 1}, contrast=0.6)
shi('ankleboots', 'toigo_ankle_boots_male', tris=2000, n=256, contrast=0.6)
shi('slippers', 'toigo_mj_cloth_shoes', keep=pick(0, 1), tris=1200, n=256, contrast=0.4, sub=True)


def extend_down(g, F, y):
    """Stretch the lower part of a short top down to reference height y."""
    C = coords(g, F); lo = g.V[:, 1].min(); tgt = F.y(y); mid = lo + 0.2 * F.s
    if tgt < lo:
        k = (C['arm'] < 0.5) & (g.V[:, 1] < mid)
        g.V[k, 1] = mid - (mid - g.V[k, 1]) * (mid - tgt) / (mid - lo)
        g.V = F.mS.push_out(g.V, 0.008)
    return g


def toigo_class(c, only=None):
    """0 jacket, 1 trousers, 2 shirt, 3 tie, 4 buttons"""
    if c['ext'][0] > 0.8: k = 0
    elif c['ext'][1] > 0.4: k = 1
    elif c['ext'].max() < 0.04: k = 4 if abs(c['c'][0]) < 0.2 else -1
    elif c['lum'] > 0.7 and (c['col'].max() - c['col'].min()) < 0.2 and c['ext'][0] > 0.07: k = 2
    elif c['lum'] > 0.7 and abs(c['c'][0]) > 0.3: k = 2
    elif abs(c['c'][0]) < 0.05 and c['ext'][0] < 0.1: k = 3
    else: k = 0
    return k if only is None or k in only else -1


mhi('suit2', 'toigo_male_suit_3', slots=classify(toigo_class), tris=8000, contrast=0.5, edit=suit_fix, sub=False)
mhi('suit3', 'toigo_male_double-breasted_suit', slots=classify(toigo_class), tris=7000, contrast=0.5, edit=suit_fix, sub=False)


# ------------------------------------------------------------------ dress shirts and ties
def tucked_shirt(F, n, sleeve=1.97, seed=4, uniform=False, v=0.0):
    g = top(F, 0.97, sleeve, ease_fn(0.007, 0.009 if sleeve > 1 else 0.014), 0.6, 0.3, 0.5, seed, 4500, front=0.005, v=v)
    tuck(g, F, 1.03, 0.004)
    parts = [g, collar(F, g, 0.03, 0.008, 0.0, 0.042, 0.12 if not v else 0.5, point=0.6, spread=0.5)]
    ys = np.arange(F.nk['c'][1] - 0.08 - v, F.y(1.06), -0.09)
    parts.append(buttons(g, [(0, y) for y in ys], 0.005, 1))
    pt = [shirt_paint(F) if sleeve > 1 else (lambda B: placket(B, F)), p_yoke(F, 1.41)]
    if uniform:
        pt.append(p_pockets(F, [(0.09, 1.29, 0.11, 0.13), (-0.09, 1.29, 0.11, 0.13)], 0.035))
        for sg in (1, -1):  # epaulettes
            a = F.J['upperArmL'] * [sg, 1, 1]
            parts.append(strap(surf(g), [[sg * 0.10, a[1] + 0.07, a[2]], [sg * 0.14, a[1] + 0.065, a[2]], [sg * 0.18, a[1] + 0.055, a[2]]], 0.04, 0.005, 0.004, 8, 0, src=g))
        parts.append(box_on(g, 0.09, F.y(1.37), [0.04, 0.05, 0.006], 2, r=0.003))      # badge
        parts.append(box_on(g, -0.09, F.y(1.365), [0.06, 0.014, 0.004], 2, r=0.002))   # name bar
        pt.append(p_mask(lambda B: ((B.C['arm'] > 0.6) & (np.hypot((B.C['ta'] - 0.35) * 0.27, (B.C['aa'] - 1.57) * 0.05) < 0.035)) * 1.0))
    return finish(F, n, parts, paints(*pt), seed, 0.9, 512, 0.003, 'top')


add('dressshirt', 'm_avg', lambda F, n: tucked_shirt(F, n))
add('unishirt', 'm_avg', lambda F, n: tucked_shirt(F, n, 1.97, 5, True))
add('unishirt_s', 'm_avg', lambda F, n: tucked_shirt(F, n, 0.62, 6, True))


def necktie(F, n):
    g = top(F, 0.97, 0.0, 0.012, 0.6, 0.3, 0, 4, 2000, front=0.005)
    t, cl = tie(F, g, 0.44, 0.04)
    return t, None, cl


add('tie', 'm_avg', necktie, hide=False, keep=True, nomap=True)


def belted(F, y=1.03, h=0.038, ease=0.022, pouches=()):
    b = belt(F, y, h, ease, None, True, 0, 1)
    return merge([b] + [ring_box(F, b, th, sz, sl) for th, sz, sl in pouches])


acc('belt', 'm_avg', lambda F: belted(F))
acc('dutybelt', 'm_avg', lambda F: belted(F, 1.02, 0.055, 0.028, [(-1.45, [0.06, 0.17, 0.045], 0), (1.3, [0.05, 0.14, 0.04], 0), (0.7, [0.07, 0.06, 0.03], 0), (-0.7, [0.06, 0.07, 0.03], 0),
                                                               (2.3, [0.08, 0.07, 0.035], 0), (-2.3, [0.08, 0.07, 0.035], 0), (1.75, [0.03, 0.3, 0.03], 2)]))
acc('webbing', 'm_avg', lambda F: belted(F, 1.02, 0.05, 0.03, [(a, [0.07, 0.12, 0.04], 0) for a in (0.6, 1.1, -0.6, -1.1, 2.2, -2.2)]))


# ------------------------------------------------------------------ Neo
import office
add('neo_shirt', 'm_lean', office.office, hide=office.covered, bare=office.under_shoulders, tuck=0.025)
add('neo_tie', 'm_lean', office.office_tie, hide=False, keep=True, nomap=True)
add('neo_jacket', 'm_lean', lambda F, n: jacket(F, n, 0.84, 1.97, 0.014, col=dict(height=0.04, off=0.012, flare=0.006, gap=0.0, hug=0.8, front_drop=0.008), neck=dict(front=0.0, rise=0.005),
                                                seed=7, n=1024, shoulder=0.006, folds=0.5, paint=paints(p_pockets(F, [(0.11, 0.98, 0.12, 0.02), (-0.11, 0.98, 0.12, 0.02)], 0), p_yoke(F, 1.39))))
add('neo_top', 'm_lean', lambda F, n: basic_top(F, n, 0.97, 1.97, 0.006, 0.4, 0.2, 0.4, 8, front=0.0, extra=[lambda g, F: collar(F, g, 0.03, 0.006, 0.002, 0, 0.0, thick=0.003)], paint=p_zip(F, 1.38)))
add('briefs', 'm_lean', lambda F, n: finish(F, n, [legs(F, 0.97, 0.30, 0.004, 0, 0, 0.3, 0, 9, 2000)], None, 9, 0.2, 256, 0.002, 'none'))


def body_jacks(F):
    out = []
    def put(p, d, r=0.013):
        P, N = over_body(F, [p], 0.0, d); out.append(attach(jack(P[0], N[0], r * F.s), F=F))
    for y in (1.42, 1.33, 1.24, 1.15, 1.06): put([0, F.y(y)], (0, 0, 1.0), 0.012)
    for s, sg in (('L', 1), ('R', -1)):
        for a, b, t, r in (('upperArm', 'foreArm', 0.45, 0.014), ('foreArm', 'hand', 0.4, 0.011)):
            c = lerp(F.J[a + s], F.J[b + s], t); d = norm([sg * 0.7, 0.7, 0])
            ti, bw, _ = F.mS.closest((c + d * 0.08)[None]); put(F.mS.point(ti, bw)[0], -d, r)
    return merge(out)


acc('jacks', 'm_lean', body_jacks)
hadd('headjack', lambda n: head_finish(n, [jack(*[a[0] for a in on_head([[0, 0.25, -0.08]])], 0.016)]))


def electrodes(F):
    out = []
    for x, y in ((0.09, 1.36), (-0.09, 1.36), (0.08, 1.18), (-0.08, 1.18)):
        P, N = over_body(F, [[x * F.s, F.y(y)]], 0.0); out.append(attach(jack(P[0], N[0], 0.018, 0, 1), F=F))
    return merge(out)


acc('electrodes', 'm_bulk', electrodes)


def head_pads(n):
    P, N = on_head([[0.075, 0.325, 0.07], [-0.075, 0.325, 0.07]])
    parts = []
    for p, nn, sg in zip(P, N, (1, -1)):
        parts.append(jack(p, nn, 0.014))
        parts.append(tube(spline([p + nn * 0.005, p + nn * 0.02 + [0, -0.05, -0.02], p + [sg * 0.03, -0.16, -0.04], p + [sg * 0.05, -0.26, -0.03]], 12), 0.0025, 5, slot=1))
    return head_finish(n, parts)


hadd('headpads', head_pads)

# ------------------------------------------------------------------ dojo
add('gi', 'm_lean', lambda F, n: gi(F, n))
add('gi_bulk', 'm_bulk', lambda F, n: gi(F, n, 0.80, 1.5, 4))
add('gipants', 'm_lean', lambda F, n: pants(F, n, 1.02, 1.93, 0.022, 1.0, 0.02, 0.7, 1.0, 5, 3500, flare=0.012))

# ------------------------------------------------------------------ ship clothes
def worn_top(F, n, seed=1, hem=0.90, sleeve=1.9, ease=0.018, spots=(), front=0.03, width=0.01, v=0.0, loose=0.7):
    rag = ragged(F, 0.025, 18, seed)
    base = top_field(F, hem, sleeve, front=front, width=width, v=v)
    hs = holes(F, spots) if spots else (lambda C: 1.0)
    f = lambda C: np.minimum(base(C) + rag(C) * (C['y'] < F.y(1.3)), hs(C))
    g = shell(F, f, ease_fn(ease, ease * 0.9, extra=lambda C: 0.008 * ss(1.0, 1.9, C['ta']) * ss(0.3, 0.7, C['arm'])), relax=14, drape=1.0, loose=loose, fall=0.08)
    g.W = smooth(g.W, g.A, 4); add_folds(g, F, 1.0, seed, 0.5); g = g.decimate(4500)
    return finish(F, n, [g], paints(p_grime(0.3, seed), p_cuffs(F, sleeve - 0.2) if sleeve > 1.2 else None), seed, 1.2, 512, 0.005, 'top')


add('rags', 'm_lean', lambda F, n: worn_top(F, n, 11, 0.88, 1.95, 0.02, [((-0.08, 1.0, 0.14), 0.018)], 0.04, 0.015))
add('rags_bulk', 'm_bulk', lambda F, n: worn_top(F, n, 12, 0.88, 1.9, 0.014, [], 0.03, 0.01, 0.0, 0.5))
add('rags_vest', 'm_avg', lambda F, n: worn_top(F, n, 13, 0.90, -0.01, 0.016, [((0.07, 1.2, 0.15), 0.02), ((-0.1, 1.05, 0.12), 0.025)], 0.06, 0.01))
add('rags_short', 'm_avg', lambda F, n: worn_top(F, n, 14, 0.90, 0.55, 0.018, [((0.05, 1.15, 0.16), 0.03), ((-0.1, 1.3, 0.13), 0.02), ((0.1, 1.0, 0.12), 0.02)], 0.05, 0.02))
add('shippants', 'm_avg', lambda F, n: pants(F, n, 1.02, 1.85, 0.02, 0.8, 0.08, 0.6, 1.1, 15, 3500, p_grime(0.3, 3), cargo=True))
add('wraps', 'm_avg', lambda F, n: finish(F, n, [merge([limb_band(F, s, 'arm', t, 0.05, 0.006 + 0.002 * (i % 2), 0.004, 16) for s in 'LR' for i, t in enumerate((1.45, 1.6, 1.75, 1.9))])], p_grime(0.3), 1, 0, 256, 0, 'none'), hide=False, keep=True)


def long_vest(F, n, bot=0.45, open_=0.06, ease=0.03, seed=16, sleeve=-0.01, col=None, sim=True):
    g = top(F, 1.06, sleeve, ease, 1.0, 0.7, 0.5, seed, 3000, field=opening(F, open_), fall=0.08, front=0.0)
    parts = [g] + ([collar(F, g, **col)] if col else [])
    gt = float(np.arcsin(min(0.9, open_ / 0.14)))
    sk, cl = hang_skirt(F, 1.06, bot, g, sim, ease, 0.06, gap=gt + 0.25, gap_top=gt, seed=seed, famp=0.012)
    return skirted(F, n, parts, sk, cl, p_grime(0.25, seed), seed, 0.8)


add('longvest', 'm_avg', lambda F, n: long_vest(F, n, 0.40, 0.07, 0.035, 16, col=dict(height=0.05, off=0.03, flare=0.02, gap=0.8, hug=0.3)), hide=False)


def shawl(F, n, seed=17):
    """Heavy sleeveless wrap worn open over the sweater."""
    s = F.s
    g = top(F, 0.80, -0.005, 0.04, 1.0, 0.9, 0.8, seed, 3500, field=lambda C: np.where(C['z'] > zc(F), C['ax'] - (0.05 + 0.06 * ss(F.y(1.45), F.y(0.85), C['y'])) * s, 1.0),
            fall=0.05, front=0.0, width=0.01)
    S = surf(g); nk = F.nk['c'][1]; parts = [g]
    for sg in (1, -1):
        def ol(U, V, sg=sg):
            y = lerp(nk - 0.01, F.y(0.84), V); x = (0.05 + 0.06 * ss(F.y(1.45), F.y(0.85), y)) * s
            return sg * (x + 0.004 + U * (0.07 - 0.04 * V) * s), y
        parts.append(patch(S, ol, 5, 20, 0.01, 0.008, src=g, lift=lambda U, V: 0.008 * np.sin(np.pi * U) * (1 - 0.6 * V)))
    parts.append(collar(F, g, 0.03, 0.03, 0.012, 0.05, 0.75, thick=0.008, hug=0.4, spread=0.7))
    return finish(F, n, parts, p_grime(0.3, seed), seed, 1.0, 512, 0.008, 'none')


add('shawl', 'm_bulk', shawl, hide=False)

# ------------------------------------------------------------------ crew in the Matrix
add('cypher_coat', 'm_avg', lambda F, n: coat(F, n, hem_y=0.42, waist=1.06, ease=0.022, flare=0.07, gap=0.4, open_front=0.045, v=0.14, vw=0.08, lapel=0.075, lapel_len=0.3, peak=0.5,
                                              col=dict(height=0.04, flare=0.012, gap=0.7, fold=0.04), seed=21, folds=0.8, famp=0.01, tris=5000, rows=14, cols=56, sim=(7, 16)), hide=no_skirt)
add('turtleneck', 'm_avg', lambda F, n: basic_top(F, n, 0.98, -0.02, 0.007, 0.5, 0.3, 0.4, 22, front=0.0, extra=[lambda g, F: collar(F, g, 0.045, 0.007, 0.002, 0.0, 0.0, thick=0.005)]))
add('dinnerjacket', 'm_avg', lambda F, n: jacket(F, n, 0.84, 1.97, 0.02, v=0.2, vw=0.075, col=dict(height=0.035, flare=0.01, gap=0.7, fold=0.035),
                                                 lapel=0.07, lapel_len=0.3, peak=0.4, btn=2, seed=23, folds=0.7, paint=p_pockets(F, [(0.11, 0.98, 0.13, 0.04), (-0.11, 0.98, 0.13, 0.04), (0.1, 1.33, 0.09, 0.015)], 0)))
add('apoc_coat', 'm_lean', lambda F, n: coat(F, n, hem_y=0.30, waist=1.06, ease=0.02, flare=0.07, gap=0.25, gap_top=0.02, col=dict(height=0.06, flare=0.012, gap=0.15, taper=0.3),
                                             seed=24, famp=0.012, tris=5000, rows=16, cols=56, btn=4, cuff=0.05, neck=dict(front=0.0)), hide=no_skirt)
add('mouse_coat', 'm_slight', lambda F, n: coat(F, n, hem_y=0.55, waist=1.08, ease=0.024, flare=0.06, gap=0.45, open_front=0.05, v=0.1, vw=0.08,
                                                col=dict(height=0.06, flare=0.02, gap=0.6, fold=0.05, spread=0.7), seed=25, famp=0.012, tris=4500, rows=12, cols=48, sim=(6, 14),
                                                paint=p_pockets(F, [(0.11, 1.30, 0.1, 0.1), (-0.11, 1.30, 0.1, 0.1)])), hide=no_skirt)

# ------------------------------------------------------------------ Trinity and the women
def f_pants_tight(F, n): return pants(F, n, 1.03, 1.95, 0.006, 0.2, 0.2, 0.2, 0.3, 31, 3500)


mhi('f_jeans', 'punkduck_female_tight_jeans', 'f_avg', keep=main_only, tris=3200, contrast=0.5)
mhi('f_trousers', 'toigo_female_suit_2', 'f_avg', keep=pick(1), tris=3000, contrast=0.3)
add('f_tights', 'f_lean', f_pants_tight)
add('f_cargo', 'f_lean', lambda F, n: pants(F, n, 1.02, 1.9, 0.016, 0.8, 0.08, 0.5, 1.0, 32, 3500, p_grime(0.3, 4), cargo=True))
mhi('f_tee', 'female_casualsuit01', 'f_avg', keep=pick(0), tris=3500, contrast=0.25)
mhi('f_blouse', 'female_elegantsuit01', 'f_avg', keep=pick(0), tris=4000, contrast=0.2)
mhi('f_sweater', 'janexx_old_female_sweater', 'f_avg', tris=4000, contrast=0.5)
mhi('f_cami', 'punkduck_spaghetti_strap_tank_top', 'f_lean', keep=pick(0), tris=3000, contrast=0.4)
mhi('f_corset', 'toigo_bodice-style_top', 'f_lean', tris=3000, contrast=0.4)
mhi('f_croptop', 'punkduck_high_neck_crop_top', 'f_lean', tris=3000, contrast=0.4)
mhi('f_shell', 'punkduck_sleeveless_shirt', 'f_avg', keep=pick(0), tris=3000, contrast=0.4)
mhi('f_suit', 'toigo_female_suit_2', 'f_avg', slots=classify(lambda c: 2 if toigo_class(c) == 3 else toigo_class(c)), tris=8000, contrast=0.4, edit=suit_fix, sub=False)
mhi('f_suit2', 'toigo_female_suit', 'f_avg', slots=classify(lambda c: {0: 0, 2: 1, 3: 2}.get(c['rank'], 3 if c['rank'] in (4, 5) else -1)), tris=7000, contrast=0.4, edit=suit_fix, sub=False)
shi('f_shoes', 'mindfront_shoes_oxford_female', 'f_avg', tris=1800, n=256, slots={2: 1, 3: 1}, contrast=0.5)
shi('f_ankle', 'toigo_ankle_boots_female', 'f_avg', tris=1800, n=256, contrast=0.5)
shi('f_combat', 'mindfront_shoes_biker_boots_female', 'f_lean', tris=2800, n=256, slots={-2: 1}, contrast=0.5)
shi('f_flats', 'toigo_mj_cloth_shoes', 'f_avg', keep=pick(0, 1), tris=1200, n=256, contrast=0.4, sub=True)


def square_neck(F, y=1.36, w=0.09, back=1.40):
    """Field cutting a square neckline."""
    def f(C):
        yy = np.where(C['z'] > zc(F), F.y(y), F.y(back))
        return np.where(C['arm'] > 0.5, 1.0, np.maximum(yy - C['y'], C['ax'] - w * F.s))
    return f


def trinity_dress(F, n):
    """Square-necked vinyl dress over leggings, worn on the visit to the Oracle."""
    return dress(F, n, 0.50, 1.08, 1.97, 0.006, 0.05, True, 41, field=square_neck(F, 1.37, 0.085, 1.44), folds=0.4, famp=0.005, skease=0.012, n=1024, drape=0.3,
                 extra=[lambda g, F: belt(F, 1.07, 0.04, 0.01, g, True, 1, 2)], paint=paints(p_zip(F, 1.08, 1.37)))


add('trinity_dress', 'f_lean', trinity_dress, hide=no_skirt)
add('trinity_coat', 'f_lean', lambda F, n: coat(F, n, hem_y=0.22, waist=1.08, ease=0.02, flare=0.08, gap=0.6, open_front=0.075, v=0.14, vw=0.08, lapel=0.07, lapel_len=0.3, peak=0.6,
                                                col=dict(height=0.06, flare=0.02, gap=0.7, taper=0.2), seed=42, folds=0.6, famp=0.01, tris=5000, rows=18, cols=56, sim=(9, 16), n=1024, pad=0.035), hide=no_skirt)
def trinity_assault(F, n):
    """Sleeveless vinyl top tucked under a belt, for the rooftop."""
    g = top(F, 1.0, 0.0, 0.005, 0.3, 0.2, 0.2, 48, 3500, front=0.07, width=0.005, back=0.03)
    tuck(g, F, 1.04, 0.008)
    b = belt(F, 1.04, 0.04, 0.014, g, True, 1, 2)
    def p(B):
        x, y, z = B.P.T; tor = torm(B)
        zipper(B, F, frontm(B, F) & (y > F.y(1.07)), x, y)
        B.seam(np.where(tor, B.C['ax'] - (0.06 + np.abs(y - F.y(1.12)) * 0.25), 1), 0.0015, 0.0015, 0.006, along=y)
    return finish(F, n, [g, b], p, 48, 0.5, 512, 0.003, 'top')


add('trinity_assault', 'f_lean', trinity_assault)
add('trinity_club', 'f_lean', lambda F, n: basic_top(F, n, 1.0, 1.97, 0.005, 0.3, 0.2, 0.3, 43, field=square_neck(F, 1.38, 0.12, 1.40), paint=p_zip(F, 1.0, 1.38)), )
add('f_rags', 'f_lean', lambda F, n: worn_top(F, n, 44, 0.92, 1.85, 0.014, [((0.06, 1.05, 0.13), 0.016)], 0.07, 0.03, loose=0.6))
add('f_rags2', 'f_lean', lambda F, n: worn_top(F, n, 45, 0.93, 0.5, 0.012, [((-0.07, 1.1, 0.13), 0.02)], 0.08, 0.03, loose=0.5))


def choker(F, h=0.025, ease=0.004, rise=0.02):
    return collar(F, None, h, ease, 0.0, 0, 0.0, n=28, rise=rise, thick=0.004, hug=1.0)


def necklace(F, drop=0.12, r=0.003, off=0.012, beads=0):
    c = F.nk['c']; s = F.s; a = np.linspace(0, 2 * np.pi, 40, endpoint=False)
    P = np.stack([np.sin(a) * 0.075 * s, c[1] - 0.01 - drop * s * np.maximum(np.cos(a), 0) ** 1.5, c[2] + np.cos(a) * 0.08 * s + 0.06 * s * np.maximum(np.cos(a), 0)], 1)
    for _ in range(4):
        ti, bw, _ = F.mS.closest(P); P = F.mS.point(ti, bw) + norm(F.mS.interp(F.mS.N, ti, bw)) * off
        P = 0.5 * P + 0.25 * (np.roll(P, 1, 0) + np.roll(P, -1, 0))
    P = F.mS.push_out(P, off)
    g = tube(P, r, 5, closed=True)
    if beads: g = merge([g] + [ellipsoid(p, np.full(3, r * 2.6), 6, 4, slot=1) for p in P[::beads]])
    g.W = F.weights(g.V); return g


acc('choker', 'f_lean', choker)
acc('necklace', 'f_avg', lambda F: necklace(F, 0.10, 0.0025, 0.02, 2))
acc('f_belt', 'f_avg', lambda F: belted(F, 1.04, 0.035, 0.02))
add('f_gloves', 'f_lean', lambda F, n: gloves(F, n, 1.9, True), nomap=True, hide=False)
add('gloves', 'm_avg', lambda F, n: gloves(F, n, 1.85, False), nomap=True, hide=False)

# Switch
add('switch_coat', 'f_lean', lambda F, n: coat(F, n, hem_y=0.50, waist=1.08, ease=0.02, flare=0.07, gap=0.5, open_front=0.06, v=0.12, vw=0.08, lapel=0.06, lapel_len=0.28,
                                               col=dict(height=0.045, flare=0.015, gap=0.75, fold=0.035), seed=46, famp=0.01, tris=5000, rows=14, cols=48, sim=(7, 14), shoulder=0.01), hide=no_skirt)
add('switch_top', 'f_lean', lambda F, n: basic_top(F, n, 0.98, -0.02, 0.005, 0.4, 0.2, 0.3, 47, front=0.05))

# Oracle and priestess: layered outfits built as one garment so the layers move together
def oracle_outfit(F, n):
    """Floral dress, half apron and an open cardigan. slots: 0 dress, 1 apron, 2 cardigan, 3 ribbing."""
    s = F.s; waist, bot = 1.08, 0.30
    ow = lambda y: (0.075 + 0.02 * ss(F.y(1.45), F.y(waist), y)) * s
    up = top(F, waist, 1.9, ease_fn(0.026, 0.018, extra=lambda C: 0.006 * ss(1.0, 1.8, C['ta']) * ss(0.3, 0.7, C['arm'])), 1.0, 0.8, 0.6, 53, 4500,
             field=lambda C: np.where((C['z'] > zc(F)) & (C['arm'] < 0.5), C['ax'] - ow(C['y']), 1.0), fall=0.08, front=0.0, width=0.01)
    level_hem(up, F, waist); up.set(2)
    bod = top(F, waist, -0.02, 0.008, 0.8, 0.4, 0.3, 51, 3000, front=0.05, v=0.08)
    level_hem(bod, F, waist)
    sk, cl = hang_skirt(F, waist, bot, bod, True, 0.016, 0.07, folds=9, famp=0.007, seed=51)
    L = waist - bot
    bod = cull_under(bod, up, 0.04, 0.1); bod.meta['fold'] = 0.4; bod.meta['nohem'] = False
    ap = over_skirt(sk, -1.05, 1.05, (waist - 0.52) / L, 0.008, 1, 12, 22, lift=lambda U, V: 0.05 * V ** 4 * np.abs(2 * U - 1) ** 4)
    tie_ = over_skirt(sk, -1.3, 1.3, 0.045, 0.013, 1, 3, 24)
    tp = torso_pts(up, F); tp = tp[np.abs(tp[:, 1] - F.y(waist)) < 0.03]
    gt = float(np.abs(np.arctan2(tp[:, 0], tp[:, 2])).min())
    tail = over_skirt(sk, gt, 2 * np.pi - gt, (waist - 0.84) / L, lambda th, v: 0.022 + 0.008 * v, 2, 8, 44, a1b=(gt + 0.12, 2 * np.pi - gt - 0.12), join=tp)
    tail.W = up.W[cKDTree(up.V).query(tail.V)[1]]
    # what the cardigan covers for good can go
    th = np.abs(np.arctan2(sk.V[:, 0], sk.V[:, 2])); sk = sk.sub(~((th > gt + 0.45) & (sk.va['gv'] < (waist - 0.84) / L - 0.08))[sk.T].all(1))
    cuff = [limb_over(F, up, sd, 'arm', 1.82, 0.05 * s, 0.004, 3) for sd in 'LR']
    trim = edge_trim(F, up, 0.03 * s, 3, 0.003, lambda C: (C['arm'] < 0.3) & (C['y'] > F.y(waist) + 0.03))
    parts = [up, bod, sk, ap, tie_, tail, trim] + cuff
    flor = p_floral(26, 3, pid=None)
    def p(B):
        x, y, z = B.P.T; th = np.arctan2(x, z); w = max(0.0015, B.texel)
        flor(B); B.mask *= B.slot == 0
        skirt_paint(B, F, B.pid == 2, F.y(waist) - F.y(bot), 51, 0.7, False, ())
        skirt_paint(B, F, B.pid == 3, 0.5, 52, 0.4, False, ())
        skirt_paint(B, F, B.pid == 5, 0.3, 53, 0.8, False, ())
        for sg in (1, -1): pocket(B, sg * 0.075 * s, F.y(0.86), 0.12 * s, 0.13 * s, B.pid == 3)
        B.seam(np.where(B.pid == 3, (1 - np.maximum(np.abs(2 * B.gu - 1), 0)) * 0.25 - 0.012, 1.0), w, 0.001, 0.0)
        tl = B.pid == 5; ribbing(B, tl & (B.gv > 0.78), th * 0.22, 0.012)
        B.seam(np.where(tl, (B.gv - 0.78) * 0.22, 1.0), w, 0.0012, 0.0)
        ribbing(B, tl & (np.minimum(B.gu, 1 - B.gu) < 0.03), y, 0.012)
    g, mp = finish(F, n, parts, p, 53, 0.9, 1024, 0.004, 'top')
    return g, mp, cl


def wrap_robe(F, n):
    """Ankle-length wrap robe with wide sleeves and a sash. slots: 0 cloth, 1 trim and sash."""
    s = F.s; waist, bot = 1.08, 0.10; v = 0.2
    ez = ease_fn(0.016, 0.016, extra=lambda C: 0.05 * ss(0.5, 1.85, C['ta']) * ss(0.3, 0.7, C['arm']))
    up = top(F, waist, 1.85, ez, 1.0, 0.7, 0.7, 54, 4500, fall=0.08, front=0.0, v=v, vw=0.07)
    # wide sleeves hang below the forearm
    C = coords(up, F); hangk = ss(0.6, 1.85, C['ta']) * ss(0.4, 0.8, C['arm'])
    up.V[:, 1] -= 0.05 * hangk * ss(0.0, -1.0, up.N[:, 1])
    level_hem(up, F, waist)
    S = surf(up); nk = F.nk['c'][1]; yb = nk - v * s - 0.03 * s
    parts = [up]
    for sg, off in ((1, 0.009), (-1, 0.006)):
        yend = F.y(waist + 0.01) if sg > 0 else yb - 0.02
        def ol(U, V, sg=sg, yend=yend):
            y = lerp(nk - 0.015, yend, V); t = (nk - 0.015 - y) / (nk - 0.015 - yb)
            x = sg * 0.072 * s * (1 - t)
            return x + sg * U * 0.04 * s, y
        parts.append(patch(S, ol, 4, 20, off, 0.005, src=up, slot=1))
    parts.append(collar(F, up, 0.02, 0.01, 0.006, 0.0, 0.8, thick=0.005, slot=1, hug=0.7))
    sk, cl = hang_skirt(F, waist, bot, up, True, 0.016, 0.08, folds=11, famp=0.014, seed=54, grid=(9, 16))
    isk = len(parts); parts.append(sk)
    parts.append(over_skirt(sk, -np.pi, np.pi, 0.045, 0.01, 1, 4, 48))
    P, _ = on_surface(surf(sk), [[0.03, F.y(waist) - 0.03]], 0.02)
    parts.append(attach(ellipsoid(P[0], np.array([0.03, 0.028, 0.018]), 10, 6, slot=1), sk))
    for a, ln in ((0.08, 0.36), (0.24, 0.28)):
        parts.append(over_skirt(sk, a, a + 0.2, ln, lambda th, vv: 0.02 + 0.006 * vv, 1, 10, 4, v0=0.03, a1b=(a + 0.05, a + 0.25)))
    def p(B):
        x, y, z = B.P.T; th = np.arctan2(x, z)
        skirt_paint(B, F, B.pid == isk, F.y(waist) - F.y(bot), 54, 1.0, False, ())
        d = (th + 0.45 - 0.25 * B.gv) * 0.2
        B.seam(np.where(B.pid == isk, d, 1.0), max(0.0015, B.texel), 0.0025, 0.0)
        B.h += (B.pid == isk) * 0.003 * ss(0.0, 0.01, d) * ss(0.08, 0.02, d)
    g, mp = finish(F, n, parts, p, 54, 1.0, 1024, 0.005, 'top')
    return g, mp, cl


add('oracle_dress', 'f_heavy', oracle_outfit, hide=no_skirt)
add('robe', 'f_lean', wrap_robe, hide=lambda F, P: P[:, 1] > F.y(0.6))

# Woman in red
import halter
add('reddress', 'f_lean', halter.red_dress, hide=lambda F, P: P[:, 1] > F.y(0.75))

# generic womenswear
add('f_skirt', 'f_avg', lambda F, n: plain_skirt(F, n, 1.05, 0.50, True, ease=0.014, flare=0.03, seed=61, stiff=0.12, maxD=0.12), hide=False)
add('f_longskirt', 'f_avg', lambda F, n: plain_skirt(F, n, 1.05, 0.25, True, ease=0.016, flare=0.08, seed=62, famp=0.012), hide=False)
add('f_mini', 'f_lean', lambda F, n: plain_skirt(F, n, 1.04, 0.70, False, ease=0.012, flare=0.03, seed=63, follow=0.7), hide=False)
add('f_dress', 'f_avg', lambda F, n: dress(F, n, 0.45, 1.08, 0.7, 0.01, 0.08, True, 64, front=0.05, folds=0.6, famp=0.01, paint=p_floral(30, 8, pid=None)), hide=no_skirt)
add('f_clubdress', 'f_lean', lambda F, n: dress(F, n, 0.70, 1.08, -0.03, 0.006, 0.02, False, 65, field=square_neck(F, 1.35, 0.1, 1.33), folds=0.3, famp=0.003, follow=0.7))
add('f_jacket', 'f_avg', lambda F, n: jacket(F, n, 0.92, 1.96, 0.024, open_=0.05, v=0.1, vw=0.08, lapel=0.06, col=dict(height=0.035, flare=0.01, gap=0.7, fold=0.035), seed=66, tris=4500), hide=False)
add('f_cardigan', 'f_avg', lambda F, n: jacket(F, n, 0.86, 1.9, 0.028, open_=0.07, seed=67, folds=1.0, seams='top', trim=0.03, cuff=0.05, shoulder=0.0, fall=0.05, loose=0.9, paint=p_hem(F, 0.86, 0.06), tris=4000), hide=False)
add('f_coat', 'f_avg', lambda F, n: coat(F, n, hem_y=0.45, waist=1.08, ease=0.024, flare=0.07, gap=0.12, v=0.16, vw=0.08, lapel=0.07, col=dict(height=0.035, flare=0.01, gap=0.7, fold=0.04),
                                         seed=68, famp=0.01, tris=4000, rows=12, cols=48, sim=(6, 14), btn=3, trims=[lambda u, F: belt(F, 1.10, 0.045, 0.01, u, True, 0, 1)]), hide=no_skirt)
add('f_apron', 'f_avg', lambda F, n: apron(F, n, 0.5, 1.08, True, 0.04, 69), hide=False)
add('apron', 'm_avg', lambda F, n: apron(F, n, 0.5, 1.06, True, 0.04, 70), hide=False)
add('f_top', 'f_avg', lambda F, n: basic_top(F, n, 0.95, 1.95, 0.01, 0.8, 0.4, 0.6, 71, front=0.05, paint=paints(p_cuffs(F), p_hem(F, 0.95))))
add('f_inner', 'f_avg', lambda F, n: basic_top(F, n, 1.0, 0.0, 0.006, 0.6, 0.3, 0.3, 72, 2500, front=0.04))
add('inner', 'm_avg', lambda F, n: basic_top(F, n, 0.99, 0.0, 0.006, 0.6, 0.3, 0.3, 73, 2500, front=0.02))

# generic menswear
add('blazer', 'm_avg', lambda F, n: jacket(F, n, 0.86, 1.96, 0.024, open_=0.045, v=0.14, vw=0.08, lapel=0.07, col=dict(height=0.035, flare=0.01, gap=0.7, fold=0.035), seed=74, tris=4500, btn=2), hide=False)
add('bomber', 'm_avg', lambda F, n: jacket(F, n, 0.95, 1.95, 0.026, seed=75, folds=1.1, seams='top', zip_=True, cuff=0.05, waistband=0.05, trim=0.0, col=dict(height=0.035, flare=0.006, gap=0.15),
                                           paint=p_pockets(F, [(0.1, 1.1, 0.03, 0.14), (-0.1, 1.1, 0.03, 0.14)], 0), tris=4500, shoulder=0.004))
add('overcoat', 'm_avg', lambda F, n: coat(F, n, hem_y=0.42, waist=1.06, ease=0.026, flare=0.06, gap=0.15, v=0.18, vw=0.08, lapel=0.08, col=dict(height=0.04, flare=0.012, gap=0.7, fold=0.045),
                                           seed=76, famp=0.01, tris=4500, rows=12, cols=48, sim=(6, 14), btn=3), hide=no_skirt)
add('m_cardigan', 'm_avg', lambda F, n: jacket(F, n, 0.88, 1.93, 0.026, open_=0.0, v=0.2, vw=0.08, seed=77, folds=1.0, seams='top', trim=0.03, cuff=0.05, shoulder=0.0, btn=4, paint=p_hem(F, 0.88, 0.06), tris=4000))
add('vest', 'm_avg', lambda F, n: basic_top(F, n, 0.95, -0.015, 0.03, 1.0, 0.8, 0.5, 78, 3000, field=opening(F, 0.06), thick=0.01, front=0.0,
                                            paint=paints(p_pockets(F, [(0.12, 1.08, 0.1, 0.12), (-0.12, 1.08, 0.1, 0.12), (0.11, 1.3, 0.08, 0.09), (-0.11, 1.3, 0.08, 0.09)]))), hide=False)

# ------------------------------------------------------------------ uniforms
def armor(F, n, seed=81, heavy=True):
    """Plate carrier with pouches. slots: 0 nylon, 1 webbing, 2 hardware."""
    s = F.s
    g = top(F, 1.06, -0.03, 0.045, 1.0, 1.0, 0.2, seed, 3000, front=0.06, back=0.02, width=0.01, fall=0.05)
    parts = [g]
    for x in (-0.09, 0.0, 0.09): parts.append(box_on(g, x, F.y(1.14), [0.075, 0.13, 0.04], 1, r=0.01))
    parts.append(box_on(g, 0.0, F.y(1.30), [0.16, 0.09, 0.025], 1, r=0.008))
    parts.append(box_on(g, 0.11, F.y(1.36), [0.05, 0.1, 0.035], 2, r=0.008))
    parts.append(box_on(g, 0.0, F.y(1.25), [0.22, 0.24, 0.04], 1, (0, 0, 1.0), r=0.012))
    def p(B):
        y = B.P[:, 1]; m = torm(B)
        B.h += m * 0.002 * (np.sin(y * 2 * np.pi / 0.05) > 0.3); B.shade *= 1 - 0.15 * (m & (np.sin(y * 2 * np.pi / 0.05) > 0.3))
        # plain block lettering bars on the back, no real words
        bk = (B.pid == 5) & (np.abs(y - F.y(1.30)) < 0.025) & (np.abs(B.P[:, 0]) < 0.08) & (np.sin(B.P[:, 0] * 2 * np.pi / 0.03) > -0.3)
        B.mask = np.maximum(B.mask, bk * 1.0)
    return finish(F, n, parts, p, seed, 0.3, 512, 0.012, 'none')


add('armor', 'm_avg', armor, hide=False, keep=True)
add('bdu', 'm_avg', lambda F, n: basic_top(F, n, 0.98, 1.96, 0.014, 0.9, 0.5, 0.9, 82, 4000, front=0.005, extra=[lambda g, F: collar(F, g, 0.03, 0.012, 0.006, 0.035, 0.3)],
                                           paint=paints(p_pockets(F, [(0.09, 1.3, 0.11, 0.12), (-0.09, 1.3, 0.11, 0.12)]), p_cuffs(F, 1.85, False), lambda B: placket(B, F))))
add('bdupants', 'm_avg', lambda F, n: pants(F, n, 1.03, 1.8, 0.02, 0.9, 0.06, 0.5, 1.0, 83, 3500, cargo=True,
                                            extra=[lambda g, F: merge([limb_over(F, g, s, 'leg', 1.02, 0.12, 0.01, 1, 0.012) for s in 'LR'])]))
add('courier_shirt', 'm_avg', lambda F, n: tucked_shirt(F, n, 0.6, 84, False, 0.06))


def harness(F):
    """Shoulder holster rig."""
    out = []
    for sg in (1, -1):
        x = sg * 0.11
        out.append(strap(F.mS, [[x, 1.12, 0.16], [x, 1.3, 0.16], [x, 1.46, 0.08], [x, 1.48, -0.04], [sg * 0.04, 1.36, -0.14], [x, 1.15, -0.1]], 0.035, 0.016, 0.005, 28, 0, F=F))
        P, N = over_body(F, [[0, F.y(1.2)]], 0.02, (-sg, 0, 0.0))
        out.append(attach(rbox(P[0] + [sg * 0.01, 0, 0.02], [0.04, 0.16, 0.07], 0.01, 1, slot=0), bone='chest'))
    out.append(belt(F, 1.03, 0.045, 0.024, None, True, 0, 1))
    return merge(out)


acc('harness', 'm_lean', harness)


# ------------------------------------------------------------------ children
def soft_roll(F, g, slot=0, n=40):
    """A soft roll of cloth finishing the neckline of g, tucked in toward the neck."""
    nk = F.nk; up = nk['up']; S = surf(g)
    f = norm(np.array([0, 0, 1.]) - up * up[2])
    T = (np.linspace(0, 2 * np.pi, n, endpoint=False) + np.pi) % (2 * np.pi) - np.pi
    D = np.sin(T)[:, None] * np.array([1, 0, 0.]) + np.cos(T)[:, None] * f
    l = loop_near(g, nk['c']); _, th, _, _ = F.neck_coords(g.V[l]); o = np.argsort(th)
    base = np.stack([np.interp(T, th[o], g.V[l][o, i], period=2 * np.pi) for i in range(3)], 1)
    base = ndimage.gaussian_filter1d(base, 2.0, axis=0, mode='wrap')
    fr = np.maximum(np.cos(T), 0)[:, None]
    # (out, up) around the roll; it lies a little fuller in front
    prof = [(-0.010, -0.004), (-0.010, 0.004), (-0.007, 0.009), (-0.002, 0.010), (0.004, 0.007), (0.008, 0.002), (0.010, -0.004), (0.009, -0.009)]
    Q = np.array([base + D * (a * (1 + 0.3 * fr * (a > 0))) + up * (b - 0.003 * fr * (a > 0)) for a, b in prof])
    Q[5:] = S.push_out(Q[5:].reshape(-1, 3), 0.003).reshape(Q[5:].shape)
    c = grid(Q, True, slot=slot)
    cen = base + D * 0.002
    if (c.N.reshape(Q.shape) * (Q - cen)).sum() < 0: c.flip()
    ti, bw, _ = S.closest(c.V)
    c.W = smooth(S.interp(g.W, ti, bw), c.A, 3)
    return c


def sleeve_end(F, g, sd, t, width=0.03, n=24):
    """Trim a sleeve square to the forearm at t and finish it with a turned cuff lined inside."""
    a, b = F.J['foreArm' + sd], F.J['hand' + sd]; ax = norm(b - a); L = np.linalg.norm(b - a)
    p = a + ax * (t - 1) * L; sg = 1 if sd == 'L' else -1
    C = coords(g, F); on = (g.V[:, 0] * sg > 0) & (C['arm'] > 0.5)
    g2 = cut(g, np.where(on, (p - g.V) @ ax, 1.0))
    l = loop_near(g2, p); E = g2.V[l]; E = E - np.outer((E - p) @ ax, ax); g2.V[l] = E
    cen = E.mean(0); f1 = norm(np.cross(ax, [0, 0, 1.])); f2 = np.cross(ax, f1)
    R = E - cen; th = np.arctan2(R @ f2, R @ f1); o = np.argsort(th)
    T = np.linspace(-np.pi, np.pi, n, endpoint=False)
    r = ndimage.gaussian_filter1d(np.interp(T, th[o], np.linalg.norm(R, axis=1)[o], period=2 * np.pi), 1.5, mode='wrap')
    D = np.cos(T)[:, None] * f1 + np.sin(T)[:, None] * f2
    prof = [(-width, 0.001), (-width * 0.9, 0.004), (-0.004, 0.004), (0.002, 0.002), (0.003, -0.002), (0.0, -0.005), (-0.03, -0.008)]
    Q = np.array([cen + ax * d + D * (r + k)[:, None] for d, k in prof])
    c = grid(Q, True)
    mid = (cen + ax * -0.01 + D * r[:, None])
    if (c.N.reshape(Q.shape)[:5] * (Q[:5] - mid)).sum() < 0: c.flip()
    S = surf(g2); ti, bw, _ = S.closest(c.V); c.W = smooth(S.interp(g2.W, ti, bw), c.A, 2)
    return g2, c


def split_skirt(F, up, top_y, bot, ease=0.022, flare=0.02, rows=20, cols=28, seed=0):
    """A skirt in two halves that meet down the middle and each follow one leg, for sitters on the floor."""
    y0, y1 = F.y(top_y), F.y(bot); z0 = zc(F)
    v = np.linspace(0, 1, rows); ys = lerp(y0, y1, v)
    ang, R = profile(F, ys, 72, z0)
    Q = torso_pts(up, F); Q = Q[np.abs(Q[:, 1] - y0) < 0.02]
    qt = np.arctan2(Q[:, 0], Q[:, 2] - z0); o = np.argsort(qt)
    jr = ndimage.gaussian_filter1d(np.interp(ang, qt[o], np.hypot(Q[o, 0], Q[o, 2] - z0), period=2 * np.pi), 1.0, mode='wrap')
    R = R + ease
    for i in range(rows): R[i] = np.maximum(lerp(jr - 0.004, R[i], ss(0.0, 0.2, v[i])), (R[i - 1] if i else 0))
    R = ndimage.gaussian_filter(R, (1, 2), mode=('nearest', 'wrap')) + (flare * F.s * v ** 1.3)[:, None]
    hull = lambda th, i: np.interp(th, ang, R[i], period=2 * np.pi)
    rng = np.random.default_rng(seed); ph = rng.uniform(0, 6.28, 6)
    kt = cKDTree(up.V); out = []
    crotch = F.mV[(F.C['ax'] < 0.01) & (F.C['arm'] < 0.3), 1].min()
    for k, (sd, sg) in enumerate((('L', 1.0), ('R', -1.0))):
        a, b, c = F.J['thigh' + sd], F.J['shin' + sd], F.J['foot' + sd]
        cx = abs(a[0]) * 0.95
        phi = np.linspace(0, 2 * np.pi, cols, endpoint=False)   # around this leg, 0 outward, pi inward
        dx, dz = np.cos(phi), np.sin(phi)
        P = np.zeros((rows, cols, 3))
        for i, y in enumerate(ys):
            # march outward from the leg's axis to the outline of the whole skirt, stopping at the middle
            t = np.linspace(0, 0.5, 200)[None, :]
            X = cx + dx[:, None] * t; Z = dz[:, None] * t
            inside = (np.hypot(X, Z) < hull(np.arctan2(X * sg, Z), i)) & (X > 0.002)
            L = t[0, np.argmin(inside, 1)]
            # below the crotch the inner corners round off
            rnd = ss(crotch + 0.06, crotch - 0.12, y)
            L = lerp(L, np.minimum(L, cx * (1.05 + 1.2 * np.abs(dz) ** 2) + (1 - ss(0.2, -0.6, dx)) * 1.0), rnd)
            L = ndimage.gaussian_filter1d(L, 1.2, mode='wrap')
            outer = ss(-0.7, 0.0, dx)
            L = L + outer * 0.008 * v[i] ** 1.2 * (np.sin(phi * 6 + ph[k] + v[i] * 1.5) * 0.7 + np.sin(phi * 4 + ph[k + 2]) * 0.5)
            P[i] = np.stack([sg * np.maximum(cx + dx * L, 0.002), np.full(cols, y), z0 + dz * L], 1)
        g = orient(grid(P, True), np.stack([np.full(rows * cols, sg * cx), P[..., 1].ravel(), np.full(rows * cols, z0)], 1))
        y = g.V[:, 1]
        lw = ss(a[1] + 0.07, a[1] - 0.10, y)
        shin = ss(b[1] + 0.09, b[1] - 0.09, y)
        W = np.zeros((len(y), NBONE)); W[:, BI['thigh' + sd]] = lw * (1 - shin); W[:, BI['shin' + sd]] = lw * shin
        g.W = W + up.W[kt.query(g.V)[1]] * (1 - lw)[:, None]
        out.append(g)
    m = merge(out); m.meta['nohem'] = False
    return m


def kid_robe(F, n):
    """Plain closed robe: a high round neck finished with a soft roll, loose sleeves to the wrists, a cloth sash.
    The children who wear it sit on the floor, so below the sash each half of the skirt follows its leg."""
    s = F.s; waist, bot, sleeve = 1.06, 0.13, 1.84
    arm = lambda C: ss(0.3, 0.7, C['arm'])
    ez = ease_fn(0.015, 0.013, extra=lambda C: 0.010 * ss(0.5, sleeve, C['ta']) * arm(C))
    up = top(F, waist, 2.2, ez, 1.0, 0.7, 0.8, 91, 3600, fall=0.1, front=0.0, rise=0.02)
    level_hem(up, F, waist)
    up, c1 = sleeve_end(F, up, 'L', sleeve); up, c2 = sleeve_end(F, up, 'R', sleeve)
    l = loop_near(up, F.nk['c']); E = up.V[l]
    for _ in range(10): E = 0.5 * E + 0.25 * (np.roll(E, 1, 0) + np.roll(E, -1, 0))
    up.V[l] = E
    roll = soft_roll(F, up)
    sk = split_skirt(F, up, waist, bot, seed=91)
    # a closer layer of the same cloth over the legs, seen inside the hem
    lin = legs(F, 0.95, 1.95, 0.005, 0.3, 0.1, 0.2, 0.0, 92, 1400); lin.meta['fold'] = 0.6
    sash = belt(F, waist, 0.055 * s, 0.006, merge([up, sk]), False, 1)
    S = surf(up); ti, bw, _ = S.closest(sash.V); sash.W = S.interp(up.W, ti, bw)
    nk = F.nk['c']
    def wrap(B):
        x, y, z = B.P.T; m = frontm(B, F)
        d = (x - (nk[1] - y) * 0.45 + 0.03 * s)
        B.seam(np.where(m, d, 1.0), max(0.0015, B.texel), 0.002, 0.0)
        B.h += m * 0.002 * ss(0.0, 0.008, d) * ss(0.035, 0.02, d)
        skirt_paint(B, F, B.pid == 2, F.y(waist) - F.y(bot), 91, 1.0, False, ())
        sh = B.pid == 3; B.h += sh * 0.0012 * np.sin(y * 500 + np.sin(x * 40))
    return finish(F, n, [up, roll, sk, sash, lin, c1, c2], wrap, 91, 1.1, 512, 0.004, 'top')


def kid_covered(F):
    """Skin under the robe: everything between neck, wrists and ankles."""
    import topo
    bt = topo.body_topo(); P = F.V[bt.vid]; W = F.W[bt.vid]; C = F.coords(P, W)
    h = F.neck_coords(P)[0]
    return ((C['arm'] < 0.5) & (h < -0.03) & (P[:, 1] > F.y(0.2))) | ((C['arm'] >= 0.5) & (C['ta'] < 1.78))


add('kid_robe', 'child', kid_robe, hide=kid_covered)
add('kid_tee', 'child', lambda F, n: basic_top(F, n, 0.92, 0.55, 0.01, 1.0, 0.6, 0.6, 92, 3000, front=0.02, paint=p_stripes(F, 0.05)))
add('kid_sweater', 'child', lambda F, n: basic_top(F, n, 0.92, 1.93, 0.014, 1.0, 0.7, 0.8, 93, 3500, front=0.02, paint=paints(p_cuffs(F), p_hem(F, 0.92, 0.07))))
add('kid_pants', 'child', lambda F, n: pants(F, n, 1.02, 1.95, 0.012, 0.9, 0.05, 0.5, 0.7, 94, 2500))
add('kid_dress', 'child', lambda F, n: dress(F, n, 0.5, 1.12, 0.5, 0.01, 0.12, True, 95, front=0.03, folds=0.6, famp=0.01, paint=p_floral(40, 2, pid=None)), hide=no_skirt)


shi('kid_shoes', 'shoes05', 'child', tris=1400, n=256, slots={2: 1, 3: 1}, contrast=0.5)


# ================================================================== headwear
def earpiece(n):
    """Coiled acoustic tube in the right ear."""
    e = np.array([-0.074, 0.272, 0.022])
    bud = ellipsoid(e + [-0.004, 0, 0], np.array([0.006, 0.008, 0.007]), 10, 6)
    path = spline([e + [-0.006, 0, 0], e + [-0.012, -0.03, -0.012], e + [-0.008, -0.07, -0.03], e + [0.0, -0.12, -0.05], e + [0.01, -0.16, -0.06]], 90)
    t = norm(np.gradient(path, axis=0)); a = norm(np.cross(t, [1, 0, 0.])); b = np.cross(t, a)
    ph = np.arange(90) * 1.3; amp = 0.004 * ss(10, 20, np.arange(90))
    coil = path + (a * np.cos(ph)[:, None] + b * np.sin(ph)[:, None]) * amp[:, None]
    return head_finish(n, [bud, tube(coil, 0.0016, 4)])


hadd('earpiece', earpiece)


def earrings(n):
    return head_finish(n, [ellipsoid([sg * 0.076, 0.240, 0.018], np.array([0.005, 0.007, 0.005]), 8, 6) for sg in (1, -1)])


hadd('earrings', earrings)


def beanie(n, slouch=0.0):
    rim = rimline(0.352, 0.318, 0.295)
    # one shell with a turned-up cuff, so nothing can cut through it
    g = dome_shell(rim, 0.010, 0.006 + slouch, 21, 48, thick=0, extra=lambda th, t: 0.006 * float(ss(0.27, 0.22, t)) + 0.0015 * np.exp(-((t - 0.12) / 0.08) ** 2))
    g.slot[g.va['gv'][g.T].mean(1) < 0.25] = 1
    g = solidify(g, 0.005); c = None
    def p(P, sl):
        th = np.arctan2(P[:, 0], P[:, 2] - HC[2]); r = np.sin(th * 60)
        return r * 0.0012, 0.9 + 0.1 * r, np.zeros(len(P))
    return head_finish(n, [g, c], p)


hadd('beanie', beanie, nomap=False, hat=1)


def police_cap(n):
    rim = rimline(0.342, 0.322, 0.310)
    th = np.linspace(0, 2 * np.pi, 48, endpoint=False); r0 = head_r(th, rim(th)) + 0.010
    oct_ = 1 + 0.04 * np.cos(th * 8)
    fr = np.cos(th)
    def ring(k, dy, o=0.0, tilt=0.0):
        r = r0 * k * (1 + (oct_ - 1) * o); return np.stack([np.sin(th) * r, rim(th) + dy + tilt * fr, HC[2] + np.cos(th) * r], 1)
    bandg = orient(grid(np.array([ring(1.0, 0), ring(1.0, 0.018), ring(1.01, 0.036)]), True, slot=1), HC)
    crown = orient(grid(np.array([ring(1.01, 0.036), ring(1.08, 0.048, 0.5, 0.006), ring(1.22, 0.062, 1, 0.014), ring(1.20, 0.069, 1, 0.016), ring(0.85, 0.075, 0.5, 0.013), ring(0.4, 0.079, 0, 0.006), ring(0.02, 0.08)]), True), HC)
    visor = brim(ring(1.0, 0.004), lambda t: 0.055 * np.cos(np.clip(t / 1.2, -1, 1) * 1.57) ** 0.6 + 0.002, 0.025, 2, 0.004, 1.2)
    f = ring(1.12, 0.052, 0.5, 0.008)[0]
    badge = ellipsoid(f + [0, 0.002, 0.006], np.array([0.013, 0.016, 0.005]), 10, 6, slot=3)
    return head_finish(n, [crown, bandg, visor, badge])


hadd('policecap', police_cap, hat=1)


def ballcap(n):
    rim = rimline(0.350, 0.325, 0.305)
    g = dome_shell(rim, 0.012, 0.008, 10, 40, thick=0.004)
    v = brim(g.rim + [0, 0.004, 0], lambda t: 0.07 * np.cos(np.clip(t / 1.25, -1, 1) * 1.57) ** 0.5 + 0.002, 0.012, 1, 0.005, 1.25)
    return head_finish(n, [g, v])


hadd('cap', ballcap, hat=1)


def chin_strap(width=0.010, thick=0.0022, gap=0.002, slot=1):
    """One flat strap from inside the helmet, down just ahead of the ear, along the underside of the jaw and
    under the chin."""
    from hair import scalp
    S = scalp().S
    half = np.array([[0.076, 0.318, 0.044], [0.075, 0.290, 0.044], [0.072, 0.262, 0.045], [0.067, 0.236, 0.049], [0.059, 0.217, 0.057],
                     [0.048, 0.202, 0.070], [0.034, 0.190, 0.086], [0.017, 0.183, 0.099]])
    P = spline(np.vstack([half, [[0, 0.180, 0.104]], half[::-1] * [-1, 1, 1]]), 41)
    free = ss(0.285, 0.315, P[:, 1])[:, None]  # the ends rise into the helmet
    top = P + np.sign(P) * [0.012, 0, 0]
    for _ in range(12):
        ti, bw, _ = S.closest(P); q = S.point(ti, bw); N = norm(S.interp(S.N, ti, bw))
        P = lerp(q + N * (gap + thick), top, free)
        P[1:-1] = 0.5 * P[1:-1] + 0.25 * (P[:-2] + P[2:])
    ti, bw, _ = S.closest(P); N = norm(ndimage.gaussian_filter1d(norm(S.interp(S.N, ti, bw)), 2.0, axis=0, mode='nearest'))
    t = norm(np.gradient(P, axis=0)); sd = norm(np.cross(t, N)); N = norm(np.cross(sd, t))
    # a little wider where it cups the chin
    w = (width * (1 + 0.5 * np.exp(-(P[:, 0] / 0.02) ** 2)))[:, None]
    g = grid(np.stack([P - sd * w / 2 - N * 0.0008, P, P + sd * w / 2 - N * 0.0008], 1), slot=slot)
    if (g.N * np.repeat(N, 3, 0)).sum() < 0: g.flip()
    return solidify(g, thick)


def helmet(n, kind='army'):
    rim = rimline(0.345, 0.300 if kind == 'army' else 0.285, 0.275)
    g = dome_shell(rim, 0.022, 0.012, 12, 40, flare=0.012 if kind == 'army' else 0.004, thick=0.008)
    parts = [g, tube(g.rim, 0.005, 5, closed=True, slot=1)]
    parts.append(chin_strap())
    if kind == 'swat':
        parts.append(rbox([0, 0.385, 0.135], [0.04, 0.035, 0.015], 0.004, 1, slot=2))
    return head_finish(n, parts)


hadd('helmet', helmet, hat=1, hug=[0.30, 0.27])
hadd('helmet2', lambda n: helmet(n, 'swat'), hat=1, hug=[0.30, 0.27])


def headset(n):
    parts = []
    a = np.linspace(-1.6, 1.6, 20)
    P, N = on_head(np.stack([np.sin(a) * 0.12, 0.29 + np.cos(a) * 0.15, 0 * a + 0.015], 1), 0.016)
    P = ndimage.gaussian_filter1d(P, 1.0, axis=0, mode='nearest')
    for i, sg in ((0, -1), (-1, 1)): P[i] = [sg * 0.102, 0.29, 0.018]
    parts.append(tube(P, 0.007, 6, flat=0.5, up=[0, 0, 1.0]))
    for sg in (1, -1):
        c = np.array([sg * 0.096, 0.272, 0.018])
        parts.append(tube([c - [sg * 0.010, 0, 0], c + [sg * 0.012, 0, 0]], [0.032, 0.027], 14, slot=1))
    parts.append(tube(spline([[-0.104, 0.262, 0.035], [-0.085, 0.238, 0.09], [-0.04, 0.228, 0.145], [-0.015, 0.228, 0.152]], 12), 0.0025, 5))
    parts.append(ellipsoid([-0.012, 0.228, 0.152], np.array([0.009, 0.007, 0.007]), 8, 6, slot=1))
    return head_finish(n, parts)


hadd('headset', headset)


def goggles(n):
    """Goggles pushed up on the forehead."""
    th = np.linspace(0, 2 * np.pi, 40, endpoint=False); y = rimline(0.365, 0.345, 0.33)(th); r = head_r(th, y) + 0.02
    P = np.stack([np.sin(th) * r, y, HC[2] + np.cos(th) * r], 1)
    parts = [tube(P, 0.01, 4, closed=True, flat=0.3, up=[0, 1, 0.])]
    for sg in (1, -1):
        d = norm([sg * 0.35, 0.35, 1]); c = np.array([sg * 0.033, 0.372, 0.138])
        parts += [tube([c - d * 0.01, c + d * 0.012], 0.024, 14, slot=1), disc(c + d * 0.012, d, 0.019, 0.003, 2, 14)]
    return head_finish(n, parts)


hadd('goggles', goggles)


def fedora(n):
    g = mh_on_head('fedora01').decimate(2500)
    from hair import scalp
    g.V = coherent_out(g, scalp().S, 0.012, 3, 0.02)
    nsh, mask = mh_maps(g, 256, None, 0.6)
    return g, save_map(n, nsh, mask)


hadd('fedora', fedora, nomap=False, hat=1)

# built earlier, worn by nobody at present
for _n in ['shirtfront', 'shirt', 'coverall', 'slippers', 'longvest', 'harness', 'goggles', 'fedora']: ITEMS.pop(_n)
