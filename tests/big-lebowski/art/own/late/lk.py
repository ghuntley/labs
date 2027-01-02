"""Modelling helpers for the `late` sets and props."""
import os, sys, math, random, contextlib
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
for p in (os.path.join(HERE, '../..'), HERE):
    if p not in sys.path: sys.path.insert(0, p)
from setkit import *
from arch import own, artrect
from atlas import rect as arect, aspect
from bridge import scan
import kit

PI = math.pi


@contextlib.contextmanager
def fine(m):
    s0 = m.sub; m.sub = 0
    try: yield m
    finally: m.sub = s0


@contextlib.contextmanager
def cheap(m):
    c0, s0 = m.chamfer, m.sub; m.chamfer = 0; m.sub = 0
    try: yield m
    finally: m.chamfer, m.sub = c0, s0


def bx(m, mat, c, x0, y0, z0, x1, y1, z1, **k): m.m(mat, c); m.box(x0, y0, z0, x1, y1, z1, **k)
def cb(m, mat, c, x, y, z, w, h, d, **k): m.m(mat, c); m.cbox(x, y, z, w, h, d, **k)
def soft(m, x, y, z, w, h, d, r=.04, seg=2): m.rbox(x - w / 2, y, z - d / 2, x + w / 2, y + h, z + d / 2, r, seg)
def cy(m, mat, c, x, y, z, r, h, seg=12, r2=None): m.m(mat, c); m.cyl(x, y, z, r, h, seg, r2)


def flat(m, x0, z0, x1, z1, y=0, down=False):
    q = [(x0, y, z1), (x1, y, z1), (x1, y, z0), (x0, y, z0)]
    m.quad(*q, flip=down)


def wallq(m, x0, x1, y0, y1, z=0): m.quad((x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z))


def art(m, name, x, y, w, h=None, z=.01, frame=None, fc='#2a2018', f=.04):
    """A picture from the atlas, centred at (x, y) on a wall facing +Z."""
    h = h or w / aspect(name)
    with fine(m):
        with m.use('late_art'): m.card(x, y - h / 2, z, w, h, arect(name))
        if frame:
            with m.use(frame, fc):
                m.box(x - w / 2 - f, y - h / 2 - f, 0, x + w / 2 + f, y - h / 2, z + .02, skip='b'); m.box(x - w / 2 - f, y + h / 2, 0, x + w / 2 + f, y + h / 2 + f, z + .02, skip='b')
                m.box(x - w / 2 - f, y - h / 2, 0, x - w / 2, y + h / 2, z + .02, skip='b'); m.box(x + w / 2, y - h / 2, 0, x + w / 2 + f, y + h / 2, z + .02, skip='b')


def top_art(m, name, x, y, z, w, d=None):
    d = d or w / aspect(name); u0, v0, u1, v1 = arect(name)
    with m.use('late_art'): m.quad((x - w / 2, y, z + d / 2), (x + w / 2, y, z + d / 2), (x + w / 2, y, z - d / 2), (x - w / 2, y, z - d / 2), [(u0, v0), (u1, v0), (u1, v1), (u0, v1)], sub=0)


def interior(name, W, D, H, cx=0, cz=0, seed=1, view=None, neglect=.3, **meta):
    s = Set(name, seed); bounds(s, W, D, cx, cz)
    s.meta.update(H=H, vb=[[cx - W / 2, 0, cz - D / 2], [cx + W / 2, H, cz + D / 2]], neglect=neglect, **meta)
    if view: s.meta['view'] = view
    s.sub = .5 if W * D < 60 else .8 if W * D < 200 else 1.2
    s.R_ = Room(s, W, D, H, cx, cz); s.W, s.D, s.H = W, D, H
    return s


def fillL(s, x, y, z, p=1., r=8, ch=0): s.light(x, y, z, power=p, rng=r, kind='fill', ch=ch)


def grid_fill(s, x0, z0, x1, z1, y, p=.6, ch=0, step=4, r=8):
    nx, nz = max(1, round((x1 - x0) / step)), max(1, round((z1 - z0) / step))
    for i in range(nx):
        for j in range(nz): fillL(s, x0 + (x1 - x0) * (i + .5) / nx, y, z0 + (z1 - z0) * (j + .5) / nz, p, r, ch)


def glazing(s, o, z=-.12, frame='#3a3430', cols=1, rows=1, mat='metal', f=.05, light=1.3, rng=9, glass='pane'):
    """Plate glass in an opening of the current wall."""
    x, y, w, h = o['x'], o.get('y', 0), o['w'], o['h']; x0, x1 = x - w / 2, x + w / 2
    with fine(s):
        if glass:
            with s.use(glass): fill(s, o, z)
        with s.use(mat, frame):
            s.box(x0, y, z - .03, x1, y + f, z + .03); s.box(x0, y + h - f, z - .03, x1, y + h, z + .03)
            for i in range(cols + 1):
                xx = min(max(x0 + w * i / cols, x0 + f / 2), x1 - f / 2); s.box(xx - f / 2, y, z - .03, xx + f / 2, y + h, z + .03)
            for j in range(1, rows): yy = y + h * j / rows; s.box(x0, yy - f / 2, z - .03, x1, yy + f / 2, z + .03)
    if light: s.light(x, y + h * .55, .6, power=light * min(2.5, w * h / 2.5), rng=rng, kind='fill', ch=0)


