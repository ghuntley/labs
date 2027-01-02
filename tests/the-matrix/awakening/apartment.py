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

# ---- horseshoe desk, closed in tight around the chair
import random, gear as G
from scanmesh import Kit
g = random.Random(101); K = Kit('kit_den')
top = L('wood_worn', 'desktop', tint='#5a4a3a'); leg = P['dark']
Y = 0.75
CX = -1.3
# One continuous top: a back run and two wings joined by chamfered corners.
outline = [(CX - 1.45, -2.8), (CX + 1.45, -2.8), (CX + 1.45, -0.75), (CX + 0.8, -0.75), (CX + 0.8, -1.6), (CX + 0.45, -2.0), (CX - 0.45, -2.0), (CX - 0.8, -1.6), (CX - 0.8, -0.75), (CX - 1.45, -0.75)]
b.prism(top, outline, Y - 0.04, Y)
for (x, z) in ((CX - 1.4, -0.8), (CX - 0.85, -0.8), (CX + 1.4, -0.8), (CX + 0.85, -0.8), (CX - 1.4, -2.7), (CX + 1.4, -2.7), (CX - 0.5, -2.1), (CX + 0.5, -2.1)): b.on(leg, x, 0, z, 0.04, 0.71, 0.04)
for s in (-1, 1): b.box(leg, CX + s * 1.12, 0.12, -1.5, 0.6, 0.02, 1.4)

def at(x, z, yaw=None, y=Y):
    """Face the chair unless told otherwise."""
    return b.at(CX + x, y, z, math.atan2(-x, -1.55 - z) if yaw is None else yaw)

def mon(x, z, w, scr, dark=False, y=Y, yaw=None):
    with at(x, z, yaw, y): G.crt(b, P, w, SCR() if scr is not None else None, suv=cell(scr or 0), dark=dark)

# main monitor (its picture is drawn at runtime)
with b.at(CX, Y, -2.4): G.crt(b, P, 0.46)
with b.at(CX, Y, -2.2, 0.04): G.keyboard(b)
b.rbox(P["beige"], CX + 0.3, Y + 0.015, -2.22, 0.06, 0.03, 0.1, 0.012, 1)
G.block(b, CX + 0.3, Y, -2.22, 0.12, 0.003, 0.16, 'navy')
# The ring of secondary screens, some raised on hardware.
with at(-0.62, -2.38, 0.35):
    h = G.unit(b, 'server2', 0.44, 0.36)
    with b.at(0, h, 0.14): G.crt(b, P, 0.38, SCR(), suv=cell(4))
with at(0.6, -2.36, -0.35):
    h = G.unit(b, 'vcr', 0.42, 0.32)
    with b.at(0, h, 0.12): G.crt(b, P, 0.36, SCR(), suv=cell(0), dark=True)
mon(-1.0, -2.0, 0.34, 6)
with at(1.15, -2.05, -1.1):
    h = G.unit(b, 'amp', 0.43, 0.34)
    with b.at(0, h, 0.12): G.crt(b, P, 0.34, SCR(), suv=cell(2))
mon(1.08, -1.52, 0.3, 7, True, yaw=-1.35)
with at(-1.25, -1.6, 1.4):
    h = G.pile(b, g, 2, 0.42, ['vcr', 'server', 'amp'])
    with b.at(0, h, 0.12): G.crt(b, P, 0.3, SCR(), suv=cell(1))
