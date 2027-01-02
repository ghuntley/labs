"""Every garment and accessory in the cast's wardrobe."""
import numpy as np
from costumes import *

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


no_skirt = lambda F, P: P[:, 1] > F.y(0.95)
# open outer layers hide only the arms inside their sleeves
arms_only = lambda F, P: np.abs(P[:, 0]) > F.J['upperArmL'][0] + 0.06
# ...or everything but the strip that shows down the open front
backed = lambda F, P: (np.abs(P[:, 0]) > F.J['upperArmL'][0] + 0.06) | ((P[:, 1] > F.y(1.0)) & (P[:, 1] < F.y(1.5)) & ((P[:, 2] < zc(F)) | (np.abs(P[:, 0]) > 0.13 * F.s)))
light = lambda c: ss(0.35, 0.5, lum(c))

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

def shirt_paint(F, buttons=True):
    def p(B):
        placket(B, F)
        C = B.C; ribbing(B, B.main & (C['arm'] > 0.5) & (C['ta'] > 1.8), C['aa'] * 0.04, 0.05)
        B.seam(np.where(B.main & (C['arm'] > 0.5), (C['ta'] - 1.8) * 0.27, 1), 0.0015, 0.0012, 0.006)
    return p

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

def tucked_shirt(F, n, sleeve=1.97, seed=4, uniform=False, v=0.0):
    g = top(F, 0.97, sleeve, ease_fn(0.007, 0.009 if sleeve > 1 else 0.014), 0.6, 0.3, 0.5, seed, 3200, front=0.005, v=v)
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

def necktie(F, n, ease=0.012):
    g = top(F, 0.97, 0.0, ease, 0.6, 0.3, 0, 4, 2000, front=0.005)
    t, cl = tie(F, g, 0.44, 0.04)
    return t, None, cl

def belted(F, y=1.03, h=0.038, ease=0.022, pouches=()):
    b = belt(F, y, h, ease, None, True, 0, 1)
    return merge([b] + [ring_box(F, b, th, sz, sl) for th, sz, sl in pouches])


# ================================================================== the Dude
D = 'm_dude'
add('d_inner', D, lambda F, n: tee(F, n, 0.88, 0.0, 0.010, v=0.08, seed=102, tris=1800, paint=p_grime(0.12, 3)))
add('d_hoodie', D, lambda F, n: hoodie(F, n, 0.85, 0.024, 0.055, 0.085, 103), hide=backed)
add('d_shorts', D, lambda F, n: shorts(F, n, 0.82, 0.98, 0.012, 104))
add('sandals', D, lambda F, n: sandals(F, n), hide=False, keep=True, nomap=True)

# ================================================================== Walter
Wt = 'm_walter'
add('w_polo', Wt, lambda F, n: polo(F, n, 0.90, 0.012, 111))
add('w_vest', Wt, lambda F, n: vest(F, n, 0.90, 0.03, 0.06, 0.10, 112), hide=False)
add('w_shorts', Wt, lambda F, n: shorts(F, n, 0.95, 0.97, 0.014, 113, cargo=True))
add('bowlshoes', 'm_avg', bowl_shoes, hide='feet')

# ================================================================== Donny
Dn = 'm_slight'
add('n_shirt', Dn, lambda F, n: shirt(F, n, 0.9, 0.65, 0.012, 121, tucked=True, v=0.08))
add('n_slacks', Dn, lambda F, n: slacks(F, n, 1.04, 1.97, 0.016, 122))

