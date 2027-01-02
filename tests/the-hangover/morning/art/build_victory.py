"""Builds assets/morning/victory.glb: a winged Victory driving a four-horse chariot, for the forecourt.
blender -b --python tests/the-hangover/morning/art/build_victory.py [-- preview.png]

Modelled at life size, facing +z, standing on y = 0. The raised hand is at HAND (see `monument` in js/story/morning/places.js).
"""
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mk import *
from mathutils import Vector, Matrix, Euler, noise
from mathutils.bvhtree import BVHTree

hgb.clear(); random.seed(5)
R = random.uniform
PI = math.pi
V = Vector


# ------------------------------------------------------------------ sculpting
class Clay:
    """Overlapping blobs and limbs that are fused into one smooth skin."""
    def __init__(self): self.m = Model('clay')

    def blob(self, c, r, rx=0, ry=0, rz=0, seg=14):
        self.m.ball('s', 1, *c, s=r, seg=seg, rx=rx, ry=ry, rz=rz); return self

    def limb(self, pts, radii, flat=1.0, seg=12, n=None):
        n = n or max(6, len(pts) * 4)
        P = spline(pts, n) if len(pts) > 2 else [V(pts[0]).lerp(V(pts[1]), i / n) for i in range(n + 1)]
        rr = []
        for i in range(n + 1):
            t = i / n * (len(radii) - 1); k = min(int(t), len(radii) - 2); u = t - k; u = u * u * (3 - 2 * u)
            rr.append(radii[k] + (radii[k + 1] - radii[k]) * u)
        self.m.tube('s', P, 0.1, radii=rr, seg=seg, flat=flat)
        for p, r in ((P[0], rr[0]), (P[-1], rr[-1])): self.m.ball('s', r, *p, seg=10)
        return self

    def skin(self, voxel, faces, smooth=6):
        me = bpy.data.meshes.new('clay'); self.m.bm.to_mesh(me); self.m.bm.free()
        o = bpy.data.objects.new('clay', me); bpy.context.scene.collection.objects.link(o)
        a = o.modifiers.new('r', 'REMESH'); a.mode = 'VOXEL'; a.voxel_size = voxel
        b = o.modifiers.new('s', 'SMOOTH'); b.factor = 0.8; b.iterations = smooth
        dg = bpy.context.evaluated_depsgraph_get(); n = len(o.evaluated_get(dg).data.polygons)
        d = o.modifiers.new('d', 'DECIMATE'); d.ratio = min(1, faces / max(1, n * 2))
        dg = bpy.context.evaluated_depsgraph_get()
        bm = bmesh.new(); bm.from_mesh(o.evaluated_get(dg).to_mesh())
        bpy.data.objects.remove(o); bpy.data.meshes.remove(me)
        return bm


def tube(m, slot, pts, radii, seg=8, n=None, flat=1.0):
    n = n or max(4, len(pts) * 3)
    P = spline(pts, n) if len(pts) > 2 else [V(pts[0]).lerp(V(pts[1]), i / n) for i in range(n + 1)]
    rr = []
    for i in range(n + 1):
        t = i / n * (len(radii) - 1); k = min(int(t), len(radii) - 2); rr.append(radii[k] + (radii[k + 1] - radii[k]) * (t - k))
    m.tube(slot, P, 0.1, radii=rr, seg=seg, flat=flat)


def ring(c, r, axis='x', n=24, a0=0, a1=TAU, r2=None):
    out = []
    for i in range(n + 1):
        a = a0 + (a1 - a0) * i / n; u, v = math.cos(a) * r, math.sin(a) * (r2 or r)
        out.append((c[0], c[1] + v, c[2] + u) if axis == 'x' else (c[0] + u, c[1] + v, c[2]) if axis == 'z' else (c[0] + u, c[1], c[2] + v))
    return out


