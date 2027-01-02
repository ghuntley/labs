"""Byron's world: a 1930s bulb works at bulb scale, opening onto the night grid of a continent."""
import sys, os; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../kit'))
from land import *
from works import *
import cv2

s = Set('grid'); R = s.R
s.hall(density=6, cell=0.6); s.volcell = 1.8; s.vol = (-16, 0, -16, 16, 13, 14); s.trimax = 100000; s.spp = 96; s.own = 14
CU = metal('#c87a4c', 0.32); PORC = ceramic('#d6cebc'); PORC2 = ceramic('#6e3c26'); BAK = Mat('worn', '#2c1a12', 0.28); SLATE = Mat('slate', '#6a6e70', 0.4)
STEEL = painted('#3c464a', 0.55); GREEN = painted('#2f4a3e', 0.5); BRICKW = Mat('dbrick', '#b8a898', sc=1.6); OXIDE = painted('#6a2a20', 0.5)
AMBER = '#ffb060'; COLD = '#6c8cd0'

K = 2.6   # Byron's scale in this set
CAM, AT, FOV = (0, 6.0, 18), (0, 5.6, -2), 55
# sockets laid out in the frame of the fixed camera: (screen x, screen y, z)
FRAME = [(-0.58, -0.34, 4), (-0.34, -0.06, 1), (-0.12, -0.40, 5), (0.12, -0.10, 1.5), (0.38, -0.38, 4.5), (0.60, -0.14, 1),
         (0.38, 0.24, -4), (0.0, 0.26, -5), (-0.38, 0.28, -4), (-0.60, 0.10, -1.5), (0.20, 0.52, -7), (-0.18, 0.56, -8), (0.58, 0.40, -5)]
th = math.tan(math.radians(FOV / 2))
SOCK = []
for (u, v, z) in FRAME:
    d = CAM[2] - z; cy = CAM[1] + (AT[1] - CAM[1]) * d / (CAM[2] - AT[2])
    SOCK.append([round(u * d * th * 16 / 9, 2), round(max(2.2, cy + v * d * th), 2), z])
# the wires between them, which the game follows
D = lambda a, b: math.dist(SOCK[a], SOCK[b])
WIRES = sorted({(min(a, b), max(a, b)) for a in range(len(SOCK)) for k, b in enumerate(sorted((b for b in range(len(SOCK)) if b != a), key=lambda b: D(a, b))) if k < 3 or (k < 4 and D(a, b) < 9.5)})
s.layout(sockets=SOCK, wires=[list(w) for w in WIRES])
s.establish('grid', CAM, AT, FOV)
s['bulbScale'] = K
DROP = 0.36 * K   # socket base below the bulb's centre


def insulator(x, y, z, r=0.5, n=6, mat=PORC, seg=None, axis='y'):
    """A stack of sheds. Returns the length."""
    h = r * 0.62; pr = [(r * 0.42, 0)]
    for i in range(n):
        b = i * h; pr += [(r * 0.45, b + h * 0.12), (r * 0.97, b + h * 0.3), (r, b + h * 0.42), (r * 0.62, b + h * 0.72), (r * 0.45, b + h * 0.92)]
    pr += [(r * 0.42, n * h), (0, n * h)]
    s.lathe(mat, x, y, z, pr, seg or (16 if r > 0.6 else 10), axis=axis, angle=60); return n * h


