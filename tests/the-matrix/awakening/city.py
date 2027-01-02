"""Street architecture shared by the exterior sets. Facades are built in a local frame: x along the wall, +Z outward."""
import math, random
from kit import *
import props as pr

SHOPS = ['liquor', 'pawn', 'rooms', 'deli', 'laundry', 'noparking']


def cm():
    return dict(stone=L('concrete', 'stone', tint='#a39c8c'), dstone=L('concrete_dark'), brick=L('brick'), dbrick=L('brick_dark'), pbrick=L('brick_painted'), brick2=L('brick', 'b2', tint='#6e5a48'), stone2=L('concrete', 'stone3', tint='#7c7f78'),
                iron=L('metal_dark'), win=M('win_dark', '#141a1c', 0.12, 0.7), lit=M('scr_windows', emit='tex', k=1.2, tex=tex('windows')), shop=M('scr_shops', emit='tex', k=1.1, tex=tex('shops')), walk=L('pavement'), road=L('asphalt'), kerb=L('concrete'))


def window(b, C, x, y, z, w, h, lit=0.2):
    if b.rnd() < lit: b.panel(C['lit'], x, y, z, w, h, cell(b.r.randrange(8), 4, 2, 0.01))
    else: b.panel(C['win'], x, y, z, w, h, None)


def cornice(b, mat, w, y, k=1.0, dent=True):
    b.sweep(mat, [(0, 0), (0.1 * k, 0.05 * k), (0.12 * k, 0.3 * k), (0.3 * k, 0.4 * k), (0.55 * k, 0.5 * k), (0.6 * k, 0.7 * k), (0, 0.75 * k)], [(0, y, 0), (w, y, 0)])
    if dent:
        for i in range(int(w / 0.6)): b.box(mat, 0.3 + i * 0.6, y + 0.33 * k, 0.2 * k, 0.18, 0.14 * k, 0.2 * k)


def band(b, mat, w, y, d=0.12, h=0.2):
    b.bx(mat, 0, y, 0, w, y + h, d)


def skin(b, mat, w, y0, y1, holes, d=0.18):
    """A masonry skin standing `d` proud of z=0 with openings cut through it, so windows sit in real reveals.
    holes: rows of (sill, top, [(x0, x1), ...])."""
    y = y0
    def face(a, c, lo, hi):
        if c - a > 1e-3 and hi - lo > 1e-3: b.quad(mat, (a, lo, d), (c, lo, d), (c, hi, d), (a, hi, d))
    for lo, hi, cols in holes:
        face(0, w, y, lo); x = 0
        for a, c in cols:
            face(x, a, lo, hi); x = c
            b.quad(mat, (a, lo, d), (a, lo, 0), (a, hi, 0), (a, hi, d)); b.quad(mat, (c, lo, 0), (c, lo, d), (c, hi, d), (c, hi, 0))
            b.quad(mat, (a, hi, 0), (c, hi, 0), (c, hi, d), (a, hi, d)); b.quad(mat, (a, lo, d), (c, lo, d), (c, lo, 0), (a, lo, 0))
        face(x, w, lo, hi); y = hi
    face(0, w, y, y1)
    b.quad(mat, (0, y0, 0), (0, y0, d), (0, y1, d), (0, y1, 0)); b.quad(mat, (w, y0, d), (w, y0, 0), (w, y1, 0), (w, y1, d))


def _own(b):
    """A random stream for added detail, so the layout drawn from b.r stays as it was."""
    if not hasattr(b, 'r2'): b.r2 = random.Random(len(b.g.v) + 77)
    return b.r2


def crown(b, C, mat, trim, w, H, depth=12):
    """Break up a roofline: coping, a pediment or piers, chimney stacks, a tank or plant."""
    R = _own(b)
    with b.plain():
        b.bx(trim, -0.05, H + 0.8, -0.36, w + 0.05, H + 0.92, 0.28, skip='y')
        k = R.randrange(4)
        if k == 0: b.slab(trim, [(w / 2 - 2.5, H + 0.9), (w / 2 + 2.5, H + 0.9), (w / 2, H + 2.4)], -0.2, 0.15)
        elif k == 1:
            b.bx(mat, w / 2 - 2, H + 0.9, -0.3, w / 2 + 2, H + 2.2, 0.2, skip='y'); b.bx(trim, w / 2 - 2.15, H + 2.2, -0.4, w / 2 + 2.15, H + 2.4, 0.32)
        for x in (0.4, w - 0.4):
            if k != 3: b.bx(trim, x - 0.4, H + 0.9, -0.5, x + 0.4, H + 1.8, 0.3, skip='y'); b.cyl(trim, x, H + 1.8, -0.1, 0.3, 0.6, 6, 0.05)
        for _ in range(R.randint(1, 3)):
            x, z = R.uniform(1.5, w - 1.5), -R.uniform(2, depth - 2); hh = R.uniform(1.5, 3.5)
            b.on(mat, x, H, z, 1.0, hh, 0.7); b.on(trim, x, H + hh, z, 1.2, 0.15, 0.9)
        if R.random() < 0.4:
            x, z = R.uniform(3, w - 3), -R.uniform(4, depth - 3)
            for sx in (-1, 1):
                for sz in (-1, 1): b.rod(C['iron'], (x + sx, H, z + sz), (x + sx, H + 3, z + sz), 0.08, 4)
            b.cyl(M('tankwood', '#4a3c30', 0.9), x, H + 3, z, 1.7, 3.2, 10); b.cyl(C['iron'], x, H + 6.2, z, 1.85, 1.2, 10, 0.05)
        else:
            x = R.uniform(3, w - 3); b.on(C['dstone'], x, H, -5, 3, 2.4, 3); b.rod(C['iron'], (x, H + 2.4, -5), (x, H + 6, -5), 0.04, 4)


