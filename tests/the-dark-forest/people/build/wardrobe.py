"""Every garment and accessory the cast wears. Slots of each garment take their colours from the costume."""
import numpy as np
from cut import *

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
    if hem > 0.95: tuck(g, F, 1.03, 0.004)
    return finish(F, n, [g, edge_trim(F, g, 0.012, 0, 0.002, lambda C: (C['arm'] < 0.3) & (C['y'] > F.y(1.3)))], None, seed, 0.8, 256, 0.003, 'top')




# ------------------------------------------------------------------ jackets
def leather(F, n, seed=11, hem=0.92, x0=0.045, ease=0.026, res=512):
    """A worn leather jacket hanging open. slots: 0 leather, 1 lining/trim, 2 metal."""
    fr = Front(F, 1.22, x0, 0.02, 0.0, hem, 1.2, flare=0.012)
    g = jshell(F, cutf_(F, fr, hem, 1.97), ease, 0.02, seed, 1.2, 5500, 0.004, 0.0, 0.06, N=fr.N, off=0.02, loose=0.9)
    parts = [g, fr.collar(g, 0.085, 0.03, 0.055, 'notch', 0.74, thick=0.008, roll=0.010, spread=0.6, lift=0.004)]
    parts += wrist(F, g, 1.97, 0.045, 0, 0.005, 0.007)
    parts += [flap_pocket(F, g, sg * 0.115, hem + 0.13, 0.12, 0.05, 0.04, body_=False, bslot=2) for sg in (1, -1)]
    parts.append(welt(F, g, 0.125, 1.27, 0.08, 0.010, 0.03, 2))
    # zip tape down the fronts
    S = front_surf(g)
    for sg in (1, -1):
        parts.append(patch(S, lambda U, V, sg=sg: (sg * (fr.x(lerp(fr.yb, F.y(hem) + 0.01, V)) + 0.002 + U * 0.008), lerp(fr.yb, F.y(hem) + 0.01, V)), 2, 12, 0.004, 0.003, src=g, slot=2))
    def p(B):
        C = B.C; x, y, z = B.P.T; m = torm(B); w = max(0.0015, B.texel)
        B.seam(np.where(m, y - F.y(1.385) + C['ax'] * 0.15, 1), w, 0.002, 0.008, along=x)
        B.seam(np.where(m, y - F.y(hem) - 0.05, 1), w, 0.002, 0.008, along=x)
        B.seam(np.where(m & (y < F.y(1.38)), C['ax'] - 0.13 * F.s, 1), w, 0.0016, 0.007, along=y)
        B.shade *= 0.85 + 0.3 * fbm3(B.P, 9, 3, seed)
    return finish(F, n, parts, paints(p, p_collar(F)), seed, 1.5, res, 0.007, 'top', cavity=0.5)


def casual(F, n, seed=12, hem=0.93, x0=0.0, ease=0.022, col='stand', band_=True, pockets=2, res=512, folds=1.0, extra=(), paint=None, tslot=0, thick=0.006):
    """A zipped casual jacket. slots: 0 cloth, 1 trim, 2 metal."""
    N = neck(F.name)
    if x0:
        fr = Front(F, 1.28, x0, 0.018, 0.0, hem, 1.2, flare=0.01)
        g = jshell(F, cutf_(F, fr, hem, 1.96), ease, None, seed, folds, 4500, 0.003, 0.0, 0.08, N=N, off=0.018, loose=0.8)
        c = fr.collar(g, 0.06, 0.03, 0.05, 'plain', 0.7, thick=0.007, spread=0.6)
    else:
        g = jshell(F, cutf_(F, neck_field(N, 0.012), hem, 1.96), ease, None, seed, folds, 4500, 0.003, 0.0, 0.08, N=N, off=0.012, loose=0.8)
        c = stand_collar(N, g, 0.04, 0.014, 0.06, 0.006, thick=0.007) if col == 'stand' else shirt_collar(N, g, 0.03, 0.05, 0.02, 0.12, 0.3, 0.014, thick=0.006, flare=0.02)
    parts = [g, c] + wrist(F, g, 1.96, 0.05, tslot, 0.004, 0.006)
    if band_ and not x0: parts.append(belt(F, hem + 0.025, 0.05 * F.s, 0.006, g, False, tslot))
    if not x0: parts.append(zip_pull(F, g, 0.0, N.c[1] - 0.04))
    if pockets == 4: parts += [flap_pocket(F, g, sg * 0.095, 1.30, 0.11, 0.12, 0.04, bslot=2) for sg in (1, -1)] + [flap_pocket(F, g, sg * 0.105, hem + 0.11, 0.13, 0.14, 0.045, bslot=2) for sg in (1, -1)]
    elif pockets: parts += [welt(F, g, sg * 0.11, hem + 0.15, 0.12, 0.014, 0.07) for sg in (1, -1)]
    parts += [e(g, F) for e in extra]
    return finish(F, n, parts, paints(None if x0 else p_zip(F, hem), p_yoke(F, 1.39), p_collar(F), paint), seed, folds * 1.2, res, thick, 'top')


def uniform(F, n, seed=21, hem=0.84, stripes=2, rings=0, bars=1, emblem='star', res=512, double=False, ease=0.02):
    """Service dress of the Crisis Era. slots: 0 cloth, 1 boards, 2 metal, 3 cuffs, 4 ribbons."""
    def ex(g, F):
        o = [board(F, g, 0.042, 0.10, 1, stripes=stripes, sslot=2, stud=2)]
        o += [flap_pocket(F, g, sg * 0.105, hem + 0.14, 0.14, 0.05, 0.05, body_=False, point=0.008) for sg in (1, -1)]
        if not double: o += [flap_pocket(F, g, sg * 0.10, 1.285, 0.10, 0.11, 0.035, bslot=2, point=0.012) for sg in (1, -1)]
        o.append(pin(F, g, -0.105, 1.365, 0.017, 2, emblem))
        if bars: o.append(ribbons(F, g, 0.105, 1.355, 4, 2, bars))
        if rings: o.append(sleeve_rings(F, g, rings, 1.80, 2))
        return merge(o)
    return sack(F, n, hem, 1.22, 0.0, 0.0 if double else 0.025, ease, 0.08, 'peak' if double else 'notch', 3 if double else 4, seed, 0.5, res, [ex], pockets=False, double=double, shoulder=0.01)