# gear at the ends of the wings
with at(-1.2, -1.05, 1.5): h = G.pile(b, g, 3, 0.42)
with at(-1.2, -1.05, 1.7, Y + h): G.unit(b, 'scope', 0.26, 0.28)
with at(1.22, -1.05, -1.6): h = G.pile(b, g, 2, 0.42, ['server2', 'vcr'])
with at(1.2, -1.0, -1.4, Y + h): G.books(b, g, 3)
with at(1.25, -2.55, -0.6): G.pile(b, g, 4, 0.4)
with at(-1.25, -2.6, 0.5): G.pile(b, g, 3, 0.4, ['deck', 'tuner', 'modem', 'switch'])
# front edge: keyboards, printouts, media
with at(-0.93, -1.62, 1.45): G.keyboard(b, True)
with at(0.93, -1.85, -1.0): G.openbook(b)
with at(0.93, -1.3, -1.3): G.ream(b, g, 5, 0.05)
with at(-0.93, -1.05, 1.2): G.jewels(b, g, 7)
with at(-0.95, -0.86, 0.3): G.disks(b, g, 8)
with at(0.92, -1.0, 0.4): G.disks(b, g, 5)
with at(-0.55, -2.1, 0.4): G.ream(b, g, 4, 0.04)
with at(0.55, -2.12, -0.5): G.lying(b, g)
with at(0.98, -0.84, 0.2): G.board(b, 0.2, 0.16)
with at(-0.36, -2.3, 0.2): G.unit(b, 'modem', 0.16, 0.2, led=True)
with at(0.33, -2.42, -0.3): G.unit(b, 'switch', 0.18, 0.16)
for (x, z) in ((-0.75, -1.95), (0.88, -1.5), (-1.0, -1.3), (0.42, -2.05), (-0.4, -2.06)):
    with at(x, z, g.uniform(0, 6)): G.cd(b)
for (x, z) in ((-0.7, -2.05), (1.0, -1.15), (-0.88, -1.2), (0.7, -2.0), (-1.05, -1.85)):
    with at(x, z, g.uniform(0, 6), Y + 0.002): G.disk(b, g)
for (x, z) in ((0.85, -1.62), (-0.82, -1.85), (1.05, -0.95)):
    with at(x, z, g.uniform(0, 6), Y + 0.004): G.tape(b)
for i, (x, z) in enumerate(((-0.68, -2.12), (0.75, -1.95), (-0.98, -1.85), (1.08, -1.25), (-1.3, -0.82))):
    b.flat(PAPER(), CX + x, Y + 0.003 + i * 0.0007, z, 0.21, 0.27, cell([0, 2, 5, 6, 8][i]), g.uniform(0, 6))
for (x, z) in ((-0.42, -2.12), (0.9, -1.12)):
    with at(x, z, g.uniform(0, 6)): pr.mug(b, g.choice([P['white'], BK[0], BK[2]])); b.cyl(M('coffee', '#1a0e06', 0.1), 0, 0.07, 0, 0.036, 0.002, 10)
for (x, z) in ((0.62, -2.05), (-1.0, -0.95), (1.38, -1.75), (-0.3, -2.6)):
    with at(x, z): pr.can(b, g.choice([P['red'], P['steel'], BK[1]]))
# a bowl of noodles and takeaway cartons
with at(-0.92, -1.27):
    b.lathe(P['white'], [(0.001, 0), (0.04, 0), (0.075, 0.06), (0.07, 0.06), (0.06, 0.045)], n=14); b.cyl(M('noodle', '#a88a50', 0.6), 0, 0.04, 0, 0.062, 0.006, 12)
    for s in (-1, 1): b.rod(P['light'], (s * 0.01, 0.05, -0.08), (s * 0.02 + 0.03, 0.09, 0.14), 0.003, 4)
with at(-1.3, -1.32, 0.5):
    b.cyl(P['white'], 0, 0, 0, 0.04, 0.1, 4, 0.06); b.tube(P['steel'], [(-0.05, 0.08, 0), (0, 0.16, 0), (0.05, 0.08, 0)], 0.002, 3)
# headphones beside the keyboard
with at(1.25, -1.28, 2.2, Y + 0.02):
    b.tube(P['black'], [(math.cos(a / 10 * PI) * 0.09, 0, math.sin(a / 10 * PI) * 0.09) for a in range(11)], 0.009, 5)
    for s in (-1, 1): b.cyl(P['black'], s * 0.09, -0.02, 0, 0.042, 0.035, 12); b.cyl(P['rubber'], s * 0.09, 0.015, 0, 0.036, 0.012, 12)
