# Yogurt's temple: a stair cut down through the rock into a torch-lit hall of stout coursed columns,
# with a gnarled, carved apse behind the great statue. At night the hall is bedded down in furs and candles.
from tk import *
from sculpt import F, smin, smax, sstep, ln, boxd
from lib_temple import archring, STONE, candle_mesh, medallion, tablet

PIER = [-14, -11, -8, -5, -2, 4, 10]   # the two extra piers close up the rear bays, as in the film
BAYS = list(zip(PIER[:-1], PIER[1:]))
PX = 6.5
CAP = 4.4          # top of the capitals
ROCK = rock('cave', '#7c776f')
GNARL = rock('gnarl', '#6e6a62', sc=1.3)
FIRE = '#ffd2a8'
COOL = '#a8b8dc'


def ramp(z): return np.clip((-22 - np.asarray(z, float)) / 8, 0, 1) * 4


def vault2(u, y, hw, spring, crown):
    """2D section of a vaulted passage: straight sides up to `spring`, an elliptical crown above."""
    side = np.maximum(np.abs(u) - hw, y - spring)
    ry = crown - spring; q = np.hypot(u / hw, (y - spring) / ry)
    return np.minimum(side, (q - 1) * np.minimum(hw, ry))


def opening(a, b):
    """Half width, springing and crown of the arch between two piers."""
    w = (b - a) / 2
    return (w - 0.62, CAP + 1.3, CAP + 2.5) if w < 2 else (w - 0.7, CAP + 0.9, CAP + 3.3)


def cavern(P):
    """Negative in the air of the hall."""
    x, y, z = P[:, 0], P[:, 1], P[:, 2]; ax = np.abs(x)
    up = sstep(-6, 9, z)
    nave = vault2(x, y, 5.95, 5.6 + up * 1.6, 9.4 + up * 3.8)
    nave = np.maximum(nave, np.maximum(-18.4 - z, z - 12))
    q = np.stack([x / 8.4, (y - 3.0) / 10.6, (z - 11.5) / 6.6], 1)
    apse = np.minimum((ln(q) - 1) * 7.5, np.maximum((np.hypot(x / 8.4, (z - 11.5) / 6.6) - 1) * 7.5, y - 3.0))
    hall = smin(nave, np.maximum(apse, 8 - z), 1.5)
    aisle = np.maximum(vault2(ax - 8.95, y, 1.7, 4.6, 7.0), np.maximum(-18.4 - z, z - 15.5))
    arch = np.full(len(P), 9.0)
    for a, b in BAYS:
        hw, sp, cr = opening(a, b); arch = np.minimum(arch, vault2(z - (a + b) / 2, y, hw, sp, cr))
    arch = np.minimum(arch, vault2(z + 16.6, y, 1.9, 4.6, 6.8))
    arch = np.minimum(arch, vault2(z - 13.4, y, 2.7, 5.0, 8.0))
    arch = np.maximum(arch, np.abs(ax - PX) - 1.8)
    # below the capitals the arcade is open
    under = np.maximum(np.maximum(y - CAP - 0.1, np.abs(ax - PX) - 1.8), np.maximum(-18.4 - z, z - 15.5))
    d = smin(smin(hall, aisle, 0.3), smin(arch, under, 0.15), 0.3)
    r = ramp(z)
    tun = np.maximum(vault2(x, y - r, 3.3, 3.0, 5.6), np.maximum(-36.5 - z, z + 16))
    d = smin(d, tun, 0.8)
    gate = np.maximum(vault2(z - 1, y, 2.05, 2.4, 4.3), np.maximum(9 - x, x - 16))
    n = sculpt.rockn(P, 0.26, 7)
    calm = sstep(0.0, 2.5, y)
    # the arcade is dressed more carefully than the living rock
    dressed = sstep(1.6, 0.9, np.abs(ax - PX)) * sstep(9.5, 7.5, y) * (z > -16) * (z < 12)
    near_g = sstep(4.5, 2.6, np.hypot(z - 1, np.maximum(y - 3, 0))) * (x > 8)
    amp = (0.35 + 0.75 * calm) * (1 - 0.75 * dressed) * (1 - 0.85 * near_g)
    d = d - (n * 0.55 + 0.25 * (1 - calm)) * amp
    # gnarled roots of stone flow down the apse
    ap = sstep(11, 14, z) * sstep(1, 3, y)
    if ap.any():
        w = P * np.array([0.9, 0.35, 0.9]); g = sculpt.ridge(w + sculpt.fbm(P, 0.3, 2, 9)[:, None] * 1.5, 0.8, 3, 4)
        d = d + ap * (g - 0.45) * 0.9
    return smin(d, gate, 0.15)


