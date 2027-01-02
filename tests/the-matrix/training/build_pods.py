"""The power plant. Neo's pod opens toward +Z. Its outline is mirrored in acts/training/womb.js."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dress import *
from mathutils import noise
from sculpt import Sculpt, fetus_shape

k = Kit('tr-pods', 8)
shell = T('shell')      # wet biomechanical frame
chit = T('hide')        # darker housing
hose = T('hose')        # corrugated hose; v runs along it in metres
chrome = T('iron')
botchrome = T('botiron')
botchit = T('botshell')
armour = T('armour')    # seamed plating on the machinery
botarmour = T('botarmour')
bothose = T('bothose')
gel = T('gel')
gel2 = E('gelband', '#c02838', 0.5)
lamp = E('ringlamp', '#e8f4ff', 3.2)
skin = T('sleeper')
k.wrap = {m.name for m in (shell, chit, hose, chrome, botchrome, botchit, bothose, gel, T('hull'), T('gelmid'), armour, botarmour)}
k.micro = 0.012; k.micro_min = 0.04; k.sharp = ('em_', 'rt_gel', 'rt_hull', 'lens')
R0, CZ = 16, -16   # tower radius and centre z
L_ = 3.0


def outline(t, s=1.0):
    """Half width and depth along the pod, t 0 (root) .. 1 (tip)."""
    w = 0.72 * math.sin(PI * min(1, 0.12 + t * 0.88)) ** 0.7 * (1 - 0.25 * t)
    return max(0.01, w * s)


def depth(t): return 0.55 * math.sin(PI * min(1, 0.2 + t * 0.8)) ** 0.6 + 0.02
def rimy(t): return 0.62 + t * t * 0.15
def zat(t): return -1.4 + t * L_


def sweep(mat, pts, r, n=8, seg=4, ribs=0, ribf=0, flat=1.0, lump=0.0, cap=False, up=None, uv=None):
    """Limb along a spline. r may be r(u); `flat` squashes the section across `up`.
    UVs run around and along the limb in metres."""
    P = catmull(pts, seg) if seg else [V(p) for p in pts]
    uv = True if uv is None else uv
    circ = TAU * (r(0.5) if callable(r) else r)
    t0 = (P[1] - P[0]).normalized()
    upv = V(up) if up else (V(0, 1, 0) if abs(t0.y) < 0.9 else V(1, 0, 0))
    N = t0.cross(upv).normalized()
    cols = n + 1 if uv else n
    vs, F, U, acc = [], [], [], 0.0
    for i, p in enumerate(P):
        if i: acc += (p - P[i - 1]).length
        t = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized()
        N = N - t * N.dot(t)
        if N.length < 1e-5: N = t.orthogonal()
        N.normalize(); B = t.cross(N)
        u = i / (len(P) - 1)
        rr = r(u) if callable(r) else r
        if ribs: rr *= 1 + ribs * (abs(math.sin(u * ribf * PI)) ** 0.7 - 0.5) * 2
        for j in range(cols):
            a = TAU * j / n
            d = N * math.cos(a) + B * math.sin(a) * flat
            q = rr * (1 + lump * noise.noise(p * 3.1 + d * 1.3)) if lump else rr
            vs.append(p + d * q); U.append((j / n * circ, acc))
    for i in range(len(P) - 1):
        for j in range(n):
            j2 = (j + 1) % cols
            F.append((i * cols + j, i * cols + j2, (i + 1) * cols + j2, (i + 1) * cols + j))
    k.add(mat, vs, F, True, U if uv else None)
    if cap:
        k.add(mat, vs[:n], [list(range(n))[::-1]]); k.add(mat, vs[-cols:][:n], [list(range(n))])
    return P


def bulb(mat, x, y, z, r, s=(1, 1, 1), n=10, m=6, lump=0.12):
    vs, F = [], []
    for j in range(m + 1):
        e = -PI / 2 + PI * j / m
        for i in range(n):
            a = TAU * i / n
            d = V(math.sin(a) * math.cos(e), math.sin(e), math.cos(a) * math.cos(e))
            q = r * (1 + lump * noise.noise(d * 1.8 + V(x, y, z)))
            vs.append((x + d.x * q * s[0], y + d.y * q * s[1], z + d.z * q * s[2]))
    for j in range(m):
        for i in range(n):
            i2 = (i + 1) % n
            F.append((j * n + i, j * n + i2, (j + 1) * n + i2, (j + 1) * n + i))
    k.add(mat, vs, F, True)


def sec(t, m, sc=1, yo=0):
    w = outline(t); d = depth(t)
    return [(math.cos(PI + PI * i / m) * w * sc, rimy(t) + math.sin(PI + PI * i / m) * d * sc + yo, zat(t)) for i in range(m + 1)]


def rim(s, t, o=0.0, yo=0.0):
    return (s * (outline(t) + o * (1 - t * t)), rimy(t) + yo, zat(t))


def pod(lv):
    """lv 0 far .. 3 hero."""
    q = lambda *v: v[lv]
    n, m = q(5, 9, 14, 32), q(4, 6, 10, 20)
    k.loft(T('hull') if lv == 3 else gel, [sec(i / n, m) for i in range(n + 1)], closed=False)
    # main rim rail, sweeping up into the socket at the root
    for s in (-1, 1):
        ts = [i / q(5, 8, 12, 24) for i in range(q(5, 8, 12, 24) + 1)]
        pts = [(s * 0.55, 1.25, -1.75), (s * 0.5, 0.85, -1.55)] + [rim(s, t, 0.01, 0.01) for t in ts[1:]]
        sweep(shell, pts, lambda u: 0.075 * (1 - u * 0.65) + 0.03 * max(0, 0.2 - u) * 5, q(4, 5, 7, 12), q(1, 1, 1, 2), flat=0.8, lump=q(0, 0, 0, 0.08))
        if lv >= 1:
            # a second rail below, and a brace that leaves the rim for the arch
            sweep(shell, [(s * 0.7, 0.2, -1.7)] + [rim(s, t, 0.04, -0.1 - 0.05 * math.sin(t * PI)) for t in ts[1:-1]] + [rim(s, 0.97)], lambda u: 0.035 * (1 - u * 0.6), q(3, 4, 5, 8), q(1, 1, 1, 2))
        if lv >= 2:
            sweep(shell, [rim(s, 0.42, 0.03), (s * 0.95, 0.75, -0.6), (s * 1.15, 1.05, -1.1), (s * 1.25, 1.5, -1.45)], lambda u: 0.04 + 0.03 * u, q(3, 4, 5, 8), q(1, 1, 3, 6))
            sweep(hose, [rim(s, 0.6, 0.05, -0.06), (s * 0.82, 0.45, -0.4), (s * 0.8, 0.5, -1.1), (s * 0.9, 0.9, -1.6)], 0.025, q(3, 3, 4, 8), q(1, 1, 3, 8))
        if lv == 3:
            sweep(hose, [rim(s, 0.85, 0.02, -0.04)] + [rim(s, t, 0.075, -0.05 + 0.02 * math.sin(t * 20)) for t in (0.7, 0.55, 0.4, 0.25, 0.1)] + [(s * 0.6, 0.75, -1.7)], 0.018, 6, 6)
            for i in range(7):
                t = 0.12 + i * 0.11; p = V(rim(s, t, 0.01, 0.01)); a = V(rim(s, t + 0.012, 0.01, 0.01))
                r = 0.075 * (1 - t * 0.6) + 0.012
                # a collar with chamfered lips
                d = (a - p).normalized(); mt = chrome if i % 3 == 1 else shell
                sweep(mt, [p - d * .012, p, a, a + d * .012], lambda u, r=r: r * (0.86 if u in (0, 1) else 1), 12, 0, flat=0.85)
                if i % 2 == 0:
                    # barbs under the rail
                    q0 = V(rim(s, t, 0.05, -0.12))
                    sweep(shell, [q0, q0 + V(s * .08, -.08, -.04), q0 + V(s * .1, -.2, -.12)], lambda u: 0.022 * (1 - u) + 0.003, 5, 3)
    k.tube(shell, [(0, rimy(i / n) - depth(i / n) - 0.01, zat(i / n)) for i in range(n + 1)], lambda u: 0.06 * (1 - u * .8), q(3, 3, 4, 8))
    ribs = q(0, 3, 6, 11)
    for i in range(ribs):
        t = 0.08 + i * 0.8 / max(1, ribs - 1)
        # ribs rake back toward the keel
        pts = []
        for j in range(m + 1):
            a = PI + PI * j / m; tt = max(0.0, t - 0.06 * -math.sin(a))
            pts.append((math.cos(a) * outline(tt) * 1.03, rimy(tt) + math.sin(a) * depth(tt) * 1.03, zat(tt)))
        k.tube(shell, pts, (lambda u: 0.012 + 0.016 * abs(u - 0.5) * 2) if lv == 3 else 0.025, q(3, 3, 4, 6))
    if lv == 3:
        for j in (5, 15):
            k.tube(shell, [sec(i / n, m, 1.035)[j] for i in range(n)], 0.016, 6)
        # scutes overlapping down the keel
        for i in range(9):
            t = 0.15 + i * 0.08; y = rimy(t) - depth(t) - 0.03
            sweep(shell, [(0, y + 0.01, zat(t) - 0.14), (0, y - 0.03, zat(t)), (0, y - 0.07, zat(t) + 0.12)], lambda u: (0.07 - 0.04 * t) * (0.6 + 0.5 * math.sin(u * 2.6)), 8, 2, flat=0.4)
        # prow
        sweep(shell, [(0, rimy(0.9) - 0.2, zat(0.9)), (0, rimy(1) - 0.03, zat(1)), (0, rimy(1) + 0.02, zat(1) + 0.12)], lambda u: 0.06 * (1 - u) + 0.005, 8, 4)


def dome(mat, n, m, h=0.3):
    """Membrane stretched over the pod's opening, following its outline."""
    rings = []
    for i in range(n + 1):
        t = 0.02 + 0.97 * i / n; w = outline(t) * 0.98; hh = h * math.sin(PI * min(1, 0.15 + t * 0.85)) ** 0.7
        rings.append([(math.cos(PI * j / m) * w, rimy(t) - 0.02 + math.sin(PI * j / m) * hh, zat(t)) for j in range(m + 1)])
    k.loft(mat, rings, closed=False)


