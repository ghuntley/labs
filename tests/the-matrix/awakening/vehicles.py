"""Shared vehicles: vehicles.glb holds one node per model, each at the origin facing +Z."""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
import props as pr


CH = lambda: M('carchrome', '#b8bcc0', 0.2, 1.0)
DK = lambda: M('cardark', '#1e2022', 0.5, 0.6)
GLASS = lambda: M('carglass', '#0a0e10', 0.06, 0.0)


def wheel(b, x, y, z, r=0.34, w=0.22, side=1, hub=None, fine=True):
    rub = M('tyre', '#111111', 0.85); hub = hub or CH()
    with b.at(x, y, z, rz=-side * PI / 2):
        b.lathe(rub, [(r * 0.62, -w / 2), (r * 0.93, -w / 2), (r, -w * 0.3), (r, w * 0.3), (r * 0.93, w / 2), (r * 0.62, w / 2)], n=18)
        b.lathe(hub, [(r * 0.64, w * 0.3), (r * 0.6, w * 0.42), (r * 0.45, w * 0.36), (r * 0.2, w * 0.45), (0.001, w * 0.46)], n=14)
        for i in range(5):
            a = i * 1.2566; b.box(rub, math.cos(a) * r * 0.38, w * 0.41, math.sin(a) * r * 0.38, r * 0.16, 0.02, r * 0.1, yaw=-a, skip='y')
            if fine: b.cyl(hub, math.cos(a + 0.6) * r * 0.24, w * 0.43, math.sin(a + 0.6) * r * 0.24, r * 0.035, 0.02, 4)
        if fine:
            b.lathe(rub, [(r * 0.8, w / 2), (r * 0.76, w / 2 + 0.008)], n=18)
            b.lathe(M('tread', '#050505', 0.9), [(r + 0.003, -w * 0.05), (r + 0.003, w * 0.05)], n=18)


def at_z(st, z):
    for (z0, *a), (z1, *c) in zip(st, st[1:]):
        if z0 <= z <= z1:
            t = (z - z0) / (z1 - z0); return [p + (q - p) * t for p, q in zip(a, c)]
    return list(st[0][1:] if z < st[0][0] else st[-1][1:])


def side_x(w, y0, y1, y):
    """Half width of the body section at height y."""
    h = y1 - y0; pts = [(0, .9), (.12, .98), (.45, 1), (.8, .985), (1, .94)]; t = max(0, min(1, (y - y0) / h))
    for (a, p), (c, q) in zip(pts, pts[1:]):
        if t <= c: return w * (p + (q - p) * (t - a) / (c - a))


def top_y(w, y1, x, crown=0.03):
    u = abs(x) / w
    return y1 + (crown * (1 - 0.2 * u / 0.5) if u < 0.5 else crown * 0.8 + (-0.01 - crown * 0.8) * min(1, (u - 0.5) / 0.44))


def skin_line(b, mat, pts, nrm, wd=0.012):
    """A thin strip lying on the body, for panel gaps."""
    P = [Vector(p) for p in pts]; N = Vector(nrm); V = []
    for i, p in enumerate(P):
        t = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized(); s = t.cross(N).normalized() * wd / 2
        V += [tuple(p + N * 0.004 - s), tuple(p + N * 0.004 + s)]
    b.add(mat, V, [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(len(P) - 1)])


def section(w, y0, y1, z, tuck=0.06, crown=0.03):
    """Rounded body cross-section, counter-clockwise seen from +Z."""
    h = y1 - y0
    right = [(w * 0.9, y0), (w * 0.98, y0 + h * 0.12), (w, y0 + h * 0.45), (w * 0.985, y0 + h * 0.8), (w - tuck, y1 - 0.01), (w * 0.5, y1 + crown * 0.8)]
    pts = [(0, y0)] + right + [(0, y1 + crown)] + [(-x, y) for x, y in reversed(right)]
    return [(x, y, z) for x, y in pts]