def blinds(m, x, top, w, drop, c='#d8d0b8', z=.06, tilt=.6, gap=.06):
    with cheap(m):
        m.m('paint', c); m.box(x - w / 2, top - .05, z - .03, x + w / 2, top, z + .03)
        for i in range(int(drop / gap)):
            yy = top - .08 - i * gap; dz, dy = .025 * math.cos(tilt), .025 * math.sin(tilt)
            m.quad((x - w / 2, yy - dy, z + dz), (x + w / 2, yy - dy, z + dz), (x + w / 2, yy + dy, z - dz), (x - w / 2, yy + dy, z - dz))
            m.quad((x - w / 2, yy - dy, z + dz), (x + w / 2, yy - dy, z + dz), (x + w / 2, yy + dy, z - dz), (x - w / 2, yy + dy, z - dz), flip=True)
        m.box(x - w / 2, top - .1 - drop, z - .02, x + w / 2, top - .08 - drop, z + .02)


def drape(m, x0, x1, y0, y1, mat, c, z=.1, fold=.12, amp=.04, both=False):
    n = max(4, int((x1 - x0) / fold * 4)); rows = 4
    G = [[(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * j / rows, z + amp * math.sin((x1 - x0) * i / n / fold * 2 * PI) * (1.15 - .3 * j / rows)) for i in range(n + 1)] for j in range(rows + 1)]
    with m.use(mat, c): m.sheet(G, (0, 0, 1), both=both)


def troffer(s, x, z, H, w=1.2, d=.6, p=1., r=7, c='#f0f4ff', glow='#8a8a84'):
    with fine(s):
        bx(s, 'paint', '#d8d8d0', x - w / 2 - .03, H - .03, z - d / 2 - .03, x + w / 2 + .03, H, z + d / 2 + .03, skip='t')
        s.m('glow', glow); flat(s, x - w / 2, z - d / 2, x + w / 2, z + d / 2, H - .035, True)
    if p: s.light(x, H - .35, z, c, p, r)


def downlight(s, x, z, H, p=0, r=6, c='#ffc890', glow='#c8a070'):
    with cheap(s):
        cy(s, 'metal', '#222222', x, H - .012, z, .09, .012, 10); cy(s, 'glow', glow, x, H - .018, z, .065, .01, 10)
    if p: s.light(x, H - .4, z, c, p, r)


def globe_lamp(s, x, y, z, H, p=1., r=6, rad=.16, c='#ffc890', glow='#a07850'):
    with fine(s):
        s.m('metal', '#222222'); s.rod((x, y + rad, z), (x, H, z), .008, 4, caps=False)
        cy(s, 'gold', '#b08a40', x, y + rad * .85, z, .05, .06, 8)
        s.m('glow', glow); s.ball(x, y, z, rad, 14)
    if p: s.light(x, y - .25, z, c, p, r)


def shade_lamp(m, x, y, z, h=.6, base=('ceramic', '#8a6a40'), shade='#c8a070', r=.2):
    """Table lamp standing at (x, y, z)."""
    with fine(m):
        m.m(*base); m.lathe([(0, 0), (r * .4, 0), (r * .45, .02), (r * .3, .05), (r * .5, h * .25), (r * .4, h * .4), (.02, h * .5), (.015, h * .7)], 14, x, y, z)
        m.m('dimglow', shade); prof = [(r, h * .58), (r * .62, h)]
        m.lathe(prof, 18, x, y, z); m.lathe(prof[::-1], 18, x, y, z)


def floor_lamp(s, x, z, h=1.6, p=.9, r=6, shade='#c8a070'):
    with fine(s):
        s.m('gold', '#a08040'); s.lathe([(0, 0), (.16, 0), (.16, .02), (.03, .05), (.015, .1), (.015, h - .2)], 12, x, 0, z)
        s.m('dimglow', shade); prof = [(.26, h - .3), (.15, h)]
        s.lathe(prof, 20, x, 0, z); s.lathe(prof[::-1], 20, x, 0, z)
    s.post(x, z, .18, h)
    if p: s.light(x, h - .1, z, '#ffb870', p, r)


def sconce(s, x, y, p=.6, r=5, c='#ffb870'):
    with fine(s):
        bx(s, 'gold', '#a08040', x - .06, y - .12, 0, x + .06, y + .12, .02)
        s.m('dimglow', '#c8a070'); s.lathe([(.04, 0), (.1, .08), (.13, .18)], 12, x, y - .05, .14); s.lathe([(.13, .18), (.1, .08), (.04, 0)], 12, x, y - .05, .14)
    if p: s.light(x, y + .2, .4, c, p, r)


# ------------------------------------------------------------------ furniture (front toward +Z)
def table_(m, w, d, h=.75, top=('wood', '#7a5a40'), leg=('metal', '#888888'), th=.04, pedestal=False):
    with fine(m):
        m.m(*top); soft(m, 0, h - th, 0, w, th, d, .012, 1)
        m.m(*leg)
        if pedestal: m.cyl(0, 0, 0, .05, h - th, 10); m.cyl(0, 0, 0, min(w, d) * .35, .03, 16, min(w, d) * .3)
        else:
            for sx in (-1, 1):
                for sz in (-1, 1): m.cbox(sx * (w / 2 - .06), 0, sz * (d / 2 - .06), .04, h - th, .04)


def chair_(m, seat=('vinyl', '#8a2a20'), frame=('chrome', '#c0c0c0'), h=.45, w=.44):
    with fine(m):
        m.m(*seat); soft(m, 0, h - .07, 0, w, .08, w, .03, 1)
        with m.at(0, h + .12, -w / 2 + .02, rx=-.12): soft(m, 0, 0, 0, w, .3, .06, .025, 1)
        m.m(*frame)
        for sx in (-1, 1):
            m.rod((sx * (w / 2 - .03), 0, w / 2 - .03), (sx * (w / 2 - .03), h - .06, w / 2 - .04), .013, 6)
            m.rod((sx * (w / 2 - .03), 0, -w / 2 - .03), (sx * (w / 2 - .03), h + .3, -w / 2 - .01), .013, 6)


