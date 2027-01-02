"""Los Angeles, 1991: shared building blocks for outdoor sets. `from lakit import *`.

These are rough first versions. The `early` owner replaces the bodies and keeps every signature working
(new options go in **k). Buildings stand centred on the origin of the current frame with their front toward +Z:
    with s.on(x, z, ry): bungalow(s, 8, 9, wall='#d8c0a0')
"""
from setkit import *
from arch import own

STUCCO = ['#d8c8a8', '#c8b098', '#b8c0b0', '#d0b0a0', '#c0c4c8', '#e0d4b8', '#b8a890']


def _solid(m, W, D, H):
    if hasattr(m, 'solid'): m.solid(-W / 2, -D / 2, W / 2, D / 2, H)


def bungalow(m, W=8, D=9, wall=None, roofc=None, style='spanish', lit=None, **k):
    """One-storey stucco house. style: 'spanish' (clay tile, arches), 'ranch' (low shingle roof, garage), 'craftsman' (gabled porch)."""
    r = own(m, W, D); wall = wall or r.choice(STUCCO)
    house(m, W, D, 1, 2.9, ('plaster', wall), ('tiles' if style == 'spanish' else 'slate', roofc), .35, max(2, int(W / 3)), 'case', chim=0, lit=lit, plinth=False)


def storefront(m, W=10, D=12, H=4.5, wall=None, name=None, lit=None, **k):
    """Flat-roofed shop with a glazed front, parapet and a sign band. `name` is lettered on the sign."""
    r = own(m, W, D); wall = wall or r.choice(STUCCO)
    m.m('plaster', wall); m.box(-W / 2, -1, -D / 2, W / 2, H, D / 2, skip='d')
    m.m('lamp' if lit else 'window', '#c8a070' if lit else '#1c2228'); m.box(-W / 2 + .6, .5, D / 2, W / 2 - .6, 2.8, D / 2 + .02, skip='b')
    m.m('paint', '#e8e0d0'); m.box(-W / 2, 3.1, D / 2, W / 2, 4.1, D / 2 + .1, skip='b')
    if name and hasattr(m, 'meta'): sign(m, name, 0, 3.6, D / 2 + .12, 0, min(W - 1, 8), .8, '#e8e0d0', '#8a2a20')
    _solid(m, W, D, H)


def apartments(m, W=16, D=14, floors=3, wall=None, lit=None, **k):
    """Boxy stucco apartment block (a 'dingbat' when floors == 2)."""
    r = own(m, W, D); wall = wall or r.choice(STUCCO); H = floors * 3
    m.m('plaster', wall); m.box(-W / 2, -1, -D / 2, W / 2, H, D / 2, skip='d')
    for side, L in faces(m, W, D):
        for f in range(floors):
            for i in range(int(L / 3.5)): ext_window(m, 1.75 + i * 3.5, f * 3 + 1, 1.6, 1.2, lit, kind='case', sill=None)
    _solid(m, W, D, H)


def warehouse(m, W=24, D=20, H=8, wall='#8a5a48', **k):
    """Brick or concrete industrial block."""
    m.m('brick', wall); m.box(-W / 2, -1, -D / 2, W / 2, H, D / 2, skip='d')
    for side, L in faces(m, W, D):
        for i in range(int(L / 5)): ext_window(m, 2.5 + i * 5, H * .45, 3, 2.2, False, kind='case', sill=None)
    _solid(m, W, D, H)


def highrise(m, W=30, D=30, H=80, wall='#6a7480', **k):
    """Distant office tower for skylines. Cheap."""
    m.m('window', wall); m.box(-W / 2, -2, -D / 2, W / 2, H, D / 2, skip='d')


def street(s, pts, w=12, walk=3, lanes=2, name='road', verge=0, **k):
    """An asphalt street along `pts` with kerbs, pavements `walk` wide and lane markings. Records s.paths[name]."""
    P = spline(pts, 8) if len(pts) > 2 else np.asarray(pts, float)
    s.ribbon(P, w, 'asphalt', .03)
    for sg in (-1, 1):
        T = nrm(np.gradient(P, axis=0)); N = np.c_[-T[:, 1], T[:, 0]]
        if walk: s.ribbon(P + N * sg * (w / 2 + verge + walk / 2), walk, 'paving', .12)
    s.ribbon(P, .15, 'paint', .04, '#c8a030')
    if name: s.paths[name] = [[round(float(a), 1), round(float(b), 1)] for a, b in P]
    s.meta.setdefault('roadw', w)
    return P


def lot(s, x0, z0, x1, z1, rows=1, **k):
    """An asphalt car park with painted bays."""
    y = s.gy((x0 + x1) / 2, (z0 + z1) / 2) + .03; slab(s, x0, z0, x1, z1, 'asphalt', y)
    s.m('paint', '#d8d8d0')
    for x in np.arange(x0 + 1, x1 - 1, 2.8): s.box(x, y, z0 + .5, x + .1, y + .01, z0 + 5.5, skip='d')


def pole(s, x, z, h=10, ry=0, **k):
    """Wooden utility pole with crossarms."""
    y = s.gy(x, z)
    with s.at(x, y, z, ry=ry):
        s.m('wood', '#5a4a3a'); s.cyl(0, 0, 0, .15, h, 8, .11); s.cbox(0, h - 1, 0, 2.4, .12, .12)
    s.post(x, z, .2)