# ================================================================== the Dude's other clothes
OPEN = dict(hide=arms_only)
add('d_tank', D, lambda F, n: tank(F, n, 0.86, 0.012, 131, 2200))
add('d_robe', D, lambda F, n: robe(F, n, 0.42, 0.034, 0.05, 0.07, 132, 1.75, tris=3500), hide=backed)
add('d_raglan', D, lambda F, n: tee(F, n, 0.88, 0.7, 0.013, seed=133, trim=1, paint=p_raglan(F)))
add('d_field', D, lambda F, n: field_jacket(F, n, 0.82, 0.028, 0.065, 134), hide=backed)
add('d_yellow', D, lambda F, n: blouson(F, n, 0.93, 0.028, 0.06, 135), hide=backed)
add('d_cardigan', D, lambda F, n: cardigan(F, n, 0.84, 0.03, 0.055, 0.085, 136, p_cowichan(F, 0.84)), hide=backed)
add('d_onesie', D, lambda F, n: onesie(F, n, -0.01, 1.95, 0.012, 137, 5000, p_pockets(F, [(0.1, 1.32, 0.1, 0.11)], 0), col=False, v=0.08, front=0.03, loose=0.6, baggy=0.012))
add('d_shirt', D, lambda F, n: shirt(F, n, 0.88, 0.65, 0.016, 138, v=0.1, pockets=1, flap=0))
add('d_bowl', D, lambda F, n: shirt(F, n, 0.88, 0.65, 0.016, 139, v=0.09, cslot=2, pockets=0, paint=p_bowl(F, 0.13, 0.16, 1.40)))
add('d_trunks', D, lambda F, n: shorts(F, n, 0.85, 0.97, 0.008, 140, tris=1800, n_=256, flare=0.004))

# ================================================================== Walter's other clothes
add('w_field', Wt, lambda F, n: field_jacket(F, n, 0.84, 0.028, 0.0, 141, paint=p_grime(0.15, 2)))
add('w_camo', Wt, lambda F, n: slacks(F, n, 0.98, 1.95, 0.016, 142, crease=False, cargo=True))
mhi('w_suit', 'mindfront_m_suit_01', Wt, slots=classify(suit_class), tris=7000, n=512, contrast=0.5, edit=suit_fix, sub=False)

