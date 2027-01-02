"""Neo's studio apartment, room 101."""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
import props as pr
import clutter as cl

b = B(101, micro=0.005, least=0.1); b.minbev = 0.04; P = pr.pal(); BK = pr.book_mats()
x0, z0, x1, z1, H = -3.4, -2.8, 3.4, 2.8, 2.9
wall = L('plaster_dirty', 'apt', tint='#8c8a74'); trim = PAINT('apt_trim', '#8a8a78'); bead = PAINT('apt_dado', '#a4a898', 'panelling')
W = b.room(wall, x0, z0, x1, z1, H, {'s': [(1.8, 1.1, 0, 2.15)], 'w': [(0.9, 1.3, 1.0, 2.4)], 'n': []}, floor=L('wood_floor', 'aptfloor', tint='#6a5a48'), ceil=L('plaster_dirty'))
for k, (a, yaw, f, Ln) in W.items():
    with b.side(W, k):
        spans = [(0, Ln)] if k != 's' else [(0, f(1.8) - 0.6), (f(1.8) + 0.6, Ln)]
        for s0, s1 in spans:
            b.bx(bead, s0, 0, 0, s1, 0.95, 0.015, skip='zyY'); b.bx(trim, s0, 0.95, 0, s1, 1.0, 0.035); b.bx(trim, s0, 0, 0, s1, 0.12, 0.03)
            b.bx(trim, s0, 0.92, 0, s1, 0.95, 0.024, skip='z')
        b.sweep(trim, [(0, -0.12), (0.015, -0.12), (0.02, -0.09), (0.05, -0.05), (0.07, -0.02), (0.08, 0)], [(0, H, 0), (Ln, H, 0)])
        sx = b.rnd(1, Ln - 1)
        if k == 'w': sx = 1.0
        stain(b, sx, 2.2, 0.004, 1.4, 1.2, 1)
with b.side(W, 's', 1.8): b.frame(trim, 1.1, 2.15, 0.09, 0.04, bottom=False)
# window with blinds
with b.side(W, 'w', 0.9):
    with b.at(0, 1.0, -0.08): pr.window_frame(b, trim, None, 1.3, 1.4, 2, 2)
    b.frame(trim, 1.3, 1.4, 0.08, 0.04, 0, 1.0, 0); b.bx(trim, -0.75, 0.96, -0.1, 0.75, 1.0, 0.08)
    # thin curtains drawn aside, letting light through
    b.rod(P['dark'], (-1.15, 2.6, 0.14), (1.15, 2.6, 0.14), 0.012, 6, True)
    cur = CLOTH('curtain', '#a8a48c', finish=dict(sss=0.8))
    for s in (-1, 1):
        with b.at(s * 0.92, 0.75, 0.14, sc=(-s, 1, 1)): pr.drape(b, cur, 0.42, 1.84, 4, 0.035, 0.3, s)
    decal(b, 'drip', 0.1, 0.62, 0.018, 1.1, 0.6)
    for i in range(26):
        with b.at(0, 1.08 + i * 0.05, 0.06, rx=0.5 + (0.5 if i in (9, 10) else 0)): b.box(M('blind', '#a8a898', 0.6), 0, 0, 0, 1.3, 0.004, 0.05)
with b.at(-3.25, 0, 0.9, PI / 2): pr.radiator(b, trim, 1.0, 0.6)

# ---- horseshoe desk
top = L('wood_worn'); leg = P['dark']
def desk(x, z, w, d):
    b.box(top, x, 0.73, z, w, 0.04, d, 0.008)
    for sx in (-1, 1):
        for sz in (-1, 1): b.on(leg, x + sx * (w / 2 - 0.04), 0, z + sz * (d / 2 - 0.04), 0.04, 0.71, 0.04)
    b.box(leg, x, 0.15, z, w - 0.1, 0.02, d - 0.1)
