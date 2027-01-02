"""Procedural clutter and architectural trim for the finale sets.
Everything here is visual only. `Keep` holds the places clutter must stay out of: anchors, routes,
cover and interaction points. Callers wrap their dressing in k.own(seed) so the layout is untouched."""
from arch import *


class Keep:
    """Keep-out areas on the ground plane."""

    def __init__(self, k, anchors=1.0, cover=0.5):
        self.k = k; self.pts = []; self.segs = []; self.boxes = []; self.taken = []
        for p in getattr(k, 'anchors', {}).values(): self.pt(p[0], p[2], anchors, p[1])
        for c in k.cols:
            if c.get('tag') in ('cover', 'vault') and 'box' in c:
                x, y, z, sx, sy, sz = c['box']; yaw = c.get('yaw', 0); ca, sa = abs(math.cos(yaw)), abs(math.sin(yaw))
                ex, ez = (sx * ca + sz * sa) / 2 + cover, (sx * sa + sz * ca) / 2 + cover
                self.boxes.append((x - ex, z - ez, x + ex, z + ez, y - sy / 2))

    def pt(self, x, z, r=1.0, y=None): self.pts.append((x, z, r, y)); return self
    def box(self, x0, z0, x1, z1, y=None): self.boxes.append((min(x0, x1), min(z0, z1), max(x0, x1), max(z0, z1), y)); return self

    def path(self, pts, r=1.0):
        for a, b in zip(pts, pts[1:]): self.segs.append((a, b, r))
        return self

    def free(self, x, y, z, r=0.2):
        near = lambda h: h is None or abs(h - y) < 2.5
        for px, pz, pr, py in self.pts + self.taken:
            if near(py) and math.hypot(x - px, z - pz) < pr + r: return False
        for x0, z0, x1, z1, py in self.boxes:
            if near(py) and x0 - r < x < x1 + r and z0 - r < z < z1 + r: return False
        for a, b, pr in self.segs:
            if not near(a[1]) and not near(b[1]): continue
            dx, dz = b[0] - a[0], b[2] - a[2]; t = max(0, min(1, ((x - a[0]) * dx + (z - a[2]) * dz) / (dx * dx + dz * dz + 1e-9)))
            if math.hypot(x - a[0] - dx * t, z - a[2] - dz * t) < pr + r: return False
        return True

    def take(self, x, y, z, r): self.taken.append((x, z, r, y))


def along(k, keep, a, b, y, items, every=4.0, out=0.35, chance=0.7, margin=0.5):
    """Scatter clusters along the foot of a wall from a to b (visible side as in k.wall).
    items: [(weight, radius, fn(k, (x, y, z), yaw))], fn builds facing away from the wall."""
    a, b = np.array(a, float), np.array(b, float); L = np.linalg.norm(b - a); d = (b - a) / L; n = np.array([-d[1], d[0]])
    yaw = math.atan2(n[0], n[1]); tot = sum(i[0] for i in items); u = margin + k.r(0, every); placed = 0
    while u < L - margin:
        if k.r() < chance:
            q = k.r(0, tot)
            for w, r, fn in items:
                q -= w
                if q <= 0: break
            p = a + d * u + n * (out + r * .5)
            if keep is None or keep.free(p[0], y, p[1], r):
                fn(k, (p[0], y, p[1]), yaw); placed += 1
                if keep: keep.take(p[0], y, p[1], r)
        u += every * k.r(.6, 1.4)
    return placed


def scatter(k, keep, box, y, n, fn, r=0.05, tries=4):
    """n small things spread over a rectangle."""
    x0, z0, x1, z1 = box
    for _ in range(n):
        for _ in range(tries):
            x, z = k.r(x0, x1), k.r(z0, z1)
            if keep is None or keep.free(x, y, z, r): fn(k, (x, y, z)); break


