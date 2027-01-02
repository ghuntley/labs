"""Helpers shared by the sets and props of the `leith` and `mates` acts.
Furniture is modelled in the current frame, standing on y=0 and facing +Z."""
import math, random, contextlib, os, sys
sys.path.append(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'north'))
import numpy as np
from common import *
from common import room as _room
from plan import PLAN
from props import rumple, pillowform, heapof

# ------------------------------------------------------------ decals and pictures placed by hand
from arch import poster as art


def stain(m, kind, x, y, w, h=None, a=.7, z=.008, rot=0):
    """A decal on the wall in the current frame (facing +Z), centred at x, y."""
    decal(m, kind, x, y, w, h, z - .006, a, rot=rot)


def spill(m, kind, x, z, w, d=None, a=.7, y=.008, rot=0): floordecal(m, kind, x, z, w, d or w, y - .008, rot, a)


def framed(m, k, x, y, w, h=None, fc='#3a2a20', frame='wood', z=0): painting(m, k, x, y, w, h, z, frame, fc)


# ------------------------------------------------------------ set scaffolding
def planned(s, name=None):
    """Every planned anchor not placed by hand."""
    for k, v in PLAN[name or s.name]['a'].items():
        if k in s.anchors: continue
        x, z, r = v[:3]; y = v[3] if len(v) > 3 else None
        A(s, k, x, z, ry=math.atan2(math.sin(r), math.cos(r)), y=y)
    return s


def P_(name, k):
    v = PLAN[name]['a'][k]; return v[0], v[1], v[2]


def side_x(s, side, c):
    """Position along a wall for a world coordinate (x on n/s walls, z on e/w walls)."""
    R = s.R_ if hasattr(s, 'R_') else s
    return {'n': c - R.cx + R.W / 2, 's': R.W / 2 - (c - R.cx), 'w': R.D / 2 - (c - R.cz), 'e': c - R.cz + R.D / 2}[side]


def wallat(s, side, c, out=0, ry=0): return s.R_.on(side, side_x(s, side, c), out, ry)


@contextlib.contextmanager
def fine(m):
    s0 = m.sub; m.sub = 0
    try: yield m
    finally: m.sub = s0


def interior(name, W, D, H, walls, floor, ops=None, view='street', **kw):
    """room() whose openings may give `c` (a world coordinate) instead of `x`."""
    R = Room(None, W, D, H); ops = ops or {}
    for k, O in ops.items():
        for o in O:
            if 'c' in o: o['x'] = side_x(R, k, o.pop('c'))
    s = _room(name, W, D, H, walls, floor, ops, view, **kw); s.ops = ops
    s.sub = 0
    return s


def W(c, w=1.3, h=1.9, y=.8, **k): return dict(c=c, x=0, y=y, w=w, h=h, **k)
def D_(c, w=1.0, h=2.2, col='#d8d0c0', mat='paint', **k):
    d = dict(c=col, mat=mat); d.update(k.pop('d', {})); return dict(c=c, x=0, w=w, h=h, d=d, **k)


def shell(name, b, H, seed=1, view='street', neglect=.5):
    """An empty interior for irregular plans."""
    s = Set(name, seed); s.meta.update(bounds=list(b), view=view, H=H, neglect=neglect, vb=[[b[0], 0, b[1]], [b[2], H, b[3]]]); s.H = H
    return s


def subroom(s, x0, z0, x1, z1, H, walls, floor, ops=None, ceil=('plaster', '#e8e2d4'), curtain=None, light=1.3, rng=8, fit=None, **kw):
    R = Room(s, x1 - x0, z1 - z0, H, (x0 + x1) / 2, (z0 + z1) / 2); ops = ops or {}
    for k, O in ops.items():
        for o in O:
            if 'c' in o: o['x'] = side_x(R, k, o.pop('c'))
    s0 = s.sub; s.sub = .6 if (x1 - x0) * (z1 - z0) < 150 else 1.0
    R.shell(walls, floor, ceil, ops, **kw); R.fit(ops, curtain=curtain, light=light, rng=rng, **(fit or {}))
    s.sub = 0; s.R_ = R; return R


def partition(s, a, b, H, mat, gaps=(), th=.12, mat2=None, skirt=None, dado=None, y=0):
    """A free-standing wall from a to b with doorways [(centre along, width, height)]."""
    L = math.hypot(b[0] - a[0], b[1] - a[1]); ang = math.atan2(-(b[1] - a[1]), b[0] - a[0])
    ops = [dict(x=g[0], w=g[1], h=g[2] if len(g) > 2 else 2.1, y=g[3] if len(g) > 3 else 0) for g in gaps]
    with s.at(a[0], y, a[1], ry=ang):
        s.sub = .6
        s.m(*mat); wall(s, L, H, ops, th, z=th / 2)
        with s.at(L, 0, 0, ry=PI):
            s.m(*(mat2 or mat)); wall(s, L, H, [dict(o, x=L - o['x']) for o in ops], th, z=th / 2)
        s.sub = 0
        cuts = sorted((o['x'] - o['w'] / 2, o['x'] + o['w'] / 2) for o in ops if o['y'] < .5); c = 0
        for g0, g1 in cuts + [(L, L)]:
            if g1 > g0 or g0 == L:
                if g0 > c:
                    s.solid(c, -th / 2, g0, th / 2)
                    if skirt: s.m('paint', skirt); s.box(c, 0, -th / 2 - .02, g0, .16, th / 2 + .02, skip='d')
                    if dado:
                        s.m(dado[0], dado[1]); s.box(c, 0, -th / 2 - .015, g0, dado[2], th / 2 + .015, skip='d')
                        s.m('wood', '#7a5a40'); s.box(c, dado[2], -th / 2 - .04, g0, dado[2] + .05, th / 2 + .04)
                c = g1
        for o in ops:
            if o['y'] >= .5: continue
            s.m('paint', skirt or '#d8d0c0'); x0, x1, h = o['x'] - o['w'] / 2, o['x'] + o['w'] / 2, o['h']
            s.box(x0 - .08, 0, -th / 2 - .025, x0 + .01, h, th / 2 + .025); s.box(x1 - .01, 0, -th / 2 - .025, x1 + .08, h, th / 2 + .025); s.box(x0 - .08, h - .01, -th / 2 - .025, x1 + .08, h + .08, th / 2 + .025)


def solid(m, x0, z0, x1, z1, h=1.0):
    if hasattr(m, 'solid'): m.solid(x0, z0, x1, z1, h)


def rc(m, x, y, z, w, h, d, r=.02, seg=1): m.rbox(x - w / 2, y, z - d / 2, x + w / 2, y + h, z + d / 2, r, seg)


def flat(m, x0, y0, x1, y1, z=.005, uv=None): m.quad((x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z), uv, sub=0)


def ground(m, x0, z0, x1, z1, y=.005, uv=None, sub=0): m.quad((x0, y, z1), (x1, y, z1), (x1, y, z0), (x0, y, z0), uv, sub=sub)


def disc(m, x, y, z, r, n=16):
    """A flat disc facing +Z."""
    m.poly([(x + r * math.cos(2 * PI * i / n), y + r * math.sin(2 * PI * i / n), z) for i in range(n)])


def hoop(m, x, y, z, r, t=.01, n=16, seg=5, axis='y'):
    a = np.linspace(0, 2 * PI, n + 1)
    if axis == 'y': P = [(x + r * math.cos(q), y, z + r * math.sin(q)) for q in a]
    elif axis == 'z': P = [(x + r * math.cos(q), y + r * math.sin(q), z) for q in a]
    else: P = [(x, y + r * math.cos(q), z + r * math.sin(q)) for q in a]
    m.tube(P, t, seg)


def wire(m, a, b, sag=.2, r=.006, n=8, c='#1a1a1a'):
    a, b = V(a), V(b); m.m('matte', c)
    m.tube([a + (b - a) * t - V(0, sag * 4 * t * (1 - t), 0) for t in np.linspace(0, 1, n)], r, 4)


def floorwire(m, pts, r=.006, c='#d8d4c8'):
    P = spline([(x, r, z) for x, z in pts], 5); m.m('matte', c); m.tube(P, r, 4)


def strip(m, a, b, w=.01):
    """A thin two-sided ribbon between two points, for nets and wire mesh."""
    a, b = V(a), V(b); d = nrm(b - a); o = nrm(np.cross(d, V(.3, 1, .2) if abs(d[1]) < .9 else V(1, 0, .3))) * w / 2
    o2 = nrm(np.cross(d, o)) * w / 2
    for q in (o, o2):
        Q = [a - q, a + q, b + q, b - q]; m.quad(*Q, sub=0); m.quad(*Q, sub=0, flip=True)


def net(m, o, u, v, nu, nv, w=.012, sag=None):
    """A grid of ribbons over the parallelogram o + u, o + v."""
    o, u, v = V(o), V(u), V(v); n = nrm(np.cross(u, v)); V_, T_ = [], []
    def rib(p, q, side):
        k = len(V_); V_.extend([p - side, p + side, q + side, q - side]); T_.extend([(k, k + 1, k + 2), (k, k + 2, k + 3), (k, k + 2, k + 1), (k, k + 3, k + 2)])
    su, sv = nrm(u) * w / 2, nrm(v) * w / 2
    f = (lambda a, b: o + u * a + v * b + (n * sag(a, b) if sag else 0))
    ku, kv = (6, 6) if sag else (1, 1)
    for i in range(nu + 1):
        for j in range(kv): rib(f(i / nu, j / kv), f(i / nu, (j + 1) / kv), su)
    for j in range(nv + 1):
        for i in range(ku): rib(f(i / ku, j / nv), f((i + 1) / ku, j / nv), sv)
    m.add(np.array(V_), np.array(T_), np.tile(n, (len(V_), 1)))


# ------------------------------------------------------------ stroke lettering (chalk, neon, paint)
_G = {
    'A': '00 26 40|12 32', 'B': '00 06 26 35 34 23 03|23 32 31 20 00', 'C': '45 36 16 05 01 10 30 41', 'D': '00 06 26 44 42 20 00',
    'E': '46 06 00 40|03 33', 'F': '46 06 00|03 33', 'G': '45 36 16 05 01 10 30 41 43 23', 'H': '00 06|40 46|03 43', 'I': '16 36|26 20|10 30',
    'J': '46 41 30 10 01', 'K': '00 06|46 03 40', 'L': '06 00 40', 'M': '00 06 23 46 40', 'N': '00 06 40 46', 'O': '10 01 05 16 36 45 41 30 10',
    'P': '00 06 36 45 44 33 03', 'Q': '10 01 05 16 36 45 41 30 10|22 40', 'R': '00 06 36 45 44 33 03|23 40', 'S': '45 36 16 05 04 13 33 42 41 30 10 01',
    'T': '06 46|26 20', 'U': '06 01 10 30 41 46', 'V': '06 20 46', 'W': '06 10 23 30 46', 'X': '00 46|06 40', 'Y': '06 23 46|23 20', 'Z': '06 46 00 40',
    '0': '10 01 05 16 36 45 41 30 10', '1': '15 26 20|10 30', '2': '05 16 36 45 44 00 40', '3': '05 16 36 45 44 33 13|33 42 41 30 10 01', '4': '30 36 02 42',
    '5': '46 06 03 33 42 41 30 10 01', '6': '36 16 05 01 10 30 41 42 33 03', '7': '06 46 10', '8': '13 04 05 16 36 45 44 33 13 02 01 10 30 41 42 33',
    '9': '10 30 41 45 36 16 05 04 13 43', '!': '26 22|21 20', '?': '05 16 36 45 44 23 22|21 20', "'": '26 25', '-': '13 33', '.': '20 21', ':': '21 22|24 25',
    '/': '00 46', '&': '40 05 16 26 35 02 01 10 20 42', '+': '03 43|21 25', '£': '46 36 25 20 10 40|13 33',
}


def letters(m, text, x, y, h, z=.01, w=None, jit=0, slant=0, tube=False, align='c', track=1.0, seed=0):
    """Hand-drawn capitals in the XY plane facing +Z, baseline at y."""
    r = random.Random(seed + len(text)); k = h / 6; adv = 5.6 * k * track; w = w or h * .11
    L = adv * len(text) - 1.6 * k; x0 = x - L / 2 if align == 'c' else x
    for i, ch in enumerate(text.upper()):
        g = _G.get(ch)
        if not g: continue
        dy = r.uniform(-jit, jit) * h; sc = 1 + r.uniform(-jit, jit); rot = r.uniform(-jit, jit)
        for st in g.split('|'):
            P = []
            for t in st.split():
                gx, gy = int(t[0]) * k * sc, int(t[1]) * k * sc
                gx, gy = gx * math.cos(rot) - gy * math.sin(rot), gx * math.sin(rot) + gy * math.cos(rot)
                P.append((x0 + i * adv + gx + gy * slant + r.uniform(-.3, .3) * jit * h, y + dy + gy, z))
            if tube: m.tube(P, w / 2, 5)
            else:
                for (ax, ay, _), (bx, by, _) in zip(P, P[1:]):
                    d = math.hypot(bx - ax, by - ay) or 1; ux, uy = (bx - ax) / d * w / 2, (by - ay) / d * w / 2
                    m.quad((ax - ux + uy, ay - uy - ux, z), (bx + ux + uy, by + uy - ux, z), (bx + ux - uy, by + uy + ux, z), (ax - ux - uy, ay - uy + ux, z), sub=0)


# ------------------------------------------------------------ small things
BRIGHT = ['#b8281e', '#d8a020', '#2a5a9a', '#2e7a44', '#d86a1a', '#e8e4d8', '#6a2a7a', '#1e8a8a']


def can(m, x=0, y=0, z=0, c=None, lie=False, crush=False):
    c = c or m.rng.choice(BRIGHT)
    with m.at(x, y + (.033 if lie else 0), z, ry=m.rng.uniform(0, 6.3), rz=PI / 2 if lie else 0, sc=(1, .55, .8) if crush else 1):
        m.m('gloss', c); m.lathe([(.028, .008), (.033, .014), (.033, .108), (.027, .12)], 8, smooth=False)
        m.m('metal', '#c0c0c0'); m.lathe([(0, 0), (.026, 0), (.03, .01)], 8, smooth=False); m.lathe([(.028, .118), (.027, .122), (0, .119)], 8, smooth=False)
        m.m('matte', '#e8e0c8'); m.cyl(0, .045, 0, .0336, .03, 8, caps=False)


def tin(m, x=0, y=0, z=0, c='#b8281e', c2='#ece4d0'):
    m.m('matte', c); m.cyl(x, y + .005, z, .037, .1, 10, caps=False); m.m('matte', c2); m.cyl(x, y + .005, z, .0375, .04, 10, caps=False)
    m.m('metal', '#b8b8b0'); m.lathe([(.038, .1), (.038, .11), (0, .108)], 10, x, y, z, smooth=False); m.lathe([(0, 0), (.038, 0), (.038, .008)], 10, x, y, z, smooth=False)


def bottle(m, x=0, y=0, z=0, c='#3a2410', label='#d8c8a0', h=.26, r=.034, seg=8, lie=False, square=False):
    with m.at(x, y + (r if lie else 0), z, ry=m.rng.uniform(0, 6.3) if lie else 0, rz=PI / 2 if lie else 0):
        m.m('gloss', c)
        if square:
            m.cbox(0, 0, 0, r * 2.2, h * .68, r * 1.6, bev=-1); m.cyl(0, h * .68, 0, r * .8, h * .1, 6, r * .4, caps=False); m.cyl(0, h * .78, 0, r * .4, h * .22, 6)
            m.m('matte', label); m.box(-r * .9, h * .15, r * .8, r * .9, h * .5, r * .8 + .002, skip='b', bev=-1)
        else:
            m.lathe([(0, 0), (r, 0), (r, h * .58), (r * .4, h * .78), (r * .38, h), (0, h)], seg)
            m.m('matte', label); m.cyl(0, h * .15, 0, r * 1.02, h * .3, seg, caps=False)


def fizzy(m, x=0, y=0, z=0, c='#c86a10', h=.32, r=.05, label='#e8e8e0', cap='#c02020'):
    m.m('gloss', c); m.lathe([(0, 0), (r * .8, 0), (r, h * .08), (r * .92, h * .4), (r, h * .65), (r * .35, h * .9), (r * .3, h * .95)], 10, x, y, z)
    m.m('matte', label); m.cyl(x, y + h * .3, z, r * .99, h * .25, 10, caps=False); m.m('gloss', cap); m.cyl(x, y + h * .94, z, r * .34, h * .07, 8)


