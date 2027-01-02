"""Desk hardware, books and media wearing the shared `gear` atlas. Each stands on the origin facing +Z.
Everything here shares one material, so a whole room of it costs one draw call."""
import math, random
from kit import SURF, PI, E
from gearlayout import uv, spine, swatch, R as RECTS

BODY = {'amp': 'charcoal', 'vcr': 'black', 'server': 'charcoal', 'server2': 'beige2', 'modem': 'beige', 'deck': 'black', 'switch': 'navy', 'tuner': 'grey', 'scope': 'grey'}
FRONTS = ['amp', 'vcr', 'server', 'server2', 'modem', 'deck', 'switch', 'tuner']


def mat(): return SURF('gear', 'gear', finish=dict(imperfect=0.3, weather=0.25, wear=0.1))


def block(b, x, y, z, w, h, d, col='black', front=None, top=None, side=None, back=None, bottom=False, left=None):
    """Box standing on y with atlas faces. Faces are UV rects; the rest take the swatch `col`."""
    s = swatch(col) if isinstance(col, str) else col; x0, x1, y0, y1, z0, z1 = x - w / 2, x + w / 2, y, y + h, z - d / 2, z + d / 2; m = mat()
    b.quad(m, (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1), front or s)
    b.quad(m, (x1, y0, z0), (x0, y0, z0), (x0, y1, z0), (x1, y1, z0), back or s)
    b.quad(m, (x1, y0, z1), (x1, y0, z0), (x1, y1, z0), (x1, y1, z1), side or s)
    b.quad(m, (x0, y0, z0), (x0, y0, z1), (x0, y1, z1), (x0, y1, z0), left or side or s)
    b.quad(m, (x0, y1, z1), (x1, y1, z1), (x1, y1, z0), (x0, y1, z0), top or s)
    if bottom: b.quad(m, (x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1), s)


def keyboard(b, dark=False):
    col = swatch('black' if dark else 'beige'); m = mat(); w, d = 0.23, 0.08
    a, c, e, f = (-w, 0.018, d), (w, 0.018, d), (w, 0.036, -d), (-w, 0.036, -d)
    b.quad(m, a, c, e, f, uv('keys2' if dark else 'keys'))
    b.quad(m, (-w, 0, d), (w, 0, d), c, a, col); b.quad(m, (w, 0, -d), (-w, 0, -d), f, e, col)
    b.quad(m, (w, 0, d), (w, 0, -d), e, c, col); b.quad(m, (-w, 0, -d), (-w, 0, d), a, f, col)


def unit(b, kind='amp', w=0.43, d=0.3, h=None, led=False):
    """A piece of rack or hi-fi gear. Returns its height."""
    _, _, pw, ph = RECTS[kind]; h = h or w * ph / pw
    block(b, 0, 0, 0, w, h, d, BODY[kind], front=uv(kind), top=None)
    if kind in ('amp', 'server', 'server2'): b.flat(mat(), 0, h + 0.001, -d * 0.1, w * 0.5, d * 0.5, uv('vent'))
    if led: b.box(E('led_g', '#30ff60', 4), w * 0.4, h * 0.5, d / 2 + 0.002, 0.008, 0.006, 0.003)
    return h


def pile(b, g, n=3, w=0.42, kinds=FRONTS):
    y = 0
    for _ in range(n):
        k = g.choice(kinds); ww = w * (g.uniform(0.55, 0.7) if k in ('modem', 'deck', 'switch', 'tuner', 'scope') else g.uniform(0.95, 1.02))
        with b.at(g.uniform(-0.02, 0.02), y, g.uniform(-0.02, 0.02), g.uniform(-0.06, 0.06)): y += unit(b, k, ww, min(0.32, ww * 0.75))
    return y


def tower(b, dark=False, h=0.45):
    block(b, 0, 0, 0, 0.2, h, 0.45, 'black' if dark else 'beige', front=uv('tower2' if dark else 'tower'), back=uv('fan', (0, 0, 1, 1)))


def book(b, i, t=0.035, h=0.24, d=0.17):
    """Upright book, spine toward +Z."""
    sp = spine(i); cov = (sp[0] + (sp[2] - sp[0]) * 0.3, sp[1] + 0.02, sp[0] + (sp[2] - sp[0]) * 0.6, sp[1] + 0.04)
    block(b, 0, 0, 0, t, h, d, cov, front=sp, top=uv('edges'), back=uv('edges'))