def feather(m, slot, o, d, side, L, W, bend=0.1, th=0.02, n=5):
    """A tapered blade from o along d, spread across `side`."""
    o, d, side = V(o), V(d).normalized(), V(side).normalized(); nrm = d.cross(side).normalized()
    rings = []
    for i in range(n + 1):
        t = i / n; w = W * (0.5 + 0.5 * min(1, t * 3)) * (1 if t < 0.7 else max(0.25, math.sqrt(max(0, 1 - ((t - 0.7) / 0.31) ** 2))))
        c = o + d * L * t + nrm * bend * L * t * t; k = th * (1 - t * 0.7)
        rings.append([c + side * w, c + nrm * k, c - side * w, c - nrm * k])
    m.loft(slot, rings)


# ------------------------------------------------------------------ horse
def horse(pose):
    """A prancing horse, about 1.6 m at the withers. Returns a Model."""
    c = Clay(); m = Model('h'); S = 'stone'
    lift = 1 if pose == 0 else -1; turn = 0.10 if pose == 0 else -0.12; pitch = 0.10 if pose == 0 else 0.04
    up = lambda z: z * pitch
    # barrel
    c.blob((0, 1.22 + up(0), 0.0), (0.29, 0.34, 0.62), rx=-pitch)
    c.blob((0, 1.24 + up(0.42), 0.45), (0.28, 0.36, 0.36), rx=-pitch)       # chest
    c.blob((0, 1.30 + up(-0.5), -0.52), (0.31, 0.34, 0.40), rx=-pitch)      # croup
    c.blob((0, 1.50 + up(0.3), 0.32), (0.13, 0.14, 0.3), rx=-pitch)         # withers
    for s in (-1, 1):
        c.blob((s * 0.17, 1.25 + up(0.45), 0.48), (0.12, 0.30, 0.17), rx=-0.5)   # shoulder
        c.blob((s * 0.12, 1.12 + up(0.65), 0.68), (0.12, 0.16, 0.12))            # pectoral
        c.blob((s * 0.18, 1.12 + up(-0.55), -0.56), (0.15, 0.36, 0.26), rx=0.25) # haunch
    # neck and head
    hx = turn; hy = 0.06 if pose == 0 else -0.02
    poll = V((hx, 2.12 + hy, 1.02)); nose = V((hx * 1.5, 1.66 + hy, 1.36))
    c.limb([(0, 1.30 + up(0.5), 0.52), (hx * 0.4, 1.72 + hy * 0.5, 0.80), (hx * 0.9, 2.02 + hy, 0.98)], [0.27, 0.21, 0.12], flat=1.25)
    c.limb([(0, 1.52 + up(0.4), 0.40), (hx * 0.4, 1.95 + hy * 0.5, 0.66), (hx * 0.9, 2.16 + hy, 0.96)], [0.13, 0.12, 0.08])
    c.blob((hx * 1.05, 1.98 + hy, 1.08), (0.12, 0.15, 0.16), rx=0.8)        # jowl
    c.limb([poll, poll.lerp(nose, 0.5), nose], [0.115, 0.095, 0.085], flat=1.15)
    c.blob(nose + V((0, -0.01, 0.02)), (0.09, 0.09, 0.10))
    c.blob(nose + V((0, -0.08, -0.05)), (0.06, 0.05, 0.08))
    # forelegs
    for s in (-1, 1):
        x = s * 0.16; sh = (x, 1.05 + up(0.5), 0.52)
        if s == lift:
            pts = [sh, (x, 0.93 + up(0.5), 0.60), (x, 0.86, 0.98), (x, 0.56, 0.96), (x, 0.47, 0.88)]
        else:
            pts = [sh, (x, 0.95 + up(0.5), 0.55), (x, 0.55, 0.62), (x, 0.20, 0.62), (x, 0.08, 0.68)]
        c.limb(pts[:3], [0.14, 0.125, 0.07]); c.blob(pts[2], (0.07, 0.075, 0.075))
        c.limb(pts[2:], [0.058, 0.052, 0.055]); c.blob(pts[3], (0.062, 0.065, 0.065))
        d = (V(pts[4]) - V(pts[3])).normalized(); hoof(m, V(pts[4]), d)
    # hind legs
    for s in (-1, 1):
        x = s * 0.18; fwd = 0.22 if s != lift else -0.12
        pts = [(x, 1.15 + up(-0.55), -0.58), (x, 0.88, -0.50 + fwd * 0.5), (x, 0.56, -0.74 + fwd), (x, 0.20, -0.70 + fwd * 1.3), (x, 0.08, -0.62 + fwd * 1.3)]
        c.limb(pts[:3], [0.18, 0.15, 0.075]); c.blob(pts[2], (0.065, 0.085, 0.095))
        c.limb(pts[2:], [0.062, 0.052, 0.055]); c.blob(pts[3], (0.062, 0.065, 0.065))
        hoof(m, V(pts[4]), (V(pts[4]) - V(pts[3])).normalized())
    m.add(c.skin(0.024, 3600), S)
    # ears, eyes
    for s in (-1, 1):
        tube(m, S, [poll + V((s * 0.06, 0.05, -0.02)), poll + V((s * 0.08, 0.15, 0.0)), poll + V((s * 0.09, 0.23, 0.03))], [0.035, 0.035, 0.005], seg=6, n=4)
        m.ball(S, 0.025, *(poll.lerp(nose, 0.3) + V((s * 0.105, 0.02, 0))), seg=6)
        m.ball(S, 0.03, *(nose + V((s * 0.06, 0.02, 0.07))), seg=6)
    # mane in locks
    crest = spline([(0, 1.64 + up(0.4), 0.40), (hx * 0.4, 2.06 + hy * 0.5, 0.64), (hx * 0.9, 2.23 + hy, 0.95)], 16)
    tube(m, S, [crest[0], crest[8], crest[16]], [0.04, 0.06, 0.035], seg=6, n=8)
    for i in range(1, 16):
        t = i / 16; p = crest[i]
        sd = 1 if pose == 0 else -1; L = 0.2 + 0.14 * math.sin(t * PI) + R(-0.04, 0.04)
        tube(m, S, [p, p + V((sd * 0.11, -0.03, -0.03)), p + V((sd * 0.19, -L * 0.6, -0.08 + R(-0.03, 0.03))), p + V((sd * 0.22, -L, -0.16))], [0.04, 0.05, 0.04, 0.012], seg=5, n=5, flat=0.6)
    tube(m, S, [poll + V((0, 0.1, 0)), poll.lerp(nose, 0.25) + V((0, 0.1, 0.08))], [0.05, 0.01], seg=5, n=2)
    # tail
    tube(m, S, [(0, 1.42 + up(-0.8), -0.84), (0, 1.36 + up(-0.9), -1.04), (0.03, 1.0, -1.12), (0, 0.6, -1.12)], [0.06, 0.1, 0.12, 0.05], seg=8, n=8)
    for i in range(7):
        a = i / 7 * TAU; w = R(-0.05, 0.05); ox, oz = math.cos(a) * 0.08, math.sin(a) * 0.07
        tube(m, S, [(ox * 0.3, 1.40 + up(-0.8), -0.9), (ox, 1.25, -1.1 + oz), (ox * 1.3 + w, 0.9, -1.14 + oz), (ox * 1.4 - w, 0.5 + R(-0.1, 0.1), -1.16 + oz)], [0.04, 0.06, 0.06, 0.015], seg=5, n=7)
    # harness in gilt
    G = 'gold'
    m.tube(G, [(math.sin(a / 16 * TAU) * 0.25 + hx * 0.15, 1.50 + up(0.55) + math.cos(a / 16 * TAU) * 0.30, 0.70 - math.cos(a / 16 * TAU) * 0.16) for a in range(17)], 0.035, seg=5, cap=False)
    m.tube(G, [(math.sin(a / 16 * TAU) * 0.305, 1.22 + up(0.15) + math.cos(a / 16 * TAU) * 0.35, 0.15) for a in range(17)], 0.025, seg=4, cap=False)
    mid = poll.lerp(nose, 0.72); ax = (nose - poll).normalized(); sd = V((1, 0, 0)); bi = ax.cross(sd).normalized()
    m.tube(G, [mid + sd * math.cos(a / 12 * TAU) * 0.10 + bi * math.sin(a / 12 * TAU) * 0.115 for a in range(13)], 0.015, seg=4, cap=False)
    for s in (-1, 1): tube(m, G, [poll + V((s * 0.1, 0.02, 0)), poll.lerp(nose, 0.9) + V((s * 0.1, -0.03, 0))], [0.014, 0.014], seg=4, n=1)
    m.ball(G, 0.07, 0, 1.24 + up(0.6), 0.88, s=(1, 1, 0.5), seg=8)
    return m, (poll.lerp(nose, 0.9) + V((0, -0.04, 0)))