# ------------------------------------------------------------------ hall
HW, Z0, Z1, H = 21, -30, 44, 24
with s.mode(lmk=0.8): s.floor(Mat('cfloor2', '#a8a8a8', sc=1.5), -HW, Z0, HW, Z1)
for sx in (-1, 1):
    with s.at(sx * HW, 0, (Z0 + Z1) / 2, -sx * PI / 2):
        L = (Z1 - Z0) / 2; hs = [(c, 7, 4.2, 11) for c in np.arange(-L + 4, L - 3, 8)]
        with s.mode(lmk=0.6): s.wallface(BRICKW, -L, L, 0, H, hs, 0.7)
        for c, y0, w, h in hs:
            s.quad(lampglow('#40609a', 0.7), (c - w / 2, y0, -0.7), (w, 0, 0), (0, h, 0))
            for i in range(1, 5): bx(s, STEEL, c - w / 2 + i * w / 5 - 0.05, y0, -0.6, c - w / 2 + i * w / 5 + 0.05, y0 + h, -0.5)
            for j in range(1, 11): bx(s, STEEL, c - w / 2, y0 + j - 0.05, -0.6, c + w / 2, y0 + j + 0.05, -0.5)
            s.box(Mat('bunker3'), c - w / 2 - 0.2, y0 - 0.3, -0.7, c + w / 2 + 0.2, y0, 0.2, 0)
            s.wash((c, y0 + h / 2, 0.5), w, h, (0, -0.5, 1), COLD, 14)
            s.decal('leak', c, y0 - 1.8, 4, 3, a=0.8)
        for c in np.arange(-L, L + 1, 8): s.box(BRICKW, c - 0.7, 0, 0, c + 0.7, H, 0.8, 0, skip='zy')
        s.box(Mat('bunker3'), -L, 0, 0, L, 1.2, 0.3, 0, skip='zy')
        s.pipes((-L, 4.5, 1.0), (L, 4.5, 1.0), 3, 0.14, [GREEN, RUST, CU], 0.4, (0, 1, 0), 6)
    for z in range(Z0 + 4, Z1, 8):
        s.ibeam((sx * 17, 0, z), (sx * 17, 21, z), 1.0, STEEL); s.cb(Mat('bunker3'), sx * 17, 0, z, 1.3, 0.6, 1.3, 0.03)
        s.truss((sx * 17, 21, z), (0, 25.5, z), 1.6, STEEL, 0.09)
        s.beam(STEEL, (sx * 17, 17.5, z), (sx * 13.5, 21, z), 0.3, 0.3, 0)
        s.beam(STEEL, (sx * 17, 13.6, z), (sx * 16, 14.6, z), 0.4, 0.4, 0)
    s.ibeam((sx * 16, 15, Z0), (sx * 16, 15, Z1), 0.9, STEEL); s.truss((sx * 17, 21, Z0), (sx * 17, 21, Z1), 1.6, STEEL, 0.09)
for z in range(Z0 + 4, Z1, 8): s.truss((-17, 21, z), (17, 21, z), 1.6, STEEL, 0.09)
for x in (-12, -6, 0, 6, 12): s.ibeam((x, 25.6 - abs(x) / 17 * 4.5, Z0), (x, 25.6 - abs(x) / 17 * 4.5, Z1), 0.4, STEEL)
for sx in (-1, 1):
    G = np.array([[(sx * HW, 23.5, Z1), (0, 26.5, Z1)], [(sx * HW, 23.5, Z0), (0, 26.5, Z0)]]); m = grid(G)
    s.add(Mat('corr', '#606060', sc=2), m if m.N[0, 1] < 0 else m.flip(), lit='far')
    s.quad(BRICKW, (sx * HW, 23, Z0), (0, 0, Z1 - Z0), (0, 2, 0)) if sx > 0 else s.quad(BRICKW, (sx * HW, 23, Z1), (0, 0, Z0 - Z1), (0, 2, 0))
s.wallq(BRICKW, HW, Z1, -HW, Z1, 0, 27, lit='far')
s.gantry(16, 15.8, -14, painted('#7a6230', 0.6), 3.5, 5); s.gantry(16, 15.8, 12, painted('#7a6230', 0.6), 2, -10)

