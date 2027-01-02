"""Every garment and accessory the cast wears. Slots of each garment take their colours from the costume."""
import numpy as np
from collars import *

ITEMS = {}


def add(name, body, fn, **opt): ITEMS[name] = ('wear', body, fn, opt)
def hadd(name, fn, **opt): ITEMS[name] = ('head', None, fn, opt)
def mhi(name, src, body='m', opt=None, **kw): add(name, body, lambda F, n: mh_item(F, n, src, **{'contrast': 0.5, **kw}), **(opt or {}))
def shoe_(name, src, body='m', **kw): add(name, body, lambda F, n: shoe(F, n, src, **{'tris': 1400, 'n': 256, 'contrast': 0.6, **kw}), hide='feet')
def acc(name, body, fn, **opt): add(name, body, lambda F, n: (fn(F), None), **{'hide': False, 'keep': 1, **opt})


def edits(*fs):
    def e(g, F):
        for f in fs: g = f(g, F) or g
        return g
    return e


# ------------------------------------------------------------------ shirts
def shirt_paint(F, sleeve=1.97):
    def p(B):
        placket(B, F)
        C = B.C
        if sleeve > 1.5: B.seam(np.where(B.main & (C['arm'] > 0.5), (C['ta'] - (sleeve - 0.17)) * 0.27, 1), 0.0015, 0.0012, 0.006)
    return p


def collared(F, hem, sleeve, ease, seed, tris, v=0.0, vw=0.045, folds=0.6, drape=0.8, loose=0.4, fall=0.15, field=None, N=None, off=0.004):
    """A shell cut to take a fitted collar."""
    N = N or neck(F.name)
    f = allf(neck_field(N, 0.012, v, vw), sleeves_f(sleeve, F), lambda C: above(F, C, hem), field)
    g = shell(F, f, ease if callable(ease) else ease_fn(ease), relax=12, drape=drape, loose=loose, fall=fall)
    g.W = smooth(g.W, g.A, 4)
    if folds:
        C = coords(g, F)
        add_folds(g, F, folds, seed, 0.5, np.where(C['arm'] > 0.5, ss(0.2, 0.7, C['ta']), ss(F.y(1.46), F.y(1.34), g.V[:, 1])))
    seat_neck(g, N, off)
    return g.decimate(tris), N


def sleeves_f(t, F): return (lambda C: sleeves(C, t)) if t > 0 else (lambda C: sleeveless(F, C, -t))


def shirt(F, n, sleeve=1.97, seed=4, v=0.0, hem=0.97, tucked=True, pockets=False, ease=0.009, folds=0.6, res=512, tie_=False, extra=(), paint=None):
    """slots: 0 cloth, 1 buttons, 2 tie"""
    g, N = collared(F, hem, 1.86 if sleeve > 1.8 else sleeve, ease_fn(ease, ease + (0.003 if sleeve > 1 else 0.008)), seed, 4000, v, 0.03, folds=folds, drape=0.8 if tucked else 0.95)
    if tucked: tuck(g, F, 1.03, 0.004)
    parts = [g, shirt_collar(N, g, gap=0.16 if not v else 0.32, spread=0.36 if not v else 0.25, point=0.028 if not v else 0.022)]
    if sleeve > 1.8: parts += [cuff(F, g, sd) for sd in 'LR']
    ys = np.arange(F.nk['c'][1] - (0.08 + v) * F.s, F.y(1.06 if tucked else hem + 0.04), -0.09 * F.s)
    if tie_: parts.append(necktie(F, N, g, 0.038, 1.05, 2))
    else: parts.append(buttons(g, [(0, y) for y in ys], 0.005 * F.s, 1))
    parts += [e(g, F) for e in extra]
    pt = [shirt_paint(F, sleeve), p_yoke(F, 1.41), paint]
    if pockets: pt.append(p_pockets(F, [(0.09, 1.29, 0.11, 0.13)] + ([(-0.09, 1.29, 0.11, 0.13)] if pockets == 2 else []), 0.03 if pockets == 2 else 0))
    return finish(F, n, parts, paints(*pt), seed, 1.0, res, 0.003, 'top')


def under_top(F, n, seed=8, v=0.0, col=True, ease=0.006, neck_=None, sleeve=0.25, hem=0.86, tie_=False):
    """The part of a shirt or knit that shows under a jacket. slots: 0 cloth, 1 buttons, 2 tie"""
    if col:
        g, N = collared(F, hem, sleeve, ease, seed, 2200, v, 0.03, folds=0.4, drape=0.6, loose=0.3)
        parts = [g, shirt_collar(N, g, 0.028, 0.036, 0.022, 0.16 if not v else 0.32, 0.3 if not v else 0.22, flare=0.006)]
        if tie_: parts.append(necktie(F, N, g, 0.036, 1.06, 2))
        else: parts.append(buttons(g, [(0, y) for y in np.arange(F.nk['c'][1] - (0.08 + v) * F.s, F.y(1.1), -0.09 * F.s)], 0.005 * F.s, 1))
        return finish(F, n, parts, lambda B: placket(B, F), seed, 0.8, 256, 0.003, 'top')
    g = top(F, hem, sleeve, ease, 0.6, 0.3, 0.4, seed, 2200, v=v, **(neck_ or {'front': 0.02}))
    return finish(F, n, [g, edge_trim(F, g, 0.012, 0, 0.002, lambda C: (C['arm'] < 0.3) & (C['y'] > F.y(1.3)))], None, seed, 0.8, 256, 0.003, 'top')


def blazer(F, n, seed=3, hem=0.82, open_=0.0, v=0.24, lapel=0.075, ease=0.02, btn=2, folds=0.8, res=512, **kw):
    """slots: 0 cloth, 1 trim, 2 buttons"""
    return jacket(F, n, hem, 1.96, ease, open_=open_, v=v, vw=0.075, col=dict(height=0.03, fold=0.035, gap=0.75, off=0.02, hug=0.6, spread=0.6), lapel=lapel, lapel_len=v + 0.04,
                  btn=btn, seed=seed, folds=folds, n=res, fall=0.08,
                  paint=paints(p_pockets(F, [(0.11, hem + 0.13, 0.13, 0.045), (-0.11, hem + 0.13, 0.13, 0.045)], 0), p_pockets(F, [(0.10, 1.33, 0.09, 0.018)], 0), kw.pop('paint', None)), **kw)


add('blazer', 'm', lambda F, n: blazer(F, n, open_=0.045, v=0.24, btn=2, folds=1.0))
add('shirt_in', 'm', lambda F, n: under_top(F, n, v=0.035))
add('trousers', 'm', lambda F, n: pants(F, n, crease=True, ease=0.012))
shoe_('shoes', 'shoes01', slots={2: 1, 3: 1})
