"""Night rooftops for the chase, the fire escape and the stairwell."""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
import props as pr
from city import *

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
    b.bx(wall if hero else L(['facade_brick', 'facade_old'][i % 2]), x0, G, z0, x1, y - 0.3, z1, skip='yY')
    b.bx(conc, x0, y - 0.3, z0, x1, y - 0.01, z1, skip='Y')
    b.quad(grav if i % 3 == 1 else tar, (x0, y, z1), (x1, y, z1), (x1, y, z0), (x0, y, z0))
    for (sx, sz), yaw, w in edges(x0, z0, x1, z1):
        with b.at(sx, y, sz, yaw):
            cornice(b, pale if hero else C['stone'], w, -1.1, 1.0, True)
            # low parapet, easy to clear
            b.bx(wall, 0, 0, -0.3, w, 0.35, 0, skip='y'); b.bx(C['stone'], -0.04, 0.35, -0.36, w + 0.04, 0.43, 0.06, skip='y')
            if hero:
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
            g = E('skylit', '#ffc880', 0.35) if (int(x) + int(z)) % 2 else C['win']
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


for i, r in enumerate(ROOFS):
    if i != 6: block(i, *r)
for o in LY['obst']: obstacle(*o)
for t in LY['tanks']: tank(*t)

# ---- fire escape on the west face of roof 7 (x = -96), facing -X
with b.at(-96, 0, 12, -PI / 2):
    ey = ESC['y']
    b.bx(L('metal_grate'), -2.5, ey - 0.08, 0, 2.5, ey, 2.4)
    for yy in (0.5, 1.05):
        b.bx(C['iron'], -2.5, ey + yy, 2.37, 2.5, ey + yy + 0.04, 2.41)
        for s in (-1, 1): b.bx(C['iron'], s * 2.5 - 0.02, ey + yy, 0, s * 2.5 + 0.02, ey + yy + 0.04, 2.4)
    for j in range(21): b.box(C['iron'], -2.5 + j * 0.25, ey + 0.52, 2.39, 0.025, 1.05, 0.025)
    for s in (-1, 1):
        for j in range(8): b.box(C['iron'], s * 2.5, ey + 0.52, 0.3 * j + 0.15, 0.025, 1.05, 0.025)
        b.rod(C['iron'], (s * 2.3, ey - 1.5, 0), (s * 2.3, ey, 2.2), 0.04, 4)
    # ladder to the roof
    for s in (-0.25, 0.25): b.tube(C['iron'], [(s, ey, 0.15), (s, 1.9, 0.15), (s, 2.2, -0.1), (s, 2.0, -0.5), (s, 1.0, -0.5)], 0.025, 5)
    for j in range(36): b.rod(C['iron'], (-0.25, ey + 0.3 + j * 0.3, 0.15), (0.25, ey + 0.3 + j * 0.3, 0.15), 0.015, 4)
    b.bx(C['brick'], -10, G, -0.05, 10, 1, 0.02, skip='zyY')
    with b.at(1.4, ey + 0.8, 0.12):
        b.panel(E('hallwin', '#6a8a78', 0.6), 0, 0.8, -0.08, 1.2, 1.6, None); pr.window_frame(b, P['wood'], None, 1.3, 1.7, 2, 2)
    for f in range(8):
        for k in (-7, -4, 5, 8): window(b, C, k, -1.5 - f * 3.6, 0.04, 1.3, 1.8, 0.1)
    fire_escape(b, C['iron'], 0, ey - 0.6 - 3 * 3.6, 3, 3.6)
    # alley opposite
    with b.at(30, G, 12, PI): facade(b, C, 60, 9, C['dbrick'], detail=1, shops=False, lit=0.08)
    b.ball(E('alleylamp', '#ffd8a0', 8), -3, G + 6, 0.6, 0.15, 8); b.rod(C['iron'], (-3, G + 6.2, 0), (-3, G + 6.2, 0.6), 0.03)
    with b.at(5, G, 1.2): pr.dumpster(b, M('dump', '#24382c', 0.6), P)

# ---- ground and surroundings
b.quad(L('asphalt_wet'), (-400, G, 500), (400, G, 500), (400, G, -300), (-400, G, -300))
for (x, z, w, d, h) in [(-60, -25, 50, 30, 20), (-20, -30, 30, 30, 28), (-60, 50, 60, 30, 24), (-35, 90, 30, 40, 26), (-35, 140, 30, 40, 44), (45, 20, 30, 50, 22), (45, 80, 30, 40, 26), (45, 135, 30, 40, 30),
                        (-40, 190, 30, 30, 24), (45, 195, 30, 40, 40), (0, 260, 80, 30, 30), (-150, 10, 30, 60, 45)]:
    tower(b, L(b.r.choice(['facade_old', 'facade_brick', 'facade_office', 'facade_glass'])), x, z, w, d, h, G)
    b.bx(tar, x - w / 2, G + h, z - d / 2, x + w / 2, G + h + 0.5, z + d / 2, skip='y')
    if h > 40: b.rod(C['iron'], (x, G + h, z), (x, G + h + 12, z), 0.2, 4); b.ball(E('aviation', '#ff2010', 8), x, G + h + 12, z, 0.4, 6)
# street lamps far below in the chasm
for j in range(30): b.box(E('sodium', '#ffcf90', 8), -120 + j * 9, G + 7, 159 + (4 if j % 2 else -4), 0.6, 0.2, 0.6)
for j in range(40): b.box(E('sodium', '#ffcf90', 8), 24 + (3 if j % 2 else -3), G + 7, -60 + j * 8, 0.6, 0.2, 0.6)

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
with b.group('glass'):
    gl = M('winglass', '#8aa0a0', 0.1, 0.3, alpha=0.35, double=True)
    b.panel(gl, 0, 1, 0, 2, 2, None)
    for k in (-0.33, 0.33): b.box(inner, k, 1, 0, 0.05, 2, 0.05)
    b.box(inner, 0, 1, 0, 2, 0.05, 0.05)
b.export('roofs')