# ------------------------------------------------------------------ small litter
def can(k, p, col=None, lying=True):
    m = k.c(col or k.pick(['#8a2a24', '#8a8e90', '#2a4a7a', '#a08a30', '#3a6a40']), 'metal')
    with k.at(p[0], p[1] + (.033 if lying else 0), p[2], k.r(0, 6.3), pitch=PI / 2 if lying else 0):
        k.lathe(m, [(0, 0), (.033, 0), (.033, .11), (.027, .12), (0, .118)], n=6, hard=50)


def bottle(k, p, col=None, lying=True):
    m = k.c(col or k.pick(['#3a5a2a', '#5a3a1a', '#6a7a74']), 'gloss')
    with k.at(p[0], p[1] + (.04 if lying else 0), p[2], k.r(0, 6.3), pitch=PI / 2 if lying else 0):
        k.lathe(m, [(0, 0), (.038, 0), (.038, .17), (.014, .23), (.014, .28), (0, .28)], n=6, hard=50)


def cup(k, p, lying=True):
    with k.at(p[0], p[1] + (.04 if lying else 0), p[2], k.r(0, 6.3), pitch=PI / 2 - .1 if lying else 0):
        k.lathe('paperw', [(0, 0), (.03, 0), (.043, .11), (.046, .112), (.04, .125), (0, .125)], n=7)
        k.lathe('card', [(.037, .04), (.042, .08)], n=7)


def wad(k, p, s=None):
    s = s or k.r(.03, .06); g = displace(g_ball(1, 5, 4), .3, 3, k.r(0, 40))
    k.add(k.c(k.pick(['#9a9688', '#7a7468', '#8a7c64'])), g, T(p[0], p[1] + s * .6, p[2]) @ R(k.r(0, 6)) @ S(s, s * .8, s))


def scrap(k, p, s=.14, mat=None):
    """A curled sheet of paper or card."""
    m = mat or k.pick(['paperw', 'paperw', 'card2', 'grey']); a = k.r(0, 6.3); c, sn = math.cos(a), math.sin(a); lift = k.r(.005, .04)
    P = np.zeros((3, 2, 3))
    for i in range(3):
        for j in range(2):
            u, v = (j - .5) * s * 1.5, (i - 1) * s
            P[i, j] = (p[0] + u * c - v * sn, p[1] + .006 + (lift if i == 2 else 0), p[2] + u * sn + v * c)
    g = grid(P)
    if g.n[:, 1].mean() < 0: g = grid(P, flip=True)
    k.add(m, g)


def litter(k, p, n=5, r=.6):
    for _ in range(n):
        a, d = k.r(0, 6.3), k.r(0, r); q = (p[0] + math.cos(a) * d, p[1], p[2] + math.sin(a) * d)
        k.pick([can, can, bottle, cup, wad, wad, scrap, scrap])(k, q)


def chips(k, p, n=10, r=.5, mat='grey', s=.04):
    """Broken fragments, each an irregular lump."""
    for _ in range(n):
        a, d = k.r(0, 6.3), abs(k.rnd.gauss(0, r * .5)); q = s * k.r(.4, 1.6)
        t = k.r(0, 6); ring = [(math.cos(t + i * 1.257 + k.r(-.3, .3)) * q * k.r(.8, 1.5), 0, math.sin(t + i * 1.257 + k.r(-.3, .3)) * q * k.r(.8, 1.3)) for i in range(5)]
        V = np.array(ring + [(k.r(-.4, .4) * q, q * k.r(.5, 1.1), k.r(-.4, .4) * q)]) + (p[0] + math.cos(a) * d, p[1], p[2] + math.sin(a) * d)
        k.add(mat, flat(V, [[i, 5, (i + 1) % 5] for i in range(5)]))


