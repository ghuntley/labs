"""Los Angeles, 1991: shared building blocks for outdoor sets. `from lakit import *`.

Buildings stand centred on the origin of the current frame with their front toward +Z:
    with s.on(x, z, ry): bungalow(s, 8, 9, wall='#d8c0a0')
Street furniture takes world coordinates on a Land. Every builder accepts `lod=1` for a cheaper far version
(chosen by itself outside the set's bounds) and `seed=` to vary one building. `lit` is True, False, a share 0..1,
or None for the usual mix; windows glow only when the look has its lamps on.

Extra pieces: driveway, crosswalk, signal, stopsign, streetsign, hydrant, mailbox, dumpster, newsbox, bench_stop,
picket, ironfence, palms, median, skyline, lettering.
"""
from setkit import *
from arch import own, hint
import random as _random

STUCCO = ['#d8c8a8', '#cbb49a', '#b4c0b4', '#d4b4a0', '#b8c4c8', '#e2d6bc', '#c4b49a', '#d8c0b0', '#a8b8b0', '#dcc8a0']
TRIM = ['#ece6d8', '#e4dccb', '#f0ece4', '#d8ccb4']
DOORS = ['#6a3a24', '#2e4a44', '#7a2a24', '#3a4a64', '#8a6a3a', '#4a3426', '#c8b898', '#5a6a50']
ACCENT = ['#b8402e', '#2a6a8a', '#d89a2a', '#3a7a58', '#8a3a6a', '#e06a30', '#2a4a7a', '#40a0a0']
SHOPS = ['LIQUOR', 'DONUTS', 'VIDEO RENTAL', 'NAILS', 'CLEANERS', 'TACOS', 'PAWN', 'LAUNDROMAT', 'PIZZA', 'THRIFT', 'BURGERS', 'CHECKS CASHED', 'DELI', 'SHOE REPAIR', 'KARATE', 'TRAVEL']
GLOW = ['#ffc890', '#ffd8a8', '#ffb878', '#ffe8c8', '#a8c0ff', '#ffd0a0']


# ------------------------------------------------------------------ helpers
def _rng(m, k, *a):
    if 'seed' in k: return _random.Random(k['seed'])
    p = m.w((0, 0, 0)); return _random.Random(int(abs(p[0]) * 73.1 + abs(p[2]) * 37.7) * 31 + int(sum(a) * 10))


def _far(m, k):
    if 'lod' in k: return bool(k['lod'])
    return not m.near(k.get('reach', 18))


def _solid(m, W, D, H, x=0, z=0):
    if hasattr(m, 'solid'): m.solid(x - W / 2, z - D / 2, x + W / 2, z + D / 2, H)


def _on(lit, r, share=.35):
    if lit is None: return r.random() < share
    if isinstance(lit, bool): return lit
    return r.random() < lit


def _shade(c, f):
    """A hex colour scaled by f."""
    c = c.lstrip('#'); return '#' + ''.join(f'{max(0, min(255, int(int(c[i:i + 2], 16) * f))):02x}' for i in (0, 2, 4))


