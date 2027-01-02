"""Room shells, openings, trim and stairs."""
import math
import numpy as np
from mats import decal

BASE = [(0.018, 0), (0.018, 0.11), (0.008, 0.13), (0, 0.135)]
CROWN = [(0, -0.16), (0.02, -0.15), (0.03, -0.11), (0.09, -0.05), (0.13, -0.03), (0.14, 0)]
RAIL = [(0, -0.03), (0.025, -0.015), (0.025, 0.015), (0, 0.03)]


class Side:
    """One wall of a room. Local frame: x along the wall (left to right seen from inside), y up, z into the room."""
    def __init__(s, R, side):
        x0, z0, x1, z1 = R['b']; s.R, s.side, s.y, s.h, s.t = R, side, R['y'], R['h'], R['t']
        s.o, s.ry, s.L, s.a0, s.sg = {'n': ((x0, z0), 0, x1 - x0, x0, 1), 's': ((x1, z1), math.pi, x1 - x0, x1, -1),
                                      'w': ((x0, z1), math.pi / 2, z1 - z0, z1, -1), 'e': ((x1, z0), -math.pi / 2, z1 - z0, z0, 1)}[side]
        s.gaps = sorted([dict(g, c=s.loc(g['at'])) for g in R['gaps'] if g['side'] == side], key=lambda g: g['c'])

    def loc(s, a): return (a - s.a0) * s.sg
    def frame(s, G): return G.at(s.o[0], s.y, s.o[1], ry=s.ry)

    def spans(s, y0=0, y1=99):
        """Solid horizontal runs between gaps that cut the band y0..y1."""
        out, a = [], 0.0
        for g in s.gaps:
            if g['sill'] < y1 and g['h'] > y0:
                if g['c'] - g['w'] / 2 > a + 1e-3: out.append((a, g['c'] - g['w'] / 2))
                a = g['c'] + g['w'] / 2
        if s.L > a + 1e-3: out.append((a, s.L))
        return out


def sides(R, all_=False): return [Side(R, k) for k in 'nsew' if all_ or k not in R.get('skip', '')]


def wall(G, m, x0, x1, y0, y1, z=0, col=None, sub=0.6):
    if x1 - x0 > 1e-3 and y1 - y0 > 1e-3: G.quad(m, (x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z), col, sub=sub)


def run(G, m, prof, x0, x1, y=0, col=None): G.mould(m, prof, (x0, y, 0), (x1, y, 0), col)


def casing(G, m, w, h, y0=0, wd=0.1, dp=0.03, col=None, sill=False):
    """Architrave around an opening centred on x=0."""
    for sx in (-1, 1):
        G.box(m, sx * (w / 2 + wd / 2), y0, dp / 2, wd, h - y0, dp, col, bev=0.008)
        G.box(m, sx * (w / 2 + wd * 0.8), y0, dp, wd * 0.3, h - y0, dp * 0.6, col)
    G.box(m, 0, h, dp / 2, w + 2 * wd, wd, dp, col, bev=0.008)
    G.box(m, 0, h + wd * 0.7, dp * 1.2, w + 2 * wd + 0.04, wd * 0.35, dp * 1.4, col, bev=0.006)
    if sill: G.box(m, 0, y0 - 0.04, 0.03, w + 2 * wd + 0.06, 0.05, 0.12, col, bev=0.01)


def reveal(G, m, w, h, y0, t, col=None, bottom=True):
    a, b = -w / 2, w / 2
    G.quad(m, (a, y0, 0), (a, y0, -t), (a, h, -t), (a, h, 0), col); G.quad(m, (b, y0, -t), (b, y0, 0), (b, h, 0), (b, h, -t), col)
    G.quad(m, (a, h, -t), (b, h, -t), (b, h, 0), (a, h, 0), col)
    if bottom: G.quad(m, (a, y0, 0), (b, y0, 0), (b, y0, -t), (a, y0, -t), col)