def leaves(k, p, n=12, r=.8):
    for _ in range(n):
        a, d = k.r(0, 6.3), k.r(0, r); x, z = p[0] + math.cos(a) * d, p[2] + math.sin(a) * d; t = k.r(0, 6.3); s = k.r(.04, .07)
        c, sn = math.cos(t) * s, math.sin(t) * s; y = p[1] + .008
        V = [(x - c, y, z - sn), (x - sn * .5, y + .01, z + c * .5), (x + c, y, z + sn), (x + sn * .5, y + .01, z - c * .5)]
        g = flat(V, [[0, 1, 2], [0, 2, 3]])
        if g.n[0, 1] < 0: g = flat(V, [[0, 2, 1], [0, 3, 2]])
        k.add(k.c(k.pick(['#6a5428', '#7a5a24', '#5a4a2a', '#6a6a30'])), g)


def weeds(k, p, n=7, h=.25):
    for _ in range(n):
        t = k.r(0, 6.3); L = h * k.r(.5, 1.2); o = np.array([math.cos(t), 0, math.sin(t)]); s = np.array([-o[2], 0, o[0]]) * .015
        b = np.array(p, float) + o * k.r(0, .08); tip = b + o * L * .6 + (0, L, 0)
        V = np.array([b - s, b + s, tip]); k.add(k.c(k.pick(['#4a5a2a', '#5a6a30', '#6a6a3a'])), flat(np.vstack([V, V + o * .002]), [[0, 1, 2], [5, 4, 3]]))


# ------------------------------------------------------------------ clusters along walls (fn(k, p, yaw))
def stack(k, p, yaw):
    """Two or three cartons against a wall."""
    with k.at(*p, yaw):
        y = 0
        for i in range(k.rnd.randint(1, 3)):
            s = (k.r(.4, .6), k.r(.28, .42), k.r(.32, .45)); k.carton((k.r(-.06, .06), y, 0), s, k.r(-.25, .25), open_=False); y += s[1]
        if k.r() < .5: k.carton((.6, 0, .05), (.4, .3, .35), k.r(-.5, .5), open_=True)


def sacks(k, p, yaw):
    with k.at(*p, yaw):
        for i in range(k.rnd.randint(2, 4)): k.bag((k.r(-.5, .5), 0, k.r(-.1, .2)), k.r(.22, .34), k.pick(['rubber', 'rubber', k.c('#2a3a30', 'gloss')]))
        litter(k, (0, 0, .5), 3, .5)


def crates(k, p, yaw):
    with k.at(*p, yaw):
        m = k.pick(['timberc', 'timberc', k.c('#6a2a24', 'satin'), k.c('#2a4468', 'satin')])
        for i in range(k.rnd.randint(1, 3)): k.crate((0, i * .3, 0), (.55, .3, .4), k.r(-.15, .15), m)


def drum(k, p, yaw):
    m = k.c(k.pick(['#3a4a5a', '#5a3a2a', '#3a4a3a', '#6a6a60']), 'dull')
    with k.at(*p, k.r(0, 6)):
        k.lathe(m, [(.28, 0), (.29, .02), (.29, .28), (.305, .3), (.29, .32), (.29, .58), (.305, .6), (.29, .62), (.29, .88), (.27, .86), (0, .86)], n=10)
        k.cyl('iron', (.15, .86, 0), (.15, .88, 0), .03, n=6)


def leaning(k, p, yaw):
    """Boards or a pallet leant against the wall."""
    with k.at(*p, yaw):
        if k.r() < .5:
            with k.at(0, .55, -.1, pitch=1.35): k.pallet((0, 0, 0))
        else:
            for i in range(k.rnd.randint(3, 5)): k.box('timberc', (-.4 + i * .2, .9, -.12), (.14, k.r(1.6, 2.1), .03), pitch=-.16, roll=k.r(-.08, .08))


def flatcard(k, p, yaw):
    with k.at(*p, yaw):
        for i in range(k.rnd.randint(2, 4)): k.box(k.pick(['card', 'card2']), (k.r(-.1, .1), .01 + i * .015, k.r(-.05, .1)), (k.r(.6, .9), .012, k.r(.4, .6)), -1, yaw=k.r(-.3, .3), skip='y')