# ================================================================== shared menswear
M = 'm_avg'
shi('shoes', 'shoes01', tris=1400, n=256, slots={2: 1, 3: 1}, contrast=0.6)
shi('oxfords', 'mindfront_shoes_oxford_male', tris=1800, n=256, slots={2: 1, 3: 1}, contrast=0.6)
shi('sneakers', 'shoes05', tris=1400, n=256, slots={2: 1, 3: 1}, contrast=0.6)
shi('boots', 'culturalibre_male_boots', tris=1800, n=256, contrast=0.6)
shi('ankleboots', 'toigo_ankle_boots_male', tris=1600, n=256, contrast=0.6)
mhi('suit', 'mindfront_m_suit_01', slots=classify(suit_class), tris=6500, n=512, contrast=0.5, edit=suit_fix, sub=False)
mhi('suit_h', 'mindfront_m_suit_01', 'm_heavy', slots=classify(suit_class), tris=6500, n=512, contrast=0.5, edit=suit_fix, sub=False)
mhi('suit2', 'toigo_male_double-breasted_suit', slots=classify(toigo_class), tris=6000, contrast=0.5, edit=suit_fix, sub=False)
mhi('jeans', 'male_casualsuit04', keep=pick(0), tris=2600, contrast=0.6)
add('slacks', M, lambda F, n: slacks(F, n, 1.03, 1.97, 0.014, 150, tris=2800))
add('slacks_h', 'm_heavy', lambda F, n: slacks(F, n, 1.0, 1.97, 0.014, 151, tris=2800))
add('shorts', M, lambda F, n: shorts(F, n, 0.8, 1.0, 0.014, 152, tris=2200, belt_=True, n_=256))
add('trunks', 'm_lean', lambda F, n: shorts(F, n, 0.55, 0.98, 0.01, 153, tris=1800, n_=256))
add('tee', M, lambda F, n: tee(F, n, 0.92, 0.62, 0.012, seed=154, tris=2600))
add('longtee', M, lambda F, n: tee(F, n, 0.92, 1.95, 0.012, seed=156, tris=3000))
add('inner', M, lambda F, n: tee(F, n, 0.93, 0.0, 0.008, seed=157, tris=1600, n_=256))
add('inner_h', 'm_heavy', lambda F, n: tee(F, n, 0.93, 0.0, 0.008, seed=158, tris=1600, n_=256))
add('shirt', M, lambda F, n: shirt(F, n, 0.91, 0.65, 0.014, 160, pockets=1, flap=0, tris=3000))
add('shirt_h', 'm_heavy', lambda F, n: shirt(F, n, 0.91, 0.65, 0.014, 161, pockets=1, flap=0, tris=3000))
add('bowlshirt', M, lambda F, n: shirt(F, n, 0.91, 0.65, 0.014, 162, cslot=2, pockets=0, tris=3000, paint=p_bowl(F)))
add('bowlshirt_h', 'm_heavy', lambda F, n: shirt(F, n, 0.91, 0.65, 0.014, 163, cslot=2, pockets=0, tris=3000, paint=p_bowl(F, 0.09, 0.15)))
add('polo', M, lambda F, n: polo(F, n, 0.93, 0.012, 164, tris=2800))
add('dressshirt', M, lambda F, n: tucked_shirt(F, n))
add('dressshirt_h', 'm_heavy', lambda F, n: tucked_shirt(F, n, seed=5))
add('openshirt_s', 'm_lean', lambda F, n: shirt(F, n, 0.9, 0.65, 0.02, 166, v=0.0, pockets=0, btn=False, field=gapf(F, 0.05, 0.08), tris=2800), hide=False)
add('flannel', M, lambda F, n: shirt(F, n, 0.9, 1.95, 0.016, 167, camp=False, v=0.06, tris=3400))
add('unishirt', M, lambda F, n: tucked_shirt(F, n, 1.97, 5, True))
add('unishirt_s', M, lambda F, n: tucked_shirt(F, n, 0.62, 6, True))
add('unishirt_h', 'm_heavy', lambda F, n: tucked_shirt(F, n, 0.62, 7, True))
add('tie', M, necktie, hide=False, keep=True, nomap=True)
add('tie_h', 'm_heavy', necktie, hide=False, keep=True, nomap=True)
acc('dutybelt', M, lambda F: belted(F, 1.02, 0.055, 0.028, [(-1.45, [0.06, 0.17, 0.045], 0), (1.3, [0.05, 0.14, 0.04], 0), (0.7, [0.07, 0.06, 0.03], 0), (-0.7, [0.06, 0.07, 0.03], 0),
                                                            (2.3, [0.08, 0.07, 0.035], 0), (-2.3, [0.08, 0.07, 0.035], 0)]))
acc('dutybelt_h', 'm_heavy', lambda F: belted(F, 0.99, 0.055, 0.028, [(-1.45, [0.06, 0.17, 0.045], 0), (1.3, [0.05, 0.14, 0.04], 0), (0.7, [0.07, 0.06, 0.03], 0)]))
add('blazer', M, lambda F, n: blazer(F, n), **OPEN)
add('blazer_h', 'm_heavy', lambda F, n: blazer(F, n, seed=168), **OPEN)
add('blouson', M, lambda F, n: blouson(F, n), **OPEN)
add('leather', 'm_lean', lambda F, n: jacket(F, n, 0.92, 1.95, 0.022, open_=0.05, v=0.12, vw=0.08, lapel=0.07, lapel_len=0.24, peak=0.6, col=dict(height=0.04, flare=0.015, gap=0.7, fold=0.05),
                                             seed=170, folds=1.0, seams='top', tris=3500, shoulder=0.004, paint=paints(p_hem(F, 0.92, 0.04, False), p_pockets(F, [(0.1, 1.08, 0.02, 0.14), (-0.1, 1.08, 0.02, 0.14)], 0))), **OPEN)
