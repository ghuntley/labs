"""The pieces of Azad and the furniture of the board, modelled in Blender.
  blender -b --python pieces.py -- [preview.png]
Mechanical pieces are turned bronze, ivory and obsidian with enamel in the owner's colour;
biotechs are grown from metaballs."""
import math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.dont_write_bytecode = True
from bl import *

BRONZE = S(0xb98a4e, 0.32, 1); GOLD = S(0xe0b25a, 0.25, 1); IRON = S(0x4a4d55, 0.4, 1); STEEL = S(0xc4c9d0, 0.25, 1)
IVORY = S(0xe6dcc4, 0.35); OBSID = S(0x1c1b22, 0.22); JADE = S(0x3f7f6a, 0.3)
ENAMEL = S(0xffffff, 0.28, 0.1, tint=1); CLOTH = S(0xd8d8d8, 0.8, 0, tint=1); GLOW = S(0xffffff, 0.3, 0, tint=1, glow=1)
LAMP = S(0xffd9a0, 0.3, 0, glow=1)
FLESH = S(0x8a9a4a, 0.45); FLESH2 = S(0x5d6e34, 0.55); PLUM = S(0x7a3f5e, 0.4); CORAL = S(0xd9774f, 0.45); BONE = S(0xd8ccb0, 0.5)
TEAL = S(0x3d7f86, 0.35); TEAL2 = S(0x2a5560, 0.45); SAC = S(0xffffff, 0.3, 0, tint=1, glow=0.45); HIDE = S(0xe0e0e0, 0.5, 0, tint=0.85)

MODELS = {}
def model(ao=0.3, ground=True):
    def w(fn): MODELS[fn.__name__] = (fn, ao, ground); return fn
    return w


def base(m, r=0.36, seg=24, mat=OBSID):
    """Plinth with an enamel band and a pointer showing which way the piece faces."""
    m.lathe([(r, 0), (r, 0.05), (r * 0.96, 0.07), (r * 0.96, 0.1), (r * 0.86, 0.13), (0, 0.13)], mat, seg=seg, mats=[mat, GOLD, ENAMEL, mat, mat])
    m.prism([(-0.09, r * 0.8), (0.09, r * 0.8), (0, r + 0.13)], 0.0, 0.07, GOLD, bev=0.012)


def root(m, r=0.34, mat=FLESH2):
    m.lathe([(r, 0), (r * 0.97, 0.04), (r * 0.8, 0.08), (0, 0.1)], mat, seg=18, lobes=6, amp=0.08, sm=80)
    m.torus((0, 0.035, 0), r * 0.98, 0.028, HIDE, seg=18, k=5)
    m.leaf([(0, 0.04, r * 0.7), (0, 0.06, r + 0.05), (0, 0.03, r + 0.18)], 0.08, SAC)


# ------------------------------------------------------------------ machines
@model()
def troop(m):
    base(m, 0.3, 6)
    # a hunched tripod carrying a crescent carapace
    m.around(3, lambda i: m.curve([(0, 0.13, 0.2), (0, 0.3, 0.2), (0, 0.42, 0.08)], 0.03, 0.045, IRON, seg=6, n=3), 60)
    m.lathe([(0.06, 0.36), (0.16, 0.44), (0.19, 0.58), (0.14, 0.72), (0.05, 0.8), (0, 0.81)], IVORY, seg=12, sz=0.85, mats=[BRONZE, IVORY, ENAMEL, IVORY, GOLD])
    m.torus((0, 0.58, 0), 0.19, 0.018, GOLD, seg=16, k=5)
    with m.at((0, 0.6, 0.06), rx=70):  # crescent shield
        m.torus((0, 0, 0), 0.25, 0.05, ENAMEL, seg=14, k=6, arc=150, a0=15, flat=2.2)
    m.ball((0, 0.7, 0.13), 0.045, GLOW, 8)
    m.curve([(0.2, 0.45, -0.1), (0.26, 0.75, 0.0), (0.22, 1.05, 0.12)], 0.025, 0.012, BRONZE, seg=6, n=4)
    with m.at((0.22, 1.1, 0.14), rx=20): m.gem((0, 0, 0), 0.04, 0.13, STEEL, 4)
    m.fin([(-0.1, 0.7), (-0.3, 0.92), (-0.26, 0.7), (-0.14, 0.5)], 0.03, BRONZE)


