"""Shared materials and parts for the Nebuchadnezzar interiors."""
from dress import *


def shipkit(name, seed, micro=0.008, clear_=0.9):
    k = Kit(name, seed); k.micro = micro; k.micro_min = 0.025
    keep_spots(k, clear_)
    return k


def mats(lived=True):
    """`lived` is the worn, browner palette of the living spaces; the cockpit keeps the cooler one."""
    if lived:
        return dict(
            hull=L('metal_painted', 'hull', tint='#726a5e', grime=0.75, macro=0.7, wear=0.6),
            dark=L('metal_dark', 'ship', tint='#544c44', grime=0.55, macro=0.7, metal=0.55),
            steel=L('metal_brushed', 'ship', tint='#9a948c', grime=0.45, macro=0.6, metal=0.7, rough=0.45),
            rust=L('metal_rust', 'ship', tint='#6a5a4e', keepHue=1, grime=0.6),
            grate=L('metal_grate', 'ship', tint='#807870', grime=0.45, metal=0.55),
            plate=L('metal_diamond', 'ship', tint='#80786e', grime=0.6, macro=0.8, metal=0.55),
            olive=L('metal_painted', 'olive', tint='#6e6c58', grime=0.8, macro=0.6, wear=0.6),
            rubber=L('rubber', 'ship', tint='#1e1c1a'),
            cable=L('rubber', 'cab1', tint='#2a2622'),
            cable2=L('rubber', 'cab2', tint='#4c4842'),
            cable3=L('rubber', 'cab3', tint='#5a2a20'),
            copper=L('copper', 'ship', tint='#a06a48', grime=0.5, rough=0.42),
            pad=L('leather_black', 'pad', tint='#504840', wear=0.3),
            cloth=L('fabric', 'ship', tint='#8e8472', grime=0.3),
            cloth2=L('fabric_dark', 'ship', tint='#504a42'),
            screen=T('screen'),
            tube=E('tube', '#d0eaf0', 3.5),
            lamp=E('lamp', '#ffe6cc', 3.5),
            warm=E('warm', '#ffb070', 4),
            red=E('red', '#ff3020', 3),
            green=E('green', '#40ff90', 3),
            cyan=E('cyan', '#60c8e0', 2.5),
            black=L('rubber', 'black', tint='#1a1918', rough=0.7),
        )
    return dict(
        hull=L('metal_painted', 'hull', tint='#5d6a70', grime=0.6),
        dark=L('metal_dark', 'ship', tint='#3a4248', grime=0.5),
        steel=L('metal_brushed', 'ship', tint='#9aa3a8'),
        rust=L('metal_rust', 'ship', tint='#7a6455', grime=0.7),
        grate=L('metal_grate', 'ship', tint='#6b7378'),
        plate=L('metal_diamond', 'ship', tint='#6e7478', grime=0.6),
        olive=L('metal_painted', 'olive', tint='#6f7566', grime=0.6),
        rubber=L('rubber', 'ship', tint='#1c1e20'),
        cable=L('rubber', 'cab1', tint='#1e2833'),
        cable2=L('rubber', 'cab2', tint='#454a4e'),
        copper=L('copper', 'ship', tint='#a8704a'),
        pad=L('leather_black', 'pad', tint='#3d4a50'),
        cloth=L('fabric', 'ship', tint='#8a8478'),
        cloth2=L('fabric_dark', 'ship', tint='#4a4f52'),
        screen=T('screen'),
        tube=E('tube', '#cfe6ff', 4),
        warm=E('warm', '#ffb070', 4),
        red=E('red', '#ff3020', 3),
        green=E('green', '#40ff90', 3),
        cyan=E('cyan', '#50c8ff', 3),
        black=L('rubber', 'black', tint='#1a1c1e', rough=0.7),
    )


