"""Shared vocabulary for Spaceball warships: plating, kitbash clusters, domes, dishes, engines."""
from mk import *

H1 = Mat('hull', '#9c9fa4', .62, .1, wear=.4, grime=.8, tile=110)
H2 = Mat('hull', '#8a8d92', .65, .1, wear=.4, grime=.8, tile=80)
H3 = Mat('hull', '#707378', .7, .15, wear=.4, grime=.8, tile=60)
GR = Mat('greeble', '#8a8d92', .7, .15, wear=.3, grime=.8, tile=30)
GR2 = Mat('greeble', '#6a6e74', .7, .2, wear=.3, grime=.8, tile=22)
P1 = Mat('paint', '#9a9da2', .6, .1, wear=.5, grime=.7, tile=30)
P2 = Mat('paint', '#84878c', .65, .15, wear=.5, grime=.7, tile=30)
P3 = Mat('paint', '#66696e', .7, .2, wear=.5, grime=.8, tile=30)
WIN = Mat('windows', '#94979c', .6, .15, emit=2.5, wear=.3, grime=.7, tile=70, kind='lit', chan=3)
VENT = Mat('vent', '#70747a', .6, .4, tile=10)
HOLE = Mat('paint', '#0c0d10', .9, wear=0, grime=0)
LAMP = glow('#cfe4ff', 3, chan=3)
WARM = glow('#ffc890', 3, chan=3)
RED = glow('#ff2a1a', 4, kind='blink')
KIT = [P1, P2, P2, P3, H2]


def octo(w, h, c=.3, cb=None, y=0, tw=1., bw=1.):
    """Chamfered cross-section, half width w, half height h."""
    cb = c if cb is None else cb
    a, b = c * min(w, h) * 1.4, cb * min(w, h) * 1.4
    return [(-w * bw + b, y - h), (w * bw - b, y - h), (w, y - h + b), (w, y + h - a), (w * tw - a, y + h), (-w * tw + a, y + h), (-w, y + h - a), (-w, y - h + b)]


def sec(z, pts, k=1., ky=None, dy=0.):
    ky = k if ky is None else ky
    return [(x * k, y * ky + dy, z) for x, y in pts]


def block(m, mt, z0, z1, pts, ch=4, k=.94):
    """A hull module with chamfered ends."""
    return m.loft(mt, [sec(z0, pts, k), sec(z0 + ch, pts), sec(z1 - ch, pts), sec(z1, pts, k)], flat=True)


def on(m, p, normal, fwd=(0, 0, 1)):
    """Local frame on a surface: +Y out of the surface, +Z along fwd."""
    y = unit(normal); z = np.asarray(fwd, float); z = z - y * (z @ y)
    if np.linalg.norm(z) < 1e-3: z = np.array([1., 0, 0]) - y * y[0]
    z = unit(z); x = np.cross(y, z)
    M = np.eye(4); M[:3, 0], M[:3, 1], M[:3, 2], M[:3, 3] = x, y, z, p
    return m.at(M=M)


def armour(m, mt, w, d, t, cut=.15, inset=.06, p=(0, 0, 0)):
    """A raised armour plate with clipped corners, lying in local XZ."""
    c = min(w, d) * cut; a, b = w / 2, d / 2
    pts = [(-a + c, -b), (a - c, -b), (a, -b + c), (a, b - c), (a - c, b), (-a + c, b), (-a, b - c), (-a, -b + c)]
    lo = [(x + p[0], p[1], z + p[2]) for x, z in pts]
    i = min(w, d) * inset
    hi = [(x * (1 - i / a) + p[0], p[1] + t, z * (1 - i / b) + p[2]) for x, z in pts]
    return m.loft(mt, [lo, hi], flat=True, caps=True)


