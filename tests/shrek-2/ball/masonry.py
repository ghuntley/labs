"""Hand-laid stonework: individual hewn blocks with chipped arrises, set in courses over flat or curved walls."""
import math
import numpy as np
from mathutils import Vector, noise
import kit as K
from kit import R, rnd, PI, TAU


def hewn(tint='#6a6c6e', tag='hewn', **kw):
    kw = {'grime': 0.5, 'wear': 0.5, 'scale': 0.5, 'pom': 0.03, 'noEdges': True, **kw}
    return K.M('rock', tint, tag=tag, vc=True, **kw)


class Lay:
    """Collects blocks for one material. `map(u, v, w)` turns wall coordinates (along, up, out) into a point;
    `nrm(u, v)` gives the outward normal there."""
    def __init__(s, mat, map=None, nrm=None, flip=False):
        s.mat, s.map, s.nrm, s.flip = mat, map or (lambda u, v, w: (u, v, w)), nrm or (lambda u, v: (0, 0, 1)), flip
        s.V, s.N, s.UV, s.C, s.F = [], [], [], [], []

    def block(s, u0, v0, u1, v1, out=0.05, bev=0.05, tone=None, rough=0.01, back=-0.12, quad=None, bulge=0.006, gap=0.006, cheap=False):
        """One block filling the rectangle, or the quad [(u,v)x4] counter-clockwise."""
        q = [Vector(p) for p in (quad or [(u0, v0), (u1, v0), (u1, v1), (u0, v1)])]
        c = sum(q, Vector((0, 0))) / 4
        size = min((q[1] - q[0]).length, (q[3] - q[0]).length)
        if size < 0.03: return
        bev = min(bev, size * 0.25)
        tone = tone if tone is not None else rnd(0.8, 1.0); hue = rnd(-0.03, 0.03)
        col = np.array((tone * (1 + hue), tone, tone * (1 - hue)))
        ou, ov = rnd(0, 20), rnd(0, 20); tilt = Vector((rnd(-1, 1), rnd(-1, 1))) * rough * 1.5
        N0 = Vector(s.nrm(c.x, c.y)); P0 = Vector(s.map(c.x, c.y, 0))
        du = (Vector(s.map(c.x + 0.05, c.y, 0)) - P0).normalized(); dv = (Vector(s.map(c.x, c.y + 0.05, 0)) - P0).normalized()
        # per-corner jitter and chipping
        J = [Vector((rnd(-rough, rough), rnd(-rough, rough))) for _ in range(4)]
        chip = [bev * (rnd(1.6, 3.2) if R.random() < 0.18 else rnd(0.7, 1.3)) for _ in range(4)]

        def inset(i, k):
            a, b = (q[i - 1] - q[i]).normalized(), (q[(i + 1) % 4] - q[i]).normalized()
            return q[i] + (a + b) * k + J[i]
        b0 = len(s.V)

        def vert(p, w, n, g):
            o = p - c; w2 = w + (tilt.x * o.x + tilt.y * o.y) / max(size, 0.2) if w > back else w
            s.V.append(s.map(p.x, p.y, w2)); s.N.append(tuple(n)); s.UV.append((p.x + ou, p.y + ov)); s.C.append(tuple(col * g))
        face = (N0 + du * tilt.x * 4 + dv * tilt.y * 4).normalized()
        if cheap:
            for i in range(4):
                o = (q[i] - c).normalized(); side = du * o.x + dv * o.y
                vert(inset(i, gap), back, (side + N0 * 0.2).normalized(), 0.6)
                vert(inset(i, gap + chip[i] * 0.7), out, (face + side * 0.35).normalized(), 1.0)
            F = [(b0 + i * 2, b0 + (i * 2 + 2) % 8, b0 + (i * 2 + 3) % 8, b0 + i * 2 + 1) for i in range(4)] + [(b0 + 1, b0 + 3, b0 + 5, b0 + 7)]
            s.F += [f[::-1] for f in F] if s.flip else F
            return
        for i in range(4):
            o = (q[i] - c).normalized(); side = du * o.x + dv * o.y
            vert(inset(i, gap), back, side, 0.55)
            vert(inset(i, gap), out - bev, (side + N0 * 0.3).normalized(), 0.78)
            vert(inset(i, gap + chip[i]), out, (face + side * 0.2).normalized(), 0.97)
        vert(c, out + bulge, face, 1.0)
        F = []
        for i in range(4):
            a, b = b0 + i * 3, b0 + ((i + 1) % 4) * 3
            F += [(a, b, b + 1, a + 1), (a + 1, b + 1, b + 2, a + 2), (a + 2, b + 2, b0 + 12)]
        s.F += [f[::-1] for f in F] if s.flip else F

    def courses(s, u0, u1, v0, v1, h=(0.4, 0.7), aspect=(1.1, 2.4), out=(0.02, 0.09), skip=None, split=0.2, whole=False, **kw):
        """Fill a rectangle with irregular courses. skip(u, v) -> True leaves a hole; with `whole` only blocks entirely inside go."""
        v = v0
        while v < v1 - 0.05:
            hh = rnd(*h)
            if v1 - (v + hh) < h[0] * 0.6: hh = v1 - v
            u = u0 - rnd(0, hh * 1.5)
            while u < u1 - 0.05:
                w = hh * rnd(*aspect); a, b = max(u, u0), min(u + w, u1)
                if u1 - b < hh * 0.5: b = u1; w = b - u
                u += w
                if b - a < 0.08: continue
                if skip and (all if whole else any)(skip(x, y) for x in (a + 0.02, (a + b) / 2, b - 0.02) for y in (v + 0.02, v + hh / 2, v + hh - 0.02)): continue
                if R.random() < split and hh > h[0] * 1.1:
                    m = v + hh * rnd(0.4, 0.6); s.block(a, v, b, m, rnd(*out), **kw); s.block(a, m, b, v + hh, rnd(*out), **kw)
                else: s.block(a, v, b, v + hh, rnd(*out), **kw)
            v += hh

    def arch(s, cx, spring, r, t, rise=None, n=13, out=(0.05, 0.12), a0=0.0, a1=PI, **kw):
        """Voussoirs around an arch."""
        rise = rise or r
        pt = lambda a, k: (cx + math.cos(a) * (r + k), spring + math.sin(a) * (rise + k))
        for i in range(n):
            p, q = a0 + (a1 - a0) * i / n, a0 + (a1 - a0) * (i + 1) / n; tt = t * (1.25 if i == n // 2 else rnd(0.9, 1.1))
            s.block(0, 0, 0, 0, rnd(*out) + (0.04 if i == n // 2 else 0), quad=[pt(p, 0), pt(p, tt), pt(q, tt), pt(q, 0)], **kw)

    def done(s):
        if s.F: K.emit(s.mat, s.V, s.F, s.N, s.UV, None, s.C)
        s.V, s.N, s.UV, s.C, s.F = [], [], [], [], []


def drum(mat, r, inside=True, cx=0, cz=0):
    """A Lay wrapped on a cylinder; u is arc length, with u=0 at +Z."""
    sg = -1 if inside else 1
    return Lay(mat, lambda u, v, w: (cx + math.sin(u / r) * (r + sg * w), v, cz + math.cos(u / r) * (r + sg * w)),
               lambda u, v: (sg * math.sin(u / r), 0, sg * math.cos(u / r)), flip=inside)


def floor(mat, y=0.0):
    """A Lay for paving; u is x and v is -z."""
    return Lay(mat, lambda u, v, w: (u, y + w, -v), lambda u, v: (0, 1, 0))


def in_arch(cx, y0, w, h, rise=None, pad=0.0):
    r = w / 2; rise = rise or r; sp = y0 + h - rise
    def f(u, v):
        if v < y0 - pad: return False
        if v < sp: return abs(u - cx) < r + pad
        return ((u - cx) / (r + pad)) ** 2 + ((v - sp) / (rise + pad)) ** 2 < 1
    return f
