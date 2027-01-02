import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from parts import *

k = Kit('tr-restaurant', 91); k.micro = 0.01; k.micro_min = 0.035; k.micro_max = 21
wood = L('wood_dark', 'rest', tint='#3a2418', rough=0.35, wear=0.3)
carpet = L('carpet', 'rest', tint='#2a2622')
wall = L('wallpaper', 'rest', tint='#2c4a40')
cloth = L('fabric', 'linen', tint='#8c8a84')
uph = L('fabric', 'uph', tint='#4e3a2c')
velvet = L('fabric', 'velvet', tint='#6a1c18', sheen=0.6)
teal = L('plaster', 'teal', tint='#1e6a62')
china = M('china', '#c4c0b6', 0.15)
silver = M('silver', '#c0c0c0', 0.25, 1)
gold = L('brass', 'rest', tint='#b08c48')
glass = T('glass')
wine = M('wine', '#3a060c', 0.08)
food = T('food'); food['vcol'] = 1
bottle = M('bottle', '#1e3018', 0.1, 0.0)
drape_ = L('curtain', 'rest', tint='#5a2a24', double=True, sss=0.6)
leaf = T('leaf')
shade = E('shade', '#ffd8a0', 1.6); flame = E('flame', '#ffb050', 5)
glow = T('shade'); glow2 = T('shade2')
LAMPS = []   # [kind, x, y, z] read by the view
def mark(kind, x, y, z): p = k.xf @ V(x, y, z); LAMPS.append([kind, round(p.x, 3), round(p.y, 3), round(p.z, 3)])
H = 5
k.span(carpet, -10, -0.1, -9, 10, 0, 9); k.span(wall, -10, H, -9, 10, H + .1, 9)
for x in range(-8, 9, 4): k.box(wood, x, H - 0.2, 0, 0.4, 0.4, 18)
for z in range(-6, 7, 4): k.box(wood, 0, H - 0.2, z, 20, 0.4, 0.4)
# coffers between the beams
with k.detail(3):
    for x in (-6, -2, 2, 6):
        for z in (-4, 0, 4):
            with k.at(x, H, z, pitch=PI / 2):
                recess(k, wood, 0, 0, 0, 3.0, 3.0, 0.08, 0.05); recess(k, gold, 0, 0, 0, 2.6, 2.6, 0.03, 0.02)


def lampshade(mat, x, y, z, r0, r1, h, n=16, pleats=0):
    """Pleated shade, lit from within by the view. v runs up the shade."""
    def f(u, v):
        a = u * TAU; r = lerp(r0, r1, v) * (1 + (0.04 if pleats and round(u * n) % 2 else 0))
        return (x + math.sin(a) * r, y + v * h, z + math.cos(a) * r)
    k.grid(mat, f, n, 2, not pleats, uv=lambda u, v: (u, v))


def sconce(x, y, lit=True, z=0.0):
    plate(k, gold, x, y, z + 0.02, 0.12, 0.3, 0.02)
    k.spline(gold, [(x, y - 0.05, z + 0.03), (x, y - 0.1, z + 0.14), (x, y, z + 0.2)], 0.012, 4, 5)
    lampshade(glow if lit else glow2, x, y - 0.02, z + 0.2, 0.1, 0.065, 0.17, 12)
    if lit: mark('sconce', x, y + 0.06, z + 0.22)