def tyres(k, p, yaw):
    with k.at(*p, yaw):
        for i in range(k.rnd.randint(1, 3)):
            k.lathe('black', [(.2, 0), (.3, 0), (.33, .05), (.33, .15), (.3, .2), (.2, .2), (.19, .1), (.2, 0)], (k.r(-.05, .05), i * .2, k.r(-.05, .05)), 12, hard=60)


def cone(k, p, yaw=0):
    o = k.c('#c85a20', 'satin')
    with k.at(*p, k.r(0, 1.5)):
        k.box('black', (0, .015, 0), (.36, .03, .36), -1, skip='y'); k.lathe(o, [(.14, .03), (.03, .68), (0, .68)], n=8)
        k.lathe('white', [(.098, .3), (.078, .42)], n=8)


def newsbundle(k, p, yaw):
    with k.at(*p, yaw + k.r(-.3, .3)):
        for i in range(k.rnd.randint(1, 2)):
            k.box('paperw', (0, .1 + i * .2, 0), (.42, .2, .3), yaw=i * .2, skip='y'); k.fdec('news', 0, .2 + i * .2, 0, .26, roll=i * .2, mat='sign')
            k.box('black', (0, .1 + i * .2, 0), (.012, .205, .305), -1, yaw=i * .2, skip='y')


def sweepings(k, p, yaw): litter(k, p, 6, .5); k.fdec('litter', p[0], p[1], p[2], 1.4)


def debris(k, p, yaw): chips(k, p, 12, .5, k.pick(['grey', 'cream']), .06); k.planks(p, 2, L=1.0)


ALLEY = [(3, .4, sacks), (2, .4, stack), (1.5, .35, crates), (1, .35, drum), (1.2, .4, leaning), (1.5, .4, flatcard), (.7, .35, tyres), (2, .4, sweepings), (1, .4, debris)]
STREET = [(3, .4, sweepings), (1.5, .4, stack), (1.2, .3, newsbundle), (1, .4, sacks), (1, .4, flatcard), (.6, .25, cone)]


# ------------------------------------------------------------------ wall fittings (face frame, +z out)
def meterbox(k, u, y, top=3.2):
    """Utility meters and conduit."""
    n = k.rnd.randint(1, 3)
    k.span('galv', u - .2 * n - .05, y, 0, u + .2 * n + .05, y + .5, .14, skip='z')
    k.span('dgrey', u - .2 * n, y + .05, .14, u + .2 * n, y + .45, .145, -1, skip='z')
    for i in range(n):
        x = u + (i - (n - 1) / 2) * .4
        k.lathe('steel', [(.1, 0), (.1, .06), (.08, .12), (0, .13)], (x, y + .75, .0), 8, axis=(0, 0, 1))
        k.cyl('galv', (x, y + .5, .05), (x, y + .68, .05), .02, n=4, caps=False)
        k.cyl('galv', (x, y + .84, .05), (x, top, .05), .02, n=4, caps=False)
    k.dec('leak1', (u, y - .5, 0), .5, 1.0)


def grille(k, u, y, w=.8, h=.5):
    """Louvred vent with a frame."""
    k.span('void', u - w / 2, y, 0, u + w / 2, y + h, .01, -1, skip='zxXyY')
    for a, b, c, d in ((u - w / 2 - .05, y - .05, u + w / 2 + .05, y), (u - w / 2 - .05, y + h, u + w / 2 + .05, y + h + .05), (u - w / 2 - .05, y, u - w / 2, y + h), (u + w / 2, y, u + w / 2 + .05, y + h)):
        k.span('iron', a, b, 0, c, d, .06, -1, skip='z')
    n = int(h / .08)
    for i in range(n): k.box('iron', (u, y + (i + .5) * h / n, .03), (w, .07, .01), -1, pitch=.6, skip='xX')


