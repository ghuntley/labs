"""Adams Street bridge, the looping night avenue, the crew's car and the extractor."""
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
import props as pr
import city
import clutter as cl
from vehicles import wheel, section, skin_line

LY = layout('bridge')['default']['layout']
b = B(99, micro=0.01, least=0.2, most=6, near=[(-11, -1, -20, 11, 4, 60)]); b.minbev = 0.06; P = pr.pal(); C = city.cm()
AR = LY['arch']; R, SP, RISE, Z0, Z1 = AR['w'] / 2, AR['spring'], AR['h'] - AR['spring'], AR['z0'], AR['z1']
road = L('asphalt_wet', wet=1); walk = L('pavement', 'wet', wet=0.8)
stone = L('concrete_rough', 'bridgestone', tint='#55524a', wet=0.6, grime=0.7); dstone = L('concrete_dark', 'bridge2', wet=0.6)
brick = L('brick_dark', 'wetbrick', wet=0.7); iron = L('metal_dark')
paintw = M('roadpaint', '#8a8878', 0.5)


def street(x, z0, z1, half=6, wk=4):
    b.quad(road, (x - half, 0, z1), (x + half, 0, z1), (x + half, 0, z0), (x - half, 0, z0))
    for s in (-1, 1):
        a, c = sorted((x + s * half, x + s * (half + wk)))
        b.bx(walk, a, -0.1, z0, c, 0.04, z1, skip='y')
        a, c = sorted((x + s * half, x + s * (half + 0.2))); b.bx(C['kerb'], a, -0.1, z0, c, 0.05, z1, skip='y')
    z = z0 + 3
    while z < z1: b.flat(paintw, x, 0.008, z, 0.14, 3, None); z += 6


def arch_pt(u, k=0.0):
    a = PI * u; return ((R + k) * math.cos(a), SP + (RISE + k) * math.sin(a))


# ---------------------------------------------------------------- underpass
street(0, -260, 130)
n = 24
for s in (-1, 1):
    a, c = sorted((s * R, s * 30)); b.bx(stone, a, 0, Z0, c, 11, Z1, skip='y')
    # rusticated courses on the inner wall
    for j in range(5):
        for i in range(20):
            z = Z0 + i * 1.6 + (0.8 if j % 2 else 0)
            if z + 1.6 > Z1 + 0.01: continue
            if s < 0 and -4 < z < 8 and j < 5: b.bx(stone, s * R, j * 0.5 + 0.02, z + 0.02, s * (R - 0.06), j * 0.5 + 0.48, z + 1.58, 0.025)
            else: b.bx(stone, s * R, j * 0.5 + 0.02, z + 0.02, s * (R - 0.06), j * 0.5 + 0.48, z + 1.58, skip='X' if s > 0 else 'x')
    b.bx(dstone, s * R, SP - 0.1, Z0, s * (R - 0.2), SP + 0.15, Z1)
for i in range(n):
    (xa, ya), (xb, yb) = arch_pt(i / n), arch_pt((i + 1) / n)
    b.slab(stone, [(xb, yb), (xa, ya), (xa, 11), (xb, 11)], Z0, Z1)
# ribs inside the vault and voussoirs on both faces
def ring(mat, z0, z1, k0, k1, gap=0.0, cnt=n):
    for i in range(cnt):
        u0, u1 = (i + gap) / cnt, (i + 1 - gap) / cnt
        b.slab(mat, [arch_pt(u0, k0), arch_pt(u1, k0), arch_pt(u1, k1), arch_pt(u0, k1)], z0, z1)
for z in (-10, -3.5, 3.5, 10):
    ring(dstone, z - 0.4, z + 0.4, -0.25, 0.05)
    for s in (-1, 1): b.bx(dstone, s * R, 0, z - 0.4, s * (R - 0.25), SP, z + 0.4)
