"""Procedural trees, shrubs and ground plants.

  python -m nature.tree --species oak --seed 2 [--variants 3] [--season summer] [--state live] [--out dir] [--preview dir]

Writes mesh/<id>.bin holding every variant with three LODs, and imp/<id>_a.webp, imp/<id>_n.webp.
Vertex data: wind u8x4 (trunk sway, branch sway, phase, flutter), col rgb tint, mask.a occlusion.
"""
import argparse, json, math, os
import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree
from .common import out_path, OUT, WORK, kitpack, load, save, srgb_to_lin, lin_to_srgb, smooth, resize
import kitgeo
from .meshkit import Builder, nrm, perp, rot, rand_unit, tube, card, grid_idx
from . import impostor

UP = np.array([0, 1.0, 0])


class Branch:
    __slots__ = ('P', 'R', 'lvl', 'parent', 't0', 'phase', 'kids', 'L', 'w0', 'w1', 'clump')

    def __init__(self, P, R, lvl, parent=None, t0=0.0, phase=0.0):
        self.P, self.R, self.lvl, self.parent, self.t0, self.phase = np.asarray(P), np.asarray(R), lvl, parent, t0, phase
        self.kids = []; self.L = float(np.linalg.norm(np.diff(self.P, axis=0), axis=1).sum()); self.w0 = self.w1 = 0.0; self.clump = -1
        if parent is not None: parent.kids.append(self)

    def at(self, t):
        n = len(self.P) - 1; f = min(max(t, 0), 1) * n; i = min(int(f), n - 1); u = f - i
        return self.P[i] * (1 - u) + self.P[i + 1] * u, nrm(self.P[i + 1] - self.P[i]), self.R[i] * (1 - u) + self.R[i + 1] * u

    def w(self, t): return self.w0 + (self.w1 - self.w0) * t


def grow(r, o, d, L, n, up=0.0, wob=0.1, out=None, outk=0.0, env=None, droop=0.0):
    """Integrates a branch path. up>0 seeks light; droop bends the outer part down."""
    P = [np.asarray(o, float)]; d = nrm(d); step = L / n; drift = np.zeros(3)
    for i in range(n):
        t = (i + 1) / n
        drift = drift * 0.6 + r.normal(size=3) * wob
        f = UP * (up - droop * t * 1.5) / n * 2 + drift
        if out is not None: f = f + out * outk / n
        d = nrm(d + f); p = P[-1] + d * step
        if env is not None and i > 1 and env(p) > 1.0:
            break
        P.append(p)
    return np.array(P)


class Plant:
    def __init__(self, spec, seed):
        self.s = spec; self.r = np.random.default_rng(seed); self.seed = seed
        self.branches = []; self.leaves = []   # leaves: (pos, dir, face, size, branch, t, clump)
        self.clumps = []                        # (center, radius)
        self.sub = []

    def add(self, b): self.branches.append(b); return b