desk(-1.47, -2.4, 3.75, 0.8); desk(-2.95, -1.25, 0.8, 1.5); desk(0.2, -1.375, 0.7, 1.25)
Y = 0.75
# main monitor (its picture is drawn at runtime)
with b.at(-1.3, Y, -2.4): pr.crt(b, P, 0.46)
with b.at(-1.3, Y, -2.27): pr.keyboard(b, P)
b.rbox(P['beige'], -0.98, Y + 0.015, -2.27, 0.06, 0.03, 0.1, 0.012, 1)
mons = [(-2.1, Y, -2.45, 0.25, 0.36), (-0.55, Y, -2.42, -0.25, 0.36), (-2.85, Y, -1.5, PI / 2 - 0.2, 0.36), (0.15, Y, -1.5, -PI / 2 + 0.2, 0.36), (-2.55, Y, -2.35, 0.6, 0.34), (-0.05, Y + 0.0, -2.35, -0.5, 0.34)]
for i, (x, y, z, yw, w) in enumerate(mons):
    with b.at(x, y, z, yw): pr.crt(b, P, w, SCR(), P['beige'] if i % 3 else P['black'], cell([4, 0, 6, 3, 7, 5][i]))
# shelf over the desk with more gear
b.box(top, -1.3, 1.62, -2.6, 3.2, 0.03, 0.36)
for x in (-2.7, -2.3, -0.3, 0.1): b.box(leg, x, 1.52, -2.7, 0.03, 0.2, 0.2)
x = -2.7
while x < 0.1:
    r = b.rnd()
    with b.at(x, 1.635, -2.58, b.rnd(-0.1, 0.1)):
        if r < 0.3: pr.tv(b, P, 0.3, SCR(), uv=cell(b.r.randrange(8)))
        elif r < 0.7:
            for j in range(b.r.randint(1, 3)):
                with b.at(0, j * 0.07): pr.rack(b, P, 0.36, 0.065, 0.28, b.r.choice([P['dark'], P['beige'], P['grey']]))
        else: pr.books(b, 0.36, BK, 0.25)
    x += 0.42
for (x, z, yw) in ((-2.9, -0.85, 1.4), (0.15, -1.0, -1.7)):
    with b.at(x, Y, z, yw):
        for j in range(3):
            with b.at(0, j * 0.06, 0, b.rnd(-0.1, 0.1)): pr.rack(b, P, 0.3, 0.055, 0.25, P['black'] if j % 2 else P['beige'])
with b.at(-2.65, Y, -1.45, 1.5): pr.keyboard(b, P, P['black'])
with b.at(-0.05, Y, -1.5, -1.5): pr.papers(b, P, 6, 0.1)
with b.at(-2.1, Y, -2.2): pr.papers(b, P, 5, 0.12)
with b.at(-0.6, Y, -2.12): pr.stack(b, P, 5, 0.14, 0.13, [P['black'], P['grey'], M('cd', '#8a90a0', 0.3, 0.6)])
for (x, z) in ((-2.4, -2.3), (-0.8, -2.25), (-2.7, -1.9)):
    with b.at(x, Y, z, b.rnd(0, 6)): pr.mug(b, b.r.choice([P['white'], BK[0], BK[2]]))
for i in range(6):
    with b.at(b.r.choice([-2.3, -0.3, 0.3, -3.1]) + b.rnd(-0.1, 0.1), Y, b.rnd(-2.2, -2.05) if i < 3 else -2.15): pr.can(b, b.r.choice([P['red'], P['steel'], BK[1]]))
# headphones
with b.at(-0.9, Y + 0.02, -2.1, 0.4):
    b.tube(P['black'], [(math.cos(a / 8 * PI) * 0.09, 0, math.sin(a / 8 * PI) * 0.09) for a in range(9)], 0.01, 5)
    for s in (-1, 1): b.cyl(P['black'], s * 0.09, -0.02, 0, 0.045, 0.04, 10)
# towers and junk under the desks
for i, x in enumerate((-2.6, -2.3, -0.5, -0.2)):
    with b.at(x, 0.16, -2.4, b.rnd(-0.1, 0.1)): pr.tower(b, P, P['beige'] if i % 2 else P['black'])
with b.at(-2.95, 0.16, -1.2, PI / 2): pr.cardboard(b, P, 0.5, 0.35, 0.4)
with b.at(0.2, 0.16, -1.3, -PI / 2): pr.tower(b, P); 
with b.at(0.2, 0.16, -1.7): pr.stack(b, P, 8, mats=BK)
# open chassis with boards
pcb = M('pcb', '#1d4a2c', 0.5)
with b.at(-2.95, Y, -2.0, 0.8):
    b.on(P['steel'], 0, 0, 0, 0.4, 0.02, 0.35); b.on(pcb, 0, 0.02, 0, 0.3, 0.005, 0.28)
    for i in range(6): b.on(P['black'], -0.1 + i * 0.04, 0.025, 0, 0.01, 0.08, 0.15)