# ------------------------------------------------------------------ sockets on their stands
anchor = []
for i, (x, y, z) in enumerate(SOCK):
    top = y - DROP
    s.lathe(BAK, x, top - 0.3, z, [(0.12, 0), (0.5, 0.08), (0.56, 0.16), (0.56, 0.26), (0.5, 0.3), (0, 0.3)], 20)
    s.torus(brass(), x, top - 0.1, z, 0.56, 0.03, 20, 4)
    for a in (0.6, 2.5, 4.4): s.cyl(brass(), x + math.cos(a) * 0.56, top - 0.2, z + math.sin(a) * 0.56, 0.06, 0.14, 8)
    anchor.append((x, top - 0.15, z))
    if top < 6.5:
        n = 4; r = 0.34; L = n * r * 0.62
        insulator(x, top - 0.28 - L, z, r, n, PORC2 if i % 2 else PORC)
        hgt = top - 0.28 - L
        if hgt > 0.3:
            s.cyl(GREEN, x, 0, z, 0.13, hgt + 0.05, 10, r2=0.1); s.lathe(GREEN, x, 0, z, [(0.7, 0), (0.7, 0.1), (0.4, 0.2), (0.18, 0.6), (0.13, 0.8)], 14)
            s.cyl(brass(), x, hgt - 0.15, z, 0.17, 0.15, 10)
            s.tube(rubber('#3a1c14'), spline([(x + 0.5, top - 0.2, z), (x + 0.6, top - 1.2, z + 0.1), (x + 0.16, max(0.4, hgt * 0.5), z + 0.05), (x + 0.3, 0.05, z + 0.8), (x + 1.6, 0.04, z + 0.2), (x + 2.5, 0.04, z - 2)], 5), 0.035, 5)
    else:
        # carried on a bracket from a mast behind
        mz = z - 1.6
        s.truss((x, 0, mz), (x, top - 0.2, mz), 0.8, STEEL, 0.05); s.cb(Mat('bunker3'), x, 0, mz, 1.2, 0.5, 1.2, 0.03)
        s.beam(STEEL, (x, top - 0.4, mz - 0.3), (x, top - 0.4, z + 0.1), 0.16, 0.2, 0); s.beam(STEEL, (x, top - 1.8, mz), (x, top - 0.45, z - 0.2), 0.1, 0.1, 0)
        insulator(x, top - 0.3, mz - 0.1, 0.2, 3, PORC2, 10)
for a, b in WIRES:
    A_, B_ = A(anchor[a]), A(anchor[b]); L = np.linalg.norm(B_ - A_)
    s.cable(rubber('#2a201a', 0.6), A_, B_, 0.06 * L, 0.03, 12)
s['anchors'] = [r3(a) for a in anchor]

# ------------------------------------------------------------------ production lines
def conveyor(z, y=1.0, x0=-20, x1=20, on=0.6, step=1.1, k=0.9):
    s.box(rubber('#1c1c1c'), x0, y - 0.1, z - 0.7, x1, y, z + 0.7, 0)
    for o in (-0.78, 0.78):
        s.box(GREEN, x0, y - 0.4, z + o - 0.07, x1, y + 0.1, z + o + 0.07, 0.02)
        for x in np.arange(x0 + 0.5, x1, 1.5): s.cyl(steel(), x, y - 0.15, z + o + (0.07 if o > 0 else -0.12), 0.09, 0.05, 8, axis='z')
    for x in np.arange(x0 + 1, x1, 4):
        for o in (-0.7, 0.7): s.cb(GREEN, x, 0, z + o, 0.16, y - 0.4, 0.16, 0)
        s.beam(GREEN, (x, 0.2, z - 0.7), (x, y - 0.45, z + 0.7), 0.08, 0.08, 0)
    for x in np.arange(x0 + 0.5, x1, step):
        s.cyl(BAK, x, y, z, 0.2 * k, 0.12, 8)
        s.put('bigbulb' if R.random() < on else 'bigbulboff', x, y + 0.1, z, R.uniform(0, 6), k, inst=True, nocast=True)
    s.strip((x0 + 2, y + 1.6, z), (x1 - 2, y + 1.6, z), AMBER, 160 * on, rad=0.5)