add('sweater', M, lambda F, n: basic_top(F, n, 0.92, 1.95, 0.016, 1.0, 0.7, 0.8, 172, 3200, paints(p_cuffs(F), p_hem(F, 0.92, 0.06)), front=0.015))
add('turtleneck', M, lambda F, n: basic_top(F, n, 0.95, 1.95, 0.01, 0.6, 0.3, 0.5, 173, 3000, front=0.0, extra=[lambda g, F: collar(F, g, 0.045, 0.007, 0.002, 0.0, 0.0, thick=0.005)]))
add('waistcoat', M, lambda F, n: waistcoat(F, n), hide=False)
add('vest', M, lambda F, n: vest(F, n, 0.92, 0.026, 0.05, 0.08, 174, many=False, tris=2400, n_=256, paint=p_pockets(F, [(0.12, 1.05, 0.1, 0.12), (-0.12, 1.05, 0.1, 0.12)])), hide=False)
add('coverall', M, lambda F, n: onesie(F, n, 1.95, 1.95, 0.016, 176, 5000, paints(p_badge(F), p_pockets(F, [(-0.09, 1.3, 0.11, 0.12)], 0.03)), v=0.06, loose=0.6, baggy=0.01))
add('bodysuit', 'm_lean', lambda F, n: bodysuit(F, n, rise=0.03))
add('labcoat', M, lambda F, n: coat(F, n, hem_y=0.55, waist=1.06, ease=0.024, flare=0.05, gap=0.4, open_front=0.05, v=0.14, vw=0.08, lapel=0.06, lapel_len=0.26,
                                    col=dict(height=0.035, flare=0.01, gap=0.7, fold=0.04), seed=178, famp=0.01, tris=3200, rows=10, cols=40, sim=(5, 12),
                                    paint=p_pockets(F, [(0.11, 1.30, 0.1, 0.1)])), hide=arms_only)
add('longcoat', 'm_lean', lambda F, n: coat(F, n, hem_y=0.40, waist=1.06, ease=0.024, flare=0.07, gap=0.45, open_front=0.05, v=0.12, vw=0.08, lapel=0.07, lapel_len=0.28, peak=0.4,
                                            col=dict(height=0.045, flare=0.015, gap=0.7, fold=0.045), seed=179, famp=0.012, tris=3500, rows=12, cols=44, sim=(6, 14)), hide=arms_only)

# ================================================================== leads
add('s_shirt', 'm_lean', lambda F, n: shirt(F, n, 0.9, 1.95, 0.01, 180, tucked=True, v=0.0, camp=False, western=True, tris=3400))
add('s_vest', 'm_lean', lambda F, n: waistcoat(F, n, 0.95, 0.024, 181, fringe=True, open_=0.045, paint=p_grime(0.15, 3)), hide=False)
acc('bolo', 'm_lean', bolo)
add('s_jeans', 'm_lean', lambda F, n: slacks(F, n, 1.03, 1.98, 0.012, 182, crease=False, flare=0.012, tris=3000))
add('l_coat', 'm_heavy', lambda F, n: coat(F, n, hem_y=0.45, waist=1.06, ease=0.03, flare=0.06, gap=0.4, open_front=0.06, v=0.16, vw=0.09, lapel=0.08, col=dict(height=0.04, flare=0.012, gap=0.7, fold=0.045),
                                           seed=183, famp=0.01, tris=3500, rows=12, cols=44, sim=(6, 14), btn=3), hide=arms_only)