for z, d in ((Z1, 1), (Z0, -1)):
    ring(dstone, min(z, z + d * 0.3), max(z, z + d * 0.3), 0, 1.1, 0.06, 19)
    b.bx(dstone, -0.6, AR['h'] - 0.2, min(z, z + d * 0.45), 0.6, AR['h'] + 1.5, max(z, z + d * 0.45), 0.05)
    b.bx(dstone, -30, 9.2, min(z, z + d * 0.5), 30, 9.8, max(z, z + d * 0.5))
    for i in range(-30, 31, 2): b.bx(stone, i - 0.3, 11, z - 0.4, i + 0.3, 12.4, z + 0.4)
    b.bx(dstone, -30, 12.4, z - 0.5, 30, 12.8, z + 0.5)
    for s in (-1, 1):
        for j in range(5): b.bx(dstone, s * R, j * 0.5 + 0.02, z, s * (R + (1.4 if j % 2 else 1.0)), j * 0.5 + 0.48, z + d * 0.3)
# caged lamps and pipes in the tunnel
for z in (-7, 7):
    for s in (-1, 1):
        b.box(iron, s * (R - 0.15), 2.2, z, 0.2, 0.4, 0.3); b.box(E('tunlamp', '#ffb070', 3), s * (R - 0.27), 2.2, z, 0.06, 0.28, 0.2)
