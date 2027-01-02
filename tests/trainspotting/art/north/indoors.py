"""Joinery, soft furnishings, decay and clutter for the rooms of `leith` and `mates`.
Wall pieces are laid in the current frame on a wall facing +Z; furniture stands on y=0 facing +Z."""
import os, sys, math, random
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
import dress, scene, relief
import atlas as AT
import shapes as SH
import clothsim as CS
from build import Q, B, pic, picc, mould, scaled
from props import rumple

PI = math.pi; H90 = PI / 2
for _k, _v in MORE.items():
    if not _k.startswith('n_'): continue
    if _v.get('pane') or _v.get('lamp'): scene.NOBAKE.add(_k); relief.SKIP.add(_k); CHAMFER.discard(_k)
    elif _v.get('kind') == 'paper' and _v.get('tile'): dress.PAPERED.add(_k)
    elif _v.get('kind') == 'plaster' and _v.get('tile'): dress.PLASTER.add(_k)
    elif _v.get('kind') in ('wood', 'paint', 'polish') and _v.get('tile'): CHAMFER.add(_k)
    if _k in ('n_carpet',): dress.SOFT.add(_k)
    if _k in ('n_boards',): dress.BOARDS.add(_k)


def uvmap(A, k, U, V_, part=(0, 0, 1, 1)):
    u0, v0, u1, v1 = A.rect(k, *part); return np.stack([u0 + (u1 - u0) * np.asarray(U), v0 + (v1 - v0) * np.asarray(V_)], -1)


def put(s, name, x=0, y=0, z=0, ry=0, sc=1, **k):
    k.setdefault('solid', False); s.prop(name, x, y, z, ry, sc, **k)


def lying(s, name, x, y, z, ry=0, r=.034, **k):
    """A can or bottle on its side."""
    k.setdefault('solid', False); s.prop(name, x, y + r, z, ry, 1, rz=H90, **k)


def size(name): g = prop_geo(name); return g['hi'] - g['lo']


# ------------------------------------------------------------ joinery
SKIRT = [(0, 0), (.022, 0), (.022, .17), (.016, .185), (.016, .2), (.024, .21), (.02, .225), (.01, .235), (.008, .25), (0, .255)]
COVE = [(0, 0), (.012, 0), (.012, .03), (.03, .035), (.035, .05)] + [(.2 - .165 * math.cos(a), .05 + .15 * math.sin(a)) for a in np.linspace(.2, 1.4, 6)] + [(.21, .2), (.21, .215), (.26, .22), (.26, .24)]
ARCHI = [(0, 0), (.012, 0), (.018, .012), (.016, .03), (.02, .07), (.03, .085), (.034, .1), (.03, .11), (0, .11)]
RAIL = [(0, 0), (.015, .005), (.025, .02), (.03, .03), (.03, .045), (.015, .05), (0, .05)]
DADO = [(0, 0), (.012, .005), (.02, .02), (.035, .03), (.04, .045), (.035, .06), (.015, .07), (0, .075)]


def runs(L, ops, y0, y1, pad=0.):
    """Stretches of a wall clear of openings between heights y0 and y1."""
    c = 0; out = []
    for o in sorted(ops, key=lambda o: o['x']):
        a, b = o.get('y', 0), o.get('y', 0) + o['h']
        if b <= y0 or a >= y1: continue
        x0, x1 = o['x'] - o['w'] / 2 - pad, o['x'] + o['w'] / 2 + pad
        if x0 > c + .01: out.append((c, x0))
        c = max(c, x1)
    if c < L - .01: out.append((c, L))
    return out


def run(m, x0, x1, prof, y=0, z=0, step=1.2):
    """A moulding cut into lengths so that baked light can vary along it."""
    n = max(1, round((x1 - x0) / step))
    for i in range(n): mould(m, x0 + (x1 - x0) * i / n, x0 + (x1 - x0) * (i + 1) / n, prof, y, z, caps=False)


def trim(s, R, ops, skirt='#8a7a60', cove='#a89880', rail=None, dado=None, mat='paint', k=1., sides='nsew'):
    """Skirting, cornice, picture rail and dado round a room."""
    for sd in sides:
        L, O = R.len(sd), ops.get(sd, [])
        with R.side(sd):
            if skirt:
                m_ = s.m(mat, skirt)
                for a, b in runs(L, O, 0, .25): run(s, a, b, scaled(SKIRT, 1, k))
            if cove: s.m('plaster', cove); run(s, 0, L, scaled(COVE, k), R.H - .24 * k)
            if rail:
                s.m(mat, rail[0])
                for a, b in runs(L, O, rail[1], rail[1] + .05, .1): run(s, a, b, RAIL, rail[1])
            if dado:
                s.m(mat, dado[0])
                for a, b in runs(L, O, dado[1], dado[1] + .08, .1): run(s, a, b, DADO, dado[1])


def architrave(m, x0, x1, y0, y1, z=0, k=1., sill=False):
    """A moulded surround mitred round an opening."""
    P = [(o * k, d * k) for d, o in ARCHI]
    def ring(o, d): return [(x0 - o, y0 - (o if sill else 0), z + d), (x0 - o, y1 + o, z + d), (x1 + o, y1 + o, z + d), (x1 + o, y0 - (o if sill else 0), z + d)]
    R = [ring(o, d) for o, d in P]
    for A, Bq in zip(R, R[1:]):
        for i in ((0, 1, 2, 3) if sill else (0, 1, 2)):
            j = (i + 1) % 4; m.face([A[i], Bq[i], Bq[j], A[j]], (0, 0, 1))


def fielded(m, x0, y0, x1, y1, z=0, d=.012, b=.04):
    """A raised and fielded panel with a bolection moulding."""
    def ring(i, o): return [(x0 + i, y0 + i, z + o), (x1 - i, y0 + i, z + o), (x1 - i, y1 - i, z + o), (x0 + i, y1 - i, z + o)]
    R = [ring(-.012, 0), ring(0, d * .8), ring(.012, d * .6), ring(.02, -d * .5 + d * .5), ring(.03, 0), ring(.03 + b, d)]
    for A, Bq in zip(R, R[1:]):
        for i in range(4): j = (i + 1) % 4; m.face([A[i], A[j], Bq[j], Bq[i]], (0, 0, 1))
    m.face(R[-1], (0, 0, 1))