add('l_smoking', 'm_heavy', smoking)
add('l_shirt', 'm_heavy', lambda F, n: shirt(F, n, 0.9, 0.0, 0.008, 184, tucked=True, v=0.1, camp=False, pockets=0, tris=1600, n_=256))
acc('scarf', 'm_heavy', lambda F: scarf(F, 0.04))
add('q_suit', 'm_lean', lambda F, n: onesie(F, n, 1.95, 1.95, 0.008, 185, 5500, paints(p_shoulders(F, 1.40), p_pockets(F, [(0.09, 1.3, 0.09, 0.1), (-0.09, 1.3, 0.09, 0.1)])), v=0.14, loose=0.5, baggy=0.012))
add('q_jacket', 'm_lean', lambda F, n: blouson(F, n, 0.97, 0.036, 0.06, 186), **OPEN)
add('glove', 'm_lean', one_glove, nomap=True, hide=False, keep=True)
add('u_coverall', 'm_lean', lambda F, n: onesie(F, n, 1.95, 1.95, 0.014, 187, 5000, paints(p_badge(F), p_pockets(F, [(-0.09, 1.3, 0.11, 0.12)], 0.03)), v=0.1, loose=0.6, baggy=0.012))
add('t_shirt', M, lambda F, n: shirt(F, n, 0.9, 0.0, 0.008, 188, tucked=True, v=0.16, pockets=0, tris=1600, n_=256))
acc('chain', M, lambda F: necklace(F, 0.1, 0.0025, 0.008))
acc('garland', M, garland)
add('k_jacket', M, lambda F, n: blouson(F, n, 0.95, 0.016, 0.0, 193, paint=p_blocks(F)))
add('dance_top', M, lambda F, n: basic_top(F, n, 0.85, 1.6, ease_fn(0.03, 0.03, extra=lambda C: 0.05 * ss(0.5, 1.6, C['ta']) * ss(0.3, 0.7, C['arm'])), 1.0, 1.0, 1.0, 189, 3500, front=0.04, fall=0.03))
add('dance_pants', M, lambda F, n: pants(F, n, 1.02, 1.9, 0.03, 1.0, 0.02, 1.0, 1.0, 190, 3000, flare=0.03))
add('teen_shirt', 'm_teen', lambda F, n: shirt(F, n, 0.9, 1.95, 0.02, 191, camp=False, v=0.08, pockets=1, flap=0, tris=3000))
add('teen_jeans', 'm_teen', lambda F, n: pants(F, n, 1.02, 1.97, 0.016, 0.9, 0.05, 0.5, 0.8, 192, 2600))

# ================================================================== womenswear
Fm, Fl = 'f_avg', 'f_lean'
shi('f_shoes', 'mindfront_shoes_oxford_female', Fm, tris=1400, n=256, slots={2: 1, 3: 1}, contrast=0.5)
shi('f_flats', 'toigo_mj_cloth_shoes', Fm, keep=pick(0, 1), tris=1200, n=256, contrast=0.4, sub=True)
shi('f_ankle', 'toigo_ankle_boots_female', Fm, tris=1400, n=256, contrast=0.5)
shi('f_boots', 'punkduck_female_knee_boots', Fl, keep=pick(0, 1), tris=2000, n=256, sub=True, contrast=0.5)
shi('f_sneakers', 'shoes05', Fm, tris=1400, n=256, slots={2: 1, 3: 1}, contrast=0.6)
add('f_sandals', Fl, lambda F, n: sandals(F, n, 'strap'), hide=False, keep=True, nomap=True)
mhi('f_jeans', 'punkduck_female_tight_jeans', Fm, keep=main_only, tris=2600, contrast=0.5)
add('f_slacks', Fm, lambda F, n: pants(F, n, 1.05, 1.97, 0.012, 0.9, 0.05, 0.4, 0.6, 200, 2800, crease=True))
add('f_tights', Fl, lambda F, n: finish(F, n, [legs(F, 1.03, 1.97, 0.004, 0, 0, 0.2, 0.2, 201, 2400)], None, 201, 0.2, 256, 0.002, 'none'))
add('f_tee', Fm, lambda F, n: tee(F, n, 0.93, 0.55, 0.01, seed=202, tris=2600, front=0.04))
add('f_top', Fm, lambda F, n: basic_top(F, n, 0.95, 1.95, 0.01, 0.8, 0.4, 0.6, 203, 3000, paints(p_cuffs(F), p_hem(F, 0.95)), front=0.05))
add('f_inner', Fm, lambda F, n: basic_top(F, n, 0.98, 0.0, 0.006, 0.6, 0.3, 0.3, 204, 1600, n=256, front=0.05))
add('f_tank', Fl, lambda F, n: tank(F, n, 0.96, 0.007, 205, 2000, front=0.07))
add('f_bowlshirt', Fm, lambda F, n: shirt(F, n, 0.93, 0.6, 0.012, 206, cslot=2, pockets=0, tris=3000, paint=p_bowl(F, 0.06, 0.11)))
add('f_blouse', Fm, lambda F, n: shirt(F, n, 0.93, 1.95, 0.01, 207, tucked=True, camp=False, pockets=0, tris=3000))
add('f_skirt', Fm, lambda F, n: plain_skirt(F, n, 1.05, 0.50, True, ease=0.014, flare=0.03, seed=208, stiff=0.12, maxD=0.12), hide=False)
add('f_dress', Fm, lambda F, n: dress(F, n, 0.48, 1.08, 0.6, 0.01, 0.06, False, 209, front=0.05, folds=0.6, famp=0.01, follow=0.9, extra=[lambda g, F: collar(F, g, 0.025, 0.01, 0.006, 0.04, 0.5, slot=1, spread=0.7)]), hide=no_skirt)
add('f_apron', Fm, lambda F, n: apron(F, n, 0.64, 1.08, False, 0.06, 210), hide=False)
add('f_jacket', Fm, lambda F, n: blazer(F, n, 0.9, 0.022, 0.05, 211, 3200), **OPEN)
add('f_vest', Fm, lambda F, n: vest(F, n, 0.95, 0.024, 0.05, 0.07, 212, many=False, tris=2200, n_=256), hide=False)
add('f_bodysuit', Fl, lambda F, n: bodysuit(F, n, 0.4, 1.97, 213, p_bands(F, [1.05, 1.36], 0.04), 4500, front=0.06, back=0.06))
add('f_tutu', Fl, tutu, hide=False, keep=True)

