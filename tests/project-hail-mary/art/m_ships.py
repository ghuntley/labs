"""Eridians, spacecraft and vehicles. Forward is +z, up is +y."""
from common import *

P = 'ships'

# ------------------------------------------------------------------ Eridians
ROCK = Mat('#6f5d4e', 0.88, 0.05, d='rock', var=0.3)
ROCK2 = Mat('#54463c', 0.85, 0.1, d='rock', var=0.25)
ROCK3 = Mat('#857262', 0.8, 0.1, d='rock', var=0.25)
VEIN = Mat('#4f8a78', 0.4, 0.5, d='stone', var=0.3)
SHIRT = Mat("#6e6650", 0.95, d="cloth", var=0.22)
SHIRT2 = Mat('#544c36', 0.95, d='cloth', var=0.25)
VENT = Mat('#1a1210', 0.7)
HOT = Mat('#ff7a30', 0.5, emit=1.2)


def penta(n, r, y, k=0.12, a0=90):
    """A ring that is part circle, part pentagon."""
    a = np.radians(a0) + np.linspace(0, 2 * math.pi, n, endpoint=False)
    rr = r * (1 + k * np.cos(5 * (a - math.radians(a0))))
    return np.column_stack([rr * np.cos(a), np.full(n, y), rr * np.sin(a)])


def carapace(m, shirt=SHIRT, shirt2=SHIRT2, rock=ROCK, lo=False):
    n = 15 if lo else 40
    prof = [(0.02, -0.13), (0.12, -0.125), (0.2, -0.09), (0.245, -0.03), (0.25, 0.03), (0.225, 0.09), (0.17, 0.135), (0.1, 0.16), (0.02, 0.165)]
    if not lo:
        fine = []
        for (r0, y0), (r1, y1) in zip(prof, prof[1:]):
            for t in (0, 0.5): fine.append((r0 + (r1 - r0) * t, y0 + (y1 - y0) * t))
        prof = fine + [prof[-1]]
    body = m.loft([penta(n, r, y) for r, y in prof], rock, smooth=50)
    if not lo:
        crag(body, 0.012, 22, 3, (0, 0, 0))
        # mineral crust on the crown
        rng = np.random.default_rng(5)
        for i in range(16):
            a = rng.uniform(0, 6.28); r = rng.uniform(0.09, 0.15)
            m.blob((r * math.cos(a), 0.165 - (r - 0.08) * 0.35, r * math.sin(a)), rng.uniform(0.012, 0.026), VEIN if i % 4 == 0 else ROCK3, sc=(1, 0.6, 1), amp=0.3, seed=i, seg=7, rings=4)
    # five radiator slits
    for i in range(5):
        with at(m, ry=-90 - 36 - i * 72):
            with at(m, (0.075, 0.158, 0), rz=-12):
                m.box((0, 0.004, 0), (0.085, 0.012, 0.022), VENT, bev=0.004)
                m.box((0, 0.009, 0), (0.06, 0.006, 0.008), HOT, bev=0)
                if not lo:
                    for s in (-1, 1): m.box((0, 0.006, s * 0.016), (0.09, 0.014, 0.01), ROCK2, bev=0.004)
    if shirt is None: return
    # the shirt: a thick wrap with an opening on top
    sp = [(0.13, -0.135), (0.18, -0.122), (0.218, -0.1), (0.248, -0.07), (0.264, -0.035), (0.27, 0.0), (0.268, 0.03), (0.258, 0.065), (0.242, 0.098), (0.218, 0.124), (0.19, 0.142), (0.165, 0.15), (0.16, 0.135)]
    if lo: sp = sp[::2]
    R = [penta(n, r, y, 0.1) for r, y in sp]
    if not lo:
        for i, q in enumerate(R):  # folds gathered between the arms
            a = np.arctan2(q[:, 2], q[:, 0]); f = 1 + 0.025 * np.sin(a * 15 + i * 0.5) * math.sin(i / len(R) * math.pi)
            q[:, 0] *= f; q[:, 2] *= f
    sh = m.loft(R, shirt, cap0=False, cap1=False, smooth=70)
    if not lo:
        crag(sh, 0.008, 30, 8, (0, 0, 0))
        m.loft([penta(n, r, y, 0.1) for r, y in [(0.2, 0.136), (0.185, 0.152), (0.165, 0.158), (0.155, 0.145)]], shirt2, cap0=False, cap1=False, smooth=70)
        m.loft([penta(n, r, y, 0.1) for r, y in [(0.262, -0.05), (0.274, -0.04), (0.276, -0.015), (0.266, -0.008)]], shirt2, cap0=False, cap1=False, smooth=70)
        # tool loops and pouches between the arms
        for i in range(5):
            with at(m, ry=-(90 + 36 + i * 72)):
                rbox(m, (0.245, -0.03, 0), (0.04, 0.07, 0.08), shirt2, 0.3, 10)
                if i % 2 == 0: m.cyl((0.262, -0.06, 0.02), (0.262, 0.05, 0.02), 0.008, XENO3, seg=6)
                else: m.box((0.268, -0.02, 0), (0.01, 0.02, 0.03), XENO3, bev=0.003)