def hoof(m, p, d):
    q = d.to_track_quat('Y', 'Z').to_matrix().to_4x4()
    m.stack.append(m.stack[-1] @ Matrix.Translation(p - d * 0.03) @ q)
    m.lathe('stone', [(0.05, 0), (0.065, 0.05), (0.08, 0.11)], seg=10); m.stack.pop()


# ------------------------------------------------------------------ chariot
def chariot(m):
    S, G = 'stone', 'gold'
    F = 0.62  # floor
    # tub: a curved breastwork open at the back
    def wall(a, t, out=0.0):
        # a from -1 (left rear) through 0 (front) to 1 (right rear)
        ang = a * PI * 0.62; top = 1.15 - 0.65 * max(0, abs(a) - 0.25) ** 1.3
        r = 0.78 + 0.06 * t + out
        return V((math.sin(ang) * r, F + t * top, math.cos(ang) * r * 0.95 - 0.1))
    N = 28
    rings = []
    for i in range(N + 1):
        a = -1 + 2 * i / N
        rings.append([wall(a, 0, 0), wall(a, 0.5, 0.02), wall(a, 1, 0.03), wall(a, 1, -0.04), wall(a, 0, -0.06)])
    m.loft(S, rings)
    m.tube(G, [wall(-1 + 2 * i / N, 1, 0.0) for i in range(N + 1)], 0.045, seg=6)
    m.tube(G, [wall(-1 + 2 * i / N, 0.08, 0.01) for i in range(N + 1)], 0.035, seg=5)
    m.tube(G, [wall(-0.8 + 1.6 * i / N, 0.82, 0.035) for i in range(N + 1)], 0.02, seg=4)
    # sunburst medallion and relief
    c = wall(0, 0.45, 0.03)
    m.ball(G, 0.16, *c, s=(1, 1, 0.4), seg=12)
    m.tube(G, ring(c, 0.24, 'z', 20), 0.025, seg=5, cap=False)
    for i in range(16):
        a = i / 16 * TAU; feather(m, G, c + V((math.cos(a) * 0.25, math.sin(a) * 0.25, 0)), (math.cos(a), math.sin(a), -abs(math.cos(a)) * 0.25), (-math.sin(a), math.cos(a), 0), 0.2 if i % 2 else 0.13, 0.03, 0, 0.02, 3)
    for s in (-1, 1):
        for j in range(3):
            a = s * (0.5 + j * 0.17); p = wall(a, 0.45, 0.03)
            m.ball(S, 0.09, *p, seg=8); m.tube(G, [wall(a + math.cos(k / 12 * TAU) * 0.06, 0.45 + math.sin(k / 12 * TAU) * 0.14, 0.035) for k in range(13)], 0.015, seg=4, cap=False)
        # volute at the rear corner
        p = wall(s, 1, 0); m.tube(G, [p + V((0, 0.1 + math.sin(k * 0.6) * (0.12 - k * 0.007), -math.cos(k * 0.6) * (0.12 - k * 0.007))) for k in range(14)], 0.03, seg=5)
    # floor and step
    m.lathe(S, [(0.8, F - 0.1), (0.82, F - 0.05), (0.8, F + 0.02)], 0, 0, -0.12, seg=24, s=(1, 1, 0.95))
    m.box(S, 0.9, 0.42, 0.7, 0, F, -0.1, b=0.03, seg=1); m.box(G, 0.94, 0.05, 0.74, 0, F + 0.40, -0.1, b=0.01, seg=1)
    # axle and wheels
    m.tube(S, [(-1.15, 0.72, -0.25), (1.15, 0.72, -0.25)], 0.06, seg=8)
    for s in (-1, 1):
        c = V((s * 1.05, 0.72, -0.25))
        m.tube(S, ring(c, 0.68, 'x', 32), 0.05, seg=8, cap=False); m.tube(G, ring(c, 0.725, 'x', 32), 0.025, seg=5, cap=False)
        m.tube(G, ring(c, 0.62, 'x', 32), 0.02, seg=4, cap=False)
        for i in range(8):
            a = i / 8 * TAU; d = V((0, math.sin(a), math.cos(a)))
            tube(m, S, [c + d * 0.1, c + d * 0.3, c + d * 0.66], [0.045, 0.05, 0.03], seg=6, n=4)
        m.lathe(G, [(0.1, 0), (0.14, 0.05), (0.14, 0.2), (0.08, 0.28), (0.04, 0.36), (0, 0.38)], *(c - V((s * 0.12, 0, 0))), seg=12, rz=-s * PI / 2)
    # pole and yoke
    tube(m, S, [(0, 0.6, 0.5), (0, 0.85, 1.3), (0, 1.3, 2.3), (0, 1.6, 2.62)], [0.06, 0.05, 0.045, 0.04], seg=8, n=10)
    tube(m, G, [(-0.62, 1.70, 2.62), (-0.3, 1.72, 2.66), (0, 1.6, 2.62), (0.3, 1.72, 2.66), (0.62, 1.70, 2.62)], [0.03, 0.04, 0.05, 0.04, 0.03], seg=6, n=10)
    m.ball(G, 0.08, 0, 1.62, 2.68, seg=8)
    return F + 0.45