def apse_mask(C):
    x, y, z = C[:, 0], C[:, 1], C[:, 2]
    return (z > 12.0 + 1.5 * sculpt.fbm(C, 0.5, 2, 3)) & (np.abs(x) < 7.8) & (y > 0.8)


def shell():
    f = F(lambda P: -cavern(P))   # solid rock
    def col(P, N):
        v = 1.0 + 0.6 * sculpt.fbm(P, 0.22, 3, 21)
        v = v * (0.78 + 0.22 * sstep(0, 1.5, P[:, 1] - ramp(P[:, 2])))
        w = sculpt.fbm(P, 0.15, 2, 5)
        return np.stack([v * (1 + 0.06 * w), v, v * (1 - 0.06 * w)], 1)
    return sculpt.mesh(f, (-12.5, -0.6, -38), (17, 15.5, 19.5), h=0.2, band=2.5, tris=22000, keep=lambda C: C[:, 1] > -0.25, col=col, cav=0.45, cavr=1.2)


WAX = wax('#d8c4a0', 1.1)

def candles(s, x0, x1, y, z0, z1, n, i=0.6, hmax=0.22, r=0.03):
    """A bank of votive candles over a patch, with one light for the lot."""
    R = s.R; pts = []
    for _ in range(n * 4):
        if len(pts) >= n: break
        x, z = R.uniform(x0, x1), R.uniform(z0, z1)
        if any(math.hypot(x - a, z - b) < r * 2.6 for a, b in pts): continue
        pts.append((x, z)); h, rr = R.uniform(0.06, hmax), r * R.uniform(0.8, 1.3)
        s.put('votive', x, y, z, h * 40, (rr / 0.03, h / 0.15, rr / 0.03), nocast=True); s.flame(x, y + h * 0.95, z, 0.05 + rr * 0.6)
    if i: s.lamp((x0 + x1) / 2, y + 0.45, (z0 + z1) / 2, '#ffc898', i, r=5, rad=0.25, key=False, near=0.4)


def shrine(s, i, L):
    """A rock-cut altar against the aisle wall, facing +z."""
    s.put(f'shrine{i % 2}', 0, 0, 0)
    if i % 2 == 0: candles(s, -0.7, 0.7, 1.05, 0.1, 0.55, 14, 1.0 * L)
    else:
        candles(s, -0.75, 0.75, 1.05, 0.1, 0.55, 10, 0.7 * L)
        candles(s, -0.5, 0.5, 1.5, -0.25, -0.07, 7, 0.4 * L)
        candles(s, -0.3, 0.3, 1.95, -0.6, -0.38, 4, 0)
        s.put('urn1', 0, 1.95, -0.85, 0.5, 0.7, tint='#c8b0a0')


def pillar_candle(s, x, y, z, h, r, seed=0):
    s.lathe(Mat('clay', '#6a5a4c', 0.6, y=0.0), x, y, z, [(0, 0), (r * 1.6, 0), (r * 2.1, 0.025), (r * 2.0, 0.03), (r * 1.5, 0.012), (0, 0.012)], 14)
    s.add(WAX, candle_mesh(r, h, 16, seed), T(x, y + 0.012, z), lit='raw')
    R = random.Random(seed)
    for _ in range(4):   # runs of wax down the side
        a = R.uniform(0, TAU); l = h * R.uniform(0.2, 0.6); c, d = math.sin(a) * r, math.cos(a) * r
        m = tube([(c, h * 0.97, d), (c * 1.04, h * 0.97 - l * 0.6, d * 1.04), (c * 1.02, h * 0.97 - l, d * 1.02)], r * 0.13, 5, r2=r * 0.2)
        m.UV = np.c_[m.UV[:, 0] * 0, m.P[:, 1] / h]; s.add(WAX, m, T(x, y + 0.012, z), lit='raw')
    s.flame(x, y + h + 0.005, z, 0.08)