@model(P, ao=0.12, ground=None)
def rocky_body(m): carapace(m)


def limb(m, L, r0, r1, seed, mat=ROCK, bulge=0.2):
    """A craggy limb segment running along +y from the origin; +z is its outer side."""
    n, k = 16, 16
    rng = np.random.default_rng(seed)
    W = norm(rng.normal(size=(16, 3))) * rng.uniform(14, 60, (16, 1)); ph = rng.uniform(0, 6.3, 16)
    R = []
    a = np.linspace(0, 2 * math.pi, n, endpoint=False)
    for i in range(k + 1):
        t = i / k
        r = (r0 + (r1 - r0) * t) * (1 + bulge * math.sin(t * math.pi) ** 0.8) * (0.8 + 0.2 * min(1, min(t, 1 - t) * 7))
        r *= 1 + 0.06 * math.sin(t * 19 + seed)  # growth rings
        tri = 1 + 0.14 * np.cos(3 * a + seed) + 0.06 * np.cos(5 * a)
        q = np.column_stack([r * tri * np.cos(a), np.full(n, t * L), r * tri * np.sin(a)])
        w = np.sin(q @ W.T + ph); d = (w[:, :8].sum(1) * 0.7 + (0.5 - np.abs(w[:, 8:])).sum(1)) / 3
        q[:, [0, 2]] *= (1 + d * 0.18)[:, None]
        R.append(q)
    p = m.loft(R, mat, smooth=55)
    for j in range(5):
        t = 0.15 + j * 0.17 + rng.uniform(-0.03, 0.03); ang = rng.uniform(-1.2, 1.2); r = (r0 + (r1 - r0) * t) * 1.05
        b = m.blob((math.sin(ang) * r * 0.85, t * L, math.cos(ang) * r * 0.85), r0 * rng.uniform(0.22, 0.34), VEIN if j == 2 and seed > 2 else ROCK3 if j % 2 else ROCK2, sc=(1, 1.3, 1), amp=0.35, seed=seed * 7 + j, seg=6, rings=4)
        b.smooth = 20
    m.blob((0, 0, 0), r0 * 1.08, ROCK2, amp=0.2, seed=seed + 9, seg=12, rings=8).smooth = 40
    return p


@model(P, ao=0.06, ground=None)
def rocky_upper(m):
    limb(m, 0.36, 0.07, 0.056, 1)
    m.loft([ring(14, r, y) for y, r in [(-0.02, 0.08), (0.03, 0.092), (0.08, 0.088), (0.1, 0.078)]], SHIRT, cap0=False, cap1=False, smooth=70)


@model(P, ao=0.06, ground=None)
def rocky_lower(m):
    limb(m, 0.42, 0.056, 0.036, 4, bulge=0.25)
    m.blob((0.0, 0.01, 0.04), 0.042, ROCK3, sc=(1, 1.1, 0.8), amp=0.3, seed=11, seg=8, rings=5).smooth = 25


@model(P, ao=0.03, ground=None)
def rocky_hand(m):
    m.blob((0, 0.03, 0), 0.042, ROCK2, sc=(1, 1.15, 1), amp=0.2, seed=2, seg=12, rings=8)


@model(P, ao=0.02, ground=None)
def rocky_finger(m):
    m.limb([(0, 0, 0), (0, 0.04, 0.006), (0, 0.075, 0.0), (0, 0.1, -0.016)], [0.019, 0.018, 0.014, 0.006], ROCK3, seg=8, n=3).smooth = 40
    m.sphere((0, 0.045, 0.006), 0.02, ROCK2, seg=8, rings=5)