def car(b, paint, Ln=5.0, W=0.93, kind='sedan', roof=None, glass=None, interior=False, fine=True):
    glass = glass or GLASS()
    trim, chrome = M('cartrim', '#101112', 0.6), CH()
    hl, tl = E('headlamp', '#fff2dc', 4), E('taillamp', '#ff1a10', 2.5)
    h = Ln / 2; boxy = kind == 'lincoln'
    belt = 0.95 if not boxy else 0.92; top = 1.42 if not boxy else 1.45
    # lower body
    st = [(-h, 0.86, 0.42, 0.82), (-h + 0.08, 0.95, 0.32, 0.92), (-h + 0.4, 0.99, 0.28, belt), (-1.0, 1, 0.27, belt), (1.0, 1, 0.27, belt - 0.02), (h - 0.5, 0.99, 0.28, belt - 0.08), (h - 0.1, 0.95, 0.32, belt - 0.16), (h, 0.86, 0.4, belt - 0.24)]
    if boxy: st = [(-h, 0.95, 0.36, 0.9), (-h + 0.06, 1, 0.3, belt), (-1, 1, 0.28, belt), (1, 1, 0.28, belt), (h - 0.06, 1, 0.3, belt - 0.02), (h, 0.96, 0.36, belt - 0.06)]
    c0, c1 = (-1.35, 0.95) if not boxy else (-1.55, 0.95)   # cabin base
    r0, r1 = (-0.85, 0.35) if not boxy else (-1.25, 0.55)   # roof
    if interior:
        # hollow cabin: separate nose, tail, sills and floor
        def part(zs):
            return [section(W * k, a, c, z) for z, k, a, c in zs]
        b.loft(paint, part([s for s in st if s[0] < c0] + [(c0, 1, 0.28, belt)]))
        b.loft(paint, part([(c1, 1, 0.28, belt)] + [s for s in st if s[0] > c1]))
        b.bx(trim, -W + 0.05, 0.22, c0, W - 0.05, 0.3, c1)
        for s in (-1, 1):
            b.bx(paint, s * (W - 0.08), 0.28, -0.25, s * W, belt, c1, 0.02)
            if s > 0: b.bx(paint, W - 0.08, 0.28, c0, W, belt, -0.25, 0.02)
            b.bx(trim, s * (W - 0.1), 0.3, -0.25, s * (W - 0.08), belt - 0.05, c1)
    else:
        b.loft(paint, [section(W * k, a, c, z) for z, k, a, c in st])
    # greenhouse
    gw, rw = W * 0.86, W * 0.72
    G = [(-gw, belt - 0.02, c0), (gw, belt - 0.02, c0), (gw, belt - 0.02, c1), (-gw, belt - 0.02, c1), (-rw, top - 0.04, r0), (rw, top - 0.04, r0), (rw, top - 0.04, r1), (-rw, top - 0.04, r1)]
    faces = [(3, 2, 6, 7), (1, 0, 4, 5), (2, 1, 5, 6)]
    if not interior: faces.append((0, 3, 7, 4))
    else:
        m0, m1 = (-gw, belt - 0.02, -0.25), (-rw, top - 0.04, -0.25)
        b.add(glass, [m0, G[3], G[7], m1], [(0, 1, 2, 3)])
    b.add(glass, G, faces)
    rp = roof or paint
    b.loft(rp, [[(-rw - 0.01, top - 0.06, z), (rw + 0.01, top - 0.06, z), (rw, top - 0.01, z), (rw * 0.5, top + 0.02, z), (-rw * 0.5, top + 0.02, z), (-rw, top - 0.01, z)] for z in (r0 - 0.03, r1 + 0.03)], smooth=False)
    for s in (-1, 1):
        pil = lambda za, zb, t: b.tube(rp, [(s * gw, belt - 0.03, za), (s * rw, top - 0.03, zb)], t, 4, smooth=False)
        pil(c1, r1, 0.04); pil(c0 + 0.05, r0 + 0.06, 0.08); pil(-0.25, -0.25, 0.045)
        b.box(rp, s * (W + 0.08), belt + 0.06, c1 - 0.15, 0.14, 0.1, 0.08, 0.02)
        b.box(chrome if boxy else trim, s * (W + 0.005), belt - 0.12, 0.0, 0.02, 0.025, 0.14)
        if not fine:
            for z in (c1 - 0.05, -0.25, c0 + 0.25): b.box(trim, s * (W + 0.002), 0.62, z, 0.006, 0.55, 0.012)
            b.box(trim, s * (W + 0.005), 0.55, 0, 0.012, 0.03, Ln * 0.8); continue
        if not (interior and s < 0): b.box(chrome if boxy else trim, s * (W + 0.005), belt - 0.12, c0 + 0.45, 0.02, 0.025, 0.14)
        b.box(trim, s * (W - 0.03), belt + 0.03, c1 - 0.15, 0.14, 0.04, 0.05)   # mirror stalk
        b.box(glass if not interior else trim, s * (W + 0.08), belt + 0.06, c1 - 0.192, 0.11, 0.075, 0.006)
        b.tube(chrome if boxy else trim, [(s * (gw + 0.01), belt - 0.01, c1 if not (interior and s < 0) else -0.25), (s * (gw + 0.01), belt - 0.01, c0 if not (interior and s < 0) else c1)], 0.014, 4)
        b.tube(rp, [(s * (rw + 0.012), top - 0.05, r0), (s * (rw + 0.012), top - 0.05, r1)], 0.018, 4)   # drip rail
        if not interior:
            def on_side(z, y):
                k, y0, y1 = at_z(st, z); return (s * side_x(W * k, y0, y1, y), y, z)
            for z in (c1 - 0.05, -0.25, c0 + 0.25): skin_line(b, trim, [on_side(z, 0.34 + i * 0.11) for i in range(6)], (s, 0, 0))
            skin_line(b, trim, [on_side(c0 + 0.25 + (c1 - c0 - 0.3) * i / 4, 0.34) for i in range(5)], (s, 0, 0))
            b.box(chrome if boxy else trim, s * (W + 0.005), 0.55 if not boxy else belt - 0.05, 0, 0.012, 0.03, Ln * 0.8)
            b.box(trim, s * (W * 0.95), 0.3, 0.05, 0.06, 0.07, Ln - 2.9)   # sill
        else:
            b.box(trim, s * (W + 0.002), 0.6, c1 - 0.02, 0.006, 0.6, 0.012)
            if s > 0: b.box(trim, W + 0.002, 0.6, c0 + 0.02, 0.006, 0.6, 0.012); b.box(trim, W + 0.002, 0.6, -0.25, 0.006, 0.6, 0.012)
        # bonnet and boot shut lines
        def on_top(x, z):
            k, y0, y1 = at_z(st, z); return (x, top_y(W * k, y1, x), z)
        for za, zb in ((c1 + 0.12, h - 0.14), (c0 - 0.12, -h + 0.14)):
            skin_line(b, trim, [on_top(s * W * 0.74, za + (zb - za) * i / 5) for i in range(6)], (0, 1, 0))
            skin_line(b, trim, [on_top(s * W * 0.74 * i / 4, za) for i in range(5)], (0, 1, 0))
        # wiper
        b.rod(trim, (s * 0.12 - 0.1, belt + 0.03, c1 - 0.04), (s * 0.12 + 0.38, belt + 0.1, c1 - 0.04 - (c1 - r1) * 0.2), 0.01, 4)
        b.box(M('amber', '#b86a10', 0.3), s * W * 0.86, belt - (0.3 if not boxy else 0.2), h - 0.06, 0.08, 0.08, 0.08)
    # ends
    fz = h; fy = belt - (0.3 if not boxy else 0.2)
    b.box(chrome if boxy else trim, 0, 0.42, fz - 0.02, W * 1.9, 0.16, 0.16, 0.04); b.box(chrome if boxy else trim, 0, 0.45, -fz + 0.02, W * 1.9, 0.16, 0.16, 0.04)
    b.box(chrome if boxy else trim, 0, fy, fz, W * (1.1 if boxy else 0.6), 0.14 if not boxy else 0.2, 0.04)
    for s in (-1, 1):
        if boxy:
            for d in (0, 0.17):
                with b.at(s * (W * 0.62 + d), fy, fz, rx=PI / 2): b.cyl(hl, 0, 0, 0, 0.075, 0.03, 12)
        else: b.box(hl, s * W * 0.62, fy, fz - 0.03, 0.36, 0.12, 0.08, 0.02)
        b.box(tl, s * W * (0.8 if boxy else 0.62), 0.78 if not boxy else 0.72, -fz + 0.01, 0.12 if boxy else 0.4, 0.3 if boxy else 0.13, 0.06)
        for z in (h - 0.95, -h + 1.05):
            wheel(b, s * (W - 0.1), 0.34, z, 0.34, 0.24, s, fine=fine)
            with b.at(s * (W + 0.004), 0.36, z, rz=-s * PI / 2): b.lathe(trim, [(0.41, 0), (0.001, 0.001)], n=14, a0=PI / 2 if s > 0 else -PI / 2, a1=1.5 * PI if s > 0 else PI / 2)
            if fine: b.tube(paint, [(s * (W - 0.005), 0.36 + 0.42 * math.sin(a / 10 * PI), z + 0.42 * math.cos(a / 10 * PI)) for a in range(11)], 0.022, 4)
    b.box(M('plate', '#c8c8b8', 0.5), 0, 0.62, -fz - 0.01, 0.32, 0.15, 0.02)
    if not fine: return top, belt
    gw2, gh2 = W * (1.1 if boxy else 0.6), (0.14 if not boxy else 0.2)
    for i in range(1, 4): b.box(trim if boxy else chrome, 0, fy - gh2 / 2 + i * gh2 / 4, fz + 0.022, gw2 * 0.94, 0.012, 0.01)
    if boxy:
        for i in range(1, 14): b.box(trim, -gw2 / 2 + i * gw2 / 14, fy, fz + 0.021, 0.012, gh2 * 0.9, 0.01)
        b.box(chrome, 0, belt + 0.0, h - 0.12, 0.02, 0.06, 0.05)
    b.box(M('plate', '#c8c8b8', 0.5), 0, 0.42, fz + 0.065, 0.32, 0.12, 0.01)
    for i in range(5): b.box(trim, -0.1 + i * 0.05, 0.62, -fz - 0.021, 0.025, 0.07, 0.004)
    b.rod(chrome, (W * 0.55, 0.27, -h + 0.3), (W * 0.55, 0.27, -h - 0.06), 0.035, 8, True)
    if kind != 'police': b.rod(trim, (-W * 0.75, belt - 0.02, -h + 0.5), (-W * 0.75, belt + 0.7, -h + 0.42), 0.006, 3, r2=0.003)
    return top, belt