@model()
def lancer(m):
    base(m, 0.3)
    # a raptor of blades poised on two swept legs
    for sg in (1, -1):
        m.curve([(sg * 0.1, 0.13, -0.05), (sg * 0.14, 0.32, -0.2), (sg * 0.1, 0.5, -0.05), (sg * 0.06, 0.6, 0.02)], 0.025, 0.05, IRON, seg=8, n=4)
        m.ball((sg * 0.14, 0.32, -0.2), 0.045, GOLD, 8)
    m.curve([(0, 0.66, -0.45), (0, 0.68, -0.1), (0, 0.64, 0.2), (0, 0.58, 0.45)], lambda t: 0.015 + 0.1 * math.sin(math.pi * t ** 0.9), None, IVORY, seg=12, flat=1.25)
    m.curve([(0, 0.72, -0.3), (0, 0.79, -0.05), (0, 0.74, 0.22)], lambda t: 0.01 + 0.07 * math.sin(math.pi * t), None, ENAMEL, seg=8, flat=0.6)
    with m.at((0, 0.58, 0.42), rx=98): m.lathe([(0.05, 0), (0.06, 0.04), (0.03, 0.1), (0, 0.5)], STEEL, seg=4, sm=10, mats=[GOLD, STEEL, STEEL])
    for sg in (1, -1):
        for k in range(2):
            with m.at((sg * 0.06, 0.66 - k * 0.05, 0.05 - k * 0.12), ry=sg * (35 + k * 20), rz=sg * (25 - k * 30)):
                m.fin([(0.1, 0), (-0.15, 0.06), (-0.55 + k * 0.15, 0.2), (-0.3, 0.0), (-0.4 + k * 0.1, -0.07)], 0.02, ENAMEL if k == 0 else STEEL)
    m.ball((0, 0.66, 0.3), 0.035, GLOW, 8)


@model()
def breaker(m):
    base(m, 0.42, 8)
    # a four-legged siege beast with a furnace in its chest
    for sx in (1, -1):
        for sz in (1, -1):
            m.curve([(sx * 0.18, 0.6, sz * 0.14), (sx * 0.36, 0.62, sz * 0.24), (sx * 0.34, 0.3, sz * 0.26), (sx * 0.28, 0.13, sz * 0.22)], lambda t: 0.07 - 0.03 * t, None, IRON, seg=8, n=3)
            m.ball((sx * 0.36, 0.62, sz * 0.24), 0.085, BRONZE, 10)
    m.curve([(0, 0.62, -0.4), (0, 0.74, -0.1), (0, 0.74, 0.2), (0, 0.66, 0.4)], lambda t: 0.1 + 0.2 * math.sin(math.pi * (0.1 + 0.8 * t)), None, IRON, seg=8, n=3, sm=30, flat=0.85)
    for k in range(4):
        z = -0.28 + k * 0.17; y = 0.86 + 0.1 * math.sin(k / 3 * 3.14)
        with m.at((0, y - 0.12, z), rx=80 + k * 8): m.torus((0, 0, 0), 0.27 - abs(k - 1.5) * 0.03, 0.06, ENAMEL if k % 2 == 0 else BRONZE, seg=12, k=6, arc=180, a0=180, flat=1.3)
        m.fin([(z + 0.06, y + 0.1), (z - 0.12, y + 0.34 - abs(k - 1.5) * 0.05), (z - 0.08, y + 0.1)], 0.035, STEEL)
    with m.at((0, 0.66, 0.36), rx=90):
        m.lathe([(0.17, 0), (0.2, 0.06), (0.15, 0.12), (0.16, 0.2), (0.08, 0.3), (0, 0.46)], BRONZE, seg=8, sm=25, mats=[GOLD, IRON, BRONZE, STEEL, STEEL])
    for sg in (1, -1):
        m.curve([(sg * 0.15, 0.72, 0.36), (sg * 0.36, 0.74, 0.5), (sg * 0.36, 0.86, 0.72), (sg * 0.24, 0.98, 0.8)], 0.06, 0.005, IVORY, seg=8, n=4)
        m.ball((sg * 0.27, 0.72, 0.05), 0.06, GLOW, 8, sc=(0.5, 1, 1.6))
    m.ball((0, 0.5, 0), 0.13, GLOW, 10)