def crt(k, m, x, y, z, w=0.5, h=0.4, d=0.4, yaw=0, pitch=0, cell=None, body=None):
    """CRT monitor; screen centre at x,y,z facing +Z."""
    body = body or m['dark']
    cell = k.r.randrange(16) if cell is None else cell
    with k.at(x, y, z, yaw, pitch):
        b = 0.035
        k.box(body, 0, h / 2 + b / 2, -0.03, w + 2 * b, b, 0.08, 0.008)
        k.box(body, 0, -h / 2 - b, -0.03, w + 2 * b, b * 2, 0.08, 0.008)
        for s in (-1, 1): k.box(body, s * (w / 2 + b / 2), 0, -0.03, b, h, 0.08, 0.006)
        # tapered back in two steps, with a collar and cooling slots
        f = [(-w / 2 - b, -h / 2 - b, -0.07), (w / 2 + b, -h / 2 - b, -0.07), (w / 2 + b, h / 2 + b, -0.07), (-w / 2 - b, h / 2 + b, -0.07)]
        r = [(p[0] * 0.55, p[1] * 0.55, -d) for p in f]
        mid = [(p[0] * 0.8, p[1] * 0.8, -0.07 - (d - 0.07) * 0.35) for p in f]
        k.loft(body, [r, mid, f], smooth=False)
        k.box(m['green'], w / 2 - 0.04, -h / 2 - b, 0.012, 0.015, 0.01, 0.005)
        with k.detail(2):
            trim = m['steel'] if k.g.startswith('fine') else body
            for i in range(2): plate(k, trim, -w / 2 + 0.05 + i * 0.04, -h / 2 - b, 0.01, 0.024, 0.016, 0.008, 0.003)
            for i in range(3):
                t = 0.45 + i * 0.12; s_ = 0.8 - 0.25 * (t - 0.35) / 0.65
                k.box(body, 0, (h / 2 + b) * s_ + 0.004, -0.07 - (d - 0.07) * t, w * s_ * 0.6, 0.012, 0.014)
        cu, cv = (cell % 4) / 4, (cell // 4) / 4
        k.grid(m['screen'], lambda u, v: ((u - .5) * w, (v - .5) * h, -0.01 + 0.015 * math.sin(u * PI) * math.sin(v * PI)), 2, 2,
               uv=lambda u, v: (cu + 0.005 + u * 0.24, cv + 0.005 + v * 0.24))


def fluoro(k, m, x, y, z, l=1.2, yaw=0, roll=0, em=None):
    with k.at(x, y, z, yaw, 0, roll):
        k.box(m['dark'], 0, 0.04, 0, l + 0.08, 0.05, 0.16, 0.01)
        for s in (-1, 1):
            k.rod(em or m['tube'], (-l / 2, 0, s * 0.04), (l / 2, 0, s * 0.04), 0.016, 6)
            k.box(m['dark'], s * (l / 2 + 0.02), 0.01, 0, 0.03, 0.06, 0.14)
            k.box(m['steel'], 0, 0.0, s * 0.085, l + 0.06, 0.05, 0.008, pitch=s * 0.35)


def caged(k, m, x, y, z, yaw=0, em=None, s=1):
    """Caged bulkhead lamp on a wall, facing +Z."""
    with k.at(x, y, z, yaw, s=s):
        k.box(m['dark'], 0, 0, 0.02, 0.2, 0.28, 0.04, 0.01)
        k.sphere(em or m['warm'], 0, 0, 0.09, 0.07, 10, 6, (1, 1.4, 1))
        for a in (-0.9, 0, 0.9):
            k.tube(m['steel'], [(math.sin(a) * 0.09 * math.cos(t), math.sin(t) * 0.13, 0.04 + math.cos(a) * 0.14 * math.cos(t)) for t in [(-PI / 2 + PI * i / 8) for i in range(9)]], 0.006, 4)
        k.tube(m['steel'], [(math.sin(a) * 0.09, 0, 0.04 + math.cos(a) * 0.14) for a in [(-PI / 2 + PI * i / 8) for i in range(9)]], 0.006, 4)


def rack(k, m, x, y, z, w=0.7, h=2.0, d=0.6, yaw=0):
    """Equipment rack, front at local z=+d/2."""
    with k.at(x, y, z, yaw):
        k.blk(m['dark'], 0, 0, 0, w, h, d, bev=0.015)
        yy = 0.15
        while yy < h - 0.25:
            u = k.pick([0.1, 0.15, 0.2, 0.3])
            f = d / 2
            k.box(k.pick([m['hull'], m['steel'], m['olive'], m['black']]), 0, yy + u / 2, f + 0.01, w - 0.08, u - 0.015, 0.03, 0.006)
            t = k.r.random()
            if t < 0.3:
                for i in range(int(w / 0.06) - 3):
                    if k.r.random() < 0.6: k.box(k.pick([m['green'], m['cyan'], m['red'], m['warm']]), -w / 2 + 0.12 + i * 0.06, yy + u / 2, f + 0.028, 0.02, 0.012, 0.006)
            elif t < 0.55:
                for i in range(4): k.box(m['black'], 0, yy + 0.03 + i * (u - 0.05) / 4, f + 0.027, w - 0.25, 0.012, 0.006)
            elif t < 0.75:
                for i in range(4): k.rod(m['black'], (-w / 2 + 0.15 + i * 0.12, yy + u / 2, f + 0.02), (-w / 2 + 0.15 + i * 0.12, yy + u / 2, f + 0.05), 0.02, 8)
            elif u >= 0.2:
                c = k.r.randrange(16); cu, cv = (c % 4) / 4, (c // 4) / 4
                k.panel(m['screen'], 0, yy + u / 2, f + 0.03, w - 0.25, u - 0.06, uv=[(cu, cv), (cu + .25, cv), (cu + .25, cv + .25), (cu, cv + .25)])
            else: decal(k, k.any(['switches', 'switches', 'label', 's_volt']), 0, yy + u / 2, f + 0.025, min(w - 0.25, (u - 0.04) * 2), u - 0.04, lift=0.003)
            for s in (-1, 1):
                # pull handle standing off the panel
                hx, hh = s * (w / 2 - 0.07), u * 0.3
                k.tube(m['steel'], [(hx, yy + u / 2 - hh, f + 0.025), (hx, yy + u / 2 - hh * .7, f + 0.05), (hx, yy + u / 2 + hh * .7, f + 0.05), (hx, yy + u / 2 + hh, f + 0.025)], 0.008, 3, smooth=False)
            yy += u
        # plinth, cap and side seams
        plate(k, m['black'], 0, 0.07, d / 2, w - 0.06, 0.1, 0.006)
        k.blk(m['dark'], 0, h, 0, w + 0.03, 0.04, d + 0.03, bev=0.01)
        for s in (-1, 1):
            with k.at(s * w / 2, 0, 0, s * PI / 2): plate(k, m['dark'], 0, h / 2, 0, d - 0.12, h - 0.3, 0.006)
        if h - yy > 0.16 and k.q.random() < 0.6: decal(k, k.any(['warn', 'label', 's_num', 's_num2']), k.rnd(-.15, .15), (h + yy) / 2, d / 2, min(0.16, h - yy - 0.04))


def rivets(k, m, a, b, step=0.15, nrm=(0, 0, 1), r=0.012):
    a, b, n = V(a), V(b), V(nrm)
    c = max(1, int((b - a).length / step))
    for i in range(c + 1):
        p = a.lerp(b, i / c)
        k.rod(m, p, p + n * 0.01, r, 4, r * 0.6, cap=False)


def valve(k, m, x, y, z, r=0.15, yaw=0, pitch=PI / 2):
    with k.at(x, y, z, yaw, pitch):
        k.torus(m, 0, 0, 0, r, r * 0.1, 16, 5)
        for i in range(4):
            a = i * PI / 2; k.rod(m, (0, 0, 0), (math.cos(a) * r, 0, math.sin(a) * r), r * 0.06, 5)
        k.cyl(m, 0, -r * 0.6, 0, r * 0.15, r * 0.7, 8)


def flange(k, m, p, d, r):
    p, d = V(p), V(d).normalized()
    with k.along(p - d * 0.03, p + d * 0.03):
        R = r * 1.4
        k.lathe(m, [(r, 0), (R, 0.008), (R, 0.052), (r, 0.06)], n=10, smooth=False)
        if r >= 0.06 and k.g == 'static':
            with k.detail(2):
                for i in range(4):
                    a = i * TAU / 4 + .6; k.cyl(m, math.cos(a) * r * 1.22, -0.01, math.sin(a) * r * 1.22, r * 0.12, 0.08, 4)


def ladder(k, m, x, y, z, h, yaw=0, w=0.5):
    with k.at(x, y, z, yaw):
        for s in (-1, 1):
            k.rod(m['steel'], (s * w / 2, 0, 0), (s * w / 2, h, 0), 0.025, 8)
            for yy in (0.5, h - 0.5): k.rod(m['dark'], (s * w / 2, yy, 0), (s * w / 2, yy, -0.2), 0.02, 6)
        n = int(h / 0.3)
        for i in range(1, n): k.rod(m['steel'], (-w / 2, i * 0.3, 0), (w / 2, i * 0.3, 0), 0.016, 6, cap=False)


def bundle(k, m, pts, n=6, spread=0.08, r=0.015):
    for i in range(n):
        o = V((k.rand(-spread, spread), k.rand(-spread, spread), k.rand(-spread, spread)))
        q = [V(p) + o + V((k.rand(-.03, .03), k.rand(-.05, .02), k.rand(-.03, .03))) for p in pts]
        k.spline(k.pick([m['rubber'], m['rubber'], m['cable'], m['cable2']]), q, r * k.rand(0.6, 1.5), 5, 5)


def hatch(k, m, x, y, z, w=1.1, h=2.1, yaw=0, door=True, wheel=True):
    """Rounded bulkhead hatch frame on a wall facing +Z, standing on y."""
    with k.at(x, y, z, yaw):
        outer = rrect(w + 0.24, h + 0.2, 0.3); inner = rrect(w, h, 0.2)
        cy = h / 2 + 0.05
        def ring(o, d): return [(p[0], p[1] + cy, d) for p in o]
        lip = rrect(w + 0.2, h + 0.16, 0.28); lip2 = rrect(w + 0.03, h + 0.03, 0.215)
        k.loft(m['dark'], [ring(outer, 0), ring(outer, 0.085), ring(lip, 0.105), ring(lip2, 0.12), ring(inner, 0.105), ring(inner, -0.05)], smooth=False, caps=False)
        for i in range(0, len(outer), 2):
            p = ((outer[i][0] + inner[i][0]) / 2, (outer[i][1] + inner[i][1]) / 2 + cy)
            k.rod(m['steel'], (p[0], p[1], 0.1), (p[0], p[1], 0.125), 0.015, 5)
        if door:
            hatch_door(k, m, w, h, wheel)


def hatch_door(k, m, w=1.1, h=2.1, wheel=True):
    cy = h / 2 + 0.05
    k.front(m['olive'], [(p[0], p[1] + cy) for p in rrect(w, h, 0.2)], 0.08)
    for s in (-1, 1):
        k.front(m['hull'], [(p[0], p[1] + cy) for p in rrect(w - 0.2, h - 0.2, 0.14)], 0.03, s * 0.05)
        for yy in (-0.6, 0.6): k.box(m['dark'], 0, cy + yy, s * 0.075, w - 0.3, 0.06, 0.03)
        with k.at(0, 0, 0, 0 if s > 0 else PI):
            # dogs around the edge and a hinge pair
            for q in (-1, 1):
                for yy in (-0.35, 0.35): plate(k, m['steel'], q * (w / 2 - 0.16), cy + yy, 0.065, 0.1, 0.04, 0.025)
                k.cyl(m['dark'], -w / 2 + 0.06, cy + q * 0.6 - 0.1, 0.06, 0.025, 0.2, 8)
            if s > 0:
                decal(k, 'hazard', 0, cy - h / 2 + 0.25, 0.065, w - 0.4, 0.12)
                decal(k, 's_num' if k.q.random() < .5 else 's_num2', 0, cy + 0.8 if h > 2.15 else cy + 0.42, 0.065, 0.2)
        if wheel: valve(k, m['steel'], 0, cy + 0.1, s * 0.16, 0.2, 0 if s > 0 else PI)


def crate(k, m, x, y, z, s=(0.8, 0.6, 0.6), yaw=0, mat=None):
    mat = mat or m['olive']
    with k.at(x, y, z, yaw):
        k.blk(mat, 0, 0, 0, s[0], s[1], s[2], bev=0.02)
        for i in (-1, 1):
            k.blk(m['dark'], i * s[0] * 0.3, 0, 0, 0.05, s[1] + 0.01, s[2] + 0.02)
            for j in (-1, 1): k.blk(m['dark'], i * (s[0] / 2 - 0.03), 0, j * (s[2] / 2 - 0.03), 0.08, 0.08, 0.08, bev=0.01)
            with k.at(i * s[0] / 2, s[1] * 0.55, 0, i * PI / 2): recess(k, m['dark'], 0, 0, 0, s[2] * 0.5, s[1] * 0.25, 0.02, 0.012, m['black'])
        k.box(m['steel'], 0, s[1] * 0.7, s[2] / 2 + 0.01, 0.1, 0.06, 0.02)
        k.box(m['dark'], 0, s[1] - 0.08, 0, s[0] + 0.015, 0.03, s[2] + 0.015)
        decal(k, k.any(['s_num', 'label', 's_arrow', 'warn', 's_num2']), 0, s[1] * 0.38, s[2] / 2, min(0.2, s[0] * 0.4, s[1] * 0.4))


def tank(k, m, x, y, z, r=0.25, h=1.4, mat=None):
    k.lathe(mat or m['hull'], [(r * 0.8, 0), (r, 0.08), (r, h - r * 0.6), (r * 0.85, h - r * 0.25), (r * 0.5, h - 0.02), (0.05, h), (0.05, h + 0.12), (0.001, h + 0.12)], x, y, z, 14)
    for yy in (0.3, h - 0.4): k.lathe(m['dark'], [(r, -0.01), (r + 0.015, 0), (r + 0.015, 0.05), (r, 0.06)], x, y + yy, z, 14, smooth=False)
    k.lathe(m['dark'], [(r * 0.9, 0), (r * 0.9, 0.03), (r * 0.8, 0.04)], x, y, z, 14)
    k.cyl(m['steel'], x, y + h + 0.06, z, 0.07, 0.03, 10)


def ibeam(k, m, a, b, w=0.2, d=0.25):
    with k.along(a, b) as l:
        k.box(m, 0, l / 2, 0, 0.03, l, d)
        for s in (-1, 1): k.box(m, 0, l / 2, s * d / 2, w, l, 0.03, 0.006)


def jackchair(k, m):
    """Jack chair at origin, feet toward +Z. Seat 0.6, back rises 25 deg toward -Z."""
    st, dk, pad = m['steel'], m['dark'], m['pad']
    k.lathe(dk, [(0.34, 0), (0.34, 0.04), (0.26, 0.08), (0.12, 0.12), (0.1, 0.3), (0.001, 0.3)], 0, 0, 0, 16)
    k.cyl(st, 0, 0.25, 0, 0.07, 0.2, 12)
    k.box(dk, 0, 0.46, 0, 0.5, 0.08, 0.6, 0.02)
    k.rbox(pad, 0, 0.55, 0.02, 0.54, 0.1, 0.55, 0.04)
    # backrest
    with k.at(0, 0.55, -0.22, pitch=math.radians(25)):
        k.rbox(pad, 0, 0.0, -0.33, 0.52, 0.1, 0.66, 0.04)
        for s in (-1, 1):
            k.rbox(pad, s * 0.27, 0.03, -0.3, 0.1, 0.12, 0.5, 0.04)
            k.rod(st, (s * 0.2, -0.08, 0.05), (s * 0.2, -0.08, -0.95), 0.022, 8)
        k.box(dk, 0, -0.07, -0.33, 0.36, 0.04, 0.6)
        # headrest with socket
        for s in (-1, 1): k.rbox(pad, s * 0.13, 0.02, -0.8, 0.1, 0.14, 0.26, 0.04)
        k.rbox(pad, 0, -0.01, -0.8, 0.2, 0.08, 0.24, 0.03)
        k.cyl(dk, 0, -0.2, -0.8, 0.08, 0.14, 12)
        k.cyl(st, 0, -0.3, -0.8, 0.04, 0.12, 10)
        k.torus(m['cyan'], 0, -0.2, -0.8, 0.08, 0.01, 12, 4)
        k.spline(m['rubber'], [(0, -0.3, -0.8), (0, -0.45, -0.85), (0.05, -0.6, -1.1), (0.1, -0.75, -1.5)], 0.035, 6, 8, ribs=0.12)
    # leg rest
    with k.at(0, 0.54, 0.28, pitch=math.radians(14)):
        k.rbox(pad, 0, -0.02, 0.28, 0.46, 0.09, 0.56, 0.04)
        for s in (-1, 1): k.rod(st, (s * 0.18, -0.09, 0), (s * 0.18, -0.09, 0.7), 0.02, 8)
        k.rod(st, (-0.25, -0.05, 0.68), (0.25, -0.05, 0.68), 0.025, 8)
        k.box(dk, 0, 0.06, 0.7, 0.44, 0.22, 0.03, 0.01)
    # arms
    for s in (-1, 1):
        k.rbox(pad, s * 0.36, 0.76, 0.0, 0.1, 0.06, 0.5, 0.025)
        k.spline(st, [(s * 0.22, 0.46, -0.15), (s * 0.36, 0.55, -0.15), (s * 0.36, 0.73, -0.1), (s * 0.36, 0.73, 0.2), (s * 0.36, 0.6, 0.28), (s * 0.22, 0.46, 0.2)], 0.018, 4, 6)
        k.rod(st, (s * 0.1, 0.2, 0.05), (s * 0.15, 0.42, 0.3), 0.02, 6)
        k.rod(dk, (s * 0.1, 0.2, -0.05), (s * 0.15, 0.55, -0.5), 0.03, 8)
    k.box(m['cyan'], 0, 0.46, 0.305, 0.3, 0.02, 0.01)
    # bolts on the foot, stitched seams, a strap and a junction box under the seat
    for i in range(8):
        a = i * TAU / 8; k.cyl(st, math.cos(a) * 0.3, 0.05, math.sin(a) * 0.3, 0.015, 0.02, 6)
    for z in (-0.08, 0.1): k.box(m['rubber'], 0, 0.6, z, 0.44, 0.003, 0.005)
    with k.at(0, 0.55, -0.22, pitch=math.radians(25)):
        for z in (-0.22, -0.44): k.box(m['rubber'], 0, 0.05, z, 0.42, 0.003, 0.005)
        for s in (-1, 1): k.box(st, s * 0.2, -0.08, -0.5, 0.06, 0.06, 0.05)
    with k.at(0, 0.54, 0.28, pitch=math.radians(14)):
        k.box(m['rubber'], 0, 0.028, 0.3, 0.47, 0.008, 0.05); k.box(st, 0.1, 0.034, 0.3, 0.05, 0.01, 0.06)
    k.box(dk, 0.2, 0.36, -0.1, 0.12, 0.12, 0.25, 0.01)
    k.cyl(dk, 0, 0.3, 0, 0.09, 0.03, 12)
    for s in (-1, 1): k.box(dk, s * 0.36, 0.725, 0, 0.08, 0.015, 0.44)


def junction(k, m, x, y, z=0.0, w=0.3, h=0.4, up=0.6):
    """Junction box on a wall facing +Z, with conduit leaving upward."""
    plate(k, m['dark'], x, y, z, w, h, 0.1, 0.012)
    plate(k, m['hull'], x, y, z + 0.1, w - 0.05, h - 0.05, 0.012)
    bolts(k, m['steel'], x, y, z + 0.112, w - 0.09, h - 0.09, 0.008)
    decal(k, k.any(['warn', 'label']), x, y, z + 0.112, min(w, h) * 0.5)
    for i in (-1, 1):
        if up: k.rod(m['steel'], (x + i * w * .25, y + h / 2, z + 0.04), (x + i * w * .25, y + h / 2 + up, z + 0.04), 0.015, 6, cap=False)


def gauge(k, m, x, y, z=0.0, r=0.07):
    with k.at(x, y, z, pitch=PI / 2): k.lathe(m['copper'], [(r * 1.08, 0), (r * 1.08, 0.025), (r, 0.03), (0.001, 0.03)], n=14)
    decal(k, 'gauge', x, y, z + 0.03, r * 2.1, lift=0.003)


def wallkit(k, m, x, y, z, w, h, marks=('s_deck', 's_volt', 's_o2', 's_num')):
    """Dress one bay of hull plating facing +Z: seams, fittings and the marks of long service."""
    r, s, top = k.q.random(), min(w, h), y + h / 2
    mark = lambda: decal(k, k.any(marks), x, y + h * .3, z, min(.8, w * .7, h * .6))
    drip = lambda: decal(k, k.any(['leak', 'rust', 'leak']), x + k.rnd(-.1, .1) * w, top - s * .45, z, s * .9, flip=k.q.random() < .5, lift=0.004)
    if r < 0.25:
        recess(k, m['dark'], x, y, z, w * .86, h * .86, 0.03, 0.01)
        if k.q.random() < .5: mark()
        else: drip()
    elif r < 0.45:
        louvre(k, m['dark'], m['black'], x, y - h * .2, z, min(.6, w * .6), min(.4, h * .3)); mark()
    elif r < 0.6 and h > 0.9:
        junction(k, m, x + w * .2, y - h * .05, z, 0.26, 0.34, max(0.1, h * .55 - 0.17))
        decal(k, 'rust', x - w * .2, top - s * .3, z, s * .6)
    elif r < 0.75:
        decal(k, k.any(['access', 'vent']), x, y - h * .15, z, min(.5, s * .5)); mark()
    elif r < 0.88:
        greebles(k, [m['dark'], m['steel'], m['hull']], x, y - h * .15, z, w * .7, h * .4, 6, 0.04)
        decal(k, 'leak', x, top - s * .25, z, s * .5)
    else:
        d = k.any(['note', 'tape', 'grime']); decal(k, d, x - w * .1, y, z, min(.6, s * .8) if d == 'grime' else 0.28, roll=k.rnd(-.2, .2))


def hullwall(k, m, l, y0, y1, mats_, marks=('s_deck', 's_volt', 's_o2', 's_num'), cell=(1.0, 0.9), dress=0.5, skip=()):
    """Seamed plating over a wall facing +Z, centred on x=0, with fittings on some of the plates.
    `skip` lists (x0, x1) spans to leave bare of fittings."""
    def each(x, y, z, w, h):
        if any(a < x < b for a, b in skip) or min(w, h) < 0.45: return
        if k.q.random() < dress: wallkit(k, m, x, y, z, w * .9, h * .9, marks)
    plating(k, mats_, -l / 2, y0, l / 2, y1, 0, cell, 0.014, 0.01, each=each)


def floormarks(k, n, area, y=0.0, kinds=('oil', 'scuff', 'grime', 'oil'), size=(0.8, 1.8)):
    for _ in range(n):
        x, z = k.rnd(area[0], area[2]), k.rnd(area[1], area[3])
        floor_decal(k, k.any(kinds), x, z, k.rnd(*size), yaw=k.rnd(0, TAU), y=y)


def shipjunk(k, m, x, y, z, big=True):
    """One piece of loose gear."""
    a = k.rnd(0, TAU); r = k.q.random()
    if not big or r < 0.3: offcuts(k, [m['steel'], m['dark'], m['rust']], x, y, z, 5, 0.25)
    elif r < 0.45: coil(k, m['rubber'], x, y, z, k.rnd(.18, .28))
    elif r < 0.6: toolbox(k, k.any([m['olive'], m['rust'], m['dark']]), m['steel'], x, y, z, a)
    elif r < 0.72: jerrycan(k, k.any([m['olive'], m['rust']]), x, y, z, a)
    elif r < 0.82: bucket(k, m['steel'], x, y, z)
    elif r < 0.92: gasbottle(k, k.any([m['olive'], m['rust']]), m['steel'], x, y, z, 0.1, k.rnd(.8, 1.2))
    else: spool(k, m['dark'], m['rubber'], x, y, z, 0.22, 0.25, a)
