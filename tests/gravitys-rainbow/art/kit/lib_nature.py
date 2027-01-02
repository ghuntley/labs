# Trees, shrubs and ground cover built from branching trunks and leaf cards.
import math, random
import numpy as np
import scene
from scene import *
from kit import piece, family as _family
def family(n, f, *a, **k): k.setdefault('nolod', 1); _family(n, f, *a, **k)
import art

def leafm(name, c='#ffffff', sway=1.0): return art.M(name, c, mode='leaf', z=sway)

class Cards:
    """Collects leaf cards whose normals point away from a canopy centre."""
    def __init__(s, R): s.R = R; s.ms = []
    def add(s, p, size, centre, up=None, face=None, shade=1.0, ar=1.0, tilt=0.6):
        R = s.R; p = A(p); out = norm(p - A(centre) + 1e-4)
        n = norm(out + np.array([R.uniform(-tilt, tilt) for _ in range(3)])) if face is None else norm(face)
        ref = A(up) if up is not None else norm(np.array([R.uniform(-1, 1), R.uniform(-0.3, 1), R.uniform(-1, 1)]))
        u = np.cross(ref, n)
        if np.linalg.norm(u) < 1e-3: u = np.cross((1, 0, 0), n)
        u = norm(u); v = np.cross(n, u)
        q = quad(p - u * size * ar / 2 - v * size / 2, u * size * ar, v * size, uv=(0, 0, 1, 1))
        q.N = norm((q.P - A(centre)) + np.array([0, size * 0.3, 0]))
        q.C = np.tile([shade, shade, shade], (4, 1)); s.ms.append(q)
    def done(s, g, mat):
        if s.ms: g.add(mat, join(s.ms))

def limb(g, mat, pts, r0, r1, n=6, k=3):
    P = spline(pts, k) if len(pts) > 2 else np.array([A(pts[0]) + (A(pts[1]) - A(pts[0])) * t for t in np.linspace(0, 1, 3)])
    g.tube(mat, P, np.linspace(r0, r1, len(P)), n, caps=False); return P

def rdir(R, up=0.5):
    a = R.uniform(0, TAU); e = R.uniform(up * 0.3, 1.2); return np.array([math.cos(a) * math.cos(e), math.sin(e), math.sin(a) * math.cos(e)])