@model()
def snare(m):
    base(m, 0.32)
    m.lathe([(0.18, 0.13), (0.2, 0.25), (0.12, 0.4), (0.08, 0.46)], BRONZE, seg=16, mats=[ENAMEL, IVORY, GOLD])
    m.ball((0, 0.52, 0), 0.1, GLOW, 12)
    # a cage of hooked claws
    def claw(i):
        m.curve([(0, 0.3, 0.14), (0, 0.42, 0.36), (0, 0.7, 0.36), (0, 0.86, 0.2), (0, 0.8, 0.1)], 0.04, 0.008, STEEL if i % 2 else IRON, seg=6)
        m.ball((0, 0.42, 0.36), 0.045, GOLD, 8)
    m.around(6, claw)
    for k in range(2):
        with m.at((0, 0.55, 0), rx=60, ry=k * 90): m.torus((0, 0, 0), 0.24, 0.012, CLOTH, seg=24, k=5)


@model()
def watcher(m):
    base(m, 0.26)
    m.around(3, lambda i: m.curve([(0, 0.13, 0.2), (0, 0.4, 0.08), (0, 0.8, 0.04), (0, 1.0, 0.1)], 0.025, 0.018, BRONZE, seg=6))
    m.rod((0, 0.13, 0), (0, 1.0, 0), 0.03, IVORY, 0.02)
    for y in (0.45, 0.7): m.torus((0, y, 0), 0.07, 0.02, ENAMEL, seg=14, k=6)
    with m.at((0, 1.12, 0), rx=90):
        m.torus((0, 0, 0), 0.17, 0.03, GOLD, seg=24)
        m.ball((0, 0, 0), 0.13, GLOW, 16, sc=(1, 0.45, 1))
        m.ball((0, 0.05, 0), 0.05, OBSID, 10, sc=(1, 0.5, 1))
        m.lathe([(0.15, -0.02), (0.1, -0.12), (0, -0.2)], ENAMEL, seg=16)
    for sg in (1, -1): m.plate([(sg * 0.18, 1.12), (sg * 0.36, 1.24), (sg * 0.3, 1.1), (sg * 0.34, 1.0)], 0.02, ENAMEL)


@model()
def ghost(m):
    base(m, 0.28, mat=IRON)
    # twisted veil of smoke
    m.lathe([(0.05, 0.2), (0.16, 0.35), (0.2, 0.55), (0.15, 0.8), (0.08, 0.98), (0, 1.12)], S(0x9fb4c8, 0.2, 0.6), seg=20, lobes=5, amp=0.22, twist=260, sm=80)
    m.lathe([(0.205, 0.52), (0.21, 0.56), (0.2, 0.6)], ENAMEL, seg=20, lobes=5, amp=0.22, twist=260, sm=80)
    m.ball((0, 0.86, 0.1), 0.07, IVORY, 12, sc=(0.9, 1.2, 0.6))
    for sg in (1, -1): m.ball((sg * 0.028, 0.88, 0.14), 0.016, GLOW, 6)
    m.around(3, lambda i: m.curve([(0.1, 0.2, 0.1), (0.25, 0.45, 0), (0.12, 0.75, -0.2), (-0.1, 1.0, -0.15)], 0.02, 0.004, GLOW, seg=5))


@model()
def source(m):
    base(m, 0.36, 8)
    m.lathe([(0.26, 0.13), (0.24, 0.22), (0.12, 0.3), (0.08, 0.9), (0.14, 0.95), (0.14, 1.0), (0.05, 1.05)], IRON, seg=12)
    for i in range(5): m.torus((0, 0.38 + i * 0.11, 0), 0.15 - i * 0.012, 0.035, BRONZE if i % 2 else ENAMEL, seg=18, k=6)
    m.ball((0, 1.2, 0), 0.13, GLOW, 16)
    m.around(4, lambda i: m.curve([(0, 0.2, 0.24), (0, 0.5, 0.3), (0, 1.0, 0.24), (0, 1.36, 0.1), (0, 1.42, 0.02)], 0.03, 0.012, GOLD, seg=6), 45)


