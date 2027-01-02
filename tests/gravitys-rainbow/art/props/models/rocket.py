# A far, plain silhouette. Deliberately without detail.
from _common import *
def make():
    p = Prop('rocket', 128, scale=14, cull=False, lods=(0.6, 0.4)); p.cls('body', kind='far')
    m = FLAT('#3a3c40', 0.9, var=0.02)
    p.lathe(m, 0, 0, 0, [(0, 0), (0.6, 0)] + [(0.85 * math.sin(min(1, (t + 0.25) / 0.6) * PI / 2) * (1 - max(0, (t - 0.45) / 0.55) ** 1.6), t * 14) for t in np.linspace(0.02, 1, 16)], 16, angle=80)
    for k in range(4):
        with p.at(ry=k * PI / 2 + PI / 4): p.add(m, prism([(0.5, 0.2), (1.8, -0.3), (1.8, 0.9), (0.7, 3.6)], 0.08))
    return p
