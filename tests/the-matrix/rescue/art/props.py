"""Loose props: Construct gun racks and display stands, shrouded crew, and the harness of guns under Neo's coat."""
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *

b = B('props')
GUN = P('#141516', 'satin'); GUN2 = P('#222426', 'satin'); WOOD = P('#3a2416', 'satin'); OLIVE = P('#262c1e', 'satin')
FRAME = P('#4a4e50', 'satin'); FRAME2 = P('#303436', 'satin'); BLACK = P('#141516', 'satin'); STRAP = P('#1c1d1e', 'satin')


# ------------------------------------------------------------------ guns, drawn side-on in XY with the muzzle toward +X, origin mid-receiver
def gun(kind, lo=False):
    def bx(x0, y0, x1, y1, d=0.04, m=GUN): b.mm(x0, y0, -d / 2, x1, y1, d / 2, m)
    def sl(pts, d=0.035, m=GUN):
        if lo:
            xs = [p[0] for p in pts]; ys = [p[1] for p in pts]; bx(min(xs), min(ys), max(xs), max(ys), d, m)
        else: b.slab(pts, d, m)
    def tube(x0, x1, y, r, m=GUN2):
        if lo: bx(x0, y - r, x1, y + r, r * 2, m)
        else: b.rod((x0, y, 0), (x1, y, 0), r, m, 6, False)
    grip = lambda x, y=0: sl([(x - 0.02, y), (x + 0.025, y), (x - 0.01, y - 0.11), (x - 0.055, y - 0.1)], 0.03, BLACK)
    if kind == 'rifle':
        bx(-0.14, -0.03, 0.16, 0.045, 0.045); bx(0.16, -0.02, 0.38, 0.04, 0.05, BLACK); tube(0.38, 0.56, 0.012, 0.011)
        sl([(-0.14, 0.03), (-0.42, 0.02), (-0.42, -0.11), (-0.36, -0.11), (-0.14, -0.02)], 0.04, BLACK)
        grip(-0.08, -0.03); sl([(0.02, -0.03), (0.09, -0.03), (0.13, -0.22), (0.06, -0.23)], 0.026, GUN2)
        if not lo:
            bx(-0.1, 0.045, 0.1, 0.06, 0.02); bx(-0.1, 0.06, -0.08, 0.1, 0.02); bx(0.08, 0.06, 0.1, 0.1, 0.02); bx(-0.1, 0.095, 0.1, 0.11, 0.022)
            sl([(0.4, 0.02), (0.45, 0.02), (0.43, 0.11), (0.415, 0.11)], 0.015); tube(0.54, 0.6, 0.012, 0.014, GUN)
            bx(-0.06, -0.065, 0.02, -0.058, 0.012)
    elif kind == 'ak':
        bx(-0.14, -0.03, 0.14, 0.04, 0.04, GUN2); bx(0.14, -0.02, 0.32, 0.035, 0.048, WOOD); tube(0.32, 0.55, 0.01, 0.011, GUN)
        sl([(-0.14, 0.02), (-0.4, -0.01), (-0.4, -0.13), (-0.14, -0.03)], 0.04, WOOD)
        grip(-0.08, -0.03); sl([(0.02, -0.03), (0.09, -0.03), (0.12, -0.14), (0.19, -0.22), (0.14, -0.26), (0.06, -0.16)], 0.028, GUN2)
        if not lo: tube(0.2, 0.4, 0.045, 0.01, GUN); bx(0.5, 0.02, 0.52, 0.07, 0.012)
    elif kind == 'shotgun':
        bx(-0.12, -0.035, 0.1, 0.04, 0.045); tube(0.1, 0.62, 0.022, 0.014); tube(0.1, 0.55, -0.012, 0.013)
        bx(0.24, -0.04, 0.42, 0.01, 0.05, BLACK)
        sl([(-0.12, 0.03), (-0.44, -0.01), (-0.44, -0.14), (-0.18, -0.04), (-0.12, -0.03)], 0.042, BLACK)
        if not lo: bx(-0.1, -0.07, -0.02, -0.062, 0.012); bx(0.6, 0.035, 0.61, 0.045, 0.008)
    elif kind == 'smg':
        bx(-0.12, -0.03, 0.14, 0.04, 0.045); bx(0.14, -0.025, 0.26, 0.03, 0.05, BLACK); tube(0.26, 0.32, 0.01, 0.012)
        grip(-0.06, -0.03); sl([(0.06, -0.03), (0.1, -0.03), (0.13, -0.2), (0.09, -0.21)], 0.024, GUN2)
        bx(-0.32, 0.0, -0.12, 0.015, 0.03, GUN2); bx(-0.34, -0.09, -0.31, 0.02, 0.04, BLACK)
        if not lo: tube(0.22, 0.25, 0.05, 0.016, GUN); bx(-0.11, 0.04, -0.08, 0.065, 0.03)
    elif kind == 'uzi':
        bx(-0.1, -0.02, 0.12, 0.045, 0.045); tube(0.12, 0.17, 0.01, 0.012)
        bx(-0.02, -0.13, 0.03, -0.02, 0.032, BLACK); bx(-0.012, -0.24, 0.022, -0.13, 0.022, GUN2)
        if not lo: bx(0.03, -0.07, 0.08, -0.062, 0.012); bx(-0.09, 0.045, -0.07, 0.07, 0.02); bx(0.09, 0.045, 0.11, 0.07, 0.02)
    elif kind == 'sniper':
        bx(-0.16, -0.03, 0.4, 0.035, 0.048, OLIVE); tube(0.4, 0.85, 0.015, 0.012, GUN)
        sl([(-0.16, 0.03), (-0.45, 0.03), (-0.45, -0.12), (-0.3, -0.1), (-0.16, -0.03)], 0.045, OLIVE)
        tube(-0.12, 0.2, 0.09, 0.022, GUN); bx(0.0, -0.1, 0.1, -0.03, 0.03)
        if not lo: tube(0.16, 0.24, 0.09, 0.03, GUN); bx(-0.05, 0.035, -0.03, 0.08, 0.02); bx(0.08, 0.035, 0.1, 0.08, 0.02); bx(0.82, 0.0, 0.9, 0.03, 0.035)
    elif kind == 'lmg':
        bx(-0.18, -0.05, 0.2, 0.06, 0.07); bx(0.2, -0.03, 0.4, 0.04, 0.06, BLACK); tube(0.4, 0.7, 0.01, 0.016)
        sl([(-0.18, 0.04), (-0.45, 0.03), (-0.45, -0.12), (-0.18, -0.04)], 0.05, BLACK); grip(-0.1, -0.05)
        bx(0.0, -0.2, 0.16, -0.05, 0.1, OLIVE)
        if not lo: bx(0.1, 0.06, 0.25, 0.075, 0.02); bx(0.1, 0.075, 0.25, 0.11, 0.02, BLACK)
    elif kind == 'pistol':
        bx(-0.05, 0.0, 0.14, 0.035, 0.028, GUN2); sl([(-0.045, 0.0), (0.005, 0.0), (-0.02, -0.11), (-0.07, -0.105)], 0.03, BLACK)
        if not lo: bx(0.0, -0.035, 0.05, -0.028, 0.01)