def _cell(i):
    u, v = (i % 4) / 4, 1 - (i // 4 + 1) / 4; e = .006; return (u + e, v + e, u + .25 - e, v + .25 - e)


def glaze(m, x, y, w, h, z=0, on=True, cell=0, r=None, c=None, kind='rect'):
    """A pane of the `facade` atlas: 0-3 curtains, 4-7 blinds, 8-11 shops, 12-15 offices and dim rooms."""
    r = r or m.rng
    tint = .02
    if on: tint = c if c is not None else col(GLOW[4] if r.random() < .1 else r.choice(GLOW[:4])) * r.uniform(.55, 1.1)
    u0, v0, u1, v1 = _cell(cell)
    if r.random() < .5: u0, u1 = u1, u0
    with m.use('facade', tint):
        if kind == 'rect': m.card(x, y, z, w, h, (u0, v0, u1, v1))
        else:
            pts = [(-w / 2, 0), (w / 2, 0)] + opening(kind, w, h); P = np.array(pts)
            m.add(np.c_[P[:, 0] + x, P[:, 1] + y, np.full(len(P), z)], triangulate2(P), np.tile([0, 0, 1.], (len(P), 1)),
                  np.c_[u0 + (P[:, 0] / w + .5) * (u1 - u0), v0 + P[:, 1] / h * (v1 - v0)])


def _q(m, x0, y0, x1, y1, z):
    m.quad((x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z), sub=0)


def _b(m, x0, y0, z0, x1, y1, z1, skip='b'):
    m.box(x0, y0, z0, x1, y1, z1, skip=skip, bev=-1, sub=0)


def _bar(m, a, b, w, both=True):
    """A thin flat member in the XY plane."""
    (ax, ay, az), (bx, by, bz) = a, b; dx, dy = bx - ax, by - ay; L = math.hypot(dx, dy) or 1; nx, ny = -dy / L * w / 2, dx / L * w / 2
    q = [(ax - nx, ay - ny, az), (bx - nx, by - ny, bz), (bx + nx, by + ny, bz), (ax + nx, ay + ny, az)]
    m.quad(*q, sub=0)
    if both: m.quad(*q, sub=0, flip=True)


def lettering(s, text, x, y, z, ry=0, w=2, h=.5, bg='#f0ead8', fg='#a02a20', style='shop', lit=True):
    """A sign in the current frame. style: shop | neon | script | road | street | stop | board | plain | hand.
    Lit signs glow after dark."""
    if not hasattr(s, 'meta'): return
    sign(s, text, x, y, z, ry, w, h, bg, fg); s.meta['signs'][-1] += [style, 1 if lit else 0]


# ------------------------------------------------------------------ windows, doors, roofs
def _window(m, x, y, w, h, r, lit=None, style='slider', frame='#e8e4da', z=0, far=False, bars=False, cell=None, share=.35):
    """A window on the wall plane z, facing +Z. style: slider | hung | case | arch | steel | picture."""
    on = _on(lit, r, share); cell = r.randrange(8) if cell is None else cell
    kind = 'round' if style == 'arch' else 'rect'
    glaze(m, x, y, w, h, z + .012, on, cell, r, kind=kind)
    if far: return
    x0, x1, y1 = x - w / 2, x + w / 2, y + h
    f = .035 if style in ('slider', 'steel', 'picture') else .07
    mat = 'metal' if style in ('slider', 'steel', 'picture') else 'paint'
    fc = ('#a8a8a4' if style != 'steel' else '#2a2c2c') if mat == 'metal' and frame == '#e8e4da' else frame
    m.m(mat, fc); zz = z + .03
    if style == 'arch':
        sp = h - w / 2
        m.tube([(x1, y, zz)] + [(x + px, y + py, zz) for px, py in opening('round', w, h)] + [(x0, y, zz)], .035, 4)
        _q(m, x - .02, y, x + .02, y1, zz)
        for j in (1, 2): _q(m, x0, y + sp * j / 2.4 - .02, x1, y + sp * j / 2.4 + .02, zz)
    else:
        d = .05
        _b(m, x0 - f, y - f, z, x1 + f, y, z + d); _b(m, x0 - f, y1, z, x1 + f, y1 + f, z + d)
        _b(m, x0 - f, y, z, x0, y1, z + d, 'btd'); _b(m, x1, y, z, x1 + f, y1, z + d, 'btd')
        if style == 'slider':
            _q(m, x - .02, y, x + .02, y1, zz)
            if r.random() < .5:  # a fly screen over one half
                with m.use('chainlink', .25): m.quad((x, y, zz + .005), (x1, y, zz + .005), (x1, y1, zz + .005), (x, y1, zz + .005), [(0, 0), (w * 4, 0), (w * 4, h * 8), (0, h * 8)])
        elif style == 'picture':
            for t in (.25, .75): _q(m, x0 + w * t - .025, y, x0 + w * t + .025, y1, zz)
        elif style == 'hung':
            _b(m, x0, y + h / 2 - .025, z, x1, y + h / 2 + .025, z + .04, 'blr')
            for t in (1 / 3, 2 / 3): _q(m, x0 + w * t - .015, y + h / 2, x0 + w * t + .015, y1, zz)
        else:
            nc, nr = (max(2, round(w / .45)), max(2, round(h / .45))) if style == 'steel' else (max(2, round(w / .5)), 3)
            for i in range(1, nc): _q(m, x0 + w * i / nc - .018, y, x0 + w * i / nc + .018, y1, zz)
            for j in range(1, nr): _q(m, x0, y + h * j / nr - .018, x1, y + h * j / nr + .018, zz + .002)
    if style in ('hung', 'case', 'arch'):
        _b(m, x0 - .12, y - .13, z, x1 + .12, y - .06, z + .1)
    if bars:
        m.m('metal', '#1c1c1c'); n = max(3, int(w / .16))
        for i in range(n + 1): _q(m, x0 + w * i / n - .012, y - .05, x0 + w * i / n + .012, y1 + .05, z + .09)
        for t in (.08, .5, .92): _q(m, x0 - .04, y + h * t - .015, x1 + .04, y + h * t + .015, z + .092)
    if z == 0 and y > .8: hint(m, 'sill', x, y - .14, 0, w + .1, min(1.2, y - .3))


def _door(m, x, y, r, c=None, style='panel', frame='#e8e4da', w=.95, h=2.1, far=False, screen=False):
    c = c or r.choice(DOORS)
    if style == 'arch':
        o = dict(x=x, y=y, w=w, h=h + .2, kind='round'); m.m('planks', c); fill(m, o, .015)
        if far: return
        m.m('wood', _shade(c, .8))
        for i in range(1, 5): _q(m, x - w / 2 + w * i / 5 - .01, y, x - w / 2 + w * i / 5 + .01, y + h - .2, .02)
        m.m('metal', '#181818'); _b(m, x - .14, y + 1.5, 0, x + .14, y + 1.78, .03)
        for i in range(3): _b(m, x - .1 + i * .09, y + 1.5, .03, x - .08 + i * .09, y + 1.78, .05)
        m.ball(x + w * .32, y + 1.0, .05, .04, 6); return
    m.m('paint', c); _q(m, x - w / 2, y, x + w / 2, y + h, .015)
    if far: return
    if style == 'craft':
        glaze(m, x, y + 1.45, w - .3, .45, .02, True, 14, r)
        m.m('paint', c)
        for t in (1 / 3, 2 / 3): _q(m, x - (w - .3) / 2 + (w - .3) * t - .015, y + 1.45, x - (w - .3) / 2 + (w - .3) * t + .015, y + 1.9, .025)
        _b(m, x - w / 2 + .1, y + 1.36, .015, x + w / 2 - .1, y + 1.41, .06)
        for i in (-1, 1): _b(m, x + i * .2 - .14, y + .2, .015, x + i * .2 + .14, y + 1.2, .03)
    elif style == 'flush':
        for i in range(3): glaze(m, x - .2 + i * .2, y + 1.2 + i * .22, .16, .16, .02, True, 14, r)
    else:
        for i in (-1, 1):
            for a, b in ((.15, .9), (1.1, 1.9)): _b(m, x + i * w * .21 - w * .15, y + a, .015, x + i * w * .21 + w * .15, y + b, .03)
    m.m('gold', '#c0a050'); m.ball(x + w / 2 - .1, y + 1.0, .06, .035, 6)
    m.m('paint', frame)
    _b(m, x - w / 2 - .09, y, 0, x - w / 2, y + h, .05, 'bd'); _b(m, x + w / 2, y, 0, x + w / 2 + .09, y + h, .05, 'bd'); _b(m, x - w / 2 - .09, y + h, 0, x + w / 2 + .09, y + h + .1, .05)
    if screen:
        m.m('metal', '#b0b0aa'); zz = .09
        for a in ((x - w / 2, y, x + w / 2, y + .05), (x - w / 2, y + h - .05, x + w / 2, y + h), (x - w / 2, y, x - w / 2 + .05, y + h), (x + w / 2 - .05, y, x + w / 2, y + h), (x - w / 2, y + .95, x + w / 2, y + 1.0)): _q(m, *a, zz)
        m.m('chainlink', .2); m.quad((x - w / 2, y, zz - .005), (x + w / 2, y, zz - .005), (x + w / 2, y + h, zz - .005), (x - w / 2, y + h, zz - .005), [(0, 0), (8, 0), (8, 16), (0, 16)])


def _sconce(m, x, y, c='#ffc080', light=False, z=0):
    m.m('metal', '#1c1a18'); _b(m, x - .06, y - .12, z, x + .06, y + .12, z + .04); _b(m, x - .09, y + .12, z + .04, x + .09, y + .16, z + .22, '')
    m.m('lamp', c); _b(m, x - .06, y - .1, z + .07, x + .06, y + .12, z + .19, 't')
    if hasattr(m, 'effect'):
        m.effect('glow', x, y, z + .2, s=1.6, i=.6, night=1, c=c)
        if light: m.light(x, y, z + .6, c, .9, 7)


def _walls(m, W, D, H, mat, y0=-1.0, sides='nsew'):
    m.m(*mat)
    for k, L in faces(m, W, D):
        if k in sides: m.quad((0, y0, 0), (L, y0, 0), (L, H, 0), (0, H, 0))


def _eave_tiles(m, a, b, out, r, step=.32):
    """The open mouths of barrel tiles along an eave from a to b."""
    a, b, out = V(a), V(b), nrm(out); L = np.linalg.norm(b - a); n = max(1, int(L / step)); t = (b - a) / L; up = V(0, 1, 0)
    rad = L / n / 2 * .95; vs, ns, ts = [], [], []
    ang = np.linspace(0, PI, 5)
    for i in range(n):
        c = a + t * (i + .5) * L / n - up * .03 + out * r.uniform(-.01, .03); o = len(vs)
        for an in ang:
            d = t * math.cos(an) + up * math.sin(an) * .8
            vs += [c + d * rad, c + d * rad - out * .4 + up * .16]; ns += [nrm(d), nrm(d)]
        for j in range(4):
            q = o + j * 2; ts += [(q, q + 2, q + 1), (q + 1, q + 2, q + 3)]
        o2 = len(vs); vs.append(c - out * .05); ns.append(out)
        for an in ang: vs.append(c + (t * math.cos(an) + up * math.sin(an) * .8) * rad - out * .05); ns.append(out)
        for j in range(4): ts.append((o2, o2 + 1 + j, o2 + 2 + j))
    vs, ns, ts = np.array(vs), np.array(ns), np.array(ts)
    f = np.cross(vs[ts[:, 1]] - vs[ts[:, 0]], vs[ts[:, 2]] - vs[ts[:, 0]]); flip = (f * ns[ts].sum(1)).sum(1) < 0; ts[flip] = ts[flip][:, ::-1]
    m.add(vs, ts, ns)


def hiproof(m, W, D, y, pitch=.4, over=.5, mat=('claytile', None), under=('wood', '#5a4030'), far=False, r=None, fascia='#e8e0d0'):
    """Hipped roof over a W x D footprint."""
    r = r or m.rng
    if D > W:
        with m.at(ry=PI / 2): return hiproof(m, D, W, y, pitch, over, mat, under, far, r, fascia)
    hw, hd = W / 2 + over, D / 2 + over; rise = hd * pitch; e = y - over * pitch; rx = hw - hd; top = e + rise
    k = TILE.get(mat[0], 2) or 2; sl = math.hypot(hd, rise)
    m.m(*mat)
    C4 = [(-hw, e, hd), (hw, e, hd), (hw, e, -hd), (-hw, e, -hd)]; R0, R1 = (-rx, top, 0), (rx, top, 0)
    for i in range(4):
        a, b = C4[i], C4[(i + 1) % 4]; L = math.dist(a, b)
        if i % 2 == 0:
            c, d = (R1, R0) if i == 0 else (R0, R1)
            m.quad(a, b, c, d, [(0, 0), (L / k, 0), ((L - hd) / k, sl / k), (hd / k, sl / k)])
        else: m.tri(a, b, R1 if i == 1 else R0, [(0, 0), (L / k, 0), (L / 2 / k, sl / k)])
    clay = mat[0] == 'claytile'
    if not far:
        for i in range(4):
            m.tube([V(C4[i]) + (0, .03, 0), V(R0 if i in (0, 3) else R1) + (0, .05, 0)], .11 if clay else .06, 5)
        if rx > .1: m.tube([V(R0) + (0, .05, 0), V(R1) + (0, .05, 0)], .13 if clay else .07, 5)
        if clay and m.near(6):
            for i, o in enumerate(((0, 0, 1), (1, 0, 0), (0, 0, -1), (-1, 0, 0))): _eave_tiles(m, C4[i], C4[(i + 1) % 4], o, r)
    m.m(*under); m.quad((-hw, e - .08, -hd), (hw, e - .08, -hd), (hw, e - .08, hd), (-hw, e - .08, hd))
    m.m(*(('wood', under[1]) if clay else ('paint', fascia)))
    m.box(-hw, e - .16, -hd, hw, e, hd, skip='td', bev=-1)


def gableroof(m, W, D, y, pitch=.4, over=.5, mat=('shingles', None), gable=('stucco', '#d8c8a8'), along='x', trim='#e8e0d0', far=False, r=None, rafters=False, rake=None):
    """Gabled roof; ridge along `along`."""
    r = r or m.rng
    if along == 'z':
        with m.at(ry=PI / 2): return gableroof(m, D, W, y, pitch, over, mat, gable, 'x', trim, far, r, rafters, rake)
    rake = over if rake is None else rake
    hw, hd = W / 2 + rake, D / 2 + over; rise = D / 2 * pitch; e = y - over * pitch; clay = mat[0] == 'claytile'
    for sg in (1, -1):
        a, b, c, d = V(-hw * sg, e, hd * sg), V(hw * sg, e, hd * sg), V(hw * sg, y + rise, 0), V(-hw * sg, y + rise, 0)
        m.m(*mat); m.quad(a, b, c, d)
        dn = V(0, -.1, 0); m.m('wood' if clay or rafters else 'paint', '#6a4c36' if clay or rafters else trim)
        m.quad(a + dn, b + dn, c + dn, d + dn, flip=True); m.quad(a + dn * 1.6, b + dn * 1.6, b, a)
        for xx, s2 in ((hw, 1), (-hw, -1)):
            q = [(xx, e - .16, hd * sg), (xx, y + rise - .16, 0), (xx, y + rise, 0), (xx, e, hd * sg)]; m.face(q, (s2, 0, 0))
        if not far:
            if clay:
                m.m(*mat)
                if m.near(6): _eave_tiles(m, a, b, (0, 0, sg), r)
            if rafters or clay:
                m.m('wood', '#5a4030')
                for xx in np.arange(-W / 2 + .2, W / 2, .7):
                    m.beam((xx, y - .14, sg * D / 2), (xx, e - .14, sg * (hd - .05)), .06, .12)
    m.m(*mat)
    if clay: m.tube([(-hw, y + rise + .03, 0), (hw, y + rise + .03, 0)], .14, 6, caps=True)
    else: m.box(-hw, y + rise - .04, -.12, hw, y + rise + .04, .12, skip='d', bev=-1)
    if gable:
        m.m(*gable); m.tri((W / 2, y, D / 2), (W / 2, y, -D / 2), (W / 2, y + rise, 0)); m.tri((-W / 2, y, -D / 2), (-W / 2, y, D / 2), (-W / 2, y + rise, 0))
    return rise


def _shed(m, x0, x1, y, depth, drop, mat, far=False, r=None):
    """A lean-to roof projecting from the wall plane toward +Z."""
    r = r or m.rng; m.m(*mat)
    a, b, c, d = (x0, y - drop, depth), (x1, y - drop, depth), (x1, y, 0), (x0, y, 0); m.quad(a, b, c, d)
    if mat[0] == 'claytile' and not far and m.near(6): _eave_tiles(m, a, b, (0, 0, 1), r)
    m.m('wood', '#5a4030'); dn = [(p[0], p[1] - .1, p[2]) for p in (a, b, c, d)]; m.quad(*dn, flip=True); m.quad(dn[0], dn[1], b, a)
    for i, j, s in ((0, 3, -1), (1, 2, 1)): m.face([dn[i], dn[j], (a, b, c, d)[j], (a, b, c, d)[i]], (s, 0, 0))


def _flatroof(m, W, D, H, mat, par=.5, cap=None, units=1, r=None, far=False):
    r = r or m.rng; t = .2
    m.m('tarmac', .8); m.quad((-W / 2, H, D / 2), (W / 2, H, D / 2), (W / 2, H, -D / 2), (-W / 2, H, -D / 2))
    m.m(*mat)
    for k, L in faces(m, W, D):
        m.quad((0, H, 0), (L, H, 0), (L, H + par, 0), (0, H + par, 0)); m.quad((L, H, -t), (0, H, -t), (0, H + par, -t), (L, H + par, -t))
        with m.use(*(cap or ('concrete', '#a8a49c'))): m.box(-.04, H + par, -t - .04, L + .04, H + par + .08, .04, skip='d' if far else '', bev=-1)
    if not far:
        for _ in range(units):
            x, z = r.uniform(-W / 3, W / 3), r.uniform(-D / 3, D / 6)
            m.m('metal', '#9a9c9a'); m.cbox(x, H, z, 1.4, .9, 1.0, skip='d'); m.m('matte', '#2a2a2a'); m.cyl(x, H + .9, z, .35, .03, 10)
            m.m('metal', '#8a8a88'); m.cyl(x + 1.5, H, z + .5, .08, .7, 6)


def _steps(m, x, w, h, depth=.9, mat=('concrete', '#b0aa9e'), n=None):
    n = n or max(1, round(h / .16)); m.m(*mat)
    for i in range(n): m.box(x - w / 2, -.3, 0, x + w / 2, h * (n - i) / n, depth + i * .3, skip='bd')
    if hasattr(m, 'floor'): m.floor(x - w / 2, 0, x + w / 2, depth, h); m.floor(x - w / 2, depth, x + w / 2, depth + n * .3, h, 0)


def _side_windows(m, W, D, r, lit, style, frame, y=1.2, w=1.2, h=1.2, far=False, sides='new', per=4.0):
    for k, L in faces(m, W, D):
        if k not in sides: continue
        n = max(1, int(L / per))
        for i in range(n):
            if r.random() < .8: _window(m, L * (i + .5) / n + r.uniform(-.3, .3), y, w, h, r, lit, style, frame, far=far or k == 'n')


# ------------------------------------------------------------------ houses
def bungalow(m, W=8, D=9, wall=None, roofc=None, style='spanish', lit=None, **k):
    """One-storey house. style: 'spanish' (clay tile, arches), 'ranch' (low shingle roof, garage), 'craftsman' (gabled porch).
    Options: trim, door (colour), doorx (offset of the front door from centre), bars (security bars), porch (bool),
    garage (bool, ranch), drive (length of driveway in metres), light (a real porch light), number. Returns {'door': (x, y, z)} in world space."""
    r = _rng(m, k, W, D); far = _far(m, k)
    fn = {'ranch': _ranch, 'craftsman': _craftsman}.get(style, _spanish)
    dx, dy, dz = fn(m, W, D, wall, roofc, lit, r, far, k)
    if k.get('solid', True): _solid(m, W, D, 3.2)
    return {'door': tuple(float(v) for v in m.w((dx, dy, dz)))}


def _spanish(m, W, D, wall, roofc, lit, r, far, k):
    wall = wall or r.choice(['#e6dcc6', '#e0d0b4', '#dcc4a8', '#e8e0d0', '#d8b8a0', '#c8c8b8', '#b8c4c4'])
    wm, rm = ('stucco', wall), ('claytile', roofc); H = 3.1; fl = .3
    frame = r.choice(['#5a3c28', '#e8e0d0', '#3a5a58', '#6a4a30']); dc = k.get('door') or r.choice(['#6a4028', '#5a3824', '#2e5a58', '#7a3a28'])
    flat = k.get('flat', r.random() < .45)
    _walls(m, W, D, H, wm)
    dx = k.get('doorx', r.choice([0, -W * .18, W * .18]) if W > 7 else 0)
    if flat:
        _flatroof(m, W, D, H, wm, .45, ('claytile', roofc), 0, r, far)
    else:
        (hiproof(m, W, D, H, .38, .45, rm, far=far, r=r) if r.random() < .5 else gableroof(m, W, D, H, .4, .4, rm, wm, 'x' if W >= D else 'z', far=far, r=r))
    with m.at(-W / 2, 0, D / 2):
        x = W / 2 + dx
        # shaped parapet over the entry
        if flat:
            m.m(*wm); pw = min(W * .45, 3.6) / 2; cx = min(max(x, pw + .2), W - pw - .2)
            prof = [(cx - pw, H + .4), (cx + pw, H + .4)] + [(cx + pw * math.cos(a), H + .5 + .25 + .75 * math.sin(a) ** 1.5 - .25 * math.cos(a) ** 8) for a in np.linspace(0, PI, 11)]
            m.extrude(prof, -.22, 0)
            m.m(*rm); m.tube([(px, py + .04, -.11) for px, py in prof[2:]], .13, 5)
            m.m('matte', '#2a2420')
            for i in (-1, 0, 1): _q(m, cx + i * .3 - .05, H + .6, cx + i * .3 + .05, H + 1.05, .01)
        # entry porch
        porch = k.get('porch', True)
        if porch:
            pw, pd = 2.2, 1.3; m.m(*wm)
            o = dict(x=pw / 2, y=fl, w=1.4, h=2.45, kind='round')
            with m.at(x - pw / 2, 0, pd):
                wall_(m, pw, H - .1, [o], .25, y0=-.5, back=True)
                m.m(*wm); m.quad((0, -.5, -pd), (0, -.5, 0), (0, H - .1, 0), (0, H - .1, -pd)); m.quad((pw, -.5, 0), (pw, -.5, -pd), (pw, H - .1, -pd), (pw, H - .1, 0))
                m.quad((.25, fl, -.25), (.25, fl, -pd), (.25, H - .3, -pd), (.25, H - .3, -.25)); m.quad((pw - .25, fl, -pd), (pw - .25, fl, -.25), (pw - .25, H - .3, -.25), (pw - .25, H - .3, -pd))
                m.quad((0, H - .3, -pd), (pw, H - .3, -pd), (pw, H - .3, 0), (0, H - .3, 0))
            _shed(m, x - pw / 2 - .2, x + pw / 2 + .2, H + .35, pd + .25, .55, rm, far, r)
            m.m(*wm)
            for s_, xx in ((-1, x - pw / 2), (1, x + pw / 2)): m.face([(xx, H - .1, 0), (xx, H - .1, pd), (xx, H + .25, 0)], (s_, 0, 0))
            _steps(m, x, pw - .3, fl, pd + .3, ('terracotta', None))
            if hasattr(m, 'solid'):
                for s_ in (-1, 1): m.solid(x + s_ * .7, 0, x + s_ * pw / 2, pd, 3)
        else:
            _steps(m, x, 1.8, fl, .9, ('terracotta', None))
            _shed(m, x - 1, x + 1, fl + 2.75, .7, .3, rm, far, r)
        _door(m, x, fl, r, dc, 'arch', far=far)
        if not far: _sconce(m, x + (1.35 if porch else .85), fl + 1.9, light=k.get('light', False))
        # windows either side
        for a, b in ((.5, x - 1.7), (x + 1.7, W - .5)):
            span = b - a
            if span < 1.0: continue
            if span > 2.6:
                cx = (a + b) / 2
                if r.random() < .6:
                    for i in (-1, 0, 1): _window(m, cx + i * .85, fl + .8, .7, 1.7, r, lit, 'arch', frame, far=far)
                else:
                    _window(m, cx, fl + .8, min(2.2, span - .3), 1.5, r, lit, 'case', frame, far=far, bars=k.get('bars', False))
                    if not far: _shed(m, cx - 1.3, cx + 1.3, fl + 2.75, .5, .25, rm, far, r)
            else: _window(m, (a + b) / 2, fl + .9, min(1.3, span), 1.4, r, lit, 'case' if r.random() < .6 else 'arch', frame, far=far, bars=k.get('bars', False))
    _side_windows(m, W, D, r, lit, 'case', frame, fl + .9, 1.1, 1.3, far)
    if r.random() < .6:  # stucco chimney on a flank
        s_ = r.choice((-1, 1)); m.m(*wm); cx = s_ * (W / 2 + .3)
        m.box(cx - .35, -1, -1.6, cx + .35, 2.0, .2, skip='d'); m.box(cx - .3, 2.0, -1.2, cx + .3, H + 2.0, -.3, skip='d')
        m.m(*rm); m.cbox(cx, H + 2.3, -.75, .8, .12, 1.1, bev=-1); m.m(*wm)
        for a in (-1, 1):
            for b in (-1, 1): m.cbox(cx + a * .22, H + 2.0, -.75 + b * .37, .14, .3, .14, skip='td', bev=-1)
    return dx, fl, D / 2


wall_ = wall


def _ranch(m, W, D, wall, roofc, lit, r, far, k):
    wall = wall or r.choice(STUCCO); wm = ('stucco', wall); rm = ('shingles', roofc or r.choice([None, '#6a5a4c', '#5a5a58', '#7a6450', '#4e4a48']))
    trim = k.get('trim') or r.choice(TRIM); H = 2.75; fl = .15
    garage = k.get('garage', W >= 9)
    _walls(m, W, D, H, wm)
    if r.random() < .65: hiproof(m, W, D, H, .3, .7, rm, ('paint', trim), far, r, trim)
    else: gableroof(m, W, D, H, .3, .6, rm, ('siding', k.get('gable') or _shade(wall, .85)), 'x', trim, far, r)
    side = r.choice((-1, 1)); gw = min(4.8, W * .38) if garage else 0
    with m.at(-W / 2, 0, D / 2):
        gx = (gw / 2 + .5) if side < 0 else (W - gw / 2 - .5)
        a, b = ((gw + 1.0, W - .4) if side < 0 else (.4, W - gw - 1.0)) if garage else (.4, W - .4)
        if garage:
            gc = r.choice([trim, '#c8b898', _shade(wall, .9), '#8a6a50']); m.m('paint', gc); _q(m, gx - gw / 2, 0, gx + gw / 2, 2.15, .015)
            if not far:
                for j in range(1, 4): _b(m, gx - gw / 2, j * .54 - .02, .015, gx + gw / 2, j * .54 + .02, .035, 'blr')
                n = int(gw / .8)
                for i in range(n):
                    px = gx - gw / 2 + gw * (i + .5) / n
                    if i % 2 == 0 or gw < 3: glaze(m, px, 1.72, gw / n - .25, .3, .02, False, 15, r)
                m.m('paint', trim); _b(m, gx - gw / 2 - .12, 0, 0, gx - gw / 2, 2.27, .07, 'bd'); _b(m, gx + gw / 2, 0, 0, gx + gw / 2 + .12, 2.27, .07, 'bd'); _b(m, gx - gw / 2, 2.15, 0, gx + gw / 2, 2.27, .07)
            dl = k.get('drive', 6)
            if dl:
                m.m('sidewalk', '#b8b0a4'); m.box(gx - gw / 2 - .1, -.2, 0, gx + gw / 2 + .1, .04, dl, skip='d', bev=-1)
                if hasattr(m, 'meta'):
                    P = m.w(np.array([(gx - gw / 2, 0, 0), (gx + gw / 2, 0, dl)])); m.meta.setdefault('nograss', []).append([float(P[:, 0].min()), float(P[:, 2].min()), float(P[:, 0].max()), float(P[:, 2].max())])
        x = W / 2 + k['doorx'] if 'doorx' in k else (a + .9 if side < 0 else b - .9)
        # brick or stone wainscot
        if r.random() < .6 and not far:
            m.m(r.choice(['brick', 'cinder', 'rubble']), r.choice([None, '#a88a70', '#b0a898']))
            for p, q in ((a - .4 if not (garage and side < 0) else a, x - .7), (x + .7, b + .4 if not (garage and side > 0) else b)):
                if q - p > .3: m.box(max(0, p), -.3, 0, min(W, q), .75, .06, skip='bd')
        _door(m, x, fl, r, k.get('door'), r.choice(['flush', 'panel']), trim, far=far, screen=r.random() < .5)
        m.m('concrete', '#b0aa9e'); m.box(x - 1.0, -.3, 0, x + 1.0, fl, 1.3, skip='bd')
        if hasattr(m, 'floor'): m.floor(x - 1.0, 0, x + 1.0, 1.3, fl)
        if k.get('porch', True):
            m.m('paint', trim); m.box(x - 1.3, H - .25, 0, x + 1.3, H - .1, 1.5, skip='b')
            for s_ in (-1, 1): m.cbox(x + s_ * 1.1, 0, 1.35, .1, H - .25, .1, skip='td', bev=-1)
        if not far: _sconce(m, x + .8, fl + 1.8, light=k.get('light', False))
        p, q = (x + 1.6, b) if side < 0 or not garage else (a, x - 1.6)
        if 'doorx' in k: p, q = max(((a, x - 1.6), (x + 1.6, b)), key=lambda t: t[1] - t[0])
        span = q - p
        if span > 1.2:
            pw = min(2.8, span - .2); px = p + pw / 2 + .1 if p > x else q - pw / 2 - .1
            _window(m, px, .85, pw, 1.4, r, lit, 'picture', far=far, bars=k.get('bars', False), share=.6)
            if span > pw + 2.2:
                ox = q - .9 if p > x else p + .9; _window(m, ox, 1.05, 1.5, 1.15, r, lit, 'slider', far=far, bars=k.get('bars', False))
                if r.random() < .4 and not far:
                    m.m('paint', r.choice(DOORS))
                    for s_ in (-1, 1): _b(m, ox + s_ * 1.0 - .2, 1.0, 0, ox + s_ * 1.0 + .2, 2.25, .04)
    _side_windows(m, W, D, r, lit, 'slider', '#e8e4da', 1.1, 1.4, 1.1, far)
    if r.random() < .5: m.m('brick', '#a08070'); m.cbox(-side * W * .2, H, -D * .15, .7, D * .15 + 1.0, 1.1, skip='d')
    return x - W / 2, fl, D / 2


def _craftsman(m, W, D, wall, roofc, lit, r, far, k):
    wall = wall or r.choice(['#8a9478', '#b8a888', '#7a8a94', '#a88a70', '#c8b898', '#8a7a68', '#9aa08a'])
    wm = ('siding', wall); rm = ('shingles', roofc or r.choice([None, '#5a5048', '#6a5a4a'])); trim = k.get('trim') or r.choice(TRIM)
    fl = .55; H = 3.3; pd = min(2.2, D * .25); BD = D - pd
    with m.at(0, 0, -pd / 2):
        _walls(m, W, BD, H, wm)
        m.m('concrete', '#8a847a'); m.box(-W / 2 - .03, -1, -BD / 2 - .03, W / 2 + .03, fl, BD / 2 + .03, skip='d', bev=-1)
        rise = gableroof(m, W, BD, H, .42, .7, rm, wm, 'z', trim, far, r, True, .6)
        if not far:
            m.m('paint', trim)
            for sx in (-1, 1):
                for sz in (-1, 1): m.cbox(sx * W / 2, fl, sz * BD / 2, .14, H - fl, .14, skip='td', bev=-1)
            with m.at(0, 0, BD / 2):  # gable vent and knee braces
                _b(m, -.5, H + rise * .35, 0, .5, H + rise * .35 + .5, .05); m.m('matte', '#2a2622')
                for i in range(5): _q(m, -.42, H + rise * .35 + .06 + i * .09, .42, H + rise * .35 + .1 + i * .09, .055)
                m.m('wood', '#6a4c36')
                for s_ in (-1, 1): m.beam((s_ * (W / 2 - .1), H - .6, 0), (s_ * (W / 2 - .1), H - .05, .55), .1, .12)
        _side_windows(m, W, BD, r, lit, 'hung', trim, fl + .8, 1.0, 1.4, far)
    z0 = D / 2 - pd; dx = k.get('doorx', 0 if W < 7 else r.choice([-.2, .2, 0]) * W)
    pw = W if r.random() < .5 else min(W, 4.2); px = 0 if pw == W else max(-W / 2 + pw / 2, min(W / 2 - pw / 2, dx))
    with m.at(0, 0, z0):
        _door(m, dx, fl, r, k.get('door'), 'craft', trim, far=far)
        for a, b in ((-W / 2 + .5, dx - 1.0), (dx + 1.0, W / 2 - .5)):
            n = int((b - a) / 1.5)
            for i in range(min(n, 2)): _window(m, a + (b - a) * (i + .5) / min(n, 2), fl + .8, 1.1, 1.45, r, lit, 'hung', trim, far=far, bars=k.get('bars', False), share=.5)
        m.m('boards', '#8a7a6a'); m.box(px - pw / 2, -.5, 0, px + pw / 2, fl, pd, skip='bd')
        if hasattr(m, 'floor'): m.floor(px - pw / 2, 0, px + pw / 2, pd, fl)
        with m.at(0, 0, pd): _steps(m, dx, 1.6, fl, .02, ('concrete', '#a8a296'))
        # tapered columns on piers
        cols = [px - pw / 2 + .3, px + pw / 2 - .3] + ([c for c in (dx - 1.1, dx + 1.1) if px - pw / 2 + 1.5 < c < px + pw / 2 - 1.5] if pw > 6 else [])
        for c in cols:
            m.m('brick', '#9a7a68'); m.cbox(c, fl, pd - .3, .5, .8, .5, skip='d')
            m.m('paint', trim)
            with m.at(c, fl + .8, pd - .3, ry=PI / 4): m.cyl(0, 0, 0, .26, H - fl - 1.25, 4, .16, caps=False)
        m.m('paint', trim); m.box(px - pw / 2, H - .45, pd - .42, px + pw / 2, H - .2, pd - .18)
        if not far:
            for a, b in zip(sorted(cols), sorted(cols)[1:]):
                if a < dx < b: continue
                m.box(a, fl + .75, pd - .34, b, fl + .82, pd - .26, bev=-1)
                for xx in np.arange(a + .35, b - .3, .16): _q(m, xx - .02, fl, xx + .02, fl + .75, pd - .3); m.quad((xx + .02, fl, pd - .3), (xx - .02, fl, pd - .3), (xx - .02, fl + .75, pd - .3), (xx + .02, fl + .75, pd - .3))
            _sconce(m, dx + .75, fl + 1.8, light=k.get('light', False))
        if pw == W: _shed(m, -W / 2 - .4, W / 2 + .4, H + .25, pd + .5, .55, rm, far, r)
        else:
            with m.at(px, 0, pd / 2 - .6): gableroof(m, pw, pd + 1.2, H - .2, .45, .4, rm, wm, 'z', trim, far, r, True, .4)
            m.m('paint', trim); m.quad((px - pw / 2, H - .2, 0), (px + pw / 2, H - .2, 0), (px + pw / 2, H - .2, pd), (px - pw / 2, H - .2, pd))
    return dx, fl, z0


# ------------------------------------------------------------------ shops
def _awning(m, x0, x1, y, c, depth=1.2, drop=.6, stripe=None, far=False):
    n = max(1, int((x1 - x0) / .4)) if stripe and not far else 1
    for i in range(n):
        a, b = x0 + (x1 - x0) * i / n, x0 + (x1 - x0) * (i + 1) / n
        m.m('cloth', stripe if i % 2 else c)
        q = [(a, y - drop, depth), (b, y - drop, depth), (b, y, 0), (a, y, 0)]; m.quad(*q); m.quad(*q, flip=True)
        q = [(a, y - drop - .25, depth), (b, y - drop - .25, depth), (b, y - drop, depth), (a, y - drop, depth)]; m.quad(*q); m.quad(*q, flip=True)
    m.m('cloth', c)
    for xx in (x0, x1): m.tri((xx, y - drop, depth), (xx, y, 0), (xx, y - drop, 0)); m.tri((xx, y - drop, 0), (xx, y, 0), (xx, y - drop, depth))


def storefront(m, W=10, D=12, H=4.5, wall=None, name=None, lit=None, **k):
    """Flat-roofed shop with a glazed front, parapet and a sign band. `name` is lettered on the sign (a list names several bays).
    Options: style 'strip' (mansard or canopy mini-mall) | 'old' (brick or deco main street), bays, accent, awning, closed (shutters down), neon."""
    r = _rng(m, k, W, D); far = _far(m, k)
    style = k.get('style') or r.choice(['strip', 'strip', 'old'])
    wall = wall or r.choice(STUCCO); wm = ('warehouse', None) if style == 'old' and r.random() < .4 else ('stucco', wall)
    H = max(H, 4.2); names = list(name) if isinstance(name, (list, tuple)) else [name] if name else None
    bays = k.get('bays') or (len(names) if names and len(names) > 1 else max(1, round(W / 7)) if not names else 1)
    names = names or [r.choice(SHOPS) for _ in range(bays)]
    acc = k.get('accent') or r.choice(ACCENT)
    _walls(m, W, D, H, wm, sides='new'); _flatroof(m, W, D, H, wm, .4, units=max(1, bays), r=r, far=far)
    bw = W / bays; top = 2.9; rec = .25
    with m.at(-W / 2, 0, D / 2):
        m.m(*wm); m.quad((0, top, 0), (W, top, 0), (W, H, 0), (0, H, 0))
        for i in range(bays):
            x0, x1 = i * bw + .3, (i + 1) * bw - .3; cx = (x0 + x1) / 2
            m.m(*wm); m.box(i * bw - (.3 if i else 0), -1, -rec, x0, top, 0, skip='btd', bev=-1)
            if i == bays - 1: m.box(x1, -1, -rec, W, top, 0, skip='btd', bev=-1)
            m.quad((x0, top, -rec), (x1, top, -rec), (x1, top, 0), (x0, top, 0))
            on = _on(lit, r, .7); closed = k.get('closed', False)
            nm = names[i % len(names)]; c2 = acc if bays == 1 or 'accent' in k else r.choice(ACCENT)
            if closed:
                m.m('shutter', '#9a9a98'); _q(m, x0, 0, x1, top, -rec + .05); on = False
            else:
                m.m('tile' if r.random() < .5 else wm[0], _shade(c2, .8) if r.random() < .5 else '#8a847a'); m.box(x0, -1, -rec - .1, x1, .5, -rec + .06, skip='bd', bev=-1)
                n = max(2, round((x1 - x0) / 1.8)); pw = (x1 - x0) / n; di = r.randrange(n)
                cell = {'LAUNDROMAT': 9, 'CLEANERS': 9, 'DONUTS': 10, 'TACOS': 10, 'PIZZA': 10, 'BURGERS': 10, 'DELI': 10, 'VIDEO RENTAL': 11}.get(nm, r.choice([8, 8, 10, 12]))
                gc = col(r.choice(['#fff0d8', '#e8f4ff', '#ffe0b0'])) * r.uniform(.7, 1.0)
                for j in range(n):
                    px = x0 + (j + .5) * pw
                    if j == di:
                        glaze(m, px, .5, pw, top - .5, -rec, on, cell, r, gc)
                        m.m('metal', '#3a3a3a' if style == 'strip' else '#2a2420'); _q(m, px - pw / 2, 0, px + pw / 2, .5, -rec)
                        if not far:
                            _b(m, px - .5, 0, -rec, px - .44, 2.2, -rec + .05); _b(m, px + .44, 0, -rec, px + .5, 2.2, -rec + .05); _b(m, px - .5, 2.15, -rec, px + .5, 2.22, -rec + .05)
                            m.m('chrome', '#c0c0c0'); _b(m, px + .3, .9, -rec, px + .33, 1.3, -rec + .08)
                    else: glaze(m, px, .5, pw, top - .5, -rec, on, cell, r, gc)
                    if j and not far: m.m('metal', '#8a8a88' if style == 'strip' else '#2a2420'); _b(m, px - pw / 2 - .03, .5, -rec, px - pw / 2 + .03, top, -rec + .06, 'btd')
                if not far:
                    m.m('metal', '#8a8a88' if style == 'strip' else '#2a2420'); _b(m, x0, 2.4, -rec, x1, 2.46, -rec + .06, 'blr')
                    if on and k.get('neon', r.random() < .6):
                        nx = x0 + pw * ((di + 1) % n + .5); nc = r.choice(['#ff3020', '#ff40a0', '#30c0ff', '#40ff80'])
                        m.m('neon', nc); _q(m, nx - .35, 1.75, nx + .35, 1.79, -rec + .03); _q(m, nx - .35, 2.05, nx + .35, 2.09, -rec + .03)
                        for t in range(5): _q(m, nx - .3 + t * .14, 1.85, nx - .24 + t * .14, 1.99, -rec + .03)
                    if r.random() < .5:  # posters in the glass
                        for _ in range(r.randint(1, 3)):
                            px = r.uniform(x0 + .4, x1 - .4); m.m('matte', r.choice(['#e8d040', '#e86a50', '#f0f0e8', '#70c0e0'])); _q(m, px - .25, .8, px + .25, 1.5, -rec + .02)
            # sign band
            sw = min(x1 - x0 - .2, 7); sy = top + .35; sh = min(1.0, H - sy - .1)
            bg = r.choice(['#f2eee2', '#f2eee2', '#f0d040', c2, '#1e2430']); fg = c2 if bg in ('#f2eee2',) else '#f4f0e4' if bg != '#f0d040' else '#a02018'
            m.m('metal', '#6a6a68'); m.box(cx - sw / 2 - .05, sy - .05, 0, cx + sw / 2 + .05, sy + sh + .05, .18, skip='b')
            if not far or k.get('signs'): lettering(m, nm, cx, sy + sh / 2, .19, 0, sw, sh, bg, fg, r.choice(['shop', 'shop', 'script']), on)
            else: m.m('lamp' if on else 'paint', bg); _q(m, cx - sw / 2, sy, cx + sw / 2, sy + sh, .19)
            if k.get('awning', style == 'old' and r.random() < .6): _awning(m, x0, x1, top + .2, c2, stripe='#ece6d8' if r.random() < .6 else None, far=far)
        if style == 'strip':
            kind = k.get('canopy') or r.choice(['mansard', 'flat', 'tile'])
            if kind == 'flat':
                m.m('paint', _shade(wall, 1.05)); m.box(-.1, top - .05, 0, W + .1, top + .25, 1.8, skip='b')
                m.m('paint', acc); m.box(-.12, top + .05, 1.8, W + .12, top + .15, 1.82, skip='b', bev=-1)
                if not far:
                    m.m('lamp', '#fff0d0')
                    for i in range(int(W / 3)): xx = 1.5 + i * 3; m.quad((xx - .3, top - .06, .7), (xx + .3, top - .06, .7), (xx + .3, top - .06, 1.1), (xx - .3, top - .06, 1.1))
            else:  # mansard cap over the sign band
                mat = ('claytile', None) if kind == 'tile' else ('shingles', '#6a5040')
                y0 = H - .05; m.m(*mat); m.quad((-.2, y0, .9), (W + .2, y0, .9), (W, y0 + 1.3, 0), (0, y0 + 1.3, 0))
                m.face([(-.2, y0, .9), (0, y0 + 1.3, 0), (0, y0, 0)], (-1, 0, 0)); m.face([(W + .2, y0, .9), (W, y0 + 1.3, 0), (W, y0, 0)], (1, 0, 0))
                m.m('paint', '#d8d0c0'); m.quad((-.2, y0, 0), (W + .2, y0, 0), (W + .2, y0, .9), (-.2, y0, .9))
        else:
            m.m('concrete', '#c8c0b0'); m.box(-.05, H + .1, 0, W + .05, H + .35, .25, skip='b'); m.box(0, top + .05, 0, W, top + .2, .12, skip='b', bev=-1)
            m.m(*wm); m.box(W * .3, H + .4, -.25, W * .7, H + 1.1, 0, skip='d')
    if not far:
        with m.at(W / 2, 0, -D / 2, ry=PI):
            for i in range(bays):
                m.m('paint', '#6a6e70'); _q(m, bw * (i + .5) - .5, 0, bw * (i + .5) + .5, 2.1, .015)
                m.m('lamp', '#ffd8a0'); _b(m, bw * (i + .5) - .15, 2.5, 0, bw * (i + .5) + .15, 2.7, .15)
    if k.get('solid', True): _solid(m, W, D, H)


# ------------------------------------------------------------------ apartments
def _starburst(m, x, y, z, R=1.0, c='#d8b050', n=12, mat='gold'):
    m.m(mat, c)
    for i in range(n):
        a = i / n * 2 * PI; L = R if i % 2 == 0 else R * .6; ca, sa = math.cos(a), math.sin(a); w = R * .07
        m.tri((x - sa * w, y + ca * w, z), (x + ca * L, y + sa * L, z), (x + sa * w, y - ca * w, z))
        m.tri((x - sa * w, y + ca * w, z), (x + sa * w, y - ca * w, z), (x + ca * L, y + sa * L, z))


def _rail(m, x0, x1, y, z, c='#1c1c1c', h=1.0, far=False, gap=.14):
    m.m('metal', c); _b(m, x0, y + h - .04, z - .02, x1, y + h, z + .02, '')
    if far: return
    _q(m, x0, y + .1, x1, y + .13, z)
    for xx in np.arange(x0, x1 + .01, gap):
        q = [(xx - .012, y, z), (xx + .012, y, z), (xx + .012, y + h, z), (xx - .012, y + h, z)]; m.quad(*q, sub=0); m.quad(*q, sub=0, flip=True)


def apartments(m, W=16, D=14, floors=3, wall=None, lit=None, **k):
    """Boxy stucco apartment block. floors == 2 (or style='dingbat') gives a dingbat on stilts over its carport;
    otherwise a courtyard block with balconies. Options: style 'dingbat' | 'block' | 'spanish', name, accent, cars (fill the carport)."""
    r = _rng(m, k, W, D); far = _far(m, k)
    style = k.get('style') or ('dingbat' if floors <= 2 else r.choice(['block', 'block', 'spanish']))
    wall = wall or r.choice(['#d8c8b0', '#c8d0c0', '#e0c0b0', '#c0ccd4', '#e4d8b8', '#d0b8c0', '#b8c8b8']); wm = ('stucco', wall)
    acc = k.get('accent') or r.choice(['#4a8a8a', '#c86a4a', '#d8a840', '#6a7aa8', '#8aa060', '#b86a80'])
    fh = 2.9; H = floors * fh + .2
    if style == 'dingbat':
        cp = min(5.5, D * .45); y1 = fh
        with m.at(0, 0, -cp / 2):
            _walls(m, W, D - cp, y1, wm)
            with m.at(-W / 2, 0, (D - cp) / 2):
                for i in range(max(1, int(W / 6))): _door(m, 2 + i * 6, 0, r, acc, 'flush', far=True)
            if k.get('solid', True): _solid(m, W, D - cp, H)
        m.m(*wm)
        for kk, L in faces(m, W, D): m.quad((0, y1, 0), (L, y1, 0), (L, H, 0), (0, H, 0))
        m.m('stucco', _shade(wall, .9)); m.quad((-W / 2, y1, D / 2 - cp), (W / 2, y1, D / 2 - cp), (W / 2, y1, D / 2), (-W / 2, y1, D / 2))
        m.m('tarmac'); m.quad((-W / 2, .03, D / 2 + 1), (W / 2, .03, D / 2 + 1), (W / 2, .03, D / 2 - cp), (-W / 2, .03, D / 2 - cp))
        n = max(2, round(W / 2.8)); bw = W / n
        for i in range(n + 1):
            x = -W / 2 + .15 + (W - .3) * i / n; m.m('metal', '#2a2a2a'); m.cyl(x, 0, D / 2 - .3, .06, y1, 6, caps=False)
            if hasattr(m, 'post'): m.post(x, D / 2 - .3, .1)
            if i < n and not far:
                m.m('marking', '#d8d8d0'); m.quad((x - .05, .04, D / 2), (x + .05, .04, D / 2), (x + .05, .04, D / 2 - cp + .3), (x - .05, .04, D / 2 - cp + .3))
                m.m('lamp', '#fff0d0'); m.quad((x + bw / 2 - .4, y1 - .01, D / 2 - 3), (x + bw / 2 + .4, y1 - .01, D / 2 - 3), (x + bw / 2 + .4, y1 - .01, D / 2 - 2.8), (x + bw / 2 - .4, y1 - .01, D / 2 - 2.8))
                if hasattr(m, 'prop') and r.random() < k.get('cars', .5): m.prop(r.choice(('sedan', 'sedan2', 'car2', 'car3')) + '_s', x + bw / 2, 0, D / 2 - cp / 2 + .2, PI)
        _flatroof(m, W, D, H, wm, .3, ('paint', acc), 1, r, far)
        with m.at(-W / 2, 0, D / 2):
            m.m('paint', acc); m.box(-.05, y1 - .1, 0, W + .05, y1 + .25, .06, skip='b', bev=-1)
            # broad eave
            m.m('paint', '#ece6da'); m.box(-.6, H, -.1, W + .6, H + .18, 1.2, skip='b')
            pw = W * .38; m.m(r.choice(['cinder', 'rubble', 'tile']), r.choice(['#c8b8a0', acc, '#a89880'])); m.box(.4, y1 + .25, 0, .4 + pw, H, .05, skip='btd', bev=-1)
            _starburst(m, .4 + pw * .5, y1 + 1.9, .08, .7, '#e0c070')
            nm = k.get('name', r.choice(['The Capri', 'Casa Linda', 'Shangri-La', 'The Aloha', 'Villa Rosa', 'Kon Tiki']))
            if nm and not far: lettering(m, nm, .4 + pw * .5, y1 + .8, .07, 0, min(pw - .4, 3.4), .7, _shade(wall, .95), '#3a2a20', 'script', False)
            rest = W - pw - 1.2; nw = max(1, int(rest / 3))
            for i in range(nw): _window(m, pw + .8 + rest * (i + .5) / nw, y1 + .9, 2.0, 1.4, r, lit, 'slider', far=far, share=.45)
        for f in range(1, floors): _side_windows(m, W, D, r, lit, 'slider', '#e8e4da', f * fh + .9, 1.6, 1.2, far, per=3.5)
        return
    _walls(m, W, D, H, wm)
    sp = style == 'spanish'
    if sp: hiproof(m, W, D, H, .35, .5, ('claytile', None), far=far, r=r)
    else: _flatroof(m, W, D, H, wm, .6, None, 2, r, far)
    ws = 'case' if sp else 'slider'; fr = '#5a4030' if sp else '#e8e4da'
    for kk, L in faces(m, W, D):
        n = max(1, int(L / 3.6)); bw = L / n; mid = n // 2
        if not sp and not far:
            m.m('stucco', _shade(wall, .85))
            for f in range(1, floors): _b(m, -.03, f * fh - .08, 0, L + .03, f * fh + .08, .04)
        for f in range(floors):
            for i in range(n):
                x = (i + .5) * bw; y = f * fh
                if kk == 's' and i == mid and f == 0:
                    _door(m, x, .15, r, None, 'arch' if sp else 'flush', w=1.6, h=2.3, far=far); _steps(m, x, 2.6, .15, 1.2)
                    if not far:
                        _sconce(m, x - 1.2, 2.0, light=k.get('light', False)); _sconce(m, x + 1.2, 2.0)
                        if not sp: m.m('paint', acc); m.box(x - 1.6, 2.7, 0, x + 1.6, 2.9, 1.6, skip='b')
                        if k.get('name'): lettering(m, k['name'], x, 3.3, .03, 0, 3, .6, wall, '#3a2a20', 'script', False)
                    continue
                if kk == 's' and f > 0 and i % 2 == (mid + 1) % 2 and not far:
                    _window(m, x, y + .1, 2.0, 2.1, r, lit, 'slider' if not sp else 'case', fr, share=.45)
                    m.m('concrete', '#b8b2a8'); m.box(x - 1.5, y - .12, 0, x + 1.5, y + .05, 1.3, skip='b')
                    if sp or r.random() < .5:
                        _rail(m, x - 1.5, x + 1.5, y + .05, 1.28)
                        for s_ in (-1, 1):
                            with m.at(x + s_ * 1.48, 0, 1.28 if s_ > 0 else 0, ry=s_ * PI / 2): _rail(m, 0, 1.28, y + .05, 0, gap=.2)
                    else:
                        m.m('stucco', acc if r.random() < .5 else wall); m.box(x - 1.5, y + .05, 1.2, x + 1.5, y + 1.05, 1.3, bev=-1)
                        for s_ in (-1, 1): m.box(x + s_ * 1.5, y + .05, 0, x + s_ * 1.4, y + 1.05, 1.2, skip='bf', bev=-1)
                    if r.random() < .3: m.m('terracotta'); m.cyl(x + 1.0, y + .05, .9, .2, .4, 8, .25)
                    continue
                _window(m, x, y + .95, 1.7 if not sp else 1.3, 1.3 if not sp else 1.5, r, lit, 'arch' if sp and f == floors - 1 else ws, fr, far=far or kk == 'n', bars=(f == 0 and not sp and r.random() < .4))
                if not far and not sp and kk != 'n' and r.random() < .18:
                    m.m('enamel', '#c8c4b8'); _b(m, x - .35, y + .45, 0, x + .35, y + .88, .45, 'b')
    if k.get('solid', True): _solid(m, W, D, H)


# ------------------------------------------------------------------ industry and towers
def warehouse(m, W=24, D=20, H=8, wall='#8a5a48', **k):
    """Industrial block. Options: mat 'warehouse' | 'concrete' | 'cinder' | 'iron', docks (roller doors), saw (sawtooth roof), lit, name, tank."""
    r = _rng(m, k, W, D); far = _far(m, k); lit = k.get('lit')
    mat = k.get('mat') or ('warehouse' if wall == '#8a5a48' else r.choice(['concrete', 'cinder']))
    wm = (mat, None if wall == '#8a5a48' else wall)
    _walls(m, W, D, H, wm)
    if k.get('saw', r.random() < .35):
        n = max(2, int(D / 6)); d = D / n
        for i in range(n):
            z0 = -D / 2 + i * d
            m.m('iron', '#7a7c7c'); m.quad((-W / 2, H, z0 + d), (W / 2, H, z0 + d), (W / 2, H + 2.2, z0), (-W / 2, H + 2.2, z0))
            m.m('tower', col('#ffe0b0') * .8); m.quad((W / 2, H, z0), (-W / 2, H, z0), (-W / 2, H + 2.2, z0), (W / 2, H + 2.2, z0))
            m.m(*wm); m.face([(W / 2, H, z0), (W / 2, H, z0 + d), (W / 2, H + 2.2, z0)], (1, 0, 0)); m.face([(-W / 2, H, z0), (-W / 2, H, z0 + d), (-W / 2, H + 2.2, z0)], (-1, 0, 0))
    else: _flatroof(m, W, D, H, wm, .7, None, 2, r, far)
    for kk, L in faces(m, W, D):
        n = max(1, int(L / 5)); bw = L / n; lo = far or kk == 'n'
        for i in range(n + 1):
            if lo: break
            m.m(wm[0], wm[1]); x = min(max(i * bw, .3), L - .3); m.box(x - .3, -1, 0, x + .3, H + .2, .18, skip='bd', bev=-1)
        docks = k.get('docks', max(1, n // 2)) if kk == 's' else 0
        for i in range(n):
            x = (i + .5) * bw
            if H > 5: _window(m, x, max(4.4, H - 3.6) if docks else H * .5, min(3.4, bw - 1.2), min(2.2, H * .3), r, lit, 'steel', far=lo, cell=r.choice([12, 13, 13]), share=.3)
            if i < docks:
                m.m('shutter', r.choice(['#8a8c8c', '#7a6a58', '#5a6a70', '#a09a88'])); _q(m, x - 1.7, 1.1, x + 1.7, 4.3 if H > 6 else H - 1, .02)
                if not lo:
                    m.m('metal', '#3a3a3a'); _b(m, x - 1.85, 4.3 if H > 6 else H - 1, 0, x + 1.85, (4.3 if H > 6 else H - 1) + .35, .35)
                    m.m('rubber', '#1a1a1a')
                    for s_ in (-1, 1): _b(m, x + s_ * 1.3 - .12, .6, 1.5, x + s_ * 1.3 + .12, 1.05, 1.62)
                    m.m('lamp', '#ffc080'); _b(m, x + 2.1, 4.0, 0, x + 2.4, 4.2, .3)
            elif kk == 's' and i == docks:
                m.m('paint', r.choice(['#4a5a50', '#6a3a30', '#505860'])); _q(m, x - .5, 0, x + .5, 2.2, .02)
                if not lo: m.m('metal', '#555555'); m.box(x - .9, 2.5, 0, x + .9, 2.6, .9, skip='b')
        if docks:
            m.m('concrete', '#9a968e'); m.box(.3, -1, 0, docks * bw - .3, 1.1, 1.5, skip='bd')
            if hasattr(m, 'solid'): m.solid(.3, 0, docks * bw - .3, 1.5, 1.1)
        if kk == 's' and k.get('name'): lettering(m, k['name'], L / 2, H - .6 if H > 8 else H + .2, .2, 0, min(L * .6, 14), 1.0, '#d8d0c0', '#2a2a2a', 'plain', False)
        if not lo and kk in 'ew' and r.random() < .7:  # downpipe and conduit
            m.m('metal', '#6a6a66'); m.rod((1.0, 0, .25), (1.0, H, .25), .07, 6, caps=False); m.rod((1.0, 3.2, .22), (L * .6, 3.2, .22), .025, 4, caps=False)
            m.m('enamel', '#8a8c88'); _b(m, L * .6, 1.2, 0, L * .6 + .8, 2.2, .3)
    if k.get('tank', not far and H > 7 and r.random() < .3):
        with m.at(W * .25, H, -D * .2):
            m.m('metal', '#2a2a2a')
            for a in range(4): m.rod((math.cos(a * 1.57 + .78) * 1.8, 0, math.sin(a * 1.57 + .78) * 1.8), (math.cos(a * 1.57 + .78) * 1.6, 3, math.sin(a * 1.57 + .78) * 1.6), .08, 4, caps=False)
            m.m('planks', '#7a6450'); m.lathe([(0, 3), (2.2, 3), (2.2, 7), (2.3, 7)], 14); m.m('iron', '#555555'); m.lathe([(2.4, 7), (0, 8.4)], 14)
    if k.get('solid', True): _solid(m, W, D, H)


def highrise(m, W=30, D=30, H=80, wall='#6a7480', **k):
    """Distant office tower for skylines. Cheap. style: 'glass' | 'stepped' | 'round' | 'slab'."""
    r = _rng(m, k, W, H); style = k.get('style') or r.choice(['glass', 'stepped', 'slab', 'round', 'glass'])
    g = col(r.choice(['#ffe8c0', '#e0ecff', '#ffd8a0'])) * r.uniform(.6, 1.0); off = r.randrange(6) / 6

    def shaft(w, d, y0, y1):
        m.m('tower', g)
        for kk, L in faces(m, w, d):
            u = max(1, round(L / 24)); v0, v1 = round(y0 / 4) / 6 + off, round(y1 / 4) / 6 + off
            m.quad((0, y0, 0), (L, y0, 0), (L, y1, 0), (0, y1, 0), [(0, v0), (u, v0), (u, v1), (0, v1)])
        m.m('concrete', wall); m.quad((-w / 2, y1, d / 2), (w / 2, y1, d / 2), (w / 2, y1, -d / 2), (-w / 2, y1, -d / 2))
        for sx in (-1, 1):
            for sz in (-1, 1): m.cbox(sx * w / 2, y0, sz * d / 2, 1.6, y1 - y0, 1.6, skip='d', bev=-1)
        m.box(-w / 2 - .3, y1 - 1, -d / 2 - .3, w / 2 + .3, y1 + 1.5, d / 2 + .3, skip='d', bev=-1)
    if style == 'round':
        R = W / 2; m.m('tower', g); seg = 16; n = max(1, round(2 * PI * R / 24))
        for i in range(seg):
            a, b = -i / seg * 2 * PI, -(i + 1) / seg * 2 * PI
            m.quad((R * math.cos(a), -2, R * math.sin(a)), (R * math.cos(b), -2, R * math.sin(b)), (R * math.cos(b), H, R * math.sin(b)), (R * math.cos(a), H, R * math.sin(a)), [(i / seg * n, 0), ((i + 1) / seg * n, 0), ((i + 1) / seg * n, H / 24), (i / seg * n, H / 24)])
        m.m('concrete', wall); m.lathe([(R + .4, H - 1), (R + .4, H + 2), (R * .7, H + 2), (R * .6, H + 8), (0, H + 10)], seg, smooth=False)
        m.m('lamp', '#fff0d0'); m.lathe([(R * .71, H + 3), (R * .69, H + 4.5)], seg, smooth=False)
    elif style == 'stepped':
        shaft(W, D, -2, H * .6); shaft(W * .75, D * .75, H * .6, H * .85); shaft(W * .5, D * .5, H * .85, H)
        m.m('concrete', wall); m.lathe([(W * .3, H), (0, H + W * .5)], 4, a0=PI / 4, a1=PI / 4 + 2 * PI, smooth=False)
    else:
        shaft(W, D if style == 'glass' else D * .6, -2, H); m.m('concrete', _shade(wall, .8)); m.cbox(0, H, 0, W * .4, 5, D * .3, skip='d', bev=-1)
        if style == 'slab':
            m.m('concrete', wall)
            for kk, L in faces(m, W, D * .6):
                for x in np.arange(4, L - 2, 6): m.box(x - .5, -2, 0, x + .5, H, .8, skip='btd', bev=-1)
    if H > 60:
        m.m('metal', '#888888'); m.cyl(0, H, 0, .4, 14, 4, .1, caps=False); m.m('neon', '#ff2010'); m.cbox(0, H + 14, 0, .8, .8, .8)


def skyline(s, cx, cz, n=14, spread=120, h=(40, 160), seed=3):
    """A cluster of distant towers around (cx, cz)."""
    r = _random.Random(seed)
    for i in range(n):
        a, d = r.uniform(0, 6.28), spread * math.sqrt(r.random()); x, z = cx + math.cos(a) * d, cz + math.sin(a) * d
        with s.at(x, s.gy(x, z), z, ry=r.choice([0, .5, .8])): highrise(s, r.uniform(24, 40), r.uniform(24, 40), h[0] + (h[1] - h[0]) * (1 - d / spread) * r.uniform(.5, 1), r.choice(['#6a7480', '#8a8478', '#4a5058', '#a09888']))


# ------------------------------------------------------------------ streets
def _resample(P, step=3.0):
    P = np.asarray(P, float); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    n = max(1, int(math.ceil(d[-1] / step))); t = np.linspace(0, d[-1], n + 1)
    Q = np.c_[np.interp(t, d, P[:, 0]), np.interp(t, d, P[:, 1])]
    T = nrm(np.gradient(Q, axis=0)); return Q, T, np.c_[-T[:, 1], T[:, 0]], t


class _Road:
    def __init__(s, st, P, step=3.0):
        s.st = st; s.P, s.T, s.N, s.d = _resample(P, step); s.L = s.d[-1]
        s.y = np.array([st.gy(*p) for p in s.P])

    def at(s, d, off=0., lift=0.):
        x = np.interp(d, s.d, s.P[:, 0]); z = np.interp(d, s.d, s.P[:, 1]); nx = np.interp(d, s.d, s.N[:, 0]); nz = np.interp(d, s.d, s.N[:, 1])
        return (x + nx * off, float(np.interp(d, s.d, s.y)) + lift, z + nz * off)

    def yaw(s, d): i = min(len(s.d) - 1, int(np.searchsorted(s.d, d))); return math.atan2(s.T[i, 0], s.T[i, 1])

    def strip(s, prof, mat, tint=None, d0=0., d1=None, out=(0, 1, 0), lift=None, cols=None):
        """Sweeps a cross-section [(offset, height), ...] along the road."""
        d1 = s.L if d1 is None else d1
        if d1 - d0 < .05: return
        ds = [d0] + [d for d in s.d if d0 + .2 < d < d1 - .2] + [d1]
        G = np.array([[s.at(d, o, (lift(d) if lift else 1) * h if h > .03 else h) for o, h in prof] for d in ds])
        s.st.m(mat, tint)
        if isinstance(out, str):  # 'in' faces the centre line, 'out' away from it
            i = int(np.searchsorted(s.d, ds[0]).clip(0, len(s.d) - 1)); sg = math.copysign(1, prof[0][0]) * (-1 if out == 'in' else 1)
            out = (sg * s.N[i, 0], .3, sg * s.N[i, 1])
            a, b, c = G[0, 0], G[0, 1], G[1, 1]; s.st.grid(G, flip=np.cross(b - a, c - a) @ np.array(out) < 0); return
        s.st.sheet(G, out)


def street(s, pts, w=12, walk=3, lanes=2, name='road', verge=0, **k):
    """An asphalt street along `pts` with kerbs, pavements `walk` wide and lane markings. Records s.paths[name].
    Options: drives=[(d, side, width)] dropped kerbs and aprons at distance d along the street,
    gaps=[(d0, d1, side)] openings in kerb and pavement for side streets, cross=[d, ...] crosswalks, red=[(d0, d1, side)] red kerbs,
    centre='double'|'dash'|None, mat='tarmac', sides=(1, -1), park=True adds parking Ts. Side +1 lies to the right of travel, along (-tz, tx): travelling +X, side +1 is +Z."""
    P = spline(pts, 8) if len(pts) > 2 else np.asarray(pts, float)
    R = _Road(s, P, k.get('step', 3.0)); hw = w / 2; K = .14; mat = k.get('mat', 'tarmac')
    drives = k.get('drives', []); gaps = k.get('gaps', []); sides = k.get('sides', (1, -1))
    R.strip([(-hw, .03), (-hw / 2, .05), (0, .06), (hw / 2, .05), (hw, .03)], mat, k.get('tint'))
    if hasattr(s, 'S') and not k.get('nopaint'):
        dd = pdist(s.X, s.Z, R.P[::2] if len(R.P) > 4 else R.P); tot = hw + verge + walk
        lay = next((l for l in s.layers if l in ('tarmac', 'asphalt', 'road', 'concrete', 'sidewalk', 'paving', 'gravel')), None)
        if lay: s.paint(lay, 1 - sstep(tot - .5, tot + .5, dd))
    for sg in sides:
        cuts = sorted([(a, b) for a, b, sd in gaps if sd in (sg, 0)])
        runs, c = [], 0.
        for a, b in cuts:
            if a > c: runs.append((c, a))
            c = max(c, b)
        if c < R.L: runs.append((c, R.L))
        mydr = [(d, dw) for d, sd, dw in drives if sd == sg]
        def low(d, mydr=mydr):
            f = 1.
            for c0, dw in mydr: f = min(f, .25 + .75 * float(sstep(dw / 2, dw / 2 + 1.0, abs(d - c0))))
            return f
        o = lambda v: sg * (hw + v)
        for a, b in runs:
            if not walk and not verge: continue
            # finer sampling around dropped kerbs
            sub = R
            if mydr:
                extra = sorted(set([d for d in R.d] + [c0 + e for c0, dw in mydr for e in (-dw / 2 - 1, -dw / 2, dw / 2, dw / 2 + 1) if 0 < c0 + e < R.L]))
                sub = _Road.__new__(_Road); sub.__dict__.update(R.__dict__); sub.d = np.array(extra)
                sub.P = np.array([[np.interp(d, R.d, R.P[:, i]) for i in (0, 1)] for d in extra]); sub.N = nrm(np.array([[np.interp(d, R.d, R.N[:, i]) for i in (0, 1)] for d in extra])); sub.y = np.interp(extra, R.d, R.y)
            sub.strip([(o(-.45), .035), (o(0), .02)], 'concrete', '#a8a49c', a, b)                      # gutter
            sub.strip([(o(0), -.1), (o(0), .03), (o(.01), K - .02), (o(.03), K), (o(.18), K)], 'concrete', '#b4b0a6', a, b, 'in', low)  # kerb
            if verge: sub.strip([(o(.18), K - .01), (o(.18 + verge), K - .01)], k.get('vergemat', 'lawn'), None, a, b, (0, 1, 0), low)
            if walk:
                e = .18 + verge
                sub.strip([(o(e), K), (o(e + walk), K)], 'sidewalk', None, a, b, (0, 1, 0), low)
                sub.strip([(o(e + walk), K), (o(e + walk), -.3)], 'concrete', '#a09c94', a, b, 'out', low)
            # walkable floor in straight pieces
            n = max(1, int((b - a) / (30 if len(pts) == 2 else 8)))
            for i in range(n):
                d0, d1 = a + (b - a) * i / n, a + (b - a) * (i + 1) / n; p = R.at((d0 + d1) / 2, o((verge + walk + .18) / 2))
                with s.at(p[0], 0, p[2], ry=R.yaw((d0 + d1) / 2)):
                    hw2 = (verge + walk + .18) / 2; s.floor(-hw2, -(d1 - d0) / 2 - .1, hw2, (d1 - d0) / 2 + .1, R.at(d0)[1] + K, R.at(d1)[1] + K)
                    if hasattr(s, 'meta') and not verge:
                        C = s.w(np.array([(-hw2, 0, -(d1 - d0) / 2), (hw2, 0, (d1 - d0) / 2)])); s.meta.setdefault('nograss', []).append([float(C[:, 0].min()), float(C[:, 2].min()), float(C[:, 0].max()), float(C[:, 2].max())])
            for d in np.arange(a + 12, b - 6, 45):  # storm drains
                p = R.at(d, o(-.25), .04)
                with s.at(p[0], 0, p[2], ry=R.yaw(d)): s.decal('grate', 0, p[1], 0, .9, .9, 1, True)
        for c0, dw in mydr:
            e = .18 + verge
            if verge: R.strip([(o(.18), .1), (o(e), K + .005)], 'sidewalk', None, c0 - dw / 2, c0 + dw / 2)
    for a, b, sg in k.get('red', []):
        R.strip([(sg * (hw - .005), .03), (sg * (hw + .005), K - .015), (sg * (hw + .03), K + .006), (sg * (hw + .18), K + .006)], 'paint', '#a83a30', a, b, 'in')
    # markings
    def line(off, c, wd=.11, d0=0, d1=None):
        y = .06 - .03 * abs(off) / hw + .012; R.strip([(off - wd / 2, y), (off + wd / 2, y)], 'marking', c, d0, d1)
    cross = k.get('cross', []); spans, c = [], 0.
    for d in sorted(cross):
        spans.append((c, d - 3)); c = d + 3
    spans.append((c, R.L))
    centre = k.get('centre', 'double' if lanes >= 2 else None)
    for a, b in spans:
        if b - a < 1: continue
        if centre == 'double': line(-.12, '#d8a830', .1, a, b); line(.12, '#d8a830', .1, a, b)
        elif centre == 'dash':
            for d in np.arange(a, b - 3, 9): line(0, '#d8a830', .12, d, d + 3)
        for i in range(1, lanes // 2):
            for sg in (-1, 1):
                for d in np.arange(a, b - 3, 12): line(sg * i * 3.5, '#e0e0d8', .12, d, d + 3.5)
        if k.get('park'):
            for sg in (-1, 1):
                for d in np.arange(a + 4, b - 2, 6.5):
                    line(sg * (hw - 2.4), '#e0e0d8', .1, d - .5, d + .5); y = .06 - .03 * (hw - 2) / hw + .012
                    R.strip([(sg * (hw - 2.4), y), (sg * (hw - 1.6), y)], 'marking', '#e0e0d8', d - .05, d + .05)
    for d in cross:
        for off in np.arange(-hw + .8, hw - .6, 1.2): line(off, '#e0e0d8', .6, d - 1.5, d + 1.5)
        for e, sg in ((-2.6, 1), (2.6, -1)): R.strip([(0, .075), (sg * (hw - .5), .05)], 'marking', '#e0e0d8', d + e - .2, d + e + .2)
    for d in np.arange(20, R.L - 10, 55):
        p = R.at(d, hw * .3, .06); s.decal('manhole', p[0], p[1], p[2], .8, .8, 1, True)
    if name: s.paths[name] = [[round(float(a), 1), round(float(b), 1)] for a, b in P]
    s.meta.setdefault('roadw', w); s.meta['street'] = 1
    s.roads = getattr(s, 'roads', {}); s.roads[name or len(s.roads)] = R
    return P


def crosswalk(s, x, z, ry=0, w=12, **k):
    """Zebra crossing across a street of width w running along local Z."""
    with s.at(x, s.gy(x, z) + .075, z, ry=ry):
        s.m('marking', '#e0e0d8')
        for o in np.arange(-w / 2 + .8, w / 2 - .6, 1.2): s.quad((o - .3, 0, 1.5), (o + .3, 0, 1.5), (o + .3, 0, -1.5), (o - .3, 0, -1.5))


def driveway(s, x, z, ry=0, w=3.5, L=6, **k):
    """Concrete drive running from (x, z) along local +Z."""
    with s.at(x, s.gy(x, z), z, ry=ry):
        s.m('sidewalk', k.get('c', '#b8b0a4')); s.box(-w / 2, -.2, 0, w / 2, k.get('y', .06), L, skip='d', bev=-1)
        C = s.w(np.array([(-w / 2, 0, 0), (w / 2, 0, L)])); s.meta.setdefault('nograss', []).append([float(C[:, 0].min()), float(C[:, 2].min()), float(C[:, 0].max()), float(C[:, 2].max())])


def lot(s, x0, z0, x1, z1, rows=1, **k):
    """An asphalt car park with painted bays. Returns the bay centres [(x, z, ry)] for `parked`. Options: stops, along='x'|'z', islands."""
    y = s.gy((x0 + x1) / 2, (z0 + z1) / 2) + .03; slab(s, x0, z0, x1, z1, k.get('mat', 'tarmac'), y)
    s.meta['town'] = 1; bays = []; bw, bd = 2.8, 5.4
    alongx = k.get('along', 'x' if x1 - x0 >= z1 - z0 else 'z') == 'x'
    L, Dp = (x1 - x0, z1 - z0) if alongx else (z1 - z0, x1 - x0)
    with s.at(x0, y, z0, ry=0 if alongx else -PI / 2):
        with s.at(0, 0, 0 if alongx else -Dp):
            n = int((L - 2) / bw); st = (L - n * bw) / 2
            for j in range(rows):
                # rows pair up back to back beyond the first
                zc = .4 + (0 if j == 0 else 12 + (j - 1) // 2 * 17.5 + ((j - 1) % 2) * bd) if rows > 1 else .4
                if rows == 2 and j == 1: zc = Dp - bd - .4
                if zc + bd > Dp + .01: break
                flip = (j % 2 == 1)
                for i in range(n + 1):
                    xx = st + i * bw; s.m('marking', '#dcdcd4'); s.quad((xx - .05, .01, zc + bd), (xx + .05, .01, zc + bd), (xx + .05, .01, zc), (xx - .05, .01, zc))
                    if i == n: break
                    hz = zc + (bd - .7 if flip else .7)
                    if k.get('stops', True): s.m('concrete', '#b0aca4'); s.box(xx + .5, 0, hz - .1, xx + bw - .5, .13, hz + .1, skip='d')
                    p = s.w((xx + bw / 2, 0, zc + bd / 2)); bays.append((float(p[0]), float(p[2]), s.yaw() + (0 if flip else PI)))
                    if s.rng.random() < .3:
                        q = s.w((xx + bw / 2, 0, zc + bd / 2)); s.decals.append(('oil', np.array([q[0], y + .005, q[2]]), V(0, 1, 0), 1.6, 1.6, .7, True, s.rng.uniform(0, 6)))
    return bays


# ------------------------------------------------------------------ poles and wires
def pole(s, x, z, h=10, ry=0, **k):
    """Wooden utility pole with crossarms (across local X). Options: arms, can (transformer), lamp (ry of an attached street light)."""
    y = s.gy(x, z); r = _random.Random(int(x * 7 + z * 13)); arms = k.get('arms', 2 if h >= 10 else 1)
    with s.at(x, y, z, ry=ry):
        s.m('wood', '#6a5848'); s.cyl(0, -.5, 0, .17, h + .5, 8, .12)
        for i in range(arms):
            yy = h - .6 - i * 1.1; L = 1.3 - i * .15
            s.m('wood', '#5e4e40'); s.box(-L, yy - .06, .1, L, yy + .06, .2, bev=-1)
            s.m('metal', '#555555')
            for sg in (-1, 1): s.beam((0, yy - .6, .16), (sg * .6, yy - .05, .16), .03, .03)
            s.m('ceramic', '#8a9a90')
            for o in (-L + .15, -.5, .5, L - .15): s.lathe([(.05, 0), (.06, .06), (.035, .1), (.04, .16), (0, .18)], 6, o, yy + .06, .15)
        if k.get('can', r.random() < .3):
            s.m('enamel', '#8a908c'); s.lathe([(0, 0), (.3, 0), (.32, .05), (.32, .95), (.28, 1.02), (0, 1.05)], 10, 0, h - 3.6, -.5)
            s.m('ceramic', '#6a5a50'); s.cyl(.1, h - 2.55, -.5, .04, .2, 5); s.cyl(-.1, h - 2.55, -.5, .04, .2, 5)
        s.m('matte', '#1a1a1a'); s.cbox(.2, h - 4.6, 0, .12, .5, .25, bev=-1)  # telephone splice
        if s.near(10):
            s.m('metal', '#777777')
            for i in range(8): a = i % 2 * PI; s.rod((0, 2.6 + i * .4, 0), (math.cos(a) * .35, 2.6 + i * .4, 0), .012, 3, caps=False)
            s.m('paint', '#c8b040'); s.box(-.05, 1.6, .155, .05, 1.9, .175, bev=-1)
    if 'lamp' in k: _cobra(s, x, y, z, k['lamp'], 7.5, k.get('light', True), '#ffa860', 2.2, post=False)
    s.post(x, z, .2)


def _sag(s, a, b, sag, r=.014, n=8):
    a, b = V(a), V(b); s.tube([a + (b - a) * t - (0, 4 * sag * t * (1 - t), 0) for t in np.linspace(0, 1, n + 1)], r, 3)


def wires(s, pts, h=10, **k):
    """A run of utility poles at `pts` [(x, z), ...] joined by sagging wires. Options: n (conductors), drops=[(x, y, z)] service drops to houses."""
    n = k.get('n', 4); tops = []
    for i, (x, z) in enumerate(pts):
        a, b = pts[max(0, i - 1)], pts[min(len(pts) - 1, i + 1)]; ry = face_to(a[0], a[1], b[0], b[1])
        pole(s, x, z, h, ry, **{q: v for q, v in k.items() if q in ('arms', 'can')}); tops.append((V(x, s.gy(x, z), z), ry))
    s.m('matte', '#141414')
    offs = [(-1.15, -.36), (1.15, -.36), (-.5, -.36), (.5, -.36), (-1.0, -1.46), (1.0, -1.46)][:n]
    for (pa, ra), (pb, rb) in zip(tops, tops[1:]):
        L = np.linalg.norm(pb - pa); sag = L * .022
        for o, dy in offs: _sag(s, pa + rotY(ra) @ V(o, h + dy, .15), pb + rotY(rb) @ V(o, h + dy, .15), sag)
        _sag(s, pa + (0, h - 4.4, 0), pb + (0, h - 4.4, 0), sag * 1.3, .025)
        _sag(s, pa + (0, h - 4.9, 0), pb + (0, h - 4.9, 0), sag * 1.5, .015)
    for d in k.get('drops', []):
        d = V(d); p = min(tops, key=lambda t: np.linalg.norm(t[0] - d))[0]; _sag(s, p + (0, h - 3.2, 0), d, .4, .012, 6)


def _cobra(s, x, y, z, ry, h, light, c, reach=2.4, post=True):
    with s.at(x, y, z, ry=ry):
        s.m('metal', '#9a9c9a')
        if post:
            s.m('concrete', '#a8a49c'); s.cyl(0, -.3, 0, .28, .9, 10, .24)
            s.m('metal', '#9a9c9a'); s.cyl(0, .6, 0, .13, h - 1.6, 8, .08, caps=False)
            path = [(0, h - 1.0, 0)] + [(0, h - 1.0 + 1.2 * math.sin(t * PI / 2), reach * (1 - math.cos(t * PI / 2))) for t in np.linspace(.15, 1, 6)]
        else: path = [(0, h - .6, 0), (0, h - .1, reach * .4), (0, h + .2, reach)]
        s.tube(path, [.075] + [.07 - .03 * i / len(path) for i in range(1, len(path))], 6)
        hy = h + .2
        s.m('enamel', '#a8aaa8')
        with s.at(0, hy, reach + .3): s.ball(0, .02, 0, .2, 10, .55, 2.1, 1.0)
        s.m('lamp', c)
        with s.at(0, hy - .06, reach + .35): s.ball(0, 0, 0, .15, 8, .5, 1.9, 1.0)
        s.effect('glow', 0, hy - .2, reach + .35, s=4.5, i=.8, night=1, c=c)
        if light: s.light(0, hy - .8, reach + .35, c, 1.8, 18)


def lamppost(s, x, z, ry=0, h=8, light=True, c='#ffb070', **k):
    """Cobra-head street light; the arm reaches toward local +Z. style='globe' gives an ornamental post, 'twin' a double arm."""
    y = s.gy(x, z) + k.get('dy', 0); st = k.get('style', 'cobra')
    if st == 'globe':
        h = min(h, 4.2) if h == 8 else h
        with s.at(x, y, z, ry=ry):
            s.m('metal', '#26302c'); s.lathe([(.2, 0), (.2, .15), (.13, .3), (.1, .9), (.07, 1.0), (.055, h - .3), (.1, h - .2), (.08, h)], 8)
            s.m('lamp', c); s.lathe([(.07, h), (.2, h + .2), (.22, h + .4), (.12, h + .62), (0, h + .68)], 10)
            s.effect('glow', 0, h + .35, 0, s=3, i=.8, night=1, c=c)
            if light: s.light(0, h + .3, 0, c, 1.4, 13)
    else:
        _cobra(s, x, y, z, ry, h, light, c, k.get('reach', 2.4))
        if st == 'twin': _cobra(s, x, y, z, ry + PI, h, False, c, k.get('reach', 2.4), False)
    s.post(x, z, .2)


# ------------------------------------------------------------------ fences and walls
def _runs(s, pts, step=3.):
    for (ax, az), (bx, bz) in zip(pts, pts[1:]):
        L = math.hypot(bx - ax, bz - az)
        if L > .01: yield ax, az, bx, bz, L, face_to(ax, az, bx, bz)


def chainlink(s, pts, h=2.0, solid=True, **k):
    """Chain-link fence along `pts`. Options: barbed, slats (colour of privacy slats)."""
    for ax, az, bx, bz, L, ry in _runs(s, pts):
        n = max(1, round(L / 3)); P = [(ax + (bx - ax) * i / n, az + (bz - az) * i / n) for i in range(n + 1)]; Y = [s.gy(*p) for p in P]
        s.m('metal', '#9a9c9c')
        for i, ((x, z), y) in enumerate(zip(P, Y)): s.cyl(x, y - .2, z, .045 if i in (0, n) else .032, h + .25, 6)
        s.tube([(x, y + h, z) for (x, z), y in zip(P, Y)], .022, 5)
        s.tube([(x, y + .08, z) for (x, z), y in zip(P, Y)], .008, 3)
        G = [[(x, y + .05, z) for (x, z), y in zip(P, Y)], [(x, y + h, z) for (x, z), y in zip(P, Y)]]
        uv = np.array([[(L * i / n / .8, v / .8) for i in range(n + 1)] for v in (0, h)])
        s.m('chainlink'); s.grid(G, uv)
        if k.get('slats'):
            s.m('matte', k['slats']); G2 = np.array(G); G2[1, :, 1] -= .1; s.grid(G2); s.grid(G2, flip=True)
        if k.get('barbed'):
            o = rotY(ry) @ V(.35, .4, 0); s.m('metal', '#888888')
            for (x, z), y in zip(P, Y): s.rod((x, y + h, z), (x + o[0], y + h + o[1], z + o[2]), .015, 4, caps=False)
            for t in (.35, .7, 1): s.tube([(x + o[0] * t, y + h + o[1] * t, z + o[2] * t) for (x, z), y in zip(P, Y)], .008, 3)
        if solid:
            with s.at(ax, 0, az, ry=ry): s.solid(-.05, 0, .05, L, h)


def blockwall(s, pts, h=1.8, c='#b8b0a0', **k):
    """Concrete block garden wall. Options: mat ('cinder' | 'stucco' | 'brick'), piers (spacing)."""
    mat = k.get('mat', 'cinder')
    for ax, az, bx, bz, L, ry in _runs(s, pts):
        n = max(1, int(L / 6)) if abs(s.gy(ax, az) - s.gy(bx, bz)) > .2 else 1
        for i in range(n):
            x, z = ax + (bx - ax) * i / n, az + (bz - az) * i / n; l = L / n; y = min(s.gy(x, z), s.gy(ax + (bx - ax) * (i + 1) / n, az + (bz - az) * (i + 1) / n))
            with s.at(x, y, z, ry=ry):
                s.m(mat, c); s.box(-.1, -.5, 0, .1, h, l, skip='d')
                s.m('concrete', _shade(c, .95)); s.box(-.13, h, -.02, .13, h + .07, l + .02)
                sp = k.get('piers', 4.8)
                if sp:
                    for zz in np.arange(0, l + .01, l / max(1, round(l / sp))):
                        s.m(mat, c); s.cbox(0, -.5, zz, .4, h + .62, .4, skip='d'); s.m('concrete', _shade(c, .95)); s.cbox(0, h + .12, zz, .46, .07, .46)
                s.solid(-.1, 0, .1, l, h)


def picket(s, pts, h=1.0, c='#ece8dc', **k):
    """Painted picket fence; `solid=True` and h=1.8 with gap=.15 make a board fence."""
    gap = k.get('gap', .16); wd = k.get('w', .08)
    for ax, az, bx, bz, L, ry in _runs(s, pts):
        with s.at(ax, s.gy(ax, az), az, ry=ry):
            s.m(k.get('mat', 'paint'), c)
            for y in (.25, h - .25): s.box(-.06, y, 0, -.02, y + .08, L, bev=-1)
            for zz in np.arange(0, L, 2.4): s.cbox(-.06, -.2, zz, .1, h + .2, .1, skip='d', bev=-1)
            with s.at(0, 0, 0, ry=PI / 2):
                for i in range(int(L / gap)):
                    u = -(i + .5) * gap; q = [(u - wd / 2, .05), (u + wd / 2, .05), (u + wd / 2, h - .06), (u, h), (u - wd / 2, h - .06)]
                    P = [(a, b, 0) for a, b in q]; s.face(P, (0, 0, 1)); s.face(P, (0, 0, -1))
            if k.get('solid', True): s.solid(-.08, 0, .05, L, h)


def ironfence(s, pts, h=1.5, c='#161616', **k):
    """Wrought-iron fence."""
    railing(s, pts, lambda x, z: s.gy(x, z), h, .16, c, True); _fence_solid(s, pts, h)


def _fence_solid(s, pts, h):
    for ax, az, bx, bz, L, ry in _runs(s, pts):
        with s.at(ax, 0, az, ry=ry): s.solid(-.05, 0, .05, L, h)


# ------------------------------------------------------------------ signs and structures
ADS = [('SUNSET COLA\nTASTE THE COAST', '#c8281e', '#fff0d8'), ('INJURED?\nCALL 555-OUCH', '#f0e8d0', '#1e3a78'), ('DESERT PALMS\nHOMES FROM $189,000', '#2a6a78', '#fff4dc'),
       ('BIG VALLEY AUTO\nNO CREDIT? NO PROBLEM', '#f0c020', '#1a1a1a'), ('CHANNEL 8 NEWS\nAT ELEVEN', '#1e2a5a', '#f0f0f0'), ('MALIBU TAN\nGLOW ALL YEAR', '#e86a8a', '#ffffff')]


def billboard(s, x, z, ry=0, w=14, h=4.5, y=6, art=None, text=None, **k):
    """Roadside billboard. `art` names a tile=0 surface (rect= an atlas cell); otherwise `text` is lettered. Options: bg, fg, wood (old timber frame), double."""
    r = _random.Random(int(x * 3 + z * 11)); ad = r.choice(ADS); text = text or (None if art else ad[0])
    with s.at(x, s.gy(x, z), z, ry=ry):
        if k.get('wood'):
            s.m('wood', '#5a4a3c')
            for px in np.linspace(-w / 2 + .5, w / 2 - .5, 5): s.cbox(px, -.5, -.4, .25, y + h + .5, .25, skip='d', bev=-1); s.beam((px, 0, -3), (px, y + 1, -.4), .15)
        else:
            s.m('metal', '#4a504e'); s.cyl(0, -.5, -.6, .45, y + h * .5, 12, .38)
            s.box(-w * .4, y - .5, -.9, w * .4, y - .1, -.3, bev=-1)
            for px in np.linspace(-w * .4, w * .4, 6): s.box(px - .06, y - .1, -.5, px + .06, y + h, -.2, bev=-1)
        s.m('metal', '#3a3e3c'); s.box(-w / 2 - .12, y - .12, -.2, w / 2 + .12, y + h + .12, 0, bev=-1)
        s.box(-w / 2, y - .75, 0, w / 2, y - .7, 1.0, bev=-1)  # catwalk
        for px in np.linspace(-w / 2 + 1.5, w / 2 - 1.5, max(2, int(w / 3.5))):
            s.m('metal', '#3a3e3c'); s.beam((px, y - .75, .8), (px, y - .5, 1.7), .05); s.cbox(px, y - .55, 1.75, .6, .15, .25, bev=-1)
            s.m('lamp', '#fff0d8'); s.box(px - .25, y - .4, 1.65, px + .25, y - .38, 1.85, skip='d', bev=-1)
        if art: s.m(art); s.card(0, y, .02, w, h, k.get('rect', (0, 0, 1, 1)))
        else: lettering(s, text, 0, y + h / 2, .03, 0, w, h, k.get('bg', ad[1]), k.get('fg', ad[2]), 'board', True)
        if k.get('double'):
            with s.at(0, 0, -1.2, ry=PI):
                s.m('metal', '#3a3e3c'); s.box(-w / 2 - .12, y - .12, -.2, w / 2 + .12, y + h + .12, 0, bev=-1); ad2 = r.choice(ADS); lettering(s, ad2[0], 0, y + h / 2, .03, 0, w, h, ad2[1], ad2[2], 'board', True)
    s.post(x, z, .5)


def overpass(s, x, z, ry=0, span=40, w=14, h=6, **k):
    """Concrete freeway overpass crossing along local X. Options: piers (list of x), abut (embankment abutments), ext (deck run beyond the span)."""
    ext = k.get('ext', 0); c = k.get('c', '#aaa69c'); L = span / 2 + ext
    with s.at(x, s.gy(x, z), z, ry=ry):
        s.m('concrete', c)
        # box girder with sloped webs and cantilevered deck
        s.extrude_x([(-w / 2, h + 1.5), (-w / 2, h + 1.2), (-w / 2 + 2.2, h + 1.05), (-w / 2 + 3, h), (w / 2 - 3, h), (w / 2 - 2.2, h + 1.05), (w / 2, h + 1.2), (w / 2, h + 1.5)], -L, L)
        for sg in (-1, 1):
            s.m('concrete', _shade(c, 1.05)); s.extrude_x([(sg * (w / 2), h + 1.5), (sg * (w / 2 - .45), h + 1.5), (sg * (w / 2 - .25), h + 1.8), (sg * (w / 2 - .2), h + 2.4), (sg * w / 2, h + 2.4)], -L, L)
            s.m('metal', '#8a8c8c'); s.box(-L, h + 2.7, sg * (w / 2 - .1) - .04, L, h + 2.78, sg * (w / 2 - .1) + .04, bev=-1)
            for px in np.arange(-L, L, 3): s.box(px - .04, h + 2.4, sg * (w / 2 - .1) - .04, px + .04, h + 2.7, sg * (w / 2 - .1) + .04, skip='td', bev=-1)
        s.m('tarmac'); s.quad((-L, h + 1.52, w / 2 - .45), (L, h + 1.52, w / 2 - .45), (L, h + 1.52, -w / 2 + .45), (-L, h + 1.52, -w / 2 + .45))
        piers = k.get('piers', [-span / 2 + 2, 0, span / 2 - 2] if span > 30 else [-span / 2 + 1.5, span / 2 - 1.5])
        for px in piers:
            s.m('concrete', c); s.box(px - .8, h - .9, -w / 2 + 2.5, px + .8, h, w / 2 - 2.5)
            for pz in ((-w / 4 + .5, w / 4 - .5) if w > 10 else (0,)):
                s.lathe([(.75, -1), (.7, h - 2.2), (1.05, h - .9)], 8, px, 0, pz, smooth=False); s.post(px, pz, .75, h)
        if k.get('abut', True):
            for sg in (-1, 1):
                s.m('concrete', _shade(c, .95)); ax = sg * (span / 2 + 1)
                s.box(ax - 1, -1, -w / 2 - 1, ax + 1, h + 1.5, w / 2 + 1, skip='d'); s.solid(ax - 1, -w / 2 - 1, ax + 1, w / 2 + 1, h)
                for e in (-1, 1):  # wing walls
                    s.prism([(ax - sg, e * (w / 2 + 1)), (ax + sg * .5, e * (w / 2 + 1)), (ax + sg * 3, e * (w / 2 + 7)), (ax + sg * 2, e * (w / 2 + 7))], -1, h * .7)
        if k.get('text'): lettering(s, k['text'], 0, h + 1.9, w / 2 + .05, 0, 8, 1.6, '#1e6a40', '#f0f0f0', 'road', False)


def guardrail(s, pts, **k):
    """Steel W-beam guard rail along `pts`. Options: solid."""
    P, T, N, d = _resample(pts, 2.0); Y = [s.gy(*p) for p in P]
    prof = [(0, .42), (.07, .48), (.02, .57), (.07, .66), (0, .72)]
    G = np.array([[(p[0] + n[0] * o, y + hh, p[1] + n[1] * o) for o, hh in prof] for p, n, y in zip(P, N, Y)])
    s.m('metal', '#a4a6a6'); s.grid(G); s.grid(G, flip=True)
    s.m('wood', '#6a5a48')
    for p, n, y, t in zip(P, N, Y, T):
        with s.at(p[0] - n[0] * .1, y, p[1] - n[1] * .1, ry=math.atan2(t[0], t[1])): s.box(-.08, -.3, -.1, .08, .7, .1, skip='d', bev=-1)
    if k.get('solid', True): _fence_solid(s, [tuple(p) for p in P[::3]] + [tuple(P[-1])], .8)


def median(s, pts, **k):
    """Concrete Jersey barrier along `pts`."""
    P, T, N, d = _resample(pts, 4.0); Y = [s.gy(*p) for p in P]
    for sg in (1, -1):
        prof = [(.3, -.1), (.3, .08), (.14, .33), (.09, .85), (0, .85)]
        G = np.array([[(p[0] + n[0] * o * sg, y + hh, p[1] + n[1] * o * sg) for o, hh in prof] for p, n, y in zip(P, N, Y)])
        s.m('concrete', '#b0aca2')
        c = np.repeat(np.c_[P[:-1, 0], np.array(Y[:-1]) + .3, P[:-1, 1]], 4, 0)
        s.grid(G, flip=_flip(G, c))
    _fence_solid(s, [tuple(p) for p in P[::2]] + [tuple(P[-1])], .9)


def _flip(G, c):
    a, b, d = G[0, 0], G[0, 1], G[1, 1]; f = np.cross(b - a, d - a); return f @ ((a + d) / 2 - c[0]) < 0


def roadsign(s, x, z, ry=0, text='EXIT', w=4, h=2, y=3, bg='#1e6a40', **k):
    """Green highway sign on posts. gantry=<span> hangs it from a truss spanning local X."""
    with s.at(x, s.gy(x, z), z, ry=ry):
        g = k.get('gantry')
        s.m('metal', '#9a9c9c')
        if g:
            for sg in (-1, 1):
                s.cyl(sg * g / 2, -.5, -.4, .25, y + h + .5, 10); s.post(sg * g / 2, -.4, .3)
            for yy in (y + .3, y + h - .3):
                for zz in (-.15, -.9): s.rod((-g / 2, yy, zz), (g / 2, yy, zz), .07, 6, caps=False)
            for i, xx in enumerate(np.arange(-g / 2, g / 2 - 1, 1.5)): s.rod((xx, y + .3 + (i % 2) * (h - .6), -.15), (xx + 1.5, y + .3 + (1 - i % 2) * (h - .6), -.15), .035, 4, caps=False)
        else:
            for sg in ((-1, 1) if w > 1.5 else (0,)): s.cyl(sg * w / 3, -.3, -.08, .06, y + h + .2, 6); s.post(sg * w / 3, -.08, .1)
        s.box(-w / 2, y, -.04, w / 2, y + h, 0, bev=-1)
        lettering(s, text, 0, y + h / 2, .015, 0, w, h, bg, k.get('fg', '#f0f0f0'), 'road', False)


def stopsign(s, x, z, ry=0, **k):
    with s.at(x, s.gy(x, z), z, ry=ry):
        s.m('metal', '#8a8c8c'); s.box(-.03, 0, -.06, .03, 2.6, 0, skip='d', bev=-1)
        o = [(.38 * math.cos(a), 2.3 + .38 * math.sin(a)) for a in np.linspace(PI / 8, 2 * PI + PI / 8, 9)[:-1]]
        s.extrude(o, 0, .015); lettering(s, 'STOP', 0, 2.3, .02, 0, .72, .72, '#b02018', '#ffffff', 'stop', False)
    s.post(x, z, .08)


def streetsign(s, x, z, ry, a, b='', **k):
    """Crossed blue street-name blades."""
    with s.at(x, s.gy(x, z), z, ry=ry):
        s.m('metal', '#8a8c8c'); s.cyl(0, 0, 0, .035, 3.2, 6)
        for i, t in enumerate((a, b)):
            if not t: continue
            with s.at(0, 2.9 + i * .24, 0, ry=i * PI / 2):
                s.m('metal', '#8a8c8c'); s.box(-.6, -.1, -.01, .6, .1, .01, bev=-1)
                for f in (0, PI): lettering(s, t, 0, 0, .015 if not f else -.015, f, 1.2, .2, '#1e4a8a', '#ffffff', 'street', False)
    s.post(x, z, .08)


def signal(s, x, z, ry=0, reach=6, state='green', **k):
    """Traffic signal on a mast arm reaching along local +X; lamps face +Z."""
    with s.at(x, s.gy(x, z), z, ry=ry):
        s.m('metal', '#8a8e8c'); s.cyl(0, 0, 0, .18, 6.4, 10, .12); s.tube([(0, 5.6, 0), (reach * .5, 6.0, 0), (reach, 6.1, 0)], [.11, .09, .06], 6)
        for hx, hy in ((reach - .3, 5.0), (reach * .5, 4.9), (.35, 2.6)):
            s.m('paint', '#2a2c28'); s.cbox(hx, hy, .1, .36, 1.05, .28); s.box(hx - .3, hy - .1, -.06, hx + .3, hy + 1.15, -.03, bev=-1)
            for i, (n, c) in enumerate((('red', '#ff2010'), ('amber', '#ffa010'), ('green', '#20ffa0'))):
                s.m('neon' if n == state else 'gloss', c if n == state else '#1a1a1a')
                with s.at(hx, hy + .87 - i * .34, .245, rx=PI / 2): s.cyl(0, 0, 0, .12, .01, 10)
    s.post(x, z, .25)


def hydrant(s, x, z, ry=0, c='#d8b020'):
    with s.at(x, s.gy(x, z), z, ry=ry):
        s.m('paint', c); s.lathe([(.16, 0), (.16, .06), (.11, .08), (.11, .55), (.14, .57), (.14, .62), (.1, .66), (.05, .74), (0, .76)], 10)
        s.rod((-.2, .42, 0), (.2, .42, 0), .05, 6); s.rod((0, .4, 0), (0, .4, .2), .07, 8)
    s.post(x, z, .18, .8)


def mailbox(s, x, z, ry=0, kind='post', c='#3a3a3a'):
    """kind 'post' (house box on a post) or 'drop' (blue collection box)."""
    with s.at(x, s.gy(x, z), z, ry=ry):
        if kind == 'drop':
            s.m('enamel', '#24407a'); s.extrude([(-.26, .25), (.26, .25)] + [(.26 * math.cos(a), 1.0 + .26 * math.sin(a)) for a in np.linspace(0, PI, 9)], -.28, .28)
            for a in (-1, 1):
                for b in (-1, 1): s.cbox(a * .22, 0, b * .24, .06, .3, .06, bev=-1)
            s.m('metal', '#aaaaaa'); s.box(-.15, 1.02, .25, .15, 1.06, .32, bev=-1); s.solid(-.26, -.28, .26, .28, 1.2)
        else:
            s.m('wood', '#6a5440'); s.cbox(0, 0, 0, .09, 1.05, .09, skip='d', bev=-1)
            s.m('enamel', c); s.extrude([(-.1, 1.05), (.1, 1.05)] + [(.1 * math.cos(a), 1.17 + .1 * math.sin(a)) for a in np.linspace(0, PI, 7)], -.25, .25)
            s.m('paint', '#c02a20'); s.box(.1, 1.12, -.1, .11, 1.32, -.06, bev=-1)


def dumpster(s, x, z, ry=0, c='#2e5a44'):
    with s.at(x, s.gy(x, z), z, ry=ry):
        s.m('enamel', c); s.extrude_x([(-.7, .15), (.6, .15), (.75, 1.2), (-.7, 1.45)], -1, 1)
        for i in (-.6, 0, .6): s.beam((i, .2, .62), (i, 1.15, .76), .06, .05)
        for sg in (-1, 1): s.box(sg * 1.0, .8, -.5, sg * 1.12, .98, .5, bev=-1)
        s.m('plastic', '#1c1c1c')
        for sg in (-1, 1): s.beam((sg * .5, 1.48, -.72), (sg * .5, 1.23, .78), .98, .05)
        s.m('rubber', '#151515')
        for a in (-.8, .8):
            for b in (-.5, .45): s.ball(a, .08, b, .08, 6)
        s.solid(-1, -.7, 1, .75, 1.4)


def newsbox(s, x, z, ry=0, n=3):
    r = _random.Random(int(x + z * 7))
    with s.at(x, s.gy(x, z), z, ry=ry):
        for i in range(n):
            o = (i - (n - 1) / 2) * .55; s.m('enamel', r.choice(['#b02a24', '#2a4a8a', '#d8b030', '#e0e0d8', '#2a6a4a']))
            s.cbox(o, .35, 0, .48, .7, .42); s.cbox(o, 0, 0, .1, .35, .1, bev=-1); s.cbox(o, 0, 0, .4, .04, .4, bev=-1)
            s.m('matte', '#c8c4b8'); _q(s, o - .18, .62, o + .18, .95, .215)
        s.solid(-n * .28, -.22, n * .28, .22, 1)


def bench_stop(s, x, z, ry=0, ad=None):
    """Bus bench, with a shelter when ad is given."""
    with s.at(x, s.gy(x, z), z, ry=ry):
        s.m('concrete', '#b0aca4')
        for sg in (-.8, .8): s.cbox(sg, 0, 0, .12, .42, .45)
        s.m('paint', '#3a6a8a'); s.box(-1.1, .42, -.22, 1.1, .48, .22); s.box(-1.1, .55, -.26, 1.1, .95, -.21)
        if ad:
            s.m('metal', '#5a5e60')
            for sg in (-1.8, 1.8): s.cbox(sg, 0, -.6, .08, 2.5, .08, bev=-1)
            s.box(-2, 2.5, -.8, 2, 2.58, .7); s.box(1.75, .3, -.6, 1.9, 2.2, .6)
            lettering(s, ad, 1.91, 1.25, 0, PI / 2, 1.1, 1.8, '#e8e0d0', '#a02a20', 'board', True)
            s.m('clear'); s.box(-1.8, .3, -.62, 1.8, 2.3, -.6)
        s.solid(-1.1, -.25, 1.1, .25, .9)


def palms(s, pts, every=12, kind='fanpalm', sc=(.85, 1.2), jit=1.0, **k):
    """A row of palms (or any planting) along `pts`."""
    P, T, N, d = _resample(pts, every)
    for p in P:
        if s.rng.random() < k.get('skip', 0): continue
        s.tree(kind if isinstance(kind, str) else s.rng.choice(kind), p[0] + s.rng.uniform(-jit, jit) * .3, p[1] + s.rng.uniform(-jit, jit) * .3, s.rng.uniform(*sc))


def parked(s, pts, kinds=('sedan', 'sedan2', 'car2', 'car3', 'van'), fill=.7, **k):
    """Parks a mix of cars at `pts` [(x, z, ry), ...]."""
    kinds = [q for q in kinds if prop_geo(q + '_s') is not None] or ['sedan']
    for x, z, ry in pts:
        if s.rng.random() < fill: s.put(s.rng.choice(kinds) + '_s', x, z, ry + s.rng.uniform(-.03, .03), dy=k.get('dy', .03))
