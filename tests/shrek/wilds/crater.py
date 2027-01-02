"""The volcano: the ash gully, the crater rim, the rope bridge and the keep on its spire."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gothic import *

BAS = M('basalt', uv=.6, var=.08, color=[1.6, 1.6, 1.9], facet=.6)
BAS2 = M('basalt', uv=.35, var=.08, color=[1.5, 1.5, 1.8], ember=.6, facet=.6)
GREY = M('cliff', '#8c8c98', uv=.6, strata=1, strataScale=1.2)
BONE = M('bone', '#b8b4b0')
PLANKW = M('wood_rough', '#8a7060', var=.15)
ROPEW = M('rope', '#7a6454', uv=.3)
POSTW = M('wood_beam', '#6a5a54')


class Path:
    def __init__(self, pts):
        self.P = [V(p) for p in pts]; self.acc = [0.0]
        for a, b in zip(self.P, self.P[1:]): self.acc.append(self.acc[-1] + math.hypot(b.x - a.x, b.z - a.z))
        self.len = self.acc[-1]

    def at(self, d, off=0.0):
        d = clamp(d, 0, self.len); i = 1
        while i < len(self.P) - 1 and self.acc[i] < d: i += 1
        a, b = self.P[i - 1], self.P[i]; l = self.acc[i] - self.acc[i - 1] or 1; t = (d - self.acc[i - 1]) / l
        dx, dz = (b.x - a.x) / l, (b.z - a.z) / l
        return a.lerp(b, t) + V((-dz * off, 0, dx * off))

    def dir(self, d):
        v = self.at(d + 1.5) - self.at(d - 1.5); v.y = 0; return v.normalized()


def ss(a, b, x): return smooth((x - a) / (b - a))
def half(d): return 3.4 + 1.2 * ss(20, 0, d) + .8 * math.sin(d * .21)


# ------------------------------------------------------------------ bridge furniture
def gnarl_post(s, x, z, h, sg, d):
    """A heavy, crooked anchor post crowned with iron spikes and lashed with rope."""
    b = V((x, -.8, z)); pts = [b, b + V((sg * .04, h * .45, 0)), b + V((sg * .14, h * .85, d * .06)), b + V((sg * .16, h + .8, d * .04))]
    c = curve(pts, 3); n = len(c)
    s.tube(POSTW, c, [lerp(.27, .22, i / (n - 1)) for i in range(n)], 7, wob=.12, sm=False, rfn=lambda a, t, r: r * (1 + .12 * math.sin(a * 3)))
    top = pts[-1]
    s.lathe(KI, [(.24, -.35), (.28, -.3), (.28, -.05), (.2, .1), (0, .15)], top.x, top.y, top.z, n=8)
    spike(s, KI, top, top + V((sg * .1, .7, 0)), .12, 5)
    spike(s, KI, top - UP * .2, top + V((sg * .65, .25, 0)), .09, 5, bend=(sg * .1, -.15, 0))
    spike(s, KI, top - UP * .2, top + V((0, .3, -d * .55)), .08, 5, bend=(0, -.12, 0))
    for k in range(5): s.torus(ROPEW, x + sg * .07, 1.0 + k * .075, z + d * .02, .27, .045, n=10, k=4, rx=jit(.1))
    for k in range(3): s.torus(ROPEW, x + sg * .02, .0 + k * .075, z, .29, .045, n=10, k=4)
    s.rope(ROPEW, (x + sg * .1, 1.2, z), (x + sg * 1.4, .2, z + d * 3), .08, .04)
    s.tube(POSTW, [(x + sg * 1.4, -.3, z + d * 3), (x + sg * 1.45, .55, z + d * 3.2)], [.14, .11], 6)
    s.post(x, 0, z, .28, 3, nocam=True)


def rope_bridge(s, B):
    z0, z1, sag, w = B['z0'], B['z1'], B['sag'], B['w']
    def P(u): return V((0, -sag * 4 * u * (1 - u), lerp(z0, z1, u)))
    p = P(.5)
    with s.prop('plank', 0, p.y - .05, p.z, size=(w, .1, 1), surface='wood'):
        for i in (-1, 0, 1): block(s, PLANKW, jit(.05), 0, i * .36, w, .05, .24, .015, yaw=jit(.05), bottom=True)
    for u, d in ((0, 1), (1, -1)):
        for sg in (-1, 1): gnarl_post(s, sg * (w / 2 + .4), P(u).z + d * .15, 1.9 + jit(.15), sg, d)


# ------------------------------------------------------------------ the keep
def causeway(s, z0, z1):
    """From the bridge head at z0 north to the gate at z1."""
    def hw(z):
        d, e = z0 - z, z - z1
        return 4.8 if d < 7.5 else lerp(4.8, 3.6, (d - 7.5) / 2) if d < 9.5 else 3.6 if e > 6.5 else lerp(3.6, 5.8, clamp((6.5 - e) / 2.5))
    zs = [z0 + .3, z0 - 7.5, z0 - 9.5, z1 + 6.5, z1 + 4, z1 - 2]
    out = [(hw(z0 - .1) if i == 0 else hw(z), z) for i, z in enumerate(zs)]
    outline = out + [(-x, z) for x, z in out[::-1]]
    prism(s, KS, outline, -3.2, -.12)
    prism(s, KT, [(x * 1.06, z) for x, z in outline], -1.0, -.5, top=True, bottom=True)
    prism(s, KS, outline, -9, -3.2, top=False, k=1.0)
    # paving
    for (za, zb, w) in ((z0 - 7.5, z0 + .2, 4.7), (z0 - 9.5, z0 - 7.5, 3.6), (z1 + 6.5, z0 - 9.5, 3.5), (z1 - 1, z1 + 6.5, 5.6)):
        paving(s, KF, -w, w, za, zb, -.03, 1.1, miss=.03, tilt=.012)
    # parapets
    for sg in (-1, 1):
        z = z0 - .4
        while z > z1 + 1:
            L = rnd(1.2, 2.2); zc = z - L / 2; x = sg * (hw(zc) - .3)
            if R.random() > .18:
                h = rnd(.6, 1.0) if R.random() > .2 else rnd(.2, .5)
                block(s, KT, x, -.1, zc, .6, h + .1, L - .05, .06, j=.04)
                if h > .55 and R.random() < .7: block(s, KS, x, h - .02, zc, .75, .22, L, .05)
            z -= L
        for zc in (z0 - .6, z0 - 7.2, z0 - 16, z1 + 6):
            x = sg * (hw(zc - .1) - .2)
            block(s, KS, x, -.5, zc, 1.3, 2.6, 1.3, .08)
            block(s, KT, x, 2.1, zc, 1.6, .35, 1.6, .06, bottom=True)
            if R.random() < .7: s.cyl(KT, x, 2.45, zc, .6, rnd(1.5, 3), .05, n=4, yaw=PI / 4, sm=False)
        # corbel table under the edge
        z = z0 - 1
        while z > z1:
            x = sg * hw(z)
            s.extrude(KT, [(0, -3), (.5, -2.2), (.9, -1.2), (.9, -.9), (0, -.9)], .6, x * .98, 0, z, yaw=0 if sg > 0 else PI, b=0)
            z -= 2.2
        # the fan of long spikes at the bridge head
        for i in range(5):
            a = V((sg * (2.2 + i * .6), .5, z0 - .8 - i * 1.3)); L = rnd(7, 11)
            d = V((sg * (.35 + i * .22), 1, .45 - i * .22)).normalized()
            spike(s, KI if i % 2 else KW, a, a + d * L, .22, 5, bend=(sg * .6, -.5, 0))
    # piers down into the lava
    for zc, r in ((z0 - 4, 4.6), (z0 - 20, 3.4)):
        shaft(s, KS, 0, -46, zc, r, 40, 10, 1.0, .5, bands=3, sm=False)
        s.lathe(KT, [(r, -7), (r * 1.25, -3)], 0, 0, zc, n=10, sm=False)
        stack(s, BAS2, 0, -48, zc, r * 2.2, 22, n=16, k=8, prof=lambda t: 1 - .6 * t)
    with s.at(0, -16, z0 - 12, PI / 2): arch_fill(s, KS, 10, 2, 12, 4, 1)
    with s.at(0, -16, z0 - 28, PI / 2): arch_fill(s, KS, 10, 2, 12, 4, 1)


def gatehouse(s, gz):
    with s.at(0, 0, gz, s=.72):
        W, H = 7, 8
        # deep portal
        wall(s, KS, -13, 13, 22, 6, [(0, W, 0, H, 1)], z=-3)
        s.extrude(VOID, arch_pts(W, H, 10, 1), .3, z=-5.5, b=0)
        s.extrude(glow('#ff4a14', .25), arch_pts(W * .5, H * .3, 8, 1), .2, z=-5.2, b=0)
        for i, (o, t, d) in enumerate(((0, .9, 1.4), (1.8, .7, 2.2), (3.2, .6, 3.0))):
            archway(s, KT, W + o, H, t, d, 1, z=.2 + i * .1 - d / 2 + .6 + i * .5, n=13, rough=.05)
        masonry(s, KT, -13, 13, 0, 21, 0, 1.1, .22, .15, skip=lambda x, y: abs(x) < 6.8 and y < 17)
        # portcullis teeth
        for i in range(11):
            x = -3 + i * .6; lo = 6.2 + abs(i - 5) * .25 + (1.5 if i in (3, 8) else 0)
            s.rod(KI, (x, 15, -1.8), (x, lo, -1.8), .09, n=4, cap=False); spike(s, KI, (x, lo, -1.8), (x, lo - .7, -1.8), .1, 4)
        for j in range(5): s.rod(KI, (-3.5, 7.5 + j * 1.3, -1.8), (3.5, 7.5 + j * 1.3, -1.8), .08, n=4, cap=False)
        # broken crown and a gable over the portal
        s.box(KT, 0, 21.5, .3, 27, 1, 1.6, b=0)
        for i in range(18): s.extrude(KT, [(0, 19), (.5, 20), (1, 21), (1, 21.6), (0, 21.6)], .7, -12.5 + i * 1.47, 0, 0, yaw=-PI / 2, b=0)
        shard_wall(s, KS, -13, -3, 12, 2, y=22, z=-1.5, lo=.2, peak=.1, step=1.2)
        shard_wall(s, KS, 4, 13, 8, 2, y=22, z=-1.5, lo=.2, peak=.8, step=1.2)
        plate(s, KS, [(-6.5, 0), (6.5, 0), (0, 13)], 1.5, y=15, z=.6)
        for sg in (-1, 1):
            s.beam(KT, (sg * 6.8, 14.8, 1.4), (0, 28.4, 1.4), .8, 1.0, bev=0)
            for k in range(5):
                p = V((sg * 6.8, 14.8, 1.4)).lerp(V((0, 28.4, 1.4)), .15 + k * .18); spike(s, KT, p, p + V((sg * 1.2, 1.6, 0)), .3, 4)
            s.box(KT, sg * 7.4, 0, 1, 2, 20, 2.4, b=.05, top=(.8, .6))
            pinnacle(s, KT, sg * 7.4, 20, .8, .8, 9)
            lancet(s, 1.6, 5, VOID, KT, x=sg * 10.5, y=8, mull=True)
        spike(s, KT, (0, 27.5, .8), (0, 34, .8), .7, 4)
        s.cyl(glow('#ff5a20', .6), 0, 19.5, 1.3, 1.8, .15, n=16, rx=PI / 2, b=0)
        s.torus(KT, 0, 19.5, 1.5, 1.9, .35, n=16, k=5, rx=PI / 2)
        for i in range(4): s.cbox(KT, 0, 19.5, 1.5, .2, 3.6, .2, rz=i * PI / 4, b=0)
        # flanking towers, unequal
        drum_tower(s, -15.5, -30, -3, 5, 54, 16, spikes=6)
        witch_tower(s, -15.5, 22, -3.5, 2.6, 8, 12, 10, windows=1)
        broken_tower(s, 15.5, -30, -3, 9, 58, .2, peak=1)
        bartizan(s, 19.5, 14, 1.5, 1.8, 6)


def castle(s, gz, win):
    """The cluster of towers behind the gate. Seen from the bridge, +X is to the right."""
    cz = gz - 32
    # the rock it stands on
    stack(s, BAS2, 0, -50, cz, 36, 50, n=44, k=14, jag=.16, flute=.12, prof=lambda t: lerp(.7, 1, t ** 1.5) + .4 * (1 - t) ** 4, top=0, sq=1.05)
    for i in range(14):
        a = lerp(.5, TAU - .5, i / 13) + jit(.1); d = rnd(26, 33)
        crags(s, BAS2, math.sin(a) * d, -48, cz + math.cos(a) * d, rnd(28, 46), n=4, lean=(math.sin(a) * .15, math.cos(a) * .15), lod=1)
    # battered plinth
    ring = [(math.sin(a) * 31, cz + math.cos(a) * 31) for a in [TAU * i / 12 + .26 for i in range(12)]]
    prism(s, KS, ring, -26, 3, k=.95)
    prism(s, KT, [(x * .965, cz + (z - cz) * .965) for x, z in ring], 2, 3.6)
    # outer curtain, low and broken
    for i in range(12):
        (ax, az), (bx, bz) = ring[i], ring[(i + 1) % 12]
        mx, mz = (ax + bx) / 2 * .94, cz + ((az + bz) / 2 - cz) * .94
        if mz > gz - 8: continue
        L = math.hypot(bx - ax, bz - az) * .95
        with s.at(mx, 3, mz, math.atan2(mx, mz - cz)):
            shard_wall(s, KS, -L / 2, L / 2, rnd(10, 24), 2.4, lo=.35, peak=rnd(.1, .9), step=1.6, holes=[(0, 4, 2.4, 5)])
            s.box(KT, -L / 2, -20, .8, 3, 34, 3.5, b=0, top=(.7, .5))

    # ---- the highest tower, slightly right of centre
    tx, tz = win[0], win[2] - 3.3
    with s.at(tx, 0, tz):
        shaft(s, KS, 0, 0, 0, 8, 50, 18, .85, .25, bands=3)
        fins(s, 0, 0, 0, 8, 36, 8, a0=.4)
        crown_ring(s, 0, 50, 0, 6.8, 2, 2.6, 22, broken=.35, spikes=6)
        shell(s, 0, 50, 0, 6.6, 18, 1.2, 3.6, 12, lo=.3)
        for i in range(5):
            a = (i - 2) * .6
            with s.at(math.sin(a) * 7.1, 32 + (i % 2) * 4, math.cos(a) * 7.1, a): lancet(s, 1.5, 6, VOID, KT)
        top = win[1] + 5
        shaft(s, KS, 0, 48, 0, 3.5, top - 48, 16, .92, .1, bands=3)
        s.lathe(KT, [(3.2, top - 1.5), (4.0, top - .6), (4.0, top), (0, top)], n=16)
        corbels(s, 0, top - .6, 0, 3.2, .8, 1.5, 16)
        s.lathe(KT, [(3.3, win[1] - 5), (3.8, win[1] - 4.4), (3.8, win[1] - 3.8), (3.3, win[1] - 3.6)], n=16)
        with s.at(0, win[1] - 2, 3.25): lancet(s, 1.7, 2.8, glow('#ffc070', 6), KT, mull=True, d=.3)
        for a, yy in ((-1.1, 84), (1.0, 96), (.3, 72)):
            with s.at(math.sin(a) * 3.35, yy, math.cos(a) * 3.35, a): lancet(s, 1.1, 3, VOID, KT, n=4)
        hat(s, 0, top - .2, 0, 3.5, 24, 16, eave=1.4)
    # its companion in front and to the left, hung with shutters
    cx2, cz2 = tx - 8, tz + 7
    witch_tower(s, cx2, 0, cz2, 5, 92, 22, 16, windows=4, face=.3)
    crown_ring(s, cx2, 74, cz2, 4.6, 1.3, 1.8, 16, broken=.4)
    shutters(s, cx2, 0, cz2, 4.9, 44, 88, 10, -.5, 1.3, 1.3)
    fin(s, cx2 - 4, 48, cz2, PI + .3, 9, 18, 1.4)
    fin(s, cx2 - 3, 62, cz2 + 3, PI - .6, 6, 12, 1.2)
    with s.at(cx2, 20, cz2 + 5, .2): shard_wall(s, KS, -7, 7, 44, 2, lo=.3, peak=.7, step=1.2, sharp=1.3, holes=[(1, 14, 3, 8)])
    # a third, shorter, behind
    witch_tower(s, tx + 7, 0, tz - 8, 3.6, 84, 18, 12, tilt=(.04, 0))

    # ---- left: a lone tower rising from a square ruin, and a lower broken wall
    lx, lz = -24, gz - 26
    broken_tower(s, lx, -4, lz, 10, 76, .35, peak=0)
    witch_tower(s, lx + .5, 20, lz, 3.2, 58, 20, 12, tilt=(-.03, 0))
    fin(s, lx + 4, 40, lz + 2, -.3, 8, 20, 1.5)
    shutters(s, lx, 0, lz, 5.2, 40, 62, 4, .2, .8, 1.2)
    with s.at(-33, -16, gz - 12, -.5):
        shard_wall(s, KS, -9, 9, 52, 3, lo=.5, peak=.35, step=1.5, sharp=1.3, holes=[(-2, 30, 2.6, 8)])
        shard_wall(s, KS, -6, 8, 40, 3, z=-8, lo=.4, peak=.8, step=1.5)
        s.box(KS, -8, 0, -4, 3, 40, 9, b=0)
        for k in (-6, 2, 7): s.box(KT, k, 0, 2, 2.2, 26, 3, b=0, top=(.7, .4))

    # ---- right: the great corbelled drum, a torn hat and a square block
    dx, dz = 24, gz - 24
    shaft(s, KS, dx, -14, dz, 10, 54, 24, .95, .25, bands=3)
    crown_ring(s, dx, 40, dz, 9.5, 3, 4, 26, broken=.3)
    for i in range(6):
        a = (i - 2.5) * .5
        with s.at(dx + math.sin(a) * 9.7, 22, dz + math.cos(a) * 9.7, a): lancet(s, 1.4, 6, VOID, KT, n=4)
    shell(s, dx, 40, dz, 7, 12, 2, 3.5, 10, lo=.3)
    witch_tower(s, dx - 7, 20, dz - 8, 4, 60, 20, 14, bite=(-.5, 1.0, .45), tilt=(-.05, 0), gallery=False)
    broken_tower(s, dx + 5, 30, dz - 9, 9, 46, -.25, peak=1)
    witch_tower(s, dx + 4, 40, dz - 11, 2.6, 40, 16, 10, windows=1)
    shutters(s, dx - 7, 0, dz - 8, 4, 56, 76, 3, .3, 1, 1.1)

    # ---- the middle ground: a roofless hall and blades of wall
    with s.at(-8, 3, gz - 20, .1):
        s.box(KS, 0, 0, 0, 18, 16, 22, b=0)
        for sg in (-1, 1):
            with s.at(sg * 8.5, 16, 0, sg * PI / 2): shard_wall(s, KS, -11, 11, 14, 1.4, lo=.3, peak=.6, step=1.5, holes=[(-5, 1, 2.4, 5), (3, 1, 2.4, 5)])
            for i in range(4):
                z = -8 + i * 5
                with s.at(sg * 9, 5, z, sg * PI / 2): lancet(s, 2, 6, glow('#ff5a20', 1.0) if i == 1 else VOID, KT, mull=True)
                if sg < 0: flying(s, (sg * 15, 12, z + 2.5), (sg * 9, 19, z + 2.5), 1.2, pier=20)
        with s.at(0, 16, 10.5): shard_wall(s, KS, -9, 9, 22, 1.6, lo=.3, peak=.45, step=1.3, sharp=1.2, holes=[(0, 2, 4, 6)])
        for i in range(5):
            z = -9 + i * 4.5
            if i != 2: s.beam(KW, (-8.5, 24, z), (-1, 36, z), .5, .6, bev=0)
            if i % 2: s.beam(KW, (8.5, 24, z), (3, 32, z), .5, .6, bev=0)
    for (x, y, z, yaw, L, h, pk) in ((12, 6, -13, -.4, 12, 30, .8), (4, 30, -27, .15, 12, 36, .2), (-14, 10, -44, .6, 16, 60, .5), (14, 10, -48, -.5, 16, 56, .4), (-2, 20, -54, 0, 20, 50, .6)):
        with s.at(x, y, gz + z, yaw): shard_wall(s, KS, -L / 2, L / 2, h, 2, lo=.3, peak=pk, step=1.3, sharp=1.3, holes=[(0, h * .25, 2.2, 5)])
    flying(s, (lx + 4, 40, lz - 2), (cx2 - 4, 52, cz2), 1.6)
    flying(s, (dx - 8, 34, dz - 4), (tx + 6, 44, tz + 3), 1.6)
    witch_tower(s, -13, 0, gz - 52, 3.4, 66, 18, 10, windows=1)
    witch_tower(s, 10, 10, gz - 14, 2.6, 26, 12, 10, windows=2, bite=(.4, .8, .5))


# ------------------------------------------------------------------ bones
def beast_bones(s, k=1.0, m=BONE):
    """Ribcage and long skull of something enormous, lying along X."""
    with s.at(s=k):
        sp = curve([(-3, .2, 0), (-1.5, .9, .2), (0, 1.1, 0), (1.5, .7, -.2), (2.4, .3, 0)], 4)
        for i, p in enumerate(sp):
            t = i / (len(sp) - 1); r = .1 + .1 * math.sin(PI * t)
            s.ball(m, p.x, p.y, p.z, r, (.7, 1, 1.1), n=7, rings=4)
            spike(s, m, p, p + V((-.1, r * 2.6, 0)), r * .5, 4)
            if 3 < i < 14:
                L = .7 + .9 * math.sin(PI * (i - 3) / 11)
                for sg in (-1, 1):
                    if R.random() < .12: continue
                    e = rnd(.75, 1)
                    pts = [p, p + V((0, .15, sg * L * .55)), p + V((-.1, -L * .35, sg * L * .85)), p + V((-.25, -p.y - .1, sg * L * .6))]
                    c = curve(pts, 3)[:int(10 * e)]
                    s.tube(m, c, [lerp(.07, .025, j / 9) for j in range(len(c))], 5)
        with s.at(3.3, .35, .2, 1.9, rx=.1, rz=.25): skull(s, m)


def skull(s, m=BONE, horns=False):
    """Long-snouted skull facing +Z, about 1.6 m long."""
    rings = [(-.5, .22, .2, .05), (-.3, .36, .3, .1), (0, .38, .3, .1), (.25, .28, .22, .05), (.6, .18, .15, -.02), (1.0, .12, .1, -.06), (1.15, .06, .05, -.08)]
    G = [[(math.sin(a) * w, y + math.cos(a) * h * (1 if math.cos(a) > 0 else .6), z) for a in [TAU * i / 12 for i in range(12)]] for z, w, h, y in rings]
    skin(s, m, G, True, 60, cap=(0, -.08, 1.2), base=(0, .05, -.55), out=lambda p: V((p.x, p.y, 0)))
    for sg in (-1, 1):
        s.ball(VOID, sg * .27, .14, .12, .13, (.6, 1, 1.1), n=8)
        s.ball(VOID, sg * .08, .02, 1.0, .05, (.6, .8, 1.6), n=6)
        s.limb(m, [(sg * .2, .3, -.05), (sg * .36, .28, .12), (sg * .28, .2, .3)], .06, .04, n=5, k=2)
        s.limb(m, [(sg * .3, -.05, -.3), (sg * .36, -.08, .1), (sg * .2, -.08, .4)], .05, .04, n=5, k=2)
        s.limb(m, [(sg * .28, -.15, -.3), (sg * .26, -.32, .1), (sg * .12, -.3, .7), (sg * .03, -.26, 1.05)], .07, .035, n=5, k=3)
        for i in range(6):
            z = .4 + i * .12; x = sg * lerp(.2, .09, i / 5)
            spike(s, m, (x, -.08, z), (x, -.22 - (.08 if i == 4 else 0), z + .02), .03, 4)
        if horns: s.limb(m, [(sg * .25, .3, -.3), (sg * .7, .5, -.7), (sg * .9, 1.0, -.8), (sg * .8, 1.4, -.5)], .14, .01, n=7, k=4)


# ------------------------------------------------------------------ the land
def gully(s, G, L):
    A = Path(L['path']); end = A.len - 22
    # sculpted walls on both sides
    for sg in (-1, 1):
        d = -6.0
        while d < end:
            seg = rnd(14, 22); d1 = min(end, d + seg)
            pts = [A.at(max(0, d + (d1 - d) * i / 6), sg * (half(d + (d1 - d) * i / 6) + 2.6)) for i in range(7)]
            if d < 0: pts[0] = pts[0] - A.dir(0) * 6
            hh = rnd(5, 9) + 4 * ss(0, 40, d)
            # the face looks to the left of travel
            if sg > 0: pts = pts[::-1]
            with chunk(s, 'gully', pts[3].x, pts[3].z, 50):
                cliff(s, BAS, pts, lambda u, hh=hh: hh * (.55 + .45 * math.sin(PI * u)), depth=1.5, nv=10, lod=.8, lean=.3, sd=rnd(0, 50), back=8, jag=1.3, flute=1.6, crease=35)
            if d1 >= end: break
            d = d1 - 2
        # leaning blades in front of and above the walls
        d = rnd(0, 4)
        while d < end + 4:
            f = A.dir(d); side = V((-f.z, 0, f.x)) * sg
            p = A.at(d, sg * (half(d) + rnd(1.3, 2.6)))
            H = rnd(4, 11) * (1.25 if sg > 0 else .85)
            lean = side * rnd(.2, .5) + f * rnd(.2, .6)
            with chunk(s, 'gully', p.x, p.z, 50):
                for k in range(R.randint(3, 5)):
                    q = p + f * jit(2.5) + side * rnd(0, 2.5); h = H * rnd(.5, 1.1); W = h * rnd(.2, .32)
                    blade(s, BAS, q - UP * 1.5, UP + lean + V((jit(.1), 0, jit(.1))), f + side * jit(.6), h + 1.5, W, W * rnd(.3, .5), 0 if k < 2 else 1)
                if R.random() < .5:
                    q = A.at(d, sg * (half(d) + .4)); boulder(s, BAS, q.x, G(q.x, q.z) + .1, q.z, rnd(.5, 1.1), sub=2)
            d += rnd(3.5, 6)
        # a taller rank behind
        d = 5
        while d < end:
            f = A.dir(d); side = V((-f.z, 0, f.x)) * sg; p = A.at(d, sg * rnd(14, 20))
            with chunk(s, 'gully', p.x, p.z, 50):
                crags(s, BAS2, p.x, G(p.x, p.z) - 3, p.z, rnd(14, 24), n=5, lean=(side.x * .4 + f.x * .2, side.z * .4 + f.z * .2), lod=1)
            d += rnd(11, 16)
    # the great wall that hides the keep from the lower gully
    for x, z, h in ((-4, 84, 34), (-12, 70, 40), (2, 96, 26), (-6, 60, 36), (34, 70, 30), (36, 92, 26), (-20, 52, 30)):
        with chunk(s, 'gully', x, z, 50): crags(s, BAS2, x, G(x, z) - 4, z, h, n=6, lean=(.3, -.2), lod=1)
    # dead trees
    for d, sg, h in ((9, 1, 7), (27, -1, 5.5), (52, 1, 6)):
        p = A.at(d, sg * (half(d) - .2)); f = A.dir(d); side = V((-f.z, 0, f.x)) * sg
        dead_tree(s, M('bark', '#c8c4c8', color=[1.6, 1.7, 2.0]), p.x, G(p.x, p.z), p.z, h, .32, lean=(-side.x * 1.2, -side.z * 1.2))
    # brimstone vents
    for x, z in L['vents']:
        y = G(x, z)
        s.lathe(M('scorched', None, color=[2.2, 1.9, 1.0]), [(1.3, -.4), (.9, .1), (.5, .32), (.32, .3), (.2, -.1)], x, y, z, n=12, wob=.3, sharp=90)
        s.cyl(glow('#ffa020', 2), x, y + .02, z, .22, .1, n=8, b=0)
        for k in range(9):
            a = rnd(0, TAU); r = rnd(.4, 1.0)
            s.blob(paint('#b8a040', var=.2), x + math.sin(a) * r, y + .36 - r * .36, z + math.cos(a) * r, rnd(.06, .14), (1, .7, 1), sub=1, rough=.3, sm=False)
        s.fx('steam', x, y + .4, z, .8, color='#c8c4b0', rate=.6)


def shelf(s, m, outline, y, depth, n=None, k=10, inset=.0, jag=.8, sd=0.0, top=True, over=.6):
    """A rock shelf: a flat top inside `outline` [(x, z)...] with sculpted cliffs falling `depth` below it."""
    P = [V((p[0], 0, p[1])) for p in outline]; c = sum(P, V()) / len(P)
    # resample
    acc = [0.0]
    for i in range(len(P)): acc.append(acc[-1] + (P[(i + 1) % len(P)] - P[i]).length)
    n = n or int(acc[-1] / .8); ring = []
    for i in range(n):
        d = acc[-1] * i / n; j = 0
        while acc[j + 1] < d: j += 1
        ring.append(P[j].lerp(P[(j + 1) % len(P)], (d - acc[j]) / (acc[j + 1] - acc[j])))
    G, C = [], []
    for j in range(k + 1):
        t = j / k; dn = depth * (1 - t) ** 1.8; row, cr = [], []
        for i, p in enumerate(ring):
            o = (p - c).normalized()
            fl = ridge(p.x * .25 + sd, dn * .06, p.z * .25, 1, 3); big = nz(p.x * .08 + sd, dn * .08, p.z * .08)
            off = (over * (1 - ss(0, 3, dn)) - 1.5 * ss(0, 6, dn) + dn * .12 + ((fl - .4) * 3 + big * 3) * jag * ss(0, 2.5, dn) + nz(p.x, 3, p.z) * .25)
            row.append(V((p.x + o.x * off, y - dn - (.15 if j == k else 0), p.z + o.z * off))); cr.append((.55 + .5 * fl) * lerp(.7, 1, t))
        G.append(row); C.append(cr)
    G.append([V((p.x, y, p.z)).lerp(V((c.x, y, c.z)), .04) for p in ring]); C.append([1] * n)
    skin(s, m, G, True, 40, C, out=lambda p: V((p.x - c.x, 0, p.z - c.z)))
    if top:
        T = G[-1]; F = [(n, i, (i + 1) % n) for i in range(n)]
        if (T[0] - V((c.x, y, c.z))).cross(T[1] - V((c.x, y, c.z))).y < 0: F = [f[::-1] for f in F]
        s.mesh(m, T + [V((c.x, y, c.z))], F)


def rim(s, G, L):
    pk = L['peek']; cx, cz = L['C']; R0 = L['RIM']
    # the shelf the bridge is tied to
    out = [(-2.5, 23.8), (2.5, 23.8), (4, 25.5), (8, 27.5), (11.5, 31), (12, 36), (8, 40), (0, 41), (-8, 40), (-12, 36), (-11.5, 31), (-8, 27.5), (-4, 25.5)]
    shelf(s, BAS, out, -.02, 50, jag=1.0)
    for i in range(30):
        sg = 1 if i % 2 else -1; u = rnd(0, 1); x = sg * lerp(3.2, 12, u); z = 25.3 + (abs(x) - 3) * .62 + jit(.3)
        boulder(s, BAS, x, -.35, z, rnd(.5, 1.2) * (.6 + u), (1.3, .7, 1), sub=2)
    # the crest they peer over
    x0, y0, z0, h = pk['x'], pk['y'], pk['z'], pk['h']
    n = 48; G1, C1 = [], []
    prof = [(1.4, -3), (.7, -.3), (.5, .3), (.42, .6), (.36, .8), (.26, .93), (.12, 1.0), (-.05, 1.01), (-.25, .97), (-.5, .85), (-.9, .6), (-1.5, .1), (-2.4, -1.5), (-3.5, -6), (-5, -16), (-7, -55)]
    for j, (dz, k) in enumerate(prof):
        row, cr = [], []
        for i in range(n + 1):
            u = i / n; x = x0 + lerp(-9, 9, u); mid = 1 - ss(1.6, 5, abs(x - x0))
            bump = nz(x * 1.1, 4.4) * .2 + (abs(nz(x * 3.5, 1.0)) - .2) * .25 + nz(x * 9, 2.0) * .04
            top = y0 + h + bump * lerp(3, .8, mid) - (1 - mid) * 1.5 * ss(4, 9, abs(x - x0))
            y = y0 + (top - y0) * k if k > 0 else y0 + k
            r_ = (nz(x * 1.7, j * .45, 3) * (.12 if mid > .5 else .5) + (ridge(x * 1.5, j * .3, 1, 1, 3) - .4) * (.25 if j > 8 or j < 5 else .06))
            row.append((x, y + r_ * .5, z0 + dz + r_ + abs(x - x0) ** 1.5 * .06)); cr.append(.55 + .45 * clamp(k))
        G1.append(row); C1.append(cr)
    skin(s, BAS, G1, False, 45, C1, out=lambda p: V((0, 1, -.3)))
    stack(s, BAS, x0, -50, z0 + 9, 11, 50 + y0 - 4, n=20, k=10, prof=lambda t: .8 + .2 * t, top=0)
    for sg, hh, dz in ((1, 7, 3), (-1, 5, 4), (1, 4, 1)):
        crags(s, BAS, x0 + sg * 8, y0 - 4, z0 + dz, hh, n=4, lean=(sg * .3, .1), lod=0)
    # crags hemming the ledge
    for x, z, h, l in ((-15, 37, 13, -.3), (-13, 45, 12, -.2), (-6, 50, 13, -.1), (3, 53, 10, .2), (-19, 31, 12, -.3), (18, 36, 12, .3), (24, 44, 12, .3), (22, 31, 9, .3), (28, 56, 12, .3)):
        crags(s, BAS, x, max(G(x, z), -6) - 2, z, h, n=6, lean=(l, .15), lod=0)
    for x, z, r in ((-10, 39.5, 1.6), (-11.5, 32, 1.4), (10.5, 31, 1.2), (-3, 45, 1.5), (11.5, 36, 1.0)):
        boulder(s, BAS, x, G(x, z), z, r, sub=3)
    bx, bz = L['bones']
    with s.at(bx - 1, 0, bz + .5, 1.3): beast_bones(s, .8)
    s.post(bx - 1, -1, bz + .5, 1.3, 3, 'stone', nocam=True)
    with s.at(-4, 0, 40.5): knight_debris(s, 1.2, 2)
    # inner wall of the crater either side of the ledge
    for a0, a1, nm in ((.08, .8, 'wall0'), (-.2, -.08, 'wall1'), (-.9, -.4, 'wall2')):
        pts = [(cx + math.sin(a) * (R0 - 8), L['LAVA'] - 4, cz + math.cos(a) * (R0 - 8)) for a in [lerp(a1, a0, i / 10) for i in range(11)]]
        with s.part(nm, noao=1):
            cliff(s, BAS2, pts, lambda u: 44 + 14 * math.sin(u * 5 + a0 * 9) ** 2, depth=6, nv=14, lod=3.5, lean=.12, sd=a0 * 20, back=20)


def far(s, G, L):
    cx, cz = L['C']; R0 = L['RIM']; lava = L['LAVA']
    with s.part('far', noao=1, noshadow=1):
        for i in range(34):
            a = lerp(.8, TAU - .8, i / 33) + jit(.06); d = R0 + rnd(-4, 10)
            x, z = cx + math.sin(a) * d, cz + math.cos(a) * d
            crags(s, BAS2, x, lava - 5, z, rnd(45, 70), n=4, lean=(-math.sin(a) * .12, -math.cos(a) * .12), lod=2 if i % 2 else 1, wide=1.4)
        # a few stacks standing in the lava
        for x, z, r, h in ((-44, -14, 7, 46), (52, -30, 8, 50), (-74, -70, 11, 60), (76, -90, 10, 56), (26, 4, 3.5, 26), (-24, -48, 4, 30), (-90, -140, 12, 62), (92, -150, 12, 60)):
            stack(s, BAS2, x, lava - 5, z, r, h, n=18, k=12, jag=.3, flute=.2, prof=lambda t: (1 - .7 * t ** 1.3) * (1 + .5 * (1 - t) ** 4))
            crags(s, BAS2, x + r * .6, lava - 5, z, h * .7, n=3, lean=(.2, .1), lod=1)


def vista(s, G, L):
    v = L['vista']; x, y, z = v['x'], v['y'], v['z']
    D = M('basalt', uv=.6, color=[1.1, 1.1, 1.2], facet=.5)
    with s.part('vista', noao=1, noshadow=1):
        # framing boulders: looking south, screen left is +X
        boulder(s, D, x + 6.2, y + 3.5, z + 1, 4.5, (.8, 1.7, 1), sub=3)
        boulder(s, D, x + 5.6, y + .8, z + 7, 2.6, (1, 1.2, 1), sub=3)
        boulder(s, D, x - 7, y + .5, z + 4, 3.2, (1, 1.5, 1), sub=3)
        boulder(s, D, x - 3.5, y - 1.6, z + 9, 2.5, (1.6, .6, 1), sub=3)
        boulder(s, D, x - 1.5, y - .5, z + 6.5, 1.2, (1.5, .6, 1), sub=2)
        for i in range(16): grass_tuft(s, x + rnd(2.5, 4.5), y, z + rnd(-1, 5), .6, 6, '#5a6a28')
        px, pz, py = x - 80, z + 620, y - 34
        def plain(u, w):
            X = x + (u - .5) * 2600; Z = z + 25 + w * 1400
            return (X, py + fbm(X / 120, Z / 120, 1, 1, 3) * 12 * ss(0, .2, w) + 14 * ss(.12, 0, w), Z)
        s.grid(M('path', None, uv=.1, color=[1.5, 1.4, 1.3]), plain, 48, 28, flip=True, cols=lambda u, w: .7 + .4 * nz(u * 12, w * 12))
        n, k = 110, 28; Gv, Cv = [], []
        for j in range(k + 1):
            t = j / k; row, cr = [], []
            for i in range(n):
                a = TAU * i / n; ca, sa = math.cos(a), math.sin(a)
                fl = ridge(ca * 4 + 5, t * 1.2, sa * 4, 1, 4)
                r = (40 + 330 * (1 - t) ** 2.2) * (.75 + .55 * fl) + 9 * nz(ca * 8, t * 10, sa * 8)
                yy = py - 10 + 230 * t + (18 * nz(ca * 3, 9, sa * 3) * ss(.7, 1, t))
                row.append((px + sa * r, yy, pz + ca * r)); cr.append(lerp(.9, .22, ss(.1, .55, t + (fl - .5) * .6)) * (.6 + .6 * fl))
            Gv.append(row); Cv.append(cr)
        skin(s, M('cliff', None, uv=.05, strata=1, strataScale=.12, color=[1.2, 1.2, 1.3], facet=.5), Gv, True, 40, Cv, cap=(px, py + 195, pz), out=lambda p: V((p.x - px, 0, p.z - pz)))
        for i in range(60):
            a = rnd(-1, 1); d = rnd(90, 600); X, Z = x + math.sin(a) * d, z + math.cos(a) * d
            if abs(a + .12) < .2 and d < 300: continue
            crags(s, BAS2, X, py - 4 + 14 * ss(190, 25, Z - z), Z, rnd(8, 30) * (1 + d / 400), n=4, lean=(.3, 0), lod=2)


def crater():
    G = Ground('wilds-crater', -200, -270, 200, 170, 2); L = G.L
    s = Scene('crater', reach=4, ground=None, ao=.8)
    rope_bridge(s, L['bridge'])
    gz = L['gate'][2]
    with s.part('causeway'): causeway(s, L['bridge']['z1'], gz)
    with s.part('gate'): gatehouse(s, gz)
    wx, wy, wz = L['window']
    def crook(p):
        # the whole pile leans and twists a little, except around Fiona's window
        k = ss(0, 120, p.y) * ss(6, 30, math.hypot(p.x - wx, p.z - wz))
        return V((p.x + (p.x - wx) * .12 * k + math.sin(p.z * .1) * 2 * k, p.y, p.z + math.cos(p.x * .13) * 2 * k))
    with s.part('castle'):
        with s.bend(crook): castle(s, gz, L['window'])
    with s.at(-2.6, 0, L['bridge']['z1'] - 5.5): knight_debris(s, .6, 2)
    gully(s, G, L); rim(s, G, L); far(s, G, L); vista(s, G, L)
    A = Path(L['path']); p = A.at(6, -2.8)
    with s.at(p.x, G(p.x, p.z), p.z, .9):
        signpost(s, 1.6, .9, 1.5); s.sign('TURN BACK\nDragon ahead', 0, 1.95, .07, 1.5, .8, style='wood')
    s.light(0, 6, gz + 10, '#ff8a50', 60, 30, flicker=.3, halo=0)
    def soot(p, n, mid):
        if mid in ('stone_castle', 'stone_block', 'roof_slate', 'flagstone'):
            return .62 + .38 * clamp(.5 + fbm(p.x * .08, p.y * .05, p.z * .08, 1, 3) * 1.6) * (.8 + .2 * ss(-10, 60, p.y))
        return 1.0
    s.shade = soot
    s.export('assets/wilds/crater.glb', rays=8)


if __name__ == '__main__':
    run({'crater': crater})
