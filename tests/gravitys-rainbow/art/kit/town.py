# Architecture of the period: sash windows, panelled doors, terraces, shopfronts, ruins, roofs and distant city.
#   from town import *
# Most pieces are drawn in the current wall frame (x right, y up, z out of the wall).
import math, random
import numpy as np
from tk import *
from more import api, LK, lc, lots, two, far, centre, facing, bounds, sideext, slope, vaultprof
from arch import Wall, winmat, edges, tiles, heightat, shelves, _spans, PROF
import art, pics, kit, tex, surf, bl

PROF.update({
    'cornice': [(0, -0.5), (0.04, -0.48), (0.05, -0.4), (0.1, -0.36), (0.12, -0.3), (0.3, -0.24), (0.32, -0.12), (0.38, -0.08), (0.4, 0), (0, 0.04)],
    'string': [(0, -0.1), (0.05, -0.08), (0.08, -0.04), (0.08, 0.04), (0, 0.08)],
    'sill': [(0, -0.12), (0.06, -0.1), (0.1, -0.08), (0.1, 0), (0, 0.03)],
    'hood': [(0, -0.16), (0.05, -0.14), (0.06, -0.1), (0.16, -0.07), (0.18, 0), (0, 0.05)],
    'plinth': [(0.06, 0), (0.06, 0.4), (0, 0.46)],
})

STONE = Mat('render', '#b8b0a0')
CREAM = paint('#cfc6b0', 0.55)
BLACKIRON = iron('#1e1e20', 0.55)
DARK = Mat('plain', '#0c0b0a', 0.9)


def bx(s, mat, x0, y0, z0, x1, y1, z1, skip='z'):
    """A plain box without its back face."""
    return s.box(mat, x0, y0, z0, x1, y1, z1, 0, skip=skip)


def q4(s, mat, a, b, c, d, uv=None):
    """Any four-cornered face, counter-clockwise."""
    P = A([a, b, c, d]); n = norm(np.cross(P[1] - P[0], P[2] - P[0])); N = np.tile(n, (4, 1))
    return s.add(mat, Mesh(P, N, boxuv(P, N) if uv is None else A(uv), [(0, 1, 2), (0, 2, 3)]))


def t3(s, mat, a, b, c):
    P = A([a, b, c]); n = norm(np.cross(P[1] - P[0], P[2] - P[0])); N = np.tile(n, (3, 1))
    return s.add(mat, Mesh(P, N, boxuv(P, N), [(0, 1, 2)]))


# ------------------------------------------------------------------ windows and doors
def glint(s, on=False, c='#ffc890', e=1.2, room=None):
    """Material and UVs for what lies behind a pane."""
    if on: return winmat(c, e, room if room is not None else s.R.choice(['parlour', 'lace', 'blind', 'kitchen', 'study', 'hall', 'attic']), 1)
    i = art.ROOM.get(room, room) if room is not None else s.R.randrange(16)
    return art.M('rooms', getattr(s, 'glintc', '#4a5058'), r=0.1), art.sub(i, 4, 4, 0.02)


@api
def sash(s, x, y0, w, h, d=0.14, frame=None, cols=2, rows=4, on=False, c='#ffc890', e=1.2, room=None, stone=None, head='flat', cheap=False, tape=False, pane=None, light=0, sill=True):
    """A sash window sitting `d` deep in an opening of the current wall."""
    frame = M(frame) if frame else CREAM; stone = M(stone) if stone else STONE; z = -d; t = 0.06
    if pane is None:
        m, uv = glint(s, on, c, e, room); s.panel(m, x, y0 + h / 2, z - 0.03, w, h, 0, uv)
    elif pane is not False: s.quad(pane, (x - w / 2, y0, z - 0.02), (w, 0, 0), (0, h, 0))
    x0, x1, y1 = x - w / 2, x + w / 2, y0 + h
    if cheap:
        for (a, b, cc, dd) in ((x0, y0, x0 + t, y1), (x1 - t, y0, x1, y1), (x0, y0, x1, y0 + t), (x0, y1 - t, x1, y1), (x0, y0 + h / 2 - 0.03, x1, y0 + h / 2 + 0.03), (x - 0.015, y0, x + 0.015, y1)):
            s.quad(frame, (a, b, z), (cc - a, 0, 0), (0, dd - b, 0))
        if sill: bx(s, stone, x0 - 0.06, y0 - 0.1, -d, x1 + 0.06, y0, 0.08)
        if head: s.quad(stone, (x0 - 0.08, y1, 0.01), (w + 0.16, 0, 0), (0, 0.22, 0))
        return
    sk = 'z' if pane is None else ''
    bx(s, frame, x0, y0, z - 0.04, x0 + t, y1, z + 0.03, sk); bx(s, frame, x1 - t, y0, z - 0.04, x1, y1, z + 0.03, sk)
    bx(s, frame, x0 + t, y0, z - 0.04, x1 - t, y0 + 0.08, z + 0.01, sk + 'xX'); bx(s, frame, x0 + t, y1 - t, z - 0.04, x1 - t, y1, z + 0.03, sk + 'xX')
    bx(s, frame, x0 + t, y0 + h / 2 - 0.025, z - 0.04, x1 - t, y0 + h / 2 + 0.025, z + 0.03, sk + 'xX')
    for i in range(1, cols): px = x0 + w * i / cols; bx(s, frame, px - 0.014, y0 + 0.08, z - 0.03, px + 0.014, y1 - t, z + 0.005, sk + 'yY')
    for j in range(1, rows):
        if j * 2 == rows: continue
        py = y0 + h * j / rows; bx(s, frame, x0 + t, py - 0.014, z - 0.03, x1 - t, py + 0.014, z + 0.005, sk + 'xX')
    if tape: s.panel(art.M('tape', mode='cut'), x, y0 + h / 2, z - 0.015, w - 0.1, h - 0.1)
    if sill: s.trim(stone, 'sill', x0 - 0.07, x1 + 0.07, y0); bx(s, stone, x0, y0 - 0.02, -d, x1, y0 + 0.005, 0.0, 'zy')
    if head == 'flat': bx(s, stone, x0 - 0.1, y1, 0, x1 + 0.1, y1 + 0.24, 0.025)
    elif head == 'brick': bx(s, Mat('rbrick3'), x0 - 0.12, y1, 0, x1 + 0.12, y1 + 0.3, 0.015); bx(s, stone, x - 0.09, y1 - 0.03, 0, x + 0.09, y1 + 0.34, 0.05)
    elif head in ('hood', 'ped', 'arch'):
        for sx in (-1, 1): bx(s, stone, x + sx * w / 2, y0, 0, x + sx * (w / 2 + 0.13), y1, 0.04, 'zy')
        bx(s, stone, x0 - 0.13, y1, 0, x1 + 0.13, y1 + 0.2, 0.04)
        if head == 'hood':
            s.trim(stone, 'hood', x0 - 0.2, x1 + 0.2, y1 + 0.34, 0.02)
            for sx in (-1, 1): bx(s, stone, x + sx * (w / 2 + 0.1) - 0.05, y1 - 0.15, 0, x + sx * (w / 2 + 0.1) + 0.05, y1 + 0.2, 0.14)
        elif head == 'ped':
            s.trim(stone, 'hood', x0 - 0.22, x1 + 0.22, y1 + 0.32, 0.02)
            s.ext(stone, [(x0 - 0.22, y1 + 0.34), (x1 + 0.22, y1 + 0.34), (x, y1 + 0.34 + w * 0.28)], 0.16, caps='t')
        else:
            s.ext(stone, list(arc(w / 2 + 0.16, 0, PI, 10, x, y1 + 0.2)) + list(arc(w / 2 - 0.02, PI, 0, 10, x, y1 + 0.2)), 0.08, caps='t')
    if light and on: s.alight((x, y0 + h / 2, 0.2), w, h, (0, -0.2, 1), c, light * LK / max(w * h, 0.2))


@api
def shutters(s, x, y0, w, h, c='#3e5a48', closed=False):
    m = paint(c, 0.6); sw = w / 2
    for sx in (-1, 1):
        a = x + (sx * sw / 2 if closed else sx * (w / 2 + sw / 2 + 0.04))
        bx(s, m, a - sw / 2, y0, 0.03, a + sw / 2, y0 + h, 0.07)
        for k in (0.08, 0.54): s.panel(art.M('vent', c), a, y0 + h * (k + 0.19), 0.073, sw - 0.14, h * 0.38)


