# Shipyard: hulls, drives, radiators, trusses and machinery for the fleet and its craft.
import math, contextlib
import numpy as np
from kit import *

REG = {}


def ship(name, **cfg):
    def deco(f): REG[name] = (f, cfg); return f
    return deco


def R3(P, z): P = np.asarray(P, float); return np.column_stack([P, np.full(len(P), z)])


def sym(P):
    """Right half (x >= 0) from top centre to bottom centre -> closed ring."""
    P = [tuple(p) for p in P]; return P + [(-x, y) for x, y in P[::-1] if x > 1e-6]


def octo(w, h, c=0.3, y=0, x=0):
    """Chamfered rectangle section."""
    a, b = w * c, h * c
    return np.array([(x + w - a, y + h), (x - w + a, y + h), (x - w, y + h - b), (x - w, y - h + b), (x - w + a, y - h), (x + w - a, y - h), (x + w, y - h + b), (x + w, y + h - b)])


def sup(w, h, n=16, e=2.5, y=0, x=0, low=1.0):
    a = np.linspace(0, 2 * math.pi, n, endpoint=False); c, s = np.cos(a), np.sin(a)
    X = np.sign(c) * np.abs(c) ** (2 / e); Y = np.sign(s) * np.abs(s) ** (2 / e)
    return np.column_stack([x + X * w, y + Y * h * np.where(Y < 0, low, 1)])


def interp(keys, z):
    K = np.asarray(keys, float); return [np.interp(z, K[:, 0], K[:, i]) for i in range(1, K.shape[1])]