conveyor(-15, 1.3, on=0.75); conveyor(-19.5, 2.8, on=0.6, step=1.3); conveyor(-24, 4.4, on=0.8, step=1.5, k=1.1)
# overhead carousel of bulbs
for (z, y) in ((-17, 12.5), (-23, 9.5)):
    s.ibeam((-20, y + 2.0, z), (20, y + 2.0, z), 0.4, STEEL)
    for x in np.arange(-19, 19, 1.6):
        s.rod(iron(), (x, y + 1.8, z), (x, y + 1.2, z), 0.02, 3, caps=False); s.cyl(BAK, x, y + 1.1, z, 0.2, 0.25, 8)
        s.put('bigbulb' if R.random() < 0.7 else 'bigbulboff', x, y + 1.12, z, 0, 1.1, rx=PI, inst=True, nocast=True)
    for x in (-14, -5, 5, 14): s.rod(iron(), (x, y + 2.2, z), (x, 21, z), 0.04, 4)
    s.strip((-18, y - 0.6, z + 0.5), (18, y - 0.6, z + 0.5), AMBER, 140, rad=0.5)

# ageing racks: rows of bulbs burning on test
def rack(x, z, ry, w=8, rows=5):
    with s.at(x, 0, z, ry):
        s.box(BAK, -w / 2, 0.8, -0.3, w / 2, 1.2 + rows * 1.5, -0.1, 0.02)
        for o in (-w / 2, 0, w / 2): s.cb(STEEL, o, 0, -0.2, 0.2, 1.4 + rows * 1.5, 0.3, 0)
        for j in range(rows):
            y = 1.1 + j * 1.5; s.box(GREEN, -w / 2, y - 0.12, -0.1, w / 2, y, 0.7, 0); s.box(CU, -w / 2, y + 0.5, -0.1, w / 2, y + 0.62, -0.05, 0)
            for i in range(int(w / 1.0)):
                px = -w / 2 + 0.5 + i; s.cyl(PORC, px, y, 0.35, 0.16, 0.12, 8)
                s.put('bigbulb' if R.random() < 0.72 else 'bigbulboff', px, y + 0.1, 0.35, 0, 0.85, inst=True, nocast=True)
        s.wash((0, 1 + rows * 0.75, 1.4), w, rows * 1.5, (0, 0, 1), AMBER, 30)
        s.sign(R.choice(['LIFE TEST', 'BURN-IN', 'LINE 7']), 0, 1.9 + rows * 1.5, 0.8, fg='#e8dcc0', bg='#1c2a24', e=0.6, d=0.1, f='cond')


rack(-18.5, -2, PI / 2, 9, 5); rack(18.5, 6, -PI / 2, 9, 5); rack(18.5, -18, -PI / 2, 8, 6)

# ------------------------------------------------------------------ colossal switchgear
def stack_(x, z, n=10, r=1.2, mat=PORC2):
    s.cb(Mat('bunker3'), x, 0, z, r * 2.8, 1.0, r * 2.8, 0.05); s.cyl(GREEN, x, 1.0, z, r * 0.8, 0.5, 16)
    top = 1.5 + insulator(x, 1.5, z, r, n, mat, 18)
    s.cyl(steel(), x, top, z, r * 0.5, 0.4, 16); s.ball(CU, x, top + 0.9 * r, z, 0.75 * r, 20); s.torus(CU, x, top + 0.3, z, r * 1.15, 0.16 * r, 28, 8)
    for a in range(4): s.rod(CU, (x, top + 0.3, z), (x + math.cos(a * 1.57) * r * 1.1, top + 0.3, z + math.sin(a * 1.57) * r * 1.1), 0.06, 5)
    return (x, top + 0.9 * r, z)


tops = [stack_(-15, 9, 9, 1.1), stack_(-14.5, -12, 11, 1.2, PORC), stack_(15.5, -9, 11, 1.2), stack_(15, -1.5, 8, 1.0, PORC)]
s['arcs'] = [[r3(tops[2]), r3(tops[3])], [r3(tops[0]), r3(tops[1])]]
for sx in (-1, 1):
    for o in (-0.6, 0, 0.6): s.box(CU, sx * 15.5 + o - 0.06, 12.2, -26, sx * 15.5 + o + 0.06, 12.8, 14, 0)
    for z in (-22, -10, 2, 10):
        s.beam(STEEL, (sx * 14.5, 14, z), (sx * 17, 14, z), 0.25, 0.3, 0)
        for o in (-0.6, 0, 0.6): insulator(sx * 15.5 + o, 13.9, z, 0.3, 5, PORC2, 6, axis='-y')