# cables everywhere
cab = [P['rubber'], P['rubber'], P['grey'], P['blue'], P['beige'], P['red']]
for i in range(34):
    a = (b.rnd(-2.9, 0.3), b.rnd(0.8, 1.5), -2.7); c = (b.rnd(-3, 0.4), 0.01, b.rnd(-2.75, -2.5))
    if abs(a[0] + 1.3) < 0.7 or abs(c[0] + 1.3) < 0.7: continue
    b.cable(b.r.choice(cab), a, c, b.rnd(0.1, 0.4), b.rnd(0.004, 0.009), 7, 3, 0.1)
for i in range(10):
    pts = [(-2.9 + i * 0.02, 0.012, -0.6)]; 
    for j in range(8): pts.append((pts[-1][0] + b.rnd(0.1, 0.5), 0.012, max(-2.6, min(2.6, pts[-1][2] + b.rnd(-0.4, 0.3)))))
    if i < 4: b.tube(b.r.choice(cab), pts, 0.008, 3)
for i in range(8): b.cable(b.r.choice(cab), (-3.3, 2.75 - i * 0.03, -2.7), (0.4, 2.7 - i * 0.03, -2.75), 0.12 + i * 0.02, 0.007, 10, 3)
for i in range(5): b.cable(b.r.choice(cab), (-3.35, 2.5, -2.5 + i * 0.05), (-3.35, 2.6, 0.1), 0.3 + i * 0.05, 0.007, 10, 3)

# clippings wall above and around
def clip(k, c, y, s, i, tilt=0.0):
    with b.side(W, k, c), b.at(0, y, 0.006 + b.rnd(0, 0.006), rz=tilt): b.panel(PAPER(), 0, 0, 0, s, s * 1.1, cell(i))
for i in range(16): clip('n', -3.1 + i * 0.24 + b.rnd(-0.05, 0.05), 2.58 + b.rnd(-0.05, 0.05), b.rnd(0.2, 0.28), b.r.choice([0, 1, 2, 3, 4, 5, 6, 7, 11]), b.rnd(-0.15, 0.15))
clip('e', -0.6, 1.75, 1.1, 10)
for i in range(10): clip('e', -0.6 + b.rnd(-1.3, 1.3), 1.7 + b.rnd(-0.5, 0.6), b.rnd(0.18, 0.28), b.r.choice([0, 1, 2, 3, 4, 5, 8, 11]), b.rnd(-0.2, 0.2))
clip('w', -1.4, 1.8, 0.8, 9); clip('s', 0.2, 1.7, 0.5, 2, 0.05); clip('s', -0.3, 1.9, 0.3, 4, -0.1)

# ---- workbench on the east wall
with b.at(3.05, 0, -0.6, -PI / 2):
    pr.table(b, top, leg, 1.4, 0.6, 0.8)
    with b.at(-0.3, 0.8, 0): pr.papers(b, P, 8, 0.15)
    for i in range(4): b.flat(PAPER(), -0.4 + i * 0.25, 0.83 + i * 0.002, b.rnd(-0.1, 0.1), 0.22, 0.28, cell(i), b.rnd(-0.4, 0.4))
    with b.at(0.45, 0.8, -0.1): pr.stack(b, P, 6, mats=BK)
    with b.at(0, 0, 0): pr.cardboard(b, P, 0.6, 0.4, 0.4)

# ---- bookshelf; the hollow book rests on the 1.05 shelf
with b.at(2.2, 0, -2.58):
    w, d = 1.8, 0.4
    for sx in (-1, 1): b.on(P['wood'], sx * w / 2, 0, 0, 0.03, 2.1, d)
    b.on(P['wood'], 0, 0, -d / 2, w, 2.1, 0.01)
    for j, y in enumerate((0.1, 0.55, 1.035, 1.5, 2.08)):
        b.box(P['wood'], 0, y, 0, w, 0.03, d)
        if j == 4: break
        if j == 2:
            with b.at(0.4, y + 0.015, 0): pr.books(b, 0.9, BK, 0.3)
            with b.at(-0.72, y + 0.015, 0): pr.books(b, 0.3, BK, 0.28)
        elif j == 0:
            for i in range(3):
                with b.at(-0.55 + i * 0.55, y + 0.015, 0): pr.cardboard(b, P, 0.45, 0.35, 0.34)
        else:
            with b.at(0, y + 0.015, 0): pr.books(b, 1.7, BK, 0.32)