@api
def frontdoor(s, x, w=1.0, h=2.2, y0=0.0, c='#1e2a24', d=0.2, frame=None, stone=None, fan=True, on=False, num=None, hood=True, steps=0, light=0):
    """A panelled street door in an opening (w wide, from y0 to y0+h+0.5 with a fanlight)."""
    frame = M(frame) if frame else CREAM; stone = M(stone) if stone else STONE; m = paint(c, 0.35); z = -d
    s.quad(m, (x - w / 2, y0, z), (w, 0, 0), (0, h, 0))
    pw = (w - 0.36) / 2
    for i in range(2):
        a = x - w / 2 + 0.12 + i * (pw + 0.12)
        for (p, q) in ((0.25, 0.85), (1.1, h - 0.5), (h - 0.4, h - 0.12)): s.box(m, a, y0 + p, z, a + pw, y0 + q, z + 0.02, 0.015, skip='z')
    s.ball(brass(), x + w / 2 - 0.12, y0 + 1.0, z + 0.05, 0.035, 8); bx(s, brass(), x - 0.14, y0 + 0.95, z, x + 0.14, y0 + 1.02, z + 0.015)
    bx(s, brass(), x - 0.03, y0 + 1.45, z, x + 0.03, y0 + 1.6, z + 0.03)
    for sx in (-1, 1): bx(s, frame, x + sx * w / 2, y0, z, x + sx * (w / 2 - 0.05), y0 + h, z + 0.06)
    top = y0 + h
    if fan:
        bx(s, frame, x - w / 2, top, z, x + w / 2, top + 0.06, z + 0.06)
        gm, uv = glint(s, on, '#ffc890', 1.5, 'hall'); s.panel(gm, x, top + 0.28, z, w, 0.44, 0, uv)
        for a in (0.6, 1.57, 2.5): s.beam(frame, (x, top + 0.06, z + 0.02), (x + math.cos(a) * w * 0.5, top + 0.06 + math.sin(a) * 0.44, z + 0.02), 0.02, 0.02, 0)
        top += 0.5
        if light and on: s.lamp(x, top - 0.25, 0.4, 2600, light, r=6)
    if num: s.sign(str(num), x, y0 + 1.75, 0.12, z=z + 0.02, fg='#d8b860', bg=c, e=0, d=0, f='serif', border=False)
    if hood:
        for sx in (-1, 1):
            bx(s, stone, x + sx * w / 2, 0, 0, x + sx * (w / 2 + 0.22), top + 0.1, 0.08, 'zy'); bx(s, stone, x + sx * (w / 2 + 0.12) - 0.07, top - 0.3, 0.05, x + sx * (w / 2 + 0.12) + 0.07, top + 0.1, 0.24)
        bx(s, stone, x - w / 2 - 0.22, top, 0, x + w / 2 + 0.22, top + 0.25, 0.08); s.trim(stone, 'hood', x - w / 2 - 0.32, x + w / 2 + 0.32, top + 0.42, 0.1, 1.3)
    for i in range(steps):
        s.box(stone, x - w / 2 - 0.15, 0, -d, x + w / 2 + 0.15, y0 * (steps - i) / steps, 0.3 * (i + 1), 0.01, skip='yz')


@api
def pdoor(s, x, w=0.95, h=2.1, c='#5a4030', frame=None, double=False, num=None):
    """An interior panelled door with a round knob."""
    m = M(c) if not isinstance(c, str) or not c.startswith('#') else paint(c, 0.4); f = M(frame) if frame else m
    s.rectframe(f, x, h / 2, w, h, 0.1, 0.05, bottom=False, bev=0.01); s.trim(f, 'hood', x - w / 2 - 0.14, x + w / 2 + 0.14, h + 0.2, 0, 0.6)
    n = 2 if double else 1; lw = w / n
    for k in range(n):
        a = x - w / 2 + k * lw; s.quad(m, (a, 0, 0.01), (lw, 0, 0), (0, h, 0)); cols = 2 if lw > 0.8 else 1; pw = (lw - 0.12 * (cols + 1)) / cols
        for i in range(cols):
            b = a + 0.12 + i * (pw + 0.12)
            for (p, q) in ((0.22, 0.9), (1.12, h - 0.14)): s.box(m, b, p, 0.01, b + pw, q, 0.03, 0.015, skip='z')
        hx = a + lw - 0.08 if k == 0 else a + 0.08; s.ball(brass(), hx, 1.0, 0.07, 0.03, 8); bx(s, brass(), hx - 0.025, 0.92, 0.01, hx + 0.025, 1.08, 0.02)
    if num: s.sign(str(num), x, h - 0.5, 0.12, z=0.035, fg='#e0d0a0', bg='#1a1a1a', e=0, d=0, f='serif')


@api
def doorway(s, x, w, h, d=0.3, frame=None, arched=False):
    """Architrave around an open doorway."""
    f = M(frame) if frame else wood('#4a3020')
    s.rectframe(f, x, h / 2, w, h, 0.12, 0.05, bottom=False, bev=0.012)
    if arched: s.trim(f, 'hood', x - w / 2 - 0.2, x + w / 2 + 0.2, h + 0.26, 0, 0.8)


@api
def shopfront(s, w, name, c='#23382c', fg='#d8b860', room='shop', on=True, e=1.3, light=4, h=3.6, f='serif', sub=None, awn=None, tape=False, door=0.0, lc_='#ffc890', blind=False):
    """A painted timber shopfront filling the current wall from -w/2 to w/2, up to h."""
    m = paint(c, 0.4); hw = w / 2; top = h - 0.85; d = 0.25
    for sx in (-1, 1):
        bx(s, m, sx * hw, 0, 0, sx * (hw - 0.3), h - 0.1, 0.12, 'zy'); bx(s, m.k(1.3), sx * (hw - 0.15) - 0.1, top - 0.1, 0.1, sx * (hw - 0.15) + 0.1, h - 0.05, 0.3)
        bx(s, m.k(0.8), sx * hw, 0, 0, sx * (hw - 0.32), 0.3, 0.15, 'zy')
    bx(s, m, -hw + 0.3, top, 0, hw - 0.3, h - 0.15, 0.14); s.trim(m, 'hood', -hw, hw, h, 0.1, 1.2)
    s.sign(name, 0, (top + h - 0.15) / 2, 0.5, z=0.14, fg=fg, bg=c, e=0, f=f, d=0, maxw=w - 0.9, sub=sub, border=False, wear=0.4)
    dw = 1.0; spans = [(-hw + 0.3, door - dw / 2), (door + dw / 2, hw - 0.3)]
    for a, b in spans:
        if b - a < 0.3: continue
        bx(s, m, a, 0, -d, b, 0.6, 0.02, 'zy'); s.box(m.k(1.2), a + 0.1, 0.12, 0.02, b - 0.1, 0.5, 0.04, 0.012, skip='z'); bx(s, m, a, 0.6, -d, b, 0.66, 0.06)
        gm, uv = glint(s, on, lc_, e, room); n = max(1, round((b - a) / 1.6))
        for i in range(n): s.panel(gm, a + (i + 0.5) * (b - a) / n, (0.66 + top) / 2, -d, (b - a) / n, top - 0.66, 0, uv)
        for i in range(n + 1): px = a + i * (b - a) / n; bx(s, m, px - 0.04, 0.66, -d, px + 0.04, top, -d + 0.08)
        bx(s, m, a, top - 0.55, -d, b, top - 0.48, -d + 0.08)
        for i in range(1, n * 3): px = a + i * (b - a) / (n * 3); bx(s, m, px - 0.015, top - 0.5, -d, px + 0.015, top, -d + 0.05)
        if tape: s.panel(art.M('tape', mode='cut'), (a + b) / 2, (0.66 + top - 0.5) / 2, -d + 0.02, b - a - 0.1, top - 1.3)
        if light and on: s.alight(((a + b) / 2, 1.7, 0.3), b - a, 1.8, (0, -0.25, 1), lc_, light * (b - a) / w * LK / ((b - a) * 1.8))
    # reveals and a recessed door
    for sx in (-1, 1):
        bx(s, m, sx * (hw - 0.3), 0.6, -d, sx * (hw - 0.26), top, 0.0, 'zyY'); bx(s, m, door + sx * dw / 2, 0, -0.8, door + sx * (dw / 2 + 0.06), top, -d, 'y')
    s.ceil(m, -hw + 0.3, -0.8, hw - 0.3, 0.1, top - 0.005); s.floor(Mat('checker'), door - dw / 2, -0.8, door + dw / 2, 0, 0.005)
    s.quad(m, (door - dw / 2, 0, -0.8), (dw, 0, 0), (0, top, 0)); gm, uv = glint(s, on, lc_, e, room); s.panel(gm, door, 1.6, -0.79, dw - 0.3, 1.1, 0, uv)
    bx(s, brass(), door + 0.3, 1.0, -0.8, door + 0.34, 1.4, -0.74)
    if awn: s.awning(0, top - 0.05, w - 0.7, 1.3, 0.6, awn, True)