@model(P, ao=0.1, ground=None)
def rocky_party(m):
    """Ceremonial dress worn over the carapace."""
    gems = [Mat(c, 0.2, 0.3, emit=0.25) for c in ('#c03a4a', '#3aa08a', '#d8a030', '#4a6ad0', '#a05ac0')]
    plate = Mat('#c8b48a', 0.4, 0.6, d='metal')
    for i in range(5):
        with at(m, ry=-(90 + 36 + i * 72)):
            with at(m, (0.25, 0.06, 0), rz=35):
                m.prism(ngon(5, 0.07), 0.02, plate, M=RT(rot('y', 90)), bev=0.008)
                m.blob((0.025, 0, 0), 0.028, gems[i], amp=0.2, seed=i, seg=6, rings=4).smooth = 10
                for s in (-1, 1): m.sphere((0.02, -0.03, s * 0.04), 0.012, gems[(i + 2) % 5], seg=6, rings=4)
        a0, a1 = math.radians(90 + i * 72), math.radians(90 + (i + 1) * 72)
        pts = [(0.29 * math.cos(a0 + (a1 - a0) * t), 0.02 - 0.07 * math.sin(t * math.pi), 0.29 * math.sin(a0 + (a1 - a0) * t)) for t in np.linspace(0.1, 0.9, 9)]
        m.tube(pts, 0.008, Mat('#a04030', 0.8, d='cloth'), seg=6)
    m.loft([penta(40, r, y, 0.1) for r, y in [(0.2, 0.14), (0.19, 0.165), (0.17, 0.17), (0.165, 0.15)]], plate, cap0=False, cap1=False)
    for i in range(10):
        a = i * math.pi / 5; m.sphere((0.185 * math.cos(a), 0.168, 0.185 * math.sin(a)), 0.014, gems[i % 5], seg=6, rings=4)


@model(P, ao=0.12, ground=None)
def kid_body(m): carapace(m, shirt=Mat('#c8c8c8', 0.95, d='cloth', tint=1, var=0.15), lo=True, rock=Mat('#8a7460', 0.85, d='rock', var=0.25))


@model(P, ao=0.05, ground=None)
def kid_leg(m):
    """One whole leg for the small fry, reaching out along +x."""
    m.limb([(0, 0, 0), (0.16, 0.14, 0), (0.26, 0.12, 0), (0.36, -0.12, 0), (0.4, -0.36, 0)], [0.06, 0.055, 0.05, 0.04, 0.025], ROCK, seg=7, n=3)
    for a in (-1, 0, 1): m.cyl((0.4, -0.35, 0), (0.43 + 0.02 * (a == 0), -0.4, a * 0.04), 0.014, ROCK3, seg=5, r1=0.004)


# ------------------------------------------------------------------ Hail Mary (about 47 m; built at 1:1, nose toward +z)
FOIL = Mat('#b8bcc0', 0.42, 0.55, d='panel', var=0.06)
HULLW = Mat('#d6d4cc', 0.5, 0.15, d='panel', var=0.04)
HULLG = Mat('#8e9298', 0.5, 0.4, d='panel', var=0.05)
STRIPE = Mat('#b8402a', 0.5, 0.1)