def pint(m, x=0, y=0, z=0, fill_=1., c='#b86a14'):
    if fill_ > .05:
        h = .13 * fill_; r2 = .03 + .012 * fill_
        m.m('gloss', c); m.lathe([(0, 0), (.03, 0), (r2, h)], 10, x, y, z); m.m('matte', '#f0e8d4'); m.lathe([(r2, h), (r2, h + .015), (0, h + .018)], 10, x, y, z)
        if fill_ < .9: m.m('clear'); m.lathe([(r2, h), (.043, .15)], 10, x, y, z)
    else:
        m.m('clear'); m.lathe([(.03, 0), (.043, .15)], 10, x, y, z); m.m('gloss', c); m.cyl(x, y, z, .03, .012, 10)


def mug(m, x=0, y=0, z=0, c='#e8e4dc'):
    m.m('gloss', c); m.lathe([(0, 0), (.04, 0), (.042, .1), (.037, .1), (.036, .08), (0, .08)], 10, x, y, z)
    m.tube([(x + .04, y + .08, z), (x + .068, y + .075, z), (x + .068, y + .03, z), (x + .04, y + .025, z)], .007, 4)


def ashtray(m, x=0, y=0, z=0):
    m.m('gloss', '#5a3a14'); m.lathe([(0, 0), (.06, 0), (.07, .025), (.055, .025), (.05, .008), (0, .008)], 10, x, y, z, smooth=False)
    r = m.rng
    for i in range(7):
        a = r.uniform(0, 6.3); d = r.uniform(0, .035); px, pz = x + d * math.cos(a), z + d * math.sin(a); b = r.uniform(0, 6.3)
        m.m('matte', '#c88a40' if i % 2 else '#e8e0d0'); m.rod((px, y + .014, pz), (px + .025 * math.cos(b), y + .018, pz + .025 * math.sin(b)), .004, 4, caps=False)


def cigs(m, x=0, y=0, z=0, ry=0, c='#c8a040'):
    with m.at(x, y, z, ry=ry):
        m.m('matte', c); m.cbox(0, 0, 0, .055, .022, .088, bev=-1); m.m('matte', '#f0f0e8'); m.cbox(0, .0005, .02, .056, .022, .04, bev=-1)


def paper(m, x=0, y=0, z=0, w=.21, d=.3, ry=0, c='#e8e4d8', lines=0):
    with m.at(x, y + .003, z, ry=ry):
        m.m('matte', c); ground(m, -w / 2, -d / 2, w / 2, d / 2, 0)
        if lines:
            m.m('matte', '#6a6a6a')
            for i in range(lines):
                zz = -d * .35 + i * d * .7 / lines; ground(m, -w * .38, zz, w * (.38 if i % 4 else .1), zz + d * .25 / lines, .001)


def news(m, x=0, y=0, z=0, ry=0):
    with m.at(x, y, z, ry=ry):
        m.m('matte', '#d8d4c8'); m.cbox(0, 0, 0, .3, .012, .38, bev=-1)
        m.m('matte', '#a01c1c'); ground(m, -.13, -.17, .13, -.12, .013)
        m.m('matte', '#3a3a3a'); ground(m, -.12, -.1, .12, -.06, .013); ground(m, -.12, -.04, .02, .1, .013)
        for i in range(6): ground(m, .04, -.04 + i * .025, .12, -.03 + i * .025, .013)


def mag(m, x=0, y=0, z=0, ry=0, c=None):
    c = c or m.rng.choice(BRIGHT)
    with m.at(x, y, z, ry=ry):
        m.m('gloss', c); m.cbox(0, 0, 0, .21, .006, .29, bev=-1); m.m('matte', '#f0ece0'); ground(m, -.09, -.13, .09, -.08, .0065)
        m.m('matte', m.rng.choice(BRIGHT)); ground(m, -.07, -.05, .07, .08, .0065)


def vhs(m, x=0, y=0, z=0, ry=0, c='#1a1a1a', label='#e8e4d8', up=False):
    with m.at(x, y, z, ry=ry):
        if up:
            m.m('gloss', c); m.cbox(0, 0, 0, .03, .2, .12, bev=-1); m.m('matte', label); m.box(-.012, .03, .06, .012, .17, .061, skip='b', bev=-1)
        else:
            m.m('gloss', c); m.cbox(0, 0, 0, .19, .026, .105, bev=-1); m.m('matte', label); m.cbox(0, .026, 0, .12, .001, .06, bev=-1)


def crisps(m, x=0, y=0, z=0, c=None):
    m.m('gloss', c or m.rng.choice(BRIGHT))
    with m.at(x, y + .018, z, ry=m.rng.uniform(0, 6)): m.ball(0, 0, 0, .08, 8, sy=.25, sz=1.25); m.cbox(0, -.003, 0, .13, .006, .21, bev=-1)


def takeaway(m, x=0, y=0, z=0, ry=0):
    with m.at(x, y, z, ry=ry):
        m.m('matte', '#e8e4dc'); m.cbox(0, 0, 0, .22, .05, .16, bev=-1); m.m('matte', '#8a4a1a'); ground(m, -.09, -.06, .09, .06, .051)
        m.m('matte', '#e8e4dc')
        with m.at(0, .05, -.08, rx=-.5): m.cbox(0, 0, -.08, .22, .01, .16, bev=-1)


def pizza(m, x=0, y=0, z=0, ry=0):
    with m.at(x, y, z, ry=ry):
        m.m('matte', '#c8b090'); m.cbox(0, 0, 0, .33, .04, .33, bev=-1); m.m('matte', '#a02a20'); ground(m, -.1, -.06, .1, .06, .041)


def carton(m, x=0, y=0, z=0, w=.4, h=.3, d=.3, ry=0, c='#a8845a'):
    with m.at(x, y, z, ry=ry):
        m.m('matte', c); m.cbox(0, 0, 0, w, h, d, skip='d'); m.m('gloss', '#8a6a40'); m.cbox(0, h, 0, w + .002, .002, .05, bev=-1)
        m.m('matte', '#e8e4d8'); flat(m, -w * .3, h * .4, 0, h * .7, d / 2 + .002)


def binbag(m, x=0, y=0, z=0, s=1., c='#141416'):
    m.m('gloss', c); heapof(m, x, y + .24 * s, z, .5 * s, .5 * s, .45 * s, seed=int(abs(x * 37 + z * 11)), sq=.8, ry=x)
    m.cyl(x, y + .45 * s, z, .05 * s, .1 * s, 6, .08 * s)


def carrier(m, x=0, y=0, z=0, c='#e8e8e4', ry=0, s=1.):
    with m.at(x, y, z, ry=ry, sc=s):
        m.m('gloss', c); heapof(m, 0, .17, 0, .32, .34, .16, seed=int(abs(x * 50)), sq=.6)
        for k in (-1, 1): m.tube([(-.07, .3, k * .03), (-.04, .42, k * .01), (.04, .42, k * .01), (.07, .3, k * .03)], .012, 4)


def heap(m, x=0, y=0, z=0, w=.6, h=.2, d=.5, cols=('#3a4a6a', '#6a2a2a', '#8a8070'), seed=0):
    """A pile of clothes."""
    r = random.Random(seed)
    for i, c in enumerate(cols):
        m.m('cloth', c); k = 1 - i * .22
        heapof(m, x + r.uniform(-.2, .2) * w, y + h * (.3 + i * .28), z + r.uniform(-.2, .2) * d, w * k, h * .6, d * k, ry=r.uniform(0, 3), seed=seed + i, sq=.75)


def cushion(m, x=0, y=0, z=0, w=.55, h=.16, d=.55, c='#2a8a8a', mat='cloth', rx=0, ry=0, rz=0):
    m.m(mat, c); pillowform(m, x, y + h / 2 * .8, z, w, h, d, rx, ry, rz, seed=int(abs(x * 91 + z * 17)))


def cloth_over(m, x0, z0, x1, z1, top, c='#6a4a3a', mat='cloth', seed=0, amp=.02, n=(14, 18), drop=.1, y0=0, edge=.12):
    """A rumpled cover lying on a surface at height `top`, falling away at the edges."""
    u, v = np.meshgrid(np.linspace(0, 1, n[0]), np.linspace(0, 1, n[1]))
    X = x0 + (x1 - x0) * u + .03 * np.sin(v * 9 + seed); Z = z0 + (z1 - z0) * v + .03 * np.sin(u * 8 + seed * 2)
    e = np.minimum(np.minimum(u, 1 - u) * (x1 - x0), np.minimum(v, 1 - v) * (z1 - z0)); e = np.clip(e / edge, 0, 1); e = e * e * (3 - 2 * e)
    f = rumple(X, Z, seed); m.m(mat, c); base = m.tint.copy()
    Y = np.maximum(y0 + .005, top - drop * (1 - e) + f * amp * (.4 + .6 * e) + .01)
    m.sheet(np.stack([X, Y, Z], -1), (0, 1, 0), c=base * np.clip(.85 + .15 * e + .18 * f, .6, 1.2)[..., None])


def mattress(m, w=.95, L=1.9, h=.16, c='#c8bca0', cover=None, pillow='#d8d0c0', seed=1, mat='cloth'):
    """Long axis Z, head at -Z."""
    m.m('cloth', c); rc(m, 0, 0, 0, w, h, L, .05, 2)
    r = random.Random(seed)
    m.m('cloth', '#8a8070')
    for i in range(5): m.box(-w / 2 + .1 + i * (w - .2) / 4 - .015, h, -L / 2 + .06, -w / 2 + .1 + i * (w - .2) / 4 + .015, h + .002, L / 2 - .06, skip='d', bev=-1)
    m.m('cloth', '#a89870')
    for i in range(3):
        px, pz, rr = r.uniform(-w * .3, w * .3), r.uniform(-L * .3, L * .3), r.uniform(.1, .2)
        m.face([(px + rr * (1 + .3 * math.sin(a * 3 + i)) * math.cos(a), h + .004, pz + rr * (1 + .3 * math.sin(a * 3 + i)) * math.sin(a)) for a in np.linspace(0, 2 * PI, 11)[:-1]], (0, 1, 0))
    if pillow: cushion(m, 0, h - .02, -L / 2 + .25, .62, .15, .4, pillow, ry=r.uniform(-.15, .15))
    if cover: cloth_over(m, -w / 2 - .08, -L * .1, w / 2 + .1, L / 2 + .08, h + .03, cover, mat, seed, .035, drop=h, y0=0)


def bed(m, w=1.4, L=2.0, cover='#7a5a8a', mat='quilt', frame=('wood', '#a07a50'), head=1.0, made=True, seed=2):
    m.m(*frame); m.cbox(0, .12, 0, w + .06, .2, L + .06)
    for sx in (-1, 1):
        for sz in (-1, 1): m.cbox(sx * (w / 2 - .03), 0, sz * (L / 2 - .03), .06, .12, .06)
    rc(m, 0, .1, -L / 2 - .05, w + .1, head - .1, .06, .02)
    m.m('cloth', '#e8e4dc'); rc(m, 0, .3, 0, w, .2, L, .05, 2)
    n = 2 if w > 1.2 else 1
    for i in range(n): cushion(m, (i - (n - 1) / 2) * w / 2, .48, -L / 2 + .27, min(.7, w / n - .05), .16, .42, '#ece8e0')
    if made:
        m.m(mat, cover); rc(m, 0, .3, .22, w + .08, .25, L - .4, .06, 2)
    else: cloth_over(m, -w / 2 - .1, -L * .15, w / 2 + .12, L / 2 + .1, .54, cover, mat, seed, .05, drop=.3, edge=.15)
    solid(m, -w / 2, -L / 2, w / 2, L / 2, .6)


def litter(m, x0, z0, x1, z1, n, kinds=('can', 'paper', 'bottle', 'crisps'), y=0, avoid=()):
    r = m.rng; k = 0
    for _ in range(n * 6):
        if k >= n: break
        x, z = r.uniform(x0, x1), r.uniform(z0, z1)
        if any((x - a) ** 2 + (z - b) ** 2 < d * d for a, b, d in avoid): continue
        t = r.choice(kinds); k += 1
        if t == 'can': can(m, x, y, z, lie=r.random() < .6, crush=r.random() < .3)
        elif t == 'paper': paper(m, x, y + k * .0003, z, r.uniform(.08, .21), r.uniform(.1, .3), r.uniform(0, 6), r.choice(['#e8e4d8', '#d8d0b8', '#e0c8c0', '#c8d8e0']))
        elif t == 'bottle': bottle(m, x, y, z, r.choice(['#3a2410', '#1e3a1a', '#8a8a80']), lie=r.random() < .5)
        elif t == 'fizzy': fizzy(m, x, y, z, r.choice(['#d87a10', '#3a1a10', '#a8c0c8']))
        elif t == 'crisps': crisps(m, x, y, z)
        elif t == 'news': news(m, x, y, z, r.uniform(0, 6))
        elif t == 'mag': mag(m, x, y + k * .0005, z, r.uniform(0, 6))
        elif t == 'take': takeaway(m, x, y, z, r.uniform(0, 6))
        elif t == 'pizza': pizza(m, x, y, z, r.uniform(0, 6))
        elif t == 'mug': mug(m, x, y, z, r.choice(BRIGHT))
        elif t == 'vhs': vhs(m, x, y, z, r.uniform(0, 6))
        elif t == 'slip': paper(m, x, y + k * .0002, z, .08, .14, r.uniform(0, 6), r.choice(['#f0ece0', '#e8e0a0', '#e8c8d0']))
        elif t == 'butt':
            a = r.uniform(0, 6); m.m('matte', '#c88a40'); m.rod((x, y + .005, z), (x + .03 * math.cos(a), y + .005, z + .03 * math.sin(a)), .004, 4, caps=False)


# ------------------------------------------------------------ furniture
def sofa(m, w=1.9, c='#2a7a80', mat='velvet', seats=3, worn=False, d=.88, h=.85):
    """Seat at 0.45, centred on the origin."""
    arm = .2; iw = w - 2 * arm; r = m.rng
    m.m('wood', '#3a2418')
    for sx in (-1, 1):
        for sz in (-1, 1): m.cbox(sx * (w / 2 - .1), 0, sz * (d / 2 - .1), .06, .1, .06)
    m.m(mat, c); base = m.tint.copy()
    rc(m, 0, .08, 0, w, .24, d, .04)
    rc(m, 0, .2, -d / 2 + .1, w - .1, h - .25, .2, .06, 2)
    for sx in (-1, 1):
        rc(m, sx * (w / 2 - arm / 2), .1, 0, arm, .5, d, .07, 2)
    for i in range(seats):
        x = -iw / 2 + iw * (i + .5) / seats; m.tint = base * r.uniform(.88, 1.08)
        with m.at(x, .3, .08, rz=r.uniform(-.04, .04) if worn else 0): rc(m, 0, 0, 0, iw / seats - .01, .16, d - .2, .06, 2)
        with m.at(x, .42, -d / 2 + .27, rx=-.2, rz=r.uniform(-.08, .08) if worn else 0): rc(m, 0, 0, 0, iw / seats - .02, h - .42, .18, .07, 2)
    m.tint = base
    if worn:
        m.m('cloth', '#c8b890'); m.cbox(w / 2 - arm / 2, .598, .2, .1, .006, .14, bev=-1)
    solid(m, -w / 2, -d / 2, w / 2, d / 2, .8)


def armchair(m, c='#7a5a3a', mat='tweed', **k): sofa(m, .95, c, mat, 1, **k)


def highback(m, c='#8a5a4a', mat='tweed'):
    """Care home fireside chair."""
    m.m('wood', '#6a4a30')
    for sx in (-1, 1):
        for sz in (-1, 1): m.cbox(sx * .3, 0, sz * .28, .05, .2, .05)
    m.m(mat, c); rc(m, 0, .18, 0, .7, .3, .7, .05, 2); rc(m, 0, .3, -.3, .66, .95, .16, .06, 2)
    for sx in (-1, 1): rc(m, sx * .31, .3, 0, .12, .36, .66, .05); rc(m, sx * .3, .8, -.2, .1, .42, .3, .04)
    solid(m, -.35, -.35, .35, .35, 1.0)


def chair(m, c='#6a4028', seat=None, mat='wood'):
    m.m(mat, c); rc(m, 0, .43, 0, .42, .04, .42, .01)
    for sx in (-.18, .18): m.cbox(sx, 0, .18, .035, .43, .035, bev=-1); m.cbox(sx, 0, -.18, .035, .92, .035, bev=-1)
    m.cbox(0, .72, -.18, .36, .16, .025); m.cbox(0, .15, 0, .36, .02, .02, bev=-1)
    if seat: m.m('vinyl', seat); rc(m, 0, .46, 0, .4, .04, .4, .015)