def lights(m, a, b, n, s=1.2, mt=LAMP, seed=0, gap=.3):
    r = random.Random(seed); a, b = np.asarray(a, float), np.asarray(b, float)
    if not m.hi: n = max(1, n // 3); s *= 1.6
    for i in range(n):
        if r.random() < gap: continue
        m.box(mt, a + (b - a) * (i + .5) / n, (s, s, s * 1.6))


def dome(m, p, r, mt=P1, base=P2):
    m.cyl(base, p, r * 1.08, r * .35, 16)
    m.ball(mt, (p[0], p[1] + r * .35, p[2]), r, (1, .8, 1), 16, half=True)
    if m.hi: m.torus(P3, (p[0], p[1] + r * .4, p[2]), r, r * .06, 16, 4)


def turret(m, p, r, yaw=0):
    with m.at(p, (0, yaw, 0)):
        m.cyl(P3, (0, 0, 0), r, r * .4, 10)
        m.taper(P1, (0, r * .4, 0), (r * 1.5, r * .7, r * 1.8), (.7, .7))
        for s in (-1, 1): m.rod(P3, (s * r * .3, r * .75, r * .6), (s * r * .3, r * .85, r * 2.6), r * .1, n=5)


def mast(m, p, h, r=1.):
    x, y, z = p
    m.rod(P2, p, (x, y + h, z), r, r * .4, 6)
    if m.hi:
        for i in range(3):
            yy = y + h * (.4 + i * .2); w = h * (.25 - i * .06); m.box(P2, (x, yy, z), (w, r * .8, r * .8))
    m.box(RED, (x, y + h, z), (r * 2.5,) * 3)


def engine(m, p, r, L_, mt=H2, core=None, ch=1, col='#6aa0ff', k=1.):
    """Bell nozzle opening toward -Z, mouth at p."""
    core = core or glow(col, 6, chan=ch)
    x, y, z = p
    m.lathe(mt, [(r * .7, -L_), (r * .85, -L_ * .6), (r * 1.05, -L_ * .1), (r * 1.08, 0), (r * .96, 0), (r * .7, -L_ * .5)], 28, p, axis='-z')
    m.cyl(core, (x, y, z + L_ * .45), r * .74, r * .05, 24, axis='-z')
    if m.hi:
        for i in range(12):
            with m.at(p, (0, 0, i * 30)): m.box(P3, (0, r * .93, L_ * .4), (r * .08, r * .12, L_ * .7), rot=(-14, 0, 0))
        m.torus(P3, (x, y, z + L_ * .62), r * .86, r * .06, 24, 5, axis='z')
    m.lamp((x, y, z - r * .1), col, r * 2.6, ch, (0, 0, -1), k=1.4 * k)
    m.lamp((x, y, z - r * .05), col, r * 1.5, ch, (0, 0, -1), k=1.2 * k)
    m.lamp((x, y, z), col, r * 1.05, ch, (0, 0, -1), len=r * 4, k=.7 * k)


# ---- instanced kitbash clusters, each about 20 x 20 units, growing +Y
def _cl_city(m, seed):
    r = random.Random(seed)
    if not m.hi:
        for i in range(3): m.box(r.choice(KIT), (r.uniform(-6, 6), 1.5, r.uniform(-6, 6)), (7, 3 + r.random() * 3, 7), skip='-y')
        return
    greebles(m, KIT, 20, 20, 34, 5, seed, .25, smin=1.5)
    for _ in range(3):
        x, z, s = r.uniform(-6, 6), r.uniform(-6, 6), r.uniform(3, 6)
        m.box(r.choice(KIT), (x, s * .6, z), (s, s * 1.2, s * 1.3), skip='-y'); m.box(P1, (x, s * 1.3, z), (s * .6, s * .3, s * .7), skip='-y')


def _cl_pipes(m, seed):
    r = random.Random(seed)
    if not m.hi: m.box(P2, (0, 1, 0), (14, 2, 20), skip='-y'); return
    x = -8
    while x < 8:
        rad = r.uniform(.5, 1.6); m.cyl(r.choice(KIT), (x + rad, rad, -10), rad, 20, 7, axis='z', caps=False); x += rad * 2 + r.uniform(.2, 1.5)
    for z in (-7, 0, 7): m.box(P3, (0, 1.6, z + r.uniform(-1, 1)), (18, 3.2, 1.2), skip='-y')
    greebles(m, KIT, 18, 18, 10, 4, seed, 0, False, 1.5)


def _cl_tanks(m, seed):
    r = random.Random(seed)
    for i in range(3 if m.hi else 2):
        x = (i - 1) * 6.5; rad = r.uniform(2.2, 3)
        m.lathe(r.choice([P1, P2]), [(0, -9), (rad * .7, -8.5), (rad, -7), (rad, 7), (rad * .7, 8.5), (0, 9)], 10, (x, rad, 0), axis='z')
        if m.hi:
            for z in (-4, 4): m.cyl(P3, (x, rad, z), rad * 1.1, 1, 10, axis='z', caps=False)
    if m.hi: greebles(m, KIT, 20, 20, 14, 2.5, seed, 0, False, 1.2)


def _cl_domes(m, seed):
    r = random.Random(seed)
    for x, z, rad in ((-4, -4, 4.5), (5, 3, 3.5), (-4, 6, 2.5)):
        m.cyl(P2, (x, 0, z), rad * 1.1, 1.5, 10); m.ball(P1, (x, 1.5, z), rad, (1, .8, 1), 10, half=True)
    if m.hi: greebles(m, KIT, 20, 20, 14, 3, seed, 0, True, 1.5)


def _cl_ribs(m, seed):
    r = random.Random(seed)
    m.box(P3, (0, .5, 0), (18, 1, 20), skip='-y')
    n = 9 if m.hi else 3
    for i in range(n): m.box(P2, (0, 2, -9 + i * 18 / (n - 1)), (16, 3, 1.1 if m.hi else 3), skip='-y')
    if m.hi:
        m.box(P1, (r.uniform(-4, 4), 3, 0), (4, 4, 20), skip='-y')
        for s in (-1, 1): m.cyl(P1, (s * 9, 1.5, -10), 1, 20, 6, axis='z', caps=False)


def _cl_stack(m, seed):
    r = random.Random(seed)
    y = 0; w = 16
    for i in range(4 if m.hi else 2):
        h = r.uniform(2, 4); x, z = r.uniform(-2, 2), r.uniform(-2, 2)
        m.add(g_taper(w, h, w * 1.1, (.85, .9), skip='-y'), r.choice(KIT), T(x, y, z)); y += h; w *= .75
    if m.hi:
        greebles(m, KIT, 20, 20, 16, 4, seed, .1, False, 1.5)
        m.rod(P2, (0, y, 0), (0, y + 8, 0), .4, .2, 5)


def _cl_trench(m, seed):
    if not m.hi: return
    greebles(m, [P2, P3, P3, P1], 20, 20, 36, 2.5, seed, .08, True, 1.3)


LIB = {
    'city': lambda m: _cl_city(m, 1), 'city2': lambda m: _cl_city(m, 2), 'city3': lambda m: _cl_city(m, 3),
    'pipes': lambda m: _cl_pipes(m, 4), 'tanks': lambda m: _cl_tanks(m, 5), 'domes': lambda m: _cl_domes(m, 6),
    'ribs': lambda m: _cl_ribs(m, 7), 'stack': lambda m: _cl_stack(m, 8), 'trench': lambda m: _cl_trench(m, 9),
}
MIX = ['city', 'city2', 'city3', 'city', 'pipes', 'tanks', 'domes', 'ribs', 'stack', 'trench', 'trench']


def dress(m, w, d, r, cell=20, fill=.8, mix=MIX, hk=1., skip=None):
    """Cover a w x d patch of the local XZ plane with instanced clusters."""
    nx, nz = max(1, round(w / cell)), max(1, round(d / cell)); cw, cd = w / nx, d / nz
    for i in range(nx):
        for j in range(nz):
            x, z = -w / 2 + (i + .5) * cw, -d / 2 + (j + .5) * cd
            key = r.choice(mix); rot = r.choice((0, 180)) if key in ('pipes', 'tanks', 'ribs') else r.choice((0, 90, 180, 270))
            keep = r.random() < fill; t = r.uniform(.85, 1.08); h = r.uniform(.7, 1.3) * hk
            if not keep or (skip and skip(x, z)): continue
            if not m.hi and (i + j) % 2: continue
            sx, sz = (cw, cd) if rot in (0, 180) else (cd, cw)
            m.instance(key, T(x, -.3, z) @ RY(rot) @ S(sx / 20, (cw + cd) / 40 * h, sz / 20), t)
