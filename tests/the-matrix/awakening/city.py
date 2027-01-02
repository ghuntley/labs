"""Street architecture shared by the exterior sets. Facades are built in a local frame: x along the wall, +Z outward."""
import math
from kit import *
import props as pr

SHOPS = ['liquor', 'pawn', 'rooms', 'deli', 'laundry', 'noparking']


def cm():
    return dict(stone=L('concrete', 'stone', tint='#a39c8c'), dstone=L('concrete_dark'), brick=L('brick'), dbrick=L('brick_dark'), pbrick=L('brick_painted'),
                iron=L('metal_dark'), win=M('win_dark', '#0c1012', 0.15, 0.5), lit=M('scr_windows', emit='tex', k=1.4, tex=tex('windows')), shop=M('scr_shops', emit='tex', k=1.1, tex=tex('shops')), walk=L('pavement'), road=L('asphalt'), kerb=L('concrete'))


def window(b, C, x, y, z, w, h, lit=0.2):
    if b.rnd() < lit: b.panel(C['lit'], x, y, z, w, h, cell(b.r.randrange(8), 4, 2, 0.01))
    else: b.panel(C['win'], x, y, z, w, h, None)


def cornice(b, mat, w, y, k=1.0, dent=True):
    b.sweep(mat, [(0, 0), (0.1 * k, 0.05 * k), (0.12 * k, 0.3 * k), (0.3 * k, 0.4 * k), (0.55 * k, 0.5 * k), (0.6 * k, 0.7 * k), (0, 0.75 * k)], [(0, y, 0), (w, y, 0)])
    if dent:
        for i in range(int(w / 0.6)): b.box(mat, 0.3 + i * 0.6, y + 0.33 * k, 0.2 * k, 0.18, 0.14 * k, 0.2 * k)


def band(b, mat, w, y, d=0.12, h=0.2):
    b.bx(mat, 0, y, 0, w, y + h, d)


def facade(b, C, w, floors, mat=None, fh=3.4, base=4.2, bay=3.0, lit=0.2, detail=1, shops=True, depth=12, fire=False, trim=None, signs=0.45):
    """Masonry block occupying x 0..w, z -depth..0."""
    mat = mat or b.r.choice([C['brick'], C['dbrick'], C['stone'], C['pbrick']]); trim = trim or C['stone']
    H = base + floors * fh
    b.bx(mat, 0, 0, -depth, w, H, 0, skip='y')
    n = max(1, int(w / bay)); bw = w / n
    for f in range(floors):
        y = base + f * fh + 0.9
        for i in range(n):
            x = bw * (i + 0.5); ww, wh = min(1.4, bw * 0.5), fh * 0.52
            window(b, C, x, y + wh / 2, 0.02, ww, wh, lit)
            if detail:
                b.bx(trim, x - ww / 2 - 0.1, y - 0.12, 0, x + ww / 2 + 0.1, y, 0.14, skip='z')
                b.bx(trim, x - ww / 2 - 0.1, y + wh, 0, x + ww / 2 + 0.1, y + wh + 0.22, 0.08, skip='zY')
                b.panel(C['iron'], x, y + wh / 2, 0.04, ww, 0.05, None)
                if detail > 1: b.panel(C['iron'], x, y + wh / 2, 0.04, 0.05, wh, None)
                if detail > 1:
                    for s in (-1, 1): b.box(trim, x + s * (ww / 2 + 0.05), y + wh / 2, 0.05, 0.1, wh, 0.1)
                    if b.rnd() < 0.08: b.box(L('metal_brushed'), x, y + 0.2, 0.25, 0.7, 0.4, 0.5)
        if detail and f % 3 == 2: band(b, trim, w, base + (f + 1) * fh - 0.1)
    cornice(b, trim, w, H - 0.6, 1.2, bool(detail)); band(b, trim, w, base - 0.1, 0.2, 0.3)
    b.bx(mat, 0, H, -0.3, w, H + 0.8, 0)
    if detail > 1:
        for x in (0.25, w - 0.25): b.bx(trim, x - 0.25, base, 0, x + 0.25, H - 0.6, 0.12)
    if shops:
        ns = max(1, int(w / 6)); sw = w / ns
        for i in range(ns):
            x = sw * (i + 0.5); on = b.rnd() < signs
            b.bx(C['dstone'], x - sw / 2, 0, 0, x - sw / 2 + 0.4, base, 0.25)
            if on or b.rnd() < 0.3:
                b.panel(C['shop'] if on else C['win'], x + 0.2, 1.7, 0.03, sw - 0.8, 2.4, cell(b.r.randrange(4), 2, 2) if on else None)
                b.bx(C['iron'], x - sw / 2 + 0.5, 0, 0, x + sw / 2 - 0.1, 0.5, 0.12)
                for k in (-1, 0, 1): b.box(C['iron'], x + 0.2 + k * sw * 0.25, 1.7, 0.06, 0.08, 2.4, 0.08)
            else: b.bx(L('corrugated'), x - sw / 2 + 0.5, 0, 0, x + sw / 2 - 0.1, 3.0, 0.06)
            nm = b.r.choice(SHOPS[:5])
            if on or signs >= 0.45:
                b.box(C['iron'], x + 0.2, 3.5, 0.1, 3.4, 0.85, 0.2)
                b.panel(SIGNS(1.2) if on else SIGNS(), x + 0.2, 3.5, 0.21, 3.3, 0.8, sign_uv(nm))
            if b.rnd() < 0.3 and detail:
                aw = b.r.choice([M('awn1', '#4a1a18', 0.9, double=True), M('awn2', '#1c3a2c', 0.9, double=True)])
                b.quad(aw, (x - sw / 2 + 0.6, 2.5, 1.4), (x + sw / 2 - 0.2, 2.5, 1.4), (x + sw / 2 - 0.2, 3.05, 0.05), (x - sw / 2 + 0.6, 3.05, 0.05))
    if fire and floors > 2: fire_escape(b, C['iron'], w / 2, base, min(floors, 6), fh)
    return H