def crew(m):
    """Crew section, z from 0 (base) to 20 (nose). Pivot for the flip at z=8."""
    R = 3.4
    m.lathe([(0, 0), (0, R - 0.3), (0.3, R), (5.6, R), (5.7, R - 0.08), (5.9, R - 0.08), (6.0, R), (11.6, R), (11.7, R - 0.08), (11.9, R - 0.08), (12.0, R), (14.5, R), (19.6, 0.5), (20.2, 0.12), (20.3, 0)], HULLW, seg=40,
            mats=[HULLG, HULLG, HULLW, DARK, DARK, DARK, HULLW, DARK, DARK, DARK, HULLW, HULLW, HULLG, DARK])
    m.lathe([(2.0, R + 0.01), (2.5, R + 0.01)], STRIPE, seg=40)
    m.lathe([(14.3, R + 0.04), (14.6, R + 0.02)], HULLG, seg=40)
    # airlock blister
    m.cyl((R - 0.4, 0, 13.2), (R + 0.9, 0, 13.2), 1.1, HULLW, seg=20, bev=0.1)
    m.cyl((R + 0.9, 0, 13.2), (R + 1.0, 0, 13.2), 0.8, HULLG, seg=20)
    m.torus((R + 1.0, 0, 13.2), 0.85, 0.08, YELLOW, axis='x', seg=20, n=6)
    # hinge bosses
    for s in (-1, 1):
        m.cyl((0, s * (R - 0.3), 8), (0, s * (R + 0.6), 8), 1.2, HULLG, seg=20, bev=0.1)
        m.cyl((0, s * (R + 0.6), 8), (0, s * (R + 0.75), 8), 0.6, DARK, seg=14)
    # handrails, hatches, thrusters, beetle bays
    for k in range(8):
        with at(m, rz=k * 45 + 22):
            m.box((R + 0.08, 0, 6), (0.08, 0.08, 10.5), YELLOW if k % 2 else HULLG, bev=0)
            for z in range(1, 12, 2): m.box((R + 0.04, 0, z), (0.1, 0.1, 0.1), HULLG, bev=0)
            if k % 2 == 0:
                m.greeble(frame((R - 0.05, 0, 9.5), (0, 1, 0), (1, 0, 0)), 1.2, 3.0, 0.25, [HULLG, FOIL, DARK], n=8, seed=k, bev=0.02)
                m.greeble(frame((R - 0.05, 0, 4), (0, 1, 0), (1, 0, 0)), 1.0, 2.2, 0.2, [GOLD, FOIL, HULLG], n=6, seed=k + 20, bev=0.02)
            m.box((R + 0.15, 0, 0.8), (0.4, 0.5, 0.5), HULLG, bev=0.05)
            m.cyl((R + 0.3, 0, 0.8), (R + 0.6, 0, 0.8), 0.08, DARK, seg=8, r1=0.16)
    for k in range(4):
        with at(m, rz=k * 90 + 45):
            with at(m, (2.2, 0, 16.6), ry=-29): m.box((0, 0, 0), (0.12, 0.9, 1.6), DARK, bev=0.03)
    with at(m, rz=180):
        m.box((R + 0.2, 0, 10), (0.5, 1.0, 1.4), GOLD, bev=0.05)  # external collection unit
        m.cyl((R, 0.8, 12.5), (R + 1.6, 1.2, 12.8), 0.04, STEEL, seg=6)
        m.sphere((R + 1.6, 1.2, 12.8), 0.12, RED, seg=8, rings=4)


def tail(m):
    """Tank section, z from 0 (join) back to -27."""
    m.lathe([(-3, 0), (-3, 3.3), (-2.8, 3.6), (-0.6, 3.6), (-0.5, 3.4), (0, 3.4), (0, 0)], HULLG, seg=40)
    m.lathe([(-2.2, 3.62), (-1.2, 3.62)], DARK, seg=40)
    for s in (-1, 1): m.box((0, s * 3.7, -1.7), (1.2, 0.6, 1.6), HULLW, bev=0.1)
    m.lathe([(-12, 0), (-12, 8.6), (-11.6, 8.7), (-3, 3.7), (-2.9, 0)], HULLW, seg=48)
    m.lathe([(-12.2, 8.75), (-11.5, 8.75)], HULLG, seg=48)
    for k in range(12):
        with at(m, rz=k * 30): m.cyl((8.72, 0, -11.6), (3.75, 0, -3.1), 0.07, HULLG, seg=6)
    for i in range(3):
        a = math.radians(90 + i * 120); c = (4.75 * math.cos(a), 4.75 * math.sin(a), 0)
        m.grp(i + 1, (c[0], c[1], -19))
        m.lathe([(-26, 0), (-26, 3.6), (-25.6, 4.2), (-12.2, 4.2), (-11.8, 3.9), (-11.8, 0)], FOIL if i else HULLW, c=c, seg=36)
        for z in (-23, -19, -15): m.lathe([(z, 4.26), (z + 0.35, 4.26)], HULLG, c=c, seg=36)
        m.lathe([(-14, 4.22), (-13.2, 4.22)], STRIPE, c=c, seg=36)
        # spin drive cluster
        m.lathe([(-27.2, 2.6), (-27.2, 3.3), (-26, 2.9)], DARK, c=c, seg=28)
        m.lathe([(-27.0, 0), (-27.0, 2.7), (-27.2, 2.7)], Mat('#ff4a2a', 0.4, emit=3), c=c, seg=28)
        for k in range(6):
            b = k * math.pi / 3
            m.cyl((c[0] + 1.6 * math.cos(b), c[1] + 1.6 * math.sin(b), -26.9), (c[0] + 1.6 * math.cos(b), c[1] + 1.6 * math.sin(b), -27.3), 0.5, DARK, seg=3)
        with at(m, c, rz=90 + i * 120): m.box((4.25, 0, -19), (0.2, 0.5, 12), HULLG, bev=0.04)
    m.grp(0)
    m.cyl((0, 0, -25), (0, 0, -12), 1.2, DARK, seg=12)


