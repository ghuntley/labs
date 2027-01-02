"""Anatomical parts shared between creatures. All are built on the +x side and mirrored."""
from sculpt import *


def limb(B, a, b, ra, rb, bone, seed=0, spurs=1, mat='shell', spur='dark', n=14, seg=12, cuffs=3, up=None, flat=0.82):
    """An armoured limb segment: a keeled shell swelling from the joint into overlapping cuffs."""
    a, b = A(a), A(b); d = b - a; dn = norm(d)
    up = A(up) if up is not None else A((0, 1, 0)) if abs(dn[1]) < 0.75 else A((1, 0, 0.3))
    o = norm(up - dn * (up @ dn)); mid = a + d * 0.5 + o * ra * 0.3
    r = [ra * 0.72, ra * 1.08, (ra + rb) * 0.56, rb * 1.0, rb * 1.15, rb * 0.85]
    cuff = (lambda s: 1 + 0.13 * ((s * cuffs + 0.2) % 1) * (s > 0.25)) if cuffs else (lambda s: 1.0)
    mod = lambda s, t: cuff(s) * (1 + 0.07 * np.cos(t * 4 + seed))
    B.both(blade([a - dn * ra * 0.3, mid, b], [x * flat for x in r], r, n, seg, up=up, sect=keel(1.3, 0.85, 1.35), mod=mod, mat=mat, bone=bone))
    for i in range(spurs):
        t = 0.35 + 0.4 * i / max(spurs, 1); rr = ra + (rb - ra) * t; p = a + d * t + o * rr * 1.1
        B.both(horn(p, p + o * rr * 1.1 - dn * rr * 1.1, rr * 0.36, n=5, seg=6, mat=spur, bone=bone, tex=0.7))


def pincer(B, wr, R, sc, hand, finger, mat='shell', dark='dark', tooth='tooth', res=0.045, tris=2400, teeth=4, blunt=1.0):
    """A crushing claw: palm and fixed finger on `hand`, the moving finger on `finger`. Returns the hinge."""
    L = lambda x, y, z: A(wr) + R @ (A((x, y, z)) * sc); k = sc * blunt
    c = Sculpt(res, mat, hand, tris, tex=1.2)
    c.add(hull([L(*q) for q in [(0.4, 0.5, 0), (-0.4, 0.5, 0), (0.4, -0.5, 0), (-0.4, -0.5, 0), (0.6, 0.3, 1.0), (-0.55, 0.3, 1.0), (0.5, -0.6, 1.2), (-0.5, -0.6, 1.2), (0, 1.05, 1.1), (0.3, 0.8, 2.0), (-0.3, 0.8, 2.0), (0, -0.3, 2.0), (0, 0, -0.3)]], 0.22 * sc))
    c.add(chain([L(0, 0.5, 1.6), L(0, 0.62, 2.5), L(-0.05, 0.35, 3.3), L(-0.1, -0.3, 3.85)], A([0.55, 0.42, 0.25, 0.03 * blunt]) * k, 10, (0.62, 1.0)), 0.2 * sc, dark)
    for sx in (-1, 1):
        for yy in (0.45, -0.15): c.add(chain([L(sx * 0.5, yy * 0.8, 0.2), L(sx * 0.66, yy, 1.1), L(sx * 0.42, yy + 0.25, 2.1)], A([0.06, 0.13, 0.04]) * sc, 7), 0.08 * sc, dark)
    c.add(chain([L(0, 0.8, 0.1), L(0, 1.12, 1.2), L(0, 0.98, 2.5)], A([0.1, 0.16, 0.06]) * sc, 8), 0.1 * sc, dark)
    for q in range(teeth): c.add(cone(L(0, 0.25 - 0.03 * q, 2.05 + q * 0.38), L(0, -0.22 - 0.03 * q, 2.15 + q * 0.38), (0.16 - 0.02 * q) * sc, 0.03 * sc), 0.04 * sc, tooth)
    c.rough(lambda p: 0.025 * sc * fbm(p, 3 / sc, 2, 5), 0.06 * sc); B.both(c)
    g = Sculpt(res, dark, finger, tris // 3)
    g.add(chain([L(0, -0.4, 1.3), L(0, -0.78, 2.2), L(-0.05, -0.72, 3.0), L(-0.1, -0.42, 3.5)], A([0.42, 0.32, 0.18, 0.03 * blunt]) * k, 10, (0.62, 1.0)))
    for q in range(max(teeth - 1, 0)): g.add(cone(L(0, -0.55, 2.2 + q * 0.38), L(0, -0.18, 2.3 + q * 0.38), 0.13 * sc, 0.03 * sc), 0.04 * sc, tooth)
    B.both(g)
    return L


def hinge(wr, R, sc): return A(wr) + R @ (A((0, -0.35, 1.5)) * sc)


def scale_plate(c, ax, up, r, length, arc=1.9, **kw):
    """A cupped scale, like one lame of a pauldron, opening along `ax`."""
    c = A(c); Rm = basis(ax, up)
    def F(u, v):
        a = v * arc; rr = r * (0.55 + 0.6 * u) * (1 + 0.1 * np.exp(-(v * 4) ** 2)); zz = length * (-0.4 + u * (1 - 0.4 * np.abs(v)))
        return c + (np.stack([np.sin(a) * rr, np.cos(a) * rr * 0.9 - r * 0.3, zz], -1) @ Rm.T)
    return plate(F, inside=c - Rm[:, 1] * r * 0.3, **kw)


def feeler(B, name, parent, pts, r0, r1=0.004, n=4, mat='dark', seg=6, rings=16, kind='feeler'):
    """A whip antenna on a chain of bones, mirrored."""
    from build import along
    P = path(pts, n * 4 + 1); J = P[::4]; names = [f'{name}{i}.L' for i in range(n)]
    for i, b in enumerate(names): B.bone(b, names[i - 1] if i else parent, J[i])
    rr = np.linspace(r0, r1, rings)
    B.both(Shell(sweep(pts, rr, rr, rings, seg), mat, close=True, weights=along(B, names, J), tag=1, tex=0.6))
    ch = B.meta.setdefault('chains', [])
    ch.append(dict(kind=kind, b=names, side=1, seed=len(ch))); ch.append(dict(kind=kind, b=[b[:-2] + '.R' for b in names], side=-1, seed=len(ch) + 3))
    return names


def tendril(B, name, parent, pts, radii, n=5, mat='skin', seg=8, rings=20, kind='tendril', flat=1.0, **kw):
    from build import along
    P = path(pts, n * 4 + 1); J = P[::4]; names = [f'{name}{i}' for i in range(n)]
    for i, b in enumerate(names): B.bone(b, names[i - 1] if i else parent, J[i])
    rr = prof(radii, rings); mod = kw.pop('mod', None)
    B.add(Shell(sweep(pts, rr, rr * flat, rings, seg, mod=mod), mat, close=True, caps=(True, False), weights=along(B, names, J), **kw))
    ch = B.meta.setdefault('chains', []); ch.append(dict(kind=kind, b=names, seed=len(ch) * 1.37, dir=norm(J[-1] - J[0]).round(3).tolist()))
    return names