def _tree(g, seed, h=8.0, spread=0.4, leaf='leaves_a', bark='bark', cards=560, card=0.15, trunk=0.35, tint='#ffffff', flat=0.8):
    R = random.Random(seed); B = Mat(bark); r0 = h * 0.028
    lean = np.array([R.uniform(-0.04, 0.04) * h, 0, R.uniform(-0.04, 0.04) * h])
    top = np.array([0, h * trunk, 0]) + lean
    T_ = limb(g, B, [(0, -0.2, 0), (lean[0] * 0.3, h * trunk * 0.5, lean[2] * 0.3), top, top + (0, h * 0.3, 0)], r0 * 1.3, r0 * 0.3, 9, 3)
    g.cyl(B, 0, -0.1, 0, r0 * 1.8, h * 0.08, 9, r2=r0 * 1.1, caps='')
    C = np.array([lean[0], h * (trunk + (1 - trunk) * 0.5), lean[2]]); rad = h * spread; cs = Cards(R)
    nb = 7
    for i in range(nb):
        a = i * TAU / nb + R.uniform(-0.4, 0.4); st = top + (0, h * 0.25 * i / nb, 0)
        d = norm(np.array([math.cos(a), R.uniform(0.4, 1.4), math.sin(a)])); L = rad * R.uniform(0.7, 1.0)
        end = st + d * L * np.array([1, flat, 1]); mid = st + (end - st) * 0.5 + (0, L * 0.1, 0)
        P = limb(g, B, [st, mid, end], r0 * 0.55, r0 * 0.12, 6, 2)
        for j in range(3):
            s0 = P[min(len(P) - 1, 2 + j * 2)]; d2 = norm(d + rdir(R) * 0.9); e2 = s0 + d2 * L * 0.45
            limb(g, B, [s0, e2], r0 * 0.2, r0 * 0.06, 4)
            for _ in range(cards // (nb * 3)):
                o = np.array([R.gauss(0, 0.2) for _ in range(3)]) * rad * (1, flat, 1); p = e2 + o - d * L * 0.15
                sh = 0.55 + 0.5 * min(1, np.linalg.norm(p - C) / rad) * (0.7 + 0.3 * (p[1] - C[1] + rad) / (2 * rad))
                cs.add(p, h * card * R.uniform(0.8, 1.2), C, shade=min(1.1, sh))
    for _ in range(cards // 4):  # fill the crown
        o = norm(np.array([R.gauss(0, 1), R.gauss(0.3, 0.8), R.gauss(0, 1)])) * rad * R.uniform(0.5, 0.85) * (1, flat * 0.8, 1)
        cs.add(C + o, h * card * R.uniform(0.8, 1.2), C, shade=0.75 + 0.3 * (o[1] / rad + 0.5))
    cs.done(g, leafm(leaf, tint))
K = dict(cell=1.2, maxpts=160, nolod=1)
family('tree', _tree, 1, **K); family('tree2', _tree, 2, 10.0, 0.36, 'leaves_b', 'bark2', **K); family('tree3', _tree, 3, 6.0, 0.45, 'leaves_c', **K)
family('mapletree', _tree, 4, 5.0, 0.5, 'maple', 'bark', 340, 0.19, 0.3, **K); family('blossomtree', _tree, 5, 5.5, 0.5, 'blossom', 'bark', 360, 0.19, 0.35, **K)

def _bare(g, seed, h=9.0):
    R = random.Random(seed); B = Mat('bark', '#a0a0a8')
    def br(p, d, L, r, depth):
        e = p + d * L; m = p + d * L * 0.5 + np.array([R.uniform(-0.1, 0.1) * L for _ in range(3)])
        limb(g, B, [p, m, e], r, r * 0.6, 7 if depth == 0 else 5 if depth == 1 else 3, 2)
        if depth < 4:
            for _ in range((4, 3, 3, 2)[depth]): br(e if R.random() < 0.6 else m, norm(d * 0.8 + np.array([R.uniform(-1, 1), R.uniform(-0.1, 0.7), R.uniform(-1, 1)])), L * R.uniform(0.55, 0.75), r * 0.6, depth + 1)
    br(A((0, -0.2, 0)), A((0, 1, 0)), h * 0.38, h * 0.03, 0)
family('baretree', _bare, 1, **K); family('baretree2', _bare, 2, 7.0, **K)

def _conifer(g, seed, h=10.0, w=0.22, leaf='needles', tint='#c0d0c0'):
    R = random.Random(seed); g.cyl(Mat('bark'), 0, -0.2, 0, h * 0.02, h * 0.9, 7, r2=0.02, caps=''); cs = Cards(R)
    n = 22
    for i in range(n):
        t = i / n; y = h * (0.15 + 0.83 * t); r = h * w * (1 - t) ** 0.9 + 0.2; k = max(4, int(10 * (1 - t)) + 4)
        for j in range(k):
            a = j * TAU / k + i; d = np.array([math.cos(a), 0, math.sin(a)])
            cs.add(np.array([0, y, 0]) + d * r * 0.55, max(1.0, r * 1.5), (0, y - r * 0.5, 0), up=d + (0, -0.3, 0), face=norm(d * 0.6 + (R.uniform(-0.5, 0.5), 0.8, R.uniform(-0.5, 0.5))), shade=0.7 + 0.3 * t)
    cs.done(g, leafm(leaf, tint))
family('pine', _conifer, 1, **K)
def _cypress(g, seed, h=9.0):
    R = random.Random(seed); g.cyl(Mat('bark'), 0, -0.2, 0, 0.15, 2, 6, caps=''); cs = Cards(R)
    for _ in range(150):
        t = R.random(); a = R.uniform(0, TAU); r = 0.9 * math.sin(min(1, t * 1.15 + 0.12) * PI) ** 0.8 * (1 - t * 0.4)
        d = np.array([math.cos(a), 0, math.sin(a)]); y = 0.8 + t * (h - 0.8)
        cs.add(d * r * 0.8 + (0, y, 0), 0.5 + r * 0.9, (0, y - 0.3, 0), up=(0, 1, 0), shade=0.65 + 0.35 * R.random(), tilt=0.5)
    cs.done(g, leafm('hedge', '#80a080', 0.5))
family('cypress', _cypress, 2, **K)

def _jpine(g, seed):
    """Cloud-pruned Japanese pine."""
    R = random.Random(seed); B = Mat('bark2', '#a09088'); cs = Cards(R)
    P = limb(g, B, [(0, -0.1, 0), (0.4, 1.2, 0.1), (0.1, 2.4, -0.2), (0.6, 3.6, 0)], 0.22, 0.08, 8, 4)
    for i in range(6):
        a = i * 2.4; s0 = P[4 + i * 1 if 4 + i < len(P) else -1] if i < 5 else P[-1]; L = R.uniform(1.0, 1.8) if i < 5 else 0.2
        e = s0 + (math.cos(a) * L, 0.3, math.sin(a) * L); limb(g, B, [s0, (s0 + e) / 2 - (0, 0.15, 0), e], 0.09, 0.04, 5, 2)
        for _ in range(16):
            o = np.array([R.gauss(0, 0.4), abs(R.gauss(0, 0.15)), R.gauss(0, 0.4)]); cs.add(e + o, 0.9, e - (0, 0.4, 0), shade=0.7 + o[1] * 1.5)
    cs.done(g, leafm('needles', '#a0c0a0'))
family('jpine', _jpine, 1, **K)

def fronds(g, R, base, n, L, mat, rise=0.6, droop=1.0, w=0.6, segs=5, spread=1.0):
    ms = []
    for i in range(n):
        a = i * 2.39996 + R.uniform(-0.2, 0.2); d = np.array([math.cos(a), 0, math.sin(a)]); sd = np.array([-d[2], 0, d[0]])
        l = L * R.uniform(0.75, 1.15); up = rise * R.uniform(0.5, 1.5)
        t = np.linspace(0, 1, segs + 1)[:, None]; s = np.array([-1, 0, 1])[None, :]
        c = A(base) + d * (t * l * spread) + np.array([0, 1, 0]) * (l * (up * t * 1.6 - droop * t * t))
        P = c[:, None] + sd * (s[..., None] * l * w / 2) - np.array([0, 1, 0]) * (np.abs(s)[..., None] * l * 0.08)
        UV = np.stack(np.broadcast_arrays(s * 0.5 + 0.5, t), -1)
        m = grid(P, UV); m.N = norm(np.tile(norm(d * 0.5 + (0, 1, 0)), (len(m.P), 1))); m.C = np.repeat((0.55 + 0.45 * UV[..., 1].ravel())[:, None], 3, 1); ms.append(m)
    g.add(mat, join(ms))

def _palm(g, seed, h=7.0):
    R = random.Random(seed); top = np.array([R.uniform(0.5, 1.2), h, 0])
    P = limb(g, Mat('bark2', '#b0a090'), [(0, -0.2, 0), (0.1, h * 0.4, 0), top], 0.22, 0.14, 8, 6)
    fronds(g, R, top, 18, 3.6, leafm('palm'), 0.7, 1.1, 0.7, 6)
family('palm', _palm, 1, **K)
def _fern(g, seed, L=0.9, leaf='fern', n=16): fronds(g, random.Random(seed), (0, 0, 0), n, L, leafm(leaf), 0.9, 1.0, 0.75, 4, 0.8)
family('fern', _fern, 1); family('fern2', _fern, 2, 0.6, 'fern', 8); family('palmlet', _fern, 3, 1.5, 'palm', 10)
@piece()
def potpalm(g):
    g.lathe(ceramic('#d8d4cc'), 0, 0, 0, [(0, 0), (0.2, 0), (0.28, 0.5), (0.26, 0.5), (0.25, 0.45)], 20); g.add(paint('#2a2018', 0.95), disc(0.26, 16), T(0, 0.46, 0))
    fronds(g, random.Random(4), (0, 0.5, 0), 16, 1.2, leafm('palm'), 1.0, 1.1, 0.7, 5, 0.8)
@piece()
def potplant(g):
    g.lathe(ceramic('#3a3a3c'), 0, 0, 0, [(0, 0), (0.18, 0), (0.24, 0.4), (0.22, 0.4), (0.21, 0.36)], 20); g.add(paint('#2a2018', 0.95), disc(0.22, 16), T(0, 0.37, 0))
    R = random.Random(2)
    for i in range(12):
        a = i * 2.4; h = R.uniform(0.3, 0.9); d = np.array([math.cos(a), 0, math.sin(a)]); e = np.array([0, 0.37 + h, 0]) + d * R.uniform(0.15, 0.35)
        g.tube(paint('#3a5a2a'), spline([(0, 0.37, 0), (d[0] * 0.08, 0.37 + h * 0.7, d[2] * 0.08), e], 3), 0.008, 4, caps=False)
        with g.at(m=T(*e)): fronds(g, R, (0, 0, 0), 1, 0.4, leafm('leaf1' if i % 2 else 'leaf2'), 0.4, 0.6, 0.75, 3)

def _bush(g, seed, r=0.7, leaf='leaves_a', n=44, tint='#ffffff'):
    R = random.Random(seed); cs = Cards(R); C = np.array([0, r * 0.5, 0])
    for _ in range(n):
        d = norm(np.array([R.gauss(0, 1), abs(R.gauss(0, 0.8)) + 0.05, R.gauss(0, 1)])); k = R.uniform(0.5, 0.95)
        cs.add(C + d * r * k * (1, 0.8, 1), r * 0.9, C - (0, r * 0.3, 0), shade=0.75 + 0.35 * k * (0.6 + d[1] * 0.5))
    cs.done(g, leafm(leaf, tint))
family('bush', _bush, 1); family('bush2', _bush, 2, 1.0, 'leaves_b', 56); family('bush3', _bush, 3, 0.6, 'blossom', 40); family('bougain', _bush, 4, 0.8, 'bougain', 48)
def _hedge(g, w=2.0, h=1.0, d=0.7):
    R = random.Random(7); cs = Cards(R); g.cb(Mat('moss', '#506040'), 0, 0, 0, w - 0.2, h - 0.15, d - 0.2, 0.1, skip='y')
    for _ in range(int(w * 40)):
        p = np.array([R.uniform(-w / 2, w / 2), R.uniform(0.15, h), R.uniform(-d / 2, d / 2)])
        ax = R.choice([1, 2, 2]); p[ax] = h if ax == 1 else R.choice([-1, 1]) * d / 2
        cs.add(p, 0.6, (p[0] * 0.8, h * 0.4, 0), shade=0.7 + 0.3 * p[1] / h, tilt=0.8)
    cs.done(g, leafm('hedge', sway=0.3))
family('hedge', _hedge)
def _tuft(g, leaf='tuft', s=0.6, n=3):
    ms = []
    for i in range(n):
        a = i * PI / n; u = np.array([math.cos(a), 0, math.sin(a)]) * s
        q = quad(-u / 2, u, (0, s, 0), uv=(0, 0, 1, 1)); q.N = np.tile([0, 1.0, 0], (4, 1)); q.C = np.array([[0.5] * 3, [0.5] * 3, [1.0] * 3, [1.0] * 3]); ms.append(q)
    g.add(leafm(leaf), join(ms))
def _patch(g, seed, leaf='tuft', r=0.9, n=9, s=0.4, ar=1.4, sway=1.0):
    """A clump of short grass."""
    R = random.Random(seed); ms = []
    for _ in range(n):
        a = R.uniform(0, TAU); d = r * math.sqrt(R.random()); c = np.array([math.cos(a) * d, 0, math.sin(a) * d]); k = s * R.uniform(0.7, 1.3); b = R.uniform(0, PI)
        for o in (0, PI / 2):
            u = np.array([math.cos(b + o), 0, math.sin(b + o)]) * k * ar
            q = quad(c - u / 2, u, (0, k, 0), uv=(0, 0, 1, 1)); q.N = np.tile([0, 1.0, 0], (4, 1)); q.C = np.array([[0.55] * 3, [0.55] * 3, [1.0] * 3, [1.0] * 3]); ms.append(q)
    g.add(leafm(leaf, sway=sway), join(ms))
family('lawn', _patch, 1, 'turf', 1.2, 22, 0.13, 2.0, 0.25, lit='p'); family('lawn2', _patch, 2, 'turf2', 1.2, 16, 0.2, 1.8, 0.35, lit='p'); family('dunepatch', _patch, 3, 'dune', 1.2, 8, 0.8, lit='p')
family('tuft', _tuft, lit='p'); family('tuft2', _tuft, 'tuft2', 0.6, lit='p'); family('dunegrass', _tuft, 'dune', 0.9, lit='p'); family('reeds', _tuft, 'reeds', 1.4, lit='p')
def _bamboo(g, seed):
    R = random.Random(seed); cs = Cards(R); m = Mat('plain', '#6a7a3a', 0.4)
    for i in range(9):
        b = np.array([R.gauss(0, 0.35), 0, R.gauss(0, 0.35)]); h = R.uniform(4, 6.5); t = b * 1.8 + (0, h, 0)
        g.tube(m, [b, (b + t) / 2 + (0, 0.2, 0), t], 0.035, 6, caps=False, r2=0.015)
        for j in range(1, 8): p = b + (t - b) * j / 12; g.cyl(Mat('plain', '#4a5a2a', 0.5), p[0], p[1], p[2], 0.04, 0.03, 6, caps='')
        for _ in range(8): cs.add(b + (t - b) * R.uniform(0.5, 1.0) + (R.uniform(-0.4, 0.4), 0, R.uniform(-0.4, 0.4)), 1.3, (0, h * 0.6, 0), shade=R.uniform(0.7, 1.0))
    cs.done(g, leafm('bamboo_l'))
family('bamboo', _bamboo, 1, **K)
def _ivy(g, seed):
    """Climbing ivy on a wall, back at z=0."""
    R = random.Random(seed); cs = Cards(R)
    for _ in range(60):
        y = R.uniform(0, 3); x = R.gauss(0, 0.8 * (1.2 - y / 4)); cs.add((x, y + 0.3, R.uniform(0.05, 0.25)), R.uniform(0.6, 1.0), (x, y, -1), face=(R.uniform(-0.4, 0.4), 0.2, 1), shade=R.uniform(0.7, 1.0))
    cs.done(g, leafm('ivy', sway=0.3))
family('ivy', _ivy, 1, ground=False)
def _fartree(g, seed):
    """Cheap distant tree."""
    R = random.Random(seed); g.cyl(Mat('bark'), 0, 0, 0, 0.25, 4, 5, caps=''); cs = Cards(R)
    for _ in range(24): cs.add(np.array([0, 6, 0]) + np.array([R.gauss(0, 1.4), R.gauss(0, 1.1), R.gauss(0, 1.4)]), 4.5, (0, 5.5, 0), shade=R.uniform(0.7, 1.0))
    cs.done(g, leafm('leaves_a', sway=0))
family('fartree', _fartree, 1, lit='p')