@model(P, ao=3, ground=None)
def hm_crew(m):
    with at(m, (0, 0, -8)): crew(m)


@model(P, ao=4, ground=None)
def hm_tail(m): tail(m)


# ------------------------------------------------------------------ Blip-A (about 139 m)
def facet_hull(m, secs, n, mats, a0=45, seed=0):
    """Flat-faced hull through (z, r) or (z, rx, ry)."""
    rng = np.random.default_rng(seed)
    R = []
    for q in secs:
        z, rx = q[0], q[1]; ry = q[2] if len(q) > 2 else rx
        R.append(ringz(n, 1, z, max(rx, 0.01), max(ry, 0.01), a0=a0))
    pick = rng.integers(len(mats), size=(len(R), n))
    return m.loft(R, mats[0], smooth=5, mats=lambda i, j: mats[pick[i, j]])


def plates(m, A, B, C, D, n, mats, seed, lift=0.5):
    """Raised plating scattered over a quad face."""
    rng = np.random.default_rng(seed); A, B, C, D = map(V, (A, B, C, D))
    nrm = norm(np.cross(B - A, D - A))
    ctr = (A + B + C + D) / 4
    if np.dot(nrm, ctr * V(1, 1, 0.3)) < 0: nrm = -nrm
    at2 = lambda u, v: (A * (1 - u) + B * u) * (1 - v) + (D * (1 - u) + C * u) * v
    for _ in range(n):
        u, v = rng.uniform(0.08, 0.7, 2); du, dv = rng.uniform(0.08, 0.25, 2)
        q = [at2(u, v), at2(u + du, v), at2(u + du, v + dv), at2(u, v + dv)]
        h = lift * rng.uniform(0.4, 1.4); c = sum(q) / 4
        m.loft([np.array(q) - nrm * 0.2, np.array([c + (p - c) * 0.9 for p in q]) + nrm * h], mats[rng.integers(len(mats))], smooth=5)


