"""Close-range exteriors of the rooftop set: the fire escape on the hotel and the street canyon under the great leap.
Built in their own groups so the view can light them and leave them out when the camera is far away."""
import random
from kit import *
import props as pr
from city import skin, cornice, facade


def bar(b, mat, a, c, t=0.04):
    """Square-section member between two points."""
    b.tube(mat, [a, c], t * 0.7, 4, smooth=False)


def landing(b, mat, x0, x1, y, d, step=0.12, rail=True, gap=None, fine=True):
    """Slatted iron landing against z=0 with a balustrade. gap=(xa, xb) leaves an opening in the deck."""
    for z in (0.05, d): b.bx(mat, x0, y - 0.14, z - 0.03, x1, y, z + 0.03)
    for x in (x0, x1): b.bx(mat, x - 0.03, y - 0.14, 0, x + 0.03, y, d)
    n = int(d / step)
    for i in range(n):
        z = 0.1 + i * (d - 0.15) / n
        spans = [(x0, x1)] if not gap or z < gap[2] else [(x0, gap[0]), (gap[1], x1)]
        for a, c in spans:
            if fine: b.bx(mat, a, y - 0.04, z, c, y, z + 0.05, skip='xX')
            else: b.quad(mat, (a, y, z + 0.06), (c, y, z + 0.06), (c, y, z), (a, y, z))
    k = max(2, int((x1 - x0) / 1.6))
    for i in range(k + 1):
        x = x0 + 0.1 + i * (x1 - x0 - 0.2) / k
        bar(b, mat, (x, y - 0.1, 0), (x, y - 0.1, d), 0.06)
        bar(b, mat, (x, y - 1.3, 0.02), (x, y - 0.12, d * 0.85), 0.05)
    if not rail: return
    if fine:
        # corner posts, a mid rail and a band of X bracing under the handrail
        for x in (x0, x1): b.bx(mat, x - 0.035, y, d - 0.035, x + 0.035, y + 1.12, d + 0.035)
        b.bx(mat, x0, y + 0.78, d - 0.02, x1, y + 0.81, d + 0.02)
        m = max(2, int((x1 - x0) / 0.5)); w = (x1 - x0) / m
        for i in range(m):
            a = x0 + i * w; bar(b, mat, (a, y + 0.8, d), (a + w, y + 1.05, d), 0.018); bar(b, mat, (a, y + 1.05, d), (a + w, y + 0.8, d), 0.018)
        for x in (x0, x1):
            for i in range(int(d / 0.5)):
                a = i * 0.5; bar(b, mat, (x, y + 0.8, a), (x, y + 1.05, a + 0.5), 0.018); bar(b, mat, (x, y + 1.05, a), (x, y + 0.8, a + 0.5), 0.018)
            b.bx(mat, x - 0.02, y + 0.78, 0, x + 0.02, y + 0.81, d)
    for yy in (0.12, 1.05):
        b.bx(mat, x0, y + yy, d - 0.03, x1, y + yy + 0.05, d + 0.03)
        for x in (x0, x1): b.bx(mat, x - 0.03, y + yy, 0, x + 0.03, y + yy + 0.05, d)
    sp = 0.16 if fine else 0.4
    for i in range(int((x1 - x0) / sp) + 1):
        x = x0 + i * sp
        if fine: b.bx(mat, x - 0.012, y, d - 0.012, x + 0.012, y + 0.8, d + 0.012, skip='yY')
        else: b.panel(mat, x, y + 0.52, d, 0.04, 1.05, None)
    for x in (x0, x1):
        for i in range(int(d / sp)):
            b.bx(mat, x - 0.012, y, i * sp, x + 0.012, y + (0.8 if fine else 1.05), i * sp + 0.024, skip='yY')