def crate(x, y, z, w, h, d, m=OLIVE, lo=False):
    b.blk(x, y, z, w, h, d, m, bev=0 if lo else 0.012)
    if not lo:
        b.box(x, y + h * 0.8, z, w + 0.012, 0.02, d + 0.012, m.k(0.8))
        b.box(x, y + h * 0.6, z + d / 2 + 0.005, 0.05, 0.06, 0.012, FRAME2)


# ------------------------------------------------------------------ one 2.4 m bay of shelving, front toward +Z
RW, RH, RD = 2.4, 2.5, 0.55
SHELVES = [0.12, 0.72, 1.3, 1.88, 2.46]


def rack(seed, lo):
    R = random.Random(seed)
    for sx in (-1, 1):
        for sz in (-1, 1): b.blk(sx * (RW / 2 - 0.03), 0, sz * (RD / 2 - 0.02), 0.05, RH, 0.04, FRAME, skip='yY')
        if not lo:
            for y in (0.4, 1.6): b.beam((sx * (RW / 2 - 0.03), y - 0.25, -RD / 2 + 0.03), (sx * (RW / 2 - 0.03), y + 0.25, RD / 2 - 0.03), 0.015, 0.015, FRAME2)
    for i, y in enumerate(SHELVES):
        if i == 2 and seed != 1: continue
        b.box(0, y, 0, RW - 0.02, 0.03, RD, FRAME)
        if not lo: b.box(0, y - 0.03, RD / 2, RW - 0.02, 0.05, 0.015, FRAME2)
    b.box(0, 0.06, 0, RW - 0.1, 0.12, RD - 0.1, FRAME2, skip='yY')
    kinds = ['rifle', 'ak', 'shotgun', 'smg', 'sniper', 'lmg', 'uzi']
    for i, y in enumerate(SHELVES[:4]):
        y += 0.015; mode = (i + seed) % 4
        if i == 1 and seed != 1:
            # long guns standing on their butts across two bays
            k = 'rifle' if seed == 0 else 'shotgun'
            for j in range(11):
                with b.at(-1.0 + j * 0.2, y + 0.45, 0.0, ry=1.1, rz=PI / 2 - 0.06): gun(k, lo)
            b.box(0, y + 0.75, -0.08, RW - 0.1, 0.04, 0.04, FRAME2)
            continue
        if i == 2 and seed != 1: continue
        if mode == 0 or i == 0 and seed % 2:
            x = -RW / 2 + 0.12
            while x < RW / 2 - 0.5:
                w = R.uniform(0.3, 0.55); h = R.uniform(0.2, 0.32)
                crate(x + w / 2, y, 0.02, w, h, 0.36, R.choice([OLIVE, OLIVE, BLACK, GUN2]), lo)
                if R.random() < 0.4: crate(x + w / 2, y + h, 0.0, w * 0.8, 0.14, 0.3, BLACK, lo)
                x += w + 0.06
        elif mode == 1:
            k = R.choice(['smg', 'uzi', 'pistol'])
            n = 8 if k != 'pistol' else 9
            for j in range(n):
                with b.at(-RW / 2 + 0.22 + j * (RW - 0.44) / (n - 1), y + (0.3 if k != 'pistol' else 0.2 + (j % 2) * 0.2), 0.0, rz=PI / 2 if k != 'pistol' else 0.3, sc=0.8 if k == 'smg' else 1.3): gun(k, lo)
        else:
            for j in range(2):
                k = R.choice(kinds[:6]); s = 0.85 if k in ('sniper', 'lmg') else 1
                cx = -0.58 + j * 1.16
                for row in ((0,) if lo else (0, 1)):
                    with b.at(cx + row * 0.08, y + 0.24 + row * 0.12, 0.12 - row * 0.24, ry=0 if R.random() < 0.7 else PI, sc=s): gun(k, lo)
                    if not lo and not row:
                        for o in (-0.25, 0.25): b.blk(cx + o, y, 0.12, 0.02, 0.22, 0.03, FRAME2)
    for j in range(3):
        if R.random() < 0.6: crate(-0.8 + j * 0.8, SHELVES[4] + 0.015, 0, 0.6, 0.22, 0.4, R.choice([OLIVE, BLACK]), lo)


