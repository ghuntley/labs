# Lengths of track for the courses. Each runs from z=0 to z=-L and repeats seamlessly along z.
from tk import *
from sets.free import riviera
from sets.stray import villa, GOTH


def track(s, L, hw, vol, ahead=200):
    s.wrap = L; s['wrap'] = L; s['ahead'] = ahead
    s.L = dict(areas=[[-hw, -L, hw, 0]], blocks=[], marks={'start': [0, 0, 0]})
    s.vol = vol; s.walls = []; s.subdiv = 3.0


def run(s, mat, a, b, r, n=6, step=4.0):
    """A long pipe, split only along its length."""
    a, b = A(a), A(b); k = max(2, int(np.linalg.norm(b - a) / step) + 1)
    s.add(mat, tube(np.linspace(a, b, k), r, n, caps=False), lit='vl')


def sidewalls(s, hw, z0, z1, h, **k):
    """Both walls of a corridor running from z0 down to z1."""
    out = []
    for sd in (-1, 1):
        w = Wall(s, sd * hw, (z0 + z1) / 2, E_ if sd < 0 else W_, z0 - z1, h); w.skipped = False; w.holes = []; w.sd = sd
        s.dresswall(w, **k); s.walls.append(w); out.append(w)
    return out


def pnoise(x, z, L, f, seed=0, oct=4):
    """Noise that repeats every L along z."""
    a = A(z) / L * TAU; r = L / TAU * f
    return fbm(np.stack(np.broadcast_arrays(A(x) * f, np.cos(a) * r, np.sin(a) * r), -1), oct, seed)


def ridge(x, z, L, f, seed=0, oct=5):
    """Ridged multifractal, periodic along z, for eroded relief."""
    x, z = np.broadcast_arrays(A(x), A(z)); tot = 0 * x; amp = 0.5; w = 1.0 + 0 * x; norm_ = 0
    for o in range(oct):
        n = 1 - np.abs(pnoise(x, z, L, f, seed + o * 7, 1) * 2 - 1); n = n * n * w; w = np.clip(n * 2, 0, 1)
        tot = tot + n * amp; norm_ += amp; amp *= 0.5; f *= 2.1
    return tot / norm_


def land(s, mat, xs, L, nz, f, col=None, lmk=1.0, uvk=1.0, steep=None, cut=0.8):
    """Terrain over the given x samples, with normals that carry across the seam. `steep` covers the cliffs."""
    xs = A(xs); zs = np.linspace(0, -L, nz + 1); X, Z = np.meshgrid(xs, zs); Y = f(X, Z) + 0 * X
    e = 0.5; dx = (f(X + e, Z) - f(X - e, Z)) / (2 * e); dz = (f(X, Z + e) - f(X, Z - e)) / (2 * e)
    N = norm(np.stack([-dx, np.ones_like(X), -dz], -1))
    m = grid(np.stack([X, Y, Z], -1), np.stack([X, -Z], -1) * uvk, N)
    if col is not None: m.C = np.asarray(col(m.P[:, 0], m.P[:, 1], m.P[:, 2], m.N))
    with s.mode(lmk=lmk):
        if steep is None: s.add(mat, m, lit='lm')
        else:
            hi = m.N[m.I][:, :, 1].mean(1) < cut
            s.add(mat, Mesh(m.P, m.N, m.UV, m.I[~hi], m.C), lit='lm')
            # cliffs take their texture from the side
            s.add(steep, Mesh(m.P, m.N, np.c_[(m.P[:, 0] + m.P[:, 2]) * 0.7, m.P[:, 1] + m.P[:, 0] * 0.3] * uvk, m.I[hi], m.C), lit='lm')
    return lambda x, z: float(f(np.array(float(x)), np.array(float(z))))


def spread(a, b, n, k=1.6, c=0.0):
    """Samples packed densely around c."""
    t = np.linspace(-1, 1, n + 1); u = np.sign(t) * np.abs(t) ** k
    return np.where(u < 0, c + u * (c - a), c + u * (b - c))