b.rod(L('metal_rust'), (R - 0.4, 3.0, Z0), (R - 0.4, 3.0, Z1), 0.12, 8)
for i in range(8): stain(b, (R - 0.08) * (1 if i % 2 else -1), 1.4, -14 + i * 4, 3, 2.4, 1, -PI / 2 if i % 2 else PI / 2)
graffiti(b, -R + 0.08, 1.4, -6.5, 4, 2, yaw=PI / 2)
# wear, services and debris in the tunnel
Q = random.Random(99)
for i in range(16):
    s = 1 if i % 2 else -1; z = -13 + (i // 2) * 3.6 + Q.uniform(-0.8, 0.8)
    if any(abs(z - r) < 1.2 for r in (-10, -3.5, 3.5, 10)): z += 1.6
    k = ['rust', 'crack2', 'damp', 'poster', 'dirt', 'tag2', 'crack', 'soot'][i % 8]
    sz = {'poster': (0.7, 0.9), 'tag2': (2.2, 1.6)}.get(k, (1.8, 1.8))
    decal(b, k, s * (R - 0.07 - (i % 3) * 0.003), 1.3 if k != 'dirt' else 0.7, z, sz[0], sz[1] if k != 'dirt' else 1.1, -s * PI / 2)
for z in (-7, 7):
    for s in (-1, 1):
        decal(b, 'soot', s * (R - 0.075), 2.0, z, 1.0, 0.8, -s * PI / 2)
        for k in (-0.1, 0, 0.1): b.box(iron, s * (R - 0.31), 2.2 + k, z, 0.02, 0.015, 0.26)
        b.rod(iron, (s * (R - 0.1), 2.4, z), (s * (R - 0.1), 0.3, z), 0.02, 5)
for i in range(11):
    with b.at(R - 0.4, 3.0, Z0 + 1 + i * 3, rx=PI / 2): b.cyl(iron, 0, 0, 0, 0.16, 0.08, 8)
b.rod(iron, (-R + 0.45, 3.1, Z0), (-R + 0.45, 3.1, Z1), 0.04, 5); b.cable(P['rubber'], (-R + 0.6, 3.3, Z0), (-R + 0.6, 3.3, Z1), 0.25, 0.02, 16, 4)
for i in range(18):
    k = ['oil', 'crack', 'patch', 'crack2', 'dirt', 'skid'][i % 6]; x = Q.uniform(-4.8, 4.8); z = Q.uniform(-20, 60)
    floor_decal(b, k, x, 0.006 + (i % 4) * 0.001, z, 3 if k == 'skid' else Q.uniform(1.4, 2.6), 7 if k == 'skid' else None, 0 if k == 'skid' else Q.uniform(0, 6))
for i in range(12): floor_decal(b, ['gum', 'dirt', 'crack', 'damp'][i % 4], Q.choice((-1, 1)) * Q.uniform(7, 9), 0.045, Q.uniform(18, 58), 1.5, yaw=Q.uniform(0, 6))
for z in (-12, 12, 30, 50):
    for s in (-1, 1): b.box(iron, s * 5.8, 0.005, z, 0.35, 0.012, 0.9)
for s in (-1, 1):
    decal(b, 'drip', s * 9.5, 6.5, Z1 + 0.01, 3, 5); decal(b, 'crack2', s * 9.2, 3.5, Z1 + 0.012, 2.2); decal(b, 'poster', s * 9.0, 1.6, Z1 + 0.014, 0.8, 1.0)
    b.bx(dstone, s * 11 - 0.8, 0, Z1, s * 11 + 0.8, 9.2, Z1 + 0.6); b.on(dstone, s * 11, 12.8, Z1, 1.4, 1.6, 1.2); b.ball(dstone, s * 11, 14.8, Z1, 0.5, 8)
# drain spouts over the north mouth
for i in range(12): b.rod(iron, (-5.5 + i, 9.0, Z0), (-5.5 + i, 8.9, Z0 - 0.8), 0.08, 6)

# ---------------------------------------------------------------- approach from the south
with b.at(-10, 0, 80, PI / 2):
    x = 0
    for w, f, m in ((22, 5, brick), (18, 6, C['dbrick']), (24, 4, brick)):
        with b.at(x): city.facade(b, C, w, f, m, lit=0.12, detail=1, shops=x == 0, fire=x == 22, signs=0.3, dress=True)
        x += w
with b.at(10, 0, 16, -PI / 2):
    x = 0
    for w, f, m in ((20, 5, C['brick']), (24, 6, brick), (20, 5, C['dstone'])):
        with b.at(x): city.facade(b, C, w, f, m, lit=0.12, detail=1, shops=x != 20, fire=x == 0, signs=0.3, dress=True)
        x += w
# the watcher's doorway
with b.at(10, 0, 40, -PI / 2):
    b.bx(dstone, -1.6, 0, 0, -1.2, 3.2, 1.6); b.bx(dstone, 1.2, 0, 0, 1.6, 3.2, 1.6); b.bx(dstone, -1.7, 3.0, 0, 1.7, 3.4, 1.8)
    b.panel(M('void', '#030404', 1), 0, 1.5, 0.3, 2.4, 3, None)
for z in LY['lamps']:
    with b.at(-6.4, 0, z, PI / 2): pr.street_lamp(b, P)
with b.at(-9.2, 0, 34, PI / 2): pr.dumpster(b, L('metal_painted', 'dump', tint='#2c3a30'), P)
for i in range(5):
    with b.at(-9.4 + b.rnd(-0.2, 0.2), 0, 36 + i * 0.5): pr.trash_bag(b, P, b.rnd(0.25, 0.35))
with b.at(-6.6, 0, 38): pr.hydrant(b, M('hyd', '#7a2a20', 0.5))
with b.at(-6.3, 0, 19):
    b.cyl(iron, 0, 0, 0, 0.04, 3.2, 6); b.box(iron, 0, 3.1, 0, 1.2, 0.3, 0.02)
    for s in (0, 1): b.panel(SIGNS(), 0, 3.1, 0.012 if s else -0.012, 1.18, 0.29, sign_uv('adams'), 0 if s else PI)
# red signal beyond the tunnel
for s in (-1, 1):
    b.cyl(iron, s * 6.5, 0, -40, 0.08, 5, 6); b.box(iron, s * 6.5, 5, -40, 0.4, 1.1, 0.35); b.box(E('signal', '#ff2010', 5), s * 6.5, 5.3, -39.8, 0.22, 0.22, 0.05)
city.far_row(b, -10, -20, PI / 2, 240, (20, 50)); city.far_row(b, 10, -260, -PI / 2, 240, (20, 50))
city.far_row(b, -10, 130, PI / 2, 50); city.far_row(b, 10, 80, -PI / 2, 50)
b.bx(L('facade_old'), -40, 0, 130, 40, 40, 140); b.bx(L('facade_old'), -40, 0, -270, 40, 50, -260)
for i, z in enumerate((21, 27, 42, 50, 55)):
    decal(b, ['drip', 'crack2', 'tag', 'rust', 'damp'][i], -9.99, 2.2 if i != 2 else 1.5, z, 2.4, 2.6 if i != 2 else 1.8, PI / 2)
for k in range(3): decal(b, 'poster', -9.985, 1.6, 44.5 + k * 0.8, 0.7, 0.9, PI / 2, (k - 1) * 0.07)
S = cl.Scatter(b, 'bridge', 99, 1.3).path([(-7.2, 50), (-7, 20), (-6.3, 14), (-6.3, -2)], 0.5).keep(-7.2, 44, 1.5).block(-7, -3, -4, 7).block(-10, 32.5, -8.4, 39).block(8, 38, 10, 42)
with b.extra(2):
    litter = [('sheet', 4), ('newspaper', 2), ('leaves', 3), ('cup', 1.5), ('can', 1.5), ('bottle', 1.5)]
    S.fill(litter, 14, -6.75, -14, -6.2, 14, 0.04); S.fill(litter + [('box', 1), ('bag', 1)], 14, 6.2, -14, 6.75, 14, 0.04)
    S.fill(litter, 24, -9.8, 18, -6.3, 60, 0.04, cluster=6)
    S.fill('alley', 10, -9.9, 18, -9.2, 60, 0.04, cluster=4); S.fill('alley', 8, 9.2, 18, 9.9, 60, 0.04, cluster=3)

# ---------------------------------------------------------------- looping avenue (one 120 m tile around the origin)
LOOP = LY['loop']
with b.group('loop'), b.plain():
    street(0, -LOOP / 2, LOOP / 2, 7, 4)
    # Seen through wet glass, so a plainer palette keeps the draw count down.
    C2 = dict(C, brick=brick, dbrick=brick, brick2=C['stone2'], pbrick=C['stone2'], stone=C['stone2'], shop=M('scr_shops2', emit='tex', k=0.45, tex=tex('shops')), lit=M('scr_windows2', emit='tex', k=0.7, tex=tex('windows')))
    city.row(b, C2, -11, 0, LOOP / 2, PI / 2, LOOP, (3, 6), lit=0.12, detail=0, signs=0.06)
    city.row(b, C2, 11, 0, -LOOP / 2, -PI / 2, LOOP, (3, 6), lit=0.12, detail=0, signs=0.06)
    for i, z in enumerate(LY['loopLamps']):
        s = 1 if i % 2 else -1
        with b.at(s * 7.4, 0, z, -s * PI / 2): pr.street_lamp(b, P)
    for z in (-30, 30):
        for i in range(10): b.flat(paintw, -6 + i * 1.33, 0.008, z, 0.6, 3, None)
    for i in range(14): floor_decal(b, ['patch', 'crack', 'oil'][i % 3], Q.uniform(-6, 6), 0.006, Q.uniform(-56, 56), 2.2, yaw=Q.uniform(0, 6))
    with b.plain():
        for i in range(12):
            s = 1 if i % 2 else -1; z = -55 + i * 9.5
            b.cyl(iron, s * 7.5, 0, z, 0.03, 1.1, 5); b.box(iron, s * 7.5, 1.2, z, 0.14, 0.25, 0.18)
            if i % 3 == 0: b.cyl(iron, s * 7.8, 0, z + 3, 0.3, 0.9, 8)

# ---------------------------------------------------------------- the car
with b.group('car'):
    paint = M('paint_black', '#0b0d0f', 0.18, 0.6); chrome = L('chrome'); trim = M('cartrim', '#101112', 0.6)
    lea = L('leather_black', 'carlea', rough=0.55); lin = CLOTH('headliner', '#2a2a28', tile=0.5)
    gl = M('keep_carglass', '#1a2426', 0.05, 0.3, alpha=0.3, double=True)
    hl, tl = E('headlamp', '#fff2dc', 4), E('taillamp', '#ff1a10', 2.5)
    W, h, belt, top = 1.1, 3.15, 0.95, 1.64
    c0, c1, r0, r1 = -1.85, 1.25, -1.5, 0.8
    gw, rw = 1.02, 0.9
    D0, D1 = -1.6, -0.15   # rear door span
    b.loft(paint, [section(W * k, a, c, z, 0.04, 0.02) for z, k, a, c in ((-h, 0.95, 0.36, 0.9), (-h + 0.06, 1, 0.28, belt), (c0, 1, 0.26, belt))])
    b.loft(paint, [section(W * k, a, c, z, 0.04, 0.02) for z, k, a, c in ((c1, 1, 0.26, belt), (h - 0.06, 1, 0.28, belt - 0.03), (h, 0.96, 0.34, belt - 0.08))])
    b.bx(trim, -W + 0.05, 0.2, c0, W - 0.05, 0.3, c1)
    b.quad(L('carpet', 'carcarpet', tint='#202020'), (-1.0, 0.305, c1), (1.0, 0.305, c1), (1.0, 0.305, c0), (-1.0, 0.305, c0))

    def side(s, z0, z1, ox=0.0, oz=0.0):
        """Door skin and trim for one stretch of flank."""
        X = lambda v: s * v - ox
        b.bx(paint, X(W - 0.07), 0.26, z0 - oz, X(W), belt, z1 - oz, 0.02)
        b.bx(paint, X(gw - 0.02), belt - 0.03, z0 - oz, X(W - 0.02), belt + 0.01, z1 - oz)
        b.bx(chrome, X(W), belt - 0.06, z0 - oz, X(W + 0.012), belt - 0.035, z1 - oz)
        b.bx(lea, X(W - 0.1), 0.32, z0 - oz + 0.01, X(W - 0.07), belt - 0.02, z1 - oz - 0.01)
        m = (z0 + z1) / 2 - oz
        b.rbox(lea, X(W - 0.14), 0.72, m, 0.1, 0.07, (z1 - z0) * 0.6, 0.03, 1)
        b.box(chrome, X(W - 0.105), 0.86, m, 0.01, 0.015, z1 - z0 - 0.1)
        b.box(chrome, X(W - 0.12), 0.8, m + 0.25, 0.03, 0.02, 0.12)
        b.bx(chrome, X(W), 0.5, z0 - oz + 0.01, X(W + 0.01), 0.525, z1 - oz - 0.01)
        for e in (z0 + 0.004, z1 - 0.004): b.box(trim, X(W + 0.001), 0.6, e - oz, 0.004, 0.66, 0.01)
        if z1 - z0 > 0.6:
            b.box(trim, X(W - 0.102), 0.45, m, 0.006, 0.012, z1 - z0 - 0.2); b.box(lea, X(W - 0.115), 0.5, m, 0.03, 0.1, (z1 - z0) * 0.5, 0.01)
            for k in range(4): b.box(trim, X(W - 0.102), 0.62, z0 - oz + (k + 1) * (z1 - z0) / 5, 0.004, 0.14, 0.006)
            b.box(chrome, X(W - 0.14), 0.757, m + 0.1, 0.04, 0.006, 0.1)

    side(1, c0, D1); side(1, D1, c1); side(-1, D1, c1); side(-1, c0, D0)
    gx = lambda y: gw + (rw - gw) * (y - belt) / (top - belt)
    def pane(s, za, zb, zc, zd, ox=0, oz=0):
        q = [(s * gw - ox, belt, za - oz), (s * gw - ox, belt, zb - oz), (s * rw - ox, top - 0.03, zc - oz), (s * rw - ox, top - 0.03, zd - oz)]
        b.add(gl, q, [(0, 1, 2, 3)])
    pane(1, c0, D1, r0, D1); pane(1, D1, c1, r1, D1); pane(-1, D1, c1, r1, D1); pane(-1, c0, D0, r0, D0)
    b.add(gl, [(-gw, belt, c1), (gw, belt, c1), (rw, top - 0.03, r1), (-rw, top - 0.03, r1), (gw, belt, c0), (-gw, belt, c0), (-rw, top - 0.03, r0), (rw, top - 0.03, r0)], [(0, 1, 2, 3), (4, 5, 6, 7)])
    roof = lambda z, k=1.0: [(-rw - 0.02, top - 0.05, z), (rw + 0.02, top - 0.05, z), (rw + 0.02, top - 0.02, z), (rw - 0.02, top + 0.01 * k, z), (rw * 0.6, top + 0.04 * k, z), (0, top + 0.05 * k, z), (-rw * 0.6, top + 0.04 * k, z), (-rw + 0.02, top + 0.01 * k, z), (-rw - 0.02, top - 0.02, z)]
    b.loft(paint, [roof(r0 - 0.04, 0.3), roof(r0 + 0.15), roof(r1 - 0.15), roof(r1 + 0.04, 0.3)])
    for s in (-1, 1): b.box(lin, s * 0.45, top - 0.07, r1 - 0.12, 0.5, 0.025, 0.18)
    b.quad(lin, (-rw, top - 0.055, r0), (rw, top - 0.055, r0), (rw, top - 0.055, r1), (-rw, top - 0.055, r1))
    for s in (-1, 1):
        b.tube(paint, [(s * gw, belt, c1), (s * rw, top - 0.03, r1)], 0.035, 4, smooth=False)
        b.tube(paint, [(s * gw, belt, c0 + 0.06), (s * rw, top - 0.03, r0 + 0.02)], 0.09, 4, smooth=False)
        b.tube(lin, [(s * (gw - 0.05), belt, c0 + 0.1), (s * (rw - 0.04), top - 0.05, r0 + 0.05)], 0.06, 4, smooth=False)
        b.tube(chrome, [(s * gw, belt, D1), (s * rw, top - 0.03, D1)], 0.025, 4, smooth=False)
        b.rod(chrome, (s * (rw + 0.02), top - 0.04, r0), (s * (rw + 0.02), top - 0.04, r1), 0.012, 4)
        b.box(chrome, s * (W + 0.08), belt + 0.08, c1 - 0.2, 0.14, 0.1, 0.06, 0.02)
        b.box(chrome, s * (W + 0.01), belt - 0.14, D1 + 0.15, 0.02, 0.025, 0.14)
        for d in (0, 0.18):
            with b.at(s * (0.68 + d), 0.72, h, rx=PI / 2): b.cyl(chrome, 0, -0.02, 0, 0.09, 0.03, 12); b.cyl(hl, 0, 0, 0, 0.075, 0.03, 12)
        b.box(tl, s * 0.92, 0.72, -h + 0.01, 0.12, 0.32, 0.06)
        for z in (h - 1.05, -h + 1.0):
            wheel(b, s * (W - 0.1), 0.35, z, 0.35, 0.24, s)
            with b.at(s * (W + 0.004), 0.37, z, rz=-s * PI / 2): b.lathe(trim, [(0.42, 0), (0.001, 0.001)], n=14, a0=PI / 2 if s > 0 else -PI / 2, a1=1.5 * PI if s > 0 else PI / 2)
    b.box(chrome, 0, 0.42, h - 0.02, W * 1.95, 0.16, 0.16, 0.04); b.box(chrome, 0, 0.45, -h + 0.02, W * 1.95, 0.16, 0.16, 0.04)
    b.box(trim, 0, 0.72, h, 1.15, 0.2, 0.03)
    for i in range(14): b.box(chrome, -0.55 + i * 0.085, 0.72, h + 0.02, 0.015, 0.2, 0.02)
    b.box(M('plate', '#c8c8b8', 0.5), 0, 0.66, -h - 0.01, 0.32, 0.15, 0.02)
    # shut lines, arch lips, wipers and brightwork
    for s in (-1, 1):
        skin_line(b, trim, [(s * 0.8, belt + 0.004 - 0.03 * t, c1 + 0.15 + t * 1.6) for t in (0, 0.5, 1)], (0, 1, 0))
        skin_line(b, trim, [(s * 0.8, belt + 0.004, c0 - 0.12 - t) for t in (0, 0.5, 1.0)], (0, 1, 0))
        b.box(chrome, s * (W + 0.005), 0.512, (c1 + h) / 2 - 0.05, 0.012, 0.025, h - c1 - 0.2); b.box(chrome, s * (W + 0.005), 0.512, (c0 - h) / 2 + 0.05, 0.012, 0.025, h + c0 - 0.2)
        for z in (h - 1.05, -h + 1.0): b.tube(chrome, [(s * W, 0.37 + 0.43 * math.sin(a / 12 * PI), z + 0.43 * math.cos(a / 12 * PI)) for a in range(13)], 0.015, 4)
        b.rod(trim, (s * 0.1 - 0.2, belt + 0.04, c1 - 0.01), (s * 0.1 + 0.35, belt + 0.12, c1 - 0.06), 0.01, 4)
        b.box(trim, s * (W - 0.02), belt + 0.04, c1 - 0.2, 0.12, 0.04, 0.05)
        b.rod(chrome, (s * 0.6, 0.27, -h + 0.3), (s * 0.6, 0.27, -h - 0.05), 0.04, 8, True)
        b.box(chrome, s * 0.92, 0.72, -h - 0.005, 0.15, 0.36, 0.02)
    skin_line(b, trim, [(x, belt + 0.02 - abs(x) * 0.02, c1 + 0.15) for x in (-0.8, -0.4, 0, 0.4, 0.8)], (0, 1, 0))
    skin_line(b, trim, [(x, belt + 0.02 - abs(x) * 0.02, c0 - 0.12) for x in (-0.8, -0.4, 0, 0.4, 0.8)], (0, 1, 0))
    for i in range(1, 4): b.box(chrome, 0, 0.62 + i * 0.05, h + 0.025, 1.15, 0.012, 0.015)
    b.box(chrome, 0, belt - 0.03, h - 0.12, 0.02, 0.07, 0.06); b.box(M('plate', '#c8c8b8', 0.5), 0, 0.42, h + 0.065, 0.32, 0.12, 0.01)
    for z in (-1.1, -0.2, 0.4): b.box(trim, 0, top - 0.057, z, rw * 1.9, 0.004, 0.012)
    b.box(trim, -0.5, 0.8, 0.928, 0.5, 0.008, 0.006); b.box(trim, -0.5, 0.92, 0.928, 0.5, 0.008, 0.006); b.box(chrome, -0.5, 0.89, 0.922, 0.08, 0.015, 0.01)
    b.box(trim, -0.05, 0.9, 0.928, 0.3, 0.08, 0.008)
    for i in range(5): b.box(chrome, -0.05, 0.87 + i * 0.015, 0.922, 0.28, 0.005, 0.005)
    # benches
    for z, bh in ((0.4, 0.58), (-1.0, 0.62)):
        b.rbox(lea, 0, 0.43, z + 0.05, 1.95, 0.18, 0.58, 0.07, 2, 0.01)
        b.bx(trim, -0.95, 0.3, z - 0.2, 0.95, 0.36, z + 0.3)
        with b.at(0, 0.48, z - 0.3, rx=-0.18):
            b.rbox(lea, 0, bh / 2, 0, 1.95, bh, 0.16, 0.07, 2)
            for i in range(10): b.rbox(lea, -0.81 + i * 0.18, bh / 2, 0.08, 0.16, bh - 0.12, 0.04, 0.02, 1)
        for i in range(10): b.box(trim, -0.9 + i * 0.2, 0.525, z + 0.05, 0.008, 0.004, 0.45)
    b.bx(lea, -1.0, 0.3, c0, 1.0, belt, -1.45)
    b.rbox(lea, 0, 0.86, 1.1, 2.0, 0.26, 0.34, 0.05, 2); b.bx(trim, -1.0, 0.3, 1.1, 1.0, 0.8, 1.25)
    b.box(chrome, 0, 0.84, 0.925, 1.9, 0.02, 0.01)
    for i in range(4):
        with b.at(0.3 + i * 0.13, 0.9, 0.928, rx=-PI / 2): b.cyl(E('dash', '#60ffb0', 1.2), 0, 0, 0, 0.04, 0.005, 10)
    with b.at(0.5, 0.93, 0.86, rx=-1.2):
        b.tube(P['black'], [(math.cos(a / 10 * PI) * 0.19, 0, math.sin(a / 10 * PI) * 0.19) for a in range(21)], 0.016, 6); b.rod(chrome, (-0.19, 0, 0), (0.19, 0, 0), 0.012); b.rod(P['black'], (0, 0, 0), (0, -0.3, 0), 0.03)
    b.box(chrome, 0, top - 0.058, -0.5, 0.2, 0.01, 0.13); b.box(M('glow_dome', '#222222', emit='#ffd9a0', k=3), 0, top - 0.066, -0.5, 0.16, 0.012, 0.1)
    b.box(P['black'], 0, top - 0.14, r1 - 0.05, 0.24, 0.06, 0.02)
    # rear-hinged door on the kerb side
    with b.group('car_door', (-W + 0.04, 0, D0), parent='car'):
        ox = -W + 0.04
        side(-1, D0, D1, ox, D0); pane(-1, D0, D1, D1, D0 + 0.08, ox, D0)
        b.box(chrome, -W - ox - 0.01, belt - 0.14, D1 - D0 - 0.15, 0.02, 0.025, 0.14)
        b.tube(chrome, [(-gw - ox, belt, 0), (-rw - ox, top - 0.03, 0.08), (-rw - ox, top - 0.03, D1 - D0), (-gw - ox, belt, D1 - D0)], 0.012, 4)

# ---------------------------------------------------------------- extractor. The bell's rim sits on the origin facing +Z; about 30 cm long.
with b.group('extractor'):
    ch, br, dk = L('chrome'), L('brass'), M('exdark', '#1a1c1e', 0.4, 0.6)
    tube = M('keep_extube', '#b8d0d0', 0.05, 0.2, alpha=0.2, double=True)
    with b.at(0, 0, 0, rx=-PI / 2):   # local +Y runs back along -Z
        b.lathe(P['rubber'], [(0.07, 0.0), (0.078, 0.004), (0.076, 0.014), (0.068, 0.016)], n=28)
        b.lathe(ch, [(0.066, 0.012), (0.074, 0.016), (0.072, 0.03), (0.064, 0.034)], n=28)
        # glass bell
        b.lathe(tube, [(0.064, 0.03), (0.066, 0.06), (0.062, 0.1), (0.05, 0.135), (0.034, 0.155)], n=28)
        for i in range(3):
            a = i * 2 * PI / 3 + 0.5; c, s_ = math.cos(a), math.sin(a)
            b.tube(ch, [(c * r, y, s_ * r) for r, y in ((0.072, 0.03), (0.072, 0.06), (0.068, 0.1), (0.056, 0.137), (0.04, 0.158))], 0.004, 6)
        b.lathe(ch, [(0.03, 0.15), (0.042, 0.155), (0.042, 0.175), (0.036, 0.18)], n=20)
        b.lathe(br, [(0.036, 0.18), (0.04, 0.185), (0.04, 0.2), (0.036, 0.205)], n=20)
        b.lathe(dk, [(0.036, 0.205), (0.046, 0.215), (0.046, 0.29), (0.03, 0.31), (0.001, 0.312)], n=20)
        for i in range(4): b.cyl(ch, 0, 0.225 + i * 0.016, 0, 0.049, 0.005, 20)
        b.cyl(E('excore', '#40c8ff', 2.0), 0, 0.146, 0, 0.022, 0.006, 16)
    # pistol grip
    with b.at(0, -0.035, -0.26, rx=0.3): b.rbox(P['rubber'], 0, -0.06, 0, 0.034, 0.12, 0.046, 0.012, 2)
    b.tube(ch, [(0, -0.045, -0.215), (0, -0.09, -0.205), (0, -0.1, -0.25)], 0.004, 5)
    b.box(P['red'], 0, -0.065, -0.225, 0.01, 0.025, 0.012)
    # gauge on top, facing back toward the operator
    with b.at(0, 0.085, -0.25, rx=-0.5):
        with b.at(0, 0, 0, rx=-PI / 2): b.cyl(ch, 0, -0.02, 0, 0.04, 0.03, 20); b.cyl(M('dial', '#d8d4c0', 0.5), 0, 0.01, 0, 0.035, 0.002, 20)
        for i in range(9):
            a = -2.2 + i * 0.55; b.box(P['red'] if 3 <= i <= 5 else P['black'], -math.sin(a) * 0.028, math.cos(a) * 0.028, -0.013, 0.004, 0.006, 0.001)
        b.rod(ch, (0, -0.035, 0), (0, -0.06, 0.02), 0.008)
    with b.group('needle', (0, 0.085, -0.25), parent='extractor'):
        b.box(P['red'], 0, 0.012, 0, 0.003, 0.028, 0.002)
    # small monitor on the side
    with b.at(0.09, 0.03, -0.25, -0.5):
        b.rbox(dk, 0, 0, 0, 0.1, 0.08, 0.05, 0.01, 1); b.panel(E('exscreen', '#40c8e0', 0.5), 0, 0, -0.027, 0.078, 0.058, None, PI)
    b.rod(ch, (0.04, 0.02, -0.25), (0.06, 0.03, -0.25), 0.008)
    b.box(E('led_r', '#ff3020', 4), -0.03, 0.045, -0.28, 0.01, 0.01, 0.01)
    # carry handle on the other side
    b.tube(ch, [(-0.04, 0, -0.22), (-0.08, 0, -0.22), (-0.08, 0, -0.29), (-0.04, 0, -0.29)], 0.006, 6)
    with b.at(0, 0, -0.31, rx=-PI / 2): b.cyl(P['rubber'], 0, 0, 0, 0.014, 0.03, 10, 0.01)
b.export('bridge')