@model()
def host(m):
    base(m, 0.44, 6)
    # three bodies braided into one tower
    def one(i):
        m.curve([(0, 0.13, 0.3), (0.12, 0.4, 0.2), (0.05, 0.7, 0.16), (-0.05, 0.85, 0.2)], 0.06, 0.08, IRON, seg=8, n=4)
        with m.at((-0.05, 0.5, 0.22)):
            m.lathe([(0.05, 0.25), (0.15, 0.33), (0.17, 0.46), (0.12, 0.58), (0, 0.66)], IVORY, seg=10, mats=[BRONZE, IVORY, ENAMEL, GOLD])
            m.ball((0, 0.5, 0.15), 0.04, GLOW, 8)
            m.curve([(0.1, 0.4, 0.1), (0.16, 0.7, 0.14), (0.12, 0.95, 0.2)], 0.022, 0.004, STEEL, seg=5, n=3)
    m.around(3, one)
    m.torus((0, 0.62, 0), 0.24, 0.035, GOLD, seg=20, k=6)
    m.lathe([(0.12, 0.13), (0.08, 0.6), (0.1, 1.1), (0, 1.2)], OBSID, seg=6, sm=20)
    m.gem((0, 1.38, 0), 0.1, 0.18, GLOW)


@model()
def premise(m):
    base(m, 0.44, 24)
    m.lathe([(0.34, 0.13), (0.34, 0.2), (0.26, 0.24), (0.26, 0.3), (0.16, 0.36), (0.1, 0.7), (0.2, 0.8), (0.22, 0.84), (0, 0.84)], IVORY, seg=24, mats=[OBSID, GOLD, OBSID, IVORY, IVORY, ENAMEL, GOLD, GOLD])
    # an armillary crown around a burning axiom
    c = (0, 1.14, 0)
    m.gem(c, 0.13, 0.22, GLOW, 6)
    for rx, rz in ((90, 0), (60, 50), (60, -50)):
        with m.at(c, rx=rx, rz=rz): m.torus((0, 0, 0), 0.28, 0.018, GOLD, seg=24, k=5)
    m.torus(c, 0.33, 0.022, ENAMEL, seg=32, k=6)
    m.around(4, lambda i: m.curve([(0, 0.8, 0.18), (0, 0.95, 0.36), (0, 1.25, 0.38), (0, 1.5, 0.2), (0, 1.62, 0.08)], 0.035, 0.008, GOLD, seg=6), 45)
    m.gem((0, 1.62, 0), 0.05, 0.1, IVORY, 4)


# ------------------------------------------------------------------ biotechs
@model()
def seed(m):
    root(m, 0.26)
    pod = S(0xc8a060, 0.4); pod2 = S(0x8c6a3a, 0.5)
    m.lathe([(0.05, 0.08), (0.17, 0.16), (0.22, 0.32), (0.18, 0.5), (0.08, 0.64), (0, 0.72)], pod, seg=24, lobes=6, amp=0.12, twist=70, sm=85)
    m.around(6, lambda i: m.curve([(0, 0.12, 0.12), (0.03, 0.32, 0.245), (0.07, 0.5, 0.2), (0.06, 0.66, 0.07)], 0.018, 0.008, pod2, seg=5), 90)
    m.around(5, lambda i: m.leaf([(0, 0.08, 0.1), (0, 0.2, 0.26), (0, 0.36, 0.3)], 0.09, FLESH), 20)
    m.ball((0, 0.7, 0), 0.045, SAC, 10)


@model()
def fodder(m):
    root(m, 0.24)
    m.blob([((0, 0.28, 0), (0.2, 0.18, 0.22)), ((0, 0.36, 0.16), 0.12)], FLESH, res=0.025, target=700, warp=0.012, freq=14)
    m.ball((0, 0.42, -0.04), 0.13, HIDE, 12, sc=(1.1, 0.6, 1.1))
    for sg in (1, -1):
        m.ball((sg * 0.06, 0.4, 0.26), 0.03, OBSID, 8)
        m.curve([(sg * 0.05, 0.46, 0.14), (sg * 0.1, 0.58, 0.18), (sg * 0.14, 0.62, 0.26)], 0.015, 0.01, FLESH2, seg=5)
        m.ball((sg * 0.14, 0.62, 0.26), 0.025, SAC, 8)