@model(P, ao=10, ground=None)
def blipa(m):
    X = [XENO, XENO2, XENO3, Mat('#7c7068', 0.6, 0.4, d='stone', var=0.2), Mat('#94806a', 0.55, 0.5, d='panel', var=0.15)]
    E = Mat('#4e463e', 0.6, 0.5, d='metal', var=0.1)
    # octahedral core
    r, L = 24, 26
    eq = [V(r * math.cos(a), r * math.sin(a), 0) for a in np.radians([45, 135, 225, 315])]
    facet_hull(m, [(-L, 3), (-L * 0.55, r * 0.55), (-2, r), (2, r), (L * 0.55, r * 0.55), (L, 4)], 4, X, seed=1)
    facet_hull(m, [(-2.4, r + 0.8), (2.4, r + 0.8)], 4, [E])
    for i in range(4):
        a, b = eq[i], eq[(i + 1) % 4]
        for s in (-1, 1):
            tip = V(0, 0, s * L)
            plates(m, a, b, b * 0.3 + tip * 0.7, a * 0.3 + tip * 0.7, 16, X, i * 2 + s + 5, 1.0)
            m.cyl(a, tip * 0.95, 0.7, E, seg=4)
        # gables on the equator
        mid = (a + b) / 2
        with at(m, mid * 0.95, rz=math.degrees(math.atan2(mid[1], mid[0]))):
            facet_hull(m, [(-7, 1, 5), (-3, 5, 7), (3, 5, 7), (7, 1, 5)], 4, X[1:3], a0=45, seed=i)
    # stalk, four panels, nose pyramid
    facet_hull(m, [(L - 3, 5), (50, 3.6)], 4, [XENO2, E], seed=2)
    for z in range(28, 50, 5): facet_hull(m, [(z, 5.4 - (z - 28) * 0.05), (z + 1.2, 5.4 - (z - 28) * 0.05)], 4, [E])
    facet_hull(m, [(49, 4), (53, 11), (72, 0.3)], 4, X, seed=3)
    facet_hull(m, [(52.3, 11.6), (53.6, 11.6)], 4, [E])
    for k in range(4):
        with at(m, rz=k * 90):
            m.slab([(4, 29), (24, 34), (24, 45), (4, 49)], -0.4, 0.4, X[k], bev=0.2)
            for z in (36, 39.5, 43): m.box((14, 0, z), (19, 1.2, 0.6), E, bev=0)
            for x in (10, 17): m.box((x, 0, 39.5), (0.6, 1.2, 14 - (x - 10) * 0.4), E, bev=0)
            m.box((24, 0, 39.5), (1.0, 1.3, 11.5), E, bev=0.1)
    # three rods to the trapezoid base
    for k in range(3):
        a = math.radians(90 + k * 120); d = V(math.cos(a), math.sin(a), 0)
        p0, p1 = d * 9 + V(0, 0, -13), d * 15 + V(0, 0, -42)
        m.cyl(p0, p1, 3.2, XENO2, seg=6)
        for t in np.linspace(0.2, 0.9, 6): m.cyl(p0 + (p1 - p0) * t, p0 + (p1 - p0) * (t + 0.04), 3.8, E, seg=6)
    facet_hull(m, [(-70, 30, 22), (-65, 33, 24), (-45, 21, 16), (-40, 17, 13)], 6, X, a0=0, seed=4)
    facet_hull(m, [(-67.5, 33.8, 24.8), (-65, 33.8, 24.8)], 6, [E], a0=0)
    facet_hull(m, [(-46.5, 22.4, 17.2), (-44.8, 21.6, 16.6)], 6, [E], a0=0)
    A, B = ringz(6, 1, -65, 33, 24), ringz(6, 1, -45, 21, 16)
    for i in range(6): plates(m, A[i], A[(i + 1) % 6], B[(i + 1) % 6], B[i], 16, X, 40 + i, 1.3)
    # gabled ridges and drive faces
    for k in range(6):
        a = math.radians(k * 60 + 30); c = V(18 * math.cos(a), 12.5 * math.sin(a), -70)
        with at(m, c): facet_hull(m, [(-3.5, 6.5), (0.5, 5.5)], 6, [E], a0=0); m.cyl((0, 0, -3.6), (0, 0, -3), 5, Mat('#ff4a2a', 0.4, emit=2.5), seg=6)
    for k in range(6):
        q = A[k]; qb = B[k]
        with at(m, rz=math.degrees(math.atan2(q[1], q[0]))):
            ra, rb = math.hypot(q[0], q[1]), math.hypot(qb[0], qb[1])
            m.slab([(ra - 3, -69), (ra + 7, -73), (ra + 6, -64), (rb - 1, -48)], -0.8, 0.8, X[k % 5], bev=0.3)
    # antennae
    m.cyl((0, 16, 0), (0, 30, -3), 0.6, E, seg=5, r1=0.2); m.cyl((-4, 26, -2.2), (4, 26, -2.2), 0.3, E, seg=4)
    m.cyl((0, -16, 0), (0, -25, 2), 0.5, E, seg=5, r1=0.2)


@model(P, ao=0.5, ground=0)
def hullbot(m):
    """Five-armed robot that crawls the Blip-A's rails."""
    m.slab(ngon(5, 0.7, 90), 0.2, 0.7, XENO, bev=0.08, top=0.8)
    m.slab(ngon(5, 0.4, 90), 0.7, 0.95, XENO3, bev=0.05, top=0.6)
    for i in range(5):
        with at(m, ry=i * 72):
            up = 0.9 if i == 0 else 0.0
            pts = [(0.6, 0.45, 0), (1.1, 0.9 + up * 0.4, 0), (1.5, 0.1 + up * 1.3, 0)]
            m.cyl(pts[0], pts[1], 0.09, XENO2, seg=6); m.cyl(pts[1], pts[2], 0.07, XENO3, seg=6)
            m.sphere(pts[1], 0.13, DARK, seg=8, rings=5)
            for s in (-1, 1): m.cyl(pts[2], (pts[2][0] + 0.15, pts[2][1] - 0.1 + up * 0.2, s * 0.1), 0.03, STEEL, seg=4)


