"""Axehound: sleek and lean on six legs, clad in interlocking sections between skin and shell,
with an angular face, deep black eyes and long antennae."""
from build import Beast
from sculpt import *
from parts import feeler, scale_plate
from quad import spine, leg, toes, tailflesh
import paint as pt


def make():
    B = Beast('axehound', 1024, ao=0.35, low=0.4)
    def sect(p):
        # long overlapping bands that sweep back from the spine, broken into staggered sections
        ax = np.abs(p[:, 0]); u = (p[:, 2] - ax * 0.9 - (p[:, 1] - 1) * 0.5) * 7 + 0.15 * noise(p, 4, 7)
        row = np.floor(u); v = (p[:, 1] * 5 + ax * 3 + row * 0.37) ; f, g = u % 1, v % 1
        return f, g, (np.sin(row * 12.9 + np.floor(v) * 78.2) * 437.5) % 1
    def coat(X):
        p = X.p; m = fbm(p, 3, 3, 1); f, g, r = sect(p); limbk = sstep(0.75, 0.6, p[:, 1]) * sstep(0.1, 0.16, X.ax)
        seam = np.maximum(sstep(0.1, 0.0, f), sstep(0.05, 0.0, np.minimum(g, 1 - g)) * 0.5) * (1 - 0.6 * limbk)
        up = X.n[:, 1] + 0.15 * m + (p[:, 1] - 0.95) * 2.5 * (1 - limbk)
        c = cmix(cmix('#a89478', '#7a5236', sstep(-0.8, -0.1, up)), '#3c2a20', sstep(0.2, 1.0, up) * 0.9)
        c = cmix(c, '#3c2a20', sstep(0.45, 0.1, p[:, 1]) * 0.6)
        c = c * (0.86 + 0.22 * f * (1 - limbk) + 0.1 * (r - 0.5) + 0.06 * m)[:, None]
        c = cmix(c, '#b8a48c', pt.wear(X, 0.2, 0.35)); c = cmix(c, '#1e1410', np.maximum(seam * 0.6, pt.crease(X) * 0.6))
        return dict(col=c, rough=0.4 + 0.08 * (r - 0.5) + 0.25 * seam, occ=1 - 0.25 * seam)
    def bump(X, p):
        f, g, r = sect(p); k = 1 - 0.7 * sstep(0.75, 0.6, p[:, 1])
        return k * 0.004 * (f * sstep(1.0, 0.9, f)) * sstep(0, 0.08, np.minimum(g, 1 - g)) + 0.0008 * fbm(p, 12, 2, 3)
    B.mat('coat', 'shell', coat, bump=bump, soft=0.4)
    B.mat('shell', **pt.chitin('#5e4230', '#221812', '#a89480', 0.2, 0.36, bands=5, tip='#c0b098', worn=0.4))
    B.mat('dark', **pt.chitin('#4a3024', '#1c120e', '#a08870', 0.2, 0.36, tip='#c8b090'))
    B.mat('claw', **pt.hornmat('#2a1e18', '#a89880', 0.1)); B.mat('tooth', **pt.hornmat('#8a7a68', '#e8e0d0', 0.1))
    B.mat('eye', **pt.eye('#080606')); B.mat('maw', **pt.flat('#3a1a1a', 0.3)); B.mat('socket', **pt.flat('#140e0c', 0.4))

    tail = [(0, 0.98, -0.72), (0, 1.0, -1.0), (0, 0.98, -1.26), (0, 0.93, -1.5), (0, 0.88, -1.7)]
    tn = spine(B, (0, 0.95, -0.45), (0, 0.98, 0.1), (0, 1.05, 0.62), (0, 1.2, 0.92), (0, 1.13, 1.02), tail)
    secs = [(-0.85, 0, 0.97, 0.09, 0.09, 0.09), (-0.6, 0, 0.95, 0.21, 0.19, 0.2), (-0.25, 0, 0.98, 0.17, 0.16, 0.15), (0.1, 0, 0.97, 0.22, 0.2, 0.26), (0.42, 0, 0.97, 0.25, 0.23, 0.32), (0.65, 0, 1.02, 0.18, 0.18, 0.21)]
    core = body(secs); at = lambda z: core.at(np.clip(z, -0.85, 0.65))

    s = Sculpt(0.014, 'coat', 'root', 7000); s.soft = 0.05
    s.add(inter(core, plane((0, 0, -0.1), (0, 0, 1))), 0, bone='root'); s.add(inter(core, plane((0, 0, -0.1), (0, 0, -1))), 0.02, bone='chest')
    s.add(chain([(0, 1.0, 0.55), (0, 1.1, 0.75), (0, 1.2, 0.95)], [0.18, 0.14, 0.12], 5, (0.85, 1.15)), 0.08, bone='neck')
    tailflesh(s, tn, tail, [0.1, 0.075, 0.055, 0.035, 0.012], 0.06, sq=(0.8, 1.1))
    legs = []; L = []
    spec = [('chest', (0.17, 0.95, 0.45), (0.21, 0.58, 0.36), (0.2, 0.2, 0.5), (0.2, 0, 0.58), 0.0, 1.0),
            ('chest', (0.16, 0.93, 0.02), (0.21, 0.58, -0.08), (0.2, 0.2, 0.04), (0.2, 0, 0.12), 0.33, 0.85),
            ('root', (0.15, 0.95, -0.55), (0.21, 0.62, -0.36), (0.2, 0.3, -0.68), (0.2, 0, -0.6), 0.62, 1.2)]
    for i, (par, h, k, a, t, ph, g) in enumerate(spec):
        h, k, a, t = map(A, (h, k, a, t)); n = leg(B, legs, i, par, h, k, a, t, ph); L.append((n, h, k, a, t, g))
        s.add(muscle(h + (0, 0.12, 0), k + (k - h) * 0.1, 0.125 * g, 0.09 * g, up=(0, 0, 1)), 0.08, bone=n[0], both=True)
        s.add(cone(h, k, 0.1 * g, 0.06), 0.04, bone=n[0], both=True)
        s.add(cone(k, a, 0.062, 0.04), 0.03, bone=n[1], both=True); s.add(muscle(k, k + (a - k) * 0.7, 0.068, 0.052, up=(0, 0, 1)), 0.03, bone=n[1], both=True)
        s.add(cone(a, t + (0, 0.05, 0), 0.042, 0.038), 0.02, bone=n[2], both=True)
        s.add(ell(t + (0, 0.04, 0.03), (0.065, 0.045, 0.09)), 0.02, bone=n[2], both=True)
        toes(B, t + (0, 0.035, 0.09), n[2], 3, 0.04, 0.07, 0.016)
    # skull
    s.add(ell((0, 1.22, 1.02), (0.13, 0.12, 0.17)), 0.05, bone='head')
    s.add(hull(mir([(0, 1.36, 1.0), (0.15, 1.27, 0.98), (0.17, 1.2, 1.08), (0.07, 1.22, 1.36), (0.03, 1.17, 1.52), (0, 1.2, 1.54), (0, 1.13, 1.5), (0.1, 1.15, 1.15), (0, 1.3, 1.25)]), 0.025), 0.04, bone='head')
    s.sub(ell((0.115, 1.245, 1.15), (0.04, 0.03, 0.055), eul(0, -20, 0)), 0.015, 'socket', both=True)
    s.sub(rbox((0, 1.115, 1.36), (0.2, 0.03, 0.25)), 0.01, 'maw')
    B.add(s)
    B.both(orb((0.108, 1.245, 1.15), (0.036, 0.03, 0.052), eul(0, -20, 0), mat='eye', bone='head'))
    j = Sculpt(0.008, 'coat', 'jaw', 700, tex=1.2)
    j.add(hull(mir([(0.1, 1.13, 1.02), (0, 1.08, 1.02), (0.05, 1.125, 1.35), (0, 1.125, 1.48), (0, 1.09, 1.44), (0.06, 1.08, 1.2)]), 0.015)); j.paint(rbox((0, 1.14, 1.3), (0.05, 0.012, 0.15)), 'maw'); B.add(j)
    for i in range(5):
        z = 1.44 - i * 0.055; x = 0.025 + i * 0.012
        B.both(horn((x, 1.15, z), (x, 1.15 - (0.06 if i == 1 else 0.035), z + 0.005), 0.011, n=4, seg=5, mat='tooth', bone='head'))
    # axe-like crest and cheek fins
    B.add(blade([(0, 1.31, 1.22), (0, 1.37, 1.04), (0, 1.41, 0.86), (0, 1.42, 0.7)], [0.02, 0.022, 0.012, 0.003], [0.02, 0.055, 0.045, 0.003], 10, 8, up=(0, 1, 0), sect=keel(1, 1, 1.6), mat='shell', bone='head', tag=1))
    B.both(blade([(0.13, 1.2, 1.08), (0.19, 1.2, 0.95), (0.24, 1.24, 0.8)], [0.015, 0.012, 0.003], [0.05, 0.045, 0.003], 7, 6, mat='shell', bone='head', tag=1))
    feeler(B, 'ant', 'head', [(0.07, 1.32, 1.06), (0.13, 1.45, 0.98), (0.2, 1.53, 0.8), (0.26, 1.55, 0.58), (0.3, 1.5, 0.36)], 0.018, 0.005)
    # dorsal scutes
    for i in range(11):
        z = 0.62 - i * 0.135; bone = 'chest' if z > -0.1 else 'root'
        B.add(plate(on(at, z + 0.08, z - 0.14, -0.95, 0.95, 0.98, 1.07, keel_=0.1, point=0.7), 5, 12, 0.014, mat='shell', bone=bone, inside=(0, 0.95, z)))
    for i in range(3):
        c = V3(0, 1.08 + i * 0.07, 0.62 + i * 0.11)
        B.add(scale_plate(c + (0, 0.02, 0.1), (0, -0.5, -1), (0, 1, -0.5), 0.15 - i * 0.012, 0.2, 1.5, nu=5, nv=10, th=0.012, mat='shell', bone='neck'))
    for i, n in enumerate(tn):
        a, b = A(tail[i]), A(tail[i + 1]); r = [0.1, 0.075, 0.055, 0.035][i]
        B.add(horn(a + (b - a) * 0.3 + (0, r * 0.8, 0), b + (0, r * 1.5, -0.05), r * 0.45, n=5, seg=6, flat=1.5, up=(0, 0, 1), mat='dark', bone=n))
    for n, h, k, a, t, g in L:  # shoulder and haunch guards, shin splints
        B.both(scale_plate(h + (0.075, 0.0, 0), (k - h), (1, 0.3, 0), 0.115 * g, 0.24 * g, 1.5, nu=5, nv=10, th=0.014, mat='shell', bone=n[0]))
        B.both(scale_plate(k + (a - k) * 0.35 + (0.0, 0, 0.04), (a - k), (0.3, 0, 1), 0.062, 0.2, 1.4, nu=4, nv=8, th=0.01, mat='dark', bone=n[1]))
    B.meta.update(legs=legs, tail=tn, glow=[1, 1, 1])
    return B
