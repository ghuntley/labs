"""Architectural pieces built on the kit."""
import math
import numpy as np
from kit import *
from props import shelfbooks
from dress import hint, decal, floordecal
import random


def own(m, *k):
    """A private stream of chance for added detail, so that the layout drawn from m.rng stays as it was."""
    p = m.w((k[0] if k else 0, k[1] if len(k) > 1 else 0, 0)); return random.Random(int(abs(p[0]) * 73 + abs(p[1]) * 131 + abs(p[2]) * 37) + len(k))

PI = math.pi
# Pictures in the two atlases (build_posters.py), with the width over height each was drawn for.
PICTURES = {'glen': 1.4, 'railway': 0.72, 'harbour': 1.4, 'gig': 0.72, 'rocker': 0.72, 'spy': 0.72, 'rave': 0.72, 'abstract': 0.8, 'football': 0.72, 'cottage': 1.4, 'castle': 0.72, 'london': 1.4, 'action': 0.72, 'brewery': 1.4, 'stag': 1.4, 'flowers': 0.8, 'boxing': 0.72, 'citymap': 1.4, 'runners': 1.4, 'bingo': 1.4, 'health': 0.72, 'menu': 1.4, 'calendar': 0.72, 'darts': 1.0, 'sunset': 1.4, 'band': 0.72, 'whisky': 0.72, 'sale': 1.4, 'nosmoking': 1.4, 'clubnight': 0.72, 'film2': 0.72, 'team': 1.4}
ART = {k: i for i, k in enumerate(['binsey', 'stoke', 'boats', 'battle', 'rumbold', 'dupont', 'beatrix', 'virgin', 'frith', 'cottages', 'terrace', 'parliament', 'leave', 'country', 'naval', 'lilies'])}
ART.update({k: i for i, k in enumerate(PICTURES)})
_ASPECT = list(PICTURES.values())


def artindex(k): return ART[k] if isinstance(k, str) else k % len(_ASPECT)
def artmat(k): return 'posters' if artindex(k) >= 16 else 'paintings'
def artaspect(k): return _ASPECT[artindex(k)]