@model(ao=0.4)
def leviathan(m):
    root(m, 0.44, TEAL2)
    body = [((0, 0.5, 0.25), (0.3, 0.26, 0.34)), ((0, 0.52, -0.1), (0.28, 0.25, 0.3)), ((0, 0.45, 0.55), (0.2, 0.15, 0.2)),
            ((0, 0.5, -0.3), (0.1, 0.42, -0.6), 0.14), ((0.1, 0.42, -0.6), (0.3, 0.5, -0.78), 0.08)]
    for sg in (1, -1):
        for z in (0.25, -0.15): body.append(((sg * 0.2, 0.42, z), (sg * 0.36, 0.12, z + 0.05), 0.08))
    m.blob(body, TEAL, res=0.035, target=2200, warp=0.012, freq=9, mats=lambda p: BONE if p.y < 0.36 and abs(p.x) < 0.24 else TEAL)
    for i in range(6):  # shell plates
        z = 0.42 - i * 0.17; y = 0.74 - abs(i - 1.5) * 0.035; w = 0.3 - abs(i - 1.5) * 0.03
        with m.at((0, y - 0.06, z), rx=-12 + i * 6): m.ball((0, 0, 0), w, HIDE if i % 2 == 0 else TEAL2, 14, sc=(1, 0.35, 0.5))
        m.rod((0, y, z), (0, y + 0.2 - i * 0.02, z - 0.1), 0.045, BONE, 0.0, seg=6)
    for sg in (1, -1):
        m.ball((sg * 0.15, 0.52, 0.62), 0.04, SAC, 8)
        m.curve([(sg * 0.12, 0.38, 0.66), (sg * 0.26, 0.3, 0.85), (sg * 0.2, 0.42, 1.0)], 0.04, 0.005, BONE, seg=6)
        for k in range(3): m.ball((sg * 0.29, 0.52, 0.2 - k * 0.16), 0.035, SAC, 8)
    m.leaf([(0.28, 0.5, -0.76), (0.42, 0.56, -0.86), (0.55, 0.6, -0.8)], 0.12, HIDE)


@model()
def prowler(m):
    root(m, 0.32)
    fur, fur2 = S(0x6e5a3c, 0.6), S(0x4a3c2a, 0.65)
    b = [((0, 0.52, 0.15), (0.15, 0.16, 0.22)), ((0, 0.5, -0.22), (0.13, 0.13, 0.16)), ((0, 0.52, 0.1), (0, 0.5, -0.2), 0.1),
         ((0, 0.56, 0.28), (0, 0.62, 0.42), 0.08), ((0, 0.62, 0.48), (0.1, 0.09, 0.13)), ((0, 0.59, 0.52), (0, 0.57, 0.66), 0.05)]
    for sg in (1, -1):
        b += [((sg * 0.1, 0.48, 0.2), (sg * 0.14, 0.28, 0.26 + sg * 0.06), 0.05), ((sg * 0.14, 0.28, 0.26 + sg * 0.06), (sg * 0.14, 0.1, 0.3 + sg * 0.08), 0.035),
              ((sg * 0.1, 0.48, -0.24), (sg * 0.15, 0.3, -0.14), 0.06), ((sg * 0.15, 0.3, -0.14), (sg * 0.14, 0.1, -0.28), 0.035)]
    m.blob(b, fur, res=0.022, target=1800, mats=lambda p: fur2 if p.y < 0.25 else fur)
    m.curve([(0, 0.52, -0.34), (0, 0.6, -0.55), (0.12, 0.8, -0.62), (0.2, 0.9, -0.5)], 0.04, 0.01, fur2, seg=6)
    for i in range(7):  # a mane of leaves
        a = math.radians(-90 + i * 30)
        m.leaf([(math.sin(a) * 0.08, 0.6 + math.cos(a) * 0.08, 0.34), (math.sin(a) * 0.2, 0.62 + math.cos(a) * 0.2, 0.22), (math.sin(a) * 0.26, 0.62 + math.cos(a) * 0.26, 0.05)], 0.06, HIDE if i % 2 else FLESH)
    for sg in (1, -1):
        m.ball((sg * 0.065, 0.65, 0.57), 0.022, SAC, 8)
        m.rod((sg * 0.06, 0.68, 0.44), (sg * 0.1, 0.82, 0.38), 0.035, fur2, 0.0, seg=5)