def stackchair(m, c='#3a5a8a'):
    """Moulded stacking chair on chrome legs."""
    m.m('chrome', '#b0b0b0')
    for sx in (-.2, .2):
        m.tube([(sx, 0, .2), (sx, .43, .18), (sx, .43, -.18), (sx, 0, -.22)], .011, 5); m.rod((sx * .9, .43, -.18), (sx * .9, .75, -.23), .01, 5)
    m.m('gloss', c); rc(m, 0, .43, 0, .44, .025, .42, .01)
    with m.at(0, .58, -.22, rx=-.12): rc(m, 0, 0, 0, .42, .28, .025, .01)


def stool(m, h=.75, c='#6a1a1a'):
    m.m('vinyl', c); m.lathe([(0, h - .08), (.17, h - .08), (.18, h - .04), (.16, h), (0, h + .005)], 14)
    m.m('wood', '#4a2a18')
    for i in range(4): a = i * PI / 2 + .78; m.rod((.2 * math.cos(a), 0, .2 * math.sin(a)), (.12 * math.cos(a), h - .07, .12 * math.sin(a)), .02, 6)
    hoop(m, 0, h * .35, 0, .17, .012, 12, 4)


def lowstool(m, c='#6a1a1a', h=.46):
    m.m('vinyl', c); rc(m, 0, h - .1, 0, .38, .1, .38, .04, 2); m.m('wood', '#3a2418')
    for sx in (-1, 1):
        for sz in (-1, 1): m.cbox(sx * .15, 0, sz * .15, .04, h - .1, .04, bev=-1)


def table(m, w=1.2, d=.8, h=.75, top=('wood', '#8a6040'), leg=('wood', '#6a4a30'), edge=None):
    m.m(*top); rc(m, 0, h - .035, 0, w, .035, d, .01)
    if edge: m.m(*edge); m.cbox(0, h - .03, 0, w + .008, .022, d + .008, bev=-1)
    m.m(*leg)
    for sx in (-1, 1):
        for sz in (-1, 1):
            if leg[0] in ('chrome', 'metal'): m.cyl(sx * (w / 2 - .06), 0, sz * (d / 2 - .06), .016, h - .03, 6, caps=False)
            else: m.cbox(sx * (w / 2 - .07), 0, sz * (d / 2 - .07), .05, h - .03, .05)
    if leg[0] not in ('chrome', 'metal'): m.cbox(0, h - .12, 0, w - .12, .09, d - .12)
    solid(m, -w / 2, -d / 2, w / 2, d / 2, h)


def roundtable(m, r=.45, h=.74, top=('wood', '#5a3420'), foot=('metal', '#1a1a1a')):
    m.m(*top); m.lathe([(0, h - .04), (r - .01, h - .04), (r, h - .03), (r, h - .01), (r - .01, h), (0, h)], 20, smooth=False)
    m.m('gold', '#a08040'); m.cyl(0, h - .03, 0, r + .003, .02, 20, caps=False)
    m.m(*foot); m.lathe([(.26, 0), (.25, .03), (.06, .1), (.04, .2), (.035, h - .1), (.12, h - .04)], 10)
    if hasattr(m, 'post'): m.post(0, 0, r * .9, h)


def crate(m, c='#2a5a9a', w=.42, h=.3, d=.32):
    m.m('gloss', c); m.cbox(0, 0, 0, w, .03, d, bev=-1)
    for sx in (-1, 1):
        for sz in (-1, 1): m.cbox(sx * (w / 2 - .015), 0, sz * (d / 2 - .015), .03, h, .03, bev=-1)
    for y in (.08, .17, h - .04):
        for s_ in (-1, 1): m.cbox(0, y, s_ * (d / 2 - .01), w, .04, .02, bev=-1); m.cbox(s_ * (w / 2 - .01), y, 0, .02, .04, d, bev=-1)


def drawers(m, w=.9, h=.9, d=.45, n=4, mat=('wood', '#9a7048'), knob=('gold', '#b09050'), out=()):
    m.m(*mat); m.cbox(0, .06, 0, w, h - .06, d); m.cbox(0, h, 0, w + .03, .03, d + .03); m.cbox(0, 0, -.02, w - .06, .06, d - .06)
    dh = (h - .1) / n
    for i in range(n):
        y = .08 + i * dh; o = .22 if i in out else 0
        m.m(*mat); m.tint = m.tint * 1.08
        rc(m, 0, y + .01, d / 2 + .01 + o, w - .05, dh - .02, .02, .005)
        if o: m.cbox(0, y + .02, d / 2 - .1 + o / 2, w - .1, dh * .7, o + .2)
        m.m(*knob)
        for sx in ((-.25, .25) if w > .7 else (0,)): m.ball(sx * w, y + dh / 2, d / 2 + .035 + o, .018, 6)
    solid(m, -w / 2, -d / 2, w / 2, d / 2, h)


def cabinet(m, w=1.2, h=.8, d=.45, mat=('wood', '#7a5030'), doors=2, knob=('gold', '#b09050')):
    m.m(*mat); m.cbox(0, .08, 0, w, h - .08, d); m.cbox(0, h, 0, w + .02, .025, d + .02); m.cbox(0, 0, -.03, w - .08, .08, d - .08)
    dw = w / doors
    for i in range(doors):
        x = -w / 2 + dw * (i + .5); m.m(*mat); m.tint = m.tint * 1.1; rc(m, x, .11, d / 2 + .01, dw - .03, h - .14, .02, .006)
        m.m(*knob); m.cbox(x + (dw / 2 - .07) * (1 if i % 2 == 0 else -1), h * .6, d / 2 + .03, .02, .1, .02, bev=-1)
    solid(m, -w / 2, -d / 2, w / 2, d / 2, h)


def wardrobe(m, w=1.1, h=1.95, d=.58, mat=('wood', '#9a7048')): cabinet(m, w, h, d, mat, 2)


def shelfunit(m, w=1.0, h=1.8, d=.3, n=5, mat=('wood', '#9a7048'), fill='books', back=True):
    m.m(*mat)
    for sx in (-1, 1): m.cbox(sx * (w / 2 - .012), 0, 0, .025, h, d)
    if back: m.cbox(0, 0, -d / 2 + .005, w, h, .01, bev=-1)
    st = (h - .08) / n; r = m.rng
    for i in range(n + 1):
        y = .06 + i * st; m.m(*mat); m.cbox(0, y, 0, w - .04, .022, d - .01, skip='lr', bev=-1)
        if i == n or not fill: continue
        y += .022; kind = fill if isinstance(fill, str) else fill[i % len(fill)]
        x0, x1 = -w / 2 + .03, w / 2 - .03
        if kind == 'books':
            row = r.randrange(4); v0 = 1 - (row + 1) / 4; u = r.random(); hh = min(.26, st - .05); m.m('books')
            flat(m, x0, y, x1, y + hh, d / 2 - .06, [(u, v0), (u + (x1 - x0) / 1.4, v0), (u + (x1 - x0) / 1.4, v0 + .25), (u, v0 + .25)])
        elif kind == 'videos':
            row = r.randrange(5); v0 = row / 5; u = r.random(); m.m('videos')
            flat(m, x0, y, x1, y + .2, d / 2 - .05, [(u, v0 + .005), (u + (x1 - x0) / 1.1, v0 + .005), (u + (x1 - x0) / 1.1, v0 + .195), (u, v0 + .195)])
        elif kind == 'goods':
            row = r.randrange(4); v0 = row / 4; u = r.random(); hh = min(.38, st - .04); m.m('goods')
            flat(m, x0, y, x1, y + hh, d / 2 - .06, [(u, v0 + .005), (u + (x1 - x0) / 1.6, v0 + .005), (u + (x1 - x0) / 1.6, v0 + .245), (u, v0 + .245)])
        elif kind == 'bottles':
            x = x0 + .05
            while x < x1 - .04:
                bottle(m, x, y, r.uniform(-.03, .05), r.choice(['#7a4a10', '#1e4a24', '#a8b0a8', '#8a5a18', '#5a1a10', '#2a4a7a']), r.choice(['#e8dcc0', '#1a1a1a', '#c8a040', '#a02a20']), r.uniform(.24, min(.32, st - .05)), .036, 7, square=r.random() < .25)
                x += r.uniform(.09, .13)
        elif kind == 'glasses':
            x = x0 + .06
            while x < x1 - .05:
                m.m('clear'); m.lathe([(.042, 0), (.032, .14)], 8, x, y, .03); x += .1
        elif kind == 'bits':
            x = x0 + .08
            while x < x1 - .08:
                t = r.random()
                if t < .3: m.m('matte', r.choice(BRIGHT)); hh = r.uniform(.12, st - .08); m.cbox(x, y, 0, .12, hh, .18, bev=-1)
                elif t < .55: tin(m, x, y, .02, r.choice(BRIGHT))
                elif t < .75: mug(m, x, y, .02, r.choice(BRIGHT))
                elif t < .9: m.m('matte', r.choice(BRIGHT)); m.cbox(x, y, 0, .2, .05, .15, bev=-1); m.m('matte', r.choice(BRIGHT)); m.cbox(x + .01, y + .05, 0, .18, .04, .14, bev=-1); x += .06
                x += r.uniform(.15, .22)
    solid(m, -w / 2, -d / 2, w / 2, d / 2, h)


def tv(m, w=.6, on=None, case=('wood', '#5a3a24'), aerial=False):
    """A CRT set. `on` is the colour of the lit screen."""
    h = w * .8; d = w * .7
    m.m(*case); rc(m, 0, 0, 0, w, h, d * .6, .02)
    m.m('matte', '#1c1c1c'); rc(m, 0, h * .12, -d * .45, w * .7, h * .72, d * .4, .04)
    m.cbox(0, h * .06, d * .3, w * .94, h * .88, .01, bev=-1)
    sw, sh, sx = w * .7, h * .74, -w * .08
    # bulged tube
    u, v = np.meshgrid(np.linspace(-1, 1, 11 if on else 7), np.linspace(-1, 1, 9 if on else 6))
    G = np.stack([sx + u * sw / 2, h / 2 + v * sh / 2, d * .3 + .008 + .02 * (1 - u ** 2) * (1 - v ** 2)], -1)
    if on:
        m.m('glow', on if on != 'bars' else '#808080'); base = m.tint.copy(); sd = m.rng.uniform(0, 9)
        crowd = np.array([.16, .13, .12]) * (.5 + fbm(u * 4 + sd, v * 4, 1.5, 2, 1))[..., None]
        turf = base * (.8 + .25 * (np.sin(u * 9 + v * 3 + sd) > 0))[..., None]
        c = np.where((v > .35)[..., None], crowd, turf)
        c = np.where(((abs(v + .2) < .13) & (u > -.2))[..., None] & (on != 'bars'), c * .6 + .12, c)
        if on == 'bars':
            pal = np.array([col(q) for q in ('#808080', '#808000', '#008080', '#008000', '#800080', '#800000', '#000080')])
            c = pal[np.clip(((u + 1) * 3.5).astype(int), 0, 6)] * np.where(v < -.5, .15, 1)[..., None]
        c = c * (1 - .5 * np.maximum(abs(u), abs(v)) ** 4)[..., None]
        m.sheet(G, (0, 0, 1), c=c)
    else: m.m('gloss', '#1a2224'); m.sheet(G, (0, 0, 1))
    m.m('chrome', '#999999')
    for i in range(3): m.cbox(w * .38, h * (.3 + i * .15), d * .3 + .01, .025, .025, .01, bev=-1)
    m.m('glow', '#ff2010'); m.cbox(w * .38, h * .15, d * .3 + .008, .012, .012, .005, bev=-1)
    if aerial:
        m.m('chrome', '#aaaaaa'); m.rod((0, h, 0), (.2, h + .35, -.05), .004, 4); m.rod((0, h, 0), (-.22, h + .32, -.05), .004, 4)
        m.m('matte', '#111111'); m.cyl(0, h, 0, .05, .03, 8)


def vcr(m):
    m.m('matte', '#222224'); m.cbox(0, 0, 0, .42, .09, .3); m.m('metal', '#555558'); m.cbox(0, 0, .15, .42, .09, .005, bev=-1)
    m.m('matte', '#080808'); flat(m, -.16, .04, .04, .07, .154); m.m('glow', '#30c060'); flat(m, .08, .04, .16, .065, .154)


def hifi(m, w=.44):
    for i in range(4):
        y = i * .1; m.m('matte', '#1e1e20'); m.cbox(0, y, 0, w, .095, .3)
        m.m('glow', ['#40c080', '#e08020', '#4080e0', '#c03030'][i]); flat(m, -.15, y + .04, -.02, y + .065, .152)
        m.m('metal', '#888888')
        for k in range(4): m.cbox(.04 + k * .04, y + .03, .152, .02, .02, .01, bev=-1)
    m.m('matte', '#151515'); m.cbox(0, .4, 0, w, .08, .32); m.m('gloss', '#0a0a0a'); m.cyl(-.03, .48, 0, .14, .01, 16)


def speaker(m, h=.6):
    m.m('wood', '#4a3020'); m.cbox(0, 0, 0, .3, h, .26); m.m('matte', '#151515'); flat(m, -.13, .03, .13, h - .03, .132)
    m.m('matte', '#2a2a2a'); disc(m, 0, h * .35, .134, .1); disc(m, 0, h * .75, .134, .04, 10)


def ghetto(m, c='#2a2a2c'):
    m.m('gloss', c); rc(m, 0, 0, 0, .56, .26, .14, .02)
    for sx in (-.17, .17): m.m('matte', '#111111'); disc(m, sx, .12, .072, .09); m.m('chrome', '#999999'); hoop(m, sx, .12, .073, .09, .006, 14, 4, 'z')
    m.m('gloss', '#444448'); flat(m, -.06, .06, .06, .15, .072); m.m('glow', '#c08030'); flat(m, -.06, .19, .06, .22, .072)
    m.m('chrome', '#aaaaaa'); m.tube([(-.22, .26, 0), (-.2, .32, 0), (.2, .32, 0), (.22, .26, 0)], .01, 5)


