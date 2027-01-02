# python3 ships.py <workdir> <outdir> [names...]
# Every hull, station and fitting in the game. Nose toward -z, y up. Occlusion is baked in Blender.
import sys, os, math
import numpy as np
from multiprocessing import Pool
from cap import *


class Body:
    """A smooth hull through stations (z, half width, half height, y)."""
    def __init__(s, st, n=32, ex=1.0, belly=1.0, k=4):
        s.P = bez(st, k) if k else np.array(st, float); s.n = n; s.ex = ex; s.belly = belly
        s.ang = np.linspace(0, 2 * np.pi, n, endpoint=False)
    def at(s, z): return [np.interp(z, s.P[:, 0], s.P[:, k]) for k in (1, 2, 3)]
    def ring(s, z, a=None, k=1.0, off=(0, 0)):
        a = s.ang if a is None else np.atleast_1d(a); w, h, y = s.at(z); c, sn = np.cos(a), np.sin(a)
        x = np.sign(c) * np.abs(c) ** s.ex * w; yy = np.sign(sn) * np.abs(sn) ** s.ex * h * np.where(sn < 0, s.belly, 1)
        return np.stack([x * k + off[0], yy * k + y + off[1], np.full_like(x, z)], -1)
    def S(s, z, a, k=1.0): return s.ring(z, a, k)[0]
    def skin(s, m, mat='hull', z0=None, z1=None, k=1.0, mats=None, smooth=60):
        zs = [z for z in s.P[:, 0] if (z0 is None or z >= z0) and (z1 is None or z <= z1)]
        return m.loft([s.ring(z, k=k) for z in zs], mat, smooth=smooth, capmat='dark', mats=mats)
    def band(s, m, z, w, mat='grey', k=1.03):
        m.loft([s.ring(z - w, k=0.98), s.ring(z - w * 0.7, k=k), s.ring(z + w * 0.7, k=k), s.ring(z + w, k=0.98)], mat, cap0=False, cap1=False, smooth=40)
    def plate(s, m, z0, z1, a0, a1, mat='hull', k=1.04, nz=4, na=4):
        """An armour scale lying on the hull."""
        zs = np.linspace(z0, z1, nz + 1); A = np.linspace(a0, a1, na + 1); R = []
        for i, z in enumerate(zs):
            kk = k if 0 < i < nz else 1.0 + (k - 1) * 0.3
            R.append(np.concatenate([s.ring(z, A, kk), s.ring(z, A[::-1], 0.97)]))
        return m.loft(R, mat, smooth=35)


def pod(m, c, r, L, mat='hull', flat=1.0, seg=14, wide=1.0, blunt=0.0):
    pr = [(-L, r * blunt), (-L * 0.85, r * max(0.5, blunt)), (-L * 0.5, r * 0.9), (-L * 0.1, r), (L * 0.5, r * 0.92), (L * 0.85, r * 0.6), (L, 0)]
    if blunt: pr = [(-L, 0)] + pr
    return m.lathe(pr, mat, c, 'z', seg, smooth=70, sx=wide, sy=flat)


def torus(m, R, r, mat='hull', c=(0, 0, 0), axis='z', seg=48, k=10, flat=1.0, a0=0, a1=360):
    pr = [(math.sin(t) * r * flat, R + math.cos(t) * r) for t in np.linspace(-math.pi / 2, 1.5 * math.pi, k + 1)]
    return m.lathe(pr, mat, c, axis, seg, a0, a1, smooth=70, capside=True)


def lamp(m, c, size, e=1.0, R=None):
    e0 = m.em; m.em = e; m.blk(c, size, 'lamp', R=R, bottom=True); m.em = e0


def around(m, n, fn, phase=0.0):
    M0 = m.M
    for i in range(n):
        m.M = mul(M0, RT(rot('z', phase + 360 * i / n))); fn(i)
    m.M = M0


def turret(m, p, r, up=1):
    x, y, z = p
    m.cyl((x, y - up * r * 0.5, z), (x, y + up * r * 0.3, z), r, 'grey', seg=10, r1=r * 0.85)
    m.blk((x, y + up * r * 0.55, z), (r * 1.3, r * 0.6, r * 1.6), 'hull', 0.8, R=None if up > 0 else rot('z', 180))
    for s in (-0.3, 0.3): m.cyl((x + s * r, y + up * r * 0.6, z), (x + s * r, y + up * r * 0.6, z - r * 2.2), r * 0.13, 'dark', seg=6)


def truss(m, a, b, w, n, mat='grey', r=None):
    a, b = V(a), V(b); d = norm(b - a); u = norm(np.cross(d, (0, 1, 0) if abs(d[1]) < .9 else (1, 0, 0))); v = np.cross(d, u); r = r or w * 0.12
    C = [(u + v) * w, (u - v) * w, (-u - v) * w, (-u + v) * w]
    for c in C: m.cyl(a + c, b + c, r, mat, seg=5, caps=False)
    l0 = m.lod; m.lod = 1
    for i in range(n):
        p, q = a + (b - a) * i / n, a + (b - a) * (i + 1) / n
        for j in range(4): m.cyl(p + C[j], q + C[(j + 1) % 4], r * 0.7, mat, seg=4, caps=False)
    m.lod = l0


def scatter(m, B, z0, z1, n, size, rng, mats=('hull', 'grey', 'grey', 'dark'), lamps=0.06):
    for i in range(n):
        z = rng.uniform(z0, z1); a = rng.uniform(0, 2 * np.pi); p = B.S(z, a, 0.99); q = B.S(z, a, 1.1) - p
        up = norm(q); fw = V(0, 0, 1); sd = norm(np.cross(up, fw)); fw = np.cross(sd, up)
        R = np.column_stack([sd, up, fw]); s = size * rng.uniform(0.5, 1.5)
        m.lod = 1
        if rng.random() < lamps: lamp(m, p, (s * 0.5, s * 0.4, s * 1.5), rng.uniform(.4, 1), R)
        else: m.blk(p, (s, s * rng.uniform(.3, .8), s * rng.uniform(1, 3)), mats[rng.integers(len(mats))], R=R)
    m.lod = 0


# ------------------------------------------------------------------ human and leased craft
def tug():
    """Paw tug: a steel brick the size of a small warehouse."""
    m = Cap(1); rng = np.random.default_rng(1)
    B = Body([(-150, 50, 34, 0), (-135, 68, 48, 0), (-110, 72, 52, 0), (110, 72, 52, 0), (140, 64, 46, 0), (150, 56, 40, 0)], 32, 0.35, k=2)
    m.vary = 0; m.em = 0.2; B.skin(m, 'hull', smooth=35); m.vary = 0.25
    for z in (-90, -30, 30, 90): B.band(m, z, 7, 'grey', 1.05)
    B.band(m, -122, 6, 'accent', 1.03)
    for sx in (0, math.pi):
        for z in (-82, -22, 38):
            B.plate(m, z, z + 44, sx - 0.5, sx + 0.5, 'grey' if z == -22 else 'hull', 1.06)
    # tractor emitter in the nose
    m.lathe([(-168, 0), (-168, 22), (-160, 34), (-150, 40), (-140, 40)], 'grey', seg=20, mats=['glow', 'dark', 'grey', 'grey'])
    around(m, 4, lambda i: (m.blk((52, 0, -150), (14, 16, 50), 'grey', bottom=True), m.blk((52, 0, -178), (8, 10, 14), 'accent', bottom=True)), 45)
    # cab
    m.blk((0, 58, -60), (56, 18, 60), 'hull', (0.8, 0.75), shift=(0, 6)); lamp(m, (0, 60, -88), (36, 5, 4), 0.8)
    m.city(T(0, 50, 50), 80, 120, 10, 40, 3); m.city(RT(rot('z', 180), (0, -50, 0)), 80, 200, 8, 50, 4)
    for sx in (-1, 1):
        m.cyl((sx * 78, 20, -100), (sx * 78, 20, 120), 9, 'grey', seg=10)
        for z in (-70, 0, 70): m.cyl((sx * 78, 20, z), (sx * 78, 20, z + 8), 11, 'accent', seg=10)
        lamp(m, (sx * 74, -30, -130), (4, 4, 6)); lamp(m, (sx * 74, -30, 120), (4, 4, 6))
        m.engine((sx * 30, 0, 172), 24, 30, 18)
    m.marks = {'radius': 170, 'len': 340, 'emit': [0, 0, -170]}
    return m