def tunic(F, n, seed=22, hem=0.86, ease=0.02, stripes=2, res=512, btn=5, pockets=True, emblem='star', colh=0.042, belt_=False, extra=()):
    """A closed tunic with a standing collar. slots: 0 cloth, 1 boards and tabs, 2 metal."""
    N = neck(F.name)
    g = jshell(F, cutf_(F, neck_field(N, 0.012), hem, 1.96), ease, None, seed, 0.5, 5000, 0.010, 0.004, 0.05, N=N, off=0.01, extra=lambda C: 0.012 * ss(F.y(1.1), F.y(0.86), C['y']) * (C['arm'] < 0.3))
    c = stand_collar(N, g, colh, 0.012, 0.05, 0.002, 0.0, 0.12, thick=0.006)
    parts = [g, c, board(F, g, 0.042, 0.10, 1, stripes=stripes, sslot=2, stud=2)]
    parts += [attach(t, c) for t in collar_tabs(F, N, colh * 0.5, 0.0145, 0.62, 1, (0.026, 0.013))]
    parts.append(button_row(F, g, 0.0, N.c[1] - 0.07 * F.s, F.y(hem) + 0.12 * F.s, btn, 0.010))
    if pockets: parts += [flap_pocket(F, g, sg * 0.095, 1.29, 0.11, 0.12, 0.04, bslot=2, point=0.012) for sg in (1, -1)] + [flap_pocket(F, g, sg * 0.105, hem + 0.12, 0.14, 0.14, 0.045, bslot=2) for sg in (1, -1)]
    if emblem: parts.append(pin(F, g, 0.095, 1.385, 0.018, 2, emblem))
    if belt_: parts.append(belt(F, 1.05, 0.05 * F.s, 0.008, g, True, 1, 2))
    parts += [e(g, F) for e in extra]
    p = lambda B: B.seam(np.where(frontm(B, F), B.P[:, 0] - 0.016 * F.s, 1.0), max(0.0015, B.texel), 0.0018, 0.008, along=B.P[:, 1])
    return finish(F, n, parts, paints(p, p_cuffs(F, 1.78, False)), seed, 0.7, res, 0.005, 'tailored')


# ------------------------------------------------------------------ two centuries on
def onepiece(F, ease=0.008, arm=None, leg=None, seed=1, folds=0.4, tris=7000, sleeve=1.96, length=1.9, drape=0.5, loose=0.3, off=0.008, extra=None, hang_=0.4, field=None):
    N = neck(F.name)
    f = allf(neck_field(N, 0.012), lambda C: sleeves(C, sleeve), lambda C: np.where(C['leg'] > 0.3, (length - C['tl']) * 0.42, 1.0), field)
    ez = ease_fn(ease, arm if arm is not None else ease * 0.8, leg if leg is not None else ease, extra)
    g = shell(F, f, ez, relax=10, drape=drape, loose=loose, fall=0.25, legs=hang_, leg_fall=0.1)
    g.W = smooth(g.W, g.A, 3)
    if folds:
        C = coords(g, F); add_folds(g, F, folds, seed, 0.6, np.where(C['arm'] > 0.5, ss(0.2, 0.7, C['ta']), ss(F.y(1.46), F.y(1.34), g.V[:, 1])))
    seat_neck(g, N, off, 0.008)
    return g.decimate(tris), N


def fleet(F, n, seed=31, rank=2, res=512, tris=7000, coat_=False):
    """The close uniform of the fleets. slots: 0 cloth, 1 panels, 2 boards, 3 lamps, 4 metal."""
    s = F.s
    g, N = onepiece(F, 0.009, 0.007, 0.009, seed, 0.35, tris, extra=lambda C: 0.004 * np.exp(-(C['ta'] / 0.3) ** 2) * ss(F.y(1.40), F.y(1.47), C['y']))
    c = stand_collar(N, g, 0.034, 0.010, 0.10, 0.003, 0.25, 0.2, thick=0.005)
    parts = [g, c, board(F, g, 0.04, 0.095, 2, 0.004, 0.0, stripes=rank, sslot=3, thick=0.005)]
    parts.append(pin(F, g, 0.10, 1.37, 0.02, 4, 'star', 0.005))
    parts.append(pin(F, g, -0.10, 1.37, 0.012, 3, 'bar'))
    parts += [attach(t, c) for t in collar_tabs(F, N, 0.016, 0.0125, 0.7, 3, (0.018, 0.006))]
    parts.append(belt(F, 1.05, 0.035 * s, 0.006, g, True, 1, 4))
    parts += wrist(F, g, 1.96, 0.06, 1, 0.003, 0.004)
    parts += [limb_over(F, g, sd, 'arm', 1.70, 0.008 * s, 0.004, 3, 0.003) for sd in 'LR']
    # an asymmetric closure running from the collar across the chest
    S = front_surf(g); y0 = N.c[1] - 0.03 * s
    line = lambda y: (0.0 + 0.07 * ss(y0, F.y(1.30), y) - 0.07 * ss(F.y(1.25), F.y(1.07), y)) * s
    parts.append(patch(S, lambda U, V: (line(lerp(y0, F.y(1.07), V)) + (U - 0.5) * 0.012 * s, lerp(y0, F.y(1.07), V)), 2, 20, 0.003, 0.003, src=g, slot=1))
    def p(B):
        C = B.C; x, y, z = B.P.T; w = max(0.0015, B.texel); tor = B.main & (C['arm'] < 0.4)
        # side panels sweeping from under the arm down the leg
        d = C['ax'] - (0.105 + 0.05 * ss(F.y(1.1), F.y(1.35), y) - 0.02 * ss(F.y(1.3), F.y(1.42), y)) * s
        lg = B.main & (C['leg'] > 0.5) & (y < F.y(0.95))
        dl = (0.55 - np.abs(C['al'] - 1.57)) * 0.07
        pan = np.where(y > F.y(0.95), d, dl) ; pan = np.where(B.main & (C['arm'] < 0.4), pan, -1)
        B.mask = np.maximum(B.mask, ss(-0.002, 0.002, pan))
        B.seam(np.where(B.main & (C['arm'] < 0.4), pan, 1), w, 0.0015, 0.0)
        B.seam(np.where(tor, y - F.y(1.42) + C['ax'] * 0.25, 1), w, 0.0012, 0.0)
        B.seam(np.where(lg, (C['tl'] - 0.85 - 0.1 * np.cos(C['al'])) * 0.42, 1), w, 0.0012, 0.0)
        B.seam(np.where(armm(B), (C['ta'] - 0.55) * 0.27, 1), w, 0.0012, 0.0)
        B.mask = np.maximum(B.mask, armm(B) * ss(0.5, 0.45, np.abs(C['aa'] + 1.57)) * ss(0.5, 0.6, C['ta']))
    return finish(F, n, parts, p, seed, 0.6, res, 0.004, 'suit')