for i in range(3):
    b.part(f'rack{i}', solo=1); rack(i, False)
b.part('racklo', solo=1, noao=1)
R = random.Random(4)
for sx in (-1, 1): b.blk(sx * (RW / 2 - 0.03), 0, 0, 0.05, RH, RD, FRAME, skip='yY')
for y in SHELVES:
    b.box(0, y, 0, RW - 0.02, 0.04, RD, FRAME)
    if y > 2: break
    for j in range(3):
        x = -0.8 + j * 0.8
        if R.random() < 0.4: b.blk(x, y + 0.02, 0, 0.6, 0.3, 0.36, R.choice([OLIVE, BLACK]))
        else:
            b.box(x, y + 0.3, 0.05, 0.72, 0.09, 0.06, GUN); b.box(x - 0.25, y + 0.24, 0.05, 0.2, 0.12, 0.05, GUN); b.box(x + 0.05, y + 0.18, 0.05, 0.07, 0.18, 0.04, GUN)

# ------------------------------------------------------------------ display stand, front toward +Z; the weapon hangs at y 1.35
b.part('stand', solo=1)
b.blk(0, 0, 0, 1.3, 0.08, 0.5, GUN, bev=0.015)
b.blk(0, 0.08, -0.05, 1.1, 0.82, 0.36, GUN2, bev=0.015)
for i in range(3):
    b.box(0, 0.24 + i * 0.24, 0.135, 1.0, 0.2, 0.015, GUN, bev=0.005); b.box(0, 0.28 + i * 0.24, 0.15, 0.24, 0.02, 0.02, FRAME)