def phone(m, c='#d8ccb0'):
    m.m('gloss', c); m.extrude_x([(-.11, 0), (.11, 0), (.11, .04), (-.02, .09), (-.11, .09)], -.1, .1)
    rc(m, 0, .09, -.06, .22, .04, .06, .015); m.m('matte', '#444444')
    for i in range(9): m.cbox(-.03 + (i % 3) * .03, .075 - (i // 3) * .013, .01 + (i // 3) * .03, .02, .012, .02, bev=-1)


def tablelamp(m, c='#c8a060', base='#6a3a2a', lit=True):
    m.m('gloss', base); m.lathe([(0, 0), (.07, 0), (.09, .1), (.04, .22), (.012, .3)], 10)
    m.m('glow' if lit else 'cloth', c); m.lathe([(.16, .26), (.1, .46)], 14); m.lathe([(.1, .46), (.16, .26)], 14)


def floorlamp(m, c='#a08050', lit=True):
    m.m('gold', '#8a7040'); m.lathe([(.15, 0), (.14, .03), (.015, .06), (.012, 1.45)], 8)
    m.m('glow' if lit else 'cloth', c); m.lathe([(.22, 1.3), (.14, 1.6)], 14); m.lathe([(.14, 1.6), (.22, 1.3)], 14)


def shade(s, x, y, z, H, c='#a08050', p=1.0, r=7, lc='#ffb878', kind='drum', rad=.22):
    """A hanging light with a shade."""
    s.m('matte', '#222222'); s.rod((x, y + .1, z), (x, H, z), .006, 4, caps=False)
    if kind == 'drum': prof = [(rad, y), (rad * .8, y + .25)]
    elif kind == 'cone': prof = [(rad, y), (rad * .3, y + .22)]
    elif kind == 'ball':
        s.m('glow', c); s.ball(x, y + .1, z, rad, 12, sy=.9); prof = None
    elif kind == 'bulb':
        s.m('glow', c); s.ball(x, y + .05, z, .035, 8, sy=1.3); prof = None
    if prof: s.m('glow', c); s.lathe(prof, 14, x, 0, z); s.lathe(prof[::-1], 14, x, 0, z)
    if p: s.light(x, y - .15, z, lc, p, r)


def striplight(s, x, z, H, ry=0, p=1.0, r=8, c='#c8d0c8', lc='#e0f0ff', L=1.5, ch=1):
    with s.at(x, 0, z, ry=ry):
        s.m('paint', '#d8d8d0'); s.cbox(0, H - .06, 0, L + .06, .06, .16, skip='t', bev=-1)
        s.m('glow', c); s.rod((-L / 2, H - .08, -.04), (L / 2, H - .08, -.04), .016, 6); s.rod((-L / 2, H - .08, .04), (L / 2, H - .08, .04), .016, 6)
    if p: s.light(x, H - .4, z, lc, p, r, ch=ch)


def panel_light(s, x, z, H, w=1.2, d=.6, p=1.0, r=8, c='#a8aca8', lc='#f0f4ff', ch=1):
    s.m('glow', c); s.quad((x - w / 2, H - .01, z - d / 2), (x + w / 2, H - .01, z - d / 2), (x + w / 2, H - .01, z + d / 2), (x - w / 2, H - .01, z + d / 2), sub=0)
    if p: s.light(x, H - .4, z, lc, p, r, ch=ch)


def sconce(s, x, y, c='#b08040', p=.6, r=5, lc='#ffb070'):
    """Wall light in the current wall frame."""
    s.m('gold', '#a08040'); s.cbox(x, y - .08, .01, .08, .16, .02, bev=-1); s.rod((x, y, 0), (x, y, .14), .01, 4)
    s.m('glow', c); s.lathe([(.09, y - .02), (.06, y + .14)], 10, x, 0, .15); s.lathe([(.06, y + .14), (.09, y - .02)], 10, x, 0, .15)
    if p: s.light(x, y + .1, .45, lc, p, r)


def radiator(m, w=1.0, h=.6, c='#d8d4c8'):
    m.m('paint', c); m.cbox(0, .14, 0, w, h, .06)
    n = int(w / .05)
    for i in range(n): m.cbox(-w / 2 + .03 + i * (w - .06) / max(1, n - 1), .16, .032, .025, h - .04, .012, bev=-1, skip='b')
    m.m('chrome', '#aaaaaa')
    for sx in (-1, 1): m.cyl(sx * (w / 2 + .03), 0, 0, .01, .2, 5, caps=False)


def efire(m, lit=True):
    m.m('paint', '#8a8478'); rc(m, 0, .05, 0, .5, .45, .16, .02); m.m('metal', '#333333'); m.cbox(0, 0, 0, .54, .05, .22)
    m.m('chrome', '#bbbbbb'); flat(m, -.21, .12, .21, .44, .082)
    m.m('glow' if lit else 'matte', '#ff5a1a' if lit else '#555555')
    for y in (.2, .34): m.rod((-.19, y, .1), (.19, y, .1), .014, 6)
    m.m('metal', '#222222')
    for i in range(7): m.rod((-.21 + i * .07, .11, .125), (-.21 + i * .07, .45, .125), .004, 3, caps=False)


def socket(m, x, y=.3, c='#e8e4d8', w=.14):
    m.m('gloss', c); m.box(x - w / 2, y, 0, x + w / 2, y + .085, .012, skip='b', bev=-1)
    m.m('matte', '#222222')
    for k in ((-.035, .035) if w > .1 else (0,)): flat(m, x + k - .005, y + .03, x + k + .005, y + .055, .013)


def switch(m, x, y=1.25, c='#e8e4d8'): socket(m, x, y, c, .085)


def clock(m, x, y, r=.16, c='#f0ece0', rim='#222222'):
    m.m('gloss', rim)
    with m.at(x, y, 0, rx=PI / 2): m.cyl(0, 0, 0, r, .04, 18)
    m.m('matte', c); disc(m, x, y, .042, r * .88, 18); m.m('matte', '#111111')
    for i in range(12):
        a = i * PI / 6
        with m.at(x + math.sin(a) * r * .75, y + math.cos(a) * r * .75, .044, rz=-a): flat(m, -.005, -.012, .005, .012, 0)
    with m.at(x, y, .046, rz=-1.0): flat(m, -.006, 0, .006, r * .5, 0)
    with m.at(x, y, .047, rz=2.2): flat(m, -.004, 0, .004, r * .72, 0)


def poster(m, x, y, w, h, kind='gig', seed=0, rot=0, cols=None, text=None, z=.006, fade=1.):
    """An invented poster pinned to the wall, centred at x, y."""
    r = random.Random(seed * 31 + int(x * 100))
    pal = cols or r.choice([('#e8c020', '#c02020', '#111111'), ('#101820', '#e04a8a', '#40c0e0'), ('#e8e0d0', '#1a1a1a', '#d04020'), ('#2a3a8a', '#f0f0f0', '#f0a020'), ('#f0f0f0', '#208040', '#f08020'), ('#111111', '#f0f0f0', '#e02020')])
    bg, a, b = [col(c) * fade + (1 - fade) * .12 for c in pal]
    with m.at(x, y, z, rz=rot):
        W2, H2 = w / 2, h / 2
        m.m('matte', bg); flat(m, -W2, -H2, W2, H2, 0)
        q = lambda c, x0, y0, x1, y1, l=1: (m.m('matte', c), flat(m, x0 * W2, y0 * H2, x1 * W2, y1 * H2, l * .0015))
        if kind == 'gig':
            q(a, -.85, -.2, .85, .6); m.m('matte', b); disc(m, 0, .2 * H2, .003, w * .22, 14)
            m.m('matte', bg); disc(m, w * .05, .2 * H2 + w * .03, .0045, w * .12, 12)
            for i in range(4): q(a if i % 2 else b, -.8, -.35 - i * .13, .8 - r.random() * .8, -.28 - i * .13)
            q(b, -.85, .7, .85, .88)
        elif kind == 'stripes':
            for i in range(6): q(a if i % 2 else b, -1, -1 + i / 3, 1, -1 + i / 3 + .16)
            m.m('matte', bg); disc(m, 0, 0, .003, w * .3, 16); m.m('matte', a); disc(m, 0, 0, .0045, w * .2, 16)
        elif kind == 'figure':  # a stark silhouette against a flat ground
            q(a, -1, -1, 1, -.55)
            m.m('matte', a); disc(m, .05 * W2, .5 * H2, .0015, w * .13, 14)
            m.face([(-.45 * W2, -.6 * H2, .0015), (.5 * W2, -.6 * H2, .0015), (.55 * W2, .12 * H2, .0015), (.18 * W2, .3 * H2, .0015), (-.08 * W2, .3 * H2, .0015), (-.5 * W2, .1 * H2, .0015)], (0, 0, 1))
            m.m('matte', b); m.face([(-.5 * W2, .1 * H2, .003), (-.3 * W2, .0, .003), (-.75 * W2, .75 * H2, .003), (-.88 * W2, .7 * H2, .003)], (0, 0, 1))
            q(b, -.8, -.85, .8, -.68, 2)
        elif kind == 'footy':
            q(a, -1, -1, 1, -.3)
            for i in range(11):
                px, py = (-.7 + (i % 6) * .28 + (i // 6) * .14) * W2, (-.1 + (i // 6) * .35) * H2
                m.m('matte', b); flat(m, px - w * .05, py - h * .2, px + w * .05, py, .003); m.m('matte', col('#d8a888') * fade); disc(m, px, py + w * .04, .003, w * .04, 8)
            q(b, -.8, .72, .8, .88)
        elif kind == 'film':
            q(a, -1, -.4, 1, 1); m.m('matte', b); m.face([(-W2, -.4 * H2, .003), (W2, -.4 * H2, .003), (.2 * W2, .5 * H2, .003)], (0, 0, 1))
            m.m('matte', bg); disc(m, -.4 * W2, .55 * H2, .003, w * .12, 12)
            for i in range(3): q(a, -.7 + i * .1, -.6 - i * .12, .7 - i * .1, -.54 - i * .12)
        elif kind == 'notice':
            q(a, -.8, .6, .8, .85)
            for i in range(9): q(b, -.75, .4 - i * .14, .75 - r.random() * .6, .45 - i * .14)
        elif kind == 'sun':
            for i in range(12):
                t0, t1 = i * PI / 6, i * PI / 6 + PI / 12; R_ = min(W2, H2) * .95; m.m('matte', a if i % 2 else b)
                m.tri((0, 0, .0015), (R_ * math.cos(t0), R_ * math.sin(t0), .0015), (R_ * math.cos(t1), R_ * math.sin(t1), .0015))
            m.m('matte', b); disc(m, 0, 0, .003, w * .18, 14)
        if text:
            m.m('matte', b); th = min(h * .12, w * .9 / (len(text) * .95)); letters(m, text, 0, -H2 * .9, th, .006)


def frame_pic(m, x, y, w, h, kind='notice', seed=0, fc='#3a2a1a', cols=None):
    m.m('wood', fc); m.box(x - w / 2 - .03, y - h / 2 - .03, 0, x + w / 2 + .03, y + h / 2 + .03, .025, skip='b')
    poster(m, x, y, w, h, kind, seed, cols=cols, z=.027)


def mirror(m, x, y, w, h, fc=('gold', '#a08040')):
    m.m(*fc); m.box(x - w / 2 - .04, y - h / 2 - .04, 0, x + w / 2 + .04, y + h / 2 + .04, .03, skip='b')
    m.m('chrome', '#c8c8c0'); flat(m, x - w / 2, y - h / 2, x + w / 2, y + h / 2, .032)


def plant(m, s=1., c='#3a6a2a', pot='#a85a3a'):
    with m.at(sc=s):
        m.m('matte', pot); m.lathe([(0, 0), (.12, 0), (.16, .28), (.17, .3), (.15, .3), (.14, .26), (0, .26)], 12)
        r = m.rng
        for i in range(14):
            a = i * 2.4; L = r.uniform(.4, .8); up = r.uniform(.5, 1.3); m.m('matte', c); m.tint = m.tint * r.uniform(.7, 1.3)
            G = []
            for j in range(5):
                t = j / 4; d = L * t * .7; y = .26 + L * (up * t - .6 * t * t); w = .06 * math.sin(PI * min(.98, t + .05))
                cx, cz = math.cos(a) * d, math.sin(a) * d; G.append([(cx - math.sin(a) * w, y, cz + math.cos(a) * w), (cx + math.sin(a) * w, y + .01, cz - math.cos(a) * w)])
            m.sheet(G, (0, 1, 0), both=True)


def blind(m, x, y, w, h, drop=.6, c='#d8d0b8', z=.04, vertical=False):
    """Venetian or vertical blind over an opening whose sill is at y."""
    m.m('paint', c); m.box(x - w / 2 - .04, y + h, z - .03, x + w / 2 + .04, y + h + .06, z + .03, bev=-1)
    m.m('matte', c)
    if vertical:
        n = int(w / .09)
        for i in range(n):
            if i / n > drop: break
            with m.at(x - w / 2 + (i + .5) * w / n, y, z, ry=.7): flat(m, -.045, 0, .045, h, 0); m.quad((.045, 0, 0), (-.045, 0, 0), (-.045, h, 0), (.045, h, 0), sub=0)
    else:
        n = int(h * drop / .04)
        for i in range(n):
            yy = y + h - (i + 1) * .04; m.quad((x - w / 2, yy - .012, z + .02), (x + w / 2, yy - .012, z + .02), (x + w / 2, yy + .012, z - .02), (x - w / 2, yy + .012, z - .02), sub=0)
        m.box(x - w / 2, y + h * (1 - drop) - .03, z - .025, x + w / 2, y + h * (1 - drop), z + .025, bev=-1)


def drape(m, x0, x1, y0, y1, c='#6a2a2a', mat='cloth', z=.1, folds=None, depth=.04, sag=0):
    n = folds or max(3, int((x1 - x0) / .14)); u, v = np.meshgrid(np.linspace(0, 1, n * 4 + 1), np.linspace(0, 1, 5))
    X = x0 + (x1 - x0) * u; Y = y0 + (y1 - y0) * v - sag * np.sin(u * PI) * v
    Z = z + depth * np.sin(u * n * 2 * PI) * (1.2 - .4 * v)
    m.m(mat, c); m.sheet(np.stack([X, Y, Z], -1), (0, 0, 1), c=m.tint * (.85 + .15 * np.sin(u * n * 2 * PI))[..., None], both=True)


def peel(m, x0, x1, H, n=10, c='#b8a888', seed=0, z0=-1, z1=1):
    """Flaps of paint sagging off a ceiling."""
    r = random.Random(seed)
    for i in range(n):
        x, z, w, L, dr_ = r.uniform(x0, x1), r.uniform(z0, z1), r.uniform(.4, 1.1), r.uniform(.3, .8), r.uniform(.06, .22)
        with m.at(x, H - .006, z, ry=r.uniform(0, 6)):
            m.m('plaster', c); m.tint = m.tint * r.uniform(.85, 1.15); G = []; ph = r.uniform(0, 6)
            for j in range(5):
                t = j / 4; row = []
                for q in range(6):
                    u = q / 5 - .5; e = 1 - abs(u) * .8 + .2 * math.sin(u * 9 + ph)
                    row.append((u * w, -dr_ * t ** 1.6 * e - .004, L * t * e))
                G.append(row)
            m.sheet(G, (0, -1, 0), both=True)


def wallpeel(m, x, y, w=.4, h=.6, c='#a89878', under=('plaster', '#8a8070'), seed=0):
    """A torn patch of wallpaper with a flap curling away."""
    r = random.Random(seed); pts = []
    for i in range(12):
        a = i / 12 * 2 * PI; k = r.uniform(.7, 1.1); pts.append((x + math.cos(a) * w / 2 * k, y + math.sin(a) * h / 2 * k, .004))
    m.m(*under); m.face(pts, (0, 0, 1))
    m.m('matte', c); G = [[(x - w * .3 + w * .6 * i / 4 * (1 - j * .15), y - h * .3 - j * .06, .006 + j * j * .012) for i in range(5)] for j in range(5)]
    m.sheet(G, (0, 0, 1), both=True)


def pipe(m, pts, r=.02, c='#8a5a3a', mat='metal'):
    m.m(mat, c); m.tube(pts, r, 6)


# ------------------------------------------------------------ kitchen and bathroom
def units(m, w=2.4, c='#d8ccb0', top=('formica', '#8a6a4a'), upper=True, sink=None, cooker=None, mat='paint'):
    """A run of fitted kitchen units against z=0, centred on x=0."""
    n = max(1, round(w / .6)); uw = w / n
    m.m('matte', '#2a2420'); m.box(-w / 2, 0, 0, w / 2, .12, .52, skip='bd')
    m.m(mat, c); m.box(-w / 2, .12, 0, w / 2, .87, .56, skip='b')
    m.m(*top); m.box(-w / 2 - .01, .87, 0, w / 2 + .01, .91, .61, skip='b')
    for i in range(n):
        x = -w / 2 + uw * (i + .5)
        if cooker == i:
            m.m('gloss', '#e8e4dc'); m.box(x - uw / 2 + .01, 0, .5, x + uw / 2 - .01, .92, .6, skip='b')
            m.m('gloss', '#151515'); flat(m, x - uw * .35, .25, x + uw * .35, .6, .602); m.m('chrome', '#aaaaaa'); m.rod((x - .2, .7, .63), (x + .2, .7, .63), .01, 5)
            m.m('matte', '#111111')
            for k in range(5): m.cbox(x - .2 + k * .1, .8, .61, .04, .04, .02, bev=-1)
            for a in (-.13, .13):
                for b in (.17, .42): m.cyl(x + a, .92, b, .09, .015, 10)
            continue
        m.m(mat, c); m.tint = m.tint * 1.06
        m.box(x - uw / 2 + .01, .14, .56, x + uw / 2 - .01, .68, .58, skip='b'); m.box(x - uw / 2 + .01, .7, .56, x + uw / 2 - .01, .85, .58, skip='b')
        m.m('chrome', '#b0a080'); m.cbox(x, .77, .59, .12, .015, .02, bev=-1); m.cbox(x + uw * .35, .55, .59, .015, .1, .02, bev=-1)
        if sink == i:
            m.m('chrome', '#b8b8b8'); m.cbox(x, .91, .3, uw * 1.3, .008, .46, bev=-1); m.m('metal', '#55585a'); ground(m, x - .2, .13, x + .2, .47, .92)
            m.m('chrome', '#c0c0c0'); m.tube([(x, .91, .08), (x, 1.12, .08), (x, 1.14, .16), (x, 1.08, .24)], .012, 6)
            for k in (-.1, .1): m.cyl(x + k, .91, .08, .02, .06, 6)
        elif upper:
            m.m(mat, c); m.box(x - uw / 2, 1.45, 0, x + uw / 2, 2.15, .3, skip='b'); m.tint = m.tint * 1.06; m.box(x - uw / 2 + .01, 1.46, .3, x + uw / 2 - .01, 2.14, .32, skip='b')
            m.m('chrome', '#b0a080'); m.cbox(x + uw * .35, 1.5, .33, .015, .1, .02, bev=-1)
    solid(m, -w / 2, 0, w / 2, .6, 1)


def fridge(m, c='#e8e4dc', h=1.7, w=.6, open_=False):
    m.m('gloss', c)
    if open_:
        m.cbox(0, 0, -.28, w, h, .04); m.cbox(0, h - .04, 0, w, .04, .6); m.cbox(0, 0, 0, w, .1, .6)
        for sx in (-1, 1): m.cbox(sx * (w / 2 - .02), 0, 0, .04, h, .6)
        m.m('glow', '#8a8a80'); flat(m, -w / 2 + .05, .15, w / 2 - .05, h - .1, -.255)
        for i in range(4):
            y = .4 + i * .32; m.m('chrome', '#cccccc'); m.cbox(0, y, 0, w - .08, .01, .5, bev=-1)
            for k in range(3):
                if m.rng.random() < .7: m.m('gloss', m.rng.choice(BRIGHT)); m.cbox(-.15 + k * .15, y + .01, m.rng.uniform(-.1, .1), .1, m.rng.uniform(.08, .22), .1, bev=-1)
        with m.at(-w / 2, 0, .3, ry=-1.9): m.m('gloss', c); m.box(0, .05, 0, w, h, .05)
    else:
        rc(m, 0, 0, 0, w, h, .62, .03); m.m('matte', '#333333'); flat(m, -w / 2 + .02, h * .62, w / 2 - .02, h * .62 + .012, .312)
        m.m('chrome', '#aaaaaa'); m.cbox(w / 2 - .06, h * .62 + .06, .33, .02, .2, .03, bev=-1); m.cbox(w / 2 - .06, h * .62 - .26, .33, .02, .2, .03, bev=-1)
    solid(m, -w / 2, -.3, w / 2, .3, h)


def kettle(m, c='#e8e4dc'):
    m.m('gloss', c); m.lathe([(0, 0), (.08, 0), (.085, .03), (.07, .2), (.05, .23), (0, .23)], 12); m.rod((0, .15, .06), (0, .22, .12), .02, 6, .012)
    m.m('matte', '#222222'); m.tube([(0, .2, -.06), (0, .2, -.12), (0, .06, -.12), (0, .05, -.07)], .012, 5)


def wc(m, c='#d8d0b8', seat='#3a2a20', high=False, water='#4a4030', lid=True, chain=True):
    """A lavatory, back to z=-.3."""
    m.m('gloss', c)
    with m.at(0, 0, .05, sc=(1, 1, 1.25)):
        m.lathe([(0, 0), (.12, 0), (.1, .15), (.13, .25), (.19, .36), (.19, .4), (.16, .4), (.12, .3), (.05, .24)], 18)
        m.m('gloss', water); m.lathe([(.1, .275), (0, .275)], 14)
        m.m('gloss', seat); m.lathe([(.19, .405), (.195, .42), (.13, .425), (.125, .405)], 18)
    m.m('gloss', c); m.cbox(0, .3, -.2, .2, .1, .16)
    if lid:
        m.m('gloss', seat)
        with m.at(0, .42, -.17, rx=-.15): m.ball(0, .22, 0, .19, 14, sy=1.15, sz=.08)
    m.m('gloss', c)
    if high:
        rc(m, 0, 1.75, -.22, .46, .26, .2, .02); m.m('metal', '#6a6a60'); m.tube([(0, 1.75, -.25), (0, .3, -.25), (0, .25, -.15)], .02, 6)
        if chain: m.m('chrome', '#999999'); m.rod((.18, 1.85, -.12), (.18, 1.15, -.12), .005, 4); m.m('gloss', '#e0d8c8'); m.cyl(.18, 1.07, -.12, .015, .08, 6)
    else:
        rc(m, 0, .4, -.24, .44, .4, .18, .03); m.m('chrome', '#bbbbbb'); m.cbox(-.15, .7, -.14, .06, .02, .02, bev=-1)
    solid(m, -.2, -.3, .2, .3, .5)


def basin(m, c='#d8d0b8', tap=('chrome', '#bbbbbb'), ped=True):
    """Back to z=0."""
    m.m('gloss', c)
    with m.at(0, 0, .22, sc=(1.25, 1, 1)): m.lathe([(.05, .68), (.16, .72), (.22, .82), (.22, .86), (.19, .86), (.14, .76), (0, .74)], 16)
    m.cbox(0, .8, .06, .5, .07, .12)
    if ped: m.lathe([(.1, 0), (.08, .1), (.07, .7)], 10, 0, 0, .18)
    m.m(*tap)
    for k in (-.1, .1): m.cyl(k, .87, .08, .018, .07, 6); m.rod((k, .92, .08), (k, .91, .16), .01, 5); m.cbox(k, .94, .08, .06, .012, .015, bev=-1)
    solid(m, -.27, 0, .27, .42, .9)


def bucket(m, c='#c8a020', fill_=None):
    m.m('gloss', c); m.lathe([(0, 0), (.11, 0), (.15, .3), (.155, .3), (.145, .3), (.105, .01), (0, .01)], 16)
    m.m('metal', '#999999'); m.tube([(.155 * math.cos(a), .28 + .1 * math.sin(a), .1 * math.sin(a)) for a in np.linspace(0, PI, 9)], .004, 4)
    if fill_: m.m('gloss', fill_); m.lathe([(.135, .22), (0, .22)], 14)


# ------------------------------------------------------------ pub fittings
def bar(s, L, front=('wood', '#5a2a18'), top=('wood', '#3a1c10'), h=1.08, d=.6, taps=3, brass=True):
    """A bar counter from x=0 to L, customer side at z=0 facing +Z."""
    s.m(*front); s.box(0, 0, -d, L, h - .05, -.06, skip='d')
    n = max(1, int(L / .7)); pw = L / n
    for i in range(n):
        x = i * pw; s.m(*front); s.tint = s.tint * 1.15; s.box(x + .08, .2, -.06, x + pw - .08, h - .18, -.04, skip='b'); s.box(x + .14, .26, -.04, x + pw - .14, h - .24, -.03, skip='b')
    s.m(*top); s.rbox(-.05, h - .06, -d - .05, L + .05, h, .1, .02)
    if brass:
        s.m('gold', '#b08a40'); s.rod((.1, .2, .12), (L - .1, .2, .12), .025, 8)
        for i in range(int(L / 1.5) + 1): x = .2 + i * (L - .4) / max(1, int(L / 1.5)); s.rod((x, .2, .12), (x, .2, -.06), .015, 5)
    cols = ['#c02020', '#e0b020', '#1a1a1a', '#206a3a', '#20408a', '#e8e8e0']
    for i in range(taps):
        x = L * (i + .5) / taps + (i % 2) * .2
        s.m('chrome', '#c0c0c0'); s.cbox(x, h, -.25, .5, .015, .2, bev=-1)
        s.cyl(x, h, -.3, .03, .32, 8); s.rod((x - .18, h + .32, -.3), (x + .18, h + .32, -.3), .03, 8)
        for k in (-1, 0, 1):
            s.m('chrome', '#c0c0c0'); s.rod((x + k * .14, h + .32, -.3), (x + k * .14, h + .26, -.2), .012, 5)
            s.m('glow', col(cols[(i * 3 + k) % 6]) * .35)
            with s.at(x + k * .14, h + .42, -.3, rx=PI / 2): s.cyl(0, -.015, 0, .055, .03, 10)
    solid(s, 0, -d, L, 0, h)


def backbar(s, L, mat=('wood', '#4a2414'), glow='#806040', h=2.5):
    """Shelving behind a bar, against the wall at z=0, from x=0 to L."""
    s.m(*mat); s.box(0, 0, 0, L, .95, .5, skip='bd'); s.box(-.03, .95, 0, L + .03, 1.0, .55, skip='b')
    n = max(1, round(L / 1.6)); bw = L / n
    for i in range(n):
        x0 = i * bw; s.m(*mat); s.tint = s.tint * 1.15
        for k in range(2): s.box(x0 + .05 + k * bw / 2, .12, .5, x0 + bw / 2 - .05 + k * bw / 2, .85, .52, skip='b')
        s.m('chrome', '#8a8070'); flat(s, x0 + .05, 1.0, x0 + bw - .05, h - .2, .02)
        s.m(*mat); s.box(x0 - .04, 1.0, 0, x0 + .04, h, .3, skip='b')
        for j, y in enumerate((1.45, 1.9)):
            s.m(*mat); s.box(x0, y - .03, 0, x0 + bw, y, .26, skip='b')
            if glow: s.m('glow', glow); s.box(x0 + .05, y - .045, .2, x0 + bw - .05, y - .03, .23, bev=-1)
        r = s.rng
        for y in (1.0, 1.45, 1.9):
            x = x0 + .12
            while x < x0 + bw - .1:
                if y == 1.0 and i % 2 == 0:
                    s.m('clear'); s.lathe([(.04, 0), (.03, .14)], 7, x, y, .2); x += .1; continue
                bottle(s, x, y, .14 + r.uniform(-.03, .03), r.choice(['#7a4a10', '#1e4a24', '#9aa8a0', '#8a5a18', '#5a1a10', '#2a4a7a', '#a86a20']), r.choice(['#e8dcc0', '#1a1a1a', '#c8a040', '#a02a20']), r.uniform(.25, .33), .037, 6, square=r.random() < .2)
                x += r.uniform(.1, .15)
    s.m(*mat); s.box(L - .04, 1.0, 0, L + .04, h, .3, skip='b'); s.box(-.1, h - .2, 0, L + .1, h, .36, skip='b'); s.box(-.15, h, 0, L + .15, h + .08, .42, skip='b')
    solid(s, 0, 0, L, .5, 1)


def banquette(s, L, c='#6a1a1a', mat='vinyl', wood=('wood', '#4a2a18'), h=1.15):
    """Buttoned bench seating against the wall, x=0..L."""
    s.m(*wood); s.box(0, 0, 0, L, .36, .5, skip='bd'); s.box(0, h, 0, L, h + .05, .14, skip='b')
    s.m(mat, c); n = max(1, round(L / 1.2)); w = L / n
    for i in range(n): s.rbox(i * w + .005, .35, .05, (i + 1) * w - .005, .47, .58, .04, 2)
    # buttoned back
    nu, nv = int(L / .06), 12; u, v = np.meshgrid(np.linspace(0, L, nu + 1), np.linspace(0, 1, nv + 1))
    a, b = u / .22 + v * 1.5, u / .22 - v * 1.5
    puff = np.abs(np.sin(a * PI) * np.sin(b * PI)) ** .6
    Z = .08 + .06 * puff + .04 * (1 - v); Y = .45 + (h - .45) * v
    s.sheet(np.stack([u, Y, Z], -1), (0, 0, 1), c=s.tint * (.6 + .5 * puff)[..., None])
    solid(s, 0, 0, L, .55, .9)


def fruitmachine(s):
    s.m('gloss', '#1a1a2a'); s.extrude_x([(-.3, 0), (.25, 0), (.25, .8), (.32, .9), (.25, 1.0), (.2, 1.75), (-.3, 1.8)], -.32, .32)
    with s.at(0, 1.0, .255, rx=-.066):
        s.m('glow', '#5a1a6a'); flat(s, -.28, .05, .28, .7, .003)
        s.m('glow', '#a09070'); flat(s, -.2, .1, .2, .25, .005)
        for i in range(3):
            s.m('glow', ['#c02020', '#d0a010', '#20a040'][i]); disc(s, -.13 + i * .13, .175, .007, .045, 10)
        for i in range(12):
            s.m('glow', col(['#ff3020', '#ffc020', '#30c0ff', '#40ff60'][i % 4]) * .5); x, y = -.22 + (i % 4) * .12, .32 + (i // 4) * .12; flat(s, x, y, x + .09, y + .08, .006)
    for i in range(4): s.m('glow', '#c08020' if i % 2 else '#c02020'); s.cbox(-.2 + i * .13, .93, .3, .06, .03, .03, bev=-1)
    solid(s, -.32, -.3, .32, .3, 1.8)


def jukebox(s):
    s.m('wood', '#6a2a14'); s.extrude([(-.45, 0), (.45, 0)] + arc(0, 1.05, .45, 0, PI, 12), -.3, .3)
    for i, c in enumerate(('#c04010', '#c09010', '#a01040')):
        r = .4 - i * .06; s.m('glow', c); s.tube([(-r, .1, .31)] + [(r * math.cos(a), 1.05 + r * math.sin(a), .31) for a in np.linspace(PI, 0, 13)] + [(r, .1, .31)], .022, 5)
    s.m('glow', '#807050'); s.face([(-.24, .85, .305), (.24, .85, .305)] + [(.24 * math.cos(a), 1.05 + .24 * math.sin(a), .305) for a in np.linspace(0, PI, 9)], (0, 0, 1))
    s.m('matte', '#1a1008'); flat(s, -.25, .15, .25, .75, .305); s.m('gold', '#c0a050')
    for i in range(6): s.box(-.25, .2 + i * .1, .305, .25, .22 + i * .1, .315, bev=-1)
    solid(s, -.45, -.3, .45, .3, 1.5)


def dartboard(s, x, y):
    s.m('wood', '#3a2418'); s.box(x - .35, y - .35, 0, x + .35, y + .35, .06, skip='b')
    for k in (-1, 1):
        with s.at(x + k * .35, y, .06, ry=-k * .5): s.m('matte', '#1a201a'); s.box(min(0, k * .35), -.33, -.02, max(0, k * .35), .33, 0, bev=-1)
    for i, (r, c) in enumerate(((.23, '#111111'), (.17, '#a02020'), (.16, '#d8c8a0'), (.105, '#207040'), (.095, '#d8c8a0'), (.02, '#207040'), (.01, '#a02020'))):
        s.m('matte', c); disc(s, x, y, .062 + i * .001, r, 20)
    s.m('matte', '#151515')
    for i in range(10):
        a = i * PI / 5
        s.face([(x, y, .0645), (x + .16 * math.cos(a), y + .16 * math.sin(a), .0645), (x + .16 * math.cos(a + PI / 10), y + .16 * math.sin(a + PI / 10), .0645)], (0, 0, 1))
    s.m('matte', '#a02020'); disc(s, x, y, .07, .012, 8)


def pooltable(s):
    """Coin-op pub table: cloth 1.0 x 2.0 at 0.8, long axis Z."""
    W_, L, H = .5, 1.0, .8
    s.m('baize'); s.box(-W_ - .06, H - .05, -L - .06, W_ + .06, H, L + .06, skip='d')
    s.m('wood', '#4a2414'); rc(s, 0, .12, 0, 1.16, H - .17, 2.16, .02)
    s.m('matte', '#111111'); s.cbox(0, 0, 0, 1.0, .12, 2.0, skip='d')
    for sx in (-1, 1):
        s.m('chrome', '#b8b8b8'); rc(s, sx * (W_ + .1), H - .07, 0, .12, .11, 2 * L + .32, .015)
        s.m('baize', .85)
        for z0, z1 in ((-L + .07, -.07), (.07, L - .07)): s.box(min(sx * W_, sx * (W_ + .045)), H, z0, max(sx * W_, sx * (W_ + .045)), H + .035, z1, skip='d')
        s.m('chrome', '#aaaaaa'); s.box(sx * .58 - .005, .3, -.8, sx * .58 + .005, .34, .8, bev=-1)
    for sz in (-1, 1):
        s.m('chrome', '#b8b8b8'); rc(s, 0, H - .07, sz * (L + .1), 2 * W_ + .32, .11, .12, .015)
        s.m('baize', .85); s.box(-W_ + .07, H, min(sz * L, sz * (L + .045)), W_ - .07, H + .035, max(sz * L, sz * (L + .045)), skip='d')
    s.m('matte', '#060606')
    for x, z in ((-W_, -L), (W_, -L), (-W_, L), (W_, L), (-W_ - .02, 0), (W_ + .02, 0)): s.cyl(x, H - .001, z, .058, .004, 14)
    s.m('matte', '#d8d8c8'); ground(s, -W_, .5, W_, .506, H + .001)
    # coin slot and ball return on the +Z end
    s.m('chrome', '#aaaaaa'); flat(s, -.4, .3, .1, .5, 1.083); s.m('matte', '#080808'); flat(s, -.37, .33, .07, .47, 1.085)
    s.m('chrome', '#bbbbbb'); s.box(.2, .45, 1.08, .4, .6, 1.1, bev=-1)
    for i, c in enumerate(('#b01818', '#e0b010', '#b01818')): s.m('gloss', c); s.ball(-.3 + i * .06, .36, 1.07, .026, 8)
    solid(s, -.64, -1.14, .64, 1.14, .85)


def cuerack(s, x, n=5):
    s.m('wood', '#4a2a18'); s.box(x - .3, 1.3, 0, x + .3, 1.36, .06, bev=-1); s.box(x - .3, .1, 0, x + .3, .16, .08, bev=-1)
    for i in range(n):
        cx = x - .24 + i * .48 / max(1, n - 1); s.m('wood', '#3a1e12'); s.cyl(cx, .16, .05, .014, .6, 6, .01, caps=False); s.m('wood', '#d8b888'); s.cyl(cx, .76, .05, .01, .85, 6, .005, caps=False)


# ------------------------------------------------------------ ageing
def grime(s, k=.5, mats=None, H=None, seed=0, low=1., high=1., tint=(1, .95, .85), least=9):
    """Darkens walls toward the floor and ceiling and mottles broad surfaces, through their vertex colours."""
    H = H or s.meta.get('H', 3); tint = np.array(tint, float)
    mats = mats or {'plaster', 'peeling', 'decay', 'wallpaper', 'wallpaper2', 'wallpaper3', 'wallpaper4', 'woodchip', 'flock', 'walltile', 'ceilingtile', 'render', 'lino', 'lino2', 'boards', 'redcarpet', 'concrete', 'breezeblock', 'carpet', 'pubcarpet'}
    for mat in list(s.g):
        if mat not in mats: continue
        out = []
        for v, n, uv, c, t in s.g[mat]:
            if len(v) < least: out.append((v, n, uv, c, t)); continue
            x, y, z = v[:, 0], v[:, 1], v[:, 2]
            f = fbm(x + z * .7, y * 1.3 + z * .6 - x * .4, .9, 3, seed)
            g = fbm(x * 2.1 - z, z * 1.7 + y * .3, 1.1, 2, seed + 9)
            wallk = np.abs(n[:, 1]) < .5
            d = np.clip((f - .42) * 2.2, 0, 1) * .55
            d = d + np.where(wallk, (1 - sstep(0, 1.0, y)) * .45 * low + sstep(H - 1.1, H, y) * .5 * high, 0)
            streak = fbm((x + z) * 4, y * .25, 1., 2, seed + 3)
            d = d + np.where(wallk, np.clip((streak - .55) * 3, 0, 1) * .3, np.clip((g - .5) * 2.5, 0, 1) * .5)
            d = np.clip(d * k * 1.6, 0, .8)[:, None]
            out.append((v, n, uv, c * (1 - d) * (1 - d * (1 - tint) * 2), t))
        s.g[mat] = out


def cornice(s, c='#a89880', R=None):
    R = R or s.R_
    for k in 'nsew':
        L = R.len(k)
        with R.side(k):
            s.m('plaster', c); s.box(0, R.H - .12, 0, L, R.H, .08, skip='bt', bev=-1); s.box(0, R.H - .06, 0, L, R.H, .14, skip='bt', bev=-1)
            s.box(0, R.H - .17, 0, L, R.H - .12, .035, skip='bt', bev=-1)


def wash(s, p, c, r=4., k=.8, skip=('glow', 'pane', 'clear', 'decal', 'decal2', 'lamp', 'window')):
    """Stains nearby surfaces with the colour of a strong light, standing in for coloured bounce."""
    p = np.array(p, float); c = col(c); c = c / max(c.max(), 1e-3)
    for mat in list(s.g):
        if mat in skip: continue
        out = []
        for v, n, uv, cc, t in s.g[mat]:
            d = np.linalg.norm(v - p, axis=1); f = (np.clip(1 - d / r, 0, 1) ** 1.3 * k)[:, None]
            out.append((v, n, uv, cc * (1 - f + f * (c * 1.5 + .08)) if f.max() > 0 else cc, t))
        s.g[mat] = out


# ------------------------------------------------------------ outdoors
def bx(m, x0, y0, z0, x1, y1, z1, skip='b'): m.box(x0, y0, z0, x1, y1, z1, skip=skip, bev=-1)


def owin(m, x, y, w=1.1, h=1.9, lit=0, frame='#d8d4c8', trim=('stone', '#a89c88'), cheap=False, state=None):
    """A sash window on an outside wall."""
    r = m.rng
    if state == 'board':
        m.m('plywood', (.8, .75, .7)); bx(m, x - w / 2 - .05, y - .05, 0, x + w / 2 + .05, y + h + .05, .04); return
    on = r.random() < lit
    if on: m.m('lamp', r.choice(['#c88a48', '#d8a060', '#b87038', '#e0b888', '#6070a0', '#a86a30']))
    else: m.m('window', '#1c2228')
    m.quad((x - w / 2, y, .015), (x + w / 2, y, .015), (x + w / 2, y + h, .015), (x - w / 2, y + h, .015), [(0, 0), (1, 0), (1, 1), (0, 1)], sub=0)
    m.m('paint', frame)
    flat(m, x - w / 2, y + h / 2 - .03, x + w / 2, y + h / 2 + .03, .03)
    if cheap: return
    f = .06
    flat(m, x - w / 2, y, x + w / 2, y + f, .03); flat(m, x - w / 2, y + h - f, x + w / 2, y + h, .03)
    flat(m, x - w / 2, y, x - w / 2 + f, y + h, .03); flat(m, x + w / 2 - f, y, x + w / 2, y + h, .03)
    if r.random() < .5: flat(m, x - .02, y, x + .02, y + h, .031)
    if not on and r.random() < .45:  # curtains or a net
        c = r.choice(['#c8c0b0', '#8a6a5a', '#6a7a8a', '#a89a70', '#7a4a4a']); m.m('matte', c)
        if r.random() < .5: flat(m, x - w / 2 + f, y + f, x + w / 2 - f, y + h / 2 - .03, .022)
        else: flat(m, x - w / 2 + f, y + f, x - w / 2 + w * .3, y + h - f, .022); flat(m, x + w / 2 - w * .3, y + f, x + w / 2 - f, y + h - f, .022)
    if trim:
        m.m(*trim); bx(m, x - w / 2 - .12, y - .14, 0, x + w / 2 + .12, y, .12); bx(m, x - w / 2 - .1, y + h, 0, x + w / 2 + .1, y + h + .22, .04)
        for k in (-1, 1): bx(m, x + k * (w / 2 + .05) - .05, y, 0, x + k * (w / 2 + .05) + .05, y + h, .035, 'btd')
        if y < 8: hint(m, 'sill', x, y - .15, 0, w + .2, 1.4)


def fascia(m, text, x, y, w, h, bg, fg, z=.2, real=False, glow=False):
    """Lettering on a shop fascia: a real sign for the places that matter, strokes for the rest."""
    if real: sign(m, text, x, y, z + .012, 0, min(w, max(h * 4, len(text) * h * .62 + h)), h, bg, fg); return
    th = min(h * .55, w * .9 / (max(1, len(text)) * .95))
    if glow: m.m('glow', col(fg) * .45)
    else: m.m('matte', fg)
    letters(m, text, x, y - th / 2, th, z + .006, th * .16)


def shopfront(m, x0, x1, c='#1e3a2e', text='', fg='#e8d8a8', kind='goods', h=3.6, real=False, door_=None, lit=True, awning=None, glow=False):
    """A shopfront between x0 and x1 on the wall plane, projecting a little toward +Z."""
    r = m.rng; w = x1 - x0; fy = h - .75
    m.m('paint', c)
    bx(m, x0, fy, 0, x1, h, .2); bx(m, x0 - .05, h, 0, x1 + .05, h + .1, .28)
    for x in (x0, x1 - .3): bx(m, x, 0, 0, x + .3, fy, .16, 'bd'); bx(m, x - .03, fy - .35, 0, x + .33, fy, .24)
    if text: fascia(m, text, (x0 + x1) / 2, fy + .37, w - .7, .6, c, fg, .2, real, glow)
    a, b = x0 + .3, x1 - .3
    if kind == 'shut':
        m.m('shutter', r.choice([None, (.8, .8, .85), (.7, .6, .55), (.6, .7, .8)])); m.quad((a, 0, .05), (b, 0, .05), (b, fy, .05), (a, fy, .05))
        m.m('metal', '#555555'); bx(m, a, fy - .25, 0, b, fy, .25)
        if r.random() < .7: stain(m, r.choice(['tag', 'tag2', 'graffiti', 'graffiti2']), (a + b) / 2 + r.uniform(-.4, .4), r.uniform(1.1, 1.6), min(2.4, b - a - 1), None, .9, .06)
        return
    if kind == 'board':
        m.m('plywood', (.75, .7, .65)); m.quad((a, 0, .05), (b, 0, .05), (b, fy, .05), (a, fy, .05))
        for i in range(int((b - a) / 1.3)):
            if r.random() < .75: stain(m, r.choice(['flypost', 'flypost2', 'torn']), a + .7 + i * 1.3, 1.5 + r.uniform(-.2, .2), 1.2, 1.2, 1, .06)
        return
    dx = door_ if door_ is not None else (a + .7 if r.random() < .5 else b - .7)
    dw = 1.2
    # door
    m.m('paint', c); bx(m, dx - dw / 2 - .08, 0, 0, dx - dw / 2, fy, .12, 'bd'); bx(m, dx + dw / 2, 0, 0, dx + dw / 2 + .08, fy, .12, 'bd'); bx(m, dx - dw / 2, 2.3, 0, dx + dw / 2, 2.42, .12)
    m.m('paint', c); flat(m, dx - dw / 2, 0, dx + dw / 2, 2.3, .03)
    inner = {'goods': '#c8b890', 'pub': '#c88a40', 'dark': '#202428', 'video': '#c8c0a0', 'bookie': '#b0a890', 'club': '#101014', 'tv': '#a8b0b8', 'cafe': '#d8c8a0', 'fashion': '#d8d0c0'}.get(kind, '#c8b890')
    m.m('window' if kind in ('dark', 'club') else 'lamp' if kind == 'pub' else 'gloss', '#ffb060' if kind == 'pub' else '#2a3036' if kind != 'club' else '#0a0a0c')
    flat(m, dx - dw / 2 + .15, .9, dx + dw / 2 - .15, 2.15, .04)
    m.m('chrome', '#b0b0a0'); bx(m, dx + .35, .95, .03, dx + .39, 1.35, .09)
    m.m('window', '#20262c'); flat(m, dx - dw / 2, 2.42, dx + dw / 2, fy, .03)
    m.m('stone', '#8a8478'); bx(m, dx - dw / 2, -.1, 0, dx + dw / 2, .03, .3, 'bd')
    for p, q in ((a, dx - dw / 2 - .08), (dx + dw / 2 + .08, b)):
        if q - p < .4: continue
        m.m('paint', c); bx(m, p, 0, 0, q, .55, .1, 'bd'); bx(m, p, .55, 0, q, .62, .14)
        y0, y1 = .62, fy - .05
        if kind == 'goods':
            m.m('goods', (.6, .6, .6)); u = r.random(); flat(m, p, y0, q, y1, .03, [(u, 0), (u + (q - p) / 1.6, 0), (u + (q - p) / 1.6, (y1 - y0) / 1.6), (u, (y1 - y0) / 1.6)])
        elif kind == 'video':
            m.m('videos', .7); u = r.random(); flat(m, p, y0, q, y1, .03, [(u, 0), (u + (q - p) / 1.4, 0), (u + (q - p) / 1.4, (y1 - y0) / 1.4), (u, (y1 - y0) / 1.4)])
            for i in range(int((q - p) / .9)): art(m, ('action', 'film2', 'spy', 'boxing')[i % 4], p + .5 + i * .9, 1.5, .85, z=.04, tape=False)
        elif kind == 'pub':
            m.m('lamp', '#e8a050'); m.quad((p, y0 + .4, .03), (q, y0 + .4, .03), (q, y1, .03), (p, y1, .03), [(0, 0), (1, 0), (1, 1), (0, 1)], sub=0)
            m.m('paint', c); bx(m, p, .6, 0, q, y0 + .4, .1)
            n = max(1, int((q - p) / .7))
            for i in range(1, n): bx(m, p + (q - p) * i / n - .03, y0 + .4, .03, p + (q - p) * i / n + .03, y1, .08)
            bx(m, p, y1 - .6, .03, q, y1 - .54, .08)
            m.m('matte', '#c8a860'); flat(m, p, y0 + .4, q, y0 + 1.0, .04)
        elif kind == 'bookie':
            m.m('matte', '#d8d4c8'); flat(m, p, y0, q, y1 - .7, .03); m.m('window', '#20262c'); flat(m, p, y1 - .7, q, y1, .03)
            m.m('matte', c); flat(m, p, 1.3, q, 1.7, .035)
            for i in range(int((q - p) / 1.0)): poster(m, p + .5 + i, 1.0, .4, .5, 'notice', i, cols=('#f0f0f0', c, '#333333'), z=.04)
        elif kind == 'tv':
            m.m('matte', '#3a3c40'); flat(m, p, y0, q, y1, .03)
            for i in range(int((q - p) / .7)):
                for j in range(2):
                    tx, ty = p + .4 + i * .7, y0 + .1 + j * .8; m.m('matte', '#151515'); bx(m, tx - .28, ty, .03, tx + .28, ty + .45, .1)
                    m.m('glow', col(r.choice(['#3050a0', '#307040', '#806040', '#606080'])) * .8); flat(m, tx - .22, ty + .06, tx + .16, ty + .39, .105)
        elif kind == 'fashion':
            m.m('matte', inner); flat(m, p, y0, q, y1, .03)
            for i in range(int((q - p) / 1.1)):
                tx = p + .6 + i * 1.1; cc = r.choice(['#8a2a2a', '#2a3a5a', '#c8a060', '#3a5a4a', '#222222', '#a85a7a'])
                m.m('matte', '#d8c8b8'); disc(m, tx, y0 + 1.65, .05, .1, 10); m.m('matte', cc)
                m.face([(tx - .28, y0 + .5, .05), (tx + .28, y0 + .5, .05), (tx + .2, y0 + 1.5, .05), (tx - .2, y0 + 1.5, .05)], (0, 0, 1))
                m.m('matte', '#333333'); flat(m, tx - .02, y0, tx + .02, y0 + .5, .05)
        elif kind == 'cafe':
            m.m('matte', '#6a5a48'); flat(m, p, y0, q, y1, .03); m.m('lamp', '#ffd8a0'); flat(m, p, y1 - .5, q, y1, .035)
            m.m('matte', '#e8e0d0')
            for i in range(int((q - p) / .12)): flat(m, p + i * .12, y0, p + i * .12 + .07, y0 + .8, .04)
            m.m('matte', '#c03030'); letters(m, 'TEAS', (p + q) / 2, y0 + 1.1, .3, .04) if q - p > 1.5 else None
        else:
            m.m('window', '#1a2026'); m.quad((p, y0, .03), (q, y0, .03), (q, y1, .03), (p, y1, .03), [(0, 0), (1, 0), (1, 1), (0, 1)], sub=0)
            if kind == 'dark' and q - p > 1.5 and r.random() < .6:
                m.m('matte', '#e8e8e0'); flat(m, (p + q) / 2 - .6, 1.3, (p + q) / 2 + .6, 1.9, .04); m.m('matte', '#b02020'); letters(m, 'TO LET', (p + q) / 2, 1.5, .22, .045)
        m.m('paint', c); n = max(1, round((q - p) / 1.8))
        for i in range(1, n): bx(m, p + (q - p) * i / n - .04, y0, .02, p + (q - p) * i / n + .04, y1, .1)
        if kind in ('goods', 'video', 'tv', 'fashion', 'cafe') and lit and hasattr(m, 'light') and real: m.light((p + q) / 2, 2.2, 1.2, '#ffd8a0', 1.0, 7)
    if awning:
        n = int(w / .5)
        for i in range(n):
            m.m('cloth', awning if i % 2 else '#e0d8c8'); xa, xb = x0 + w * i / n, x0 + w * (i + 1) / n
            m.face([(xa, fy, .2), (xb, fy, .2), (xb, fy - .5, 1.4), (xa, fy - .5, 1.4)], (0, 1, 1)); m.face([(xa, fy, .2), (xb, fy, .2), (xb, fy - .5, 1.4), (xa, fy - .5, 1.4)], (0, -1, -1))
            flat(m, xa, fy - .75, xb, fy - .5, 1.4)


def close(m, x, c='#3a1a14', num=None, trim=('stone', '#a89c88')):
    """The street door of a tenement stair."""
    m.m(*trim); bx(m, x - 1.0, 0, 0, x - .7, 3.0, .2, 'bd'); bx(m, x + .7, 0, 0, x + 1.0, 3.0, .2, 'bd'); bx(m, x - 1.15, 3.0, 0, x + 1.15, 3.3, .3)
    m.m('gloss', c); flat(m, x - .7, 0, x + .7, 2.4, .03)
    for k in (-1, 1):
        for a, b in ((.2, 1.0), (1.2, 2.2)): bx(m, x + k * .33 - .22, a, .03, x + k * .33 + .22, b, .06)
    m.m('lamp', '#ffb060'); m.quad((x - .7, 2.45, .03), (x + .7, 2.45, .03), (x + .7, 3.0, .03), (x - .7, 3.0, .03), [(0, 0), (1, 0), (1, 1), (0, 1)], sub=0)
    m.m('gold', '#b09040'); m.ball(x + .5, 1.1, .1, .04, 6)
    m.m('metal', '#888888'); bx(m, x + .78, 1.3, .2, x + .92, 1.6, .23)
    m.m('stone', '#8a8478'); bx(m, x - .9, -.1, 0, x + .9, .08, .45, 'bd')
    if num: m.m('matte', '#e8d8a0'); letters(m, str(num), x, 2.6, .25, .04)
    hint(m, 'step', x, 0, .5, 1.4, 2.4)


def stack(m, x, y, z, h=2.2, d=3.0, mat=('tenement', None), pots=5):
    """A tenement chimney stack running back from the front."""
    m.m(*mat); m.cbox(x, y, z, .8, h, d, skip='d', bev=-1); m.cbox(x, y + h, z, 1.0, .2, d + .2, bev=-1)
    m.m('matte', '#8a5038')
    for i in range(pots): m.cyl(x, y + h + .2, z - d / 2 + d * (i + .5) / pots, .14, .5, 6, .11, caps=False)


def tenement(m, L, floors=4, D=11, mat=('sandstone', None), ground_=None, lit=.3, fh=3.2, gh=4.0, trim=('stone', '#a89c88'), cheap=False, sides=True, state=None, bay=2.8, holes=()):
    """A tenement block along +X from the origin, front at z=0 facing +Z. `ground_` fills the ground floor."""
    r = m.rng; H = gh + (floors - 1) * fh + .4
    m.m(*mat)
    if holes: wall(m, L, H, [dict(x=hx, w=hw, h=hh) for hx, hw, hh in holes], .01, y0=-.5)
    else: m.quad((0, -.5, 0), (L, -.5, 0), (L, H, 0), (0, H, 0), sub=0 if cheap else 6)
    if sides:
        m.quad((0, -.5, -D), (0, -.5, 0), (0, H, 0), (0, H, -D)); m.quad((L, -.5, 0), (L, -.5, -D), (L, H, -D), (L, H, 0))
        m.tri((0, H, -D), (0, H, 0), (0, H + 3, -D / 2)); m.tri((L, H, 0), (L, H, -D), (L, H + 3, -D / 2))
    m.m('slate'); m.quad((0, H, -.2), (L, H, -.2), (L, H + 3, -D / 2), (0, H + 3, -D / 2)); m.quad((L, H, -D), (0, H, -D), (0, H + 3, -D / 2), (L, H + 3, -D / 2))
    if not cheap:
        m.m(*trim); bx(m, 0, H - .35, 0, L, H - .1, .3); bx(m, 0, H - .1, -.3, L, H + .25, .1, 'bd'); bx(m, 0, gh - .05, 0, L, gh + .15, .12)
        if floors > 3: bx(m, 0, gh + fh * 2 - .1, 0, L, gh + fh * 2 + .05, .08)
        stack(m, .5, H + 1.5, -D / 2, 3.0, 3.2, mat)
        m.m('metal', '#1c1c1c'); m.rod((L - .25, gh, .1), (L - .25, H - .3, .1), .05, 5, caps=False)
    else: stack(m, .5, H + 1.5, -D / 2, 3.0, 3.0, mat, 3)
    nb = max(1, round(L / bay))
    for f in range(floors - 1):
        for i in range(nb):
            owin(m, L * (i + .5) / nb, gh + f * fh + .8, 1.15, 1.95 if f < floors - 2 else 1.7, lit, trim=trim, cheap=cheap, state=state if state and r.random() < .7 else None)
    if ground_: ground_(m, L)
    else:
        for i in range(nb):
            x = L * (i + .5) / nb
            if i == nb // 2 and not cheap: close(m, x, r.choice(['#3a1a14', '#1a2a3a', '#1e3a2a', '#222222']), trim=trim)
            else: owin(m, x, 1.0, 1.15, 2.1, lit, trim=trim, cheap=cheap, state=state)
    if hasattr(m, 'solid'):
        c = 0
        for hx, hw, hh in sorted(holes):
            m.solid(c, -D, hx - hw / 2, .1, 12); m.solid(hx - hw / 2, -D, hx + hw / 2, -1.6, 12); c = hx + hw / 2
        m.solid(c, -D, L, .1, 12)
    return H


def farblock(m, x, z, w, d, h, c='#6a645c', y=0, lit=.25, ry=0, mat='concrete', roofc=None):
    """A distant block with a scatter of windows."""
    r = m.rng
    with m.at(x, y, z, ry=ry):
        m.m(mat, c); m.box(-w / 2, -2, -d / 2, w / 2, h, d / 2, skip='d', bev=-1)
        if roofc:
            m.m('slate', roofc); m.extrude_x([(-d / 2, h), (d / 2, h), (0, h + d * .3)], -w / 2, w / 2)
        for k, L in faces(m, w, d):
            nx, ny = max(1, int(L / 3.2)), max(1, int(h / 3.2))
            for j in range(ny):
                for i in range(nx):
                    if r.random() < lit: m.m('lamp', r.choice(['#ffb060', '#ffc890', '#ffe0b0']))
                    else: m.m('window', '#20262c')
                    cx, cy = L * (i + .5) / nx, 1.2 + j * 3.2
                    if cy + 1.6 < h: flat(m, cx - .7, cy, cx + .7, cy + 1.6, .05)


def lamppost(s, x, z, ry=0, h=7, light=True, c='#ff9a40', y=None):
    """A concrete or steel column with a sodium lantern reaching toward +Z."""
    y = s.h(x, z) if y is None else y
    with s.at(x, y, z, ry=ry):
        s.m('metal', '#5a5e60'); s.cyl(0, 0, 0, .13, 1.2, 8, .1); s.cyl(0, 1.2, 0, .09, h - 1.2, 6, .06, caps=False)
        s.tube([(0, h - .1, 0), (0, h + .3, .3), (0, h + .45, 1.3)], .05, 5)
        s.m('metal', '#6a6e70'); s.box(-.16, h + .38, 1.1, .16, h + .52, 1.9, bev=-1)
        s.m('lamp', c); s.quad((-.13, h + .37, 1.15), (.13, h + .37, 1.15), (.13, h + .37, 1.85), (-.13, h + .37, 1.85), sub=0)
        s.post(0, 0, .15)
        s.effect('glow', 0, h + .2, 1.5, s=4, i=.7, c=c, night=1)
        if light: s.light(0, h - .5, 1.5, c, 1.8, 16)


def kerb(s, x0, z0, x1, z1, mat='slab', tint=.8, y=.12):
    x0, x1 = min(x0, x1), max(x0, x1); z0, z1 = min(z0, z1), max(z0, z1)
    s.m(mat, tint); s.box(x0, -.1, z0, x1, y, z1, skip='d', bev=-1); s.floor(x0, z0, x1, z1, y)


def marking(s, x0, z0, x1, z1, c='#d8d8d0', y=.012):
    s.m('matte', {'#c8a020': '#9a7c28', '#d8d8d0': '#a8a8a0'}.get(c, c)); ground(s, min(x0, x1), min(z0, z1), max(x0, x1), max(z0, z1), y)


def dashes(s, x, z0, z1, c='#d8d8d0', on=3, off=6, w=.12):
    z = z0
    while z < z1: marking(s, x - w / 2, z, x + w / 2, min(z1, z + on), c); z += on + off


def trafficlight(s, x, z, ry=0, y=0, go=False):
    with s.at(x, y, z, ry=ry):
        s.m('metal', '#333333'); s.cyl(0, 0, 0, .06, 3.2, 6); s.post(0, 0, .1)
        s.m('matte', '#151515'); s.box(-.25, 2.3, -.05, .25, 3.3, 0, bev=-1); s.box(-.16, 2.38, 0, .16, 3.22, .2, bev=-1)
        for i, c in enumerate(('#20e080', '#ffa020', '#ff2010')):
            on = (i == 0) if go else (i == 2); s.m('glow' if on else 'gloss', c if on else '#222222'); disc(s, 0, 2.53 + i * .27, .205, .1, 10)


def crag(m, rx, rz, h, seed=0, n=110, rings=18, mat=('concrete', '#5e574e'), top=.8, y0=-3, tail=.5):
    """A volcanic plug: grassy scree, broken cliffs leaning in buttresses, a rough top and a tail running off toward +X."""
    a = np.linspace(0, 2 * PI, n + 1); a[-1] = 0; ca, sa = np.cos(a), np.sin(a)
    t = np.linspace(0, 1, rings + 1)[:, None]
    lobe = fbm(ca * 1.5 + 5, sa * 1.5 + 5, 1.0, 3, seed)[None]
    butt = fbm(ca * 4.5 + 3 + t * .7, sa * 4.5 - t * .4, 1.0, 3, seed + 4)
    brk = fbm(ca * 14 + t * 5, sa * 14 - t * 6, 1.0, 3, seed + 8)
    sk = .45 + (lobe - .5) * .7
    u = np.clip((t - sk) / (1 - sk), 0, 1)
    prof = np.where(t < sk, 1.45 - .45 * np.clip(t / sk, 0, 1) ** .8, 1 - (1 - top) * u ** 1.1)
    k = prof * (.85 + .3 * lobe) + ((butt - .5) * .32 + (brk - .5) * .1) * sstep(sk - .2, sk + .15, t)
    k = k * (1 + tail * np.maximum(ca, 0) ** 3 * (1 - t) ** 1.5)
    k[-1] *= .97
    Y = y0 + (h - y0) * t + ((brk - .5) * .06 + (butt - .5) * .08) * h * (t > 0)
    Y = Y - h * .1 * (t ** 3) * sstep(.3, 1., ca)[None]
    G = np.stack([ca * rx * k, Y, sa * rz * k], -1)
    m.m(*mat); base = m.tint.copy(); green = tintfor(mat[0], '#4a5a2c'); warm = tintfor(mat[0], '#7a6a58')
    gk = np.clip((1 - sstep(sk - .12, sk + .12, t + (butt - .5) * .5)) + np.clip((brk - .58) * 4, 0, .6), 0, 1)[..., None]
    wk = sstep(.4, .65, butt)[..., None]
    shade = (np.clip(.5 + 1.3 * (brk - .25), .5, 1.4))[..., None]
    C = ((base * (1 - wk) + warm * wk) * (1 - gk) + green * gk) * shade
    uv = np.stack([np.broadcast_to(np.linspace(0, 2 * PI * rx / 16, n + 1), k.shape), G[..., 1] / 16], -1)
    m.sheet(G, lambda c: c * [1, .3, 1], uv, C)
    m.m(mat[0], '#4a5a2c'); m.face([tuple(p) for p in G[-1][:-1]], (0, 1, 0))


def castle(m, sc=1.0, y=0):
    """Edinburgh Castle seen from a distance: curtain walls, the half-moon battery, barracks and the great hall. Long axis X."""
    st, dk = ('sandstone', '#8a7c68'), ('sootstone', '#5a5248')
    with m.at(0, y, 0, sc=sc):
        def blk(x, z, w, d, h, mat=st, y0=0, roofed=True, wins=True):
            m.m(*mat); m.box(x - w / 2, min(y0 - 4, -10), z - d / 2, x + w / 2, y0 + h, z + d / 2, skip='d', bev=-1)
            if roofed:
                with m.at(x, 0, z): m.m('slate', '#4a4c52'); m.extrude_x([(-d / 2, y0 + h), (d / 2, y0 + h), (0, y0 + h + d * .35)], -w / 2, w / 2)
            else:
                for i in range(int(w / 2)): m.box(x - w / 2 + i * 2, y0 + h, z + d / 2 - .6, x - w / 2 + i * 2 + 1.1, y0 + h + 1, z + d / 2, skip='d', bev=-1)
            if wins:
                for j in range(int(h / 4)):
                    for i in range(int(w / 3.5)):
                        m.m('lamp' if (i * 7 + j * 3) % 9 == 0 else 'window', '#ffb060' if (i * 7 + j * 3) % 9 == 0 else '#1c2024')
                        cx = x - w / 2 + 2 + i * 3.5; flat(m, cx - .5, y0 + 1.5 + j * 4, cx + .5, y0 + 3.3 + j * 4, z + d / 2 + .05)
        blk(0, 14, 90, 6, 7, dk, -2, False, False); blk(-10, 4, 60, 8, 10, dk, 2, False, False)
        blk(-28, 6, 34, 11, 16, st, 6)           # the new barracks
        blk(8, -2, 26, 12, 13, st, 12)           # great hall
        blk(22, -10, 14, 14, 20, st, 12, False)  # palace
        blk(-4, -12, 10, 10, 24, dk, 12, False)  # war memorial
        m.m(*st); m.cyl(-4, 36, -12, 3, 6, 8); m.m('slate', '#4a4c52'); m.cyl(-4, 42, -12, 3.4, 7, 8, 0)
        blk(-48, 0, 14, 10, 9, dk, 0, False); blk(30, 8, 12, 8, 12, st, 4); blk(-12, -6, 12, 10, 18, st, 8)
        for x, z, hh in ((-44, 8, 16), (14, 6, 30), (29, -4, 36), (-20, -4, 28)):
            m.m(*st); m.cyl(x, hh - 16, z, 2.6, 16, 8); m.m('slate', '#4a4c52'); m.cyl(x, hh, z, 3, 6, 8, 0)
        m.m(*dk); m.cyl(40, -14, 4, 13, 30, 18); m.cyl(40, 16, 4, 13.4, 1.2, 18)  # half moon battery
        blk(52, 12, 12, 8, 9, st, -6, False, False)
        for x in (-40, -20, 0, 20): m.m(*dk); m.cbox(x, -8, 18, 4, 12, 4, bev=-1)
        m.m('metal', '#cccccc'); m.cyl(22, 32, -10, .15, 10, 4); m.m('matte', '#c8a020'); m.box(22, 39, -10, 26, 41.5, -9.9, bev=-1)


def monument(m, sc=1.):
    """A soot-black gothic spire after the Scott Monument."""
    st = ('sootstone', '#3e3a36')
    with m.at(sc=sc):
        m.m(*st); m.cbox(0, 0, 0, 16, 2, 16, bev=-1)
        for sx in (-1, 1):
            for sz in (-1, 1):
                m.m(*st); m.cbox(sx * 5, 2, sz * 5, 3.5, 16, 3.5, bev=-1); pinnacle(m, sx * 6.5, 18, sz * 6.5, 12, 1.6, st)
                m.m(*st); m.beam((sx * 7.5, 2, sz * 7.5), (sx * 5, 14, sz * 5), 1.5)
        y = 16
        for w, h in ((11, 8), (8, 9), (5.5, 8), (3.5, 6)):
            m.m(*st); m.cbox(0, y, 0, w, h, w, bev=-1)
            for sx in (-1, 1):
                for sz in (-1, 1): pinnacle(m, sx * w / 2, y + h - 1, sz * w / 2, h * .8, w * .14, st)
            m.m('matte', '#0c0c0c')
            for k in range(4):
                with m.at(ry=k * PI / 2): m.face([(px, y + 1 + py, w / 2 + .05) for px, py in gothic(w * .4, h * .7, 4)], (0, 0, 1))
            y += h
        m.m(*st); m.cyl(0, y, 0, 2.2, 14, 8, 0)
        m.m('matte', '#c8c8c0'); m.cbox(0, 2, 0, 2, 4, 2, bev=-1)


def bus(m, c='#7a1a24', c2='#e8e0d0', L=9.6):
    """A double-decker in madder and white, nose toward +Z."""
    import vehicles as VH
    w = 1.25; h = L / 2
    m.m('carpaint', c); m.rbox(-w, .35, -h, w, 1.5, h, .12, 2); m.rbox(-w, 3.9, -h, w, 4.35, h, .22, 2); m.rbox(-w, 2.42, -h, w, 2.6, h, .06)
    m.m('carpaint', c2); m.rbox(-w, 2.58, -h, w, 3.0, h, .06)
    m.m('window', '#1c2228'); m.box(-w + .03, 1.45, -h + .05, w - .03, 3.95, h - .05, bev=-1)
    for z in np.linspace(-h + .12, h - .12, 8):
        for sx in (-1, 1):
            m.m('carpaint', c); m.cbox(sx * (w - .04), 1.45, z, .08, 1.0, .14, bev=-1); m.m('carpaint', c2); m.cbox(sx * (w - .04), 3.0, z, .08, .95, .14, bev=-1)
    for sx in (-1, 1):
        for sz in (-1, 1): m.m('carpaint', c); m.cbox(sx * (w - .1), 1.45, sz * (h - .1), .2, 2.5, .2, bev=-1)
    m.m('carpaint', c2); m.cbox(0, 3.0, h - .05, .08, .95, .06, bev=-1); m.m('carpaint', c); m.cbox(0, 1.45, h - .05, .08, 1.0, .06, bev=-1)
    m.m('matte', '#111111'); flat(m, -1.0, 2.62, 1.0, 2.95, h + .01); m.m('glow', '#806030'); letters(m, '22 LEITH', 0, 2.69, .18, h + .015)
    with m.at(ry=PI): m.m('matte', '#111111'); flat(m, -.4, 2.62, .4, 2.95, h + .01); m.m('glow', '#806030'); letters(m, '22', 0, 2.69, .18, h + .015)
    for sx in (-1, 1):
        with m.at(sx * (w + .005), 0, 0, ry=sx * PI / 2):
            m.m('matte', '#e8d8a0'); letters(m, 'CITY BUSES', 0, .95, .25, .005)
            m.m('matte', '#2a4a8a'); flat(m, -2.2, 2.64, 2.2, 2.95, .005); m.m('matte', '#f0e0a0'); letters(m, 'CHOOSE A BETTER BREW', 0, 2.72, .15, .01)
    with m.at(w + .005, 0, h - 1.1, ry=PI / 2):  # doors on the nearside
        m.m('window', '#1c2228'); flat(m, -.55, .45, .55, 2.4, .005); m.m('metal', '#888888'); flat(m, -.03, .45, .03, 2.4, .01)
    m.m('matte', '#151515'); m.box(-w + .1, .25, -h + .3, w - .1, .4, h - .3, bev=-1); m.box(-w, .35, h - .1, w, .55, h + .08, bev=-1)
    wm = Mesh(); VH.wheel(wm, .5, .3, 14)
    for z in (h - 2.6, -h + 2.6):
        for sx in (-1, 1):
            with m.at(sx * (w - .13), .5, z): m.merge(wm)
    for sx in (-.9, .9): m.m('headlamp', '#fff0d0'); m.cbox(sx, .8, h, .25, .18, .04, bev=-1); m.m('gloss', '#a01010'); m.cbox(sx, .9, -h, .2, .3, .04, bev=-1)
    m.m('matte', '#e8e8e0'); m.cbox(0, .6, h + .01, .5, .11, .02, bev=-1); m.m('matte', '#d8b020'); m.cbox(0, .7, -h - .01, .5, .11, .02, bev=-1)
    solid(m, -w, -h, w, h, 4)


def shelter(m, L=4, ad='whisky'):
    """A bus shelter, open toward +Z."""
    m.m('metal', '#3a3e42')
    for x in (-L / 2, 0, L / 2): m.cbox(x, 0, -.6, .08, 2.5, .08, bev=-1)
    m.box(-L / 2 - .1, 2.5, -.75, L / 2 + .1, 2.62, .7, bev=-1)
    m.m('clear'); m.quad((-L / 2, .3, -.6), (L / 2, .3, -.6), (L / 2, 2.4, -.6), (-L / 2, 2.4, -.6), sub=0)
    m.m('metal', '#3a3e42'); m.cbox(L / 2, .2, 0, .12, 2.1, 1.3, bev=-1)
    for sg in (-1, 1):
        with m.at(L / 2 + sg * .062, 0, 0, ry=sg * PI / 2): art(m, ad, 0, 1.25, 1.6, 1.15, tape=False)
    m.m('paint', '#8a2a20'); m.cbox(-.5, .6, -.4, 2, .06, .25, bev=-1)
    solid(m, -L / 2, -.7, L / 2, -.5, 1.2); solid(m, L / 2 - .1, -.6, L / 2 + .1, .6, 1.2)


def busstop(m):
    m.m('metal', '#6a6e70'); m.cyl(0, 0, 0, .04, 2.9, 6)
    m.m('paint', '#e8e4d8'); m.box(0, 2.4, -.02, .5, 2.9, .02, bev=-1); m.m('paint', '#8a1a20'); m.box(.05, 2.62, -.025, .45, 2.85, .025, bev=-1)
    m.m('paint', '#222222'); m.cbox(0, 1.2, 0, .3, .45, .1, bev=-1)
    if hasattr(m, 'post'): m.post(0, 0, .1)


def kiosk(m, c='#1e4a34'):
    """A newspaper kiosk."""
    m.m('paint', c); m.box(-1.1, 0, -.8, 1.1, 2.4, .8, skip='d'); m.box(-1.3, 2.4, -1, 1.3, 2.7, 1.3)
    m.m('matte', '#e8d8a0'); letters(m, 'NEWS', 0, 2.45, .2, 1.31)
    m.m('matte', '#2a2420'); flat(m, -.9, 1.0, .9, 2.1, .81)
    m.m('goods'); flat(m, -.9, 1.4, .9, 2.1, .82, [(0, 0), (1.1, 0), (1.1, .45), (0, .45)])
    m.m('wood', '#7a5a40'); m.box(-1.1, .95, .8, 1.1, 1.0, 1.1, bev=-1)
    for i in range(4): news(m, -.75 + i * .5, 1.0, .95)
    for i, t in enumerate(('EVENING', 'RECORD')):
        x = -.55 + i * 1.1; m.m('matte', '#ece8dc'); flat(m, x - .4, .15, x + .4, .85, .81); m.m('matte', '#a01c1c'); flat(m, x - .4, .7, x + .4, .85, .815)
        m.m('matte', '#111111'); letters(m, t, x, .45, .1, .815)
    solid(m, -1.1, -.8, 1.1, 1.1, 2.5)


def mannequin(m, c='#8a2a2a', c2='#2a2a30', sit=False):
    skin = '#d8cfc4'
    if sit:
        m.m('cloth', c2); rc(m, 0, .05, .1, .36, .16, .5, .06); rc(m, -.1, .02, .5, .14, .13, .5, .05); rc(m, .1, .02, .5, .14, .13, .5, .05); y = .2
    else:
        m.m('cloth', c2)
        for sx in (-.1, .1): m.cyl(sx, .05, 0, .06, .85, 8, .09)
        m.m('gloss', '#1a1a1a')
        for sx in (-.1, .1): rc(m, sx, 0, .04, .1, .08, .24, .03)
        y = .88
    m.m('cloth', c); m.lathe([(.17, y), (.15, y + .2), (.2, y + .45), (.19, y + .55), (.06, y + .62)], 10, sz=.65)
    for sx in (-1, 1): m.rod((sx * .21, y + .53, 0), (sx * .27, y + .02, .06), .055, 6, .04)
    m.m('gloss', skin); m.cyl(0, y + .6, 0, .05, .1, 8); m.ball(0, y + .78, 0, .1, 10, sy=1.2)


def scaffold(m, L, H, d=1.3):
    """Scaffolding sheeted in polythene along +X."""
    m.m('metal', '#8a8c8e'); n = max(1, int(L / 2.4))
    for i in range(n + 1):
        x = L * i / n
        for z in (.2, d): m.cyl(x, 0, z, .03, H, 5, caps=False)
    for y in np.arange(3.2, H, 2.2):
        m.m('planks', '#8a7a60'); m.box(0, y, .15, L, y + .05, d, bev=-1)
        m.m('metal', '#8a8c8e'); m.rod((0, y + 1, d), (L, y + 1, d), .025, 4, caps=False)
    u, v = np.meshgrid(np.linspace(0, L, int(L) + 2), np.linspace(3.4, H, int(H - 3) + 2))
    f = fbm(u, v, .5, 2, 3); m.m('matte', '#c8ccd0'); base = m.tint.copy()
    m.sheet(np.stack([u, v, d + .05 + (f - .5) * .25 + .06 * np.sin(u * 2.6)], -1), (0, 0, 1), c=base * (.75 + .4 * f)[..., None])
    for i in range(n + 1):
        if hasattr(m, 'post'): m.post(L * i / n, d, .08)


def hanging(m, x, y, text, bg='#1e3a2e', fg='#e8d8a8', w=.9, h=.7):
    """A projecting shop sign."""
    m.m('metal', '#1a1a1a'); m.rod((x, y + h / 2 + .1, 0), (x, y + h / 2 + .1, w + .4), .02, 4)
    m.m('paint', bg); m.box(x - .03, y - h / 2, .3, x + .03, y + h / 2, .3 + w, bev=-1)
    for sg in (-1, 1):
        with m.at(x + sg * .03, 0, .3 + w / 2, ry=sg * PI / 2):
            th = min(h * .4, w * .85 / (len(text) * .95)); m.m('matte', fg); letters(m, text, 0, y - th / 2, th, .005, th * .16)


def recess(m, x, w=2.4, d=1.6, h=3.2, mat=('sandstone', None), c='#1e2a24'):
    """A deep doorway set back from the wall plane. The wall behind must leave room or be hidden by a surround."""
    m.m(*mat)
    m.quad((x - w / 2, 0, 0), (x - w / 2, 0, -d), (x - w / 2, h, -d), (x - w / 2, h, 0)); m.quad((x + w / 2, 0, -d), (x + w / 2, 0, 0), (x + w / 2, h, 0), (x + w / 2, h, -d))
    m.quad((x - w / 2, h, -d), (x + w / 2, h, -d), (x + w / 2, h, 0), (x - w / 2, h, 0)); m.quad((x - w / 2, 0, -d), (x + w / 2, 0, -d), (x + w / 2, h, -d), (x - w / 2, h, -d))
    with m.at(x, 0, -d):
        m.m('gloss', c); flat(m, -.7, 0, .7, 2.3, .02)
        for k in (-1, 1):
            for a, b in ((.2, 1.0), (1.2, 2.1)): bx(m, k * .33 - .22, a, .02, k * .33 + .22, b, .05)
        m.m('lamp', '#ffb060'); flat(m, -.7, 2.4, .7, 2.9, .02); m.m('gold', '#b09040'); m.ball(.1, 1.1, .08, .04, 6)


def pillar(m, x, z, h, r=.3, mat=('stone', '#b8ac98'), y=0):
    m.m(*mat); m.cbox(x, y, z, r * 2.6, r * .6, r * 2.6, bev=-1); m.cyl(x, y + r * .6, z, r, h - r * 1.4, 10, r * .85, caps=False); m.cbox(x, y + h - r * .8, z, r * 2.7, r * .8, r * 2.7, bev=-1)


def modern(m, L, floors=5, D=14, c='#b8b0a0', band='#d8d0c0', gh=4.4, fh=3.4, ground_=None, lit=.2):
    """A 1960s slab block with ribbon windows, along +X."""
    r = m.rng; H = gh + (floors - 1) * fh + .5
    m.m('concrete', c); m.box(0, -.5, -D, L, H, 0, skip='d', bev=-1)
    for f in range(floors - 1):
        y = gh + f * fh
        m.m('concrete', band); bx(m, -.1, y, 0, L + .1, y + 1.1, .5)
        m.m('window', '#232a30'); m.quad((.3, y + 1.1, .02), (L - .3, y + 1.1, .02), (L - .3, y + fh, .02), (.3, y + fh, .02), [(0, 0), (1, 0), (1, 1), (0, 1)], sub=0)
        n = int(L / 1.8)
        for i in range(n + 1):
            x = .3 + (L - .6) * i / n; m.m('metal', '#8a8c8c'); bx(m, x - .05, y + 1.1, 0, x + .05, y + fh, .12, 'btd')
            if i < n and r.random() < lit: m.m('lamp', '#e0e0c8'); flat(m, x + .06, y + 1.15, x + (L - .6) / n - .06, y + fh - .05, .03)
            elif i < n and r.random() < .2: m.m('matte', '#a8a498'); flat(m, x + .06, y + fh * .65, x + (L - .6) / n - .06, y + fh - .05, .03)
    m.m('concrete', band); bx(m, -.1, H - .5, 0, L + .1, H + .4, .5)
    m.m('concrete', c); m.box(L * .3, H, -D * .7, L * .6, H + 3, -D * .3, skip='d', bev=-1)
    if ground_: ground_(m, L)
    if hasattr(m, 'solid'): m.solid(0, -D, L, .1, 12)
    return H


def archway(m, span, depth, H, rise=None, width=40, mat=('sootstone', None), spring=5., dark=.45):
    """A masonry bridge crossing the X axis with one great arch opening along Z, centred on the origin."""
    rise = rise or span / 2; n = 16; R = span / 2
    P = [(R * math.cos(PI * i / n), spring + rise * math.sin(PI * i / n)) for i in range(n + 1)]
    k = TILE.get(mat[0], 3)
    m.m(*mat)
    for sg in (1, -1):
        z = sg * depth / 2
        for (ax, ay), (bx_, by) in zip(P, P[1:]):
            q = [(bx_, by, z), (ax, ay, z), (ax, H, z), (bx_, H, z)]; m.face(q, (0, 0, sg), [(p[0] / k, p[1] / k) for p in q])
        for sx in (-1, 1):
            q = [(sx * R, -.5, z), (sx * width / 2, -.5, z), (sx * width / 2, H, z), (sx * R, H, z)]; m.face(q, (0, 0, sg), [(p[0] / k, p[1] / k) for p in q])
    zs = np.linspace(-depth / 2, depth / 2, 9); dk = (1 - (1 - dark) * sstep(0, min(8, depth / 2), depth / 2 - abs(zs)))[:, None] * m.tint
    for sx in (-1, 1):
        G = np.array([[(sx * R, y, z) for z in zs] for y in (-.5, spring)])
        m.sheet(G, (-sx, 0, 0), np.stack([G[..., 2] / k, G[..., 1] / k], -1), np.broadcast_to(dk, G.shape))
        solid(m, sx * R, -depth / 2, sx * width / 2, depth / 2, H)
    G = np.array([[(x, y, z) for z in zs] for x, y in P])
    uv = np.stack([G[..., 2] / k, np.broadcast_to((np.arange(n + 1) * PI * R / n / k)[:, None], G.shape[:2])], -1)
    m.sheet(G, lambda c: np.array([0, spring, 0]) - c * [1, 1, 0], uv, np.broadcast_to(dk, G.shape))
    ground(m, -width / 2, -depth / 2, width / 2, depth / 2, H)
    for sg in (1, -1):
        with m.at(0, 0, sg * depth / 2, ry=0 if sg > 0 else PI):
            m.m('stone', '#6e685e')
            for i in range(n):
                a0, a1 = PI * (i + .04) / n, PI * (i + .96) / n
                m.extrude([(R * math.cos(a0), spring + rise * math.sin(a0)), ((R + .9) * math.cos(a0), spring + (rise + .9) * math.sin(a0)), ((R + .9) * math.cos(a1), spring + (rise + .9) * math.sin(a1)), (R * math.cos(a1), spring + rise * math.sin(a1))], 0, .15)
            for sx in (-1, 1): bx(m, sx * R - (.9 if sx < 0 else 0) - .1, spring - .5, 0, sx * R + (.9 if sx > 0 else 0) + .1, spring, .3); bx(m, min(sx * R, sx * (R + .9)), 0, 0, max(sx * R, sx * (R + .9)), spring - .5, .15)
            bx(m, -width / 2, H - .6, 0, width / 2, H, .4)
            m.m(*mat); m.box(-width / 2, H, -.5, width / 2, H + 1.2, 0, bev=-1)


# ------------------------------------------------------------ rock and water
def boulder(m, x, y, z, rx, ry, rz, seed=0, mat=('oldstone', '#6a6a66'), n=12, rough=.35, top=None, turn=0):
    """A lumpy rock centred at x, y, z. `top` tints the upward faces."""
    a, b = np.meshgrid(np.linspace(0, 2 * PI, n + 1), np.linspace(-PI / 2, PI / 2, n // 2 + 2))
    cx, cy, cz = np.cos(b) * np.cos(a), np.sin(b), np.cos(b) * np.sin(a)
    f = fbm(cx * 1.3 + cy * .7 + seed * 3.1, cz * 1.3 - cy * .9, 1.0, 3, seed)
    g = fbm(cx * 4 + seed, cz * 4 + cy * 3, 1.0, 2, seed + 5)
    k = 1 + (f - .5) * 2 * rough + (g - .5) * rough * .4
    X, Z = cx * rx * k, cz * rz * k; c, s_ = math.cos(turn), math.sin(turn)
    G = np.stack([x + X * c + Z * s_, y + cy * ry * k, z - X * s_ + Z * c], -1)
    m.m(*mat); C = m.tint * np.clip(.6 + .9 * g, .5, 1.3)[..., None]
    if top: C = C * (1 - sstep(.3, .8, cy))[..., None] + tintfor(mat[0], top) * sstep(.3, .8, cy)[..., None] * (.7 + .6 * g)[..., None]
    uv = np.stack([a * max(rx, rz) / 3, b * ry / 3], -1)
    m.sheet(G, lambda q: q - [x, y, z], uv, C)
