"""Rooftop plant for the hotel roof.  sh build.sh roof"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from soft import *

reset()
P = Pack('roof', size=2048, ao=0.6, samples=20)
C = cells('morning/arch/cells-roof.js'); ART = 'friday/art/roof.webp'


def streaks(k=0.25, c=(0.12, 0.09, 0.06)):
    """Rain streaks running down vertical faces."""
    def b(g, col, vec):
        n = g.noise(g.coords((9, 0.5, 9)), 2.0, 5, 0.6)
        f = g.ramp(n, [(0.5, 0.0), (0.75, 1.0)])
        return g.mix(g.math('MULTIPLY', f, k), col, (*c, 1))
    return b


def painted(name, c, rough=0.5, k=0.3):
    return mat(name, c, rough, 0.0, tex='blue_metal_plate', tile=1.6, var=0.5, bump=0.15, mottle=0.08, rvar=0.12, grime=0.7, wear=0.5, wear_col='#6a6660', build=streaks(k))


def fins(pitch=90, axis='X', dark=0.35):
    def b(g, col, vec):
        w = g.wave(g.coords(1.0), pitch / 6, 0, 0, axis=axis)
        return dict(col=g.mix(1.0, col, g.math('MULTIPLY_ADD', w, 1 - dark, dark), 'MULTIPLY'), h=w, depth=0.004)
    return b


body = painted('body', '#a9a89e'); body2 = painted('body2', '#8e9490'); body3 = painted('body3', '#b5ab96')
red = painted('red', '#8e3e26', 0.55, 0.35)
galv = mat('galv', '#a4a8aa', 0.38, 0.9, tex='Metal009', tile=1.0, var=0.6, bump=0.1, mottle=0.12, rvar=0.15, grime=0.6, build=streaks(0.2))
alu = mat('alu', '#b8bcc0', 0.32, 1.0, tex='Metal032', tile=0.8, var=0.5, bump=0.05, mottle=0.08, rvar=0.12, grime=0.6)
steel = mat('steel', '#5c5e60', 0.5, 0.7, tex='Metal009', tile=1, var=0.8, grime=0.5, wear=0.6, wear_col='#7a4a30', build=streaks(0.4, (0.15, 0.06, 0.02)))
coil = mat('coil', '#4a4c4c', 0.5, 0.6, build=fins(160, 'X', 0.3), grime=0.5)
darkm = mat('darkm', '#141414', 0.8)
rubber = mat('rubber', '#1e1e1e', 0.85, mottle=0.2)
conc = mat('conc', '#8c8880', 0.9, tex='concrete_floor_02', tile=1.5, var=0.5, bump=0.5, grime=0.6)
flash = mat('flash', '#6e6c68', 0.85, tex='granular_concrete', tile=1.0, var=1.0, bump=0.5, grime=0.5)
yellow = painted('yellow', '#c09a20', 0.5, 0.3)
copper = mat('copper', '#9a5a38', 0.35, 1.0, mottle=0.2)
wood = mat('wood', '#6a5a48', 0.85, tex='Wood049', tile=1.0, var=1.0, bump=0.5)
label = lambda n: pic('L' + n, ART, C[n], 0.5)


def louvers(m, mt, w, h, x, y, z, pitch=0.07, frame=True, depth=0.05):
    """A bank of angled blades in a frame, facing +z, base at y."""
    m.box(darkm, w, h, 0.01, x, y, z - depth * 0.6, b=0)
    n = max(2, int(h / pitch))
    for i in range(n):
        m.box(mt, w, 0.008, pitch * 1.25, x, y + (i + 0.5) * h / n, z - depth * 0.2, b=0, c=True, rx=0.75)
    if frame:
        for s in (-1, 1): m.box(mt, 0.04, h + 0.08, depth, x + s * (w / 2 + 0.02), y - 0.04, z - depth / 2 + 0.01, b=0.004, seg=1)
        for yy in (y - 0.04, y + h): m.box(mt, w, 0.04, depth, x, yy, z - depth / 2 + 0.01, b=0.004, seg=1)


def door(m, mt, w, h, x, y, z, handle=True):
    """An access panel with hinges and a latch, facing +z."""
    m.box(darkm, w + 0.012, h + 0.012, 0.004, x, y - 0.006, z, b=0)
    m.box(mt, w, h, 0.02, x, y, z + 0.01, b=0.006, seg=1)
    for t in (0.2, 0.8): m.box(steel, 0.03, 0.09, 0.03, x - w / 2, y + h * t - 0.045, z + 0.02, b=0.004, seg=1)
    if handle:
        m.box(steel, 0.04, 0.12, 0.015, x + w / 2 - 0.07, y + h / 2 - 0.06, z + 0.027, b=0.003, seg=1)
        m.box(rubber, 0.025, 0.14, 0.025, x + w / 2 - 0.07, y + h / 2 - 0.1, z + 0.05, b=0.006, seg=1)


def guard(m, r, x, y, z, rings=4, spokes=8):
    for i in range(rings):
        rr = r * (0.3 + 0.7 * i / (rings - 1))
        m.tube(steel, [(x + math.cos(a / 20 * TAU) * rr, y + 0.03 * (1 - i / rings), z + math.sin(a / 20 * TAU) * rr) for a in range(20)], 0.006, seg=3, closed=True)
    for i in range(spokes):
        a = i / spokes * TAU; m.tube(steel, [(x + math.cos(a) * r * 0.15, y + 0.04, z + math.sin(a) * r * 0.15), (x + math.cos(a) * r, y, z + math.sin(a) * r)], 0.007, seg=3)
    m.cyl(steel, r * 0.18, 0.02, x, y + 0.03, z, seg=12)


def fanwell(m, r, x, y, z):
    m.lathe(galv, [(r + 0.08, 0), (r + 0.02, 0.04), (r, 0.12), (r + 0.02, 0.2), (r + 0.01, 0.21), (r - 0.01, 0.2), (r - 0.01, 0.01)], x, y, z, seg=28)
    m.cyl(darkm, r, 0.01, x, y, z, seg=24); guard(m, r, x, y + 0.21, z)


def curb(m, w, d, h=0.3):
    m.box(flash, w - 0.1, h, d - 0.1, b=0.01, seg=1)
    # cant strip
    for s in (-1, 1):
        m.ext(flash, [(0, 0), (0.12, 0), (0, 0.12)], w - 0.1, 0, 0, s * (d / 2 - 0.05), ry=-PI / 2 if s > 0 else PI / 2)
        m.ext(flash, [(0, 0), (0.12, 0), (0, 0.12)], d - 0.1, s * (w / 2 - 0.05), 0, 0, ry=0 if s > 0 else PI)


def pipe(m, mt, pts, r=0.03, bend=0.12, seg=8):
    """A run of pipe with rounded elbows."""
    P_ = [Vector(p) for p in pts]; out = [P_[0]]
    for i in range(1, len(P_) - 1):
        a, b, c = P_[i - 1], P_[i], P_[i + 1]; k = min(bend, (a - b).length / 2, (c - b).length / 2)
        p0, p1 = b + (a - b).normalized() * k, b + (c - b).normalized() * k
        for j in range(5):
            t = j / 4; out.append(p0 * (1 - t) ** 2 + b * 2 * t * (1 - t) + p1 * t * t)
    out.append(P_[-1]); m.tube(mt, out, r, seg=seg)


def flange(m, p, axis='x', r=0.06):
    rot = {'x': dict(rz=PI / 2), 'z': dict(rx=PI / 2), 'y': {}}[axis]
    m.push(*p, **rot); m.cyl(steel, r, 0.04, 0, -0.02, 0, seg=12, b=0.005); m.pop()


def rtu(m, w, h, d, mt, fans, tag):
    """Packaged rooftop unit, long axis along x."""
    c0 = 0.3; H = h - c0
    curb(m, w, d, c0)
    m.box(steel, w, 0.12, d, 0, c0, 0, b=0.01, seg=1)
    for s in (-1, 1):
        for t in (-1, 1): m.box(steel, 0.1, 0.08, 0.06, s * (w / 2 - 0.3), c0 + 0.02, t * (d / 2 + 0.02), b=0.005, seg=1)
    y0 = c0 + 0.12; hb = H - 0.12
    cw = w * 0.42  # condenser end at +x
    bx = -w / 2 + (w - cw) / 2; bw = w - cw
    m.box(mt, bw, hb - 0.03, d - 0.04, bx, y0, 0, b=0.015, seg=2)
    m.box(mt, w + 0.04, 0.05, d + 0.02, 0, h - 0.05, 0, b=0.012, seg=1)
    # condenser: coil behind a guard frame
    cx = w / 2 - cw / 2
    m.box(coil, cw - 0.08, hb - 0.1, d - 0.14, cx, y0 + 0.03, 0, b=0)
    for s in (-1, 1):
        for t in (-1, 1): m.box(mt, 0.07, hb - 0.03, 0.07, cx + s * (cw / 2 - 0.035), y0, t * (d / 2 - 0.05), b=0.008, seg=1)
        m.box(mt, cw, 0.08, d - 0.04, cx, y0 + (hb - 0.13 if s > 0 else 0), 0, b=0.008, seg=1)
    for t in (-1, 1):
        for i in range(1, 6): m.box(steel, cw - 0.1, 0.012, 0.012, cx, y0 + hb * i / 6, t * (d / 2 - 0.04), b=0)
        for i in range(1, 4): m.box(steel, 0.012, hb - 0.1, 0.012, cx - cw / 2 + cw * i / 4, y0 + 0.05, t * (d / 2 - 0.04), b=0)
    for i in range(1, 6): m.box(steel, 0.012, 0.012, d - 0.1, w / 2 - 0.02, y0 + hb * i / 6, 0, b=0)
    # access doors both sides
    nd = max(2, int(bw / 0.75)); dw = (bw - 0.1) / nd
    for t, ry in ((1, 0), (-1, PI)):
        m.push(bx, 0, t * (d / 2 - 0.02), ry=ry)
        for i in range(nd):
            px = -bw / 2 + 0.05 + dw * (i + 0.5)
            if i == 0 and t > 0: louvers(m, mt, dw - 0.16, hb * 0.6, px, y0 + hb * 0.2, 0.03)
            else: door(m, mt, dw - 0.06, hb - 0.16, px, y0 + 0.06, 0)
        m.card(label('caution'), 0.24, 0.15, -bw / 2 + 0.05 + dw * 1.5, y0 + hb * 0.72, 0.023)
        m.card(label(tag), 0.4, 0.17, -bw / 2 + 0.05 + dw * (nd - 0.5), y0 + hb * 0.75, 0.023)
        m.card(label('data'), 0.14, 0.18, -bw / 2 + 0.05 + dw * 1.5 - 0.1, y0 + hb * 0.4, 0.023)
        m.pop()
    # seams on the lid and standing ribs
    for i in range(1, int(w / 0.8) + 1): m.box(mt, 0.03, 0.02, d - 0.06, -w / 2 + i * w / (int(w / 0.8) + 1), h, 0, b=0.005, seg=1)
    # intake hood on the -x end
    hw = d * 0.7; hh = hb * 0.55
    m.push(-w / 2, y0 + hb * 0.3, 0, ry=-PI / 2)
    m.ext(mt, [(0, 0), (0.45, 0), (0.45, 0.12), (0, hh)], hw, 0, 0, 0, b=0.01, ry=-PI / 2)
    m.box(darkm, hw - 0.06, 0.01, 0.4, 0, -0.005, 0.22, b=0)
    m.pop()
    # fans
    r = min(0.55, (cw - 0.2) / 2 if fans == 1 else min(cw, d / fans) / 2 - 0.1)
    pos = []
    for i in range(fans):
        fz = (i - (fans - 1) / 2) * (d / fans); fanwell(m, r, cx, h, fz); pos.append([round(cx, 3), round(h + 0.08, 3), round(fz, 3)])
    m.extras['fans'] = pos; m.extras['fanr'] = round(r, 3)
    # disconnect, conduit and gas drop on the front
    zf = d / 2
    m.box(body2, 0.25, 0.4, 0.14, w / 2 - cw - 0.02 - 0.0 + 0.2, y0 + 0.5, zf + 0.07, b=0.01, seg=1)
    m.box(red, 0.03, 0.14, 0.04, w / 2 - cw + 0.33, y0 + 0.65, zf + 0.1, b=0.005, seg=1)
    pipe(m, galv, [(w / 2 - cw + 0.2, y0 + 0.5, zf + 0.07), (w / 2 - cw + 0.2, 0.15, zf + 0.07), (w / 2 - cw + 0.2, 0.15, zf + 0.5), (w / 2 - cw + 0.2, 0, zf + 0.5)], 0.02)
    gx = -w / 2 + 0.5
    pipe(m, yellow, [(gx, y0 + 0.3, zf - 0.02), (gx, y0 + 0.3, zf + 0.3), (gx, 0.0, zf + 0.3)], 0.025)
    m.cyl(steel, 0.045, 0.1, gx, y0 - 0.05, zf + 0.3, seg=10); m.box(red, 0.14, 0.02, 0.03, gx + 0.08, y0, zf + 0.3, b=0.004, seg=1)
    m.cyl(flash, 0.09, 0.2, gx, 0, zf + 0.3, r2=0.04, seg=10)


if (m := P.piece('rtu_a', density=0.8)): rtu(m, 4.0, 2.2, 3.0, body, 2, 'rtu2')
if (m := P.piece('rtu_b', density=0.8)): rtu(m, 3.0, 1.8, 2.0, body3, 1, 'rtu1')
if (m := P.piece('rtu_c', density=0.8)): rtu(m, 4.0, 2.0, 2.5, body2, 2, 'rtu3')

if (m := P.piece('rfan', ground=False, density=0.6)):  # unit radius 0.5
    m.cyl(steel, 0.08, 0.1, 0, -0.05, 0, seg=12)
    for i in range(5):
        m.push(ry=i / 5 * TAU); m.box(alu, 0.4, 0.008, 0.16, 0.27, 0, 0, b=0, c=True, rx=0.45); m.pop()


def mushroom(m, r=0.5, h=1.3):
    """Spun aluminium upblast exhaust fan on a curb."""
    c = r * 1.5; ch = h * 0.3
    curb(m, c + 0.1, c + 0.1, ch)
    m.box(galv, c, 0.08, c, 0, ch, 0, b=0.01, seg=1)
    y = ch + 0.08; k = (h - y) / 0.9
    prof = [(0.62, 0), (0.62, 0.12), (0.7, 0.16), (0.98, 0.2), (1.0, 0.24), (0.98, 0.27), (0.8, 0.3), (0.74, 0.34), (0.72, 0.78), (0.68, 0.86), (0.55, 0.9), (0, 0.92)]
    m.lathe(alu, [(a * r, y + b * k) for a, b in prof], seg=32)
    m.lathe(darkm, [(0.6 * r, y + 0.1 * k), (0.95 * r, y + 0.195 * k)], seg=24)
    for i in range(8):
        a = i / 8 * TAU; m.ball(steel, 0.012, math.sin(a) * r * 0.73, y + 0.4 * k, math.cos(a) * r * 0.73, seg=6)
    m.box(body2, 0.12, 0.16, 0.08, 0, ch * 0.4, c / 2 + 0.04, b=0.01, seg=1)
    pipe(m, galv, [(0, ch + 0.2 * k, r * 0.6), (0, ch * 0.4 + 0.16, c / 2 + 0.04)], 0.012)


if (m := P.piece('rmush', density=0.9)): mushroom(m, 0.62, 1.25)
if (m := P.piece('rmush2', density=0.7)): mushroom(m, 0.4, 0.9)

if (m := P.piece('rgoose', density=0.7)):  # gooseneck vent
    curb(m, 0.7, 0.7, 0.25)
    rings = []
    for i in range(13):
        t = i / 12; a = max(0, (t - 0.4) / 0.6) * PI * 0.85
        cy = 0.25 + min(t, 0.4) / 0.4 * 0.4 + math.sin(a) * 0.3; cz = (1 - math.cos(a)) * 0.3
        ny, nz_ = math.sin(a), -math.cos(a)
        rings.append([(sx * 0.25, cy + ny * sz * 0.2, cz + nz_ * sz * 0.2) for sx, sz in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
    m.loft(galv, rings, angle=40)

if (m := P.piece('rstack', density=0.6)):  # flue with a rain cap
    m.cyl(flash, 0.3, 0.3, r2=0.16, seg=16); m.cyl(galv, 0.14, 2.2, 0, 0.2, 0, seg=16)
    for yy in (0.8, 1.6): m.cyl(galv, 0.15, 0.04, 0, yy, 0, seg=16)
    for i in range(3): a = i * TAU / 3; m.tube(steel, [(math.sin(a) * 0.13, 2.35, math.cos(a) * 0.13), (math.sin(a) * 0.13, 2.55, math.cos(a) * 0.13)], 0.01, seg=4)
    m.lathe(galv, [(0, 2.52), (0.3, 2.5), (0.3, 2.52), (0.05, 2.68), (0, 2.68)], seg=20)

if (m := P.piece('rvtr', density=0.6)):  # plumbing vent
    m.cyl(flash, 0.16, 0.25, r2=0.07, seg=12); m.lathe(galv, [(0.06, 0.2), (0.06, 0.5), (0.05, 0.5), (0.05, 0.4), (0, 0.4)], seg=12)


def duct(m, L, w=1.0, h=0.8, y=0.5):
    """Rectangular duct along x on sleepers."""
    n = max(1, round(L / 1.2)); s = L / n
    for i in range(n):
        x = -L / 2 + s * (i + 0.5)
        m.box(galv, s - 0.01, h, w, x, y, 0, b=0.01, seg=1)
        # cross-break
        for t in (-1, 1):
            bm = bmesh.new(); vs = [bm.verts.new(p) for p in ((x - s / 2 + .03, y + .03, t * w / 2), (x + s / 2 - .03, y + .03, t * w / 2), (x + s / 2 - .03, y + h - .03, t * w / 2), (x - s / 2 + .03, y + h - .03, t * w / 2), (x, y + h / 2, t * (w / 2 + 0.025)))]
            for a in range(4): bm.faces.new((vs[a], vs[(a + 1) % 4], vs[4]) if t > 0 else (vs[(a + 1) % 4], vs[a], vs[4]))
            m.add(bm, galv, smooth=False)
    for i in range(n + 1): m.box(galv, 0.04, h + 0.06, w + 0.06, -L / 2 + s * i, y - 0.03, 0, b=0.005, seg=1)
    for i in range(0, n + 1, 2):
        x = max(-L / 2 + 0.2, min(L / 2 - 0.2, -L / 2 + s * i + 0.3))
        m.box(wood, 0.12, 0.1, w + 0.5, x, 0, 0, b=0.01, seg=1)
        for t in (-1, 1): m.box(steel, 0.04, y, 0.04, x, 0.05, t * (w / 2 + 0.08), b=0)
        m.box(steel, 0.04, 0.04, w + 0.24, x, y - 0.06, 0, b=0)


if (m := P.piece('rduct', density=0.6)): duct(m, 3.6)
if (m := P.piece('rduct2', density=0.6)): duct(m, 3.6, 0.8, 0.6, 0.4)
if (m := P.piece('rductdrop', density=0.6)):  # elbow down into the roof, opening toward -x
    curb(m, 1.1, 1.2, 0.25)
    rings = []
    for i in range(9):
        a = i / 8 * PI / 2; cx, cy = -0.5 + math.sin(a) * 0.5, 0.4 + math.cos(a) * 0.5
        nx, ny = math.sin(a), math.cos(a)
        rings.append([(cx + nx * q * 0.4, cy + ny * q * 0.4, z * 0.5) for q, z in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
    rings.append([(q * 0.4, 0.25, z * 0.5) for q, z in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
    m.loft(galv, rings, angle=40)


def rack(m, L=4.0):
    """Three pipes on sleepers along x."""
    for i, (mt, r, z) in enumerate(((galv, 0.07, -0.25), (red, 0.06, 0.0), (yellow, 0.04, 0.22))):
        y = 0.2 + r; m.tube(mt, [(-L / 2, y, z), (L / 2, y, z)], r, seg=10)
        for x in (-L / 4, L / 4): flange(m, (x + i * 0.2, y, z), 'x', r * 1.5)
    for x in (-L / 2 + 0.5, L / 2 - 0.5):
        m.box(rubber, 0.2, 0.12, 0.9, x, 0, 0, b=0.02, seg=1); m.box(steel, 0.05, 0.05, 0.9, x, 0.14, 0, b=0)
        m.box(wood, 0.1, 0.03, 0.8, x, 0.12, 0, b=0)


if (m := P.piece('rrack', density=0.6)): rack(m)

if (m := P.piece('rledge', density=1.3)):  # the cabinet Alan sets glasses on: 0.5 x 1.05 x 1.4, top at 1.05
    m.box(conc, 0.56, 0.1, 1.46, b=0.015, seg=1)
    m.box(body2, 0.48, 0.9, 1.38, 0, 0.1, 0, b=0.012, seg=2)
    m.box(galv, 0.56, 0.05, 1.46, 0, 1.0, 0, b=0.012, seg=2)
    for s in (-1, 1):
        m.push(s * 0.24, 0, 0, ry=s * PI / 2)
        door(m, body2, 0.6, 0.74, -0.33, 0.18, 0); door(m, body2, 0.6, 0.74, 0.33, 0.18, 0)
        m.card(label('danger'), 0.22, 0.14, -0.33, 0.7, 0.023)
        louvers(m, body2, 0.36, 0.2, 0.33, 0.26, 0.04, 0.05)
        m.pop()
    m.push(0, 0, 0.69); louvers(m, body2, 0.3, 0.4, 0, 0.4, 0.03, 0.05); m.pop()

if (m := P.piece('rdome', density=0.8)):  # caged dome skylight, r 1.6
    m.lathe(conc, [(1.62, 0), (1.62, 0.45), (1.58, 0.5), (1.4, 0.5), (1.4, 0.3)], seg=32)
    m.lathe(red, [(1.64, 0.12), (1.64, 0.42)], seg=32)
    m.lathe(steel, [(1.5, 0.5), (1.5, 0.58), (1.44, 0.58)], seg=32)
    prof = [(math.cos(i / 8 * PI / 2) * 1.45, 0.56 + math.sin(i / 8 * PI / 2) * 1.15) for i in range(9)]
    m.lathe(slot('dome', '#ffe8c8'), prof, seg=32)
    for i in range(12):
        a = i / 12 * TAU; m.tube(steel, [(math.sin(a) * (r + 0.015), y + 0.01, math.cos(a) * (r + 0.015)) for r, y in prof[:-1]], 0.022, seg=5)
    for j in (3, 6):
        r, y = prof[j]; m.tube(steel, [(math.sin(a / 32 * TAU) * (r + 0.015), y, math.cos(a / 32 * TAU) * (r + 0.015)) for a in range(32)], 0.018, seg=4, closed=True)
    m.cyl(steel, 0.32, 0.06, 0, 1.68, 0, seg=16, b=0.01)
    # the square steel cage around it
    e = 1.75; top = 2.5
    for sx in (-1, 1):
        for sz in (-1, 1):
            m.box(galv, 0.07, top, 0.07, sx * e, 0, sz * e, b=0.008, seg=1); m.box(steel, 0.2, 0.02, 0.2, sx * e, 0, sz * e, b=0)
    for s in (-1, 1):
        for yy in (top - 0.07, 1.2):
            m.box(galv, e * 2, 0.07, 0.07, 0, yy, s * e, b=0.008, seg=1); m.box(galv, 0.06, 0.06, e * 2, s * e, yy + 0.005, 0, b=0.008, seg=1)
    for i in (-1, 0, 1): m.box(galv, 0.05, 0.05, e * 2, i * 0.9, top - 0.06, 0, b=0.005, seg=1)

if (m := P.piece('rhatch', density=0.7)):
    curb(m, 1.1, 1.1, 0.35); m.box(galv, 1.12, 0.1, 1.12, 0, 0.33, 0, b=0.02, seg=2)
    m.tube(steel, [(-0.1, 0.43, 0.4), (-0.1, 0.48, 0.4), (0.1, 0.48, 0.4), (0.1, 0.43, 0.4)], 0.012, seg=5)

if (m := P.piece('rpent', density=0.35)):  # louvered penthouse for the roofs beyond
    m.box(conc, 6.2, 0.3, 4.2, b=0.02, seg=1); m.box(body3, 6, 3.2, 4, 0, 0.3, 0, b=0.03, seg=1)
    m.box(galv, 6.3, 0.15, 4.3, 0, 3.5, 0, b=0.02, seg=1)
    for ry, w, off in ((0, 6, 2), (PI, 6, 2), (PI / 2, 4, 3), (-PI / 2, 4, 3)):
        m.push(ry=ry)
        n = int(w / 2)
        for i in range(n): louvers(m, mat('bronze', '#7a6448', 0.5, 0.5, grime=0.5, mottle=0.1), w / n - 0.5, 1.8, -w / 2 + (i + 0.5) * w / n, 1.0, off + 0.04, 0.12)
        m.pop()

if (m := P.piece('rmast', density=0.4)):  # lattice mast, 8 m
    m.box(conc, 1.6, 0.4, 1.6, b=0.03, seg=1)
    H = 8; leg = lambda i, t: (math.sin(i * TAU / 3) * (0.6 - 0.4 * t), 0.4 + H * t, math.cos(i * TAU / 3) * (0.6 - 0.4 * t))
    for i in range(3):
        m.tube(galv, [leg(i, 0), leg(i, 1)], 0.035, seg=6)
        for j in range(10):
            a, b = j / 10, (j + 1) / 10
            m.tube(galv, [leg(i, a), leg((i + 1) % 3, b)], 0.015, seg=4); m.tube(galv, [leg(i, b), leg((i + 1) % 3, b)], 0.015, seg=4)
    for i in range(3):
        m.push(ry=i * TAU / 3 + 1); m.box(mat('radome', '#c8c8c4', 0.5, grime=0.4), 0.3, 1.3, 0.12, 0, 6.6, 0.5, b=0.03, seg=2); m.box(steel, 0.05, 0.05, 0.3, 0, 7.2, 0.35, b=0); m.pop()
    m.cyl(galv, 0.03, 1.0, 0, 8.3, 0, seg=6)

if (m := P.piece('rdish', density=0.6)):
    for s in (-1, 1): m.box(steel, 1.4, 0.06, 0.06, 0, 0.05, s * 0.5, b=0); m.box(steel, 0.06, 0.06, 1.4, s * 0.5, 0.05, 0, b=0)
    for sx in (-1, 1):
        for sz in (-1, 1): m.box(conc, 0.4, 0.2, 0.2, sx * 0.5, 0.11, sz * 0.5, b=0.01, seg=1)
    m.cyl(galv, 0.04, 1.2, 0, 0.05, 0, seg=8)
    m.push(0, 1.3, 0.1, rx=1.0)
    m.lathe(mat('radome', '#c8c8c4'), [(0, 0), (0.2, 0.02), (0.4, 0.08), (0.6, 0.18), (0.6, 0.19), (0.4, 0.095), (0.2, 0.035), (0, 0.015)], seg=24)
    m.tube(steel, [(0, 0.15, 0.55), (0, 0.5, 0.1)], 0.012, seg=4); m.box(body2, 0.06, 0.1, 0.06, 0, 0.48, 0.08, b=0.01, seg=1)
    m.pop()

if (m := P.piece('rladder', density=0.5)):  # fixed ladder, 3.2 m, against a wall at z 0
    for s in (-1, 1):
        pipe(m, yellow, [(s * 0.22, 0, 0.18), (s * 0.22, 4.1, 0.18), (s * 0.22, 4.1, -0.3), (s * 0.22, 3.2, -0.3)], 0.02, 0.15, 6)
        for yy in (0.5, 2.5): m.box(yellow, 0.03, 0.05, 0.18, s * 0.22, yy, 0.09, b=0)
    for i in range(10): m.tube(steel, [(-0.22, 0.3 + i * 0.3, 0.18), (0.22, 0.3 + i * 0.3, 0.18)], 0.013, seg=5)

if (m := P.piece('rwallpack', ground=False, density=1.5)):  # wall light, back at z 0
    m.box(steel, 0.3, 0.26, 0.04, 0, -0.13, 0.02, b=0.01, seg=1)
    m.ext(steel, [(0, -0.1), (0.16, -0.1), (0.2, 0.0), (0.14, 0.12), (0, 0.13)], 0.28, 0, 0, 0.03, b=0.01, ry=-PI / 2)
    m.box(slot('lamp', '#ffc880'), 0.22, 0.03, 0.13, 0, -0.125, 0.12, b=0.005, seg=1)

if (m := P.piece('rconduit', density=0.5)):  # conduit bundle climbing a wall
    for i in range(3):
        x = i * 0.09; pipe(m, galv, [(x, 0, 0.05), (x, 2.6 - i * 0.09, 0.05), (x + 2.2, 2.6 - i * 0.09, 0.05)], 0.018, 0.1, 6)
    for yy in (0.6, 1.8): m.box(steel, 0.36, 0.04, 0.03, 0.09, yy, 0.02, b=0)
    m.box(body2, 0.4, 0.5, 0.16, 0.09, 1.0, 0.1, b=0.01, seg=1); m.card(label('danger'), 0.16, 0.1, 0.09, 1.3, 0.183)

if (m := P.piece('rchiller', density=0.4)):  # big air-cooled chiller for the far roof
    for s in (-1, 1): m.box(steel, 6, 0.25, 0.2, 0, 0, s * 1.0, b=0.01, seg=1)
    m.box(body, 5.8, 0.9, 2.1, 0, 0.25, 0, b=0.02, seg=1)
    for s in (-1, 1): m.box(coil, 5.6, 1.3, 0.08, 0, 1.75, s * 0.75, b=0, c=True, rx=s * 0.45)
    m.box(body, 5.8, 0.15, 2.2, 0, 2.3, 0, b=0.02, seg=1)
    for i in range(5):
        for s in (-1, 1): m.box(body, 0.08, 1.2, 0.08, -2.8 + i * 1.4, 1.12, s * 1.02, b=0)
    for s in (-1, 1): m.box(body, 0.06, 1.2, 2.1, s * 2.87, 1.12, 0, b=0)
    for i in range(4):
        for s in (-1, 1):
            x = -2.1 + i * 1.4; m.lathe(galv, [(0.5, 0), (0.48, 0.15), (0.46, 0.15), (0.46, 0)], x, 2.45, s * 0.53, seg=16); m.cyl(darkm, 0.47, 0.02, x, 2.45, s * 0.53, seg=16)

for name, src, kw in [('rutil', 'utility_box_01', dict(tris=1200, scale=1.6)),
                      ('rutil2', 'utility_box_02', dict(tris=1500, scale=1.2)), ('rtool', 'metal_toolbox', dict(tris=800)), ('rbarrel', 'barrel_03', dict(tris=700))]:
    if P.want(name): P.add(Scan(name, src, density=1.2, **kw))

P.bake('friday/roof', nsize=1024, msize=1024, quality=80)