def transformer(x, z, ry=0.0):
    with s.at(x, 0, z, ry):
        s.cb(Mat('bunker3'), 0, 0, 0, 7, 0.5, 5, 0.03); s.cb(GREEN, 0, 0.5, 0, 5, 5, 3.2, 0.12); s.cb(GREEN, 0, 5.5, 0, 5.3, 0.25, 3.5, 0.04)
        for i in range(14):
            for sz in (-1, 1): s.cb(GREEN, -2.3 + i * 0.354, 1.0, sz * 2.0, 0.1, 4.0, 0.8, 0)
        for y in (1.3, 4.7):
            for sz in (-1, 1): s.rod(GREEN, (-2.4, y, sz * 1.75), (2.4, y, sz * 1.75), 0.12, 8)
        s.cyl(GREEN, -2.2, 7.0, -1.3, 0.7, 4.4, 16, axis='x')
        for o in (-1.5, 1.5): s.cb(STEEL, o, 5.7, -1.3, 0.15, 0.8, 0.6, 0)
        for i in (-1.6, 0, 1.6):
            L = insulator(i, 5.75, 0.7, 0.42, 8, PORC2, 12); s.ball(brass(), i, 5.9 + L, 0.7, 0.2, 10)
            s.cable(CU, (i, 6.0 + L, 0.7), (i * 1.8, 21, -4), 0.8, 0.04, 10)
        with s.at(0, 0, 2.42): s.sign('DANGER  HIGH TENSION', 0, 3, 0.7, fg='#f0e8d0', bg='#8a1c14', e=0, d=0.04, f='cond')


transformer(-11, -27.5); transformer(11.5, -27.5)


def board(x, z, ry, w=6, h=5.5):
    """Slate switchboard with meters and knife switches."""
    with s.at(x, 0.8, z, ry):
        s.box(SLATE, -w / 2, 0, -0.25, w / 2, h, 0, 0.03); s.rectframe(Mat('dwood'), 0, h / 2, w, h, 0.25, 0.2, -0.1)
        s.box(Mat('dwood'), -w / 2 - 0.4, h + 0.2, -0.4, w / 2 + 0.4, h + 0.5, 0.3, 0.04)
        for sx in (-1, 1): s.cb(STEEL, sx * (w / 2 - 0.5), -0.8, -0.1, 0.25, 0.8, 0.25, 0); s.beam(STEEL, (sx * (w / 2 - 0.5), 3, -0.25), (sx * (w / 2 - 0.5), -0.8, -2.2), 0.15, 0.15, 0)
        n = int(w / 1.5)
        for i in range(n):
            c = -w / 2 + (i + 0.5) * w / n
            for j in range(2):
                y = h - 0.9 - j * 1.4; s.cyl(BAK, c, y, 0, 0.6, 0.22, 20, axis='z'); s.torus(brass(), c, y, 0.22, 0.55, 0.06, 20, 5, axis='z')
                m = cap(circle(0.52, 20)); u0, v0, u1, v1 = art.sub(R.randrange(16)); m.UV = np.c_[u0 + (m.P[:, 0] / 1.04 + 0.5) * (u1 - u0), v0 + (m.P[:, 1] / 1.04 + 0.5) * (v1 - v0)]
                s.add(art.lit('dials', 0.5, z=1.0), m, T(c, y, 0.23))
            shut = R.random() < 0.6
            for o in (-0.22, 0.22):
                s.cb(CU, c + o, 0.5, 0.1, 0.14, 0.25, 0.2, 0.01); s.cb(CU, c + o, 1.6, 0.1, 0.14, 0.25, 0.2, 0.01)
                s.beam(CU, (c + o, 0.6, 0.2), (c + o, 1.8, 0.25) if shut else (c + o, 1.5, 1.0), 0.05, 0.14, 0)
            e = (1.85, 0.3) if shut else (1.55, 1.05); s.rod(BAK, (c - 0.35, e[0], e[1]), (c + 0.35, e[0], e[1]), 0.08, 8)
            s.cyl(brass(), c, 2.35, 0, 0.14, 0.08, 10, axis='z'); s.ball(lampglow(R.choice(['#ff3020', '#40e060', '#ffb040']), 4), c, 2.35, 0.1, 0.1, 8)
            s.box(brass(), c - 0.3, 0.15, 0, c + 0.3, 0.35, 0.02, 0)
        for o in (-0.3, 0, 0.3): s.box(CU, -w / 2, h + 0.8 + o, -0.3, w / 2, h + 0.95 + o, -0.25, 0)
        s.key((0, h + 2.5, 4), (0, h / 2, 0), 3000, 10, 80)