def ringlamp(lv):
    """Six curved petals of light around a hub, between two pods."""
    q = lambda *v: v[lv]
    with k.at(1.75, 1.7, -1.5, pitch=PI / 2):
        k.cyl(chit, 0, -0.6, 0, 0.56, 0.58, q(8, 12, 18, 32))
        if lv == 0:
            k.lathe(lamp, [(0.46, 0.0), (0.24, 0.0)], n=8); return
        seg = q(1, 3, 5, 10)
        for i in range(6):
            a0 = i * TAU / 6
            def petal(u, v, a0=a0):
                # a lens-shaped window, swept round like an iris
                w = math.sin(PI * u) ** 0.6
                a = a0 + 0.1 + u * (TAU / 6 - 0.2) + v * 0.35
                r = 0.36 + (v - 0.5) * 0.24 * (0.25 + 0.75 * w)
                return (math.sin(a) * r, 0.0 + 0.03 * w * math.sin(PI * v), math.cos(a) * r)
            k.grid(lamp, petal, seg, q(1, 1, 2, 4), flip=True)
            if lv >= 2:
                sweep(shell, [(math.sin(a0 + v * 0.35) * r, 0.03, math.cos(a0 + v * 0.35) * r) for v, r in ((-0.2, 0.18), (0.5, 0.36), (1.2, 0.54))], 0.025, q(3, 3, 4, 6), q(1, 1, 2, 4))
        if lv >= 2: k.sphere(lamp, 0, -0.02, 0, 0.12, q(6, 8, 10, 16), q(2, 2, 3, 5), (1, 0.6, 1), 0, PI / 2)
        k.torus(shell, 0, 0.02, 0, 0.2, 0.035, q(8, 10, 14, 24), q(3, 3, 4, 6))
        k.torus(shell, 0, 0.02, 0, 0.54, 0.06, q(8, 12, 18, 36), q(3, 3, 4, 8))
        if lv >= 2: k.torus(chit, 0, -0.05, 0, 0.66, 0.09, q(8, 12, 16, 32), q(3, 3, 4, 8))
        if lv == 3:
            for i in range(12):
                a = i * TAU / 12
                sweep(shell, [(math.sin(a) * 0.56, 0.0, math.cos(a) * 0.56), (math.sin(a + .1) * 0.68, 0.06, math.cos(a + .1) * 0.68), (math.sin(a + .25) * 0.8, -0.2, math.cos(a + .25) * 0.8)], lambda u: 0.03 - 0.015 * u, 5, 3)