def stool_(m, h=.75, c='#a02020'):
    with fine(m):
        m.m('chrome', '#c8c8c8'); m.lathe([(0, 0), (.2, 0), (.2, .02), (.05, .08), (.035, .12), (.035, h - .12), (.12, h - .1)], 14)
        m.tube([(.15 * math.cos(a), .28, .15 * math.sin(a)) for a in np.linspace(0, 2 * PI, 17)], .012, 5)
        m.cyl(0, h - .12, 0, .19, .04, 18)
        m.m('vinyl', c); m.lathe([(.19, h - .08), (.2, h - .04), (.18, h), (0, h + .01)], 18)


def sofa_(m, w=2.0, mat=('leather', '#7a4a2a'), d=.9, h=.44, back=.85, arm=True, n=None, legs=('wood', '#3a2a20')):
    n = n or max(1, round(w / .75)); a = .16 if arm else 0
    with fine(m):
        m.m(*mat); soft(m, 0, .1, 0, w, h - .24, d, .04, 1)
        soft(m, 0, .1, -d / 2 + .11, w, back - .1, .22, .07)
        cw = (w - 2 * a) / n
        for i in range(n):
            x = -w / 2 + a + cw * (i + .5); soft(m, x, h - .16, .08, cw - .01, .17, d - .2, .06)
            with m.at(x, h - .02, -d / 2 + .27, rx=-.18): soft(m, 0, 0, 0, cw - .02, back - h - .02, .18, .07)
        if arm:
            for sx in (-1, 1): soft(m, sx * (w / 2 - a / 2), .1, 0, a, h + .08, d, .06)
        m.m(*legs)
        for sx in (-1, 1):
            for sz in (-1, 1): m.cyl(sx * (w / 2 - .1), 0, sz * (d / 2 - .1), .02, .1, 6, .03)


def cabinet_(m, w, h, d=.5, mat=('wood', '#6a4a30'), top=None, doors=None, knob=('gold', '#b09050'), drawers=0):
    """Case furniture with its back at z=0."""
    doors = doors or max(1, round(w / .5))
    with fine(m):
        m.m(*mat); m.box(-w / 2, .08, 0, w / 2, h - .03, d - .02, skip='b'); m.box(-w / 2 + .03, 0, 0, w / 2 - .03, .08, d - .08, skip='bd')
        m.m(*(top or mat)); m.box(-w / 2 - .01, h - .03, 0, w / 2 + .01, h, d + .01, skip='b')
        dw = w / doors; y1 = h - .05
        if drawers:
            dh = .16
            for k in range(drawers):
                for i in range(doors):
                    x = -w / 2 + i * dw; m.m(*mat); m.box(x + .01, y1 - dh, d - .02, x + dw - .01, y1 - .01, d, skip='b')
                    cb(m, *knob, x + dw / 2, y1 - dh / 2 - .01, d + .01, .12, .02, .02)
                y1 -= dh
        for i in range(doors):
            x = -w / 2 + i * dw; m.m(*mat); m.box(x + .01, .1, d - .02, x + dw - .01, y1 - .01, d, skip='b')
            cb(m, *knob, x + (dw - .06 if i % 2 == 0 else .06), y1 - .16, d + .01, .02, .1, .02)


def desk_(m, w=1.7, d=.85, h=.76, mat=('wood', '#5a3a24'), top=('leather', '#2a3a2a')):
    """The sitter is at -Z."""
    with fine(m):
        m.m(*mat); soft(m, 0, h - .05, 0, w, .05, d, .012, 1)
        for sx in (-1, 1):
            x = sx * (w / 2 - .25); m.cbox(x, 0, 0, .44, h - .05, d - .08)
            for k in range(3):
                m.box(x - .2, .08 + k * .2, -d / 2 + .02, x + .2, .26 + k * .2, -d / 2 + .04, skip='f')
                with m.use('gold', '#b09050'): m.cbox(x, .16 + k * .2, -d / 2 + .01, .12, .02, .02)
            m.box(x - .18, .12, d / 2 - .04, x + .18, h - .14, d / 2 - .025, skip='b')
        m.box(-w / 2 + .45, .2, d / 2 - .1, w / 2 - .45, h - .05, d / 2 - .06)
        if top: m.m(*top); m.box(-.4, h, -d / 2 + .08, .4, h + .004, .1, skip='d')


def exec_chair(m, c='#4a4a48', mat='leather', h=.48):
    with fine(m):
        m.m(mat, c); soft(m, 0, h - .1, 0, .54, .11, .52, .04)
        with m.at(0, h - .02, -.26, rx=-.12): soft(m, 0, 0, 0, .52, .62, .1, .045)
        for sx in (-1, 1): soft(m, sx * .3, h + .14, 0, .07, .05, .36, .02, 1)
        m.m('metal', '#555555'); m.cyl(0, .06, 0, .03, h - .15, 8)
        for sx in (-1, 1): m.rod((sx * .3, h - .06, 0), (sx * .3, h + .15, 0), .015, 6)
        for i in range(5):
            a = i * 1.2566; m.rod((0, .08, 0), (.3 * math.cos(a), .05, .3 * math.sin(a)), .02, 5); m.ball(.3 * math.cos(a), .03, .3 * math.sin(a), .03, 6)