@model()
def kite(m):
    root(m, 0.26)
    m.curve([(0, 0.08, 0), (0.05, 0.4, -0.05), (0, 0.8, 0)], 0.02, 0.012, FLESH2, seg=5)
    with m.at((0, 0.95, 0), rx=-10):
        m.curve([(0, 0, -0.4), (0, 0.02, 0), (0, 0, 0.3)], lambda t: 0.015 + 0.07 * math.sin(math.pi * t ** 1.3), None, CORAL, seg=10)
        for sg in (1, -1):
            for k, (dz, L) in enumerate(((0.1, 0.62), (-0.08, 0.48))):
                pts = [(sg * 0.04, 0, dz), (sg * L * 0.5, 0.1, dz + 0.02 - k * 0.1), (sg * L, 0.16 - k * 0.08, dz - 0.12 - k * 0.14)]
                m.leaf(pts, 0.13 - k * 0.02, HIDE if k == 0 else S(0xe8d8b0, 0.5), fold=0.1, m2=CORAL)
                m.curve(pts, 0.015, 0.005, BONE, seg=4)
        m.ball((0, 0.03, 0.26), 0.05, SAC, 10)
        for sg in (1, -1): m.curve([(0, 0, -0.38), (sg * 0.08, -0.05, -0.6), (sg * 0.16, 0.02, -0.85)], 0.012, 0.004, HIDE, seg=4)


@model()
def oracle(m):
    root(m, 0.36, S(0x4e3a4a, 0.6))
    pale = S(0xd9c7c0, 0.45)
    m.blob([((0, 0.2, 0), (0.26, 0.16, 0.26)), ((0, 0.25, 0), (0, 0.7, 0), 0.1), ((0, 0.85, 0), (0.17, 0.2, 0.17)), ((0, 1.08, 0.02), 0.13)], pale, res=0.025, target=1500, warp=0.01,
           mats=lambda p: PLUM if p.y < 0.62 else pale)
    m.around(7, lambda i: m.leaf([(0, 0.68, 0.1), (0, 0.85, 0.34), (0, 1.1, 0.42), (0, 1.3, 0.36)], 0.12, HIDE, m2=PLUM, n=4))
    m.around(5, lambda i: m.curve([(0, 0.3, 0.15), (0.1, 0.15, 0.3), (0.05, 0.08, 0.42)], 0.05, 0.015, PLUM, seg=6))
    m.ball((0, 1.32, 0), 0.08, GLOW, 12)
    m.ball((0, 1.08, 0.13), 0.04, SAC, 8, sc=(1.4, 0.7, 0.6))


@model()
def seer(m):
    root(m, 0.28)
    st = S(0x7d8f9a, 0.45)
    m.curve([(0, 0.08, 0), (0.08, 0.4, -0.05), (-0.06, 0.75, 0), (0, 1.0, 0.05)], 0.09, 0.045, st, seg=10)
    m.ball((0, 1.12, 0.06), 0.17, IVORY, 18)
    m.ball((0, 1.13, 0.19), 0.1, SAC, 14, sc=(1, 1, 0.5))
    m.ball((0, 1.13, 0.235), 0.045, OBSID, 10, sc=(0.6, 1.2, 0.4))
    m.around(6, lambda i: m.leaf([(0, 1.0, 0.08), (0, 1.08, 0.24), (0, 1.26, 0.24)], 0.07, HIDE, m2=st), 30)
    for k, (a, y) in enumerate(((40, 0.5), (-50, 0.65), (160, 0.55))):
        with m.at(ry=a):
            m.curve([(0, y, 0), (0, y + 0.1, 0.2), (0, y + 0.25, 0.26)], 0.025, 0.015, st, seg=5)
            m.ball((0, y + 0.28, 0.27), 0.05, SAC, 10)


@model()
def bastion(m):
    root(m, 0.44, S(0x5a4a3a, 0.7))
    bark, moss = S(0x7a6450, 0.8), S(0x6f8a3e, 0.8)
    b = [((0, 0.3, 0), (0.34, 0.3, 0.34)), ((0, 0.62, 0), (0.24, 0.22, 0.24))]
    for i in range(6):
        a = i * math.pi / 3; b.append(((math.cos(a) * 0.2, 0.4, math.sin(a) * 0.2), (math.cos(a) * 0.42, 0.08, math.sin(a) * 0.42), 0.08))
    m.blob(b, bark, res=0.035, target=1600, warp=0.03, freq=8, mats=lambda p: moss if p.y > 0.68 else bark)
    m.around(8, lambda i: m.curve([(0, 0.45, 0.28), (0, 0.6, 0.46), (0, 0.82, 0.5)], 0.045, 0.004, BONE, seg=5), 22)
    m.around(5, lambda i: m.ball((0, 0.86, 0.12), 0.08, HIDE if i % 2 else CORAL, 10, sc=(1, 0.6, 1)))
    m.ball((0, 0.95, 0), 0.1, SAC, 12)
    m.around(6, lambda i: m.ball((0, 0.42, 0.35), 0.04, SAC, 8))