def bed(s, k, i):
    """Furs heaped on the floor, with fat candles and a few books on a stool beside the head."""
    x, _, z, ry = s.mk(k)
    with s.at(x, 0, z, ry):
        s.put(f'furs{i % 2}', 0, 0, 0)
        o = 1 if s.w(1, 0, 0)[2] * (z + 5) > (z) * (z + 5) else -1   # away from the pier between the beds
        cx, cz = o * 1.02, -0.85
        s.put('stool3', cx, 0, cz, i * 1.3)
        for j, (dx, dz, hh, r) in enumerate(((-0.08, -0.08, 0.22, 0.045), (0.07, -0.1, 0.14, 0.04), (0.1, 0.05, 0.1, 0.035))): pillar_candle(s, cx + dx, 0.42, cz + dz, hh, r, i * 3 + j)
        s.put('books', cx - 0.06, 0.42, cz + 0.08, 1.4 + i, 0.75)
        pillar_candle(s, -o * 0.3, 0, -1.5, 0.18, 0.05, i + 20); pillar_candle(s, -o * 0.12, 0, -1.56, 0.11, 0.04, i + 30)
        s.lamp(o * 0.7, 1.0, -0.7, '#ffc898', 0.55, r=5, rad=0.2, near=0.6, key=False)


def archpts(hw, sp, cr, n=16, y0=0.0):
    return [(-hw, y0)] + [(-hw * math.cos(a), sp + (cr - sp) * math.sin(a)) for a in np.linspace(0, PI, n + 1)] + [(hw, y0)]


def gate_slab(s):
    """The secret door: a great carved slab with an arched head."""
    def f(P):
        x, y, z = P[:, 0], P[:, 1], P[:, 2]
        o = vault2(x, y, 2.15, 2.4, 4.45); o = np.maximum(o, -y)
        d = np.maximum(o, np.abs(z + 0.2) - 0.2)
        inner = np.maximum(vault2(x, y, 1.75, 2.4, 4.0), 0.35 - y)
        d = smax(d, -np.maximum(inner, -0.05 - z), 0.02)
        return d + sculpt.fbm(P, 3, 3, 2) * 0.02
    s.add(STONE.k(0.92), sculpt.cached('t_gate', lambda: sculpt.mesh(F(f), (-2.3, -0.1, -0.5), (2.3, 4.6, 0.1), h=0.04, tris=1800, keep=lambda C: C[:, 2] > -0.38, cav=0.4), 1), lit='raw')
    with s.at(0, 2.45, -0.05), s.mode(lit='raw'): medallion(s, 1.3, 0.1, 3500)
    with s.at(0, 0.75, -0.05), s.mode(lit='raw'): tablet(s, 1.4, 0.7, 0.03, 900)


def stair():
    """Twenty treads cut from the rock, hollowed in the middle by feet."""
    def f(P):
        x, y, z = P[:, 0], P[:, 1], P[:, 2]
        u = (-22 - z) / 0.4 + sculpt.fbm(P, 0.8, 2, 3) * 0.15
        i = np.clip(np.floor(u), 0, 19); fr = u - np.floor(u)
        top = (i + 0.5) * 0.2 - 0.025 * np.exp(-(x / 1.2) ** 2) * (i < 19)
        d = y - top
        # distance to the next riser
        nxt = np.where(i < 19, (1 - fr) * 0.4, 9); d2 = np.maximum(nxt, y - top - 0.2)
        d = smin(d, d2, 0.03)
        d = np.maximum(d, z + 22)
        return d + sculpt.fbm(P, 4, 3, 6) * 0.018
    return sculpt.mesh(F(f), (-4.2, -0.1, -33.6), (4.2, 4.2, -21.9), h=0.05, band=1.0, tris=3500, keep=lambda C: (np.abs(C[:, 0]) < 4.1) & (C[:, 1] > 0) & (C[:, 2] > -33.5), cav=0.4, cavr=0.2)