def mount(lv=3):
    """Machinery behind a pod: socket, spine, arches, lamp. lv 0 (far) .. 3 (hero)."""
    q = lambda *v: v[lv]
    R = random.Random(5); rnd = R.uniform
    sg = q(1, 2, 4, 8); n = q(4, 5, 6, 10)
    # housing under and behind the root
    bulb(chit, 0, 0.25, -1.85, 0.75, (1.05, 0.8, 0.75), q(6, 8, 12, 20), q(4, 5, 8, 14))
    # back wall of the alcove
    if lv >= 1:
        def wall(u, v):
            a = (u - 0.5) * 2.6; y = 0.3 + v * 2.9
            r = 1.15 - 0.5 * max(0, v - 0.6) ** 1.5 * 2.5
            return (math.sin(a) * r, y, -0.75 - math.cos(a) * r - 0.15)
        k.grid(chit, wall, q(4, 6, 10, 20), q(2, 3, 5, 12))
    else:
        k.sphere(chit, 0, 1.6, -2.1, 1.1, 6, 4, (1, 1.3, 0.5))
    # vertebral column rising behind the head and curling over
    col = [(0, 0.5, -1.62), (0, 1.2, -1.78), (0, 2.0, -1.75), (0, 2.6, -1.5), (0, 3.05, -1.6), (0, 3.4, -2.3)]
    if lv == 0: sweep(shell, col, 0.22, 4, 1)
    else:
        sweep(shell, col, lambda u: 0.2 - 0.06 * u, q(4, 6, 8, 16), q(1, 6, 10, 16), ribs=0.16, ribf=q(4, 12, 20, 32), flat=0.8, up=(0, 0, 1))
    # socket the skull cable leaves from
    if lv >= 2:
        with k.at(0, 1.1, -1.55, pitch=PI / 2 - 0.2):
            k.lathe(chrome, [(0.2, -0.2), (0.2, 0), (0.16, 0.03), (0.16, 0.08), (0.11, 0.1), (0.11, 0.15), (0.06, 0.17), (0.05, 0.1)], n=q(6, 6, 10, 20))
            if lv == 3:
                for i, x, z, a in k.ring_of(10, 0.18): k.cyl(chrome, x, 0.0, z, 0.012, 0.03, 6)
                k.lathe(armour, [(0.3, -0.25), (0.3, -0.12), (0.27, -0.08), (0.2, -0.06)], n=20)
    for s in (-1, 1):
        # main arch
        pts = [(s * 1.25, -1.2, -2.0), (s * 1.38, 0.8, -1.6), (s * 1.15, 2.2, -1.25), (s * 0.55, 2.95, -1.5), (0, 3.2, -2.2)]
        sweep(shell, pts, lambda u: 0.15 - 0.05 * u, n, sg, ribs=q(0, 0, 0.08, 0.1), ribf=q(0, 0, 8, 16), lump=q(0, 0, 0, 0.1))
        # concentric inner arches
        for j in range(q(0, 1, 2, 4)):
            o = 0.16 + j * 0.13; zz = -0.08 * j
            sweep(hose if j % 2 == 0 else shell, [(s * (1.2 - o), -0.6, -1.9), (s * (1.3 - o), 0.8, -1.62 + zz), (s * (1.08 - o), 2.1 - o * .5, -1.35 + zz), (s * 0.5, 2.8 - o, -1.55 + zz), (0, 3.0 - o, -2.2)], 0.055 if j % 2 == 0 else 0.045, q(3, 4, 5, 8), q(1, 2, 3, 8))
        # ribs fanning from the column out to the arch
        nr = q(0, 2, 4, 7)
        for j in range(nr):
            y = 0.95 + j * (1.7 / nr); lift = 0.25 - j * 0.04
            sweep(hose if j % 3 == 1 else shell, [(s * 0.1, y + 0.25, -1.72), (s * 0.45, y + lift, -1.72), (s * 0.85, y + 0.05, -1.6), (s * 1.15, y - 0.25, -1.5), (s * 1.35, y - 0.7, -1.7)], (0.04 if j % 3 == 1 else 0.03) if lv == 3 else 0.05, q(3, 3, 4, 7), q(1, 2, 3, 6))
        if lv >= 2:
            # feed lines dropping from above into the root of the pod
            for j in range(q(0, 0, 2, 5)):
                x = 0.25 + j * 0.12 + rnd(0, .05)
                sweep(hose, [(s * x, 0.55, -1.45), (s * (x + 0.1), 1.0 + rnd(0, .2), -1.42 - rnd(0, .1)), (s * (x + 0.35), 1.5 + j * .15, -1.4), (s * (x + 0.3), 2.3, -1.3 - j * .05), (s * (x * 0.6), 3.3, -2.0)], 0.022 + 0.012 * (j % 2), q(3, 3, 4, 6), q(1, 1, 3, 7))
            # loose loops hanging across the alcove
            for j in range(q(0, 0, 1, 4)):
                y = 1.5 + j * 0.35 + rnd(0, .15)
                sweep(hose, [(s * 0.15, y + 0.3, -1.65), (s * 0.5, y - 0.2 - rnd(0, .2), -1.45), (s * 0.9, y - 0.1, -1.3), (s * 1.2, y + 0.4, -1.35)], 0.016, q(3, 3, 3, 5), q(1, 1, 3, 7))
            bulb(shell, s * 1.33, 0.9, -1.6, 0.2, (1, 1.4, 1), q(4, 4, 6, 12), q(3, 3, 4, 8), 0.2)
            bulb(shell, s * 1.12, 2.25, -1.3, 0.16, (1, 1.3, 1), q(4, 4, 6, 10), q(3, 3, 4, 7), 0.2)
        if lv == 3:
            for j in range(6):
                y = 1.0 + j * 0.28
                sweep(shell, [(s * 0.12, y, -1.72), (s * 0.3, y + 0.08, -1.62), (s * 0.42, y + 0.02, -1.55)], lambda u: 0.04 * (1 - u) + 0.005, 5, 3)
            for j in range(3):
                sweep(hose, [(s * 1.3, 1.2 + j * .4, -1.5), (s * 1.5, 0.9 + j * .4, -1.25), (s * 1.45, 1.3 + j * .3, -1.45)], 0.03, 6, 6)
            # armoured cuffs on the main arch, each with a piston beside it
            P = catmull(pts, 8)
            for j in (6, 13, 20, 26):
                c, d = P[j], (P[j + 1] - P[j - 1]).normalized(); r = 0.15 - 0.05 * j / 32 + 0.03
                with k.along(c - d * .12, c + d * .12):
                    k.lathe(armour, [(r - .04, 0), (r, .03), (r, .1), (r - .015, .12), (r, .14), (r, .21), (r - .04, .24)], n=14, smooth=False)
                    for i, x, z, a in k.ring_of(6, r): k.box(chrome, x, 0.12, z, 0.03, 0.05, 0.03, yaw=a)
            A_, B_ = V(s * 1.2, 0.2, -1.45), V(s * 1.08, 1.7, -1.2)
            k.rod(armour, A_, A_.lerp(B_, .55), 0.05, 10); k.rod(chrome, A_.lerp(B_, .5), B_, 0.025, 8)
            for e in (A_, B_): k.sphere(chrome, *e, 0.06, 8, 6)
            # junction housings low on either side of the root
            with k.at(s * 0.85, 0.15, -1.5, s * 0.5):
                k.box(armour, 0, 0, 0, 0.4, 0.5, 0.3, 0.03)
                louvre(k, chrome, chit, 0, 0.05, 0.15, 0.26, 0.24, 5)
                bolts(k, chrome, 0, 0, 0.15, 0.34, 0.44, 0.012)
                decal(k, 'slime', 0, -0.05, 0.15, 0.36, 0.4, lift=0.004)
                for j in range(3): k.cyl(chrome, -0.12 + j * 0.12, 0.25, 0, 0.035, 0.06, 8)
    sweep(chit, [(0, 0.0, -1.6), (0, -0.6, -1.0), (0, -1.8, -1.8), (0, -2.5, -2.6)], lambda u: 0.3 - u * 0.15, q(4, 5, 6, 10), q(1, 2, 3, 6))
    if lv == 3:
        # spines along the crest of the column
        C = catmull(col, 4)
        for j in range(11, 18, 2):
            c = C[j]; sweep(shell, [c, c + V(0, .12, .22), c + V(0, .1, .36)], lambda u: 0.05 * (1 - u) + 0.006, 6, 3, flat=0.6)
        # growths and runs on the back of the alcove
        for i in range(6):
            u0, v0 = k.rnd(.08, .8), k.rnd(.1, .5)
            def on(u, v):
                x, y, z = wall(u0 + u * .14, v0 + v * .3); return (x * .985, y, -0.9 + (z + 0.9) * .985)
            decal_on(k, k.any(['slime', 'damp']), on, 4, 4)
    ringlamp(lv)