# ---- bed and dresser
with b.at(-2.55, 0, 1.6):
    b.on(P['wood'], 0, 0, 0, 1.45, 0.25, 2.1, 0.01)
    b.rbox(CLOTH('sheet', '#8a8c84'), 0, 0.36, 0, 1.4, 0.24, 2.05, 0.06, 2)
    b.rbox(CLOTH('pillow', '#b0b0a4'), 0, 0.52, 0.75, 0.7, 0.13, 0.4, 0.06, 2, 0.02)
    ph = b.rnd(0, 6)
    def blanket(u, v):
        x = (u - 0.5) * 1.6; z = -1.08 + v * 1.45 + 0.08 * math.sin(u * 7)
        over = max(0, abs(x) - 0.68); y = 0.545 - over * 2.5 - max(0, -1.0 - z) * 2
        y += 0.02 * math.sin(u * 17 + v * 5 + ph) * math.sin(v * 11) + 0.022 * math.sin(v * 23 + u * 3)
        return (max(-0.76, min(0.76, x)), y, max(-1.07, z))
    b.grid(CLOTH('blanket', '#3c4a44'), 24, 20, blanket, uv=False, flip=True)
with b.at(-1.2, 0, 2.52, PI):
    pr.cabinet(b, P['worn'], P['brass'], 1.0, 0.9, 0.5, 3, 1)
    with b.at(0.3, 0.9, -0.12, 0.5): pr.desk_lamp(b, P)
# floor clutter
for (x, z, s) in ((3.0, 1.0, 0.5), (3.05, 1.6, 0.4), (-0.3, 2.5, 0.45)):
    with b.at(x, 0, z, b.rnd(-0.3, 0.3)): pr.cardboard(b, P, s, s * 0.8, s * 0.8)
    if s < 0.5 and s > 0.42:
        with b.at(x, s * 0.8, z, 0.1): pr.cardboard(b, P, 0.4, 0.24, 0.4)
with b.at(0.6, 0.01, 1.2): pr.papers(b, P, 7, 0.5)
with b.at(-1.6, 0, 0.3): pr.stack(b, P, 7, mats=BK)
for i in range(3):
    with b.at(2.6 + b.rnd(-0.1, 0.1), i * 0.045, 0.6, b.rnd(0, 1)): b.on(M('pizza', '#b8a888', 0.9), 0, 0, 0, 0.42, 0.045, 0.42)
b.cyl(P['dark'], 0.5, H - 0.03, 0, 0.15, 0.03, 12)
# coat hooks
with b.side(W, 's', 0.6):
    b.box(P['wood'], 0, 1.75, 0.02, 0.6, 0.08, 0.03)
    b.grid(CLOTH('coat', '#1a1c1c'), 8, 8, lambda u, v: ((u - 0.5) * (0.15 + 0.35 * (1 - v) ** 0.5), 0.8 + v * 0.95, 0.08 + 0.05 * math.sin(u * PI) + 0.02 * math.sin(u * 20)), uv=False)

# ---- lived-in clutter
# more hardware stacked on and around the desk
for (x, z, yw) in ((-3.05, -1.15, 1.6), (0.3, -1.85, -1.2)):
    with b.at(x, Y, z, yw):
        pr.rack(b, P, 0.4, 0.09, 0.3, P['beige'])
        with b.at(0, 0.09, 0.05): pr.crt(b, P, 0.26, SCR(), P['black'], cell(b.r.randrange(8)))
for i in range(40):
    x = b.rnd(-3.2, 0.4); z = b.rnd(-2.3, -2.05) if i % 2 else b.rnd(-1.9, -0.8)
    if i % 2 == 0: x = b.r.choice([b.rnd(-3.2, -2.6), b.rnd(-0.1, 0.5)])
    r = b.rnd()
    if -2.5 < x < -0.7 and i % 2 and r >= 0.3: r = 0.1
    with b.at(x, Y + 0.004, z, b.rnd(0, 6)):
        if r < 0.3: b.flat(PAPER(), 0, 0.004 + i * 0.0004, 0, 0.2, 0.26, cell(b.r.choice([0, 1, 2, 3, 4, 5, 6, 7, 8, 11])))
        elif r < 0.5: b.on(b.r.choice([P['black'], P['blue'], P['red'], P['grey']]), 0, 0, 0, 0.09, 0.004 + b.rnd(0, 0.03), 0.09)
        elif r < 0.62: pr.can(b, b.r.choice([P['red'], P['steel'], BK[1], BK[3]]))
        elif r < 0.72: pr.bottle(b, M('glassbottle', '#2a3a20', 0.2))
        elif r < 0.85: pr.stack(b, P, 3, 0.16, 0.22, BK)
        else: b.on(pcb, 0, 0, 0, 0.15, 0.01, 0.1); b.on(P['black'], 0.02, 0.01, 0, 0.04, 0.015, 0.04)
