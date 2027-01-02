"""Building pieces for the sets of `leith` and `mates` that use the surfaces painted in this folder.
Everything is laid in the current frame on a wall facing +Z."""
import os, sys, math, random
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
import dress
import atlas as AT
import shapes as SH

PI = math.pi
# the dresser should know our masonry and paving
dress.MASONRY |= {'n_masonry'}; dress.HARD |= {'n_flags'}
DUMMIES = AT.data('dummies')


def Q(m, x0, y0, x1, y1, z=0.):
    if x1 - x0 > 1e-4 and y1 - y0 > 1e-4: m.quad((x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z), sub=0)


def B(m, x0, y0, z0, x1, y1, z1, skip='b'):
    if abs(x1 - x0) > 1e-4 and abs(y1 - y0) > 1e-4: m.box(x0, y0, z0, x1, y1, z1, skip=skip, bev=-1)


def pic(m, A, k, x0, y0, x1, y1, z=0., part=(0, 0, 1, 1), tint=None, flip=False, mat=None):
    """A picture from an atlas on the rectangle given."""
    u0, v0, u1, v1 = A.rect(k, *part)
    if flip: u0, u1 = u1, u0
    with m.use(mat or A.name, tint): m.quad((x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z), [(u0, v0), (u1, v0), (u1, v1), (u0, v1)], sub=0)


def picc(m, A, k, x, y, w=None, h=None, z=0., **kw):
    """The same, centred; one side given keeps the picture's shape."""
    a = A.aspect(k); w = w or h * a; h = h or w / a
    pic(m, A, k, x - w / 2, y - h / 2, x + w / 2, y + h / 2, z, **kw)


def mould(m, x0, x1, prof, y=0, z=0, caps=True):
    """A moulding run along X. prof: [(out, up)] from the bottom of the wall face round to the top."""
    P = [(z + o, y + u) for o, u in prof]
    k = TILE.get(m.mat, 1) or 1; L = 0
    for (za, ya), (zb, yb) in zip(P, P[1:]):
        l = math.hypot(zb - za, yb - ya)
        if l < 1e-5: continue
        m.quad((x0, ya, za), (x1, ya, za), (x1, yb, zb), (x0, yb, zb), [(x0 / k, L / k), (x1 / k, L / k), (x1 / k, (L + l) / k), (x0 / k, (L + l) / k)], sub=0); L += l
    if caps:
        m.face([(x1, b, a) for a, b in P], (1, 0, 0)); m.face([(x0, b, a) for a, b in P], (-1, 0, 0))


CORNICE = [(0, 0), (.08, 0), (.1, .06), (.16, .1), (.3, .22), (.42, .24), (.44, .36), (.5, .4), (.5, .46), (0, .5)]
STRING = [(0, 0), (.06, .02), (.12, .1), (.12, .16), (0, .2)]
SILL = [(0, -.1), (.06, -.1), (.12, -.04), (.12, 0), (0, .03)]


def scaled(prof, k=1., ky=None): return [(a * k, b * (ky or k)) for a, b in prof]


# ------------------------------------------------------------ interiors behind glass
def inside(m, k, x0, x1, y0, y1, z=0., depth=None, gain=1., flip=False, n=5, sides=True):
    """A room behind the opening [x0, x1] x [y0, y1], with the painted interior thrown onto its walls."""
    l, t, r, b, dk = AT.ROOMS[k]; w, h = x1 - x0, y1 - y0; D = depth or min(7, max(1.2, w * dk))
    if flip: l, r = 1 - r, 1 - l
    b, t = 1 - b, 1 - t
    fx, fy = r - l, t - b; cx, cy = l / (1 - fx), b / (1 - fy)
    u0, v0, u1, v1 = AT.SHOPS.rect(k, e=3)
    def proj(a, c, d):
        """a, c across the opening in 0..1; d 0..1 into the room."""
        sx = 1 / (1 + d * (1 / fx - 1)); sy = 1 / (1 + d * (1 / fy - 1))
        u = cx + (a - cx) * sx; v = cy + (c - cy) * sy
        if flip: u = 1 - u
        return np.stack([u0 + (u1 - u0) * u, v0 + (v1 - v0) * v], -1)
    P = lambda a, c, d: np.stack(np.broadcast_arrays(x0 + a * w, y0 + c * h, z - d * D), -1)
    g = np.broadcast_to(col(gain), 3)
    ds = np.linspace(0, 1, n + 1) ** 1.3; ac = np.array([0, .5, 1.])
    def face(A_, C_, D_, out):
        A_, C_, D_ = np.broadcast_arrays(A_, C_, D_)
        shade = (.7 + .3 * D_)[..., None] * g
        m.sheet(P(A_, C_, D_), out, proj(A_, C_, D_), shade)
    with m.use('n_shops'):
        face(np.array([[0, 1.], [0, 1.]]), np.array([[0, 0], [1., 1.]]), 1., (0, 0, 1))
        if sides:
            face(0., ac[None], ds[:, None], (1, 0, 0)); face(1., ac[None], ds[:, None], (-1, 0, 0))
        face(ac[None], 0., ds[:, None], (0, 1, 0)); face(ac[None], 1., ds[:, None], (0, -1, 0))
    return D