@api
def hangsign(s, x, y, text, fg='#e0c070', bg='#2a1c14', w=0.9, h=0.7, f='serif', out=1.2):
    """A sign hanging from an iron bracket."""
    k = BLACKIRON; s.rod(k, (x, y, 0), (x, y, out), 0.02, 6); s.rod(k, (x, y - 0.5, 0), (x, y, out * 0.6), 0.012, 5)
    s.add(k, torus(0.12, 0.01, 12, 4), xf(x, y - 0.14, 0.14, rz=PI / 2))
    n, a = art.sign(text, fg, bg, f, ar=w / h, wear=0.5)
    with s.at(x, y - 0.12 - h / 2, out - w / 2 - 0.05, PI / 2):
        s.cc(wood('#2a1c14'), 0, 0, 0, w + 0.06, h + 0.06, 0.05, 0.01); s.panel(art.M(n), 0, 0, 0.028, w, h); s.panel(art.M(n), 0, 0, -0.028, w, h, PI)
        for o in (-0.3, 0.3): s.rod(k, (o * w, h / 2, 0), (o * w, h / 2 + 0.12, 0), 0.008, 4)


@api
def walllamp(s, x, y, c=2500, i=6, out=0.6, r=14, **k):
    """A lantern on a wall bracket."""
    m = BLACKIRON; s.tube(m, spline([(x, y - 0.3, 0), (x, y + 0.05, out * 0.3), (x, y + 0.1, out)], 4), 0.018, 6); bx(s, m, x - 0.06, y - 0.4, 0, x + 0.06, y - 0.2, 0.03)
    lantern(s, x, y - 0.35, out, c, i, r, **k)


def lantern(s, x, y, z, c=2500, i=6, r=14, on=True, **k):
    m = BLACKIRON; g = lampglow(lc(c), 5) if on and i else glass('#8090a0', 0.3)
    s.lathe(g, x, y, z, [(0.09, 0), (0.16, 0.36)], 4, a0=PI / 4, a1=PI / 4 + TAU, angle=10); s.lathe(m, x, y + 0.36, z, [(0.2, 0), (0.2, 0.03), (0.05, 0.16), (0, 0.24)], 4, a0=PI / 4, a1=PI / 4 + TAU, angle=10)
    s.lathe(m, x, y - 0.08, z, [(0, 0), (0.1, 0.08)], 4, a0=PI / 4, a1=PI / 4 + TAU, angle=10)
    for j in range(4): a = j * PI / 2 + PI / 4; s.rod(m, (x + math.sin(a) * 0.09, y, z + math.cos(a) * 0.09), (x + math.sin(a) * 0.16, y + 0.36, z + math.cos(a) * 0.16), 0.01, 4, caps=False)
    if on and i: return s.lamp(x, y + 0.15, z, c, i, r=r, rad=0.1, **k)


@api
def gaslamp(s, x, z, h=3.6, c=2500, i=8, r=16, on=True, **k):
    m = BLACKIRON; s.lathe(m, x, 0, z, [(0.17, 0), (0.17, 0.12), (0.12, 0.2), (0.1, 0.8), (0.13, 0.85), (0.07, 1.0), (0.05, h - 0.2), (0.08, h - 0.15), (0.04, h)], 10)
    s.rod(m, (x - 0.3, h - 0.35, z), (x + 0.3, h - 0.35, z), 0.015, 5)
    return lantern(s, x, h + 0.06, z, c, i, r, on, **k)


@api
def drainpipe(s, x, h, z=0.08):
    s.rod(BLACKIRON, (x, 0, z), (x, h, z), 0.045, 6, caps=False); bx(s, BLACKIRON, x - 0.12, h - 0.3, 0, x + 0.12, h, z + 0.1)
    for y in np.arange(1.5, h - 0.5, 2.0): bx(s, BLACKIRON, x - 0.08, y, 0, x + 0.08, y + 0.04, z + 0.05)


@api
def ironrail(s, a, b, h=1.1, y=0.0, gap=0.14, cheap=False):
    """Spear-topped railings between floor points."""
    a, b = A(a), A(b); L = float(np.linalg.norm(b - a)); m = BLACKIRON; P = lambda t, yy: (a[0] + (b[0] - a[0]) * t, y + yy, a[1] + (b[1] - a[1]) * t)
    if cheap: s.add(Mat('bars', '#303030'), quad(P(0, 0), A(P(1, 0)) - A(P(0, 0)), (0, h, 0))); return
    for yy in (0.12, h - 0.12): s.beam(m, P(0, yy), P(1, yy), 0.03, 0.03, 0)
    n = max(1, int(L / gap)); bar = rbox(0.02, h, 0.02, 0, skip='y')
    for i in range(n + 1): s.add(m, bar, T(*P(i / n, h / 2)))


# ------------------------------------------------------------------ roofs
@api
def pitched(s, mat, w, d, y, rise, over=0.3, end=None, along='x', t=0.12):
    """A gabled roof over the rectangle x in [-w/2,w/2], z in [-d,0] of the current frame. Ridge along x."""
    if along == 'z':
        with s.at(0, 0, -d / 2, PI / 2), s.at(0, 0, w / 2): return s.pitched(mat, d, w, y, rise, over, end, 'x', t)
    mat = M(mat); hw = w / 2 + over * 0.5; k = rise / (d / 2); zf, zb, zm = over, -d - over, -d / 2; ye = y - over * k; yr = y + rise; L = math.hypot(d / 2 + over, rise + over * k)
    uv = [(0, 0), (2 * hw, 0), (2 * hw, L), (0, L)]
    q4(s, mat, (-hw, ye, zf), (hw, ye, zf), (hw, yr, zm), (-hw, yr, zm), uv); q4(s, mat, (hw, ye, zb), (-hw, ye, zb), (-hw, yr, zm), (hw, yr, zm), uv)
    if t:
        u = wood('#2a2420'); q4(s, u, (hw, ye - t, zf), (-hw, ye - t, zf), (-hw, yr - t, zm), (hw, yr - t, zm)); q4(s, u, (-hw, ye - t, zb), (hw, ye - t, zb), (hw, yr - t, zm), (-hw, yr - t, zm))
        s.quad(u, (-hw, ye - t, zf), (2 * hw, 0, 0), (0, t, 0)); s.quad(u, (hw, ye - t, zb), (-2 * hw, 0, 0), (0, t, 0))
        bx(s, mat.k(0.7) if mat.c != (1, 1, 1) else Mat('lead', '#808080'), -hw, yr - 0.05, zm - 0.1, hw, yr + 0.08, zm + 0.1, 'y')
    if end is not None:
        e = M(end); t3(s, e, (w / 2, y, 0), (w / 2, y, -d), (w / 2, yr, zm)); t3(s, e, (-w / 2, y, -d), (-w / 2, y, 0), (-w / 2, yr, zm))


