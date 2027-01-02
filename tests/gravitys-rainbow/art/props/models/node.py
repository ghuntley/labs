# A clandestine relay of the We-System: a suitcase wireless on a field crate, with valves, a Morse key,
# a cable reel and a telescopic aerial that rises when the node is secured.
from _common import *

def make():
    p = Prop('node', 1024, scale=1.4, ground=0.0, lods=(0.45, 0.15), dust=0.15); p.cls('body', glow=5); p.meta['blob'] = 0.55
    wood = W('#5e5a44', 'raw', 0.8, size=0.9, worn=0.8, dirt=0.6, keep=0.1); fe = IRON(rust=0.4)
    hide = LE('#4e3020', 0.5, worn=0.8, size=0.35); brass = BRASS(size=0.25, tarnish=0.5)
    def crackle(X, o):
        f1, f2, _ = cells(X.P, 400, 3); o.h = o.h + ss(0, 0.3, f2 - f1) * 0.0004
    panel = PM('#26282a', 0.55, worn=0.5, rust=0, dirt=0.3, size=0.5, fn=crackle); bak = BAK('#17120f', 0.28)
    crate(p, 0.62, 0.46, 0.44, wood, wood, 0.018, 0.07, metal=fe)
    p.decal(text('WS-7', 'chalk'), (0.0, 0.25, 0.2), (0, 0, 1), w=0.26, depth=0.05, c='#d8d4c8', wear=0.5)
    y = 0.46; W_, D_, H_ = 0.5, 0.34, 0.13
    # suitcase shell
    p.rb(hide, 0, y + 0.012, 0, W_, 0.024, D_, 0.008)
    for s in (-1, 1):
        p.rb(hide, s * (W_ / 2 - 0.01), y + H_ / 2, 0, 0.02, H_, D_, 0.008); p.rb(hide, 0, y + H_ / 2, s * (D_ / 2 - 0.01), W_, H_, 0.02, 0.008)
        for t in (-1, 1): p.rb(brass, s * (W_ / 2 - 0.015), y + 0.015, t * (D_ / 2 - 0.015), 0.04, 0.035, 0.04, 0.01)
        p.box(brass, s * 0.15 - 0.02, y + H_ - 0.04, D_ / 2, s * 0.15 + 0.02, y + H_ - 0.005, D_ / 2 + 0.008, 0.002)
    p.tube(hide, spline([(-0.07, y + 0.07, D_ / 2), (-0.05, y + 0.06, D_ / 2 + 0.035), (0.05, y + 0.06, D_ / 2 + 0.035), (0.07, y + 0.07, D_ / 2)], 4), 0.011, 6)
    top = y + H_ - 0.02; p.box(panel, -W_ / 2 + 0.02, top - 0.01, -D_ / 2 + 0.02, W_ / 2 - 0.02, top, D_ / 2 - 0.02, 0.002)
    # open lid with a code card
    with p.at(0, y + H_, -D_ / 2, rx=-0.22):
        p.rb(hide, 0, D_ / 2, -0.03, W_, D_, 0.02, 0.008)
        for s in (-1, 1): p.rb(hide, s * (W_ / 2 - 0.01), D_ / 2, -0.01, 0.02, D_, 0.05, 0.006); p.rb(hide, 0, D_ / 2 + s * (D_ / 2 - 0.01), -0.01, W_, 0.02, 0.05, 0.006)
        p.box(CL('#5a4a3a', size=0.2), -W_ / 2 + 0.02, 0.02, -0.022, W_ / 2 - 0.02, D_ - 0.02, -0.018, 0)
        doc = document(384, 300, 7, 'SCHEDULE  C', 'ONE TIME', lines=12, form=True)
        p.add(Surf('image', '#e0d8c8', 0.8, img=srgb2lin(doc[..., :3]), dens=2.5, noedge=True), quad((-0.13, -0.1, 0), (0.26, 0, 0), (0, 0.2, 0), uv=(0, 0, 1, 1)), T(-0.06, 0.17, -0.016))
        # headphones hung in the lid
        p.tube(STEEL(), [(0.15 + math.cos(a) * 0.06, 0.17 + math.sin(a) * 0.08, 0.0) for a in np.linspace(-0.3, PI + 0.3, 14)], 0.005, 5)
        for s in (-1, 1): p.cyl(bak, 0.15 + s * 0.058, 0.13, -0.015, 0.035, 0.03, 16, axis='z', bev=0.008)
    # controls on the deck
    with p.at(-0.13, top, 0.03, rx=-PI / 2):
        gauge(p, 0, 0, 0, 0.06, dial('Mc/s', 6, 12, needle=None, px=256, bg='#e8d8b0', red=None), depth=0.012)
    def lit(X, o): o.set(e=o.c * np.float32([1.0, 0.7, 0.35]) * 0.5)
    p.pieces[-1].mat = p.pieces[-1].mat.but(fn=lit)
    with p.on('tune', (-0.13, top + 0.012, 0.03)): p.box(GLOW('#ff5020', 0.8), -0.132, top + 0.011, -0.02, -0.128, top + 0.014, 0.03, 0)
    with p.at(0.0, top, 0.07, rx=-PI / 2): gauge(p, 0, 0, 0, 0.035, dial('mA', 5, 100, needle=0.4, px=192, a0=-50, a1=50), rim=bak, depth=0.012)
    p.pieces[-1].mat = p.pieces[-1].mat.but(fn=lit)
    for i, (x, z, r) in enumerate(((-0.13, 0.125, 0.02), (0.0, -0.0, 0.024), (0.08, 0.0, 0.016), (0.08, 0.07, 0.016), (-0.2, -0.08, 0.016))):
        p.lathe(bak, x, top, z, [(r * 1.2, 0), (r * 1.2, 0.004), (r, 0.006), (r * 0.9, 0.024), (0, 0.026)], 14)
        p.box(FLAT('#d8d0c0'), x - 0.002, top + 0.024, z - r * 0.8, x + 0.002, top + 0.027, z, 0)
    # valves
    for i in range(4):
        x, z = -0.1 + i * 0.065, -0.09; hgt = 0.09 if i % 2 else 0.11
        p.cyl(bak, x, top, z, 0.02, 0.02, 12)
        p.lathe(GLOW('#ff8a30', 0.9), x, top + 0.02, z, smoothprof([(0.016, 0), (0.019, 0.02), (0.019, hgt * 0.6), (0.012, hgt * 0.8), (0, hgt * 0.85)], 2), 12)
        with p.mode(lodk=1):
            for k in range(3): a = k * TAU / 3; p.rod(STEEL(), (x + math.cos(a) * 0.026, top, z + math.sin(a) * 0.026), (x + math.cos(a) * 0.026, top + hgt + 0.02, z + math.sin(a) * 0.026), 0.002, 4)
            p.torus(STEEL(), x, top + hgt + 0.02, z, 0.026, 0.003, 12, 4)
    # morse key
    p.box(bak, 0.13, top, 0.02, 0.21, top + 0.012, 0.14, 0.003)
    with p.on('key', (0.17, top + 0.03, 0.05)):
        p.box(brass, 0.165, top + 0.026, 0.03, 0.175, top + 0.034, 0.12, 0.002); p.cyl(bak, 0.17, top + 0.034, 0.115, 0.016, 0.012, 12, bev=0.004)
    p.box(brass, 0.155, top + 0.01, 0.04, 0.185, top + 0.03, 0.06, 0.002)
    # coil
    for k in range(8): p.torus(COPPER(size=0.2), 0.15 + k * 0.008, top + 0.03, -0.08, 0.022, 0.004, 12, 4, axis='x')
    # telescopic aerial clamped to the crate
    ax, az = 0.36, -0.12
    p.cyl(fe, ax, 0.0, az, 0.022, 0.75, 10)
    for yy in (0.12, 0.38): p.box(fe, 0.3, yy, az - 0.02, ax, yy + 0.04, az + 0.02, 0.004)
    for k in range(3): p.lathe(CER('#d8d0c0'), ax, 0.75 + k * 0.03, az, [(0.015, 0), (0.035, 0.008), (0.035, 0.016), (0.015, 0.03)], 12)
    with p.on('mast', (ax, 0.84, az)):
        p.cyl(STEEL(size=0.3), ax, 0.2, az, 0.012, 0.75, 8, r2=0.008)
        for k in range(3):
            a = k * TAU / 3; p.rod(brass, (ax, 0.9, az), (ax + math.cos(a) * 0.16, 0.84, az + math.sin(a) * 0.16), 0.004, 4)
        p.cyl(brass, ax, 0.94, az, 0.02, 0.03, 10); p.ball(GLOW('#ffb040', 1.0), ax, 1.0, az, 0.032, 14)
        p.torus(brass, ax, 1.0, az, 0.04, 0.004, 14, 4)
    p.mark('tip', ax, 1.0, az)
    # cable reel and leads
    with p.at(-0.47, 0.17, 0.05, ry=0.3):
        for s in (-1, 1):
            p.cyl(fe, s * 0.09 - 0.008, 0, 0, 0.17, 0.016, 20, axis='x', bev=0.004)
        p.lathe(RUB('#1e1c1a', 0.6), -0.08, 0, 0, [(0.12 + 0.006 * (k % 2), k * 0.016) for k in range(11)], 18, axis='x', angle=80)
        p.cyl(STEEL(), -0.13, 0, 0, 0.02, 0.26, 8, axis='x')
    p.tube(RUB('#1e1c1a', 0.6), spline([(-0.45, 0.29, 0.05), (-0.36, 0.4, 0.1), (-0.3, 0.62, 0.05), (-0.2, top + 0.01, -0.02)], 6), 0.007, 5)
    p.tube(CL('#7a1c14', size=0.05), spline([(0.2, top, -0.12), (0.3, top + 0.08, -0.16), (ax, 0.8, az)], 6), 0.005, 5)
    p.tube(RUB('#1e1c1a', 0.6), spline([(0.1, y + 0.05, -0.17), (0.15, 0.3, -0.3), (0.3, 0.01, -0.4), (0.7, 0.01, -0.45), (1.0, 0.01, -0.2)], 6), 0.01, 5)
    return p