def dummy(m, i, x, y, z, h=1.8, ry=0, gain=1.):
    """A shop mannequin standing as a cut-out figure."""
    i %= len(DUMMIES); d = DUMMIES[i]; w = h * d['a']; u0, v0, u1, v1 = AT.SHOPS.rect(f'd{i}')
    V_, U_, T_ = [], [], []
    for a, b, Qs in d['s']:
        for l0, r0, l1, r1 in Qs:
            o = len(V_)
            for px, py in ((l1, b), (r1, b), (r0, a), (l0, a)):
                V_.append(((px - .5) * w, (1 - py) * h, .06 * math.sin(px * PI))); U_.append((u0 + (u1 - u0) * px, v1 - (v1 - v0) * py))
            T_ += [(o, o + 1, o + 2), (o, o + 2, o + 3)]
    with m.at(x, y, z, ry=ry), m.use('n_shops', gain): m.add(V_, T_, np.tile([0, 0, 1.], (len(V_), 1)), U_)


def glazing(m, x0, y0, x1, y1, z=0.):
    with m.use('clear'): Q(m, x0, y0, x1, y1, z)


# ------------------------------------------------------------ shopfronts
DRESS = {'fashion': [0, 1, 2, 4, 5, 6, 7], 'sport': [3], 'tartan': [5, 2], 'store': [0, 1, 4, 6, 2]}
STICKERS = {'fashion': ['sale', 'newin', 'summer', 'half'], 'shoes': ['sale', 'half', 'offer'], 'tv': ['prices', 'credit', 'offer'], 'chemist': ['offer', 'half'],
            'news': ['cards1', 'cards2', 'bill1'], 'records': ['sale', 'offer'], 'travel': ['offer'], 'books': ['half'], 'cafe': ['menu'], 'chips': ['menu'],
            'sport': ['sale', 'half'], 'store': ['closing', 'half', 'offer'], 'tartan': ['sale'], 'video': ['offer'], 'bank': [], 'jewels': ['credit'], 'charity': ['offer']}


# what the next bay of a wide front shows
NEXT = {'fashion': 'store', 'store': 'fashion', 'shoes': 'fashion', 'sport': 'shoes', 'records': 'video', 'video': 'records', 'tartan': 'fashion', 'news': 'chemist', 'chemist': 'store', 'jewels': 'store'}


def board(m, k, x0, x1, y0, y1, z, lit=None, tint=None):
    """A fascia board filling the rectangle, the lettering kept in proportion in the middle."""
    t, bg, fg, face, style, _, _ = AT.SIGNS[k]; h = y1 - y0; w = x1 - x0; a = AT.BOARD.aspect(k)
    mat = 'n_signlit' if (style == 'box' if lit is None else lit) else None
    want = h * a
    if w > want * 1.15:  # carry the ground out to the ends
        c = (x0 + x1) / 2; p, q = c - want / 2, c + want / 2
        pic(m, AT.BOARD, k, p, y0, q, y1, z, tint=tint, mat=mat)
        pic(m, AT.BOARD, k, x0, y0, p, y1, z, (0, 0, .012, 1), tint, mat=mat); pic(m, AT.BOARD, k, q, y0, x1, y1, z, (.988, 0, 1, 1), tint, mat=mat)
    elif w < want * .7:
        e = (1 - max(.62, w / want * 1.15)) / 2; pic(m, AT.BOARD, k, x0, y0, x1, y1, z, (e, 0, 1 - e, 1), tint, mat=mat)
    else: pic(m, AT.BOARD, k, x0, y0, x1, y1, z, tint=tint, mat=mat)


def blade(m, k, x, y, s=.85, out=.35):
    """A projecting sign."""
    _, bg, fg, _, style, _, _ = AT.SIGNS[k]
    m.m('metal', '#2a2a2a'); B(m, x - .02, y + s * .3, 0, x + .02, y + s * .3 + .04, out, 'b'); B(m, x - .02, y - s * .3, 0, x + .02, y - s * .3 + .04, out, 'b')
    m.m('paint', bg); B(m, x - .06, y - s / 2, out, x + .06, y + s / 2, out + s, 'lr')
    for sg in (-1, 1):
        with m.at(x + sg * .06, 0, out + s / 2, ry=sg * PI / 2): pic(m, AT.BOARD, 'b_' + k, -s / 2, y - s / 2, s / 2, y + s / 2, 0, mat='n_signlit' if style in ('box', 'stripe') else None)