# takeaway cartons and an ashtray
for (x, z) in ((-0.3, -2.1), (0.1, -1.25)):
    with b.at(x, Y, z, b.rnd(0, 3)): b.cyl(P['white'], 0, 0, 0, 0.04, 0.1, 4, 0.06); b.rod(P['light'], (0, 0.05, 0), (0.05, 0.2, 0.02), 0.004, 3)
# sticky notes around the main monitor
for i in range(4):
    with b.at(-1.3 + (0.205 if i < 3 else -0.205), Y + 0.16 + (i % 3) * 0.1, -2.385, rz=b.rnd(-0.2, 0.2)): b.panel(M('sticky', '#a8a050', 0.9), 0, 0, 0, 0.045, 0.045, None)
# cables draped over the desk edges and coiled on the floor
for i in range(16):
    x = b.rnd(-2.5, -0.2)
    if -2.5 < x < -0.7: continue
    b.cable(b.r.choice(cab), (x, 0.755, -2.3), (x + b.rnd(-0.2, 0.2), 0.01, -1.95), 0.05, 0.006, 7, 3, 0.02)
for i in range(6):
    cx, cz = b.rnd(-2.4, 0.0), b.rnd(-1.9, -1.0)
    if abs(cx + 1.3) < 0.5: cx += 0.8
    b.tube(b.r.choice(cab), [(cx + math.cos(a * 0.6) * (0.12 + a * 0.006), 0.01 + a * 0.001, cz + math.sin(a * 0.6) * (0.12 + a * 0.006)) for a in range(22)], 0.007, 3)
for i in range(6): b.cable(b.r.choice(cab), (-3.3, 1.3 + i * 0.05, -1.0 + i * 0.15 - 0.6), (-2.9 + i * 0.08, 1.6, -2.7), 0.25, 0.006, 8, 3)
# second, higher shelf of binders
b.box(top, -1.3, 2.08, -2.65, 3.2, 0.03, 0.28)
with b.at(-2.2, 2.095, -2.65): pr.books(b, 1.2, BK, 0.3, 0.22)
with b.at(-0.4, 2.095, -2.65): pr.rack(b, P, 0.45, 0.12, 0.25, P['grey'])
# server rack in the corner between desk and shelf
with b.at(0.92, 0, -2.5):
    for sx in (-0.25, 0.25): b.on(P['dark'], sx, 0, 0, 0.03, 1.7, 0.45)
    y = 0.45
    while y < 1.6:
        h = b.r.choice([0.05, 0.09, 0.13])
        with b.at(0, y, 0): pr.rack(b, P, 0.46, h, 0.4, b.r.choice([P['dark'], P['black'], P['beige']]))
        y += h + 0.01
# floor: papers, clothes, a laundry pile, more boxes of hardware
for i in range(22): b.flat(PAPER(), b.rnd(-1.6, 2.4), 0.006 + i * 0.0005, b.rnd(-0.4, 2.2), 0.21, 0.28, cell(b.r.choice([0, 1, 2, 3, 4, 5, 6, 7, 8])), b.rnd(0, 6))
def heap(x, z, m, r=0.3):
    ph = b.rnd(0, 6)
    b.grid(m, 10, 10, lambda u, v: (x + (u - .5) * r * 2, max(0.005, r * 0.5 * (1 - ((u - .5) ** 2 + (v - .5) ** 2) * 4) + 0.03 * math.sin(u * 13 + ph) * math.sin(v * 11)), z + (v - .5) * r * 2), uv=False, flip=True)
