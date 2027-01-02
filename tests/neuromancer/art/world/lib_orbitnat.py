# Trees, shrubs and ground cover for the gardens of Freeside, Chiba and Istanbul.
import math, random
import numpy as np
from orbitgeo import *
from kit import piece, family as _family
import orbitflora, art, bl
from art import sub

DEPS = ('orbitgeo.py',)
def family(n, f, *a, **k): k.setdefault('nolod', 1); _family(n, f, *a, **k)
UP = np.array([0, 1.0, 0])

def leafm(name, c='#ffffff', sway=1.0): return oa.M(name, c, mode='leaf', z=sway)
def C4(i): return sub(i, 2, 2, 0.01)
def C8(i): return sub(i, 4, 2, 0.01)

class Fol:
    """Collects foliage cards. Each card is two triangles so that thinning keeps whole cards."""
    def __init__(s, R): s.R = R; s.P, s.N, s.UV, s.C = [], [], [], []
    def card(s, base, up, n, size, uv, nrm, c0, c1=None, ar=1.0, centred=False):
        up = norm(up); u = np.cross(up, n)
        if np.linalg.norm(u) < 1e-4: u = np.cross(up, (1, 0, 0.1))
        u = norm(u); v = norm(np.cross(n, u)) if not centred else norm(np.cross(n, u))
        b = A(base) - (v * size / 2 if centred else 0); hw = u * size * ar / 2
        P = np.array([b - hw, b + hw, b - hw + v * size, b + hw + v * size])
        s.P.append(P); s.N.append(nrm(P) if callable(nrm) else np.tile(nrm, (4, 1)))
        s.UV.append([(uv[0], uv[1]), (uv[2], uv[1]), (uv[0], uv[3]), (uv[2], uv[3])])
        c1 = c0 if c1 is None else c1; f = lambda c: np.broadcast_to(A(c), (3,)); s.C.append([f(c0), f(c0), f(c1), f(c1)])
    def done(s, g, mat):
        if not s.P: return
        n = len(s.P); I = (np.array([[0, 1, 3], [0, 3, 2]])[None] + np.arange(n)[:, None, None] * 4).reshape(-1, 3)
        g.add(mat, Mesh(np.concatenate(s.P), norm(np.concatenate(s.N)), np.concatenate(s.UV), I, np.concatenate(s.C)))

def rv(R, k=1.0): return np.array([R.uniform(-k, k) for _ in range(3)])

def limb(g, mat, pts, r0, r1, n=6, k=3, flare=0.0):
    P = spline(pts, k) if len(pts) > 2 else np.array([A(pts[0]) + (A(pts[1]) - A(pts[0])) * t for t in np.linspace(0, 1, 3)])
    t = np.linspace(0, 1, len(P)); r = r0 + (r1 - r0) * t ** 0.8 + flare * r0 * np.exp(-t * 14)
    g.tube(mat, P, r, n, caps=False); return P

def grow(R, p, d, L, bend=0.15, lift=0.1, n=4):
    pts = [A(p)]; d = norm(d)
    for i in range(n):
        d = norm(d + rv(R, bend) + UP * lift); pts.append(pts[-1] + d * L / n)
    return pts

def along(P, t):
    f = t * (len(P) - 1); i = min(len(P) - 2, int(f)); return P[i] + (P[i + 1] - P[i]) * (f - i)

