"""Reusable architecture, furniture and clutter. Everything is built in the kit's current frame,
standing on y=0 and facing +Z unless noted."""
import math
import numpy as np
from kit import *


# ------------------------------------------------------------------ mouldings
def moulding(h=0.2, d=0.12, kind='crown'):
    """Profile [(out, up)] for sweeps along a wall; out is +x of the profile."""
    if kind == 'crown': p = [(0, 0), (0.25, 0), (0.3, 0.15), (0.45, 0.25), (0.6, 0.5), (0.85, 0.7), (1, 0.75), (1, 1), (0, 1)]
    elif kind == 'base': p = [(0, 0), (1, 0), (1, 0.6), (0.8, 0.75), (0.7, 0.9), (0.5, 1), (0, 1)]
    elif kind == 'band': p = [(0, 0), (0.6, 0), (1, 0.3), (1, 0.7), (0.6, 1), (0, 1)]
    elif kind == 'cap': p = [(-1, 0), (1, 0), (1.15, 0.3), (1.15, 0.8), (1, 1), (-1, 1), (-1.15, 0.8), (-1.15, 0.3), (-1, 0)]
    else: p = [(0, 0), (1, 0), (1, 1), (0, 1)]
    return [(a * d, b * h) for a, b in p]


def trim(k, path, h=0.2, d=0.12, kind='crown', closed=False):
    """Run a moulding along a path on a wall. The moulding projects to the right of travel."""
    k.sweep(moulding(h, d, kind), path, closed=closed)


def trim_x(k, x0, x1, y, z=0.0, h=0.2, d=0.12, kind='crown'):
    """Moulding along a wall in the XY plane, projecting toward +Z."""
    trim(k, [(x0, y, z), (x1, y, z)], h, d, kind)


def room_trim(k, x0, z0, x1, z1, y, h=0.2, d=0.1, kind='crown', gaps=()):
    """Moulding around the inside of a rectangular room. gaps: [(side, a, b)] skipped spans."""
    sides = {'n': ((x0, z0), (x1, z0)), 'e': ((x1, z0), (x1, z1)), 's': ((x1, z1), (x0, z1)), 'w': ((x0, z1), (x0, z0))}
    if not gaps:
        trim(k, [(x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1)], h, d, kind, closed=True); return
    for s, (a, b) in sides.items():
        ax = 0 if s in 'ns' else 1; lo, hi = sorted((a[ax], b[ax])); cuts = sorted((g[1], g[2]) for g in gaps if g[0] == s); spans, c = [], lo
        for g0, g1 in cuts:
            if g0 > c: spans.append((c, g0))
            c = max(c, g1)
        if c < hi: spans.append((c, hi))
        for u0, u1 in spans:
            if b[ax] < a[ax]: u0, u1 = u1, u0
            P = (lambda u: (u, y, a[1])) if ax == 0 else (lambda u: (a[0], y, u))
            trim(k, [P(u0), P(u1)], h, d, kind)


# ------------------------------------------------------------------ walls and openings
def wall(k, w, h, t=0.3, holes=(), x=0.0, y=0.0, seg=0):
    """Wall centred on x, front face at z=0, extending back to z=-t. holes: list of outlines in wall space."""
    outer = [(x - w / 2, y), (x + w / 2, y), (x + w / 2, y + h), (x - w / 2, y + h)]
    # Openings touching the floor are cut into the outline.
    notches = sorted([o for o in holes if min(p[1] for p in o) <= y + 1e-4], key=lambda o: o[0][0]); inner = [o for o in holes if min(p[1] for p in o) > y + 1e-4]
    if notches:
        outer = [(x - w / 2, y)]
        for o in notches: outer += [tuple(p) for p in o]
        outer += [(x + w / 2, y), (x + w / 2, y + h), (x - w / 2, y + h)]
    k.prism(outer, -t, 0, inner)


def opening(cx, y0, w, h, kind='round', n=10):
    return [(cx + px, py) for px, py in arch_pts(w, h, kind, n, y0)]


def window(k, cx, y0, w, h, kind='round', frame=('#e8dcc0', 'plaster'), glass=('#2a3440', 'window'), depth=0.15, bars=(2, 3), sill=True, fw=0.12, shutters=None, curtain=None, glow=False):
    o = opening(cx, y0, w, h, kind)
    if glass: 
        with k.use('lamp' if glow == 'lamp' else 'glow' if glow else glass[1], glass[0]): k.shape(o, -depth)
    with k.use(frame[1], frame[0]):
        k.frame(o, fw, -0.02, 0.06, b=0.015, closed=False)
        if sill: k.box(cx, y0 - 0.1, 0.04, w + fw * 2 + 0.16, 0.1, 0.24, b=0.02)
        top = y0 + h - (w / 2 if kind == 'round' else w * 0.6 if kind in ('gothic', 'ogee') else 0)
        nx, ny = bars
        for i in range(1, nx): k.box(cx - w / 2 + w * i / nx, y0, -depth + 0.02, 0.04, (h if i * 2 == nx else top - y0 + (h - (top - y0)) * 0.6) - 0.02, 0.04, b=0)
        for j in range(1, ny + 1):
            yy = y0 + (top - y0) * j / ny
            if yy < y0 + h - 0.05: k.box(cx, yy - 0.02, -depth + 0.02, w, 0.04, 0.04, b=0)
    if curtain:
        with k.use('fabric', curtain):
            k.drape(cx - w / 2, cx - w * 0.1, y0, y0 + h * 0.9, -depth + 0.06, 3, 0.03, rows=2, both=False); k.drape(cx + w * 0.1, cx + w / 2, y0, y0 + h * 0.9, -depth + 0.06, 3, 0.03, rows=2, both=False)
    if shutters:
        with k.use('boards', shutters):
            for s in (-1, 1):
                sx = cx + s * (w * 0.75 + fw); k.box(sx, y0, 0.04, w / 2, h * 0.85, 0.05, b=0.01)
                for j in range(6): k.box(sx, y0 + 0.15 + j * (h * 0.85 - 0.3) / 6, 0.07, w / 2 - 0.12, 0.04, 0.03, b=0)


def door_leaf(k, w, h, kind='flat', style='panel', c='#6a4428', fam='wood', metal='#c8a040', t=0.08):
    """A door leaf centred on x=0, standing on y=0."""
    o = arch_pts(w, h, kind)
    with k.use(fam if style != 'plank' else 'boards', c): k.prism(o, -t / 2, t / 2, b=0.012)
    body = h - (w / 2 if kind == 'round' else w * 0.6 if kind == 'gothic' else 0)
    for s in (1, -1):
        with k.at(yaw=0 if s > 0 else PI):
            if style == 'panel':
                cols = 2 if w > 0.9 else 1; rows = 3 if body > 2.2 else 2; pw = (w - 0.15 * (cols + 1)) / cols; ph = (body - 0.15 * (rows + 1)) / rows
                with k.use(fam, k.tint(c, 0.85)):
                    for i in range(cols):
                        for j in range(rows): k.box(-w / 2 + 0.15 + pw / 2 + i * (pw + 0.15), 0.15 + j * (ph + 0.15), t / 2, pw, ph, 0.03, b=0.012)
                if metal == '#c8a040' or metal == 'gold':
                    with k.use('gold', '#d8b050'):
                        for i in range(cols):
                            for j in range(rows): k.frame(rrect(pw + 0.04, ph + 0.04, 0.01, 1, -w / 2 + 0.15 + pw / 2 + i * (pw + 0.15), 0.15 + ph / 2 + j * (ph + 0.15)), 0.015, t / 2, t / 2 + 0.012, b=0)
            elif style == 'plank':
                with k.use('metal', '#3a3634'):
                    for yy in (0.25, 0.55, 0.85):
                        if yy * h < body: k.box(-w * 0.08, yy * h, t / 2, w * 0.8, 0.07, 0.02, b=0.005)
                with k.use('wood', k.tint(c, 0.8)):
                    for yy in (0.2, 0.7): k.box(0, yy * body, t / 2, w * 0.92, 0.14, 0.04, b=0.01)
            elif style == 'glass':
                with k.use('glass', '#a8c8e0'): k.box(0, 0.5, t / 2, w - 0.24, body - 0.65, 0.01, b=0)
            hx = (w / 2 - 0.12) * s
            with k.use('gold' if style == 'panel' else 'metal', '#d8b050' if metal in ('#c8a040', 'gold') else metal):
                if style == 'plank':
                    with k.at(hx - 0.08 * s, 1.1, t / 2 + 0.04, rx=PI / 2): k.torus(0, 0, 0, 0.09, 0.015, 12, 6)
                else: k.ball(hx, 1.05, t / 2 + 0.05, 0.04, n=8)