b.blk(0, 0.9, -0.03, 1.24, 0.05, 0.46, FRAME, bev=0.01)
b.mm(-0.62, 0.95, -0.24, 0.62, 1.95, -0.2, P('#c8ccca', 'satin'), bev=0.01)
for s in (-1, 1): b.blk(s * 0.62, 0.95, -0.22, 0.04, 1.04, 0.06, GUN)
b.box(0, 1.98, -0.16, 1.28, 0.06, 0.2, GUN, bev=0.01)
for s in (-1, 1): b.rod((s * 0.22, 1.3, -0.2), (s * 0.22, 1.3, -0.02), 0.01, GUN, 6)
for i in range(4): b.blk(-0.4 + i * 0.07, 0.95, 0.05, 0.03, 0.14, 0.06, BLACK)
crate(0.38, 0.95, 0.04, 0.26, 0.14, 0.16)

# ------------------------------------------------------------------ shrouded bodies, head toward -Z
def shroud(seed):
    R = random.Random(seed); ph = [R.uniform(0, 6) for _ in range(6)]
    turn = R.uniform(-0.06, 0.06); arm = R.choice((-1, 1))
    # (z, half width, height) of the body beneath
    prof = [(-1.12, 0.0, 0.0), (-1.0, 0.08, 0.12), (-0.9, 0.11, 0.21), (-0.8, 0.1, 0.2), (-0.72, 0.09, 0.15), (-0.64, 0.24, 0.2), (-0.5, 0.27, 0.25),
            (-0.3, 0.25, 0.24), (-0.1, 0.22, 0.21), (0.1, 0.23, 0.21), (0.3, 0.2, 0.17), (0.5, 0.17, 0.14), (0.7, 0.15, 0.11), (0.82, 0.15, 0.2), (0.9, 0.13, 0.17), (1.0, 0.08, 0.06), (1.1, 0, 0)]
    def at(z):
        for (z0, w0, h0), (z1, w1, h1) in zip(prof, prof[1:]):
            if z <= z1:
                t = max(0, (z - z0) / (z1 - z0)); t = t * t * (3 - 2 * t); return w0 + (w1 - w0) * t, h0 + (h1 - h0) * t
        return 0, 0
    def fn(u, v):
        z = -1.12 + v * 2.24; x = (u - 0.5) * 1.0
        w, h = at(z); h *= 1.15; xc = x - turn * (z + 0.2)
        d = abs(xc)
        # cloth tented over the body, falling steeply then pooling
        core = h * max(0, 1 - (d / (w + 0.02)) ** 2.6) ** 0.55 if w > 0.01 else 0
        fall = h * 0.85 * max(0, 1 - max(0, d - w * 0.75) / 0.16) ** 1.2
        y = max(core, fall)
        if z > 0.25: y -= 0.04 * math.exp(-(xc / 0.05) ** 2) * min(1, (z - 0.25) * 4) * (h / 0.15)
        if -0.55 < z < 0.15 and xc * arm > 0: y += 0.035 * math.exp(-((d - w * 0.8) / 0.05) ** 2)
        edge = min(1, y / 0.1)
        fold = (math.sin(z * 13 + x * 11 + ph[0]) * 0.5 + math.sin(z * 23 - x * 17 + ph[1]) * 0.3 + math.sin(x * 31 + z * 5 + ph[2]) * 0.2)
        rim = max(0, min(1, (0.5 - abs(x)) * 10, (1.12 - abs(z)) * 10))
        y += fold * (0.008 + 0.016 * (1 - edge)) * rim
        # the hem follows the body with an irregular margin
        w2, _ = at(max(-0.95, min(0.92, z)))
        hem = 0.36 + w2 * 0.3 + 0.03 * math.sin(z * 5 + ph[3]) + 0.015 * math.sin(z * 11 + ph[4])
        xx = x * 2 * hem * (1 - 0.3 * max(0, abs(z) - 0.95) / 0.17)
        return (xx, max(0.004, y + 0.01 * rim), z)
    b.grid(26, 52, lambda u, v: fn(u, 1 - v), T('fabric', 0.5, '#a8a498'))
    b.shade(f'shroud{seed}', lambda p, n: 0.5 + 0.5 * min(1, p[1] / 0.2))