def shop(m, x0, x1, k, h=3.8, style=None, door=None, gain=1., awning=None, r=None, deep=True, light=False, riser=None, back=True, inset=0.):
    """A shopfront between x0 and x1 with its interior behind the glass.
    style 'trad' is painted timber joinery, 'mod' is aluminium and plate glass. With `deep` the wall behind must be open."""
    r = r or own(m, x0, h); t, bg, fg, face, kind, room, _ = AT.SIGNS[k]
    style = style or ('trad' if kind in ('gilt', 'script', 'plain') else 'mod'); trad = style == 'trad'
    w = x1 - x0; fh = min(.85, max(.6, w / 9)); fy = h - fh
    frame = ('paint', bg) if trad else r.choice([('metal', '#9a9c9e'), ('metal', '#3a3632'), ('paint', bg), ('paint', '#d8d4c8')])
    body = ('paint', bg) if trad else frame
    pw = .32 if trad else .18; out = .22 if trad else .12
    # fascia
    m.m(*body)
    if trad:
        B(m, x0, fy, 0, x1, h, out, 'bd')
        mould(m, x0 - .04, x1 + .04, scaled(CORNICE, .8, .5), h - .02)
        mould(m, x0, x1, [(0, 0), (out + .04, 0), (out + .04, .05), (out, .07)], fy - .05)
    else:
        B(m, x0, fy, 0, x1, h, out, 'b'); m.m('metal', '#8a8c8e'); B(m, x0, h, 0, x1, h + .04, out + .02, 'b')
    board(m, k, x0 + (.3 if trad else .04), x1 - (.3 if trad else .04), fy + (.08 if trad else .04), h - .06, out + .015)
    # pilasters
    m.m(*body)
    for xa in (x0, x1 - pw):
        B(m, xa, 0, -inset, xa + pw, fy, out * .7, 'bdt')
        if trad:
            B(m, xa - .03, 0, 0, xa + pw + .03, .45, out * .7 + .04, 'bd')
            with m.at(xa - .02, 0, 0): m.extrude_x([(0, fy - .55), (.12, fy - .5), (.2, fy - .3), (.3, fy - .12), (.3, fy), (0, fy)], 0, pw + .04)
    a, b = x0 + pw, x1 - pw
    dw = 1.1 if trad else (1.8 if w > 7 else 1.2)
    if door is None: door = (a + b) / 2 if (not trad and w > 7) or (w > 8 and r.random() < .5) else (a + dw / 2 + .05 if r.random() < .5 else b - dw / 2 - .05)
    rec = (.7 if trad else 1.0) if deep else 0
    riser = (.55 if trad else .25) if riser is None else riser
    top = fy - .04
    gz = -inset  # plane of the glass
    # the interior spans the whole front
    if deep and room:
        nb = max(1, round((b - a) / (h * 1.9))); fl = r.random() < .5 and room != 'chemist'
        for i in range(nb):
            p, q = a + (b - a) * i / nb, a + (b - a) * (i + 1) / nb
            rm = room if i % 2 == 0 else NEXT.get(room, room)
            inside(m, rm, p, q, .02, top + .1, gz - .02, gain=gain * (1 if i % 2 == 0 else .9), flip=fl != (i % 2 == 1) and rm != 'chemist')
            if i and abs(p - door) > dw / 2 + .2: m.m(*frame); B(m, p - .08, 0, gz - .1, p + .08, top, gz + .06, 'btd')
        if back:  # nothing of the street shows round the edges
            m.m('matte', '#1a1816'); Q(m, x0, -.2, a, h, gz - .03); Q(m, b, -.2, x1, h, gz - .03); Q(m, a, top + .1, b, h, gz - .03)
    # door, set back in a lobby
    d0, d1 = door - dw / 2, door + dw / 2; dz = gz - rec
    if rec:
        m.m('stone', '#6e6a62'); m.quad((d0, .015, gz + .1), (d1, .015, gz + .1), (d1, .015, dz), (d0, .015, dz), sub=0)
        m.m(*body); m.quad((d0, 2.5, dz), (d1, 2.5, dz), (d1, 2.5, gz), (d0, 2.5, gz), sub=0)
        for xx, sg in ((d0, 1), (d1, -1)):
            with m.at(xx, 0, (gz + dz) / 2, ry=sg * PI / 2):
                m.m(*body); B(m, -rec / 2, 0, -.04, rec / 2, riser, 0, 'bd'); B(m, -rec / 2, 2.45, -.05, rec / 2, 2.55, .02, 'b')
                glazing(m, -rec / 2, riser, rec / 2, 2.45, -.02)
        m.m(*frame); B(m, d0, 2.5, gz - .06, d1, 2.6, gz + .04, 'b'); glazing(m, d0, 2.6, d1, top, gz)
    leaves = 2 if dw > 1.5 else 1; lw = dw / leaves
    for i in range(leaves):
        p = d0 + i * lw; q = p + lw; st = .12 if trad else .07; kick = .8 if trad else .3
        m.m(*frame); B(m, p, 0, dz - .05, p + st, 2.3, dz, 'btd'); B(m, q - st, 0, dz - .05, q, 2.3, dz, 'btd'); B(m, p + st, 2.18, dz - .05, q - st, 2.3, dz, 'blr'); B(m, p + st, 0, dz - .05, q - st, kick, dz, 'blrd')
        if trad: B(m, p + st + .1, .15, dz, q - st - .1, kick - .12, dz + .02, 'b')
        else: m.m('metal', '#a0a0a0'); B(m, p + st, 1.0, dz, q - st, 1.05, dz + .05, 'b')
        if trad: hx = q - st / 2 if i == 0 else p + st / 2; m.m('gold', '#b09050'); B(m, hx - .02, 1.0, dz, hx + .02, 1.4, dz + .06, 'b')
        if deep and room: glazing(m, p + st, kick, q - st, 2.18, dz - .03)
        else: m.m('window', '#20262c'); Q(m, p + st, kick, q - st, 2.18, dz - .03)
    m.m(*frame); B(m, d0, 2.3, dz - .06, d1, 2.5 if rec else top, dz + .02, 'b')
    if not rec: m.m('stone', '#8a8478'); B(m, d0, -.1, gz, d1, .03, gz + .3, 'bd')
    if r.random() < .6: picc(m, AT.BOARD, 'c_open', door + (.2 if leaves == 1 else -lw / 2), 1.5, .22, z=dz - .01)
    # display windows
    for p, q in ((a, d0), (d1, b)):
        if q - p < .3: continue
        m.m(*body)
        if not trad and r.random() < .6: m.m('stone', r.choice(['#3a3a3c', '#5a4a44', '#6a6660']))
        B(m, p, 0, gz - .12, q, riser, gz + .08, 'bd')
        if trad:
            mould(m, p, q, [(0, 0), (.14, 0), (.14, .04), (.1, .07), (-.05, .07)], riser, gz)
            n = max(1, round((q - p) / 1.2))
            for i in range(n):
                pa, pb = p + (q - p) * i / n + .1, p + (q - p) * (i + 1) / n - .1; B(m, pa, .12, gz + .08, pb, riser - .1, gz + .1, 'b')
        m.m(*frame); f = .06 if trad else .05
        for xx in (p, q - f): B(m, xx, riser, gz - .06, xx + f, top, gz + .05, 'btd')
        B(m, p, top - f, gz - .06, q, top + .04, gz + .05, 'b')
        n = max(1, round((q - p) / (1.6 if trad else 2.4)))
        for i in range(1, n): xx = p + (q - p) * i / n; B(m, xx - f / 2, riser, gz - .05, xx + f / 2, top, gz + .04, 'btd')
        if trad or top - riser > 2.9: B(m, p, top - .62, gz - .05, q, top - .56, gz + .04, 'blr')
        if deep and room:
            glazing(m, p, riser, q, top, gz)
            if room in DRESS and q - p > 1:
                # a low stage in the window with figures on it
                sy = max(riser, .3) + .02; m.m('cloth', r.choice(['#8a8478', '#5a4a40', '#3a3a44', '#a89c88'])); B(m, p + .05, riser - .1, gz - .9, q - .05, sy, gz - .05, 'd')
                cnt = max(1, int((q - p) / 1.3)); pick = r.sample(DRESS[room], min(len(DRESS[room]), cnt))
                for i in range(cnt):
                    xx = p + (q - p) * (i + .5) / cnt + r.uniform(-.15, .15)
                    dummy(m, pick[i % len(pick)], xx, sy, gz - .45 - r.uniform(0, .3), min(1.8, top - sy - .15), r.uniform(-.35, .35), gain * 1.05)
            S_ = STICKERS.get(room, [])
            if S_ and q - p > 1.2:
                for i in range(r.choice([0, 0, 1, 1, 2]) if room not in ('tv', 'news') else 2):
                    c = r.choice(S_); cw = r.uniform(.35, .5); xx = p + .2 + cw / 2 + (i * (q - p - cw - .4) if i else r.uniform(0, max(0, q - p - cw - .4)))
                    picc(m, AT.BOARD, 'c_' + c, xx, riser + .15 + cw * .66 + (r.uniform(0, .5) if c not in ('menu',) else .3), cw, z=gz - .03)
        else:
            if room: pic(m, AT.SHOPS, room, p, riser, q, top, gz, (.1, .15, .9, .85), gain * .8)
            else: m.m('window', '#1a2026'); Q(m, p, riser, q, top, gz)
        if light and hasattr(m, 'light'): m.light((p + q) / 2, 2.2, 1.2, '#ffd8a0', 1.0, 7)
    if awning: canopy(m, x0 + .1, x1 - .1, fy - .05, out, awning)
    return d0, d1