def shelf_(m, w, h, d=.35, rows=4, mat=('metal', '#777777'), fill=None):
    with fine(m):
        m.m(*mat)
        for sx in (-1, 1):
            for z in (.02, d - .02): m.cbox(sx * w / 2, 0, z, .03, h, .03)
        for j in range(rows):
            y = .1 + j * (h - .12) / (rows - 1); m.m(*mat); m.box(-w / 2, y, 0, w / 2, y + .025, d)
            if fill and j < rows - 1: fill(m, -w / 2 + .05, w / 2 - .05, y + .025, d, (h - .12) / (rows - 1) - .05)


def books_(m, x0, x1, y, d, hmax, cols=('#7a2a20', '#2a4a6a', '#c8a040', '#3a5a3a', '#d8d0c0', '#4a3a30')):
    r = m.rng; x = x0
    with cheap(m):
        while x < x1 - .05:
            t = r.uniform(.025, .06); h = min(hmax, r.uniform(.18, .3))
            if r.random() < .08: x += .1; continue
            bx(m, 'matte', r.choice(cols), x, y, .04, x + t, y + h, min(d - .02, .04 + r.uniform(.15, .22)), skip='bd'); x += t + .003


def bottle_(m, x, y, z, c='#3a5a2a', h=.28, r=.038, label='#d8ccb0'):
    with cheap(m):
        m.m('gloss', c); m.lathe([(0, 0), (r, 0), (r, h * .62), (r * .35, h * .8), (r * .33, h), (0, h)], 8, x, y, z)
        if label: m.m('matte', label); m.cyl(x, y + h * .2, z, r * 1.03, h * .28, 8, caps=False)


def bottles_(m, x0, x1, y, z, gap=.11):
    r = m.rng; x = x0
    while x < x1:
        bottle_(m, x, y, z + r.uniform(-.03, .03), r.choice(['#2a4a2a', '#6a3a14', '#a8b8b8', '#3a1a10', '#8a6a20', '#20304a']), r.uniform(.22, .34), r.uniform(.032, .045)); x += gap * r.uniform(.9, 1.5)


def cup_(m, x, y, z, c='#f0ece4'):
    with cheap(m):
        m.m('ceramic', c); m.lathe([(0, 0), (.07, .005), (.075, .012)], 10, x, y, z); m.lathe([(0, .01), (.03, .01), (.042, .09), (.038, .09)], 10, x, y, z)
        m.m('gloss', '#2a1408'); m.cyl(x, y + .08, z, .037, .004, 10)


def plate_(m, x, y, z, n=1, r=.12):
    with cheap(m):
        m.m('ceramic', '#f0ece4')
        if n > 1: m.cyl(x, y, z, r * .8, .015 * n, 12, r)
        else: m.lathe([(0, 0), (r * .6, 0), (r, .015), (r * .95, .018), (0, .008)], 14, x, y, z)


def papers_(m, x, y, z, n=4, spread=.2):
    r = m.rng
    with cheap(m):
        for i in range(n):
            with m.at(x + r.uniform(-spread, spread), y + .002 + i * .002, z + r.uniform(-spread, spread) * .5, ry=r.uniform(-.5, .5)):
                m.m('matte', r.choice(['#ece8dc', '#e8e0c0', '#f0f0f0'])); flat(m, -.105, -.14, .105, .14)


def phone_(m, x, y, z, ry=0, c='#1a1a1a'):
    with fine(m), m.at(x, y, z, ry=ry):
        m.m('plastic', c); m.extrude_x([(-.1, 0), (.1, 0), (.1, .05), (-.04, .1), (-.1, .1)], -.1, .1)
        soft(m, 0, .1, -.05, .22, .04, .05, .015, 1)
        m.m('metal', '#aaaaaa')
        with m.at(0, .078, .035, rx=.34): m.cyl(0, 0, 0, .04, .006, 10)


def leaf(m, base, d, L, W, droop=.3, c='#3a6a2a', n=5, fold=.15):
    """One modelled leaf blade."""
    d = nrm(d); side = nrm(np.cross(d, [0, 1, 0])) if abs(d[1]) < .98 else V(1, 0, 0); up = np.cross(side, d); b = V(base)
    G = []
    for i in range(n + 1):
        t = i / n; p = b + d * L * t - V(0, droop * L * t * t, 0); w = W * math.sin(PI * min(.98, t * .92 + .06)) ** .8 / 2
        G.append([p - side * w - up * w * fold, p, p + side * w - up * w * fold])
    m.m('plastic', c); m.sheet(G, up, both=True)