@api
def chimstack(s, x, y, z, w=1.6, h=1.8, mat='stock', pots=3, ry=0.0, cheap=False):
    mat = M(mat)
    with s.at(x, y, z, ry):
        bx(s, mat, -w / 2, -1, -0.35, w / 2, h, 0.35, 'y'); bx(s, mat, -w / 2 - 0.07, h - 0.25, -0.42, w / 2 + 0.07, h - 0.1, 0.42, '')
        for i in range(pots):
            px = (i - (pots - 1) / 2) * (w / pots); ph = 0.4 + 0.15 * ((i * 7 + int(x)) % 3) / 2
            s.cyl(Mat('paint', '#8a5038' if i % 2 else '#9a7a58', 0.8), px, h, 0, 0.13, ph, 5 if cheap else 10, r2=0.1, caps='t' if cheap else '')
            if not cheap: s.cyl(Mat('paint', '#8a5038', 0.8), px, h + ph - 0.08, 0, 0.14, 0.06, 10, caps=''); s.add(DARK, disc(0.1, 8), T(px, h + ph - 0.02, 0))


@api
def dormer(s, x, y, z, mat, roof, on=False, w=1.3):
    with s.at(x, y, z):
        bx(s, M(mat), -w / 2, -0.5, -2, w / 2, 1.5, 0, 'y'); s.pitched(roof, w, 2.2, 1.5, 0.6, 0.12, mat, 'z', 0)
        gm, uv = glint(s, on); s.panel(gm, 0, 0.75, 0.01, w - 0.4, 1.1, 0, uv); bx(s, CREAM, -0.03, 0.2, 0, 0.03, 1.3, 0.04)


# ------------------------------------------------------------------ houses
STYLES = {
    'london': dict(walls=[Mat('stock'), Mat('stock2'), Mat('stock', '#c8b8a8'), Mat('sootbrick')], ground=Mat('render', '#b0a898'), trim=Mat('render', '#a8a090'), frame=paint('#c8c0ac', 0.55),
                   doors=['#1a2420', '#3a1414', '#141c2c', '#1c1c1c'], roof='slates', top='parapet', head='flat', fl=3.2, bay=2.6, win=(1.1, 1.9), cols=2, rows=4),
    'georgian': dict(walls=[Mat('rbrick3'), Mat('stock2')], ground=None, trim=Mat('render', '#c8c0b0'), frame=paint('#d8d0c0', 0.5), doors=['#14241c', '#101820'], roof='slates', top='parapet', head='brick', fl=3.4, bay=2.5, win=(1.15, 2.1), cols=3, rows=4),
    'stucco': dict(walls=[Mat('render', '#c8c0b0'), Mat('render', '#b8b0a4')], ground=Mat('render', '#b8b0a4'), trim=Mat('render', '#d0c8b8'), frame=paint('#d8d0c0', 0.5), doors=['#101820', '#2a1010'], roof='slates', top='parapet', head='hood', fl=3.5, bay=2.8, win=(1.2, 2.2), cols=2, rows=2),
    'swiss': dict(walls=[Mat('render', '#c8b898'), Mat('render', '#a8b0a8'), Mat('render', '#c0a090'), Mat('ochre'), Mat('render', '#b8b8b0')], ground=Mat('sandblocks', '#c0b8a8'), trim=Mat('render', '#8a8478'), frame=paint('#c8c0b0', 0.5),
                  doors=['#3a2a1c', '#2a3a30'], roof='oldtile', top='eaves', head='flat', fl=3.0, bay=2.3, win=(1.0, 1.6), cols=2, rows=4, shutter=['#3e5a48', '#5a2a24', '#4a5460'], rise=0.9),
    'berlin': dict(walls=[Mat('scarred'), Mat('scarred2'), Mat('wornplaster'), Mat('cracked')], ground=Mat('scarred3'), trim=Mat('render', '#8a8278'), frame=paint('#6a645a', 0.7), doors=['#2a2018'], roof='slates2', top='cornice', head='hood', fl=3.8, bay=3.0, win=(1.3, 2.3), cols=2, rows=2),
    'belle': dict(walls=[Mat('render', '#e8dcc0'), Mat('render', '#e0c8a0')], ground=Mat('portland'), trim=Mat('render', '#f0e8d8'), frame=paint('#e8e4d8', 0.45), doors=['#3a4a40'], roof='pantile', top='cornice', head='arch', fl=4.0, bay=3.4, win=(1.5, 2.7), cols=2, rows=4, shutter=['#6a8a80', '#7a90a0']),
}


@api
def house(s, x, z, ry, w, floors=3, style='london', D=9.0, y=0.0, on=0.15, near=True, wall=None, ground=None, shop=None, door=None, top=None, sides='', light=0, seed=None, tape=0.0, roof=None, chimneys=True, c='#ffc890', e=1.2, **o):
    """One town house whose front is centred on (x, z) facing ry. `shop` is a dict for shopfront or a callable(s, w, gh).
    sides: 'lr' draws exposed party walls. Returns the height of the eaves."""
    st = dict(STYLES[style]); st.update(o); R = random.Random(seed if seed is not None else (round(x * 10), round(z * 10)).__repr__())
    wall = M(wall) if wall else R.choice(st['walls']); gm = M(ground) if ground else (st['ground'] if ground is None else None); gm = gm or wall
    trim, frame = M(st['trim']), M(st['frame']); fl = st['fl']; gh = st.get('gh', fl + 0.4); H = gh + (floors - 1) * fl; top = top or st['top']; roof = M(roof or st['roof'])
    nb = max(1, round(w / st['bay'])); bw = w / nb; ww, wh = min(st['win'][0], bw - 0.7), st['win'][1]; d = 0.16 if near else 0.1
    bays = [-w / 2 + (i + 0.5) * bw for i in range(nb)]; cheap = not near
    with s.at(x, y, z, ry):
        # upper floors
        holes = []
        for f in range(1, floors):
            hh = wh * (1.1 if f == 1 else 1.0 if f < floors - 1 or floors < 4 else 0.85); y0 = gh + (f - 1) * fl + 0.75
            for b in bays: holes.append((b, y0, ww, hh, f))
        s.wallface(wall, -w / 2, w / 2, gh, H, [h[:4] for h in holes], d)
        for (b, y0, _, hh, f) in holes:
            lit = R.random() < on; head = st['head']
            if head == 'hood' and f > 1: head = 'flat'
            if head == 'hood' and f == 1 and style == 'stucco': head = 'ped'
            s.sash(b, y0, ww, hh, d, frame, st['cols'], st['rows'], lit, c, e, stone=trim, head=head, cheap=cheap, tape=R.random() < tape)
            if st.get('shutter') and near and bw - ww > ww * 0.9: s.shutters(b, y0, ww, hh, R.choice(st['shutter']) if 'sc' not in st else st['sc'], R.random() < 0.2)
            elif st.get('shutter') and near: s.shutters(b, y0, ww * 0.8, hh, st.setdefault('sc', R.choice(st['shutter'])))
            if near and R.random() < 0.3: s.decal('drip', b + R.uniform(-0.3, 0.3), y0 - 0.7, 0.6, 1.2, a=0.5)
        # ground floor
        if shop:
            if callable(shop): shop(s, w, gh)
            else: s.shopfront(w, h=gh, **shop)
        else:
            di = (0 if R.random() < 0.5 else nb - 1) if door is None else door
            ghs = [(b, 0.9, ww, min(wh, gh - 1.5)) for i, b in enumerate(bays) if i != di]
            dh = [(bays[di], 0.3, 1.05, 2.7)] if di is not None and di >= 0 else []
            s.wallface(gm, -w / 2, w / 2, 0, gh, ghs + dh, 0.2)
            for (b, y0, _, hh) in ghs: s.sash(b, y0, ww, hh, 0.2, frame, st['cols'], st['rows'], R.random() < on, c, e, stone=trim, head=st['head'] if st['head'] != 'arch' else 'flat', cheap=cheap, tape=R.random() < tape, light=light)
            if dh:
                if near: s.frontdoor(bays[di], 1.05, 2.2, 0.3, R.choice(st['doors']), 0.2, frame, trim, on=R.random() < on * 2, num=R.randint(2, 98), steps=2, light=light * 0.4)
                else: s.quad(paint(R.choice(st['doors'])), (bays[di] - 0.52, 0, -0.2), (1.05, 0, 0), (0, 3, 0))
            if near: s.trim(trim, 'plinth', -w / 2, w / 2, 0)
        if near:
            s.trim(trim, 'string', -w / 2, w / 2, gh + 0.05)
            if R.random() < 0.7: s.drainpipe(w / 2 - 0.12, H)
            if R.random() < 0.6: s.decal(R.choice(['leak', 'leak2', 'soot']), R.uniform(-w / 4, w / 4), H - 1.0, min(w, 4), 2, a=0.5)
        else: bx(s, trim, -w / 2, gh, 0, w / 2, gh + 0.15, 0.06)
        # top
        rise = D / 2 * st.get('rise', 0.6)
        if top == 'parapet':
            if near: s.trim(trim, 'cornice', -w / 2, w / 2, H, 0, 0.8)
            else: bx(s, trim, -w / 2, H - 0.35, 0, w / 2, H, 0.25)
            bx(s, wall, -w / 2, H, -0.3, w / 2, H + 0.8, 0, 'y'); bx(s, trim, -w / 2, H + 0.8, -0.35, w / 2, H + 0.9, 0.05, 'y')
            with s.at(0, 0, -0.4): s.pitched(roof, w, D - 0.6, H, rise * 0.8, 0, wall, t=0)
        elif top == 'cornice':
            if near: s.trim(trim, 'cornice', -w / 2, w / 2, H, 0, 1.4)
            else: bx(s, trim, -w / 2, H - 0.5, 0, w / 2, H, 0.5)
            s.pitched(roof, w, D, H, rise, 0.4, wall, t=0)
            if near:
                for b in bays[::2]: s.dormer(b, H + 0.5, -1.0, wall, roof, R.random() < on)
        elif top == 'eaves':
            s.pitched(roof, w, D, H, rise, 0.8, wall, t=0.15 if near else 0)
            if near:
                for b in np.arange(-w / 2 + 0.4, w / 2, 1.2): s.beam(wood('#3a2a1c'), (b, H - 0.1, 0), (b, H - 0.1 - 0.7 * rise / (D / 2), 0.7), 0.1, 0.12, 0)
        elif top == 'gable':
            s.pitched(roof, w, D, H, w * 0.55, 0.4, wall, 'z', 0.15 if near else 0)
            gm2, uv = glint(s, R.random() < on); s.panel(gm2, 0, H + w * 0.18, 0.02, 0.8, 1.1, 0, uv)
        elif top == 'flat': s.floor(Mat('bitumen'), -w / 2, -D, w / 2, 0, H)
        if chimneys and top != 'flat': s.chimstack(w / 2 - 0.4 if R.random() < 0.5 else -w / 2 + 0.4, H + rise * 0.5, -D / 2, 1.8, rise * 0.5 + 1.2, wall if wall.tex in ('stock', 'stock2', 'sootbrick', 'rbrick3') else 'rbrick', 3, PI / 2, cheap)
        if 'l' in sides: s.wallq(wall, -w / 2, -D, -w / 2, 0, 0, H)
        if 'r' in sides: s.wallq(wall, w / 2, 0, w / 2, -D, 0, H)
        if 'b' in sides: s.wallq(wall, w / 2, -D, -w / 2, -D, 0, H)
    return H