def monkey():
    """Monkey Business: engines aft, smelter forward, crew amidships. Five centuries old."""
    m = Cap(2); rng = np.random.default_rng(2)
    # smelter maw
    m.vary = 0.05
    m.lathe([(-150, 0), (-150, 60), (-260, 95), (-330, 110), (-335, 122), (-300, 128), (-200, 112), (-120, 70), (-90, 50)], 'hull', seg=36,
            mats=['glow', 'dark', 'dark', 'grey', 'accent', 'hull', 'hull', 'grey'])
    around(m, 8, lambda i: (m.blk((118, 0, -250), (22, 16, 150), 'grey', bottom=True), m.cyl((128, 0, -320), (128, 0, -390), 6, 'dark', seg=8, r1=2)))
    for z in (-300, -250, -200): torus(m, 128 - (z + 300) * 0.16, 5, 'grey', (0, 0, z), seg=36, k=6)
    m.vary = 0.3
    # spine and crew drums
    m.cyl((0, 0, -100), (0, 0, 220), 34, 'grey', seg=20)
    for i, z in enumerate((-60, 20, 100)):
        m.em = 0.9; m.lathe([(z - 34, 34), (z - 28, 62), (z + 28, 62), (z + 34, 34)], 'hull' if i != 1 else 'accent', seg=24, smooth=30); m.em = 0.3
        torus(m, 63, 3, 'dark', (0, 0, z), seg=24, k=5)
    m.blk((0, 78, 10), (50, 40, 90), 'hull', (0.8, 0.8)); lamp(m, (0, 86, -33), (34, 6, 6))
    m.cyl((10, 95, 30), (10, 150, 40), 2, 'grey', seg=6); m.sphere((10, 150, 40), 5, 'lamp', 8, 4)
    # tanks and ore hoppers
    st = len(m.parts)
    for z in (-50, 60):
        m.sphere((105, -10, z), 42, 'hull', 20, 10); torus(m, 42, 3, 'grey', (105, -10, z), 'y', 20, 5)
        m.cyl((55, -10, z), (70, -10, z), 10, 'grey', seg=8)
    m.tube(bez([(90, 30, -180), (120, 50, -100), (110, 45, 60), (70, 30, 180)], 5), 6, 'accent', 8)
    m.mirror_x(st)
    for z in (-40, 40, 120): m.blk((0, -80, z), (70, 50, 64), 'grey' if z == 40 else 'hull', 0.8, R=rot('z', 180), bottom=True)
    # drive block
    m.vary = 0.1
    m.lathe([(150, 34), (180, 80), (200, 92), (290, 92), (310, 80), (310, 0)], 'hull', seg=28, mats=['grey', 'grey', 'hull', 'grey', 'dark'], smooth=30)
    for z in (220, 245, 270): torus(m, 93, 4, 'accent' if z == 245 else 'grey', (0, 0, z), seg=28, k=5)
    for i in range(3):
        a = i * 2.094 + 1.57; m.engine((math.cos(a) * 44, math.sin(a) * 44, 350), 30, 50, 18)
    B = Body([(200, 92, 92, 0), (290, 92, 92, 0)], k=0); scatter(m, B, 205, 285, 60, 8, rng)
    B = Body([(-90, 62, 62, 0), (130, 62, 62, 0)], k=0); scatter(m, B, -85, 125, 70, 7, rng)
    m.marks = {'radius': 380, 'len': 740, 'emit': [0, 0, -300]}
    return m


def fighter(tub=False):
    """A gun with a ship wrapped around it. The Tub wears a riveted-on two-seat cockpit."""
    m = Cap(3 if tub else 4); rng = np.random.default_rng(3)
    # spinal gun
    m.vary = 0.05
    m.lathe([(-260, 0), (-260, 7), (-268, 9), (-268, 14), (-250, 14), (-245, 11), (-120, 13), (-100, 22), (120, 24), (150, 18), (150, 0)], 'grey', seg=16,
            mats=['glow', 'dark', 'dark', 'grey', 'grey', 'dark', 'grey', 'grey', 'grey', 'dark'], smooth=40)
    for z in range(-230, -120, 22): torus(m, 15, 3.5, 'accent' if not tub else 'hull', (0, 0, z), seg=16, k=6)
    B = Body([(-150, 14, 12, 0), (-90, 40, 24, 2), (0, 62, 32, 4), (100, 66, 32, 4), (160, 50, 26, 2)], 24, 0.6, 0.7, k=3)
    m.em = 0.1; B.skin(m, 'dark' if tub else 'hull', smooth=30)
    m.vary = 0.3 if tub else 0.15
    st = len(m.parts)
    # forward mandibles
    m.loft([R3([(20, 8), (34, 6), (34, -6), (20, -8)], -230), R3([(24, 16), (58, 10), (58, -10), (24, -14)], -120), R3([(30, 22), (80, 12), (80, -12), (30, -20)], 20)], 'hull', smooth=25)
    # wing and nacelle
    m.slab([(50, -20), (150, 70), (160, 130), (50, 130)], -5, 6, 'hull', bev=3, top=0.97)
    m.slab([(90, 30), (120, 55), (120, 125), (90, 125)], 5, 8, 'accent', bev=1)
    m.lathe([(20, 0), (20, 10), (50, 22), (140, 24), (160, 20)], 'hull', (150, 0, 0), 'z', 16, mats=['dark', 'hull', 'hull', 'grey'])
    m.fin([(90, 10), (150, 70), (175, 70), (160, 10)], 146, 152, 'grey', bev=1)
    m.mirror_x(st)
    for sx in (-1, 1): m.engine((sx * 150, 0, 178), 19, 30, 16); m.engine((sx * 28, 0, 180), 17, 30, 14)
    if tub:
        # long black chined cockpit grafted on top
        C = Body([(-170, 2, 2, 34), (-120, 16, 10, 38), (-40, 24, 18, 44), (60, 26, 18, 44), (120, 18, 12, 40)], 16, 0.8, 0.6, k=3)
        C.skin(m, 'grey', smooth=50)
        for z in (-95, -55): pod(m, (0, 54 + (z + 95) * 0.12, z), 11, 20, 'dark', 0.7, 12); lamp(m, (0, 58 + (z + 95) * 0.12, z - 12), (10, 3, 4), 0.5)
        for z in range(-60, 110, 14):
            for sx in (-1, 1): m.blk((sx * 27, 36, z), (8, 10, 6), 'accent', bottom=True)
        for i in range(26):
            z = rng.uniform(-100, 140); a = rng.uniform(0, 6.28); p = B.S(z, a, 1.0)
            m.blk(p, (rng.uniform(10, 26), rng.uniform(4, 10), rng.uniform(14, 40)), ['hull', 'accent', 'grey'][i % 3], R=rot('z', math.degrees(a) - 90), bottom=True)
        m.tube(bez([(30, 30, -80), (60, 30, 0), (70, 20, 80), (130, 15, 110)], 5), 3, 'accent', 6)
        m.tube(bez([(-30, 28, -60), (-55, 34, 20), (-60, 25, 120)], 5), 4, 'hull', 6)
    else:
        pod(m, (0, 34, -40), 16, 50, 'dark', 0.7, 14); lamp(m, (0, 38, -78), (12, 3, 6), 0.5)
        B.band(m, 60, 6, 'accent')
    m.marks = {'radius': 230, 'len': 450, 'emit': [0, 0, -268]}
    return m

