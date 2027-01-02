# Furnishings for Vingtième Siècle, Haniwa and Rue Jules Verne.
import math, random
import numpy as np
from orbitgeo import *
from kit import piece, family
import orbitart2, art, bl
from lib_orbitnat import Fol, C4, C8, leafm, rv, UP, _shrub
from art import sub

DEPS = ('orbitgeo.py',)

def _table(g, seed, r=0.6, n=3, q=17):
    """Candle-lit supper table with a cloth dropped in Blender."""
    R = random.Random(seed); top = cyl(r, 0.06, 24, y0=0.7)
    u, v = np.meshgrid(np.linspace(-1, 1, q), np.linspace(-1, 1, q))
    x, z = u * np.sqrt(1 - v ** 2 / 2) * r * 1.95, v * np.sqrt(1 - u ** 2 / 2) * r * 1.95
    P = np.stack([x, 0.8 + 0.02 * np.sin(x * 9 + seed) * np.cos(z * 7), z], -1)
    m = bl.hang(P, [top, cyl(0.08, 0.7, 8)], frames=70, stiff=3)
    g.add(Mat('fabric', '#e4dccf', mode='cut'), m)
    g.cyl(gold('#b08a40'), 0, 0, 0, 0.25, 0.04, 12); g.cyl(gold('#b08a40'), 0, 0, 0, 0.04, 0.7, 8)
    y = 0.8
    for i in range(n):
        a = i * TAU / n + seed; x, z = math.sin(a) * r * 0.68, math.cos(a) * r * 0.68
        g.lathe(ceramic('#f0ece4'), x, y, z, [(0, 0.005), (0.09, 0.005), (0.13, 0.02)], 10)
        gx, gz = math.sin(a + 0.5) * r * 0.6, math.cos(a + 0.5) * r * 0.6
        g.lathe(glass('#e0e8f0', 0.25), gx, y, gz, [(0.03, 0), (0.005, 0.01), (0.005, 0.09), (0.04, 0.13), (0.035, 0.2)], 6)
    g.lathe(gold('#c8a050'), 0, y, 0, [(0.05, 0), (0.015, 0.04), (0.012, 0.16), (0.03, 0.18)], 10)
    g.cyl(Mat('plain', '#f0e8d8', 0.5, x=0.8), 0, y + 0.18, 0, 0.012, 0.16, 6); g.ball(lampglow('#ffa040', 14), 0, y + 0.365, 0, 0.01, 6, sy=2.2)
    L(g, (0, y + 0.45, 0), 2000, 0.8, rng=5, rad=0.03)
family('ob_table0', _table, 1); family('ob_table1', _table, 2, 0.5, 2, 13)

@piece()
def ob_chair(g):
    """Light gilt dining chair for the terraces."""
    b = gold('#b08a40', 0.35); v = cloth('#7a1a24', 'velvet')
    g.cb(v, 0, 0.4, 0, 0.44, 0.08, 0.42, 0.02); g.cb(b, 0, 0.37, 0, 0.46, 0.03, 0.44, 0)
    for sx in (-0.2, 0.2):
        g.rod(b, (sx, 0, 0.19), (sx, 0.38, 0.19), 0.015, 4, caps=False); g.rod(b, (sx, 0, -0.24), (sx, 0.95, -0.24), 0.015, 4, caps=False)
    g.ext(v, rrect(0.36, 0.4, 0.15, 3), 0.04, 0, 0.75, -0.26); g.rod(b, (-0.2, 0.95, -0.24), (0.2, 0.95, -0.24), 0.015, 4, caps=False)