def dais():
    def f(P):
        d = np.minimum(boxd(P - (0, 0.2, 17.5), (12, 0.25, 2.5), 0.05), boxd(P - (0, 0.6, 18), (12, 0.35, 2.0), 0.05))
        seam = np.abs(((P[:, 0] + np.floor(P[:, 2]) * 0.7) % 1.6) - 0.8)
        return d + 0.02 * sstep(0.76, 0.8, seam) + sculpt.fbm(P, 1.5, 3, 8) * 0.05 + sculpt.fbm(P, 6, 2, 9) * 0.012
    return sculpt.mesh(F(f), (-10.5, -0.05, 14.8), (10.5, 1.1, 18.6), h=0.06, tris=2500, keep=lambda C: (C[:, 1] > 0) & (np.abs(C[:, 0]) < 10.4) & (C[:, 2] < 18.5), cav=0.4, cavr=0.3)


def daylight():
    S = 128; y, x = np.mgrid[0:S, 0:S].astype(np.float32) / S
    n = art.nz(S, S, 5, 8, 4); r = np.hypot((x - 0.5) * 2.2, (y - 0.4) * 1.8); v = np.clip(np.exp(-r * r * 3) * (0.7 + 0.6 * n), 0.03, 1)
    return dict(c=np.repeat(v[..., None], 3, 2).astype(np.float32))


def jambs(s, hw, h, n, w, d, seed=0):
    R = random.Random(seed)
    for sx in (-1, 1):
        for j in range(n):
            ww = w + 0.18 * (j % 2)
            s.put(f'block{(j + seed) % 3}', sx * (hw + ww / 2), j * h / n, 0, 0, (ww, h / n / 0.5, d / 0.6))


def beyond(s):
    """Shelves of merchandise glimpsed down the passage."""
    R = random.Random(3); wd = Mat('x_wood', '#6a4a34')
    with s.at(0, 0, -5.2), s.mode(lit='raw'):
        s.box(Mat('x_plaster', '#8a7a68'), -2.6, 0, -0.3, 2.6, 5, -0.2, 0)
        for j in range(5):
            y = 0.3 + j * 0.62; s.box(wd, -2.2, y - 0.05, -0.2, 2.2, y, 0.35, 0.01)
            x = -2.1
            while x < 1.9:
                w, h, k = R.uniform(0.22, 0.4), R.uniform(0.25, 0.48), R.randrange(16)
                for _ in range(R.randint(1, 3)):
                    if x + w > 2.1: break
                    carton(s, 'merch', k, x + w / 2, y, 0.12, w - 0.02, h, 0.25, R.uniform(-0.08, 0.08)); x += w
                x += 0.04
        for x in (-2.2, 0, 2.2): s.box(wd, x - 0.04, 0, -0.2, x + 0.04, 3.4, 0.37, 0.01)
        s.panel(art.M(art.board('t_shop', 'MERCHANDISE', 512, 96, '#ffd060', '#3a1010', 'retro'), e=1.5, mode='emit', y=4 / 255, z=1.0), 0, 3.75, 0.4, 2.6, 0.49)