def tub(): return fighter(True)
def fury(): return fighter(False)


def myrmidon():
    """Emergency rescue shuttle. Strictly for rescue."""
    m = Cap(5); rng = np.random.default_rng(5)
    B = Body([(-200, 20, 14, -4), (-170, 44, 30, 0), (-100, 58, 40, 4), (80, 60, 42, 4), (160, 54, 38, 2), (185, 44, 30, 0)], 28, 0.55, 0.8, k=3)
    m.vary = 0; m.em = 0.5; B.skin(m, 'hull', smooth=45); m.vary = 0.2
    B.band(m, -120, 10, 'accent'); B.band(m, 100, 10, 'accent')
    # breaching collar
    m.lathe([(-235, 0), (-235, 16), (-240, 26), (-225, 32), (-195, 24)], 'grey', (0, -4, 0), seg=18, mats=['glow', 'dark', 'grey', 'grey'])
    around(m, 6, lambda i: m.blk((30, -4 * 0, -238), (8, 8, 26), 'dark', bottom=True))
    lamp(m, (0, 30, -168), (50, 7, 10), 0.9)
    st = len(m.parts)
    B.plate(m, -90, 80, -0.45, 0.45, 'grey', 1.05)
    m.blk((80, -6, 40), (50, 12, 110), 'hull', bottom=True)
    m.lathe([(-60, 0), (-60, 12), (-50, 20), (120, 22), (140, 18)], 'hull', (112, -6, 0), 'z', 16, mats=['glow', 'accent', 'hull', 'grey'])
    m.fin([(60, 30), (130, 80), (160, 80), (150, 30)], 30, 36, 'accent', bev=1)
    for z in range(-80, 80, 20): lamp(m, (62, 12, z), (3, 5, 10), 0.7)
    m.mirror_x(st)
    for sx in (-1, 1): m.engine((sx * 112, -6, 158), 17, 26, 14); m.engine((sx * 22, 0, 205), 18, 28, 14)
    m.city(T(0, 44, 20), 50, 150, 7, 30, 8)
    m.marks = {'radius': 220, 'len': 440, 'emit': [0, 0, -240]}
    return m


def explorer():
    """Rangora-built explorer Trinidad."""
    m = Cap(6); rng = np.random.default_rng(6)
    B = Body([(-320, 6, 5, 0), (-260, 34, 22, 0), (-150, 52, 34, 4), (0, 44, 34, 4), (120, 60, 44, 0), (240, 70, 50, 0), (290, 56, 40, 0)], 28, 0.8, 0.8)
    m.vary = 0; m.em = 0.8; B.skin(m); m.vary = 0.2
    torus(m, 105, 16, 'hull', (0, 0, -20), seg=48, k=10, flat=1.6); torus(m, 105, 17, 'accent', (0, 0, -20), seg=48, k=6, flat=0.3)
    around(m, 3, lambda i: m.blk((70, 0, -20), (70, 10, 22), 'grey', bottom=True), 90)
    st = len(m.parts)
    m.tube(bez([(40, 0, 200), (110, 10, 150), (150, 20, 40), (160, 24, -120)], 6), np.linspace(18, 3, 19), 'grey', 10)
    m.fin([(120, 30), (230, 110), (280, 110), (260, 30)], 20, 26, 'accent', bev=1.5)
    m.mirror_x(st)
    scatter(m, B, -200, 260, 80, 6, rng)
    for x, y in ((0, 18), (-30, -12), (30, -12)): m.engine((x, y, 320), 20, 40, 16)
    m.sphere((0, 0, -322), 9, 'lamp', 10, 6)
    m.marks = {'radius': 330, 'len': 650}
    return m


def constitution():
    """Earth's first cruiser, built around salvaged Horvath machinery."""
    m = Cap(7); rng = np.random.default_rng(7)
    B = Body([(-400, 20, 14, 0), (-330, 50, 30, 0), (-150, 70, 44, 0), (0, 64, 44, 0), (150, 100, 60, 0), (320, 110, 64, 0), (370, 96, 56, 0)], 16, 0.5, 0.9, k=2)
    m.vary = 0; m.em = 0.5; B.skin(m, smooth=25); m.vary = 0.25
    for z in range(-320, 340, 70):
        for a in (0.3, 1.2, 1.95, 2.85, 4.2, 5.2): B.plate(m, z, z + 60, a - 0.3, a + 0.3, 'accent' if (z == -250) else 'hull' if rng.random() < .7 else 'grey', 1.07, 2, 2)
    m.blk((0, 80, 200), (70, 50, 140), 'hull', (0.7, 0.8)); m.blk((0, 115, 220), (90, 20, 50), 'grey', 0.9); lamp(m, (0, 116, 195), (70, 5, 4))
    for z in (-260, -170, -80, 60): turret(m, B.S(z, 1.57), 16)
    for z in (-200, 100): turret(m, B.S(z, -1.57), 16, -1)
    st = len(m.parts); m.blk((125, 0, 230), (40, 50, 200), 'grey', bottom=True); m.city(T(125, 25, 230), 34, 180, 8, 30, 5); m.mirror_x(st)
    scatter(m, B, -300, 340, 120, 8, rng)
    for x in (-55, 0, 55):
        for y in (-24, 24): m.engine((x, y, 400), 22, 40, 14)
    m.marks = {'radius': 420, 'len': 820}
    return m


# ------------------------------------------------------------------ alien craft
def freighter():
    """Spinward Crossing: a tired Glatun tramp freighter."""
    m = Cap(8); rng = np.random.default_rng(8)
    B = Body([(-300, 10, 8, 10), (-270, 60, 36, 10), (-200, 84, 50, 8), (-130, 70, 44, 4), (-90, 40, 30, 0), (150, 40, 30, 0), (200, 80, 56, 0), (280, 84, 58, 0), (310, 66, 46, 0)], 28, 0.9, 0.75)
    m.vary = 0; m.em = 0.8; B.skin(m); m.vary = 0.35
    B.band(m, -180, 8, 'accent'); B.band(m, 240, 8, 'accent')
    pod(m, (0, 52, -220), 22, 50, 'dark', 0.5, 14, 1.6); lamp(m, (0, 56, -262), (40, 5, 8))
    # cargo pods clamped round the spine
    for i, z in enumerate((-50, 30, 110)):
        def f(j, z=z, i=i):
            if (i * 3 + j) % 5 == 4: return
            m.blk((72, 0, z), (56, 50, 70), ['accent', 'hull', 'grey', 'hull'][(i + j) % 4], 0.92, bottom=True)
            m.blk((101, 0, z), (4, 36, 50), 'grey', bottom=True)
        around(m, 4, f, 45)
    st = len(m.parts)
    pod(m, (110, 0, 250), 30, 90, 'hull', 0.9, 16); m.blk((85, 0, 250), (50, 16, 60), 'grey', bottom=True)
    m.mirror_x(st)
    for sx in (-1, 1): m.engine((sx * 110, 0, 345), 22, 30, 16)
    m.engine((0, 0, 335), 36, 40, 20)
    scatter(m, B, 190, 300, 50, 7, rng); scatter(m, B, -260, -130, 30, 6, rng)
    m.marks = {'radius': 340, 'len': 660}
    return m