board(-13.5, 2.5, 0.75, 6); board(13.5, 5, -0.75, 6); board(-14, -6.5, 0.6, 4.5)

# the cartel's sign over the opening
with s.at(0, 0, -28):
    w = s.sign('PHOEBUS', 0, 17.0, 3.2, fg='#ffd8a0', bg='#1a1008', e=2.2, d=0.4, f='deco', i=30)
    s.sign('RATED LIFE  1000 HOURS', 0, 14.4, 1.1, fg='#e8d8b8', bg='#1a1008', e=0.9, d=0.2, f='cond', border=False)
    for sx in (-1, 1): s.rod(iron(), (sx * w * 0.35, 18.6, 0.2), (sx * w * 0.35, 23, 0.2), 0.06)
    for i in range(13):
        a = PI * i / 12; s.beam(brass(), (math.cos(a) * 1.2, 18.7 + math.sin(a) * 0.6, 0.2), (math.cos(a) * (w * 0.45), 18.7 + math.sin(a) * 3.6, 0.2), 0.14, 0.1, 0)
    for sx in (-1, 1): s.truss((sx * 8.5, 0, -0.5), (sx * 8.5, 22, -0.5), 1.4, STEEL, 0.09)
    s.truss((-8.5, 13.0, -0.5), (8.5, 13.0, -0.5), 1.2, STEEL, 0.08)
    s.truss((-HW, 22, -0.5), (HW, 22, -0.5), 1.6, STEEL, 0.09)


# coils and cable drums on the floor
def coil(x, z, r=0.9, h=1.6):
    s.cyl(BAK, x, 0, z, r * 1.25, 0.25, 18); s.cyl(CU, x, 0.25, z, r * 0.95, h, 20, caps='')
    for j in range(int(h / 0.22)): s.torus(CU, x, 0.36 + j * 0.22, z, r, 0.1, 16, 4)
    s.cyl(BAK, x, 0.25 + h, z, r * 1.25, 0.2, 18); insulator(x, 0.45 + h, z, 0.25, 3, PORC, 10)


for (x, z) in ((-4, -3), (5.5, -2.5), (-1, -11.5), (8, -11), (-11, -11)): coil(x, z, R.uniform(0.7, 1.1), R.uniform(1.0, 1.8))
s.spool(9.5, 9, 0.6, 1.2, 1.2); s.spool(-10.5, 10, 2.0, 1.0, 1.0); s.spool(4, -11.5, 1.2, 1.1, 1.1)
for i in range(10): s.floorcables((R.uniform(-14, 14), 0, R.uniform(-10, 8)), (R.uniform(-14, 14), 0, -14), 2, 0.045, ('#151515', '#3a1a14', '#1a2030'))
for (x, z) in ((-17, 14), (17, 15), (-6, -27), (6, -27.5)): s.crates(x, z, 5, ('wcrate', 'wcrate2'))
for i in range(14): s.fdecal(R.choice(['oil', 'stain', 'scorch', 'dirt']), R.uniform(-15, 15), R.uniform(-12, 12), R.uniform(2, 5), ry=R.uniform(0, 6), a=0.7)
for x in (-12.5, 12.5): s.floor(paint('#a08030', 0.7), x - 0.1, -13, x + 0.1, 14, 0.01)
s.put('generator', -6, 0, -12, 0.3, 2.5); s.put('compressor', 13, 0, -13, -0.5, 2.2)