def doorleaf(G, m, w, h, col=None, knob='brass', t=0.045, panels=(2, 3)):
    """Panelled door, hinge at x=0, extending to +x, centred on z=0."""
    G.ext(m, 0, 0, -t / 2, w, h, t / 2, col, bev=0.006)
    nx, ny = panels; mx, my = 0.12, 0.14; pw = (w - mx * (nx + 1)) / nx; ph = (h - my * (ny + 1) - 0.1) / ny
    for sz in (-1, 1):
        for i in range(nx):
            for j in range(ny):
                x = mx + pw / 2 + i * (pw + mx); y = 0.1 + my + j * (ph + my)
                G.box(m, x, y, sz * t / 2, pw, ph, 0.02, col, bev=0.009)
                G.box(m, x, y + 0.05, sz * (t / 2 + 0.008), pw - 0.1, ph - 0.1, 0.016, col, bev=0.007)
        if knob:
            with G.at(w - 0.08, 1.0, sz * t / 2, rx=sz * math.pi / 2):
                G.lathe(knob, 0, 0, 0, [(0.035, 0), (0.035, 0.008), (0.012, 0.012), (0.012, 0.035), (0.03, 0.05), (0.032, 0.065), (0.02, 0.08), (0, 0.083)], n=14)


def curtain(G, x, y0, y1, w, z, col, folds=6, depth=0.05, tie=0.0, m='curtain', seed=0):
    def f(u, v):
        pinch = 1 - tie * math.exp(-((v - 0.4) / 0.22) ** 2)
        return (x + (u - 0.5) * w * pinch, y0 + (y1 - y0) * v, z + math.sin(u * folds * math.tau + seed) * depth * (0.7 + 0.5 * (1 - v)) + 0.01 * math.sin(v * 9 + u * 20))
    G.sheet(m, f, folds * 5, 8, col, uv=(w, y1 - y0))


WINDOWS = {}   # style -> builder(G, gap, thickness, trim) supplied by an area


def window(G, g, t, trim, style):
    if style in WINDOWS: return WINDOWS[style](G, g, t, trim)
    w, h, y0 = g['w'], g['h'], g['sill']
    reveal(G, trim if not g.get('bricked') else 'plaster_dirty', w, h, y0, t)
    if g.get('bricked'):
        wall(G, 'brick', -w / 2, w / 2, y0, h, -t * 0.8, sub=0.5)
        casing(G, 'panel_old', w, h, y0, 0.12, 0.04, sill=True)
        if g.get('drape'):
            curtain(G, -w * 0.3, 0.02, h + 0.3, w * 0.75, 0.14, '#5a3a34', 7, 0.06); curtain(G, w * 0.36, 0.02, h + 0.3, w * 0.6, 0.15, '#5a3a34', 6, 0.06, seed=2)
            G.rod('brass', (-w / 2 - 0.4, h + 0.33, 0.14), (w / 2 + 0.4, h + 0.33, 0.14), 0.02)
        return
    zf = -t * 0.6
    if g.get('glassdoor'):
        G.panel('sky', 0, (y0 + h) / 2, -t - 0.6, w + 1.5, h + 1.5)
        for sx in (-0.5, 0, 0.5): G.box('steel', sx * w, 0, zf, 0.07, h, 0.08)
        for yy in (0, h - 0.07, 0.95): G.box('steel', 0, yy, zf, w, 0.07 if yy != 0.95 else 0.05, 0.08)
        G.box('steel', 0, 0, zf, w, 0.25, 0.05)
        return
    G.panel('frost' if g.get('frosted') else 'skyw' if style in ('waiting', 'kitchen') else 'sky', 0, (y0 + h) / 2, -t - 0.02, w + 0.1, h - y0 + 0.1)
    fm = 'iron' if g.get('bars') or g.get('frosted') else 'satin'; fc = None if fm == 'iron' else '#d8d0b8'
    for sx in (-1, 1): G.box(fm, sx * (w / 2 - 0.03), y0, zf, 0.06, h - y0, 0.07, fc)
    for yy in (y0, h - 0.06, (y0 + h) / 2): G.box(fm, 0, yy, zf, w, 0.06, 0.07, fc)
    G.box(fm, 0, y0, zf, 0.04, h - y0, 0.05, fc)
    if g.get('bars'):
        for i in range(1, 8): G.rod('iron', (-w / 2 + w * i / 8, y0, -0.03), (-w / 2 + w * i / 8, h, -0.03), 0.012, n=6)
        for k in (0.25, 0.75): G.box('iron', 0, y0 + (h - y0) * k, -0.03, w, 0.04, 0.02)
        for k in range(5):  # broken slats
            with G.at(G.r(-0.2, 0.2), y0 + 0.3 + k * 0.45, zf + 0.06, rz=G.r(-0.12, 0.12)): G.box('planks', 0, 0, 0, w * G.r(0.5, 1), 0.09, 0.02)
    else: casing(G, trim, w, h, y0, 0.09, 0.03, sill=True)
    c = g.get('curtain')
    if c == 'olive':
        for sx in (-1, 1): curtain(G, sx * (w / 2 + 0.05), 0.03, h + 0.2, 0.55, 0.12, '#6e6a3a', 5, 0.05, tie=0.35, seed=sx)
        G.rod('brass', (-w / 2 - 0.4, h + 0.22, 0.12), (w / 2 + 0.4, h + 0.22, 0.12), 0.015)
    if c == 'mustard':
        for sx in (-1, 1): curtain(G, sx * (w / 2 - 0.12), y0 + 0.02, h + 0.05, 0.5, 0.06, '#c8a040', 6, 0.03, tie=0.6, seed=sx)
        curtain(G, 0, h - 0.12, h + 0.12, w + 0.3, 0.09, '#c8a040', 14, 0.025)