def future(F, n, seed=41, res=512, tris=6000, ease=0.011, colh=0.03, kind=0):
    """Self-fitting clothes of the underground cities. slots: 0 cloth, 1 trim, 2 lit seams."""
    s = F.s
    g, N = onepiece(F, ease, ease * 0.8, ease, seed, 0.45, tris, drape=0.7, loose=0.4, hang_=0.6)
    parts = [g, stand_collar(N, g, colh, 0.010, 0.0 if kind else 0.25, 0.004, 0.3, 0.3, slot=1, thick=0.005)]
    parts += wrist(F, g, 1.96, 0.03, 1, 0.003, 0.004)
    parts.append(belt(F, 1.06, 0.012 * s, 0.005, g, False, 2))
    def p(B):
        C = B.C; x, y, z = B.P.T; w = max(0.0015, B.texel); tor = B.main & (C['arm'] < 0.4) & (y > F.y(0.9))
        d = (y - F.y(1.36) - (0.5 if kind else -0.4) * (x if kind else C['ax']))
        B.seam(np.where(tor, d, 1), w, 0.0014, 0.0)
        B.mask = np.maximum(B.mask, tor * ss(0.0, 0.004, d))
        B.mask = np.maximum(B.mask, B.main * (C['leg'] > 0.5) * ss(F.y(0.95), F.y(0.9), y) * (0.0 if kind else 1.0))
        B.seam(np.where(B.main & (C['leg'] > 0.5), (np.abs(C['al'] - 1.2 - 0.4 * np.sin(C['tl'] * 3))) * 0.07, 1), w, 0.0012, 0.0)
    return finish(F, n, parts, p, seed, 0.6, res, 0.004, 'suit')


def police(F, n, seed=45):
    """slots: 0 cloth, 1 trim, 2 metal, 3 lamps."""
    g, N = onepiece(F, 0.011, 0.009, 0.011, seed, 0.45, 6500, drape=0.7, hang_=0.6)
    c = stand_collar(N, g, 0.036, 0.011, 0.12, 0.004, 0.2, 0.2, slot=1, thick=0.005)
    b = belt(F, 1.04, 0.045 * F.s, 0.008, g, True, 1, 2)
    parts = [g, c, b, board(F, g, 0.042, 0.10, 1, stripes=1, sslot=3), pin(F, g, 0.10, 1.36, 0.02, 2, 'five'), pin(F, g, -0.10, 1.36, 0.012, 3, 'bar')]
    parts += [ring_box(F, b, a, [0.05, 0.07, 0.03], 1) for a in (1.2, -1.2, 2.2)]
    parts += wrist(F, g, 1.96, 0.05, 1, 0.003, 0.004)
    parts += [limb_over(F, g, sd, 'arm', 0.5, 0.02, 0.004, 3, 0.003) for sd in 'LR']
    def p(B):
        C = B.C; y = B.P[:, 1]; tor = B.main & (C['arm'] < 0.4)
        B.mask = np.maximum(B.mask, tor * ss(0, 0.004, y - F.y(1.41) + C['ax'] * 0.3))
        B.mask = np.maximum(B.mask, B.main * (C['leg'] > 0.5) * ss(0.16, 0.12, np.abs(C['al'] - 1.57)))
    return finish(F, n, parts, paints(p, p_zip(F, 1.06)), seed, 0.6, 512, 0.004, 'suit')


def medic(F, n, seed=46, hem=0.80, sleeve=1.9):
    """A nurse's tunic. slots: 0 cloth, 1 trim, 2 lamp."""
    N = neck(F.name)
    g = jshell(F, cutf_(F, neck_field(N, 0.012), hem, sleeve), 0.012, 0.009, seed, 0.4, 4500, 0.002, 0.0, 0.1, 0.9, 0.5, N, 0.008)
    parts = [g, stand_collar(N, g, 0.026, 0.010, 0.3, 0.004, 0.3, 0.4, slot=1), pin(F, g, 0.09, 1.40, 0.01, 2, 'disc')]
    parts += wrist(F, g, sleeve, 0.025, 1, 0.003, 0.004)
    def p(B):
        x, y, z = B.P.T; m = frontm(B, F)
        B.seam(np.where(m, x - 0.06 * F.s * ss(F.y(1.5), F.y(1.38), y), 1), 0.002, 0.0015, 0.0)
        B.mask = np.maximum(B.mask, torm(B) * ss(0.0, 0.004, F.y(hem) + 0.02 - y))
    return finish(F, n, parts, paints(p, p_pockets(F, [(0.1, hem + 0.14, 0.11, 0.12), (-0.1, hem + 0.14, 0.11, 0.12)], 0)), seed, 0.6, 512, 0.004, 'top')