# sticky notes around the main monitor
for i in range(4):
    with b.at(CX + (0.21 if i < 3 else -0.21), Y + 0.16 + (i % 3) * 0.1, -2.38, rz=g.uniform(-0.2, 0.2)): b.panel(M('sticky', '#a8a050', 0.9), 0, 0, 0, 0.04, 0.04, None)

# More paper and media filling every gap.
for i in range(26):
    s = 1 if i % 2 else -1; x, z = s * g.uniform(0.9, 1.38), g.uniform(-2.0, -0.82)
    if i % 5 == 0: x, z = s * g.uniform(0.4, 1.2), g.uniform(-2.5, -2.15)
    with at(x, z, g.uniform(0, 6), Y + 0.001 + i * 0.0004):
        r = g.random()
        if r < 0.5: b.flat(G.mat(), 0, 0.002, 0, 0.2, 0.26, G.uv('page'))
        elif r < 0.7: G.disk(b, g)
        elif r < 0.85: G.jewels(b, g, 2)
        else: G.lying(b, g, 0.16, 0.02, 0.22)
# cables snaking over the desk and down to the floor
cab = [P['rubber'], P['rubber'], M('cable_w', '#a8a8a0', 0.5), P['grey'], P['blue'], P['beige']]
def snake(pts, r=0.004): G.wire(b, g, [(CX + x, y, z) for x, y, z in pts], g.choice(cab), r)
for i in range(14):
    s = 1 if i % 2 else -1; z = g.uniform(-2.3, -1.0); o = g.uniform(-0.1, 0.1)
    snake([(s * 1.35, Y + 0.15, z), (s * 1.42, Y + 0.01, z + 0.1), (s * 1.1 + o, Y + 0.006, z + 0.25), (s * 0.95 + o, Y + 0.006, z + 0.2), (s * 0.82, Y + 0.004, z + 0.3), (s * 0.78, Y - 0.2, z + 0.32), (s * 0.8, 0.01, z + 0.4), (s * 0.6, 0.008, z + 0.6)], g.uniform(0.003, 0.006))
for i in range(8):
    x = g.uniform(-1.2, 1.2)
    snake([(x, Y + 0.2, -2.7), (x + 0.1, Y + 0.01, -2.75), (x + 0.3, Y + 0.008, -2.6), (x * 0.4, Y + 0.008, -2.45), (x * 0.2, Y + 0.01, -2.7), (x * 0.3, 0.3, -2.75), (x * 0.5, 0.01, -2.6)])
for i in range(6):
    x, z = CX + g.choice([-1, 1]) * g.uniform(0.5, 1.6), g.uniform(-0.9, -0.3)
    b.tube(g.choice(cab), [(x + math.cos(a * 0.5) * (0.1 + a * 0.005), 0.008 + a * 0.0008, z + math.sin(a * 0.5) * (0.1 + a * 0.004)) for a in range(26)], 0.005, 4)
with at(0.6, -2.5, 0.3, 0): G.strip(b)
with at(-1.0, -0.6, 1.2, 0): G.strip(b)
# towers and junk under the desks
for i, (x, z, yw) in enumerate(((-0.6, -2.45, 0), (0.62, -2.45, 0.1), (-1.15, -1.9, PI / 2), (1.15, -1.8, -PI / 2), (1.15, -1.2, -1.5))):
    with at(x, z, yw, 0.13 if abs(x) > 1 else 0): G.tower(b, i % 2 == 0)
with at(-1.15, -1.2, 1.5, 0.13): G.books(b, g, 6)