def sleeper_shape():
    S = Sculpt((-0.45, 0.3, -1.0), (0.45, 0.8, 1.1), 0.016)
    y = 0.52
    S.ball((0, y + 0.05, -0.78), (0.085, 0.1, 0.11))
    S.ball((0, y + 0.07, -0.7), (0.065, 0.07, 0.07), 0.03)
    S.ball((0, y + 0.14, -0.74), (0.015, 0.02, 0.025), 0.015)
    S.limb([(0, y + 0.02, -0.7), (0, y, -0.58)], [0.05, 0.06], 0.03)
    S.ball((0, y, -0.4), (0.17, 0.11, 0.2), 0.05)
    S.ball((0, y - 0.01, -0.15), (0.14, 0.1, 0.18), 0.06)
    S.ball((0, y - 0.01, 0.05), (0.16, 0.1, 0.13), 0.05)
    for s in (-1, 1):
        S.ball((s * 0.19, y, -0.52), (0.07, 0.07, 0.08), 0.04)
        S.limb([(s * 0.21, y, -0.5), (s * 0.27, y - 0.03, -0.22), (s * 0.24, y + 0.02, 0.05), (s * 0.22, y + 0.03, 0.15)], [0.05, 0.04, 0.03, 0.03], 0.02)
        S.limb([(s * 0.09, y - 0.01, 0.08), (s * 0.11, y + 0.02, 0.5), (s * 0.1, y - 0.02, 0.92), (s * 0.11, y + 0.1, 1.0)], [0.085, 0.055, 0.035, 0.03], 0.03)
    return S