heap(-1.5, 0.45, CLOTH('coat', '#1a1c1c'), 0.35); heap(-2.3, 0.95, CLOTH('blanket', '#3c4a44'), 0.3); heap(0.2, 2.3, CLOTH('shirt', '#5a3030'), 0.3)
b.grid(CLOTH('coat', '#1a1c1c'), 6, 6, lambda u, v: (-2.2 + u * 0.5, 0.61 + 0.03 * math.sin(u * 9 + v * 5), 1.0 + v * 0.4), uv=False, flip=True)
for (x, z) in ((3.1, 2.2), (3.1, -1.8), (-3.1, 0.0)):
    with b.at(x, 0, z, b.rnd(-0.4, 0.4)): pr.tower(b, P, P['beige'])
with b.at(3.05, 0.4, 1.0, -1.4): pr.crt(b, P, 0.36)
with b.at(-0.3, 0.6, 2.5, PI): pr.tv(b, P, 0.4, SCR(), uv=cell(7))
for (x, z) in ((-0.9, 0.2), (1.4, -1.2), (2.4, 0.4)):
    with b.at(x, 0, z, b.rnd(0, 3)): pr.stack(b, P, 5, mats=BK)
# red string between clippings
pts = [(-1.6 + i * 0.4, 1.4 + b.rnd(0, 0.7)) for i in range(6)]
with b.side(W, 'e', -0.6):
    for (a, c), (d, e) in zip(pts, pts[1:]): b.rod(P['red'], (a, c, 0.02), (d, e, 0.02), 0.003, 3)
for i in range(14): clip('w', -1.4 + b.rnd(-1.2, 1.2), 1.9 + b.rnd(-0.6, 0.6), b.rnd(0.16, 0.26), b.r.choice([0, 1, 2, 3, 4, 5, 6, 11]), b.rnd(-0.2, 0.2))
for i in range(8): clip('n', 0.9 + b.rnd(-0.3, 0.3), 2.2 + b.rnd(-0.3, 0.3), 0.22, b.r.randrange(6), b.rnd(-0.2, 0.2))
clip('n', 2.2, 2.5, 0.5, 3, 0.04); clip('s', -2.5, 1.6, 0.7, 13); clip('s', -1.2, 1.9, 0.4, 0, 0.08)
# exposed pipes
b.rod(P['rust'], (3.3, 0, 2.7), (3.3, H, 2.7), 0.04, 8); b.rod(P['rust'], (3.3, H - 0.15, 2.7), (-3.3, H - 0.15, 2.7), 0.03, 6)
# bench lamp
with b.at(3.15, 0.8, -1.1, -1.6): pr.desk_lamp(b, P)

# ---- hallway
HW = b.room(L('wallpaper_old', 'hall', tint='#7a8070'), -5, 3.0, 6, 5.2, H, {'n': [(1.8, 1.1, 0, 2.15)]}, floor=L('carpet_dirty'), ceil=L('plaster_dirty'))
with b.side(HW, 'n', 1.8): b.frame(trim, 1.1, 2.15, 0.09, 0.04, bottom=False)
for k, c, n in (('s', -2.5, '102'), ('s', 3.5, '104'), ('n', -4.2, '103')):
    with b.side(HW, k, c), b.at(0, 0, 0.03):
        b.frame(trim, 1.0, 2.1, 0.09, 0.04, bottom=False)
        with b.at(-0.5): pr.door_leaf(b, P['wood'], P['brass'], 1.0, 2.1)
        b.text(P['brass'], n, 0, 1.65, 0.035, 0.09, 0.006)
for x in (-2, 2.5): b.lathe(E('halllamp', '#e8ecd8', 3), [(0.001, -0.12), (0.15, -0.08), (0.2, 0)], x, H, 4.1, 12)
# red-shaded sconces and wainscot in the hall
for c in (0.6, 2.4, 5.2, -0.8):
    with b.side(HW, 's', c):
        b.box(P['brass'], 0, 1.75, 0.02, 0.08, 0.16, 0.04); b.rod(P['brass'], (0, 1.75, 0), (0, 1.8, 0.15), 0.01)
        # Pleated cloth shade: light passes through the weave.
        b.lathe(CLOTH('lampshade', '#d04028', finish=dict(sss=0.9, wear=0.1, weather=0.1), glow=1.6), [(0.1, 0), (0.098, 0.03), (0.085, 0.08), (0.06, 0.14)], 0, 1.78, 0.15, 16)
        b.ball(E('sconce', '#ff6a40', 3), 0, 1.82, 0.15, 0.03, 8)