def neighbour(G, R, S, g):
    """Does another room sit behind this wall?"""
    p = G.world((g['c'], 1, -S.t - 0.3))
    for o in G.rooms:
        if o is R: continue
        x0, z0, x1, z1 = o['b']
        if x0 - 0.05 <= p[0] <= x1 + 0.05 and z0 - 0.05 <= p[2] <= z1 + 0.05 and o['y'] - 0.1 <= p[1] <= o['y'] + o['h']: return o


def room(G, R, style_fn=None):
    x0, z0, x1, z1 = R['b']; y, h, t = R['y'], R['h'], R['t']; st = R.get('style', ''); trim = R.get('trim') or {'grand': 'panel_old', 'stairwell': 'marble', 'bath608': 'wood_dark', 'bath': 'wood_mid', 'shop': 'wood_dark', 'hall': 'dull', 'lobby': 'dull', 'lift': 'steel'}.get(st, 'wood_mid')
    sub = 0.5 if (x1 - x0) * (z1 - z0) < 80 else 0.8
    if h > 10: sub = 1.2
    e = t
    G.flat(R['floor'], x0 - e, z0 - e, x1 + e, z1 + e, y, sub=sub)
    ceil = R.get('ceil')
    cm = {'coffer': 'cream', 'liftceil': 'wood_dark', 'skylight': None, 'vault': 'brick_dark'}.get(ceil, ceil)
    if cm:
        hole = R.get('hole')
        if hole:
            a, b, c, d = hole
            for q in ((x0, z0, x1, b), (x0, d, x1, z1), (x0, b, a, d), (c, b, x1, d)): G.flat(cm, *q, y + h, sub=sub, down=True)
        else: G.flat(cm, x0, z0, x1, z1, y + h, sub=sub, down=True)
    for S in sides(R, True):
        shared = S.side in R.get('skip', '')
        m = (R.get('walls') or {}).get(S.side, R['wall'])
        gaps = S.gaps
        if shared:  # borrow openings from the neighbour that owns this wall
            gaps = []
            for o in G.rooms:
                if o is R: continue
                for O in sides(o):
                    for g in O.gaps:
                        with O.frame(G): p = G.world((g['c'], 0, -O.t)); q = G.world((g['c'], 0, -O.t - 1))
                        with S.frame(G):
                            inv = G.M.T; l = inv @ (p - G.T); l2 = inv @ (q - G.T)
                        if abs(l[2]) < 0.15 and l2[2] > l[2] and 0 < l[0] < S.L and -0.5 < l[1] + g['sill'] < h:
                            gaps.append(dict(g, c=l[0], sill=g['sill'] + l[1], h=g['h'] + l[1], t=O.t, borrowed=1))
            S.gaps = sorted(gaps, key=lambda g: g['c'])
        with S.frame(G):
            a = 0.0
            for g in S.gaps:
                g0, g1 = g['c'] - g['w'] / 2, g['c'] + g['w'] / 2
                wall(G, m, a, g0, 0, h, sub=sub); wall(G, m, g0, g1, g['h'], h, sub=sub); wall(G, m, g0, g1, 0, g['sill'], sub=sub); a = g1
                with G.at(g['c'], 0, 0):
                    k = g['kind']; w, gh, s0 = g['w'], g['h'], g['sill']
                    if k == 'window': window(G, g, t, trim, st); continue
                    nb = neighbour(G, R, S, g)
                    if not g.get('borrowed'):
                        reveal(G, trim if k != 'open' or st != 'basement' else m, w, gh, s0, t, bottom=s0 > 0.01 and k != 'door')
                        if k == 'door' and s0 > 0.01: G.flat(R['floor'], -w / 2, -t, w / 2, 0, s0)
                    if g.get('raw') or (k == 'open' and gh >= h - 0.01): continue
                    if k == 'lift':
                        for sx in (-1, 1): G.box('steel', sx * (w / 2 + 0.06), 0, 0.02, 0.12, gh, 0.05, bev=0.01)
                        G.box('steel', 0, gh, 0.02, w + 0.24, 0.14, 0.05, bev=0.01); continue
                    if k == 'arch':
                        for i in range(13):
                            an = math.pi * i / 12
                            with G.at(math.cos(an) * w / 2, gh - 0.5 + math.sin(an) * 0.6, 0.03, rz=an): G.cbox('brick_dark', 0, 0, 0, 0.3, 0.2, 0.1, bev=0.01)
                        continue
                    if k in ('door', 'closed'):
                        big = st in ('grand', 'stairwell', 'bath608')
                        casing(G, trim, w, gh, s0, 0.16 if big else 0.08, 0.05 if big else 0.025, col='#5a6a60' if trim == 'dull' else None)
                        if big: G.box(trim, 0, gh + 0.2, 0.06, w + 0.6, 0.12, 0.14, bev=0.02); G.box(trim, 0, gh + 0.32, 0.08, w + 0.7, 0.05, 0.18, bev=0.01)
                    if k == 'closed':
                        dm, dc = ('satin', '#4e6a58') if g.get('green') else ('satin', '#6a7068') if st in ('hall', 'lobby') else ('wood_dark', None)
                        with G.at(-w / 2, s0, -0.08): doorleaf(G, dm, w, gh - s0, dc, panels=(1, 2) if st == 'hall' else (2, 3))
                        if g.get('num'): G.panel(decal(f"num{g['num']}"), 0, s0 + 1.6, -0.04, 0.2, 0.1)
                    if k == 'door' and g.get('open') and not g.get('borrowed'):
                        for sx in (-1, 1):
                            with G.at(sx * w / 2, s0, 0.02, ry=-math.pi / 2 + sx * 0.2):
                                doorleaf(G, 'satin', w / 2, gh - s0 - 0.02, '#b8ac90' if st != 'bath608' else '#6a5a48', panels=(1, 3))
            wall(G, m, a, S.L, 0, h, sub=sub)
            if style_fn: style_fn(G, R, S, trim)