def kagongwe():
    """Glatun heavy cruiser: smooth, swept, confident."""
    m = Cap(9); rng = np.random.default_rng(9)
    B = Body([(-450, 4, 3, 0), (-380, 30, 16, 0), (-200, 70, 34, 4), (0, 120, 52, 8), (150, 150, 60, 8), (280, 120, 52, 4), (360, 80, 40, 0)], 36, 1.1, 0.6)
    m.vary = 0; m.em = 0.7; B.skin(m); m.vary = 0.1
    st = len(m.parts)
    # swept crescent wings
    R = []
    for i in range(13):
        u = i / 12; x = 90 + 230 * u; z = 60 + 260 * u ** 1.3 - 60 * math.sin(u * 3); c = 200 * (1 - u) + 20; t = 26 * (1 - u) + 3; y = -10 - 50 * u ** 2
        R.append(np.array([(x, y + t * math.sin(a), z + c * 0.5 * math.cos(a)) for a in np.linspace(0, 6.283, 12, endpoint=False)]))
    m.loft(R, 'hull', smooth=70)
    m.tube([(r[6] + (0, 4, 10)) for r in R[1:11]], 3, 'lamp', 6)
    for z, a, r, L in ((-150, .6, 14, 110), (60, .5, 22, 150), (180, .9, 16, 90)): pod(m, B.S(z, a, .95), r, L, 'grey' if z == 60 else 'hull', .6, 14)
    m.tube([B.S(z, 0.25, 1.01) for z in range(-330, 300, 30)], 2.5, 'lamp', 5)
    m.mirror_x(st)
    pod(m, (0, 66, 120), 34, 140, 'hull', .6, 18, 1.2); pod(m, (0, 86, 150), 18, 70, 'accent', .6, 14)
    m.em = 1; pod(m, (0, 90, 95), 8, 14, 'lamp', .4, 10, 1.8); m.em = .5
    for x in (-50, 0, 50): m.engine((x, 4, 385 - abs(x) * .3), 24, 50, 18)
    m.marks = {'radius': 460, 'len': 860}
    return m


def horvath(scale=1.0, arms=6, name='cruiser'):
    """Horvath warship: a cephalopod mantle trailing armoured arms."""
    m = Cap(10 + arms); rng = np.random.default_rng(10 + arms)
    B = Body([(-60, 50, 44, 0), (0, 92, 78, 0), (80, 104, 88, 4), (200, 86, 74, 6), (320, 46, 40, 6), (400, 6, 6, 4)], 32, 1.0, 0.85)
    m.vary = 0; m.em = 0.5; B.skin(m); m.vary = 0.3
    # overlapping mantle scales
    for r, z in enumerate(range(-30, 330, 52)):
        n = 10
        for j in range(n):
            a = (j + (r % 2) * .5) / n * 6.283
            B.plate(m, z, z + 62, a - 0.3, a + 0.3, 'accent' if j % 5 == 0 and r % 2 else 'hull' if (j + r) % 3 else 'grey', 1.07, 3, 3)
    # mantle fins
    st = len(m.parts)
    R = []
    for i in range(9):
        u = i / 8; z = 150 + 240 * u; w = 60 + 130 * math.sin(u * 3.0) ** 1.2 * (1 - u * .3); x0 = B.at(z)[0] * .7
        R.append(np.array([(x0, 14, z), (x0 + w, 30 + 20 * u, z + 50), (x0 + w, 24 + 20 * u, z + 56), (x0, -6, z)]))
    m.loft(R, 'grey', smooth=40)
    m.em = 1; m.sphere((88, 10, -10), 20, 'lamp', 14, 8); m.em = .3
    torus(m, 22, 6, 'dark', (92, 10, -10), 'x', 16, 6)
    m.mirror_x(st)
    # arms reaching forward
    for i in range(arms):
        a = (i + .5) / arms * 6.283; c, s = math.cos(a), math.sin(a); L = 330 + 80 * ((i * 7) % 3) / 2
        P = bez([(c * 60, s * 52, -20), (c * 120, s * 104, -110), (c * 135, s * 118, -220), (c * 95, s * 84, -L + 40), (c * 70, s * 62, -L)], 5)
        rad = np.linspace(26, 5, len(P)) * (1 + 0.12 * np.sin(np.arange(len(P)) * 2.2))
        m.tube(P, rad, 'hull', 10)
        for k in range(2, len(P) - 2, 3):
            d = norm(P[k + 1] - P[k]); m.cyl(P[k] - d * 4, P[k] + d * 4, rad[k] * 1.18, 'grey' if k % 2 else 'dark', seg=10)
        m.em = 1; m.sphere(P[-1], 7, 'lamp', 8, 4); m.em = .3
    # maw
    m.lathe([(-95, 0), (-95, 20), (-80, 40), (-55, 56)], 'dark', seg=20, mats=['glow', 'dark', 'grey'])
    torus(m, 44, 8, 'accent', (0, 0, -78), seg=24, k=6)
    for i in range(3):
        a = i * 2.094 + .5; m.engine((math.cos(a) * 62, math.sin(a) * 54, 300), 20, 60, 14)
    m.marks = {'radius': 400, 'len': 800, 'emit': [0, 0, -100]}
    return m

def raider(): return horvath(arms=4)


def devastator():
    """Rangora Devastator: a saurian skull on a spined, heavy hull."""
    m = Cap(12); rng = np.random.default_rng(12)
    U = Body([(-520, 30, 12, 10), (-440, 90, 40, 24), (-300, 130, 62, 34), (-160, 120, 70, 40), (-60, 90, 70, 30), (100, 150, 100, 20), (300, 180, 110, 10), (430, 150, 96, 0), (480, 120, 80, 0)], 20, 0.6, 0.6, k=3)
    m.vary = 0; m.em = 0.5; U.skin(m, smooth=30); m.vary = 0.3
    # lower jaw
    J = Body([(-470, 24, 8, -40), (-380, 80, 22, -52), (-220, 100, 30, -56), (-80, 80, 40, -40), (0, 70, 40, -20)], 16, 0.6, 1, k=3)
    J.skin(m, 'grey', smooth=30)
    m.em = 1; pod(m, (0, -18, -260), 50, 150, 'glow', .35, 14, 1.3); m.em = .4
    for i in range(12):
        z = -450 + i * 24; w = J.at(z)[0]
        for sx in (-1, 1): m.cyl((sx * w * .85, -40, z), (sx * w * .8, -8, z - 6), 6, 'dark', seg=5, r1=1)
    # armour courses
    for r, z in enumerate(range(-480, 440, 64)):
        for a in (0.15, 0.75, 1.57, 2.39, 2.99):
            U.plate(m, z, z + 74, a - .32, a + .32, 'accent' if a == 1.57 and r % 2 == 0 else 'hull' if (r + int(a * 3)) % 3 else 'grey', 1.08, 3, 3)
    # dorsal spines
    for i, z in enumerate(range(-300, 420, 48)):
        p = U.S(z, 1.57); h = 40 + 70 * math.sin(i / 15 * 3.1)
        m.fin([(z - 22, p[1] - 5), (z + 30, p[1] + h), (z + 40, p[1] + h), (z + 24, p[1] - 5)], -5, 5, 'dark', bev=1)
    st = len(m.parts)
    # shoulder pauldrons and broadside batteries
    pod(m, (190, 20, 220), 70, 230, 'hull', .7, 16, 1.0, 0.5)
    for z in range(60, 400, 56): torus(m, 66 - abs(z - 220) * .12, 7, 'grey', (190, 20, z), seg=16, k=5)
    for z in (100, 180, 260, 340): turret(m, (190, 66, z), 18)
    for z in (-330, -250, -170): turret(m, U.S(z, .8), 14)
    m.em = 1; pod(m, U.S(-250, .45, 1.05), 12, 50, 'lamp', .5, 10); m.em = .4
    m.cyl((200, 10, 20), (210, 10, -200), 16, 'dark', seg=10, r1=10); m.cyl((200, 10, 30), (202, 10, -40), 26, 'grey', seg=10)
    for i in range(40):
        z = rng.uniform(-100, 420); p = U.S(z, rng.uniform(-.5, .1), 1.02); m.lod = 1
        if i % 6 == 0: lamp(m, p, (6, 4, 24), .8)
        else: m.blk(p, (14, rng.uniform(8, 20), rng.uniform(14, 40)), 'grey', bottom=True)
    m.lod = 0; m.mirror_x(st)
    for x, y, r in ((0, 0, 50), (-85, 20, 32), (85, 20, 32), (-50, -55, 26), (50, -55, 26), (190, 20, 36), (-190, 20, 36)): m.engine((x, y, 520 if abs(x) < 150 else 470), r, 70, 18)
    m.marks = {'radius': 560, 'len': 1060, 'emit': [0, -18, -420]}
    return m


