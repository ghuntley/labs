# 1930s 35 mm cinema projector: pedestal, mechanism head, arc lamp house and two reel magazines. Lens toward +z.
from _common import *

def make():
    p = Prop('projector', 1024, scale=2.0, ground=0.0, lods=(0.45, 0.15), dust=0.2); p.cls('body', glow=8); p.meta['blob'] = 0.5
    def wrinkle(X, o): o.h = o.h + fbm(X.P, 250, 2, 3) * 0.0008
    green = PM('#2e3a36', 0.5, worn=0.5, rust=0.1, dirt=0.4, size=0.8, fn=wrinkle); blk = PM('#1a1a1a', 0.45, worn=0.5, rust=0.15, size=0.8, fn=wrinkle)
    steel = STEEL(size=0.4); brass = BRASS(size=0.3, tarnish=0.5); alu = MT('#a8a8a4', 0.4, size=0.5, tarnish=0.3)
    # pedestal
    p.lathe(green, 0, 0, 0, [(0, 0), (0.36, 0), (0.36, 0.04), (0.3, 0.08), (0.16, 0.16), (0.11, 0.3), (0.09, 0.8), (0.13, 0.86), (0.13, 0.92), (0, 0.92)], 8, angle=30)
    for k in range(4): a = k * PI / 2 + PI / 4; p.bolt(steel, (math.cos(a) * 0.3, 0.07, math.sin(a) * 0.3), (0, 1, 0), 0.02)
    p.rb(green, 0, 0.96, -0.1, 0.26, 0.08, 0.9, 0.015)
    p.rod(steel, (0.14, 0.9, 0.2), (0.14, 0.75, 0.2), 0.015); p.torus(blk, 0.2, 0.82, 0.2, 0.07, 0.01, 16, 6, axis='x'); p.rod(steel, (0.1, 0.82, 0.2), (0.2, 0.82, 0.2), 0.012)
    # head
    hy = 1.22
    p.rb(green, 0, hy, 0.12, 0.26, 0.44, 0.36, 0.03, 3)
    p.rb(blk, 0.135, hy, 0.12, 0.02, 0.36, 0.28, 0.008)
    p.box(GLOW('#ffd8a0', 0.25), 0.144, hy - 0.08, 0.04, 0.148, hy + 0.1, 0.2, 0)
    for z in (0.04, 0.12, 0.2): p.box(blk, 0.146, hy - 0.09, z - 0.006, 0.152, hy + 0.11, z + 0.006, 0)
    p.cyl(brass, 0.145, hy - 0.13, 0.22, 0.015, 0.025, 10, axis='x')
    with p.on('knob', (-0.14, hy - 0.08, 0.15)):
        p.cyl(steel, -0.13, hy - 0.08, 0.15, 0.05, 0.04, 16, axis='-x', bev=0.01); p.box(blk, -0.175, hy - 0.085, 0.11, -0.168, hy - 0.075, 0.19, 0)
    # lens
    p.lathe(blk, 0, hy + 0.03, 0.3, [(0.07, 0), (0.07, 0.05), (0.05, 0.06), (0.05, 0.2)], 24, axis='z')
    p.lathe(brass, 0, hy + 0.03, 0.3, [(0.05, 0.2), (0.056, 0.2), (0.056, 0.26), (0.046, 0.265), (0.046, 0.25)], 24, axis='z')
    p.add(GLOW('#fff0d8', 1.0), disc(0.046, 20).xf(Rx(PI / 2)), T(0, hy + 0.03, 0.552))
    p.mark('lens', 0, hy + 0.03, 0.57)
    # lamp house
    p.cyl(blk, 0, hy + 0.03, -0.2, 0.09, 0.15, 20, r2=0.07, axis='z')
    p.rb(blk, 0, hy + 0.03, -0.45, 0.36, 0.42, 0.52, 0.04, 3)
    for i in range(7):
        for s in (-1, 1): p.box(GLOW('#ffb060', 0.5) if i % 2 else blk, s * 0.18 - 0.006, hy - 0.08 + i * 0.035, -0.62, s * 0.18 + 0.006, hy - 0.065 + i * 0.035, -0.3, 0)
    p.lathe(blk, 0, hy + 0.23, -0.45, [(0.12, 0), (0.08, 0.08), (0.07, 0.1), (0.07, 0.5), (0.09, 0.52), (0.09, 0.55), (0, 0.56)], 16)
    p.cyl(GLOW('#ff4020', 0.6), 0.18, hy + 0.17, -0.3, 0.025, 0.01, 12, axis='x')
    for x in (-0.08, 0.08): p.cyl(BAK(), x, hy, -0.71, 0.025, 0.06, 10, axis='-z', bev=0.008)
    with p.at(-0.185, hy + 0.1, -0.45, ry=-PI / 2): gauge(p, 0, 0, 0, 0.05, dial('AMPS', 6, 60, needle=0.7, px=192))
    # magazines with open reels on the operating side
    for nm, (y, z) in (('reel0', (hy + 0.52, 0.2)), ('reel1', (hy - 0.42, 0.42))):
        p.beam(green, (0, hy + (0.2 if y > hy else -0.2), 0.15 if y > hy else 0.25), (0, y, z), 0.06, 0.06, 0.01)
        p.lathe(green, -0.06, y, z, [(0, 0), (0.27, 0), (0.28, 0.01), (0.28, 0.09), (0.265, 0.09), (0.265, 0.012), (0, 0.012)], 40, axis='x', angle=40)
        with p.on(nm, (0, y, z)):
            p.cyl(Surf('scan', '#2a1c14', src='Metal009', size=0.2, tint=True, rr=0.3), -0.02, y, z, 0.17 if nm == 'reel0' else 0.11, 0.036, 32, axis='x')
            holes = [circle(0.055, 14, math.cos(a) * 0.15, math.sin(a) * 0.15) for a in np.arange(5) * TAU / 5]
            for x in (-0.026, 0.018): p.add(alu, extrude(circle(0.24, 40), 0.005, holes=holes), T(x, y, z) @ Ry(PI / 2))
            p.cyl(steel, -0.04, y, z, 0.03, 0.09, 12, axis='x')
    # motor and switch box
    p.cyl(blk, -0.24, hy - 0.12, 0.05, 0.08, 0.2, 16, axis='z', bev=0.015)
    p.rb(green, 0.16, 0.6, 0, 0.1, 0.2, 0.16, 0.01); p.rod(BAK('#5a1a10'), (0.21, 0.62, 0), (0.27, 0.68, 0), 0.012)
    p.tube(RUB(), spline([(0.16, 0.5, 0), (0.2, 0.2, -0.1), (0.4, 0.012, -0.3), (0.8, 0.012, -0.5)], 6), 0.012, 6)
    return p