def sleeper(mesh, lv):
    k.add(skin, *mesh, True)
    if lv >= 2:
        sweep(hose, [(0, 0.55, -0.88), (0, 0.7, -1.2), (0, 1.05, -1.5)], 0.035, 5, 3)
        for s in (-1, 1):
            sweep(hose, [(s * 0.3, 0.8, -1.45), (s * 0.42, 0.7, -0.8), (s * 0.26, 0.56, -0.35)], 0.018, 4, 3)
            sweep(hose, [(s * 0.4, 0.7, -1.45), (s * 0.5, 0.6, -0.5), (s * 0.28, 0.55, -0.1)], 0.015, 4, 3)


with k.group('hero'): pod(3)
with k.group('mount'): mount(3)
shape = sleeper_shape()
with k.group('podlo', noshadow=1):
    pod(0); mount(0); dome(gel, 5, 4)
with k.group('podmid', noshadow=1):
    pod(1); mount(1); sleeper(shape.mesh(300), 1); dome(T('gelmid'), 9, 6)
with k.group('podhi'):
    pod(2); mount(2); sleeper(shape.mesh(1400), 2); dome(T('gelmid'), 14, 10)

# The infant in its cradle of cables, seen at the end of the flight over the fields.
with k.group('infant', noshadow=1):
    vs, fs = fetus_shape(0.008).mesh(3000)
    # lie it on its back, head toward the root
    k.add(T('infant'), [(-z * 1.3, 0.52 + x * 1.3, -0.2 - (y + 0.6) * 1.3) for x, y, z in vs], fs, True)
    R = random.Random(3)
    for i in range(12):
        a = i / 12 * TAU; c, d = math.cos(a), math.sin(a)
        sweep(hose, [(c * 0.12, 0.5, -0.2 + d * 0.25), (c * 0.35, 0.45 + R.uniform(0, .15), -0.3 + d * 0.5), (c * 0.5, 0.5 + R.uniform(0, .2), -0.8 + d * 0.3), (c * 0.3, 0.8, -1.5)], 0.014 + R.uniform(0, .012), 5, 5)

