"""Night rooftops for the chase, the fire escape and the stairwell."""
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
import props as pr
from city import *
import canyon
import clutter as cl

D = layout('roofs')['default']; LY = D['layout']; ROOFS, G, ST, ESC = LY['roofs'], LY['ground'], LY['stair'], LY['escape']
b = B(21); C = cm(); P = pr.pal()
tar, grav, conc = L('roof_tar'), L('roof_gravel'), L('concrete')
pale = L('concrete', 'pale', tint='#b0a898')
galv = L('metal_brushed', 'galv', rough=0.5)


def yat(x, z):
    for x0, z0, x1, z1, y in ROOFS:
        if x0 <= x <= x1 and z0 <= z <= z1: return y


def edges(x0, z0, x1, z1):
    """(start, yaw, length) for each outward face."""
    return [((x0, z1), 0, x1 - x0), ((x1, z1), PI / 2, z1 - z0), ((x1, z0), PI, x1 - x0), ((x0, z0), -PI / 2, z1 - z0)]


def block(i, x0, z0, x1, z1, y):
    hero = i in (4, 5)
    wall = pale if hero else [C['brick'], C['dbrick'], C['stone'], C['pbrick']][i % 4]
    b.bx(wall if hero else L(['facade_brick', 'facade_old'][i % 2], 'r%d' % (i % 2), lit=0.12, seed=i), x0, G, z0, x1, y - 0.3, z1, skip='yY')
    b.bx(conc, x0, y - 0.3, z0, x1, y - 0.01, z1, skip='Y')
    b.quad(grav if i % 3 == 1 else tar, (x0, y, z1), (x1, y, z1), (x1, y, z0), (x0, y, z0))
    for (sx, sz), yaw, w in edges(x0, z0, x1, z1):
        with b.at(sx, y, sz, yaw):
            cornice(b, pale if hero else C['stone'], w, -1.1, 1.0, hero)
            # low parapet, easy to clear
            b.bx(wall, 0, 0, -0.3, w, 0.35, 0, skip='y'); b.bx(C['stone'], -0.04, 0.35, -0.36, w + 0.04, 0.43, 0.06, skip='y')
            if hero and (i, yaw) in ((4, 0), (5, PI)):
                # canyon.py builds this front; spend the same random numbers so the rest stays put
                for _ in range(9 * int(w / 3)):
                    if b.rnd() < 0.12: b.r.randrange(8)
            elif hero:
                n = int(w / 3)
                for f in range(9):
                    for k in range(n):
                        x = (k + 0.5) * w / n; yy = -4.2 - f * 3.4
                        window(b, C, x, yy, 0.03, 1.5, 2.0, 0.12)
                        if f < 4: b.bx(C['stone'], x - 0.9, yy - 1.15, 0, x + 0.9, yy - 1.0, 0.15, skip='z')
                for k in range(n + 1): b.bx(wall, k * w / n - 0.2, G - y, 0, k * w / n + 0.2, -1.1, 0.2, skip='zyY')
    for _ in range(3): floor_stain(b, b.rnd(x0 + 2, x1 - 2), y + 0.01, b.rnd(z0 + 2, z1 - 2), b.rnd(3, 6), 3, b.rnd(0, 6))
    # small vents and pipes near the edges, off the racing line
    for _ in range(5):
        x = b.r.choice([x0 + b.rnd(0.8, 2), x1 - b.rnd(0.8, 2)]); z = b.rnd(z0 + 2, z1 - 2)
        if i >= 7 or i == 0: x, z = b.rnd(x0 + 2, x1 - 2), b.r.choice([z0 + 1.2, z1 - 1.2])
        h = b.rnd(0.5, 1.2); b.cyl(galv, x, y, z, 0.12, h, 8); b.cyl(galv, x, y + h, z, 0.22, 0.12, 8, 0.05)