def wallrun(l, windows, bare=0):
    k.box(wall, 0, H / 2, -0.05, l, H, 0.1)
    k.box(wood, 0, 0.55, 0.03, l, 1.1, 0.06); k.box(wood, 0, 1.12, 0.06, l, 0.06, 0.12); k.box(wood, 0, H - 0.5, 0.1, l, 0.2, 0.2)
    moulding(k, wood, -l / 2, l / 2, 0, 0.06, SKIRT)
    moulding(k, wood, -l / 2, l / 2, 1.05, 0.06, RAIL)
    moulding(k, wood, -l / 2, l / 2, H - 0.4, 0, [(d * 2, h * 2) for d, h in CORNICE])
    n = int(l / 3)
    for i in range(n):
        x = -l / 2 + (i + .5) * l / n
        k.box(wood, x, 0.55, 0.07, l / n - 0.5, 0.7, 0.03, 0.01)
        with k.detail(3):
          for q in (-1, 0, 1):
            w = (l / n - 0.6) / 3
            recess(k, wood, x + q * w, 0.58, 0.085, w - 0.1, 0.56, 0.04, 0.02)
            plate(k, wood, x + q * w, 0.58, 0.085, w - 0.3, 0.36, 0.018)
        if windows:
            recess(k, wood, x, 2.8, 0, 2.3, 3.3, 0.12, 0.14)
            k.box(wood, x, 1.24, 0.14, 2.5, 0.06, 0.28, 0.015)
            for y in (2.0, 2.7): k.box(wood, x, y, 0.04, 2.0, 0.04, 0.05)
            for q in (-0.5, 0.5): k.box(wood, x + q, 2.8, 0.04, 0.04, 3.0, 0.05)
            # pelmet over the curtains
            k.box(wood, x, 4.5, 0.2, 2.8, 0.25, 0.3, 0.02); k.box(gold, x, 4.4, 0.355, 2.8, 0.025, 0.01)
            k.panel(T('night'), x, 2.8, 0.02, 2.0, 3.0, uv=[(i * .37, 0), (i * .37 + .5, 0), (i * .37 + .5, 1), (i * .37, 1)])
            for s in (-1, 0, 1): k.box(wood, x + s, 2.8, 0.06, 0.08, 3.1, 0.1)
            for y in (1.3, 3.4, 4.3): k.box(wood, x, y, 0.06, 2.1, 0.08, 0.1)
            for s in (-1, 1):
                k.grid(drape_, lambda u, v: (x + s * (1.25 - u * 0.5), 0.1 + v * 4.4, 0.18 + 0.05 * math.sin(u * 18)), 12, 1, flip=s < 0)
        elif abs(x) < bare: pass
        else:
            recess(k, wood, x, 2.7, 0, l / n - 0.7, 2.6, 0.05, 0.025)
            recess(k, gold, x, 2.6, 0.065, 1.3, 1.6, 0.1, 0.03)
            k.box(gold, x, 2.6, 0.04, 1.3, 1.6, 0.05, 0.02); k.panel(T('art'), x, 2.6, 0.07, 1.1, 1.4, uv=[((i % 2) * .5, 0), ((i % 2) * .5 + .5, 0), ((i % 2) * .5 + .5, 1), ((i % 2) * .5, 1)])
        if i and abs(x - l / n / 2) >= bare:
            xx = x - l / n / 2; sconce(xx, 2.0, i == 2)
            if not windows:
                k.blk(wood, xx, 1.15, 0.06, 0.3, 3.25, 0.12, bev=0.015); k.blk(wood, xx, 4.2, 0.08, 0.42, 0.2, 0.18, bev=0.02)


with k.at(0, 0, -9): wallrun(20, False)
with k.at(0, 0, 9, PI): wallrun(20, True)
with k.at(-10, 0, 0, PI / 2): wallrun(18, True)
with k.at(10, 0, 0, -PI / 2): wallrun(18, False, 3.2)
for x in (-4, 4, -8, 8):
    for z in (-6, -2, 2, 6):
        if abs(x) == 4 and z in (2, -2) or (x, z) == (-4, -6): continue
        k.blk(wood, x * 0.75 if abs(x) == 4 else x, 0, z, 0.5, H, 0.5, bev=0.03)
        for y in (0, 1.1, H - 0.7): k.blk(wood, x * 0.75 if abs(x) == 4 else x, y, z, 0.62, 0.2, 0.62, bev=0.03)
        cx = x * 0.75 if abs(x) == 4 else x
        k.blk(wood, cx, H - 0.5, z, 0.74, 0.12, 0.74, bev=0.03); k.blk(gold, cx, 1.3, z, 0.54, 0.03, 0.54)
        for q in range(4):
            with k.at(cx, 0, z, q * PI / 2), k.detail(3):
                recess(k, wood, 0, 2.8, 0.25, 0.36, 2.6, 0.04, 0.02); recess(k, wood, 0, 0.65, 0.25, 0.36, 0.7, 0.04, 0.02)


def wglass(x, z, full=True, n=12, s=1.0):
    P = [(0.036, 0), (0.036, 0.004), (0.006, 0.012), (0.0035, 0.03), (0.0035, 0.095), (0.012, 0.105), (0.03, 0.118), (0.042, 0.14), (0.045, 0.165), (0.041, 0.2), (0.036, 0.225)]
    if n < 12: P = [P[i] for i in (0, 1, 3, 4, 6, 8, 10)]
    with k.at(x, 0.76, z, s=s):
        k.lathe(glass, P, n=n)
        if full: k.lathe(wine, [(0.001, 0.104), (0.028, 0.119), (0.04, 0.14), (0.0425, 0.158), (0.001, 0.158)], n=n)