# tower core behind the hero pod
prof = []
for i in range(-8, 9):
    y = i * 6.0
    prof += [(R0 - 2.6, y - 3), (R0 - 2.2, y - 1.5), (R0 - 2.2, y + 1.5), (R0 - 2.6, y + 3)]
k.lathe(chit, prof, 0, 0, CZ, 32)
for i in range(64):
    a = i * TAU / 64
    if abs(math.remainder(a, TAU)) > 2.2: continue
    x, z = math.sin(a) * (R0 - 2.1), CZ + math.cos(a) * (R0 - 2.1)
    k.rod(shell, (x, -40, z), (x, 40, z), 0.22 if i % 2 else 0.12, 5, cap=False)
for row in range(-6, 7):
    k.lathe(shell, [(R0 - 2.7, row * 6 - 3.4), (R0 - 1.9, row * 6 - 3.1), (R0 - 1.9, row * 6 - 2.9), (R0 - 2.7, row * 6 - 2.6)], 0, 0, CZ, 24, -2.3, 2.3)

# Growths, nodules and dangling lines in the gaps between the rows near Neo's pod.
def gap():
    row = k.q.randint(-1, 2); a = k.rnd(-0.7, 0.7)
    return a, row * 6 + k.rnd(3.3, 4.6)
with k.detail(2, name='clutter'):
    for i in range(46):
        a, y = gap(); r = R0 - 2.1; x, z = math.sin(a) * r, CZ + math.cos(a) * r
        t = k.q.random()
        if t < .45: bulb(chit if i % 2 else shell, x, y, z, k.rnd(.2, .5), (1, k.rnd(.7, 1.5), 1), 8, 6, 0.25)
        elif t < .8:
            b = a + k.rnd(.05, .15); x2, z2 = math.sin(b) * r, CZ + math.cos(b) * r
            sweep(hose, [(x, y, z), ((x + x2) / 2 * 1.04, y - k.rnd(.5, 1.2), CZ + ((z + z2) / 2 - CZ) * 1.04), (x2, y + k.rnd(-.3, .3), z2)], k.rnd(.03, .07), 5, 5)
        else:
            with k.at(x, y, z, a): k.box(armour, 0, 0, 0.1, k.rnd(.5, 1.0), k.rnd(.4, .8), 0.4, 0.04)