def shelfrow(b, g, w, h=0.25, d=0.18, gaps=0.08):
    """A row of books along X, with the odd leaning one and small gaps."""
    x = -w / 2
    while x < w / 2 - 0.06:
        t = g.uniform(0.022, 0.055); hh = h * g.uniform(0.78, 1.05); i = g.randrange(24)
        if g.random() < gaps:
            if x < w / 2 - 0.2:
                with b.at(x + 0.09, 0.005, 0, rz=0.35): book(b, i, t, hh, d)
                x += 0.14
            else: x += 0.06
            continue
        with b.at(x + t / 2, 0, g.uniform(-0.012, 0.012)): book(b, i, t * 0.97, hh, d * g.uniform(0.85, 1.05))
        x += t


def lying(b, g, w=0.2, h=0.035, d=0.26, cover=None):
    i = g.randrange(24); sp = spine(i); cov = (sp[0] + (sp[2] - sp[0]) * 0.3, sp[1] + 0.02, sp[0] + (sp[2] - sp[0]) * 0.6, sp[1] + 0.04)
    # spine runs along the left edge
    with b.at(-w / 2, h / 2, 0, rz=-PI / 2):
        m = mat(); e = uv('edges', (0, 0, 1, 0.5))
        b.quad(m, (-h / 2, 0, d / 2), (h / 2, 0, d / 2), (h / 2, w, d / 2), (-h / 2, w, d / 2), e)
        b.quad(m, (h / 2, 0, -d / 2), (-h / 2, 0, -d / 2), (-h / 2, w, -d / 2), (h / 2, w, -d / 2), e)
        b.quad(m, (-h / 2, w, d / 2), (h / 2, w, d / 2), (h / 2, w, -d / 2), (-h / 2, w, -d / 2), e)
        b.quad(m, (-h / 2, 0, -d / 2), (h / 2, 0, -d / 2), (h / 2, 0, d / 2), (-h / 2, 0, d / 2), sp)
    b.flat(mat(), 0, h, 0, w, d, uv(cover or f'cover{g.randrange(4)}'))


def books(b, g, n=4, w=0.2, d=0.26):
    y = 0
    for _ in range(n):
        h = g.uniform(0.02, 0.05)
        with b.at(g.uniform(-0.015, 0.015), y, g.uniform(-0.015, 0.015), g.uniform(-0.25, 0.25)): lying(b, g, w * g.uniform(0.85, 1.05), h, d * g.uniform(0.85, 1.05))
        y += h
    return y


def disk(b, g, y=0):
    i = g.randrange(4); block(b, 0, y, 0, 0.09, 0.0035, 0.093, ['black', 'blue', 'red', 'grey'][i], top=uv(f'disk{i}'))


def disks(b, g, n=5):
    for i in range(n):
        with b.at(g.uniform(-0.01, 0.01), i * 0.0036, g.uniform(-0.01, 0.01), g.uniform(-0.4, 0.4)): disk(b, g)


def jewels(b, g, n=5):
    for i in range(n):
        with b.at(g.uniform(-0.008, 0.008), i * 0.0105, g.uniform(-0.008, 0.008), g.uniform(-0.3, 0.3)): block(b, 0, 0, 0, 0.142, 0.0102, 0.125, 'charcoal', top=uv(g.choice(['jewel', 'jewel2'])))


def cd(b, y=0.001):
    u0, v0, u1, v1 = uv('cd'); n = 14; r = 0.06
    V = [(0, y, 0)] + [(math.cos(-2 * PI * i / n) * r, y, math.sin(-2 * PI * i / n) * r) for i in range(n)]
    U = [((u0 + u1) / 2 + (p[0] / r) * (u1 - u0) / 2, (v0 + v1) / 2 - (p[2] / r) * (v1 - v0) / 2) for p in V]
    b.add(mat(), V, [(0, i + 1, (i + 1) % n + 1) for i in range(n)], False, U)


def tape(b): block(b, 0, 0, 0, 0.1, 0.012, 0.064, 'black', top=uv('tape'))
def board(b, w=0.24, d=0.2): block(b, 0, 0, 0, w, 0.004, d, 'pcb', top=uv('pcb'))
def strip(b): block(b, 0, 0, 0, 0.3, 0.035, 0.06, 'beige', top=uv('strip'))
def pizza(b, s=0.4): block(b, 0, 0, 0, s, 0.045, s, 'tan', top=uv('pizza'))


def ream(b, g, n=6, h=0.06):
    """A loose heap of printouts."""
    for i in range(n):
        with b.at(g.uniform(-0.01, 0.01), i * h / n, g.uniform(-0.01, 0.01), g.uniform(-0.12, 0.12)): block(b, 0, 0, 0, 0.21, h / n, 0.28, 'paper', top=uv('page'), side=uv('edges', (0, 0, 1, 0.2)), front=uv('edges', (0, 0, 1, 0.2)))


