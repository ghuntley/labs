# A glass-headed map pin, point down, origin at the centre.
from _common import *
def make():
    p = Prop('pin', 256, scale=0.08, cull=False, lods=(0.5, 0.25)); p.cls('body', coat=1.0, coatR=0.05)
    p.lathe(STEEL(c='#c0c0c0', r=0.25, size=0.05, dirt=0), 0, 0, 0, [(0, -0.04), (0.0016, -0.03), (0.0016, 0.012)], 8)
    def f(X, o):
        o.set(c=C('#b01410') * (0.8 + 0.4 * fbm(X.P, 200, 2, 1))[:, None], r=0.12)
    p.add(Surf('custom', f=f, noedge=True), sphere(0.016, 20, 14), T(0, 0.024, 0))
    return p