def column(k, x, z, h, r=0.3, y=0, n=16, style='classic'):
    if style == 'classic':
        k.box(x, y, z, r * 2.8, r * 0.5, r * 2.8, b=0.02)
        k.lathe([(r * 1.35, 0), (r * 1.35, r * 0.2), (r * 1.15, r * 0.35), (r * 1.2, r * 0.5), (r, r * 0.7), (r * 0.85, h - r * 1.6), (r * 1.0, h - r * 1.5), (r * 0.95, h - r * 1.4), (r * 1.4, h - r * 0.9)], x, y + r * 0.5, z, n)
        k.box(x, y + h - r * 0.4, z, r * 3, r * 0.4, r * 3, b=0.02)
    elif style == 'gothic':
        k.cyl(x, y, z, r, h, n=n)
        for i in range(4): a = i * PI / 2 + PI / 4; k.cyl(x + math.cos(a) * r, y, z + math.sin(a) * r, r * 0.35, h, n=8)
        k.lathe([(r * 1.7, 0), (r * 1.7, 0.3), (r * 1.3, 0.5)], x, y, z, 8); k.lathe([(r * 1.2, h - 0.6), (r * 1.8, h - 0.15), (r * 1.8, h), (0, h)], x, y, z, 8)
    else:
        k.box(x, y, z, r * 2, h, r * 2, b=0.03); k.box(x, y, z, r * 2.5, 0.4, r * 2.5, b=0.03); k.box(x, y + h - 0.3, z, r * 2.5, 0.3, r * 2.5, b=0.03)


def baluster(k, x, y, z, h=0.8, r=0.07, n=8):
    k.lathe([(r * 1.1, 0), (r * 1.1, h * 0.08), (r * 0.7, h * 0.12), (r * 1.25, h * 0.35), (r * 0.55, h * 0.7), (r * 0.8, h * 0.8), (r * 0.6, h * 0.86), (r * 1.1, h * 0.92), (r * 1.1, h)], x, y, z, n, hard=60)


def balustrade(k, a, b, h=1.0, gap=0.3, w=0.24, posts=3.0, n=8):
    a, b = V(a), V(b); L = np.linalg.norm(b - a); d = (b - a) / L; yaw = math.atan2(-d[2], d[0])
    with k.at(a, yaw=yaw):
        k.box(L / 2, 0, 0, L, 0.14, w, b=0.02); k.box(L / 2, h - 0.14, 0, L + 0.04, 0.14, w + 0.06, b=0.03)
        np_ = max(1, round(L / posts))
        for i in range(np_ + 1):
            px = L * i / np_; k.box(px, 0, 0, w + 0.1, h + 0.04, w + 0.1, b=0.02); k.box(px, h + 0.04, 0, w + 0.18, 0.07, w + 0.18, b=0.02)
        m = int(L / gap)
        for i in range(m):
            px = (i + 0.5) * L / m
            if min(abs(px - L * j / np_) for j in range(np_ + 1)) > w * 0.8: baluster(k, px, 0.14, 0, h - 0.28, w * 0.3, n)


def stairs(k, w, rise, run, n=None, x=0, y=0, z=0, solid=True):
    """Steps climbing toward -Z, starting at z (front edge)."""
    n = n or max(2, round(rise / 0.18)); sh, sd = rise / n, run / n
    for i in range(n):
        if solid: k.box(x, y, z - run + (run - i * sd) / 2, w, sh * (i + 1), run - i * sd, b=0.015)
        else: k.box(x, y + i * sh, z - i * sd - sd / 2, w, sh, sd, b=0.015)


def gable_roof(k, w, d, h, over=0.4, t=0.15, x=0, y=0, z=0, gable=None, sag=0.0):
    """Pitched roof with the ridge along X."""
    W, D = w / 2 + over, d / 2 + over; drop = h * over / (d / 2)
    for s in (1, -1):
        if sag:
            G = np.zeros((6, 9, 3))
            for i in range(6):
                for j in range(9):
                    u, v = j / 8, i / 5; G[i, j] = (x + (u - 0.5) * 2 * W * s, y - drop + (h + drop) * v - sag * math.sin(u * PI) * (0.4 + v * 0.6) - sag * 0.5 * math.sin(v * PI), z + s * D * (1 - v))
            k.grid(G); k.grid(G - (0, t, 0), flip=True)
        else:
            with k.at(x, y, z, yaw=0 if s > 0 else PI):
                with k.at(yaw=PI / 2):
                    k.prism([(-D, -drop), (0, h), (0, h - t), (-D + 0.05, -drop - t)], -W, W)
    if gable:
        with k.use(*gable):
            for s in (1, -1):
                with k.at(x + s * w / 2, y, z, yaw=s * PI / 2): k.prism([(-d / 2, 0), (d / 2, 0), (0, h - 0.05)], -0.2, 0)


def hip_roof(k, w, d, h, over=0.4, x=0, y=0, z=0, mansard=0):
    W, D = w / 2 + over, d / 2 + over; r = max(0, W - D); rz = max(0, D - W)
    c = [V(x - W, y, z + D), V(x + W, y, z + D), V(x + W, y, z - D), V(x - W, y, z - D)]
    if mansard:
        i = mansard; t = [V(x - W + i, y + h, z + D - i), V(x + W - i, y + h, z + D - i), V(x + W - i, y + h, z - D + i), V(x - W + i, y + h, z - D + i)]
        for j in range(4): k.quad(c[j], c[(j + 1) % 4], t[(j + 1) % 4], t[j])
        k.poly(t); return
    a, b = V(x - r, y + h, z + rz), V(x + r, y + h, z - rz)
    if r > 0 or rz == 0:
        a, b = V(x - r, y + h, z), V(x + r, y + h, z)
        k.quad(c[0], c[1], b, a) if r > 0 else k.poly([c[0], c[1], a]); k.poly([c[1], c[2], b]); k.quad(c[2], c[3], a, b) if r > 0 else k.poly([c[2], c[3], a]); k.poly([c[3], c[0], a])
    else:
        k.poly([c[0], c[1], a]); k.quad(c[1], c[2], b, a); k.poly([c[2], c[3], b]); k.quad(c[3], c[0], a, b)
    k.poly(c[::-1])


def spire(k, x, y, z, r, h, n=16, flare=1.25, finial='#d8b050', curve=1.5):
    """Concave conical roof."""
    prof = [(r * 0.9, -0.05), (r * flare, 0)] + [(r * flare * (1 - t) ** curve + 0.02, h * t) for t in np.linspace(0.08, 1, 9)]
    k.lathe(prof, x, y, z, n, hard=50)
    if finial:
        with k.use('gold', finial):
            s = max(0.3, r * 0.25); k.lathe([(0.05 * s * 3, 0), (0.12 * s * 2, 0.3 * s), (0.04 * s * 2, 0.6 * s), (0.1 * s * 2, 0.9 * s), (0, 2.5 * s)], x, y + h - 0.1, z, 8)


def crenels(k, a, b, y, t=0.5, w=0.8, h=0.8, gap=0.6):
    a, b = V(a[0], 0, a[1]), V(b[0], 0, b[1]); L = np.linalg.norm(b - a); n = max(1, int((L + gap) / (w + gap))); d = (b - a) / L; yaw = math.atan2(-d[2], d[0])
    for i in range(n):
        p = a + d * ((i + 0.5) * L / n); k.box(p[0], y, p[2], w, h, t, b=0.03, yaw=yaw)


def tower(k, x, z, r, h, y=0, roof=('#a04a30', 'roof'), rh=None, n=20, wins=3, body=None, lit=False, band=True):
    """Round tower with corbelled parapet and conical roof."""
    k.lathe([(r * 1.12, 0), (r * 1.12, h * 0.06), (r, h * 0.1), (r * 0.97, h - r * 0.5), (r * 1.15, h - r * 0.2), (r * 1.18, h), (r * 1.0, h)], x, y, z, n)
    if band: k.lathe([(r, h * 0.5), (r * 1.05, h * 0.5 + 0.1), (r * 1.05, h * 0.5 + 0.35), (r, h * 0.5 + 0.45)], x, y, z, n)
    for i in range(wins):
        for lvl in range(max(1, int(h / 9))):
            a = i * TAU / wins + lvl * 0.7; yy = y + h * (0.3 + 0.55 * (lvl + 0.5) / max(1, int(h / 9)))
            with k.at(x + math.sin(a) * r * 0.97, yy, z + math.cos(a) * r * 0.97, yaw=a):
                ww = min(1.2, r * 0.35); o = arch_pts(ww, ww * 2.2, 'round', 6)
                k.frame(o, ww * 0.18, -0.1, 0.12, b=0, closed=False)
                on = lit and k.r.random() < 0.7
                with k.use(('lamp' if lit == 'lamp' else 'glow') if on else 'window', '#e0a050' if on else '#30384a'): k.shape(o, 0.06)
    if roof:
        with k.use(roof[1], roof[0]): spire(k, x, y + h, z, r * 1.05, rh or r * 3.2, n)