# Maude
add('m_dress', Fl, lambda F, n: dress(F, n, 0.45, 1.08, 0.0, 0.008, 0.03, False, 220, front=0.03, folds=0.4, famp=0.005, skease=0.008, follow=0.9), hide=no_skirt)
add('m_coat', Fl, lambda F, n: coat(F, n, hem_y=0.42, waist=1.08, ease=0.028, flare=0.14, gap=0.5, open_front=0.06, v=0.12, vw=0.08, lapel=0.07, col=dict(height=0.04, flare=0.012, gap=0.7, fold=0.045),
                                    seed=221, famp=0.012, tris=3500, rows=12, cols=44, sim=(6, 14), btn=3), hide=arms_only)
add('m_robe', Fl, lambda F, n: robe(F, n, 0.12, 0.02, seed=222, sleeve=1.8, tris=3500, closed=True, flare=0.08, v=0.13), hide=lambda F, P: P[:, 1] > F.y(0.6))
add('m_work', Fl, lambda F, n: onesie(F, n, 1.5, 1.9, 0.012, 223, 5000, p_spatter(), v=0.06, belt_=False, loose=0.4))
acc('harness', Fl, lambda F: harness(F, 0.026))
add('m_valkyrie', Fl, valkyrie, hide=no_skirt)
add('m_cape', Fl, cape, hide=False, keep=True)
add('m_tee', Fl, lambda F, n: tee(F, n, 0.9, 0.7, 0.016, seed=224, tris=2800, front=0.04, loose=0.9))
# Bunny
add('b_swim', Fl, swimsuit)
add('b_sarong', Fl, sarong, hide=False)
add('b_dress', Fl, lambda F, n: dress(F, n, 0.5, 1.08, -0.02, 0.008, 0.12, True, 225, front=0.07, back=0.06, width=0.01, folds=0.6, famp=0.012), hide=no_skirt)

# ================================================================== headwear
hadd('cowboy', cowboy, hat=1)
hadd('fedora', fedora, hat=1)
hadd('sunhat', sunhat, hat=1)
hadd('beret', beret, hat=1)
hadd('cap', ballcap, hat=1)
hadd('peaked', peaked_cap, hat=1)
hadd('hairnet', hairnet)
hadd('cowl', cowl, hat=1)
hadd('horned', horned, hat=1)
hadd('pincrown', pin_crown)
