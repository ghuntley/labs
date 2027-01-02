# Narrow-gauge works trolley for the tunnel escape. Forward +z, deck at 0.5 m, rider's eye near (0, 1.55, -0.6).
from _common import *

def make():
    p = Prop('cart', 1024, dust=0.25, soot=0.25, scale=3.0)
    p.cls('body', kind='std')
    oak = W('#6e5a44', 'old', 0.8, size=1.2, worn=0.6, dirt=0.6, grey=0.4, bump=0.003)
    iron = PM('#3c4038', 0.55, worn=0.7, rust=0.6, dirt=0.6, chip=0.25, size=1.2)
    bare = IRON(rust=0.45, size=0.8); tread = STEEL(c='#8a8680', r=0.3, rust=0.1)
    red = PM('#8a2a1c', 0.5, worn=0.7, rust=0.4)
    G, R, WB = 0.5, 0.2, 0.72   # half gauge, wheel radius, half wheelbase
    # wheels
    for i, (sx, sz) in enumerate([(a, b) for b in (1, -1) for a in (1, -1)]):
        c = (sx * G, R, sz * WB)
        with p.on(f'wheel{i}', c):
            with p.at(*c, ry=0 if sx > 0 else PI):
                p.lathe(bare, 0, 0, 0, [(0, -0.06), (0.06, -0.06), (0.07, -0.04), (0.07, -0.015), (0.15, -0.01), (0.16, -0.045), (0.225, -0.045), (0.23, -0.03), (0.2, -0.015)], 28, axis='x', angle=40)
                p.lathe(tread, 0, 0, 0, [(0.2, -0.015), (0.195, 0.045)], 28, axis='x')
                p.lathe(bare, 0, 0, 0, [(0.195, 0.045), (0.16, 0.045), (0.15, 0.012), (0.07, 0.015), (0.065, 0.06), (0, 0.065)], 28, axis='x', angle=40)
                for k in range(6):
                    a = k * TAU / 6; p.beam(bare, (0.015, math.cos(a) * 0.06, math.sin(a) * 0.06), (0.015, math.cos(a) * 0.155, math.sin(a) * 0.155), 0.03, 0.025, 0.005, up=(1, 0, 0))
    for sz in (1, -1):
        p.cyl(bare, -0.66, R, sz * WB, 0.035, 1.32, 10, axis='x')
        for sx in (1, -1):
            x = sx * 0.64
            p.rb(bare, x, R, sz * WB, 0.1, 0.15, 0.17, 0.015)                    # axle box
            p.cyl(bare, x + sx * 0.05, R, sz * WB, 0.05, 0.025, 12, axis='x' if sx > 0 else '-x', bev=0.008)
            for k in range(4):                                                    # leaf spring
                L = 0.5 - k * 0.1; t = np.linspace(-1, 1, 9)
                p.sweep(bare, rrect(0.07, 0.014, 0.004, 1), np.c_[np.full(9, x), 0.29 + k * 0.016 + 0.05 * t ** 2 * (L / 0.5) ** 2, sz * WB + t * L / 2], closed=True)
            for e in (-1, 1): p.box(iron, x - 0.03, 0.3, sz * WB + e * 0.25 - 0.02, x + 0.03, 0.36, sz * WB + e * 0.25 + 0.02, 0.005)
    # chassis channels
    for sx in (1, -1):
        x = sx * 0.66
        p.box(iron, x - 0.05, 0.35, -1.18, x + 0.05, 0.45, 1.18, 0.008)
        with p.mode(lodk=1):
            for k in range(15): p.rivet(iron, (x + sx * 0.05, 0.4, -1.05 + k * 0.15), (sx, 0, 0), 0.012)
    for sz in (1, -1):
        p.box(iron, -0.78, 0.33, sz * 1.12, 0.78, 0.46, sz * 1.2, 0.01)
        p.box(bare, -0.08, 0.36, sz * 1.2, 0.08, 0.43, sz * 1.3, 0.01)
        p.torus(bare, 0, 0.395, sz * 1.36, 0.06, 0.016, 14, 6)
        for sx in (1, -1):
            p.cyl(bare, sx * 0.5, 0.395, sz * 1.2, 0.05, 0.08, 12, axis='z' if sz > 0 else '-z')
            p.lathe(bare, sx * 0.5, 0.395, sz * 1.28, [(0.05, 0), (0.1, 0.01), (0.1, 0.03), (0.07, 0.045), (0, 0.05)], 16, axis='z' if sz > 0 else '-z')
    for z in (-0.4, 0.4): p.box(iron, -0.62, 0.37, z - 0.04, 0.62, 0.45, z + 0.04, 0.006)
    # deck planks
    R_ = random.Random(4)
    for i in range(8):
        x0 = -0.8 + i * 0.2; dz = R_.uniform(-0.015, 0.015)
        p.box(oak, x0 + 0.004, 0.45, -1.2 + dz, x0 + 0.196, 0.5 + R_.uniform(-0.004, 0.004), 1.2 + dz, 0.008)
        with p.mode(lodk=1):
            for z in (-1.1, -0.4, 0.4, 1.1): p.bolt(bare, (x0 + 0.1, 0.5, z), (0, 1, 0), 0.012, 0.008)
    for sx in (1, -1):   # edge angle and stake pockets
        p.box(iron, sx * 0.8 - 0.012, 0.43, -1.2, sx * 0.8 + 0.012, 0.515, 1.2, 0.005)
        for z in (-0.9, -0.3, 0.3, 0.9):
            p.box(iron, sx * 0.81, 0.36, z - 0.05, sx * 0.86, 0.5, z + 0.05, 0.006)
    # low side boards
    for sx in (1, -1):
        for z in (-0.9, 0.3, 0.9): p.box(iron, sx * 0.835 - 0.02, 0.4, z - 0.035, sx * 0.835 + 0.02, 0.74, z + 0.035, 0.006)
        p.box(oak, sx * 0.79 - 0.02, 0.53, -1.05, sx * 0.79 + 0.02, 0.7, 1.05, 0.008)
    # front headboard: timber and iron, kept below the ducked eye line in the middle
    for sx in (1, -1):
        p.box(iron, sx * 0.74 - 0.035, 0.45, 1.1, sx * 0.74 + 0.035, 1.0, 1.17, 0.008)
        p.beam(iron, (sx * 0.74, 0.85, 1.12), (sx * 0.74, 0.5, 0.75), 0.04, 0.04, 0.006)
    for k in range(3): p.box(oak, -0.78, 0.52 + k * 0.13, 1.17, 0.78, 0.64 + k * 0.13, 1.21, 0.008)
    p.pipe(bare, [(-0.74, 0.98, 1.135), (-0.6, 1.02, 1.135), (0.6, 1.02, 1.135), (0.74, 0.98, 1.135)], 0.022, 0.08, 10)
    with p.mode(lodk=1):
        for sx in (1, -1):
            for k in range(3): p.bolt(bare, (sx * 0.74, 0.58 + k * 0.13, 1.1), (0, 0, -1), 0.014)
    # brake lever
    p.box(bare, 0.52, 0.5, 0.82, 0.62, 0.56, 1.0, 0.008)
    p.add(bare, sidep([(0.72 + 0.0, 0.5)] + [(0.91 + math.cos(a) * 0.24, 0.54 + math.sin(a) * 0.24) for a in np.linspace(2.4, 1.0, 8)] + [(1.08, 0.5)], 0.015, 0.004), T(0.63, 0, 0))
    with p.on('lever', (0.57, 0.55, 0.91)):
        p.rod(bare, (0.57, 0.55, 0.91), (0.57, 1.05, 0.72), 0.016, 8)
        p.rod(red, (0.57, 0.95, 0.758), (0.57, 1.1, 0.70), 0.024, 10)
        p.ball(red, 0.57, 1.1, 0.70, 0.03, 10)
    # lamp on the left post
    p.box(bare, -0.76, 0.98, 1.1, -0.72, 1.06, 1.17, 0.005)
    with p.at(-0.74, 1.13, 1.14):
        p.lathe(iron, 0, 0, -0.08, [(0, 0), (0.06, 0), (0.085, 0.04), (0.09, 0.14), (0.1, 0.15), (0.1, 0.17), (0.085, 0.17)], 20, axis='z')
        p.add(GLOW('#ffc880'), disc(0.085, 20).xf(Rx(PI / 2)), T(0, 0, 0.085))
        p.tube(bare, [(-0.06, 0.07, 0), (-0.05, 0.14, 0), (0.05, 0.14, 0), (0, 0, 0)][:3] + [(0.06, 0.07, 0)], 0.008, 6)
    p.mark('lamp', -0.74, 1.13, 1.25)
    # cargo remnants: a coil of cable, a toolbox, a folded tarpaulin
    coil(p, RUB('#222222', 0.6), -0.42, 0.5, 0.72, 0.24, 0.018, 5, 2)
    with p.at(0.2, 0.5, 0.95, ry=0.12):
        tb = PM('#6a2a20', 0.5, worn=0.8, rust=0.4, chip=0.3)
        p.rb(tb, 0, 0.1, 0, 0.46, 0.2, 0.22, 0.012); p.rb(tb, 0, 0.215, 0, 0.47, 0.04, 0.23, 0.012)
        p.pipe(bare, [(-0.1, 0.235, 0), (-0.09, 0.28, 0), (0.09, 0.28, 0), (0.1, 0.235, 0)], 0.008, 0.02)
        for x in (-0.15, 0.15): p.box(STEEL(), x - 0.015, 0.16, -0.122, x + 0.015, 0.22, -0.11, 0.003)
    tarp = CL('#5c5a44', src='rough_linen', size=0.4, fold=0.02, dirt=0.6)
    with p.at(-0.45, 0.5, -0.85, ry=0.3):
        for k in range(3): p.add(tarp, roughen(cushion(0.55 - k * 0.03, 0.06, 0.4, 0.3, 6), 0.012, 8, k), xf(0.01 * k, k * 0.055, 0, 0.08 * k))
    p.decal(text('W 17', 'stencil'), (0.86 - 0.05, 0.615, -0.3), (1, 0, 0), w=0.4, depth=0.05, c='#d8d0b8', wear=0.5)
    p.decal(text('W 17', 'stencil'), (-0.81, 0.615, -0.3), (-1, 0, 0), w=0.4, depth=0.05, c='#d8d0b8', wear=0.5)
    p.decal(text('MAX 5 t', 'stencil'), (0, 0.71, 1.17), (0, 0, -1), w=0.5, depth=0.03, c='#d8d0b8', wear=0.5)
    p.meta.update(wheelR=R)
    return p