# ------------------------------------------------------------------ the grid beyond
def continent():
    """R: city lights, G: trunk lines, B: phase along the lines."""
    S = 2048; r = np.random.default_rng(11); city = np.zeros((S, S), np.float32); line = np.zeros((S, S), np.float32); ph = np.zeros((S, S), np.float32)
    land = cv2.resize(pnoise(512, 3, 21, 6), (S, S), interpolation=cv2.INTER_CUBIC); fine = cv2.resize(pnoise(512, 24, 5, 4), (S, S))
    C = []
    while len(C) < 170:
        x, y = r.uniform(40, S - 40, 2)
        if land[int(y), int(x)] > 0.46: C.append((x, y, r.random() ** 4))
    C = np.array(C)
    seen = set()
    for i, (x, y, k) in enumerate(C):
        d = np.hypot(C[:, 0] - x, C[:, 1] - y)
        for j in np.argsort(d)[1:4 + int(k * 4)]:
            if (min(i, j), max(i, j)) in seen or d[j] > 420: continue
            seen.add((min(i, j), max(i, j))); a, b = C[j, :2]; n = max(4, int(d[j] / 12)); t = np.linspace(0, 1, n)
            off = np.cumsum(r.normal(0, 1.5, n)); off -= np.linspace(off[0], off[-1], n)
            nx, ny = -(b - y) / d[j], (a - x) / d[j]; P = np.c_[x + (a - x) * t + nx * off, y + (b - y) * t + ny * off]
            w = 0.35 + 0.65 * max(k, C[j, 2]); o = r.random()
            for q in range(n - 1):
                p0, p1 = tuple(P[q].astype(int)), tuple(P[q + 1].astype(int))
                cv2.line(line, p0, p1, float(w), 2 if w > 0.7 else 1, cv2.LINE_AA); cv2.line(ph, p0, p1, float((o + t[q] * d[j] / 300) % 1), 4)
                if r.random() < 0.3: cv2.circle(city, p0, 1, 0.5, -1)
    for (x, y, k) in C:
        sp = 5 + 45 * k; n = int(60 + 2500 * k)
        ang = r.uniform(0, TAU, 7); pick = ang[r.integers(0, 7, n)] + r.normal(0, 0.25, n); rad = np.abs(r.normal(0, sp, n)) * 1.3
        px = (x + np.cos(pick) * rad + r.normal(0, sp * 0.25, n)).astype(int).clip(0, S - 1); py = (y + np.sin(pick) * rad + r.normal(0, sp * 0.25, n)).astype(int).clip(0, S - 1)
        np.add.at(city, (py, px), r.uniform(0.3, 1.0, n).astype(np.float32))
        cv2.circle(city, (int(x), int(y)), int(2 + 6 * k), 1.0, -1, cv2.LINE_AA)
    scat = (r.random((S, S)) > 0.9985) & (land > 0.5) & (fine > 0.5); city += scat * 0.6
    city = np.clip(city, 0, 1); glow_ = cv2.GaussianBlur(city, (0, 0), 10) * 2.5 + cv2.GaussianBlur(city, (0, 0), 2) * 0.8
    img = np.stack([np.clip(city + glow_, 0, 1), np.clip(line + cv2.GaussianBlur(line, (0, 0), 3), 0, 1), ph], -1)
    save_img(img.astype(np.float32), f'{ASSETS}/sets/grid/extra/continent.webp', 88)


if len(sys.argv) > 1: continent()