def dress(G, R, S, trim):
    st = R.get('style', ''); h = S.h
    low = S.spans(0, 0.2)
    if st in ('entry', 'waiting', 'kitchen'):
        for a, b in low: run(G, trim, BASE, a, b)
        if st != 'kitchen': run(G, 'cream', CROWN, 0, S.L, h)
        if st == 'entry':
            for a, b in S.spans(0.8, 1.0): run(G, trim, RAIL, a, b, 0.95)
    elif st == 'grand':
        for a, b in low: run(G, trim, [(0.03, 0), (0.03, 0.22), (0, 0.26)], a, b)
        run(G, 'plaster_dirty', [(o * 1.8, u * 1.8) for o, u in CROWN], 0, S.L, h)
        for a, b in S.spans(0.9, 1.1): run(G, trim, [(o * 1.5, u * 1.5) for o, u in RAIL], a, b, 1.0)
        for a, b in S.spans(0.2, 3.2):
            n = max(1, round((b - a) / 1.3)); pw = (b - a) / n
            if pw < 0.6: continue
            for i in range(n):
                c = a + pw * (i + 0.5)
                for (ya, yb) in ((0.36, 0.88), (1.15, h - 0.5)):
                    if yb - ya < 0.3: continue
                    ww = pw - 0.24
                    for sx in (-1, 1): G.box(trim, c + sx * ww / 2, ya, 0.015, 0.05, yb - ya, 0.03, bev=0.01)
                    for yy in (ya, yb - 0.05): G.box(trim, c, yy, 0.015, ww, 0.05, 0.03, bev=0.01)
    elif st in ('hall', 'lobby'):
        for a, b in low: G.ext('rubber', a, 0, 0, b, 0.1, 0.012)
    elif st in ('bath', 'bath608'):
        for a, b in S.spans(0, 0.2): G.ext('satin', a, 0, 0, b, 0.15, 0.015, '#2a2c28')
        for a, b in S.spans(2.2, 2.4): G.ext('satin', a, 2.3, 0, b, 2.36, 0.02, '#3a4a3c')
    elif st == 'shop':
        for a, b in low: run(G, trim, BASE, a, b)
        run(G, 'tin', [(o * 1.5, u * 1.5) for o, u in CROWN], 0, S.L, h)