# ------------------------------------------------------------------ Victory
HAND = V((-0.52, 2.04, 0.52))   # in figure space


def wing(m, s):
    S = 'stone'
    root = V((s * 0.10, 1.36, -0.12))
    # leading edge: up and out, then sweeping back
    edge = spline([root, V((s * 0.42, 1.76, -0.36)), V((s * 0.80, 2.12, -0.55)), V((s * 1.10, 2.26, -0.72))], 20)
    tube(m, S, [edge[0], edge[7], edge[14], edge[20]], [0.07, 0.075, 0.06, 0.02], seg=8, n=12, flat=0.7)
    out = V((s, 0, -0.45)).normalized(); back = V((s * 0.41, 0, 0.91)).normalized()
    # membrane
    def inner(t): return edge[int(t * 20)] + V((s * 0.05, -0.42 * (1 - t * 0.6), -0.05))
    rings = [[edge[i] + back * 0.03, inner(i / 20) + back * 0.01, inner(i / 20) - back * 0.01, edge[i] - back * 0.03] for i in range(0, 21, 2)]
    m.loft(S, rings)
    # primaries and secondaries
    n = 17
    for i in range(n):
        t = 0.12 + 0.88 * i / (n - 1); o = edge[int(t * 20)].lerp(inner(t), 0.55)
        ang = math.radians(-8 + 105 * t ** 1.3)   # 0 straight down, 90 straight out
        d = (V((0, -1, 0)) * math.cos(ang) + out * math.sin(ang) + V((0, 0, -0.12))).normalized()
        side = d.cross(back).normalized()
        L = 0.55 + 0.42 * math.sin(min(1, t * 1.1) * PI * 0.62)
        feather(m, S, o + back * (0.012 * (i % 2)), d, side, L, 0.1, 0.05, 0.02, 6)
    # coverts on both faces
    for row, (k, L, cnt) in enumerate(((0.35, 0.36, 12), (0.12, 0.24, 11), (0.0, 0.15, 10))):
        for i in range(cnt):
            t = 0.08 + 0.85 * (i + 0.5 * (row % 2)) / cnt; o = edge[int(t * 20)].lerp(inner(t), k)
            ang = math.radians(0 + 80 * t ** 1.4); d = (V((0, -1, 0)) * math.cos(ang) + out * math.sin(ang)).normalized(); side = d.cross(back).normalized()
            for f in (1, -1): feather(m, S, o + back * f * (0.03 + row * 0.012), d, side, L, 0.075, -f * 0.04, 0.016, 3)