def dish(x, z, n=20, r=0.14):
    q = r / 0.14
    k.lathe(china, [(a * q, b) for a, b in [(0.07, 0), (0.09, 0.004), (0.1, 0.008), (0.14, 0.022), (0.141, 0.025), (0.137, 0.026), (0.1, 0.014), (0.088, 0.008), (0.001, 0.008)]], x, 0.76, z, n)


def fork(x, z, yaw=0, y=0.762):
    with k.at(x, y, z, yaw):
        cushion(k, silver, [(-0.1, 0.008, 0, 0.004), (-0.06, 0.007, 0, 0.004), (0.01, 0.004, 0.004, 0.008), (0.03, 0.006, 0.006, 0.009), (0.05, 0.012, 0.002, 0.004)], 6, 3)
        for i in range(4): strut(k, silver, (-0.009 + i * 0.006, 0.003, 0.048), (-0.009 + i * 0.006, 0.012, 0.095), 0.003, 0.0015)


def knife(x, z, yaw=0, y=0.762):
    with k.at(x, y, z, yaw):
        cushion(k, silver, [(-0.11, 0.007, 0, 0.008), (-0.02, 0.006, 0, 0.008), (-0.005, 0.004, 0.001, 0.007)], 6, 3)
        with k.at(0, 0.004, 0, pitch=-PI / 2): k.front(silver, [(-0.006, 0.005), (0.012, 0.005), (0.012, -0.08), (0.004, -0.115), (-0.006, -0.12)], 0.002)