# ------------------------------------------------------------------ knitwear and shirts
def sweater(F, n, seed=51, hem=0.93, ease=0.014, neckk='crew', sleeve=1.94, res=512, folds=0.8, paint=None, tris=4000, loose=0.6):
    """slots: 0 knit, 1 ribbing."""
    N = neck(F.name)
    if neckk == 'turtle':
        g, N = collared(F, hem, sleeve, ease_fn(ease, ease * 0.8), seed, tris, folds=folds, drape=0.9, loose=loose, fall=0.1, off=0.008)
        c = stand_collar(N, g, 0.05, 0.012, 0.0, 0.004, slot=1, thick=0.008)
        # a soft roll where the neck folds over
        A = np.linspace(0, 2 * np.pi, 40, endpoint=False)
        roll = tube(N.at(N.base(A) + 0.022 * F.s, A, 0.016 * F.s), 0.011 * F.s, 8, closed=True, flat=1.5, up=N.up, slot=1)
        c = c + bind(roll, c)
    else:
        g = top(F, hem, sleeve, ease_fn(ease, ease * 0.8), 0.9, loose, folds, seed, tris, fall=0.1, front=0.02 if neckk == 'crew' else 0.0, v=0.13 if neckk == 'v' else 0.0, vw=0.07)
        bridge(g, F)
        c = edge_trim(F, g, 0.018 * F.s, 1, 0.003, lambda C: (C['arm'] < 0.3) & (C['y'] > F.y(1.25)), 0.004)
    parts = [g, c] + (wrist(F, g, sleeve, 0.05, 1, 0.002, 0.005) if sleeve > 1.2 else [])
    parts.append(edge_trim(F, g, 0.05 * F.s, 1, 0.003, lambda C: (C['arm'] < 0.3) & (C['y'] < F.y(hem) + 0.04), 0.004))
    def p(B):
        k = B.slot == 1; C = B.C
        ribbing(B, k, np.where(C['arm'] > 0.5, C['aa'] * 0.04, C['th'] * 0.12), 0.01)
    return finish(F, n, parts, paints(p, paint), seed, 1.0, res, 0.005, 'top')


def cardigan(F, n, seed=52, hem=0.88, x0=0.0, ease=0.022):
    """slots: 0 knit, 1 ribbing, 2 buttons."""
    return jacket(F, n, hem, 1.93, ease, open_=x0, v=0.2, vw=0.08, seed=seed, folds=1.0, seams='top', trim=0.03, cuff=0.05, shoulder=0.0, btn=0 if x0 else 4, fall=0.06, loose=0.9,
                  paint=paints(p_hem(F, hem, 0.05), p_pockets(F, [(0.1, hem + 0.13, 0.11, 0.11), (-0.1, hem + 0.13, 0.11, 0.11)], 0)), tris=4000)


def trousers(F, n, seed=1, ease=0.012, belted=False, length=1.97, **kw):
    """slots: 0 cloth, 1 belt, 2 buckle."""
    ex = [lambda g, F: waist_belt(F, g, 1, 2, 0, 1.012)] if belted else []
    return pants(F, n, kw.pop('waist', 1.03), length, ease, seed=seed, extra=ex, **{'crease': True, **kw})


def pyjama(F, n, seed=55):
    return shirt(F, n, 1.95, seed, 0.05, 0.88, False, True, 0.014, 0.9, paint=p_stripes(F, 0.03, 0.3, 0, True))


# ------------------------------------------------------------------ long things
def scarf(F, gap=0.03, drop=0.42, w=0.11, seed=3):
    """A knitted scarf wound once round the neck with both ends hanging in front."""
    N = neck(F.name); s = F.s; rng = np.random.default_rng(seed)
    A = np.linspace(0, 2 * np.pi, 44, endpoint=False)
    out = []
    for i, (h, o, r) in enumerate(((-0.012, 0.026, 0.016), (0.012, 0.020, 0.014))):
        wob = 0.008 * np.sin(A + i * 2.5) + 0.003 * np.sin(A * 5 + i)
        P = N.at(N.base(A) + (h + wob - 0.012 * np.maximum(np.cos(A), 0)) * s, A, (o + gap * 0.25 + 0.003 * np.sin(A * 3 + i)) * s)
        out.append(tube(P, r * s * (1 + 0.2 * np.sin(A * 3 + i * 1.7)), 10, closed=True, flat=1.5, up=N.up))
    ring = merge(out); ring.W = smooth(collar_weights(F.weights(ring.V, 8), 0.25), ring.A, 4)
    ends = []
    for sg, L, dx in ((1, drop, 0.035), (-1, drop * 0.8, 0.03)):
        st = N.at(np.array([N.base(0.4) - 0.02]), np.array([sg * 0.4]), 0.036 * s)[0]
        v = np.linspace(0, 1, 18); ys = st[1] - v * L * s; xs = st[0] + sg * dx * s * v ** 0.8 + 0.008 * np.sin(v * 5 + sg)
        u = np.linspace(-1, 1, 7); wid = w * s / 2 * lerp(0.6, 1.0, ss(0, 0.3, v))
        X = xs[:, None] + u[None] * wid[:, None]; Y = ys[:, None] + 0.01 * u[None] * v[:, None] * sg
        Z = np.max([on_surface(F.mS, np.stack([(xs + k * wid), ys], 1), 0.0)[0][:, 2] for k in (-1, 0, 1)], 0) + gap * s + 0.012
        Z = ndimage.gaussian_filter1d(ndimage.maximum_filter1d(Z, 3), 1.2, mode='nearest')
        for i in range(1, len(Z)): Z[i] = max(Z[i], Z[i - 1] - 0.006)
        Z = lerp(st[2], np.maximum(Z, 0), ss(0, 0.25, v)) + (0.008 if sg > 0 else 0)
        fold = 0.006 * np.sin(u[None] * 4 + v[:, None] * 3 + sg) * (0.5 + v[:, None])
        e = grid(np.stack([X, Y, Z[:, None] + fold], -1))
        if fnormals(e.V, e.T)[:, 2].mean() < 0: e.flip()
        e.va['sway'] = e.va['gv'] * 0.8
        e = solidify(e, 0.008 * s); e.W = smooth(collar_weights(F.weights(e.V, 8), 0.2), e.A, 4)
        ends.append(e)
    return merge([ring] + ends)