# ------------------------------------------------------------------ Straylight corridors
@world('t_stray')
def t_stray(s):
    R = s.R; L = 160; hw = 5.6; H = 5.2
    track(s, L, 4, (-5.4, 0, -L, 5.4, 5, 0), 150)
    s.hall(7, 0.5); s.volcell = 1.5; s.maxkeys = 64; s.h = H; s.spp = 96
    villa(s, fog=('#0c0806', 0.016, 1.0), vol=dict(d=0.012, far=60), refl=0, reflK=0.5, grade=dict(bloom=0.08, contrast=1.08, vig=0.5))
    s.xk = 0.85
    wd = wood('#2e1e14'); gd = gold('#a08040', 0.4)

    def portal(z, mat, h=6.5, w=11.2):
        # a heavy frame closing the joint between two stretches
        for sd in (-1, 1): s.box(mat, sd * 4.75, 0, z - 0.5, sd * w / 2 + sd * 4, 9, z + 0.5, 0.03, skip='y')
        s.box(mat, -4.75, 4.3, z - 0.5, 4.75, 9, z + 0.5, 0.03)
        for sd in (-1, 1):
            s.ext(mat, [(sd * 4.75, 4.3), (sd * 3.4, 4.3), (sd * 4.2, 4.05), (sd * 4.6, 3.6), (sd * 4.75, 3.0)], 1.0, z=z - 0.5)
            s.box(gd, sd * 4.72, 0, z + 0.5, sd * 4.85, 4.4, z + 0.54, 0.01)
        s.box(gd, -4.85, 4.3, z + 0.5, 4.85, 4.42, z + 0.54, 0.01)

    # 1. the long gallery
    z0, z1 = 0, -40
    s.floor(Mat('parquet', '#a08070'), -hw, z1, hw, z0); s.ceil(Mat('coffer', '#3e2c22'), -hw, z1, hw, z0, H)
    s.carpet(0, -20, 5.2, 40, '#6a1c1c', 'carpet', '#a08040')
    i = 0
    for w in sidewalls(s, hw, z0, z1, H, wall=cloth('#6a2a24', 'damask'), wains=(Mat('dpanels'), 1.3), trimc=wd, skirt='skirt2', crown='crown2'):
        with w:
            for j, x in enumerate(w.slots(4.8, 1.0)):
                i += 1; t = (j + (2 if w.sd > 0 else 0)) % 5
                if t == 0: s.pic(GOTH[i % 10], x, 2.8, 2.0, light=3); s.against('console', x); s.put('candelabra', x, 0.95, 0.3)
                elif t == 1: s.put('vitrine', x, 0, 0.4); s.banner('art10', x, 4.6, 2.6, 2.2, 0.06); s.key((x, 4.8, 1.6), (x, 1, 0.4), 3000, 4, 60)
                elif t == 2: s.door(x, 1.8, 3.2, Mat('walnut'), wd, double=True); s.sconce(x - 1.5, 2.6, 2600, 4); s.sconce(x + 1.5, 2.6, 2600, 4)
                elif t == 3: s.against('gcommode', x); s.pic(GOTH[(i + 4) % 10], x, 2.9, 1.8, light=3); s.put('armor', x - 1.4, 0, 0.4); s.put('armor', x + 1.4, 0, 0.4)
                else: s.against('gcab', x); s.put('urn', x + 1.5, 0, 0.4)
                if j: s.pilaster(wd, x - 2.4, H, 0.3, 0.12, gd)
    for z in range(-5, -40, -10): s.chandelier('chand2', 0, z, H, 2700, 7, 0.1, sc=1.3)
    for z in range(0, -40, -5): s.box(wd, -hw, H - 0.3, z - 0.2, hw, H, z + 0.2, 0.02, skip='YxX')

    # 2. marble colonnade under a vault
    z0, z1 = -40, -80; mb = Mat('marble', '#d8d4cc', mode='std'); cw = 8.5
    portal(z0, mb)
    s.floor(Mat('bmarble'), -cw, z1, cw, z0)
    for sd in (-1, 1): s.floor(Mat('marble', '#c8c0b0'), min(sd * 3.6, sd * 4.0), z1, max(sd * 3.6, sd * 4.0), z0, 0.006)
    s.vault(Mat('plaster', '#b8b0a0'), -cw, cw, z1, z0, 5.5, 3.2)
    for w in sidewalls(s, cw, z0, z1, 5.5, wall=Mat('ashlar', '#b0a898'), trimc=mb, skirt='skirt2', crown='crown2'):
        with w:
            for j, x in enumerate(w.slots(5, 0.0)):
                if j % 2: s.put('statue', x, 0.6, 0.9, 0, 1.3, far=1); s.cb(mb, x, 0, 0.9, 1.8, 0.6, 1.7, 0.03); s.key((x, 5, 3), (x, 1.8, 0.9), '#c0d0ff', 6, 45, vol=0.8)
                else: s.lancet(x, 1.0, 1.8, 2.6, e=1.0, i=5, c='#8090ff')
    for j in range(8):
        z = z0 - 2.5 - j * 5
        for sd in (-1, 1): s.column(mb, sd * 5.4, z, 0.35, 5.5, kind='classic', n=16)
        s.vaultrib(mb, 0, z, cw, 3.2, 5.5, 0.18, sq=True)
        if j % 2 == 0: s.chandelier('chand', 0, z - 2.5, 8.6, '#d0dcff', 8, 2.6, sc=1.6)
    for sd in (-1, 1): s.box(mb, sd * 5.4 - 0.5, 5.5, z1, sd * 5.4 + 0.5, 6.3, z0, 0.03)

    # 3. the library
    z0, z1 = -80, -120
    portal(z0, wd)
    s.floor(Mat('carpetpat', '#2c3c58'), -hw, z1, hw, z0); s.ceil(Mat('dplanks', '#4a3428', mode='std'), -hw, z1, hw, z0, 6)
    for w in sidewalls(s, hw, z0, z1, 6, wall=Mat('dpanels'), trimc=wd, crown='crown2'):
        with w:
            for j, x in enumerate(w.slots(5, 0.0)):
                if j == 3 + (w.sd > 0):
                    s.fire_in(x, 0.3, 0, 8)
                    s.pic('art3', x, 3.0, 2.0, light=2)
                else:
                    s.bookwall(x - 2.4, x + 2.4, 5.4, 0.4, real=0.1)
                    if j % 3 == 1: s.put('libladder', x + 0.8, 0, 0.4)
                    if j % 3 == 0: s.put('orb', x - 1.2, 0, 0.75)
            run(s, brass(), (-w.half, 3.2, 0.5), (w.half, 3.2, 0.5), 0.025)
    s.beams(wd, -hw, z1, hw, z0, 6, 2.5, 0.3, 0.4)
    for j, z in enumerate(range(-84, -120, -8)):
        s.pendant(0, 4.5, z, 6, '#ffd090' if j % 2 else 2400, 9, 0.4, kind='globe')
        s.rug(f'rug{j % 4}', 0, z, 4.5, 6.5, c='#c0b0a0')

    # 4. where the villa gives way to bare hull and hoarded crates
    z0, z1 = -120, -160
    portal(z0, Mat('hull2', '#5a5c60'))
    s.floor(Mat('polish', '#6a6c70', r=0.3), -hw - 1, z1, hw + 1, z0); s.ceil(Mat('hull2', '#4a4c50'), -hw - 1, z1, hw + 1, z0, 5.5)
    for w in sidewalls(s, hw + 1, z0, z1, 5.5, wall=Mat('hull', '#7a7c80'), wains=(Mat('concrete', '#6a6c70'), 1.5), trimc=iron()):
        with w:
            for q, (pm, pr) in enumerate(((steel('#8a8478'), 0.12), (enamel('#6a2a20'), 0.08), (metal('#b87333', 0.35), 0.07), (enamel('#4a5a50'), 0.1))):
                run(s, pm, (-w.half, 4.6, 0.25 + q * 0.28), (w.half, 4.6, 0.25 + q * 0.28), pr, 8)
            for x in np.arange(-w.half + 2.5, w.half, 5): s.box(iron(), x - 0.05, 4.42, 0, x + 0.05, 4.48, 1.3, 0)
            for j, x in enumerate(w.slots(5, 0.0)):
                s.ibeam((x + 2.4, 0, 0.2), (x + 2.4, 5.5, 0.2), 0.4)
                t = (j + (w.sd > 0)) % 4
                if t == 0: s.sconce(x, 3.6, '#ffb050', 7, 'bulk'); s.crates(x, 0.8, 4, ('cargo', 'cargo2', 'cargo4', 'crate'))
                elif t == 1: s.door(x, 2.4, 3.0, steel('#70767e'), iron(), 'slide', light='#40ff80', double=True)
                elif t == 2: s.put('rugpile', x - 0.8, 0, 0.6); s.put('chest', x + 1.2, 0, 0.5, 0.3, 1.3); s.sconce(x, 3.6, '#80b0ff', 6, 'bulk')
                else: s.wallpanel('breakers', x, 1.8, 1.6, 1.6); s.greebles(x - 2, x + 2, 0.4, 4, 10, dmax=0.2)
    for z in range(-122, -160, -5):
        s.ibeam((-hw - 1, 5.2, z), (hw + 1, 5.2, z), 0.5)
        if z % 2 == 0: s.plight(0, 5.5, z - 2.5, 3, 0.4, '#ffd0a0', 10, 5)
    for z in range(-121, -160, -3):
        for sd in (-1, 1): s.box(paint('#c8a020', 0.7), sd * 4.4 - 0.08, 0, z - 1.5, sd * 4.4 + 0.08, 0.006, z, 0)
    for _ in range(10): s.fdecal(R.choice(['oil', 'stain', 'crack0']), R.uniform(-4, 4), R.uniform(-158, -122), R.uniform(1.5, 3), ry=R.uniform(0, 6), a=0.6)
    portal(z1, wd)

    for z in (-20, -60, -100, -140): s.probe(0, 2, z, (-hw, 0, z - 20, hw, 5.5, z + 20))
    s.cams(((0, 2.6, -2), (0, 1.5, -40)))