@world('temple', variants=('night',))
def temple(s):
    R = s.R; night = s.v == 'night'; L = 0.35 if night else 1.0
    s.h = 12; s.hall(density=6, cell=0.35); s.lmq = 78; s.ldk = 3; s.vol = (-10, 0, -30, 10, 8, 16); s.volcell = 1.6; s.maxpts = 16000; s.lmmax = 1280; s.coarse = 0.004
    s.xk = 0.4 if not night else 0.33; s.knee = 3.0; s.env['bounce'] = 1.2
    s.look(wear=0.4, grime=0.25, imp=0.4, floor='#5a5044', box=[-10.5, 0, -30, 10.5, 12, 18], shadow=0.4, live=0.3, fire=0.12, fireScale=0.06, bspec=0.6, tint=[1.0, 1.0, 0.88] if not night else [0.96, 1.0, 1.0], lit=dict(shotLight=dict(play=0.4)))
    s.probe(0, 2.5, -2, (-10.5, 0, -18, 10.5, 11, 17))
    s['clutter'] = 40

    # ---------------- the cavern
    m = sculpt.cached('temple_shell', shell, inspect_src())
    a, b = sculpt.split(m, apse_mask(m.P[m.I].mean(1)))
    with s.mode(lmk=0.7): s.add(ROCK, b, lit='lm'); s.add(GNARL, a, lit='lm')

    # ---------------- floor
    def fcol(x, y, z):
        v = 0.95 + 0.3 * sculpt.fbm(np.stack([x, y, z], 1), 0.2, 3, 4)
        worn = np.exp(-(x / 2.2) ** 2) * 0.12
        edge = 1 - 0.3 * sstep(7.5, 10.5, np.abs(x))
        v = (v + worn) * edge; return np.stack([v, v, v], 1)
    s.terrain(Mat('earth', '#7a7268'), -12, -22.2, 17.5, 19, lambda x, z: 0 * x, 30, 42, col=fcol)

    # ---------------- stair
    s.add(STONE.k(0.9), sculpt.cached('t_stair', stair), lit='lm')
    # daylight at the head of the stair, through a low arch
    with s.at(0, 4, -30.8):
        out = [(-4.5, -0.5), (-1.5, -0.5)] + archpts(1.5, 1.8, 3.2)[1:-1] + [(1.5, -0.5), (4.5, -0.5), (4.5, 7), (-4.5, 7)]
        s.ext(ROCK, out, 0.8, z=-0.8)
        archring(s, STONE, 1.5, 1.8, 3.2, 0.4, 1.0, 9)
        with s.at(0, -0.1, -0.4): jambs(s, 1.5, 1.9, 4, 0.45, 1.0)
        # the stair climbs on toward the surface
        for i in range(8): s.box(STONE.k(0.9), -4, -0.2, -2.6 - (i + 1) * 0.4 - (1 if i == 7 else 0), 4, -0.1 + (i + 1) * 0.2, -2.6 - i * 0.4, 0.03, skip='yzxX')
        s.panel(glowmat('#fff0d8', 0.5, 3, art.drawn('t_day', daylight)), 0, 3, -5.5, 7, 6)
        s.wash((0, 3.4, -4.6), 3, 3, (0, -0.3, 1), '#9fb4ff' if night else '#fff0e0', 2 if night else 6)
    for sx in (-1, 1):
        for z in (-24.6, -19.5):
            y = (math.floor((-22 - z) / 0.4) + 0.5) * 0.2 if z < -22 else 0.0
            stand(s, sx * 2.75, y, z, 1.6 * (0.7 if night else 1))

    # ---------------- colonnade
    for sx in (-1, 1):
        for j, z in enumerate(PIER):
            s.put('tpier2' if j % 2 else 'tpier', sx * PX, 0, z, (j % 4) * PI / 2)
            s.cb(ROCK, sx * PX, CAP, z, 1.3, 1.2, 1.3, 0, skip='yY')
            if z in (-11, -5): continue
            on = (not night) or z in (-14, -2, 10)
            stand(s, sx * (PX - 1.3), 0, z + (0.55 if z in (-8, 4) else -0.55), 2.4 * (0.6 if night else 1), on)
        for a, b in BAYS:
            s.put('tarch' if b - a < 4 else 'tarch2', sx * PX, CAP + 0.05, (a + b) / 2, PI / 2)
        for z in (9, -16): stand(s, sx * 4.6, 0, z, 2.8 * (0.6 if night else 1), True, True)

    # ---------------- shrines along the aisles
    k = 0
    for sx in (-1, 1):
        for z in (-11, -5, 1, 7, 13):
            if sx > 0 and z == 1: continue
            with s.at(sx * 9.2, 0, z, -sx * PI / 2): shrine(s, k, 0.5 if night else 1.0)
            k += 1
        if not night:
            for z in (-12.5, -6.5, -3.5, 1, 7): s.key((sx * 9.4, 5.6, z), (sx * 6.5, 2.5, z + 1.5), COOL, 6, 80, rad=0.5, key=False)

    # ---------------- the apse: a low dais ringed with candles and lesser columns
    s.add(STONE.k(0.88), sculpt.cached('t_dais', dais), lit='lm')
    for sx in (-1, 1):
        for j, (x, z, y) in enumerate(((4.3, 16.9, 0.95), (7.0, 15.9, 0.45))):
            s.put('tpier', sx * x, y, z, 0, 0.85)
            s.cb(ROCK, sx * x, y + CAP * 0.85, z, 1.3, 10, 1.3, 0, skip='yY')
        candles(s, min(sx * 0.8, sx * 3.4), max(sx * 0.8, sx * 3.4), 0.44, 15.2, 15.8, 18, 1.4 * L)
        candles(s, min(sx * 4.0, sx * 6.0), max(sx * 4.0, sx * 6.0), 0.44, 15.1, 15.5, 10, 0.6 * L)
        stand(s, sx * 2.9, 0.95, 16.6, 2.0 * L, not night)

    # ---------------- the secret door
    with s.at(10.4, 0, 1, W_):
        out = [(-4, -0.5), (-2.05, -0.5)] + archpts(2.05, 2.4, 4.3)[1:-1] + [(2.05, -0.5), (4, -0.5), (4, 8), (-4, 8)]
        s.ext(ROCK, out, 0.8, z=-0.8)
        archring(s, STONE, 2.05, 2.4, 4.3, 0.5, 1.1, 13, 4)
        jambs(s, 2.05, 2.4, 5, 0.5, 1.1, 1)
        beyond(s)
        s.lamp(0, 3.2, -3.6, '#ffd8b0', 3.0, r=5, rad=0.4, key=False); s.lamp(0, 3.6, -1.6, '#ffd8b0', 1.2, r=4, rad=0.4, key=False)
        if not night: s.key((0.5, 5.5, 3.2), (0, 2, 0), '#ffe0c0', 5, 80, rad=0.4, key=False)
    with s.at(0.6, 0, 0), s.prop_part('gate', cast=False): gate_slab(s)

    # ---------------- dressing at the edges
    def stone(x, z, r, y=0.0, sy=1.0): s.put(f'crag{R.randrange(3)}', x, y, z, R.uniform(0, 6), (r, r * sy, r))
    def urn(x, y, z, h, kind=None): s.put(f'urn{R.randrange(3) if kind is None else kind}', x, y, z, R.uniform(0, 6), h, tint=R.choice(['#d8b8a0', '#c0a898', '#b0a090', '#e0c0a0']))
    for sx in (-1, 1):
        for z in (-17.6, -14, -8, -2, 4, 10, 15):
            if sx > 0 and z in (-2, 4): stone(sx * 10.6, z + (0.6 if z > 0 else -0.6), 0.5); continue
            stone(sx * 10.5, z + R.uniform(-0.5, 0.5), R.uniform(0.6, 1.0), -0.1, 1.2)
        for x in (4.5, 7.5, 9.8): stone(sx * x, -18.5, R.uniform(0.7, 1.2), -0.1)
        for z in (-11, -5, 7):
            urn(sx * 9.9, 0, z + 1.25, R.uniform(0.7, 1.0)); urn(sx * 10.1, 0, z - 1.2, R.uniform(0.45, 0.6), 2)
        urn(sx * 1.6, 0.95, 17.0, 1.1, 0); urn(sx * 5.4, 0.95, 16.8, 0.9, 1)
    for _ in range(50):
        sx = R.choice((-1, 1)); z = R.uniform(-17.5, 14.5)
        if sx > 0 and abs(z - 1) < 3: continue
        s.put(f'pebble{R.randrange(2)}', sx * R.uniform(9.8, 10.4), 0, z, R.uniform(0, 6), R.uniform(0.1, 0.25), lod=1, nocast=True)
    for _ in range(30):
        z = R.choice(PIER); sx = R.choice((-1, 1)); a = R.uniform(0, TAU)
        s.put(f'pebble{R.randrange(2)}', sx * PX + math.cos(a) * 1.1, 0, z + math.sin(a) * 1.1, R.uniform(0, 6), R.uniform(0.06, 0.13), lod=1, nocast=True)
    for _ in range(12): s.fdecal(R.choice(['dirt', 'stain']), R.uniform(-8, 8), R.uniform(-17, 13), R.uniform(2, 4), ry=R.uniform(0, 6), a=0.3)
    for sx in (-1, 1):
        for z in (9, -16): s.fdecal('scorch', sx * 4.6, z, 2.0, a=0.5)

    # ---------------- bedding for the night
    nf, nl = len(s['flames']), len(s.lights)
    with s.part('beds'):
        for i, k in enumerate(('bed1', 'bed2', 'bed3', 'bed4')): bed(s, k, i)
    if not night: s.hide('beds'); del s['flames'][nf:]; del s.lights[nl:]

    # ---------------- the broad light of the hall
    if not night:
        s.key((2.0, 7.5, -1), (0, 0, 4), '#ffe4cc', 16, 50, inner=20, rad=1.0)        # where the party gathers
        s.key((-1.5, 7.5, -12), (0, 0, -9), '#ffe0c4', 10, 45, inner=15, rad=1.0)
        s.key((0, 10, 7), (0, 7, 17), '#c4c8d4', 45, 75, inner=35, rad=1.0)        # the apse wall
        for sx in (-1, 1): s.key((sx * 3.5, 1.2, 15.6), (sx * 3, 9, 17.5), '#ffd8b0', 8, 80, rad=0.5, key=False)
        s.key((-3, 10.5, 12), (0, 0, 12), COOL, 14, 60, rad=1.0, key=False)
        for z in (-12, -2, 8): s.fill(0, 4, z, '#d0ccc8', 1.0, r=12)
    else:
        s.key((0, 8, -3), (0, 0, -5), '#ffdcc0', 6, 70, inner=30, rad=1.0)
        s.key((0, 10, 7), (0, 6, 17), COOL, 10, 70, rad=1.0)
        s.key((0, 7.5, -14), (0, 0, -13), '#a8b0e0', 6, 60, rad=1.0)
        for z in (-12, -2, 8): s.fill(0, 4, z, '#a0a8c8', 0.8, r=12)

    # ---------------- live lamps for the cast
    if not night:
        for i, z in enumerate((-14, -8, -2, 4, 10)): s.real(3.5 if i % 2 else -3.5, 3.6, z, '#ffd8b4', 14, 14, flick=True)
        s.real(0, 5, 6.5, '#ffe0c4', 22, 18); s.real(-4, 9, 8, '#a8b8d8', 14, 16); s.real(0, 6.5, -27, '#ffe0c0', 10, 12)
    else:
        for x in (-3, 3): s.real(x, 1.8, -4.8, '#ffd0a4', 7, 9, flick=True)
        s.real(0, 3.5, -12, '#b0b8e8', 6, 12); s.real(0, 3.5, -19, '#ffd0a4', 6, 10, flick=True); s.real(0, 6, 6, '#a8b8e0', 8, 16)


def stand(s, x, y, z, i, on=True, big=False):
    h = 2.6 if big else 2.8
    s.put('torch2' if big else 'torch', x, y, z, s.R.uniform(0, 6))
    if on:
        s.emit('fire', x, y + h - 0.02, z, 0.6 if big else 0.45, smoke=False)
        s.lamp(x, y + h + 0.35, z, FIRE, i, r=9, rad=0.12, near=0.6, flick=True)


def inspect_src():
    import inspect
    return ''.join(inspect.getsource(f) for f in (cavern, vault2, ramp, opening)) + str((CAP, PIER))
