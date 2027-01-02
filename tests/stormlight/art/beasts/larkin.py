"""Larkin: a sleek little flying predator, built like an axehound in miniature, with shimmering
violet-brown carapace and broad veined wings."""
from build import Beast, along
from sculpt import *
import paint as pt


def make():
    B = Beast('larkin', 512, ao=0.08, low=0.5, ground=None)
    B.mat('shell', **pt.chitin('#6e5470', '#2a1e2c', '#b8a4b8', 0.05, 0.3, bands=5, warm='#7a5444', tip='#d8c8e0'))
    B.mat('dark', **pt.chitin('#54405a', '#1e1624', '#b0a0c0', 0.05, 0.3, tip='#d8c8e0'))
    B.mat('hide', **pt.hide('#8a6c80', '#3e2c3c', 0.05, 0.5, belly='#b8a0b0'))
    B.mat('eye', **pt.eye('#c8d8f0', 0.25))
    def wing(X):
        # veins fan out from the root; the membrane pales toward the trailing edge
        v = np.abs(((X.w * 7 + 0.3 * X.s) % 1) - 0.5); vein = sstep(0.07, 0.02, v) ; d1, d2, _ = cells(X.p, 60, 3); fine = sstep(0.08, 0.0, d2 - d1) * 0.5
        lead = sstep(0.12, 0.0, X.w); c = cmix('#6a4c78', '#c4b0dc', sstep(0.0, 0.9, X.w * 0.8 + X.s * 0.4))
        c = cmix(c, '#3a2840', np.maximum(np.maximum(vein, lead), fine) * 0.8)
        return dict(col=c, rough=0.4, glow=0.12 * (1 - vein) * sstep(0.3, 1, X.s))
    B.mat('wing', 'membrane', wing)

    B.bone('root', None, (0, 0, 0)); B.bone('head', 'root', (0, 0.02, 0.13)); B.bone('jaw', 'head', (0, -0.005, 0.17))
    tail = [(0, 0, -0.1), (0, -0.005, -0.2), (0, -0.015, -0.3), (0, -0.02, -0.39), (0, -0.015, -0.47)]; tn = [f'tail{i}' for i in range(4)]
    for i, n in enumerate(tn): B.bone(n, tn[i - 1] if i else 'root', tail[i])
    secs = [(-0.14, 0, 0, 0.035, 0.035, 0.03), (-0.05, 0, 0, 0.06, 0.055, 0.05), (0.05, 0, 0.005, 0.075, 0.07, 0.07), (0.13, 0, 0.015, 0.05, 0.05, 0.05)]
    core = body(secs); at = lambda z: core.at(np.clip(z, -0.14, 0.13))
    s = Sculpt(0.005, 'hide', 'root', 900); s.soft = 0.02; s.add(core); s.add(cone((0, 0.01, 0.1), (0, 0.025, 0.17), 0.045, 0.04), 0.02, bone='head')
    s.add(hull(mir([(0, 0.075, 0.18), (0.055, 0.04, 0.17), (0.06, 0.01, 0.21), (0.02, 0.025, 0.31), (0, 0.02, 0.335), (0, 0.0, 0.32), (0.03, 0.0, 0.22)]), 0.01), 0.015, 'shell', 'head'); B.add(s)
    B.add(blade([(0, -0.005, 0.17), (0, -0.012, 0.24), (0, -0.008, 0.31)], [0.035, 0.025, 0.006], [0.014, 0.012, 0.004], 5, 6, mat='dark', bone='jaw'))
    B.both(orb((0.04, 0.035, 0.235), (0.012, 0.011, 0.02), eul(0, -20, 0), 8, 6, mat='eye', bone='head'))
    B.both(horn((0.035, 0.06, 0.18), (0.08, 0.12, 0.08), 0.014, (0.01, 0.01, 0.01), 5, 5, mat='dark', bone='head'))
    for i in range(5):
        z = 0.12 - i * 0.055; B.add(plate(on(at, z + 0.03, z - 0.05, -1.5, 1.5, 0.97, 1.18, keel_=0.15, point=0.6), 4, 10, 0.006, under=0.3, mat='shell', bone='root', inside=(0, 0, z)))
    tr = [0.036, 0.03, 0.023, 0.016, 0.008]; rr = prof(tr, 17)
    B.add(Shell(sweep(tail, rr, rr, 17, 8, mod=lambda s, a: 0.85 + 0.3 * ((s * 8) % 1)), 'shell', close=True, weights=along(B, tn, tail)))
    B.add(blade([(0, -0.016, -0.44), (0, -0.014, -0.5), (0, -0.01, -0.56)], [0.01, 0.04, 0.002], [0.008, 0.006, 0.002], 5, 6, mat='dark', bone='tail3', tag=1))
    for i in range(3):  # tucked legs
        z = 0.08 - i * 0.07; B.both(blade([(0.04, -0.04, z), (0.085, -0.08, z + 0.03), (0.07, -0.12, z - 0.03)], [0.014, 0.011, 0.003], None, 5, 5, mat='dark', bone='root', tag=1, caps=(False, False)))

    # wings on two bones each
    sh, el, tip = V3(0.05, 0.045, 0.06), V3(0.25, 0.09, 0.1), V3(0.52, 0.07, -0.04)
    B.bone('wing0.L', 'root', sh); B.bone('wing1.L', 'wing0.L', el)
    lead = path([sh, el, tip], 13); wts = along(B, ['wing0.L', 'wing1.L'], [sh, el, tip])
    B.both(Shell(sweep([sh, el, tip], [0.014, 0.01, 0.003], None, 10, 5), 'dark', close=True, weights=wts))
    u = np.linspace(0, 1, 13); v = np.linspace(0, 1, 6)
    trail = path([(0.04, 0.02, -0.13), (0.16, 0.03, -0.17), (0.3, 0.05, -0.16), (0.42, 0.06, -0.11), tip + (0.002, 0, -0.004)], 13)
    sc = 1 - 0.12 * np.abs(np.sin(u * PI * 4))[:, None, None]
    P = lead[:, None] + (trail - lead)[:, None] * v[None, :, None] * sc; P[..., 1] += 0.015 * np.sin(v * PI)[None] * np.sin(u * PI)[:, None]
    w = Shell(P, 'wing', weights=wts, tex=1.3)
    if w.normals()[:, 1].mean() < 0: w.t = w.t[:, ::-1].copy()
    B.both(w)
    B.meta.update(tail=tn, glow=[0.7, 0.8, 1.0])
    return B