def wires(s, pts, h=10, **k):
    """A run of utility poles at `pts` [(x, z), ...] joined by sagging wires."""
    for i, (x, z) in enumerate(pts):
        a, b = pts[max(0, i - 1)], pts[min(len(pts) - 1, i + 1)]; pole(s, x, z, h, face_to(a[0], a[1], b[0], b[1]))
    s.m('matte', '#151515')
    for (ax, az), (bx, bz) in zip(pts, pts[1:]):
        ya, yb = s.gy(ax, az) + h - .9, s.gy(bx, bz) + h - .9
        s.tube([(ax + (bx - ax) * t, ya + (yb - ya) * t - 3.2 * t * (1 - t), az + (bz - az) * t) for t in np.linspace(0, 1, 9)], .015, 3)


def lamppost(s, x, z, ry=0, h=8, light=True, c='#ffb070', **k):
    """Cobra-head street light; the arm reaches toward local +Z."""
    y = s.gy(x, z)
    with s.at(x, y, z, ry=ry):
        s.m('metal', '#8a8a88'); s.cyl(0, 0, 0, .12, h, 8, .08); s.rod((0, h - .2, 0), (0, h + .2, 2), .05, 6)
        s.m('lamp', c); s.cbox(0, h + .1, 2.2, .35, .12, .7)
        s.effect('glow', 0, h, 2.2, s=4, i=.8, night=1, c=c)
        if light: s.light(0, h - .5, 2.2, c, 1.8, 18)
    s.post(x, z, .2)


def chainlink(s, pts, h=2.0, solid=True, **k):
    """Chain-link fence along `pts`."""
    for (ax, az), (bx, bz) in zip(pts, pts[1:]):
        L = math.hypot(bx - ax, bz - az); y = s.gy(ax, az)
        with s.at(ax, y, az, ry=face_to(ax, az, bx, bz)):
            s.m('metal', '#8a8c8c')
            for z in np.linspace(0, L, max(2, int(L / 3) + 1)): s.cyl(0, 0, z, .03, h, 6)
            s.rod((0, h, 0), (0, h, L), .02, 5)
            for yy in np.arange(.2, h, .25): s.rod((0, yy, 0), (0, yy, L), .006, 3, caps=False)
            if solid: s.solid(-.05, 0, .05, L, h)


def blockwall(s, pts, h=1.8, c='#b8b0a0', **k):
    """Concrete block garden wall."""
    for (ax, az), (bx, bz) in zip(pts, pts[1:]):
        L = math.hypot(bx - ax, bz - az)
        with s.at(ax, s.gy(ax, az), az, ry=face_to(ax, az, bx, bz)):
            s.m('plaster', c); s.box(-.1, -.3, 0, .1, h, L, skip='d'); s.solid(-.1, 0, .1, L, h)


def billboard(s, x, z, ry=0, w=14, h=4.5, y=6, art=None, text=None, **k):
    """Roadside billboard. `art` names a tile=0 surface; otherwise `text` is lettered."""
    with s.at(x, s.gy(x, z), z, ry=ry):
        s.m('metal', '#444444'); s.cyl(0, 0, -.3, .4, y + h / 2, 10); s.box(-w / 2, y, -.2, w / 2, y + h, 0)
        if art: s.m(art); s.card(0, y, .02, w, h)
        elif text: sign(s, text, 0, y + h / 2, .03, 0, w, h, '#e8e0d0', '#203060')
    s.post(x, z, .5)


def overpass(s, x, z, ry=0, span=40, w=14, h=6, **k):
    """Concrete freeway overpass crossing along local X."""
    with s.at(x, s.gy(x, z), z, ry=ry):
        s.m('plaster', '#a8a49c'); s.box(-span / 2, h, -w / 2, span / 2, h + 1.4, w / 2)
        for px in (-span / 2 + 2, 0, span / 2 - 2):
            for pz in (-w / 4, w / 4): s.cyl(px, 0, pz, .6, h, 12); s.post(px, pz, .6, h)


def guardrail(s, pts, **k):
    """Steel guard rail along `pts`."""
    P = [(x, s.gy(x, z) + .6, z) for x, z in pts]
    s.m('metal', '#9a9c9c')
    for a, b in zip(P, P[1:]): s.beam(a, b, .05, .3)
    for x, y, z in P: s.box(x - .05, y - .6, z - .05, x + .05, y + .1, z + .05)


def roadsign(s, x, z, ry=0, text='EXIT', w=4, h=2, y=3, bg='#1e6a40', **k):
    """Green highway sign on posts."""
    with s.at(x, s.gy(x, z), z, ry=ry):
        s.m('metal', '#888888')
        for sg in (-1, 1): s.cyl(sg * w / 3, 0, -.05, .06, y + h, 6)
        sign(s, text, 0, y + h / 2, 0, 0, w, h, bg, '#f0f0f0')


def parked(s, pts, kinds=('sedan', 'sedan2', 'car2', 'car3', 'van'), fill=.7, **k):
    """Parks a mix of cars at `pts` [(x, z, ry), ...]."""
    for x, z, ry in pts:
        if s.rng.random() < fill: s.put(s.rng.choice(kinds) + '_s', x, z, ry)
