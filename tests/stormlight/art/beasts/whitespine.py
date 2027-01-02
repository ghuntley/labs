"""Whitespine: a heavy, hunched predator ridged with white quills, long tusks curving from its jaws,
grasping foreclaws and powerful hind legs."""
from build import Beast
from sculpt import *
from parts import scale_plate
from quad import spine, leg, toes, tailflesh
import paint as pt


def make():
    B = Beast('whitespine', 1024, ao=0.6, low=0.4)
    base = pt.hide('#7a6e60', '#3a322c', 0.4, 0.62, fold=1.0, belly='#9a8c78', scales=1.0)
    def skin(X):
        r = base['paint'](X); p = X.p; m = fbm(p, 2, 3, 71)
        bars = sstep(0.2, 0.8, np.sin(p[:, 2] * 9 + p[:, 1] * 3 + 1.5 * m)) * sstep(1.2, 1.9, p[:, 1])
        r['col'] = cmix(r['col'], '#3a302a', bars * 0.55); mud = sstep(0.6, 0.0, p[:, 1] + 0.15 * m); r['col'] = cmix(r['col'], '#5a4a3a', mud * 0.6); return r
    B.mat('hide', 'hide', skin, bump=base['bump'])
    B.mat('shell', **pt.chitin('#6a5e52', '#2c2620', '#b0a48e', 0.35, 0.48, bands=6, worn=0.45))
    B.mat('quill', **pt.hornmat('#6e6252', '#f0eadc', 0.3, 0.38, 10)); B.mat('tusk', **pt.hornmat('#9a8868', '#f0e8d4', 0.3, 0.28, 18))
    B.mat('claw', **pt.hornmat('#2e2620', '#8a7c6a', 0.2)); B.mat('eye', **pt.eye('#d89a30', 0.2)); B.mat('maw', **pt.flat('#2e1414', 0.35)); B.mat('socket', **pt.flat('#16110e', 0.5))

    tail = [(0, 1.5, -1.15), (0, 1.42, -1.65), (0, 1.25, -2.1), (0, 1.05, -2.5), (0, 0.95, -2.85), (0, 0.95, -3.1)]
    tn = spine(B, (0, 1.5, -0.7), (0, 1.65, 0.2), (0, 1.7, 1.0), (0, 1.6, 1.5), (0, 1.42, 1.65), tail)
    secs = [(-1.3, 0, 1.5, 0.2, 0.2, 0.2), (-0.85, 0, 1.52, 0.46, 0.42, 0.42), (-0.2, 0, 1.62, 0.5, 0.5, 0.48), (0.5, 0, 1.72, 0.6, 0.62, 0.62), (1.05, 0, 1.68, 0.48, 0.5, 0.5), (1.4, 0, 1.6, 0.34, 0.34, 0.34)]
    core = body(secs); at = lambda z: core.at(np.clip(z, -1.3, 1.4))
    s = Sculpt(0.024, 'hide', 'root', 9000); s.soft = 0.09
    s.add(inter(core, plane((0, 0, -0.2), (0, 0, 1))), 0, bone='root'); s.add(inter(core, plane((0, 0, -0.2), (0, 0, -1))), 0.03, bone='chest')
    s.add(cone((0, 1.68, 1.0), (0, 1.62, 1.55), 0.42, 0.32), 0.12, bone='neck')
    tr = [0.3, 0.22, 0.16, 0.11, 0.07, 0.03]; tailflesh(s, tn, tail, tr, 0.1, sq=(0.85, 1.1))
    legs = []; L = []
    for i, (par, h, k, a, t, ph, g) in enumerate([('chest', (0.45, 1.6, 0.6), (0.62, 0.95, 0.35), (0.58, 0.32, 0.62), (0.58, 0, 0.78), 0.0, 1.0),
                                                  ('root', (0.38, 1.5, -0.8), (0.6, 0.98, -0.3), (0.55, 0.45, -1.0), (0.55, 0, -0.82), 0.5, 1.35)]):
        h, k, a, t = map(A, (h, k, a, t)); n = leg(B, legs, i, par, h, k, a, t, ph); L.append((n, h, k, a, t, g))
        s.add(muscle(h + (0, 0.25, -0.05), k + (k - h) * 0.15, 0.27 * g, 0.2 * g, up=(0, 0, 1)), 0.14, bone=n[0], both=True)
        s.add(cone(h, k, 0.22 * g, 0.14), 0.08, bone=n[0], both=True)
        s.add(cone(k, a, 0.15, 0.1), 0.06, bone=n[1], both=True); s.add(muscle(k - (0, 0, 0.05), k + (a - k) * 0.75 - (0, 0, 0.05), 0.15 * (0.6 + 0.4 * g), 0.12, up=(0, 0, 1)), 0.06, bone=n[1], both=True)
        s.add(cone(a, t + (0, 0.12, 0), 0.11, 0.11), 0.05, bone=n[2], both=True); s.add(ell(t + (0, 0.1, 0.06), (0.17, 0.11, 0.22)), 0.05, bone=n[2], both=True)
        for o in (-1, 0, 1): s.add(cone(t + (o * 0.1, 0.1, 0.1), t + (o * 0.14, 0.07, 0.3), 0.07, 0.055), 0.03, bone=n[2], both=True)
        toes(B, t + (0, 0.08, 0.32), n[2], 3, 0.14, 0.16, 0.045)
    # skull: broad, blunt, armoured
    s.add(ell((0, 1.66, 1.75), (0.36, 0.32, 0.4)), 0.1, bone='head')
    s.add(hull(mir([(0, 2.0, 1.7), (0.36, 1.86, 1.75), (0.42, 1.6, 1.85), (0.26, 1.74, 2.3), (0.16, 1.62, 2.62), (0, 1.66, 2.68), (0, 1.44, 2.64), (0.2, 1.45, 2.5), (0.3, 1.46, 1.9)]), 0.06), 0.06, 'shell', 'head')
    s.add(hull([(0.12, 1.86, 2.2), (0.4, 1.86, 2.0), (0.46, 1.95, 1.7), (0.2, 2.02, 1.8), (0.3, 1.78, 1.95)], 0.03), 0.04, 'shell', 'head', both=True)
    s.sub(ell((0.34, 1.74, 2.08), (0.07, 0.045, 0.08)), 0.03, 'socket', both=True)
    s.sub(ell((0.08, 1.6, 2.66), (0.035, 0.03, 0.06)), 0.02, 'socket', both=True)
    for i in range(3): s.add(ell((0, 1.98 - i * 0.1, 1.85 + i * 0.25), (0.2 - i * 0.03, 0.06, 0.1)), 0.05, 'shell', 'head')
    s.add(ell((0.36, 1.56, 1.85), (0.1, 0.14, 0.2)), 0.06, 'shell', 'head', both=True)
    s.sub(rbox((0, 1.4, 2.3), (0.5, 0.06, 0.5)), 0.02, 'maw')
    s.rough(lambda p: 0.012 * np.sin(p[:, 2] * 30 + 3 * noise(p, 3)) * sstep(1.9, 1.3, p[:, 1]), 0.02); B.add(s)
    B.both(orb((0.305, 1.74, 2.08), 0.045, mat='eye', bone='head'))
    j = Sculpt(0.016, 'hide', 'jaw', 1200, tex=1.2)
    j.add(hull(mir([(0.3, 1.44, 1.65), (0, 1.25, 1.7), (0.24, 1.28, 1.9), (0.2, 1.43, 2.45), (0, 1.43, 2.6), (0, 1.3, 2.5), (0.15, 1.3, 2.4)]), 0.05)); j.paint(rbox((0, 1.45, 2.2), (0.17, 0.03, 0.35)), 'maw'); B.add(j)
    # tusks: great upper sabres and shorter lower hooks
    B.both(blade([(0.2, 1.55, 2.35), (0.3, 1.3, 2.5), (0.33, 0.95, 2.55), (0.28, 0.68, 2.42)], [0.075, 0.07, 0.045, 0.005], [0.1, 0.09, 0.055, 0.005], 12, 8, up=(0, 0, 1), mat='tusk', bone='head'))
    B.both(blade([(0.17, 1.36, 2.42), (0.3, 1.42, 2.62), (0.36, 1.62, 2.72), (0.34, 1.78, 2.68)], [0.05, 0.045, 0.03, 0.005], [0.05, 0.045, 0.03, 0.005], 9, 7, mat='tusk', bone='jaw'))
    for i in range(5):
        z = 2.55 - i * 0.1; x = 0.1 + 0.03 * i if i else 0.06
        B.both(horn((x + 0.04, 1.47, z - 0.02), (x + 0.04, 1.36, z), 0.025, n=4, seg=5, mat='tusk', bone='head'))
    B.both(horn((0.36, 1.6, 1.75), (0.62, 1.55, 1.4), 0.08, (0.05, 0, 0.05), 6, 6, mat='quill', bone='head'))
    # back plates and the ridge of quills
    g = np.random.default_rng(8)
    for i in range(12):
        z = 1.3 - i * 0.215; bone = 'chest' if z > -0.2 else 'root'; _, cy, rx, rt, rb = at(z); ins = (0, cy, z)
        B.add(plate(on(at, z + 0.14, z - 0.24, -0.6, 0.6, 0.97, 1.1, keel_=0.08, point=0.6), 5, 10, 0.03, mat='shell', bone=bone, inside=ins))
        B.both(plate(on(at, z + 0.05, z - 0.3, 0.5, 1.35, 0.97, 1.1, sweep_=-0.1, keel_=0.06, point=0.7), 5, 10, 0.03, mat='shell', bone=bone, inside=ins))
        env = math.sin(min(1, (i + 1.5) / 13) * PI) ** 0.8
        for a, ln in ((0.3, 1.0), (0.85, 0.5)):
            if a > 0.5 and i % 2: continue
            b0 = V3(math.sin(a) * rx, cy + math.cos(a) * rt, z - a * 0.1); Lq = (0.3 + 0.7 * env) * ln * g.uniform(0.9, 1.08)
            d = norm(V3(math.sin(a) * 0.8, math.cos(a), -0.35 - 0.03 * i)); r = 0.05 + 0.06 * Lq
            B.both(blade([b0 - d * 0.1, b0 + d * Lq * 0.5 + (0, 0, 0.04), b0 + d * Lq * 0.85 - (0, 0, Lq * 0.2), b0 + d * Lq - (0, Lq * 0.05, Lq * 0.5)],
                         [r * 0.7, r * 0.5, r * 0.28, 0.005], [r * 1.3, r, r * 0.55, 0.005], 8, 8, up=(0, 0, 1), mat='quill', bone=bone, tex=0.8, caps=(False, False)))
    for i, n in enumerate(tn):
        a, b = A(tail[i]), A(tail[i + 1]); r = tr[i]
        for f in (0.25, 0.75):
            c = a + (b - a) * f + (0, r * 0.9, 0); B.add(horn(c, c + (0, r * 1.5 + 0.05, -r * 1.3 - 0.05), r * 0.3 + 0.01, n=5, seg=6, mat='quill', bone=n, tex=0.7))
    e = A(tail[-1])
    for a in (-0.6, 0, 0.6): B.add(horn(e - (0, 0, -0.1), e + (math.sin(a) * 0.3, 0.05 + (0.1 if not a else 0), -0.4), 0.05, n=5, seg=6, mat='quill', bone=tn[-1]))
    for n, h, k, a, t, gg in L:
        B.both(scale_plate(h + (0.16 * gg, 0.05, 0), k - h, (1, 0.4, 0), 0.27 * gg, 0.5 * gg, 1.5, nu=6, nv=12, th=0.03, mat='shell', bone=n[0]))
        B.both(scale_plate(k + (a - k) * 0.4 + (0.03, 0, 0.1), a - k, (0.4, 0, 1), 0.14, 0.36, 1.4, nu=5, nv=8, th=0.025, mat='shell', bone=n[1]))
    # grasping foreclaws folded under the chest
    arms = []
    for i, (sh, el, wr) in enumerate((((0.36, 1.4, 1.05), (0.62, 1.0, 1.2), (0.45, 0.95, 1.7)), ((0.3, 1.25, 0.85), (0.5, 0.85, 0.95), (0.36, 0.72, 1.35)))):
        sh, el, wr = A(sh), A(el), A(wr); n = [f'arm{i}{c}.L' for c in 'abcd']; kn = wr + (-0.03, -0.05, 0.2)
        B.bone(n[0], 'chest', sh); B.bone(n[1], n[0], el); B.bone(n[2], n[1], wr); B.bone(n[3], n[2], kn); arms.append(dict(b=n, tip=(kn + (0, -0.4, 0.2)).tolist()))
        r = 0.14 - i * 0.03
        B.both(blade([sh, (sh + el) / 2, el], [r, r * 1.1, r * 0.75], None, 6, 8, mat='hide', bone=n[0]))
        B.both(blade([el, (el + wr) / 2, wr], [r * 0.8, r * 0.95, r * 0.7], None, 7, 8, sect=keel(1.2, 0.9, 1.2), mat='shell', bone=n[1]))
        B.both(orb(el, r * 0.75, seg=8, rings=6, mat='hide', bone=n[1], tex=0.5)); B.both(blade([wr, kn], [r * 0.75, r * 0.8], [r * 0.6, r * 0.5], 4, 8, mat='shell', bone=n[2]))
        for o in (-1, 0, 1): B.both(horn(kn + (o * 0.06, 0, 0), kn + (o * 0.1, -0.42 + i * 0.1, 0.12), 0.05, (0, 0.05, 0.2), 7, 6, mat='claw', bone=n[3]))
    B.meta.update(legs=legs, arms=arms, tail=tn, glow=[1, 0.7, 0.3])
    return B