# far tower prototype: instanced, banded with glowing pods
def tower(n, bands, ribs):
    H = 400
    k.lathe(T('tower'), [(20, -H / 2), (20, H / 2)], n=n, uv=True)
    for y in bands:
        k.lathe(chit, [(20, y - 4), (24, y - 1.5), (24, y + 1.5), (20, y + 4)], n=n)
        k.cyl(gel2, 0, y - 0.3, 0, 24.1, 0.6, n, cap=False)
    for i in range(ribs):
        a = i * TAU / ribs
        k.rod(chit, (math.sin(a) * 20.5, -H / 2, math.cos(a) * 20.5), (math.sin(a) * 20.5, H / 2, math.cos(a) * 20.5), 0.9, 4, cap=False)


with k.group('tower', noshadow=1): tower(32, range(-180, 181, 60), 12)
with k.group('towerlo', noshadow=1): tower(18, (-120, 0, 120), 6)
with k.group('spire', noshadow=1):
    k.lathe(chit, [(5, -200), (6, -50), (4, 0), (7, 40), (4, 200)], n=8)
    for y in range(-150, 151, 25):
        r = 6.2 if y in (25, 50) else 5.2
        k.lathe(shell, [(3, y - 2), (r + 1.5, y - 0.5), (r + 1.5, y + 0.5), (3, y + 2)], n=8)
        k.cyl(E('spirelamp', '#60e0ff', 2), 0, y - 0.3, 0, r + 1.6, 0.6, 8, cap=False)
    for i in range(4):
        a = i * TAU / 4
        k.tube(shell, [(math.sin(a + y * 0.02) * 9, y, math.cos(a + y * 0.02) * 9) for y in range(-200, 201, 25)], 0.8, 3)