def plant_(m, x, y, z, s=1., kind='broad', pot=('ceramic', '#b0603a')):
    r = random.Random(int(x * 100 + z * 37))
    with cheap(m):
        if pot:
            m.m(*pot); m.lathe([(0, 0), (.14 * s, 0), (.2 * s, .32 * s), (.21 * s, .34 * s), (.18 * s, .34 * s)], 14, x, y, z)
            cy(m, 'matte', '#2a2018', x, y + .3 * s, z, .18 * s, .01, 10)
        b = V(x, y + (.3 * s if pot else 0), z)
        greens = ['#2f5a24', '#3c6a2a', '#28501e', '#4a7a30']
        if kind == 'broad':
            for i in range(11):
                a = i * 2.4; e = r.uniform(.5, 1.3); d = V(math.cos(a) * math.cos(e), math.sin(e), math.sin(a) * math.cos(e))
                st = b + d * .35 * s; m.m('matte', '#3a5a24'); m.rod(b, st, .008 * s, 3, caps=False)
                leaf(m, st, d + V(0, -.3, 0), r.uniform(.35, .55) * s, .24 * s, .35, r.choice(greens))
        elif kind == 'palm':
            for i in range(9):
                a = i * 2.4; e = r.uniform(.6, 1.35); d = V(math.cos(a) * math.cos(e), math.sin(e), math.sin(a) * math.cos(e)); L = r.uniform(.9, 1.4) * s
                side = nrm(np.cross(d, [0, 1, 0])); c = r.choice(greens)
                P = [b + d * L * t - V(0, .45 * L * t * t, 0) for t in np.linspace(0, 1, 9)]
                m.m('matte', '#4a5a2a'); m.tube(P, .008 * s, 3)
                m.m('plastic', c)
                for k in range(2, 9):
                    for sg in (-1, 1):
                        q = P[k]; tip = q + side * sg * .28 * s * (1.1 - k / 11) + d * .12 * s - V(0, .12 * s, 0)
                        v = [q - d * .03 * s, q + d * .04 * s, tip]; m.add(v, [[0, 1, 2], [0, 2, 1]], np.tile(nrm(V(0, 1, 0) + side * sg * .3), (3, 1)))
        elif kind == 'snake':
            for i in range(12):
                a = i * 2.4; d = V(math.cos(a) * .25, 1, math.sin(a) * .25)
                leaf(m, b + V(math.cos(a), 0, math.sin(a)) * .06 * s, d, r.uniform(.5, .9) * s, .09 * s, .02, r.choice(greens), 4, .4)
        else:  # banana
            m.m('matte', '#5a6a30'); m.cyl(*b, .07 * s, 1.2 * s, 8, .05 * s)
            for i in range(8):
                a = i * 2.4; e = r.uniform(.4, 1.2); d = V(math.cos(a) * math.cos(e), math.sin(e), math.sin(a) * math.cos(e))
                leaf(m, b + V(0, (1.0 + i * .04) * s, 0), d, r.uniform(1.0, 1.5) * s, .45 * s, .5, r.choice(greens), 6, .25)


def flowers_(m, x, y, z, s=1., c='#f0ece0'):
    r = m.rng
    with cheap(m):
        m.m('ceramic', '#d8d0c0'); m.lathe([(0, 0), (.06 * s, 0), (.1 * s, .12 * s), (.05 * s, .25 * s), (.07 * s, .3 * s)], 12, x, y, z)
        for i in range(9):
            a = i * 2.4; rr = .12 * s * (i % 3) / 2; p = (x + rr * math.cos(a), y + (.5 - rr) * s + r.uniform(-.03, .03), z + rr * math.sin(a))
            m.m('matte', '#3a5a2a'); m.rod((x, y + .28 * s, z), p, .005, 3, caps=False)
            m.m('matte', c); m.ball(*p, .045 * s, 6, sy=.7)


def cable(m, pts, r=.008, c='#151515'):
    with cheap(m): m.m('rubber', c); m.tube(spline(pts, 5), r, 4)


def outlet(m, x, y=.3):
    with cheap(m): bx(m, 'plastic', '#e0dcd0', x - .035, y, 0, x + .035, y + .11, .008, skip='b')


def vent(m, x, y, w=.5, h=.25):
    with cheap(m):
        bx(m, 'matte', '#151515', x - w / 2, y, 0, x + w / 2, y + h, .005, skip='b'); m.m('paint', '#c8c4b8')
        for i in range(6): yy = y + h * (i + .5) / 6; m.box(x - w / 2, yy - .008, 0, x + w / 2, yy + .008, .02, skip='b')


def place(s, name, x, z, ry=0, y=0, sc=1, **k): s.prop(name, x, y, z, ry, sc, **k)


def model(m, name, x=0, y=0, z=0, ry=0, sc=1, tint=None):
    with m.at(x, y, z, ry=ry, sc=sc): scan(m, name, tint)


_crags = {}


def crag(m, i, x, y, z, ry=0, sc=1, tint=None, rx=0, rz=0, flip=False, wrap=0, both=False):
    """A scanned rock standing on (x, y, z), its face toward local +Z.
    1: sloping face 5 m wide, 3.6 tall. 2: upright face 2.7 x 2.5. 3: boulder 2.5 x 1.9. 4: cliff wall 20 x 7.
    wrap curls the rim of an open face backward; both closes it from behind."""
    if i not in _crags:
        import json
        d = os.path.join(os.environ.get('BL_SRC', '/tmp/bl/src'), 'models/late_crags'); n = f'late_crag{i}'
        ax, ay, k = json.load(open(d + '/atlas.json'))[n + '.0']; q = np.load(f'{d}/{n}.npz')
        _crags[i] = (q['v0'], q['t0'], q['n0'], np.clip(q['uv0'], 0, 1) * k + [ax, ay])
    v, t, n, uv = _crags[i]
    sc = np.broadcast_to(np.asarray(sc, float), 3) * ([-1, 1, 1] if flip else [1, 1, 1])
    if wrap:
        lo, hi = v.min(0), v.max(0); c = (lo + hi) / 2; e = (hi - lo) / 2
        q = (v - c) / e; rim = np.clip((np.maximum(np.abs(q[:, 0]), q[:, 1]) - .45) / .55, 0, 1) ** 2
        v = v.copy(); v[:, 2] -= rim * wrap * e[0]; v[:, 0] = c[0] + (v[:, 0] - c[0]) * (1 - rim * .15)
    with m.at(x, y, z, ry=ry, rx=rx, rz=rz, sc=sc), m.use('late_crags', tint):
        m.add(v, t, n, uv)
        if both: m.add(v, t[:, ::-1], -n, uv, np.full(3, .55))