def facade(b, C, w, floors, mat=None, fh=3.4, base=4.2, bay=3.0, lit=0.2, detail=1, shops=True, depth=12, fire=False, trim=None, signs=0.45, style=None, dress=False):
    """Masonry block occupying x 0..w, z -depth..0."""
    mat = mat or b.r.choice([C['brick'], C['dbrick'], C['stone'], C['pbrick'], C['brick2'], C['stone2']]); trim = trim or C['stone']
    style = b.r.randrange(3) if style is None else style
    H = base + floors * fh
    n = max(1, int(w / bay)); bw = w / n
    ww, wh = min(1.5, bw * (0.42, 0.55, 0.62)[style]), fh * (0.55, 0.52, 0.48)[style]
    R = _own(b)
    if detail:
        D = 0.2
        b.bx(mat, 0, 0, -depth, w, H, 0, skip='yZ'); b.quad(mat, (0, 0, 0), (w, 0, 0), (w, base, 0), (0, base, 0))
        cols = [(bw * (i + 0.5) - ww / 2, bw * (i + 0.5) + ww / 2) for i in range(n)]
        skin(b, mat, w, base, H, [(base + f * fh + 0.9, base + f * fh + 0.9 + wh, cols) for f in range(floors)], D)
        with b.at(0, 0, D):
            for f in range(floors):
                y = base + f * fh + 0.9
                for i in range(n):
                    x = bw * (i + 0.5)
                    window(b, C, x, y + wh / 2, -D + 0.02, ww, wh, lit)
                    b.bx(trim, x - ww / 2 - 0.1, y - 0.12, -D, x + ww / 2 + 0.1, y + 0.02, 0.12, skip='z')
                    b.panel(C['iron'], x, y + wh / 2, -D + 0.05, ww, 0.06, None)
                    if style or detail > 1: b.panel(C['iron'], x, y + wh / 2, -D + 0.05, 0.05, wh, None)
                    if style == 0:
                        b.bx(trim, x - ww / 2 - 0.12, y + wh, 0, x + ww / 2 + 0.12, y + wh + 0.25, 0.06, skip='z')
                        if detail > 1 or f == floors - 1: b.bx(trim, x - 0.14, y + wh - 0.05, 0, x + 0.14, y + wh + 0.35, 0.1, skip='z')
                    elif style == 1 and detail > 1:
                        for s in (-1, 1): b.bx(trim, x + s * (ww / 2 + 0.06) - 0.06, y, 0, x + s * (ww / 2 + 0.06) + 0.06, y + wh + 0.1, 0.05, skip='z')
                        b.bx(trim, x - ww / 2 - 0.2, y + wh, 0, x + ww / 2 + 0.2, y + wh + 0.14, 0.14, skip='z')
                    if b.rnd() < (0.1 if detail > 1 else 0.05):
                        b.box(L('metal_brushed'), x + 0.1, y + 0.22, 0.1, 0.7, 0.42, 0.6)
                        if dress:
                            for q in range(4): b.panel(C['iron'], x + 0.1, y + 0.1 + q * 0.08, 0.405, 0.56, 0.03, None)
                            decal(b, 'rust', x + 0.1, y - 0.6, 0.008, 0.8, 0.9)
                    elif dress and f < 4 and R.random() < 0.3: decal(b, 'drip', x, y - 0.62, 0.008, ww, 1.0)
                if style == 2: band(b, trim, w, y - 0.3, 0.06, 0.16)
                elif f % 3 == 2: band(b, trim, w, base + (f + 1) * fh - 0.1)
            if style == 1:
                for i in range(n + 1): b.bx(mat, max(0, i * bw - 0.3), base, 0, min(w, i * bw + 0.3), H - 0.6, 0.16, skip='z')
            elif detail > 1:
                for x in (0.25, w - 0.25): b.bx(trim, x - 0.25, base, 0, x + 0.25, H - 0.6, 0.12)
            cornice(b, trim, w, H - 0.6, 1.2, True)
        band(b, trim, w, base - 0.15, 0.35, 0.35)
        if dress:
            with b.plain():
                px = 0.7 if R.random() < 0.5 else w - 0.7
                b.rod(C['iron'], (px, base, 0.45), (px, H - 0.6, 0.45), 0.07, 6); b.box(C['iron'], px, H - 0.8, 0.45, 0.35, 0.4, 0.3)
                for f in range(floors): b.box(C['iron'], px, base + 0.5 + f * fh, 0.35, 0.2, 0.06, 0.3)
    else:
        b.bx(mat, 0, 0, -depth, w, H, 0, skip='y')
        for f in range(floors):
            y = base + f * fh + 0.9
            for i in range(n): window(b, C, bw * (i + 0.5), y + wh / 2, 0.02, ww, wh, lit)
        cornice(b, trim, w, H - 0.6, 1.2, False); band(b, trim, w, base - 0.1, 0.2, 0.3)
    with b.plain(): b.bx(mat, 0, H, -0.3, w, H + 0.8, 0.2 if detail else 0)
    if dress and detail: crown(b, C, mat, trim, w, H, depth)
    if shops:
        ns = max(1, int(w / 6)); sw = w / ns
        for i in range(ns):
            x = sw * (i + 0.5); on = b.rnd() < signs
            b.bx(C['dstone'], x - sw / 2, 0, 0, x - sw / 2 + 0.4, base, 0.25)
            if on or b.rnd() < 0.3:
                b.panel(C['shop'] if on else C['win'], x + 0.2, 1.7, 0.03, sw - 0.8, 2.4, cell(b.r.randrange(4), 2, 2) if on else None)
                b.bx(C['iron'], x - sw / 2 + 0.5, 0, 0, x + sw / 2 - 0.1, 0.5, 0.12)
                for k in (-1, 0, 1): b.box(C['iron'], x + 0.2 + k * sw * 0.25, 1.7, 0.06, 0.08, 2.4, 0.08)
                if dress:
                    b.bx(C['iron'], x - sw / 2 + 0.5, 2.86, 0, x + sw / 2 - 0.1, 3.0, 0.14); b.bx(C['iron'], x - sw / 2 + 0.5, 2.3, 0, x + sw / 2 - 0.1, 2.36, 0.1)
                    if R.random() < 0.5: decal(b, 'notice', x + 0.2 + sw * 0.12, 1.5, 0.04, 0.4, 0.5)
            else:
                b.bx(L('corrugated'), x - sw / 2 + 0.5, 0, 0, x + sw / 2 - 0.1, 3.0, 0.06)
                if dress:
                    b.bx(C['iron'], x - sw / 2 + 0.45, 2.9, 0, x + sw / 2 - 0.05, 3.1, 0.3)
                    for e in (x - sw / 2 + 0.5, x + sw / 2 - 0.1): b.box(C['iron'], e, 1.5, 0.08, 0.1, 3.0, 0.1)
                    k = R.random()
                    if k < 0.4: decal(b, R.choice(['tag', 'tag2']), x + R.uniform(-0.8, 1.2), 1.4, 0.07, 2.4, 1.8)
                    elif k < 0.8:
                        for q in range(R.randint(2, 4)): decal(b, 'poster', x - 1 + q * 0.7, 1.5 + R.uniform(-0.1, 0.1), 0.07 + q * 0.002, 0.65, 0.8, roll=R.uniform(-0.08, 0.08))
                    decal(b, 'rust', x + R.uniform(-1, 1.4), 2.3, 0.08, 1.6, 1.2)
            if dress and R.random() < 0.6: decal(b, R.choice(['dirt', 'drip', 'crack']), x + 0.2 + R.choice((-1, 1)) * (sw / 2 - 0.9), 3.6, 0.01, 1.0, 0.8)
            nm = b.r.choice(SHOPS[:5])
            if on or signs >= 0.45:
                b.box(C['iron'], x + 0.2, 3.5, 0.1, 3.4, 0.85, 0.2)
                b.panel(SIGNS(1.2) if on else SIGNS(), x + 0.2, 3.5, 0.21, 3.3, 0.8, sign_uv(nm))
            if b.rnd() < 0.3 and detail:
                aw = b.r.choice([M('awn1', '#4a1a18', 0.9, double=True), M('awn2', '#1c3a2c', 0.9, double=True)])
                b.quad(aw, (x - sw / 2 + 0.6, 2.5, 1.4), (x + sw / 2 - 0.2, 2.5, 1.4), (x + sw / 2 - 0.2, 3.05, 0.05), (x - sw / 2 + 0.6, 3.05, 0.05))
                if dress:
                    a0, a1 = x - sw / 2 + 0.6, x + sw / 2 - 0.2
                    b.quad(aw, (a0, 2.28, 1.4), (a1, 2.28, 1.4), (a1, 2.5, 1.4), (a0, 2.5, 1.4))
                    for e in (a0, a1):
                        b.add(aw, [(e, 2.5, 1.4), (e, 3.05, 0.05), (e, 2.5, 0.05)], [(0, 1, 2)]); b.rod(C['iron'], (e, 2.0, 0.05), (e, 2.5, 1.4), 0.015, 4)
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