def quoins(k, x, z, h, y=0, s=0.5, sx=1, sz=1):
    for i in range(int(h / (s * 0.8))):
        a = s * (1.4 if i % 2 else 0.9); b = s * (0.9 if i % 2 else 1.4)
        k.box(x - sx * a / 2 + sx * 0.04, y + i * s * 0.8, z - sz * b / 2 + sz * 0.04, a, s * 0.74, b, b=0.02)


def awning(k, w, d=1.4, drop=0.7, c1='#b03030', c2='#f0e6d0', y=3.0, x=0):
    n = max(4, round(w / 0.4)); sw = w / n
    for i in range(n):
        with k.use('fabric', c1 if i % 2 else c2):
            x0 = x - w / 2 + i * sw; G = np.array([[(x0 + u * sw, y - drop * (v ** 1.2) + 0.08 * math.sin(v * PI), d * v) for u in (0, 1)] for v in np.linspace(1, 0, 5)])
            k.grid(G); k.grid(G, flip=True)
            val = [(x0, y - drop), (x0 + sw, y - drop), (x0 + sw, y - drop - 0.15), (x0 + sw / 2, y - drop - 0.25), (x0, y - drop - 0.15)]
            k.shape(val, d); k.shape(val, d, back=True)
    with k.use('metal', '#333333'):
        for s in (-1, 1): k.rod((x + s * w / 2, y - drop - 0.6, 0), (x + s * w / 2, y - drop, d), 0.015)


# ------------------------------------------------------------------ furniture
def leg(k, x, z, h, r=0.04, y=0, style='turned'):
    if style == 'turned': k.lathe([(r * 0.6, 0), (r * 0.8, h * 0.1), (r * 0.6, h * 0.5), (r * 1.2, h * 0.7), (r * 0.7, h * 0.8), (r, h * 0.85), (r, h)], x, y, z, 8, hard=70)
    elif style == 'taper': k.cyl(x, y, z, r * 0.55, h, r, 8)
    else: k.box(x, y, z, r * 2, h, r * 2, b=r * 0.2)


def table(k, w=1.6, d=0.9, h=0.8, c='#7a5030', fam='wood', style='turned', t=0.05):
    with k.use(fam, c):
        k.box(0, h - t, 0, w, t, d, b=0.015); k.box(0, h - t - 0.1, 0, w - 0.16, 0.1, d - 0.16, b=0.01)
        for sx in (-1, 1):
            for sz in (-1, 1): leg(k, sx * (w / 2 - 0.1), sz * (d / 2 - 0.1), h - t, 0.04 if style != 'square' else 0.05, style=style)
        if style == 'square':
            for sx in (-1, 1): k.box(sx * (w / 2 - 0.1), 0.15, 0, 0.06, 0.08, d - 0.2, b=0.01)
            k.box(0, 0.16, 0, w - 0.2, 0.06, 0.06, b=0.01)


def round_table(k, r=0.7, h=0.8, c='#7a5030', fam='wood', cloth=None):
    with k.use(fam, c):
        k.cyl(0, h - 0.05, 0, r, 0.05, n=24, b=0.015)
        k.lathe([(r * 0.5, 0), (r * 0.5, 0.04), (0.1, 0.12), (0.06, h * 0.4), (0.1, h * 0.55), (0.05, h * 0.7), (0.08, h - 0.05)], n=12, hard=70)
    if cloth:
        with k.use('fabric', cloth): k.lathe([(r + 0.08, h - 0.35), (r + 0.03, h - 0.05), (r, h + 0.005), (0, h + 0.005)], n=24)


def chair(k, c='#7a5030', seat='#8a2030', h=0.48, back=1.1, w=0.5, fancy=False, fam='wood'):
    d = w * 0.95
    with k.use(fam, c):
        for sx in (-1, 1):
            leg(k, sx * (w / 2 - 0.03), d / 2 - 0.03, h - 0.05, 0.025)
            k.box(sx * (w / 2 - 0.03), 0, -d / 2 + 0.03, 0.05, back, 0.05, b=0.01)
            if fancy:
                with k.use('gold', '#d8b050'): k.ball(sx * (w / 2 - 0.03), back + 0.04, -d / 2 + 0.03, 0.04, n=8)
        k.box(0, h - 0.1, 0, w, 0.06, d, b=0.01); k.box(0, back - 0.1, -d / 2 + 0.03, w, 0.1, 0.05, b=0.015)
        if not fancy and seat is None:
            for i in (-1, 0, 1): k.box(i * w * 0.22, h, -d / 2 + 0.03, 0.04, back - h - 0.1, 0.02, b=0)
    if seat:
        with k.use('cloth', seat):
            k.cushion(0, h - 0.06, 0.01, w, 0.1, d, 0.3, 12); k.cushion(0, h + 0.08, -d / 2 + 0.04, w - 0.08, back - h - 0.18, 0.07, 0.3, 12)
    else:
        with k.use(fam, c): k.box(0, h - 0.05, 0, w, 0.05, d, b=0.01)


def stool(k, r=0.22, h=0.5, c='#7a5030', seat=None, fam='wood'):
    with k.use(fam, c):
        k.cyl(0, h - 0.06, 0, r, 0.06, n=14, b=0.015)
        for i in range(3 if not seat else 4):
            a = i * TAU / (3 if not seat else 4); k.rod((math.cos(a) * r * 0.95, 0, math.sin(a) * r * 0.95), (math.cos(a) * r * 0.6, h - 0.05, math.sin(a) * r * 0.6), 0.025, 0.03)
        k.torus(0, h * 0.35, 0, r * 0.82, 0.015, 12, 4)
    if seat:
        with k.use('cloth', seat): k.cushion(0, h - 0.02, 0, r * 2, 0.1, r * 2, 0.6)


def armchair(k, c='#8a3040', wood='#5a3a20', w=1.0, d=0.9, h=1.15, seat=0.45, fam='cloth', gilt=False):
    with k.use(fam, c):
        k.cushion(0, 0.15, 0, w, seat - 0.25, d, 0.25); k.cushion(0, seat - 0.14, 0.06, w - 0.36, 0.18, d - 0.2, 0.35)
        with k.at(0, 0.2, -d / 2 + 0.12, rx=-0.12): k.cushion(0, 0, 0, w - 0.1, h - 0.2, 0.24, 0.35)
        for s in (-1, 1): k.cushion(s * (w / 2 - 0.1), 0.15, 0.02, 0.22, seat + 0.05, d - 0.04, 0.4)
    with k.use('gold' if gilt else 'wood', '#d8b050' if gilt else wood):
        for sx in (-1, 1):
            for sz in (-1, 1): leg(k, sx * (w / 2 - 0.1), sz * (d / 2 - 0.1), 0.2, 0.04)


def sofa(k, w=2.4, **kw):
    armchair(k, w=w, **kw)


def cabinet(k, w=1.2, h=1.0, d=0.5, c='#7a5030', doors=2, drawers=1, fam='wood', knob='#d8b050'):
    with k.use(fam, c):
        k.box(0, 0.08, 0, w, h - 0.12, d, b=0.015); k.box(0, h - 0.05, 0.01, w + 0.06, 0.05, d + 0.05, b=0.015); k.box(0, 0, 0, w - 0.04, 0.1, d - 0.04, b=0.01)
    dh = 0.18 if drawers else 0; body = h - 0.2 - dh
    with k.use(fam, k.tint(c, 0.85)):
        for i in range(doors):
            pw = (w - 0.08) / doors; px = -w / 2 + 0.04 + pw * (i + 0.5); k.box(px, 0.14, d / 2, pw - 0.04, body - 0.04, 0.03, b=0.012)
            if drawers: k.box(px, 0.14 + body, d / 2, pw - 0.04, dh - 0.03, 0.03, b=0.01)
    with k.use('gold', knob):
        for i in range(doors):
            pw = (w - 0.08) / doors; px = -w / 2 + 0.04 + pw * (i + 0.5); k.ball(px + (pw * 0.35 if i % 2 == 0 else -pw * 0.35), 0.14 + body * 0.6, d / 2 + 0.03, 0.02, n=6)
            if drawers: k.ball(px, 0.14 + body + dh / 2 - 0.015, d / 2 + 0.03, 0.018, n=6)