def canopy(m, x0, x1, y, z, c, reach=1.5, drop=.6, c2='#d8d0bc'):
    """A striped canvas blind with a scalloped valance."""
    n = max(4, int((x1 - x0) / .4)); w = (x1 - x0) / n
    for i in range(n):
        xa, xb = x0 + i * w, x0 + (i + 1) * w; m.m('cloth', c if i % 2 else c2)
        G = np.array([[(xx, y - drop * t - .05 * math.sin(t * PI), z + reach * t) for xx in (xa, xb)] for t in (0, .5, 1)])
        m.sheet(G, (0, 1, 1), both=True)
        P = [(xa, y - drop, z + reach), (xb, y - drop, z + reach), (xb, y - drop - .2, z + reach), ((xa + xb) / 2, y - drop - .27, z + reach), (xa, y - drop - .2, z + reach)]
        m.face(P, (0, 0, 1)); m.face(P, (0, 0, -1))
    m.m('cloth', c)
    for xx, sg in ((x0, -1), (x1, 1)):
        P = [(xx, y, z), (xx, y - drop, z + reach), (xx, y - drop - .2, z + reach)]; m.face(P, (sg, 0, 0)); m.face(P, (-sg, 0, 0))
    m.m('metal', '#2a2a2a')
    for xx in (x0 + .1, x1 - .1): m.rod((xx, y - 1.1, z - .1), (xx, y - drop, z + reach), .015, 4, caps=False)