def missile():
    m = Cap(13); m.vary = 0
    m.lathe([(-50, 0), (-30, 6), (-10, 8), (40, 8), (46, 6), (46, 0)], 'hull', seg=8, mats=['accent', 'hull', 'hull', 'grey', 'glow'])
    around(m, 4, lambda i: m.blk((11, 0, 30), (10, 1.5, 18), 'grey', bottom=True), 45)
    m.marks = {'radius': 50, 'len': 100}
    return m


# ------------------------------------------------------------------ works in space
def gate():
    """The Gudrum Ring. Inner radius 500."""
    m = Cap(14); rng = np.random.default_rng(14); m.vary = 0.1; m.em = 0
    pr = [(-26, 500), (-40, 512), (-44, 540), (-30, 566), (0, 574), (30, 566), (44, 540), (40, 512), (26, 500), (18, 506), (-18, 506), (-26, 500)]
    m.lathe(pr, 'hull', seg=128, mats=['grey', 'hull', 'hull', 'grey', 'grey', 'hull', 'hull', 'grey', 'dark', 'glow', 'dark'], smooth=40)
    def f(i):
        big = i % 4 == 0
        m.blk((540, 0, 0), (96 if big else 70, 26 if big else 12, 104 if big else 94), 'grey' if big else 'accent' if i % 4 == 2 else 'hull', bottom=True)
        if big:
            m.blk((600, 0, 0), (50, 16, 50), 'hull', bottom=True); m.blk((640, 0, 0), (40, 8, 20), 'grey', bottom=True)
            for s in (-1, 1): lamp(m, (540, 0, s * 53), (50, 6, 3))
        else:
            m.lod = 1
            for s in (-1, 1): lamp(m, (556, 22, s * 38), (6, 14, 4), .6)
            m.lod = 0
    around(m, 48, f)
    m.marks = {'radius': 660, 'len': 100}
    return m


def mirror():
    """A hexagonal collector on a satpak."""
    m = Cap(15); m.vary = 0.1; m.em = 0
    H = [(math.cos(a) * 100, math.sin(a) * 100) for a in np.linspace(0, 6.2832, 6, endpoint=False)]
    m.prism(H, 3, 'grey', bev=0, topmat='mirror', side='accent')
    m.prism([(x * .5, y * .5) for x, y in H], 10, 'grey', h0=-10, bev=2, top=1.6)
    m.cyl((0, 0, -10), (0, 0, -40), 12, 'hull', seg=8); m.cyl((0, 0, -40), (0, 0, -46), 8, 'dark', seg=8)
    for x, y in H: m.cyl((0, 0, -14), (x * .9, y * .9, -1), 2, 'dark', seg=4, caps=False)
    m.marks = {'radius': 100, 'len': 50}
    return m


def collector():
    """Focusing collector: a deep dish in a gimbal, facing -z."""
    m = Cap(16); m.vary = 0.15
    pr = [(0 - 60 * (r / 150) ** 2, r) for r in np.linspace(150, 10, 8)]
    m.lathe([(z, r) for z, r in pr], 'mirror', seg=36, smooth=70)
    m.lathe([(z + 8, r) for z, r in pr[::-1]] + [(-60, 150)], 'grey', seg=36, smooth=50)
    torus(m, 152, 7, 'accent', (0, 0, -58), seg=36, k=6)
    around(m, 3, lambda i: m.cyl((140, 0, -50), (8, 0, -190), 3, 'dark', seg=5), 90)
    m.lathe([(-215, 0), (-215, 10), (-200, 18), (-175, 14), (-170, 0)], 'hull', seg=14, mats=['glow', 'grey', 'hull', 'grey'])
    m.lathe([(5, 30), (40, 44), (110, 36), (130, 20), (130, 0)], 'hull', seg=18)
    for z in (55, 75, 95): torus(m, 42 - (z - 55) * .12, 4, 'grey', (0, 0, z), seg=18, k=5)
    around(m, 4, lambda i: m.blk((80, 0, 90), (90, 3, 60), 'dark', bottom=True), 45)
    m.marks = {'radius': 200, 'len': 340, 'emit': [0, 0, -215]}
    return m


def vda():
    """Very Dangerous Array: a flower of sapphire segments."""
    m = Cap(17); m.vary = 0.1; m.em = 0
    pts = [(0, 0)]
    for ring in range(1, 5):
        for k in range(ring * 6): a = k / (ring * 6) * 6.2832 + ring * .3; pts.append((math.cos(a) * ring * 62, math.sin(a) * ring * 62))
    for x, y in pts:
        r = math.hypot(x, y); z = -(r / 280) ** 2 * 90
        n = norm(V(-x * 180 / 280 ** 2, -y * 180 / 280 ** 2, -1)); ex = norm(np.cross((0, 1, 0), n)); ey = np.cross(n, ex)
        H = [(math.cos(a) * 31, math.sin(a) * 31) for a in np.linspace(0, 6.2832, 6, endpoint=False)]
        m.prism(H, 4, 'grey', M=frame((x, y, z), ex, ey, n), bev=0, topmat='mirror', side='accent')
    for ring in range(1, 5): torus(m, ring * 62, 4, 'grey', (0, 0, -(ring * 62 / 280) ** 2 * 90 + 12), seg=40, k=4)
    around(m, 6, lambda i: m.tube([(r, 0, -(r / 280) ** 2 * 90 + 14) for r in range(0, 281, 40)], 5, 'hull', 6))
    m.lathe([(10, 40), (60, 60), (160, 50), (200, 24), (200, 0)], 'hull', seg=20)
    around(m, 6, lambda i: m.blk((110, 0, 130), (120, 4, 90), 'dark', bottom=True), 30)
    m.marks = {'radius': 300, 'len': 300, 'emit': [0, 0, -100]}
    return m