def coffer(G, R, step=1.0):
    x0, z0, x1, z1 = R['b']; y = R['y'] + R['h']
    nx, nz = round((x1 - x0) / step), round((z1 - z0) / step)
    for i in range(1, nx): G.box('satin', x0 + (x1 - x0) * i / nx, y - 0.06, (z0 + z1) / 2, 0.07, 0.06, z1 - z0, '#cfc8b4', skip='t')
    for j in range(1, nz): G.box('satin', (x0 + x1) / 2, y - 0.06, z0 + (z1 - z0) * j / nz, x1 - x0, 0.06, 0.07, '#cfc8b4', skip='t')


def dome(G, x, y, z, r=0.18, m='lamp'):
    G.cyl('brass', x, y - 0.03, z, r * 1.05, 0.03); G.lathe(m, x, y - 0.03, z, [(0, -r * 0.55), (r * 0.6, -r * 0.45), (r * 0.95, -r * 0.15), (r, 0)], cap=False)


def fluoro(G, x, y, z, L=1.2, ry=0):
    with G.at(x, y, z, ry=ry):
        G.box('satin', 0, -0.07, 0, L + 0.1, 0.07, 0.22, '#c8c8c0', bev=0.01)
        for s in (-0.05, 0.05): G.rod('tube', (-L / 2, -0.09, s), (L / 2, -0.09, s), 0.016)


BALUSTER = [(0.035, 0), (0.035, 0.06), (0.022, 0.09), (0.04, 0.25), (0.03, 0.4), (0.016, 0.6), (0.026, 0.66), (0.02, 0.7), (0.03, 0.74)]


def balustrade(G, a, b, hgt=0.95, lod=False, gap=0.16):
    a, b = np.array(a, float), np.array(b, float); L = np.linalg.norm(b - a); n = max(2, int(L / (gap * (2 if lod else 1))))
    for i in range(n + 1):
        p = a + (b - a) * i / n
        if lod: G.box('paint', p[0], p[1], p[2], 0.04, hgt - 0.1, 0.04, '#cfc6b0', skip='tb')
        else:
            G.box('satin', p[0], p[1] - 0.05, p[2], 0.075, 0.17, 0.075, '#d8d0b8', skip='b'); G.lathe('satin', p[0], p[1] + 0.12, p[2], BALUSTER, '#d8d0b8', n=8, cap=False)
    up = np.array([0, hgt, 0])
    G.tube('wood_dark', [a + up, b + up], 0.045, n=8); G.tube('satin', [a + [0, 0.0, 0], b + [0, 0.0, 0]], 0.05, '#cfc6b0', n=6)