for k, (a, yaw, f, Ln) in HW.items():
    with b.side(HW, k):
        for s0, s1 in ([(0, Ln)] if k != 'n' else [(0, f(1.8) - 0.65), (f(1.8) + 0.65, Ln)]):
            b.bx(P['wood'], s0, 0, 0, s1, 0.9, 0.015); b.bx(P['wood'], s0, 0.9, 0, s1, 0.95, 0.03); b.bx(trim, s0, H - 0.12, 0, s1, H, 0.06)
with b.side(HW, 's', 1.5): b.frame(P['brass'], 0.5, 0.6, 0.04, 0.03, 0, 1.3); b.panel(PAPER(), 0, 1.6, 0.01, 0.5, 0.6, cell(15))

# ---- wear and dressing
with b.side(W, 's', 2.9): decal(b, 'crack', 0, 1.9, 0.004, 0.9, roll=0.4); decal(b, 'dirt', 0, 0.5, 0.018, 0.8, 0.7)
with b.side(W, 's', -1.9): decal(b, 'damp', 0, 2.35, 0.004, 1.1, 0.8)
with b.side(W, 'e', 1.6): decal(b, 'crack2', 0, 1.8, 0.004, 1.1); decal(b, 'damp', 0.6, 2.3, 0.004, 0.9)
with b.side(W, 'w', 2.3): decal(b, 'damp', 0, 1.8, 0.004, 0.8, 1.1)
with b.side(W, 's', 1.8): decal(b, 'dirt', -0.75, 1.3, 0.004, 0.3, 0.5)
for i, (x, z, k) in enumerate(((1.8, 2.2, 'dirt'), (0.3, 0.6, 'damp'), (-1.3, -1.4, 'dirt'), (2.2, -1.6, 'dirt'), (-0.4, 1.8, 'soot'))): floor_decal(b, k, x, 0.003, z, 1.3 if k != 'soot' else 0.6, yaw=i * 1.7)
for i, (x, z) in enumerate(((2.4, 1.8), (-2.2, -0.4), (0.2, 1.6))): ceil_decal(b, 'damp' if i != 1 else 'crack', x, H - 0.004, z, 1.5, yaw=i * 2)
with b.side(HW, 's', -0.2): decal(b, 'notice', 0, 1.45, 0.006, 0.3, 0.36, roll=0.04); decal(b, 'crack', -0.3, 2.3, 0.005, 0.7)
with b.side(HW, 'n', -1.5): decal(b, 'damp', 0, 2.0, 0.005, 1.6); decal(b, 'drip', 1.8, 2.1, 0.005, 1.2, 1.3); decal(b, 'poster', 1.6, 1.5, 0.006, 0.45, 0.55)
with b.side(HW, 'n', 4.2): decal(b, 'crack2', 0, 1.9, 0.005, 1.0)
floor_decal(b, 'dirt', 1.8, 0.003, 3.7, 1.6); floor_decal(b, 'damp', -2.5, 0.003, 4.1, 1.4)
S = cl.Scatter(b, 'apartment', 101, 0.6).path([(-1.3, -0.6), (0.6, 0.4), (1.8, 2.2)], 0.5).path([(-1.3, -0.6), (-1.35, 1.5), (-1.2, 1.85)], 0.45).path([(0.6, 0.4), (2.2, -1.85)], 0.45).path([(0.6, 0.4), (2.3, -0.6)], 0.4)
S.keep(1.4, 2.0, 0.7).keep(1.6, -1.2, 0.6).keep(-1.15, 1.75, 0.6).keep(3.1, 2.2, 0.35).keep(3.1, -1.8, 0.35).keep(-3.1, 0, 0.35).keep(2.6, 0.6, 0.35).keep(-3.25, 0.9, 0.5).keep(-0.9, 0.2, 0.25).keep(1.4, -1.2, 0.25).keep(2.4, 0.4, 0.25)
with b.extra(2):
    S.fill('home', 26, x0 + 0.05, z0 + 0.05, x1 - 0.05, z1 - 0.05, edge=1.0)
    S.fill([('box', 2), ('books', 1), ('gear', 1)], 3, 1.4, -2.72, 3.0, -2.44, 2.095, loose=True)
    S.fill([('books', 1), ('mug', 1), ('pens', 1)], 1, -1.68, 2.6, -1.6, 2.72, 0.9, loose=True)
    S.fill([('newspaper', 2), ('sheet', 2), ('box', 1), ('umbrella', 1)], 7, -4.9, 3.05, 5.9, 5.15, edge=0.3)
    C = S.C
    with b.plain():
        with b.side(W, 's', 2.75): cl.switch(b, C['pale'], 0); cl.outlet(b, C['pale'], C['black'], -0.2)
        with b.side(W, 'e', 0.5): cl.outlet(b, C['pale'], C['black'], 0, 0.35); cl.vent(b, C['pale'], C['black'], 0.9, 2.55, 0.4, 0.2, 5)
        with b.side(W, 'w', -0.1): cl.outlet(b, C['pale'], C['black'], 0, 0.4)
        with b.side(HW, 'n', -3.2): cl.junction(b, C['grey'], 0, 1.6); cl.conduit(b, C['grey'], [(0, 1.8, 0.03), (0, 2.7, 0.03), (3.5, 2.7, 0.03)])
        S.put('extinguisher', -0.6, 0, 3.15)
        for x in (-2.2, 0, 2.2): b.cyl(C['iron'], x, H - 0.15, 2.7, 0.04, 0.05, 8)
        # blind cords and a smoke alarm
        b.rod(C['pale'], (-3.32, 2.38, 1.45), (-3.32, 1.3, 1.45), 0.004, 3); b.cyl(C['white'], -0.6, H - 0.04, 1.0, 0.07, 0.04, 10)

