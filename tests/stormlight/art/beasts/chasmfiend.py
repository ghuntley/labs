"""Chasmfiend: a mountain of dark violet carapace, an arrowhead face full of barbed mandibles,
four great foreclaws and a dozen legs."""
from build import Beast, along
from sculpt import *
from parts import limb, pincer, hinge, scale_plate
import paint as pt


def make():
    B = Beast('chasmfiend', 2048, ao=2.4, low=0.35, nsize=1536, nq=78)
    dust = ('#6e6052', 1.2)
    B.mat('shell', **pt.chitin('#54465e', '#1e1826', '#9a8c98', 1.0, 0.34, tip='#a89ca0', bands=9, dust=dust, warm='#5e3e4c'))
    B.mat('dark', **pt.chitin('#3a3044', '#16121c', '#857888', 1.0, 0.3, tip='#b0a4a0', dust=dust, bands=6))
    B.mat('flesh', **pt.hide('#5e4656', '#241822', 0.8, 0.5, belly='#7a6670'))
    B.mat('tooth', **pt.hornmat('#3e3038', '#cfc4b0', 0.6))
    B.mat('eye', **pt.eye('#50e0a0', 0.8))
    B.mat('maw', **pt.flat('#2a0c22', 0.3))

    # spine: a high hump over the shoulders, falling to the hips and to a low-slung head
    secs = [(-4.8, 0, 3.2, 0.8, 0.7, 0.6), (-3.2, 0, 3.5, 1.35, 1.1, 0.95), (-1.4, 0, 3.9, 1.7, 1.4, 1.15), (0.6, 0, 4.4, 2.15, 1.9, 1.45),
            (2.2, 0, 4.5, 2.3, 2.0, 1.55), (3.5, 0, 4.2, 1.7, 1.5, 1.25), (4.6, 0, 3.8, 1.0, 0.9, 0.8)]
    core = body(secs); at = lambda z: core.at(np.clip(z, -4.8, 4.6)); sec = lambda z: at(z)[1:]
    B.bone('root', None, (0, 3.9, -1.2)); B.bone('chest', 'root', (0, 4.3, 0.8)); B.bone('neck', 'chest', (0, 4.1, 3.3)); B.bone('head', 'neck', (0, 3.8, 4.4))
    B.bone('jaw', 'head', (0, 3.3, 5.0)); B.bone('mand.L', 'head', (0.6, 3.3, 5.9))
    tail = [(0, 3.4, -3.8), (0, 3.1, -5.4), (0, 2.7, -7.0), (0, 2.4, -8.5), (0, 2.3, -9.9), (0, 2.5, -11.2), (0, 3.0, -12.3), (0, 3.8, -13.1), (0, 4.7, -13.5)]
    tn = [f'tail{i}' for i in range(8)]
    for i, n in enumerate(tn): B.bone(n, tn[i - 1] if i else 'root', tail[i])

    # ---- trunk
    s = Sculpt(0.1, 'flesh', 'root', 2600, tex=0.5)
    s.add(core); s.add(ell((1.9, 4.3, 2.5), (0.9, 1.1, 1.2)), 0.5, both=True); s.add(cone((0, 4.1, 3.4), (0, 3.8, 4.9), 1.05, 0.8), 0.4)
    s.weights = along(B, ['root', 'chest', 'neck'], [(0, 3.6, -4.8), (0, 4.2, 0.0), (0, 4.1, 3.3), (0, 3.8, 5.2)])
    s.rough(lambda p: 0.05 * np.sin(p[:, 2] * 9 + noise(p, 1)), 0.06); B.add(s)

    # shingled armour: a dorsal row and two flanking rows, each plate drawn out to a swept point
    zs = [4.4, 3.4, 2.3, 1.1, -0.1, -1.3, -2.4, -3.4, -4.3, -5.0]
    H = [0.7, 1.2, 1.7, 1.8, 1.6, 1.3, 1.0, 0.8, 0.6]
    for i in range(len(zs) - 1):
        z0, z1 = zs[i] + 0.4, zs[i + 1] - 0.9; bone = 'chest' if zs[i] > 1 else 'root'; ins = (0, sec(zs[i])[0], (z0 + z1) / 2); h = H[i]
        B.add(plate(on(at, z0, z1 - 0.5, -0.75, 0.75, 0.95, 1.22, keel_=0.12, point=0.8, ribs=0.03), 8, 16, 0.16, mat='shell', bone=bone, inside=ins))
        B.both(plate(on(at, z0 - 0.4, z1 - 0.3, 0.55, 1.45, 0.95, 1.2, sweep_=-0.5, keel_=0.08, point=0.7, ribs=0.03), 7, 12, 0.14, mat='shell', bone=bone, inside=ins))
        B.both(plate(on(at, z0 - 0.1, z1 + 0.2, 1.3, 2.1, 0.95, 1.22, sweep_=-0.4, keel_=0.08, point=0.8), 6, 10, 0.12, mat='dark', bone=bone, inside=ins, tex=0.8))
        zc = (z0 + z1) / 2 - 0.2; cy, rx, rt, rb = sec(zc); top = V3(0, cy + rt * 1.08, zc)
        B.add(blade([top - (0, 0.3, -0.2), top + (0, h * 0.45, -h * 0.25), top + (0, h * 0.8, -h * 0.75), top + (0, h * 0.95, -h * 1.35)],
                    [0.16 + h * 0.1, 0.1 + h * 0.07, 0.06, 0.01], [0.5 + h * 0.3, 0.3 + h * 0.2, 0.12 + h * 0.08, 0.01], 9, 8, up=(0, 0, 1), mat='dark', bone=bone, tag=1, caps=(False, False)))
        if i % 2 == 1 or i < 5:
            a = 1.0; b0 = V3(math.sin(a) * rx * 1.08, cy + math.cos(a) * rt * 1.08, zc - 0.3)
            B.both(horn(b0, b0 + V3(0.7, 0.6, -1.1) * h, 0.18 + 0.14 * h, (0.15, 0.25, 0.1), 7, 8, 0.6, mat='dark', bone=bone, tex=0.8))
    for i in range(7):
        z0 = 3.8 - i * 1.15
        B.add(plate(on(at, z0, z0 - 1.6, PI - 1.0, PI + 1.0, 0.97, 1.1, point=0.4), 4, 10, 0.1, mat='dark', bone='chest' if z0 > 1 else 'root', tex=0.5, inside=(0, 4, z0)))

    # ---- head
    h = Sculpt(0.045, 'shell', 'head', 5000, tex=1.5)
    h.add(hull(mir([(0, 4.0, 8.4), (0, 4.75, 6.9), (0, 5.2, 5.3), (0.7, 4.25, 7.2), (1.45, 4.4, 5.8), (2.2, 4.75, 4.2), (1.1, 5.0, 4.5), (0, 3.7, 8.0), (0.75, 3.75, 6.7), (1.2, 3.95, 5.3), (0, 4.0, 4.3)]), 0.1))
    h.add(hull(mir([(0, 5.55, 5.0), (0, 5.2, 6.3), (0, 4.2, 8.3), (0.3, 4.7, 6.6), (0.55, 4.9, 5.2), (0, 4.9, 4.2)]), 0.07), 0.12, 'dark')
    h.add(ell((0, 3.75, 5.5), (1.0, 0.8, 1.35)), 0.25, 'flesh')
    for j in range(3):  # stepped brow ridges
        o = j * 0.42
        h.add(hull([(0.35 + o * 0.5, 4.75 - o * 0.1, 7.3 - o), (0.9 + o, 4.75, 6.2 - o * 0.8), (1.3 + o, 5.0 + j * 0.1, 5.0 - o), (0.6 + o * 0.6, 5.05, 5.6 - o * 0.5), (0.8 + o * 0.7, 4.5, 6.0 - o * 0.6)], 0.05), 0.06, 'dark' if j != 1 else 'shell', both=True)
    h.add(hull([(0.75, 4.0, 6.9), (1.5, 4.3, 5.3), (1.5, 3.2, 4.7), (1.05, 3.25, 6.2), (0.8, 3.7, 5.6), (1.3, 4.1, 4.5)], 0.08), 0.1, both=True)
    h.sub(ell((0.98, 4.08, 6.6), (0.26, 0.13, 0.45), eul(10, -30, 0)), 0.06, 'maw', both=True)
    for j in range(2): h.sub(ell((1.2 + j * 0.14, 4.12 + j * 0.03, 6.08 - j * 0.3), (0.16, 0.1, 0.14)), 0.04, 'maw', both=True)
    h.sub(ell((0, 3.45, 6.6), (0.62, 0.5, 1.1)), 0.15, 'maw')
    h.rough(lambda p: 0.02 * fbm(p, 2.5, 2, 3), 0.05); B.add(h)
    B.both(orb((0.9, 4.08, 6.56), (0.13, 0.09, 0.3), eul(10, -30, 0), mat='eye', bone='head'))
    for j in range(2): B.both(orb((1.13 + j * 0.14, 4.12 + j * 0.03, 6.06 - j * 0.3), 0.075, seg=8, rings=6, mat='eye', bone='head'))
    B.both(blade([(1.9, 4.7, 4.6), (2.6, 5.1, 3.7), (3.0, 5.8, 2.7)], [0.4, 0.25, 0.01], [0.16, 0.1, 0.01], 8, 8, mat='dark', bone='head', tag=1))
    B.both(horn((1.45, 3.4, 4.9), (2.0, 2.9, 4.0), 0.2, (0.1, 0, 0), 6, 6, mat='dark', bone='head'))
    for i in range(7):
        t = i / 6; b0 = V3(0.1 + 0.68 * t, 3.82, 7.95 - 1.7 * t); L = [0.9, 0.5, 0.7, 0.45, 0.6, 0.4, 0.35][i]
        B.both(horn(b0, b0 + (0.04, -L, 0.05), 0.07 + L * 0.07, (0.05, 0, 0.1), 5, 6, mat='tooth', bone='head'))
    j = Sculpt(0.05, 'dark', 'jaw', 900)
    j.add(hull(mir([(0, 2.95, 7.5), (0.55, 3.0, 6.5), (0.9, 3.3, 5.0), (0, 3.2, 4.8), (0, 2.6, 6.3), (0.55, 2.85, 5.4), (0, 3.2, 7.3), (0.62, 3.3, 6.3)]), 0.1))
    j.sub(ell((0, 3.4, 6.2), (0.45, 0.25, 1.1)), 0.1, 'maw'); B.add(j)
    B.add(horn((0, 2.75, 6.6), (0, 2.2, 6.0), 0.2, n=5, seg=6, mat='dark', bone='jaw'))
    for i in range(5):
        t = i / 4; b0 = V3(0.1 + 0.5 * t, 3.15 + 0.1 * t, 7.3 - 1.2 * t)
        B.both(horn(b0, b0 + (0.03, 0.55 - 0.2 * t, 0.05), 0.09, (0.04, 0, 0.05), 5, 6, mat='tooth', bone='jaw'))
    mp = [(0.55, 3.35, 5.8), (1.25, 3.05, 6.6), (1.2, 2.85, 7.7), (0.3, 2.95, 8.6)]
    B.both(blade(mp, [0.2, 0.24, 0.16, 0.02], [0.32, 0.3, 0.18, 0.02], 12, 8, sect=keel(1.2, 0.8, 1.3), mat='dark', bone='mand.L', tag=1))
    for q in path(mp, 12)[4:11:2]: B.both(horn(q, q + (-0.42, 0.12, 0.05), 0.08, n=4, seg=5, mat='tooth', bone='mand.L'))

    # ---- tail
    tp = path(tail, 40); tr = prof([1.0, 0.85, 0.7, 0.56, 0.45, 0.36, 0.28, 0.2, 0.1], 40); tw = along(B, tn, tail)
    B.add(Shell(sweep(tail, tr, tr * 0.85, 32, 10), 'flesh', close=True, weights=tw, tex=0.4))
    _, TX, TY = frames(tp)
    for i in range(15):
        a0 = i * 2.5
        def F(u, v, a0=a0):
            f = np.clip(a0 + u * 3.8 * (1 - 0.4 * np.abs(v)), 0, 38.99); i0 = f.astype(int); w = (f - i0)[..., None]
            c = tp[i0] * (1 - w) + tp[i0 + 1] * w; r = tr[i0] * (1 - w[..., 0]) + tr[i0 + 1] * w[..., 0]
            a = v * 2.4; g = r * (0.95 + 0.32 * u + 0.15 * np.exp(-(v * 6) ** 2))
            return c + TX[i0] * (np.sin(a) * g * 1.1)[..., None] + TY[i0] * (np.cos(a) * g)[..., None]
        bi = tn[min(7, int((a0 + 1.9) / 39 * 8))]; k = int(a0 + 2)
        B.add(plate(F, 5, 12, 0.05 + 0.08 * (1 - i / 15), mat='shell', bone=bi, tex=0.7, inside=tp[k]))
        c = tp[k] + TY[k] * tr[k]; d = norm(tp[k + 1] - tp[k]); L = tr[k] * 1.2
        B.add(horn(c, c + (TY[k] * 0.8 + d) * L, tr[k] * 0.32, TY[k] * 0.1, 5, 6, 1.6, d, mat='dark', bone=bi, tex=0.6))
        if i % 2 == 0: B.both(horn(tp[k] + (tr[k], 0, 0), tp[k] + (tr[k] * 2.2, 0.1, -tr[k] * 1.2), tr[k] * 0.25, n=5, seg=6, flat=0.6, mat='dark', bone=bi, tex=0.6))
    e = A(tail[-1]); B.add(blade([e - (0, 0.3, -0.1), e + (0, 0.5, -0.1), e + (0, 1.4, 0.6)], [0.15, 0.6, 0.01], [0.15, 0.16, 0.01], 8, 8, up=(0, 0, 1), sect=keel(1, 1, 1.5), mat='dark', bone='tail7', tag=1))

    # ---- legs: two great pillar pairs in front, four lighter pairs behind
    legs = []
    spec = [(2.0, 0.85, 3.7, 1.2, -0.6), (0.7, 0.72, 4.1, 0.5, -0.2), (-0.6, 0.5, 4.4, -0.1, 0.5), (-1.7, 0.46, 4.5, -0.7, 0.7), (-2.7, 0.42, 4.3, -1.3, 0.7), (-3.6, 0.38, 3.9, -1.9, 0.6)]
    for i, (z, th, spread, fan, rise) in enumerate(spec):
        cy, rx, rt, rb = sec(z); hip = V3(rx * 0.78, cy - 0.7, z)
        knee = V3(spread - (0.6 if i < 2 else 0.9), cy + rise, z + fan * 0.5 + (0.5 if i < 2 else 0)); ank = V3(spread, 0.5 + th, z + fan); toe = V3(spread + 0.1, 0.0, z + fan + 0.3)
        n = [f'leg{i}{c}.L' for c in 'abc']
        B.bone(n[0], 'chest' if z > 0 else 'root', hip); B.bone(n[1], n[0], knee); B.bone(n[2], n[1], ank); legs.append(dict(b=n, toe=toe.tolist(), ph=[0, 0.5, 0.15, 0.65, 0.3, 0.8][i]))
        limb(B, hip, knee, th, th * 0.8, n[0], i, spurs=1 if i > 1 else 2); limb(B, knee, ank, th * 0.9, th * 0.55, n[1], i + 10, spurs=2)
        B.both(orb(knee, th * 0.7, seg=10, rings=7, mat='flesh', bone=n[1], tex=0.4))
        o = norm(V3(1, 0.8 if i > 1 else 0.3, 0.3 if i < 2 else 0))
        B.both(blade([knee - o * th * 0.2 - (0, th * 0.9, 0), knee + o * th * 0.55, knee + o * th * 1.0 + (0, th * 1.6, -0.3)], [th * 0.7, th * 0.85, 0.02], [th * 0.4, th * 0.45, 0.02], 8, 8, up=o, sect=keel(1.3, 0.6, 1.3), mat='dark', bone=n[1], tag=1))
        f = Sculpt(0.035 + th * 0.03, 'dark', n[2], 450, tex=0.7)
        f.add(cone(ank + (0, 0.2, 0), toe + (0, th * 0.5, 0), th * 0.55, th * 0.75))
        for dx in (-1, 1): f.add(cone(toe + (dx * th * 0.4, th * 0.5, 0.1), toe + (dx * th * 0.65, 0.03, 0.4 + th * 0.9), th * 0.5, 0.05), 0.06)
        f.add(cone(toe + (0, th * 0.6, 0), toe + (0.05, 0.08, -0.3 - th * 0.6), th * 0.35, 0.05), 0.06)
        f.keep(plane((0, 0, 0), (0, -1, 0))); B.both(f)

    # ---- four foreclaws
    arms = []
    for i, (sh, el, wr, sc) in enumerate((((2.1, 4.7, 2.9), (3.9, 5.2, 4.4), (3.5, 3.2, 6.3), 1.05), ((1.3, 3.3, 3.5), (2.3, 2.8, 4.7), (1.8, 1.9, 6.1), 0.58))):
        sh, el, wr = A(sh), A(el), A(wr); n = [f'arm{i}{c}.L' for c in 'abcd']
        R = basis(norm((wr - el) * [0.3, 0.45, 1] + [-0.3, 0, 1.0])) @ eul(0, 0, -25)
        B.bone(n[0], 'chest', sh); B.bone(n[1], n[0], el); B.bone(n[2], n[1], wr); B.bone(n[3], n[2], hinge(wr, R, sc)); arms.append(dict(b=n, tip=(wr + R @ V3(0, 0, 3.4 * sc)).tolist(), curl=R[:, 0].round(4).tolist()))
        limb(B, sh, el, 0.65 * sc + 0.1, 0.5 * sc + 0.08, n[0], 30 + i, spurs=1)
        if i == 0:
            for j in range(3):
                B.both(scale_plate(sh + V3(0.0 + j * 0.5, 0.2 + j * 0.15, j * 0.4), (0.8, 0.25, 0.6), (0.3, 1, -0.2), 1.35 - j * 0.18, 1.5, nu=6, nv=14, th=0.14, mat='dark' if j == 1 else 'shell', bone=n[0]))
            B.both(horn(sh + (0.5, 1.0, 0.2), sh + (1.5, 2.4, -1.3), 0.36, (0.2, 0.3, 0.2), 8, 8, 0.7, mat='dark', bone=n[0]))
        limb(B, el, wr, 0.55 * sc + 0.08, 0.62 * sc + 0.08, n[1], 40 + i, spurs=2)
        B.both(orb(el, 0.5 * sc + 0.08, seg=10, rings=7, mat='flesh', bone=n[1], tex=0.4))
        B.both(horn(el, el + (el - wr) * 0.5 + (0.2, 0.3, 0), 0.42 * sc, (0, 0.2, 0), 7, 8, mat='dark', bone=n[1]))
        L = pincer(B, wr, R, sc, n[2], n[3], res=0.045 * max(sc, 0.7), tris=int(2400 * sc + 400))
        for q in range(3): B.both(horn(L(0, 0.95, 0.4 + q * 0.6), L(0, 1.75 - q * 0.2, -0.3 + q * 0.6), 0.2 * sc, R @ A((0, 0.1, 0.2)), 6, 6, mat='dark', bone=n[2]))

    B.meta.update(legs=legs, arms=arms, tail=tn, glow=[0.35, 1.0, 0.65])
    return B