def robe(F, n, seed=61, bot=0.10, ease=0.02, wide=0.07, v=0.16, sash=0.08, trim=0.045, ragged_=0.0, flare=0.10, paint=None, res=512, sleeve=1.9, panel=False):
    """A cross-collared robe to the ankles. slots: 0 cloth, 1 trim, 2 sash, 3 under-collar."""
    s = F.s; waist = 1.08; N = neck(F.name)
    ez = ease_fn(ease, ease, extra=lambda C: wide * ss(0.5, sleeve, C['ta']) * ss(0.3, 0.7, C['arm']))
    up = top(F, waist, sleeve, ez, 1.0, 0.8, 0.7, seed, 5000, fall=0.08, front=0.0, v=v, vw=0.07)
    C = coords(up, F); hk = ss(0.6, sleeve, C['ta']) * ss(0.4, 0.8, C['arm'])
    up.V[:, 1] -= wide * 1.3 * hk * ss(0.2, -1.0, up.N[:, 1])
    level_hem(up, F, waist)
    S = front_surf(up); nk = F.nk['c'][1]; yb = nk - v * s - 0.03 * s
    parts = [up]
    for sg, off, sl, inset in ((1, 0.005, 3, -0.012), (1, 0.010, 1, 0.0), (-1, 0.007, 1, 0.0)):
        yend = F.y(waist + 0.01) if sg > 0 else yb - 0.02
        def ol(U, V, sg=sg, yend=yend, inset=inset):
            y = lerp(nk - 0.01, yend, V); t = (nk - 0.01 - y) / (nk - 0.01 - yb)
            return sg * 0.072 * s * (1 - t) + sg * (inset + U * trim) * s, y
        parts.append(patch(S, ol, 4, 20, off, 0.005, src=up, slot=sl))
    parts.append(stand_collar(N, up, 0.022, 0.012, 0.75, 0.008, slot=1, thick=0.006))
    parts.append(stand_collar(N, up, 0.032, 0.007, 0.7, 0.004, slot=3, thick=0.004))
    parts.append(edge_trim(F, up, 0.05 * s, 1, 0.004, lambda C: C['arm'] > 0.5, 0.005))
    hl = (lambda th: ragged_ * (np.sin(th * 7 + seed) * 0.6 + np.sin(th * 13 + 1) * 0.4 + np.abs(np.sin(th * 23)) * 0.8)) if ragged_ else None
    sk, cl = hang_skirt(F, waist, bot, up, True, ease + 0.006, flare, rows=18, cols=56, folds=11, famp=0.016, seed=seed, hemline=hl)
    isk = len(parts); parts.append(sk)
    parts.append(over_skirt(sk, -np.pi, np.pi, sash / (waist - bot), 0.012, 2, 5, 48))
    if not ragged_: parts.append(over_skirt(sk, -np.pi, np.pi, 1.0, 0.006, 1, 3, 56, v0=0.93))
    if panel: parts.append(over_skirt(sk, -0.35, 0.35, 0.85, lambda th, vv: 0.02 + 0.01 * vv, 1, 14, 8, v0=0.05))
    else:
        for a, ln in ((0.1, 0.4), (0.3, 0.32)): parts.append(over_skirt(sk, a, a + 0.16, ln, lambda th, vv: 0.02 + 0.008 * vv, 2, 10, 4, v0=0.04, a1b=(a + 0.05, a + 0.21)))
    def p(B):
        x, y, z = B.P.T; th = np.arctan2(x, z)
        skirt_paint(B, F, B.pid == isk, F.y(waist) - F.y(bot), seed, 1.0, False, ())
        B.seam(np.where(B.pid == isk, (th + 0.45 - 0.25 * B.gv) * 0.2, 1.0), max(0.0015, B.texel), 0.0025, 0.0)
        B.h += (B.pid == isk + 1) * 0.002 * np.sin(B.gv * 18)
    g, mp = finish(F, n, parts, paints(p, paint), seed, 1.0, res, 0.005, 'top')
    return g, mp, cl


def toga(F, n, seed=64):
    """A Greek himation over a chiton. slots: 0 mantle, 1 chiton, 2 border."""
    s = F.s; waist, bot = 1.06, 0.14
    up = top(F, waist, 0.55, 0.016, 1.0, 0.8, 0.9, seed, 3500, fall=0.08, front=0.03); up.set(1); level_hem(up, F, waist)
    # the mantle crosses from the left shoulder to the right hip
    cutl = lambda C: (C['x'] * 1.1 + 0.10 * s) - (C['y'] - F.y(1.25))
    m = top(F, waist, -0.0, 0.03, 1.0, 0.9, 1.0, seed + 1, 3500, field=cutl, fall=0.06, front=0.0)
    level_hem(m, F, waist)
    sk, cl = hang_skirt(F, waist, bot, up, True, 0.02, 0.07, rows=16, cols=52, folds=12, famp=0.016, seed=seed, slot=1)
    ov = over_skirt(sk, -2.6, 2.9, 0.8, lambda th, vv: 0.02 + 0.01 * vv, 0, 14, 44, join=torso_pts(m, F), lift=lambda U, V: 0.18 * s * V * (U - 0.3))
    bd = over_skirt(sk, -2.6, 2.9, 0.8, lambda th, vv: 0.026 + 0.01 * vv, 2, 3, 44, v0=0.74, join=torso_pts(m, F), lift=lambda U, V: 0.18 * s * (0.74 + 0.06 * V) / 0.8 * (U - 0.3))
    tr = edge_trim(F, m, 0.05, 0, 0.008, lambda C: C['y'] > F.y(waist) + 0.05, 0.012)
    def p(B):
        x, y, z = B.P.T
        skirt_paint(B, F, B.pid == 2, 0.9, seed, 1.0, False, ()); skirt_paint(B, F, B.pid == 3, 0.8, seed + 2, 1.2, True, ())
        k = (B.slot != 1) & (B.pid != 2); B.h += k * 0.004 * np.sin((x * 0.8 - y) * 90 + 3 * fbm3(B.P, 5, 2, 1))
    g, mp = finish(F, n, [m, up, sk, ov, bd, tr], p, seed, 1.0, 512, 0.005, 'none')
    return g, mp, cl