# docbot: faces +Z, origin at body centre
with k.group('docbot'):
    k.sphere(botchrome, 0, 0.2, -0.5, 0.75, 20, 12, (1, 0.8, 1.4))
    for i in range(6):
        z = -1.3 + i * 0.3; r = 0.78 * math.sqrt(max(0.05, 1 - ((z + 0.5) / 1.05) ** 2))
        k.tube(botchit, [(math.cos(a) * r, 0.2 + math.sin(a) * r * 0.8, z) for a in [PI * j / 10 for j in range(11)]], 0.05, 6)
    k.sphere(botchit, 0, -0.3, -0.6, 0.6, 14, 8, (0.9, 0.6, 1.4))
    # face
    with k.at(0, 0.1, 0.45, pitch=PI / 2):
        k.lathe(botchrome, [(0.5, -0.2), (0.52, 0.05), (0.45, 0.15), (0.38, 0.12)], n=24, sz=0.7)
        k.lathe(M('lens', '#0a1418', 0.05, 0.0), [(0.38, 0.12), (0.25, 0.18), (0.001, 0.2)], n=24, sz=0.7)
        k.torus(E('boteye', '#70d8ff', 3), 0, 0.17, 0, 0.16, 0.02, 20, 4)
    for s in (-1, 1):
        k.sphere(botchrome, s * 0.6, 0.1, 0.1, 0.25, 12, 8)
        k.sphere(E('boteye', '#70d8ff', 3), s * 0.62, 0.15, 0.33, 0.06, 8, 4)
        for i in range(3):
            k.spline(bothose, [(s * 0.5, -0.2 + i * .2, 0.2), (s * 0.95, -0.1 + i * .25, -0.4), (s * 0.6, i * .2, -1.3), (s * 0.3, 0.3, -2.2 - i * .3)], 0.05, 6, 6, ribs=0.2)
        # legs
        for i in range(3):
            z = -0.1 - i * 0.5
            k.tube(botchit, [(s * 0.5, -0.4, z), (s * 1.1, -0.5, z + 0.1), (s * 1.2, -1.3, z + 0.3), (s * 0.9, -1.7, z + 0.5)], lambda u: 0.07 * (1 - u * 0.85), 6)
    k.spline(botchit, [(0, 0.3, -1.4), (0, 0.6, -2.4), (0, 1.5, -3.2), (0, 3, -3.4)], lambda u: 0.25 - u * 0.12, 8, 8, ribs=0.15)
    # carapace plates and sensor cluster
    for i in range(5):
        z = -1.2 + i * 0.35; r = 0.82 * math.sqrt(max(0.1, 1 - ((z + 0.5) / 1.1) ** 2))
        with k.at(0, 0.2, z, pitch=PI / 2): k.lathe(botarmour if i % 2 else botchit, [(r * .9, -0.2), (r * 1.06, 0.05), (r, 0.2)], n=16, a0=PI - 1.7, a1=PI + 1.7, sz=0.8)
    for i in range(6):
        a = i * 2.4; r = 0.22 + (i % 2) * 0.1
        k.sphere(E('boteye2', '#ff5040', 2.5) if i % 3 == 0 else E('boteye', '#70d8ff', 3), math.cos(a) * r * 1.2, 0.1 + math.sin(a) * r * 0.8, 0.63, 0.025, 6, 4)
    for i in range(6):
        z = -1.2 + i * 0.28; y = 0.2 + 0.66 * math.sqrt(max(0.1, 1 - ((z + 0.5) / 1.1) ** 2))
        sweep(botchit, [(0, y - 0.05, z), (0, y + 0.12, z - 0.08), (0, y + 0.2, z - 0.25)], lambda u: 0.05 * (1 - u) + 0.005, 5, 2)
    for s in (-1, 1):
        for i in range(3):
            z = -0.1 - i * 0.5
            k.sphere(botchrome, s * 1.1, -0.5, z + 0.1, 0.08, 8, 5); k.sphere(botchrome, s * 1.2, -1.3, z + 0.3, 0.05, 6, 4)
        k.box(botarmour, s * 0.55, -0.25, -0.7, 0.2, 0.3, 0.6, 0.03)
    for i in range(5):
        a = (i - 2) * 0.25
        k.rod(botchrome, (a, -0.2, 0.5), (a * 1.3, -0.6 - abs(a) * 0.3, 0.8), 0.03, 5, 0.005)
with k.group('botarm'):
    # one grasping arm reaching along +Z for 1.6 m
    k.sphere(botchit, 0, 0, 0, 0.14, 10, 6)
    k.rod(botchrome, (0, 0, 0), (0.25, 0.25, 0.8), 0.07, 8, 0.05)
    k.sphere(botchit, 0.25, 0.25, 0.8, 0.1, 8, 6)
    k.rod(botchrome, (0.25, 0.25, 0.8), (0, 0, 1.6), 0.05, 8, 0.04)
    k.spline(bothose, [(0, -0.05, 0), (0.2, 0.05, 0.8), (0, -0.05, 1.5)], 0.025, 6, 5)
    for i in range(3):
        a = i * TAU / 3
        k.tube(botchit, [(0, 0, 1.6), (math.cos(a) * 0.15, math.sin(a) * 0.15, 1.75), (math.cos(a) * 0.08, math.sin(a) * 0.08, 1.95)], lambda u: 0.03 * (1 - u * .8), 5)
k.export()