def obstacle(x, z, sx, sy, sz, k):
    y = yat(x, z); along = sx >= sz; Ln, Wd = (sx, sz) if along else (sz, sx)
    with b.at(x, y, z, 0 if along else PI / 2):
        if k == 'duct':
            b.bx(galv, -Ln / 2, 0.25, -Wd / 2, Ln / 2, sy, Wd / 2, 0.02)
            for j in range(int(Ln / 1.2) + 1):
                xx = -Ln / 2 + 0.1 + j * (Ln - 0.2) / int(Ln / 1.2); b.bx(C['iron'], xx - 0.03, 0.23, -Wd / 2 - 0.02, xx + 0.03, sy + 0.02, Wd / 2 + 0.02)
                b.bx(C['iron'], xx - 0.04, 0, -Wd / 2, xx + 0.04, 0.25, Wd / 2)
        elif k == 'ac': pr.ac_unit(b, P, Ln, sy, Wd, galv)
        elif k == 'sky':
            b.bx(conc, -Ln / 2, 0, -Wd / 2, Ln / 2, 0.4, Wd / 2)
            g = E('skylit', '#ffc880', 0.12) if (int(x) + int(z)) % 2 else C['win']
            b.loft(g, [[(xx, 0.4, Wd / 2), (xx, 0.4, -Wd / 2), (xx, sy, 0)] for xx in (-Ln / 2, Ln / 2)], smooth=False)
            for j in range(7):
                xx = -Ln / 2 + j * Ln / 6
                for s in (-1, 1): b.rod(C['iron'], (xx, 0.4, s * Wd / 2), (xx, sy, 0), 0.03, 4)
            b.rod(C['iron'], (-Ln / 2, sy, 0), (Ln / 2, sy, 0), 0.04, 4)
        elif k == 'hut':
            b.bx(C['brick'], -Ln / 2, 0, -Wd / 2, Ln / 2, sy, Wd / 2, skip='y'); b.bx(conc, -Ln / 2 - 0.15, sy, -Wd / 2 - 0.15, Ln / 2 + 0.15, sy + 0.2, Wd / 2 + 0.15)
            with b.at(-0.5, 0, Wd / 2 + 0.03): pr.door_leaf(b, L('metal_painted', 'door', tint='#4a5a50'), P['steel'], 1.0, 2.1, panels=False)
            b.ball(E('hutlamp', '#ffd8a0', 6), 0, 2.4, Wd / 2 + 0.12, 0.08, 8); b.box(C['iron'], 0, 2.52, Wd / 2 + 0.1, 0.25, 0.05, 0.25)
        elif k == 'wall':
            # slotted brick screen
            b.bx(C['brick'], -Ln / 2, 0, -Wd / 2, Ln / 2, 1.0, Wd / 2); b.bx(C['brick'], -Ln / 2, 2.3, -Wd / 2, Ln / 2, sy, Wd / 2)
            n = max(2, int(Ln / 1.0))
            for j in range(n): xx = -Ln / 2 + j * Ln / n; b.bx(C['brick'], xx, 1.0, -Wd / 2, xx + Ln / n * (0.8 if j % 2 else 0.95), 2.3, Wd / 2)
            for j in range(5): b.bx(C['brick'], -Ln / 2, 1.0 + j * 0.26, -Wd / 2, Ln / 2, 1.12 + j * 0.26, Wd / 2)
            b.bx(conc, -Ln / 2 - 0.05, sy, -Wd / 2 - 0.05, Ln / 2 + 0.05, sy + 0.1, Wd / 2 + 0.05)


def tank(x, z):
    y = yat(x, z); wood = L('wood_worn')
    with b.at(x, y, z):
        for sx in (-1, 1):
            for sz in (-1, 1):
                b.bx(C['iron'], sx * 1.1 - 0.08, 0, sz * 1.1 - 0.08, sx * 1.1 + 0.08, 3, sz * 1.1 + 0.08)
                b.rod(C['iron'], (sx * 1.1, 0.3, sz * 1.1), (-sx * 1.1, 2.8, sz * 1.1), 0.03, 4); b.rod(C['iron'], (sx * 1.1, 0.3, sz * 1.1), (sx * 1.1, 2.8, -sz * 1.1), 0.03, 4)
        b.cyl(C['iron'], 0, 3, 0, 1.9, 0.15, 16); b.cyl(wood, 0, 3.15, 0, 1.75, 3.2, 20, 1.65)
        for j in range(5): b.lathe(C['iron'], [(1.77 - j * 0.02, 0), (1.77 - j * 0.02, 0.06)], 0, 3.4 + j * 0.65, 0, 20)
        b.cyl(tar, 0, 6.35, 0, 1.9, 1.1, 20, 0.05); b.ball(C['iron'], 0, 7.5, 0, 0.1, 6)
        for s in (-0.2, 0.2): b.rod(C['iron'], (s, 0, 1.95), (s, 6.4, 1.95), 0.02, 4)
        for j in range(20): b.rod(C['iron'], (-0.2, 0.3 + j * 0.3, 1.95), (0.2, 0.3 + j * 0.3, 1.95), 0.012, 3)


ROUTE = LY['route']
corr = L('corrugated'); rust = L('metal_rust'); neonm = M('scr_roofsigns', emit='tex', k=1.4, tex=tex('roofsigns'))
bulb = E('bulbrow', '#ffcf80', 5); red = E('aviation', '#ff2010', 8)


def toward(x, z):
    """Unit vector (in xz) from a point toward the nearest route point."""
    best, bd = (0, 1), 1e9
    for a, c in zip(ROUTE, ROUTE[1:]):
        dx, dz = c[0] - a[0], c[2] - a[2]; u = max(0, min(1, ((x - a[0]) * dx + (z - a[2]) * dz) / (dx * dx + dz * dz)))
        px, pz = a[0] + dx * u - x, a[2] + dz * u - z; d = math.hypot(px, pz)
        if d < bd: bd, best = d, (px / d, pz / d)
    return best