# ------------------------------------------------------------ windows and fronts
HOMES = [0, 1, 2, 3, 6, 5]; OFFICES = [2, 4, 5, 7, 4]


def sashwin(m, x, y, w, h, depth=.22, frame='#d8d4c8', lit=0, r=None, kind='home', bars=True, cheap=False):
    """A sash and case window set back in its reveal (the wall must have the opening)."""
    r = r or m.rng; x0, x1, z = x - w / 2, x + w / 2, -depth
    on = r.random() < lit; i = r.choice(HOMES if kind == 'home' else OFFICES)
    if on: i = r.choice([1, 6, 4, 3]) if kind == 'home' else 4
    if on: pic(m, AT.FRONTS, f'w{i}', x0, y, x1, y + h, z, tint=(1.6, 1.2, .8), flip=r.random() < .5)
    else: pic(m, AT.FRONTS, f'w{i}', x0, y, x1, y + h, z, tint=r.uniform(.8, 1.3), flip=r.random() < .5)
    m.m('paint', frame); f = .07; zz = z + .04
    Q(m, x0, y + h / 2 - .035, x1, y + h / 2 + .035, zz + .02)
    if cheap: return
    for a in ((x0, y, x1, y + f * 1.3), (x0, y + h - f, x1, y + h), (x0, y, x0 + f, y + h), (x1 - f, y, x1, y + h)): Q(m, *a, zz)
    if bars:
        Q(m, x - .018, y, x + .018, y + h, zz - .005)
        if bars == 2:
            for t in (.25, .75): Q(m, x0, y + h * t - .015, x1, y + h * t + .015, zz - .005)


def storey(m, L, y0, fh, ops, depth=.22, z=0):
    """One storey of wall with openings [(x, sill, w, h, kind)], in the current material."""
    wall(m, L, y0 + fh, [dict(x=o[0], y=o[1], w=o[2], h=o[3], kind=o[4] if len(o) > 4 else 'rect') for o in ops], depth, z, y0=y0)