def cagelamp(k, u, y, glow=None):
    k.span('iron', u - .08, y - .1, 0, u + .08, y + .1, .04, -1, skip='z')
    k.tube('iron', [(u, y, .04), (u, y + .12, .2), (u, y + .1, .32)], .015, n=4, caps=False)
    k.lathe('green', [(.16, 0), (.05, .1), (0, .12)], (u, y, .32), 8)
    k.ball(glow or 'cream', (u, y - .02, .32), .05, 6)


def cables(k, L, y, n=3, every=3.0):
    """A bundle of cables clipped along a wall, sagging between fixings."""
    m = max(1, round(L / every))
    for j in range(n):
        for i in range(m):
            a, b = i * L / m, (i + 1) * L / m
            k.tube('cable', sag((a, y + j * .03, .04 + j * .01), (b, y + j * .03, .04 + j * .01), .05 + .08 * j + k.r(0, .1), 5), .012, n=3, caps=False)
    for i in range(1, m): k.box('iron', (i * L / m, y + .03, .04), (.04, .14, .08), -1, skip='z')


def downpipe(k, u, y0, y1, mat='iron', r=.05):
    k.pipe(mat, [(u, y1, .1), (u, y0 + .3, .1), (u, y0 + .12, .25)], r, 6, 2.5)
    k.span(mat, u - .14, y1 - .3, 0, u + .14, y1, .24, skip='z')
    k.fdec('stain1', u, y0, .4, .9)


def flyers(k, u, y, n=4, z=0.0):
    for i in range(n): k.sgn(k.pick([f'poster{k.rnd.randint(0, 7)}', 'notice', 'lease']), (u + i * .38 + k.r(-.05, .05), y + k.r(-.15, .15), z + i * .002), k.r(.28, .4), roll=k.r(-.12, .12))


def hood(k, u, y, w=1.6, out=.7, mat='iron'):
    """Small canopy over a doorway."""
    k.box(mat, (u, y, out / 2), (w, .05, out), pitch=.15)
    for s in (-1, 1): k.beam(mat, (u + s * (w / 2 - .1), y - .5, 0), (u + s * (w / 2 - .1), y - .05, out - .1), .03, bev=-1)


# ------------------------------------------------------------------ architectural trim
def moulding(k, mat, u0, u1, y, prof, z=0.0, caps=True):
    """Profile swept along a face frame. prof: [(out, up)] from the bottom at the wall round to the top."""
    P = np.array([[(u, y + v, z + o) for o, v in prof] for u in (u0, u1)])
    g = grid(P, hard=35)
    c = np.array([(u0 + u1) / 2, y + np.mean([v for _, v in prof]), z - .05])
    fl = ((g.v - c) * g.n).sum() < 0
    if fl: g = grid(P, hard=35, flip=True)
    k.add(mat, g)
    if caps:
        for i, s in ((0, -1), (1, 1)):
            V = np.array([P[i][j] for j, (o, v) in enumerate(prof) if o > 1e-4] + [(P[i][0][0], P[i][-1][1], z), (P[i][0][0], P[i][0][1], z)])
            cg = cap(V)
            if cg.n[0, 0] * s < 0: cg = cap(V, True)
            k.add(mat, cg)


def cornice(k, mat, L, y, s=1.0, dentils=0.0):
    """Stepped cornice whose top is at y."""
    prof = [(0, -.6), (.08, -.6), (.1, -.56), (.1, -.42), (.16, -.38), (.3, -.26), (.42, -.22), (.45, -.18), (.45, -.04), (.42, 0), (0, 0)]
    moulding(k, mat, 0, L, y, [(o * s, v * s) for o, v in prof])
    if dentils:
        n = int(L / dentils)
        for i in range(n): u = (i + .5) * L / n; k.span(mat, u - dentils * .25, y - .42 * s, .1 * s, u + dentils * .25, y - .3 * s, .22 * s, -1, skip='zY')


def course(k, mat, L, y, h=.2, out=.1):
    moulding(k, mat, 0, L, y, [(0, 0), (out * .7, 0), (out, h * .25), (out, h * .7), (out * .8, h), (0, h * 1.1)], caps=False)