def victory(m):
    S, G = 'stone', 'gold'
    c = Clay()
    # torso
    c.blob((0, 0.98, 0), (0.17, 0.13, 0.12)); c.blob((0, 1.12, 0.01), (0.125, 0.14, 0.095)); c.blob((0, 1.30, 0.01), (0.16, 0.15, 0.11))
    c.limb([(-0.18, 1.41, 0), (0, 1.43, 0), (0.18, 1.41, 0)], [0.06, 0.07, 0.06])
    for s in (-1, 1): c.blob((s * 0.075, 1.31, 0.09), (0.065, 0.06, 0.055))
    c.limb([(0, 1.44, 0), (0, 1.58, 0.015)], [0.055, 0.045])
    # head, tilted up a little
    c.blob((0, 1.67, 0.02), (0.082, 0.105, 0.098)); c.blob((0, 1.615, 0.05), (0.06, 0.06, 0.065))
    c.limb([(0, 1.68, 0.11), (0, 1.64, 0.135)], [0.012, 0.016])
    c.blob((0, 1.70, 0.10), (0.06, 0.015, 0.02))
    # hair
    c.blob((0, 1.71, -0.005), (0.095, 0.09, 0.105)); c.blob((0, 1.66, -0.13), (0.06, 0.06, 0.06))
    for s in (-1, 1): c.blob((s * 0.08, 1.68, 0.0), (0.03, 0.06, 0.07))
    # raised right arm (-x) and rein arm
    c.limb([(-0.19, 1.41, 0), (-0.36, 1.64, 0.22), (-0.48, 1.92, 0.44)], [0.058, 0.045, 0.034]); c.blob(HAND - V((-0.02, 0.06, 0.04)), (0.04, 0.06, 0.04))
    c.limb([(0.19, 1.41, 0), (0.27, 1.16, 0.06), (0.22, 1.14, 0.34)], [0.055, 0.042, 0.03]); c.blob((0.215, 1.14, 0.39), (0.035, 0.04, 0.05))
    # forward knee pressing through the cloth
    c.limb([(0.09, 0.95, 0.02), (0.11, 0.55, 0.17), (0.11, 0.1, 0.12)], [0.09, 0.06, 0.04]); c.blob((0.11, 0.04, 0.18), (0.045, 0.04, 0.11))
    c.blob((-0.12, 0.04, 0.0), (0.045, 0.04, 0.11))
    m.add(c.skin(0.013, 4600, 4), S)
    for i in range(4): tube(m, S, [HAND + V((0.0 + i * 0.016, -0.05, -0.02)), HAND + V((0.0 + i * 0.018 - 0.01, 0.04, 0.0))], [0.011, 0.008], seg=4, n=1)
    # flowing chiton, blown back
    rings = []; N, M = 56, 16
    for j in range(M + 1):
        t = j / M; ring_ = []
        for i in range(N):
            a = i / N * TAU; ca, sa = math.cos(a), math.sin(a)
            backw = max(0, -ca)
            hem = 0.06 + 0.05 * math.sin(a * 3) + 0.10 * max(0, math.cos(a - 0.6)) ** 4
            y = hem + (1.40 - hem) * t
            # profile
            if y < 1.0: k = (1.0 - y) / 1.0; rx = 0.19 + 0.13 * k ** 1.2; rz = 0.15 + 0.10 * k
            elif y < 1.14: k = (y - 1.0) / 0.14; rx = 0.19 - 0.045 * k; rz = 0.15 - 0.035 * k
            elif y < 1.32: k = (y - 1.14) / 0.18; rx = 0.145 + 0.03 * k; rz = 0.115 + 0.035 * k
            else: k = (y - 1.32) / 0.08; rx = 0.175 + 0.01 * k; rz = 0.15 - 0.06 * k
            loose = max(0, 1 - y / 1.25)
            f = (0.025 + 0.13 * loose) * math.sin(a * 13 + y * 2.2 + 0.8 * math.sin(a * 3)) + 0.05 * loose * math.sin(a * 5 + 1)
            knee = max(0, math.cos(a - 0.6)) ** 6 * math.exp(-((y - 0.55) ** 2) / 0.12)
            x = sa * rx * (1 + f) ; z = ca * rz * (1 + f) + 0.13 * knee + 0.015
            z -= backw * loose ** 1.5 * 0.55; x += loose * loose * 0.06 * math.sin(a * 2)
            ring_.append((x, y + backw * loose * 0.12, z))
        rings.append(ring_)
    m.loft(S, rings)
    # overfold and girdle
    rings = []
    for j in range(6):
        t = j / 5; ring_ = []
        for i in range(48):
            a = i / 48 * TAU; y = 0.86 + 0.06 * math.sin(a * 2) + t * 0.36; f = 0.07 * (1 - t) * math.sin(a * 16)
            rx = (0.235 - 0.08 * t) * (1 + f); rz = (0.19 - 0.065 * t) * (1 + f)
            ring_.append((math.sin(a) * rx, y, math.cos(a) * rz + 0.015 - max(0, -math.cos(a)) * (1 - t) * 0.1))
        rings.append(ring_)
    m.loft(S, rings)
    m.tube(G, [(math.sin(i / 24 * TAU) * 0.158, 1.21, math.cos(i / 24 * TAU) * 0.135 + 0.015) for i in range(25)], 0.016, seg=5, cap=False)
    # mantle streaming from the left arm
    def mantle(u, v, o=0):
        return V((0.24 + u * 0.25 + v * 0.35 + 0.05 * math.sin(u * 14) , 1.2 - v * 0.95 + u * 0.1 * v, 0.15 - u * 0.3 - v * 0.75 + 0.06 * math.sin(u * 15 + v * 3) + o))
    rings = [[mantle(i / 16, j / 10) for i in range(17)] + [mantle(i / 16, j / 10, -0.025) for i in range(16, -1, -1)] for j in range(11)]
    m.loft(S, rings)
    # diadem and the wreath held aloft
    m.tube(G, [(math.sin(a) * 0.1, 1.735 + 0.03 * math.cos(a), math.cos(a) * 0.11 + 0.005) for a in [i / 16 * TAU for i in range(17)]], 0.014, seg=5, cap=False)
    for i in range(7):
        a = (i - 3) * 0.35; feather(m, G, (math.sin(a) * 0.1, 1.76, math.cos(a) * 0.11), (math.sin(a) * 0.3, 1, math.cos(a) * 0.3), (math.cos(a), 0, -math.sin(a)), 0.09 - abs(i - 3) * 0.015, 0.015, 0, 0.008, 2)
    wc = HAND + V((-0.02, 0.14, 0.03))
    m.tube(G, ring(wc, 0.15, 'z', 20), 0.018, seg=5, cap=False)
    for i in range(18):
        a = i / 18 * TAU; p = wc + V((math.cos(a) * 0.15, math.sin(a) * 0.15, 0)); tg = V((-math.sin(a), math.cos(a), 0)); rd = V((math.cos(a), math.sin(a), 0))
        feather(m, G, p, tg + rd * (0.6 if i % 2 else -0.6), rd, 0.08, 0.022, 0, 0.01, 2)
    for s in (-1, 1): wing(m, s)