def station():
    """Glalkod: stacked wheels on a long spindle (axis y)."""
    m = Cap(18); rng = np.random.default_rng(18)
    m.M = RT(rot('x', -90))  # build along z, stand it up
    m.em = .8
    m.lathe([(-520, 0), (-480, 20), (-300, 40), (-100, 60), (100, 60), (300, 44), (480, 24), (540, 0)], 'hull', seg=24)
    for z, R, r in ((-260, 220, 26), (-60, 380, 40), (160, 300, 32), (330, 160, 20)):
        m.em = 1; torus(m, R, r, 'hull', (0, 0, z), seg=64, k=10, flat=.8); m.em = .5
        torus(m, R + r * .95, 4, 'lamp', (0, 0, z), seg=64, k=4)
        torus(m, R, r * 1.05, 'accent', (0, 0, z), seg=64, k=6, flat=.25)
        around(m, 6, lambda i: (m.cyl((40, 0, z), (R - r, 0, z), r * .35, 'grey', seg=8), m.blk((R * .55, 0, z), (40, r, r), 'grey', bottom=True)), z)
        def f(i):
            h = rng.uniform(20, 70); m.lod = 0 if h > 50 else 1; m.em = rng.uniform(.4, 1)
            m.blk((R, 0, z + r * .7 + h / 2 - 6), (r * .8, r * .8, h), 'hull' if i % 3 else 'grey', bottom=True)
            if i % 4 == 0: lamp(m, (R, 0, z + r * .7 + h), (5, 5, 5))
        around(m, int(R / 14), f)
    for z in (-380, -160, 50, 250):
        m.lathe([(z - 30, 40), (z - 20, 90), (z + 20, 90), (z + 30, 40)], 'grey', seg=20, smooth=30)
    around(m, 8, lambda i: (m.blk((150, 0, 60), (200, 10, 10), 'grey', bottom=True), lamp(m, (250, 0, 60), (8, 14, 14))), 20)
    m.M = T(); m.marks = {'radius': 520, 'len': 1000}
    return m


def fabber():
    """Granadica: a kilometre of open dock framed in old gantries."""
    m = Cap(19); rng = np.random.default_rng(19); m.vary = .35
    for i, z in enumerate(range(-400, 401, 100)):
        k = 1 - abs(z) / 1400
        torus(m, 190 * k, 16, 'hull' if i % 2 else 'grey', (0, 0, z), seg=40, k=8, flat=1.5, a0=-60, a1=240)
        m.em = 1; torus(m, 172 * k, 3, 'lamp', (0, 0, z), seg=40, k=4, a0=-50, a1=230); m.em = .4
        if i % 2 == 0:
            for a in (0, 60, 120, 180):
                m.M = RT(rot('z', a)); m.cyl((180 * k, 0, z), (110 * k, 0, z + 20), 5, 'accent', seg=6); m.blk((108 * k, 0, z + 20), (16, 16, 16), 'dark', bottom=True); m.M = T()
    for a in (20, 90, 160, 215, -35):
        c, s = math.cos(math.radians(a)), math.sin(math.radians(a))
        truss(m, (c * 200, s * 200, -430), (c * 200, s * 200, 430), 10, 16)
    m.blk((0, 240, 0), (150, 80, 760), 'hull', (0.8, 0.97), bottom=True)
    m.city(T(0, 280, 0), 110, 700, 26, 160, 21, mats=('hull', 'grey', 'accent', 'dark'))
    m.em = 1; m.sphere((0, 300, -300), 60, 'hull', 20, 10); m.em = .4
    torus(m, 60, 6, 'accent', (0, 300, -300), 'y', 24, 6)
    for sx in (-1, 1):
        for z in (-250, -50, 150, 330):
            pod(m, (sx * 250, 60 + rng.uniform(-30, 30), z), 40, 80, ['hull', 'accent', 'grey'][rng.integers(3)], 1, 14, 1, .6)
        m.engine((sx * 50, 240, 440), 34, 60, 16)
    m.marks = {'radius': 520, 'len': 900}
    return m


def troyfit():
    """Fittings on Troy's hull (unit sphere scaled to 500): door collar at -z, emitters, ports."""
    m = Cap(20); rng = np.random.default_rng(20); R = 500; m.vary = .3
    # door collar
    m.lathe([(-470, 150), (-492, 150), (-500, 128), (-505, 112), (-480, 104), (-300, 100), (-300, 60), (-300, 0)], 'grey', seg=64,
            mats=['grey', 'hull', 'accent', 'dark', 'dark', 'dark', 'glow'], smooth=30)
    around(m, 24, lambda i: (m.blk((140, 0, -498), (26, 10, 16), 'hull', bottom=True), lamp(m, (118, 0, -506), (4, 6, 3)) if i % 2 else None))
    def on(d, fn):
        d = norm(V(d)); ex = norm(np.cross(d, (0, 1, 0) if abs(d[1]) < .9 else (1, 0, 0))); ez = np.cross(ex, d)
        m.M = frame(d * (R - 4), ex, d, ez); fn(); m.M = T()
    # main emitter
    def emit():
        m.lathe([(0, 60), (14, 54), (22, 40), (22, 30), (6, 24), (6, 0)], 'hull', axis='y', seg=32, mats=['grey', 'hull', 'accent', 'dark', 'glow'])
        for i in range(8): m.blk((math.cos(i * .785) * 62, 6, math.sin(i * .785) * 62), (20, 16, 10), 'grey', R=rot('y', -i * 45))
    E = norm(V(0.0, 0.62, -0.78)); on(E, emit)
    def port():
        m.lathe([(0, 16), (8, 14), (10, 10), (4, 8), (4, 0)], 'grey', axis='y', seg=12, mats=['grey', 'hull', 'dark', 'dark'])
    def works():
        m.city(T(0, 0, 0), 70, 50, 12, 24, int(rng.integers(1000)), lamps=.15, big=.3)
    def mast():
        m.cyl((0, 0, 0), (0, 60, 0), 3, 'grey', seg=6, r1=1); m.em = 1; m.sphere((0, 60, 0), 3, 'lamp', 6, 4); m.em = .3; m.cyl((0, 0, 0), (0, 8, 0), 12, 'hull', seg=10)
    n = 0
    while n < 70:
        d = norm(rng.normal(size=3))
        if d[2] < -.85 or d @ E > .93: continue
        on(d, [port, port, works, mast][n % 4] if n % 5 else works); n += 1
    # heavier works and turrets that break the silhouette
    def tower():
        m.lathe([(0, 22), (6, 20), (8, 12), (26, 9), (30, 13), (34, 13), (36, 0)], 'grey', axis='y', seg=12, mats=['grey', 'hull', 'grey', 'hull', 'dark', 'hull'])
        m.cyl((0, 34, 0), (0, 70, 0), 1.5, 'dark', seg=5, r1=.5); lamp(m, (0, 70, 0), (3, 3, 3))
    def gun():
        m.cyl((0, -2, 0), (0, 6, 0), 20, 'grey', seg=14, r1=17); m.blk((0, 11, 0), (22, 12, 28), 'hull', .8)
        for x in (-5, 5): m.cyl((x, 12, -10), (x, 22, -44), 2.2, 'dark', seg=6)
    n = 0
    while n < 60:
        d = norm(rng.normal(size=3))
        if d[2] < -.8 or d @ E > .93: continue
        on(d, [tower, gun, works, works, gun][n % 5]); n += 1
    # ribs and lamps lining the throat
    for z in (-460, -420, -380, -340):
        torus(m, 101, 3, 'grey', (0, 0, z), seg=48, k=4)
        around(m, 12, lambda i: lamp(m, (99, 0, z + 12), (3, 8, 10), .8), z)
    m.marks = {'radius': 500, 'len': 1000, 'emit': [float(v) for v in E * 515], 'door': [0, 0, -500, 104]}
    return m