@piece()
def ob_piano(g):
    """Grand piano, keyboard toward +z."""
    k = Mat('plain', '#0c0c0e', 0.12)
    out = fillet([(-0.75, 0.6), (0.75, 0.6), (0.75, 0.1), (0.35, -0.5), (0.1, -1.2), (-0.4, -1.4), (-0.75, -1.1)], 0.2, 4)
    g.slab(k, out, 0.3, 0.65, bev=0.01)
    g.slab(Mat('plain', '#b08a50', 0.4, 0.6), offset2(ccw(out), -0.06), 0.01, 0.95)
    with g.at(-0.75, 0.96, 0, rz=0.6): g.slab(k, out + (0.75, 0), 0.025, 0)
    g.rod(k, (0.6, 0.95, 0.2), (0.42, 1.75, 0.2), 0.012, 5)
    g.box(k, -0.75, 0.62, 0.6, 0.75, 0.7, 0.85, 0.01); g.box(Mat('plain', '#e8e4d8', 0.3), -0.65, 0.7, 0.62, 0.65, 0.73, 0.8, 0)
    for i in range(36):
        if i % 7 in (2, 6): continue
        x = -0.63 + i * 0.036; g.box(k, x, 0.73, 0.62, x + 0.014, 0.745, 0.72, 0)
    for (x, z) in ((-0.6, 0.5), (0.6, 0.5), (-0.4, -1.1)): g.cyl(k, x, 0, z, 0.04, 0.65, 8, r2=0.07)
    g.cb(leather('#1a1414'), 0, 0.42, 1.25, 0.8, 0.08, 0.36, 0.02)
    for sx in (-0.35, 0.35): g.cb(k, sx, 0, 1.25, 0.05, 0.42, 0.3, 0)

@piece()
def ob_trolley(g):
    """Dessert trolley."""
    b = brass(); w = Mat('rosewood')
    for y in (0.3, 0.8): g.cb(w, 0, y, 0, 0.9, 0.03, 0.5, 0.01)
    for sx in (-0.43, 0.43):
        for sz in (-0.23, 0.23): g.rod(b, (sx, 0.08, sz), (sx, 0.95, sz), 0.012, 6); g.cyl(rubber(), sx, 0.06, sz - 0.015, 0.06, 0.03, 10, axis='z')
    g.rod(b, (0.43, 0.95, -0.23), (0.43, 0.95, 0.23), 0.012, 6)
    g.lathe(ceramic(), -0.2, 0.83, 0, [(0.05, 0), (0.02, 0.08), (0.15, 0.1)], 14); g.cyl(Mat('plain', '#4a2418', 0.4), -0.2, 0.93, 0, 0.12, 0.09, 16); g.cyl(Mat('plain', '#f0e0d0', 0.5), -0.2, 1.02, 0, 0.121, 0.015, 16)
    g.add(chrome('#d8d8d8', 0.15), sphere(0.15, 16, 8, t0=0), T(0.2, 0.83, 0)); g.ball(chrome(), 0.2, 0.99, 0, 0.02, 6)
    for i in range(3): g.cyl(ceramic(), -0.25 + i * 0.25, 0.33, 0, 0.11, 0.08, 12)

@piece(nolod=1)
def ob_flowers(g):
    """Tall arrangement in a gilt urn."""
    g.lathe(gold('#b08a40', 0.35), 0, 0, 0, [(0.2, 0), (0.2, 0.05), (0.08, 0.15), (0.06, 0.6), (0.25, 0.9), (0.28, 1.05), (0.22, 1.05)], 16)
    R = random.Random(4); F = Fol(R); C = A((0, 1.35, 0))
    for i in range(40):
        o = norm(rv(R) + UP * 0.3); F.card(C + o * 0.3, o + rv(R, 0.5), norm(o + rv(R, 0.5)), 0.5, C4(3 if i % 3 else 1), lambda Q: norm(Q - C + UP * 0.2), 0.8, 1.1, centred=True)
    F.done(g, leafm('ob_leaf', sway=0))