def frock(F, n, seed=66):
    """An eighteenth-century frock coat over a long waistcoat, with a cravat. slots: 0 coat, 1 waistcoat, 2 buttons, 3 linen."""
    s = F.s; waist = 1.04; N = neck(F.name)
    inner = jshell(F, cutf_(F, neck_field(N, 0.012), waist, 0.2), 0.008, None, seed, 0.3, 2000, 0, 0, 0.1, N=N, off=0.006); inner.set(1); level_hem(inner, F, waist)
    ow = 0.06
    up = jshell(F, cutf_(F, allf(neck_field(N, 0.0), opening(F, ow)), waist, 1.9), 0.024, None, seed, 0.5, 4000, 0.006, 0.012, 0.1, N=N, off=0.016); level_hem(up, F, waist)
    sk, cl = hang_skirt(F, waist, 0.55, up, True, 0.03, 0.10, rows=12, cols=48, folds=8, famp=0.016, seed=seed, gap=0.75, gap_top=0.42, shape=lambda th, v: 0.5 + np.abs(np.sin(th)))
    sk2, _ = hang_skirt(F, waist, 0.80, inner, True, 0.012, 0.02, rows=6, cols=16, famp=0.003, seed=seed, arc=(-0.8, 0.8), slot=1)
    sk2.va['cv'] *= 0.5
    kc = N.at(np.array([N.base(0.0)]), np.array([0.0]), 0.02)[0]
    crav = [attach(ellipsoid(kc + [0, 0.005, 0], np.array([0.022, 0.018, 0.014]), 10, 6, slot=3), inner)]
    crav += [patch(front_surf(inner), lambda U, V, i=i: ((U - 0.5) * (0.03 + 0.05 * V) * s, lerp(kc[1] - 0.01 - i * 0.03, kc[1] - 0.07 - i * 0.035, V)), 8, 5, 0.016 - i * 0.005, 0.004, src=inner, slot=3,
                   lift=lambda U, V: 0.004 * np.sin(U * 18) * V) for i in range(3)]
    parts = [up, cull_under(inner, up, 0.04, 0.1), stand_collar(N, inner, 0.04, 0.012, 0, 0.002, slot=3, thick=0.006), *crav,
             button_row(F, inner, 0, F.y(1.36), F.y(1.08), 6, 0.007), button_row(F, up, ow + 0.02, F.y(1.40), F.y(1.08), 6, 0.011), button_row(F, up, -ow - 0.02, F.y(1.40), F.y(1.08), 6, 0.011)]
    parts += wrist(F, up, 1.9, 0.11, 0, 0.012, 0.01) + shirt_cuffs(F, up, 1.9)
    parts += [sk, sk2]
    def p(B):
        skirt_paint(B, F, B.pid == len(parts) - 2, 0.5, seed, 0.8, True)
    g, mp = finish(F, n, parts, p, seed, 0.7, 512, 0.005, 'tailored')
    return g, mp, cl


def rags(F, n, seed=71, hem=0.88, sleeve=1.92, ease=0.016, front=0.04):
    rag = ragged(F, 0.02, 18, seed)
    base = top_field(F, hem, sleeve, front=front, width=0.01)
    g = shell(F, lambda C: base(C) + rag(C) * (C['y'] < F.y(1.3)), ease_fn(ease, ease * 0.9), relax=14, drape=1.0, loose=0.7, fall=0.08)
    g.W = smooth(g.W, g.A, 4); add_folds(g, F, 1.1, seed, 0.5); g = g.decimate(4000)
    return finish(F, n, [g], paints(p_grime(0.25, seed), p_cuffs(F, sleeve - 0.2)), seed, 1.3, 512, 0.005, 'top')


def fray(amp, seed=0): return lambda th: amp * (np.sin(th * 5 + seed) * 0.5 + np.sin(th * 11 + 1.3) * 0.35 + np.sin(th * 19 + 2) * 0.25)


def _breeches(F):
    g = legs(F, 1.03, 1.97, lambda C: 0.012 * ss(1.25, 1.1, C['tl']) + 0.003, 0.3, 0.2, 0.3, 0.5, 5, 3000)
    g.slot[coords(g, F)['tl'][g.T].mean(1) > 1.15] = 1
    return g


# ------------------------------------------------------------------ the wardrobe
no_skirt = lambda F, P: P[:, 1] > F.y(0.95)
shoe_('shoes', 'shoes01', slots={2: 1, 3: 1})
shoe_('boots', 'toigo_ankle_boots_male')
shoe_('sneakers', 'shoes05')
shoe_('shoes2', 'shoes03')
shoe_('f_flats', 'toigo_flats', 'f')
shoe_('f_boots', 'toigo_ankle_boots_female', 'f')
shoe_('f_shoes', 'shoes04', 'f')
shoe_('slippers', 'toigo_mj_cloth_shoes', keep=pick(0, 1), sub=True)