def fire_escape(b, mat, x, y0, n, fh=3.4, w=4.0, d=1.2):
    for f in range(n):
        y = y0 + f * fh + 0.6
        b.bx(mat, x - w / 2, y - 0.05, 0, x + w / 2, y, d)
        for yy in (0.5, 1.0):
            b.bx(mat, x - w / 2, y + yy, d - 0.03, x + w / 2, y + yy + 0.04, d)
            for s in (-1, 1): b.bx(mat, x + s * w / 2 - 0.02, y + yy, 0, x + s * w / 2 + 0.02, y + yy + 0.04, d)
        for i in range(9): b.box(mat, x - w / 2 + i * w / 8, y + 0.5, d, 0.03, 1.0, 0.03)
        if f < n - 1:
            s = 1 if f % 2 else -1
            for zz in (0.3, 0.9): b.rod(mat, (x - s * 1.5, y, zz), (x + s * 1.5, y + fh, zz), 0.03, 4)
            for i in range(1, 10): u = i / 10; b.box(mat, x - s * 1.5 + s * 3 * u, y + fh * u, 0.6, 0.25, 0.03, 0.6)


def row(b, C, x0, x1, z, yaw, length, floors=(4, 9), **kw):
    """Fill a frontage with varied blocks starting at (x0, z) heading along yaw."""
    with b.at(x0, 0, z, yaw):
        x = 0
        while x < length - 1:
            w = min(length - x, b.rnd(12, 24))
            if length - x - w < 8: w = length - x
            with b.at(x): facade(b, C, w, b.r.randint(*floors), fire=b.rnd() < 0.3, **kw)
            x += w


def roadway(b, C, length, half=6, walk=4, wet=False, marks=True):
    """Road along local Z centred on the origin."""
    road = L('asphalt_wet', wet=1) if wet else C['road']; wk = L('pavement', 'wet', wet=0.8) if wet else C['walk']
    h = length / 2
    b.quad(road, (-half, 0, h), (half, 0, h), (half, 0, -h), (-half, 0, -h))
    for s in (-1, 1):
        a, c = sorted((s * half, s * (half + walk)))
        b.bx(wk, a, -0.1, -h, c, 0.12, h, skip='y'); b.bx(C['kerb'], min(s * half, s * (half + 0.2)), -0.1, -h, max(s * half, s * (half + 0.2)), 0.13, h, skip='y')
    if marks:
        paint = M('roadpaint', '#a8a48c', 0.7)
        for i in range(int(length / 6)): b.flat(paint, 0, 0.01, -h + 3 + i * 6, 0.14, 3, None)


def tower(b, mat, x, z, w, d, h, y=0):
    b.bx(mat, x - w / 2, y, z - d / 2, x + w / 2, y + h, z + d / 2, skip='y')


def far_row(b, x0, z, yaw, length, h=(20, 50), y=0):
    """Cheap distant frontage using facade materials."""
    with b.at(x0, y, z, yaw):
        x = 0
        while x < length - 1:
            w = min(length - x, b.rnd(15, 30)); hh = b.rnd(*h)
            b.bx(L(b.r.choice(['facade_old', 'facade_brick', 'facade_office'])), x, 0, -15, x + w, hh, 0, skip='y'); x += w


def archway(b, mat, W, top, r, spring, d, n=14, cx=0.0, rise=None):
    """Solid wall x in [cx-W/2, cx+W/2], y 0..top, z -d..0 with an arched opening."""
    rise = rise or r
    b.bx(mat, cx - W / 2, 0, -d, cx - r, top, 0); b.bx(mat, cx + r, 0, -d, cx + W / 2, top, 0)
    pts = [(cx + r * math.cos(PI * i / n), spring + rise * math.sin(PI * i / n)) for i in range(n + 1)]
    for i in range(n):
        (xa, ya), (xb, yb) = pts[i], pts[i + 1]
        b.slab(mat, [(xb, yb), (xa, ya), (xa, top), (xb, top)], -d, 0)
