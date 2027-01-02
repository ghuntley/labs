# A ten-hole diatonic harmonica, weathered by the stream. Lies along x.
from _common import *
def make():
    p = Prop('harmonica', 512, scale=0.12, lods=(0.5, 0.2), cull=False); p.cls('body')
    L, D, H = 0.102, 0.028, 0.019; k = 1.3
    with p.at(sc=k):
        cover = MT('#b8b4aa', 0.25, size=0.08, tarnish=0.6, rust=0.12, dirt=0.5, polish=0.6)
        comb = W('#7a4a28', 'fine', 0.5, size=0.1, worn=0.5)
        # comb with ten cells
        p.box(comb, -L / 2, 0.006, -D / 2, L / 2, 0.013, 0.0, 0.0006)
        for i in range(11):
            x = -0.04 + i * 0.008; w = 0.0022 if 0 < i < 10 else 0.004
            x0, x1 = (-L / 2, x + 0.001) if i == 0 else (x - 0.001, L / 2) if i == 10 else (x - w / 2, x + w / 2)
            p.box(comb, x0, 0.006, -0.002, x1, 0.013, D / 2, 0.0004)
        p.box(FLAT('#0a0806', 0.9), -0.04, 0.0065, 0.0, 0.04, 0.0125, 0.002, 0)
        for s in (1, -1):
            yb = 0.013 if s > 0 else 0.006
            p.box(BRASS(size=0.08, tarnish=0.7), -L / 2 + 0.002, yb - 0.0005, -D / 2 + 0.001, L / 2 - 0.002, yb + 0.0005, D / 2 - 0.001, 0)
            # cover plate: arched section, pinched at the ends
            secs = []
            for x in np.linspace(-L / 2 + 0.003, L / 2 - 0.003, 17):
                e = ss(L / 2 - 0.003, L / 2 - 0.014, abs(x)); hh = 0.0008 + 0.0055 * e
                pr = [(D / 2 - 0.002, 0), (D / 2 - 0.003, 0.5), (D / 2 - 0.007, 0.95), (0.0, 1.0), (-D / 2 + 0.006, 0.8), (-D / 2 + 0.001, 0.25), (-D / 2 + 0.001, 0.0)]
                secs.append([(x, yb + s * (0.0004 + v * hh), z) for z, v in pr])
            p.add(cover, skin(secs))
            for x in (-0.045, 0.045): p.cyl(cover, x, yb + s * 0.001 - 0.0005, 0, 0.0018, 0.001, 8)
        p.decal(text('HARMONICA', 'old'), (0, 0.0255, 0.002), (0, 1, 0), up=(0, 0, -1), w=0.06, depth=0.01, c='#3a3630', wear=0.4, bump=-0.0002)
    return p