def skinfront(m, k, x0, x1, y0, y1, z=0., bay=None, fh=None, tint=None, off=0):
    """Covers a wall with a painted front, whole bays and storeys at a time."""
    nb, nf = AT.BAYS[k]; bay = bay or {'grand': 3.4, 'modern': 1.4, 'stone': 3.0}[k]; fh = fh or {'grand': 4.6, 'modern': 3.4, 'stone': 3.3}[k]
    B_, F_ = max(1, round((x1 - x0) / bay)), max(1, round((y1 - y0) / fh)); bw, sh = (x1 - x0) / B_, (y1 - y0) / F_
    j = 0; fj = (off // 3) % nf
    while j < F_:
        cj = min(nf - fj, F_ - j); i = 0; bi = (off + j) % nb
        while i < B_:
            ci = min(nb - bi, B_ - i)
            pic(m, AT.FRONTS, k, x0 + i * bw, y0 + j * sh, x0 + (i + ci) * bw, y0 + (j + cj) * sh, z, (bi / nb, fj / nf, (bi + ci) / nb, (fj + cj) / nf), tint)
            i += ci; bi = 0
        j += cj; fj = 0


def farfront(m, x, z, w, d, h, k='stone', y=0, ry=0, tint=None, roof=True, lit=0, sides='nsew'):
    """A distant block wrapped in painted fronts."""
    r = own(m, x, z)
    with m.at(x, y, z, ry=ry):
        for s, L in faces(m, w, d):
            if s in sides:
                skinfront(m, k, 0, L, 0, h, 0, tint=tint, off=r.randrange(8))
                if lit:
                    m.m('lamp', '#e0a060')
                    for _ in range(int(L * h / 12 * lit)):
                        cx, cy = r.uniform(1, L - 2), r.randrange(max(1, int(h / 3.3))) * 3.3 + 1; Q(m, cx, cy, cx + 1, cy + 1.6, .05)
        m.m('concrete', '#55524e'); m.quad((-w / 2, h, d / 2), (w / 2, h, d / 2), (w / 2, h, -d / 2), (-w / 2, h, -d / 2), sub=0)
        if roof and k != 'modern':
            m.m('slate', '#4a4c52'); m.extrude_x([(-d / 2, h), (d / 2, h), (0, h + min(5, d * .3))], -w / 2, w / 2)
            m.m('stone', '#5e5850')
            for i in range(max(1, int(w / 12))): m.cbox(-w / 2 + 3 + i * 12, h + 1, 0, 1, min(5, d * .3) + 1.5, 3, skip='d', bev=-1)


# ------------------------------------------------------------ blocks
def carcass(m, L, H, D, mat, gh=0, back=6, sides=True):
    """Sides and lid of a block whose front is built separately. Below gh the front is left open `back` deep."""
    m.m(*mat)
    if sides:
        m.quad((0, -.5, -D), (0, -.5, 0), (0, H, 0), (0, H, -D), sub=0); m.quad((L, -.5, 0), (L, -.5, -D), (L, H, -D), (L, H, 0), sub=0)
    m.quad((0, H, 0), (L, H, 0), (L, H, -D), (0, H, -D), sub=0)


def pitched(m, L, H, D, mat, rise=3.2, stacks=True, r=None):
    r = r or m.rng
    m.m(*mat); m.tri((0, H, -D), (0, H, 0), (0, H + rise, -D / 2)); m.tri((L, H, 0), (L, H, -D), (L, H + rise, -D / 2))
    m.m('slate'); m.quad((0, H, -.3), (L, H, -.3), (L, H + rise, -D / 2), (0, H + rise, -D / 2), sub=0); m.quad((L, H, -D), (0, H, -D), (0, H + rise, -D / 2), (L, H + rise, -D / 2), sub=0)
    if stacks:
        for x in ([.6] + ([L * .5] if L > 16 else [])):
            m.m(*mat); m.cbox(x, H + rise - 1.5, -D / 2, .8, 3.4, 3.4, skip='d', bev=-1); m.m('stone', '#7a7266'); m.cbox(x, H + rise + 1.9, -D / 2, 1.0, .18, 3.6, bev=-1)
            m.m('matte', '#8a5038')
            for i in range(6): m.lathe([(.15, 0), (.12, .5), (.14, .55), (.1, .6)], 6, x, H + rise + 2.08, -D / 2 - 1.4 + i * .56)


def downpipe(m, x, y0, y1, z=.1):
    m.m('metal', '#1e1e1e'); m.cyl(x, y0, z, .05, y1 - y0, 6, caps=False); B(m, x - .14, y1 - .3, 0, x + .14, y1, z + .14, 'b')
    for y in np.arange(y0 + 1, y1 - .5, 2.2): B(m, x - .07, y, 0, x + .07, y + .05, z + .06, 'b')


def block(m, L, floors=5, D=14, mat=('sandstone', None), trim=('stone', '#a89c88'), gh=4.4, fh=3.5, bay=3.0, style='plain', lit=.15, kind='home', frame='#d8d4c8', r=None, ground=None, top='roof', solid=True):
    """A stone block along +X with windows set in real reveals. `ground(m, L, gh)` fills the open ground floor.
    style: plain (Georgian), ornate (Victorian commercial), rust (channelled ground and pediments)."""
    r = r or own(m, L, gh); H = gh + (floors - 1) * fh + .5; nb = max(1, round(L / bay)); bw = L / nb
    orn = style == 'ornate'
    carcass(m, L, H, D, mat)
    for f in range(floors - 1):
        y0 = gh + f * fh; last = f == floors - 2
        wh = min(fh - 1.1, 2.3 if f == 0 else 1.8 if last else 2.05); ww = min(1.5 if orn else 1.2, bw * .5); sill = y0 + .85
        arch = 'round' if orn and (f == 0 or (last and floors > 4)) else 'rect'
        ops = [(bw * (i + .5), sill, ww, wh + (.3 if arch == 'round' else 0), arch) for i in range(nb)]
        m.m(*mat); storey(m, L, y0, fh + (.5 if last else 0), ops, .25)
        for x, y, w, h, kd in ops:
            sashwin(m, x, y, w, h, .25, frame, lit, r, kind, 2 if style == 'plain' and not last else True)
            m.m(*trim); mould(m, x - w / 2 - .12, x + w / 2 + .12, scaled(SILL, 1.2, 1.3), y)
            if orn:
                for sg in (-1, 1):
                    xx = x + sg * (w / 2 + .08)
                    if kd == 'round': m.cyl(xx, y, .06, .07, h - w / 2, 6, caps=False); B(m, xx - .1, y + h - w / 2 - .12, 0, xx + .1, y + h - w / 2, .15)
                    else: B(m, xx - .08, y, 0, xx + .08, y + h, .06, 'btd')
                if kd == 'round':
                    sp = y + h - w / 2; A_ = arc(x, sp, w / 2, 0, PI, 10); C_ = arc(x, sp, w / 2 + .16, 0, PI, 10)
                    m.sheet(np.array([[(a, b, .07) for a, b in A_], [(a, b, .07) for a, b in C_]]), (0, 0, 1)); m.sheet(np.array([[(a, b, .07) for a, b in C_], [(a, b, 0) for a, b in C_]]), lambda c: c - [x, sp, 0])
                    B(m, x - .12, y + h - .05, 0, x + .12, y + h + .3, .12)
                else:
                    mould(m, x - w / 2 - .25, x + w / 2 + .25, scaled(CORNICE, .45, .5), y + h + .12); B(m, x - w / 2 - .16, y + h, 0, x + w / 2 + .16, y + h + .12, .06, 'btd')
                    if f == 1: m.extrude([(x - w / 2 - .22, y + h + .36), (x + w / 2 + .22, y + h + .36), (x, y + h + .8)], 0, .16)
            elif style == 'rust' and f == 0:
                B(m, x - w / 2 - .1, y + h, 0, x + w / 2 + .1, y + h + .25, .05, 'b'); mould(m, x - w / 2 - .2, x + w / 2 + .2, scaled(CORNICE, .4, .4), y + h + .25)
                for sg in (-1, 1): B(m, x + sg * (w / 2 + .1) - .07, y + h - .3, 0, x + sg * (w / 2 + .1) + .07, y + h + .25, .12)
            elif style != 'plain': B(m, x - w / 2 - .1, y + h, 0, x + w / 2 + .1, y + h + .25, .03, 'b')
            if f == 0: hint(m, 'sill', x, y - .15, 0, w + .2, 1.4)
        m.m(*trim)
        if f == 0: mould(m, 0, L, scaled(STRING, 1.5), y0 - .05)
        elif orn or f == 1: mould(m, 0, L, STRING, y0 - .1)
    m.m(*trim)
    if orn:
        for i in range(0, nb + 1, 2 if nb > 4 else nb):
            x = min(L - .25, max(.25, bw * i)); B(m, x - .25, gh + .2, 0, x + .25, H - .6, .18, 'btd'); B(m, x - .32, H - 1.0, 0, x + .32, H - .6, .26); B(m, x - .3, gh + .2, 0, x + .3, gh + .7, .24, 'bd')
    mould(m, -.05, L + .05, scaled(CORNICE, 1.3 if orn else 1, 1.2 if orn else 1), H - (.6 if orn else .5))
    if orn:  # dentils
        for x in np.arange(.2, L - .1, .5): B(m, x, H - .78, 0, x + .22, H - .6, .14, 'bt')
    # parapet
    if top == 'balustrade':
        B(m, 0, H, -.3, L, H + .15, .05, 'd'); B(m, 0, H + .9, -.32, L, H + 1.05, .08, '')
        for x in np.arange(.25, L - .1, .4): m.lathe([(.08, 0), (.11, .3), (.06, .75)], 4, x, H + .15, -.12, smooth=False)
        for i in range(0, nb + 1, 2): x = min(L - .25, max(.25, bw * i)); B(m, x - .25, H, -.35, x + .25, H + 1.15, .1, 'd')
    else:
        m.m(*mat); B(m, 0, H, -.35, L, H + .7, 0, 'd'); m.m(*trim); B(m, -.03, H + .7, -.4, L + .03, H + .82, .05, '')
    if top == 'pediment':
        a, b = L * .3, L * .7; m.m(*mat); m.extrude([(a, H), (b, H), (L / 2, H + (b - a) * .22)], -.6, .1)
        m.m(*trim); m.beam((a - .2, H + .1, .15), (L / 2, H + (b - a) * .22 + .15, .15), .3, .25); m.beam((b + .2, H + .1, .15), (L / 2, H + (b - a) * .22 + .15, .15), .3, .25)
    pitched(m, L, H, D, mat, r=r)
    if not orn: downpipe(m, L - .2, gh, H - .5)
    if ground: ground(m, L, gh)
    if solid and hasattr(m, 'solid'): m.solid(0, -D, L, .1, 12)
    return H


def slabblock(m, L, floors=5, D=14, c='#b8b0a0', band='#d8d0c0', gh=4.6, fh=3.4, ground=None, r=None, fins=False, tint=None):
    """A 1960s block: projecting concrete bands over recessed ribbon glazing."""
    r = r or own(m, L, gh); H = gh + (floors - 1) * fh + .6
    carcass(m, L, H, D, ('concrete', c))
    nb = max(1, round(L / 1.5)); bw = L / nb
    for f in range(floors - 1):
        y = gh + f * fh; row = r.randrange(4)
        # the painted storey: glazing lies between .42 and .97 of each quarter
        i = 0; bi = r.randrange(10)
        while i < nb:
            ci = min(10 - bi, nb - i)
            pic(m, AT.FRONTS, 'modern', i * bw, y + 1.25, (i + ci) * bw, y + fh, 0, (bi / 10, (row + .43) / 4, (bi + ci) / 10, (row + .97) / 4), tint)
            i += ci; bi = 0
        m.m('concrete', band); B(m, -.08, y, -.1, L + .08, y + 1.25, .45, 'b')
        m.m('concrete', c); B(m, -.1, y + 1.2, .3, L + .1, y + 1.3, .52, 'b')
        m.m('metal', '#6a6c6e')
        for i in range(nb + 1):
            x = min(L - .04, max(.04, i * bw))
            if fins: m.m('concrete', band); B(m, x - .08, y + 1.25, 0, x + .08, y + fh, .4, 'btd')
            elif i % 2 == 0: B(m, x - .04, y + 1.25, 0, x + .04, y + fh, .08, 'btd')
    m.m('concrete', band); B(m, -.08, H - .6, -.1, L + .08, H + .5, .45, 'b')
    m.m('concrete', c); m.box(L * .3, H, -D * .7, L * .6, H + 3, -D * .3, skip='d', bev=-1)
    for x in (0, L - .4): B(m, x, gh, 0, x + .4, H, .3, 'btd')
    if ground: ground(m, L, gh)
    if hasattr(m, 'solid'): m.solid(0, -D, L, .1, 12)
    return H


def infill(m, L, y0, gh, mat):
    """Wall between the tops of the shopfronts and the first floor."""
    m.m(*mat); Q(m, 0, y0, L, gh, 0); m.quad((0, y0, -.3), (L, y0, -.3), (L, y0, 0), (0, y0, 0), sub=0)


def pave(m, x0, z0, x1, z1, y=.12, mat='n_flags', tint=1., along='z', step=4., edge=None):
    """Paving with its courses running along one axis and broad variation in tone. `edge(x, z)` may darken it."""
    k = TILE.get(mat, 3); nx, nz_ = max(1, round((x1 - x0) / step)), max(1, round((z1 - z0) / step))
    X, Z = np.meshgrid(np.linspace(x0, x1, nx + 1), np.linspace(z0, z1, nz_ + 1))
    uv = np.stack([Z / k, X / k] if along == 'z' else [X / k, Z / k], -1)
    f = .86 + .28 * fbm(X, Z, .08, 3, 5)
    if edge: f = f * edge(X, Z)
    m.m(mat, tint); m.sheet(np.stack([X, np.full_like(X, y), Z], -1), (0, 1, 0), uv, m.tint * f[..., None])


def shade(s, fn):
    """Scales the sky light baked into an outdoor set: fn(points, normals) -> factor per vertex."""
    import scene
    save, base = s.save, scene.bake_ao
    def run(**k):
        scene.bake_ao = lambda bvh, v, n, *a: (lambda ao: np.clip(((.15 + .85 * ao) * fn(v, n) - .15) / .85, -.17, 1))(base(bvh, v, n, *a))
        try: save(**k)
        finally: scene.bake_ao = base
    s.save = run