def candlelamp(x, z, n=16, hero=False):
    """Brass candlestick lamp under a tall pleated shade."""
    k.lathe(gold, [(0.05, 0), (0.052, 0.008), (0.03, 0.02), (0.012, 0.04), (0.016, 0.07), (0.008, 0.1), (0.008, 0.2), (0.02, 0.215), (0.012, 0.225)], x, 0.76, z, n // 2 + 2)
    k.cyl(china, x, 0.98, z, 0.011, 0.08, 8)
    lampshade(glow if hero else glow2, x, 1.02, z, 0.085, 0.05, 0.15, n * 2 if hero else n, hero)
    if hero:
        for r, y in ((0.085, 1.02), (0.05, 1.17)): k.torus(gold, x, y, z, r, 0.0025, n, 3)


def table(hero=False):
    # draped cloth with uneven folds
    def drape(u, v):
        a = u * TAU; w = 1 - v
        f = (math.sin(a * 13) * 0.02 + math.sin(a * 7 + 1) * 0.015 + math.sin(a * 23 + 2) * 0.006) * w ** 1.2
        r = 0.7 + 0.07 * w + f
        return (math.sin(a) * r, 0.2 + v * 0.55 - 0.03 * w * math.cos(a * 4), math.cos(a) * r)
    k.grid(cloth, drape, 78 if hero else 26, 6 if hero else 2)
    k.lathe(cloth, [(0.7, 0.75), (0.69, 0.758), (0.67, 0.76), (0.001, 0.76)], n=40 if hero else 18)
    if not hero:
        candlelamp(0, 0, 10)
        for s in (-1, 1):
            dish(0, s * 0.42, 14); wglass(s * 0.2, s * 0.3, True, 8)
            for q in (-1, 1): k.box(silver, q * 0.18, 0.765, s * 0.45, 0.015, 0.005, 0.18)
        return
    candlelamp(-0.42, 0.05, 20, True); mark('candle', -0.42, 1.08, 0.05)
    for s in (-1, 1):
        dish(0, s * 0.42, 36, 0.15)
        k.torus(gold, 0, 0.784, s * 0.42, 0.143, 0.0018, 36, 3)
        wglass(-s * 0.24 if s > 0 else -0.2, s * 0.3 if s > 0 else -0.5, True, 24, 1.1); wglass(-s * 0.33 if s > 0 else 0.3, s * 0.2 if s > 0 else -0.2, False, 20, 0.9)
        fork(-s * 0.19, s * 0.45, PI if s > 0 else 0)
        if s > 0: fork(-s * 0.225, s * 0.45, PI)
        knife(s * 0.19, s * 0.45, PI if s > 0 else 0)
        # bread plate and roll
        dish(s * 0.36, s * 0.4, 20, 0.08)
        blob(k, food, s * 0.36, 0.79, s * 0.4, 0.036, (1.25, 0.75, 1), lambda d: mixc(rgb('#c89a60'), rgb('#7a4418'), d[1] * 1.2), 14, 8, 0.12, s)
        # folded napkin
        if s > 0:
          with k.at(s * 0.3, 0.772, s * 0.18, 0.5 * s): pillow(k, cloth, 0, 0, 0, 0.1, 0.022, 0.18, 0.4, 10, 5)


with k.group('table'): table()
table(True)

# steak dinner on Cypher's side (-Z): a thick seared cut, three slices fanned off it, greens and jus
CRUST, CHAR, BROWN, PINK, RED, FAT = (rgb(c) for c in ('#7a4026', '#2c160e', '#906050', '#b85a58', '#8e2e36', '#c8a090'))


def crust(p):
    q = fbm3(p[0] * 70, p[1] * 70, p[2] * 70, 1, 3); g = n3(p[0] * 260, p[1] * 260, p[2] * 260)
    bar = abs(((p[0] + p[2] * 0.7 + q * 0.01) / 0.024) % 1 - .5)
    c = mixc(mixc(CRUST, BROWN, q * 1.2), CHAR, max(sstep(0.16, 0.06, bar) * .6, sstep(0.05, 0.4, -q)))
    return tuple(v * (1 + g * .5) for v in c)


def inside(e, p):
    """e: 0 at the heart of the cut, 1 at the crust."""
    q = fbm3(p[0] * 90, p[1] * 90, p[2] * 90, 1, 2)
    c = mixc(RED, PINK, sstep(0.0, 0.7, e + q * .5)); c = mixc(c, BROWN, sstep(0.7, 0.92, e + q * .3))
    return mixc(mixc(c, FAT, sstep(0.3, 0.5, q) * .35), CRUST, sstep(0.9, 1.0, e))


def cutlet(L_, W_, H_, n=56, m=18, cut=None):
    """A seared slab along X. `cut` slices it flat at that x."""
    def ring(a, t):
        # t 0..1 from bottom centre over the side to top centre
        side = math.sin(PI * t) ** 0.3
        ca, sa = math.cos(a), math.sin(a)
        wob = 1 + 0.1 * math.sin(a * 3 + 1) + 0.06 * math.sin(a * 5) + 0.08 * n3(ca * 2, sa * 2, t * 3)
        x, z = ca * L_ * side * wob, sa * W_ * side * wob * (1 + 0.2 * ca)
        y = H_ * (0.5 - 0.5 * math.cos(PI * t)) ** 0.8 + 0.004 * fbm3(x * 60, 1, z * 60, 1, 2) * t
        e = 1 + 0.09 * fbm3(x * 70, y * 70, z * 70, 1, 3)
        return [x * e, y, z * e]
    def f(u, v):
        p = ring(u * TAU, 0.02 + v * 0.96)
        if cut is not None and p[0] > cut: p[0] = cut
        return (p[0], p[1], p[2]), crust(p)
    painted(k, food, f, n, m, True, flip=True)
    if cut is not None:
        # the face of the cut
        def half(t):
            best = 0
            for i in range(60):
                p = ring(-PI / 2 + PI * i / 59, 0.02 + t * 0.96)
                if p[0] >= cut: best = max(best, abs(p[2]))
            return best, ring(0, 0.02 + t * 0.96)[1]
        R = [half(i / 12) for i in range(13)]
        def g(u, v):
            j = v * 12; i = min(11, int(j)); w = lerp(R[i][0], R[i + 1][0], j - i); y = lerp(R[i][1], R[i + 1][1], j - i)
            z = (u * 2 - 1) * w; p = (cut + 0.0005, y, z)
            return p, inside(max(abs(u * 2 - 1), abs(v * 2 - 1)) ** 1.5, p)
        painted(k, food, g, 12, 10, flip=True)


def steakslice(w=0.05, h=0.022, t=0.016, seed=0.0):
    """One slice lying flat, its cut face up."""
    def edge(a):
        ca, sa = math.cos(a), math.sin(a); q = 1 + 0.12 * n3(ca * 1.5 + seed, sa * 1.5, seed)
        return math.copysign(abs(ca) ** .8, ca) * w * q, math.copysign(abs(sa) ** .8, sa) * h * q * (1 + 0.2 * ca)
    def f(u, v):
        x, z = edge(u * TAU); r = v
        p = (x * r, t + 0.003 * (1 - r * r) + 0.0015 * n3(x * r * 100, seed, z * r * 100), z * r)
        return p, inside(r, (p[0] + seed, p[1], p[2]))
    painted(k, food, f, 32, 10, True)
    def s(u, v):
        x, z = edge(u * TAU); p = (x, v * t, z)
        return p, crust(p)
    painted(k, food, s, 32, 2, True, flip=True)


def sprig(x, y, z, n=7, l=0.03):
    G0, G1 = rgb('#1e4a14'), rgb('#5a8a2a')
    for i in range(n):
        a = i * 2.4 + k.rnd(-.4, .4); ll = l * k.rnd(.7, 1.3); up = k.rnd(.2, .9); c, s = math.cos(a), math.sin(a)
        def f(u, v):
            w = (u - .5) * ll * .7 * math.sin(PI * min(1, v * .9 + .1)) * (1 + .3 * math.sin(v * 14))
            d = ll * v
            return (x + c * d - s * w, y + ll * up * math.sin(v * 2.2) + abs(u - .5) * .004, z + s * d + c * w), mixc(G0, G1, v * .8 + k.q.random() * .2)
        painted(k, food, f, 2, 5); painted(k, food, f, 2, 5, flip=True)


with k.at(0, 0.768, -0.42, 1.5):
    J0, J1 = rgb('#2a0e06'), rgb('#5a2410')
    painted(k, food, lambda u, v: ((math.cos(u * TAU) * .085 * v * (1 + .12 * math.sin(u * 19)), 0.0015, math.sin(u * TAU) * .08 * v * (1 + .1 * math.cos(u * 13))), mixc(J0, J1, v * v)), 24, 3, True)
    with k.at(-0.035, 0, 0.0, 0.0): cutlet(0.075, 0.055, 0.055, cut=0.02)
    # slices shingled toward the lens, cut faces up
    for i in range(3):
        with k.at(0.005 + i * 0.024, 0.016 - i * 0.006, 0.004 * i, PI / 2 + 0.12 * i):
            with k.at(0, 0, 0, pitch=0.6 - i * 0.15): steakslice(0.052 - i * 0.004, 0.027, seed=i * 3.1)
    sprig(-0.04, 0.054, 0.0, 9, 0.03); sprig(-0.07, 0.002, 0.05, 8); sprig(0.03, 0.002, -0.065, 8); sprig(0.02, 0.002, 0.068, 8, 0.028); sprig(0.085, 0.002, 0.03, 6, 0.022)
    for i in range(4): blob(k, food, -0.05 + i * 0.022, 0.012, -0.062 + (i % 2) * 0.008, 0.014, (1.2, .8, 1), rgb('#b07a34'), 10, 6, 0.2, i)
# Smith's plate stays untouched: a small composed course
with k.at(0, 0.768, 0.42):
    blob(k, food, 0, 0.015, 0, 0.035, (1, .6, 1), rgb('#a08050'), 14, 8, 0.1); sprig(0, 0.034, 0, 5, 0.02)

# wine bottle, oil cruet and mills
def winebottle(x, y, z, n=12): k.lathe(bottle, [(0.035, 0), (0.037, 0.01), (0.037, 0.19), (0.03, 0.23), (0.015, 0.26), (0.014, 0.32), (0.001, 0.32)], x, y, z, n)
winebottle(-0.5, 0.76, -0.2, 20)
k.cyl(cloth, -0.5, 0.81, -0.2, 0.0378, 0.09, 20, cap=False); k.cyl(wine, -0.5, 1.03, -0.2, 0.0155, 0.055, 12)
with k.at(0.12, 0.76, 0.08):
    k.lathe(glass, [(0.03, 0), (0.035, 0.04), (0.02, 0.1), (0.01, 0.14), (0.012, 0.2)], n=16)
    k.lathe(M('oil', '#6a6a14', 0.1), [(0.001, 0.003), (0.029, 0.004), (0.033, 0.04), (0.026, 0.08), (0.001, 0.08)], n=16)
    k.lathe(gold, [(0.012, 0.2), (0.006, 0.22), (0.002, 0.25)], n=8)
for s in (-1, 1): k.lathe(wood if s > 0 else silver, [(0.02, 0), (0.022, 0.02), (0.015, 0.07), (0.02, 0.1), (0.012, 0.13), (0.001, 0.14)], 0.36, 0.76, s * 0.04 - 0.02, 12)
floor_decal(k, 'wine', -0.27, -0.2, 0.12, yaw=0.6, y=0.76, lift=0.002)
floor_decal(k, 'rug', 0, 0, 4.2, 4.2)

with k.group('chair'):
    pillow(k, uph, 0, 0.42, 0.01, 0.48, 0.1, 0.48, 0.5, 10, 4)
    with k.at(0, 0.76, -0.25, pitch=-PI / 2 - 0.1): cushion(k, uph, [(-0.3, 0.22, -0.04, 0.04), (0.0, 0.23, -0.045, 0.05), (0.22, 0.22, -0.04, 0.045), (0.3, 0.18, -0.03, 0.03), (0.33, 0.1, -0.02, 0.02)], 10, 3.5)
    k.box(wood, 0, 0.355, 0, 0.47, 0.04, 0.47)
    for sx in (-1, 1):
        for sz in (-1, 1): k.rod(wood, (sx * .21, 0, sz * .21), (sx * .21, 0.36, sz * .21), 0.016, 6, 0.024)
        k.box(wood, sx * .21, 0.15, 0, 0.02, 0.025, 0.42)


# The two chairs at the centre table: tall winged backs in dark velvet.
def wingchair(x, z, yaw):
    with k.at(x, 0, z, yaw):
        pillow(k, velvet, 0, 0.42, 0.02, 0.54, 0.12, 0.52, 0.5, 14, 6)
        with k.at(0, 0.8, -0.27, pitch=-PI / 2 - 0.12):
            cushion(k, velvet, [(-0.36, 0.25, -0.05, 0.05), (-0.1, 0.27, -0.055, 0.06), (0.2, 0.29, -0.055, 0.06), (0.36, 0.28, -0.05, 0.055), (0.42, 0.22, -0.04, 0.04), (0.45, 0.12, -0.02, 0.02)], 16, 3.5)
        for s in (-1, 1):
            with k.at(s * 0.29, 0.62, 0.0): cushion(k, velvet, [(-0.26, 0.04, -0.2, 0.08), (0.1, 0.045, -0.2, 0.06), (0.2, 0.045, -0.2, 0.05), (0.23, 0.03, -0.18, 0.03)], 10, 3)
            for q in (-1, 1): k.rod(wood, (s * .25, 0, q * .22), (s * .25, 0.42, q * .22), 0.018, 8, 0.026)
        k.box(wood, 0, 0.35, 0, 0.54, 0.04, 0.5)


wingchair(0, -1.05, 0); wingchair(0, 1.05, PI)

# harp, beside its player
HARP = (-4.6, -2.0, 1.3)
with k.at(HARP[0], 0, HARP[1], HARP[2]):
    k.blk(wood, 0, 0, 0.1, 0.34, 0.14, 0.6, bev=0.02)
    k.lathe(gold, [(0.06, 0.14), (0.04, 0.3), (0.035, 1.5), (0.05, 1.7), (0.06, 1.78), (0.03, 1.86), (0.001, 1.9)], 0, 0, 0.32, 12)
    # soundbox widening toward the floor
    with k.along((0, 0.14, 0.22), (0, 1.28, -0.55)) as l:
        with k.at(roll=0): k.lathe(wood, [(0.16, 0), (0.15, l * .2), (0.1, l * .6), (0.05, l)], n=10, sz=0.8, cap=True)
    nk = catmull([(0, 1.8, 0.32), (0, 1.66, 0.1), (0, 1.42, -0.15), (0, 1.3, -0.4), (0, 1.3, -0.56)], 8)
    k.tube(gold, nk, lambda u: 0.05 - 0.02 * u, 8)
    for p in nk[2:-1]:
        y = 0.14 + max(0, (0.22 - p.z) / 0.77) * 1.14
        if y > p.y - 0.05: continue
        stick(k, silver, (0, y, p.z), p, 0.0025, 3)
mark('harp', HARP[0], 1.4, HARP[1])


# Behind Smith: a banquette in red velvet under a teal wall. Behind Cypher: the dark depth of the room.
def banquette(x, z, yaw, w=3.2):
    with k.at(x, 0, z, yaw):
        k.blk(wood, 0, 0, 0, w + 0.2, 2.6, 0.16, bev=0.02)
        k.blk(wood, 0, 2.6, 0, w + 0.34, 0.1, 0.26, bev=0.02)
        for s in (-1, 1):
            with k.at(0, 0, 0, 0 if s > 0 else PI):
                quadz(k, teal, 0, 1.95, 0.085, w - 0.2, 1.2)
                recess(k, wood, 0, 1.95, 0.08, w - 0.1, 1.3, 0.06, 0.03)
                recess(k, gold, 0, 1.95, 0.085, w - 0.3, 1.1, 0.015, 0.01)
                n = int(w / 0.2)
                for i in range(n):
                    with k.at(-w / 2 + (i + .5) * w / n, 0.9, 0.14, pitch=-PI / 2): cushion(k, velvet, [(-0.45, w / n / 2, -0.06, 0.06), (0.4, w / n / 2, -0.06, 0.06), (0.46, w / n / 2.4, -0.05, 0.03)], 8, 2.5)
                with k.at(0, 0.4, 0.4, PI / 2): pillow(k, velvet, 0, 0, 0, 0.5, 0.14, w, 0.5, 10, 4)
                k.blk(wood, 0, 0, 0.38, w, 0.34, 0.46)


banquette(-1.2, 5.4, 0.4)
mark('teal', -1.6, 2.0, 4.4)
# bar
with k.at(8.8, 0, 0, -PI / 2):
    k.blk(wood, 0, 0, 0.6, 6, 1.1, 0.6, bev=0.03); k.blk(L('marble_dark', 'rest', tint='#2a2a28'), 0, 1.1, 0.6, 6.2, 0.06, 0.75)
    for y in (1.5, 2.0, 2.5):
        k.box(wood, 0, y, -1.0, 6, 0.04, 0.3); k.box(shade, 0, y - 0.03, -1.0, 5.8, 0.01, 0.05)
        for i in range(24): k.lathe(k.pick([bottle, wine, gold]), [(0.04, 0), (0.04, 0.2), (0.015, 0.26), (0.015, 0.32)], -2.8 + i * 0.24, y + 0.02, -1.0, 6)
    for i in range(6):
        recess(k, wood, -2.5 + i, 0.6, 0.9, 0.86, 0.7, 0.05, 0.025); plate(k, wood, -2.5 + i, 0.6, 0.9, 0.6, 0.44, 0.02)
    k.rod(gold, (-3, 0.2, 1.08), (3, 0.2, 1.08), 0.025, 8)
    for i in range(5): k.rod(gold, (-2.8 + i * 1.4, 0.2, 0.9), (-2.8 + i * 1.4, 0.2, 1.08), 0.015, 5)
    for x in (-3.05, -1.0, 1.0, 3.05): k.blk(wood, x, 1.1, -1.0, 0.1, 2.0, 0.34, bev=0.015)
    k.box(wood, 0, 3.15, -0.98, 6.4, 0.2, 0.42, 0.02); moulding(k, wood, -3.2, 3.2, 3.25, -0.9, CORNICE)
    for i in range(5):
        x = -2.4 + i * 1.2
        k.lathe(gold, [(0.2, 0), (0.2, 0.02), (0.04, 0.06), (0.03, 0.7), (0.001, 0.7)], x, 0, 1.45, 10)
        k.torus(gold, x, 0.3, 1.45, 0.17, 0.012, 14, 4)
        k.lathe(L('leather_red', 'stool', tint='#4a1a16'), [(0.001, 0), (0.19, 0), (0.2, 0.04), (0.17, 0.08), (0.001, 0.085)], x, 0.7, 1.45, 14)
    with k.detail(2), k.at(0, 0.4, 0):
        for i in range(6): wglass(-2.2 + i * 0.85 + k.rnd(-.1, .1), 0.55 + k.rnd(-.1, .1), i % 2 == 0)
        for x in (-1.3, 1.6): k.lathe(bottle, [(0.035, 0), (0.037, 0.2), (0.014, 0.26), (0.014, 0.32), (0.001, 0.32)], x, 0.76, 0.45, 10)
# chandeliers and greenery
for x, z in ((-5, 0), (5, 0), (0, 5), (0, -5)):
    mark('chandelier', x, 3.9, z)
    k.rod(gold, (x, H, z), (x, 3.9, z), 0.015, 5); k.torus(gold, x, 3.8, z, 0.5, 0.02, 20, 4); k.torus(gold, x, 4.05, z, 0.28, 0.015, 14, 4)
    for i, cx, cz, a in k.ring_of(8, 0.5, cx=x, cz=z):
        k.cyl(gold, cx, 3.79, cz, 0.035, 0.015, 8)
        k.cyl(china, cx, 3.8, cz, 0.015, 0.1, 5); k.sphere(flame, cx, 3.93, cz, 0.02, 6, 4, (1, 1.5, 1)); k.rod(gold, (x, 3.9, z), (cx, 3.8, cz), 0.008, 3)
    k.lathe(gold, [(0.001, -0.3), (0.05, -0.2), (0.03, -0.1), (0.08, 0), (0.03, 0.1), (0.001, 0.3)], x, 3.9, z, 10)
for x, z in ((-9.2, -8.2), (9.2, -8.2), (9.2, 8.2), (-9.2, 8.2), (4.2, 8.3), (-4.2, -8.3), (-5.6, -7.6)):
    k.lathe(wood, [(0.2, 0), (0.3, 0.5), (0.32, 0.55), (0.28, 0.55), (0.001, 0.5)], x, 0, z, 12)
    k.torus(gold, x, 0.45, z, 0.292, 0.012, 12, 3)
    leafspray(k, leaf, x, 0.5, z, 14, 1.3, 0.1, 1.5, 0.8, 6)


def sideboard(x, z, yaw, w=1.8):
    with k.at(x, 0, z, yaw):
        k.blk(wood, 0, 0.1, 0.25, w, 0.8, 0.5, bev=0.015); k.blk(L('marble_dark', 'rest'), 0, 0.9, 0.26, w + 0.06, 0.04, 0.55, bev=0.01)
        for s in (-1, 1):
            for q in (0.05, 0.45): k.blk(wood, s * (w / 2 - 0.05), 0, q, 0.06, 0.1, 0.06)
        for i in range(3):
            c = (i - 1) * w / 3; recess(k, wood, c, 0.5, 0.5, w / 3 - 0.1, 0.64, 0.04, 0.02); bolt(k, gold, c + w / 3 * 0.3, 0.55, 0.5, 0.02)
        for i in range(6): k.cyl(china, -0.5, 0.94 + i * 0.018, 0.25, 0.12, 0.014, 14)
        for i in range(3): k.lathe(bottle, [(0.035, 0), (0.037, 0.2), (0.014, 0.26), (0.014, 0.32), (0.001, 0.32)], 0.3 + i * 0.12, 0.94, 0.2 + (i % 2) * 0.1, 10)
        k.lathe(gold, [(0.05, 0), (0.08, 0.1), (0.04, 0.22), (0.06, 0.28)], -0.05, 0.94, 0.22, 10)
        leafspray(k, leaf, -0.05, 1.2, 0.22, 8, 0.4, 0.04, 1.3, 0.6, 4)


with k.detail(1, name='clutter'):
    sideboard(-6.67, -8.9, 0); sideboard(6.67, -8.9, 0); sideboard(9.9, 6.0, -PI / 2)
# a waiter's trolley and a wine stand near the bar
with k.detail(2, name='clutter'):
    with k.at(7.6, 0, -4.6, 0.3):
        for y in (0.25, 0.8): k.blk(wood, 0, y, 0, 0.8, 0.03, 0.5, bev=0.008)
        for s in (-1, 1):
            for q in (-1, 1): k.rod(gold, (s * .38, 0.08, q * .23), (s * .38, 0.95, q * .23), 0.012, 5); k.rod(wood, (s * .36, 0.05, q * .23), (s * .4, 0.05, q * .23), 0.05, 8)
        k.rod(gold, (-0.38, 0.95, -0.23), (-0.38, 0.95, 0.23), 0.012, 5)
        for i in range(4): k.lathe(bottle, [(0.035, 0), (0.037, 0.2), (0.014, 0.26), (0.014, 0.32), (0.001, 0.32)], -0.2 + i * 0.13, 0.83, (i % 2) * 0.12 - 0.06, 8)
        k.lathe(silver, [(0.16, 0), (0.14, 0.08), (0.08, 0.14), (0.001, 0.16)], 0, 0.28, 0, 14)
    for x, z in ((4.5, 1.9), (-6.5, -4.6), (5.6, -2.8)):
        k.lathe(silver, [(0.1, 0), (0.13, 0.22), (0.12, 0.22), (0.001, 0.15)], x, 0.6, z, 12)
        for i, a, b, _ in k.ring_of(3, 0.15, cx=x, cz=z): k.rod(gold, (a, 0, b), (x + (a - x) * .6, 0.62, z + (b - z) * .6), 0.01, 4)
        with k.at(x, 0.7, z, roll=0.3): k.lathe(bottle, [(0.035, 0), (0.037, 0.2), (0.014, 0.26), (0.014, 0.32), (0.001, 0.32)], n=8)
for x, z in ((-7, -6.5), (2.5, 7.2), (-1.5, -6.8), (-7.5, -4.5), (4.5, 3), (-6.5, -3.5)): floor_decal(k, 'rug', x, z, 3.4, 3.4, PI / 2 if abs(x) == 4.5 else 0)
for i in range(10): floor_decal(k, 'edge', -9 + i * 2, -8.65, 2, 0.5, 0)
# globe lamps on stands deep in the room: the round highlights behind the diners
for x, y, z in ((-3.9, 1.5, -5.3), (-7.8, 1.6, -0.6), (-4.4, 1.45, 7.4), (6.2, 1.6, 4.4), (6.4, 1.8, -6.4)):
    k.lathe(gold, [(0.14, 0), (0.14, 0.02), (0.02, 0.06), (0.012, y - 0.1), (0.04, y - 0.08)], x, 0, z, 8)
    k.sphere(flame, x, y, z, 0.07, 10, 6); mark('globe', x, y, z)
k.extra['tr_lamps'] = json.dumps(LAMPS)
k.export()