@model(P, ao=0.3, ground=None)
def beetle(m):
    """Return probe, about 1.5 m."""
    m.hull([(-0.7, 0.2, 0.16, 0), (-0.55, 0.3, 0.22, 0), (0.1, 0.32, 0.24, 0.02), (0.5, 0.24, 0.18, 0), (0.75, 0.08, 0.06, -0.02), (0.8, 0.01, 0.01, -0.02)], Mat('#2e3238', 0.35, 0.6, d='panel'), n=16, pw=2.6, smooth=50)
    m.hull([(-0.5, 0.2, 0.05, 0.2), (0.1, 0.26, 0.08, 0.22), (0.5, 0.16, 0.05, 0.16)], Mat('#c8a040', 0.3, 0.9, d='metal', tint=0.6), n=12, smooth=50)
    m.box((0, 0.27, 0), (0.02, 0.04, 1.0), DARK, bev=0)
    m.cyl((0, 0, -0.8), (0, 0, -0.68), 0.17, DARK, seg=14, r1=0.13); m.cyl((0, 0, -0.81), (0, 0, -0.79), 0.13, RED, seg=14)
    s0 = len(m.parts)
    m.slab([(0.28, 0.2), (0.5, -0.2), (0.5, -0.5), (0.28, -0.5)], -0.02, 0.02, HULLG, bev=0.01)
    for z in (-0.3, 0, 0.3): m.cyl((0.25, -0.15, z), (0.4, -0.3, z + 0.05), 0.02, STEEL, seg=5)
    m.mirror_x(s0)
    m.sphere((0, 0.02, 0.74), 0.05, CYAN, seg=8, rings=5)


@model(P, ao=0.05, ground=None)
def canister(m):
    """The cylinder tossed across the gap."""
    m.turn([(0, -0.15), (0.07, -0.15), (0.08, -0.14), (0.08, 0.08), (0.075, 0.085), (0.082, 0.09), (0.082, 0.14), (0.07, 0.15), (0, 0.15)], XENO3, seg=20, mats=[XENO, XENO, XENO, DARK, DARK, XENO3, XENO3, XENO3])
    for i in range(10):
        with at(m, ry=i * 36): m.box((0.082, 0.115, 0), (0.008, 0.04, 0.012), XENO2, bev=0)


@model(P, ao=0.05, ground=None)
def starmap(m):
    rng = np.random.default_rng(31)
    m.sphere((0, 0, 0), 0.018, BRASS, seg=10, rings=6)
    for i in range(30):
        d = norm(rng.normal(size=3)) * rng.uniform(0.06, 0.16)
        m.cyl((0, 0, 0), d, 0.0015, STEEL, seg=4, caps=False); m.sphere(d, rng.uniform(0.005, 0.011), STEEL if i else AMBER, seg=8, rings=5)


@model(P, ao=1, ground=None)
def probe(m):
    """ArcLight."""
    m.box((0, 0, 0), (1.6, 1.6, 2), GOLD, bev=0.1)
    m.lathe([(1.0, 0), (1.5, 1.4), (1.56, 1.42), (1.1, 0)], WHITE, seg=20)
    for s in (-1, 1):
        m.cyl((s * 0.8, 0, 0), (s * 1.6, 0, 0), 0.05, STEEL, seg=6); m.box((s * 3.6, 0, 0), (4, 0.05, 1.6), Mat('#1c2c5a', 0.25, 0.6, d='panel'), bev=0)
    m.cyl((0, 0, -1), (0, 0, -1.8), 0.3, DARK, seg=12, r1=0.5)