def leaf(m, w, h, c='#5a6a5a', mat='paint', rows=((.07, .4), (.48, .93)), cols=2, knob='#a88a48', both=False, t=.045):
    """A panelled door leaf hinged at x=0, its face at z=0."""
    m.m(mat, c); m.box(0, 0, -t, w, h, 0, sub=.5)
    st = .11; pw = (w - st * (cols + 1)) / cols
    for i in range(cols):
        for a, b in rows:
            x0 = st + i * (pw + st); fielded(m, x0, h * a, x0 + pw, h * b, 0)
            if both:
                with m.at(w, 0, -t, ry=PI): fielded(m, x0, h * a, x0 + pw, h * b, 0)
    if knob:
        m.m('gold', knob)
        with m.at(w - .065, 1.0, 0, rx=H90): m.lathe([(.03, 0), (.03, .006), (.012, .012), (.01, .035), (.026, .045), (.028, .058), (.018, .068), (0, .07)], 12)
        m.box(w - .075, .86, 0, w - .055, .91, .004, skip='b', bev=-1)
        m.m('matte', '#111111'); Q(m, w - .069, .872, w - .061, .895, .005)


def doorway(m, x, w, h, c='#5a6a5a', frame='#b8a888', depth=.1, mat='paint', k=1.1, open_=0, **kw):
    m.m('paint', frame); architrave(m, x - w / 2, x + w / 2, 0, h, 0, k)
    for sg in (-1, 1): m.box(x + sg * w / 2, 0, 0, x + sg * (w / 2 + .12 * k), .27, .04, skip='bd')
    # lining
    m.quad((x - w / 2 + .002, 0, 0), (x - w / 2 + .002, 0, -depth - .05), (x - w / 2 + .002, h, -depth - .05), (x - w / 2 + .002, h, 0))
    m.quad((x + w / 2 - .002, 0, -depth - .05), (x + w / 2 - .002, 0, 0), (x + w / 2 - .002, h, 0), (x + w / 2 - .002, h, -depth - .05))
    m.quad((x - w / 2, h - .002, -depth - .05), (x + w / 2, h - .002, -depth - .05), (x + w / 2, h - .002, 0), (x - w / 2, h - .002, 0))
    if c:
        with m.at(x - w / 2, .004, -depth, ry=-open_): leaf(m, w, h - .004, c, mat, both=bool(open_), **kw)