def pylon(x, z, h=40, y=-30):
    m = Mat('paint', '#1a1e26', 0.8); out = []
    with s.at(x, y, z):
        wd = lambda t: 5 - 4.2 * min(1, t / 0.8)
        for a in (-1, 1):
            for b in (-1, 1): s.beam(m, (a * 5, 0, b * 5), (a * 0.8, h * 0.8, b * 0.8), 0.45, bev=0); s.beam(m, (a * 0.8, h * 0.8, b * 0.8), (0, h, 0), 0.35, bev=0)
        for k in range(8):
            t0, t1 = k / 10, (k + 1) / 10; w0, w1 = wd(t0), wd(t1)
            for f in (-1, 1):
                s.beam(m, (-w0, h * t0, f * w0), (w1, h * t1, f * w1), 0.22, bev=0); s.beam(m, (w0, h * t0, f * w0), (-w1, h * t1, f * w1), 0.22, bev=0)
                s.beam(m, (f * w0, h * t0, -w0), (f * w1, h * t1, w1), 0.22, bev=0)
        for k, t in enumerate((0.62, 0.78)):
            w = 10 - k * 3; s.beam(m, (-w, h * t, 0), (w, h * t, 0), 0.6, bev=0)
            for f in (-1, 1): s.beam(m, (f * w, h * t, 0), (0, h * t + 3, 0), 0.3, bev=0); out.append((x + f * w, y + h * t - 1.5, z))
        s.ball(lampglow('#ff2010', 5), 0, h, 0, 0.5, 6)
    return out


with s.mode(lit='far'):
    for grp in ([(-34 - i * 16, -60 - i * 45) for i in range(5)], [(36 + i * 20, -65 - i * 45) for i in range(5)], [(4 + i * 3, -90 - i * 50) for i in range(4)]):
        T_ = [pylon(x, z, 48) for x, z in grp]
        for a, b in zip(T_, T_[1:]):
            for p, q in zip(a, b): s.cable(lampglow('#ffb060', 1.4), p, q, 4, 0.08, 10)
    s.wallq(Mat('bunker3'), HW, Z0, -HW, Z0, -30, 0)
s.railing(STEEL, [(-HW, Z0 + 0.3), (HW, Z0 + 0.3)], 1.3, 0, 3)
s['beyond'] = dict(y=-30, z=Z0)

# ------------------------------------------------------------------ light
for (x, z) in ((-8, 3), (8, 3), (0, -5), (-9, -11), (10, -11)):
    with s.at(x, 15, z, sc=3): s.cagelamp(0, 0, 0, 2, 2800, 0)
    s.spot((x, 14.3, z), (0, -1, 0), 2800, 70 * LK, 95, 45, rng=40, rad=0.3, live=True)
s.key((-15, 14, 12), (0, 4, -2), COLD, 60, 70, live=True); s.key((15, 12, 10), (0, 4, -4), '#ff9a50', 45, 70)
s.key((0, 10, -40), (0, 6, 0), '#ffb070', 80, 60, live=True)
s.fill(0, 7, 8, '#8090c0', 12, 25); s.fill(0, 8, -10, '#c09070', 8, 20)
s.probe(0, 5, 4, (-HW, 0, Z0, HW, H, Z1))
s.env['amb'] = (0.01, 0.012, 0.02); s.xk = 0.85
s.look(background=[0.008, 0.012, 0.025], fog=dict(color=[0.02, 0.024, 0.04], density=0.0035, start=25, max=0.7), grade='tungsten', vignette=0.3, far=3200, bloom=0.25, vol=dict(density=0.012, lights=0.8, ambient=0.08, far=60))
s.opts['cfloor2'] = dict(wet=0.35, puddle=0.25, macro=0.8)
s.weather('dust', 0.5)
s.fx('steam', (-11, 6, -26), scale=2.5); s.fx('steam', (11.5, 6, -26), scale=2.5)

lit = [['lit', i, True] for i in (0, 2, 3, 5, 8, 10)]
s.shot('main', CAM, AT, FOV)
s.shot('lit', CAM, AT, FOV, events=lit)
s.shot('left', (-4, 4.5, 12), (-14, 5, -6), 60, events=lit)
s.shot('right', (4, 3.5, 13), (14, 6, -8), 60)
s.shot('beyond', (0, 12, -4), (0, 2, -120), 60, events=lit)
s.shot('close', (SOCK[2][0] + 1.5, SOCK[2][1] + 0.6, SOCK[2][2] + 5), tuple(SOCK[2]), 45, events=lit)
done(s)