for i in range(3):
    b.part(f'shroud{i}', solo=1, noao=1); shroud(i)

# ------------------------------------------------------------------ harness of guns under the coat; origin at the chest socket, +Z forward
b.part('rig', solo=1, noao=1)
def wrap(x, y, o=0.0): return (x, y, -0.13 + math.sqrt(max(0.0, 0.15 ** 2 - (x * 0.85) ** 2)) + o)
for s in (-1, 1):
    pts = [wrap(s * 0.09, y, 0.005) for y in (-0.42, -0.3, -0.15, 0.0, 0.1)] + [(s * 0.1, 0.17, -0.08)]
    for p, q in zip(pts, pts[1:]): b.beam(p, q, 0.04, 0.012, STRAP)
for y in (-0.08, -0.36):
    pts = [wrap(-0.15 + i * 0.05, y, 0.008) for i in range(7)]
    for p, q in zip(pts, pts[1:]): b.beam(p, q, 0.012, 0.04, STRAP)
    b.box(0, y, 0.035, 0.05, 0.05, 0.015, P('#9a9ea0', 'metal'))
GUN = P('#6a6e72', 'metal'); GUN2 = P('#8a8e92', 'metal')
for s in (-1, 1):
    with b.at(s * 0.085, -0.2, 0.05, ry=s * 0.35 + (PI if s < 0 else 0), rz=-PI / 2 + 0.15, sc=0.9): gun('uzi')
    with b.at(s * 0.14, -0.44, 0.01, ry=s * 0.8 + (PI if s < 0 else 0), rz=-PI / 2 + 0.2): gun('pistol')
    for i in range(2):
        x, y, z = wrap(s * (0.04 + i * 0.036), 0.0, 0.02)
        b.box(x, y, z, 0.028, 0.12, 0.025, GUN); b.box(x, y - 0.025, z + 0.004, 0.033, 0.07, 0.03, STRAP)
for i in range(7):
    x, y, z = wrap(-0.12 + i * 0.04, -0.36, 0.025); b.cyl(x, y - 0.03, z, 0.012, 0.06, P('#a02018', 'satin'), 6); b.cyl(x, y - 0.035, z, 0.0125, 0.015, P('#c8a040', 'metal'), 6)

b.finish(ao=dict(dist=0.4, rays=10, k=0.6), bits=16)