@piece(ground=False)
def ob_sconce(g):
    """Deco fan sconce, back at z=0."""
    b = gold('#c8a050', 0.3)
    for i in range(5):
        a = (i - 2) * 0.3; h = 0.4 - abs(i - 2) * 0.07
        with g.at(0, -0.15, 0.06, rz=-a): g.box(lampglow('#ffc890', 3), -0.035, 0.05, -0.02, 0.035, h, 0.02, 0); g.box(b, -0.045, 0.05, -0.03, -0.035, h, 0.03, 0)
    g.box(b, -0.06, -0.25, 0, 0.06, -0.1, 0.1, 0.01)

@piece()
def ob_bucket(g):
    """Champagne bucket on a stand."""
    c = chrome('#d0d0d0', 0.2)
    for i in range(3): a = i * 2.09; g.rod(c, (math.cos(a) * 0.18, 0, math.sin(a) * 0.18), (math.cos(a) * 0.1, 0.6, math.sin(a) * 0.1), 0.01, 5)
    g.lathe(c, 0, 0.55, 0, [(0, 0), (0.09, 0), (0.13, 0.24), (0.12, 0.24), (0.1, 0.15)], 14)
    g.rod(Mat('plain', '#1a3020', 0.15), (0, 0.65, 0), (0.08, 0.95, 0), 0.04, 8, r2=0.018)

# ------------------------------------------------------------------ Haniwa
def _ribbon(g, seed, L=5.0, r=0.8):
    """A drifting tangle of continuous printout."""
    R = random.Random(seed); n = int(L * 14); p = A((0, 0, 0)); d = norm(A((1, 0.2, 0))); P = [p]
    ph = R.uniform(0, 6)
    for i in range(n):
        t = i / n; d = norm(d + 0.35 * A((math.sin(t * 9 + ph), math.cos(t * 7 + ph * 2), math.sin(t * 11 + 1))) - p * 0.25 / r); p = p + d * L / n; P.append(p)
    P = np.array(P); P -= P.mean(0); t, S, U = frames(P)
    tw = np.linspace(0, 5, len(P)) + ph; W = S * np.cos(tw)[:, None] + U * np.sin(tw)[:, None]
    G = np.stack([P - W * 0.12, P + W * 0.12], 1); m = oa.M('ob_print', '#e8e8e0', mode='leaf', z=0.0, e=0.35)
    # one quad strip per repeat of the sheet
    ms = []
    for i in range(0, n, 7):
        seg = G[i:i + 8]; k = len(seg); UV = np.stack(np.meshgrid([0, 1], np.linspace(0, (k - 1) / 7, k)), -1); ms.append(grid(seg, UV))
    q = join(ms); q.N = norm(q.N * 0.5 + np.array([0.3, -0.5, 0.3])); g.add(m, q)
family('ob_ribbon0', _ribbon, 1, ground=False, lit='p'); family('ob_ribbon1', _ribbon, 2, 7.0, 1.0, ground=False, lit='p'); family('ob_ribbon2', _ribbon, 3, 3.5, 0.5, ground=False, lit='p')

@piece()
def ob_sofa(g):
    """Low curved lounge sofa in cream leather."""
    c = leather('#cfc4b0'); w = Mat('dwood', '#807068', r=0.25)
    def arcsolid(r0, r1, y0, y1, a=0.75, mat=c):
        secs = []
        for t in np.linspace(-a, a, 13):
            e = min(1, (a - abs(t)) * 8 + 0.6); pr = rrect(r1 - r0, (y1 - y0) * e, 0.06, 3); rc = (r0 + r1) / 2
            secs.append([(math.sin(t) * (rc + px), (y0 + y1) / 2 + py, 1.6 - math.cos(t) * (rc + px)) for px, py in pr])
        return loft(secs)
    def solid(r0, r1, y0, y1, mat, a=0.7):
        m = arcsolid(r0, r1, y0, y1, a)
        g.add(mat, m if _outward(m) else m.flip())
    solid(1.25, 2.0, 0.12, 0.45, c); solid(1.85, 2.05, 0.3, 0.85, c); solid(1.35, 1.95, 0.04, 0.12, w, 0.65)
    for a in (-0.4, 0.35): g.add(cloth('#6a5a50', 'velvet'), pillow(0.4, 0.4, 0.14, 6), xf(math.sin(a) * 1.72, 0.62, 1.6 - math.cos(a) * 1.72, -a, rx=1.2))