class Yard(Model):
    def __init__(s, seed=1):
        super().__init__(); s.rng = np.random.default_rng(seed); s.meta = {'eng': []}

    @contextlib.contextmanager
    def at(s, c=(0, 0, 0), R=None, M=None):
        M0 = s.M; s.M = mul(M0, M if M is not None else RT(np.eye(3) if R is None else R, c))
        try: yield s
        finally: s.M = M0

    @contextlib.contextmanager
    def fine(s, uvs=0.5, lod=1):
        l0, u0 = s.lod, s.uvs; s.lod, s.uvs = lod, uvs
        try: yield s
        finally: s.lod, s.uvs = l0, u0

    @contextlib.contextmanager
    def grp(s, g):
        g0 = s.group; s.group = g
        try: yield s
        finally: s.group = g0

    def copy(s, start, end, M):
        for p in s.parts[start:end]:
            if getattr(p, 'src', None) is not None: src, X = p.src, mul(M, p.xf)
            else: src, X = p, M
            q = Part(apply(X, src.v), src.f, src.mat, src.smooth); q.src, q.xf = src, X; q.lod, q.uvs, q.group = src.lod, src.uvs, src.group
            s.parts.append(q)

    @contextlib.contextmanager
    def both(s):
        """Everything built inside is mirrored across x = 0."""
        a = len(s.parts); yield s
        s.copy(a, len(s.parts), RT(np.diag([-1., 1, 1])))

    @contextlib.contextmanager
    def around(s, n, axis='z', c=(0, 0, 0), a0=0):
        """Everything built inside is repeated n times about an axis."""
        a = len(s.parts)
        C = V(c); base = mul(T(*C), mul(RT(rot(axis, a0)), T(*(-C))))
        with s.at(M=base): yield s
        b = len(s.parts)
        for i in range(1, n): s.copy(a, b, mul(T(*C), mul(RT(rot(axis, 360 * i / n)), T(*(-C)))))

    # ------------------------------------------------------------ bodies
    def hull(s, secs, mat='hull', sec=octo, mats=None, smooth=30, cap='dark', **k):
        """secs: [(z, half width, half height, y[, x])]"""
        rings = [R3(sec(q[1], q[2], y=q[3] if len(q) > 3 else 0, x=q[4] if len(q) > 4 else 0, **k), q[0]) for q in secs]
        return s.loft(rings, mat, mats=mats, smooth=smooth, capmat=cap)

    def body(s, keys, mat='hull', n=16, e=2.5, steps=16, low=1.0, mats=None, smooth=60):
        """A smooth hull through keys (z, w, h, y[, x])."""
        K = bez(keys, max(1, steps // (len(keys) - 1)))
        return s.loft([R3(sup(max(q[1], 1e-3), max(q[2], 1e-3), n, e, q[3], q[4] if len(q) > 4 else 0, low), q[0]) for q in K], mat, mats=mats, smooth=smooth)

    def turn(s, prof, mat='hull', c=(0, 0, 0), seg=32, mats=None, axis='z', **k):
        """Lathe from [(t, r)] or [(t, r, mat)] where mat applies to the span that follows."""
        P = [(q[0], q[1]) for q in prof]
        if mats is None and any(len(q) > 2 for q in prof):
            cur, mats = mat, []
            for q in prof[:-1]:
                if len(q) > 2: cur = q[2]
                mats.append(cur)
        # face outward whichever way the profile was written
        A = np.array(P); vol = np.sum((A[1:, 0] - A[:-1, 0]) * (A[1:, 1] ** 2 + A[1:, 1] * A[:-1, 1] + A[:-1, 1] ** 2))
        if vol < 0:
            P = P[::-1]; mats = mats[::-1] if mats else None
        return s.lathe(P, mat, c, axis, seg, mats=mats, **k)

    def band(s, z, r, w, h, mat='grey', c=(0, 0, 0), seg=32, axis='z'):
        b = min(w, h) * 0.3
        return s.turn([(z - w / 2, r - 0.01), (z - w / 2, r + h - b), (z - w / 2 + b, r + h), (z + w / 2 - b, r + h), (z + w / 2, r + h - b), (z + w / 2, r - 0.01)], mat, c, seg, axis=axis)

    def blk(s, c, size, mat='hull', taper=1.0, R=None, bottom=False, shift=(0, 0)):
        sx, sy, sz = size[0] / 2, size[1] / 2, size[2] / 2
        tx, tz = (taper, taper) if np.isscalar(taper) else taper; ox, oz = shift
        v = np.array([(-sx, -sy, -sz), (sx, -sy, -sz), (sx, -sy, sz), (-sx, -sy, sz), (-sx * tx + ox, sy, -sz * tz + oz), (sx * tx + ox, sy, -sz * tz + oz), (sx * tx + ox, sy, sz * tz + oz), (-sx * tx + ox, sy, sz * tz + oz)])
        if R is not None: v = v @ np.asarray(R).T
        f = [(4, 7, 6, 5), (3, 2, 6, 7), (1, 0, 4, 5), (2, 1, 5, 6), (0, 3, 7, 4)]
        if bottom: f.append((0, 1, 2, 3))
        return s.add(Part(v + V(c), f, mat, 1))

    def beam(s, a, b, w, h, mat='steel', bev=0.0, up=(0, 1, 0), taper=1.0):
        a, b = V(a), V(b); d = b - a; L = np.linalg.norm(d); ez = d / L
        up = V(up) if abs(ez @ V(up)) < 0.95 else V(1, 0, 0)
        ex = norm(np.cross(up, ez)); ey = np.cross(ez, ex)
        P = octo(w / 2, h / 2, 0.35) if bev else np.array([(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)])
        return s.prism(P, L, mat, M=frame(a, ex, ey, ez), bev=0, top=taper)

    def plate(s, poly, t, mat='hull', y=0, bev=0.05, **k):
        return s.slab(poly, y - t / 2, y + t / 2, mat, bev=bev, **k)

    def wingp(s, root, tip, mat='hull', n=1, side=None, smooth=25):
        """A lifting surface from root to tip, each (x, y, z leading, chord, thickness)."""
        prof = [(0, 0), (0.08, 0.7), (0.3, 1), (0.7, 0.6), (1, 0.12), (1, -0.12), (0.7, -0.5), (0.3, -0.8), (0.08, -0.6)]
        rings = []
        for i in range(n + 1):
            x, y, z, ch, th = np.array(root) + (np.array(tip) - np.array(root)) * i / n
            rings.append(np.array([(x, y + h * th / 2, z - u * ch) for u, h in prof]))
        return s.loft(rings, mat, smooth=smooth, capmat=side or mat)

    # ------------------------------------------------------------ machinery
    def drive(s, c, r, L, seg=28, name=None, rings=3, glow='glow', ribs=0, k=1.0, mark=True):
        """A fusion bell whose mouth is at c, opening toward -z."""
        x, y, z = c; o = (x, y, 0)
        prof = [(z + L, r * 0.62, 'grey'), (z + L * 0.82, r * 0.6, 'burnt')]
        for i in range(7):
            u = i / 6; prof.append((z + L * (0.78 - 0.78 * u), r * (0.55 + 0.45 * u ** 0.7), 'burnt'))
        prof[-1] = (z, r, 'steel')
        prof += [(z - r * 0.02, r * 0.95, 'inner')]
        for i in range(1, 6):
            u = 1 - i / 6; prof.append((z + L * (0.72 - 0.72 * u), r * (0.48 + 0.47 * u ** 0.7), 'inner'))
        prof += [(z + L * 0.7, r * 0.4, glow), (z + L * 0.74, 0)]
        s.turn(prof, 'burnt', o, seg, smooth=40)
        with s.fine(0.5):
            for i in range(rings):
                u = 0.15 + 0.6 * i / max(1, rings - 1); rr = r * (0.55 + 0.45 * u ** 0.7)
                s.band(z + L * (0.78 - 0.78 * u), rr * 0.98, L * 0.05, r * 0.06, 'steel', o, seg)
            if ribs:
                with s.around(ribs, 'z', (x, y, 0)):
                    s.beam((x + r * 0.6, y, z + L * 0.95), (x + r * 0.86, y, z + L * 0.3), r * 0.07, r * 0.1, 'steel')
        s.turn([(z + L * 0.74, r * 0.2), (z + L * 0.55, r * 0.12), (z + L * 0.45, 0)], 'burnt', o, 12)
        if mark:
            nm = name or ('eng' if 'eng' not in s.marks else f'eng{len(s.meta["eng"])}')
            s.marks[nm] = [x, y, z]; s.meta['eng'].append([x, y, z, r * k])
            s.meta.setdefault('engn', {})[nm] = r * k

    def coil(s, c, r, L, n=4, seg=28, name=None, k=1.0):
        """An open magnetic nozzle: stacked field coils around a glowing throat."""
        x, y, z = c; o = (x, y, 0)
        s.turn([(z + L, r * 0.75, 'grey'), (z + L * 0.9, r * 0.8), (z + L * 0.86, r * 0.7, 'dark'), (z + L * 0.86, r * 0.55, 'inner'), (z + L * 0.95, r * 0.4, 'glow'), (z + L * 0.97, 0)], 'grey', o, seg)
        for i in range(n):
            u = i / (n - 1); zz = z + L * (0.72 - 0.68 * u); rr = r * (0.72 + 0.3 * u); t = L * 0.035
            s.turn([(zz + t, rr * 0.9, 'copper'), (zz + t, rr * 1.04, 'steel'), (zz, rr * 1.08), (zz - t, rr * 1.04), (zz - t, rr * 0.9, 'copper'), (zz + t, rr * 0.9)], 'steel', o, seg)
        with s.fine(0.5):
            with s.around(6, 'z', (x, y, 0)):
                s.beam((x + r * 0.78, y, z + L * 0.95), (x + r * 1.1, y, z), r * 0.08, r * 0.1, 'dark', 1)
        nm = name or ('eng' if 'eng' not in s.marks else f'eng{len(s.meta["eng"])}')
        s.marks[nm] = [x, y, z + L * 0.4]; s.meta['eng'].append([x, y, z + L * 0.4, r * k]); s.meta.setdefault('engn', {})[nm] = r * k

    def radiator(s, r0, r1, z0, z1, sweep=0.0, taper=0.7, t=0.08, n=4, mat='rad'):
        """A radiator wing in the local xz plane, reaching out along +x."""
        ch = z1 - z0; ct = ch * taper; zt = z0 + sweep
        poly = [(r0, z0), (r1, zt), (r1, zt + ct), (r0, z1)]
        s.plate(poly, t, mat, bev=0)
        s.cyl((r0, 0, z0 - 0.2), (r0, 0, z1 + 0.2), t * 2.2, 'steel', 8)
        with s.fine(0.4):
            for i in range(n + 1):
                u = i / n; s.beam((r0, 0, z0 + ch * u), (r1, 0, zt + ct * u), t * 1.2, t * 2.0, 'steel')
            s.beam((r1, 0, zt), (r1, 0, zt + ct), t * 1.6, t * 2.2, 'dark')

    def truss(s, a, b, w, n=6, r=0.06, mat='steel', sides=4):
        a, b = V(a), V(b); d = norm(b - a)
        u = norm(np.cross(d, V(0, 1, 0) if abs(d[1]) < 0.9 else V(1, 0, 0))); v = np.cross(d, u)
        C = [(u * math.cos(t) + v * math.sin(t)) * w * 0.7 for t in np.linspace(0, 2 * math.pi, sides, endpoint=False) + math.pi / sides]
        with s.fine(0.35):
            for c in C: s.cyl(a + c, b + c, r, mat, 5, caps=False)
            for i in range(n):
                p, q = a + (b - a) * i / n, a + (b - a) * (i + 1) / n
                for k in range(sides):
                    c0, c1 = C[k], C[(k + 1) % sides]
                    s.cyl(p + (c0 if i % 2 else c1), q + (c1 if i % 2 else c0), r * 0.6, mat, 4, caps=False)

    def city(s, M, w, l, hmax, n, seed, mats=('grey', 'grey', 'dark', 'hull', 'steel'), fill=0.8, big=0.1, lamps=0.03, uvs=0.4):
        """Dense machinery over a w x l patch in local xz, growing +y."""
        rng = np.random.default_rng(seed)
        cols = max(1, int(round(math.sqrt(n * w / l)))); rows = max(1, int(round(n / cols))); cw, cl = w / cols, l / rows
        with s.at(M=M), s.fine(uvs):
            for i in range(cols):
                for j in range(rows):
                    if rng.random() > fill: continue
                    cx = -w / 2 + (i + 0.5) * cw; cz = -l / 2 + (j + 0.5) * cl
                    mat = mats[rng.integers(len(mats))]; k = rng.random(); isbig = rng.random() < big
                    bw, bl = cw * rng.uniform(0.5, 0.95), cl * rng.uniform(0.5, 1.2)
                    h = hmax * (rng.uniform(0.8, 1.5) if isbig else rng.uniform(0.2, 0.8))
                    if k < 0.14:
                        r = min(cw, cl) * 0.2; s.cyl((cx, r * 0.8, cz - cl), (cx, r * 0.8, cz + cl), r, 'steel', 6, caps=False)
                    elif k < 0.24:
                        r = min(cw, cl) * rng.uniform(0.25, 0.42); s.cyl((cx, -h * 0.3, cz), (cx, h, cz), r, mat, 8)
                    elif k < 0.24 + lamps: s.blk((cx, h * 0.2, cz), (bw * 0.4, h * 0.5, bl * 0.2), 'lamp')
                    else:
                        tp = (rng.uniform(0.6, 1), rng.uniform(0.7, 1)) if rng.random() < 0.4 else 1.0
                        s.blk((cx, h * 0.35, cz), (bw, h * 1.3, bl), mat, tp)
                        if rng.random() < 0.3: s.blk((cx + bw * 0.1, h * 1.15, cz), (bw * 0.5, h * 0.4, bl * 0.5), mats[rng.integers(len(mats))])

    def mast(s, a, d, L, r=0.06, lamp='red'):
        a, d = V(a), norm(d)
        with s.fine(0.3):
            s.cyl(a, a + d * L, r, 'steel', 5, r1=r * 0.3, caps=False)
            s.cyl(a, a + d * L * 0.25, r * 2.2, 'grey', 6, r1=r * 1.4)
            u = norm(np.cross(d, V(0, 0, 1) if abs(d[2]) < 0.9 else V(1, 0, 0)))
            for f in (0.5, 0.72): s.cyl(a + d * L * f - u * L * 0.12, a + d * L * f + u * L * 0.12, r * 0.5, 'steel', 4, caps=False)
            if lamp: s.sphere(a + d * L, r * 1.6, lamp, 6, 4)

    def turret(s, c, r, up=(0, 1, 0), L=3.0, mat='grey'):
        up = norm(up); f = V(0, 0, 1); ex = norm(np.cross(up, f)); ez = np.cross(ex, up)
        with s.at(M=frame(c, ex, up, ez)), s.fine(0.6, 1):
            s.turn([(-r * 0.3, r), (r * 0.3, r), (r * 0.45, r * 0.85), (r * 0.45, 0)], 'dark', seg=12, axis='y')
            s.hull([(-r * 0.8, r * 0.6, r * 0.3, r * 0.7), (r * 0.3, r * 0.7, r * 0.35, r * 0.72), (r * 0.9, r * 0.4, r * 0.2, r * 0.65)], mat, cap=mat)
            for sx in (-1, 1): s.beam((sx * r * 0.22, r * 0.72, r * 0.5), (sx * r * 0.22, r * 0.72, r * L), r * 0.14, r * 0.18, 'steel')

    def dome(s, c, r, up=(0, 1, 0), mat='mirror', h=0.6, seg=14):
        up = norm(up); f = V(0, 0, 1) if abs(up[2]) < 0.9 else V(0, 1, 0); ex = norm(np.cross(up, f)); ez = np.cross(ex, up)
        with s.at(M=frame(c, ex, up, ez)):
            prof = [(-r * 0.2, r * 1.1, 'dark'), (r * 0.12, r * 1.1), (r * 0.12, r, mat)] + [(r * 0.12 + r * h * math.sin(a), r * math.cos(a)) for a in np.linspace(0.3, math.pi / 2, 5)]
            prof[-1] = (prof[-1][0], 0)
            s.turn(prof, mat, seg=seg, axis='y')

    def tank(s, c, r, L, mat='hull', seg=16, hoops=2):
        x, y, z = c; e = r * 0.7
        prof = [(z - L / 2, 0)] + [(z - L / 2 + e * (1 - math.cos(a)), r * math.sin(a)) for a in np.linspace(0.4, math.pi / 2, 4)] + [(z + L / 2 - e * (1 - math.cos(a)), r * math.sin(a)) for a in np.linspace(math.pi / 2, 0.4, 4)] + [(z + L / 2, 0)]
        s.turn(prof, mat, (x, y, 0), seg)
        with s.fine(0.4):
            for i in range(hoops): s.band(z - L / 2 + e + (L - 2 * e) * (i + 0.5) / hoops, r * 0.99, r * 0.15, r * 0.06, 'dark', (x, y, 0), seg)

    def mark(s, k, p): s.marks[k] = [float(v) for v in p]
