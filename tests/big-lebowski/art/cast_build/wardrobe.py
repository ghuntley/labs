"""Every garment and accessory in the cast's wardrobe."""
import numpy as np
from casual import *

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
# open outer layers hide only the arms inside their sleeves
arms_only = lambda F, P: np.abs(P[:, 0]) > F.J['upperArmL'][0] + 0.06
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

def necktie(F, n):
    g = top(F, 0.97, 0.0, 0.012, 0.6, 0.3, 0, 4, 2000, front=0.005)
    t, cl = tie(F, g, 0.44, 0.04)
    return t, None, cl

def belted(F, y=1.03, h=0.038, ease=0.022, pouches=()):
    b = belt(F, y, h, ease, None, True, 0, 1)
    return merge([b] + [ring_box(F, b, th, sz, sl) for th, sz, sl in pouches])


# ================================================================== the Dude
D = 'm_dude'
add('d_tee', D, lambda F, n: tee(F, n, 0.88, 0.6, 0.012, v=0.08, seed=101, paint=p_grime(0.12, 3)))
add('d_inner', D, lambda F, n: tee(F, n, 0.88, 0.0, 0.010, v=0.08, seed=102, tris=1800, paint=p_grime(0.12, 3)))
add('d_hoodie', D, lambda F, n: hoodie(F, n, 0.85, 0.024, 0.055, 0.085, 103), hide=arms_only)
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