# ------------------------------------------------------------------ Earth vehicles
@model(P, ao=1.5, ground=0)
def heli(m):
    G = Mat('#5a6470', 0.5, 0.3, d='panel', var=0.05)
    m.hull([(-7, 0.2, 0.3, 2.2), (-3, 0.5, 0.6, 2.0), (-1.5, 1.2, 1.1, 1.7), (1.5, 1.25, 1.15, 1.6), (3, 0.9, 0.8, 1.4), (3.8, 0.3, 0.3, 1.2)], G, n=16, pw=2.8, smooth=50)
    m.hull([(1.6, 1.2, 0.7, 1.95), (2.9, 0.95, 0.55, 1.75), (3.5, 0.5, 0.3, 1.5)], GLASS, n=14, pw=2.8, smooth=50)
    rbox(m, (0, 2.9, -0.3), (1.3, 0.7, 3), G, 0.3)
    m.fin([(-7.2, 2.2), (-6.2, 2.2), (-7, 3.8), (-7.6, 3.8)], -0.08, 0.08, G, bev=0.03)
    m.box((0, 2.2, -6), (3, 0.08, 0.7), G, bev=0.02)
    for s in (-1, 1):
        m.cyl((s * 1.3, 0.35, 1.5), (s * 1.5, 0.35, 1.5), 0.35, RUBBER, seg=12); m.cyl((s * 1, 1, 1.5), (s * 1.35, 0.35, 1.5), 0.06, STEEL, seg=6)
        m.box((s * 1.24, 1.9, 0), (0.04, 0.5, 1.6), GLASS, bev=0)
    m.cyl((0, 0.25, -5.5), (0.15, 0.25, -5.5), 0.25, RUBBER, seg=10); m.cyl((0, 1.9, -5.3), (0.05, 0.25, -5.5), 0.06, STEEL, seg=6)
    m.grp(1, (0, 3.5, 0)); m.cyl((0, 3.2, 0), (0, 3.6, 0), 0.2, DARK, seg=10)
    for k in range(4):
        with at(m, (0, 3.5, 0), ry=k * 90 + 20): m.box((3.6, 0, 0), (7, 0.05, 0.45), DARK, bev=0)


@model(P, ao=1.5, ground=0)
def jet(m):
    G = Mat('#7a828c', 0.45, 0.4, d='panel', var=0.05)
    m.hull([(-8, 1.0, 0.7, 2), (-4, 1.3, 0.9, 2), (2, 1.0, 0.9, 2.1), (6, 0.6, 0.6, 2), (9.5, 0.05, 0.05, 1.8)], G, n=14, pw=2.4, smooth=50)
    m.sphere((0, 2.8, 3.5), 0.7, GLASS, seg=12, rings=8, sc=(0.8, 0.8, 3))
    s0 = len(m.parts)
    m.slab([(1, 2), (6, -3.5), (6, -5), (1, -5.5)], 1.9, 2.1, G, bev=0.05)
    m.slab([(1, -6), (3.5, -8), (3.5, -8.8), (1, -8.5)], 1.9, 2.05, G, bev=0.04)
    with at(m, (0.9, 2.5, 0), rz=-15): m.fin([(-7.5, 0), (-4.5, 0), (-7, 3), (-8, 3)], -0.07, 0.07, G, bev=0.03)
    m.cyl((0.55, 2, -8.6), (0.55, 2, -7.8), 0.5, DARK, seg=12)
    m.cyl((1.6, 0.4, -2), (1.2, 1.8, -2), 0.08, STEEL, seg=6); m.cyl((1.5, 0.4, -2), (1.8, 0.4, -2), 0.4, RUBBER, seg=12)
    m.mirror_x(s0)
    m.cyl((0, 0.3, 5), (0, 1.6, 5), 0.07, STEEL, seg=6); m.cyl((-0.12, 0.3, 5), (0.12, 0.3, 5), 0.3, RUBBER, seg=10)


@model(P, ao=6, ground=0)
def rocket(m):
    W = Mat('#dcdcd6', 0.45, 0.1, d='panel'); G = Mat('#6a7a6a', 0.5, 0.2, d='panel')
    m.turn([(0, 2), (1.5, 2), (1.5, 30), (1.9, 32), (1.9, 40), (1.2, 45), (0.1, 48), (0, 48)], W, seg=20)
    m.turn([(1.52, 14), (1.52, 17)], G, seg=20); m.turn([(1.92, 33), (1.92, 34)], ORANGE, seg=20)
    for k in range(4):
        with at(m, ry=k * 90 + 45):
            m.cyl((2.6, 1, 0), (1.6, 20, 0), 1.4, G, seg=12, r1=0.2); m.cyl((2.6, 0, 0), (2.6, 1.2, 0), 1.1, DARK, seg=10, r1=0.8)


@model(P, ao=0.4, ground=0)
def blackpanel(m):
    m.box((0, 0.5, 0), (2, 0.08, 1.2), Mat('#0c0c0e', 0.12, 0.5), bev=0.01, R=rot('x', 20))
    m.box((0, 0.47, 0), (2.06, 0.06, 1.26), ALU, bev=0.01, R=rot('x', 20))
    for s in (-1, 1): m.box((s * 0.8, 0.25, 0), (0.05, 0.5, 0.05), STEEL, bev=0)