# ------------------------------------------------------------------ assemble
group = Model('victory')
CZ = -1.05
group.push(0, 0, CZ); floor = chariot(group)
VS = 1.42
group.push(0, floor, -0.1, s=VS); victory(group)
M = group.stack[-1]; hand = M @ HAND; rein = M @ V((0.215, 1.14, 0.4))
group.pop(); group.pop()

horses = [horse(0), horse(1)]
for i, (x, z, ry) in enumerate(((-1.32, 0.85, -0.16), (-0.45, 1.05, -0.05), (0.45, 1.05, 0.05), (1.32, 0.85, 0.16))):
    h, bit = horses[i % 2]
    T_ = T(x, 0, z, ry=ry)
    for si, slot in enumerate(h.slots):
        bm = h.bm.copy()
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.material_index != si], context='FACES')
        group.add(bm, slot, T_)
    b = T_ @ bit
    for s in (-1, 1):
        a = b + V((s * 0.1, 0, 0)); mid = a.lerp(rein, 0.5) - V((0, 0.25, 0))
        tube(group, 'gold', [a, mid, rein], [0.012, 0.012, 0.012], seg=4, n=6)
# a low rocky base tying the hooves together
group.box('stone', 3.7, 0.08, 4.6, 0, -0.06, 0.15, b=0.03, seg=1)