def _outward(m):
    a, b, c = m.P[m.I[:, 0]], m.P[m.I[:, 1]], m.P[m.I[:, 2]]; o = m.P.mean(0)
    return (np.einsum('ij,ij->i', a - o, np.cross(b - o, c - o))).sum() > 0

@piece()
def ob_printer(g):
    """The yacht's printer, still chattering."""
    g.add(Mat('plain', '#d8d6d0', 0.3), rbox(0.8, 0.36, 0.5, 0.06, 3), T(0, 0.18, 0))
    g.box(Mat('plain', '#101012', 0.2), -0.3, 0.22, 0.24, 0.3, 0.26, 0.256, 0); g.box(Mat('plain', '#15161a', 0.1), 0.1, 0.36, -0.1, 0.32, 0.365, 0.15, 0)
    g.floor(oa.lit('ob_lux', 1.5), 0.12, -0.08, 0.3, 0.13, 0.367, uv=sub(0, 2, 2))
    g.box(lampglow('#ff4020', 5), -0.3, 0.1, 0.25, -0.2, 0.12, 0.256, 0)

@piece(ground=False, lit='p')
def ob_beads(g):
    """Beads of bright alloy thrown off the drilled Hosaka."""
    R = random.Random(1)
    for _ in range(28):
        d = norm(A((R.gauss(0, 1), R.gauss(0, 1), R.gauss(0, 1)))) * R.uniform(0.2, 0.7); g.ball(chrome('#e8e8f0', 0.08), *d, R.uniform(0.008, 0.024), 5)

# ------------------------------------------------------------------ Freeside
@piece(nolod=1)
def ob_stall(g):
    """Flower seller's tiered stand."""
    w = wood('#6a5040'); R = random.Random(2); F = Fol(R); F2 = Fol(R)
    for j in range(3):
        y, z = 0.3 + j * 0.3, 0.3 - j * 0.3; g.cb(w, 0, 0, z, 1.8, y, 0.3, 0)
        for i in range(5):
            x = -0.72 + i * 0.36; g.cyl(steel('#909498'), x, y, z, 0.1, 0.22, 8, r2=0.13, caps='')
            C = A((x, y + 0.38, z))
            for k in range(5):
                o = norm(rv(R) + UP); (F if (i + j) % 2 else F2).card(C + o * 0.08, o + rv(R, 0.4), norm(o + rv(R, 0.6)), 0.36, C4(3 if (i + j) % 2 else 1), lambda Q, C=C: norm(Q - C + UP * 0.2), 0.8, 1.1, centred=True)
    F.done(g, leafm('ob_leaf', sway=0.2)); F2.done(g, leafm('ob_leaf3', sway=0.2))

@piece(nolod=1)
def ob_urn(g):
    """Clipped bay in a stone urn."""
    g.lathe(Mat('travertine', '#d8ccb8'), 0, 0, 0, [(0, 0), (0.25, 0), (0.25, 0.08), (0.15, 0.15), (0.14, 0.25), (0.36, 0.5), (0.4, 0.7), (0.34, 0.7), (0.33, 0.64), (0, 0.64)], 16)
    g.cyl(Mat('plain', '#5a4634', 0.9), 0, 0.6, 0, 0.03, 0.8, 5, caps='')
    with g.at(0, 1.15, 0): _shrub(g, 9, 0.45, 'ob_leaf', (1,), 40, 1.0)