def artrect(k):
    i = artindex(k) % 16; u, v = (i % 4) / 4, 1 - (i // 4 + 1) / 4; e = .004
    return (u + e, v + e, u + .25 - e, v + .25 - e)


def poster(m, k, x, y, h=.8, w=None, z=0, tilt=0, tape=True):
    """Unframed poster on a wall in the XY plane facing +Z; y is the centre. Width follows the picture unless given."""
    w = w or h * artaspect(k)
    with m.at(x, y, z, rz=tilt):
        with m.use(artmat(k)): m.card(0, -h / 2, .006, w, h, artrect(k))
        if tape:
            with m.use('matte', '#cfc6a8'):
                for sx in (-1, 1):
                    for sy in (-1, 1):
                        with m.at(sx * w / 2, sy * h / 2, .008, rz=sx * sy * .78): m.quad((-.03, -.01, 0), (.03, -.01, 0), (.03, .01, 0), (-.03, .01, 0), sub=0)


def painting(m, k, x, y, w, h=None, z=0, frame='gold', fc='#b08a40'):
    """Framed picture on a wall in the XY plane facing +Z; y is the centre."""
    h = h or w / artaspect(k)
    f = max(.03, min(w, h) * .08)
    with m.use(artmat(k)): m.card(x, y - h / 2, z + .02, w, h, artrect(k))
    with m.use(frame, fc):
        for a in ((x - w / 2 - f, y - h / 2 - f, x + w / 2 + f, y - h / 2), (x - w / 2 - f, y + h / 2, x + w / 2 + f, y + h / 2 + f),
                  (x - w / 2 - f, y - h / 2, x - w / 2, y + h / 2), (x + w / 2, y - h / 2, x + w / 2 + f, y + h / 2)):
            m.box(a[0], a[1], z, a[2], a[3], z + .05, skip='b', sub=0)
        i = f * .35  # an inner slip and a raised outer bead
        for a in ((x - w / 2, y - h / 2, x + w / 2, y - h / 2 + i), (x - w / 2, y + h / 2 - i, x + w / 2, y + h / 2), (x - w / 2, y - h / 2, x - w / 2 + i, y + h / 2), (x + w / 2 - i, y - h / 2, x + w / 2, y + h / 2)):
            m.box(a[0], a[1], z + .015, a[2], a[3], z + .032, skip='b', sub=0)


# ------------------------------------------------------------ walls with openings
def opening(kind, w, h):
    """Returns the outline of the head as [(x, y)] from right springing to left springing, x centred."""
    if kind == 'gothic': return gothic(w, h, 6)[2:]
    if kind == 'tudor': return tudor(w, h)
    if kind == 'round': return roundarch(w, h, 10)[2:]
    return [(w / 2, h), (-w / 2, h)]


def tudor(w, h):
    r = w * .18; rise = w * .28; sp = h - rise; pts = []
    for i in range(9):
        t = i / 8; x = w / 2 * (1 - t); y = sp + rise * (1 - (1 - t) ** 2.6)
        pts.append((x, y))
    return pts + [(-x, y) for x, y in pts[-2::-1]]


def wall(m, L, H, ops=(), th=.3, z=0, back=False, reveal=None, y0=0):
    """Wall face in the XY plane from x=0..L facing +Z, with openings.
    ops: list of dict(x=centre, y=sill, w, h, kind). Reveals run back to z-th."""
    ops = sorted(ops, key=lambda o: o['x']); cx = 0
    mat, tint = m.mat, m.tint
    def face(a, b, c, d):
        if c - a > 1e-4 and d - b > 1e-4:
            m.quad((a, b, z), (c, b, z), (c, d, z), (a, d, z))
            if back: m.quad((c, b, z - th), (a, b, z - th), (a, d, z - th), (c, d, z - th))
    for o in ops:
        x, y, w, h = o['x'], o.get('y', 0), o['w'], o['h']; kind = o.get('kind', 'rect')
        x0, x1 = x - w / 2, x + w / 2
        face(cx, y0, x0, H); face(x0, y0, x1, y)
        head = [(x + px, y + py) for px, py in opening(kind, w, h)]
        if len(head) == 2: face(x0, y + h, x1, H)
        else:
            k = TILE.get(m.mat, 1) or 1
            for (ax, ay), (bx, by) in zip(head, head[1:]):
                q = [(bx, by, z), (ax, ay, z), (ax, H, z), (bx, H, z)]
                m.quad(*q, uv=[(p[0] / k, p[1] / k) for p in q], sub=0)
                if back:
                    q = [(ax, ay, z - th), (bx, by, z - th), (bx, H, z - th), (ax, H, z - th)]; m.quad(*q, uv=[(p[0] / k, p[1] / k) for p in q], sub=0)
        # reveals
        ring = [(x1, y)] + head + [(x0, y)]
        if reveal: m.m(*reveal)
        for (ax, ay), (bx, by) in zip(ring, ring[1:]):
            if abs(ax - bx) + abs(ay - by) < 1e-5: continue
            m.quad((ax, ay, z), (bx, by, z), (bx, by, z - th), (ax, ay, z - th), sub=0)
        if y > y0 + 1e-3: m.quad((x0, y, z), (x1, y, z), (x1, y, z - th), (x0, y, z - th), sub=0)
        m.mat, m.tint = mat, tint
        cx = x1
    face(cx, y0, L, H)


def fill(m, o, z, both=False):
    """Flat fill of an opening with 0..1 UVs."""
    x, y, w, h = o['x'], o.get('y', 0), o['w'], o['h']
    pts = [(x - w / 2, y)] + [(x + w / 2, y)] + [(x + px, y + py) for px, py in opening(o.get('kind', 'rect'), w, h)]
    P = np.array([(a, b, z) for a, b in pts]); uv = np.array([((a - x) / w + .5, (b - y) / h) for a, b in pts])
    t = triangulate2(P[:, :2]); m.add(P, t, np.tile([0, 0, 1.], (len(P), 1)), uv)
    if both: m.add(P, t[:, ::-1], np.tile([0, 0, -1.], (len(P), 1)), uv)


def sash(m, o, z, frame='#e8e4da', cols=3, rows=4, glass='pane', gtint=None, curtain=None, inside=True):
    x, y, w, h = o['x'], o.get('y', 0), o['w'], o['h']
    with m.use(glass, gtint or ('#1a2026' if glass == 'window' else None)): fill(m, o, z)
    f = .05; s0 = m.sub; m.sub = 0
    with m.use('paint', frame):
        x0, x1 = x - w / 2, x + w / 2
        m.box(x0, y, z - .03, x1, y + f, z + .04); m.box(x0, y + h - f, z - .03, x1, y + h, z + .04)
        m.box(x0, y, z - .03, x0 + f, y + h, z + .04); m.box(x1 - f, y, z - .03, x1, y + h, z + .04)
        m.box(x0, y + h / 2 - .025, z - .03, x1, y + h / 2 + .025, z + .04)
        if inside and y > .3: m.box(x0 - .06, y - .03, z, x1 + .06, y + .005, .05, skip='b')  # window board
        for i in range(1, cols): xx = x0 + w * i / cols; m.box(xx - .012, y, z - .01, xx + .012, y + h, z + .02)
        for j in range(1, rows):
            if j * 2 != rows: yy = y + h * j / rows; m.box(x0, yy - .012, z - .01, x1, yy + .012, z + .02)
    m.sub = s0
    if curtain: curtains(m, x, y + h + .15, w, max(0, y - .3) if y < 1.2 else y - .15, curtain)


def curtains(m, x, top, w, bot, c, mat='velvet', z=.12, closed=False):
    s0 = m.sub; m.sub = 0
    with m.use('gold', '#8a7040'): m.rod((x - w / 2 - .4, top, z), (x + w / 2 + .4, top, z), .015, 6)
    with m.use(mat, c):
        for sg in (-1, 1):
            cw = w / 2 + .3 if closed else .45; cx = x + sg * (w / 2 + .3)
            G = []
            for j in range(7):
                t = j / 6; yy = top + (bot - top) * t; ww = cw * (1 if closed else (1 - .35 * math.sin(PI * min(1, t * 1.3)) ))
                G.append([(cx - sg * ww * i / 12, yy, z + .04 * math.sin(i * 1.6) * (1 + t * .5)) for i in range(13)])
            m.sheet(G, (0, 0, 1), both=True)
    m.sub = s0


def gothic_win(m, o, z, lights=2, glass='glass', stone=('stone', '#b8ae98'), gtint=None):
    x, y, w, h = o['x'], o.get('y', 0), o['w'], o['h']
    with m.use(glass, gtint): fill(m, o, z)
    head = opening(o.get('kind', 'gothic'), w, h); sp = head[0][1]; s0 = m.sub; m.sub = 0
    with m.use(*stone):
        for i in range(1, lights):
            xx = x - w / 2 + w * i / lights; m.box(xx - .05, y, z - .06, xx + .05, y + sp + (h - sp) * .5, z + .06)
        lw = w / lights
        if lights > 1:
            for i in range(lights):
                cx = x - w / 2 + lw * (i + .5); pts = [(cx + px, y + sp + py, z) for px, py in gothic(lw, lw * .9, 5)[2:]]
                m.tube(pts, .04, 5)
            if lights == 2: m.tube([(x + w * .16 * math.cos(a), y + sp + (h - sp) * .55 + w * .16 * math.sin(a), z) for a in np.linspace(0, 2 * PI, 13)], .04, 5)
        if h > 4: m.box(x - w / 2, y + sp * .5 - .05, z - .06, x + w / 2, y + sp * .5 + .05, z + .06)
    m.sub = s0


def door(m, o, z, c='#3a2a20', mat='wood', panels=True, frame='#e0dccf', open_=0):
    x, y, w, h = o['x'], o.get('y', 0), o['w'], o['h']; s0 = m.sub; m.sub = 0
    if o.get('kind', 'rect') != 'rect':
        with m.use(mat, c): fill(m, o, z, True)
        with m.use('metal', '#1a1a1a'):
            for yy in (.4, h * .6): m.box(x - w / 2, y + yy, z, x + w * .3, y + yy + .06, z + .02)
            m.tube([(x + w * .3 + .06 * math.cos(a), y + 1.0 + .06 * math.sin(a), z + .03) for a in np.linspace(0, 2 * PI, 9)], .012, 4)
    else:
        with m.at(x - w / 2, y, z, ry=-open_):
            with m.use(mat, c):
                m.box(0, 0, -.045, w, h, 0)
                if panels:
                    for i in range(2):
                        for (a, b) in ((.12, .42), (.5, .92)):
                            pw = (w - .3) / 2; px = .1 + i * (pw + .1)
                            m.box(px, h * a, 0, px + pw, h * b, .015, skip='b'); m.box(px, h * a, -.06, px + pw, h * b, -.045, skip='f')
                            m.box(px + .04, h * a + .04, .015, px + pw - .04, h * b - .04, .026, skip='b', bev=.005)
            with m.use('gold', '#c0a050'): m.ball(w - .08, 1.0, .04, .03, 8); m.ball(w - .08, 1.0, -.08, .03, 8)
    if frame and o.get('kind', 'rect') == 'rect':
        with m.use('paint', frame):
            m.box(x - w / 2 - .09, y, -.02, x - w / 2, y + h + .09, .03, skip='b'); m.box(x + w / 2, y, -.02, x + w / 2 + .09, y + h + .09, .03, skip='b'); m.box(x - w / 2, y + h, -.02, x + w / 2, y + h + .09, .03, skip='b')
            for sx in (-1, 1):  # plinth blocks and a back band to the architrave
                m.box(x + sx * (w / 2 - .005), y, 0, x + sx * (w / 2 + .11), y + .22, .045, skip='bd'); m.box(x + sx * (w / 2 + .07), y + .22, .03, x + sx * (w / 2 + .1), y + h + .1, .045, skip='b')
            m.box(x - w / 2 - .07, y + h + .07, .03, x + w / 2 + .07, y + h + .1, .045, skip='b')
    if not open_: hint(m, 'step', x, y, 0, w, h)
    m.sub = s0


class Room:
    """Rectangular interior centred on the origin. Sides: n (z=-D/2, faces +Z), s, e (x=+W/2), w."""
    def __init__(s, m, W, D, H, cx=0, cz=0, y=0):
        s.m, s.W, s.D, s.H, s.cx, s.cz, s.y = m, W, D, H, cx, cz, y

    def side(s, k, inset=0):
        W, D = s.W, s.D
        o = {'n': (-W / 2, -D / 2 + inset, 0), 's': (W / 2, D / 2 - inset, PI), 'w': (-W / 2 + inset, D / 2, PI / 2), 'e': (W / 2 - inset, -D / 2, -PI / 2)}[k]
        return s.m.at(s.cx + o[0], s.y, s.cz + o[1], ry=o[2])

    def len(s, k): return s.W if k in 'ns' else s.D

    def on(s, k, x, out=0, ry=0):
        """Frame at position x along side k, `out` metres into the room, facing in."""
        W, D = s.W, s.D
        px, pz, a = {'n': (-W / 2 + x, -D / 2, 0), 's': (W / 2 - x, D / 2, PI), 'w': (-W / 2, D / 2 - x, PI / 2), 'e': (W / 2, -D / 2 + x, -PI / 2)}[k]
        return s.m.at(s.cx + px + math.sin(a) * out, s.y, s.cz + pz + math.cos(a) * out, ry=a + ry)

    def pt(s, k, x, out=0):
        with s.on(k, x, out): p = s.m.w((0, 0, 0)); return float(p[0]), float(p[2]), s.m.yaw()

    def shell(s, walls, floor, ceil=('plaster', '#e8e4da'), ops=None, th=.3, skirt='#e0dccf', cornice=True, dado=None, solid=True, reveal=None, skip=''):
        m = s.m; ops = ops or {}
        for k in 'nsew':
            if k in skip: continue
            L = s.len(k); O = ops.get(k, [])
            with s.side(k):
                wm = walls[k] if isinstance(walls, dict) else walls
                m.m(*wm); wall(m, L, s.H, O, th, reveal=reveal)
                s0 = m.sub; m.sub = 0
                gaps = sorted((o['x'] - o['w'] / 2, o['x'] + o['w'] / 2, o.get('y', 0)) for o in O)
                def runs(top):
                    c = 0
                    for a, b, y in gaps:
                        if y < top:
                            if a > c: yield c, a
                            c = b
                    if c < L: yield c, L
                if skirt:
                    m.m('paint', skirt)
                    for a, b in runs(.2): m.box(a, 0, 0, b, .18, .02, skip='bd'); m.box(a, .18, 0, b, .2, .012, skip='b'); m.box(a, 0, .02, b, .03, .03, skip='bd', bev=-1)
                if dado:
                    dm, dc, dh = dado
                    for a, b in runs(dh):
                        m.m(dm, dc); m.box(a, 0, 0, b, dh, .025, skip='bd')
                        if dm in ('paint', 'wood'):  # fielded panels between the rails
                            n = int((b - a) / .75)
                            for i in range(n):
                                pw = (b - a) / n; px = a + i * pw
                                m.box(px + .07, .27, .025, px + pw - .07, dh - .08, .04, skip='b'); m.box(px + .11, .31, .04, px + pw - .11, dh - .12, .05, skip='b', bev=.005)
                        m.m('wood', '#7a5a40'); m.box(a, dh, 0, b, dh + .05, .05, skip='b'); m.box(a, dh - .02, 0, b, dh, .04, skip='b', bev=-1)
                if cornice:
                    m.m('plaster', '#ece8de'); m.box(0, s.H - .12, 0, L, s.H, .08, skip='bt'); m.box(0, s.H - .06, 0, L, s.H, .14, skip='bt')
                    m.box(0, s.H - .17, 0, L, s.H - .12, .035, skip='bt', bev=-1); m.box(0, s.H - .025, 0, L, s.H, .19, skip='bt', bev=-1)
                    m.quad((0, s.H - .12, .08), (L, s.H - .12, .08), (L, s.H - .06, .14), (0, s.H - .06, .14), sub=0)
                    if s.H > 3 and wm[0] in ('plaster', 'morris', 'wallpaper', 'wallpaper3', 'wallpaper4', 'flock'):
                        for a, b in runs(s.H - .45): m.m('paint', skirt or '#e0dccf'); m.box(a, s.H - .5, 0, b, s.H - .46, .025, skip='b', bev=-1)
                m.sub = s0
                if solid:
                    for a, b in runs(.5): m.solid(a, -.4, b, 0)
                    for o in O:
                        if o.get('y', 0) < .5 and not o.get('walk'): m.solid(o['x'] - o['w'] / 2, -.4, o['x'] + o['w'] / 2, 0)
        W, D, x, z, y = s.W / 2, s.D / 2, s.cx, s.cz, s.y
        if floor: m.m(*floor); m.quad((x - W, y, z + D), (x + W, y, z + D), (x + W, y, z - D), (x - W, y, z - D))
        if ceil: m.m(*ceil); m.quad((x - W, y + s.H, z - D), (x + W, y + s.H, z - D), (x + W, y + s.H, z + D), (x - W, y + s.H, z + D))
        return s

    def fit(s, ops, curtain=None, light=1.0, rng=7, **kw):
        """Glaze windows, hang doors and add daylight."""
        m = s.m
        for k, O in ops.items():
            for o in O:
                with s.side(k):
                    t = o.get('fit', 'door' if o.get('y', 0) == 0 and o.get('kind', 'rect') == 'rect' else 'sash')
                    if t == 'sash': sash(m, o, -.15, curtain=o.get('curtain', curtain), **kw)
                    elif t == 'gothic': gothic_win(m, o, -.25, o.get('lights', 2), o.get('glass', 'glass'), gtint=o.get('gtint'))
                    elif t == 'door': door(m, o, -.1, **o.get('d', {}))
                    elif t == 'french': sash(m, o, -.12, cols=4, rows=5, curtain=o.get('curtain'))
                    if t in ('sash', 'gothic', 'french') and light:
                        m.light(o['x'], o.get('y', 0) + o['h'] * .55, .5, power=light * min(2, o['w'] * o['h'] / 2.5), rng=rng, kind='fill', ch=0)


def fireplace(m, style='georgian', fire=True, c='#d8d2c4', w=1.6):
    """Against a wall at z=0, facing +Z."""
    s0 = m.sub; m.sub = 0
    if style == 'stone':
        m.m('ashlar', c); m.box(-w / 2 - .3, 0, 0, -w / 2 + .2, 1.5, .5, skip='bd'); m.box(w / 2 - .2, 0, 0, w / 2 + .3, 1.5, .5, skip='bd')
        m.box(-w / 2 - .4, 1.5, 0, w / 2 + .4, 1.8, .6, skip='b'); m.box(-w / 2 - .3, 1.8, 0, w / 2 + .3, 6, .4, skip='b')
        m.m('stone', '#b0a080'); m.extrude([(-.3, 2.9), (.3, 2.9), (.3, 2.5), (0, 2.1), (-.3, 2.5)], .4, .48)
        m.m('paint', '#7a1a1a'); m.box(-.05, 2.3, .48, .05, 2.85, .5); m.box(-.25, 2.6, .48, .25, 2.7, .5)
        d, ih, iw = .5, 1.5, w / 2 - .2
    else:
        mat = 'marble' if style == 'georgian' else 'wood' if style == 'wood' else 'metal'
        m.m(mat, c); m.box(-w / 2, 0, 0, -w / 2 + .25, 1.15, .22, skip='bd'); m.box(w / 2 - .25, 0, 0, w / 2, 1.15, .22, skip='bd')
        m.box(-w / 2, .95, 0, w / 2, 1.15, .22, skip='b'); m.box(-w / 2 - .1, 1.15, 0, w / 2 + .1, 1.21, .3, skip='b')
        m.m('stone', '#8a847a'); m.box(-w / 2 - .1, 0, 0, w / 2 + .1, .03, .6, skip='bd')
        d, ih, iw = .22, .95, w / 2 - .25
    m.m('matte', '#141210'); m.box(-iw, 0, 0, iw, ih, .02, skip='b')
    if style == 'stone': hint(m, 'hearth', 0, 1.8, .4, iw * 2, 1.4)
    else:
        m.m(mat, c)
        for sg in (-1, 1): m.box(sg * (w / 2 - .125) - .07, .2, .22, sg * (w / 2 - .125) + .07, .88, .235, skip='b'); m.box(sg * (w / 2 - .125) - .14, 0, 0, sg * (w / 2 - .125) + .14, .16, .25, skip='bd')
        m.box(-w / 2 - .05, 1.12, 0, w / 2 + .05, 1.15, .26, skip='b')
    if style == 'iron':
        for i in range(5):
            for sg in (-1, 1): m.m('gloss', ['#3a6a5a', '#c8b080', '#7a3a2a'][i % 3]); m.box(sg * (iw - .08) - .07, .05 + i * .18, .02, sg * (iw - .08) + .07, .21 + i * .18, .04)
    m.m('metal', '#1a1a1a'); m.box(-.3, .05, .05, .3, .12, .3)
    for i in range(6): m.box(-.3 + i * .115, .05, .29, -.28 + i * .115, .3, .31)
    if fire:
        m.m('bark', '#4a3a30')
        for i in range(3): m.rod((-.25, .16 + i * .03, .12 + i * .06), (.25, .18, .2 - i * .04), .05, 6)
        m.m('glow', '#ff5010'); m.box(-.22, .12, .1, .22, .15, .26)
        if hasattr(m, 'effect'): m.effect('fire', 0, .2, .2, s=.5); m.light(0, .6, .8, '#ff8a40', 1.6, 7, 'fire')
    if hasattr(m, 'solid'): m.solid(-w / 2, 0, w / 2, d + .1, 1.2)
    m.sub = s0


def shelves(m, x0, x1, h=2.6, d=.32, y0=.0, mat='wood', tint='#7a5a44'):
    s0 = m.sub; m.sub = 0; n = max(1, round((x1 - x0) / 1.0)); bw = (x1 - x0) / n
    m.m(mat, tint); m.box(x0, y0, 0, x1, h, .02, skip='b'); m.box(x0 - .03, h, 0, x1 + .03, h + .08, d + .04, skip='b'); m.box(x0, y0, 0, x1, y0 + .12, d, skip='bd')
    m.box(x0 - .05, h + .08, 0, x1 + .05, h + .11, d + .06, skip='b'); m.box(x0, y0, d, x1, y0 + .04, d + .015, skip='bd', bev=-1)
    for i in range(n + 1): m.box(x0 + i * bw - .02, y0, 0, x0 + i * bw + .02, h, d, skip='b')
    rows = int((h - y0 - .12) / .36)
    for i in range(n): shelfbooks(m, x0 + i * bw + .02, x0 + (i + 1) * bw - .02, y0 + .12, rows, (h - y0 - .12) / rows, .03, d - .03, mat, tint)
    if hasattr(m, 'solid'): m.solid(x0, 0, x1, d)
    m.sub = s0


def rug(m, x, z, w, d, ry=0, mat='rug', tint=None):
    with m.at(x, .012, z, ry=ry), m.use(mat, tint):
        m.quad((-w / 2, 0, d / 2), (w / 2, 0, d / 2), (w / 2, 0, -d / 2), (-w / 2, 0, -d / 2), [(0, 0), (1, 0), (1, 1), (0, 1)] if mat == 'rug' else None)


def beams(m, W, D, H, n=5, along='x', tint='#5a4434', cx=0, cz=0):
    s0 = m.sub; m.sub = 0; m.m('wood', tint)
    for i in range(n):
        if along == 'x': z = cz - D / 2 + D * (i + .5) / n; m.box(cx - W / 2, H - .22, z - .1, cx + W / 2, H, z + .1, skip='tlr')
        else: x = cx - W / 2 + W * (i + .5) / n; m.box(x - .1, H - .22, cz - D / 2, x + .1, H, cz + D / 2, skip='tfb')
    m.sub = s0


def stairs(m, w, n, rise=.18, run=.27, mat=('wood', '#7a5a44'), rail=True, walk=True):
    """Climbs toward -Z from the origin."""
    s0 = m.sub; m.sub = 0; m.m(*mat)
    for i in range(n): m.box(-w / 2, 0 if i < 1 else i * rise - .05, -(i + 1) * run, w / 2, (i + 1) * rise, -i * run + .02)
    for i in range(n): m.box(-w / 2, max(0, i * rise - .3), -(i + 1) * run, w / 2, i * rise, -i * run)
    if rail:
        for sg in (-1, 1):
            m.beam((sg * w / 2, .95, 0), (sg * w / 2, .95 + n * rise, -n * run), .06)
            for i in range(0, n, 2): m.cbox(sg * w / 2, (i + 1) * rise, -(i + .5) * run, .03, .85, .03)
    if walk and hasattr(m, 'floor'): m.floor(-w / 2, 0, w / 2, -n * run, 0, n * rise)
    m.sub = s0


# ------------------------------------------------------------ exteriors
def roof(m, W, D, y, pitch=.7, over=.3, mat=('slate', None), gable=None, along='x', th=.12):
    """Pitched roof over a W x D footprint centred at origin; ridge along `along`."""
    if along == 'z':
        with m.at(ry=PI / 2): return roof(m, D, W, y, pitch, over, mat, gable, 'x', th)
    hw, hd = W / 2 + over, D / 2 + over; rise = D / 2 * pitch; e = y - over * pitch
    m.m(*mat)
    for sg in (1, -1):
        a, b, c, d = (-hw * sg, e, hd * sg), (hw * sg, e, hd * sg), (hw * sg, y + rise, 0), (-hw * sg, y + rise, 0)
        m.quad(a, b, c, d); m.quad(*[(p[0], p[1] - th, p[2]) for p in (a, b, c, d)], flip=True)
        m.quad((a[0], e - th, a[2]), (b[0], e - th, b[2]), b, a)
        for xx, s2 in ((hw, 1), (-hw, -1)):
            q = [(xx, e - th, hd * sg), (xx, y + rise - th, 0), (xx, y + rise, 0), (xx, e, hd * sg)]
            m.face(q, (s2, 0, 0))
    m.beam((-hw, y + rise, 0), (hw, y + rise, 0), .18, .14)
    if mat[0] != 'thatch':
        keep = m.mat, m.tint; r = own(m, W, D)
        if m.near(20):
            n = max(2, int(2 * hw / .9)); G = []  # ridge tiles, each lapped over the last
            for i in range(n + 1):
                for o, k in ((0, 1.12), (.04, 1.)):
                    if (i == n and o) : continue
                    xa = -hw + i * 2 * hw / n + o; lift = r.uniform(-.01, .015) if o else lift if i else 0
                    G.append([(xa, y + rise - .08, .15 * k), (xa, y + rise + .1 * k + lift, .05 * k), (xa, y + rise + .1 * k + lift, -.05 * k), (xa, y + rise - .08, -.15 * k)])
            m.sheet(np.array(G), (0, 1, 0))
        if over >= .15:
            for sg in (1, -1):  # fascia and gutter
                m.m('paint', '#d8d4c8' if mat[0] == 'tiles' else '#2a2c2e'); m.box(-hw, e - th - .08, sg * hd - .02, hw, e - .02, sg * hd + .02, bev=-1)
                m.m('metal', '#1c1c1c'); m.rod((-hw, e - th * .6, sg * (hd + .07)), (hw, e - th * .6, sg * (hd + .07)), .06, 5, caps=False)
            for xx in (-hw, hw):  # barge boards
                m.m('paint', '#d8d4c8' if mat[0] == 'tiles' else '#2a2c2e')
                for sg in (1, -1): m.beam((xx, e - th, sg * hd), (xx, y + rise - th, 0), .04, .16)
        m.mat, m.tint = keep
    else:
        keep = m.mat, m.tint; r = own(m, W, D)
        for sg in (1, -1):  # a rolled, uneven eave
            P = [(-hw + 2 * hw * i / 16, e - th * .6 + r.uniform(-.04, .04), sg * hd) for i in range(17)]
            m.tube(P, [r.uniform(.16, .24) for _ in P], 6, caps=True)
        m.tube([(-hw + 2 * hw * i / 12, y + rise, 0) for i in range(13)], [r.uniform(.25, .32) for _ in range(13)], 6, caps=True)
    if gable:
        m.m(*gable)
        m.tri((W / 2, y, D / 2), (W / 2, y, -D / 2), (W / 2, y + rise, 0)); m.tri((-W / 2, y, -D / 2), (-W / 2, y, D / 2), (-W / 2, y + rise, 0))


def chimney(m, x, y, z, h=2, mat=('brick', None), w=.9, d=.6, pots=2):
    m.m(*mat); m.cbox(x, y, z, w, h, d, skip='d'); m.cbox(x, y + h, z, w + .12, .12, d + .12)
    m.cbox(x, y + h - .1, z, w + .06, .1, d + .06); m.cbox(x, y + h - .4, z, w + .05, .08, d + .05)
    r = own(m, x, z)
    for i in range(pots):
        m.m('matte', r.choice(['#9a5a40', '#8a5038', '#a06a48'])); ph = r.uniform(.35, .55)
        m.lathe([(.13, 0), (.12, .08), (.1, ph - .1), (.125, ph - .07), (.125, ph - .02), (.1, ph), (.07, ph), (.07, ph - .15)], 8, x + (i - (pots - 1) / 2) * .35, y + h + .12, z, smooth=False)


def faces(m, W, D):
    """Yield (side, length) inside a frame on each outer face; x runs left to right seen from outside, +Z outward."""
    for k, (x, z, a, L) in {'s': (-W / 2, D / 2, 0, W), 'n': (W / 2, -D / 2, PI, W), 'e': (W / 2, D / 2, PI / 2, D), 'w': (-W / 2, -D / 2, -PI / 2, D)}.items():
        with m.at(x, 0, z, ry=a): yield k, L


def ext_window(m, x, y, w, h, lit=None, frame='#e6e2d8', kind='sash', state=None, sill=('stone', '#c8c0b0')):
    """Applied window on an outer wall (cheap, slightly proud)."""
    r = m.rng; lit = (r.random() < .25) if lit is None else lit
    o = dict(x=x, y=y, w=w, h=h, kind='rect' if kind in ('sash', 'case') else kind)
    if state == 'board':
        m.m('matte', '#0c0c0c'); fill(m, o, .01); m.m('planks', '#8a7a66')
        for i in range(int(h / .22)):
            if r.random() < .85:
                with m.at(x, y + .12 + i * .22, .04, rz=r.uniform(-.06, .06)): m.box(-w / 2 - .05, -.1, 0, w / 2 + .05, .1, .03, skip='b')
        return
    if lit: m.m('lamp', r.choice(['#ffb060', '#ffc080', '#ff9a50', '#ffd0a0']))
    else: m.m('window', '#1c2228')
    fill(m, o, .012)
    if kind in ('sash', 'case'):
        m.m('paint', frame); f = .06
        m.box(x - w / 2 - f, y - f, 0, x + w / 2 + f, y, .06, skip='b'); m.box(x - w / 2 - f, y + h, 0, x + w / 2 + f, y + h + f, .06, skip='b')
        m.box(x - w / 2 - f, y, 0, x - w / 2, y + h, .06, skip='b'); m.box(x + w / 2, y, 0, x + w / 2 + f, y + h, .06, skip='b')
        nc, nr = (3, 4) if kind == 'sash' else (2, 2)
        for i in range(1, nc): xx = x - w / 2 + w * i / nc; m.quad((xx - .02, y, .03), (xx + .02, y, .03), (xx + .02, y + h, .03), (xx - .02, y + h, .03))
        for j in range(1, nr): yy = y + h * j / nr; m.quad((x - w / 2, yy - .02, .032), (x + w / 2, yy - .02, .032), (x + w / 2, yy + .02, .032), (x - w / 2, yy + .02, .032))
        if sill:
            m.m(*sill); m.box(x - w / 2 - .12, y - .14, 0, x + w / 2 + .12, y - f, .12, skip='b'); m.box(x - w / 2 - .12, y + h + f, 0, x + w / 2 + .12, y + h + f + .16, .05, skip='b')
            if kind == 'sash' and m.near(): m.extrude([(x - .08, y + h + f), (x + .08, y + h + f), (x + .12, y + h + f + .22), (x - .12, y + h + f + .22)], 0, .08)  # keystone
            hint(m, 'sill', x, y - .15, 0, w + .2, min(1.6, y - .6) if y < 3 else 1.6)
    else:
        m.m(*(sill or ('stone', '#b8ae98')))
        head = [(x + px, y + py, .04) for px, py in [(w / 2, 0)] + opening(kind, w, h) + [(-w / 2, 0), (w / 2, 0)]]
        m.tube(head, .07, 3); sp = opening(kind, w, h)[0][1]
        n = max(1, round(w / .6))
        for i in range(1, n): xx = x - w / 2 + w * i / n; m.box(xx - .04, y, 0, xx + .04, y + sp + (h - sp) * .6, .07, skip='b')
        if h > 3: m.box(x - w / 2, y + sp * .5, 0, x + w / 2, y + sp * .5 + .08, .07, skip='b')


def ext_door(m, x, w=1.0, h=2.1, c='#1e2a24', kind='rect', surround=('stone', '#cfc8b8'), y=0):
    o = dict(x=x, y=y, w=w, h=h, kind=kind)
    m.m('gloss' if kind == 'rect' else 'wood', c); fill(m, o, .015)
    if kind == 'rect':
        for i in (-1, 1):
            for a, b in ((.15, .9), (1.15, 1.9)): m.box(x + i * w * .22 - w * .16, y + a, .015, x + i * w * .22 + w * .16, y + min(b, h - .1), .035, skip='b')
        m.m('gold', '#c0a050'); m.ball(x, y + 1.05, .06, .035, 6); m.box(x - .14, y + .99, .015, x + .14, y + 1.04, .03, skip='b', bev=-1)
        if surround:
            m.m(*surround); m.box(x - w / 2 - .15, y, 0, x - w / 2, y + h, .1, skip='b'); m.box(x + w / 2, y, 0, x + w / 2 + .15, y + h, .1, skip='b'); m.box(x - w / 2 - .25, y + h, 0, x + w / 2 + .25, y + h + .2, .2, skip='b')
            m.box(x - w / 2 - .3, y + h + .2, 0, x + w / 2 + .3, y + h + .26, .26, skip='b')
            for sx in (-1, 1): m.box(x + sx * (w / 2 + .02), y + h - .3, .1, x + sx * (w / 2 + .13), y + h, .18, skip='b'); m.box(x + sx * w / 2, y, 0, x + sx * (w / 2 + .18), y + .3, .13, skip='bd')
    elif surround:
        m.m(*surround); m.tube([(x + w / 2, y, .05)] + [(x + px, y + py, .05) for px, py in opening(kind, w, h)] + [(x - w / 2, y, .05)], .1, 5)
    m.m('stone', '#a8a498'); m.box(x - w / 2 - .2, y - .3, 0, x + w / 2 + .2, y + .02, .4, skip='bd')
    hint(m, 'step', x, y, .5, w, h)


def house(m, W=8, D=7, floors=2, fh=2.9, walls=('rubble', None), rf=('tiles', None), pitch=.8, bays=3, kind='case', door_c='#2a3a2a', state=None,
          lit=None, chim=1, sides='nsew', wins='ns', frame='#e6e2d8', solid=True, doorat=None, plinth=True, along='x', roofed=True):
    """Generic detached house or cottage, front facing +Z."""
    H = floors * fh + .3; r = m.rng
    for k, L in faces(m, W, D):
        if k not in sides: continue
        m.m(*walls); m.quad((0, -1.5, 0), (L, -1.5, 0), (L, H, 0), (0, H, 0))
        if plinth: m.m(walls[0], .7); m.box(-.03, -1.5, 0, L + .03, .35, .05, skip='bd')
        if k not in wins: continue
        nb = bays if k in 'ns' else max(1, bays - 1); dx = (doorat if doorat is not None else nb // 2) if k == 's' else -1
        ww, wh = (1.0, 1.7) if kind == 'sash' else (1.2, 1.15) if kind == 'case' else (1.3, 2.0)
        for f in range(floors):
            for i in range(nb):
                x = L * (i + .5) / nb; y = f * fh + (.8 if kind == 'sash' else 1.0)
                if f == 0 and i == dx: ext_door(m, x, c=door_c, kind='rect' if kind in ('sash', 'case') else kind); continue
                ext_window(m, x, y, ww, min(wh, fh - 1.1), lit if state is None else False, frame, kind, state if (state and r.random() < .8) else None)
    if roofed: roof(m, W, D, H, pitch, .3, rf, walls, along)
    q = own(m, W, H, D); fine = m.near(25)
    for k, L in faces(m, W, D):
        if k not in sides or not fine: continue
        if walls[0] in ('ashlar', 'brick', 'plaster') and H > 4 and W > 7 and (walls[0] == 'ashlar' or q.random() < .5):  # quoins
            m.m('stone', '#b0a48c' if walls[0] != 'brick' else '#a89c88')
            st = .32 if H < 9 else .5
            for i in range(int((H - .5) / st)):
                ln = (.5 if i % 2 else .3) * st / .32
                for xa, xb in ((-.02, ln), (L - ln, L + .02)): m.box(xa, .4 + i * st, 0, xb, .4 + i * st + st - .03, .035, skip='bd', bev=-1)
        if roofed and rf[0] != 'thatch' and ((k in 'ns') == (along == 'x')):  # downpipe
            px = .75 if q.random() < .5 else L - .75
            m.m('metal', '#1c1c1c'); m.tube([(px, H - .3, .37), (px, H - .65, .08), (px, .15, .08), (px, .02, .2)], .045, 6)
            for yy in np.arange(1, H - .8, 1.8): m.box(px - .07, yy, 0, px + .07, yy + .05, .13, skip='b', bev=-1)
    for i in range(chim): chimney(m, (W / 2 - .6) * (1 if i == 0 else -1) if along == 'x' else 0, H, 0 if along == 'x' else (D / 2 - .6) * (1 if i == 0 else -1), (D if along == 'x' else W) / 2 * pitch + 1.0, ('brick', None) if walls[0] in ('brick', 'plaster') else walls)
    if solid and hasattr(m, 'solid'): m.solid(-W / 2, -D / 2, W / 2, D / 2, H)


def terrace(m, n, W=5.5, D=10, floors=4, walls=('ashlar', None), fh=3.3, lit=None, state=None, balcony=True, rail=True, vary=None):
    """Row of Georgian town houses running along +X from the origin, fronts at z=0 facing +Z."""
    r = m.rng
    for i in range(n):
        x0 = i * W; fl = floors + (r.random() < .3); H = fl * fh + .6
        wm = vary[i % len(vary)] if vary else walls
        with m.at(x0, 0, 0):
            m.m(*wm); m.quad((0, -.5, 0), (W, -.5, 0), (W, H, 0), (0, H, 0))
            m.quad((0, -.5, -D), (0, -.5, 0), (0, H, 0), (0, H, -D)); m.quad((W, -.5, 0), (W, -.5, -D), (W, H, -D), (W, H, 0)); m.quad((W, -.5, -D), (0, -.5, -D), (0, H, -D), (W, H, -D))
            m.m('stone', '#cfc6b4'); m.box(0, H - .5, 0, W, H - .3, .25, skip='b'); m.box(0, H, -.3, W, H + .1, .06); m.box(0, fh + .1, 0, W, fh + .25, .06, skip='b')
            m.m('slate'); m.quad((0, H - .2, -.3), (W, H - .2, -.3), (W, H + 2, -D / 2), (0, H + 2, -D / 2)); m.quad((W, H - .2, -D), (0, H - .2, -D), (0, H + 2, -D / 2), (W, H + 2, -D / 2))
            chimney(m, .3, H, -D / 2, 3.2, ('brick', None), .7, 2.0, 1)
            q = own(m, i, W)
            for j in (-1, 1): m.m('matte', '#8a5038'); m.lathe([(.13, 0), (.1, .4), (.125, .44), (.1, .5), (0, .5)], 6, .3, H + 3.32, -D / 2 + j * .6, smooth=False)
            m.m('metal', '#1c1c1c'); m.rod((.12, 0, .08), (.12, H - .5, .08), .045, 5, caps=False); m.cbox(.12, H - .8, .1, .24, .25, .2, bev=-1)  # downpipe and hopper
            m.m('stone', '#cfc6b4')
            if m.near(0):
                for j in range(int(W / .5)): m.box(j * .5 + .1, H - .62, 0, j * .5 + .32, H - .5, .14, skip='bt', bev=-1)  # dentils
            if q.random() < .5:  # dormer
                m.m('slate', .8); m.box(W / 2 - .7, H, -2.6, W / 2 + .7, H + 1.7, -1.2, skip='db', bev=-1)
                m.m('window', '#1c2228'); m.quad((W / 2 - .45, H + .6, -1.19), (W / 2 + .45, H + .6, -1.19), (W / 2 + .45, H + 1.5, -1.19), (W / 2 - .45, H + 1.5, -1.19))
                m.m('paint', '#d8d4c8'); m.box(W / 2 - .8, H + 1.7, -2.6, W / 2 + .8, H + 1.8, -1.1, bev=-1)
            nb = 2 if W < 6.5 else 3; dc = r.choice(['#14181c', '#1c2c24', '#4a1418', '#1c2840', '#3a3a3a'])
            for f in range(fl):
                for b in range(nb):
                    x = W * (b + .5) / nb; y = f * fh + .9
                    if f == 0 and b == 0:
                        ext_door(m, x, 1.1, 2.4, dc, y=.3); m.m('lamp' if r.random() < .4 else 'window', '#ffb060' ); fill(m, dict(x=x, y=2.9, w=1.1, h=.55, kind='round'), .02)
                        m.m('stone', '#b0aa9c'); m.box(x - .8, -.3, 0, x + .8, .15, .9, skip='bd'); continue
                    hh = 2.0 if f < 2 else 1.6 if f < fl - 1 else 1.3
                    ext_window(m, x, y - (.5 if f == 1 and balcony else 0), 1.15, hh + (.4 if f == 1 and balcony else 0), lit if not state else False, state=state if state and r.random() < .7 else None)
            if balcony and fl > 2:
                m.m('stone', '#b8b0a0'); m.box(.3, fh + .25, 0, W - .3, fh + .37, .6, skip='b'); railing(m, [(.3, .6), (W - .3, .6)], fh + .37, .9)
                railing(m, [(.3, 0), (.3, .6)], fh + .37, .9); railing(m, [(W - .3, 0), (W - .3, .6)], fh + .37, .9)
            if rail: railing(m, [(W / nb + .1, 1.0), (W - .05, 1.0)], 0, 1.1)
    if hasattr(m, 'solid'): m.solid(0, -D, n * W, 1.05 if rail else .1, 10)


def railing(m, pts, y=0, h=1.1, gap=.25, c='#141414', spikes=True):
    m.m('metal', c)
    for (ax, az), (bx, bz) in zip(pts, pts[1:]):
        with m.at((ax + bx) / 2, 0, (az + bz) / 2): fine = m.near(4)
        L = math.hypot(bx - ax, bz - az); n = max(1, int(L / gap))
        ya = y(ax, az) if callable(y) else y; yb = y(bx, bz) if callable(y) else y
        for hh in (.12, h - .1): m.beam((ax, ya + hh, az), (bx, yb + hh, bz), .03, .03)
        for i in range(n + 1):
            t = i / n; x, z, yy = ax + (bx - ax) * t, az + (bz - az) * t, ya + (yb - ya) * t
            # crossed quads keep railings cheap
            dx, dz = (bx - ax) / L * .015, (bz - az) / L * .015
            q = [(x - dx, yy, z - dz), (x + dx, yy, z + dz), (x + dx, yy + h, z + dz), (x - dx, yy + h, z - dz)]; m.quad(*q, sub=0); m.quad(*q, sub=0, flip=True)
            if fine:
                q = [(x + dz, yy, z - dx), (x - dz, yy, z + dx), (x - dz, yy + h, z + dx), (x + dz, yy + h, z - dx)]; m.quad(*q, sub=0); m.quad(*q, sub=0, flip=True)
                if spikes:  # spear heads
                    ex, ez = dx * 2.4, dz * 2.4; a, b, c = (x + ex, yy + h - .02, z + ez), (x, yy + h + .1, z), (x - ex, yy + h - .02, z - ez)
                    m.tri(a, b, c); m.tri(c, b, a)
                if i % 8 == 0: m.cbox(x, yy, z, .07, h + .05, .07, bev=-1, skip='d'); m.cyl(x, yy + h + .05, z, .06, .1, 4, 0, caps=False)


def battlements(m, L, y, mat, z=0, th=.4, mw=.7, gap=.5, h=.6):
    m.m(*mat); m.box(0, y, z - th, L, y + .4, z + .05)
    n = int(L / (mw + gap)); st = L / max(n, 1)
    for i in range(n):
        m.box(i * st + gap / 2, y + .4, z - th, (i + 1) * st - gap / 2, y + .4 + h, z + .05, skip='d')
        m.box(i * st + gap / 2 - .03, y + .4 + h, z - th - .03, (i + 1) * st - gap / 2 + .03, y + .46 + h, z + .08, skip='d')
    m.box(0, y - .12, z - .1, L, y, z + .12, skip='b')  # string course under the parapet


def pinnacle(m, x, y, z, h=2.5, w=.4, mat=('ashlar', None)):
    m.m(*mat); m.cbox(x, y, z, w, h * .45, w); m.cyl(x, y + h * .45, z, w * .7, h * .55, 4, 0)
    m.cbox(x, y + h * .43, z, w * 1.2, h * .04, w * 1.2)
    for f in (.6, .75): m.cyl(x, y + h * f, z, w * .7 * (1 - (f - .45) / .55) * 1.5, h * .05, 4, w * .3 * (1 - f))  # crockets
    m.ball(x, y + h, z, w * .12, 6)


def college(m, L, D=10, H=9, mat=('ashlar', None), bays=None, kind='tudor', gate=False, lit=None, rf=True, back=True):
    """Collegiate range along +X, front at z=0 facing +Z."""
    bays = bays or max(1, int(L / 5.5)); m.m(*mat)
    m.quad((0, -1, 0), (L, -1, 0), (L, H, 0), (0, H, 0)); m.quad((0, -1, -D), (0, -1, 0), (0, H, 0), (0, H, -D)); m.quad((L, -1, 0), (L, -1, -D), (L, H, -D), (L, H, 0))
    if back: m.quad((L, -1, -D), (0, -1, -D), (0, H, -D), (L, H, -D))
    m.box(-.05, -1, 0, L + .05, .6, .12, skip='bd'); m.box(0, H * .5, 0, L, H * .5 + .15, .1, skip='b')
    battlements(m, L, H, mat)
    for i in range(bays):
        x = L * (i + .5) / bays
        if gate and i == bays // 2: ext_door(m, x, 2.6, 3.8, '#4a3424', 'tudor', mat)
        else: ext_window(m, x, 1.4, 1.6, 2.3, lit, kind=kind, sill=mat)
        ext_window(m, x, H * .5 + 1.0, 1.6, 2.2, lit, kind=kind, sill=mat)
        if i % 2 == 0: m.m(*mat); m.box(i * L / bays - .25, -1, 0, i * L / bays + .25, H * .7, .5, skip='bd'); m.box(i * L / bays - .2, H * .7, 0, i * L / bays + .2, H, .3, skip='b')
    if rf:
        with m.at(L / 2, 0, -D / 2): roof(m, L - .4, D - .8, H, .6, 0, ('slate', None), mat)
        q = own(m, L, H)
        for i in range(1, bays, 3): chimney(m, i * L / bays, H + 1, -D / 2, D * .3 + q.uniform(.8, 1.8), mat, 1.6, .8, 3)
        for i in range(bays):  # water spouts
            if i % 2: m.m(*mat); x = i * L / bays; m.box(x - .12, H - .5, 0, x + .12, H - .25, .7, skip='b')
    for i in range(0, bays, 2):  # weathered set-offs on the buttresses
        m.m(*mat); x = i * L / bays
        m.extrude_x([(.3, H * .7), (.5, H * .7), (.3, H * .7 + .4)], x - .25, x + .25); m.extrude_x([(0, H), (.3, H), (0, H + .5)], x - .2, x + .2)
    if hasattr(m, 'solid'): m.solid(0, -D, L, .3, H)


def tower(m, w, H, mat=('ashlar', None), spire=0, stages=3, pins=True, dome=False):
    for k, L in faces(m, w, w):
        m.m(*mat); m.quad((0, -1, 0), (L, -1, 0), (L, H, 0), (0, H, 0))
        for s in range(stages):
            y = H - (stages - s) * H / (stages + .5) + 1
            ext_window(m, L / 2, y, w * .3, min(5, H / (stages + 1) * .6), False, kind='gothic', sill=mat)
            m.m(*mat); m.box(-.1, y - .8, 0, L + .1, y - .6, .15, skip='b')
        if not dome: battlements(m, L, H, mat)
        m.m(*mat); m.box(-.5, -1, -.5, .5, H * .8, .5); m.box(-.35, H * .8, -.35, .35, H, .35)
    if pins and not dome:
        for sx in (-1, 1):
            for sz in (-1, 1): pinnacle(m, sx * w / 2, H, sz * w / 2, w * .6, w * .1, mat)
    if spire:
        m.m(*mat); m.cyl(0, H, 0, w * .48, spire, 8, 0)
        for f in (.3, .6): m.cyl(0, H + spire * f, 0, w * .48 * (1 - f) + .15, .3, 8, w * .48 * (1 - f))
        for i in range(4):  # lucarnes
            with m.at(ry=i * PI / 2):
                m.m(*mat); rr = w * .48 * .75; m.box(-.5, H + spire * .15, rr - 1, .5, H + spire * .15 + 1.6, rr + .3); m.extrude([(-.6, H + spire * .15 + 1.6), (.6, H + spire * .15 + 1.6), (0, H + spire * .15 + 2.6)], rr - 1, rr + .35)
        m.m('gold', '#a08040'); m.rod((0, H + spire - .5, 0), (0, H + spire + 2, 0), .06, 5); m.box(-.6, H + spire + 1.2, -.04, .6, H + spire + 1.3, .04, bev=-1)
        for i in range(4):
            a = i * PI / 2 + PI / 4; pinnacle(m, math.cos(a) * w * .5, H, math.sin(a) * w * .5, spire * .25, w * .1, mat)
    if dome:
        m.m(*mat); m.cyl(0, H, 0, w * .45, w * .7, 8); m.m('metal', '#5a6a60'); m.lathe([(w * .47, H + w * .7), (w * .45, H + w * .95), (w * .3, H + w * 1.2), (w * .1, H + w * 1.4), (w * .08, H + w * 1.7), (0, H + w * 2.0)], 12)
    if hasattr(m, 'solid'): m.solid(-w / 2, -w / 2, w / 2, w / 2, H)


def church(m, L=14, W=6, H=4.5, mat=('rubble', None), rf=('tiles', None), twr='bell', porch=True, state=None):
    """Parish church, long axis X, west end at -X, door on the south (+Z)."""
    for k, F in faces(m, L, W):
        m.m(*mat); m.quad((0, -1.5, 0), (F, -1.5, 0), (F, H, 0), (0, H, 0))
        if k in 'ns':
            n = max(2, int(L / 4))
            for i in range(n):
                x = F * (i + .5) / n
                if k == 's' and i == n // 2 - (1 if n > 2 else 0) or (k == 's' and n == 2 and i == 0):
                    ext_door(m, x, 1.3, 2.4, '#4a3626', 'gothic', ('stone', '#b0a690'))
                    if porch:
                        with m.at(x, 0, 1.2):
                            m.m(*mat); m.box(-1.4, -1, -1.2, -1.1, 2.6, 1.2); m.box(1.1, -1, -1.2, 1.4, 2.6, 1.2)
                            with m.at(-1.4, 0, 1.2): wall(m, 2.8, 2.6, [dict(x=1.4, w=1.6, h=2.4, kind='gothic')], .3, back=True)
                            roof(m, 2.8, 2.4, 2.6, 1.0, .15, rf, mat, 'z')
                            if hasattr(m, 'solid'): m.solid(-1.4, -1.2, -1.1, 1.2); m.solid(1.1, -1.2, 1.4, 1.2)
                    continue
                ext_window(m, x, 1.5, 1.0, 2.2, False, kind='gothic', sill=('stone', '#b0a690'))
            for i in range(n + 1): m.m(*mat); m.box(F * i / n - .3, -1, 0, F * i / n + .3, H * .75, .6, skip='bd')
        elif k == 'e': ext_window(m, F / 2, 1.6, 2.0, 3.2 if H > 5 else 2.6, False, kind='gothic', sill=('stone', '#b0a690'))
    roof(m, L, W, H, 1.0, .25, rf, mat)
    top = H + W / 2
    if twr == 'bell':
        m.m(*mat); x = -L / 2 + .3
        with m.at(x, top - .6, 0, ry=PI / 2):
            with m.at(-.9, 0, .25): wall(m, 1.8, 2.0, [dict(x=.5, y=.8, w=.5, h=.9, kind='gothic'), dict(x=1.3, y=.8, w=.5, h=.9, kind='gothic')], .5, back=True)
            m.extrude([(-1, 2), (1, 2), (0, 2.8)], -.25, .25); m.box(-.9, -1, -.25, -.9 + .01, 2, .25)
            m.m('gold', '#6a5a30')
            for bx in (-.4, .4): m.lathe([(.18, .95), (.1, 1.2), (0, 1.3)], 8, bx, 0, 0)
    elif twr == 'mid':
        m.m('planks', '#6a6058'); m.cbox(0, top - .8, 0, 1.4, 2.2, 1.4); m.m('matte', '#111111'); m.cbox(0, top + .5, 0, 1.42, .6, .8); m.cbox(0, top + .5, 0, .8, .6, 1.42)
        m.m('slate'); m.cyl(0, top + 1.4, 0, 1.1, 2.2, 4, 0)
    elif twr in ('tower', 'spire'):
        with m.at(-L / 2 - W * .4, 0, 0): tower(m, W * .8, H * 2.8, mat, H * 3 if twr == 'spire' else 0, 2)
    if hasattr(m, 'solid'): m.solid(-L / 2, -W / 2, L / 2, W / 2, H)


def column(m, x, z, h, r=.4, mat=('stone', '#d0c8b8'), y=0):
    m.m(*mat); m.cbox(x, y, z, r * 2.6, r * .5, r * 2.6)
    m.lathe([(r * 1.25, r * .5), (r * 1.25, r * .7), (r * 1.12, r * .8), (r * 1.15, r * .9), (r, r)], 20, x, y, z)
    m.lathe([(r * .85, h - r), (r * .92, h - r * .95), (r * .92, h - r * .88), (r * 1.05, h - r * .8), (r * 1.3, h - r * .4)], 20, x, y, z)
    # fluted shaft in drums
    nf = 65 if getattr(m, 'indoor', True) else 49
    a = np.linspace(0, 2 * PI, nf); fl = 1 - .06 * (np.arange(nf) % 4 == 2) - .03 * (np.arange(nf) % 2)
    drums = max(2, int(h / 2.2)); G = []
    for i in range(drums + 1):
        for off, pinch in ((-.012, .985), (.012, 1.)) if 0 < i < drums else ((0, 1.),):
            t = i / drums; rr = r * (1 - .15 * t ** 1.5) * pinch; yy = y + r + (h - 2 * r) * t + off
            G.append(np.stack([x + np.cos(a) * rr * fl, np.full(nf, yy), z + np.sin(a) * rr * fl], 1))
    m.sheet(np.array(G), lambda c: (c - [x, 0, z]) * [1, 0, 1])
    m.cbox(x, y + h - r * .4, z, r * 2.8, r * .4, r * 2.8)
    if hasattr(m, 'post'): m.post(x, z, r * 1.2)


def portico(m, W, D, H, n=6, mat=('ashlar', None)):
    """Classical portico projecting +Z from z=0."""
    m.m(*mat)
    for i in range(4): m.box(-W / 2 - .6 + i * .0, i * .18 - .5, 0, W / 2 + .6, (i + 1) * .18, D + 1.6 - i * .4)
    for i in range(n): column(m, -W / 2 + .6 + (W - 1.2) * i / (n - 1), D - .6, H, H / 18, mat, .72)
    y = .72 + H; m.m(*mat); m.box(-W / 2, y, 0, W / 2, y + H * .14, D); m.box(-W / 2 - .2, y + H * .14, 0, W / 2 + .2, y + H * .18, D + .2)
    m.box(-W / 2 - .05, y + H * .05, 0, W / 2 + .05, y + H * .065, D + .06, skip='b')
    for i in range(int(W / .35)): m.box(-W / 2 + i * .35 + .1, y + H * .14 - .14, D, -W / 2 + i * .35 + .26, y + H * .14, D + .12, skip='bt', bev=-1)
    m.extrude([(-W / 2 - .2, y + H * .18), (W / 2 + .2, y + H * .18), (0, y + H * .18 + W * .2)], 0, D + .2)
    if hasattr(m, 'floor'): m.floor(-W / 2, D + 1.6, W / 2, D, 0, .72); m.floor(-W / 2, 0, W / 2, D, .72)


def stonewall(m, pts, h=1.1, th=.5, mat=('drystone', None), solid=True, gaps=(), rough=.08, cap=True):
    """Wall following a polyline over the ground."""
    r = m.rng; g = m.gy if hasattr(m, 'gy') else (lambda x, z: 0)
    for si, ((ax, az), (bx, bz)) in enumerate(zip(pts, pts[1:])):
        if si in gaps: continue
        L = math.hypot(bx - ax, bz - az); n = max(1, int(L / 1.0)); ang = math.atan2(bx - ax, bz - az)
        nx, nz = math.cos(ang) * th / 2, -math.sin(ang) * th / 2
        A, B, Cc = [], [], []
        for i in range(n + 1):
            t = i / n; x, z = ax + (bx - ax) * t, az + (bz - az) * t; y = g(x, z); hh = h + r.uniform(-rough, rough)
            A.append([(x + nx * 1.2, y - .4, z + nz * 1.2), (x + nx * .8, y + hh, z + nz * .8)]); B.append([(x - nx * 1.2, y - .4, z - nz * 1.2), (x - nx * .8, y + hh, z - nz * .8)])
            Cc.append([(x + nx * .8, y + hh, z + nz * .8), (x, y + hh + (.12 if cap else 0), z), (x - nx * .8, y + hh, z - nz * .8)])
        m.m(*mat); m.sheet(A, (nx, 0, nz)); m.sheet(B, (-nx, 0, -nz)); m.sheet(Cc, (0, 1, 0))
        if cap and rough > 0:  # coping stones set on edge
            q = own(m, ax, az); t0 = m.tint.copy(); c = 0.
            while c < L - .1:
                wd = q.uniform(.16, .32); t = min(1, (c + wd / 2) / L); f = t * n; i0 = min(n - 1, int(f)); top = Cc[i0][1][1] + (Cc[i0 + 1][1][1] - Cc[i0][1][1]) * (f - i0)
                with m.at(ax + (bx - ax) * t, 0, az + (bz - az) * t):
                    if not m.near(0): c += 2; continue
                m.tint = t0 * q.uniform(.75, 1.1)
                with m.at(ax + (bx - ax) * t, top - .16, az + (bz - az) * t, ry=ang, rx=q.uniform(-.25, .25)):
                    hh = q.uniform(.2, .34); ww = th * q.uniform(.36, .46)
                    m.extrude([(-ww, 0), (ww, 0), (ww * .5, hh), (-ww * .6, hh * .85)], -wd / 2 + .01, wd / 2 - .01)
                c += wd
            m.tint = t0
        for E, f in ((0, -1), (-1, 1)): m.face([A[E][0], B[E][0], B[E][1], A[E][1]], ((bx - ax) * f, 0, (bz - az) * f))
        if solid and hasattr(m, 'solid'):
            with m.at((ax + bx) / 2, 0, (az + bz) / 2, ry=ang): m.solid(-th / 2, -L / 2, th / 2, L / 2, h)


def fence(m, pts, h=1.1, mat=('planks', '#7a6a58'), solid=True, kind='rail'):
    g = m.gy if hasattr(m, 'gy') else (lambda x, z: 0)
    for (ax, az), (bx, bz) in zip(pts, pts[1:]):
        L = math.hypot(bx - ax, bz - az); n = max(1, round(L / 2.2)); m.m(*mat)
        P_ = [(ax + (bx - ax) * i / n, az + (bz - az) * i / n) for i in range(n + 1)]
        for x, z in P_: m.cbox(x, g(x, z) - .3, z, .1, h + .3, .1)
        for (x0, z0), (x1, z1) in zip(P_, P_[1:]):
            y0, y1 = g(x0, z0), g(x1, z1)
            if kind == 'rail':
                for f in (.45, .85): m.beam((x0, y0 + h * f, z0), (x1, y1 + h * f, z1), .04, .1)
            else:
                q = [(x0, y0 - .2, z0), (x1, y1 - .2, z1), (x1, y1 + h, z1), (x0, y0 + h, z0)]; m.quad(*q); m.quad(*q, flip=True)
        if solid and hasattr(m, 'solid'):
            with m.at((ax + bx) / 2, 0, (az + bz) / 2, ry=math.atan2(bx - ax, bz - az)): m.solid(-.1, -L / 2, .1, L / 2, h)


def bridge(m, L=14, W=3.2, rise=1.6, mat=('rubble', None), span=6, deck=0.):
    """Hump-backed stone bridge along Z centred at origin; deck ends at y=deck."""
    n = 16; zs = np.linspace(-L / 2, L / 2, n + 1); top = lambda z: deck + rise * math.cos(min(1, abs(z) / (L / 2)) * PI / 2) ** 1.5
    def under(z):
        if abs(z) >= span / 2: return deck - 3
        return deck - 1.2 + (rise + .6) * math.sqrt(max(0, 1 - (z / (span / 2)) ** 2))
    zz = sorted(set(list(zs) + [-span / 2 - .01, span / 2 + .01] + list(np.linspace(-span / 2, span / 2, 13))))
    m.m(*mat)
    for sg in (1, -1):
        x = sg * W / 2
        k = TILE.get(mat[0], 2); side = lambda G: np.stack([G[..., 2] * sg, G[..., 1]], -1) / k
        G = np.array([[(x, under(z), z), (x, top(z) + .8, z)] for z in zz]); m.sheet(G, (sg, 0, 0), side(G))
        G = np.array([[(x - sg * .3, top(z), z), (x - sg * .3, top(z) + .8, z)] for z in zz]); m.sheet(G, (-sg, 0, 0), side(G))
        G = np.array([[(x + sg * .04, top(z) + .8, z), (x - sg * .34, top(z) + .8, z)] for z in zz]); m.sheet(G, (0, 1, 0))
        for z in (-L / 2, L / 2): m.cbox(x - sg * .15, deck - .5, z, .5, 1.5, .5); m.cbox(x - sg * .15, deck + 1, z, .6, .1, .6); m.ball(x - sg * .15, deck + 1.3, z, .2, 10)
        keep = m.mat, m.tint; q = own(m, sg, L)
        A_, B_ = span / 2, rise + .6
        th_ = np.linspace(0, PI, 400); run = np.r_[0, np.cumsum(np.hypot(np.diff(A_ * np.cos(th_)), np.diff(B_ * np.sin(th_))))]
        nv = (int(run[-1] / .32) | 1) if span < 15 else 0
        tone = AVG.get(mat[0], AVG['stone']) * keep[1] / AVG['stone'] * 1.05
        def pt(f, o):
            a = np.interp(f * run[-1], run, th_); c, s_ = math.cos(a), math.sin(a); nx, ny = c / A_, s_ / B_; l = math.hypot(nx, ny)
            return (c * A_ + nx / l * o, deck - 1.2 + s_ * B_ + ny / l * o)
        for i in range(nv):  # voussoirs round the arch
            a0, a1 = (i + .03) / nv, (i + .97) / nv; ln = .5 if i == nv // 2 else q.uniform(.36, .42)
            m.m('stone'); m.tint = tone * q.uniform(.85, 1.1)
            P = [pt(a0, 0), pt(a1, 0), pt(a1, ln), pt(a0, ln)]
            with m.at(x, 0, 0, ry=-PI / 2): m.extrude(P, -.04 if sg > 0 else -.06, .06 if sg > 0 else .04)
        m.mat, m.tint = keep
        G = np.array([[(x + sg * .06, top(z) - .05, z), (x + sg * .06, top(z) + .08, z)] for z in zz]); m.sheet(G, (sg, 0, 0))
        G = np.array([[(x + sg * .06, top(z) + .08, z), (x, top(z) + .08, z)] for z in zz]); m.sheet(G, (0, 1, 0))
        G = np.array([[(x + sg * .06, top(z) - .05, z), (x, top(z) - .05, z)] for z in zz]); m.sheet(G, (0, -1, 0))
    G = np.array([[(-W / 2, under(z), z), (W / 2, under(z), z)] for z in zz if abs(z) <= span / 2]); m.sheet(G, (0, -1, 0))
    m.m('cobble'); m.sheet(np.array([[(W / 2 - .3, top(z), z), (-W / 2 + .3, top(z), z)] for z in zz]), (0, 1, 0))
    if hasattr(m, 'floor'):
        for a, b in zip(zs, zs[1:]): m.floor(-W / 2, a, W / 2, b, top(a), top(b))
        for sg in (1, -1): m.solid(sg * W / 2 - .15, -L / 2, sg * W / 2 + .15, L / 2, 1)