def newel(G, p):
    x, y, z = p; G.box('satin', x, y, z, 0.2, 1.1, 0.2, '#d8d0b8', bev=0.015); G.box('wood_dark', x, y + 1.1, z, 0.26, 0.06, 0.26, bev=0.015); G.ball('wood_dark', x, y + 1.24, z, 0.08)


def stairs(G, S):
    (x, y, z), (w, rise, L), k = S['p'], S['s'], S['k']; n = max(2, round(rise / 0.17)); dz, dy = L / n, rise / n
    with G.at(x, y, z, ry=S['r']):
        if k == 'marble':
            lod = S.get('lod')
            for i in range(n):
                z0 = -L / 2 + i * dz; top = (i + 1) * dy
                G.ext('marble', -w / 2, top - dy, z0, w / 2, top, z0 + dz + 0.001, skip='sb')
                if not lod:
                    G.ext('marble', -w / 2, top - 0.035, z0 - 0.03, w / 2, top, z0, bev=0.012)
                    G.ext('carpet_red', -w / 2 + 0.45, top, z0 - 0.035, w / 2 - 0.45, top + 0.008, z0 + dz, skip='b'); G.ext('carpet_red', -w / 2 + 0.45, top - dy, z0 - 0.036, w / 2 - 0.45, top, z0 - 0.03, skip='tb')
            G.quad('plaster_dirty', (-w / 2, -0.3, -L / 2), (w / 2, -0.3, -L / 2), (w / 2, rise - 0.3, L / 2), (-w / 2, rise - 0.3, L / 2))
            for sx in (-1, 1):
                with G.at(sx * w / 2): G.side2d('plaster_dirty', [(-L / 2, -0.3), (L / 2, rise - 0.3), (L / 2, rise), (-L / 2, 0.0)], -0.01, 0.01)
            # rail 'e' = toward the well (world centre)
            sx = 1 if abs(G.world((1, 0, 0))[0]) < abs(x) else -1
            rx = sx * (w / 2 - 0.08)
            G.side2d('satin', [(-L / 2, -0.35), (L / 2, rise - 0.35), (L / 2, rise + 0.12), (-L / 2, 0.12)], rx - 0.07, rx + 0.07, '#cfc6b0')
            balustrade(G, (rx, 0.12, -L / 2), (rx, rise + 0.12, L / 2), 0.9, lod)
            if not lod: newel(G, (rx, 0, -L / 2 - 0.05)); newel(G, (rx, rise, L / 2 + 0.05))
        else:  # open steel stair
            for i in range(n):
                z0 = -L / 2 + i * dz; top = (i + 1) * dy
                G.ext('grate', -w / 2, top - 0.03, z0, w / 2, top, z0 + dz + 0.03); G.ext('iron', -w / 2, top - 0.05, z0, w / 2, top, z0 + 0.03)
            for sx in (-1, 1):
                X = sx * w / 2
                G.side2d('iron', [(-L / 2 - 0.1, 0), (-L / 2 + 0.2, 0), (L / 2, rise - 0.2), (L / 2, rise + 0.02), (L / 2 - 0.2, rise + 0.02)], X - 0.02, X + 0.02)
                for f in (0.05, 0.5, 0.95): G.rod('iron', (X, rise * f, -L / 2 + L * f), (X, rise * f + 0.95, -L / 2 + L * f), 0.022)
                for hh in (0.95, 0.5): G.rod('iron', (X, hh, -L / 2), (X, rise + hh, L / 2), 0.024 if hh > 0.9 else 0.016)