def flight(b, mat, xa, ya, xb, yb, z0, z1, n=14):
    """Open iron stair between two landings."""
    for z in (z0, z1):
        b.slab(mat, [(xa, ya - 0.2), (xb, yb - 0.2), (xb, yb + 0.02), (xa, ya + 0.02)], z - 0.015, z + 0.015)
        bar(b, mat, (xa, ya + 0.95, z), (xb, yb + 0.95, z), 0.04)
        if n > 10: bar(b, mat, (xa, ya + 0.5, z), (xb, yb + 0.5, z), 0.025)
        for i in range(0, n + 1, 3 if n > 10 else 4):
            u = i / n; x, y = xa + (xb - xa) * u, ya + (yb - ya) * u
            bar(b, mat, (x, y, z), (x, y + 0.95, z), 0.025)
    w = abs(xb - xa) / n
    for i in range(1, n):
        u = i / n; x, y = xa + (xb - xa) * u, ya + (yb - ya) * u
        if n > 10:
            for k in (-1, 0, 1): b.box(mat, x + k * w * 0.36, y, (z0 + z1) / 2, w * 0.22, 0.03, z1 - z0, skip='zZ')
        else: b.box(mat, x, y, (z0 + z1) / 2, w * 1.1, 0.03, z1 - z0)


def stack(b, mat, x0, x1, y0, n, fh, d=1.4, fine=0):
    """A run of landings joined by zigzag stairs."""
    for f in range(n):
        y = y0 + f * fh; s = 1 if f % 2 else -1; cx = (x0 + x1) / 2; h = (x1 - x0) * 0.3; fn = f >= n - fine
        landing(b, mat, x0, x1, y, d, 0.14 if fn else 0.3, gap=(cx - h, cx + h, d * 0.45) if f else None, fine=fn)
        if f < n - 1: flight(b, mat, cx - s * h, y, cx + s * h, y + fh, d * 0.5, d - 0.08, 14 if fn else 8)


def relief(b, C, R, mat, trim, w, y0, y1, fh=3.4, bay=3.0, ww=1.5, wh=2.0, d=0.3, lit=0.15, skip=(), force=None, piers=True, frame=None, ac=0.08):
    """Masonry front with deep window reveals, sills, lintels, string courses and piers. Origin bottom left, +Z out.
    skip: x ranges left blank. force: {(floor, bay): atlas cell}."""
    n = max(1, round(w / bay)); bw = w / n; floors = int((y1 - y0) / fh)
    xs = [(i, bw * (i + 0.5)) for i in range(n) if not any(a < bw * (i + 0.5) < c for a, c in skip)]
    cols = [(x - ww / 2, x + ww / 2) for _, x in xs]
    sill = lambda f: y0 + f * fh + (fh - wh) * 0.55
    skin(b, mat, w, y0, y1, [(sill(f), sill(f) + wh, cols) for f in range(floors)], d)
    frame = frame or C['iron']
    for f in range(floors):
        y = sill(f)
        for i, x in xs:
            cell_i = (force or {}).get((f, i))
            if cell_i is None and R.random() < lit: cell_i = R.randrange(8)
            if cell_i is not None: b.panel(C['lit'], x, y + wh / 2, 0.02, ww, wh, cell(cell_i, 4, 2, 0.01))
            else: b.panel(C['win'], x, y + wh / 2, 0.02, ww, wh, None)
            b.panel(frame, x, y + wh / 2, 0.08, ww, 0.08, None); b.panel(frame, x, y + wh / 2, 0.08, 0.06, wh, None)
            b.bx(trim, x - ww / 2 - 0.12, y - 0.14, 0, x + ww / 2 + 0.12, y + 0.02, d + 0.14, skip='z')
            b.bx(trim, x - ww / 2 - 0.15, y + wh, d, x + ww / 2 + 0.15, y + wh + 0.26, d + 0.07, skip='z')
            if R.random() < ac:
                b.box(L('metal_brushed', 'galv', rough=0.5), x + 0.15, y + 0.24, d + 0.1, 0.7, 0.44, 0.6)
                b.panel(C['iron'], x + 0.15, y + 0.24, d + 0.41, 0.55, 0.3, None)
        if f % 2 == 1: b.bx(trim, 0, y0 + (f + 1) * fh - 0.15, d, w, y0 + (f + 1) * fh + 0.1, d + 0.16, skip='z')
    if piers:
        for i in range(n + 1):
            x = i * bw
            if any(a < x < c for a, c in skip): continue
            b.bx(mat, max(0, x - 0.28), y0, d, min(w, x + 0.28), y1, d + 0.22, skip='zyY')
    return xs, sill