# Shallow shelving on the wall over the back run, kept clear of the overhead camera's view of the screens.
for sx in (-1, 1):
    x = CX + sx * 0.95
    for y in (1.55, 1.95):
        b.box(top, x, y, -2.68, 0.9, 0.025, 0.24)
        for o in (-0.35, 0.35): b.box(leg, x + o, y - 0.08, -2.72, 0.02, 0.14, 0.14)
with b.at(CX - 1.15, 1.5625, -2.68): G.shelfrow(b, g, 0.45, 0.26, 0.17)
with b.at(CX - 0.7, 1.5625, -2.67): G.pile(b, g, 2, 0.36)
with b.at(CX + 0.75, 1.5625, -2.67): G.pile(b, g, 3, 0.36, ['deck', 'tuner', 'modem'])
with b.at(CX + 1.18, 1.5625, -2.68): G.shelfrow(b, g, 0.4, 0.28, 0.17)
with b.at(CX - 0.95, 1.9625, -2.68): G.shelfrow(b, g, 0.85, 0.24, 0.17)
with b.at(CX + 0.75, 1.9625, -2.67): G.books(b, g, 4)
with b.at(CX + 1.18, 1.9625, -2.67): G.jewels(b, g, 12)
for i in range(6): b.cable(g.choice(cab), (CX - 1.4, 1.5 - i * 0.02, -2.76), (CX + 1.4, 1.52 - i * 0.02, -2.76), 0.08 + i * 0.03, 0.005, 12, 3)

# Storage between the desk and the west wall.
with b.rich():
    K.put(b, 'crate', -3.1, 0, -1.2, 1.5); K.put(b, 'box', -3.1, 0, -1.9, 0.1, h=0.4); K.put(b, 'tv', -3.1, 0.4, -1.9, 1.4, h=0.38)
    K.put(b, 'board', -3.1, 0.25, -1.2, 0.4, sc=0.8); K.put(b, 'notes', CX + 1.0, Y + 0.05, -1.3, 0.6)
with b.cheap():
    with b.at(-3.1, 0, -1.2, 1.5): pr.cardboard(b, P, 0.5, 0.25, 0.4)
    with b.at(-3.1, 0, -1.9, 0.1): pr.cardboard(b, P, 0.45, 0.4, 0.5)
    with b.at(-2.95, 0.4, -1.9, 1.4): pr.tv(b, P, 0.38)
with b.at(-3.1, 0, -2.5, 0.6): G.tower(b, True)

# clippings wall above and around
def clip(k, c, y, s, i, tilt=0.0):
    with b.side(W, k, c), b.at(0, y, 0.006 + b.rnd(0, 0.006), rz=tilt): b.panel(PAPER(), 0, 0, 0, s, s * 1.1, cell(i))
for i in range(16): clip('n', -3.1 + i * 0.24 + b.rnd(-0.05, 0.05), 2.58 + b.rnd(-0.05, 0.05), b.rnd(0.2, 0.28), b.r.choice([0, 1, 2, 3, 4, 5, 6, 7, 11]), b.rnd(-0.15, 0.15))
clip('e', -0.6, 1.75, 1.1, 10)
for i in range(10): clip('e', -0.6 + b.rnd(-1.3, 1.3), 1.7 + b.rnd(-0.5, 0.6), b.rnd(0.18, 0.28), b.r.choice([0, 1, 2, 3, 4, 5, 8, 11]), b.rnd(-0.2, 0.2))
clip('w', -1.4, 1.8, 0.8, 9); clip('s', 0.75, 2.2, 0.3, 2, 0.05)