# ------------------------------------------------------------------ broadleaf
def bez(a, b, c, d, n):
    t = np.linspace(0, 1, n)[:, None]
    return (1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t ** 2 * c + t ** 3 * d


def wiggle(r, P, amt):
    n = len(P); L = np.linalg.norm(P[-1] - P[0]); t = np.linspace(0, 1, n)[:, None]
    k = np.cumsum(r.normal(size=(n, 3)), 0); k -= np.linspace(0, 1, n)[:, None] * k[-1] + k[0] * (1 - t)
    return P + k * amt * L / max(n, 2) * 2.5


def broadleaf(pl):
    """Crown built from separate foliage masses, each carried by its own limb."""
    s, r = pl.s, pl.r
    H = s['h'] * r.uniform(0.9, 1.1); W = H * s.get('w', 0.4) * r.uniform(0.9, 1.12)
    R0 = H * s.get('girth', 0.022); base = s.get('bole', 0.3)
    cr = s.get('clump', 0.36) * W                      # clump radius
    flat = s.get('flat', 0.7)
    y0, y1 = H * base + cr * flat * 0.6, H - cr * flat
    C = np.array([0, (y0 + y1) / 2, 0]); ext = np.array([max(W - cr * 0.8, 0.3), max((y1 - y0) / 2, 0.3), max(W - cr * 0.8, 0.3)])
    pl.H = H; pl.C = C; pl.ext = np.array([W, (H - H * base) / 2, W])
    lean = np.array([r.normal(), 0, r.normal()]) * s.get('lean', 0.04) * H

    # clump centres by dart throwing in the envelope shell
    K = s.get('clumps', 14); shape = s.get('shape', 'round'); cs = []
    tries = 0; mind = cr * s.get('spacing', 1.05)
    while len(cs) < K and tries < 4000:
        tries += 1
        if tries % 800 == 0: mind *= 0.9
        q = r.uniform(-1, 1, 3)
        if shape == 'cone':
            u = q[1] * 0.5 + 0.5; lim = (1 - u * 0.85) * min(1, 0.6 + u * 3); ok = math.hypot(q[0], q[2]) < lim; rad = math.hypot(q[0], q[2]) / max(lim, 1e-3)
        elif shape == 'umbrella':
            l = np.linalg.norm(q * [1, 1.0, 1]); ok = l < 1 and q[1] > -0.5; rad = l
        else:
            qq = q * [1, 1.25 if q[1] < 0 else 1, 1]; l = np.linalg.norm(qq); ok = l < 1; rad = l
        if not ok or rad < s.get('shell', 0.45): continue
        p = C + q * ext + lean * ((q[1] + 1) / 2)
        if all(np.linalg.norm((p - c) / [1, flat + 0.2, 1]) > mind for c in cs): cs.append(p)
    cs.append(C + [lean[0], ext[1] * 0.95, lean[2]])
    cs.sort(key=lambda c: c[1])

    stems = s.get('stems', 1); lead = s.get('leader', 0.8); trunks = []
    for si in range(stems):
        if stems > 1:
            a = si / stems * 6.283 + r.uniform(0, 1); hz = np.array([math.cos(a), 0, math.sin(a)])
            top = hz * W * 0.45 + UP * H * lead * r.uniform(0.8, 1.05); o = hz * R0 * 1.5 - UP * 0.3
            P = bez(o, o + UP * H * 0.3 + hz * W * 0.1, top - UP * H * 0.3 - hz * W * 0.1, top, 9)
        else:
            o = -UP * 0.5; top = lean * lead + UP * H * lead
            P = bez(o, UP * H * lead * 0.35 + r.normal(size=3) * [0.3, 0, 0.3] * H * 0.03, top * [0.8, 0.7, 0.8] + r.normal(size=3) * [1, 0, 1] * H * 0.03 * s.get('gnarl', 1), top, 13)
        P = wiggle(r, P, 0.02 * s.get('gnarl', 1) + s.get('twob', 0.0))
        t = np.linspace(0, 1, len(P)); rr = R0 * (1 if stems == 1 else 0.55)
        b = pl.add(Branch(P, rr * (1 - t * 0.9) ** s.get('taper', 0.8) + 0.01, 0, phase=r.random())); b.w1 = 0.1 if stems == 1 else 0.5
        trunks.append(b)

    fork = s.get('fork', base * 0.9)
    g = s.get('gnarl', 1.0)
    # scaffold limbs, each serving a sector of clumps
    nsc = s.get('scaffold', 5); az0 = r.uniform(0, 6.28); groups = [[] for _ in range(nsc)]
    for ci, c in enumerate(cs):
        q = c - C
        if math.hypot(q[0], q[2]) < ext[0] * 0.35 and stems == 1: groups.append([ci]); continue
        groups[int(((math.atan2(q[2], q[0]) - az0) % 6.2832) / 6.2832 * nsc) % nsc].append(ci)
    rads = [cr * r.uniform(0.7, 1.3) for _ in cs]
    for ci, c in enumerate(cs): pl.clumps.append((c, rads[ci]))

    def limb_to(par, ta, end, lr, lvl, n=8):
        p, tg, prad = par.at(ta); L = np.linalg.norm(end - p) + 1e-3
        hd = nrm((end - p) * [1, 0, 1] + 1e-6)
        d0 = nrm(hd * s.get('out', 1.0) + UP * s.get('lift', 0.6) + (tg * 0.8 if lvl > 1 else 0))
        P = bez(p, p + d0 * L * 0.4, end - nrm(end - p) * L * 0.3 - UP * L * s.get('sag', 0.0) + UP * L * s.get('arch', 0.1), end, n)
        P = wiggle(r, P, 0.06 * g); t = np.linspace(0, 1, n); lr = min(lr, prad * 0.85)
        b = pl.add(Branch(P, lr * (1 - t * 0.8) + 0.006, lvl, par, ta, r.random() if lvl == 1 else par.phase))
        b.w0 = 0.1 if lvl == 1 else par.w(ta); b.w1 = min(1, b.w0 + 0.5); return b

    def attach(tr, c):
        top = tr.P[-1][1]; dist = math.hypot(c[0] - tr.P[0][0], c[2] - tr.P[0][2])
        ya = c[1] - dist * s.get('rise', 0.8) - cr * 0.3 + r.normal() * H * 0.03
        ya = np.clip(ya, H * fork + r.uniform(0, 0.1) * H, top * 0.96)
        return float(np.clip(np.interp(ya, tr.P[:, 1], np.linspace(0, 1, len(tr.P))), 0.05, 0.97))

    for gi, grp in enumerate(groups):
        if not grp: continue
        cen = np.mean([cs[i] for i in grp], 0)
        tr = min(trunks, key=lambda b: np.linalg.norm((b.P[-1] - cen)[[0, 2]])) if stems > 1 else trunks[0]
        far = max(grp, key=lambda i: np.linalg.norm(cs[i] - tr.P[0]))
        lr = R0 * s.get('limb_r', 0.5) * (0.55 + 0.25 * len(grp) ** 0.7)
        main = limb_to(tr, attach(tr, cen), cs[far] - UP * rads[far] * flat * 0.3, lr, 1)
        for ci in grp:
            c, rad = cs[ci], rads[ci]
            if ci == far: b = main
            else:
                k = int(np.argmin(np.linalg.norm(main.P - c, axis=1))); ta = np.clip(k / 7 - 0.25, 0.25, 0.85)
                b = limb_to(main, ta, c - UP * rad * flat * 0.3, main.R[0] * 0.6, 1, 6); b.w0 = main.w(ta); b.phase = (main.phase + 0.1) % 1
            b.clump = ci
            mass(pl, b, c, rad, flat, ci)


def mass(pl, b, c, rad, flat, ci):
    """Twigs and leaf sprays filling one foliage mass."""
    s, r = pl.s, pl.r
    size = s.get('leaf', 1.4); E = np.array([rad, rad * flat, rad])
    out0 = nrm((c - pl.C) / pl.ext + [0, 0.3, 0])
    # sub-lobes give each mass a cauliflower outline
    nsub = s.get('subs', 6); subs = []
    for k in range(nsub):
        d = nrm(rand_unit(r) + out0 * 0.7 + UP * 0.25)
        sc = c + d * E * r.uniform(0.3, 0.75); sr = rad * r.uniform(0.5, 0.75); subs.append((sc, sr))
        t0 = r.uniform(0.6, 0.95); p, tg, pr = b.at(t0)
        P = wiggle(r, bez(p, p + tg * rad * 0.3, sc - d * rad * 0.3, sc + d * sr * 0.5, 5), 0.08)
        tw = pl.add(Branch(P, np.linspace(max(pr * 0.6, 0.012), 0.005, 5), 2, b, t0, (b.phase + r.normal() * 0.06) % 1)); tw.w0, tw.w1 = b.w(t0), 0.9; tw.clump = ci
        area = 4 * math.pi * sr * sr
        n = int(area / (size * size) * s.get('dens', 1.6)) + 2
        for i in range(n):
            v = nrm(rand_unit(r) + d * 0.5)
            if v[1] < -0.6 and r.random() < 0.6: v[1] *= -0.5
            q = sc + v * sr * np.array([1, flat, 1]) * r.uniform(0.4, 1.15) ** 0.8
            # skip sprays buried toward the trunk
            inward = (q - c) / E
            if inward @ out0 < -0.5 and r.random() < 0.7: continue
            L = size * r.uniform(0.75, 1.25)
            dd = nrm(v * 0.8 + nrm(sc - p) * 0.5 + UP * s.get('leaf_up', 0.0) + rand_unit(r) * 0.45)
            if s.get('hang'): dd = nrm(dd * [1, 0.3, 1] - UP * s['hang'])
            face = nrm(v * 0.7 + UP * s.get('face_up', 0.6) + rand_unit(r) * s.get('face_rand', 0.55))
            pl.leaves.append((q - dd * L * 0.5, dd, face, L, tw, r.uniform(0.5, 1.0), ci))
            pl.sub.append(sc)


def new_clump(pl, c, rad):
    pl.clumps.append((np.asarray(c), rad)); return len(pl.clumps) - 1


# ------------------------------------------------------------------ conifer
def conifer(pl):
    s, r = pl.s, pl.r
    H = s['h'] * r.uniform(0.88, 1.12); W = H * s.get('w', 0.2); R0 = H * s.get('girth', 0.016); base = s.get('bole', 0.12)
    P = grow(r, -UP * 0.4, nrm([r.normal() * 0.02, 1, r.normal() * 0.02]), H + 0.4, 14, up=0.5, wob=s.get('twob', 0.015))
    t = np.linspace(0, 1, len(P))
    trunk = pl.add(Branch(P, R0 * (1 - t) ** 0.9 + 0.01, 0)); trunk.w1 = 0.2
    pl.H = H; pl.C = np.array([0, H * (0.5 + base / 2), 0]); pl.ext = np.array([W, H * (1 - base) / 2, W])
    y = H * base; gap = s.get('whorl', 0.55); size = s.get('leaf', 1.4)
    prof = s.get('profile', 'cone')
    while y < H * 0.97:
        u = (y - H * base) / (H * (1 - base))
        if prof == 'cone': L = W * (1 - u) ** 0.85 * (0.75 + 0.25 * smooth(0, 0.15, u)) + 0.25
        else: L = W * math.sin(math.pi * min(1, 0.25 + u * 0.8)) ** 0.8 * (1 - 0.5 * u) + 0.3
        n = r.integers(4, 7); az = r.uniform(0, 6.28)
        clump = new_clump(pl, np.array([0, y, 0]), max(L, 0.8))
        for i in range(n):
            if r.random() < s.get('gaps', 0.08): continue
            a = az + i / n * 6.283 + r.normal() * 0.25
            hz = np.array([math.cos(a), 0, math.sin(a)])
            p, tg, rad = trunk.at((y + 0.4 + r.normal() * 0.08) / (H + 0.4))
            el = math.radians(s.get('angle0', -10) + (s.get('angle1', 35) - s.get('angle0', -10)) * u + r.normal() * 6)
            d = hz * math.cos(el) + UP * math.sin(el)
            l = L * r.uniform(0.75, 1.15)
            Q = grow(r, p, d, l, 5, up=s.get('up', 0.9), wob=0.06, droop=0)
            # sag in the middle, tips turn up
            tt = np.linspace(0, 1, len(Q)); Q = Q - UP * (np.sin(tt * np.pi * 0.8) * l * s.get('sag', 0.12) * (1 - u))[:, None]
            b = pl.add(Branch(Q, (0.012 + l * 0.018) * (1 - tt * 0.85), 1, trunk, y / H, r.random())); b.w0, b.w1 = 0.1, 0.9; b.clump = clump
            # main bough card plus side sprays
            cs = min(max(l * 0.75, size * 0.6), size * 1.5)
            k = max(1, int(l / (cs * 0.45)))
            for j in range(k):
                f = 1 - (j / k) * 0.8 if k > 1 else 0.3
                f0 = max(0.0, f - cs / max(l, 0.1) * 0.8) if k > 1 else 0.05
                q, tq, _ = b.at(f0)
                for sg in ((0,) if j == 0 else (-1, 1)) if l > cs * 0.8 else (0,):
                    dd = nrm(rot(tq, UP, sg * r.uniform(0.5, 0.9)) + UP * r.normal() * 0.12 - UP * s.get('hang', 0.0) * abs(sg))
                    face = nrm(UP + rand_unit(r) * 0.35 + hz * 0.3)
                    face = rot(face, dd, r.normal() * s.get('roll', 0.45))
                    pl.leaves.append((q, dd, face, cs * r.uniform(0.85, 1.15) * (1 if sg == 0 else 0.85), b, f0, clump))
        y += gap * r.uniform(0.8, 1.25) * (1 - 0.4 * u)
    for i in range(5):   # leader
        a = i * 1.256; q, tq, _ = trunk.at(0.95)
        pl.leaves.append((q - UP * 0.3, nrm(UP + [math.cos(a) * 0.25, 0, math.sin(a) * 0.25]), np.array([math.cos(a), 0.2, math.sin(a)]), size * 0.8, trunk, 0.95, len(pl.clumps) - 1))
    # dead stubs under the crown
    for i in range(int(s.get('stubs', 10) * base * 4)):
        p, _, rad = trunk.at(r.uniform(0.08, max(0.1, base)))
        a = r.uniform(0, 6.28); d = nrm([math.cos(a), r.uniform(-0.4, 0.1), math.sin(a)])
        Q = grow(r, p, d, r.uniform(0.4, 1.4), 3, wob=0.15)
        pl.add(Branch(Q, np.linspace(0.025, 0.005, len(Q)), 2, trunk, 0.1))


# ------------------------------------------------------------------ meshing
def leaf_card(o, d, face, L, cell, lod, bend=0.12, fold=0.12):
    rect = cell['rect']; asp = cell['aspect']
    side = np.cross(d, face)
    if np.linalg.norm(side) < 1e-3: side = perp(d)
    side = nrm(side)
    if lod < 0:
        return card(o, d, side, L, L * asp, rect, bend=bend, fold=fold, segs=3, across=2)
    if lod == 0:
        return card(o, d, side, L, L * asp, rect, bend=bend, segs=2, across=1)
    return card(o, d, side, L, L * asp, rect, segs=1, across=1)


def occlusion(points, weight, P, N, H, ext, k=1.0):
    """Sky visibility of points P inside a cloud of occluding leaf points."""
    lo = np.minimum(points.min(0), P.min(0)) - 0.5; hi = np.maximum(points.max(0), P.max(0)) + 0.5
    n = 40; cell = (hi - lo).max() / n; dims = np.ceil((hi - lo) / cell).astype(int) + 2
    G = np.zeros(dims)
    ij = ((points - lo) / cell).astype(int); np.add.at(G, tuple(ij.T), weight / cell ** 2)
    G = ndimage.gaussian_filter(G, 0.8)
    dirs = impostor_dirs()
    vis = np.zeros(len(P)); wsum = np.zeros(len(P))
    for d in dirs:
        acc = np.zeros(len(P))
        for st in range(1, 24, 1):
            q = ((P + d * cell * (st * 1.3)) - lo) / cell
            ok = np.all((q >= 0) & (q < dims - 1), 1)
            if not ok.any(): break
            qi = q[ok].astype(int); acc[ok] += G[qi[:, 0], qi[:, 1], qi[:, 2]] * 1.3
        w = np.clip(N @ d * 0.5 + 0.6, 0.1, 1) * (0.4 + 0.6 * max(d[1], 0) + 0.3)
        vis += np.exp(-acc * k) * w; wsum += w
    return vis / wsum


def impostor_dirs(n=14):
    i = np.arange(n) + 0.5; y = 1 - 1.3 * i / n; r = np.sqrt(1 - y * y); a = i * 2.39996
    return np.stack([np.cos(a) * r, y, np.sin(a) * r], 1)


def mesh_plant(pl, cells, lod, bark_scale=1.5):
    s = pl.s; r = np.random.default_rng(pl.seed + 99)
    wood, leaf = Builder(), Builder()
    H = pl.H
    sway = lambda P: np.clip(P[:, 1] / H, 0, 1) ** 1.5
    maxlvl = [3, 1, 1][lod] if s.get('kind') != 'conifer' else [2, 1, 0][lod]
    minr = [0.012, 0.03, 0.12][lod] * H / 15
    for b in pl.branches:
        if b.lvl > maxlvl or (b.lvl > 0 and b.R[0] < minr): continue
        if s.get('nowood') : break
        r0 = b.R[0]
        sides = int(np.clip(r0 * 40, 3, 12 if b.lvl == 0 else 7)); sides = max(3, int(sides * [1, 0.6, 0.4][lod]))
        if b.lvl == 0: sides = max(sides, [10, 6, 4][lod]) if r0 > 0.08 else max(3, [6, 4, 3][lod])
        step = [1, 2, 3][lod] if b.lvl else [1, 2, 2][lod]
        sel = list(range(0, len(b.P), step))
        if sel[-1] != len(b.P) - 1: sel.append(len(b.P) - 1)
        P, R = b.P[sel], b.R[sel]
        lobes = None
        if b.lvl == 0 and r0 > 0.1:
            fl = s.get('flare', 0.5); ph = r.uniform(0, 6); nl = r.integers(4, 7)
            yy = P[:, 1]
            def lobes(a, t, fl=fl, ph=ph, nl=nl):
                k = np.exp(-np.maximum(yy, -0.2) / (r0 * 2.2))[:, None]
                return 1 + fl * k * (0.6 + 0.6 * np.maximum(0, np.sin(a[None] * nl + ph)) ** 2) + 0.04 * np.sin(a[None] * 3 + yy[:, None] * 1.3)
            if lod == 0:   # extra rings near the root
                P = np.concatenate([P[:1], P[0] + (P[1] - P[0]) * np.array([[0.3], [0.6]]), P[1:]]); R = np.concatenate([R[:1], [R[0] * 0.99, R[0] * 0.97], R[1:]]); yy = P[:, 1]
        pos, n, uv, idx, t = tube(P, R, sides, bark_scale, lobes)
        w = np.stack([sway(pos), b.w0 + (b.w1 - b.w0) * t, np.full_like(t, b.phase), np.zeros_like(t)], 1)
        wood.add(pos, idx, n, uv, wind=w)
    # leaves
    keep = [1.0, s.get('keep1', 0.4), s.get('keep2', 0.13)][lod]; grow_ = [1.0, 1.4, 2.1][lod]
    rr = np.random.default_rng(pl.seed + 7)
    pick = rr.random(len(pl.leaves)); cv = rr.integers(0, len(cells), len(pl.leaves)); tint = rr.normal(size=(len(pl.leaves), 2))
    ctint = rr.normal(size=(max(1, len(pl.clumps)), 2))
    var = s.get('var', 0.1)
    for i, (p, d, face, size, b, t, cl) in enumerate(pl.leaves):
        if pick[i] > keep: continue
        L = size * grow_
        o = p - d * L * ((grow_ - 1) * 0.4 / grow_) if b is not None or s['kind'] == 'mound' else p
        geo = -1 if (lod == 0 and s.get('hero')) else (2 if s.get('simple') or (s.get('quads') and i % 3) else lod)
        pos, n, uv, idx, tt = leaf_card(o, d, face, L, cells[cv[i]], geo, s.get('bend', 0.15), s.get('fold', 0.12))
        # shading normal: crown volume + clump + a little of the card
        q = (pos - pl.C) / pl.ext
        if s.get('kind') == 'conifer': nc = nrm(np.stack([pos[:, 0], np.full(len(pos), pl.ext[0] * 0.45), pos[:, 2]], 1))
        else: nc = nrm(q)
        if cl >= 0 and s.get('kind') != 'conifer':
            c, rad = pl.clumps[cl]; nk = nrm(pos - c + 1e-6)
            if pl.sub: nk = nrm(nk + nrm(pos - pl.sub[i] + 1e-6) * 0.6)
        else: nk = nc
        nf = n if (n[0] @ nk[0]) >= 0 else -n
        kw = s.get('clumpw', 0.6)
        N = nrm(nc * (1 - kw) + nk * kw + nf * 0.2 + UP * 0.12)
        ci = max(cl, 0)
        v = 1 - var * (0.5 + 0.5 * np.tanh(tint[i, 0] * 0.6 + ctint[ci, 0] * 0.8)) * 1.6
        h = (tint[i, 1] * 0.5 + ctint[ci, 1]) * 0.06
        col = np.clip([v * (1 + h), v, v * (1 - h)], 0, 1)
        bw = b.w(t) if b is not None else 0.3
        ph = ((b.phase if b is not None else 0) + tint[i, 0] * 0.03) % 1
        w = np.stack([sway(pos), np.clip(bw + tt * 0.15, 0, 1), np.full_like(tt, ph), tt * s.get('flutter', 1.0)], 1)
        leaf.add(pos, idx, N, uv, col, w)
    return wood.arrays(), leaf.arrays()


def finish(pl, cells, cover):
    """Builds LOD meshes with shared occlusion."""
    pts = np.array([l[0] + l[1] * l[3] * 0.5 for l in pl.leaves]) if pl.leaves else np.zeros((1, 3))
    wts = np.array([l[3] ** 2 * cover for l in pl.leaves]) if pl.leaves else np.zeros(1)
    out = []
    for lod in range(pl.s.get('lods', 3)):
        wood, leaf = mesh_plant(pl, cells, lod, pl.s.get('bark_scale', 1.5))
        for part, floor in ((wood, 0.35), (leaf, pl.s.get('ao0', 0.3))):
            if part is None: continue
            # evaluate on a subset for speed
            P, N = part['pos'], part['nrm']
            if len(wts) and wts.sum() > 0:
                st = max(1, len(P) // 6000); sub = np.arange(0, len(P), st)
                v = occlusion(pts, wts, P[sub], N[sub], pl.H, pl.ext, pl.s.get('aok', 0.9))
                if st > 1: v = v[cKDTree(P[sub]).query(P)[1]]
            else: v = np.ones(len(P))
            g = 0.55 + 0.45 * smooth(-0.2, min(2.0, pl.H * 0.3), P[:, 1])
            part['ao'] = ((floor + (1 - floor) * v) * (g if part is wood or pl.H < 4 else 1))[:, None]
        out.append((wood, leaf))
    return out


# ------------------------------------------------------------------ small plants built directly from cards
def rosette(pl):
    """Ferns, tufts, flowers: cards fanning from a root."""
    s, r = pl.s, pl.r; H = s['h'] * r.uniform(0.85, 1.15); pl.H = H; pl.C = np.array([0, -H * 0.3, 0]); pl.ext = np.array([H, H, H])
    n = s.get('n', 9)
    for i in range(n):
        a = i * 2.4 + r.normal() * 0.3; hz = np.array([math.cos(a), 0, math.sin(a)])
        el = math.radians(r.uniform(*s.get('el', (35, 70))))
        d = hz * math.cos(el) + UP * math.sin(el)
        if s.get('cross'):
            face = np.array([-hz[2], 0.15, hz[0]]) if s.get('cross') == 2 else hz + UP * 0.2
            o = hz * H * s.get('spread', 0.1) * r.random()
        else: face = nrm(UP - hz * 0.3 + rand_unit(r) * 0.2); o = hz * 0.03
        pl.leaves.append((o, d, face, H * r.uniform(0.7, 1.15) / max(0.5, math.sin(el)) * s.get('lenk', 1.0), None, 0, -1))


def mound(pl):
    """Shrubs: sprays fanning up and out from the root crown, filling a dome down to the ground."""
    s, r = pl.s, pl.r; H = s['h'] * r.uniform(0.85, 1.15); W = H * s.get('w', 0.7)
    pl.H = H; pl.C = np.array([0, H * 0.3, 0]); pl.ext = np.array([W, H * 0.7, W])
    k = s.get('n', 40); size = s.get('leaf', H * 0.6)
    for j in range(5):
        a = j * 1.3 + r.uniform(0, 1); o = 0 if j == 0 else W * 0.45
        new_clump(pl, np.array([math.cos(a) * o, H * (0.6 if j == 0 else r.uniform(0.35, 0.5)), math.sin(a) * o]), W * 0.55)
    for i in range(k):
        ci = i % len(pl.clumps); c, rad = pl.clumps[ci]
        d = rand_unit(r); d[1] = d[1] * 0.8 + 0.35; d = nrm(d + (c - pl.C) / W)
        tip = c + d * [rad, H * 0.42, rad] ; tip[1] = np.clip(tip[1], H * 0.12, H)
        root = np.array([c[0] * 0.4, 0, c[2] * 0.4]) * r.uniform(0.5, 1.2)
        dd = nrm(tip - root + rand_unit(r) * 0.25 * H + UP * 0.1)
        L = min(size * r.uniform(0.8, 1.25), np.linalg.norm(tip - root) * 1.1)
        o = tip - dd * L; o[1] = max(o[1], -0.03)
        pl.leaves.append((o, dd, nrm(d * [1, 0.6, 1] + rand_unit(r) * 0.6), L, None, 0, ci))


def cactus(pl):
    s, r = pl.s, pl.r; H = s['h'] * r.uniform(0.8, 1.2); R0 = 0.22 * H / 6 + 0.08; pl.H = H; pl.C = np.array([0, H / 2, 0]); pl.ext = np.array([1.5, H / 2, 1.5])

    def column(P, rad, lvl, parent=None):
        t = np.linspace(0, 1, len(P)); L = np.linalg.norm(np.diff(P, axis=0), axis=1).sum()
        cap = np.sqrt(np.clip((1 - t) * L / (rad * 1.1), 0.02, 1))
        return pl.add(Branch(P, rad * cap * (0.9 + 0.1 * np.sin(t * 3)), lvl, parent))
    ys = np.concatenate([np.linspace(-0.3, H - R0 * 1.2, 10), H - R0 * 1.2 + R0 * 1.2 * np.array([0.4, 0.7, 0.9, 1.0])])
    tr = column(np.stack([np.zeros_like(ys), ys, np.zeros_like(ys)], 1), R0, 0)
    for i in range(r.integers(1, 5)):
        a = r.uniform(0, 6.28) if i == 0 else a + r.uniform(1.8, 3.5); hz = np.array([math.cos(a), 0, math.sin(a)])
        y0 = H * r.uniform(0.35, 0.6); out = r.uniform(0.6, 1.0) * H / 6 + 0.3; up = H * r.uniform(0.2, 0.4)
        ar = R0 * 0.75; pts = []
        for k in np.linspace(0, 1, 7): pts.append(hz * (out * math.sin(k * 1.5708)) + UP * (y0 + out * 0.8 * (1 - math.cos(k * 1.5708))))
        top = pts[-1]
        for k in np.linspace(0.15, 1, 6): pts.append(top + UP * up * k)
        for k in (0.5, 0.8, 1.0): pts.append(top + UP * (up + ar * k))
        column(np.array(pts), ar, 1, tr)


# ------------------------------------------------------------------ species
T_, D_, C_, G_ = 'foliage_temperate', 'foliage_dry', 'foliage_coast', 'canopy_temperate'
SPECIES = {
    'oak': dict(kind='broad', h=16, w=0.48, girth=0.03, bole=0.2, fork=0.18, leader=0.7, clumps=26, clump=0.26, flat=0.78, gnarl=1.6, out=1.2, lift=0.6, rise=0.7, arch=0.15, subs=5,
                leaf=1.7, dens=1.3, max_cards=2600, quads=True, atlas=T_, cell='oak', bark='bark_oak', flare=0.6, limb_r=0.5, face_rand=0.7,
                forms=[{}, dict(w=0.36, bole=0.3, fork=0.28, h=18, leader=0.85), dict(w=0.55, bole=0.14, fork=0.14, h=13, lean=0.07)]),
    'beech': dict(kind='broad', h=20, w=0.34, girth=0.022, bole=0.24, fork=0.22, leader=0.88, clumps=26, clump=0.32, flat=0.7, gnarl=0.6, out=0.8, lift=0.9, rise=1.0, subs=5,
                  leaf=1.7, dens=1.1, max_cards=2600, quads=True, atlas=T_, cell='beech', bark='bark_smooth', face_up=0.8, limb_r=0.45, face_rand=0.7,
                  forms=[{}, dict(w=0.27, bole=0.36, fork=0.34, h=22), dict(w=0.42, bole=0.12, fork=0.12, h=15)]),
    'birch': dict(kind='broad', h=15, w=0.24, girth=0.012, bole=0.3, fork=0.3, leader=0.95, clumps=20, clump=0.45, flat=1.0, shape='cone', shell=0.3, scaffold=7, gnarl=0.7, out=0.6, lift=1.2, rise=1.2,
                  leaf=1.35, dens=1.8, hang=0.7, quads=True, max_cards=1800, forms=[{}, dict(stems=2, w=0.3), dict(h=11, w=0.28)], atlas=T_, cell='birch', bark='bark_birch', face_up=0.2, limb_r=0.4, flare=0.2, subs=4),
    'spruce': dict(kind='conifer', h=18, w=0.19, bole=0.06, whorl=0.42, leaf=1.7, roll=0.6, forms=[{}, dict(w=0.16, bole=0.2, h=21, gaps=0.12), dict(w=0.24, bole=0.04, h=12)], angle0=-15, angle1=30, sag=0.16, up=0.7, atlas=T_, cell='spruce', bark='bark_pine', aok=1.2, bend=0.18, flare=0.4, gaps=0.04),
    'pine': dict(kind='broad', h=19, w=0.28, girth=0.018, bole=0.55, fork=0.5, leader=0.93, clumps=14, clump=0.36, flat=0.62, spacing=1.35, scaffold=6, gnarl=1.3, out=1.3, lift=0.3, rise=0.4, arch=0.0, sag=0.1,
                 leaf=1.5, dens=1.9, leaf_up=0.5, quads=True, max_cards=2000, trans=0.5, forms=[{}, dict(bole=0.4, fork=0.38, w=0.33, h=15), dict(bole=0.62, fork=0.6, w=0.24, h=22, clumps=12)], atlas=T_, cell='pine', bark='bark_pine', limb_r=0.4, flare=0.25, taper=0.6, twob=0.02),
    'hazel': dict(kind='broad', h=4.5, w=0.5, girth=0.014, bole=0.15, fork=0.2, leader=0.8, stems=6, clumps=10, clump=0.42, flat=0.8, subs=3,
                  leaf=0.9, dens=1.8, atlas=T_, cell='hazel', bark='bark_smooth', small=True, max_cards=360, quads=True),
    'bush': dict(kind='mound', h=1.6, w=0.8, n=130, leaf=0.8, quads=True, atlas=T_, cell='bush', small=True),
    'fern': dict(hero=True, kind='rosette', h=0.8, n=14, el=(50, 80), lenk=1.3, bend=0.4, fold=0.15, atlas='canopy_under', cell='fern', small=True, lods=2, keep1=0.6),
    'flowers_mixed': dict(kind='rosette', h=0.5, n=7, el=(78, 90), cross=1, spread=1.1, atlas='canopy_under', cell='flowers', small=True, lods=2, simple=True, keep1=0.6, aok=0.3),
    'meadow_tuft': dict(kind='rosette', h=0.65, n=5, el=(72, 88), cross=1, spread=0.4, atlas='canopy_under', cell='sward', small=True, lods=2, simple=True, keep1=0.6, aok=0.3,
                        forms=[{}, dict(cell='sward2', h=0.75), dict(cell='weeds', h=0.5)]),
    'herb': dict(kind='rosette', h=0.5, n=5, el=(60, 85), cross=1, spread=0.2, atlas='canopy_under', cell='herb', small=True, lods=2, simple=True, keep1=0.6, aok=0.4),
    'scrub': dict(kind='mound', h=1.1, w=0.9, n=70, leaf=0.7, quads=True, atlas=D_, cell='scrub', small=True, lods=2),
    'grass_tuft': dict(kind='rosette', h=0.6, n=5, el=(70, 88), cross=1, spread=0.25, atlas='canopy_dry', cell='drygrass', small=True, lods=2, simple=True, keep1=0.6, aok=0.3),
    'sage': dict(kind='mound', h=0.9, w=0.85, n=70, leaf=0.55, quads=True, atlas=D_, cell='sage', small=True, lods=2),
    'juniper': dict(kind='broad', h=4.5, w=0.55, girth=0.035, bole=0.15, fork=0.15, leader=0.75, stems=3, clumps=11, clump=0.36, flat=0.8, gnarl=2.0, subs=4, spacing=1.3,
                    leaf=0.8, dens=2.6, atlas=D_, cell='juniper', bark='bark_rough', max_cards=1100, quads=True, trans=0.4, face_rand=0.9),
    'saguaro': dict(kind='cactus', h=6.5, bark='cactus'),
    'gorse': dict(kind='mound', h=1.3, w=0.9, n=100, leaf=0.7, quads=True, atlas=C_, cell='gorse', small=True, lods=2),
    'marram': dict(kind='rosette', h=0.8, n=6, el=(68, 88), cross=1, spread=0.3, atlas='canopy_coast', cell='marram', small=True, lods=2, simple=True, keep1=0.6, aok=0.3),
}
from .arbor import SPECIES as _GROWN
SPECIES.update(_GROWN)
GEN = dict(broad=broadleaf, conifer=conifer, rosette=rosette, mound=mound, cactus=cactus)


def to_mesh(parts, mats):
    """parts: list over lods of (wood, leaf). One kitgeo mesh with explicit LODs."""
    keys = [k for k in (0, 1) if parts[0][k] is not None]
    A = {k: [] for k in ('pos', 'nrm', 'uv', 'col', 'mask', 'wind')}; off = 0; per = []
    for lod in parts:
        ent = {}
        for k in keys:
            p = lod[k]
            if p is None: ent[k] = np.zeros((0, 3), int); continue
            n = len(p['pos'])
            A['pos'].append(p['pos']); A['nrm'].append(p['nrm']); A['uv'].append(p['uv']); A['col'].append(p['col'])
            A['mask'].append(np.hstack([p['ex'], np.zeros((n, 1)), p['ao']])); A['wind'].append(np.round(np.clip(p['wind'], 0, 1) * 255).astype(np.uint8))
            ent[k] = p['idx'] + off; off += n
        per.append(ent)
    A = {k: np.concatenate(v) for k, v in A.items()}
    idx0 = np.concatenate([per[0][k] for k in keys]); mat = np.concatenate([np.full(len(per[0][k]), i) for i, k in enumerate(keys)])
    return kitgeo.Mesh(A['pos'], idx0, nrm=A['nrm'], uv=A['uv'], col=A['col'], mask=A['mask'], wind=A['wind'], mat=mat, materials=[mats[k] for k in keys],
                       lods=[np.concatenate([e[k] for k in keys]) for e in per[1:]], lod_groups=[[len(e[k]) for k in keys] for e in per[1:]])


def cactus_parts(pl):
    out = []
    for lod, (ribs, st) in enumerate(((14, 1), (8, 1), (5, 2))):
        b = Builder()
        for br in pl.branches:
            P, R = br.P[::st] if st == 1 else np.concatenate([br.P[:-1:st], br.P[-1:]]), br.R[::st] if st == 1 else np.concatenate([br.R[:-1:st], br.R[-1:]])
            sides = ribs * 2 if lod == 0 else ribs
            lob = (lambda a, t: np.tile(1 + 0.07 * np.cos(a * ribs), (len(t), 1))) if lod == 0 else None
            pos, n, uv, idx, t = tube(P, R, sides, 1.0, lob)
            uv = uv * [1, 1]; uv[:, 0] = np.tile(np.linspace(0, 2, sides + 1), len(P))
            ao = 0.6 + 0.4 * smooth(0, 1.5, pos[:, 1])
            if lod == 0: ao = ao * (0.8 + 0.2 * np.tile(np.cos(np.linspace(0, 2 * np.pi, sides + 1) * ribs) > 0, len(P)))
            b.add(pos, idx, n, uv, ao=ao)
        out.append((b.arrays(), None))
    return out


def generate(species, seed=1, season='summer', state='live', **over):
    s = {**SPECIES[species]}
    forms = s.pop('forms', None)
    if forms: s.update(forms[(seed % 100) % len(forms)])
    s.update(over)
    if s['kind'] in ('grown', 'conifer2', 'shrub'): return generate_grown(species, s, seed, season, state)
    pl = Plant(s, seed); GEN[s['kind']](pl)
    atlas = None; cells = []
    if s.get('atlas'):
        atlas = json.load(open(os.path.join(OUT, f"tex/{s['atlas']}.json"))); cells = atlas['cells'][s['cell']]
        if s.get('one_cell', s['kind'] == 'rosette' and species == 'flowers_mixed'): cells = [cells[seed % len(cells)]]
    if state in ('dead', 'burnt') or (season == 'winter' and s['kind'] == 'broad' and s.get('cell') not in ('pine', 'juniper')):
        pl.leaves = []; pl.sub = []
    # budget
    cap = s.get('max_cards', 220 if s.get('small') else 1600)
    if len(pl.leaves) > cap:
        k = cap / len(pl.leaves); keep = pl.r.random(len(pl.leaves)) < k
        g = min(1.3, (1 / k) ** 0.35)
        pl.leaves = [(p, d, f, z * g, b, t, c) for (p, d, f, z, b, t, c), kk in zip(pl.leaves, keep) if kk]
        if pl.sub: pl.sub = [q for q, kk in zip(pl.sub, keep) if kk]
    if s['kind'] == 'cactus': parts = cactus_parts(pl)
    else: parts = finish(pl, cells, np.mean([c['cover'] for c in cells]) if cells else 0.3)
    top = max(p['pos'][:, 1].max() for p in parts[0] if p is not None); k = pl.H / top
    for lod in parts:
        for p in lod:
            if p is not None: p['pos'] = p['pos'] * k
    avg = np.mean([c['avg'] for c in cells], 0).round(4).tolist() if cells else [0.1, 0.1, 0.1]
    mats = [('foliage', dict(kind='bark', tex=s.get('bark', 'bark_oak'))), ('foliage', dict(kind='leaf', tex=s.get('atlas'), avg=avg, translucency=s.get('trans', 0.5 if s['kind'] == 'conifer' else 1.0)))]
    if s['kind'] == 'cactus': mats[0] = ('foliage', dict(kind='bark', tex='cactus_skin'))
    m = to_mesh(parts, mats)
    return m, pl, parts, avg


def generate_grown(species, s, seed, season='summer', state='live'):
    from . import arbor
    atlas = json.load(open(os.path.join(OUT, f"tex/{s['atlas']}.json")))['cells']
    cells = atlas[s['cell']]; big = atlas.get(s['cell'] + '_b', cells)
    bare = state in ('dead', 'burnt') or (season == 'winter' and not s.get('evergreen'))
    parts, info = arbor.build_parts({**s, 'kind': {'conifer2': 'conifer', 'shrub': 'shrub'}.get(s['kind'], 'broad')}, seed, cells, big, bare)
    avg = np.mean([c['avg'] for c in cells], 0).round(4).tolist()
    leaf = dict(kind='leaf', tex=s['atlas'], avg=avg, translucency=s.get('trans', 1.0), v=2)
    if 'rough' in s: leaf['rough'] = s['rough']
    bark = dict(kind='bark', tex=s.get('bark', 'bark_oak'))
    if 'bark_tint' in s: bark['tint'] = list(s['bark_tint'])
    m = to_mesh(parts, [('foliage', bark), ('foliage', leaf)])
    pl = Plant(s, seed); pl.H = info['H']; pl.radius = info['radius']; pl.branches = [Branch(np.zeros((2, 3)) + [[0, 0, 0], [0, 1, 0]], [info['trunk']] * 2, 0)]
    return m, pl, parts, avg


def build(species, seed=1, variants=None, root=None, preview=None, imp=True, **kw):
    s = SPECIES[species]; small = s.get('small', False)
    variants = variants or (3 if small or s.get('forms') else 2)
    pk = kitpack.Pack(kind='nature-set', v=1, id=species); vs = []; imps = []
    for v in range(variants):
        m, pl, parts, avg = generate(species, seed * 100 + v, **kw)
        lo, hi = m.bounds
        grown = hasattr(pl, 'radius')
        info = dict(heightM=round(float(pl.H if grown else hi[1]), 2), radiusM=round(float(pl.radius if grown else max(abs(lo[0]), abs(hi[0]), abs(lo[2]), abs(hi[2]))), 2),
                    trunkM=round(float(pl.branches[0].R[0]) if pl.branches else 0, 3), tris=[len(m.idx)] + [len(l) for l in m.lods])
        m.meta['nature'] = dict(id=species, kind='plant', **info)
        info['mesh'] = kitgeo.encode(pk, m, key=f'v{v}', normal_bits=7 if grown else 8, precision=(2 ** -8 if not small else 2 ** -10) if grown else 2 ** -10 if not small else 2 ** -12, uv_step=2 ** -8 if grown else 2 ** -10)
        if imp and not small: imps.append(impostor.bake(m, res=s.get('imp_res', 128)))
        if preview and v == 0: impostor.preview(m, os.path.join(preview, f'{species}.jpg'))
        vs.append(info)
    files = [f'mesh/{species}.bin']; nb = 0
    meta = dict(id=species, kind='plant', file=files[0], cls='small' if small else 'tree', heightM=vs[0]['heightM'], radiusM=vs[0]['radiusM'], tris=vs[0]['tris'], variants=len(vs), avg=avg,
                deps=[d for d in (s.get('atlas'), 'cactus_skin' if s['kind'] == 'cactus' else s.get('bark')) if d], theme=s.get('theme') or {T_: 'temperate', G_: 'temperate', 'canopy_under': 'temperate', D_: 'desert', 'canopy_dry': 'desert', C_: 'coast', 'canopy_coast': 'coast'}.get(s.get('atlas'), 'desert'), tags=[{'grown': 'broad', 'conifer2': 'conifer', 'shrub': 'mound'}.get(s['kind'], s['kind'])])
    if imps:
        im, b = impostor.write(species, imps, root); pk.meta['impostor'] = im; meta['impostor'] = im; files += im['files']; nb += b
    pk.meta['variants'] = vs; pk.meta['nature'] = {k: meta[k] for k in ('id', 'kind', 'cls', 'avg')}
    nb += pk.save(out_path(files[0], root))
    meta.update(files=files, bytes=nb, credits=[])
    json.dump(meta, open(out_path(f'mesh/{species}.json', root), 'w'))
    return meta


if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('--species', nargs='*'); ap.add_argument('--seed', type=int, default=1); ap.add_argument('--variants', type=int)
    ap.add_argument('--season', default='summer'); ap.add_argument('--state', default='live'); ap.add_argument('--out'); ap.add_argument('--preview'); ap.add_argument('--noimp', action='store_true')
    a = ap.parse_args()
    for sp in a.species or SPECIES:
        m = build(sp, a.seed, a.variants, a.out, a.preview, not a.noimp, season=a.season, state=a.state)
        print(sp, m['tris'], f"{m['heightM']}m r{m['radiusM']}", m['bytes'] // 1024, 'KB', flush=True)