def clutter(i, x, z, sx, sy, sz, k):
    y = yat(x, z); along = sx >= sz; Ln, Wd = (sx, sz) if along else (sz, sx)
    tx, tz = toward(x, z)
    # local +Z faces the route
    yaw = (0 if tz > 0 else PI) if along else (PI / 2 if tx > 0 else -PI / 2)
    with b.at(x, y, z, yaw):
        if k == 'shed':
            # lean-to with a sloping corrugated face, as in the film's first roof
            prof = [(-Wd / 2, 0), (Wd / 2, 0), (Wd / 2 - 0.9, sy), (-Wd / 2, sy)]
            with b.at(0, 0, 0, -PI / 2): b.slab(corr, prof, -Ln / 2, Ln / 2)
            b.bx(tar, -Ln / 2 - 0.1, sy, -Wd / 2 - 0.1, Ln / 2 + 0.1, sy + 0.08, Wd / 2 - 0.8)
            for j in range(int(Ln / 1.0) + 1):
                xx = -Ln / 2 + j * Ln / int(Ln / 1.0); b.rod(C['iron'], (xx, 0, Wd / 2 + 0.02), (xx, sy, Wd / 2 - 0.88), 0.03, 4)
            b.rod(C['iron'], (-Ln / 2, sy * 0.5, Wd / 2 - 0.43), (Ln / 2, sy * 0.5, Wd / 2 - 0.43), 0.03, 4)
            if i % 3 == 0:
                for j in range(int(Ln / 0.4)): b.ball(bulb, -Ln / 2 + 0.2 + j * 0.4, sy + 0.14, Wd / 2 - 0.85, 0.06, 4)
            elif i % 3 == 1:
                b.panel(neonm, 0, sy + 0.6, Wd / 2 - 1.0, 2.6, 0.97, cell(i % 4, 2, 4)); b.box(C['iron'], 0, sy + 0.6, Wd / 2 - 1.05, 2.7, 1.05, 0.08)
            else:
                b.cyl(galv, Ln / 4, sy, -0.3, 0.3, 0.5, 10); b.cyl(galv, Ln / 4, sy + 0.5, -0.3, 0.45, 0.2, 10, 0.1)
        elif k == 'chim':
            b.on(C['brick'], 0, 0, 0, 1.0, sy, 1.0); b.on(conc, 0, sy, 0, 1.2, 0.15, 1.2); b.on(C['brick'], 0, sy - 0.4, 0, 1.1, 0.2, 1.1)
            for s in (-0.25, 0.25): b.cyl(M('clay', '#7a4a34', 0.9), s, sy + 0.15, 0, 0.16, 0.5, 8, 0.12)
        elif k == 'fan':
            if Ln > 1.8: pr.ac_unit(b, P, Ln, sy, Wd, galv)
            else:
                b.on(conc, 0, 0, 0, Ln, 0.3, Wd); b.cyl(galv, 0, 0.3, 0, 0.5, 0.6, 12); b.lathe(galv, [(0.45, 0), (0.68, 0.12), (0.6, 0.25), (0.05, 0.4)], 0, 0.85, 0, 12)
        elif k == 'crates':
            with b.at(-0.4, 0, 0, 0.1): pr.crate(b, P['worn'], 0.8)
            with b.at(0.45, 0, 0.1, -0.2): pr.crate(b, P['worn'], 0.6)
            with b.at(-0.35, 0.8, 0, 0.5): pr.crate(b, P['worn'], 0.3)
            b.cyl(rust, 0.5, 0, -0.45, 0.22, 0.7, 10)
        elif k == 'pipes':
            for j, (zz, yy, r) in enumerate(((-0.18, 0.45, 0.14), (0.15, 0.45, 0.1), (0, 0.72, 0.08))):
                b.tube(rust if j == 1 else galv, [(-Ln / 2, 0, zz), (-Ln / 2, yy, zz), (Ln / 2, yy, zz), (Ln / 2, 0, zz)], r, 8)
            for j in range(4): b.on(C['iron'], -Ln / 2 + 0.4 + j * (Ln - 0.8) / 3, 0, 0, 0.08, 0.32, Wd)
            with b.at(0.5, 0.6, -0.18): b.cyl(M('valve', '#7a1a14', 0.5), 0, 0.1, 0, 0.15, 0.03, 10); b.cyl(C['iron'], 0, -0.05, 0, 0.02, 0.15, 4)
        elif k == 'vents':
            for j, (xx, zz) in enumerate(((-0.3, -0.25), (0.3, -0.1), (0, 0.3))):
                h = 0.6 + 0.2 * j; b.cyl(galv, xx, 0, zz, 0.1, h, 8)
                if j == 1: b.tube(galv, [(xx, h, zz), (xx, h + 0.15, zz), (xx + 0.15, h + 0.2, zz), (xx + 0.25, h + 0.05, zz)], 0.1, 8)
                else: b.cyl(galv, xx, h, zz, 0.22, 0.15, 8, 0.03)
        elif k == 'bill':
            for j in range(4):
                xx = -Ln / 2 + 0.3 + j * (Ln - 0.6) / 3; b.on(C['iron'], xx, 0, 0, 0.12, sy, 0.12); b.rod(C['iron'], (xx, 0, -1.6), (xx, sy - 1, 0), 0.04, 4)
            b.bx(C['iron'], -Ln / 2, sy - 2.4, 0.06, Ln / 2, sy, 0.16)
            b.panel(neonm, 0, sy - 1.2, 0.17, Ln - 0.2, 2.2, cell((i // 2) % 4 + (4 if i % 4 == 2 else 0), 2, 4))
            b.bx(C['iron'], -Ln / 2, sy - 2.6, 0, Ln / 2, sy - 2.55, 0.9)
            for j in range(3):
                xx = -2 + j * 2; b.rod(C['iron'], (xx, sy - 2.55, 0.8), (xx, sy - 2.2, 1.3), 0.02, 4); b.box(bulb, xx, sy - 2.2, 1.3, 0.3, 0.08, 0.15)
        elif k == 'mast':
            for a in range(3):
                an = a * 2.094; b.rod(C['iron'], (math.cos(an) * 0.45, 0, math.sin(an) * 0.45), (0, sy, 0), 0.03, 4)
                b.rod(C['iron'], (0, sy * 0.7, 0), (math.cos(an + 1) * 1.6, 0, math.sin(an + 1) * 1.6), 0.008, 3)
            for j in range(1, 6):
                r = 0.45 * (1 - j / 6); b.lathe(C['iron'], [(r, 0), (r, 0.04)], 0, j, 0, 6)
            b.ball(red, 0, sy + 0.1, 0, 0.12, 6)
            with b.at(0, sy * 0.6, 0.3, rx=1.3): b.lathe(M('dish', '#9a9c98', 0.5, double=True), [(0.01, 0), (0.3, 0.05), (0.5, 0.18)], n=12)


def dress(i, x0, z0, x1, z1, y):
    """Flat detail that breaks up the slab without blocking anyone."""
    alongX = i >= 7
    # tar seams and repair patches
    patch = L('roof_tar', 'patch', tint='#2a2a2a', rough=0.5)
    for _ in range(7):
        w, d = b.rnd(1.5, 5), b.rnd(1, 4); b.flat(patch, b.rnd(x0 + 3, x1 - 3), y + 0.006, b.rnd(z0 + 3, z1 - 3), w, d, None)
    span = (x1 - x0) if alongX else (z1 - z0)
    for j in range(1, int(span / 4)):
        if alongX: b.box(tar, x0 + j * 4, y + 0.01, (z0 + z1) / 2, 0.12, 0.02, z1 - z0 - 0.6, skip='y')
        else: b.box(tar, (x0 + x1) / 2, y + 0.01, z0 + j * 4, x1 - x0 - 0.6, 0.02, 0.12, skip='y')
    # puddles
    pud = M('puddle', '#0a0e10', 0.05, 0.0)
    for _ in range(5):
        cx, cz, r = b.rnd(x0 + 3, x1 - 3), b.rnd(z0 + 3, z1 - 3), b.rnd(0.6, 1.8)
        pts = [(cx + math.cos(a * 0.628) * r * b.rnd(0.7, 1.3) * 1.4, y + 0.012, cz + math.sin(a * 0.628) * r * b.rnd(0.7, 1.2)) for a in range(10)]
        b.add(pud, pts, [tuple(reversed(range(10)))])
    # conduit and a low pipe run hugging the side parapets, railings on some roofs
    for s in (0, 1):
        if alongX: a, c, n = (x0 + 1, z0 + 0.5 if not s else z1 - 0.5), (x1 - 1, z0 + 0.5 if not s else z1 - 0.5), (0, 1 if not s else -1)
        else: a, c, n = (x0 + 0.5 if not s else x1 - 0.5, z0 + 1), (x0 + 0.5 if not s else x1 - 0.5, z1 - 1), (1 if not s else -1, 0)
        if i == 0 and not s: continue
        b.rod(galv, (a[0], y + 0.2, a[1]), (c[0], y + 0.2, c[1]), 0.07, 6); b.rod(C['iron'], (a[0] + n[0] * 0.2, y + 0.08, a[1] + n[1] * 0.2), (c[0] + n[0] * 0.2, y + 0.08, c[1] + n[1] * 0.2), 0.04, 5)
        Ln = math.hypot(c[0] - a[0], c[1] - a[1])
        if (i + s) % 2 == 0:
            ox, oz = -n[0] * 0.35, -n[1] * 0.35
            for j in range(int(Ln / 2.5) + 1):
                u = j / int(Ln / 2.5); px, pz = a[0] + (c[0] - a[0]) * u + ox, a[1] + (c[1] - a[1]) * u + oz; b.rod(C['iron'], (px, y + 0.4, pz), (px, y + 1.3, pz), 0.025, 4)
            for hh in (0.85, 1.3): b.rod(C['iron'], (a[0] + ox, y + hh, a[1] + oz), (c[0] + ox, y + hh, c[1] + oz), 0.025, 4)
        else:
            # taller parapet on the closed sides
            px0, pz0, px1, pz1 = a[0] - n[0] * 0.35, a[1] - n[1] * 0.35, c[0] - n[0] * 0.35, c[1] - n[1] * 0.35
            b.bx(C['dbrick'] if i % 2 else C['brick'], min(px0, px1) - 0.15 * abs(n[0]), y + 0.4, min(pz0, pz1) - 0.15 * abs(n[1]), max(px0, px1) + 0.15 * abs(n[0]), y + 1.0, max(pz0, pz1) + 0.15 * abs(n[1]), skip='y')
            b.bx(conc, min(px0, px1) - 0.2 * abs(n[0]), y + 1.0, min(pz0, pz1) - 0.2 * abs(n[1]), max(px0, px1) + 0.2 * abs(n[0]), y + 1.08, max(pz0, pz1) + 0.2 * abs(n[1]))
    # litter
    for _ in range(6):
        with b.at(b.rnd(x0 + 1, x1 - 1), y, b.rnd(z0 + 1, z1 - 1)): pr.rubble(b, conc, 2, 0.4, 0.08)


for i, r in enumerate(ROOFS):
    if i != 6: block(i, *r); dress(i, *r)
b.least, b.most = 0.25, 7
with b.plain(0.02):
    for o in LY['obst']: obstacle(*o)
for i, o in enumerate(LY['clutter']): clutter(i, *o)
for t in LY['tanks']: tank(*t)
# overhead cables strung between tall pieces on the same roof
tall = [(o[0], o[1], o[3]) for o in LY['clutter'] if o[5] in ('mast', 'chim', 'shed')] + [(t[0], t[1], 3.0) for t in LY['tanks']]
for j, (x, z, h) in enumerate(tall):
    for (x2, z2, h2) in tall[j + 1:]:
        d = math.hypot(x2 - x, z2 - z)
        if 6 < d < 22 and yat(x, z) == yat(x2, z2) and b.rnd() < 0.5:
            b.cable(C['iron'], (x, yat(x, z) + min(h, 5), z), (x2, yat(x2, z2) + min(h2, 5), z2), 0.6, 0.015, 8, 3); break

# ---- wear on the obstacles and loose debris off the racing line
Q = random.Random(21)
for n_, (x, z, sx, sy, sz, k) in enumerate(LY['obst']):
    y = yat(x, z); along = sx >= sz; Ln, Wd = (sx, sz) if along else (sz, sx)
    with b.at(x, y, z, 0 if along else PI / 2):
        floor_decal(b, 'oil' if k in ('ac', 'duct') else 'dirt', Q.uniform(-0.5, 0.5), 0.016, Wd / 2 + 0.7, 1.8, 1.4, Q.uniform(-0.3, 0.3))
        for s in (-1, 1):
            with b.at(0, 0, s * (Wd / 2 + 0.008), 0 if s > 0 else PI):
                if k == 'duct': decal(b, 'rust', Q.uniform(-Ln / 3, Ln / 3), sy - 0.3, 0, 1.2, 0.6)
                elif k == 'ac':
                    if s < 0: decal(b, 'rust', 0, 0.65, 0, Ln * 0.8, 0.8); cl.seams(b, C['iron'], -Ln / 2, Ln / 2, 0.15, sy - 0.03, Ln / 2)
                elif k == 'sky': decal(b, 'drip', 0, 0.2, 0, Ln * 0.8, 0.38)
                elif k == 'hut':
                    if s > 0: decal(b, 'soot', 0, 2.45, 0, 0.9, 0.55); decal(b, 'notice', 1.0, 1.5, 0, 0.35, 0.42); b.frame(conc, 1.0, 2.1, 0.1, 0.06, bottom=False, bev=0)
                    else: decal(b, 'tag' if n_ % 2 else 'tag2', 0, 1.4, 0, 2.4, 1.8)
                    decal(b, 'drip', -1.15 if s > 0 else 0.8, 2.2, 0.003, 1.0, 1.1)
                elif k == 'wall': decal(b, 'drip', 0, sy - 0.45, 0, Ln * 0.7, 0.85); decal(b, 'crack2', Ln * 0.2, 0.5, 0, 1.2, 0.9)
        if k == 'hut':
            with b.at(Ln / 2 + 0.008, 0, 0, PI / 2): cl.junction(b, galv, 0.6, 1.4, 0.4, 0.5, 0.1); cl.conduit(b, C['iron'], [(0.6, 1.65, 0.05), (0.6, sy, 0.05)], 0.02); decal(b, 'crack', -0.5, 1.6, 0, 1.4)
            b.cyl(galv, 0.8, sy + 0.2, -0.5, 0.15, 0.8, 8); b.cyl(galv, 0.8, sy + 1.0, -0.5, 0.25, 0.15, 8, 0.05)
        elif k == 'ac':
            b.tube(C['iron'], [(Ln / 2, 0.5, 0), (Ln / 2 + 0.1, 0.5, 0), (Ln / 2 + 0.1, 0, 0)], 0.03, 4)
S = cl.Scatter(b, 'roofs', 21, 2.0)
for L_ in ([(p[0], p[2]) for p in ROUTE], [(2, 180), (-3, 182), (-3, 196)], [(-3, 186), (3, 186)]): S.path(L_, 2.6)
for x, z, r in ((-91, 15, 2.5), (6, 176, 3), (8, 149, 3), (4, 147, 5), (-80, 20, 3), (-78, 19, 3), (1.5, 186, 3), (4, 182, 3), (-2.5, 178, 3)): S.keep(x, z, r)
for i, (x0, z0, x1, z1, y) in enumerate(ROOFS):
    if i == 6: continue
    for j in range(8): floor_decal(b, ['crack', 'patch', 'damp', 'crack2', 'oil', 'rust', 'dirt', 'crack'][j], Q.uniform(x0 + 2, x1 - 2), y + 0.024 + j * 0.0005, Q.uniform(z0 + 2, z1 - 2), Q.uniform(1.5, 3), yaw=Q.uniform(0, 6))
    mx, mz = (3, 1) if i >= 7 else (3, 3) if i == 0 else (1, 3)
    with b.extra(2): S.fill('roof', 10, x0 + mx, z0 + mz, x1 - mx, z1 - mz, y, cluster=4)
for o in LY['clutter']:
    if o[5] in ('chim', 'fan', 'crates', 'vents'): floor_decal(b, 'soot' if o[5] == 'chim' else 'oil' if o[5] in ('fan', 'vents') else 'dirt', o[0], yat(o[0], o[1]) + 0.022, o[1], max(o[2], o[4]) + 1.4, yaw=Q.uniform(0, 6))
    if o[5] == 'chim':
        for a in range(4):
            with b.at(o[0], yat(o[0], o[1]), o[1], a * PI / 2): decal(b, 'soot' if a % 2 else 'drip', 0, o[3] - 0.9, 0.508, 0.9, 0.95)

# ---- fire escape on the west face of roof 7. The old front drew these random numbers; spend them to keep the rest.
for _ in range(32):
    if b.rnd() < 0.1: b.r.randrange(8)
with b.group('spent'):
    with b.at(30, G, 12, PI): facade(b, C, 60, 9, C['dbrick'], detail=1, shops=False, lit=0.08)
canyon.escape(b, C, P, G, ESC, neonm)

# ---- ground and surroundings
b.quad(L('asphalt_wet'), (-400, G, 500), (400, G, 500), (400, G, -300), (-400, G, -300))
# Neighbouring blocks at staggered heights give the chase depth. Lower ones show dressed roofs.
near = [(-85, -22, 26, 26, 26), (-55, -26, 26, 30, 30), (-22, -30, 30, 30, 22), (-85, 48, 24, 28, 30), (-58, 46, 24, 26, 20), (-32, 52, 20, 26, 36),
        (-30, 85, 24, 30, 28), (-30, 122, 24, 34, 30), (44, 8, 28, 30, 30), (42, 45, 26, 34, 22), (46, 85, 30, 36, 40), (44, 128, 28, 36, 26),
        (-38, 190, 28, 30, 30), (44, 192, 28, 34, 40), (0, 250, 50, 26, 24), (-150, 10, 30, 60, 45), (-40, -70, 40, 30, 36), (40, -60, 30, 30, 60), (-90, 100, 40, 40, 40)]
fm = [L('facade_brick', 'n1', lit=0.1, seed=3), L('facade_old', 'n2', lit=0.14, seed=5), L('facade_office', 'n3', lit=0.08, seed=7, tint='#5a5c58'), L('facade_brick', 'n4', lit=0.2, seed=9, tint='#6a5048')]
for j, (x, z, w, d, h) in enumerate(near):
    # Blocks that would stand in the canyon's frontage or the alley's give way to them.
    b.g = b._grp('spent', (0, 0, 0), {}) if z + d / 2 > 126 and z - d / 2 < 192 or j == 0 else b.groups['static']
    tower(b, fm[j % 4], x, z, w, d, h, G); t = G + h
    b.bx(tar, x - w / 2, t, z - d / 2, x + w / 2, t + 0.1, z + d / 2, skip='y')
    for (sx, sz), yaw, ww in edges(x - w / 2, z - d / 2, x + w / 2, z + d / 2):
        with b.at(sx, t, sz, yaw): b.bx(conc, 0, -0.6, -0.4, ww, 0.9, 0.2, skip='y')
    b.on(C['dbrick'], x - w / 4, t, z, 5, 3.5, 4); b.on(galv, x + w / 5, t, z - d / 4, 3, 1.6, 2); b.on(galv, x + w / 5 + 4, t, z - d / 4, 2, 1.2, 2)
    if j % 3 == 0:
        for s in (-1, 1): b.on(C['iron'], x + 4 + s, t, z + d / 4, 0.2, 3, 0.2)
        b.cyl(L('wood_worn'), x + 4, t + 3, z + d / 4, 2, 3.5, 10); b.cyl(tar, x + 4, t + 6.5, z + d / 4, 2.1, 1.2, 10, 0.05)
    if j % 4 == 1:
        tx, tz = toward(x, z)
        with b.at(x, t, z, math.atan2(tx, tz)):
            for s in (-4, 0, 4): b.on(C['iron'], s, 0, 0, 0.3, 4, 0.3)
            b.box(C['iron'], 0, 6, 0, 12, 4.6, 0.3); b.panel(neonm, 0, 6, 0.2, 11.6, 4.3, cell(j % 4, 2, 4))
    if h > 42: b.rod(C['iron'], (x, t, z), (x, t + 14, z), 0.2, 4); b.ball(red, x, t + 14, z, 0.4, 6)
    b.ball(E('hutlamp', '#ffd8a0', 6), x - w / 4, t + 2.6, z + 2.1, 0.15, 4)
b.g = b.groups['static']; del b.groups['spent']
canyon.canyon(b, C, G, LY['canyon'], ROOFS, pale, fm, neonm)
# street lamps far below
for j in range(40): b.box(E('sodium', '#ffcf90', 8), 24 + (3 if j % 2 else -3), G + 7, -60 + j * 8, 0.6, 0.2, 0.6)
for j in range(24): b.rnd(-100, 120)  # spent, as above

# ---- stairwell building
x0, z0, x1, z1, top = ROOFS[6]; F = ST['floor']; wx, wy, wz = ST['win']
sill, head = F + 5.6, F + 7.6
b.bx(C['dbrick'], x0, G, z0, x1, F - 0.01, z1, skip='y')
b.bx(C['dbrick'], x0, F, z0, ST['x0'] - 0.2, top, z1, skip='y'); b.bx(C['dbrick'], ST['x1'] + 0.2, F, z0, x1, top, z1, skip='y'); b.bx(C['dbrick'], ST['x0'] - 0.2, F, ST['z1'] + 0.2, ST['x1'] + 0.2, top, z1, skip='y')
b.wall(C['dbrick'], ST['x1'] + 0.2, z0, ST['x0'] - 0.2, z0, top - F, [((ST['x1'] + 0.2) - wx, 2, 5.6, 7.6)], 0.2, F)
b.bx(conc, x0 - 0.2, top, z0 - 0.2, x1 + 0.2, top + 0.4, z1 + 0.2)
for f in range(10):
    for k in range(6):
        xx = x0 + 2 + k * 3.2; yy = 0.6 - f * 3.4
        if not (abs(xx - wx) < 2.5 and f < 3):
            with b.at(xx, yy, z0 - 0.03, PI): window(b, C, 0, 0, 0, 1.3, 1.8, 0.04)
with b.at(wx, sill, z0, PI): b.frame(C['stone'], 2, 2, 0.2, 0.15, bottom=True)
inner = L('wood_light', 'stairwood', tint='#b8b0a0')
b.room(L('plaster_dirty'), ST['x0'], ST['z0'], ST['x1'], ST['z1'], 10, {'n': [(wx, 2, 5.6, 7.6)]}, y=F, floor=L('wood_floor'), ceil=L('plaster_dirty'))
for (a, c) in (((ST['x0'], ST['z0']), (ST['x1'], ST['z0'])), ((ST['x1'], ST['z0']), (ST['x1'], ST['z1'])), ((ST['x1'], ST['z1']), (ST['x0'], ST['z1'])), ((ST['x0'], ST['z1']), (ST['x0'], ST['z0']))):
    Ln = math.hypot(c[0] - a[0], c[1] - a[1])
    with b.at(a[0], F, a[1], math.atan2(-(c[1] - a[1]), c[0] - a[0])):
        b.bx(inner, 0, 0, 0, Ln, 1.2, 0.03); b.bx(inner, 0, 1.2, 0, Ln, 1.28, 0.07)
        for j in range(int(Ln / 0.8)): b.frame(inner, 0.55, 0.7, 0.04, 0.05, 0.45 + j * 0.8, 0.3, 0.02)
with b.at(wx, sill, ST['z0']): b.frame(inner, 2, 2, 0.12, 0.06)
with b.at(2, F, ST['z1'] - 0.05, PI):
    b.frame(inner, 1.2, 2.3, 0.12, 0.08, bottom=False)
    with b.at(-0.6): pr.door_leaf(b, P['wood'], P['brass'], 1.2, 2.3)
    b.panel(SIGNS(1.2), 0, 2.65, 0.05, 0.8, 0.2, sign_uv('exit'))
# spiral stair from the window landing down to the floor, hugging the west side
cx, cz = 0.6, 211.0
b.bx(inner, ST['x0'], sill - 0.5, ST['z0'], 3.2, sill - 0.3, 209.2)
b.cyl(inner, cx, F, cz, 0.15, 7, 10)
N = 26; rail = []
for j in range(N):
    a = -PI / 2 - j * (1.75 * PI / N) ; yy = sill - 0.3 - (j + 1) * (sill - 0.3 - F) / N
    a2 = a - 1.75 * PI / N
    pts = [(cx + math.cos(a) * r, cz + math.sin(a) * r) for r in (0.15, 1.9)] + [(cx + math.cos(a2) * r, cz + math.sin(a2) * r) for r in (1.9, 0.15)]
    b.prism(inner, pts, yy - 0.08, yy)
    px, pz = cx + math.cos(a) * 1.85, cz + math.sin(a) * 1.85
    b.rod(P['wood'], (px, yy, pz), (px, yy + 0.95, pz), 0.02, 4); rail.append((px, yy + 0.95, pz))
b.tube(P['wood'], rail, 0.04, 6)
b.rod(C['iron'], (3, top, 213), (3, top - 3, 213), 0.01, 3); b.lathe(C['iron'], [(0.3, 0), (0.05, 0.25)], 3, top - 3.2, 213, 12); b.ball(E('hutlamp', '#ffd8a0', 6), 3, top - 3.2, 213, 0.09, 8)
# stairwell wear and leavings
for (a, c) in (((ST['x0'], ST['z0']), (ST['x1'], ST['z0'])), ((ST['x1'], ST['z0']), (ST['x1'], ST['z1'])), ((ST['x1'], ST['z1']), (ST['x0'], ST['z1'])), ((ST['x0'], ST['z1']), (ST['x0'], ST['z0']))):
    Ln = math.hypot(c[0] - a[0], c[1] - a[1])
    with b.at(a[0], F, a[1], math.atan2(-(c[1] - a[1]), c[0] - a[0])):
        b.bx(inner, 0, 0, 0, Ln, 0.18, 0.05, 0.01); b.bx(inner, 0, 9.7, 0, Ln, 10, 0.15, 0.02)
        for j, k in enumerate(('damp', 'crack', 'drip', 'crack2')):
            xx = Ln * (0.13 + j * 0.245); yy = 3.0 + (j % 2) * 3.6 + Q.uniform(-0.5, 0.5)
            if a[1] == c[1] == ST['z0'] and j % 2 and abs(xx - (wx - ST['x0'])) < 2.2: xx = Ln - 1.0
            if a[1] == c[1] == ST['z1'] and not j % 2 and abs(xx - (ST['x1'] - 2)) < 1.8: xx = 1.2
            decal(b, k, xx, yy, 0.006 + j * 0.001, 1.8, 2.4 if k == 'drip' else 1.8)
for j, (x, z) in enumerate(((4.6, 209.5), (4.8, 213), (0, 214.5), (3.8, 215.6), (1.2, 212.8))): floor_decal(b, ['dirt', 'damp', 'dirt', 'soot', 'dirt'][j], x, F + 0.006 + j * 0.0005, z, 1.8, yaw=j)
ceil_decal(b, 'damp', 4, top - 0.006, 210, 3); ceil_decal(b, 'crack2', 0.5, top - 0.006, 214.5, 3, yaw=1)
decal(b, 'notice', 3.2, F + 1.7, ST['z1'] - 0.008, 0.4, 0.5, PI)
S2 = cl.Scatter(b, None, 6).keep(2, 213.5, 1.8).keep(2.6, 214.3, 1.8).path([(2, 212), (2, 217)], 1.3).keep(cx, cz, 2.1)
with b.extra(2): S2.fill([('plaster', 4), ('sheet', 2), ('box', 1.5), ('paintcan', 1), ('plank', 1), ('bucket', 0.6)], 14, ST['x0'] + 0.1, ST['z0'] + 0.1, ST['x1'] - 0.1, ST['z1'] - 0.1, F, edge=0.8)
with b.group('glass'):
    gl = M('winglass', '#8aa0a0', 0.1, 0.3, alpha=0.35, double=True)
    b.panel(gl, 0, 1, 0, 2, 2, None)
    for k in (-0.33, 0.33): b.box(inner, k, 1, 0, 0.05, 2, 0.05)
    b.box(inner, 0, 1, 0, 2, 0.05, 0.05)
b.export('roofs')