# ---- workbench on the east wall
with b.at(3.05, 0, -0.6, -PI / 2):
    pr.table(b, top, leg, 1.4, 0.6, 0.8)
    with b.at(-0.1, 0.8, 0.05, 0.2): G.openbook(b)
    for i in range(4): b.flat(PAPER(), -0.5 + i * 0.25, 0.803 + i * 0.002, g.uniform(-0.1, 0.1), 0.22, 0.28, cell(i), g.uniform(-0.4, 0.4))
    with b.at(0.45, 0.8, -0.1): G.books(b, g, 6)
    with b.at(0.2, 0.8, -0.15, 0.1): G.pile(b, g, 2, 0.36, ['tuner', 'deck', 'modem'])
    with b.at(0.3, 0.8, 0.15, 0.5): G.disks(b, g, 6)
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
            with b.at(0.4, y + 0.015, 0.05): G.shelfrow(b, g, 0.9, 0.3, 0.2)
            with b.at(-0.72, y + 0.015, 0.05): G.shelfrow(b, g, 0.3, 0.28, 0.2, 0)
        elif j == 0:
            for i in range(3):
                with b.at(-0.55 + i * 0.55, y + 0.015, 0): pr.cardboard(b, P, 0.45, 0.35, 0.34)
        else:
            if j == 1:
                with b.at(-0.4, y + 0.015, 0.05): G.shelfrow(b, g, 0.9, 0.32, 0.2)
                with b.at(0.3, y + 0.015, 0.05): G.books(b, g, 7)
                with b.at(0.65, y + 0.015, 0.05): G.ream(b, g, 8, 0.2)
            else:
                with b.at(0, y + 0.015, 0.05): G.shelfrow(b, g, 1.7, 0.32, 0.2)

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
with b.at(-1.6, 0, 0.3): G.books(b, g, 7)
for i in range(3):
    with b.at(2.6 + g.uniform(-0.05, 0.05), i * 0.045, 0.6, g.uniform(0, 1)): G.pizza(b)
b.cyl(P['dark'], 0.5, H - 0.03, 0, 0.15, 0.03, 12)
# coat hooks
with b.side(W, 's', 0.6):
    b.box(P['wood'], 0, 1.75, 0.02, 0.6, 0.08, 0.03)
    b.grid(CLOTH('coat', '#1a1c1c'), 8, 8, lambda u, v: ((u - 0.5) * (0.15 + 0.35 * (1 - v) ** 0.5), 0.8 + v * 0.95, 0.08 + 0.05 * math.sin(u * PI) + 0.02 * math.sin(u * 20)), uv=False)

# ---- lived-in clutter
# server rack in the corner between desk and shelf
with b.at(0.92, 0, -2.5):
    for sx in (-0.25, 0.25):
        for sz in (-0.22, 0.22): b.on(P['dark'], sx, 0, sz, 0.03, 1.7, 0.03)
    for y in (0.1, 1.68): b.box(P['dark'], 0, y, 0, 0.53, 0.03, 0.47)
    y = 0.14
    while y < 1.55:
        k = g.choice(['server', 'server', 'server2', 'amp', 'vcr'])
        with b.at(0, y, 0.02): y += G.unit(b, k, 0.46, 0.4, led=g.random() < 0.5) + 0.008
        if g.random() < 0.4: y += 0.06
    for i in range(6): G.wire(b, g, [(0.2 - i * 0.03, 1.4 - i * 0.15, 0.23), (0.3, 1.2 - i * 0.15, 0.3), (0.28, 0.5, 0.28), (0.1 - i * 0.05, 0.01, 0.4)], g.choice(cab), 0.005)
# floor: papers, clothes, a laundry pile, more boxes of hardware
for i in range(22): b.flat(PAPER(), b.rnd(-1.6, 2.4), 0.006 + i * 0.0005, b.rnd(-0.4, 2.2), 0.21, 0.28, cell(b.r.choice([0, 1, 2, 3, 4, 5, 6, 7, 8])), b.rnd(0, 6))
def heap(x, z, m, r=0.3):
    ph = b.rnd(0, 6)
    b.grid(m, 10, 10, lambda u, v: (x + (u - .5) * r * 2, max(0.005, r * 0.5 * (1 - ((u - .5) ** 2 + (v - .5) ** 2) * 4) + 0.03 * math.sin(u * 13 + ph) * math.sin(v * 11)), z + (v - .5) * r * 2), uv=False, flip=True)