add('blazer', 'm', lambda F, n: sack(F, n, 0.82, 1.20, 0.04, 0.0, 0.02, 0.08, btn=2, seed=3, folds=1.0, flare=0.015, shoulder=0.004, fall=0.07))
add('shirt_in', 'm', lambda F, n: under_top(F, n, v=0.035))
add('tie_in', 'm', lambda F, n: under_top(F, n, tie_=True))
add('knit_in', 'm', lambda F, n: under_top(F, n, col=False))
add('trousers', 'm', lambda F, n: trousers(F, n))
add('slacks', 'm', lambda F, n: trousers(F, n, 2, 0.014, True, crease=False, folds=0.9))
add('suit', 'm', lambda F, n: sack(F, n, seed=4, folds=0.5))
add('suit_worn', 'm', lambda F, n: sack(F, n, 0.80, 1.17, 0.0, 0.04, 0.03, 0.085, seed=5, folds=1.4, shoulder=0.012, fall=0.05, paint=p_grime(0.15, 5)))
add('leather', 'm_bulk', leather)
add('tee_in', 'm_bulk', lambda F, n: under_top(F, n, col=False, neck_={'front': 0.025}, hem=0.97, ease=0.008))
add('navy', 'm', lambda F, n: uniform(F, n, 21, stripes=3, rings=3, emblem='five'))
add('spaceforce', 'm', lambda F, n: tunic(F, n, 22, stripes=2))
add('general', 'm', lambda F, n: tunic(F, n, 23, 0.84, 0.022, 4, 512, 5, True, 'star', 0.044, extra=[lambda g, F: ribbons(F, g, -0.095, 1.375, 1, 2, 3)]))
add('fleet', 'm', lambda F, n: fleet(F, n, 31, 2))
add('fleet_hi', 'm', lambda F, n: fleet(F, n, 32, 4))

# men
add('army', 'm', lambda F, n: uniform(F, n, 24, stripes=2, emblem='five', bars=1))
add('double', 'm', lambda F, n: sack(F, n, 0.80, 1.20, 0.0, 0.0, 0.022, 0.09, 'peak', 3, 6, 0.5, double=True))
add('cardigan', 'm', lambda F, n: cardigan(F, n))
add('sweater', 'm', lambda F, n: sweater(F, n, 51))
add('vsweater', 'm', lambda F, n: sweater(F, n, 53, neckk='v'))
add('shirt', 'm', lambda F, n: shirt(F, n, 1.97, 4, 0.04, pockets=True))
add('workshirt', 'm', lambda F, n: shirt(F, n, 1.25, 5, 0.05, 0.97, True, 2, 0.011, 0.9))
add('pyjama', 'm', pyjama)
add('bomber', 'm', lambda F, n: casual(F, n, 12, 0.95, tslot=1))
add('jacket_open', 'm', lambda F, n: casual(F, n, 13, 0.90, 0.05, 0.024, band_=False))
add('field', 'm', lambda F, n: casual(F, n, 14, 0.84, 0.0, 0.024, 'shirt', False, 4, extra=[lambda g, F: board(F, g, 0.04, 0.10, 0, stud=2)]))
add('padded', 'm', lambda F, n: casual(F, n, 15, 0.88, 0.0, 0.04, 'stand', False, 2, folds=0.6, thick=0.012,
                                       paint=lambda B: (B.h.__iadd__(B.main * 0.006 * np.abs(np.sin(np.where(B.C['arm'] > 0.5, B.C['ta'] * 0.27, B.P[:, 1]) * np.pi / 0.09))), B.seam(np.where(B.main, ((np.where(B.C['arm'] > 0.5, B.C['ta'] * 0.27, B.P[:, 1]) / 0.09 + 0.5) % 1 - 0.5) * 0.09, 1), 0.003, 0.003, 0))))
add('cargo', 'm', lambda F, n: trousers(F, n, 3, 0.018, True, 1.9, crease=False, cargo=True, folds=1.0))
add('jeans', 'm', lambda F, n: trousers(F, n, 4, 0.011, True, crease=False, hang=0.7, folds=0.9))
add('worn_pants', 'm_lean', lambda F, n: trousers(F, n, 5, 0.016, False, 1.95, crease=False, folds=1.3, loose=0.6, paint=p_grime(0.4, 5)))
add('overcoat', 'm', lambda F, n: long_coat(F, n, 0.42, seed=7), hide=no_skirt)
add('labcoat', 'm', lambda F, n: long_coat(F, n, 0.48, 1.04, 1.24, 0.0, 0.022, 0.075, btn=3, seed=8, folds=0.9, flare=0.04, gap=0.08, seams='top',
                                           extra=[lambda g, F: flap_pocket(F, g, 0.11, 1.32, 0.09, 0.1, 0), lambda g, F: attach(tube([on_front(g, 0.10, F.y(1.35), 0.008)[0], on_front(g, 0.10, F.y(1.35), 0.008)[0] + [0, 0.05, -0.005]], 0.005, 6, slot=1), g)]), hide=no_skirt)
add('ragcoat', 'm_lean', lambda F, n: long_coat(F, n, 0.50, 1.04, 1.22, 0.045, 0.028, 0.085, btn=2, seed=9, folds=1.5, flare=0.06, gap=0.5, famp=0.016, hemline=fray(0.025, 2), seams='top',
                                                paint=paints(p_grime(0.3, 9), p_grime(0.15, 3, 20)), extra=[lambda g, F: flap_pocket(F, g, -0.12, 1.25, 0.08, 0.09, 0, slot=1)]), hide=no_skirt)
add('rags', 'm_lean', lambda F, n: rags(F, n))
add('future', 'm', lambda F, n: future(F, n, 41))
add('future2', 'm', lambda F, n: future(F, n, 42, kind=1, ease=0.014, colh=0.04))
add('police', 'm', police)
add('robe', 'm', lambda F, n: robe(F, n, 61, wide=0.05), hide=no_skirt)
add('robe_worn', 'm', lambda F, n: robe(F, n, 62, 0.16, 0.024, 0.04, trim=0.035, sash=0.05, ragged_=0.06, paint=p_grime(0.45, 62)), hide=no_skirt)
add('imperial', 'm', lambda F, n: robe(F, n, 63, 0.06, 0.026, 0.11, 0.14, 0.09, 0.06, flare=0.14, panel=True, paint=p_floral(14, 4, None, 0.02)), hide=no_skirt)
add('toga', 'm', toga, hide=no_skirt)
add('frock', 'm', frock, hide=no_skirt)
add('breeches', 'm', lambda F, n: finish(F, n, [_breeches(F)], p_pants(F), 5, 0.8, 256, 0.004, 'legs'))
add('eva', 'm', lambda F, n: gear.spacesuit(F, n), hide=lambda F, P: np.ones(len(P), bool), hideopt=dict(reach=0.1, erode=1))

