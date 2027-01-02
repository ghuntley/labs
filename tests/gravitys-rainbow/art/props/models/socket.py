# Glazed porcelain batten holder sized for Byron. Origin where the bulb's centre sits; the holder is below.
from _common import *

def make():
    p = Prop('socket', 512, scale=0.5, lods=(0.5, 0.2))
    p.cls('body', glow=3)
    por = CER('#ddd5c4', 0.18, dirt=0.5, craze=0.25, worn=0.3); brass = BRASS(size=0.2, tarnish=0.6)
    y = -0.36
    p.lathe(por, 0, y, 0, smoothprof([(0, 0), (0.15, 0), (0.165, 0.012), (0.165, 0.04), (0.15, 0.055), (0.11, 0.07), (0.095, 0.10), (0.092, 0.19), (0.085, 0.205), (0.07, 0.205)], 2), 36, angle=50)
    p.lathe(brass, 0, y, 0, [(0.07, 0.205), (0.068, 0.2), (0.066, 0.12), (0.0, 0.115)], 28)
    for k in range(4): p.torus(brass, 0, y + 0.13 + k * 0.018, 0, 0.066, 0.004, 24, 4)
    p.ring(brass, 0, y + 0.105, 0, 0.09, 0.1, 0.022, 32, bev=0.004)
    p.add(GLOW('#ffb060', 1.0), torus(0.094, 0.006, 32, 6), T(0, y + 0.16, 0))
    for s in (-1, 1):
        p.cyl(brass, s * 0.135, y + 0.055, 0, 0.014, 0.012, 10, bev=0.003); p.box(FLAT('#111111'), s * 0.135 - 0.012, y + 0.066, -0.002, s * 0.135 + 0.012, y + 0.069, 0.002, 0)
    # twisted cloth flex
    for k, c in enumerate(('#5a2a20', '#2a2622')):
        t = np.linspace(0, 1, 60); a = t * 30 + k * PI
        p.tube(CL(c, size=0.05), np.c_[0.16 + t * 0.25 + 0 * a, y + 0.03 - t ** 2 * 0.5 + np.cos(a) * 0.008, np.sin(a) * 0.008 + 0.02], 0.008, 5, caps=False)
    return p