heap(-1.5, 0.45, CLOTH('coat', '#1a1c1c'), 0.35); heap(-2.3, 0.95, CLOTH('blanket', '#3c4a44'), 0.3); heap(0.2, 2.3, CLOTH('shirt', '#5a3030'), 0.3)
b.grid(CLOTH('coat', '#1a1c1c'), 6, 6, lambda u, v: (-2.2 + u * 0.5, 0.61 + 0.03 * math.sin(u * 9 + v * 5), 1.0 + v * 0.4), uv=False, flip=True)
for (x, z) in ((3.1, 2.2), (3.1, -1.8)):
    with b.at(x, 0, z, g.uniform(-0.4, 0.4)): G.tower(b, z > 1)
with b.at(2.95, 0.4, 1.0, -1.4): G.crt(b, P, 0.36)
with b.rich(): K.put(b, 'tv2', -0.3, 0.6, 2.5, PI, w=0.5)
with b.cheap(), b.at(-0.3, 0.6, 2.4, PI): pr.tv(b, P, 0.4, SCR(), uv=cell(7))
for (x, z) in ((-0.9, 0.2), (1.4, -1.2), (2.4, 0.4)):
    with b.at(x, 0, z, g.uniform(0, 3)): G.books(b, g, 5)
# Wire shelving crammed with odds and ends, on the west wall behind Neo's shoulder.
def wire_shelf(w, d, h, n):
    ch = P['steel']
    for sx in (-1, 1):
        for sz in (-1, 1): b.rod(ch, (sx * w / 2, 0, sz * d / 2), (sx * w / 2, h, sz * d / 2), 0.012, 6)
    ys = [0.12 + i * (h - 0.2) / (n - 1) for i in range(n)]
    for y in ys:
        for sz in (-1, 1): b.box(ch, 0, y, sz * d / 2, w, 0.025, 0.012, -1)
        for sx in (-1, 1): b.box(ch, sx * w / 2, y, 0, 0.012, 0.025, d, -1)
        for i in range(int(w / 0.06)): b.box(ch, -w / 2 + 0.03 + i * 0.06, y + 0.01, 0, 0.006, 0.006, d, -1, skip='zZ')
    return [y + 0.013 for y in ys]
def stock(ys, w):
    for j, y in enumerate(ys[:-1]):
        x = -w / 2 + 0.15
        while x < w / 2 - 0.12:
            r = g.random()
            with b.at(x, y, g.uniform(-0.03, 0.03), g.uniform(-0.15, 0.15)):
                if r < 0.25: G.books(b, g, g.randint(2, 6), 0.18, 0.22); x += 0.24
                elif r < 0.45: G.shelfrow(b, g, 0.24, 0.24, 0.18); x += 0.28
                elif r < 0.65: G.pile(b, g, 2, 0.3, ['deck', 'tuner', 'modem', 'scope']); x += 0.26
                elif r < 0.78: G.jewels(b, g, g.randint(5, 12)); x += 0.18
                elif r < 0.9: pr.cardboard(b, P, 0.24, 0.2, 0.24); x += 0.28
                else: pr.can(b, P['steel']); x += 0.12
with b.at(-3.18, 0, -0.28, PI / 2): stock(wire_shelf(0.86, 0.36, 1.95, 6), 0.86)
# and a second run of shelves over the dresser
for y in (1.42, 1.74, 2.06):
    b.box(top, -2.1, y, 2.66, 2.2, 0.025, 0.26)
    for o in (-0.9, 0, 0.9): b.box(leg, -2.1 + o, y - 0.08, 2.72, 0.02, 0.14, 0.14)
    with b.at(-2.1, 0, 2.66, PI): stock([y + 0.0125, 0], 2.2)