BOOKS = ['#7a2a24', '#2c4a6a', '#3a5a34', '#8a6a2a', '#5a2e50', '#a08050', '#40404a', '#a04a2a']
def books(k, w, x=0, y=0, z=0, hmax=0.3, d=0.2):
    cx = x - w / 2
    while cx < x + w / 2 - 0.05:
        t = k.r.uniform(0.03, 0.07); h = k.r.uniform(0.65, 1) * hmax
        if k.r.random() < 0.06: cx += 0.08; continue
        with k.use('leather', k.vary(k.r.choice(BOOKS), 0.2)): k.box(cx + t / 2, y, z, t * 0.95, h, d * k.r.uniform(0.8, 1), b=0, skip='nb')
        cx += t


def bookcase(k, w=1.6, h=2.3, d=0.4, c='#6a4428', shelves=5, fill=True):
    with k.use('wood', c):
        for s in (-1, 1): k.box(s * (w / 2 - 0.03), 0, 0, 0.06, h, d, b=0.01)
        k.box(0, 0, -d / 2 + 0.01, w, h, 0.02, b=0); k.box(0, h - 0.06, 0.02, w + 0.1, 0.08, d + 0.06, b=0.02); k.box(0, 0, 0, w, 0.12, d, b=0.01)
        for i in range(1, shelves): k.box(0, 0.1 + i * (h - 0.16) / shelves, 0, w - 0.1, 0.035, d - 0.03, b=0.005)
    if fill:
        for i in range(shelves): books(k, w - 0.16, 0, 0.135 + i * (h - 0.16) / shelves, 0.02, min(0.34, (h - 0.16) / shelves - 0.08), d * 0.7)


def wardrobe(k, w=1.8, h=2.5, d=0.7, c='#7a4a2a', trimc=None):
    with k.use('wood', c):
        k.box(0, 0.12, 0, w, h - 0.4, d, b=0.02); k.box(0, 0, 0, w + 0.06, 0.14, d + 0.06, b=0.02)
        k.box(0, h - 0.3, 0, w + 0.12, 0.1, d + 0.1, b=0.02); k.box(0, h - 0.2, 0, w + 0.2, 0.08, d + 0.16, b=0.02)
        k.prism([(-w * 0.3 + w * 0.6 * i / 10, h - 0.12 + 0.22 * math.sin(PI * i / 10)) for i in range(11)], d / 2 - 0.05, d / 2 + 0.02, b=0.01)
    for s in (-1, 1):
        with k.use('wood', k.tint(c, 0.85)):
            k.box(s * w / 4, 0.25, d / 2, w / 2 - 0.1, h - 0.65, 0.03, b=0.012)
            k.prism(opening(s * w / 4, 0.9, w / 2 - 0.3, h - 1.45, 'round'), d / 2, d / 2 + 0.035, b=0.012); k.box(s * w / 4, 0.35, d / 2 + 0.01, w / 2 - 0.3, 0.42, 0.04, b=0.012)
        with k.use('gold', trimc or '#d8b050'): k.ball(s * 0.08, 1.2, d / 2 + 0.05, 0.03, n=8)


def chest(k, w=1.0, h=0.6, d=0.55, c='#7a4a2a', band='#4a4440'):
    bh = h * 0.65
    with k.use('planks', c):
        k.box(0, 0, 0, w, bh, d, b=0.015)
        with k.at(yaw=PI / 2): k.prism([(px, bh + py * (h - bh) / (d / 2)) for px, py in arc(0, 0, d / 2, 0, PI, 8)], -w / 2, w / 2)
    with k.use('metal' if band != 'gold' else 'gold', band if band != 'gold' else '#d8b050'):
        for s in (-0.35, 0.35):
            k.box(s * w, 0, 0, 0.06, bh, d + 0.02, b=0.005)
            with k.at(yaw=PI / 2): k.prism([(px, bh + py * (h - bh + 0.01) / (d / 2)) for px, py in arc(0, 0, d / 2 + 0.01, 0, PI, 8)], s * w - 0.03, s * w + 0.03)
        k.box(0, bh - 0.12, d / 2 + 0.01, 0.1, 0.14, 0.03, b=0.01)


def bed(k, w=2.4, l=2.8, top=0.7, wood='#6a3a24', cover='#a04a6a', sheet='#f0e8dc', canopy=3.3, drape='#c080a0', gilt=True, posts=True):
    """Bed centred on the origin, head toward -Z."""
    with k.use('wood', wood):
        k.box(0, 0.15, 0, w, top - 0.4, l, b=0.03)
        k.prism([(-w / 2, 0.1), (w / 2, 0.1), (w / 2, top + 0.7)] + [(w / 2 - w * i / 12, top + 0.7 + 0.4 * math.sin(PI * i / 12)) for i in range(1, 12)] + [(-w / 2, top + 0.7)], -l / 2 - 0.08, -l / 2, b=0.02)
        k.box(0, 0.1, l / 2, w, top + 0.05, 0.08, b=0.02)
        if posts:
            ph = (canopy + 0.3) if canopy else top + 1.0
            for sx in (-1, 1):
                for sz in (-1, 1):
                    hh = ph if (canopy or sz < 0) else top + 0.4
                    k.lathe([(0.07, 0), (0.07, top), (0.05, top + 0.1), (0.08, top + 0.3), (0.045, top + 0.6), (0.04, hh)], sx * w / 2, 0, sz * l / 2, 10, hard=70) if hh > top + 0.6 else k.cyl(sx * w / 2, 0, sz * l / 2, 0.07, hh, n=10)
                    with k.use('gold' if gilt else 'wood', '#d8b050' if gilt else wood): k.ball(sx * w / 2, hh + 0.06, sz * l / 2, 0.08, 1.3, n=8)
    with k.use('cloth', cover): k.cushion(0, top + 0.15, -l / 2 + 0.02, w * 0.8, 0.75, 0.08, 0.3)
    with k.use('fabric', sheet): k.cushion(0, top - 0.28, 0, w - 0.06, 0.28, l - 0.06, 0.2, 16)
    with k.use('cloth', cover):
        k.cushion(0, top - 0.3, l * 0.14, w + 0.04, 0.34, l * 0.72, 0.18, 16)
        if gilt:
            with k.use('gold', '#d8b050'): k.box(0, top - 0.3, l * 0.14, w + 0.06, 0.05, l * 0.72 + 0.02, b=0.01)
    with k.use('fabric', sheet):
        for s in (-1, 1):
            with k.at(s * w * 0.23, top - 0.02, -l / 2 + 0.35, rx=0.35): k.cushion(0, 0, 0, w * 0.4, 0.2, 0.45, 0.5)
    if canopy:
        with k.use('wood', wood):
            for s in (-1, 1): k.box(0, canopy, s * l / 2, w + 0.1, 0.12, 0.08); k.box(s * w / 2, canopy, 0, 0.08, 0.12, l + 0.1)
        with k.use('cloth', drape):
            k.box(0, canopy + 0.1, 0, w + 0.1, 0.06, l + 0.1, b=0.02)
            for (px, pz, yaw, ww) in ((0, l / 2 + 0.05, 0, w), (0, -l / 2 - 0.05, PI, w), (w / 2 + 0.05, 0, PI / 2, l), (-w / 2 - 0.05, 0, -PI / 2, l)):
                with k.at(px, 0, pz, yaw):
                    k.drape(-ww / 2, ww / 2, canopy - 0.3, canopy + 0.2, 0.02, int(ww * 4), 0.025, rows=1)
                    if gilt:
                        with k.use('gold', '#d8b050'): k.box(0, canopy + 0.16, 0.03, ww + 0.1, 0.06, 0.08, b=0)
                    if yaw != PI:
                        k.drape(-ww / 2, -ww / 2 + 0.7, 0.05, canopy, 0, 4, 0.06, tie=(0.4, -1, 0.7)); k.drape(ww / 2 - 0.7, ww / 2, 0.05, canopy, 0, 4, 0.06, tie=(0.4, 1, 0.7))