def skirting(k, mat, L, y, gaps=(), h=.16, out=.022):
    u = 0
    for g0, g1 in sorted(gaps) + [(L, L)]:
        if g0 - u > .02: moulding(k, mat, u, g0, y, [(out, 0), (out, h * .8), (out * .5, h * .9), (out * .5, h), (0, h)])
        u = max(u, g1)


def coving(k, mat, L, y, s=.12):
    """Cornice moulding under a ceiling at y."""
    moulding(k, mat, 0, L, y, [(0, -s), (s * .2, -s), (s * .25, -s * .8), (s * .45, -s * .45), (s * .8, -s * .25), (s, -s * .2), (s, 0)], caps=False)


def raised(k, mat, u0, v0, u1, v1, z=0.0, t=.012, bev=.03):
    """Raised and fielded panel on a face frame."""
    def ring(i, d): return [(u0 + i, v0 + i, z + d), (u1 - i, v0 + i, z + d), (u1 - i, v1 - i, z + d), (u0 + i, v1 - i, z + d)]
    A, B = np.array(ring(0, 0)), np.array(ring(bev, t))
    g = grid(np.array([A, B]), closed=True, hard=10)
    if g.n[:, 2].mean() < 0: g = grid(np.array([A, B]), closed=True, hard=10, flip=True)
    k.add(mat, g); k.panel(mat, u0 + bev, v0 + bev, u1 - bev, v1 - bev, z + t)


def seams(k, u0, v0, u1, v1, z, nu=1, nv=1, w=.008, mat='black'):
    """Dark joints dividing a flat face into panels."""
    for i in range(1, nu): u = u0 + (u1 - u0) * i / nu; k.panel(mat, u - w / 2, v0, u + w / 2, v1, z + .002)
    for j in range(1, nv): v = v0 + (v1 - v0) * j / nv; k.panel(mat, u0, v - w / 2, u1, v + w / 2, z + .002)


def kerb(k, mat, a, b, y0, y1, w=.2, seg=1.5):
    """Chamfered kerb from a to b along its centre line, jointed into stones."""
    a, b = np.array(a, float), np.array(b, float); L = np.linalg.norm(b - a); d = (b - a) / L; n = max(1, round(L / seg)); c = (a + b) / 2
    with k.at(c[0], 0, c[1], math.atan2(d[0], d[1])):
        k.add(mat, bevelled(w, y1 - y0, L, .02, 'y', False), T(0, (y0 + y1) / 2, 0))
        for i in range(1, n):
            z = -L / 2 + i * L / n
            k.floor('black', -w / 2, z - .006, w / 2, z + .006, y1 + .002)
            for s in (-1, 1): k.add('black', g_quad(.012, y1 - y0), T(s * (w / 2 + .002), (y0 + y1) / 2, z) @ R(s * PI / 2))


def roofplant(k, x0, z0, x1, z1, y, n=3):
    """Vents, flues and a hut to break up a roofline."""
    for i in range(n):
        x, z = k.r(x0, x1), k.r(z0, z1); t = k.r()
        if t < .35:
            w, h = k.r(1.5, 3), k.r(1, 1.8); k.box('galv', (x, y + h / 2 + .2, z), (w, h, w * .7), -1, skip='y'); k.cyl('dgrey', (x, y + h + .2, z), (x, y + h + .5, z), w * .25, n=8)
        elif t < .6:
            h = k.r(2, 4); k.box('dgrey' if 'brick' not in k.mats else 'brick', (x, y + h / 2, z), (1.0, h, .8), -1, skip='y'); k.box('dgrey', (x, y + h, z), (1.2, .15, 1.0), -1)
        elif t < .8:
            h = k.r(3, 6); k.cyl('iron', (x, y, z), (x, y + h, z), .05, .02, n=4, caps=False)
            for j in range(3): k.box('iron', (x, y + h - .4 - j * .5, z), (1.2 - j * .3, .04, .04), -1, yaw=i)
        else:
            for j in range(3): k.cyl('iron', (x + j * .5, y, z), (x + j * .5, y + 1 + j * .3, z), .12, n=6); k.cyl('iron', (x + j * .5, y + 1.1 + j * .3, z), (x + j * .5, y + 1.3 + j * .3, z), .22, .02, n=6)