# red string between clippings
pts = [(-1.6 + i * 0.4, 1.4 + b.rnd(0, 0.7)) for i in range(6)]
with b.side(W, 'e', -0.6):
    for (a, c), (d, e) in zip(pts, pts[1:]): b.rod(P['red'], (a, c, 0.02), (d, e, 0.02), 0.003, 3)
for i in range(14): clip('w', -1.8 + b.rnd(-0.8, 0.8), 1.9 + b.rnd(-0.6, 0.6), b.rnd(0.16, 0.26), b.r.choice([0, 1, 2, 3, 4, 5, 6, 11]), b.rnd(-0.2, 0.2))
for i in range(8): clip('n', 0.9 + b.rnd(-0.3, 0.3), 2.2 + b.rnd(-0.3, 0.3), 0.22, b.r.randrange(6), b.rnd(-0.2, 0.2))
clip('n', 2.2, 2.5, 0.5, 3, 0.04); clip('s', -0.3, 1.6, 0.7, 13)
# exposed pipes
b.rod(P['rust'], (3.3, 0, 2.7), (3.3, H, 2.7), 0.04, 8); b.rod(P['rust'], (3.3, H - 0.15, 2.7), (-3.3, H - 0.15, 2.7), 0.03, 6)
# bench lamp
with b.rich(): K.put(b, 'lamp', 3.2, 0.8, -1.15, -1.9, h=0.6); K.put(b, 'boombox', 2.5, 2.095, -2.6, 0.1, w=0.55); K.put(b, 'tape', 3.0, 0.8, -0.05, 0.4, h=0.14, rx=-PI / 2)
with b.cheap(), b.at(3.15, 0.8, -1.1, -1.6): pr.desk_lamp(b, P)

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
with b.side(W, 's', -0.4): decal(b, 'damp', 0, 2.4, 0.004, 1.0, 0.7)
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
S.keep(1.4, 2.0, 0.7).keep(1.6, -1.2, 0.6).keep(-1.15, 1.75, 0.6).keep(3.1, 2.2, 0.35).keep(3.1, -1.8, 0.35).keep(-3.15, -0.3, 0.6).keep(2.6, 0.6, 0.35).keep(-3.25, 0.9, 0.5).keep(-0.9, 0.2, 0.25).keep(1.4, -1.2, 0.25).keep(2.4, 0.4, 0.25)
with b.extra(2):
    S.fill('home', 26, x0 + 0.05, z0 + 0.05, x1 - 0.05, z1 - 0.05, edge=1.0)
    S.fill([('box', 2), ('books', 1), ('gear', 1)], 2, 1.4, -2.72, 2.1, -2.44, 2.095, loose=True)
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
        # A plain slab door in worn varnish, with a peephole, a deadbolt and brass numerals.
        dm = L('wood_dark', 'door101', tint='#4a3a2c', rough=0.5)
        pr.door_leaf(b, dm, P['brass'], 1.1, 2.15, panels=False)
        b.text(M('numeral', '#b09a60', 0.35, 0.6), '101', 0.84, 1.56, -0.027, 0.11, 0.008, PI, spacing=1.3)
        with b.at(0.84, 1.72, -0.022, rx=-PI / 2): b.lathe(P['brass'], [(0.02, 0), (0.02, 0.006), (0.012, 0.01), (0.001, 0.01)], n=14); b.cyl(P['black'], 0, 0.01, 0, 0.007, 0.001, 10)
        with b.at(1.02, 1.25, -0.022, rx=-PI / 2): b.cyl(P['brass'], 0, 0, 0, 0.03, 0.012, 14)
        for i in range(3): b.box(P['brass'], 1.0, 1.2 + i * 0.18, 0.035, 0.06, 0.08, 0.03)
        b.box(P['brass'], 0.95, 1.42, 0.028, 0.12, 0.03, 0.012)