def shopfront(b, C, R, w, y, h=4.4, d=0.3):
    """Ground storey: lit shop windows, signs and awnings."""
    ns = max(1, round(w / 5)); sw = w / ns
    b.bx(C['dstone'], 0, y, 0, w, y + h, 0.02, skip='zyY')
    b.bx(C['dstone'], 0, y + h - 0.2, 0, w, y + h + 0.15, d + 0.3, skip='z')
    for i in range(ns):
        x = sw * (i + 0.5)
        b.bx(C['dstone'], i * sw, y, 0, i * sw + 0.5, y + h, d + 0.1, skip='zyY')
        on = R.random() < 0.7
        if on:
            b.panel(C['shop'], x + 0.2, y + 1.7, 0.05, sw - 0.9, 2.4, cell(R.randrange(4), 2, 2))
            b.panel(SIGNS(1.2), x + 0.2, y + 3.6, 0.3, 3.0, 0.75, sign_uv(R.choice(['liquor', 'pawn', 'rooms', 'deli', 'laundry'])))
            b.bx(C['iron'], x - 1.35, y + 3.2, 0, x + 1.75, y + 4.0, 0.28, skip='z')
        else: b.panel(C['iron'], x + 0.2, y + 1.6, 0.05, sw - 0.9, 3.0, None)
        if on and R.random() < 0.55:
            aw = R.choice([L('fabric', 'awn1', tint='#6a2420', double=True), L('fabric', 'awn2', tint='#24503a', double=True)])
            a, c = x - sw / 2 + 0.7, x + sw / 2 - 0.3
            b.quad(aw, (a, y + 2.6, 1.8), (c, y + 2.6, 1.8), (c, y + 3.15, 0.1), (a, y + 3.15, 0.1))
            b.panel(aw, (a + c) / 2, y + 2.45, 1.8, c - a, 0.3, None)


def car(b, C, paint, lights=True, kind=0):
    """Low car for viewing from above, along +X."""
    if kind == 2:  # box van
        b.bx(paint, -3, 0.5, -1.1, 1.6, 3.0, 1.1, skip='y'); b.bx(paint, 1.6, 0.4, -1.0, 3.0, 2.2, 1.0, skip='y')
        b.quad(C['win'], (3.01, 1.3, 0.9), (3.01, 1.3, -0.9), (3.01, 2.0, -0.9), (3.01, 2.0, 0.9)); L2, W2 = 3.0, 1.0
    else:
        L2, W2 = 2.3, 0.92
        b.slab(paint, [(-L2, 0.3), (L2, 0.3), (L2, 0.8), (L2 - 0.3, 0.95), (-L2 + 0.1, 0.98), (-L2, 0.85)], -W2, W2)
        b.slab(C['win'], [(-1.4, 0.95), (1.0, 0.95), (0.45, 1.42), (-0.95, 1.42)], -0.78, 0.78)
        b.bx(paint, -0.95, 1.4, -0.76, 0.45, 1.46, 0.76, skip='y')
        if kind == 1: b.box(E('taxisign', '#ffe8a0', 3), -0.2, 1.56, 0, 0.25, 0.2, 0.6)
    if lights:
        for o in (-0.6, 0.6):
            b.box(E('carhead', '#fff0d0', 8), L2, 0.7, o, 0.08, 0.16, 0.36)
            b.box(E('cartail', '#ff2010', 6), -L2, 0.78, o, 0.08, 0.16, 0.36)