# ------------------------------------------------------------------ Freeside by night
@world('t_road')
def t_road(s):
    R = s.R; L = 240; hw = 7.2
    track(s, L, 6, (-10, 0, -L, 10, 8, 0), 280)
    s.outdoor(4, s.vol, 0.8, 2.5); s.maxkeys = 80; s.spp = 80; s.emitreach = 6
    s.spindle(True, i=0.3); s.meta['look']['sky']['p'] = [1, 1, 0.7, 0]; s.sun((0.3, 1, 0.2), '#8090ff', 0.5)
    s.mood('night', wet=0.35, refl=0, reflK=0.6, fog=('#121830', 0.0075, 1.0), rim=['#8090ff', 0.2], facade=[0.5, 0.5, 0.6, 1], grime=0.1, wear=0.3, vol=dict(d=0.008, far=80),
           grade=dict(bloom=0.08, streak=0.3, sat=1.05))
    s.floor(Mat('asphalt', '#8a8c94'), -hw, -L, hw, 0)
    line = Mat('plain', '#8a8a86', 0.6, 0)
    for z in range(0, -L, -8): s.floor(line, -0.1, z - 4, 0.1, z, 0.004, lit='lm')
    for sd in (-1, 1):
        s.floor(line, min(sd * 6.6, sd * 6.75), -L, max(sd * 6.6, sd * 6.75), 0, 0.004, lit='lm')
        s.box(Mat('travertine', '#d0c8bc', mode='wet'), min(sd * hw, sd * 11), 0, -L, max(sd * hw, sd * 11), 0.14, 0, 0, skip='y')
        s.box(lampglow('#60c0ff', 1.5), min(sd * hw, sd * (hw + 0.02)), 0.04, -L, max(sd * (hw - 0.01), sd * hw), 0.08, 0, 0)
    for z in (-60, -180):
        for x in np.arange(-6, 6, 1.2): s.floor(line, x, z - 3, x + 0.6, z, 0.004, lit='lm')
    for _ in range(14): s.fdecal(R.choice(['crack0', 'crack1', 'oil']), R.uniform(-6, 6), R.uniform(-236, -4), R.uniform(1, 2.5), ry=R.uniform(0, 6), a=0.5)

    names = [('EMERGENCY', '#30ffb0', 'bar', 'door'), ('PARADISE', '#ff40a0', 'club', 'door'), ('DESIDERATA', '#ffc040', None, 'stairs'), ('HI-LO', '#60c0ff', 'bar', 'shop'),
             ('LE MONDE', '#ffd080', 'lounge', 'shop'), ('CAFÉ', '#ff70b0', 'coffee', 'shop'), ('BIJOUX', '#c060ff', 'boutique', 'shop'), ('CRICKETEER', '#ff8030', 'bar', 'shop')]
    i = 0
    # the avenue
    for sd in (-1, 1):
        for j in range(10):
            z = -6 - j * 12; i += 1; nm, nc, room, kind = names[(i * 3) % 8]
            with s.at(0, 0.14, 0): riviera(s, sd * 11, z, W_ if sd > 0 else E_, 12, R.uniform(8.5, 14), i, 1.0, nm if i % 2 else None, nc, room, True, kind if i % 2 else 'shop')
        for j in range(10):
            z = -j * 12 - (3 if sd > 0 else 9)
            s.put('streetlamp', sd * 7.7, 0.14, z, 0, 1.1, light=1.6); s.halo((sd * 7.7, 4.4, z), '#ffc080', 2.2, 0.5)
            if j % 2: s.put('palm', sd * 8.6, 0.14, z - 5, j, 0.75)
            else: s.put('cafetable', sd * 9.4, 0.14, z - 5, 0, 0.9); s.put('cafechair', sd * 9.4, 0.14, z - 4.3, PI, far=1); s.put('cafechair', sd * 9.4, 0.14, z - 5.7, 0, far=1)
    for z in (-20, -50, -80, -105): s.stringlights((-11, 7, z), (11, 7, z - 6), 24, 1.2, 2400, 5, 8)
    # a footbridge over the avenue
    with s.at(0, 0, -66):
        tr = Mat('travertine', '#e0d8cc'); s.box(tr, -11, 6.2, -1.5, 11, 6.8, 1.5, 0.04)
        for o in (-1.4, 1.4):
            run(s, iron(), (-11, 7.8, o), (11, 7.8, o), 0.04); run(s, iron(), (-11, 7.3, o), (11, 7.3, o), 0.025)
            for x in np.arange(-10.5, 11, 1.5): s.box(iron(), x - 0.03, 6.8, o - 0.03, x + 0.03, 7.8, o + 0.03, 0, skip='yY')
        s.ceil(lampglow('#ffd8a0', 2.5), -8, -0.3, 8, 0.3, 6.19); s.wash((0, 6.1, 0), 14, 1, (0, -1, 0), 2800, 14)

    # parkland and lakeside
    f = lambda x, z: np.clip((np.abs(x) - 14) / 60, 0, 1) ** 1.5 * 14 + (pnoise(x, z, L, 0.03, 3) - 0.5) * 6 * np.clip((np.abs(x) - 12) / 20, 0, 1) - 0.1 \
        - 3.0 * np.exp(-(((x + 45) / 22) ** 2 + ((z + 180) / 40) ** 2))
    H_ = land(s, Mat('grass', '#a0b090', sc=2), spread(-160, 160, 64, 1.5), L, 60, f, lambda x, y, z, n: lawn(f=0.05)(x, y, z), lmk=0.15)
    s.sea(-80, -235, -14, -125, -1.2, '#0a1820', 0.25, 1.0)
    for sd in (-1, 1):
        for j in range(10):
            z = -126 - j * 12
            s.put('streetlamp', sd * 7.8, 0.14, z, 0, 1.1, light=1.6); s.halo((sd * 7.8, 4.4, z), '#ffc080', 2.2, 0.5)
            s.put('hedge', sd * 10.6, 0.1, z - 6, PI / 2, 1.2)
            if j % 3 == 0: s.put('parkbench', sd * 9.6, 0.14, z - 3, W_ if sd > 0 else E_)
            s.put(R.choice(['bougain', 'bush3', 'bush2']), sd * 12, 0, z - 1, j, 1.3, lit='p')
    s.trees(['tree', 'tree2', 'tree3', 'palm', 'cypress', 'blossomtree'], 14, -238, 34, -122, 22, (0.9, 1.4), f=H_, gap=6, lit='p')
    s.trees(['tree', 'tree2', 'tree3', 'cypress'], 34, -238, 60, -122, 16, (1.0, 1.5), f=H_, gap=6, lit='p', far=1)
    s.trees(['palm', 'tree', 'cypress'], -24, -238, -13, -122, 10, (0.9, 1.3), f=H_, gap=6, lit='p')
    s.trees(['fartree', 'cypress', 'fartree'], 60, -238, 150, -2, 60, (1.4, 2.4), f=H_, gap=8, lit='p', nocast=True, far=1)
    s.trees(['fartree', 'cypress'], -150, -238, -75, -2, 50, (1.4, 2.4), f=H_, gap=8, lit='p', nocast=True, far=1)
    s.trees(['fartree'], 24, -118, 60, -2, 16, (1.4, 2.2), f=H_, gap=8, lit='p', nocast=True); s.trees(['fartree'], -60, -118, -24, -2, 16, (1.4, 2.2), f=H_, gap=8, lit='p', nocast=True)
    s.trees(['villa'], 40, -236, 130, -4, 14, (1.0, 1.6), f=H_, gap=18, lit='p', nocast=True)
    s.trees(['villa'], -130, -236, -80, -4, 8, (1.0, 1.6), f=H_, gap=18, lit='p', nocast=True)
    s.put('casino2', -100, H_(-100, -180) - 1, -180, 0, 1.2, nocast=True); s.put('casino', 95, H_(95, -60) - 1, -60, 0.3, 1.2, nocast=True)
    s.put('barge', -45, -1.2, -175, 0.6, 1.0, nocast=True)
    for (x, z) in ((16, -140), (18, -200), (-16, -160), (-17, -215), (22, -170)):
        s.key((x - 1, 0.3, z + 1), (x + 1, 8, z), R.choice(['#ff60b0', '#40e0c0', '#ffc060']), 14, 50, vol=1.0)
    # gateway arch where the park meets the avenue
    tr = Mat('travertine', '#e0d8cc')
    with s.at(0, 0, -121):
        s.archway(tr, 0, 15, 5.5, 1.6, 1.6, top=15)
        s.box(tr, -9.4, 15, -1, 9.4, 15.6, 1, 0.05)
        for sd in (-1, 1): s.key((sd * 8.3, 0.3, 3), (sd * 8.3, 10, 0.8), '#ffc080', 16, 40); s.box(lampglow('#ff60b0', 3), sd * 7.5 - 0.05, 0, 0.8, sd * 7.5 + 0.05, 5.5, 0.9, 0)
    s.probe(0, 2, -60, (-11, 0, -120, 11, 16, 0)); s.probe(0, 2, -180)
    s.cams(((0, 2.4, -2), (0, 1.5, -40)))