def fireplace(k, w=3.0, h=1.4, d=0.8, c='#d8ccb4', fam='marble', ow=1.5, oh=1.0, breast=5.0, bfam='plaster', bc='#d8ccb4'):
    """Fireplace against a wall at z=-d/2, mantel top at h."""
    with k.at(0, 0, d / 2 - 0.1):
        o = opening(0, 0, ow, oh, 'seg')
        with k.use(fam, c):
            wall(k, w - 0.3, h - 0.12, d - 0.1, [o]); k.box(0, h - 0.12, -(d - 0.1) / 2 + 0.05, w, 0.12, d + 0.02, b=0.03)
            k.frame(o, 0.12, 0, 0.05, closed=False)
            for s in (-1, 1): k.box(s * (w / 2 - 0.35), 0, 0.03, 0.25, h - 0.12, 0.1, b=0.02)
        with k.use('brick', '#3a302a'): k.box(0, 0, -d + 0.2, ow + 0.2, oh + 0.1, 0.1, b=0); k.box(0, 0, -0.2, ow + 0.6, 0.04, d, b=0.01)
        logs(k, 0, 0.04, -d * 0.45, ow * 0.6)
    if breast > h:
        with k.use(bfam, bc): k.box(0, h, -0.15, w - 0.6, breast - h, d - 0.3, b=0.02)


def logs(k, x, y, z, w=0.8):
    with k.use('bark', '#4a3424'):
        for i, (dz, dy) in enumerate(((-0.1, 0.08), (0.1, 0.08), (0, 0.22))): k.rod((x - w / 2, y + dy, z + dz), (x + w / 2, y + dy + 0.02, z + dz * 0.8), 0.08, 0.07, 7)
    with k.use('glow', '#ff6a20'): k.blob(x, y + 0.03, z, w * 0.35, (1, 0.25, 0.6), 0.3, sub=1)


def candle(k, x, y, z, h=0.2, r=0.025):
    with k.use('icing', '#f2e8d0'): k.cyl(x, y, z, r, h, n=8)
    with k.use('glow', '#ffb050'): k.lathe([(0, 0), (r * 0.6, r * 0.6), (0, r * 2.6)], x, y + h + 0.01, z, 6, hard=180)


def candelabra(k, x=0, y=0, z=0, s=1.0, arms=2):
    with k.at(x, y, z, sc=s):
        with k.use('gold', '#d8b050'):
            k.lathe([(0.1, 0), (0.1, 0.02), (0.03, 0.06), (0.02, 0.2), (0.04, 0.25), (0.015, 0.3), (0.015, 0.4), (0.04, 0.42)], n=10, hard=70)
            for i in range(arms):
                a = i * PI / max(1, arms) if arms > 1 else 0
                for sg in (-1, 1):
                    ex, ez = math.cos(a) * 0.18 * sg, math.sin(a) * 0.18 * sg
                    k.tube(spline([(0, 0.28, 0), (ex * 0.6, 0.24, ez * 0.6), (ex, 0.34, ez)], 4), 0.012, 6); k.cyl(ex, 0.34, ez, 0.035, 0.02, n=8)
        candle(k, 0, 0.42, 0, 0.16)
        for i in range(arms):
            a = i * PI / max(1, arms)
            for sg in (-1, 1): candle(k, math.cos(a) * 0.18 * sg, 0.36, math.sin(a) * 0.18 * sg, 0.14)


def chandelier(k, x, y, z, r=1.2, drop=2.0, n=10, c='#d8b050', fam='gold', tiers=2):
    with k.use(fam, c):
        k.rod((x, y, z), (x, y + drop, z), 0.02); k.lathe([(0, -0.5), (0.08, -0.35), (0.15, -0.1), (0.06, 0.1), (0.1, 0.4), (0.03, 0.7)], x, y, z, 10, hard=80)
    for t in range(tiers):
        rr, yy, m = r * (1 - t * 0.4), y + t * 0.5, n - t * 4
        with k.use(fam, c):
            k.torus(x, yy, z, rr, 0.03, 32, 6)
            for i in range(m):
                a = i * TAU / m; k.tube(spline([(x, yy + 0.1, z), (x + math.cos(a) * rr * 0.5, yy - 0.2, z + math.sin(a) * rr * 0.5), (x + math.cos(a) * rr, yy, z + math.sin(a) * rr)], 4), 0.018, 5, cap=False)
        for i in range(m):
            a = i * TAU / m; candle(k, x + math.cos(a) * rr, yy + 0.03, z + math.sin(a) * rr, 0.18, 0.025)


def sconce(k, x, y, z):
    with k.use('gold', '#d8b050'):
        k.box(x, y - 0.15, z + 0.01, 0.12, 0.3, 0.03, b=0.01); k.tube(spline([(x, y - 0.05, z), (x, y - 0.12, z + 0.15), (x, y, z + 0.22)], 4), 0.015, 6); k.cyl(x, y, z + 0.22, 0.05, 0.02, n=8)
    candle(k, x, y + 0.02, z + 0.22, 0.16)


def lantern(k, x, y, z, s=1.0, c='#ffb860', hang=False):
    with k.at(x, y, z, sc=s):
        with k.use('metal', '#2e2a28'):
            k.cyl(0, 0, 0, 0.1, 0.04, 0.12, 6); k.lathe([(0.15, 0.32), (0.15, 0.35), (0.04, 0.46), (0, 0.5)], n=6)
            for i in range(6): a = i * TAU / 6; k.rod((math.cos(a) * 0.11, 0.03, -math.sin(a) * 0.11), (math.cos(a) * 0.13, 0.33, -math.sin(a) * 0.13), 0.012, n=4, cap=False)
            if hang: k.torus(0, 0.52, 0, 0.04, 0.01, 8, 4)
        with k.use('glow', c): k.cyl(0, 0.04, 0, 0.1, 0.28, 0.12, 6)


def lamp_post(k, x, z, h=4.0, y=0, c='#ffcf80', lit=True, twin=False):
    with k.use('metal', '#2c3034'):
        k.lathe([(0.22, 0), (0.22, 0.15), (0.14, 0.3), (0.12, 0.8), (0.07, 1.0), (0.05, h - 0.3), (0.1, h - 0.2), (0.08, h)], x, y, z, 10, hard=60)
        if twin:
            for s in (-1, 1): k.tube(spline([(x, y + h - 0.6, z), (x + s * 0.4, y + h - 0.5, z), (x + s * 0.6, y + h - 0.2, z)], 4), 0.03, 6)
    for s in ((-1, 1) if twin else (0,)):
        lantern(k, x + s * 0.6, y + h - (0.2 if twin else 0), z, 1.5, c if lit else '#807868')


def table_lamp(k, x, y, z, shade='#f0d8b0', base='#c8a060', s=1.0):
    with k.at(x, y, z, sc=s):
        with k.use('gloss', base): k.lathe([(0.1, 0), (0.1, 0.03), (0.05, 0.06), (0.11, 0.16), (0.04, 0.3), (0.02, 0.4)], n=12, hard=80)
        with k.use('glow', k.tint(shade, 0.55)): k.lathe([(0.2, 0.32), (0.11, 0.58)], n=16); k.lathe([(0.105, 0.58), (0.195, 0.32)], n=16)