def claw():
    """The dragon's claw that holds the orb inside Troy. The orb (radius 100) sits at the origin; the arm runs down to y = -1700."""
    m = Cap(31); m.vary = .2; m.em = 0
    P = bez([(0, -1700, 0), (-160, -1300, -60), (140, -900, 60), (-90, -560, -30), (40, -340, 20), (0, -170, 0)], 10)
    r = (50 + 200 * np.linspace(1, 0, len(P)) ** 2.2) * (1 + .05 * np.sin(np.arange(len(P)) * 1.3))
    m.tube(P, r, 'hull', 20)
    for i in range(2, len(P) - 2, 2):  # spines down the arm
        d = norm(P[i + 1] - P[i - 1]); ex = norm(np.cross(d, (0, 0, 1))); ez = np.cross(d, ex)
        for k in range(3):
            a = k * 2.09 + i * .25; o = ex * math.cos(a) + ez * math.sin(a)
            m.cyl(P[i] + o * r[i] * .8, P[i] + o * r[i] * 1.6 - d * r[i] * .7, r[i] * .25, 'grey', seg=6, r1=1)
    m.sphere((0, -150, 0), 70, 'hull', 20, 10, (1, .6, 1))
    for k in range(4):
        a = k * 2 * math.pi / 4 + .4; c, s = math.cos(a), math.sin(a); f = lambda R, y: (c * R, y, s * R)
        Q = bez([f(40, -160), f(110, -130), f(140, -50), f(125, 30)], 5)
        m.tube(Q, np.linspace(24, 11, len(Q)), 'hull', 10)
        for j in (5, 10): m.sphere(Q[j], 24 - j * .6, 'grey', 10, 6)
        T = bez([f(125, 25), f(112, 70), f(85, 100)], 4); m.tube(T, np.linspace(11, 1, len(T)), 'accent', 8)
    m.marks = {'radius': 1000, 'len': 1800}
    return m


def door():
    m = Cap(21); m.vary = .2
    m.lathe([(-60, 0), (-60, 60), (-56, 70), (-56, 104), (60, 96), (60, 0)], 'hull', seg=48, mats=['grey', 'accent', 'hull', 'grey', 'dark'], smooth=30)
    for r in (30, 85): torus(m, r, 4, 'grey', (0, 0, -60 if r < 50 else -56), seg=40, k=4)
    around(m, 12, lambda i: m.blk((45, 0, -61), (24, 6, 5), 'dark', bottom=True))
    m.marks = {'radius': 104, 'len': 120}
    return m


def sat():
    m = Cap(22); m.vary = .2
    m.box((0, 0, 0), (30, 30, 40), 'accent', bev=3)
    for s in (-1, 1):
        m.blk((s * 70, 0, 0), (90, 2, 34), 'dark', bottom=True); m.cyl((s * 15, 0, 0), (s * 26, 0, 0), 2, 'grey', seg=5)
        for k in range(4): m.blk((s * (36 + k * 23), 0, 0), (2, 3, 35), 'grey', bottom=True)
    m.lathe([(-34, 16), (-26, 8), (-20, 4)], 'hull', seg=12); m.lathe([(-20, 4), (-26, 8), (-34, 16)], 'hull', seg=12)
    m.marks = {'radius': 110, 'len': 60}
    return m


def crate():
    m = Cap(23); m.vary = .3
    m.box((0, 0, 0), (50, 50, 90), 'accent', bev=4)
    for z in (-36, -12, 12, 36): m.box((0, 0, z), (54, 54, 6), 'grey', bev=1)
    lamp(m, (0, 0, -46), (20, 6, 3)); lamp(m, (0, 0, 46), (20, 6, 3))
    m.marks = {'radius': 55, 'len': 90}
    return m


def lifepod():
    m = Cap(24); pod(m, (0, 0, 0), 24, 50, 'hull', 1, 14, 1, .5); torus(m, 24, 4, 'accent', seg=16, k=5)
    m.em = 1; m.sphere((0, 24, 0), 6, 'lamp', 8, 4); lamp(m, (0, 4, -50), (16, 8, 3))
    m.marks = {'radius': 50, 'len': 100}
    return m


def skyhook():
    """Two great washers joined by a tether."""
    m = Cap(25)
    for y, R in ((300, 160), (-300, 110)):
        m.lathe([(y - 8, R * .45), (y - 10, R), (y + 10, R), (y + 8, R * .45), (y - 8, R * .45)], 'hull', axis='y', seg=64, mats=['grey', 'accent', 'hull', 'dark'], smooth=30)
        m.em = 1; torus(m, R + 1, 3, 'lamp', (0, y, 0), 'y', 64, 4); m.em = .4
        m.cyl((0, y - 40, 0), (0, y + 40, 0), 22, 'grey', seg=14)
        for i in range(6):
            a = i * 1.047; m.cyl((0, y, 0), (math.cos(a) * R * .5, y, math.sin(a) * R * .5), 5, 'grey', seg=6)
            m.cyl((math.cos(a) * R * .75, y + 8, math.sin(a) * R * .75), (math.cos(a) * R * .75, y + 40, math.sin(a) * R * .75), 16, 'hull', seg=10)
    for i in range(4):
        a = i * 1.571; m.cyl((math.cos(a) * 10, -300, math.sin(a) * 10), (math.cos(a) * 10, 300, math.sin(a) * 10), 2.5, 'dark', seg=4, caps=False)
    m.cyl((0, -300, 0), (0, -700, 0), 3, 'dark', seg=4, caps=False)
    m.marks = {'radius': 400, 'len': 700}
    return m


def yard():
    """Orbital works: a truss spine hung with modules."""
    m = Cap(26); rng = np.random.default_rng(26)
    truss(m, (0, 0, -300), (0, 0, 300), 18, 14)
    for i, z in enumerate(range(-240, 260, 80)):
        def f(j):
            k = rng.integers(3)
            if k == 0: m.cyl((20, 0, z), (110, 0, z), 22, 'hull', seg=12, bev=4)
            elif k == 1: m.sphere((70, 0, z), 32, 'accent' if i % 2 else 'hull', 14, 8); m.cyl((15, 0, z), (45, 0, z), 8, 'grey', seg=6)
            else: m.blk((70, 0, z), (90, 36, 50), 'grey', bottom=True); lamp(m, (116, 0, z), (3, 10, 30))
        around(m, 2 + i % 2, f, i * 50)
    torus(m, 120, 12, 'hull', (0, 0, -300), seg=40, k=8)
    for s in (-1, 1): m.blk((s * 150, 0, 300), (220, 3, 80), 'dark', bottom=True)
    m.marks = {'radius': 320, 'len': 640}
    return m


def debris():
    m = Cap(44); m.vary = 0.4; rng = np.random.default_rng(4)
    P = [(math.cos(a) * rng.uniform(30, 60), math.sin(a) * rng.uniform(25, 50)) for a in np.linspace(0, 6.28, 7, endpoint=False)]
    m.slab(P, -5, 5, 'hull', bev=0, side='dark'); m.blk((5, 10, 0), (25, 12, 15), 'grey'); m.blk((-15, -10, 5), (10, 10, 40), 'dark', bottom=True)
    m.marks = {'radius': 50, 'len': 100}
    return m