# ------------------------------------------------------------------ the axis of the spindle
@world('t_axis')
def t_axis(s):
    R = s.R; L = 96; r = 9.5
    track(s, L, 5, (-8, -8, -L, 8, 8, 0), 220)
    s.hall(6, 0.8); s.volcell = 2.5; s.maxkeys = 48; s.spp = 96; s.autolight = False; s.xh = 99
    s.mood('tech', env='studio', fog=('#1a2028', 0.014, 1.0), vol=dict(d=0.01, far=80), wear=0.5, grime=0.25, ground=-100, rim=['#c0d8ff', 0.2], grade=dict(bloom=0.08, contrast=1.08, sat=0.9))
    s.xk = 0.8
    # fluted lunar concrete
    nf = 48; per = 6; a = np.linspace(0, TAU, nf * per + 1)
    ph = (a / TAU * nf) % 1.0; groove = np.sqrt(np.clip(1 - ((ph - 0.5) / 0.42) ** 2, 0, 1))
    rr = r + groove * 0.28
    con = Mat('concrete', '#a8acb0', sc=1.5)
    def shell(z0, z1, rad=0.0, mat=con):
        Z, _ = np.meshgrid(np.linspace(z0, z1, 3), a, indexing='ij')
        P = np.stack([np.cos(a) * (rr + rad) + 0 * Z, np.sin(a) * (rr + rad) + 0 * Z, Z], -1)
        U, V = np.meshgrid(a * r, np.linspace(z0, z1, 3))
        s.add(mat, grid(P, np.stack([U, -V], -1)), lit='lm')
    ring = lambda mat, prof, n=56: s.add(mat, lathe(prof, n, inside=True, angle=30), Rx(PI / 2))
    for b in range(4):
        z0 = -b * 24; z1 = z0 - 24
        shell(z0, z1 + 4)
        # a service collar every 24 m
        dk = Mat('hull2', '#50545c', sc=1.5); cc = Mat('boardform', '#8a8e94', sc=1.5)
        ring(cc, [(r + 0.4, z1 + 4), (r - 0.5, z1 + 3.8), (r - 0.6, z1 + 3.6), (r - 0.6, z1 + 3.0), (r + 0.6, z1 + 2.8), (r + 0.6, z1 + 1.2), (r - 0.6, z1 + 1.0), (r - 0.6, z1 + 0.4), (r - 0.5, z1 + 0.2), (r + 0.4, z1)])
        ring(dk, [(r + 0.55, z1 + 2.8), (r + 0.55, z1 + 1.2)])
        col = ['#ffb060', '#60c0ff', '#ff5040', '#60ffb0'][b]
        for k in range(8):
            an = k * TAU / 8 + b * 0.3
            with s.at(m=Rz(an) @ T(r + 0.5, 0, z1 + 2)):
                s.box(dk, -0.5, -0.8, -0.6, 0.1, 0.8, 0.6, 0.04)
                s.box(lampglow(col, 5), -0.53, -0.6, -0.08, -0.5, 0.6, 0.08, 0)
                if k % 2: s.box(M('hazard'), -0.52, -0.75, 0.3, -0.5, 0.75, 0.55, 0)
            if k % 2 == 0: s.lamp(math.cos(an) * (r - 1), math.sin(an) * (r - 1), z1 + 2, col, 10, r=12)
        # rings of white neon
        for k in range(5):
            z = z0 - 2 - k * 4
            ring(steel('#70747a'), [(r + 0.05, z - 0.15), (r - 0.12, z - 0.1), (r - 0.12, z + 0.1), (r + 0.05, z + 0.15)])
            s.add(lampglow('#f0f6ff', 6), torus(r - 0.2, 0.06, 56, 4), T(0, 0, z) @ Rx(PI / 2))
            for q in range(6):
                a0, a1 = q * TAU / 6, (q + 1) * TAU / 6; q0 = r - 0.6
                s.strip((math.cos(a0) * q0, math.sin(a0) * q0, z), (math.cos(a1) * q0, math.sin(a1) * q0, z), '#e8f0ff', 3.2 * LK, rng=16, key=(q == (k % 6)), vol=0.5)
    # guide rails and conduits running the length
    for k in range(4):
        an = k * TAU / 4 + TAU / 8
        with s.at(m=Rz(an) @ T(r - 0.35, 0, 0)):
            s.box(steel('#60646a'), -0.12, -0.2, -L, 0.12, 0.2, 0, 0.02)
            for o in (0.6, 0.85): run(s, enamel('#8a6a30') if o > 0.7 else steel('#8a8c90'), (0.15, o, 0), (0.15, o, -L), 0.1, 8)
            for z in range(-4, -L, -8):
                s.box(iron(), -0.1, -0.3, z - 0.1, 0.5, 1.0, z + 0.1, 0.02)
                s.box(lampglow('#ff4020', 6), -0.16, -0.06, z - 0.06, -0.12, 0.06, z + 0.06, 0)
    for z in (-12, -60): s.probe(0, 0, z, (-r, -r, z - 48, r, r, z + 48))
    s.cams(((0, 0, -1), (0, 0, -40)))