def decal_quad(k, fam, cell, x, y, w, h, z, grid=(4, 2), oval=False, c='#ffffff'):
    """Map one atlas cell onto a quad (or ellipse) facing +Z."""
    gx, gy = grid; u0, v0 = (cell % gx) / gx, 1 - (cell // gx + 1) / gy
    pts = circle(0.5, 20) if oval else [(-0.5, -0.5), (0.5, -0.5), (0.5, 0.5), (-0.5, 0.5)]
    P = [(x + a * w, y + b * h, z) for a, b in pts]; UV = [(u0 + (a + 0.5) / gx * 0.98 + 0.002, v0 + (b + 0.5) / gy * 0.98 + 0.004) for a, b in pts]
    with k.use(fam, c): k.emit(P, [(0, 0, 1)] * len(P), [(0, i, i + 1) for i in range(1, len(P) - 1)], UV)


def picture(k, x, y, w, h, z=0.0, c=None, frame='#c8a040', fam='gold', oval=False, cell=None):
    """Framed painting centred at (x, y) on a wall facing +Z."""
    o = [(x + px, y + py * h / w) for px, py in circle(w / 2, 20)] if oval else [(x - w / 2, y - h / 2), (x + w / 2, y - h / 2), (x + w / 2, y + h / 2), (x - w / 2, y + h / 2)]
    with k.use(fam, frame): k.frame(o, min(w, h) * 0.12, z, z + 0.06, b=0.015)
    if cell is None: cell = k.r.randrange(4, 8) if (oval or h > w * 1.1) else k.r.randrange(4)
    decal_quad(k, 'art', cell, x, y, w, h, z + 0.02, oval=oval)


def vase(k, x, y, z, s=1.0, c='#e8e0d0', flowers=None, n=9):
    with k.use('gloss', c): k.lathe([(0, 0), (0.08 * s, 0), (0.14 * s, 0.12 * s), (0.13 * s, 0.22 * s), (0.06 * s, 0.32 * s), (0.09 * s, 0.4 * s), (0.07 * s, 0.4 * s)], x, y, z, 14, hard=80)
    if flowers: bouquet(k, x, y + 0.4 * s, z, 0.25 * s, flowers, n)


def bouquet(k, x, y, z, r=0.25, cols=('#d04050', '#f0a0b0', '#f0e0c0'), n=9):
    with k.use('leaf', '#4a7a30'): k.blob(x, y + r * 0.4, z, r, (1, 0.8, 1), 0.35, 2, sub=1)
    for i in range(n):
        a = i * 2.4; e = 0.2 + 1.2 * ((i * 0.618) % 1); p = (x + math.cos(a) * math.cos(e) * r, y + r * 0.4 + math.sin(e) * r * 0.8, z + math.sin(a) * math.cos(e) * r)
        with k.use('icing', k.vary(cols[i % len(cols)] if isinstance(cols, (tuple, list)) else cols, 0.12)): k.blob(*p, r * 0.3, (1, 0.8, 1), 0.3, 3, sub=0)


def urn(k, x, y, z, s=1.0, c='#d8ccb4', plant=True, flowers=None):
    with k.use('marble', c): k.lathe([(0.25 * s, 0), (0.25 * s, 0.08 * s), (0.1 * s, 0.2 * s), (0.12 * s, 0.35 * s), (0.4 * s, 0.6 * s), (0.45 * s, 0.85 * s), (0.5 * s, 0.9 * s), (0.42 * s, 0.9 * s)], x, y, z, 16, hard=60)
    if plant:
        if flowers: bouquet(k, x, y + 0.85 * s, z, 0.45 * s, flowers, 12)
        else:
            with k.use('leaf', '#4e7a34'): k.blob(x, y + 1.25 * s, z, 0.45 * s, (1, 1.1, 1), 0.25, 2.5, sub=2)


def potted(k, x, y, z, s=1.0, c='#b0603a', dead=False):
    with k.use('stucco', c): k.lathe([(0, 0), (0.16 * s, 0), (0.22 * s, 0.35 * s), (0.25 * s, 0.36 * s), (0.25 * s, 0.42 * s), (0.21 * s, 0.42 * s), (0.2 * s, 0.38 * s)], x, y, z, 14)
    with k.use('dirt', '#4a3424'): k.cyl(x, y + 0.36 * s, z, 0.2 * s, 0.02, n=10)
    for i in range(9):
        a = i * 2.4; L = s * k.r.uniform(0.5, 0.8); ca, sa = math.cos(a), math.sin(a)
        if dead: pts = [(x, y + 0.38 * s, z), (x + ca * L * 0.3, y + 0.38 * s + L * 0.5, z + sa * L * 0.3), (x + ca * L * 0.6, y + 0.38 * s + L * 0.1, z + sa * L * 0.6), (x + ca * L * 0.65, y + 0.2 * s, z + sa * L * 0.65)]
        else: pts = [(x, y + 0.38 * s, z), (x + ca * L * 0.3, y + 0.38 * s + L * 0.7, z + sa * L * 0.3), (x + ca * L * 0.8, y + 0.38 * s + L * 0.8, z + sa * L * 0.8)]
        with k.use('leaf', k.vary('#7a6030' if dead else '#4e8a34', 0.2)): k.tube(spline(pts, 4), lambda t: 0.07 * s * math.sin(min(1, t + 0.1) * PI) + 0.005, 4, flat=0.2, cap=False)


# ------------------------------------------------------------------ tableware and clutter
def plate(k, x, y, z, r=0.14, c='#f4f0e8', rim='#d8b050'):
    with k.use('gloss', c): k.lathe([(0, 0), (r * 0.6, 0), (r, r * 0.15), (r * 0.98, r * 0.18), (r * 0.6, r * 0.06), (0, r * 0.06)], x, y, z, 16)
    if rim:
        with k.use('gold', rim): k.torus(x, y + r * 0.17, z, r * 0.95, 0.004, 16, 3)


def goblet(k, x, y, z, c='#d8b050', fam='gold', s=1.0):
    with k.use(fam, c): k.lathe([(0, 0), (0.04 * s, 0), (0.01 * s, 0.03 * s), (0.01 * s, 0.09 * s), (0.045 * s, 0.13 * s), (0.05 * s, 0.2 * s), (0.045 * s, 0.2 * s), (0, 0.13 * s)], x, y, z, 10, hard=70)


def bowl(k, x, y, z, r=0.12, c='#e8e0d0', fill=None, fam='gloss'):
    with k.use(fam, c): k.lathe([(0, 0), (r * 0.5, 0), (r * 0.9, r * 0.4), (r, r * 0.7), (r * 0.93, r * 0.7), (r * 0.8, r * 0.4), (0, r * 0.15)], x, y, z, 14, hard=70)
    if fill:
        with k.use('gloss', fill): k.cyl(x, y + r * 0.5, z, r * 0.86, 0.005, n=12)


def mug(k, x, y, z, c='#8a6a4a', fam='wood', foam=True):
    with k.use(fam, c): k.cyl(x, y, z, 0.055, 0.15, 0.05, 10)
    with k.use('metal', '#555050'):
        for yy in (0.03, 0.11): k.cyl(x, y + yy, z, 0.058, 0.015, n=10, cap=False)
        k.tube([(x + 0.05, y + 0.12, z), (x + 0.1, y + 0.1, z), (x + 0.1, y + 0.05, z), (x + 0.05, y + 0.03, z)], 0.01, 4)
    if foam:
        with k.use('icing', '#f4ecd8'): k.ball(x, y + 0.15, z, 0.055, 0.5, n=8)


def bottle(k, x, y, z, c='#2a5a30', s=1.0, kind=0):
    with k.use('gloss', c):
        if kind == 0: k.lathe([(0, 0), (0.04 * s, 0), (0.04 * s, 0.18 * s), (0.015 * s, 0.24 * s), (0.015 * s, 0.3 * s), (0, 0.3 * s)], x, y, z, 8, hard=70)
        elif kind == 1: k.lathe([(0, 0), (0.05 * s, 0), (0.08 * s, 0.07 * s), (0.05 * s, 0.14 * s), (0.018 * s, 0.17 * s), (0.018 * s, 0.24 * s), (0, 0.24 * s)], x, y, z, 10, hard=70)
        else: k.box(x, y, z, 0.08 * s, 0.16 * s, 0.08 * s, b=0.01); k.cyl(x, y + 0.16 * s, z, 0.018 * s, 0.07 * s, n=6)
    with k.use('wood', '#a08060'): k.cyl(x, y + (0.3, 0.24, 0.23)[kind] * s, z, 0.014 * s, 0.025 * s, n=6)


def jug(k, x, y, z, c='#a06a40', s=1.0):
    with k.use('gloss', c):
        k.lathe([(0, 0), (0.08 * s, 0), (0.13 * s, 0.12 * s), (0.1 * s, 0.24 * s), (0.06 * s, 0.3 * s), (0.08 * s, 0.35 * s), (0.06 * s, 0.34 * s)], x, y, z, 12, hard=80)
        k.tube(spline([(x + 0.07 * s, y + 0.3 * s, z), (x + 0.17 * s, y + 0.26 * s, z), (x + 0.12 * s, y + 0.14 * s, z)], 4), 0.015 * s, 5)


def barrel(k, x=0, y=0, z=0, r=0.4, h=1.0, c='#7a5434', n=14):
    prof = [(r * (0.82 + 0.18 * math.sin(PI * t)), h * t) for t in np.linspace(0, 1, 6)]
    with k.use('boards', k.vary(c, 0.1)): k.lathe(prof, x, y, z, n, cap=True, hard=80)
    with k.use('metal', '#3c3836'):
        for t in (0.15, 0.32, 0.68, 0.85):
            rr = r * (0.82 + 0.18 * math.sin(PI * t)) + 0.008; k.cyl(x, y + h * t - 0.025, z, rr, 0.05, n=n, cap=False)


def crate(k, x=0, y=0, z=0, s=0.8, c='#9a7448', yaw=0, h=None):
    h = h or s
    with k.at(x, y, z, yaw):
        with k.use('planks', k.vary(c, 0.1)): k.box(0, 0.01, 0, s * 0.96, h - 0.02, s * 0.96, b=0.01)
        with k.use('wood', k.tint(c, 0.8)):
            t = s * 0.1
            for i in range(4):
                with k.at(yaw=i * PI / 2):
                    for sx in (-1, 1): k.box(sx * (s / 2 - t / 2), 0, s / 2 - t / 4, t, h, t / 2, b=0.005)
                    for yy in (0, h - t): k.box(0, yy, s / 2 - t / 4, s - 2 * t, t, t / 2, b=0.005)
                    k.beam((-s / 2 + t, t, s / 2 - t / 4), (s / 2 - t, h - t, s / 2 - t / 4), t * 0.8, t * 0.4, 0, up=(0, 0, 1))


def sack(k, x, y, z, s=1.0, c='#b09a70'):
    with k.use('fabric', k.vary(c, 0.1)):
        k.blob(x, y + 0.3 * s, z, 0.3 * s, (1, 1.15, 0.85), 0.15, 1.5, sub=2, flat=-0.3 * s); k.lathe([(0.08 * s, 0), (0.05 * s, 0.06 * s), (0.1 * s, 0.14 * s), (0, 0.12 * s)], x, y + 0.6 * s, z, 8)


def basket(k, x, y, z, r=0.25, h=0.25, handle=True, fill=None):
    with k.use('thatch', '#b08850'):
        k.lathe([(0, 0), (r * 0.75, 0), (r, h), (r * 0.93, h), (r * 0.7, 0.03), (0, 0.03)], x, y, z, 14); k.torus(x, y + h, z, r, 0.02, 14, 5)
        if handle: k.tube([(x + px, y + h + py, z) for px, py in arc(0, 0, r * 0.95, 0, PI, 10)], 0.018, 5)
    if fill:
        for i in range(6):
            a = i * 2.4; q = r * 0.5 * (i > 0)
            with k.use('gloss', k.vary(fill, 0.15)): k.ball(x + math.cos(a) * q, y + h * 0.9 + (0.05 if i == 0 else 0), z + math.sin(a) * q, r * 0.33, n=8)


def fruit(k, x, y, z, r=0.2, cols=('#b02a20', '#e0a020', '#7a9a30', '#6a2a5a')):
    bowl(k, x, y, z, r, '#d8b050', fam='gold')
    for i in range(9):
        a = i * 2.4; q = r * (0.55 if i < 6 else 0.25 if i < 8 else 0); yy = y + r * (0.6 if i < 6 else 0.95 if i < 8 else 1.25)
        with k.use('gloss', k.vary(cols[i % len(cols)], 0.1)): k.ball(x + math.cos(a) * q, yy, z + math.sin(a) * q, r * 0.3, n=8)


def bread(k, x, y, z, s=1.0):
    with k.use('cake', k.vary('#c08848', 0.1)): k.blob(x, y + 0.05 * s, z, 0.1 * s, (1.5, 0.7, 1), 0.1, sub=1, flat=-0.05 * s)


def roast(k, x, y, z, s=1.0, c='#a85a28'):
    plate(k, x, y, z, 0.32 * s, '#c8c8d0', None)
    with k.use('gloss', c):
        k.ball(x, y + 0.15 * s, z, 0.17 * s, 0.8, 1.25, 12)
        for sg in (-1, 1): k.ball(x + sg * 0.13 * s, y + 0.14 * s, z + 0.14 * s, 0.08 * s, 0.9, 1.4, 8)
    with k.use('icing', '#f4f0e0'):
        for sg in (-1, 1): k.rod((x + sg * 0.13 * s, y + 0.16 * s, z + 0.22 * s), (x + sg * 0.12 * s, y + 0.22 * s, z + 0.3 * s), 0.015 * s); k.ball(x + sg * 0.12 * s, y + 0.22 * s, z + 0.3 * s, 0.03 * s, n=6)
    with k.use('leaf', '#5a8a30'):
        for i in range(8): a = i * TAU / 8; k.ball(x + math.cos(a) * 0.25 * s, y + 0.05 * s, z + math.sin(a) * 0.25 * s, 0.04 * s, 0.6, n=6)


def cake3(k, x, y, z, s=1.0, c='#f0c0d0'):
    plate(k, x, y, z, 0.25 * s)
    yy = y + 0.02
    for i, r in enumerate((0.2, 0.14, 0.08)):
        with k.use('icing', c if i % 2 == 0 else '#fff4f0'): k.cyl(x, yy, z, r * s, 0.12 * s, n=16, b=0.02 * s)
        with k.use('gloss', '#c02030'):
            for j in range(8): a = j * TAU / 8; k.ball(x + math.cos(a) * r * 0.85 * s, yy + 0.13 * s, z + math.sin(a) * r * 0.85 * s, 0.018 * s, n=6)
        yy += 0.12 * s


def rug(k, x, z, w, d, y=0.012, c='#ffffff', yaw=0):
    with k.at(x, y, z, yaw), k.use('rug', c):
        t = TILE['rug']; k.quad((-w / 2, 0, d / 2), (w / 2, 0, d / 2), (w / 2, 0, -d / 2), (-w / 2, 0, -d / 2), uv=[(0, 0), (t, 0), (t, t), (0, t)])


def banner(k, x, y, z, w=1.2, h=3.5, c='#2a4a9a', c2='#e0b040', emblem=True):
    """Hanging banner, top edge at y, facing +Z."""
    with k.use('gold', '#c8a040'): k.rod((x - w / 2 - 0.1, y, z), (x + w / 2 + 0.1, y, z), 0.03)
    rows, cols = 10, 6; G = np.zeros((rows + 1, cols + 1, 3))
    for i in range(rows + 1):
        for j in range(cols + 1):
            u, v = j / cols, i / rows; notch = (1 - abs(u - 0.5) * 2) * w * 0.4 * max(0, 1 - v * 4)
            G[i, j] = (x + (u - 0.5) * w, y - h * (1 - v) + notch, z + 0.03 * math.sin(u * 9 + v * 3) * (1 - v))
    with k.use('cloth', c): k.grid(G); k.grid(G, flip=True)
    if emblem:
        with k.use('cloth', c2):
            for s in (1, -1):
                zz = z + 0.045 * s; cy = y - h * 0.4
                for sh in (circle(w * 0.22, 4, x, cy), [(x - w * 0.4, cy - w * 0.5), (x + w * 0.4, cy - w * 0.5), (x + w * 0.4, cy - w * 0.42), (x - w * 0.4, cy - w * 0.42)], [(x - w * 0.4, cy + w * 0.4), (x + w * 0.4, cy + w * 0.4), (x + w * 0.4, cy + w * 0.48), (x - w * 0.4, cy + w * 0.48)],
                           [(x - w * 0.3, cy - w * 0.9), (x, cy - w * 0.7), (x + w * 0.3, cy - w * 0.9), (x + w * 0.3, cy - w * 0.8), (x, cy - w * 0.6), (x - w * 0.3, cy - w * 0.8)]):
                    k.shape(sh, zz, back=s < 0)


def fence(k, pts, h=1.0, c='#7a5a3a', gap=2.0, rails=2, fam='boards'):
    with k.use(fam, c, jit=0.12):
        for a, b in zip(pts[:-1], pts[1:]):
            a, b = V(a), V(b); n = max(1, round(np.linalg.norm(b - a) / gap))
            for i in range(n + 1):
                p = a + (b - a) * i / n; k.box(p[0], p[1] - 0.2, p[2], 0.12, h + 0.2 + k.r.uniform(-0.05, 0.05), 0.12, b=0.02, yaw=k.r.uniform(-0.2, 0.2))
            for r in range(rails):
                yy = h * (0.4 + 0.45 * r / max(1, rails - 1)); k.beam(a + (0, yy, 0), b + (0, yy, 0), 0.05, 0.12, 0.01)


def wheel(k, x, y, z, r, w=0.08, spokes=10, c='#6a4a2a', tyre='#3a3634', fam='wood'):
    """Wheel in the YZ plane (axle along X)."""
    with k.at(x, y, z, rz=PI / 2):
        with k.use(fam, c):
            k.lathe([(r * 0.86, -w / 2), (r * 0.97, -w / 2), (r * 0.97, w / 2), (r * 0.86, w / 2), (r * 0.86, -w / 2)], n=24)
            k.cyl(0, -w, 0, r * 0.14, w * 2, n=10, b=0.01)
            for i in range(spokes): a = i * TAU / spokes; k.rod((math.cos(a) * r * 0.1, 0, math.sin(a) * r * 0.1), (math.cos(a) * r * 0.88, 0, math.sin(a) * r * 0.88), w * 0.28, w * 0.2, 5, cap=False)
        with k.use('metal' if fam == 'wood' else fam, tyre): k.cyl(0, -w * 0.4, 0, r, w * 0.8, n=24, cap=False)


def rock(k, x, y, z, r, sc=(1, 0.7, 1), c='#8a8478', fam='rock', sub=2, moss=None):
    C = None
    if moss:
        mc, bc = col(moss), col(c); ratio = mc / np.maximum(bc, 0.02)
        C = lambda Q: np.array([mixc(np.ones(3), np.minimum(ratio, 3) * 0.6 + 0.2, np.clip((q[1] - y) / (r * sc[1]) * 1.5 - 0.3, 0, 1)) for q in Q])
    with k.use(fam, k.vary(c, 0.1)): k.blob(x, y, z, r, sc, 0.3, 1.1, sub, C=C)


# ------------------------------------------------------------------ rooms
class Room:
    """Rectangular interior. Use `with room.side('n') as w:` to work on a wall in local XY facing into the room.
    Local x runs left to right as seen from inside; `room.u(side, v)` converts a world coordinate to local x."""
    def __init__(s, k, x0, z0, x1, z1, h, y=0.0):
        s.k, s.x0, s.z0, s.x1, s.z1, s.h, s.y = k, x0, z0, x1, z1, h, y

    def frame(s, side):
        cx, cz = (s.x0 + s.x1) / 2, (s.z0 + s.z1) / 2
        return {'n': (cx, s.z0, 0, s.x1 - s.x0), 's': (cx, s.z1, PI, s.x1 - s.x0), 'w': (s.x0, cz, PI / 2, s.z1 - s.z0), 'e': (s.x1, cz, -PI / 2, s.z1 - s.z0)}[side]

    def u(s, side, v):
        cx, cz, _, _ = s.frame(side); return {'n': v - cx, 's': cx - v, 'w': cz - v, 'e': v - cz}[side]

    def width(s, side): return s.frame(side)[3]

    @contextlib.contextmanager
    def side(s, side, off=0.0):
        cx, cz, yaw, w = s.frame(side)
        with s.k.at(cx, s.y, cz, yaw):
            with s.k.at(0, 0, off): yield w

    def floor(s, seg=1.0, pad=0.0):
        s.k.face((s.x0 - pad, s.y, s.z1 + pad), (s.x1 - s.x0 + 2 * pad, 0, 0), (0, 0, -(s.z1 - s.z0 + 2 * pad)), seg)

    def ceiling(s, seg=1.5, y=None):
        s.k.face((s.x0, s.y + (y or s.h), s.z0), (s.x1 - s.x0, 0, 0), (0, 0, s.z1 - s.z0), seg)

    def walls(s, holes=None, t=0.3, skip='', h=None):
        for sd in 'nsew':
            if sd in skip: continue
            with s.side(sd) as w: wall(s.k, w, h or s.h, t, (holes or {}).get(sd, ()))

    def beams(s, gap=1.5, along='x', w=0.25, d=0.3, y=None):
        y = s.y + (y or s.h) - d
        if along == 'x':
            n = int((s.z1 - s.z0) / gap)
            for i in range(n): s.k.box((s.x0 + s.x1) / 2, y, s.z0 + (i + 0.5) * (s.z1 - s.z0) / n, s.x1 - s.x0, d, w, b=0.03)
        else:
            n = int((s.x1 - s.x0) / gap)
            for i in range(n): s.k.box(s.x0 + (i + 0.5) * (s.x1 - s.x0) / n, y, (s.z0 + s.z1) / 2, w, d, s.z1 - s.z0, b=0.03)


def spans(w, cuts):
    """Free spans of a wall of width w given blocked (a, b) intervals."""
    out, c = [], -w / 2
    for a, b in sorted(cuts):
        if a > c + 0.05: out.append((c, a))
        c = max(c, b)
    if c < w / 2 - 0.05: out.append((c, w / 2))
    return out


def wainscot(k, w, h=1.1, cuts=(), panel=1.2, arch=False):
    for a, b in spans(w, cuts):
        L = b - a; k.box((a + b) / 2, 0, 0.02, L, h, 0.04, b=0)
        trim_x(k, a, b, h - 0.04, 0.03, 0.1, 0.06, 'band'); trim_x(k, a, b, 0, 0.03, 0.18, 0.05, 'base')
        n = max(1, round(L / panel)); pw = L / n
        if pw < 0.5: continue
        for i in range(n):
            cx = a + pw * (i + 0.5); o = opening(cx, 0.3, pw - 0.25, h - 0.5, 'round' if arch else 'flat', 8)
            k.frame(o, 0.04, 0.03, 0.07, b=0.01)


def curtains(k, cx, w, h, c='#a03040', y0=0.0, z=0.15, tie=True, valance=True, rod='#d8b050'):
    with k.use('gold', rod):
        k.rod((cx - w / 2 - 0.5, y0 + h + 0.1, z), (cx + w / 2 + 0.5, y0 + h + 0.1, z), 0.03)
        for s in (-1, 1): k.ball(cx + s * (w / 2 + 0.52), y0 + h + 0.1, z, 0.07, n=8)
    with k.use('cloth', c):
        cw = max(0.6, w * 0.35)
        k.drape(cx - w / 2 - 0.4, cx - w / 2 - 0.4 + cw, y0, y0 + h + 0.1, z, 5, 0.07, tie=(0.38, -1, 0.6) if tie else None, rows=8)
        k.drape(cx + w / 2 + 0.4 - cw, cx + w / 2 + 0.4, y0, y0 + h + 0.1, z, 5, 0.07, tie=(0.38, 1, 0.6) if tie else None, rows=8)
        if valance:
            n = max(2, round(w / 1.2)); W = w + 1.0
            for i in range(n):
                a = cx - W / 2 + W * i / n; G = np.zeros((4, 9, 3))
                for r in range(4):
                    for j in range(9):
                        u = j / 8; G[r, j] = (a + W / n * u, y0 + h + 0.25 - (1 - r / 3) * (0.25 + 0.3 * math.sin(u * PI)), z + 0.1 + 0.04 * math.sin(r * 2 + u * 3))
                k.grid(G)


def french_door(k, w, h, c='#f0e8d8', kind='flat'):
    """Glazed leaf centred on x=0."""
    o = arch_pts(w, h, kind, 8); inner = opening(0, 0.35, w - 0.2, h - 0.47, kind, 8)
    with k.use('paint', c):
        k.prism(o, -0.03, 0.03, [inner], b=0.008)
        for i in range(1, 5): k.box(0, 0.35 + i * (h - 0.5) / 5, 0, w - 0.2, 0.03, 0.04, b=0)
        k.box(0, 0.35, 0, 0.03, h - 0.47, 0.04, b=0)
    with k.use('glass', '#b8d0e8'): k.shape(inner, 0); k.shape(inner, 0, back=True)


def double_door(k, name, w, h, origin=(0, 0, 0), fn=None, **kw):
    """Two leaves stored as prop_<name>_l / _r in doorway space."""
    for s, tag in ((-1, 'l'), (1, 'r')):
        with k.obj(f'prop_{name}_{tag}', solo=True, aodist=0.5):
            with k.at(s * w / 4, 0, 0):
                if fn: fn(k, w / 2, h, s)
                else:
                    with k.at(sc=(1 if s < 0 else -1, 1, 1)): door_leaf(k, w / 2, h, **kw)


def single_door(k, name, w, h, **kw):
    with k.obj(f'prop_{name}', solo=True, aodist=0.5): door_leaf(k, w, h, **kw)


def grime(y0=0.0, h=1.5, k_=0.35, seed=1, scale=0.7):
    """Shader for Kit.shade: darkens toward the floor with noise."""
    def f(W, N, C):
        t = np.clip(1 - (W[:, 1] - y0) / h, 0, 1)
        n = np.array([noise3(p, scale, seed) for p in W]) * 0.5 + 0.5
        return C * (1 - k_ * t * (0.5 + n))[:, None] * (0.92 + 0.16 * n)[:, None]
    return f


def far_window(k, cx, y0, w, h, kind='round', lit=False, frame=None, c=None):
    """Cheap window for distant facades, applied onto a wall at z=0."""
    o = opening(cx, y0, w, h, kind, 6)
    if frame:
        with k.use(frame[1], frame[0]): k.shape(offset2(o, w * 0.14), 0.03)
    with k.use('lamp' if lit == 'lamp' else 'glow' if lit else 'window', c or ('#e0a050' if lit else '#2c3444')): k.shape(o, 0.06)
    with k.use('paint', frame[0] if frame else '#cfc4b0'): k.box(cx, y0, 0.08, w * 0.06, h * 0.95, 0.04, b=0, skip='nbt'); k.box(cx, y0 + h * 0.5, 0.08, w, w * 0.06, 0.04, b=0, skip='n')