@api
def terrace(s, a, b, floors=(3, 4), style='london', wmin=5, wmax=7.5, special=None, **o):
    """A row of houses from floor point a to b, fronts facing the right-hand side of travel a->b seen from above... i.e. facing (-dz, dx)."""
    a, b = A(a), A(b); L = float(np.linalg.norm(b - a)); u = (b - a) / L; ry = math.atan2(-u[1], u[0])
    out = []
    for (cz, w, m) in lots(s.R, L, 0, [(L - p, ww) for p, ww in (special or {})], wmin, wmax):
        p = a + u * cz; pos = L - cz
        k = dict(o); fl = s.R.randint(*floors) if isinstance(floors, tuple) else floors
        if m is not None: k.update(next(v for (pp, ww), v in special.items() if abs(pp - pos) < 1e-6)); fl = k.pop('floors', fl)
        out.append((p, w, s.house(p[0], p[1], ry, w, fl, style, **k)))
    return out


# ------------------------------------------------------------------ ruins
def jag(R, x0, x1, h0, h1, n=10, amp=0.6, step=0.0):
    """A broken skyline: a wandering line that fails in courses."""
    ph = [R.uniform(0, 6) for _ in range(3)]; pts = []; L = x1 - x0; x = x0; off = 0.0; q = step or 0.15
    while x < x1 - 0.05:
        t = (x - x0) / L; off = max(-amp, min(amp, off * 0.8 + R.uniform(-amp, amp) * 0.6))
        y = h0 + (h1 - h0) * t + (amp * (0.6 * math.sin(x * 0.7 + ph[0]) + 0.4 * math.sin(x * 1.9 + ph[1])) + off * 0.6) * min(1, t * 8, (1 - t) * 8)
        y = round(y / q) * q
        if pts and abs(y - pts[-1][1]) > 1e-6: pts.append((x, pts[-1][1]))
        pts.append((x, y)); x += R.uniform(0.2, 0.7)
    pts.append((x1, pts[-1][1] if pts else h1))
    out = [pts[0]]
    for i in range(1, len(pts) - 1):
        a, b, c = out[-1], pts[i], pts[i + 1]
        if not (a[1] == b[1] == c[1]): out.append(b)
    return out + [pts[-1]]


@api
def ruinwall(s, mat, x0, x1, h0, h1=None, t=0.4, holes=(), amp=0.8, z=0.0, inner=None, seed=None):
    """A broken wall with thickness in the current frame; its top runs raggedly from h0 to h1."""
    R = random.Random(seed if seed is not None else s.R.random()); mat = M(mat); h1 = h0 if h1 is None else h1
    n = max(3, int((x1 - x0) / 0.5)); top = jag(R, x0, x1, h0, h1, n, amp)
    top = [(px, max(0.3, py)) for px, py in top]
    def lim(px): return float(np.interp(px, [p[0] for p in top], [p[1] for p in top]))
    hs = []
    for cx, y0, w, h in holes:
        lo = min(lim(v) for v in np.linspace(cx - w / 2 - 0.3, cx + w / 2 + 0.3, 8))
        if y0 + h < lo - 0.3 and y0 > 0.05: hs.append([(cx - w / 2, y0), (cx + w / 2, y0), (cx + w / 2, y0 + h), (cx - w / 2, y0 + h)])
    out = [(x0, 0), (x1, 0)] + top[::-1]
    s.ext(mat, out, t, z0=z - t, holes=hs)
    if inner is not None: s.add(M(inner), cap(out, z - t - 0.01, hs, True))
    return top


@api
def ruin(s, x, z, ry, w, floors=4, D=10, style='berlin', keep=0.6, wall=None, inner='wp_damask2', seed=None, near=True, fl=None):
    """The hollow shell of a bombed house."""
    st = STYLES[style]; R = random.Random(seed if seed is not None else s.R.random()); wall = M(wall) if wall else R.choice(st['walls']); fl = fl or st['fl']; H = floors * fl
    nb = max(1, round(w / st['bay'])); bw = w / nb; ww, wh = st['win']
    holes = [(-w / 2 + (i + 0.5) * bw, f * fl + 0.9, ww, wh) for f in range(floors) for i in range(nb)]
    a, b = H * R.uniform(keep, 1.0), H * R.uniform(keep * 0.5, 1.0)
    with s.at(x, 0, z, ry):
        top = s.ruinwall(wall, -w / 2, w / 2, a, b, 0.45, holes, 1.0, inner=inner, seed=R.random())
        with s.at(-w / 2, 0, 0, -PI / 2): s.ruinwall(wall, -D, -0.45, H * R.uniform(0.3, 0.8), a, 0.4, (), 1.0, inner=inner, seed=R.random())
        with s.at(w / 2, 0, 0, PI / 2): s.ruinwall(wall, 0.45, D, b, H * R.uniform(0.3, 0.8), 0.4, (), 1.0, inner=inner, seed=R.random())
        with s.at(0, 0, -D, PI): s.ruinwall(wall, -w / 2, w / 2, H * R.uniform(0.4, 0.9), H * R.uniform(0.3, 0.7), 0.4, holes[:nb * 2], 1.2, inner=inner, seed=R.random())
        lim = lambda px: float(np.interp(px, [p[0] for p in top], [p[1] for p in top]))
        for f in range(1, floors):
            y = f * fl
            if y > min(a, b) - 0.5: break
            # a surviving strip of floor and charred joists
            dd = R.uniform(1.5, 4); s.box(Mat('boards2', '#807060'), -w / 2 + 0.4, y, -0.45 - dd, w / 2 - 0.4 - R.uniform(0, w * 0.4), y + 0.2, -0.45, 0)
            if near:
                for i in range(int(w / 0.8)):
                    px = -w / 2 + 0.8 + i * 0.8
                    if px < w / 2 - 0.5 and R.random() < 0.6: s.beam(wood('#2a221c'), (px, y + 0.1, -0.45 - dd), (px + R.uniform(-0.3, 0.3), y - R.uniform(0, 1.5), -0.45 - dd - R.uniform(1, 3)), 0.08, 0.2, 0)
                s.trim(st['trim'], 'string', -w / 2, w / 2, y)
        if near:
            for cx, y0, _, hh in holes:
                if y0 + hh < lim(cx) - 1.2:
                    s.trim(st['trim'], 'sill', cx - ww / 2 - 0.07, cx + ww / 2 + 0.07, y0)
                    if R.random() < 0.6: s.decal('soot', cx, y0 + hh + 0.5, ww * 1.4, 1.2, a=0.8, rot=PI)
                    if R.random() < 0.4: bx(s, st['trim'], cx - ww / 2 - 0.1, y0 + hh, 0, cx + ww / 2 + 0.1, y0 + hh + 0.25, 0.05)
                    if R.random() < 0.3: s.beam(wood('#2a221c'), (cx - ww / 2, y0 + 0.2, -0.2), (cx + ww / 2, y0 + hh * 0.7, -0.2), 0.06, 0.06, 0)
        s.mound(0, -D / 2, w * 0.45, D * 0.4, R.uniform(1.5, 3), n=8)