with b.group('chair'): pr.office_chair(b, P)
with b.group('book'):
    cov = M('bookcloth', '#26382c', 0.75); gm = G.mat(); from gearlayout import uv as guv
    b.bx(cov, -0.1, 0, -0.13, 0.1, 0.006, 0.13)
    X0, X1, Z0, Z1, a, c, d, e, y0, y1 = -0.095, 0.095, -0.125, 0.125, -0.07, 0.07, -0.09, 0.09, 0.006, 0.05
    # The printed top page with the hollow cut out of it.
    pu = lambda x, z: ((x - X0) / (X1 - X0), (z - Z0) / (Z1 - Z0))
    for (p0, q0, p1, q1) in ((X0, Z0, X1, d), (X0, e, X1, Z1), (X0, d, a, e), (c, d, X1, e)):
        b.flat(gm, (p0 + p1) / 2, y1, (q0 + q1) / 2, p1 - p0, q1 - q0, guv('page', (*pu(p0, q0), *pu(p1, q1)), 0))
    ed = guv('edges'); u0, v0, u1, v1 = ed
    def edge(A, B_, lo=y0, hi=y1):
        b.add(gm, [(A[0], lo, A[1]), (B_[0], lo, B_[1]), (B_[0], hi, B_[1]), (A[0], hi, A[1])], [(0, 1, 2, 3)], False, [(u0, v0), (u0, v1), (u1, v1), (u1, v0)])
    edge((X0, Z1), (X1, Z1)); edge((X1, Z0), (X0, Z0)); edge((X1, Z1), (X1, Z0))
    edge((c, e), (a, e), 0.012); edge((a, d), (c, d), 0.012); edge((a, e), (a, d), 0.012); edge((c, d), (c, e), 0.012)
    b.flat(gm, 0, 0.012, 0, c - a, e - d, guv('page', (0.2, 0.2, 0.8, 0.8)))
    b.bx(M('cash', '#7a8a70', 0.9), -0.064, 0.012, -0.075, -0.004, 0.034, 0.07); b.flat(SURF('cashface', 'cash'), -0.034, 0.0345, -0.0025, 0.145, 0.06, yaw=PI / 2)
    b.box(M('band', '#8a6a40', 0.7), -0.034, 0.0235, 0.0, 0.062, 0.0235, 0.004)
    for i in range(4):
        with b.at(0.034, 0.013 + i * 0.006, 0.04 - i * 0.028, i * 0.3 - 0.4, rx=0.08 * i):
            G.block(b, 0, 0, 0, 0.056, 0.005, 0.06, 'black', top=guv('disk0', (0, 0, 1, 0.5)))
    b.bx(cov, -0.106, 0, -0.13, -0.1, 0.056, 0.13)
    with b.group('book_lid', (-0.1, 0.05, 0), parent='book'):
        b.bx(cov, 0, 0, -0.13, 0.2, 0.006, 0.13); b.flat(SURF('bookcover', 'book'), 0.1, 0.0065, 0, 0.2, 0.26)
        b.bx(M('pages', '#b0a890', 0.9), 0.005, -0.004, -0.125, 0.195, 0, 0.125, skip='yY')
        u0, v0, u1, v1 = guv('page'); b.add(gm, [(0.195, -0.004, 0.125), (0.005, -0.004, 0.125), (0.005, -0.004, -0.125), (0.195, -0.004, -0.125)], [(0, 1, 2, 3)], False, [(u0, v0), (u1, v0), (u1, v1), (u0, v1)])
with b.group('phone'):
    pg = M('phonegreen', '#1e3a30', 0.35); pr.desk_phone(b, pg, P, False)
    b.box(E('phoneled', '#ff3020', 2), 0.08, 0.085, -0.07, 0.012, 0.008, 0.012)
    with b.group('phone_rx', (0, 0, 0), parent='phone'): pr.receiver_(b, pg)
with b.group('clock'):
    b.rbox(P['black'], 0, 0.04, 0, 0.24, 0.08, 0.14, 0.015, 2); b.box(P['grey'], 0, 0.082, 0.02, 0.12, 0.008, 0.03)
b.export('apartment')