def roadway(b, C, length, half=6, walk=4, wet=False, marks=True, dress=0, at=0):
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
    if dress:
        # Wear over the middle `dress` metres: patches, cracks, oil, skids, gum and joints between kerbstones.
        with b.at(0, 0, at): road_wear(b, min(h, dress / 2), half, walk)


def road_wear(b, d, half, walk):
    R = _own(b); joint = M('joint', '#1c1c1a', 0.9)
    for i in range(int(d * 2 / 1.5)):
        z = -d + i * 1.5
        for s in (-1, 1): b.flat(joint, s * (half + 0.1), 0.133, z, 0.2, 0.015, None); b.panel(joint, s * (half - 0.003), 0.06, z, 0.015, 0.13, None, -s * PI / 2)
    for i in range(int(d * 0.7)):
        k = R.choice(['patch', 'crack', 'crack2', 'oil', 'oil', 'skid', 'dirt']); z = R.uniform(-d, d)
        x = R.choice((-1, 1)) * (R.uniform(half - 1.8, half - 1.0) if k == 'oil' else R.uniform(0.8, half - 1.2))
        sz = R.uniform(1.4, 2.6)
        if k == 'skid': floor_decal(b, k, x, 0.006, z, 3.2, 7, R.uniform(-0.1, 0.1))
        else: floor_decal(b, k, x, 0.006 + (i % 5) * 0.0005, z, sz, sz * (1.4 if k == 'patch' else 1), R.uniform(0, 6) if k != 'patch' else R.choice((0, PI / 2)))
    for i in range(int(d * 0.8)):
        s = R.choice((-1, 1)); k = R.choice(['gum', 'gum', 'dirt', 'crack', 'damp'])
        floor_decal(b, k, s * (half + R.uniform(0.9, walk - 0.9)), 0.124, R.uniform(-d, d), R.uniform(1.0, 1.6), yaw=R.uniform(0, 6))
        if i % 3 == 0: floor_decal(b, 'dirt', s * (half - 0.4), 0.007, R.uniform(-d, d), 0.9, 4)