def atv():
    m = Cap(27); m.vary = .1; m.em = 0
    # chassis and bodywork
    Body([(-100, 22, 10, 62), (-80, 30, 18, 66), (-40, 30, 22, 70), (-10, 20, 20, 68), (40, 22, 16, 66), (90, 28, 14, 68), (104, 20, 8, 68)], 20, .6).skin(m, 'accent')
    Body([(-50, 8, 6, 84), (-30, 17, 14, 88), (-5, 16, 12, 86), (5, 10, 6, 82)], 16, .8).skin(m, 'accent')
    Body([(-8, 12, 6, 86), (10, 18, 9, 88), (50, 19, 9, 90), (64, 14, 6, 90)], 16, .6).skin(m, 'dark')
    m.box((0, 42, 0), (50, 22, 150), 'dark', bev=4)
    for s in (-1, 1):
        m.box((s * 38, 40, 0), (26, 4, 56), 'dark', bev=1)
        for z in (-62, 62):
            # tyre with tread blocks, rim and hub
            c = (s * 54, 32, z)
            m.lathe([(-13, 0), (-13, 16), (-15, 22), (-14, 29), (-9, 32), (9, 32), (14, 29), (15, 22), (13, 16), (13, 0)], 'dark', c, 'x', 24, mats=['grey', 'dark', 'dark', 'dark', 'dark', 'dark', 'dark', 'dark', 'grey'])
            for i in range(18):
                a = i * 20; R = rot('x', a); o = R @ V(0, 32.5, 0)
                m.blk(V(c) + o + V(5 if i % 2 else -5, 0, 0), (11, 4, 6), 'dark', R=R)
            m.cyl((s * 66, 32, z), (s * 70, 32, z), 7, 'grey', seg=10)
            m.cyl((s * 20, 40, z - 10), (s * 44, 32, z), 2.5, 'grey', seg=6); m.cyl((s * 20, 40, z + 10), (s * 44, 32, z), 2.5, 'grey', seg=6)
            m.cyl((s * 24, 66, z), (s * 40, 36, z), 3.5, 'grey', seg=8)
            # fender arching over the wheel
            rings = []
            for t in np.linspace(-75, 80, 12):
                d = rot('x', t) @ V(0, 1, 0); o = V(s * 50, 34, z)
                rings.append([o + d * 40 + V(-s * 24, 4, 0), o + d * 42 + V(0, 2, 0), o + d * 39 + V(s * 18, -3, 0), o + d * 36 + V(s * 17, -4, 0), o + d * 38 + V(-s * 24, 1, 0)])
            m.loft(rings, 'accent', smooth=50)
        # racks
        for z0, z1, y in ((-98, -52, 88), (66, 108, 88)):
            m.tube([(s * 10, y, z0), (s * 46, y, z0), (s * 48, y, z1), (s * 20, y, z1)], 2, 'dark', 6)
            m.cyl((s * 30, y, z0), (s * 30, y, z1), 1.6, 'dark', seg=6); m.cyl((s * 40, y, (z0 + z1) / 2), (s * 36, 74, (z0 + z1) / 2), 1.8, 'dark', seg=6)
        lamp(m, (s * 22, 70, -99), (14, 8, 4)); m.blk((s * 20, 70, 104), (12, 6, 3), 'dark', bottom=True)
        m.tube(bez([(s * 20, 50, -104), (s * 26, 66, -108), (s * 18, 80, -100)], 3), 2.5, 'dark', 6)
    m.cyl((-20, 50, -104), (20, 50, -104), 2.5, 'dark', seg=6); m.cyl((-10, 88, -98), (10, 88, -98), 2, 'dark', seg=6); m.cyl((-10, 88, 108), (10, 88, 108), 2, 'dark', seg=6)
    m.cyl((22, 58, 70), (24, 62, 112), 5, 'grey', seg=10)
    m.cyl((0, 80, -44), (0, 112, -36), 4, 'dark', seg=8); m.box((0, 114, -40), (18, 8, 12), 'dark', bev=2)
    m.tube(bez([(-42, 116, -26), (-24, 114, -36), (0, 112, -36), (24, 114, -36), (42, 116, -26)], 3), 2, 'grey', 6)
    for s in (-1, 1): m.cyl((s * 34, 115, -30), (s * 45, 116, -25), 3, 'dark', seg=8)
    # cargo lashed to the rear rack
    m.box((-8, 104, 88), (52, 28, 34), 'grey', bev=4); m.cyl((22, 100, 72), (22, 100, 104), 10, 'hull', seg=12)
    for x in (-22, 6): m.box((x, 104, 88), (4, 30, 36), 'dark', bev=.5)
    # rider in a winter coat
    def limb(pts, r0, r1, mat): P = bez(pts, 4); m.tube(P, np.linspace(r0, r1, len(P)), mat, 12)
    P = bez([(0, 96, 30), (0, 120, 22), (0, 142, 10), (0, 156, 2)], 4)
    rings = []
    for i, p in enumerate(P):
        u = i / (len(P) - 1); w = 19 + 5 * math.sin(u * 2.6) - (12 if u > .9 else 0) * (u - .9) * 10; d = 13 + 2 * math.sin(u * 3)
        a = np.linspace(0, 2 * np.pi, 18, endpoint=False); rings.append(p + np.stack([np.cos(a) * w, np.sin(a) * d * .4, np.sin(a) * d], 1))
    m.loft(rings, 'hull', smooth=70)
    m.box((0, 132, 34), (28, 34, 16), 'grey', bev=5, R=rot('x', -25))
    m.cyl((0, 152, 3), (0, 162, 0), 9, 'grey', seg=12)
    m.sphere((0, 172, -2), 14, 'accent', 18, 10, (1, 1.05, 1.15)); m.sphere((0, 171, -9), 12.5, 'dark', 16, 8, (1, .5, 1))
    for s in (-1, 1):
        m.sphere((s * 21, 148, 6), 9, 'hull', 12, 8)
        limb([(s * 22, 148, 6), (s * 32, 128, -8), (s * 38, 117, -26)], 8, 5.5, 'hull'); m.sphere((s * 39, 116, -28), 5.5, 'dark', 10, 6)
        limb([(s * 13, 100, 28), (s * 28, 98, -6), (s * 36, 52, 4)], 11, 7.5, 'grey'); m.box((s * 37, 47, -2), (13, 11, 28), 'dark', bev=3)
    m.marks = {'radius': 110, 'len': 200}
    return m


def truck():
    m = Cap(28); m.em = 0
    m.box((0, 70, -110), (90, 90, 80), 'accent', bev=8); m.box((0, 95, 50), (100, 120, 230), 'hull', bev=4); lamp(m, (0, 95, -151), (70, 24, 3), .3)
    for z in (-110, 60, 130):
        for s in (-1, 1): m.cyl((s * 36, 24, z), (s * 52, 24, z), 24, 'dark', seg=12)
    m.marks = {'radius': 170, 'len': 320}
    return m


ALL = ['tug', 'monkey', 'tub', 'fury', 'myrmidon', 'explorer', 'constitution', 'freighter', 'kagongwe', 'horvath', 'raider', 'devastator', 'missile',
       'gate', 'mirror', 'collector', 'vda', 'station', 'fabber', 'troyfit', 'door', 'sat', 'crate', 'lifepod', 'skyhook', 'yard', 'debris', 'atv', 'truck', 'claw']


def build(job):
    nm, work, out = job
    m = globals()[nm]()
    if nm not in ('mirror', 'missile', 'debris', 'crate', 'sat', 'lifepod', 'atv', 'truck', 'claw', 'door', 'vda', 'collector'): m.clutter(int(m.marks['radius'] * 0.35), m.marks['radius'] * 0.022, len(nm))
    V_, N_, A = assemble(m)
    ao = bake_ao(V_, N_, m.marks['radius'] * 0.22, work, nm, rays=14)
    ao = np.clip(0.3 + 0.7 * ao, 0, 1)
    meshes = [pack(V_, N_, A, ao)]
    keep = A[:, 3] == 0
    if (~keep).sum() > 500: meshes.append(pack(V_[keep], N_[keep], A[keep], ao[keep]))
    write_model(f'{out}/{nm}.bin', meshes, {**m.marks, 'engines': m.engines})
    return nm


if __name__ == '__main__':
    work, out = sys.argv[1:3]; os.makedirs(work, exist_ok=True); os.makedirs(out, exist_ok=True)
    names = sys.argv[3:] or ALL + ['rocks']
    if 'rocks' in names: rocks(work, out); names = [n for n in names if n != 'rocks']
    with Pool(int(os.environ.get('JOBS', 3))) as p:
        for n in p.imap_unordered(build, [(n, work, out) for n in names]): print('built', n, flush=True)