def build():
    b = B(5, micro=0.012, least=0.08, most=12); P = pr.pal(); P.update(dark=DK(), chrome=CH(), steel=M('carsteel', '#6a6e70', 0.4, 0.8))
    black = M('paint_black', '#0b0d0f', 0.22, 0.5); white = M('paint_white', '#c9ccca', 0.3, 0.2)
    with b.group('sedan'): car(b, black)
    with b.group('police'):
        top, belt = car(b, black, kind='police', roof=white)
        for s in (-1, 1):
            b.box(white, s * 0.935, 0.63, -0.15, 0.012, 0.5, 2.1)
            b.panel(SIGNS(), s * 0.943, 0.66, -0.15, 1.3, 0.32, sign_uv('police'), s * PI / 2)
        b.box(P['dark'], 0, top + 0.05, -0.2, 1.2, 0.06, 0.28)
        b.box(M('glow_bar_r', '#300000', emit='#ff1010', k=5), -0.32, top + 0.13, -0.2, 0.52, 0.11, 0.24, 0.02)
        b.box(M('glow_bar_b', '#000030', emit='#1040ff', k=5), 0.32, top + 0.13, -0.2, 0.52, 0.11, 0.24, 0.02)
        for s in (-1, 1): b.rod(P['dark'], (s * 0.4, 0.35, 2.6), (s * 0.4, 0.85, 2.58), 0.03)
        b.rod(P['dark'], (-0.4, 0.75, 2.59), (0.4, 0.75, 2.59), 0.03); b.rod(P['dark'], (-0.4, 0.5, 2.6), (0.4, 0.5, 2.6), 0.03)
        for s in (-1, 1):
            b.box(P['dark'], s * 0.944, 0.63, -0.25, 0.004, 0.5, 0.012); b.box(P['dark'], s * 0.948, 0.83, -0.1, 0.02, 0.025, 0.14); b.box(P['dark'], s * 0.948, 0.83, -1.05, 0.02, 0.025, 0.14)
            b.rod(P['dark'], (s * 0.3, top, -0.7), (s * 0.3, top + 0.6, -0.75), 0.006, 3, r2=0.003)
            b.box(P['dark'], s * 0.45, top + 0.01, -0.2, 0.05, 0.05, 0.2)
        b.box(P['dark'], 0, top + 0.13, -0.2, 0.12, 0.11, 0.25)
        with b.at(0.86, 1.1, 0.75, rx=PI / 2): b.cyl(CH(), 0, 0, 0, 0.07, 0.12, 10)
    with b.group('taxi'):
        top, _ = car(b, M('paint_taxi', '#b88a14', 0.3, 0.2))
        b.box(white, 0, top + 0.1, -0.2, 0.7, 0.18, 0.25); b.panel(SIGNS(1.5), 0, top + 0.1, -0.07, 0.66, 0.16, sign_uv('taxi'))
        for s in (-1, 1):
            for i in range(24): b.box(P['dark'], s * 0.934, 0.7 + (i % 2) * 0.05, -1.2 + i * 0.1, 0.006, 0.05, 0.1)
    # Parked down the street and seen from afar.
    with b.group('saloon'), b.plain(): car(b, M('paint_grey', '#4a5254', 0.3, 0.5), 4.6, 0.9, fine=False)

    # ---- the crew's car, with an interior and an opening rear door on the right (-X)
    with b.group('lincoln'):
        gl = M('carglass_clear', '#1a2426', 0.05, 0.3, alpha=0.35, double=True)
        car(b, black, 5.6, 1.0, 'lincoln', glass=gl, interior=True)
        lea = L('leather_black'); lin = M('headliner', '#1c1c1c', 0.9)
        b.quad(lin, (-0.72, 1.385, -1.25), (0.72, 1.385, -1.25), (0.72, 1.385, 0.55), (-0.72, 1.385, 0.55))
        for z in (0.25, -0.85):
            b.rbox(lea, 0, 0.47, z, 1.7, 0.18, 0.55, 0.07, 2)
            with b.at(0, 0.5, z - 0.3, rx=-0.2): b.rbox(lea, 0, 0.3, 0, 1.7, 0.62, 0.16, 0.07, 2)
            for i in range(8): b.box(M('cartrim', '#101112', 0.6), -0.7 + i * 0.2, 0.562, z, 0.01, 0.005, 0.45)
        b.bx(lea, -0.9, 0.3, -1.55, 0.9, 0.95, -1.3); b.bx(lea, 0.88, 0.3, -1.55, 0.92, 0.9, -0.25)
        b.rbox(lea, 0, 0.85, 0.85, 1.8, 0.25, 0.3, 0.05, 2)
        for i in range(4):
            with b.at(0.25 + i * 0.12, 0.88, 0.695, rx=-PI / 2): b.cyl(E('dash', '#60ffb0', 1.5), 0, 0, 0, 0.04, 0.005, 10)
        with b.at(0.45, 0.95, 0.68, rx=-1.2):
            b.tube(P['black'], [(math.cos(a / 8 * PI) * 0.19, 0, math.sin(a / 8 * PI) * 0.19) for a in range(17)], 0.016, 6); b.rod(P['chrome'], (-0.19, 0, 0), (0.19, 0, 0), 0.012); b.rod(P['black'], (0, 0, 0), (0, -0.3, 0), 0.03)
        b.box(M('glow_dome', '#222222', emit='#ffd9a0', k=3), 0, 1.38, -0.35, 0.14, 0.015, 0.1)
        b.box(P['black'], 0, 1.3, 0.5, 0.22, 0.06, 0.02)
        with b.group('lincoln_door', (-0.96, 0, -0.25), parent='lincoln'):
            b.bx(black, -0.04, 0.28, -1.3, 0.04, 0.92, 0, 0.02); b.bx(lea, 0.04, 0.32, -1.28, 0.07, 0.88, -0.02)
            b.box(CH(), -0.05, 0.8, -1.15, 0.02, 0.025, 0.14)
            b.add(gl, [(0.1, 0.9, -1.3), (0.1, 0.9, 0), (0.24, 1.41, 0), (0.24, 1.41, -1.0)], [(0, 1, 2, 3)])
            b.tube(CH(), [(0.1, 0.92, -1.3), (0.24, 1.41, -1.0), (0.24, 1.41, 0), (0.1, 0.92, 0), (0.1, 0.92, -1.3)], 0.012, 4)
            b.box(CH(), -0.045, 0.55, -0.65, 0.012, 0.03, 1.26)

    # ---- refuse truck: a long-nosed conventional cab with a tall chrome grille and a curved packer body
    with b.group('truck'):
        body = L('metal_painted', 'truck', tint='#34443a', grime=0.7, wear=0.6); dk = P['dark']; st = P['steel']
        cab = M('paint_truck', '#26302a', 0.35, 0.4); rub = M('tyre', '#111111', 0.85)
        amber = E('beacon', '#ffa020', 5); tail = E('taillamp', '#ff1a10', 2.5)
        for s in (-1, 1): b.bx(dk, s * 0.45 - 0.06, 0.75, -4.3, s * 0.45 + 0.06, 1.05, 4.4)
        for z in (-3.8, -2.4, -0.5, 1.2, 3.0): b.bx(dk, -0.45, 0.8, z, 0.45, 1.0, z + 0.1)
        # packer body with a barrel roof
        def hull(z, w=1.25, y0=1.15, y1=3.0, c=0.45):
            pts = [(-w, y0), (w, y0), (w, y1)] + [(w * math.cos(a), y1 + c * math.sin(a)) for a in [i * PI / 8 for i in range(1, 8)]] + [(-w, y1)]
            return [(x, y, z) for x, y in pts]
        b.loft(body, [hull(-3.3), hull(1.5)], smooth=True)
        for i in range(7):
            z = -3.2 + i * 0.76; b.loft(body, [hull(z, 1.3, 1.12, 3.0, 0.5), hull(z + 0.09, 1.3, 1.12, 3.0, 0.5)], caps=False, smooth=False)
        # tailgate
        b.loft(body, [hull(-4.65, 1.2, 0.95, 1.9, 0.2), hull(-4.2, 1.25, 0.95, 2.5, 0.35), hull(-3.3, 1.27, 1.1, 3.0, 0.47)], smooth=False)
        b.box(dk, 0, 1.45, -4.67, 1.9, 0.75, 0.05); b.box(st, 0, 1.02, -4.72, 2.4, 0.12, 0.14)
        for s in (-1, 1):
            b.box(dk, s * 1.29, 1.2, -0.9, 0.1, 0.14, 4.9); b.box(dk, s * 1.29, 3.0, -0.9, 0.08, 0.1, 4.9)
            b.panel(SIGNS(), s * 1.315, 2.35, -0.9, 2.9, 0.72, sign_uv('sanitation'), s * PI / 2)
            b.rod(dk, (s * 1.36, 1.35, -2.5), (s * 1.36, 2.05, -3.5), 0.08, 8, True); b.rod(CH(), (s * 1.36, 2.05, -3.5), (s * 1.36, 2.45, -4.05), 0.04, 6)
            b.rod(dk, (s * 1.36, 2.9, -3.0), (s * 1.36, 2.2, -4.3), 0.06, 6, True)
            b.tube(CH(), [(s * 1.25, 1.2, -4.4), (s * 1.38, 1.25, -4.4), (s * 1.38, 2.0, -4.4), (s * 1.25, 2.05, -4.4)], 0.025, 5)
            b.box(rub, s * 1.05, 0.45, -3.8, 0.5, 0.7, 0.03); b.box(st, s * 0.95, 0.6, -4.85, 0.6, 0.05, 0.3)
            for i in range(3): b.box(tail, s * (0.75 + i * 0.17), 2.0, -4.62, 0.12, 0.12, 0.08)
            for i in range(5): b.box(amber if i < 3 else tail, s * 1.35, 1.2, 1.2 - i * 1.1, 0.03, 0.06, 0.1)
            decal(b, 'rust', s * 1.256, 1.7, -2.05, 0.62, 0.8, s * PI / 2); decal(b, 'dirt', s * 1.256, 1.65, 0.98, 0.62, 0.8, s * PI / 2); decal(b, 'drip', s * 1.256, 2.6, -2.8, 0.6, 0.7, s * PI / 2)
            # fuel tank and battery box
            with b.at(s * 0.95, 0.82, 0.5, rx=PI / 2):
                b.lathe(st, [(0.001, -0.65), (0.26, -0.65), (0.32, -0.58), (0.32, 0.58), (0.26, 0.65), (0.001, 0.65)], n=16)
                for o in (-0.35, 0.35): b.lathe(dk, [(0.33, o), (0.33, o + 0.05)], n=16)
        # cab
        b.loft(cab, [section(1.15, 1.05, 2.95, 1.85, 0.1, 0.06), section(1.18, 1.05, 2.98, 2.0, 0.1, 0.06), section(1.18, 1.05, 2.98, 3.05, 0.1, 0.06), section(1.12, 1.05, 2.9, 3.2, 0.12, 0.05)])
        for s in (-1, 1):
            b.box(rub, s * 0.52, 2.5, 3.2, 0.98, 0.72, 0.04); b.box(GLASS(), s * 0.52, 2.5, 3.215, 0.9, 0.64, 0.03)
            b.box(rub, s * 1.18, 2.5, 2.6, 0.03, 0.68, 0.9); b.box(GLASS(), s * 1.19, 2.5, 2.6, 0.03, 0.6, 0.82)
            b.rod(dk, (s * 0.15, 2.2, 3.24), (s * 0.75, 2.45, 3.24), 0.012, 4)
            for z in (2.1, 3.08): b.box(dk, s * 1.183, 1.95, z, 0.01, 1.75, 0.015, -1)
            b.box(dk, s * 1.183, 1.2, 2.6, 0.01, 0.015, 1.0, -1); b.box(CH(), s * 1.2, 2.0, 2.25, 0.03, 0.04, 0.18)
            for y in (0.6, 0.9): b.box(st, s * 1.12, y, 2.3, 0.3, 0.04, 0.6)
            b.rod(CH(), (s * 1.25, 1.5, 2.0), (s * 1.25, 2.5, 2.0), 0.02)
            # west coast mirror
            for y in (2.2, 2.8): b.rod(CH(), (s * 1.15, y, 3.0), (s * 1.5, y, 3.05), 0.015, 4)
            b.box(CH(), s * 1.5, 2.5, 3.05, 0.2, 0.5, 0.05); b.box(GLASS(), s * 1.5, 2.5, 3.02, 0.17, 0.46, 0.01)
            # exhaust stack and air cleaner
            b.rod(CH(), (s * 1.0, 1.0, 1.68), (s * 1.0, 3.75, 1.68), 0.07, 10); b.cyl(st, s * 1.0, 1.9, 1.68, 0.1, 1.1, 10)
            b.cyl(CH(), s * 1.0, 1.6, 3.4, 0.17, 0.55, 12); b.rod(dk, (s * 0.7, 1.9, 3.4), (s * 0.9, 1.9, 3.4), 0.07, 6)
        with b.at(0, 2.92, 3.25, rx=0.25): b.box(CH(), 0, 0, 0.1, 2.25, 0.03, 0.35)
        for x in (-0.8, -0.4, 0, 0.4, 0.8): b.box(amber, x, 3.05, 2.95, 0.1, 0.06, 0.08)
        b.cyl(dk, 0, 3.02, 2.5, 0.14, 0.05, 10); b.cyl(amber, 0, 3.07, 2.5, 0.11, 0.16, 10)
        for s in (-0.5, 0.5): b.tube(CH(), [(s, 3.08, 2.1), (s, 3.08, 2.7)], 0.02, 6, r2=0.06)
        # long hood
        b.loft(cab, [section(0.72, 1.0, 2.12, 3.15, 0.12, 0.06), section(0.68, 1.0, 2.1, 3.9, 0.12, 0.06), section(0.62, 1.0, 2.05, 4.5, 0.1, 0.05)])
        b.box(CH(), 0, 2.16, 3.85, 0.03, 0.02, 1.3)
        # tall grille
        b.bx(CH(), -0.62, 1.0, 4.48, 0.62, 2.14, 4.6, 0.03); b.bx(dk, -0.54, 1.08, 4.6, 0.54, 2.06, 4.61)
        for i in range(13): b.box(CH(), -0.48 + i * 0.08, 1.57, 4.625, 0.025, 0.96, 0.03, -1)
        b.box(CH(), 0, 1.57, 4.63, 1.08, 0.03, 0.03, -1); b.box(CH(), 0, 2.2, 4.5, 0.08, 0.08, 0.2)
        # heavy bumper with tow hooks
        b.bx(st, -1.28, 0.62, 4.6, 1.28, 0.98, 4.82, 0.03)
        for s in (-1, 1):
            b.box(dk, s * 0.4, 0.8, 4.84, 0.1, 0.14, 0.1)
            for i in range(5): b.box(dk, s * 0.69, 1.45 + i * 0.1, 3.9, 0.02, 0.05, 0.5, -1)
            # arched front fender
            with b.at(s * 1.0, 0.55, 3.75, rz=-PI / 2):
                b.lathe(cab, [(0.66, -0.3), (0.7, -0.25), (0.7, 0.25), (0.66, 0.3)], n=14, a0=PI * 0.45, a1=PI * 1.55)
                b.lathe(dk, [(0.64, 0.3), (0.64, -0.3)], n=14, a0=PI * 0.45, a1=PI * 1.55)
            b.rbox(cab, s * 1.02, 1.3, 4.3, 0.42, 0.4, 0.5, 0.06, 2)
            with b.at(s * 1.02, 1.3, 4.53, rx=PI / 2):
                b.lathe(CH(), [(0.19, 0), (0.19, 0.06), (0.15, 0.07)], n=16); b.cyl(E('headlamp', '#fff2dc', 4), 0, 0, 0, 0.15, 0.05, 16)
            b.box(amber, s * 1.02, 1.56, 4.3, 0.14, 0.08, 0.1)
            wheel(b, s * 1.02, 0.52, 3.75, 0.52, 0.36, s, st)
            for z in (-1.8, -3.1): wheel(b, s * 1.08, 0.52, z, 0.52, 0.36, s, st); wheel(b, s * 0.72, 0.52, z, 0.52, 0.3, s, dk, False)
            b.box(dk, s * 0.95, 1.1, -2.45, 0.7, 0.04, 2.6)

    with b.group('bus'):
        red = M('paint_bus', '#7a1c18', 0.35, 0.2)
        b.rbox(red, 0, 1.75, 0, 2.5, 2.8, 11, 0.2, 2); b.box(GLASS(), 0, 2.1, 0, 2.53, 1.1, 10.2); b.box(GLASS(), 0, 1.9, 5.5, 2.2, 1.5, 0.04)
        for i in range(8): b.box(red, 0, 2.1, -4.9 + i * 1.4, 2.55, 1.1, 0.1)
        b.box(E('beacon', '#ffa020', 5), 0, 2.9, 5.51, 1.6, 0.2, 0.03)
        b.box(P['steel'], 0, 3.25, -1, 1.6, 0.3, 3.0, 0.05); b.box(P['steel'], 0, 1.5, 0, 2.54, 0.06, 10.4)
        for z in (5.52, -5.52): b.box(P['dark'], 0, 0.55, z, 2.5, 0.25, 0.15, 0.03)
        for i in range(6): b.box(P['dark'], 0, 0.9 + i * 0.1, -5.505, 1.4, 0.04, 0.01)
        for z in (4.3, -0.5):
            b.box(GLASS(), -1.256, 1.6, z, 0.03, 2.0, 1.1); b.box(P['dark'], -1.275, 1.6, z, 0.01, 2.0, 0.04)
        for s in (-1, 1):
            for z in (3.3, -3.0): wheel(b, s * 1.1, 0.5, z, 0.5, 0.35, s, P['steel'])
            for z in (-4.5, -1.8, 0.8, 2.2): b.box(P['dark'], s * 1.252, 1.0, z, 0.01, 0.9, 0.02)
            b.box(E('headlamp', '#fff2dc', 4), s * 0.9, 0.9, 5.51, 0.3, 0.15, 0.04); b.box(E('taillamp', '#ff1a10', 2.5), s * 1.0, 1.0, -5.51, 0.2, 0.3, 0.04)
            b.rod(P['dark'], (s * 1.2, 2.6, 5.3), (s * 1.5, 2.6, 5.7), 0.02); b.box(P['dark'], s * 1.5, 2.35, 5.7, 0.05, 0.4, 0.2)

    with b.group('bike'):
        red = M('paint_bike', '#5a0e10', 0.25, 0.4)
        for z in (0.72, -0.72): wheel(b, 0, 0.31, z, 0.31, 0.14, 1, P['dark'])
        b.tube(P['dark'], [(0, 0.31, -0.72), (0, 0.5, -0.2), (0, 0.9, 0.4), (0, 0.31, 0.72)], 0.04, 6)
        for s in (-1, 1): b.rod(CH(), (s * 0.1, 0.31, 0.72), (s * 0.1, 1.0, 0.45), 0.025)
        b.rbox(P['dark'], 0, 0.5, 0.05, 0.3, 0.35, 0.5, 0.05, 1)
        b.ball(red, 0, 0.88, 0.18, 0.17, 12, 0.75, 1.6)
        b.rbox(L('leather_black'), 0, 0.8, -0.25, 0.26, 0.08, 0.5, 0.03, 1)
        b.loft(red, [[(-0.12, 0.78, -0.4), (0.12, 0.78, -0.4), (0.1, 0.86, -0.4), (-0.1, 0.86, -0.4)], [(-0.05, 0.92, -0.95), (0.05, 0.92, -0.95), (0.04, 0.98, -0.95), (-0.04, 0.98, -0.95)]][::-1])
        b.ball(red, 0, 0.9, 0.55, 0.18, 10, 1.1, 0.9)
        with b.at(0, 0.9, 0.7, rx=PI / 2): b.cyl(E('headlamp', '#fff2dc', 4), 0, 0, 0, 0.07, 0.02, 12)
        b.rod(P['dark'], (-0.35, 1.02, 0.42), (0.35, 1.02, 0.42), 0.015)
        for s in (-1, 1):
            b.rod(P['dark'], (s * 0.28, 1.02, 0.42), (s * 0.33, 1.2, 0.45), 0.008)
            with b.at(s * 0.33, 1.22, 0.45, rx=PI / 2): b.cyl(CH(), 0, -0.01, 0, 0.055, 0.02, 14)
        b.rod(CH(), (-0.15, 0.35, 0.1), (-0.2, 0.55, -0.7), 0.04, 8, True)
        for i in range(5): b.box(P['steel'], 0, 0.56 + i * 0.035, 0.2, 0.34, 0.012, 0.2)
        for s in (-1, 1):
            b.rod(P['dark'], (s * 0.12, 0.31, -0.72), (s * 0.12, 0.5, -0.15), 0.025); b.rod(CH(), (s * 0.13, 0.4, -0.55), (s * 0.13, 0.78, -0.4), 0.02)
            b.rod(P['black'], (s * 0.25, 1.02, 0.42), (s * 0.37, 1.02, 0.42), 0.022, 6, True); b.rod(P['dark'], (s * 0.14, 0.38, -0.1), (s * 0.26, 0.38, -0.1), 0.015)
            b.box(red, s * 0.14, 0.68, -0.3, 0.03, 0.16, 0.3, 0.01)
        b.tube(red, [(0, 0.31 + 0.35 * math.sin(a), 0.72 + 0.35 * math.cos(a)) for a in (0.8, 1.2, 1.6, 2.0, 2.4)], 0.05, 5)
        with b.at(0, 0.31, 0.72, rz=-PI / 2): b.cyl(P['steel'], 0, 0.07, 0, 0.14, 0.01, 12)
        b.cyl(CH(), 0, 1.0, 0.2, 0.04, 0.015, 8); b.box(E('taillamp', '#ff1a10', 2.5), 0, 0.95, -0.96, 0.08, 0.04, 0.02)
    b.export('vehicles')


if __name__ == '__main__':
    build()
