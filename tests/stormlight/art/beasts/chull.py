"""Chull: a placid beast of burden under a boulder of a shell, on thick trunk legs,
with whip antennae, clacking mandibles and heavy claws."""
from build import Beast, along
from sculpt import *
from parts import limb, pincer, hinge, feeler
import paint as pt


def make():
    B = Beast('chull', 1024, ao=0.9, low=0.4)
    sh = pt.chitin('#7e5c48', '#3a2a22', '#b8a48c', 0.45, 0.6, spots=0.4, worn=0.8, warm='#6e6458')
    def crust(X):
        r = sh['paint'](X); p = X.p
        # crem settles in layers over the dome, and lichen takes the crown
        top = sstep(0.1, 0.8, X.n[:, 1] + 0.35 * fbm(p, 1.5, 3, 61)); band = 0.5 + 0.5 * np.sin(p[:, 1] * 26 + 3 * fbm(p, 1.2, 2, 62))
        crem = cmix('#7a6a58', '#a89880', band * 0.6 + 0.3 * fbm(p, 8, 2, 63))
        lich = sstep(0.7, 1.3, fbm(p, 3, 4, 64)) * top
        c = cmix(cmix(r['col'], crem * (0.6 + 0.4 * (1 - pt.crease(X)))[:, None], top * 0.6), '#5e6238', lich * 0.6)
        return dict(col=c, rough=r['rough'] + (0.92 - r['rough']) * top, occ=r['occ'], soft=0.25 * (1 - top))
    B.mat('dome', 'shell', crust, bump=lambda X, p: sh['bump'](X, p) * 1.5 + 0.012 * np.sin(p[:, 1] * 26 + 3 * fbm(p, 1.2, 2, 62)) * sstep(0.1, 0.8, X.n[:, 1]))
    B.mat('shell', **pt.chitin('#74483a', '#2e1e1a', '#a89078', 0.4, 0.45, bands=6, dust=('#6e6050', 0.3), tip='#b8a48c', worn=0.45))
    B.mat('dark', **pt.chitin('#523a30', '#201614', '#988470', 0.4, 0.42, tip='#b8a48c', dust=('#6e6050', 0.3), worn=0.45))
    B.mat('flesh', **pt.hide('#7a5a50', '#3a2624', 0.35, 0.55))
    B.mat('eye', **pt.eye('#0c0a0a')); B.mat('tooth', **pt.hornmat('#4a3428', '#b8a488', 0.3)); B.mat('maw', **pt.flat('#1e100e', 0.4))

    B.bone('root', None, (0, 1.35, 0)); B.bone('chest', 'root', (0, 1.35, 0.6)); B.bone('neck', 'chest', (0, 1.25, 1.5)); B.bone('head', 'neck', (0, 1.2, 1.95)); B.bone('mand.L', 'head', (0.2, 1.02, 2.5))

    # ---- the great shell: fused, knobbled scutes over a broad skirt
    s = Sculpt(0.035, 'dome', 'root', 6000)
    dome = inter(ell((0, 1.25, -0.1), (1.5, 1.4, 1.9)), plane((0, 1.05, 0), (0, -1, 0)), 0.1); s.add(dome)
    s.add(inter(ell((0, 1.2, -0.1), (1.68, 0.4, 2.08)), plane((0, 1.08, 0), (0, -1, 0)), 0.05), 0.15)
    g = np.random.default_rng(4); C0, RAD = V3(0, 1.25, -0.1), V3(1.5, 1.4, 1.9)
    def onc(x, z, k=1.0):
        y = math.sqrt(max(0.02, 1 - x * x - z * z)); d = V3(x, y, z); return C0 + d * RAD * k, norm(d / RAD)
    # ranks of broad scutes: one down the spine, two down each flank
    for row, (x, n, r) in enumerate(((0, 5, 0.5), (0.48, 5, 0.42), (0.8, 6, 0.32))):
        for i in range(n):
            z = (i - (n - 1) / 2) / ((n - 1) / 2) * (0.82 - row * 0.14)
            for sg in ((1, -1) if x else (1,)):
                xx = x * sg * math.sqrt(max(0.05, 1 - z * z)) * (1.08 if row else 1); c, nn = onc(xx, z, 0.97); R = basis(nn, (0, 0, 1)); rr = r * g.uniform(0.92, 1.08)
                hexa = [(math.cos(a) * rr, math.sin(a) * rr * 1.1, -0.05) for a in np.arange(6) / 6 * 2 * PI + 0.5] + [(math.cos(a) * rr * 0.6, math.sin(a) * rr * 0.66, rr * 0.3) for a in np.arange(6) / 6 * 2 * PI + 0.5] + [(0, -rr * 0.1, rr * 0.48)]
                s.add(hull(A(hexa) @ R.T + c, 0.04), 0.03)
    for i in range(18):  # scalloped rim
        a = i / 18 * 2 * PI; d = V3(math.sin(a) * 1.62, 0, math.cos(a) * 2.02); c = d + (0, 1.2, -0.1)
        if abs(math.sin(a)) < 0.3 and d[2] > 0: continue
        s.add(ell(c, (0.3, 0.13, 0.24), basis(d)), 0.06, 'shell')
    s.sub(ell((0, 1.15, 1.95), (0.62, 0.5, 0.6)), 0.12, 'flesh')
    s.rough(lambda p: 0.015 * fbm(p, 3, 3, 2), 0.04); B.add(s)
    b = Sculpt(0.05, 'flesh', 'root', 900, tex=0.5); b.add(ell((0, 1.1, -0.1), (1.3, 0.5, 1.7))); b.add(cone((0, 1.2, 1.3), (0, 1.2, 2.0), 0.45, 0.36), 0.2)
    b.weights = along(B, ['root', 'chest', 'neck'], [(0, 1.2, -1.8), (0, 1.2, 0.9), (0, 1.2, 1.6), (0, 1.2, 2.2)]); B.add(b)

    # ---- head
    h = Sculpt(0.018, 'shell', 'head', 2400, tex=1.6)
    h.add(ell((0, 1.22, 2.2), (0.46, 0.36, 0.5)))
    h.add(hull(mir([(0, 1.62, 2.1), (0.5, 1.42, 2.0), (0.42, 1.36, 2.55), (0, 1.42, 2.85), (0, 1.25, 2.8), (0.3, 1.3, 2.5), (0, 1.5, 1.8)]), 0.06), 0.06, 'dark')
    h.add(ell((0, 1.05, 2.4), (0.3, 0.2, 0.3)), 0.1, 'flesh')
    h.add(cone((0.25, 1.3, 2.4), (0.42, 1.36, 2.58), 0.1, 0.11), 0.06, both=True)
    h.sub(ell((0, 0.98, 2.62), (0.16, 0.12, 0.15)), 0.05, 'maw'); B.add(h)
    B.both(orb((0.45, 1.37, 2.63), 0.105, seg=14, rings=10, mat='eye', bone='head'))
    B.both(blade([(0.2, 1.02, 2.45), (0.3, 0.95, 2.7), (0.08, 0.93, 2.92)], [0.08, 0.08, 0.01], [0.11, 0.1, 0.01], 8, 8, mat='dark', bone='mand.L', tag=1))
    B.both(horn((0.1, 1.0, 2.6), (0.14, 0.72, 2.75), 0.04, (0.03, 0, 0.05), 5, 5, mat='tooth', bone='head'))
    feeler(B, 'ant', 'head', [(0.15, 1.45, 2.6), (0.35, 1.9, 3.0), (0.7, 2.2, 3.3), (1.15, 2.25, 3.4), (1.5, 2.05, 3.3)], 0.035, 0.006)

    # ---- legs
    legs = []
    for i, z in enumerate((0.95, -0.05, -1.05)):
        fan = (1 - i) * 0.4; hip, knee, ank, toe = V3(1.05, 1.05, z), V3(1.85, 1.2, z + fan * 0.6), V3(1.95, 0.38, z + fan), V3(1.98, 0, z + fan + 0.08)
        n = [f'leg{i}{c}.L' for c in 'abc']; B.bone(n[0], 'root', hip); B.bone(n[1], n[0], knee); B.bone(n[2], n[1], ank); legs.append(dict(b=n, toe=toe.tolist(), ph=[0, 0.5, 0.1][i]))
        limb(B, hip, knee, 0.3, 0.27, n[0], i, 0, n=10, seg=12, cuffs=2, flat=0.95); limb(B, knee, ank, 0.3, 0.25, n[1], i + 5, 0, n=10, seg=12, cuffs=3, flat=0.95)
        B.both(orb(knee, 0.25, seg=10, rings=7, mat='flesh', bone=n[1], tex=0.4))
        f = Sculpt(0.02, 'dark', n[2], 400, tex=0.7); f.add(cone(ank + (0, 0.08, 0), toe + (0, 0.12, 0), 0.24, 0.3))
        for dx in (-1, 0, 1): f.add(cone(toe + (dx * 0.14, 0.12, 0.15), toe + (dx * 0.2, 0.02, 0.42), 0.1, 0.03), 0.04)
        f.keep(plane((0, 0, 0), (0, -1, 0))); B.both(f)

    # ---- claws, carried folded
    sh_, el, wr, sc = V3(0.7, 1.0, 1.5), V3(1.25, 0.95, 2.1), V3(1.05, 0.7, 2.6), 0.27
    R = basis((-0.6, -0.15, 1)) @ eul(0, 0, -60); n = [f'arm0{c}.L' for c in 'abcd']
    B.bone(n[0], 'chest', sh_); B.bone(n[1], n[0], el); B.bone(n[2], n[1], wr); B.bone(n[3], n[2], hinge(wr, R, sc))
    limb(B, sh_, el, 0.17, 0.15, n[0], 20, 0, n=8, seg=10, cuffs=0); limb(B, el, wr, 0.16, 0.18, n[1], 21, 0, n=8, seg=10, cuffs=2)
    B.both(orb(el, 0.14, seg=8, rings=6, mat='flesh', bone=n[1], tex=0.4))
    pincer(B, wr, R, sc, n[2], n[3], res=0.016, tris=1400, teeth=3, blunt=1.15)
    B.meta.update(legs=legs, arms=[dict(b=n, tip=(wr + R @ V3(0, 0, 3.4 * sc)).tolist(), curl=R[:, 0].round(4).tolist())], glow=[1, 1, 1])
    return B