def openbook(b):
    m = mat(); u0, v0, u1, v1 = uv('page')
    for s in (-1, 1):
        def f(u, v, s=s):
            k = u if s > 0 else 1 - u
            return (s * k * 0.15, 0.012 + 0.022 * math.sin(min(1, k * 1.3) * 2.2) , (0.5 - v) * 0.21)
        V, U, F = [], [], []
        for j in range(2):
            for i in range(7): V.append(f(i / 6, j)); U.append((u0 + (u1 - u0) * i / 6, v0 + (v1 - v0) * j))
        F = [(i, i + 1, i + 8, i + 7) for i in range(6)]
        b.add(m, V, F, True, U)
        block(b, s * 0.078, 0, 0, 0.156, 0.012, 0.215, 'paper')


def wire(b, g, pts, m, r=0.004, n=6, k=4):
    """A cable through control points, smoothed."""
    from mathutils import Vector
    P = [Vector(p) for p in pts]; P = [P[0] + (P[0] - P[1])] + P + [P[-1] + (P[-1] - P[-2])]; out = []
    for i in range(1, len(P) - 2):
        a, c, d, e = P[i - 1], P[i], P[i + 1], P[i + 2]
        for j in range(n):
            t = j / n; out.append(0.5 * ((2 * c) + (-a + d) * t + (2 * a - 5 * c + 4 * d - e) * t * t + (-a + 3 * c - 3 * d + e) * t ** 3))
    out.append(P[-2]); b.tube(m, [tuple(p) for p in out], r, k)


def crt(b, P, w=0.4, scr=None, body=None, suv=(0, 0, 1, 1), dark=False):
    """A fuller CRT than props.crt, with the same screen placement: recessed bezel, chin controls, vented shell."""
    import props as pr
    body = body or (P['black'] if dark else P['beige']); h = w * 0.85; y0 = 0.05; cy = y0 + h * 0.54; sw, shh = w * 0.8, h * 0.74
    b.lathe(body, [(w * 0.3, 0), (w * 0.3, 0.015), (w * 0.26, 0.025), (w * 0.12, 0.03), (w * 0.12, 0.06)], 0, 0, -0.1, 14)
    # bezel ring around a recessed tube
    t = (w - sw) / 2; zb, zf = -0.07, 0.018
    b.bx(body, -w / 2, y0, zb, w / 2, cy - shh / 2, zf, 0.004); b.bx(body, -w / 2, cy + shh / 2, zb, w / 2, y0 + h, zf, 0.004)
    for s in (-1, 1): b.bx(body, s * w / 2, cy - shh / 2, zb, s * sw / 2, cy + shh / 2, zf, -1, skip='yY')
    b.bx(P['black'], -sw / 2, cy - shh / 2, zb, sw / 2, cy + shh / 2, 0.0, -1)
    if not dark: b.panel(mat(), 0, (y0 + cy - shh / 2) / 2, zf + 0.001, w * 0.8, min(w * 0.1, (cy - shh / 2 - y0) * 0.8), uv('chin'))
    else: b.box(E('led_g', '#30ff60', 4), w * 0.36, y0 + 0.02, zf, 0.008, 0.006, 0.004)
    def ring(k, z, dy=0, c=0.12):
        hw, hh, m = w / 2 * k, h / 2 * k, y0 + h / 2 + dy; e = min(hw, hh) * c * 2
        return [(-hw + e, m - hh, z), (hw - e, m - hh, z), (hw, m - hh + e, z), (hw, m + hh - e, z), (hw - e, m + hh, z), (-hw + e, m + hh, z), (-hw, m + hh - e, z), (-hw, m - hh + e, z)]
    R_ = [ring(0.4, -w * 0.95, -0.03, 0.25), ring(0.46, -w * 0.9, -0.03, 0.2), ring(0.72, -w * 0.5, -0.01), ring(0.97, -0.16, 0, 0.05), ring(0.99, zb, 0, 0.04)]
    b.loft(body, R_, smooth=False)
    if not dark:
        m = mat(); A, B_ = R_[2], R_[3]
        for i, j in ((4, 5), (2, 3), (6, 7)):
            q = [A[i], A[j], B_[j], B_[i]]
            cen = [sum(p[k] for p in q) / 4 for k in range(3)]
            nrm = {4: (0, 1, -0.5), 2: (1, 0, -0.5), 6: (-1, 0, -0.5)}[i]
            q = [tuple(cen[k] + (p[k] - cen[k]) * 0.7 + nrm[k] * 0.003 for k in range(3)) for p in q]
            b.quad(m, *q, uv('vent'))
    b.grid(scr or P['screen'], 6, 4, lambda u, v: ((u - 0.5) * sw, cy + (v - 0.5) * shh, 0.004 + 0.012 * math.sin(u * PI) * math.sin(v * PI)))
    if suv != (0, 0, 1, 1): pr._remap(b, 35, suv)
    return (0, cy, 0.02)