# ------------------------------------------------------------------ board furniture
@model(ao=0.5)
def crux(m):
    """Inlaid dais; the floating crystal is separate."""
    m.lathe([(0.78, 0), (0.78, 0.03), (0.7, 0.05), (0.7, 0.06), (0, 0.06)], OBSID, seg=6, a0=30, sm=20, mats=[GOLD, GOLD, ENAMEL, OBSID])
    m.lathe([(0.6, 0.06), (0.58, 0.075), (0.5, 0.075), (0.48, 0.06)], GLOW, seg=6, a0=30, sm=20)
    def post(i):
        with m.at((0, 0, 0.74)):
            m.lathe([(0.07, 0), (0.05, 0.3), (0.035, 0.5), (0, 0.56)], GOLD, seg=6, sm=20)
            m.gem((0, 0.66, 0), 0.04, 0.08, GLOW, 4)
    m.around(3, post, 30)


@model(ao=0, ground=False)
def crystal(m):
    m.gem((0, 0, 0), 0.16, 0.34, GLOW, 6)
    with m.at(rx=70): m.torus((0, 0, 0), 0.3, 0.015, GOLD, seg=28, k=5)
    with m.at(rx=-70, rz=40): m.torus((0, 0, 0), 0.25, 0.012, GOLD, seg=28, k=5)


@model(ao=0.2)
def grove(m):
    """Stylised forest: turned spires like carved game scenery."""
    trunk = S(0x4a3526, 0.7); g1, g2, g3 = S(0x2f6b4a, 0.5), S(0x3f8a55, 0.5), S(0x24543f, 0.5)
    for (x, z, h, r, g) in ((0, 0, 0.95, 0.2, g1), (0.26, 0.1, 0.65, 0.15, g2), (-0.2, 0.18, 0.55, 0.14, g3), (0.02, -0.26, 0.7, 0.15, g2)):
        m.rod((x, 0, z), (x, h * 0.4, z), 0.03, trunk, seg=6)
        for k in range(3):
            y = h * (0.25 + k * 0.22); rr = r * (1 - k * 0.25)
            m.lathe([(0, y), (rr, y + 0.03), (rr * 0.8, y + h * 0.12), (0, y + h * 0.36)], g, (x, 0, z), seg=10, sm=60)


@model(ao=0.2)
def grove2(m):
    trunk = S(0x5a4030, 0.7)
    for (x, z, h, r, c) in ((0, 0, 0.7, 0.24, 0x4f8a3c), (0.28, -0.12, 0.5, 0.17, 0x7a9a3a), (-0.24, -0.05, 0.45, 0.16, 0x3a7a50)):
        m.curve([(x, 0, z), (x + 0.03, h * 0.4, z), (x, h * 0.7, z)], 0.035, 0.02, trunk, seg=6, n=3)
        m.blob([((x, h * 0.8, z), r * 0.8), ((x + r * 0.6, h * 0.72, z + r * 0.3), r * 0.55), ((x - r * 0.5, h * 0.75, z - r * 0.3), r * 0.6), ((x, h * 0.98, z), r * 0.5)], S(c, 0.6), res=0.04, target=220, warp=0.03, freq=12)


@model(ao=0.15)
def reeds(m):
    g, c = S(0x7d8a4a, 0.6), S(0x5a3a24, 0.7)
    for i in range(9):
        a = i * 2.4; d = 0.05 + 0.03 * i; x, z = math.cos(a) * d, math.sin(a) * d; h = 0.3 + 0.25 * m.rng.random()
        tip = (x * 1.5, h, z * 1.5)
        m.curve([(x, 0, z), (x * 1.1, h * 0.5, z * 1.1), tip], 0.014, 0.004, g, seg=4, n=2)
        if i % 3 == 0: m.rod((x * 1.4, h * 0.8, z * 1.4), (x * 1.47, h * 0.95, z * 1.47), 0.025, c, seg=6)
    for i in range(3): m.lathe([(0.1, 0), (0.1, 0.012)], S(0x4f7a48, 0.4), (math.cos(i * 2.1) * 0.4, 0, math.sin(i * 2.1) * 0.4), seg=10)