# ------------------------------------------------------------------ Siberia by moonlight
@world('t_siberia')
def t_siberia(s):
    R = s.R; L = 800
    track(s, L, 30, (-60, 0, -L, 60, 60, 0), 1200)
    s.outdoor(0.8, s.vol, 6, 15); s.spp = 48; s.autolight = False; s.xh = 99; s.env['bounces'] = 2; s.maxkeys = 16
    moon = (-0.6, 0.36, -0.7)
    s.hdri('night', 0.35, face=moon, tint='#8098d8', sat=0.6, showk=0.45); s.sun(moon, '#a8c0ff', 2.2, 0.01); s.xk = 0.42
    s.mood('night', fog=('#1a2440', 0.0022, 1.0), skyFog=0.8, refl=0, reflK=1.0, grime=0, wear=0.3, ground=-50, rim=['#a0b8ff', 0.25],
           vol=dict(d=0.0022, far=300, h=0.04, y=0, sun=1.0), grade=dict(bloom=0.08, sat=0.8, contrast=1.1, gain=[0.92, 0.98, 1.1], streak=0.2))
    river = lambda z: 55 * np.sin(z / L * TAU) + 18 * np.sin(z / L * TAU * 3 + 1)
    trib = lambda z: river(z) + 150 + 60 * np.sin(z / L * TAU * 2)
    def f(x, z):
        d = np.abs(x - river(z)); d2 = np.abs(x - trib(z))
        bank = np.clip((d - 14) / 30, 0, 1); bank2 = np.clip((d2 - 6) / 20, 0, 1)
        hills = (pnoise(x, z, L, 0.008, 1) - 0.35) * 30 + (pnoise(x, z, L, 0.04, 5, 3) - 0.5) * 4
        ax = np.abs(x)
        near = np.clip(hills, 0, 9) * np.clip(ax / 60, 0.4, 1)
        far_ = np.clip((ax - 160) / 400, 0, 1)
        mtn = far_ ** 1.4 * (60 + 260 * ridge(x, z, L, 0.004, 9))
        h = 1.5 + near + mtn
        k = np.minimum(bank, bank2); k = k * k * (3 - 2 * k)
        return -3 + (h + 3) * k
    def col(x, y, z, n):
        forest = np.clip((pnoise(x, z, L, 0.012, 21, 2) - 0.43) * 5, 0, 1)[:, None] * np.clip((130 - y) / 30, 0, 1)[:, None]
        c = A((1, 1, 1.05)) * (1 - forest * 0.6) + A((0.1, 0.14, 0.16)) * forest * 0.6
        return c * (0.85 + 0.3 * pnoise(x, z, L, 0.05, 4, 2))[:, None]
    H_ = land(s, Mat('snow', '#c8d0e0', sc=3), spread(-700, 700, 140, 1.7), L, 140, f, col, steep=Mat('cliff', '#8890a0', sc=4), cut=0.72)
    s.sea(-400, -L, 400, 0, 0, '#0a1018', 0.35, 0.5)
    # taiga
    n = 0
    for _ in range(9000):
        if n > 1500: break
        x = R.choice([-1, 1]) * (R.random() ** 1.5) * 380; z = R.uniform(-L, 0)
        if pnoise(x, z, L, 0.012, 21, 2) < 0.46: continue
        y = H_(x, z)
        if y < 1.2 or y > 110: continue
        k = R.uniform(0.7, 1.5) * (1.3 if abs(x) > 200 else 1)
        if abs(x) < 30: k = min(k, 0.9)
        s.put(R.choice(['c_fir', 'c_fir2']) if abs(x) < 110 else 'c_fir3', x, y - 0.3, z, R.uniform(0, 6), k, lit='p', lod=1 if n % 3 == 0 else 0, thin=3); n += 1
    for _ in range(40):
        x = R.uniform(-250, 250); z = R.uniform(-L, 0); y = H_(x, z)
        if y > 0.5: s.put(R.choice(['c_outcrop', 'c_outcrop2']), x, y - 0.5, z, R.uniform(0, 6), R.uniform(0.4, 1.1), tint='#8090a8', lit='p')
    # a power line and an outpost
    st = steel('#40444c')
    for j in range(8):
        z = -50 - j * 100; x = -120; y = H_(x, z)
        s.truss((x, y - 1, z), (x, y + 28, z), 3, st, 0.15); s.box(st, x - 7, y + 24, z - 0.3, x + 7, y + 24.6, z + 0.3, 0)
        s.ball(Mat('plain', '#ff2010', e=10, mode='pulse', x=0.3, z=1.0), x, y + 29, z, 0.6, 6)
        y2 = H_(x, z - 100)
        for o in (-6, 6): s.cable(iron(), (x + o, y + 24, z), (x + o, y2 + 24, z - 100), 6, 0.08, 8)
    cc = Mat('concrete', '#70747c', sc=3)
    for (x, z) in ((90, -300), (-75, -620)):
        y = H_(x, z)
        for q in range(5):
            bx, bz = x + R.uniform(-20, 20), z + R.uniform(-25, 25); by = H_(bx, bz); h = R.uniform(5, 10)
            s.cb(cc, bx, by - 3, bz, 10, h + 3, 16, 0); s.cb(Mat('snow'), bx, by + h, bz, 10.4, 0.5, 16.4, 0)
            s.cb(lampglow('#ffb060', 4), bx, by + h * 0.5, bz, 10.2, 1.0, 12, 0)
        s.lamp(x, y + 14, z, '#ffb060', 400, r=50, rad=3)
        s.halo((x, y + 8, z), '#ffb060', 30, 0.4)
    s.probe(0, 30, -400)
    s.cams(((0, 32, -10), (0, 28, -100)))