print('HAND', tuple(round(v, 3) for v in hand))
obj = group.finish(angle=70)

# baked occlusion in vertex colours
me = obj.data
tree = BVHTree.FromPolygons([v.co for v in me.vertices], [p.vertices[:] for p in me.polygons])
col = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
dirs = []
for i in range(12):
    u = (i + 0.5) / 12; r = math.sqrt(u); a = i * 2.4; dirs.append(V((r * math.cos(a), r * math.sin(a), math.sqrt(1 - u))))
for v in me.vertices:
    n = v.normal; t = n.orthogonal().normalized(); b = n.cross(t); hit = 0
    q = v.co + n * 0.006
    for d in dirs:
        w = t * d.x + b * d.y + n * d.z; h = tree.ray_cast(q, w, 0.9)
        dist = h[3] if h[0] is not None else (q.z / -w.z if w.z < -0.01 else 9)
        if dist < 0.9: hit += 1 - dist / 0.9
    ao = 1 - 0.75 * hit / len(dirs)
    col.data[v.index].color = (ao, ao * 0.99, ao * 0.97, 1)
me.color_attributes.active_color = col
print('tris', sum(len(p.vertices) - 2 for p in me.polygons))

args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
if args:
    sc = bpy.context.scene; sc.render.engine = 'BLENDER_WORKBENCH'; sc.render.resolution_x = 800; sc.render.resolution_y = 700
    sh = sc.display.shading; sh.light = 'STUDIO'; sh.color_type = 'MATERIAL'; sh.show_cavity = True; sh.show_shadows = True
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
    for i, p in enumerate([(5, -7, 2.5), (-6, -5, 1.0), (8, 0, 2.2), (0, -8, 2.5), (-4, 7, 4)]):
        cam.location = p; cam.rotation_euler = (V((0, 0, 2.2)) - V(p)).to_track_quat('-Z', 'Y').to_euler()
        sc.render.filepath = args[0].replace('.png', f'{i}.png'); bpy.ops.render.render(write_still=True)
else:
    hgb.export('morning/victory.glb', [obj], export_yup=True, export_vertex_color='ACTIVE', export_all_vertex_colors=False)