@model(ao=0.3)
def rampart(m):
    st, st2 = S(0x9a948a, 0.8), S(0x7d776e, 0.85)
    m.box((0, 0.16, 0), (0.9, 0.32, 0.2), st, bev=0.02, top=0.94)
    m.box((0, 0.33, 0), (0.94, 0.05, 0.24), st2, bev=0.01)
    for i in range(4): m.box((-0.36 + i * 0.24, 0.41, 0), (0.14, 0.12, 0.2), st, bev=0.015)
    for i in range(3): m.box((-0.3 + i * 0.3, 0.1 + (i % 2) * 0.12, 0.1), (0.2, 0.08, 0.03), st2, bev=0.008)


@model(ao=0.15)
def flowers(m):
    for i in range(5):
        a = i * 2.4; d = 0.08 + 0.07 * i; x, z = math.cos(a) * d, math.sin(a) * d; h = 0.12 + 0.2 * m.rng.random()
        m.rod((x, 0, z), (x, h, z), 0.01, FLESH2, seg=4)
        c = S((0xf2a0c0, 0xffe080, 0xc0a0ff)[i % 3], 0.5, glow=0.15)
        m.lathe([(0, h - 0.02), (0.09, h + 0.03), (0.07, h + 0.04), (0, h)], c, (x, 0, z), seg=10, lobes=5, amp=0.35)
        m.leaf([(x, 0, z), (x + 0.16, 0.08, z + 0.04)], 0.04, FLESH, n=3)


@model(ao=0.2)
def pylon(m):
    m.lathe([(0.08, 0), (0.08, 0.04), (0.04, 0.08), (0.03, 0.3)], IRON, seg=6, sm=20)
    m.ball((0, 0.33, 0), 0.045, S(0x80e0ff, 0.3, glow=1), 8)


@model(ao=0.1)
def trap(m):
    """A face-down card hovering in a wire frame."""
    with m.at((0, 0.03, 0), ry=20):
        m.box((0, 0, 0), (0.34, 0.02, 0.48), ENAMEL, bev=0.005)
        m.box((0, 0.012, 0), (0.28, 0.01, 0.42), OBSID, bev=0)
        m.prism([(0, -0.12), (0.08, 0), (0, 0.12), (-0.08, 0)], 0.015, 0.03, GLOW, bev=0)
    m.torus((0, 0.02, 0), 0.42, 0.012, GLOW, seg=6, k=4)


@model(ao=0.1)
def embers(m):
    ch = S(0x2a2422, 0.9)
    for i in range(5):
        a = i * 1.3
        m.rod((math.cos(a) * 0.3, 0.03, math.sin(a) * 0.3), (math.cos(a + 2) * 0.1, 0.12, math.sin(a + 2) * 0.1), 0.045, ch, 0.03, seg=6)
    for i in range(6): m.ball((math.cos(i) * 0.2, 0.03, math.sin(i * 1.7) * 0.2), 0.04, S(0xff6020, 0.5, glow=1), 6)


@model(ao=0, ground=False)
def shard(m): m.raw([(0, 0.1, 0), (0.08, -0.05, 0.05), (-0.08, -0.04, 0.05), (0, -0.06, -0.09)], [(0, 2, 1), (0, 1, 3), (0, 3, 2), (1, 2, 3)], S(0xffffff, 0.4, 0.5), sm=5)


if __name__ == '__main__':
    reset()
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    only = [a for a in args if not a.endswith('.png')]
    out = []
    for name, (fn, ao, gr) in MODELS.items():
        if only and name not in only: continue
        for q, suf in ((1.0, ''), (0.5, '_lo')):
            if args and suf: continue
            m = Model(name, q); fn(m); md = m.finish(ao, gr); md['name'] = name + suf; out.append(md)
            if not suf: print(f'{name:10s} {len(md["tri"]):6d} tris  h={md["pos"][:, 1].max():.2f}', flush=True)
    if args and args[0].endswith('.png'):
        import preview; preview.sheet(out, args[0])
    else: save(out, 'pieces.bin')