def tower(b, mat, x, z, w, d, h, y=0):
    b.bx(mat, x - w / 2, y, z - d / 2, x + w / 2, y + h, z + d / 2, skip='y')


def far_row(b, x0, z, yaw, length, h=(20, 50), y=0):
    """Cheap distant frontage using facade materials."""
    with b.at(x0, y, z, yaw):
        x = 0
        while x < length - 1:
            w = min(length - x, b.rnd(15, 30)); hh = b.rnd(*h)
            m = L(b.r.choice(['facade_old', 'facade_brick', 'facade_office'])); b.bx(m, x, 0, -15, x + w, hh, 0, skip='y')
            R = _own(b); cap = L('concrete_dark')
            with b.plain():
                b.bx(cap, x - 0.2, hh - 0.6, -15.2, x + w + 0.2, hh + 0.6, 0.3, skip='y')
                if R.random() < 0.6: b.bx(m, x + w * 0.2, hh, -12, x + w * 0.8, hh + R.uniform(3, 8), -3, skip='y')
                else: b.bx(cap, x + w * 0.3, hh, -9, x + w * 0.5, hh + 3.5, -5, skip='y')
            x += w


def archway(b, mat, W, top, r, spring, d, n=14, cx=0.0, rise=None):
    """Solid wall x in [cx-W/2, cx+W/2], y 0..top, z -d..0 with an arched opening."""
    rise = rise or r
    b.bx(mat, cx - W / 2, 0, -d, cx - r, top, 0); b.bx(mat, cx + r, 0, -d, cx + W / 2, top, 0)
    pts = [(cx + r * math.cos(PI * i / n), spring + rise * math.sin(PI * i / n)) for i in range(n + 1)]
    for i in range(n):
        (xa, ya), (xb, yb) = pts[i], pts[i + 1]
        b.slab(mat, [(xb, yb), (xa, ya), (xa, top), (xb, top)], -d, 0)