# ---- props
with b.group('door'):
    b.box(trim, 0, 2.16, 0, 1.1, 0.02, 0.2)
    with b.group('door_leaf', (-0.55, 0, 0), parent='door'):
        pr.door_leaf(b, L('wood_worn', 'door101', tint='#6a5040'), P['brass'], 1.1, 2.15)
        b.text(P['brass'], '101', 0.55, 1.65, -0.035, 0.13, 0.008, PI)
        for i in range(3): b.box(P['brass'], 1.0, 1.2 + i * 0.18, 0.035, 0.06, 0.08, 0.03)
with b.group('chair'): pr.office_chair(b, P)
with b.group('book'):
    cov = M('bookcloth', '#2c5a3c', 0.7); pg = M('pages', '#cfc8b0', 0.9)
    b.bx(cov, -0.1, 0, -0.13, 0.1, 0.006, 0.13)
    for (a, c, d, e) in ((-0.095, -0.07, -0.125, 0.125), (0.07, 0.095, -0.125, 0.125), (-0.07, 0.07, -0.125, -0.09), (-0.07, 0.07, 0.09, 0.125)): b.bx(pg, a, 0.006, d, c, 0.05, e)
    b.bx(pg, -0.07, 0.006, -0.09, 0.07, 0.012, 0.09)
    b.bx(M('cash', '#8a9a80', 0.9), -0.064, 0.012, -0.075, -0.004, 0.034, 0.07); b.flat(SURF('cashface', 'cash'), -0.034, 0.0345, -0.0025, 0.145, 0.06, yaw=PI / 2)
    for i in range(3):
        with b.at(0.036, 0.016 + i * 0.007, 0.03 - i * 0.03, i * 0.25 - 0.2):
            b.box(P['black'], 0, 0, 0, 0.058, 0.006, 0.064); b.box(P['steel'], 0.012, 0.0035, -0.022, 0.026, 0.001, 0.018); b.box([P['white'], P['blue'], P['red']][i], 0, 0.0035, 0.012, 0.04, 0.001, 0.026)
    b.bx(cov, -0.106, 0, -0.13, -0.1, 0.056, 0.13)
    with b.group('book_lid', (-0.1, 0.05, 0), parent='book'):
        b.bx(cov, 0, 0, -0.13, 0.2, 0.006, 0.13); b.flat(SURF('bookcover', 'book'), 0.1, 0.0065, 0, 0.2, 0.26)
with b.group('phone'):
    pg = M('phonegreen', '#1e3a30', 0.35); pr.desk_phone(b, pg, P, False)
    b.box(E('phoneled', '#ff3020', 2), 0.08, 0.085, -0.07, 0.012, 0.008, 0.012)
    with b.group('phone_rx', (0, 0, 0), parent='phone'): pr.receiver_(b, pg)
with b.group('clock'):
    b.rbox(P['black'], 0, 0.04, 0, 0.24, 0.08, 0.14, 0.015, 2); b.box(P['grey'], 0, 0.082, 0.02, 0.12, 0.008, 0.03)
b.export('apartment')