# ------------------------------------------------------------------ the silver beach
@world('t_beach')
def t_beach(s):
    R = s.R; L = 800
    track(s, L, 30, (-60, 0, -L, 60, 60, 0), 1200)
    s.outdoor(0.8, s.vol, 6, 15); s.spp = 48; s.autolight = False; s.xh = 99; s.env['bounces'] = 2
    sun = (-0.6, 0.4, -0.7)
    s.hdri('heavy', 0.9, face=sun, sun=False, sat=0.25, showk=0.75); s.sun(sun, '#e0e4ec', 2.6, 0.04); s.xk = 0.85
    s.mood('day', env='overcast', refl=0, reflK=0.9, grime=0.2, wear=0.8, skyFog=0.9, vol=dict(d=0.0018, far=300, h=0.02, y=0),
           grade=dict(sat=0.5, bloom=0.06, contrast=1.08, vig=0.4, grain=0.03))
    s.fog('#a0a4aa', 0.0019, 0.92)
    shore = lambda z: 10 + 22 * np.sin(z / L * TAU) + 7 * np.sin(z / L * TAU * 4 + 2)
    def f(x, z):
        d = x - shore(z)
        h = np.where(d < 0, np.maximum(d * 0.1, -12), np.minimum(d, 90) * 0.06)
        e = np.clip((d - 50) / 60, 0, 1)
        dunes = (ridge(x * 1.0, z, L, 0.014, 3, 4) - 0.2) * 16 * e
        g = np.clip((d - 180) / 350, 0, 1)
        return h + dunes + g ** 1.3 * (30 + 150 * ridge(x, z, L, 0.005, 12)) + (pnoise(x, z, L, 0.08, 7, 2) - 0.5) * 0.8 * np.clip(d / 20, 0, 1)
    def col(x, y, z, n):
        d = x - shore(z); wet = np.clip(1 - d / 12, 0, 1)
        v = (1 - wet * 0.45) * (0.85 + 0.3 * pnoise(x, z, L, 0.03, 4, 3))
        v = v * (1 - np.clip((d - 150) / 200, 0, 1) * 0.4)
        # marram on the dunes
        g = (np.clip((pnoise(x, z, L, 0.03, 8, 3) - 0.45) * 5, 0, 1) * np.clip((d - 50) / 20, 0, 1))[:, None] * 0.7
        return v[:, None] * (1 - g) + v[:, None] * A((0.55, 0.58, 0.45)) * g
    H_ = land(s, Mat('sand', '#9a9aa0', sc=3), spread(-120, 700, 120, 1.5, 40), L, 140, f, col, steep=Mat('cliff', '#808084', sc=4), cut=0.7)
    s.sea(-2500, -L, 150, 0, 0, '#1c2228', 0.5, 0.4, 0.1)
    # sea stacks standing in groups
    for (dx, z0, k) in ((70, -90, 0.8), (150, -230, 1.3), (60, -470, 0.7), (220, -560, 1.6), (110, -700, 1.0)):
        x0 = float(shore(z0)) - dx
        s.put(R.choice(['c_stack', 'c_stack3']), x0, 0, z0, R.uniform(0, 6), k, tint='#a0a0a8', lit='p')
        for _ in range(4): s.put(R.choice(['c_stack2', 'c_outcrop2']), x0 + R.uniform(-25, 25) * k, -1, z0 + R.uniform(-30, 30) * k, R.uniform(0, 6), k * R.uniform(0.3, 0.8), tint='#a0a0a8', lit='p')
    for _ in range(14):
        z0 = R.uniform(-L, 0); x0 = float(shore(z0)) + R.uniform(25, 300)
        if abs(z0 + 400) < 30 and x0 - float(shore(z0)) < 90: continue
        for _ in range(4):
            x, z = x0 + R.uniform(-12, 12), z0 + R.uniform(-12, 12)
            s.put(R.choice(['c_outcrop', 'c_outcrop2']), x, H_(x, z) - 0.5, z, R.uniform(0, 6), R.uniform(0.4, 1.3), tint='#a0a0a8', lit='p')
    for _ in range(40):
        z = R.uniform(-L, 0); x = float(shore(z)) + R.uniform(10, 45)
        s.put(R.choice(['c_log', 'c_log2']), x, H_(x, z), z, R.uniform(0, 6), R.uniform(0.6, 1.2), lit='p', lod=1, thin=2)
    for _ in range(500):
        x, z = R.uniform(60, 200), R.uniform(-L, 0)
        if x - float(shore(z)) > 55: s.put('dunepatch', x, H_(x, z) - 0.1, z, R.uniform(0, 6), R.uniform(2, 3.5), lod=1, nocast=True, thin=4)
    # the bunker with its fire
    z = -400; x = float(shore(z)) + 55; y = H_(x, z); cc = Mat('boardform', '#7a7a78', sc=2)
    with s.at(x, y, z, W_ + 0.5, sc=1.8):
        s.box(cc, -4, -2, -3, 4, 2.8, 3, 0.05); s.box(Mat('concrete', '#666664'), -4.4, 2.8, -3.4, 4.4, 3.3, 3.4, 0.06)
        s.quad(lampglow('#ff7020', 5), (-0.85, 0, 3.02), (1.7, 0, 0), (0, 2.15, 0)); s.quad(lampglow('#ff8030', 5), (1.5, 1.6, 3.02), (1.5, 0, 0), (0, 0.3, 0))
        s.lamp(0, 1.5, 5, '#ff8030', 60, r=20); s.halo((0, 1.2, 4), '#ff8030', 14, 0.6)
    # groynes and a broken pier
    wd = Mat('bark', '#5a5650', sc=2)
    for z0 in (-150, -620):
        x0 = float(shore(z0))
        for i in range(24):
            if R.random() < 0.2: continue
            x = x0 + 10 - i * 2.5; s.rod(wd, (x, -6, z0), (x + R.uniform(-0.3, 0.3), R.uniform(1, 3.5), z0), 0.35, 6, 0.28)
    z0 = -280; x0 = float(shore(z0))
    for i in range(14):
        x = x0 + 20 - i * 8
        for o in (-4, 4): s.rod(Mat('concrete', '#606064'), (x, -12, z0 + o), (x, 7, z0 + o), 0.6, 8)
        if i % 5 != 3: s.box(Mat('concrete', '#707074', sc=2), x - 8, 7, z0 - 5, x, 7.8, z0 + 5, 0)
    # outliers of the ruined city
    for _ in range(22):
        z = R.uniform(-L + 30, -30); x = R.uniform(260, 600); k = R.uniform(0.4, 1.0)
        s.put(R.choice(['ruin', 'ruin2', 'ruin3']), x, H_(x, z) - 6, z, R.uniform(0, 3), k, rx=R.uniform(-0.08, 0.08), rz=R.uniform(-0.1, 0.1), nocast=True)
    s.probe(0, 30, -400)
    s.cams(((0, 32, -10), (0, 28, -100)))