@api
def mound(s, x, z, rx, rz, h, mat='rubble', n=12, y=0.0, seed=None, lit='vl'):
    seed = s.R.randrange(999) if seed is None else seed
    u, v = np.meshgrid(np.linspace(0, TAU, n * 2 + 1), np.linspace(0, 1, n // 2 + 2))
    X, Z = x + np.cos(u) * v * rx, z + np.sin(u) * v * rz; nz_ = noise2(X * 0.5, Z * 0.5, seed)
    Y = y + h * np.clip(1 - v, 0, 1) ** 1.2 * (0.5 + nz_) - 0.08
    return s.add(M(mat), grid(np.stack([X, Y, Z], -1), np.stack([X, -Z], -1), flip=True), lit=lit)


@api
def bricks(s, x0, z0, x1, z1, n=60, f=None, mats=('rbrick', 'stock', 'brokenplaster'), k=1.0, lod=1):
    """Loose bricks and lumps over the ground."""
    R = s.R; b = rbox(0.22, 0.07, 0.11, 0, skip='y'); ms = [M(m) for m in mats]
    with s.mode(lod=lod):
        for _ in range(n):
            x, z = R.uniform(x0, x1), R.uniform(z0, z1); q = k * R.choice([1, 1, 1, 0.6, 1.5])
            s.add(R.choice(ms), b, xf(x, (f(x, z) if f else 0) + 0.03 * q, z, R.uniform(0, 6), R.uniform(-0.25, 0.25), R.uniform(-0.25, 0.25), q))


@api
def joist(s, a, b, w=0.08, h=0.22, c='#4a3a2c'): s.beam(wood(c), a, b, w, h, 0.006)


# ------------------------------------------------------------------ distance
@api
def cityblock(s, x, z, w, d, h, y=0.0, ry=0.0, mat='far_brick', roof='slates', rise=None, chim=True):
    """A cheap distant building."""
    mat = M(mat); rise = min(w, d) * 0.3 if rise is None else rise
    with s.at(x, y, z, ry), s.at(0, 0, d / 2):
        bx(s, mat, -w / 2, 0, -d, w / 2, h, 0, 'y' if rise else 'y')
        if rise: s.pitched(roof, w, d, h, rise, 0.2, mat, t=0)
        if chim and rise:
            for sx in (-0.3, 0.3): bx(s, Mat('paint', '#4a3c34', 0.9), sx * w - 0.5, h, -d / 2 - 1, sx * w + 0.5, h + rise + 1.5, -d / 2 + 1, 'y')


@api
def cityscape(s, cx, cz, r0, r1, n, y=-20, h=(10, 18), mats=('far_brick', 'far_dark', 'far_stone'), roofs=('slates', 'slates2'), ok=None, a0=0.0, a1=TAU, w=(14, 40), d=(9, 14), grid_=0.3, lmk=0.03, seed=1):
    R = random.Random(seed); P = []
    with s.mode(lmk=lmk, lit='lm'):
        for _ in range(n * 5):
            if len(P) >= n: break
            a = R.uniform(a0, a1); r = math.sqrt(R.uniform(r0 * r0, r1 * r1)); x, z = cx + math.sin(a) * r, cz + math.cos(a) * r
            ww, dd = R.uniform(*w), R.uniform(*d)
            if ok and not ok(x, z): continue
            if any(math.hypot(x - p, z - q) < (ww + o) * 0.45 for p, q, o in P): continue
            P.append((x, z, ww)); s.cityblock(x, z, ww, dd, R.uniform(*h), y, grid_ + R.choice([0, PI / 2]) + R.uniform(-0.05, 0.05), R.choice(mats), R.choice(roofs), chim=r < r0 + (r1 - r0) * 0.4)
    return P


@api
def spire(s, x, z, h=50, y=0.0, mat=None, w=7):
    m = M(mat) if mat else Mat('portland', '#a09890'); t = h * 0.55
    bx(s, m, x - w / 2, y, z - w / 2, x + w / 2, y + t, z + w / 2, 'y'); bx(s, m, x - w / 2 - 0.3, y + t - 0.6, z - w / 2 - 0.3, x + w / 2 + 0.3, y + t, z + w / 2 + 0.3, '')
    s.lathe(m, x, y + t, z, [(w * 0.42, 0), (w * 0.42, h * 0.1), (w * 0.36, h * 0.1), (0.2, h * 0.45), (0, h * 0.45)], 8, angle=20)
    for sx in (-1, 1):
        for sz in (-1, 1): s.cyl(m, x + sx * w * 0.45, y + t, z + sz * w * 0.45, 0.5, 4, 4, r2=0.01, caps='')


@api
def dome(s, x, z, r=15, y=0.0, mat=None, cap_=None):
    m = M(mat) if mat else Mat('portland', '#b0a898'); c = M(cap_) if cap_ else Mat('lead', '#9098a0')
    bx(s, m, x - r * 1.6, y, z - r * 3, x + r * 1.6, y + r * 1.6, z + r * 3, 'y')
    s.cyl(m, x, y + r * 1.6, z, r * 1.05, r * 0.9, 20, caps='t'); s.cyl(m, x, y + r * 2.5, z, r * 0.9, r * 0.4, 20, caps='')
    s.lathe(c, x, y + r * 2.9, z, [(r * 0.92 * math.cos(a), r * 1.1 * math.sin(a)) for a in np.linspace(0, 1.4, 8)], 20)
    s.lathe(m, x, y + r * 3.95, z, [(r * 0.16, 0), (r * 0.14, r * 0.4), (r * 0.05, r * 0.6), (0, r * 0.8)], 8)


@api
def smokestack(s, x, z, h=80, y=0.0, r=4, mat=None):
    m = M(mat) if mat else Mat('rbrick', '#a09088'); s.cyl(m, x, y, z, r, h, 10, r2=r * 0.6, caps=''); s.cyl(m, x, y + h - 3, z, r * 0.7, 2, 10)


# ------------------------------------------------------------------ interiors
@api
def room(s, x0, z0, x1, z1, h=3.2, floor='boards', wall='plaster', ceil=None, holes=None, depth=0.3, **k):
    """A rectangular room. holes: {'n'|'s'|'e'|'w': [(world x or z, y0, w, h)]}. Returns walls by side."""
    holes = holes or {}; ceil = ceil or Mat('plaster', '#cfc8b8')
    if floor: s.floor(M(floor), x0, z0, x1, z1)
    if ceil is not False: s.ceil(M(ceil), x0, z0, x1, z1, h)
    cx, cz = (x0 + x1) / 2, (z0 + z1) / 2; W = {}
    for side, (x, z, ry, L) in dict(n=(cx, z0, S_, x1 - x0), s=(cx, z1, N_, x1 - x0), w=(x0, cz, E_, z1 - z0), e=(x1, cz, W_, z1 - z0)).items():
        w = Wall(s, x, z, ry, L, h); hs = []
        for (p, y0, ww, hh) in holes.get(side, ()):
            lx = w.local(p, z)[0] if side in 'ns' else w.local(x, p)[0]; hs.append((lx, y0, ww, hh)); w.take(lx, ww + 0.3)
        w.holes = hs; w.skipped = False; w.side = side
        o = dict(wall=wall); o.update({a: (v.get(side, v.get('*')) if isinstance(v, dict) else v) for a, v in k.items()})
        if isinstance(wall, dict): o['wall'] = wall.get(side, wall.get('*'))
        if o['wall'] is not None: s.dresswall(w, hs=hs, depth=depth, **o)
        else: w.skipped = True
        W[side] = w
    s.h = h; s.walls = getattr(s, 'walls', []) + list(W.values())
    return W


def lx(w, p):
    """Local x on wall w of a world coordinate along it."""
    return w.local(p, w.z)[0] if abs(math.sin(w.ry)) < 0.5 else w.local(w.x, p)[0]


@api
def passage(s, x0, z0, x1, z1, h=2.6, floor='boards', wall='plaster', along='x', **k):
    """A short corridor open at both ends."""
    skip = 'we' if along == 'x' else 'ns'
    return s.room(x0, z0, x1, z1, h, floor, {c: (None if c in skip else wall) for c in 'nswe'}, **k)


@api
def inwin(s, x, y0, w, h, d=0.3, frame=None, cols=2, rows=4, light=5, c='#b8c8e0', drape_=None, dtex='velvet', tape=False, pane=None, dh=None):
    """A real window seen from inside, in an opening cut `d` deep."""
    frame = M(frame) if frame else CREAM
    s.sash(x, y0, w, h, d * 0.6, frame, cols, rows, pane=pane if pane is not None else glass('#a0b0c0', 0.1), sill=False, head=None, tape=tape)
    s.box(frame, x - w / 2 - 0.08, y0 - 0.04, -d * 0.6, x + w / 2 + 0.08, y0 + 0.01, 0.06, 0.008)
    s.rectframe(frame, x, y0 + h / 2, w, h, 0.08, 0.03, bottom=False)
    if light: s.wash((x, y0 + h / 2, 0.25), w, h, (0, -0.25, 1), c, light)
    if drape_: s.drapes(x, w, dh or min(s.h - 0.1, y0 + h + 0.35), drape_, dtex)


@api
def casing(s, x0, z0, x1, z1, h, mat='stock', t=0.3, holes=None, roof=True, y=0.0):
    """The outside of a room built with `room`, so that it reads as a building and keeps light out."""
    holes = holes or {}; cx, cz = (x0 + x1) / 2, (z0 + z1) / 2
    for side, (x, z, ry, L) in dict(n=(cx, z0 - t, N_, x1 - x0 + 2 * t), s=(cx, z1 + t, S_, x1 - x0 + 2 * t), w=(x0 - t, cz, W_, z1 - z0 + 2 * t), e=(x1 + t, cz, E_, z1 - z0 + 2 * t)).items():
        w = Wall(s, x, z, ry, L, h, y)
        hs = [((w.local(p, z)[0] if side in 'ns' else w.local(x, p)[0]), y0, ww, hh) for (p, y0, ww, hh) in holes.get(side, ())]
        with w: s.wallface(M(mat), -L / 2, L / 2, 0, h, hs)
    if roof: s.floor(Mat('bitumen') if roof is True else M(roof), x0 - t, z0 - t, x1 + t, z1 + t, y + h)


@api
def pinboard(s, x, y, w=1.4, h=1.0, n=14, thread=True, extra=()):
    """Cork board crowded with papers."""
    R = s.R; bx(s, Mat('cork'), x - w / 2, y - h / 2, 0, x + w / 2, y + h / 2, 0.02); s.rectframe(wood('#5a3c24'), x, y, w, h, 0.04, 0.04)
    pts = []
    for i in range(n):
        px, py = x + R.uniform(-w / 2 + 0.15, w / 2 - 0.15), y + R.uniform(-h / 2 + 0.18, h / 2 - 0.18); k = R.uniform(0.8, 1.2)
        with s.at(px, py, 0.024 + i * 0.0015, rz=R.uniform(-0.12, 0.12)):
            if i < len(extra): s.panel(art.M(extra[i]), 0, 0, 0, 0.3 * art.aspect(extra[i]), 0.3)
            else: s.panel(art.M('docs'), 0, 0, 0, 0.2 * k, 0.26 * k, 0, art.sub(R.randrange(16)))
        pts.append((px, py + 0.1, 0.05 + i * 0.001))
    if thread:
        for a, b in zip(pts, pts[1:7]): s.rod(Mat('paint', '#a01810', 0.7), a, b, 0.003, 3, caps=False)


@api
def pins(s, x, y, w, h, n=40, z=0.02, cols=('#c02020', '#e0c020', '#2060c0', '#30a040', '#e0e0e0'), clusters=5):
    R = s.R; C = [(R.uniform(-0.4, 0.4) * w, R.uniform(-0.4, 0.4) * h) for _ in range(clusters)]; b = sphere(0.012, 6, 4)
    for _ in range(n):
        cx, cy = R.choice(C); px, py = np.clip(cx + R.gauss(0, w * 0.08), -w / 2, w / 2), np.clip(cy + R.gauss(0, h * 0.08), -h / 2, h / 2)
        s.add(Mat('ceramic', R.choice(cols)), b, T(x + px, y + py, z + 0.01))


@api
def paper(s, name, x, y, z, w=0.21, ry=0.0, h=None, tilt=0.0):
    """A sheet lying flat."""
    h = h or w / art.aspect(name); s.add(art.M(name), quad((-w / 2, 0, h / 2), (w, 0, 0), (0, 0, -h), uv=(0, 0, 1, 1)), xf(x, y + 0.004, z, ry, tilt))


@api
def item(s, mark, name, x, y, z, ry=0.0, up=0.1, **k):
    """Place the object that stands for an item mark and move the mark onto it."""
    it = s.put(name, x, y, z, ry, **k) if name else None
    s.setmark(mark, x, y + up, z); return it


@api
def establish(s, title, pos, at, fov=55):
    s.cfg['extra'].setdefault('cams', {})[title] = dict(pos=r3(pos), at=r3(at), fov=fov)


@api
def keyon(s, mark, side=1.0, c=3200, i=2.0, dist=2.2, h=2.4, cone=50, **k):
    """A soft key for whoever stands at `mark`, from the front and to one side."""
    x, z, yaw = s.mk(mark); a = yaw + side * 0.8
    return s.key((x + math.sin(a) * dist, h, z + math.cos(a) * dist), (x, 1.5, z), c, i, cone, **k)


@api
def solid(s, name, x, z, ry=0.0, y=0.0, **k): return s.put(name, x, y, z, ry, solid=True, **k)


@api
def ontop(s, it, name, fx=0.0, fz=0.0, ry=0.0, **k):
    """Stand a piece on top of another."""
    p = s.surface(it, fx, fz); M0 = s.M; s.M = np.eye(4)
    try: return s.put(name, p[0], p[1], p[2], ry, **k)
    finally: s.M = M0


def done(s):
    import sys
    return s.save(build=sys.argv[1] if len(sys.argv) > 1 else None)


@api
def frontage(s, a, b, specials=(), wmin=5.0, wmax=7.5, floors=(3, 4), style='london', **o):
    """Houses along the line from a to b (axis aligned), fronts on the side (-dz, dx).
    specials: [(world coordinate along the line, width, kwargs)]; kwargs may hold skip=True or fn(x, z, ry, w)."""
    a, b = A(a), A(b); L = float(np.linalg.norm(b - a)); u = (b - a) / L; ry = math.atan2(-u[1], u[0]); ax = 0 if abs(u[0]) > 0.5 else 1
    marks = [(float((c - a[ax]) * u[ax]), w) for c, w, _ in specials]; out = []
    for t, w, m in lots(s.R, L, 0, marks, wmin, wmax):
        p = a + u * t; k = dict(o)
        if m is not None: k.update(specials[marks.index(m)][2])
        if k.pop('skip', False): continue
        fn = k.pop('fn', None)
        if fn: fn(float(p[0]), float(p[1]), ry, w); continue
        fl = k.pop('floors', None) or (s.R.randint(*floors) if isinstance(floors, tuple) else floors)
        out.append((p, w, s.house(float(p[0]), float(p[1]), ry, w, fl, k.pop('style', style), **k)))
    return out


@api
def shellruin(s, x, z, ry, w, floors=5, D=11, wall='scarred', trim=None, inner='wornplaster', seed=None, fl=3.7, near=True, keep=0.7):
    """A gutted city block: storeys of window bays, some standing to the cornice and some sheared away."""
    R = random.Random(seed if seed is not None else s.R.random()); wall = M(wall); trim = M(trim) if trim else Mat('render', '#8a8278'); inner = M(inner)
    nb = max(2, round(w / 3.0)); bw = w / nb; ww, wh = 1.3, 2.2; t = 0.5
    # surviving height per bay, in storeys, wandering
    lv = [R.uniform(keep * 0.6, 1.15) * floors]
    for i in range(1, nb): lv.append(min(floors, max(0.6, lv[-1] + R.uniform(-1.6, 1.6))))
    lv = [min(floors, v) for v in lv]
    char = wood('#2a221c')
    with s.at(x, 0, z, ry):
        for i in range(nb):
            x0 = -w / 2 + i * bw; x1 = x0 + bw; cx = x0 + bw / 2; top = lv[i] * fl; full = int(lv[i] + 1e-6)
            for f in range(full):
                y0 = f * fl; sill = 0.0 if f == 0 and i == nb // 2 else 0.9; hh = wh + (0.9 if sill == 0 else 0)
                a, b = cx - ww / 2, cx + ww / 2
                for (p, q, r_, u) in ((x0, y0, a, y0 + fl), (b, y0, x1, y0 + fl), (a, y0, b, y0 + sill), (a, y0 + sill + hh, b, y0 + fl)):
                    if u - q > 0.01:
                        s.box(wall, p, q, -t, r_, u, 0, 0, skip='z' + ('x' if p == x0 and i else '') + ('X' if r_ == x1 and i < nb - 1 else '') + 'y')
                        s.quad(inner, (r_, q, -t), (p - r_, 0, 0), (0, u - q, 0))
                if near:
                    s.trim(trim, 'sill', a - 0.08, b + 0.08, y0 + sill) if sill else None
                    if f == 1: s.trim(trim, 'hood', a - 0.2, b + 0.2, y0 + sill + hh + 0.3, 0, 1.3); bx(s, trim, a - 0.12, y0 + sill + hh, 0, b + 0.12, y0 + sill + hh + 0.15, 0.05)
                    elif f > 1 and R.random() < 0.7: bx(s, trim, a - 0.1, y0 + sill + hh, 0, b + 0.1, y0 + sill + hh + 0.22, 0.05)
                    if R.random() < 0.55 and f < full - 0: s.decal('soot', cx, y0 + sill + hh + 0.6, ww * 1.6, 1.4, a=0.8, rot=PI)
                    r = R.random()
                    if r < 0.25: s.beam(char, (a, y0 + sill + 0.3, -0.25), (b, y0 + sill + hh * 0.8, -0.25), 0.07, 0.07, 0)
                    elif r < 0.5: bx(s, char, cx - 0.03, y0 + sill, -0.28, cx + 0.03, y0 + sill + hh, -0.22, ''); bx(s, char, a, y0 + sill + hh * 0.65, -0.28, b, y0 + sill + hh * 0.65 + 0.06, -0.22, '')
                    if f >= 1: s.trim(trim, 'string', x0, x1, y0, 0, 1.6 if f == 1 else 1)
                    if f == 1 and i % 3 == 1 and R.random() < 0.6:
                        s.box(trim, a - 0.4, y0 - 0.1, 0, b + 0.4, y0 + 0.08, 0.9, 0.02); s.ironrail((a - 0.35, 0.85), (b + 0.35, 0.85), 0.95, y0 + 0.08, cheap=True)
            if full >= floors:
                s.trim(trim, 'cornice', x0, x1, floors * fl, 0, 1.5) if near else bx(s, trim, x0, floors * fl - 0.5, 0, x1, floors * fl, 0.5)
            else:
                y0 = full * fl; rem = max(0.5, top - y0)
                with s.at(0, y0, 0):
                    if rem > 1.2:
                        s.ruinwall(wall, x0, cx - ww / 2, rem + 0.4, rem, t, (), 0.4, inner=inner, seed=R.random()); s.ruinwall(wall, cx + ww / 2, x1, rem * 0.8, rem + 0.2, t, (), 0.4, inner=inner, seed=R.random())
                        s.box(wall, cx - ww / 2, 0, -t, cx + ww / 2, 0.9, 0, 0, skip='y')
                    else: s.ruinwall(wall, x0, x1, rem + 0.3, rem, t, (), 0.35, inner=inner, seed=R.random())
            # floor slabs clinging to the facade
            for f in range(1, full + (0 if full >= floors else 1)):
                if R.random() < 0.6:
                    dd = R.uniform(1, 5); y = f * fl
                    s.slab(Mat('boards2', '#706050'), [(x0, -t), (x1, -t), (x1, -t - dd * R.uniform(0.5, 1)), (cx, -t - dd), (x0, -t - dd * R.uniform(0.4, 1))], 0.22, y - 0.1)
                    if near:
                        for k in range(3): px = x0 + 0.5 + k; s.beam(char, (px, y, -t - dd * 0.5), (px + R.uniform(-0.4, 0.4), y - R.uniform(0, 2.5), -t - dd - R.uniform(1, 3)), 0.08, 0.2, 0)
        H0, H1 = lv[0] * fl, lv[-1] * fl
        if not near:
            s.box(wall, -w / 2, 0, -D, -w / 2 + 0.4, H0 * 0.8, -t, 0, skip='y'); s.box(wall, w / 2 - 0.4, 0, -D, w / 2, H1 * 0.8, -t, 0, skip='y'); s.box(wall, -w / 2, 0, -D, w / 2, floors * fl * 0.6, -D + 0.4, 0, skip='y')
            return
        with s.at(-w / 2, 0, 0, -PI / 2): s.ruinwall(wall, -D, -t, H0 * R.uniform(0.4, 1), H0, 0.4, (), 1.2, inner=inner, seed=R.random())
        with s.at(w / 2, 0, 0, PI / 2): s.ruinwall(wall, t, D, H1, H1 * R.uniform(0.4, 1), 0.4, (), 1.2, inner=inner, seed=R.random())
        with s.at(0, 0, -D, PI): s.ruinwall(wall, -w / 2, w / 2, floors * fl * R.uniform(0.5, 1), floors * fl * R.uniform(0.4, 0.9), 0.4, [(-w / 2 + (i + 0.5) * bw, f * fl + 0.9, ww, wh) for f in range(1, floors) for i in range(nb)], 1.5, inner=inner, seed=R.random())
        # a cross wall and a chimney breast
        k = R.randrange(1, nb); px = -w / 2 + k * bw
        with s.at(px, 0, -t, PI / 2): s.ruinwall(inner, 0, D - 1, lv[k] * fl * 0.9, lv[k] * fl * 0.5, 0.3, [(3, 0.2, 1.2, 2.3), (5, fl + 0.2, 1.2, 2.3)], 0.8, seed=R.random())
        if near:
            ch = max(lv) * fl + R.uniform(1, 3); s.box(Mat('rbrick', '#908880'), px - 0.6, 0, -D * 0.6 - 0.5, px + 0.6, ch, -D * 0.6 + 0.5, 0, skip='y')
            for _ in range(3): s.decal(R.choice(['leak', 'leak2', 'crack1', 'soot']), R.uniform(-w / 3, w / 3), R.uniform(1, 3), 2.5, a=0.6)
        s.mound(0, -D / 2, w * 0.5, D * 0.45, R.uniform(2, 4), Mat('rubble', '#8a8078'), 8)