def parapet(k, mat, x0, z0, x1, z1, y, h=.8, t=.3, sides='nsew'):
    if 'n' in sides: k.span(mat, x0, y, z0, x1, y + h, z0 + t, -1, skip='y')
    if 's' in sides: k.span(mat, x0, y, z1 - t, x1, y + h, z1, -1, skip='y')
    if 'w' in sides: k.span(mat, x0, y, z0, x0 + t, y + h, z1, -1, skip='y')
    if 'e' in sides: k.span(mat, x1 - t, y, z0, x1, y + h, z1, -1, skip='y')


# ------------------------------------------------------------------ domestic
def radiator(k, u, y, w=.8, h=.6, mat='wains'):
    n = int(w / .07)
    for i in range(n): k.add(mat, bevelled(.045, h, .14, .012, 'yY', False), T(u - w / 2 + (i + .5) * w / n, y + .1 + h / 2, .12))
    for v in (.18, h + .02): k.cyl(mat, (u - w / 2, y + v, .12), (u + w / 2, y + v, .12), .03, n=6)
    for s in (-1, 1): k.box(mat, (u + s * (w / 2 - .05), y + .05, .12), (.05, .1, .12), -1)
    k.cyl('brass', (u + w / 2, y + .18, .12), (u + w / 2 + .1, y + .18, .12), .015, n=5); k.cyl('brass', (u + w / 2 + .1, y, .12), (u + w / 2 + .1, y + .25, .12), .015, n=5)


def books(k, p, n=8, yaw=0, lying=False):
    cols = ['#6a2a24', '#2a4a3a', '#7a6a40', '#2a3a5a', '#5a4a3a', '#8a8070']
    with k.at(*p, yaw):
        o = 0
        for i in range(n):
            t, h, d = k.r(.025, .05), k.r(.18, .26), k.r(.13, .18); m = k.c(k.pick(cols), 'satin')
            if lying: k.box(m, (0, o + t / 2, 0), (h, t, d), -1, yaw=k.r(-.3, .3), skip='y')
            else: k.box(m, (o + t / 2, h / 2, 0), (t * .95, h, d), -1, skip='y')
            o += t


def jar(k, p, r=.05, h=.14, col=None):
    m = k.c(col or k.pick(['#a02a20', '#c8a040', '#d8d0c0', '#4a6a40', '#8a5a30', '#6a7a8a']), 'gloss')
    k.lathe(m, [(r * .9, 0), (r, h * .1), (r, h * .8), (r * .75, h * .9)], p, 8)
    k.lathe(k.pick(['steel', 'brass', 'red']), [(r * .8, h * .9), (r * .8, h), (0, h)], p, 8)


def mug(k, p, col='#c8c4b0'):
    m = k.c(col, 'gloss')
    with k.at(*p, k.r(0, 6)):
        k.lathe(m, [(.035, 0), (.04, .09), (.035, .09), (.03, .02), (0, .02)], n=8)
        k.tube(m, [(.04, .07, 0), (.065, .06, 0), (.065, .035, 0), (.04, .025, 0)], .007, n=3, caps=False)


def plates(k, p, n=4):
    for i in range(n): k.lathe('white', [(.07, 0), (.12, .018), (.11, .02), (0, .008)], (p[0], p[1] + i * .016, p[2]), 10)


def doormat(k, p, yaw=0, w=.8, d=.5):
    with k.at(*p, yaw), k.on('dcanvas'): k.box(k.c(k.pick(['#5a4a34', '#4a4038', '#3a4a3a', '#5a3a30'])), (0, .008, 0), (w, .016, d), -1, skip='y')