# women
add('f_fleet', 'f', lambda F, n: fleet(F, n, 33, 3))
add('f_suit', 'f', lambda F, n: sack(F, n, 0.90, 1.20, 0.0, 0.04, 0.018, 0.075, btn=2, seed=71, folds=0.5, fall=0.2, shoulder=0.006))
add('f_jacket', 'f', lambda F, n: sack(F, n, 0.92, 1.22, 0.0, 0.05, 0.018, 0.07, 'shawl', 2, 72, 0.6, fall=0.2, shoulder=0.004, pockets=False))
add('f_uniform', 'f', lambda F, n: uniform(F, n, 73, 0.88, 2, 0, 1, 'five', ease=0.018))
add('f_blouse_in', 'f', lambda F, n: under_top(F, n, 74, v=0.04, hem=0.95))
add('f_knit_in', 'f', lambda F, n: under_top(F, n, 75, col=False, hem=0.95, neck_={'front': 0.03}))
add('f_trousers', 'f', lambda F, n: trousers(F, n, 76, 0.011, waist=1.05, hang=0.8))
add('f_slim', 'f', lambda F, n: trousers(F, n, 77, 0.007, False, 1.93, waist=1.04, crease=False, hang=0.3, fall=0.15, folds=0.5))
add('f_skirt', 'f', lambda F, n: plain_skirt(F, n, 1.06, 0.46, True, ease=0.014, flare=0.03, seed=78, famp=0.004), hide=no_skirt, follow=0.9)
add('f_sweater', 'f', lambda F, n: sweater(F, n, 79, 0.95, 0.012))
add('f_turtle', 'f', lambda F, n: sweater(F, n, 80, 0.95, 0.012, 'turtle'))
add('f_cardigan', 'f', lambda F, n: cardigan(F, n, 81, 0.90, 0.04, 0.022))
add('f_coat', 'f', lambda F, n: long_coat(F, n, 0.42, 1.08, 1.26, 0.0, 0.026, 0.085, btn=2, seed=82, flare=0.08, gap=0.1, double=True, extra=[lambda g, F: belt(F, 1.10, 0.045, 0.008, g, True, 0, 2)]), hide=no_skirt)
add('f_oldcoat', 'f', lambda F, n: long_coat(F, n, 0.40, 1.06, 1.3, 0.0, 0.026, btn=3, seed=83, flare=0.05, gap=0.06, folds=0.9, front=neck_field(neck(F.name), 0.012),
                                             collar_=lambda g, F: stand_collar(neck(F.name), g, 0.04, 0.018, 0.08, 0.006, 0.1, 0.3, thick=0.008)), hide=no_skirt)
add('f_dress', 'f', lambda F, n: dress(F, n, 0.22, 1.10, 1.3, 0.010, 0.16, True, 84, front=0.05, width=0.01, folds=0.7, famp=0.016, nfolds=11, skease=0.014, drape=0.7,
                                       extra=[lambda g, F: belt(F, 1.105, 0.03, 0.006, g, False, 1)]), hide=no_skirt, follow=0.7)
add('f_future', 'f', lambda F, n: future(F, n, 85, kind=1))
add('f_medic', 'f', medic)
add('f_robe', 'f', lambda F, n: robe(F, n, 86, 0.08, 0.016, 0.08, 0.12, 0.14, 0.035, flare=0.04, paint=p_floral(22, 6, None, 0.06)), hide=no_skirt, follow=0.75)
add('f_eva', 'f', lambda F, n: gear.spacesuit(F, n, 91), hide=lambda F, P: np.ones(len(P), bool), hideopt=dict(reach=0.1, erode=1))
acc('f_scarf', 'f', lambda F: scarf(F, 0.035), neck=1)
acc('f_scarf_s', 'f', lambda F: scarf(F, 0.02, 0.32, 0.09, 5), neck=1)
acc('scarf', 'm', lambda F: scarf(F, 0.035, 0.36, 0.11, 7), neck=1)

# a child
add('k_sweater', 'child', lambda F, n: sweater(F, n, 93, 0.92, 0.012, tris=3000, res=256, paint=p_stripes(F, 0.06, 0.25)))
add('k_pants', 'child', lambda F, n: pants(F, n, 1.03, 1.95, 0.010, 0.9, 0.05, 0.5, 0.7, 94, 2500))
shoe_('k_shoes', 'shoes05', 'child', tris=1000)

# on the head
import gear
hadd('glasses', lambda n: gear.glasses(n), eyes=1)
hadd('glasses_sq', lambda n: gear.glasses(n, 0.026, 0.017, 0.4, 0.0022, 1.3, taper=0.05), eyes=1)
hadd('glasses_thick', lambda n: gear.glasses(n, 0.022, 0.019, 0.85, 0.0022, 1.3, taper=0.0, arm=0.0014), eyes=1)
hadd('glasses_wire', lambda n: gear.glasses(n, 0.023, 0.020, 1.0, 0.0009, 1.0, taper=0.0), eyes=1)
hadd('shades', lambda n: gear.glasses(n, 0.027, 0.02, 0.6, 0.002, 1.2, 0.2, 0.2), eyes=1)
hadd('bowler', gear.bowler)
hadd('cap', gear.peaked_cap)
hadd('mian', gear.mian)
hadd('pipe', gear.pipe, hug=1)
hadd('earrings', gear.earrings)
hadd('helmet', gear.helmet, rigid=1)
hadd('hood', gear.hood)
