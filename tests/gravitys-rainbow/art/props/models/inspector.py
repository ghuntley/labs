# The cartel's inspector: a black cast-iron electricity meter with one glaring dial, counter drums,
# a governor on top and unscrewing jaws beneath. Origin at centre, about 0.8 m.
from _common import *

def make():
    p = Prop('inspector', 1024, scale=1.0, lods=(0.45, 0.15))
    p.cls('body', glow=5); p.cls('glass', kind='glass', atlas='-', clear=1, alpha=0.1)
    iron = PM('#17181a', 0.38, worn=0.55, rust=0.15, dirt=0.4, size=0.6, chip=0.1)
    brass = BRASS(size=0.3, tarnish=0.55); steel = STEEL(c='#8a8a88', r=0.35, size=0.3); copper = COPPER(size=0.3)
    red = GLOW('#ff2a14', 1.0)
    # case: arched top over a squared body
    out = [(-0.24, -0.2), (0.24, -0.2), (0.24, 0.08)] + [tuple(q) for q in arc(0.24, 0, PI, 20, 0, 0.08)][1:-1] + [(-0.24, 0.08)]
    p.add(iron, extrude(out, 0.2, 0.025, 3, z0=-0.12))
    p.add(iron, extrude(offset2(ccw(out), 0.018), 0.03, 0.008, 2, z0=-0.13))
    for x, y in ((-0.2, -0.16), (0.2, -0.16), (-0.2, 0.1), (0.2, 0.1)): p.bolt(brass, (x, y, 0.08), (0, 0, 1), 0.014)
    # the eye: a big dial behind a heavy bezel
    ey = 0.09
    p.lathe(brass, 0, ey, 0.075, [(0.175, 0), (0.175, 0.02), (0.165, 0.04), (0.15, 0.045), (0.14, 0.035), (0.14, 0.01)], 40, axis='z')
    face = dial('HOURS', 10, 1000, bg='#d8c8a0', a0=-120, a1=120, red=0.75, sub='RATED LIFE 1000', step=2)
    g = disc(0.142, 40).xf(Rx(PI / 2)); g.UV = np.c_[g.P[:, 0] / 0.284 + 0.5, g.P[:, 1] / 0.284 + 0.5]
    fl = srgb2lin(face[..., :3]); p.add(Surf('image', '#ffffff', 0.4, img=fl, eimg=(fl * np.float32([1.0, 0.35, 0.2]) * 0.35).astype(np.float32), dens=2.5, noedge=True, g=0), g, T(0, ey, 0.09))
    with p.on('needle', (0, ey, 0.1)):
        p.add(PM('#a01810', 0.4, worn=0.1, rust=0, emit='#ff3010'), prism([(-0.008, -0.03), (0.008, -0.03), (0.002, 0.125), (-0.002, 0.125)], 0.004), T(0, ey, 0.1))
        p.cyl(brass, 0, ey, 0.095, 0.016, 0.012, 12, axis='z')
    p.add(GLASS(), sphere(0.3, 32, 6, t0=1.08).xf(Rx(PI / 2)), T(0, ey, 0.115 - 0.265))
    # hood over the eye, like a scowl
    hood = [(math.cos(a) * 0.19, ey + math.sin(a) * 0.19, 0.1) for a in np.linspace(0.15, PI - 0.15, 20)]
    p.sweep(iron, [(-0.012, -0.03), (0.012, -0.03), (0.012, 0.07), (-0.012, 0.07)], hood, closed=True, up=(0, 0, 1))
    # counter window
    cv = Canvas(512, 96, '#0c0c0c')
    for i, ch in enumerate('11000'):
        cv.rect(12 + i * 100, 8, 100 + i * 100, 88, '#8a1810' if i == 4 else '#1c1c1c'); cv.text(ch, 56 + i * 100, 50, 70, '#e8e0d0', 'cond')
    p.box(brass, -0.15, -0.165, 0.075, 0.15, -0.095, 0.095, 0.006)
    p.add(Surf('image', '#ffffff', 0.3, img=cv.lin(), dens=3, noedge=True), quad((-0.135, -0.025, 0), (0.27, 0, 0), (0, 0.05, 0), uv=(0, 0, 1, 1)), T(0, -0.13, 0.097))
    # side coils and terminal block
    for s in (-1, 1):
        p.cyl(iron, s * 0.23, -0.02, -0.02, 0.07, 0.03, 16, axis='x' if s > 0 else '-x')
        for k in range(7): p.torus(copper, s * (0.265 + k * 0.012), -0.02, -0.02, 0.05, 0.008, 16, 5, axis='x')
        p.cyl(iron, s * 0.345, -0.02, -0.02, 0.065, 0.02, 16, axis='x' if s > 0 else '-x', bev=0.006)
        p.lathe(CER('#cfc6b4'), s * 0.365, -0.02, -0.02, [(0.03, 0), (0.035, 0.02), (0.02, 0.03), (0.03, 0.045), (0, 0.06)], 12, axis='x' if s > 0 else '-x')
        p.ball(red, s * 0.425, -0.02, -0.02, 0.016, 10)
    p.rb(BAK('#1c1512', 0.3), 0, -0.24, -0.02, 0.36, 0.09, 0.16, 0.012)
    for i in range(4): p.cyl(brass, -0.12 + i * 0.08, -0.24, 0.06, 0.018, 0.02, 6, axis='z')
    # beacon and governor on top
    p.cyl(brass, 0, 0.31, -0.02, 0.05, 0.03, 16, bev=0.005)
    p.lathe(red, 0, 0.34, -0.02, smoothprof([(0.035, 0), (0.036, 0.04), (0.02, 0.07), (0, 0.075)], 2), 16)
    for k in range(4):
        a = k * TAU / 4; p.tube(iron, [(math.cos(a) * 0.045, 0.335, -0.02 + math.sin(a) * 0.045), (math.cos(a) * 0.048, 0.39, -0.02 + math.sin(a) * 0.048), (0, 0.43, -0.02)], 0.005, 4)
    # jaws
    p.cyl(steel, 0, -0.33, -0.02, 0.03, 0.06, 12)
    with p.on('chuck', (0, -0.33, -0.02)):
        p.lathe(steel, 0, -0.37, -0.02, [(0, 0), (0.09, 0), (0.1, 0.01), (0.1, 0.035), (0.06, 0.05), (0, 0.05)], 24)
        for k in range(3):
            a = k * TAU / 3; c, s_ = math.cos(a), math.sin(a)
            with p.on(f'jaw{k}', (c * 0.08, -0.37, -0.02 + s_ * 0.08)):
                with p.at(c * 0.08, -0.37, -0.02 + s_ * 0.08, ry=-a):
                    p.add(steel, prism([(-0.015, 0.01), (0.02, 0.01), (0.06, -0.08), (0.03, -0.17), (-0.03, -0.2), (0.0, -0.15), (0.025, -0.08)], 0.025, 0.005))
                    p.cyl(brass, 0, 0, -0.02, 0.016, 0.04, 8, axis='z')
    p.decal(plate(['PHOEBUS', 'LIFE CONTROL  No. 7'], 512, 128), (0, -0.02, -0.132), (0, 0, -1), w=0.26, depth=0.02, wear=0.2, metal=0.8, rough=0.35)
    # cooling fins on the back
    for i in range(6): p.box(iron, -0.15 + i * 0.06 - 0.008, 0.06, -0.17, -0.15 + i * 0.06 + 0.008, 0.2, -0.12, 0.003)
    p.mark('eye', 0, ey, 0.12); p.mark('beacon', 0, 0.38, -0.02)
    return p