def shoes(k, p, yaw=0):
    m = k.c(k.pick(['#2a201a', '#4a3020', '#1a1a1a']), 'satin')
    with k.at(*p, yaw):
        for s in (-.07, .07):
            with k.at(s, 0, k.r(-.03, .03), k.r(-.2, .2)): k.hull(m, [(-.13, .035, 0, .08), (-.08, .045, 0, .1), (.03, .048, 0, .07), (.12, .04, 0, .05), (.15, .02, 0, .03)], 6)


def extinguisher(k, u, y):
    k.lathe('red', [(0, 0), (.07, 0), (.075, .03), (.075, .42), (.04, .5), (.02, .52)], (u, y, .1), 10)
    k.box('black', (u, y + .55, .1), (.03, .06, .12), -1); k.tube('black', [(u, y + .53, .12), (u + .1, y + .45, .14), (u + .1, y + .15, .12)], .012, n=4, caps=False)
    k.box('iron', (u, y + .3, .02), (.1, .2, .04), -1, skip='z')


def switch(k, u, y, mat='cream'):
    k.span(mat, u - .04, y - .06, 0, u + .04, y + .06, .01, -1, skip='z'); k.box('dgrey', (u, y, .014), (.012, .03, .01), -1, skip='z')


def houseplant(k, p, s=1.0, pot='#8a4a30'):
    """Pot plant with arching strap leaves."""
    with k.at(*p, k.r(0, 6), s=s):
        k.lathe(k.c(pot), [(0, 0), (.13, 0), (.18, .3), (.2, .3), (.2, .35), (.17, .35), (.16, .31), (0, .31)], n=10)
        for i in range(14):
            a = i * 2.4; L = k.r(.5, 1.0); o = np.array([math.cos(a), 0, math.sin(a)]); sd = np.array([-o[2], 0, o[0]]); P = []
            for t in np.linspace(0, 1, 5):
                c = np.array([0, .3, 0]) + o * (.05 + .4 * t * t) * L + (0, L * (t * 1.3 - .6 * t * t), 0); w = .05 * math.sin(min(t, .95) * PI * .9 + .2)
                P.append([c - sd * w, c + (0, .012, 0), c + sd * w])
            P = np.array(P); m = k.c(k.pick(['#3a5a2a', '#4a6a30', '#2e4a26']), 'satin')
            with k.on('dcanvas'):
                g = grid(P); k.add(m, g); k.add(m, Geo(g.v - g.n * .003, -g.n, g.uv, g.f[:, ::-1]))


def cushion(k, mat, c, s, r=.06, yaw=0, pitch=0, roll=0, puff=.015):
    """Soft rounded block for upholstery."""
    h = np.array(s, float) / 2; r = min(r, h.min() * .95); inner = h - r
    # samples along each axis: two on each rounded edge and one in the middle
    def ticks(i):
        e = [r, r * .3]; return np.array([-inner[i] - x for x in e] + [0] + [inner[i] + x for x in e[::-1]])
    T3 = [ticks(i) for i in range(3)]; parts = []
    for ax in range(3):
        u, w = (ax + 1) % 3, (ax + 2) % 3
        for sg in (-1, 1):
            G = np.zeros((5, 5, 3)); N = np.zeros((5, 5, 3))
            for i in range(5):
                for j in range(5):
                    p = np.zeros(3); p[ax] = sg * h[ax]; p[u] = T3[u][i]; p[w] = T3[w][j]
                    q = np.clip(p, -inner, inner); n = norm(p - q); b = puff * (1 - abs(p[u] / h[u]) ** 2) * (1 - abs(p[w] / h[w]) ** 2)
                    G[i, j] = q + n * (r + b); N[i, j] = n
            g = grid(G, flip=sg > 0); parts.append(Geo(g.v, N.reshape(-1, 3), g.uv, g.f))
    k.add(mat, merge(parts), T(*c) @ R(yaw, pitch, roll))
