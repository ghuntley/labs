"""The dojo: a two-storey timber hall after the film's set. Heavy square posts carry a deep fascia,
a band of reed screening and two rows of paper above; the far end holds a clay-walled shrine alcove
between two bays of weapon racks."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from joinery import *
from propkit import Props

k = Kit('dojo', 5)
keep_spots(k, 1.2)
P = Props(k, 'dojo')
W_ = tints(k, 'timber', 'dojo', dict(dark='#4a3426', mid='#6a4c38', warm='#7a5a42', pale='#9a7c5c', black='#2a1e18'), rough=0.5, macro=0.3)
dark, mid, warm, pale, ebony = (W_[n] for n in ('dark', 'mid', 'warm', 'pale', 'black'))
floor = SC('boards', 'dojo', tint='#4e3a2c', rough=0.34, macro=0.3, vcol=1)
tat = SC('tatami', tint='#9c9a74', macro=0.22, macroM=9, cut=False, vcol=1, finish={'imperfect': 0.4, 'weather': 0.3, 'wear': 0.3})
reeds = SC('reeds', 'dojo', tint='#6e5238', macro=0.4, macroM=6, vcol=1, cut=False, scale=1.3)
clay = SC('clay', 'dojo', tint='#a08a62', macro=0.3, macroM=5, vcol=1)
paper = T('shoji'); paper['vcol'] = 1
art = T('art'); art['fineuv'] = 1
# Small fittings share one painted material for matte and lacquered things and one for metal.
F_ = paints(k, T('fit'), 'fit', dict(lacquer='#141010', red='#5a1410', white='#d8d2c4', cloth='#2a2c34', indigo='#1e2438', straw='#8a7a58', cord='#6a2a20', wax='#e0d4b8', cream='#b8a888'))
G_ = paints(k, T('metal'), 'met', dict(gold='#b08a40', steel='#c8ccd0', iron='#3a3a3c', bronze='#6a5030'))
leaf = T('leaf')
flame = E('candle', '#ffb060', 4)

X0, Z0, Z1, H = -11, -7, 7, 7.4
BACK = 8.6          # back wall of the shrine end
G = 3.0             # underside of the gallery
FASCIA = 0.5        # depth of the great beam
REED = (G + 0.55, G + 1.65)
ROWS_UP = ((G + 1.8, G + 2.95), (G + 3.1, H - 0.2))
HEAD = 2.35         # top of the ground-floor screens
TOP = 0.03


def lit(v, warm_=0.0):
    """Brightness of a sheet of paper, carried in its vertex colours (view/dojo.js)."""
    return (min(1, v * (1 + warm_)), min(1, v), min(1, v * (1 - warm_ * 1.2)))


def pane(x0, y0, x1, y1, z, v, warm_=0.0, fall=0.3):
    """Paper sheet facing +Z, dimmer toward the sill."""
    c0, c1 = lit(v * (1 - fall), warm_), lit(v, warm_)
    k.add(paper, [(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)], [(0, 1, 2, 3)], False,
          [(x0, y0), (x1, y0), (x1, y1), (x0, y1)], col=[c0, c0, c1, c1])


def lattice(x0, y0, x1, y1, z, nx, ny, mat=dark, w=0.022):
    for i in range(1, nx): lath(k, mat, x0 + (x1 - x0) * i / nx, (y0 + y1) / 2, z, w, y1 - y0, 0.016)
    for j in range(1, ny): lath(k, mat, (x0 + x1) / 2, y0 + (y1 - y0) * j / ny, z + 0.002, x1 - x0, w, 0.016)


def shoji(cx, y, w, h, z, v, warm_=0.0, kick=0.22, cell=(0.24, 0.27), mat=dark):
    """Sliding paper door standing on y."""
    f = 0.045
    for s in (-1, 1): member(k, mat, cx + s * (w / 2 - f / 2), y + h / 2, z, f, h, 0.04, axis=1, skip='yYz', var=.1)
    member(k, mat, cx, y + h - f / 2, z, w - 2 * f, f, 0.04, axis=0, skip='xXz', var=.1)
    member(k, mat, cx, y + f / 2 + 0.01, z, w - 2 * f, f + 0.02, 0.04, axis=0, skip='xXz', var=.1)
    y0 = y + f
    if kick:
        member(k, mid, cx, y + kick / 2 + 0.03, z - 0.005, w - 2 * f, kick - 0.06, 0.02, axis=0, skip='xXyz', var=.25)
        member(k, mat, cx, y + kick, z, w - 2 * f, 0.035, 0.035, axis=0, skip='xXz', var=.1)
        y0 = y + kick + 0.017
    x0, x1, y1 = cx - w / 2 + f, cx + w / 2 - f, y + h - f
    pane(x0, y0, x1, y1, z - 0.008, v * k.rnd(.9, 1.06), warm_)
    lattice(x0, y0, x1, y1, z - 0.006, max(2, round((x1 - x0) / cell[0])), max(2, round((y1 - y0) / cell[1])), mat)


def transom(x0, x1, y0, y1, z, v, warm_=0.0, pitch=0.09):
    """Ranma over the doors: close vertical bars before paper, split by a mullion."""
    pane(x0, y0, x1, y1, z - 0.01, v * .85, warm_, .1)
    n = max(4, round((x1 - x0) / pitch))
    for i in range(1, n): lath(k, dark, x0 + (x1 - x0) * i / n, (y0 + y1) / 2, z - 0.008, 0.022, y1 - y0, 0.018)
    lath(k, dark, (x0 + x1) / 2, (y0 + y1) / 2, z - 0.006, x1 - x0, 0.02, 0.018)
    member(k, dark, (x0 + x1) / 2, (y0 + y1) / 2, z + 0.01, 0.07, y1 - y0, 0.06, axis=1, skip='yYz')


def screen_bay(x0, x1, v, warm_=0.0, solid=False):
    """One ground-floor bay between posts, facing +Z."""
    w = x1 - x0
    if solid:
        n = max(4, round(w / 0.2))
        for i in range(n): member(k, mid if k.q.random() < .7 else dark, x0 + (i + .5) * w / n, HEAD / 2, -0.01 + k.rnd(0, .006), w / n - 0.008, HEAD, 0.03, axis=1, skip='yYz', var=.3)
        sheet(k, ebony, (x0 + x1) / 2, HEAD / 2, -0.03, w, HEAD)
        for y in (0.12, HEAD - 0.1): run_x(k, dark, x0, x1, y, 0.025, 0.11, 0.04, bev=0.008, skip='z')
    else:
        n = max(2, round(w / 1.15)); dw = w / n
        for i in range(n): shoji(x0 + (i + .5) * dw, 0.05, dw + 0.01, HEAD - 0.05, 0.022 * (i % 2) - 0.01, v, warm_)
        run_x(k, dark, x0, x1, 0.025, 0, 0.05, 0.14, skip='y')
    run_x(k, dark, x0, x1, HEAD + 0.09, 0.02, 0.18, 0.16, bev=0.012, skip='z')
    if solid: sheet(k, dark, (x0 + x1) / 2, (HEAD + 0.18 + G + 0.15) / 2, -0.02, w, G + 0.15 - HEAD - 0.18)
    else: transom(x0, x1, HEAD + 0.18, G + 0.12, -0.01, v, warm_)


def wall(stops, v, warm_=0.0, solid=()):
    """Ground-floor wall along local X with posts at `stops`."""
    for i, x in enumerate(stops):
        post(k, dark, x, 0, 0.04, 0.2, G + 0.15, 0.22, bev=0.012, skip='yz')
        if i: screen_bay(stops[i - 1] + 0.1, x - 0.1, v(i) if callable(v) else v, warm_, i - 1 in solid)


def gallery(stops, v, warm_=0.0, depth=2.0, joists=True, clear=False):
    """Upper storey along local X, facing +Z: fascia, reed band and two rows of paper."""
    x0, x1 = stops[0], stops[-1]
    run_x(k, mid, x0, x1, G + FASCIA / 2, 0, FASCIA, 0.26, bev=0.02)
    run_x(k, dark, x0, x1, G + FASCIA + 0.03, 0.02, 0.06, 0.3, skip='z')
    for a, b in zip(stops, stops[1:]):
        a2, b2 = a + 0.13, b - 0.13; w = b2 - a2; cx = (a + b) / 2
        r0, r1 = REED
        sheet(k, reeds, cx, (r0 + r1) / 2, -0.02, w, r1 - r0, 4, 3, lambda u, t: (0.7 + 0.3 * min(1, min(u, 1 - u) * 8)) * (0.75 + 0.25 * min(1, (1 - t) * 4)), uv0=(k.rnd(0, 3), 0))
        for y in (r0 + 0.22, r1 - 0.22): run_x(k, dark, a2, b2, y, 0.025, 0.04, 0.03, skip='xXz')
        # split canes standing proud of the backing, each its own width and tone
        n = int(w / 0.075)
        for i in range(n):
            with k.detail(3 if i % 3 else 0):
                lath(k, k.any((warm, warm, pale, mid)), a2 + (i + k.rnd(.35, .65)) * w / n, (r0 + r1) / 2, -0.02, k.rnd(.03, .05), r1 - r0, k.rnd(.015, .03), var=.45)
        run_x(k, dark, a2, b2, r1 + 0.075, 0, 0.15, 0.2, bev=0.012)
        for j, (y0, y1) in enumerate(ROWS_UP):
            # Through the sunlit clerestory the thin framing throws no hard bars; the wash is softened in view/dojo.js.
            grp = 'lattice' if clear else k.g
            with k.group(grp, noshadow=1, nogi=1):
                if j: run_x(k, dark, a2, b2, y0 - 0.075, 0, 0.15, 0.18, bev=0.01)
            n = max(1, round(w / 1.6)); dw = w / n
            for i in range(n):
                p0 = a2 + i * dw
                with k.group(grp, noshadow=1, nogi=1):
                    if i: post(k, dark, p0, y0, 0, 0.07, y1 - y0, 0.08, skip='yY')
                vv = (v(cx, j) if callable(v) else v) * k.rnd(.88, 1.08)
                pane(p0, y0, p0 + dw, y1, -0.02, vv, warm_, .15)
                with k.group('lattice', noshadow=1, nogi=1):
                    lattice(p0, y0, p0 + dw, y1, -0.018, max(3, round(dw / 0.3)), 4, w=0.026)
    for x in stops: post(k, dark, x, G + FASCIA, 0.02, 0.26, H - G - FASCIA, 0.28, bev=0.015, skip='y')
    run_x(k, dark, x0, x1, H - 0.1, 0, 0.2, 0.24)
    with k.at((x0 + x1) / 2, G + 0.12, -depth / 2, pitch=PI / 2): sheet(k, dark, 0, 0, 0, x1 - x0, depth)
    if joists:
        n = int((x1 - x0) / 0.45)
        for i in range(n): run_z(k, dark if i % 3 else mid, x0 + (i + .5) * (x1 - x0) / n, G + 0.05, -depth, -0.1, 0.09, 0.14, skip='YzZ', var=.3)


# ---------------------------------------------------------------- floor
MX0, MX1, MZ = -8.6, 6.9, 4.5
edge = lambda x, z: 0.55 + 0.45 * sstep(0, 1.6, min(x - X0, BACK - x, z - Z0, Z1 - z))
for (a, b, c, d) in ((X0, Z0, BACK, -MZ), (X0, MZ, BACK, Z1), (X0, -MZ, MX0, MZ), (MX1, -MZ, BACK, MZ)):
    floor_sheet(k, floor, a, b, c, d, 0, max(1, int((c - a) / 1.5)), max(1, int((d - b) / 1.2)), edge)
# Each mat is its own piece, a shade apart from its neighbours and paler where feet wear the middle.
for r in range(9):
    z0 = -MZ + r; x = MX0; first = 0.9 + (r % 3) * 0.6
    while x < MX1 - 0.01:
        x2 = min(MX1, x + (first if x == MX0 else 1.9))
        if MX1 - x2 < 0.5: x2 = MX1
        t = k.rnd(.9, 1.0)

        def sh(px, pz, t=t):
            worn = math.exp(-((px + 0.5) ** 2 / 14 + pz ** 2 / 5))
            e = 0.82 + 0.18 * sstep(0, 1.2, min(px - MX0, MX1 - px, MZ - abs(pz)))
            g = t * e * (0.9 + 0.1 * worn); return (g, g, g * (0.97 + 0.03 * worn))
        floor_sheet(k, tat, x, z0, x2, z0 + 1, TOP, 2, 1, sh, uv=lambda px, pz: (px - MX0, pz + MZ))
        x = x2
for s in (-1, 1): run_x(k, ebony, MX0 - 0.1, MX1 + 0.1, 0.017, s * (MZ + 0.05), 0.034, 0.1, skip='y')
for x in (MX0 - 0.05, MX1 + 0.05): run_z(k, ebony, x, 0.017, -MZ, MZ, 0.1, 0.034, skip='y')

# ---------------------------------------------------------------- side walls and galleries
SIDE = [-11, -8.5, -6.75, -5, -2.5, 0, 2.5, 5, 7, BACK]
GAL = [-11, -8.5, -5, 0, 5, 7]
with k.at(0, 0, Z0): wall(SIDE, lambda i: 0.62 - 0.015 * i, 0.04)                       # sun side
with k.at(0, 0, -5): gallery(GAL, lambda x, j: 0.95 if j else 0.8, 0.05, clear=True)
with k.at(0, 0, Z1, PI): wall([-x for x in SIDE[::-1]], lambda i: 0.21 + 0.01 * i, -0.08, solid=(1, 5))       # shaded side; local x = -X
with k.at(0, 0, 5, PI): gallery([-x for x in GAL[::-1]], lambda x, j: 0.24 if j else 0.2, -0.02)

for x, z in ((-5, -5), (5, -5), (-5, 5), (5, 5), (0, -5), (0, 5), (7, -1.8), (7, 1.8), (7, -5), (7, 5), (-8.5, -5), (-8.5, 5)):
    post(k, mid, x, 0, z, 0.3, G + 0.02, 0.3, bev=0.02, skip='yY', var=.15)
    post(k, dark, x, 0, z, 0.33, 0.1, 0.33, bev=0.01, skip='y')
    if abs(z) == 5 and x < 7: run_z(k, dark, x, G - 0.12, z, math.copysign(7, z), 0.14, 0.22, bev=0.01)

# ---------------------------------------------------------------- ceiling
with k.at((X0 + 7) / 2, H, 0, pitch=PI / 2): sheet(k, dark, 0, 0, 0, 7 - X0, 10.4)
for i in range(12): run_z(k, dark, X0 + 0.8 + i * 1.5, H - 0.15, -5, 5, 0.16, 0.3, skip='YzZ')
for z in (-2.5, 0, 2.5): run_x(k, ebony, X0, 7, H - 0.06, z, 0.12, 0.12, skip='Y')
with k.detail(2):
    for i in range(36): run_z(k, ebony, X0 + 0.25 + i * 0.5, H - 0.03, -5, 5, 0.05, 0.06, skip='YzZ')


# ---------------------------------------------------------------- furnishings
def art_uv(i):
    """Cells of art_dojo.webp (art.py)."""
    if i < 4: u0, u1, v0, v1 = i * .25, i * .25 + .25, .25, 1
    elif i == 4: u0, u1, v0, v1 = 0, .5, 0, .25
    else: u0 = .5 + (i - 5) / 16; u1, v0, v1 = u0 + 1 / 16, 0, .25
    e = 0.002
    return [(u0 + e, v0 + e), (u1 - e, v0 + e), (u1 - e, v1 - e), (u0 + e, v1 - e)]


def scroll(i, x, y, z, w=0.52):
    h = w * 3
    (u0, v0), _, (u1, v1), _ = art_uv(i)
    k.grid(art, lambda u, v: (x + (u - .5) * w, y + (v - .5) * h, z + 0.012 + 0.006 * math.sin(v * 9) * (1 - v) + 0.02 * (1 - v) ** 3), 1, 8, True, uv=lambda u, v: (lerp(u0, u1, u), lerp(v0, v1, v)))
    k.rod(ebony, (x - w / 2 - 0.01, y + h / 2, z + 0.012), (x + w / 2 + 0.01, y + h / 2, z + 0.012), 0.01, 6)
    k.rod(ebony, (x - w / 2, y - h / 2, z + 0.032), (x + w / 2, y - h / 2, z + 0.032), 0.016, 8)
    for s in (-1, 1):
        k.rod(F_['white'], (x + s * w / 2, y - h / 2, z + 0.032), (x + s * (w / 2 + 0.04), y - h / 2, z + 0.032), 0.02, 8)
        stick(k, F_['cord'], (x + s * w * .3, y + h / 2, z + 0.012), (x, y + h / 2 + 0.16, z + 0.01), 0.004, 3)


def blade(name, x, y, z, flip=1, s=1.0, tris=None):
    """A scanned sword lying along X, its flat toward +Z."""
    L = P.size(name)[1] * s
    with k.at(x - flip * L / 2, y, z, 0 if flip > 0 else PI):
        with k.at(0, 0, 0, roll=-PI / 2): P.put(name, 0, 0, 0, yaw=PI / 2, s=s, tris=tris)


def scabbard(x, y, z, L=1.0, mat=None, flip=1):
    """Sheathed sword: wrapped grip, guard, collar and a flattened lacquered scabbard."""
    at = lambda u: (x + flip * L * (u - .5), y - 0.035 * L * math.sin(PI * u), z)
    path = lambda u0, u1, n: [at(lerp(u0, u1, i / n)) for i in range(n + 1)]
    sweep(k, F_['cloth'], path(0, 0.27, 14), lambda u: (0.018 - 0.002 * math.sin(PI * u), 0.0125), 8)
    sweep(k, G_['iron'], path(-0.004, 0.02, 1), lambda u: (0.019, 0.0135), 8)
    sweep(k, G_['iron'], path(0.265, 0.28, 1), lambda u: (0.0195, 0.014), 8)
    g = at(0.285)
    with k.at(*g, roll=PI / 2): k.lathe(G_['iron'], [(0.001, -0.004), (0.036, -0.004), (0.04, -0.001), (0.04, 0.001), (0.036, 0.004), (0.001, 0.004)], n=14, sx=1.1)
    sweep(k, G_['bronze'], path(0.29, 0.315, 1), lambda u: (0.021, 0.012), 8)
    sweep(k, mat or F_['lacquer'], path(0.31, 1.0, 10), lambda u: (0.02 - 0.006 * u, 0.0115 - 0.003 * u), 8)
    sweep(k, G_['bronze'], path(0.95, 1.003, 2), lambda u: (0.0152 - 0.004 * u * u, 0.0094 - 0.002 * u * u), 8)
    with k.detail(3):
        # diamond wrapping of the grip and a cord tied on the scabbard
        for i in range(9):
            u = 0.035 + i * 0.026
            sweep(k, F_['cream'], path(u, u + 0.008, 1), lambda q: (0.0185 - 0.002 * math.sin(PI * u / 0.27), 0.013), 6, cap=False)
        sweep(k, F_['cord'], path(0.36, 0.4, 3), lambda u: (0.0225, 0.0145), 8)


def rack(x, z, n=5, w=1.1, h=1.9, fine=True):
    """Freestanding weapon stand with shaped uprights."""
    with k.at(x, 0, z):
        member(k, ebony, 0, 0.04, 0, w, 0.08, 0.46, bev=0.012)
        member(k, dark, 0, 0.11, 0, w - 0.12, 0.06, 0.34, bev=0.01)
        ys = [0.55 + j * (h - 0.75) / max(1, n - 1) for j in range(n)]
        for s in (-1, 1):
            ux = s * w * 0.28
            k.side(dark, [(-0.12, 0.14), (0.12, 0.14), (0.05, 0.5), (0.04, h - 0.1), (0.0, h), (-0.05, h - 0.1), (-0.06, 0.5)], 0.05, ux, bev=0.006)
            for y in ys: k.side(dark, [(0.03, y - 0.07), (0.08, y - 0.06), (0.15, y - 0.035), (0.18, y - 0.005), (0.185, y + 0.03), (0.17, y + 0.03), (0.155, y + 0.005), (0.12, y), (0.03, y + 0.004)], 0.04, ux)
        for y in (0.4, h - 0.25): member(k, dark, 0, y, -0.01, w * 0.56, 0.06, 0.03, skip='xX')
        for j, y in enumerate(ys):
            f = 1 if j % 2 else -1; kind = j % 4
            if fine and kind in (1, 3):
                bx = k.rnd(-.03, .03)
                with k.below(3): blade('katana', bx, y + 0.014, 0.11, f, 1.05, 700)
                with k.detail(3): blade('katana', bx, y + 0.014, 0.11, f, 1.05, 2400)
            elif j == 0: k.rod(pale, (-0.75, y + 0.02, 0.11), (0.75, y + 0.02, 0.11), 0.016, 8)
            else: scabbard(k.rnd(-.04, .04), y + 0.05, 0.11, k.rnd(1.0, 1.15), F_['red'] if kind == 2 else F_['lacquer'] if kind else pale, f)


def staves(x, z, n=7, w=0.9):
    """Upright rack of staves and spears."""
    with k.at(x, 0, z):
        member(k, dark, 0, 0.05, 0, w, 0.1, 0.3, bev=0.01)
        for s in (-1, 1): post(k, dark, s * (w / 2 - 0.04), 0.1, -0.08, 0.06, 1.5, 0.06)
        member(k, dark, 0, 1.45, -0.04, w, 0.07, 0.14, bev=0.008)
        for i in range(n):
            px = -w / 2 + 0.12 + i * (w - 0.24) / (n - 1); top = k.rnd(1.8, 2.2)
            k.rod(pale if i % 3 else F_['lacquer'], (px, 0.1, 0.06), (px, top, 0.03), 0.015, 6)
            if i % 3 == 0:
                k.lathe(G_['steel'], [(0.016, 0), (0.03, 0.08), (0.001, 0.28)], px, top, 0.03, 4, sz=0.3, smooth=False)
                k.lathe(F_['cord'], [(0.04, -0.1), (0.018, 0.0)], px, top, 0.03, 6)


def sprig(x, y, z, s=1.0):
    """Sakaki branch: curving stems set with alternate oval leaves."""
    base = V((x, y, z))
    for b in range(5):
        a = b * 1.3 + k.rnd(0, .5); lean = 0.13 * s * (0.25 if b == 0 else 1); hgt = (0.42 if b == 0 else 0.3) * s * k.rnd(.8, 1.1)
        o = V((math.cos(a), 0, math.sin(a)))
        pts = catmull([base - V((0, 0.03, 0)), base + o * lean * .3 + V((0, hgt * .5, 0)), base + o * lean + V((0, hgt, 0))], 4)
        k.tube(dark, pts, lambda u: 0.005 * s * (1 - .7 * u), 4)
        for i in range(11):
            u = 0.3 + i * 0.07; p = pts[min(len(pts) - 1, int(u * (len(pts) - 1)))]
            c = a + (1.1 if i % 2 else -1.1) + k.rnd(-.4, .4)
            d = V((math.cos(c), k.rnd(.35, .9) + (0.8 if i == 10 else 0), math.sin(c)))
            with k.detail(3 if i % 3 == 1 else 0):
                leafblade(k, leaf, p, d, k.rnd(.07, .1) * s, 0.04 * s, 0.3, k.rnd(-.6, .6), 4 if i % 3 == 1 else 3)


def rooflet(x, y, z, w, d, rise, mat=ebony, over=0.12):
    """Gabled shrine roof of lapped shingles with a concave sweep, ridge along X."""
    W2 = w + 2 * over; rows = 14
    for s in (-1, 1):
        def f(u, v, s=s, dn=0.0): return (x + (u - .5) * W2, y + rise * max(0, 1 - v) ** 1.6 - dn, z + s * v * (d / 2 + over))
        k.grid(mat, lambda u, v, f=f: f(u, v, dn=0.012), 1, 6, True, flip=s > 0)
        k.grid(mat, lambda u, v, f=f: f(u, v, dn=0.04), 1, 6, True, flip=s < 0)
        for r in range(rows):
            v0, v1 = r / rows, (r + 1) / rows + 0.02
            with k.detail(3 if r % 2 else 0):
                k.grid(mat, lambda u, v, f=f, v0=v0, v1=v1: f(u, lerp(v0, v1, v), dn=0.008 * (1 - v)), 1, 1, False, flip=s > 0)
                k.grid(mat, lambda u, v, f=f, v1=v1: f(u, v1, dn=0.012 * v), 1, 1, False, flip=s > 0)
        for e in (0, 1):
            sweep(k, dark, [f(e, i / 8, dn=0.02) for i in range(9)], lambda u: (0.032 - 0.01 * u, 0.014), 6, up=(1, 0, 0))
        run_x(k, dark, f(0, 1)[0], f(1, 1)[0], y - 0.022, f(0, 1)[2], 0.04, 0.03, bev=0.006)
        with k.detail(3):
            for i in range(9):
                u = (i + .5) / 9; strut(k, dark, f(u, 0.6, dn=0.05), f(u, 0.97, dn=0.05), 0.018, 0.02)
    for s in (-1, 1):
        gx = x + s * w / 2; k.add(dark, [(gx, y, z - d / 2), (gx, y, z + d / 2), (gx, y + rise * .9, z)], [(0, 1, 2), (2, 1, 0)])
    member(k, ebony, x, y + rise, z, W2 + 0.04, 0.06, 0.08, bev=0.012)
    for s in (-1, 1):
        for q in (-1, 1): brace(k, ebony, (x + s * (w / 2 + 0.05), y + rise - 0.05, z - q * 0.08), (x + s * (w / 2 + 0.05), y + rise + 0.16, z + q * 0.1), 0.022, 0.04)
    for i in (-1, 0, 1):
        with k.at(x + i * w * .28, y + rise + 0.05, z, pitch=PI / 2): k.lathe(ebony, [(0.001, -0.08), (0.022, -0.08), (0.027, 0), (0.022, 0.08), (0.001, 0.08)], n=8)


def shide(x, y, z, s=1.0):
    """Folded paper streamer: overlapping leaves stepping down in a zigzag."""
    v, F = [], []
    for j in range(4):
        sg = 1 if j % 2 else -1; o = sg * 0.013 * s; yy = y - j * 0.045 * s; zz = z + j * 0.004 * s
        w, h = 0.017 * s, 0.058 * s; n = len(v)
        v += [(x + o - w, yy, zz), (x + o + w, yy - 0.004 * s, zz + 0.003 * s), (x + o + w + sg * 0.004 * s, yy - h, zz + 0.012 * s), (x + o - w + sg * 0.004 * s, yy - h + 0.004 * s, zz + 0.008 * s)]
        F += [(n, n + 3, n + 2, n + 1), (n + 1, n + 2, n + 3, n)]
    k.add(F_['white'], v, F)


def shrine(x, y, z):
    """Tall slatted stand carrying a small roofed shrine and its offerings."""
    with k.at(x, y, z):
        member(k, ebony, 0, 0.05, 0, 0.95, 0.1, 0.56, bev=0.015)
        member(k, dark, 0, 0.14, 0, 0.8, 0.08, 0.46, bev=0.01)
        top, hw, hd = 1.4, 0.33, 0.18
        for sx in (-1, 1):
            for sz in (-1, 1): post(k, ebony, sx * hw, 0.18, sz * hd, 0.065, top - 0.18, 0.065, bev=0.008)
        for i in range(1, 7):
            for sz in (-1, 1): post(k, dark, -hw + i * 2 * hw / 7, 0.18, sz * hd, 0.04, top - 0.18, 0.025, skip='yY')
        for i in range(1, 4):
            for sx in (-1, 1): post(k, dark, sx * hw, 0.18, -hd + i * 2 * hd / 4, 0.025, top - 0.18, 0.04, skip='yY')
        for yy in (0.36, 1.2):
            for sz in (-1, 1): member(k, ebony, 0, yy, sz * (hd + 0.015), 2 * hw, 0.04, 0.03, skip='xX')
        member(k, ebony, 0, top + 0.03, 0, 1.0, 0.06, 0.6, bev=0.012)
        member(k, dark, 0, top - 0.03, 0, 0.82, 0.06, 0.48)
        for s in (-1, 1): brace(k, dark, (s * hw, top - 0.2, 0.15), (s * (hw + 0.12), top - 0.02, 0.15), 0.04)
        t = top + 0.06
        member(k, dark, 0, t + 0.04, -0.08, 0.58, 0.08, 0.34, bev=0.01)
        for i in range(3): member(k, mid, 0, t + 0.012 + i * 0.025, 0.16 - i * 0.03, 0.22, 0.025, 0.04, bev=0.004, skip='y')
        for s in (-1, 1): brace(k, dark, (s * 0.115, t, 0.19), (s * 0.115, t + 0.08, 0.09), 0.015, 0.03)
        member(k, ebony, 0, t + 0.25, -0.1, 0.46, 0.34, 0.24)
        for i in (-1, 1):
            member(k, mid, i * 0.105, t + 0.24, 0.025, 0.2, 0.28, 0.015)
            for q in range(5): lath(k, dark, i * 0.105 - 0.07 + q * 0.035, t + 0.27, 0.033, 0.012, 0.16, 0.008)
            disc(k, G_['gold'], i * 0.022, t + 0.22, 0.033, 0.014, 0.004, 10)
            with k.at(i * 0.022, t + 0.205, 0.042, pitch=PI / 2): k.torus(G_['gold'], 0, 0, 0, 0.014, 0.003, 10, 4)
            for q in (-1, 1):
                for c in (-1, 1):
                    cx, cy = i * 0.105 + c * 0.098, t + 0.24 + q * 0.138
                    k.front(G_['gold'], [(cx, cy), (cx - c * 0.05, cy), (cx - c * 0.035, cy - q * 0.016), (cx - c * 0.016, cy - q * 0.016), (cx - c * 0.016, cy - q * 0.035), (cx, cy - q * 0.05)], 0.005, 0.035)
        for s in (-1, 1): k.cyl(ebony, s * 0.25, t + 0.08, 0.07, 0.02, 0.36, 8)
        member(k, ebony, 0, t + 0.44, -0.06, 0.58, 0.05, 0.36)
        rooflet(0, t + 0.47, -0.06, 0.5, 0.32, 0.26)
        rope = sagpts((-0.25, t + 0.41, 0.1), (0.25, t + 0.41, 0.1), 0.05, 36)
        sweep(k, F_['straw'], rope, lambda u: ((0.008 + 0.012 * math.sin(PI * u) ** 0.6),) * 2, 9, lobes=3, twist=5, depth=0.35)
        for i in (-1, 0, 1):
            px = i * 0.15; shide(px, t + 0.41 - 0.05 * (1 - (px / 0.25) ** 2), 0.108, 0.8)
        for s in (-1, 1):
            P.put('vase', s * 0.4, t, 0.12, h=0.19, tone=0.8); sprig(s * 0.4, t + 0.17, 0.12, 0.85)
            P.put('brass', s * 0.19, t, 0.2, h=0.11)
            P.put('candlestick', s * 0.3, t, 0.22, h=0.08, tone=0.8)
            k.lathe(F_['wax'], [(0.012, 0), (0.012, 0.07), (0.011, 0.078), (0.006, 0.074), (0.001, 0.074)], s * 0.3, t + 0.078, 0.22, 10)
            k.lathe(flame, [(0.001, 0), (0.007, 0.008), (0.008, 0.015), (0.005, 0.026), (0.0005, 0.04)], s * 0.3, t + 0.156, 0.22, 8)


# ---------------------------------------------------------------- the shrine end
# Local frame: +X runs toward +Z (screen right seen from the entrance), +Z faces the hall.
D = BACK - 7.0
with k.at(7, 0, 0, -PI / 2):
    gallery([-5, -1.8, 1.8, 5], lambda x, j: (0.42 if x < 0 else 0.3 if x == 0 else 0.25) * (1.1 if j else 0.92), 0.0, depth=D + 0.2)
    member(k, ebony, 0, 0.11, -D / 2 - 0.05, 10, 0.22, D - 0.1, bev=0.015, skip='yz')
    run_x(k, dark, -5, 5, 0.225, -0.16, 0.02, 0.14, skip='y')
    with k.at(0, 0, -D):
        aw = 3.6
        sheet(k, clay, 0, 1.7, 0.0, aw, 3.0, 8, 6, lambda u, v: (0.62 + 0.38 * sstep(0, .18, min(u, 1 - u))) * (0.6 + 0.4 * sstep(0, .25, 1 - v)) * (0.8 + 0.2 * sstep(0, .2, v)))
        for s in (-1, 1):
            with k.at(s * aw / 2, 0, D / 2, -s * PI / 2):
                sheet(k, clay, 0, 1.7, 0, D, 3.0, 4, 4, lambda u, v, s=s: 0.5 + 0.3 * (u if s > 0 else 1 - u))
            run_z(k, dark, s * aw / 2, G - 0.1, 0, D, 0.16, 0.2)
            scroll(0 if s < 0 else 1, s * 1.12, 1.72, 0.0)
        shrine(0, 0.22, 0.42)
        P.put('vase2', -1.15, 0.22, 0.3, yaw=0.6, h=0.42, tone=0.7)
        P.put('stand', 1.12, 0.22, 0.35, s=1.8); blade('katana', 1.12, 0.22 + 0.128 * 1.8 + 0.016, 0.35 + 0.004, 1, 1.0, 2400)
        for s in (-1, 1):
            a, b = sorted((s * 1.9, s * 4.9))
            for x in (a, b): post(k, dark, x, 0.2, 0.03, 0.16, G, 0.16, skip='yz')
            with k.at(0, 0.2, 0):
                n = 3; dw = (b - a - 0.16) / n
                for i in range(n): shoji(a + 0.08 + (i + .5) * dw, 0, dw, HEAD - 0.2, 0.02 * (i % 2), 0.3 if s < 0 else 0.26)
                run_x(k, dark, a, b, HEAD - 0.12, 0.02, 0.16, 0.14, bev=0.01, skip='z')
                transom(a + 0.08, b - 0.08, HEAD - 0.04, G - 0.08, 0, 0.26)
            with k.at(s * 5, 0, D / 2, -s * PI / 2):
                shoji(0, 0.22, D - 0.2, HEAD - 0.22, 0.0, 0.34 if s < 0 else 0.26)
                run_x(k, dark, -D / 2, D / 2, HEAD + 0.09, 0, 0.18, 0.14)
                transom(-D / 2 + 0.1, D / 2 - 0.1, HEAD + 0.18, G + 0.12, 0, 0.26)
            with k.at((a + b) / 2, 0.22, 0):
                rack(-0.3 * s, 0.5, 5)
                staves(s * 0.95, 0.3, 5, 0.7)
for s in (-1, 1):
    with k.at(BACK, 0, s * 6, -PI / 2):
        sheet(k, ebony, 0, 1.6, 0, 2.0, 3.2)
        for i in range(10): member(k, mid, -0.9 + i * 0.2, 1.6, 0.02, 0.19, 3.2, 0.03, axis=1, skip='yYz', var=.3)
    with k.at(7.8, G + 0.12, s * 6, pitch=PI / 2): sheet(k, dark, 0, 0, 0, 1.8, 2.2)

# ---------------------------------------------------------------- the entrance end
with k.at(X0, 0, 0, PI / 2):
    wall([-7, -5, -1.7, 1.7, 5, 7], 0.28, -0.02, solid=(1, 2, 3))
    gallery([-5, -1.7, 1.7, 5], 0.24, -0.02, depth=0.3, joists=False)
    for s in (-1, 1):
        cx = s * 0.62
        member(k, ebony, cx, 1.15, 0.06, 1.2, 2.3, 0.06)
        for j in range(3): member(k, mid, cx, 0.45 + j * 0.72, 0.1, 0.92, 0.56, 0.03, bev=0.01, skip='z')
        cube(k, G_['bronze'], s * 0.12, 1.1, 0.13, 0.04, 0.22, 0.03)
    run_x(k, dark, -1.45, 1.45, 2.4, 0.1, 0.2, 0.2, bev=0.015)
    for s in (-1, 1): post(k, dark, s * 1.32, 0, 0.1, 0.18, 2.4, 0.2, bev=0.012)
    with k.at(0, 4.1, 0.2, pitch=0.12):
        member(k, ebony, 0, 0, 0, 1.9, 1.0, 0.08, bev=0.015)
        k.panel(art, 0, 0, 0.045, 1.7, 0.85, uv=art_uv(4))
    scroll(2, -3.35, 1.3, 0.03, 0.56)
    for i in range(8):
        x = 2.65 + i * 0.2
        cube(k, pale, x, 1.5, 0.03, 0.15, 0.6, 0.02); k.panel(art, x, 1.5, 0.042, 0.15, 0.6, uv=art_uv(5 + i))
    run_x(k, dark, 2.5, 4.2, 1.85, 0.05, 0.06, 0.06)
with k.at(-1.25, 0, Z1, PI): scroll(3, 0, 1.25, 0.03, 0.6)

# ---------------------------------------------------------------- the life of a working hall
for x, z in ((-10.3, -6.3), (-10.3, 6.3), (7.9, 6.3), (7.9, -6.3)): floor_decal(k, 'stain', x, z, 1.2, 1.0, k.rnd(0, 3))
for i in range(7): floor_decal(k, 'edge', -9.5 + i * 2.4, 6.7, 2.4, 0.4, PI); floor_decal(k, 'edge', -9.5 + i * 2.4, -6.7, 2.4, 0.4, 0)


def cushions(x, y, z):
    a = k.rnd(-.2, .2)
    for i in range(k.q.randint(2, 5)): pillow(k, F_['indigo'] if i % 2 else F_['cloth'], x, y + 0.045 + i * 0.085, z, 0.55, 0.09, 0.55, 0.5, 8, 4, yaw=a + k.rnd(-.1, .1))


def drum(x, y, z, yaw):
    with k.at(x, y, z, yaw):
        for s in (-1, 1):
            for q in (-1, 1): brace(k, dark, (s * 0.3, 0, q * 0.3), (s * 0.3, 0.75, -q * 0.12), 0.06)
        member(k, dark, 0, 0.3, 0, 0.66, 0.05, 0.05)
        with k.at(0, 0.85, 0, roll=PI / 2):
            k.lathe(warm, [(0.3, -0.38), (0.36, -0.2), (0.38, 0), (0.36, 0.2), (0.3, 0.38)], n=20)
            for s in (-1, 1):
                with k.at(0, s * 0.38, 0, roll=0 if s > 0 else PI):
                    k.lathe(F_['cream'], [(0.31, -0.04), (0.315, 0.0), (0.3, 0.012), (0.001, 0.015)], n=20)
                    for i, px, pz, a in k.ring_of(20, 0.318): cube(k, G_['iron'], px, -0.025, pz, 0.02, 0.02, 0.02)


with k.detail(1, name='clutter'):
    drum(-10.2, 0, -5.8, 0.5)
    with k.at(7.8, 0, 6.5, PI): staves(0, 0, 6, 0.8)
with k.detail(2, name='clutter'):
    cushions(-10.4, 0, 6.3); cushions(-10.4, 0, 5.6); cushions(6.2, 0, 6.5); cushions(-4.6, 0, 6.5)
    P.put('bucket', -7.6, 0, 6.55, yaw=0.4); P.put('bucket', -7.15, 0, 6.6, yaw=2.0, s=0.9)
    with k.at(7.8, 0, -6.5): rack(0, 0, 3, 0.9, 1.4, False)
k.export()