@piece()
def ob_board(g):
    """Café easel."""
    w = wood('#5a4030')
    for sg in (1, -1):
        with g.at(0, 0, sg * 0.25, 0 if sg > 0 else PI, rx=-0.22):
            g.box(w, -0.3, 0, -0.02, 0.3, 1.1, 0.0, 0); g.panel(art.M('menu'), 0, 0.72, 0.004, 0.54, 0.6, 0, (0, 0, 0.6, 1))

@piece()
def ob_cafe(g):
    """Marble-topped café table between two bentwood chairs, laid along x."""
    ir = Mat('plain', '#1e2420', 0.5, 0.5); w = Mat('plain', '#6a4428', 0.5); cane = Mat('plain', '#b89a68', 0.8)
    g.cyl(ir, 0, 0, 0, 0.03, 0.72, 6, caps=''); g.cyl(ir, 0, 0, 0, 0.22, 0.04, 8, r2=0.1, caps='t'); g.cyl(Mat('plain', '#d8d2c6', 0.3), 0, 0.72, 0, 0.34, 0.03, 14)
    for sx in (-1, 1):
        g.cyl(Mat('plain', '#f0ece4', 0.3), sx * 0.16, 0.75, 0.05, 0.04, 0.06, 6, caps='t')
        with g.at(sx * 0.62, 0, 0, -sx * PI / 2 + 0.2 * sx):
            g.cyl(cane, 0, 0.43, 0, 0.2, 0.04, 10)
            for (a, b) in ((-1, 1), (1, 1), (-1, -1), (1, -1)): g.rod(w, (a * 0.18, 0, b * 0.18), (a * 0.14, 0.9 if b < 0 else 0.44, b * (0.22 if b < 0 else 0.14)), 0.014, 4, caps=False)
            g.add(w, lathe([(0.2, 0.72), (0.21, 0.9)], 6, PI - 0.9, PI + 0.9), T(0, 0, -0.02)); g.add(w, lathe([(0.2, 0.72), (0.21, 0.9)], 6, PI - 0.9, PI + 0.9, inside=True), T(0, 0, -0.02))

def _cascade(g, seed, w=4.0, h=4.0, cells=(2, 2, 3)):
    """A broad fall of creeper for the upper tiers."""
    R = random.Random(seed); F = Fol(R)
    for i in range(16):
        x = R.uniform(-w / 2, w / 2); s = h * R.uniform(0.45, 1.0) * (1 - 0.4 * abs(x) / w); nn = norm(np.array([R.uniform(-0.6, 0.6), 0.15, 1]))
        F.card((x, 0.2 - s, R.uniform(0.05, 0.6)), UP, nn, s, C4(R.choice(cells)), norm(nn + UP * 0.5), 0.95, 0.65)
    for i in range(12):
        F.card((R.uniform(-w / 2, w / 2), R.uniform(0, 0.5), R.uniform(-0.5, 0.4)), rv(R) + UP, norm(rv(R) + UP + (0, 0, 0.8)), R.uniform(1.0, 1.5), C4(cells[-1] % 2 if i % 2 else 0), norm(A((0, 1, 0.8))), 0.7, 1.0, centred=True)
    F.done(g, leafm('ob_leaf3', sway=0.25))
family('ob_casc0', _cascade, 1, nolod=1, ground=False, lit='p'); family('ob_casc1', _cascade, 2, 4.0, 3.2, (3, 3, 2, 1), nolod=1, ground=False, lit='p')

@piece(ground=False)
def ob_bracket(g):
    """Wall lantern on an iron bracket."""
    ir = Mat('plain', '#1a1a1a', 0.5, 0.6)
    g.rod(ir, (0, 0.3, 0), (0, 0.3, 0.6), 0.015, 4); g.rod(ir, (0, -0.1, 0), (0, 0.3, 0.4), 0.012, 4)
    g.cyl(lampglow('#ffc080', 4), 0, -0.15, 0.55, 0.08, 0.3, 6, r2=0.12, caps='b'); g.cyl(ir, 0, 0.15, 0.55, 0.16, 0.14, 6, r2=0.02)
