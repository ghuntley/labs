"""Every garment and accessory in the cast's wardrobe."""
import numpy as np
from pieces import *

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
item('neo_coat', 'm_lean', hide=no_skirt)(lambda F, n: tailored(F, n, waist=1.10, hem_y=0.16, ease=0.01, flare=0.17, gap=0.32, opening=0.10, seed=3, famp=0.016, nfolds=11))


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


item('morph_coat', 'm_bulk', hide=no_skirt)(lambda F, n: coat(F, n, hem_y=0.12, waist=1.06, ease=0.024, flare=0.16, gap=0.16, gap_top=0.01, shoulder=0.014,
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