# ---------------------------------------------------------------- fire escape
def escape(b, C, P, G, ESC, neon):
    """West face of the hotel. Local x runs along world +Z from z=12, local +Z runs out along world -X."""
    R = random.Random(5); ey = ESC['y']; lz = ESC['out']
    iron = L('metal_painted', 'esciron', tint='#6c7c78', rough=0.45, metal=0.3)
    brick = L('brick', 'hotelwall', tint='#6e6458'); trim = C['stone']
    with b.group('escape'):
        with b.at(-96, 0, 12, -PI / 2):
            b.quad(brick, (-10, G, 0.01), (10, G, 0.01), (10, 0.7, 0.01), (-10, 0.7, 0.01))
            fh = 3.4
            # bays every 2.5 m; the middle one stays blank for the ladder
            y0 = ey - 7 * fh
            with b.at(-10):
                force = {(7, 5): 3, (8, 3): 0, (9, 5): 2, (8, 2): 5, (6, 5): 1, (9, 3): 3, (7, 3): 6, (5, 3): 4, (8, 6): 1}
                relief(b, C, R, brick, trim, 20, y0, 0.2, fh, 20 / 9, 1.2, 1.9, 0.22, 0.16, skip=((9, 11),), force=force, piers=False, frame=L('wood_worn'), ac=0.05)
                for x in (8.9, 11.1): b.bx(brick, x - 0.22, y0, 0.22, x + 0.22, 0.2, 0.4, skip='zyY')
                b.bx(C['dstone'], 0, G, 0, 20, y0, 0.3, skip='zy')
            # the landing she climbs out onto
            landing(b, iron, -1.7, 2.6, ey, 2.4)
            # ladder to the roof, stood off the wall on brackets
            for s in (-0.26, 0.26):
                b.tube(iron, [(s, ey, lz), (s, 1.9, lz), (s, 2.2, lz - 0.25), (s, 2.0, -0.5), (s, 1.0, -0.5)], 0.03, 6)
                for j in range(6): bar(b, iron, (s, ey + 0.8 + j * 1.6, 0), (s, ey + 0.8 + j * 1.6, lz), 0.03)
            for j in range(34): b.rod(iron, (-0.26, ey + 0.3 + j * 0.3, lz), (0.26, ey + 0.3 + j * 0.3, lz), 0.018, 5)
            # zigzag stairs below the landing and a second stack beside it, running to the roof
            with b.at(0, 0, 0.2):
                stack(b, iron, -1.6, 2.4, ey - 6 * fh, 6, fh, 1.5, fine=1)
                flight(b, iron, 0.4, ey - fh, 1.6, ey - 0.05, 0.75, 1.4, 8)
                stack(b, iron, -6.6, -1.9, ey - 6 * fh, 8, fh, 1.5, fine=3)
            # the block carries on down the alley
            b.bx(C['dbrick'], -34, G, -24, -10, -1.5, 0, skip='y')
            with b.at(-34):
                relief(b, C, R, C['dbrick'], trim, 24, y0 + 3 * fh, -1.6, fh, 3.0, 1.3, 1.9, 0.2, 0.14, piers=False, ac=0)
                b.bx(C['dstone'], 0, G, 0, 24, y0 + 3 * fh, 0.3, skip='zy')
                with b.at(0, 0, 0.2):
                    cornice(b, trim, 24, -2.4, 1.0, False); b.bx(C['dbrick'], 0, -1.6, -0.5, 24, -0.8, 0, skip='y')
                    stack(b, iron, 9, 13.5, ey - 3 * fh, 4, fh, 1.3)
            # drainpipes, conduit and a vent duct
            for x, r, m in ((3.3, 0.09, iron), (3.55, 0.05, L('metal_rust')), (-8.9, 0.1, iron)):
                b.cyl(m, x, G, 0.4, r, 1.2 - G, 8, caps=False)
                for j in range(12): b.box(iron, x, G + 2 + j * 3, 0.3, r * 2.6, 0.06, 0.3)
            b.bx(L('metal_brushed', 'galv', rough=0.5), 7.5, G + 4, 0.22, 8.2, 1.6, 0.8, skip='z')
            for j in range(14): b.bx(iron, 7.46, G + 5 + j * 2.4, 0.22, 8.24, G + 5.1 + j * 2.4, 0.84, skip='z')
            for j, yy in enumerate((-3.9, -4.1, -11.2)): b.cable(C['iron'], (-10, yy, 0.6), (10, yy - 0.4, 0.6), 0.5 + j * 0.2, 0.015, 10, 3)
            # things tenants leave on the landings
            from scanmesh import Kit
            K = Kit('kit_street')
            with b.extra(3):
                K.put(b, 'ac', -5.9, ey + 0.02, 0.5, 0, sc=1.0); K.put(b, 'ac', -2.6, ey - fh + 0.02, 0.5, 0, sc=1.0); K.put(b, 'ac', 4.45, ey + fh + 0.9, 0.45, 0)
                K.put(b, 'bag', -2.5, ey + fh, 0.6, 1, h=0.6); K.put(b, 'jerry', 2.1, ey, 0.6, 0.4); K.put(b, 'util', 6.6, ey - 1, 0.45, 0)
                for x, z in ((-2, 10.8), (4, 2.6), (6.5, 2.4), (7.2, 3.0)): K.put(b, 'bag', x, G, z, x, h=0.8)
                K.put(b, 'bin', -7.8, G + 0.12, 1.0, 0.5); K.put(b, 'drum', 7.8, G + 0.12, 1.2)
            # caged wall lamps
            for x, y in ESC['lamps']:
                b.box(iron, x, y + 0.2, 0.4, 0.08, 0.06, 0.4); b.cyl(iron, x, y + 0.1, 0.6, 0.22, 0.12, 10, 0.05)
                b.ball(E('alleylamp', '#ffd8a0', 8), x, y + 0.02, 0.6, 0.09, 8)
            # blade sign further down the wall
            sx, sy = ESC['sign']
            b.bx(C['iron'], sx - 0.12, sy - 3, 0.8, sx + 0.12, sy + 3, 2.6)
            for s in (-1, 1):
                with b.at(sx + s * 0.13, sy, 1.7, s * PI / 2):
                    with b.at(0, 0, 0, rz=PI / 2): b.panel(neon, 0, 0, 0, 5.6, 1.7, cell(0, 2, 4))
            for yy in (-2.5, 2.5): bar(b, iron, (sx, sy + yy, 0), (sx, sy + yy, 0.9), 0.08)
            # the wall opposite and the alley floor
            b.r, keep = R, b.r
            with b.at(20, G, 13, PI):
                facade(b, C, 22, 9, C['dbrick'], detail=1, shops=False, lit=0.1, fire=True, style=0)
                with b.at(22): facade(b, C, 18, 10, C['brick2'], detail=1, shops=False, lit=0.12, style=1)
                with b.at(40): facade(b, C, 20, 8, C['stone2'], detail=1, shops=False, lit=0.1, fire=True, style=2)
            with b.at(-40, G, 24, PI / 2): facade(b, C, 34, 10, C['dbrick'], detail=0, shops=False, lit=0.2, style=1)
            b.r = keep
            for j in range(6): b.cable(C['iron'], (-26 + j * 7, -14 - (j % 3) * 4, 0.3), (-24 + j * 7, -15 - (j % 3) * 4, 12.8), 1.2, 0.02, 8, 3)
            b.flat(L('asphalt_wet', 'alley', wet=0.8), -10, G + 0.02, 6.5, 60, 13, None)
            for s in (0.9, 12.1): b.bx(C['walk'], -40, G, s - 0.9, 20, G + 0.12, s + 0.9, skip='y')
            for x in (-8, 0, 8, 16, -16): b.flat(M('roadpaint', '#a8a48c', 0.7), x, G + 0.03, 6.5, 3, 0.14, None)
            with b.at(5, G, 1.4): pr.dumpster(b, M('dump', '#24382c', 0.6), P)
            with b.at(-6, G, 11.6, PI): pr.dumpster(b, M('dump', '#24382c', 0.6), P)
            with b.at(-4.5, G, 7.6, 0.08): car(b, C, M('car2', '#5a1c18', 0.4, 0.3), True)
            for x, z in ((3.5, 5), (-1, 9.5), (6, 9)): b.cyl(C['iron'], x, G + 0.02, z, 0.4, 0.02, 12)
            for j in range(10): b.flat(C['iron'], -0.5 + j * 0.12, G + 0.13, 2.1, 0.06, 0.5, None)
            for j in range(5):
                with b.at(R.uniform(-3, 0), G, R.uniform(10.6, 11.4)): pr.trash_bag(b, P, R.uniform(0.25, 0.4))
            with b.at(13, G, 9.5, PI): car(b, C, M('carbody', '#15181a', 0.4, 0.5), False, 2)
            for j in range(8):
                with b.at(R.uniform(3, 8), G, R.uniform(2.2, 3)): pr.trash_bag(b, P, R.uniform(0.25, 0.4))