def _tree(g, seed, h=8.0, spread=0.42, trunk=0.32, tex_='ob_leaf', cells=(0, 1, 2), bark='bark', nb=6, per=13, card=0.17, flat=0.85, tint='#ffffff', lean=0.05, multi=1):
    """A broadleaf tree: flared trunk, scaffold limbs, secondary branches and sprays gathered in clumps with gaps between."""
    R = random.Random(seed); B = Mat(bark); r0 = h * 0.03; F = Fol(R)
    ln = np.array([R.uniform(-1, 1), 0, R.uniform(-1, 1)]) * h * lean
    C = ln + UP * h * (trunk + (1 - trunk) * 0.52); rad = h * spread; clumps = []
    for m in range(multi):
        off = np.array([math.cos(m * 2.4), 0, math.sin(m * 2.4)]) * (r0 * 1.2 if multi > 1 else 0)
        top = UP * h * trunk + ln + off * 6
        T_ = limb(g, B, [off - UP * 0.3, off + ln * 0.3 + UP * h * trunk * 0.5 + rv(R, 0.05), top, top + UP * h * 0.28 + off * 4 + rv(R, 0.3)], r0 / multi ** 0.5, r0 * 0.25, 10, 4, 0.7)
        if m == 0:
            for i in range(5):
                a = i * 1.26 + R.random(); d = np.array([math.cos(a), 0, math.sin(a)]); limb(g, B, [d * r0 * 0.5 + UP * r0 * 1.5, d * r0 * 1.6 + UP * 0.05, d * r0 * 2.8 - UP * 0.15], r0 * 0.5, r0 * 0.15, 5, 2)
        for i in range(nb // multi + (1 if multi > 1 else 0)):
            t = i / max(1, nb // multi); a = i * 2.4 + m + R.uniform(-0.4, 0.4)
            st = along(T_, 0.6 + 0.38 * t); el = 0.35 + 0.9 * t + R.uniform(-0.15, 0.2)
            d = norm(np.array([math.cos(a), el, math.sin(a)])); L = rad * R.uniform(0.7, 0.95) * (1.05 - 0.35 * t)
            P = limb(g, B, grow(R, st, d, L, 0.18, 0.06), r0 * 0.5 * (1 - 0.4 * t), r0 * 0.1, 6, 2)
            clumps.append((P[-1], d, 1.0))
            for j in range(3):
                s0 = along(P, 0.4 + j * 0.22); d2 = norm(d + rv(R, 0.9) + UP * 0.2); L2 = L * R.uniform(0.35, 0.55)
                Q = limb(g, B, grow(R, s0, d2, L2, 0.2, 0.05, 2), r0 * 0.2, r0 * 0.05, 4, 2); clumps.append((Q[-1], d2, 0.85))
    clumps.append((along(T_, 1.0) + UP * h * 0.05, UP, 1.1))
    for i in range(5): a = i * 1.26; clumps.append((C + np.array([math.cos(a) * 0.45, R.uniform(-0.1, 0.35), math.sin(a) * 0.45]) * rad, norm(np.array([math.cos(a), 0.6, math.sin(a)])), 1.0))
    hue = np.array([R.uniform(0.95, 1.08), 1.0, R.uniform(0.9, 1.05)])
    for (p, d, k) in clumps:
        cr = rad * 0.36 * k * R.uniform(0.85, 1.2); ch = hue * np.array([R.uniform(0.92, 1.1), R.uniform(0.95, 1.05), R.uniform(0.9, 1.05)])
        nf = lambda Q, p=p: norm(norm(Q - C + 1e-3) * 0.65 + norm(Q - p + UP * cr * 0.3 + 1e-3) * 0.5 + UP * 0.25)
        for j in range(per):
            o = norm(rv(R) + UP * 0.25 + d * 0.4); q = p + o * cr * R.uniform(0.3, 1.0) * (1, flat, 1)
            out = np.linalg.norm((q - C) / (1, flat, 1)) / rad; hgt = np.clip((q[1] - C[1]) / rad * 0.5 + 0.5, 0, 1)
            sh = np.clip(0.5 + 0.4 * out + 0.25 * hgt + 0.15 * o[1], 0.5, 1.2)
            cell = cells[j % len(cells)]; size = h * card * 1.1 * R.uniform(0.75, 1.2)
            n = norm(o + rv(R, 0.8))
            if cell in (0, 2) and tex_ == 'ob_leaf' or (tex_ == 'ob_leaf2' and cell == 1): F.card(q - o * size * 0.5, o + UP * 0.2, n, size * 1.15, C4(cell), nf, ch * sh * 0.8, ch * sh)
            else: F.card(q, rv(R) + UP * 0.5, n, size, C4(cell), nf, ch * sh * 0.85, ch * sh, centred=True)
    F.done(g, leafm(tex_, tint, 0.8))

K = dict(cell=1.0, maxpts=220)
family('ob_tree0', _tree, 11, **K)
family('ob_tree1', _tree, 12, 9.5, 0.36, 0.36, 'ob_leaf', (2, 1, 2), 'bark2', 7, 12, 0.15, 1.0, **K)
family('ob_tree2', _tree, 13, 6.5, 0.5, 0.3, 'ob_leaf', (0, 1, 0), 'bark', 6, 12, 0.19, 0.7, **K)
family('ob_tree3', _tree, 14, 5.5, 0.48, 0.3, 'ob_leaf', (3, 3, 1), 'bark2', 6, 10, 0.2, 0.8, '#ffffff', 0.08, 2, **K)
family('ob_maple', _tree, 15, 5.0, 0.55, 0.28, 'ob_leaf2', (1,), 'bark2', 6, 11, 0.2, 0.65, '#ffffff', 0.1, 2, **K)
family('ob_olive', _tree, 16, 4.5, 0.5, 0.35, 'ob_leaf', (2, 2, 1), 'bark', 6, 10, 0.2, 0.75, '#c8d0c0', 0.12, 2, **K)

def _mid(g, seed, h=8.0, tex_='ob_leaf', cells=(1, 0, 2), n=110):
    """Lighter tree for the middle distance."""
    R = random.Random(seed); B = Mat('bark'); F = Fol(R); C = UP * h * 0.62; rad = h * 0.36
    limb(g, B, [(0, -0.3, 0), (0.1, h * 0.3, 0), (0, h * 0.7, 0.1)], h * 0.03, h * 0.01, 6, 2, 0.5)
    cl = []
    for i in range(6):
        a = i * 2.4; d = norm(np.array([math.cos(a), 0.3 + i * 0.25, math.sin(a)])); e = C + d * rad * 0.7 - UP * (0.5 - i * 0.2) * rad * 0.5
        limb(g, B, [UP * h * (0.35 + i * 0.04), e], h * 0.014, h * 0.005, 4); cl.append(e)
    for j in range(n):
        p = cl[j % 6]; o = norm(rv(R) + UP * 0.2); q = p + o * rad * 0.4 * R.uniform(0.3, 1)
        sh = np.clip(0.55 + 0.4 * (q[1] - C[1] + rad) / (2 * rad) + 0.1 * o[1], 0.45, 1.1)
        F.card(q, rv(R) + UP * 0.5, norm(o + rv(R, 0.7)), h * 0.24 * R.uniform(0.8, 1.2), C4(cells[j % len(cells)]), lambda Q: norm(Q - C + UP * 0.5), sh * 0.85, sh, centred=True)
    F.done(g, leafm(tex_, sway=0.4))
family('ob_mid0', _mid, 1, cell=1.5, maxpts=80); family('ob_mid1', _mid, 2, 10.0, 'ob_leaf', (1, 2), cell=1.5, maxpts=80)

def _far(g, seed, n=16):
    R = random.Random(seed); F = Fol(R); g.cyl(Mat('plain', '#4a3c30', 0.9), 0, 0, 0, 0.3, 4, 5, caps=''); C = UP * 6
    for j in range(n):
        o = norm(rv(R) + UP * 0.3); F.card(C + o * 2.2 * (1.1, 0.8, 1.1), rv(R) + UP, norm(o + rv(R, 0.5)), 5.0, C4(1), lambda Q: norm(Q - C + UP), 0.6, 0.8 + 0.3 * o[1], centred=True)
    F.done(g, leafm('ob_leaf', sway=0))
family('ob_far', _far, 1, lit='p')

def _bare(g, seed, h=9.0, n0=4):
    """Winter plane tree with fine twig cards at the tips."""
    R = random.Random(seed); B = Mat('bark2', '#b0aca8'); F = Fol(R)
    def br(p, d, L, r, depth):
        P = limb(g, B, grow(R, p, d, L, 0.22, 0.04, 3), r, r * 0.55, (9, 6, 4, 3)[depth], 2, 0.6 if depth == 0 else 0)
        if depth < 3:
            k = (n0, 3, 3)[depth]
            for i in range(k):
                t = 1.0 if i == 0 else R.uniform(0.5, 0.95); a = i * 2.4 + R.random()
                d2 = norm(d * 0.9 + np.array([math.cos(a), R.uniform(0.0, 0.6), math.sin(a)]) * (0.5 if i == 0 else 1.0))
                br(along(P, t), d2, L * R.uniform(0.55, 0.75), r * 0.55, depth + 1)
        else:
            for i in range(2): F.card(along(P, 0.6 + 0.3 * i), d + rv(R, 0.4), rv(R), L * 1.5, C4(2), norm(d + UP), 0.9)
    br(A((0, -0.3, 0)), UP, h * 0.36, h * 0.032, 0); F.done(g, leafm('ob_leaf2', sway=0.5))
family('ob_bare0', _bare, 21, **K); family('ob_bare1', _bare, 22, 7.5, 3, **K)

def _cypress(g, seed, h=9.0, w=0.85):
    R = random.Random(seed); F = Fol(R); g.cyl(Mat('bark'), 0, -0.2, 0, 0.16, h * 0.6, 6, r2=0.05, caps='')
    prof = lambda t: w * math.sin(min(1, t * 1.25 + 0.1) * PI * 0.5 + max(0, t - 0.3) * 0) * (1 - t) ** 0.75 * 1.25 + 0.05
    g.add(Mat('plain', '#1e2a1a', 0.9), lathe([(prof(t) * 0.6, 0.7 + t * (h - 0.9)) for t in np.linspace(0, 1, 8)], 8))
    for i in range(230):
        t = R.random() ** 1.1; a = R.uniform(0, TAU); r = prof(t); d = np.array([math.cos(a), 0, math.sin(a)]); y = 0.6 + t * (h - 0.8)
        sh = 0.55 + 0.35 * t + R.uniform(-0.1, 0.15)
        F.card(d * r * 0.75 + UP * y, UP + d * 0.35, norm(d + rv(R, 0.6)), (0.7 + r * 0.9) * R.uniform(0.8, 1.2), C4(0), norm(d + UP * 0.3), sh * 0.8, sh, ar=0.8)
    F.done(g, leafm('ob_leaf2', '#b0c0b0', 0.3))
family('ob_cypress', _cypress, 3, **K)

def _jpine(g, seed):
    """Cloud-pruned black pine."""
    R = random.Random(seed); B = Mat('bark', '#a89890'); F = Fol(R)
    P = limb(g, B, [(0, -0.2, 0), (0.5, 1.0, 0.1), (0.2, 2.0, -0.3), (0.7, 3.0, 0), (0.5, 3.9, 0.2)], 0.24, 0.07, 9, 4, 0.6)
    pads = [(P[-1] + UP * 0.1, 0.8)]
    for i in range(7):
        a = i * 2.4 + 0.5; s0 = along(P, 0.3 + i * 0.09); L = R.uniform(1.3, 2.2) * (1.1 - i * 0.08); d = np.array([math.cos(a), 0, math.sin(a)])
        e = s0 + d * L + UP * R.uniform(0.1, 0.5); limb(g, B, [s0, s0 + d * L * 0.5 - UP * 0.2, e], 0.1, 0.035, 5, 3); pads.append((e, R.uniform(0.6, 0.9)))
        if i < 4:
            e2 = s0 + d * L * 0.6 + np.array([-d[2], 0.3, d[0]]) * 0.7; limb(g, B, [s0 + d * L * 0.5 - UP * 0.2, e2], 0.05, 0.025, 4); pads.append((e2, 0.5))
    for (e, r) in pads:
        for j in range(26):
            a = R.uniform(0, TAU); q = r * math.sqrt(R.random()); o = np.array([math.cos(a) * q, (1 - (q / r) ** 2) * r * 0.35 + R.uniform(-0.05, 0.08), math.sin(a) * q])
            nn = norm(o / (1, 0.4, 1) + UP * 0.6); sh = 0.6 + 0.5 * (o[1] / (r * 0.35)) 
            F.card(e + o, norm(o + UP * 0.5 + rv(R, 0.3)), norm(UP + rv(R, 0.9)), r * R.uniform(0.8, 1.1), C4(0), nn, sh * 0.8, min(1.15, sh), centred=True)
    F.done(g, leafm('ob_leaf2', '#c0d0c0', 0.3))
family('ob_jpine', _jpine, 5, **K); family('ob_jpine2', _jpine, 8, **K)

def _bamboo(g, seed, n=11, h=6.5):
    R = random.Random(seed); F = Fol(R)
    for i in range(n):
        b = np.array([R.gauss(0, 0.45), -0.1, R.gauss(0, 0.45)]); hh = h * R.uniform(0.7, 1.1); out = norm(b * (1, 0, 1) + rv(R, 0.2) * (1, 0, 1)) * hh * R.uniform(0.08, 0.2)
        t = np.linspace(0, 1, 7)[:, None]; P = b + UP * hh * t + out * t ** 2; r = R.uniform(0.03, 0.05)
        m = tube(P, np.linspace(r, r * 0.4, 7), 6, caps=False); k = R.uniform(0.75, 1.15); m.C = np.tile([k, k, k * R.uniform(0.8, 1.1)], (len(m.P), 1)); g.add(Mat('plain', '#5e7034', 0.35), m)
        for j in range(1, 8):
            q = along(P, j / 16); rr = r * (1 - 0.6 * j / 16) * 1.15; g.cyl(Mat('plain', '#8a9060', 0.5), q[0], q[1], q[2], rr, 0.025, 6, caps='')
        for j in range(9):
            q = along(P, R.uniform(0.4, 1.0)); a = R.uniform(0, TAU); d = np.array([math.cos(a), R.uniform(-0.3, 0.5), math.sin(a)])
            F.card(q, d, norm(UP + rv(R, 0.8)), R.uniform(1.1, 1.7), C4(3), norm(d + UP), 0.65, R.uniform(0.85, 1.1))
    F.done(g, leafm('ob_leaf2', sway=1.0))
family('ob_bamboo', _bamboo, 1, **K)

def _shrub(g, seed, r=0.7, tex_='ob_leaf', cells=(1, 0), n=60, sy=0.8, tint='#ffffff', sx=1.0):
    R = random.Random(seed); F = Fol(R); C = UP * r * sy * 0.55
    for i in range(4): limb(g, Mat('plain', '#4a3a2a', 0.9), [(0, 0, 0), C + rv(R, r * 0.5) * (sx, 0.5, 1)], 0.02, 0.008, 3)
    lobes = [C + norm(rv(R) + UP * 0.4) * r * 0.45 * (sx, sy, 1) for _ in range(5)]
    for j in range(n):
        p = lobes[j % 5]; o = norm(rv(R) + UP * 0.35); q = p + o * r * 0.45 * (sx, sy, 1); q[1] = max(q[1], r * 0.15)
        sh = np.clip(0.5 + 0.55 * q[1] / (r * sy * 1.5) + R.uniform(-0.08, 0.08), 0.45, 1.1)
        F.card(q, o + UP * 0.5 + rv(R, 0.5), norm(o + rv(R, 0.7)), r * R.uniform(0.6, 0.85), C4(cells[j % len(cells)]), lambda Q: norm((Q - C) / (sx, 1, 1) + UP * r * 0.4), sh * 0.85, sh, centred=True)
    F.done(g, leafm(tex_, tint, 0.5))
family('ob_shrub0', _shrub, 1); family('ob_shrub1', _shrub, 2, 0.9, 'ob_leaf', (2, 1), 70, 0.9); family('ob_shrub2', _shrub, 3, 0.65, 'ob_leaf', (3, 3, 1), 55)
family('ob_shrub3', _shrub, 4, 0.8, 'ob_leaf3', (1, 1, 0), 60); family('ob_azalea', _shrub, 5, 0.7, 'ob_leaf', (1, 2), 70, 0.6, '#d0e0c8', 1.2)
family('ob_hedge', _shrub, 6, 0.8, 'ob_leaf', (1, 1, 2), 90, 0.75, '#d8e0d0', 1.8)

def _vine(g, seed, w=2.0, h=2.0, cells=(2,), n=9, top=0):
    """Creeper spilling down from y=0, wall at z=0."""
    R = random.Random(seed); F = Fol(R)
    for i in range(n):
        x = (i / (n - 1) - 0.5) * w + R.uniform(-0.2, 0.2); s = h * R.uniform(0.6, 1.1); z = R.uniform(0.05, 0.3)
        nn = norm(np.array([R.uniform(-0.5, 0.5), 0.1, 1])); F.card((x, 0.1 - s, z), UP, nn, s, C4(cells[i % len(cells)]), norm(nn + UP * 0.5), 0.95, 0.7)
    for i in range(int(w * 4)):
        F.card((R.uniform(-w / 2, w / 2), R.uniform(-0.1, 0.25), R.uniform(-0.1, 0.3)), rv(R) + UP, norm(rv(R) + UP + (0, 0, 0.8)), R.uniform(0.6, 0.9), C4(top), lambda Q: norm(A((0, 1, 0.8)) + 0 * Q), 0.75, 1.0, centred=True)
    F.done(g, leafm('ob_leaf3', sway=0.3))
family('ob_vine', _vine, 1, ground=False, lit='p'); family('ob_vine2', _vine, 2, 2.0, 1.8, (3, 2, 3), 9, 1, ground=False, lit='p')

def _ivy(g, seed, w=3.0, h=3.0):
    R = random.Random(seed); F = Fol(R)
    for _ in range(70):
        y = R.random() ** 1.3 * h; x = R.gauss(0, w * 0.25 * (1.2 - y / h)); nn = norm(np.array([R.uniform(-0.5, 0.5), 0.3, 1]))
        F.card((x, y + 0.3, R.uniform(0.05, 0.25)), UP + rv(R, 0.6), nn, R.uniform(0.6, 1.0), C4(0), nn, 0.7, R.uniform(0.85, 1.05), centred=True)
    F.done(g, leafm('ob_leaf3', sway=0.2))
family('ob_ivy', _ivy, 1, ground=False, lit='p')

def _grass(g, seed, cells=(0,), r=1.0, n=26, h=0.22, ar=1.6, sway=0.4, lo=0.85, hi=1.2):
    """A patch of sward: many low crossed cards, leaning outward."""
    R = random.Random(seed); F = Fol(R)
    for i in range(n):
        a = R.uniform(0, TAU); d = r * math.sqrt(R.random()); c = np.array([math.cos(a) * d, -0.02, math.sin(a) * d]); k = h * R.uniform(0.7, 1.3) * (1 - 0.3 * (d / r) ** 2)
        b = R.uniform(0, TAU); cell = R.choice(cells); v = R.uniform(0.9, 1.08)
        for o in (0, 2.1):
            nn = np.array([math.cos(b + o), 0, math.sin(b + o)])
            F.card(c, UP + nn * 0.35, norm(nn + UP * 0.35), k, C8(cell), norm(UP + nn * 0.25), lo * v, hi * v, ar)
    F.done(g, leafm('ob_grass', sway=sway))
G = dict(lit='p', ground=False)
family('ob_grass0', _grass, 1, (0,), 1.0, 24, 0.16, 2.2, **G); family('ob_grass1', _grass, 2, (0, 1), 1.0, 20, 0.24, 1.8, **G)
family('ob_grass2', _grass, 3, (1, 1, 0), 0.7, 12, 0.45, 1.2, 0.7, **G)
family('ob_flow0', _grass, 4, (2, 2, 0), 0.8, 16, 0.4, 1.1, 0.6, **G); family('ob_flow1', _grass, 5, (3, 3, 1), 0.8, 16, 0.45, 1.1, 0.6, **G); family('ob_flow2', _grass, 6, (4, 2, 0), 0.8, 16, 0.4, 1.1, 0.6, **G)
family('ob_dry0', _grass, 7, (6, 6, 5), 1.0, 18, 0.26, 1.6, 0.4, 0.7, 1.0, **G); family('ob_dry1', _grass, 8, (5,), 0.5, 8, 0.45, 1.1, 0.5, 0.7, 1.0, **G)
family('ob_reed', _grass, 9, (7,), 0.5, 10, 1.1, 0.9, 0.7, **G)

def frond(base, d, L, w, rise, droop, uv, segs=5, fold=0.1, twist=0.0):
    d = norm(d); sd = norm(np.cross(d, UP)) if abs(d[1]) < 0.99 else A((1, 0, 0)); t = np.linspace(0, 1, segs + 1)[:, None]; s = np.array([-1, 0, 1.0])[None]
    c = A(base) + d * (t * L) + UP * (L * (rise * t - droop * t * t))
    P = c[:, None] + sd * (s[..., None] * w / 2) - UP * (np.abs(s)[..., None] * w * fold)
    UV = np.stack(np.broadcast_arrays(uv[0] + (s * 0.5 + 0.5) * (uv[2] - uv[0]), uv[1] + t * (uv[3] - uv[1])), -1)
    m = grid(P, UV); m.N = norm(np.tile(norm(d * 0.6 + UP), (len(m.P), 1))); m.C = np.repeat((0.55 + 0.5 * np.repeat(t[:, 0], 3))[:, None], 3, 1); return m

def _tropic(g, seed, cells=(0, 1), n=12, L=1.2, stems=0.5):
    """Clump of broad tropical leaves on arching stems."""
    R = random.Random(seed); ms = []
    for i in range(n):
        a = i * 2.4 + R.uniform(-0.3, 0.3); d = np.array([math.cos(a), 0, math.sin(a)]); l = L * R.uniform(0.7, 1.2); st = stems * L * R.uniform(0.4, 1.3)
        e = d * st * 0.5 + UP * st
        if st > 0.05: g.tube(Mat('plain', '#4a5a2a', 0.6), [d * 0.03, d * st * 0.15 + UP * st * 0.6, e], 0.012 * L, 4, caps=False)
        ms.append(frond(e, d, l, l * 0.5, R.uniform(0.5, 1.1), R.uniform(0.6, 1.1), C8(R.choice(cells))))
    g.add(leafm('ob_tropic', sway=0.6).but(e=0.0 if cells == (0, 1) else 0.12), join(ms))
family('ob_tropic0', _tropic, 1, lods=((0.5, 0.05), (0.25, 0.1)), nolod=0); family('ob_tropic1', _tropic, 2, (2, 3, 0), 12, 1.3, nolod=0); family('ob_tropic2', _tropic, 3, (4, 6, 1), 12, 1.3, nolod=0)
family('ob_tropic3', _tropic, 4, (5, 7, 3), 12, 1.3, nolod=0); family('ob_tropic4', _tropic, 5, (0, 1, 7), 16, 0.8, 0.2, nolod=0)

def _liana(g, seed, L=4.0, cells=(0, 1, 7)):
    """A hanging liana with leaves, top at origin."""
    R = random.Random(seed); t = np.linspace(0, 1, 10); P = np.c_[np.sin(t * 5 + seed) * 0.25, -t * L, np.cos(t * 4 + seed) * 0.25]
    g.tube(Mat('plain', '#4a4030', 0.9), P, np.linspace(0.035, 0.012, 10), 5, caps=False); ms = []
    for i in range(int(L * 6)):
        q = along(P, R.uniform(0.02, 1)); a = R.uniform(0, TAU); l = R.uniform(0.25, 0.5)
        ms.append(frond(q, (math.cos(a), 0, math.sin(a)), l, l * 0.55, 0.2, 0.9, C8(R.choice(cells)), 3))
    g.add(leafm('ob_tropic', sway=0.3).but(e=0.1), join(ms))
family('ob_liana0', _liana, 1, nolod=0, ground=False); family('ob_liana1', _liana, 2, 3.0, (2, 5, 0), nolod=0, ground=False); family('ob_liana2', _liana, 3, 5.0, (3, 4, 1), nolod=0, ground=False)

# ------------------------------------------------------------------ garden furniture
def _umbrella(g, c1, c2='#f0eadc', r=1.45):
    """Striped market umbrella with a scalloped valance."""
    w = wood('#8a6a48'); g.cyl(w, 0, 0, 0, 0.022, 2.6, 8); g.lathe(iron('#303030'), 0, 0, 0, [(0.24, 0), (0.24, 0.04), (0.05, 0.1), (0, 0.1)], 12)
    n = 12; A_, B_ = [], []
    for i in range(n):
        a0, a1 = i * TAU / n, (i + 1) * TAU / n; u, v = np.meshgrid(np.linspace(0, 1, 4), np.linspace(0, 1, 5))
        p0 = np.array([math.cos(a0), 0, math.sin(a0)]); p1 = np.array([math.cos(a1), 0, math.sin(a1)])
        e = p0 * (1 - u[..., None]) + p1 * u[..., None]; sag = np.sin(u * PI) * 0.06 * v
        P = e * (r * v)[..., None]; P[..., 1] = 2.62 - 0.5 * v ** 1.3 - sag
        val = np.stack([P[-1], P[-1] - UP * (0.14 + 0.05 * np.sin(u[-1] * PI))[:, None]])
        (A_ if i % 2 else B_).extend([grid(P), grid(val)])
        g.rod(w, (0, 2.58, 0), p0 * r + UP * 2.1, 0.01, 4, caps=False)
        if i % 2 == 0: g.rod(w, (0, 1.95, 0), p0 * r * 0.5 + UP * 2.4, 0.007, 3, caps=False)
    g.add(Mat('plain', c1, 0.9, mode='cut'), join(A_)); g.add(Mat('plain', c2, 0.9, mode='cut'), join(B_)); g.ball(w, 0, 2.65, 0, 0.04, 6)
family('ob_umb0', _umbrella, '#2e5a48', nolod=0, cell=0.5); family('ob_umb1', _umbrella, '#b0483a', nolod=0, cell=0.5); family('ob_umb2', _umbrella, '#2e4a78', nolod=0, cell=0.5)

@piece()
def ob_bistro(g):
    """Breakfast table laid under a cloth, with two chairs: for the edges of the meadow."""
    from lib_props import plate, cup
    ir = paint('#e8e6de', 0.4); g.cyl(ir, 0, 0, 0, 0.03, 0.74, 8); g.cyl(ir, 0, 0, 0, 0.25, 0.03, 12); g.cyl(cloth('#f0ece4'), 0, 0.72, 0, 0.5, 0.03, 20)
    g.add(cloth('#f0ece4'), lathe([(0.56, 0.5), (0.5, 0.74)], 20))
    for i, a in enumerate((0.4, 2.6, 4.4)):
        x, z = math.sin(a), math.cos(a)
        with g.at(x * 0.3, 0.75, z * 0.3): plate(g)
        with g.at(x * 0.8, 0, z * 0.8, a + PI):
            g.cyl(ir, 0, 0.43, 0, 0.2, 0.03, 12)
            for sx in (-1, 1):
                g.rod(ir, (sx * 0.17, 0, 0.15), (sx * 0.15, 0.44, 0.13), 0.012, 4); g.rod(ir, (sx * 0.17, 0, -0.18), (sx * 0.15, 0.88, -0.2), 0.012, 4)
            g.tube(ir, [(-0.15, 0.88, -0.2), (0, 0.93, -0.24), (0.15, 0.88, -0.2)], 0.014, 4); g.tube(ir, [(-0.15, 0.7, -0.19), (0, 0.72, -0.23), (0.15, 0.7, -0.19)], 0.01, 4)

def _stone(g, seed, sx=1.0, sy=1.0, sz=0.8, c='#d8d4cc', n=28):
    """Weathered garden boulder, cut by fracture planes and softened in Blender."""
    from lib_late import crag
    m = crag(seed, n, n * 2 // 3, 0.16, 1.0).xf(Sc(sx, sy, sz))
    m = bl.mod(m, ('subsurf', 1), ('displace', 0.08, 0.5), ('decimate', 0.35), angle=50)
    m = m.xf(T(0, sy * 0.45, 0)); keep = m.P[m.I][:, :, 1].max(1) > -0.05; m = Mesh(m.P, m.N, m.UV * 1.5, m.I[keep])
    k = np.clip(0.72 + 0.3 * m.P[:, 1] / sy + 0.1 * m.N[:, 1], 0.6, 1.1); m.C = np.repeat(k[:, None], 3, 1)
    g.add(Mat('rock', c), m)
family('ob_stone0', _stone, 3, 1.0, 1.25, 0.8, nolod=0); family('ob_stone1', _stone, 8, 1.2, 0.7, 0.9, nolod=0); family('ob_stone2', _stone, 21, 0.8, 1.5, 0.7, nolod=0)
family('ob_stone3', _stone, 5, 1.0, 0.55, 0.8, '#d8d4cc', 16, nolod=0)

def _mound(g, seed, r=1.0, h=0.25):
    R = random.Random(seed); a, t = np.meshgrid(np.linspace(0, TAU, 25), np.linspace(1, 0, 7))
    ph = R.uniform(0, 6); rr = r * t * (1 + 0.15 * np.sin(a * 3 + ph) + 0.08 * np.sin(a * 5 + ph * 2))
    P = np.stack([np.cos(a) * rr, h * (1 - t ** 2) ** 1.2 - 0.02, np.sin(a) * rr], -1); P[..., 1] += (fbm(P * 3, 2, seed) - 0.5) * 0.08 * (1 - t)
    g.add(Mat('moss', '#b8c0a8'), grid(P, P[..., [0, 2]], flip=True))
family('ob_mound', _mound, 1, nolod=0); family('ob_mound2', _mound, 2, 1.0, 0.12, nolod=0)

@piece()
def ob_toro(g):
    """Kasuga stone lantern."""
    st = Mat('rock', '#9a988e', sc=0.5)
    g.lathe(st, 0, 0, 0, [(0.36, 0), (0.36, 0.1), (0.3, 0.14), (0.26, 0.24), (0.14, 0.32)], 6, angle=20)
    g.lathe(st, 0, 0.3, 0, [(0.13, 0), (0.12, 0.3), (0.15, 0.33), (0.15, 0.38), (0.12, 0.41), (0.12, 0.7)], 12)
    g.lathe(st, 0, 1.0, 0, [(0.12, 0), (0.3, 0.12), (0.34, 0.16), (0.34, 0.22), (0, 0.22)], 6, angle=20)
    for i in range(6): a = i * TAU / 6; g.cyl(st, math.sin(a) * 0.2, 1.22, math.cos(a) * 0.2, 0.035, 0.32, 6, caps='')
    g.cyl(lampglow('#ffb868', 2.5), 0, 1.24, 0, 0.15, 0.28, 6, caps='')
    a, t = np.meshgrid(np.linspace(0, TAU, 37), np.linspace(0, 1, 7)); k = (a / (TAU / 6)) % 1; cor = np.abs(k - 0.5) * 2
    hexr = math.cos(PI / 6) / np.cos((k - 0.5) * PI / 3); rr = (0.56 * (1 - t) + 0.1 * t) * hexr
    P = np.stack([np.sin(a) * rr, 1.56 + 0.3 * t ** 1.6 + 0.08 * cor ** 3 * (1 - t), np.cos(a) * rr], -1)
    g.add(st, grid(P)); g.add(st, grid(P - (0, 0.05, 0), flip=True)); g.add(st, grid(np.stack([P[0] - (0, 0.05, 0), P[0]])))
    g.lathe(st, 0, 1.84, 0, [(0.12, 0), (0.08, 0.06), (0.1, 0.12), (0.05, 0.2), (0, 0.26)], 10)

@piece(nolod=1, lit='p', ground=False)
def ob_lilies(g):
    R = random.Random(3); ms = []
    for i in range(9):
        a = R.uniform(0, TAU); d = R.uniform(0, 0.8); r = R.uniform(0.14, 0.28); x, z = math.cos(a) * d, math.sin(a) * d
        ms.append(quad((-r, 0, r), (2 * r, 0, 0), (0, 0, -2 * r), uv=(0, 0, 1, 1)).xf(xf(x, i * 0.002, z, R.uniform(0, 6))))
        if i % 4 == 0:
            for j in range(8):
                b = j * TAU / 8; g.add(Mat('plain', '#f0d0d8', 0.6, mode='cut'), quad((0, 0, 0), (0.05, 0.02, 0), (0.02, 0.07, 0.06)), xf(x, 0.01, z, b))
    g.add(oa.M('ob_lily', mode='cut'), join(ms))