def outcrop(m, x, y, z, h=3., ry=0, seed=0, wide=1., sink=.4):
    """A free-standing crag `h` metres tall: a tall core of solid stone faced with a scanned cliff."""
    r = random.Random(seed); k = (h + sink) / 2.5
    crag(m, 3, x - math.sin(ry) * .5 * k, y - sink, z - math.cos(ry) * .5 * k, r.uniform(0, 6.28), (h * .42 * wide, (h + sink) / 1.9 * .95, h * .42 * wide))
    crag(m, 2, x + math.sin(ry) * .55 * k, y - sink, z + math.cos(ry) * .55 * k, ry, (k * wide * 1.2, k, k), flip=bool(seed % 2), wrap=.9, both=True)
    a = ry + (1.5 if seed % 2 else -1.5)
    crag(m, 2, x + math.sin(a) * .5 * k, y - sink, z + math.cos(a) * .5 * k, a, (k * wide, k * .8, k), flip=not seed % 2, wrap=.9, both=True)


def mark(s, name, x, z, tx=None, tz=None, ry=0, y=0):
    s.anchor(name, x, z, face_to(x, z, tx, tz) if tx is not None else ry, y)


# ------------------------------------------------------------------ outdoors
def rock(m, x, y, z, r, sy=.7, seed=0, mat='late_rock', c=None, n=10, sx=1., sz=1.):
    """A lumpy boulder."""
    rr = np.random.default_rng(seed); ph = rr.uniform(0, 6.28, 6)
    G = []
    for j in range(n // 2 + 3):
        v = -PI / 2 + PI * j / (n // 2 + 2); row = []
        for i in range(n + 1):
            u = 2 * PI * (i % n) / n
            k = 1 + .18 * math.sin(2 * u + ph[0]) * math.cos(v + ph[1]) + .12 * math.sin(3 * u + 2 * v + ph[2]) + .08 * math.sin(5 * u - 3 * v + ph[3])
            row.append((x + r * sx * k * math.cos(v) * math.cos(u), y + r * sy * k * math.sin(v), z + r * sz * k * math.cos(v) * math.sin(u)))
        G.append(row)
    G = np.array(G); ctr = V(x, y, z)
    with m.use(mat, c):
        from kit import boxuv, vnormals, gridtri
        v = G.reshape(-1, 3); t = gridtri(*G.shape[:2])
        f = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
        if (f * (v[t].mean(1) - ctr)).sum() < 0: t = t[:, ::-1]
        nn = vnormals(v, t); nn = nrm(nn + nrm(v - ctr) * .5)
        k = TILE.get(mat, 2) or 2
        uv = np.stack([(v[:, 0] + v[:, 2] * .6) / k, (v[:, 1] + v[:, 2] * .5) / k], 1)
        m.add(v, t, nn, uv)


def _n3(p, f, seed=0):
    """Cheap 3D value noise in 0..1."""
    x, y, z = p[..., 0] * f, p[..., 1] * f, p[..., 2] * f
    return (vnoise(x + y * .7, z - y * .4, seed) + vnoise(z + 31, y + x * .3, seed + 7)) * .5


def _strata(y, seed=0, k=1.6):
    """Stepped bedding: a sawtooth offset along height."""
    u = y * k + seed * .37; i = np.floor(u); f = u - i
    h = np.sin(i * 12.9898 + seed * 78.233) * 43758.5453; h = h - np.floor(h)
    return (h - .5) + (1 - f) * .5 - .25


def _rockmesh(m, G, out, mat, tint, shade, tile=1.):
    G = np.asarray(G, float); r, c, _ = G.shape; v = G.reshape(-1, 3); t = gridtri(r, c)
    f = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
    o = out(v[t].mean(1)) if callable(out) else np.asarray(out, float)
    if (f * o).sum() < 0: t = t[:, ::-1]
    k = (TILE.get(mat, 4) or 4) * tile
    du = np.concatenate([np.zeros((r, 1)), np.cumsum(np.linalg.norm(np.diff(G, axis=1), axis=2), 1)], 1)
    dv = np.concatenate([np.zeros((1, c)), np.cumsum(np.linalg.norm(np.diff(G, axis=0), axis=2), 0)], 0)
    # keep courses level: average the spacing so the texture does not swim
    uv = np.stack([np.broadcast_to(du.mean(0), du.shape), np.broadcast_to(dv.mean(1)[:, None], dv.shape)], -1).reshape(-1, 2) / k
    base = tintfor(mat, tint)
    m.m(mat); m.add(v, t, vnormals(v, t), uv, base * np.asarray(shade).reshape(-1, 1))


def cragwall(m, P, top, foot, lean=4., rows=14, amp=1.2, seed=0, mat='late_cliffrock', tint=(.8, .98, 1.25), lip=.6, tile=1.):
    """A bedded cliff face hung from the polyline P (N x 2), falling away to the right of travel.
    top, foot: heights per point. lean: how far the foot stands out."""
    P = np.asarray(P, float); n = len(P)
    T = nrm(np.gradient(P, axis=0)); N = np.c_[-T[:, 1], T[:, 0]]
    top = np.broadcast_to(top, n); foot = np.broadcast_to(foot, n); lean = np.broadcast_to(lean, n)
    d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    G = np.zeros((rows + 2, n, 3)); S = np.ones((rows + 2, n))
    G[0, :, 0], G[0, :, 2], G[0, :, 1] = P[:, 0] - N[:, 0] * lip, P[:, 1] - N[:, 1] * lip, top - .08
    for j in range(rows + 1):
        u = j / rows; y = top + (foot - top) * u
        q = np.c_[P[:, 0], y, P[:, 1]]
        big = (_n3(q, .09, seed) - .5) * 3 + (_n3(q, .35, seed + 3) - .5) * 1.6 + (_n3(q, .9, seed + 5) - .5) * .8
        st = _strata(y + big * .8, seed, .55)
        off = lean * u ** 1.3 + (big + st * 1.1) * amp * min(1, u * 6 + .15) + .15
        G[j + 1, :, 0], G[j + 1, :, 2], G[j + 1, :, 1] = P[:, 0] + N[:, 0] * off, P[:, 1] + N[:, 1] * off, y
        S[j + 1] = np.clip(.85 + big * .15 + st * .25, .5, 1.15) * (1 - .45 * np.clip(1 - (y - foot) / 5, 0, 1))
    Nm = N.mean(0)
    _rockmesh(m, G, lambda c: np.c_[c[:, 0] * 0 + Nm[0], np.full(len(c), .3), c[:, 0] * 0 + Nm[1]] if np.linalg.norm(Nm) > .5 else _outward(c, P, N), mat, tint, S, tile)
    return G


def _outward(c, P, N):
    i = np.argmin(((c[:, None, [0, 2]] - P[None]) ** 2).sum(-1), 1); return np.c_[N[i, 0], np.full(len(c), .3), N[i, 1]]


def stack(m, x, y, z, rx, rz, h, seed=0, ry=0, n=16, rows=8, mat='late_cliffrock', tint=(.8, .98, 1.25), taper=.35, amp=.25, tile=1., cap=True):
    """A free-standing mass of bedded rock: a sea stack, an outcrop, the core behind a scanned face."""
    rr = np.random.default_rng(seed); ph = rr.uniform(0, 6.28, 4); c_, s_ = math.cos(ry), math.sin(ry)
    G = np.zeros((rows + 3, n + 1, 3)); S = np.ones((rows + 3, n + 1))
    a = np.linspace(0, 2 * PI, n + 1); a[-1] = 0
    for j in range(rows + 3):
        u = min(1, j / rows); yy = y - .4 + (h + .4) * u
        prof = (1 - taper * u ** 1.5) * (1 if j <= rows else .6 if j == rows + 1 else .02)
        lobe = 1 + .18 * np.sin(2 * a + ph[0]) + .1 * np.sin(3 * a + ph[1] + u * 2) + .06 * np.sin(5 * a + ph[2])
        lx, lz = np.cos(a) * rx * prof * lobe, np.sin(a) * rz * prof * lobe
        wx, wz = x + lx * c_ + lz * s_, z - lx * s_ + lz * c_
        q = np.stack([wx, np.full(n + 1, yy), wz], -1)
        nz = (_n3(q, 1.2 / max(rx, rz, .5) * 1.5, seed) - .5) * 2 + _strata(yy + np.cos(a + ph[3]) * h * .08, seed, 5 / max(h, 1)) * .7
        k = 1 + nz * amp * (1 if j <= rows else .3)
        lx, lz = lx * k, lz * k
        G[j, :, 0], G[j, :, 2] = x + lx * c_ + lz * s_, z - lx * s_ + lz * c_
        G[j, :, 1] = yy + (np.sin(a + ph[3]) * h * .06 * u) + (h * .05 if j > rows else 0)
        S[j] = np.clip(.8 + nz * .3 + .15 * u, .5, 1.15)
    G[:, -1] = G[:, 0]
    _rockmesh(m, G, lambda c: c - V(x, y + h * .3, z), mat, tint, S, tile)


def tufts(m, pts, h=.6, cols=('#b8a070', '#a89060'), n=8, seed=1, lean=(0, .3), w=.02):
    """Clumps of long grass at pts [(x, y, z), ...], combed by the wind."""
    r = np.random.default_rng(seed); P = np.asarray(pts, float)
    if not len(P): return
    K = len(P) * n; C = np.repeat(P, n, 0); H = np.repeat(r.uniform(.6, 1.3, len(P)) * h, n) * r.uniform(.5, 1.1, K)
    a = r.uniform(0, 6.28, K); d = r.uniform(0, .22, K) * h * 1.5
    dx, dz = np.cos(a), np.sin(a); base = C + np.c_[dx * d, np.full(K, -.05), dz * d]
    side = np.c_[-dz, np.zeros(K), dx] * w
    bend = np.c_[dx * .45 + lean[0], np.zeros(K), dz * .45 + lean[1]] * H[:, None]
    mid = base + bend * .3 + np.c_[np.zeros(K), H * .6, np.zeros(K)]; tip = base + bend + np.c_[np.zeros(K), H, np.zeros(K)]
    v = np.stack([base - side, base + side, mid - side * .7, mid + side * .7, tip], 1).reshape(-1, 3)
    t0 = np.array([[0, 1, 3], [0, 3, 2], [2, 3, 4], [0, 3, 1], [0, 2, 3], [2, 4, 3]])
    t = (t0[None] + (np.arange(K) * 5)[:, None, None]).reshape(-1, 3)
    pal = np.array([col(c) for c in cols]); cc = pal[r.integers(0, len(pal), K)] * r.uniform(.8, 1.15, (K, 1))
    cc = (cc[:, None] * np.array([.45, .45, .85, .85, 1.15])[None, :, None]).reshape(-1, 3)
    m.m('matte'); m.add(v, t, np.tile([0, 1., 0], (len(v), 1)), np.zeros((len(v), 2)), cc)


_cars = {}


def _lowcar(kind):
    """One cheap parked car in unit colours, built once per kind."""
    m = Mesh(); m.chamfer = 0
    L, W, H, c0, c1, c2, c3 = [(4.7, 1.8, 1.4, .9, 1.4, 1.9, 1.3), (4.2, 1.7, 1.38, .3, .7, 1.8, 1.1), (5.1, 1.9, 1.45, 1.1, 1.5, 2.1, 1.5), (4.8, 1.9, 1.95, .05, .15, 1.3, .8)][kind]
    hl, hw = L / 2, W / 2
    m.m('carpaint', 1.)
    m.extrude_x([(-hl, .28), (hl, .28), (hl + .04, .6), (hl - .12, .8), (hl - c3, .9), (-hl + c0, .92), (-hl + .05, .88), (-hl - .04, .68)], -hw, hw)
    z0, z1, z2, z3 = -hl + c0, -hl + c1, hl - c2, hl - c3
    lo, hi = hw - .08, hw - .24
    P = lambda sx, w, y, z: (sx * w, y, z)
    for sx in (-1, 1):
        m.m('window', '#1a2026'); m.face([P(sx, lo, .9, z0), P(sx, lo, .9, z3), P(sx, hi, H, z2), P(sx, hi, H, z1)], (sx, .3, 0))
        m.m('carpaint', 1.); zm = (z1 + z2) / 2
        m.face([P(sx, lo + .01, .9, zm - .06), P(sx, lo + .01, .9, zm + .06), P(sx, hi + .01, H, zm + .06), P(sx, hi + .01, H, zm - .06)], (sx, .3, 0))
        m.face([P(sx, lo + .01, .9, z0), P(sx, lo + .01, .9, z0 + .2), P(sx, hi + .01, H, z1 + .15), P(sx, hi + .01, H, z1)], (sx, .3, 0))
        m.m('rubber', '#141414')
        for sz in (-1, 1):
            zc = sz * hl * .62; m.face([(sx * (hw + .01), .32 + .32 * math.sin(a), zc + .32 * math.cos(a)) for a in np.linspace(0, 2 * PI, 9)[:-1]], (sx, 0, 0))
    m.m('window', '#1a2026')
    m.face([P(-1, lo, .9, z3), P(1, lo, .9, z3), P(1, hi, H, z2), P(-1, hi, H, z2)], (0, .6, 1)); m.face([P(-1, lo, .9, z0), P(1, lo, .9, z0), P(1, hi, H, z1), P(-1, hi, H, z1)], (0, .6, -1))
    m.m('carpaint', 1.); m.face([P(-1, hi, H, z1), P(1, hi, H, z1), P(1, hi, H, z2), P(-1, hi, H, z2)], (0, 1, 0))
    m.m('gloss', '#8a1010'); m.face([(-hw + .1, .62, -hl - .05), (hw - .1, .62, -hl - .05), (hw - .1, .74, -hl - .05), (-hw + .1, .74, -hl - .05)], (0, 0, -1))
    m.m('gloss', '#b8b8b0'); m.face([(-hw + .1, .58, hl + .05), (hw - .1, .58, hl + .05), (hw - .1, .7, hl + .05), (-hw + .1, .7, hl + .05)], (0, 0, 1))
    m.m('matte', '#101010'); m.face([(-hw, .3, -hl), (hw, .3, -hl), (hw, .3, hl), (-hw, .3, hl)], (0, -1, 0))
    return m.arrays()


def lowcar(m, x, z, ry, c, kind=0, y=0, squash=1.):
    """A cheap parked car for crowds of them."""
    kind %= 4
    if kind not in _cars: _cars[kind] = _lowcar(kind)
    t = col(c)
    with m.at(x, y, z, ry=ry, sc=(1, squash, 1)):
        for mat, (v, n, uv, cc, tr) in _cars[kind].items(): m.add(v, tr, n, uv, cc * t if mat == 'carpaint' else cc, mat)


CARCOLS = ['#8a8a88', '#d8d4c8', '#6a1a18', '#2a3a5a', '#1c1c1e', '#a89878', '#4a5a48', '#7a6a58', '#b0a890', '#5a6a7a', '#c8b070', '#3a5a6a']


def kerb(s, x0, z0, x1, z1, mat='sidewalk', c=None, h=.12):
    s.m(mat, c); s.box(x0, -.1, z0, x1, h, z1, skip='d', bev=-1); s.floor(x0, z0, x1, z1, h)
    s.meta.setdefault('nograss', []).append([x0, z0, x1, z1])


def stripe(s, x0, z0, x1, z1, c='#d8d4c8', y=.035, dash=0, gap=0):
    s.m('marking', c)
    if not dash: return flat(s, x0, z0, x1, z1, y)
    alongx = (x1 - x0) > (z1 - z0); a, b = (x0, x1) if alongx else (z0, z1)
    while a < b:
        e = min(b, a + dash)
        flat(s, a, z0, e, z1, y) if alongx else flat(s, x0, a, x1, e, y); a = e + gap


def dumpster(m, c='#2a5a3a'):
    with fine(m):
        m.m('paint', c); m.extrude_x([(-.7, .15), (.6, .15), (.75, 1.2), (-.7, 1.4)], -1, 1)
        m.m('plastic', '#1a1a1a')
        for sx in (-.5, .5):
            with m.at(sx, 1.31, .02, rx=.137): m.cbox(0, 0, 0, .98, .05, 1.5)
        m.m('paint', c)
        for sx in (-1, 1): m.cbox(sx * 1.06, .8, 0, .12, .2, 1.0)
        for i in range(5): m.beam((-.8 + i * .4, .2, .62), (-.8 + i * .4, 1.15, .76), .06, .04)
        m.m('rubber', '#151515')
        for sx in (-.8, .8):
            for sz in (-.5, .45): m.ball(sx, .08, sz, .08, 6)