def sashwin(m, x, y, w, h, depth=.3, frame='#b8ac90', cols=2, rows=4, glass=('n_glaze', 'day'), gain=1., lift=0., shutters=True, case=True, part=(0, 0, 1, 1)):
    """A tenement sash window in a deep reveal with panelled ingoes and shutters folded back."""
    x0, x1, z = x - w / 2, x + w / 2, -depth
    m.m('paint', frame)
    if case: architrave(m, x0, x1, y, y + h, 0, 1.1)
    if shutters:
        m.quad((x0 + .003, y, 0), (x0 + .003, y, z), (x0 + .003, y + h, z), (x0 + .003, y + h, 0), sub=.6)
        m.quad((x1 - .003, y, z), (x1 - .003, y, 0), (x1 - .003, y + h, 0), (x1 - .003, y + h, z), sub=.6)
        m.quad((x0, y + h - .003, z), (x1, y + h - .003, z), (x1, y + h - .003, 0), (x0, y + h - .003, 0))
        for sg in (-1, 1):
            with m.at(x + sg * (w / 2 - .004), y, z / 2, ry=-sg * H90):
                for a, b in ((.06, .36), (.42, .68), (.74, .95)): fielded(m, -depth / 2 + .06, h * a, depth / 2 - .06, h * b, 0, .008, .025)
    # window board and apron
    m.box(x0 - .14, y - .03, z, x1 + .14, y + .004, .07, skip='b'); m.box(x0 - .1, y - .12, 0, x1 + .1, y - .03, .02, skip='b')
    f = .055; mid = y + h / 2
    # box frame
    for a in ((x0, y, x0 + .03, y + h), (x1 - .03, y, x1, y + h), (x0, y + h - .03, x1, y + h)): m.box(a[0], a[1], z - .1, a[2], a[3], z + .04)
    def sash(ya, yb, zz, bot):
        a, b = x0 + .03, x1 - .03; m.m('paint', frame)
        m.box(a, ya, zz - .045, b, ya + bot, zz); m.box(a, yb - .045, zz - .045, b, yb, zz)
        m.box(a, ya, zz - .045, a + f, yb, zz); m.box(b - f, ya, zz - .045, b, yb, zz)
        nr = max(1, rows // 2)
        for i in range(1, cols): xx = a + (b - a) * i / cols; m.box(xx - .011, ya, zz - .035, xx + .011, yb, zz - .008, bev=-1)
        for j in range(1, nr): yy = ya + (yb - ya) * j / nr; m.box(a, yy - .011, zz - .035, b, yy + .011, zz - .008, bev=-1)
        if glass:
            mat, key = glass; v0, v1 = (ya - lift * (zz == z) - y) / h, (yb - lift * (zz == z) - y) / h
            if key: pic(m, AT.GLAZE, key, a, ya, b, yb, zz - .025, (part[0], part[1] + (part[3] - part[1]) * v0, part[2], part[1] + (part[3] - part[1]) * v1), tint=gain, mat=mat)
            else:
                with m.use(mat, gain): m.quad((a, ya, zz - .025), (b, ya, zz - .025), (b, yb, zz - .025), (a, yb, zz - .025), [(0, v0), (1, v0), (1, v1), (0, v1)], sub=0)
    sash(mid - .02, y + h - .03, z - .05, .04); sash(y + lift, mid + .02 + lift, z, .08)
    m.m('gold', '#9a8040'); m.cbox(x, mid + .02 + lift, z - .025, .07, .015, .03, bev=-1)
    for sg in (-1, 1): m.cbox(x + sg * w * .28, y + lift + .035, z + .008, .06, .02, .016, bev=-1)


def outside(m, x, y, far, w, h, A, k, gain=1., sky='day'):
    """What is seen through the windows of this wall: a picture stood `far` beyond it, closed round with sky."""
    pic(m, A, k, x - w / 2, y - h / 2, x + w / 2, y + h / 2, -far, tint=gain)
    u0, v0, u1, v1 = A.rect(sky, .4, .4, .6, .6); b0, c0, b1, c1 = A.rect(k, .45, .0, .55, .03)
    top, bot = [(u0, v0), (u1, v0), (u1, v1), (u0, v1)], [(b0, c0), (b1, c0), (b1, c1), (b0, c1)]
    x0, x1, y0, y1, z0, z1 = x - w / 2, x + w / 2, y - h / 2, y + h / 2, -far, -.4
    with m.use(A.name, gain):
        m.face([(x0, y1, z0), (x1, y1, z0), (x1, y1, z1), (x0, y1, z1)], (0, -1, 0), top)
        m.face([(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1)], (0, 1, 0), bot)
        for xx, sg in ((x0, 1), (x1, -1)):
            a0, d0, a1, d1 = A.rect(k, 0, 0, 1, 1) if sg > 0 else A.rect(k, 1, 0, 0, 1)
            m.face([(xx, y0, z1), (xx, y0, z0), (xx, y1, z0), (xx, y1, z1)], (sg, 0, 0), [(a0, d0), (a1, d0), (a1, d1), (a0, d1)])


def rose(m, x, H, z, r=.4, c='#a89880'):
    """A plaster ceiling rose."""
    m.m('plaster', c)
    m.lathe([(r, 0), (r * .97, -.015), (r * .9, -.02), (r * .86, -.04), (r * .8, -.035), (r * .7, -.03), (r * .5, -.05), (r * .3, -.06), (r * .22, -.09), (r * .1, -.1), (0, -.1)], 28, x, H, z)
    for i in range(16):
        with m.at(x, H - .035, z, ry=i * PI / 8):
            with m.at(0, 0, r * .6, rx=.1): m.ball(0, 0, 0, r * .16, 6, sy=.3, sx=.55)


def breast(s, w, d, H, mat, skirt=None, cove=None):
    """A chimney breast standing out from the wall."""
    s.m(*mat); s.box(-w / 2, 0, 0, w / 2, H, d, skip='bdt', sub=.35)
    for (px, pz, a, L) in ((-w / 2, d, 0, w), (-w / 2, 0, -H90, d), (w / 2, d, H90, d)):
        with s.at(px, 0, pz, ry=a):
            if skirt: s.m('paint', skirt); run(s, 0, L, SKIRT)
            if cove: s.m('plaster', cove); run(s, 0, L, COVE, H - .24)
    if hasattr(s, 'solid'): s.solid(-w / 2, 0, w / 2, d, 3)


def surround(m, w=1.5, h=1.2, mat=('paint', '#4a3a2e'), hearth=('stone', '#5a5650'), inner='#151515'):
    """A Victorian chimneypiece with a cast-iron register grate."""
    d = .16; lw = .2; ow = w / 2 - lw; oh = h - .3
    m.m(*mat)
    for sg in (-1, 1):
        m.box(sg * ow, 0, 0, sg * w / 2, oh, d, skip='bd'); m.box(sg * (ow - .01), 0, 0, sg * (w / 2 + .015), .2, d + .02, skip='bd')
        with m.at(sg * (ow + lw / 2), 0, d):
            for i in (-1, 0, 1): m.box(i * .045 - .012, .28, 0, i * .045 + .012, oh - .12, .012, skip='b', bev=-1)
            m.box(-.07, oh - .1, 0, .07, oh + .12, .05, skip='b'); m.extrude_x([(0, oh - .1), (.05, oh - .1), (0, oh - .22)], -.05, .05)
    m.box(-w / 2, oh, 0, w / 2, h - .06, d, skip='b')
    fielded(m, -ow + .08, oh + .06, ow - .08, h - .12, d, .01, .03)
    run(m, -w / 2 - .04, w / 2 + .04, [(0, 0), (.03, .01), (.05, .04), (.08, .05), (.08, .06)], h - .12, d)
    m.box(-w / 2 - .1, h - .06, 0, w / 2 + .1, h, d + .12, skip='b', bev=.008)
    m.m(*hearth); m.box(-w / 2 - .08, 0, 0, w / 2 + .08, .035, d + .36, skip='bd')
    # register
    m.m('metal', inner); m.box(-ow, .03, 0, ow, oh, .03, skip='b')
    r = ow * .62
    pts = [(-r + 2 * r * i / 12, .55 + math.sqrt(max(0, 1 - (i / 6 - 1) ** 2)) * .22) for i in range(13)]
    m.tube([(-r, .05, .04)] + [(a, b, .04) for a, b in pts] + [(r, .05, .04)], .02, 6)
    m.m('matte', '#0c0b0a'); m.face([(-r, .04, .032)] + [(a, b, .032) for a, b in pts] + [(r, .04, .032)], (0, 0, 1))
    m.m('metal', inner)
    for i in range(4): m.rod((-r * .8, .14 + i * .06, .1), (r * .8, .14 + i * .06, .1), .01, 5)
    for sg in (-1, 1): m.rod((sg * r * .8, .04, .1), (sg * r * .8, .36, .1), .014, 5)
    if hasattr(m, 'solid'): m.solid(-w / 2, 0, w / 2, d + .1, 1.2)


def overmantel(m, w=1.4, h=.8, c='#6a5230'):
    """A wide three-part mirror in a worn gilt frame, its glass foxed."""
    n = 72; a = np.linspace(0, 2 * PI, n, endpoint=False); q = lambda t: np.sign(t) * np.abs(t) ** .4
    f = 1 + .025 * np.sin(a * 16) + .04 * np.cos(a * 4)
    O = np.stack([q(np.cos(a)) * w / 2 * f, h / 2 + q(np.sin(a)) * h / 2 * f], 1)
    ring = lambda d, z: (lambda P: np.c_[P, np.full(n, z)])(SH.inset(O, d) if d else O)
    m.m('gold', c); SH.skin(m, [ring(0, 0), ring(0, .03), ring(.02, .05), ring(.045, .045), ring(.06, .025), ring(.08, .03), ring(.09, .015)], out=(0, 0, 1))
    u, v = np.meshgrid(np.linspace(-1, 1, 15), np.linspace(-1, 1, 9))
    fox = fbm(u * 3, v * 2, 1.5, 3, 4); edge = np.maximum(np.abs(u), np.abs(v))
    m.m('metal', '#b4b4ac'); e2 = 1 - .12 * (np.abs(u) * np.abs(v)) ** 2
    m.sheet(np.stack([u * e2 * (w / 2 - .06), h / 2 + v * e2 * (h / 2 - .06), np.full_like(u, .016)], -1), (0, 0, 1), c=m.tint * np.clip(1 - .6 * sstep(.5, .7, fox) - .4 * sstep(.7, 1, edge), .3, 1)[..., None])
    m.m('gold', c)
    for sg in (-1, 1): m.box(sg * w * .2 - .012, .07, .015, sg * w * .2 + .012, h - .07, .03, skip='b', bev=-1)


def barfire(m, lit=True, c='#7a7468'):
    """A two-bar electric fire."""
    m.m('metal', '#2a2a2a')
    for sg in (-1, 1): m.tube([(sg * .2, .01, -.12), (sg * .2, .03, 0), (sg * .2, .01, .12)], .012, 5)
    with m.at(0, .04, 0, rx=-.12):
        m.m('gloss', c); SH.rc(m, 0, 0, -.03, .52, .46, .1, .03, 2)
        u, v = np.meshgrid(np.linspace(-1, 1, 3), np.linspace(-1, 1, 13))
        m.m('metal', '#6a5a50'); m.sheet(np.stack([u * .21, .23 + v * .17, .021 + .03 * (np.cos(v * PI * 2) * .5 + .5) * .8 + .002], -1), (0, 0, 1))
        m.m('glow' if lit else 'matte', '#c83008' if lit else '#4a4038')
        for yy in (.145, .315): m.rod((-.2, yy, .06), (.2, yy, .06), .008, 8)
        m.m('metal', '#1c1c1c')
        for i in range(11): m.rod((-.21 + i * .042, .05, .085), (-.21 + i * .042, .41, .085), .003, 3, caps=False)
        for yy in (.06, .23, .4): m.rod((-.22, yy, .085), (.22, yy, .085), .005, 4, caps=False)
        m.m('plastic', '#1a1a1a'); m.cbox(.15, .46, -.03, .05, .02, .03, bev=-1)


def columnrad(m, w=.9, h=.65, c='#b0a48c'):
    """A cast-iron column radiator."""
    n = int(w / .065); m.m('paint', c)
    for i in range(n):
        x = -w / 2 + (i + .5) * w / n
        for zz in (-.04, .04): m.rod((x, .14, zz), (x, h, zz), .022, 6, caps=False)
        m.rod((x, h, -.06), (x, h, .06), .026, 6); m.rod((x, .14, -.06), (x, .14, .06), .026, 6)
    for sg in (-1, 1):
        m.m('paint', c); m.cyl(sg * (w / 2 - .04), 0, 0, .02, .14, 6, caps=False)
        m.m('gold', '#8a7040'); m.tube([(sg * w / 2, .14, 0), (sg * (w / 2 + .06), .14, 0), (sg * (w / 2 + .06), 0, 0)], .012, 5); m.cyl(sg * (w / 2 + .06), .14, 0, .018, .07, 6)


def socket2(m, x, y=.35, c='#cfc6ae', plug=False):
    m.m('plastic', c); m.rbox(x - .073, y, 0, x + .073, y + .086, .012, .004)
    for k in (-.036, .036):
        m.m('plastic', c); m.tint = m.tint * .85; m.box(x + k - .008, y + .058, .012, x + k + .008, y + .074, .017, skip='b', bev=-1)
        m.m('matte', '#151515'); Q(m, x + k - .003, y + .036, x + k + .003, y + .046, .0125)
        for q in (-.011, .011): Q(m, x + k + q - .005, y + .016, x + k + q + .005, y + .021, .0125)
    if plug: m.m('plastic', '#d8d4c8'); m.rbox(x - .06, y + .005, .012, x - .012, y + .055, .04, .006)


def switch2(m, x, y=1.25, c='#cfc6ae'):
    m.m('plastic', c); m.rbox(x - .043, y, 0, x + .043, y + .086, .01, .004); m.box(x - .007, y + .03, .01, x + .007, y + .056, .018, skip='b', bev=-1)


def cable(m, pts, r=.006, c='#1c1a18', sag=0., n=6):
    """A cable through points, sagging between each pair."""
    P = [V(p) for p in pts]; out = []
    for a, b in zip(P, P[1:]):
        L = np.linalg.norm(b - a)
        for t in np.linspace(0, 1, n, endpoint=False): out.append(a + (b - a) * t - V(0, sag * L * 4 * t * (1 - t), 0))
    out.append(P[-1]); m.m('rubber', c); m.tube(out, r, 4)


def flex(m, pts, r=.005, c='#cfcabd', y=0.):
    m.m('rubber', c); m.tube(spline([(x, y + r, z) for x, z in pts], 6), r, 4)


# ------------------------------------------------------------ decay
def ragged(cx, cy, rx, ry, seed=0, n=28, k=.3):
    r = np.random.default_rng(seed); a = np.linspace(0, 2 * PI, n, endpoint=False)
    f = 1 + sum(k / (i + 1) * np.sin(a * (i + 2) + r.uniform(0, 6)) for i in range(4)) + r.uniform(-.06, .06, n)
    return np.stack([cx + np.cos(a) * rx * f, cy + np.sin(a) * ry * f], 1)


def patch(m, P, z=.003, A=None, k=None, c=None):
    """A ragged patch on the wall, optionally carrying an atlas picture."""
    C = P.mean(0); lo, hi = P.min(0), P.max(0); Q_ = np.vstack([C, P]); n = len(P)
    t = [(0, 1 + i, 1 + (i + 1) % n) for i in range(n)]; v = np.c_[Q_, np.full(n + 1, z)]
    uv = None
    if A is not None: q = (Q_ - lo) / (hi - lo); uv = uvmap(A, k, q[:, 0], q[:, 1]); m.m(A.name, c)
    m.add(v, t, np.tile([0, 0, 1.], (n + 1, 1)), uv)


def flap(m, x, y, w, L, curl=.5, seed=0, z=.004, mat=None, back=('matte', '#8a8070'), n=(7, 8)):
    """A tongue of paper or paint hanging from (x, y) and curling off the surface."""
    r = random.Random(seed); ph = r.uniform(0, 6); u, v = np.meshgrid(np.linspace(-.5, .5, n[0]), np.linspace(0, 1, n[1]))
    edge = 1 - .35 * np.abs(u * 2) ** 3 + .12 * np.sin(u * 13 + ph) + .08 * np.sin(u * 29 + ph * 2)
    ang = curl * 2.2 * v ** 1.3; s_ = v * L * edge
    # integrate the curl
    ds = np.diff(s_, axis=0, prepend=0); dy = np.cumsum(ds * np.cos(ang), 0); dz = np.cumsum(ds * np.sin(ang), 0)
    G = np.stack([x + u * w * (1 - .15 * v) + .02 * w * np.sin(v * 9 + ph), y - dy, z + dz + .01 * np.sin(u * 7 + ph) * v], -1)
    if mat: m.m(*mat)
    k = TILE.get(m.mat, 1) or 1; W0 = m.w(G.reshape(-1, 3)).reshape(G.shape)
    m.sheet(G, (0, 0, 1), np.stack([(G[..., 0]) / k, (y - s_) / k], -1))
    with m.use(*back): m.sheet(G - [0, 0, .002], (0, 0, -1))


def flakes(m, x0, z0, x1, z1, H, n=20, seed=0, mat=('plaster', '#a89a80'), under=('matte', '#6a5c4a'), big=1.):
    """Sheets of distemper letting go of a ceiling."""
    r = random.Random(seed)
    for i in range(n):
        x, z = r.uniform(x0, x1), r.uniform(z0, z1); w = r.uniform(.15, .6) * big; L = w * r.uniform(.5, 1.1)
        with m.at(x, H, z, ry=r.uniform(0, 6.28), rx=H90):  # local +Z now points down
            m.m(*under); patch(m, ragged(0, -L * .45, w * .55, L * .5, seed * 31 + i, 14, .25), .003)
            m.m(*mat); m.tint = m.tint * r.uniform(.85, 1.1)
            flap(m, 0, 0, w, L, r.uniform(.12, .45), seed * 17 + i, .004, None, (mat[0], mat[1]), (8, 7))


def chips(m, x, z, r=.5, n=20, seed=0, c='#a89a80', y=0.):
    """Fallen plaster."""
    R = random.Random(seed); m.m('matte', c); base = m.tint.copy()
    for i in range(n):
        a, d, s_ = R.uniform(0, 6.28), r * R.random() ** .7, R.uniform(.008, .04)
        m.tint = base * R.uniform(.7, 1.1)
        with m.at(x + math.cos(a) * d, y, z + math.sin(a) * d, ry=R.uniform(0, 6)):
            m.add([(-s_, 0, -s_), (s_, 0, -s_ * .6), (s_ * .3, 0, s_), (0, s_ * .5, 0)], [(0, 3, 1), (1, 3, 2), (2, 3, 0)])
    m.tint = base


# ------------------------------------------------------------ soft things
def drape(m, G, mat='cloth', c=None, thick=.012, uv=None, both=True, shade=.25, A=None):
    """Lays a settled grid of cloth, with a little body and darker hollows."""
    G = CS.smooth(G, .25)
    m.m(mat, c)
    k = TILE.get(mat, 1) or 1
    if uv is None:
        du = np.concatenate([np.zeros((G.shape[0], 1)), np.cumsum(np.linalg.norm(np.diff(G, axis=1), axis=2), 1)], 1)
        dv = np.concatenate([np.zeros((1, G.shape[1])), np.cumsum(np.linalg.norm(np.diff(G, axis=0), axis=2), 0)], 0)
        uv = np.stack([du, dv], -1) / k if A is None else uvmap(A[0], A[1], du / du.max(), dv / dv.max())
    S = CS.smooth(G, .5, 8); r, cc, _ = G.shape; v = G.reshape(-1, 3); t = gridtri(r, cc); n = vnormals(v, t).reshape(G.shape)
    if n[..., 1].mean() < 0: n = -n
    hollow = ((G - S) * n).sum(-1)
    col_ = m.tint * np.clip(1 + hollow * shade * 40, .65, 1.15)[..., None]
    top = G + n * thick * .5
    m.sheet(top, lambda q: n.reshape(-1, 3)[t].mean(1), uv, col_)
    if both: m.sheet(G - n * thick * .5, lambda q: -n.reshape(-1, 3)[t].mean(1), uv, col_ * .8)


def pillow(m, x, y, z, w=.6, h=.16, d=.42, c='#c8c0a8', mat='cloth', rx=0, ry=0, rz=0, seed=0, dent=.3, n=(15, 11)):
    """A pillow with a pinched seam, creased corners and the dent of a head."""
    m.m(mat, c); u, v = np.meshgrid(np.linspace(-1, 1, n[0]), np.linspace(-1, 1, n[1]))
    puff = (np.clip(1 - np.abs(u) ** 2.4, 0, 1) * np.clip(1 - np.abs(v) ** 2.4, 0, 1)) ** .5
    X = u * w / 2 * (1 - .08 * (1 - v ** 2)); Z = v * d / 2 * (1 - .1 * (1 - u ** 2))
    corner = np.sin((np.abs(u) - np.abs(v)) * 14 + seed) * np.clip(np.abs(u) + np.abs(v) - 1, 0, 1)
    f = rumple(X * 2.2, Z * 2.2, seed) * .5 + corner * .8
    dn = dent * np.exp(-(u ** 2 * 3 + v ** 2 * 3))
    with m.at(x, y, z, ry=ry, rx=rx, rz=rz):
        for sg in (1, -1):
            Y = sg * (h / 2 * puff * (1 - (dn if sg > 0 else dn * .3)) + .012 * f * puff)
            m.sheet(np.stack([X, Y, Z], -1), (0, sg, 0), c=m.tint * np.clip(.78 + .22 * puff + .12 * f - .3 * dn * (sg > 0), .5, 1.2)[..., None])


def cushion(m, x, y, z, w=.6, h=.18, d=.6, c='#6a5a4a', mat='cloth', rx=0, ry=0, rz=0, seed=0, press=0., wear=.25):
    """A sewn cushion inflated and dropped in simulation, resting with its underside at y."""
    long_ = w / d > 1.3
    A, B = CS.inflate(.7 if long_ else .6, .45 if long_ else .6, 10., seed % 4, .03, 50, -.25)
    pick = lambda n: np.unique(np.linspace(0, n - 1, min(n, 15)).round().astype(int))
    I_, J_ = np.ix_(pick(A.shape[0]), pick(A.shape[1])); A, B = A[I_, J_], B[I_, J_]
    if seed % 2: A, B = A[:, ::-1], B[:, ::-1]
    ext = np.ptp(A.reshape(-1, 3), 0); th = A[..., 1].max() - B[..., 1].min()
    k = np.array([w / ext[0], h / th, d / ext[2]]); A *= k; B *= k
    for G in (A, B):  # blunt the corners
        q = np.abs(G[..., 0] / (w / 2)) * np.abs(G[..., 2] / (d / 2)); G[..., [0, 2]] *= (1 - .1 * q ** 3)[..., None]
    if press:
        q = np.exp(-((A[..., 0] / (w * .3)) ** 2 + (A[..., 2] / (d * .3)) ** 2)); A[..., 1] -= (A[..., 1] - B[..., 1]) * press * q
    m.m(mat, c); kk = TILE.get(mat, 1) or 1
    r, cc, _ = A.shape; u, v = np.meshgrid(np.linspace(0, w, cc), np.linspace(0, d, r)); uv = np.stack([u / kk + seed * .37, v / kk + seed * .61], -1)
    rub = fbm(u * 3 + seed, v * 3, 1.3, 3, seed)
    with m.at(x, y + h / 2, z, ry=ry, rx=rx, rz=rz):
        for G, sg in ((A, 1), (B, -1)):
            G = CS.smooth(G, .2); hol = (G[..., 1] - CS.smooth(G, .5, 3)[..., 1]) * sg
            f = np.clip(.95 + hol * 18 + wear * (rub - .5) * 2, .6, 1.25) * (1 if sg > 0 else .85)
            m.sheet(G, (0, sg, 0), uv, m.tint * f[..., None])


def squab(m, x, y, z, w=.6, h=.16, d=.6, c='#6a5a4a', mat='cloth', rx=0, ry=0, rz=0, seed=0, sag=.25, r=.35, n=12, wear=.3):
    """A boxed cushion: rounded, creased, sat in and rubbed pale in places."""
    m.m(mat, c)
    a, b = np.meshgrid(np.linspace(0, 2 * PI, n * 3 + 1), np.linspace(-H90, H90, n + 1))
    q = lambda t, e: np.sign(t) * np.abs(t) ** e
    P = np.stack([q(np.cos(b), r + .2) * q(np.cos(a), r), q(np.sin(b), r + .2), q(np.cos(b), r + .2) * q(np.sin(a), r)], -1)
    f = rumple(P[..., 0] * w * .9 + P[..., 1] * .1, P[..., 2] * d * .9 - P[..., 1] * .12, seed, .8)
    top = np.clip(P[..., 1], 0, 1); dn = np.exp(-((P[..., 0] - .1) ** 2 + P[..., 2] ** 2) * 2.2)
    G = P * (1 + .05 * f)[..., None]; G[..., 1] -= sag * 1.6 * top * dn
    G[..., 1] = np.maximum(G[..., 1], -.85)
    rub = fbm(P[..., 0] * 2 + seed, P[..., 2] * 2 + P[..., 1], 1.2, 3, seed)
    k = np.clip(.85 + .2 * f + wear * (rub - .5) * 2 - .25 * dn * top - .25 * (P[..., 1] < -.5), .45, 1.3)
    with m.at(x, y + h / 2 * .9, z, ry=ry, rx=rx, rz=rz):
        m.sheet(G * [w / 2, h / 2, d / 2], lambda cc: cc, c=m.tint * k[..., None])


def tick(m, w=1.0, L=1.95, h=.14, seed=0, k='mattress', tint=1., part=(0, 0, 1, 1)):
    """A bare sprung mattress, sagging in the middle. Head at -Z."""
    A = AT.DEN; u, v = np.meshgrid(np.linspace(0, 1, 17), np.linspace(0, 1, 29))
    X, Z = (u - .5) * w, (v - .5) * L; e = np.minimum(np.minimum(u, 1 - u) * w, np.minimum(v, 1 - v) * L)
    roll = np.sqrt(np.clip(e / .06, 0, 1)); sag = .025 * np.exp(-((u - .5) ** 2 * 8 + (v - .5) ** 2 * 6))
    Y = h - .03 * (1 - roll) - sag + .006 * np.sin(u * 13 + seed) * np.sin(v * 17 + seed)
    m.m(A.name, tint); m.sheet(np.stack([X, Y, Z], -1), (0, 1, 0), uvmap(A, k, u, 1 - v, part))
    O = SH.rrect(w, L, .05, 3); per = np.r_[0, np.cumsum(np.linalg.norm(np.diff(np.vstack([O, O[:1]]), axis=0), axis=1))]
    for i in range(0, len(O)):
        a, b = O[i], O[(i + 1) % len(O)]; seg = max(1, int(np.linalg.norm(b - a) / .5))
        for j in range(seg):
            p, q = a + (b - a) * j / seg, a + (b - a) * (j + 1) / seg; l = np.linalg.norm(q - p)
            u0, v0, u1, v1 = A.rect('tick', 0, 0, min(1, l / .6), 1)
            out = nrm(V((p[0] + q[0]) / 2 / w, 0, (p[1] + q[1]) / 2 / L))
            m.face([(p[0], .005, p[1]), (q[0], .005, q[1]), (q[0], h - .028, q[1]), (p[0], h - .028, p[1])], out, [(u0, v0), (u1, v0), (u1, v1), (u0, v1)])
    m.m('cloth', '#6a6458')
    for yy in (h - .028, .012): m.tube(np.vstack([np.c_[O[:, 0], np.full(len(O), yy), O[:, 1]], [[O[0, 0], yy, O[0, 1]]]]), .007, 3)


def blanket(m, w, d, over=(), at=(0, 0), turn=0., mat='n_check', c=None, seed=0, squeeze=.7, blobs=(), y=None, step=.06, thick=.016, wave=.12):
    """A blanket dropped over boxes [(x0,y0,z0,x1,y1,z1)]."""
    top = max([b[4] for b in over] + [b[1] + b[4] for b in blobs] + [0])
    G = CS.settle(CS.thrown(w, d, (y if y is not None else top + .25), at[0], at[1], turn, squeeze, wave, seed, step), list(over), list(blobs), 60, 4., .5, .015)
    drape(m, G, mat, c, thick)


def washing(m, cols=(('cloth', '#3a4a6a'), ('n_check', None), ('cloth', '#8a8070')), r=.35, h=.18, seed=0, step=.06):
    """Clothes in a heap."""
    R = random.Random(seed)
    S = [CS.thrown(r * 2.6, r * 2.2, h + .15 + i * .14, R.uniform(-.08, .08), R.uniform(-.08, .08), R.uniform(0, 3), .55, .1, seed * 7 + i, step) for i in range(len(cols))]
    out = CS.settle(S, (), [(0, 0, 0, r * .7, h, r * .6)], 50, .6, .3, .012)
    m.m(*cols[0]); SH.soft(m, 0, 0, 0, r * 1.3, h * 1.9, r * 1.1, .9, (12, 6), .05, seed)
    for G, (mat, c) in zip(out, cols): drape(m, G, mat, c, .01)


def curtain(m, x0, x1, top, bot, z=.1, mat='cloth', c='#6a5a4a', gather=.6, seed=0, sag=0., pins=None, step=.06):
    """Cloth hung from a rail (or from `pins` nails, sagging between them) and left to fall."""
    w, h = x1 - x0, top - bot; G = CS.grid(w / gather, h, step); r, cc, _ = G.shape
    u = (G[..., 0] / (w / gather)) + .5; v = G[..., 2] / h + .5; R = np.random.default_rng(seed)
    nf = max(3, w / .16); ph = R.uniform(0, 6)
    X = x0 + u * w; Y = top - v * h; Z = z + (.035 + .02 * v) * np.sin(u * nf * 2 * PI + ph + np.sin(u * 5 + ph)) * (.6 + .4 * gather / .6)
    P = np.zeros((r, cc), bool)
    if pins:
        for i in np.linspace(0, cc - 1, pins).astype(int): P[0, max(0, i - 0):i + 1] = True
        Y = Y - sag * np.abs(np.sin(u * PI * (pins - 1))) * (1 - v * .6)
    else: P[0, :] = True
    S = np.stack([X, Y, Z], -1)
    out = CS.settle(S, [(x0 - 1, -1, z - .6, x1 + 1, top + 1, z - .07)], (), 40, .5, .3, .01, pin=P, floor=bot < .3, flat=lambda q: q)
    drape(m, out, mat, c, .008)


def beanbag(m, r=.45, h=.6, c='#5a4a6a', mat='vinyl', seed=0):
    m.m(mat, c)
    def fn(P):
        P = P.copy(); P[..., 1] -= .75 * np.exp(-((P[..., 0]) ** 2 * 3 + (P[..., 2] - .35) ** 2 * 4)) * np.clip(P[..., 1] + .3, 0, 1)
        f = rumple(P[..., 0] * .5, P[..., 2] * .5 + P[..., 1] * .3, seed); return P * (1 + .04 * f)[..., None]
    SH.soft(m, 0, h * .42, 0, r * 2, h * 1.1, r * 2, .85, (32, 16), .04, seed, .12, flat=-.75, fn=fn)


def wingback(m, c='#2f8a8c', mat='velvet', seed=0):
    """A high-backed wing armchair on cabriole legs. Seat at .45."""
    m.m('wood', '#3a2418')
    for sx in (-1, 1):
        for sz in (-1, 1): m.tube([(sx * .3, .22, sz * .3), (sx * .33, .15, sz * .33), (sx * .31, .05, sz * .32), (sx * .33, 0, sz * .34)], [.035, .035, .02, .025], 8)
    m.m(mat, c); base = m.tint.copy()
    SH.soft(m, 0, .29, 0, .78, .18, .78, .25, (24, 8), .01, seed)
    squab(m, 0, .35, .06, .56, .13, .62, c, mat, seed=seed, sag=.3)
    m.m(mat, c)
    with m.at(0, .72, -.3, rx=-.14): SH.soft(m, 0, 0, 0, .74, .86, .16, (.3, .3), (24, 14), .015, seed + 1)
    for sx in (-1, 1):
        SH.soft(m, sx * .34, .46, .02, .14, .3, .74, .4, (16, 8), .01, seed + 2)
        m.tube([(sx * .36, .6, -.3), (sx * .37, .61, .1), (sx * .38, .6, .38)], [.06, .07, .075], 10, True)
        with m.at(sx * .36, .86, -.2, ry=sx * .35): SH.soft(m, 0, 0, 0, .09, .5, .36, .5, (14, 10), .01, seed + 3)
    if hasattr(m, 'solid'): m.solid(-.4, -.4, .4, .4, 1.1)


# ------------------------------------------------------------ small things
def fizzy(m, x=0, y=0, z=0, c='#c8640c', fill=.7, cap='#b02020', h=.32, r=.052, lie=None, crush=0.):
    """A two-litre bottle."""
    with m.at(x, y + (r if lie is not None else 0), z, ry=lie or 0, rz=H90 if lie is not None else 0, sc=(1 - crush * .3, 1, 1 + crush * .1)):
        prof = [(0, .012), (r * .6, 0), (r * .95, .015), (r, .05), (r * .93, h * .4), (r, h * .62), (r * .85, h * .76), (r * .3, h * .9), (r * .26, h * .95)]
        m.m('clear'); m.lathe(prof, 14)
        if fill > 0:
            top = h * fill; P = [(a * .96, b + .002) for a, b in prof if b < top]
            m.m('gloss', c); m.lathe(P + [(r * .94, top), (0, top)], 12)
        u, v = np.meshgrid(np.linspace(0, 1, 15), [0, 1]); a = u * 2 * PI
        m.m('n_den'); m.sheet(np.stack([np.sin(a) * r * .975, h * .3 + v * .09, np.cos(a) * r * .975], -1), lambda q: q * [1, 0, 1], uvmap(AT.DEN, 'fizz', u, v))
        m.m('plastic', cap); m.cyl(0, h * .94, 0, r * .3, .022, 10)


def glassbottle(m, x=0, y=0, z=0, c='#2a3a1a', h=.3, r=.037, lab='whisky', seg=10, ry=0, lie=False, fill=0):
    with m.at(x, y + (r if lie else 0), z, ry=ry, rz=H90 if lie else 0):
        m.m('shine', c); m.lathe([(0, 0), (r * .9, 0), (r, .01), (r, h * .62), (r * .8, h * .7), (r * .38, h * .8), (r * .36, h), (0, h)], seg)
        if lab: SH.wrap(m, lab, r * 1.01, h * .18, h * .5, a0=-1.6, a1=1.6, seg=6)
        m.m('metal', '#8a7a50'); m.cyl(0, h * .92, 0, r * .4, h * .09, 8, caps=False)


def tumbler(m, x, y, z, r=.035, h=.1):
    m.m('clear'); m.lathe([(0, 0), (r * .8, 0), (r, h)], 10, x, y, z)


def mug(m, x=0, y=0, z=0, c='#d8d0c0', ry=0):
    with m.at(x, y, z, ry=ry):
        m.m('ceramic', c); m.lathe([(0, 0), (.038, 0), (.041, .005), (.041, .095), (.037, .095), (.036, .05), (0, .05)], 12)
        m.tube([(.04, .078, 0), (.062, .075, 0), (.07, .05, 0), (.06, .028, 0), (.04, .024, 0)], .006, 5)
        m.m('gloss', '#2a1a10'); m.cyl(0, .06, 0, .036, .001, 10)


def sheetpaper(m, x, y, z, w=.21, d=.3, ry=0, lab='letter', curl=.01, tint=.8, seed=0):
    """A loose sheet that doesn't lie quite flat."""
    u, v = np.meshgrid(np.linspace(0, 1, 5), np.linspace(0, 1, 6))
    Y = .002 + curl * ((u - .5) ** 2 * 4 + .5 * np.sin(v * 5 + seed) ** 2)
    with m.at(x, y, z, ry=ry):
        m.m('labels', tint); m.sheet(np.stack([(u - .5) * w, Y, (.5 - v) * d], -1), (0, 1, 0), SH.luv(lab, u, v))


def takeaway(m, x, y, z, ry=0, open_=.6):
    with m.at(x, y, z, ry=ry):
        O = SH.rrect(.22, .16, .02, 2); m.m('matte', '#d8d2c4')
        SH.stack(m, O, [(0, .85), (.045, 1)], (True, False)); SH.skin(m, [np.c_[O[:, 0], np.full(len(O), .045), O[:, 1]], np.c_[O[:, 0] * .84, np.full(len(O), .006), O[:, 1] * .84]], out=lambda q: -q * [1, 0, 1])
        m.m('matte', '#7a4a1a'); SH.soft(m, .02, .012, 0, .12, .02, .08, .8, (10, 4), .2, 3)
        m.m('matte', '#d8d2c4')
        with m.at(0, .045, -.08, rx=-open_):
            with m.at(0, 0, .08): SH.stack(m, O, [(0, 1), (.035, .85)], (False, True)); SH.stack(m, O, [(.033, .84), (0, .99)], (True, False))


def butts(m, x, y, z, r=.4, n=10, seed=0):
    R = random.Random(seed)
    for i in range(n):
        a, d, b = R.uniform(0, 6.3), r * R.random(), R.uniform(0, 6.3); px, pz = x + math.cos(a) * d, z + math.sin(a) * d
        m.m('matte', '#b08048' if i % 3 else '#cfc8b8'); m.rod((px, y + .004, pz), (px + .028 * math.cos(b), y + .004, pz + .028 * math.sin(b)), .004, 4, caps=False)


def cashtin(m, x, y, z, ry=0, c='#7a1a14'):
    with m.at(x, y, z, ry=ry):
        m.m('gloss', c); SH.rc(m, 0, 0, 0, .25, .07, .18, .006); SH.rc(m, 0, .072, 0, .252, .025, .182, .006)
        m.m('gold', '#b09a60'); m.tube([(-.05, .097, 0), (-.04, .11, 0), (.04, .11, 0), (.05, .097, 0)], .005, 5); m.cbox(0, .05, .091, .03, .035, .004, bev=-1)


def lantern(m, x, y, z, H, r=.22, c='#6a5a40', lit=False, mat='cloth'):
    """A ribbed paper globe on a flex."""
    cable(m, [(x, H, z), (x + .01, (H + y) / 2, z), (x, y + r * .8, z)], .005, '#b8b0a0', 0, 3)
    m.m('plastic', '#b8b0a0'); m.cyl(x, H - .03, z, .04, .03, 10)
    a, b = np.meshgrid(np.linspace(0, 2 * PI, 25), np.linspace(-1.25, 1.25, 25))
    rr = r * np.cos(b) * (1 + .015 * np.cos(b * 30)) * (1 + .03 * np.sin(a * 3 + 1))
    G = np.stack([x + rr * np.cos(a), y + r * .9 * np.sin(b), z + rr * np.sin(a)], -1)
    m.m('glow' if lit else mat, c); m.sheet(G, lambda q: q - [x, y, z], c=m.tint * (.85 + .15 * np.cos(b * 30))[..., None])


def bulb(m, x, y, z, H, lit=True, c='#ffb060'):
    cable(m, [(x, H, z), (x, y + .08, z)], .005, '#b8b0a0', 0, 2); m.m('plastic', '#c8c0b0'); m.cyl(x, y + .03, z, .018, .06, 8)
    m.m('glow' if lit else 'clear', c if lit else None); m.ball(x, y, z, .032, 10, sy=1.25)


def scatter(s, x, z, r, n, kinds=('can', 'can2', 'can3', 'bottle', 'crisps', 'paper'), y=0., seed=0, avoid=()):
    """A cluster of empties and rubbish, thickest in the middle."""
    R = random.Random(seed); got = 0
    for _ in range(n * 5):
        if got >= n: break
        a, d = R.uniform(0, 6.28), r * abs(R.gauss(0, .5))
        px, pz = x + math.cos(a) * d, z + math.sin(a) * d
        if any((px - q[0]) ** 2 + (pz - q[1]) ** 2 < q[2] ** 2 for q in avoid): continue
        k = R.choice(kinds); t = R.uniform(0, 6.28); got += 1
        if k == 'paper': sheetpaper(s, px, y + got * .0006, pz, .15, .21, t, R.choice(['letter', 'envelope', 'slip', 'news']), .012, .7, got)
        elif k == 'news': sheetpaper(s, px, y + got * .0006, pz, .3, .38, t, 'news', .02, .75, got)
        elif k == 'fizz': fizzy(s, px, y, pz, fill=R.choice([0, .2]), lie=t if R.random() < .5 else None)
        elif k == 'take': takeaway(s, px, y, pz, t, R.uniform(.2, 1.8))
        elif k == 'mug': mug(s, px, y, pz, R.choice(['#c8c0b0', '#7a3a2a', '#3a5a6a']), t)
        elif k.startswith(('can', 'bottle', 'fizzy')) and R.random() < .6: lying(s, k, px, y, pz, t)
        else: put(s, k, px, y, pz, t)