# ---------------------------------------------------------------- canyon
def canyon(b, C, G, K, ROOFS, pale, fm, neon):
    R = random.Random(9)
    z0, z1, iron = K['z0'], K['z1'], L('metal_painted', 'esciron', tint='#6c7c78', rough=0.45, metal=0.3)
    trim = L('concrete', 'trim', tint='#c8c0aa'); zc = (z0 + z1) / 2; half = (z1 - z0) / 2 - K['walk']
    with b.group('canyon', noshadow=1):
        # the two fronts that face each other across the gap
        for i, (face, yaw) in ((4, (z0, 0)), (5, (z1, PI))):
            x0, _, x1, _, top = ROOFS[i]; w = x1 - x0
            with b.at(x0 if yaw == 0 else x1, 0, face, yaw):
                base = G + 4.6; shopfront(b, C, R, w, G, 4.6)
                fh = (top - 1.3 - base) / round((top - 1.3 - base) / 3.4)
                relief(b, C, R, pale, trim, w, base, top - 1.1, fh, 2.5, 1.4, 2.1, 0.4, 0.2, ac=0.06)
                with b.at(0, 0, 0.6):
                    cornice(b, trim, w, top - 1.3 - 2 * fh - 0.3, 0.8, False)
                    # stone balconies and one iron stair
                    for f in (2, 4, 6):
                        if base + f * fh > top - 4: continue
                        for bx_ in ((w * 0.2, w * 0.8) if i == 4 else (w * 0.3, w * 0.75)):
                            y = base + f * fh + 0.5
                            b.bx(trim, bx_ - 1.6, y - 0.25, 0, bx_ + 1.6, y, 1.1, skip='z')
                            b.bx(iron, bx_ - 1.6, y + 0.95, 1.05, bx_ + 1.6, y + 1.0, 1.1)
                            for k in range(13): b.panel(iron, bx_ - 1.6 + k * 3.2 / 12, y + 0.5, 1.08, 0.04, 1.0, None)
                            for s in (-1.6, 1.6): b.bx(iron, bx_ + s - 0.02, y + 0.95, 0, bx_ + s + 0.02, y + 1.0, 1.1)
                    stack(b, iron, w * 0.5 - 2.2 if i == 4 else 1.0, w * 0.5 + 2.2 if i == 4 else 5.0, base + 0.4, 7, fh, 1.3)
        # frontage carrying the canyon on in both directions
        mats = [C['brick'], C['stone2'], C['pbrick'], C['dbrick'], pale]
        for j, (x0, x1, side, h) in enumerate(K['blocks']):
            w = x1 - x0; D = 22; top = G + h; m = mats[j % len(mats)]
            near = -75 < (x0 + x1) / 2 < 60
            with b.at(x0 if side < 0 else x1, 0, z0 if side < 0 else z1, 0 if side < 0 else PI):
                if near:
                    b.bx(m, 0, G, -D, w, top, 0, skip='y')
                    shopfront(b, C, R, w, G, 4.6)
                    relief(b, C, R, m, trim, w, G + 4.6, top - 1.0, 3.4, 3.0, 1.5, 2.0, 0.3, 0.16, piers=j % 2 == 0, ac=0.05)
                    with b.at(0, 0, 0.3):
                        cornice(b, trim, w, top - 1.0, 1.2, False)
                        if j % 3 == 0: stack(b, iron, w / 2 - 2, w / 2 + 2, G + 5, int((h - 8) / 3.4), 3.4, 1.2)
                else:
                    b.bx(fm[j % 2], 0, G, -D, w, top, 0, skip='y')
                    b.bx(trim, 0, top - 0.8, 0, w, top, 0.5, skip='z')
                b.flat(L('roof_tar'), w / 2, top + 0.05, -D / 2, w, D, None)
                b.bx(m, 0, top, -0.3, w, top + 0.9, 0, skip='y')
                b.on(C['dbrick'], w * 0.3, top, -D * 0.6, 5, 3.2, 4); b.on(L('metal_brushed', 'galv', rough=0.5), w * 0.7, top, -D * 0.4, 3, 1.5, 2)
                if j % 3 == 1:
                    for s in (-1, 1): b.on(C['iron'], w * 0.6 + s, top, -D * 0.7, 0.2, 3, 0.2)
                    b.cyl(C['dbrick'], w * 0.6, top + 3, -D * 0.7, 2, 3.5, 10); b.cyl(L('roof_tar'), w * 0.6, top + 6.5, -D * 0.7, 2.1, 1.2, 10, 0.05)
                if near and j % 2 == 0:
                    sx, sy = w * 0.5 + 4, G + 11
                    b.bx(C['iron'], sx - 0.15, sy - 3.5, 1.2, sx + 0.15, sy + 3.5, 3.4)
                    for s in (-1, 1):
                        with b.at(sx + s * 0.16, sy, 2.3, s * PI / 2):
                            with b.at(0, 0, 0, rz=PI / 2): b.panel(neon, 0, 0, 0, 6.6, 2.0, cell(j % 4, 2, 4))
        # roadway
        X0, X1 = K['x0'], K['x1']
        b.quad(L('asphalt_wet', 'canyonroad', wet=0.7), (X0, G + 0.03, z1), (X1, G + 0.03, z1), (X1, G + 0.03, z0), (X0, G + 0.03, z0))
        walk = L('pavement', 'canyonwalk', wet=0.5)
        cross = K['cross']
        for a, c in ((X0, cross - 7), (cross + 7, X1)):
            for s in (-1, 1):
                e, f = sorted((zc + s * half, zc + s * (half + K['walk'])))
                b.bx(walk, a, G, e, c, G + 0.16, f, skip='y')
                e, f = sorted((zc + s * half, zc + s * (half + 0.25))); b.bx(trim, a, G, e, c, G + 0.18, f, skip='y')
        paint = M('roadpaint', '#a8a48c', 0.7); yel = M('roadyellow', '#b08a30', 0.7)
        crossings = [cross - 10, cross + 10, -34]
        clear = lambda x: all(abs(x - c) > 4 for c in crossings) and abs(x - cross) > 12
        x = X0
        while x < X1:
            if clear(x + 2):
                for o in (-0.15, 0.15): b.flat(yel, x + 2, G + 0.05, zc + o, 4, 0.12, None)
                if int(x / 4) % 2:
                    for o in (-3, 3): b.flat(paint, x + 2, G + 0.05, zc + o, 3.5, 0.14, None)
            x += 4
        for c in crossings:
            for k in range(10): b.flat(paint, c, G + 0.05, zc - half + 0.8 + k * (2 * half - 1.6) / 9, 3.6, 0.55, None)
        for j in range(14): b.cyl(C['iron'], R.uniform(-80, 60), G + 0.03, zc + R.uniform(-4, 4), 0.4, 0.02, 10)
        # lamps
        for j, (x, s) in enumerate(K['lamps']):
            with b.at(x, G + 0.16, zc + s * (half + 0.5), 0 if s < 0 else PI):
                b.cyl(C['iron'], 0, 0, 0, 0.1, K['lampH'], 6, caps=False); b.rod(C['iron'], (0, K['lampH'], 0), (0, K['lampH'] + 0.3, 1.8), 0.06, 4)
                b.box(C['iron'], 0, K['lampH'] + 0.35, 1.9, 0.4, 0.15, 0.8); b.box(E('sodium', '#ffcf90', 8), 0, K['lampH'] + 0.25, 1.9, 0.3, 0.05, 0.6)
        # parked cars and traffic lights
        paints = [M('carbody', '#15181a', 0.4, 0.5), M('car2', '#5a1c18', 0.4, 0.3), M('car3', '#8a8c88', 0.4, 0.3), M('car4', '#1e3048', 0.4, 0.3), M('taxi', '#c89a20', 0.4, 0.2)]
        for s in (-1, 1):
            x = -90 + R.uniform(0, 4)
            while x < 80:
                if clear(x) and R.random() < 0.75:
                    k = R.randrange(5)
                    with b.at(x, G + 0.03, zc + s * (half - 1.2), 0 if s > 0 else PI): car(b, C, paints[k], False, 2 if R.random() < 0.12 else 1 if k == 4 else 0)
                x += R.uniform(5.5, 8)
        for s in (-1, 1):
            with b.at(cross + s * 8, G, zc + s * (half + 0.6), -s * PI / 2):
                b.cyl(C['iron'], 0, 0, 0, 0.12, 6, 6, caps=False); b.rod(C['iron'], (0, 5.8, 0), (0, 5.8, 5), 0.08, 4)
                b.box(C['iron'], 0, 5.3, 4.5, 0.4, 1.1, 0.4); b.box(E('signal', '#30ff90', 8) if s > 0 else E('cartail', '#ff2010', 6), 0, 5.3, 4.5, 0.25, 0.25, 0.45)
    # traffic that drives: one period per direction, laid twice so the view can slide it round
    per = K['period']
    for s, name in ((1, 'traffic_e'), (-1, 'traffic_w')):
        with b.group(name, noshadow=1):
            x = R.uniform(0, 10)
            while x < per - 8:
                k = R.randrange(5); lane = R.choice((1.6, 1.6, 3.3)); kind = 1 if k == 4 else 2 if R.random() < 0.08 else 0
                for rep in (0, -per):
                    with b.at(K['tx'] + x + rep, G + 0.03, zc + s * lane, 0 if s > 0 else PI): car(b, C, paints[k], True, kind)
                x += R.uniform(9, 20)
