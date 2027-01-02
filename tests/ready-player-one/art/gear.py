"""Armour, robes, headgear and creature bodies, modelled in Blender around the reference body
and skinned to the shared rig. blender -b --python gear.py"""
import sys, os, math, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
from pack import read, OUT
import numpy as np

BONES = ['hips', 'spine', 'chest', 'chest2', 'neck', 'head'] + [b + s for s in 'LR' for b in ('clav', 'ua', 'fa', 'hand', 'fing', 'fing2')] + [b + s for s in 'LR' for b in ('th', 'sh', 'ft', 'toe')]
BI = {b: i for i, b in enumerate(BONES)}
m, arr = read(f'{OUT}/cast/parzival.bin')
J = np.array(m['J']).reshape(-1, 3); EYE = np.array(m['eye'])
raw = arr(m['v'], 'u1').reshape(-1, 24)
BP = raw[:, :6].copy().view('<i2').reshape(-1, 3) / 32767 * m['sc']
BJ = raw[:, 16].astype(int); BPART = raw[:, 6:8].copy().view('<i2')[:, 0]
BI_ = arr(m['i'], '<u2')[:m['cut']].reshape(-1, 3).astype(int)
HEAD = BVHTree.FromPolygons([Vector(v) for v in BP], [tuple(t) for t in BI_ if BPART[t[0]] == 1])
def j(n): return J[BI[n]]

# Smoothed cross-sections of the reference body: (t, ...)
TT = np.array([(0.8, .185, .015, .13), (0.9, .188, .014, .14), (1.0, .182, .018, .135), (1.1, .176, .012, .13), (1.2, .172, .005, .13), (1.3, .18, 0, .133),
               (1.38, .185, -.008, .128), (1.44, .17, -.018, .108), (1.49, .12, -.018, .09), (1.55, .085, -.012, .075)])
AT = np.array([(0.15, 1.40, -.02, .07, .07), (0.25, 1.39, -.025, .065, .065), (0.35, 1.405, -.028, .055, .052), (0.5, 1.415, -.028, .046, .044), (0.6, 1.422, -.028, .043, .043), (0.7, 1.426, -.028, .034, .037), (0.78, 1.428, -.028, .028, .035)])
LT = np.array([(0.1, .092, -.04, .052, .065), (0.2, .095, -.03, .055, .065), (0.35, .094, -.025, .068, .075), (0.5, .09, -.005, .066, .072), (0.65, .09, 0, .085, .095), (0.8, .093, .01, .095, .115)])
def ip(T, t): return [float(np.interp(t, T[:, 0], T[:, i])) for i in range(1, T.shape[1])]
def torso(y): return ip(TT, y)
def limb(bones, axis, t):
    if axis == 0: y, z, ry, rz = ip(AT, t); return np.array([t, y, z]), np.array([0, ry, rz])
    x, z, rx, rz = ip(LT, t); return np.array([x, t, z]), np.array([rx, 0, rz])

class G(Model):
    """A gear piece. Each primitive is bound to the current bone or weight function."""
    def __init__(s, name, bone='chest2', head=False):
        super().__init__(name, ao=0.8, ground=False, dist=0.12, sharp=50); s.bone = bone; s.head = head; s.bind = []; s.kind = 0; s.mode = 0
    def on(s, bone): s.bone = bone; s.tag = len(s.bind); s.bind.append((bone, s.x())); return s
    def x(s):
        b = s.bone; mode = s.mode or (1 if b in (skirt_w, cape_w) else 0)
        return mode | (s.kind << 2)
    def surf(s, kind): s.kind = kind; s.on(s.bone); return s
    def add(s, *a, **k):
        if not s.bind: s.on(s.bone)
        return super().add(*a, **k)
    def both(s, bone, fn):
        s.on(bone + 'L'); fn()
        s.on(bone + 'R'); s.stack.append(s.stack[-1] @ S(-1, 1, 1)); n = len(s.parts); fn()
        for bm, *_ in s.parts[n:]: bmesh.ops.reverse_faces(bm, faces=bm.faces)
        s.pop()

def spine_w(p):
    ys = [J[i, 1] for i in range(5)]
    y = p[1] - 0.06
    if y <= ys[0]: return [(0, 1)]
    for i in range(3):
        if y < ys[i + 1]: f = (y - ys[i]) / (ys[i + 1] - ys[i]); return [(i, 1 - f), (i + 1, f)]
    return [(3, 1)]
def skirt_w(p, top=0.98, k=0.85):
    f = min(1, max(0, (top - p[1]) / 0.45)) * k
    side = min(1, max(0, 0.5 + p[0] / 0.22))
    low = min(1, max(0, (0.55 - p[1]) / 0.4)) * 0.6
    return [(0, 1 - f), (18, f * side * (1 - low)), (19, f * side * low), (22, f * (1 - side) * (1 - low)), (23, f * (1 - side) * low)]
def cape_w(p):
    f = min(1, max(0, (1.45 - p[1]) / 0.9))
    side = min(1, max(0, 0.5 + p[0] / 0.5))
    return [(3, 1 - f), (0, f * 0.5), (18, f * 0.5 * side), (22, f * 0.5 * (1 - side))]
def sleeve_w(p):
    x = abs(p[0]); o = 0 if p[0] > 0 else 6
    f = min(1, max(0, (x - 0.44) / 0.12)); c = min(1, max(0, (0.24 - x) / 0.1))
    return [(7 + o, (1 - f) * (1 - c)), (8 + o, f), (6 + o, c * (1 - f))]
def leg_w(p):
    o = 0 if p[0] > 0 else 4; f = min(1, max(0, (0.56 - p[1]) / 0.12))
    return [(18 + o, 1 - f), (19 + o, f)]

OUTS = []
def done(g):
    d = g.bake(); n = len(d['P']); W = np.zeros((n, 4)); I = np.zeros((n, 4), int); X = np.zeros(n, int)
    for i in range(n):
        b, X[i] = g.bind[d['G'][i]]; ws = b(d['P'][i]) if callable(b) else [(BI[b], 1)]
        acc = {}
        for k, w in ws: acc[k] = acc.get(k, 0) + w
        ws = sorted(acc.items(), key=lambda t: -t[1])[:4]; tot = sum(w for _, w in ws)
        for a, (k, w) in enumerate(ws): I[i, a] = k; W[i, a] = w / tot
    W = np.round(W * 255).astype(int); W[:, 0] += 255 - W.sum(1)
    d['W'], d['J'], d['G'], d['X'] = W, I, np.zeros(n, int), X
    g.parts = []
    class Wrap(Model):
        def bake(s): return d
    w = Wrap(g.name); w.extra = {'head': 1} if g.head else {}
    OUTS.append(w)

# ---- fitting helpers
def shell(g, mat, y0, y1, pad=0.02, n=6, seg=20, p=2.4, flare=0, arc=None):
    st = []
    for i in range(n + 1):
        y = y0 + (y1 - y0) * i / n; rx, cz, rz = torso(y); e = pad + flare * (1 - i / n)
        st.append((y, 0, cz, rx + e, rz + e, p))
    if arc is None: return g.hull(mat, st, seg, axis='y', cap=False)
    a0, a1 = map(math.radians, arc); secs = []
    for y, _, cz, rx, rz, p in st:
        ring = []
        for i in range(seg + 1):
            a = a0 + (a1 - a0) * i / seg; c, s_ = math.sin(a), math.cos(a)
            ring.append((rx * math.copysign(abs(c) ** (2 / p), c), y, cz + rz * math.copysign(abs(s_) ** (2 / p), s_)))
        secs.append(ring)
    return g.loft(mat, secs, closed=False)
def armshell(g, mat, x0, x1, pad=0.015, n=4, seg=12, f0=0, f1=0, p=2.2):
    st = []
    for i in range(n + 1):
        u = i / n; x = x0 + (x1 - x0) * u; c, r = limb(['uaL', 'faL'], 0, x); e = pad + f0 * (1 - u) + f1 * u
        st.append((x, c[2], c[1], r[2] + e, r[1] + e, p))
    return g.hull(mat, st, seg, axis='x', cap=False)
def legshell(g, mat, y0, y1, pad=0.015, n=4, seg=12, f0=0, f1=0, p=2.2):
    st = []
    for i in range(n + 1):
        u = i / n; y = y0 + (y1 - y0) * u; c, r = limb(['thL', 'shL'], 1, y); e = pad + f0 * (1 - u) + f1 * u
        st.append((y, c[0], c[2], r[0] + e, r[2] + e, p))
    return g.hull(mat, st, seg, axis='y', cap=False)
def outward(bm, c=(0, 0, 0)):
    """Open cloth should face away from the body."""
    bm.normal_update(); c = Vector(c)
    if sum(f.normal.dot(f.calc_center_median() - Vector((c.x, f.calc_center_median().y, c.z))) for f in bm.faces) < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
    return bm
def skirt(g, mat, y0, y1, r0, r1, folds=9, amp=0.03, seg=36, n=8, gap=0, depth=0.85, cz=0.0, band=None, lift=0.0):
    """Cloth hanging from y1 (radius r1) down to y0 (radius r0). band=(u0, u1) cuts a strip from the same surface."""
    secs = []; b0, b1 = band or (0, 1)
    for i in range(n + 1):
        u = b0 + (b1 - b0) * i / n; y = y1 + (y0 - y1) * u; r = r1 + (r0 - r1) * u ** 0.8 + lift; ring = []
        for k in range(seg + 1):
            a = math.radians(gap) + (2 * math.pi - 2 * math.radians(gap)) * k / seg
            w = min(1, u * 1.3); rr = r * (1 + amp * 4 * w * math.sin(a * folds) + amp * 1.5 * w * math.sin(a * (folds * 2 + 1) + 1))
            ring.append((rr * math.sin(a), y, cz + rr * depth * math.cos(a)))
        secs.append(ring)
    return outward(g.loft(mat, secs, closed=False), (0, 0, cz))
def cape(g, mat, y0=0.25, w0=0.2, w1=0.42, z0=-0.15, z1=-0.32, n=10, seg=14):
    secs = []
    for i in range(n + 1):
        u = i / n; y = 1.5 + (y0 - 1.5) * u; w = w0 + (w1 - w0) * u; z = z0 + (z1 - z0) * u ** 1.2
        secs.append([(w * (k / seg * 2 - 1), y, z + 0.1 * (k / seg * 2 - 1) ** 2 + 0.025 * u * math.sin(k * 1.6)) for k in range(seg + 1)])
    return g.loft(mat, secs, closed=False)
def pauldron(g, mat, r=0.1, layers=3, trim=None):
    x, y, z = j('uaL')
    for i in range(layers):
        rr = r * (1 - i * 0.08)
        g.lathe(mat, [(rr, -0.02), (rr * 0.95, 0.03), (rr * 0.7, 0.07), (0, 0.09)], x + 0.02 + i * 0.045, y + 0.0 - i * 0.012, z, 14, rz=-25 - i * 18, s=(1, 1, 1.1), cap=False)
        if trim: g.torus(trim, x + 0.02 + i * 0.045 + 0.0, y - i * 0.012 - 0.015, z, rr, 0.008, 16, 4, rz=-25 - i * 18, s=(1, 1, 1.1))
def belt(g, mat, buckle=GOLD, y=0.98, pad=0.03):
    shell(g, mat, y - 0.03, y + 0.03, pad, 1); rx, cz, rz = torso(y)
    if buckle: g.box(buckle, 0, y, cz + rz + pad + 0.005, 0.07, 0.06, 0.02, 0.008)
HC = (0, EYE[1] + 0.01, EYE[2] - 0.1)  # head centre

P1, P2, P3 = PAINT(1, 1, 0.3, 1), PAINT(2, 1, 0.3, 1), PAINT(3, 1, 0.8)
C1, C2 = PAINT(1, 1, 0.85), PAINT(2, 1, 0.85)

# ---------------- plate armour
g = G('plate'); g.on(spine_w)
shell(g, P1, 1.12, 1.47, 0.035, 7, 20, 2.6); shell(g, P2, 1.45, 1.5, 0.03, 1)
for i in range(3): shell(g, P1, 0.98 + i * 0.05, 1.04 + i * 0.05, 0.03, 1, flare=0.012)
rx, cz, rz = torso(1.3); g.box(P2, 0, 1.3, cz + rz + 0.04, 0.03, 0.26, 0.02, 0.008)
g.on('hips'); belt(g, LEATHER, P2, 0.99, 0.045)
g.on(skirt_w); skirt(g, P1, 0.74, 0.97, 0.27, 0.225, 0 + 8, 0.005, 24, 3, gap=12)
g.both('ua', lambda: (pauldron(g, P1, 0.11, 3, P2), armshell(g, P1, 0.33, 0.46, 0.018)))
g.both('fa', lambda: (armshell(g, P1, 0.52, 0.75, 0.018, f1=0.01), g.ball(P2, 0.5, j('faL')[1], j('faL')[2] - 0.03, 0.055, (1, 1, 0.8))))
g.both('th', lambda: legshell(g, P1, 0.58, 0.8, 0.02))
g.both('sh', lambda: (legshell(g, P1, 0.14, 0.46, 0.02, f1=0.01), g.ball(P2, j('shL')[0], 0.5, j('shL')[2] + 0.06, 0.06, (1, 1.1, 0.7))))
done(g)

# ---------------- powered armour
g = G('power'); g.on(spine_w); A1, A2, E3 = PAINT(1, 1, 0.35, 0.8), PAINT(2, 1, 0.4, 0.6), PAINT(3, 1, 0.4, 0, 0.6)
rx, cz, rz = torso(1.33)
shell(g, A1, 1.15, 1.47, 0.045, 5, 12, 3.2)
g.box(A1, 0, 1.34, cz + rz + 0.05, 0.26, 0.18, 0.06, 0.02, taper=(1.2, 1)); g.cyl(E3, 0, 1.35, cz + rz + 0.085, 0.035, 0.015, rx=90, seg=6)
g.box(A2, 0, 1.3, cz - rz - 0.08, 0.28, 0.34, 0.12, 0.03)
for s in (-1, 1): g.cyl(IRON, s * 0.09, 1.12, cz - rz - 0.1, 0.04, 0.12, 0.03); g.cyl(E3, s * 0.09, 1.058, cz - rz - 0.1, 0.03, 0.01)
for i in range(3): shell(g, A2, 1.0 + i * 0.05, 1.04 + i * 0.05, 0.035, 1, 12, 3)
g.on('hips'); belt(g, A2, E3, 0.97, 0.05)
for s in (-1, 1): g.box(A2, s * 0.2, 0.93, 0.02, 0.06, 0.12, 0.12, 0.015)
def pw_ua():
    x, y, z = j('uaL'); g.box(A1, x + 0.04, y + 0.05, z, 0.2, 0.1, 0.22, 0.03, rz=-20, taper=(0.7, 0.8)); g.box(E3, x + 0.05, y + 0.05, z + 0.112, 0.12, 0.015, 0.01, rz=-20); armshell(g, A2, 0.34, 0.46, 0.02, 2, 8, p=3)
g.both('ua', pw_ua)
g.both('fa', lambda: (armshell(g, A1, 0.53, 0.75, 0.025, 3, 8, f0=0.015, p=3), g.box(E3, 0.64, j('faL')[1] + 0.075, j('faL')[2], 0.12, 0.01, 0.02)))
g.both('th', lambda: legshell(g, A1, 0.6, 0.82, 0.025, 2, 8, p=3))
g.both('sh', lambda: (legshell(g, A1, 0.12, 0.46, 0.03, 3, 8, f1=0.015, p=3), g.box(A2, j('shL')[0], 0.5, j('shL')[2] + 0.08, 0.1, 0.12, 0.06, 0.02), g.box(E3, j('shL')[0] + 0.1, 0.3, 0, 0.01, 0.15, 0.02)))
done(g)

# ---------------- scale vest (Art3mis) and light harness
g = G('vest'); g.on(spine_w); V1 = PAINT(1, 1, 0.38, 0.85)
g.surf(3); shell(g, V1, 1.06, 1.43, 0.012, 8, 24, 2.3); g.surf(0)
shell(g, P2, 1.42, 1.445, 0.016, 1, 24, 2.3); shell(g, P2, 1.05, 1.075, 0.016, 1, 24, 2.3)
rx, cz, rz = torso(1.28); g.tube(P2, [(0, 1.07, torso(1.07)[1] + torso(1.07)[2] + 0.016), (0, 1.2, torso(1.2)[1] + torso(1.2)[2] + 0.016), (0, 1.32, torso(1.32)[1] + torso(1.32)[2] + 0.016), (0, 1.43, torso(1.43)[1] + torso(1.43)[2] + 0.016)], 0.008, 6)
g.on('hips'); belt(g, LEATHER, STEEL, 0.97, 0.02)
for s in (-1, 1):
    g.on('thL' if s > 0 else 'thR'); g.box(LEATHER, s * 0.195, 0.8, 0.0, 0.035, 0.17, 0.09, 0.012, rz=s * 4); g.box(STEEL, s * 0.2, 0.91, -0.03, 0.028, 0.08, 0.035, 0.008, rx=-20)
    g.box(LEATHER, s * 0.19, 0.92, 0.0, 0.012, 0.1, 0.03)
g.both('ua', lambda: pauldron(g, V1, 0.075, 2, P2))
g.both('fa', lambda: (armshell(g, V1, 0.6, 0.75, 0.01, 3, f0=0.006), armshell(g, P2, 0.6, 0.615, 0.019, 1)))
g.both('th', lambda: legshell(g, LEATHER, 0.76, 0.79, 0.008, 1))
done(g)

g = G('harness'); g.on(spine_w)
shell(g, PAINT(1, 1, 0.6), 1.02, 1.43, 0.014, 7, 20, 2.4)
for i in range(4): shell(g, LEATHER, 1.08 + i * 0.09, 1.095 + i * 0.09, 0.02, 1, 20)
for i in range(4):
    y = 1.087 + i * 0.09; rx, cz, rz = torso(y); g.box(BRONZE, 0.05, y, cz + rz + 0.022, 0.03, 0.03, 0.01, 0.004)
g.on('hips'); belt(g, LEATHER, BRONZE, 0.99, 0.025); g.box(LEATHER, 0.16, 0.93, 0.09, 0.07, 0.09, 0.05, 0.015)
g.on('uaL'); pauldron(g, PAINT(1, 0.8, 0.6), 0.095, 2)
g.both('fa', lambda: armshell(g, LEATHER, 0.6, 0.74, 0.01, 3))
done(g)

g = G('bracers'); g.both('fa', lambda: (armshell(g, PAINT(1, 1, 0.55), 0.6, 0.745, 0.01, 3), [armshell(g, P2, 0.62 + i * 0.05, 0.63 + i * 0.05, 0.014, 1) for i in range(3)]))
g.on('hips'); belt(g, LEATHER, P2, 0.99, 0.018); done(g)
g = G('belt'); g.on('hips'); belt(g, PAINT(1, 1, 0.55), P2, 0.99, 0.015); done(g)

# ---------------- samurai: lacquered lames laced with coloured cord
g = G('samurai'); g.on(spine_w); L1, L2 = PAINT(1, 1, 0.28, 0.35), PAINT(2, 1, 0.8)
def lame(y, h=0.05, pad=0.03):
    shell(g, L1, y, y + h, pad, 1, 20, 2.6, flare=0.01); shell(g, L2, y + h * 0.55, y + h * 0.8, pad + 0.006, 1, 20, 2.6, flare=0.003)
for i in range(6): lame(1.03 + i * 0.05)
shell(g, L1, 1.33, 1.44, 0.035, 3, 20, 2.6); shell(g, GOLD, 1.435, 1.45, 0.037, 1, 20, 2.6)
rx, cz, rz = torso(1.385); g.cyl(GOLD, 0, 1.385, cz + rz + 0.038, 0.035, 0.01, rx=90, seg=16); g.cyl(L2, 0, 1.385, cz + rz + 0.043, 0.022, 0.01, rx=90, seg=12)
g.on('hips'); belt(g, L2, GOLD, 1.0, 0.045)
for k in range(7):
    a = k * 360 / 7 + 25
    g.on(skirt_w)
    with g.at(0, 0.98, 0.01, ry=a):
        for i in range(5):
            g.box(L1, 0, -0.05 - i * 0.06, 0.185 + i * 0.016, 0.17 + i * 0.008, 0.066, 0.016, rx=-14)
            g.box(L2, 0, -0.035 - i * 0.06, 0.19 + i * 0.016, 0.17 + i * 0.008, 0.014, 0.018, rx=-14)
def sode():
    x, y, z = j('uaL')
    for i in range(6):
        g.box(L1, x + 0.03 + i * 0.042, y + 0.095 - i * 0.006, z, 0.048, 0.018, 0.22, rz=-10); g.box(L2, x + 0.02 + i * 0.042, y + 0.1 - i * 0.006, z, 0.012, 0.02, 0.222, rz=-10)
    g.box(GOLD, x + 0.005, y + 0.1, z, 0.015, 0.025, 0.23)
    armshell(g, M('#26262a', 0.5, 0.7), 0.3, 0.48, 0.01, 2)
g.both('ua', sode)
g.both('fa', lambda: (armshell(g, L1, 0.55, 0.75, 0.012, 3), armshell(g, L2, 0.6, 0.615, 0.016, 1), armshell(g, L2, 0.7, 0.715, 0.016, 1)))
g.both('sh', lambda: (legshell(g, L1, 0.15, 0.46, 0.015, 3), legshell(g, L2, 0.25, 0.265, 0.019, 1), legshell(g, L2, 0.38, 0.395, 0.019, 1)))
g.on('hips'); g.rod(BLACK, (0.24, 0.98, 0.25), (0.3, 0.8, -0.6), 0.02); g.rod(GOLD, (0.235, 0.99, 0.3), (0.23, 1.03, 0.48), 0.018); g.cyl(GOLD, 0.238, 0.985, 0.27, 0.045, 0.01, rx=78)
g.rod(BLACK, (0.2, 0.95, 0.25), (0.24, 0.85, -0.25), 0.018)
done(g)
g = G('kabuto', 'head', True); x, y, z = HC
g.lathe(L1, [(0.125, 0.03), (0.12, 0.09), (0.08, 0.15), (0, 0.17)], x, y, z, 16, s=(0.9, 1, 1.05), cap=False)
for i in range(3): g.lathe(L1 if i % 2 else L2, [(0.2 - i * 0.025, -0.1 + i * 0.045), (0.17 - i * 0.025, -0.05 + i * 0.045)], x, y, z, 14, ry=50, arc=260, cap=False)
g.lathe(L1, [(0.17, 0.02), (0.12, 0.05)], x, y, z, 8, ry=-50, arc=100, cap=False)
for s in (-1, 1): g.tube(GOLD, [(0, y + 0.08, z + 0.13), (s * 0.06, y + 0.14, z + 0.15), (s * 0.11, y + 0.24, z + 0.14), (s * 0.12, y + 0.32, z + 0.12)], [0.015, 0.018, 0.012, 0.002], 6, flat=0.4)
done(g)

# ---------------- robes
def mantle(g, mat, low=1.36, r=0.25):
    secs = []
    for i, (y, rr, d) in enumerate([(1.565, 0.085, 0.95), (1.54, 0.11, 0.85), (1.515, 0.16, 0.72), (1.485, 0.215, 0.68), (1.44, r * 0.98, 0.7), (low, r, 0.74)]):
        secs.append([(rr * math.sin(a) * (1 + 0.02 * i / 5 * math.sin(a * 10)), y - 0.02 * (i / 5) * abs(math.cos(a)), -0.012 + rr * d * math.cos(a)) for a in [2 * math.pi * q / 28 for q in range(28)]])
    outward(g.loft(mat, secs, cap=False))
def mantle_w(p):
    f = min(1, max(0, (abs(p[0]) - 0.14) / 0.12)) * 0.6
    return [(3, 1 - f), (7 if p[0] > 0 else 13, f)]
def robe(name, trim=True, hood=False, sleeves=True, length=0.06, kind=2, capelet=True, gap=0):
    g = G(name); g.kind = kind; g.on(spine_w); pd = 0.034 if gap else 0.025; shell(g, C1, 0.95, 1.47, pd, 8, 24, 2.3)
    if trim:
        for s in (-1, 1): g.tube(P2, [(s * (0.035 + max(0, y - 1.25) * 0.15), y, torso(y)[1] + torso(y)[2] + 0.03) for y in (1.44, 1.38, 1.3, 1.2, 1.1, 1.0)], 0.012, 6, flat=0.5)
    if gap:  # a coat: placket, pockets and buttons instead of a belt
        front = lambda x, y: torso(y)[1] + (torso(y)[2] + pd) * max(0, 1 - (abs(x) / (torso(y)[0] + pd)) ** 2.3) ** (1 / 2.3)
        outward(shell(g, C2, 0.96, 1.46, pd + 0.004, 8, 2, 2.3, arc=(-5, 5)))
        for a in (28, -62): outward(shell(g, C2, 1.03, 1.06, pd + 0.005, 1, 4, 2.3, arc=(a, a + 34)))
        g.surf(0)
        for y in (1.36, 1.26, 1.16, 1.06): g.ball(M('#1a1612', 0.4), 0, y, front(0, y) + 0.006, 0.012, (1, 1, 0.5), 8, 6)
        g.kind = kind
    else: g.on('hips'); belt(g, C2, GOLD if trim else None, 1.0, 0.04)
    r0 = 0.3 if length < 0.2 else 0.26
    g.on(skirt_w); skirt(g, C1, length, 1.0, r0, 0.215 if gap else 0.205, 12, 0.012 if gap else 0.018, 48, 8, gap=gap, cz=0.015)
    if trim: g.surf(0); skirt(g, C2, length, 1.0, r0, 0.205, 12, 0.018, 48, 1, cz=0.015, band=(0.95, 1.0), lift=0.005); g.kind = kind
    g.on(sleeve_w)
    def sleeve(s):
        armshell(g, C1, 0.17, 0.74, 0.018, 8, 16, f1=0.035 if sleeves else 0.006)
        if trim: armshell(g, C2, 0.715, 0.745, 0.022, 1, 16, f0=0.033 if sleeves else 0.006, f1=0.035 if sleeves else 0.006)
    g.mirror(sleeve)
    if capelet: g.on(mantle_w); mantle(g, C1)
    else: g.on(mantle_w); mantle(g, C1, 1.44, 0.235)
    if hood: g.on('chest2'); g.ball(C1, 0, 1.53, -0.12, 0.12, (1.15, 0.75, 0.65))
    done(g)
robe('robe'); robe('robe2', False, True, False, capelet=False); robe('coat', False, False, False, 0.7, capelet=False, gap=5); robe('bathrobe', False, False, False, 0.3, 4, False)

g = G('cape'); g.kind = 2; g.on(cape_w); cape(g, C1); g.on('chest2')
for s in (-1, 1): g.ball(GOLD, s * 0.13, 1.47, 0.08, 0.025)
done(g)
g = G('tabard'); g.kind = 2; g.on(spine_w)
for s in (1, -1):
    secs = [[(x, y, torso(y)[1] + s * (torso(y)[2] + 0.04)) for x in (-0.12, 0, 0.12)] for y in np.linspace(1.0, 1.45, 6)]
    g.loft(C1, secs, closed=False)
g.on(skirt_w)
for s in (1, -1): g.loft(C1, [[(x * (1 + (1 - y)), y, s * (0.17 + (1 - y) * 0.12)) for x in (-0.12, 0, 0.12)] for y in np.linspace(1.0, 0.5, 5)], closed=False)
g.on('chest2'); rx, cz, rz = torso(1.3); g.cyl(P2, 0, 1.3, cz + rz + 0.045, 0.06, 0.01, rx=90, seg=12)
done(g)
g = G('epaulettes', 'chest2')
for s in (-1, 1): g.box(GOLD, s * 0.17, 1.5, -0.02, 0.12, 0.025, 0.1, 0.008, rz=-s * 12)
rx, cz, rz = torso(1.36); g.on(spine_w); g.box(CHROME, -0.09, 1.37, cz + rz + 0.012, 0.06, 0.03, 0.01)
shell(g, M('#1a2440', 0.6), 1.46, 1.53, 0.0, 1)
done(g)
g = G('jetpack', 'chest2'); rx, cz, rz = torso(1.3)
g.box(IRON, 0, 1.3, cz - rz - 0.07, 0.26, 0.36, 0.12, 0.03)
for s in (-1, 1): g.cyl(STEEL, s * 0.12, 1.28, cz - rz - 0.12, 0.06, 0.4); g.cyl(IRON, s * 0.12, 1.04, cz - rz - 0.12, 0.06, 0.08, 0.04); g.cyl(glow('#ff8030', 1), s * 0.12, 0.995, cz - rz - 0.12, 0.045, 0.01)
done(g)
g = G('pack', 'chest2'); g.box(PAINT(1, 1, 0.9), 0, 1.25, cz - rz - 0.09, 0.3, 0.4, 0.16, 0.05, seg=2); g.box(PAINT(1, 0.7, 0.9), 0, 1.16, cz - rz - 0.18, 0.2, 0.16, 0.06, 0.02)
done(g)

# ---------------- headgear
x, y, z = HC; ex, ey, ez = EYE
def rims(g, mat, w, h, r, sq=4.0):
    zf = ez + 0.026
    for s in (-1, 1):
        cx = s * (ex + 0.002); pts = []
        for i in range(25):
            t = 2 * math.pi * i / 24; c, n = math.cos(t), math.sin(t)
            pts.append((cx + w * math.copysign(abs(c) ** (2 / sq), c), ey + h * math.copysign(abs(n) ** (2 / sq), n), zf - 0.004 * (s * c)))
        g.tube(mat, pts, r, 5, cap=False, up=(0, 0, 1))
        g.tube(mat, [(cx + s * w, ey + h * 0.5, zf - 0.004), (s * 0.074, ey + h * 0.5, ez - 0.01), (s * 0.078, ey + 0.004, ez - 0.09)], r * 0.8, 4)
    g.tube(mat, [(-(ex + 0.002 - w), ey + 0.006, zf + 0.004), (0, ey + 0.01, zf + 0.008), (ex + 0.002 - w, ey + 0.006, zf + 0.004)], r * 0.8, 4)
g = G('glasses', 'head', True); rims(g, M('#141010', 0.35), 0.025, 0.018, 0.0028); done(g)
g = G('specs', 'head', True); rims(g, M('#8a7040', 0.35, 0.9), 0.02, 0.017, 0.0013, 2.2); done(g)
g = G('shades', 'head', True)
for s in (-1, 1): g.ball(M('#080808', 0.1, 0.8), s * (ex + 0.003), ey - 0.003, ez + 0.03, 0.027, (1.1, 0.85, 0.25)); g.box(BLACK, s * 0.075, ey + 0.01, ez - 0.03, 0.005, 0.006, 0.12)
g.box(GOLD, 0, ey + 0.012, ez + 0.033, 0.11, 0.004, 0.004); done(g)
g = G('visor', 'head', True)
g.lathe(PAINT(1, 1, 0.1, 0.5, 0.35), [(0.1, -0.025), (0.105, 0.0), (0.1, 0.025)], 0, ey, ez - 0.07, 12, ry=-70, arc=140, cap=False)
g.torus(BLACK, 0, ey, z, 0.1, 0.012, 16, 4, s=(0.85, 1, 1.1)); done(g)
g = G('crown', 'head', True)
g.lathe(GOLD, [(0.095, 0), (0.1, 0.04), (0.09, 0.04)], 0, y + 0.07, z, 16, s=(0.92, 1, 1.08), cap=False)
for i in range(8):
    a = i * math.pi / 4; g.cyl(GOLD, 0.09 * math.sin(a), y + 0.14, z + 0.105 * math.cos(a), 0.018, 0.07, 0.0, seg=4); g.ball(glow('#ff2010', 0.5), 0.092 * math.sin(a), y + 0.09, z + 0.108 * math.cos(a), 0.01, seg=6, rings=4)
done(g)
# ---- hair grown off the reference head (beards grow in js/gfx/beard.js)
HCEN = Vector((0, EYE[1] - 0.03, EYE[2] - 0.09))
def skin_at(az, y):
    """Point on the face at azimuth az (0 = front) and height y."""
    d = Vector((math.sin(az), 0, math.cos(az))); o = Vector((0, y, HCEN.z))
    h = HEAD.ray_cast(o + d * 0.3, -d, 0.3)
    return (h[0], h[1]) if h[0] is not None else (o + d * 0.06, d)
g = G('longhair', 'head', True); g.kind = 1; g.on('head'); B = PAINT(4, 1, 0.7); random.seed(4)
for i in range(15):
    a = math.pi + (i / 14 - 0.5) * 3.3; p, n = skin_at(a, EYE[1] + 0.03); d = Vector((math.sin(a), 0, math.cos(a)))
    L = random.uniform(0.2, 0.26); o = p + d * 0.004
    g.tube(PAINT(4, random.uniform(0.8, 1.1), 0.7), [o + Vector((0, 0.05, 0)) - d * 0.02, o, o + d * 0.012 + Vector((0, -L * 0.4, -0.01)), o + d * 0.03 + Vector((0, -L * 0.75, -0.03)), o + d * 0.035 + Vector((0, -L, -0.04))], [0.02, 0.026, 0.026, 0.02, 0.004], 6, flat=0.45)
done(g)
g = G('helm', 'head', True)
g.lathe(P1, [(0.11, -0.12), (0.12, 0.0), (0.115, 0.07), (0.08, 0.14), (0, 0.17)], 0, y, z + 0.01, 16, s=(0.95, 1, 1.12))
g.box(BLACK, 0, ey, ez + 0.045, 0.15, 0.018, 0.03); g.box(P2, 0, y + 0.17, z, 0.02, 0.06, 0.24, 0.008); g.box(P2, 0, y - 0.03, ez + 0.05, 0.02, 0.16, 0.02); done(g)
g = G('horns', 'head', True)
g.lathe(P1, [(0.115, 0.03), (0.11, 0.09), (0.07, 0.15), (0, 0.17)], 0, y, z, 16, s=(0.95, 1, 1.1), cap=False); g.torus(P2, 0, y + 0.035, z, 0.115, 0.012, 16, 4, s=(0.95, 1, 1.1))
for s in (-1, 1): g.tube(BONE, [(s * 0.1, y + 0.08, z), (s * 0.18, y + 0.1, z + 0.01), (s * 0.23, y + 0.18, z + 0.04), (s * 0.22, y + 0.28, z + 0.08)], [0.035, 0.03, 0.018, 0.002], 8)
done(g)
g = G('bullhorns', 'head', True)
for s in (-1, 1): g.tube(BONE, [(s * 0.07, y + 0.07, z), (s * 0.2, y + 0.08, z), (s * 0.28, y + 0.16, z + 0.06), (s * 0.27, y + 0.26, z + 0.14)], [0.04, 0.035, 0.02, 0.002], 8)
done(g)
g = G('wizardhat', 'head', True); g.kind = 2; g.on('head'); hz = ez - 0.078
g.stack[-1] = T(0, ey + 0.045, hz) @ R(-10, 0, 0)
g.lathe(C1, [(0.1, 0.0), (0.15, -0.004), (0.185, -0.022), (0.19, -0.015), (0.152, 0.006), (0.108, 0.02)], 0, 0, 0, 24, s=(0.95, 1, 1.08), cap=False)
g.tube(C1, [(0, -0.005, 0), (0, 0.1, -0.005), (0.005, 0.2, -0.02), (0.02, 0.29, -0.05), (0.05, 0.35, -0.11), (0.07, 0.36, -0.17)], [0.112, 0.092, 0.066, 0.04, 0.018, 0.003], 18, up=(0, 0, 1))
g.lathe(P2, [(0.113, 0.012), (0.108, 0.045)], 0, 0, 0, 18, cap=False); g.pop(); done(g)
g = G('hood', 'head', True)
g.lathe(C1, [(0.15, -0.16), (0.13, -0.05), (0.13, 0.05), (0.1, 0.13), (0, 0.17)], 0, y, z - 0.01, 16, ry=45, arc=270, cap=False, s=(1, 1, 1.15)); done(g)
g = G('ears', 'head', True)
for s in (-1, 1): g.tube(PAINT(1, 1, 0.6), [(s * 0.07, y, z), (s * 0.13, y + 0.04, z - 0.03), (s * 0.18, y + 0.1, z - 0.06)], [0.03, 0.02, 0.002], 6, flat=0.4)
done(g)
g = G('mohawk', 'head', True)
g.ext(C1, [(z + 0.1, y + 0.1), (z + 0.08, y + 0.24), (z, y + 0.27), (z - 0.1, y + 0.22), (z - 0.14, y + 0.1), (z - 0.12, y)], 0.03, axis='x', bev=0.008); done(g)
g = G('beanie', 'head', True)
g.lathe(C1, [(0.105, 0.03), (0.11, 0.07), (0.1, 0.12), (0.06, 0.17), (0, 0.18)], 0, y, z, 16, s=(0.95, 1, 1.12)); done(g)
g = G('cap', 'head', True)
g.lathe(C1, [(0.105, 0.04), (0.1, 0.1), (0.06, 0.15), (0, 0.16)], 0, y, z, 16, s=(0.95, 1, 1.1)); g.cyl(C1, 0, y + 0.05, z + 0.13, 0.09, 0.01, s=(1, 1, 0.8)); done(g)
g = G('beret', 'head', True); g.ball(C1, 0.02, y + 0.12, z, 0.13, (1, 0.35, 1), rz=-12); done(g)
g = G('bowtie', 'neck'); g.ext(RED, [(0, 0), (0.06, 0.03), (0.06, -0.03)], 0.02, 0, 1.5, 0.1); g.ext(RED, [(0, 0), (-0.06, -0.03), (-0.06, 0.03)], 0.02, 0, 1.5, 0.1); done(g)
g = G('tusks', 'head', True)
for s in (-1, 1): g.tube(BONE, [(s * 0.03, ey - 0.1, ez + 0.03), (s * 0.04, ey - 0.06, ez + 0.05), (s * 0.04, ey - 0.03, ez + 0.05)], [0.012, 0.009, 0.001], 6)
done(g)
g = G('wings', 'chest2'); g.mode = 2
from beast import Beast as _B
G.sheet, G.sweep = _B.sheet, _B.sweep
for s in (-1, 1):
    W1 = PAINT(1, 1, 0.8); root = Vector((s * 0.08, 1.38, -0.12)); el = Vector((s * 0.5, 1.9, -0.4)); tips = [Vector(t) for t in ((s * 1.15, 1.75, -0.55), (s * 1.05, 1.35, -0.55), (s * 0.8, 1.05, -0.5), (s * 0.45, 0.95, -0.4))]
    _B.sweep(g, W1, [(*root, 0.045), (*root.lerp(el, 0.5) + Vector((0, 0.08, 0)), 0.035), (*el, 0.03)], 8, 3)
    _B.spike(g, BONE, el, el + Vector((s * 0.05, 0.15, 0.05)), 0.025)
    for t in tips: _B.sweep(g, W1, [(*el, 0.02), (*el.lerp(t, 0.5), 0.013), (*t, 0.003)], 5, 2)
    _B.web(g, PAINT(1, 0.7, 0.8), el, tips + [Vector((s * 0.08, 1.1, -0.12))], 0.25, 0.03, 4, 4, (0, 0, -1))
done(g)
g = G('tail', 'hips'); g.mode = 2; g.tube(PAINT(1, 1, 0.6), [(0, 0.92, -0.1), (0, 0.7, -0.4), (0, 0.4, -0.7), (0, 0.25, -1.1)], [0.08, 0.06, 0.035, 0.005], 8); done(g)

# ---------------- full replacement bodies
def skull(g, mat=BONE, eye=glow('#ff2010', 0.8), teeth=BONE):
    g.on('head'); x, y, z = HC
    g.ball(mat, 0, y + 0.03, z - 0.005, 0.1, (0.85, 0.95, 1.08), 14, 10)
    g.hull(mat, [(y - 0.09, 0, z + 0.06, 0.04, 0.03), (y - 0.05, 0, z + 0.06, 0.06, 0.045), (y - 0.0, 0, z + 0.05, 0.075, 0.05)], 10, axis='y')
    for s in (-1, 1): g.ball(BLACK, s * 0.034, y - 0.005, z + 0.085, 0.026, (1, 0.9, 0.6), 8, 6); g.ball(eye, s * 0.034, y - 0.005, z + 0.098, 0.013, seg=8, rings=6)
    g.ball(BLACK, 0, y - 0.045, z + 0.105, 0.012, (0.8, 1.3, 0.5), 6, 4)
    g.tube(mat, [(-0.06, y - 0.04, z + 0.01), (-0.05, y - 0.12, z + 0.05), (0, y - 0.13, z + 0.1), (0.05, y - 0.12, z + 0.05), (0.06, y - 0.04, z + 0.01)], 0.012, 6)
    for i in range(8): a = (i - 3.5) * 0.25; g.box(teeth, 0.045 * math.sin(a), y - 0.1, z + 0.06 + 0.04 * math.cos(a), 0.009, 0.022, 0.01)
def bones(g, mat=BONE, limbs_only=False):
    if not limbs_only:
        g.on(spine_w); g.tube(mat, [(0, 0.9, -0.06), (0, 1.1, -0.07), (0, 1.3, -0.08), (0, 1.5, -0.04), (0, 1.6, -0.01)], 0.022, 6)
        g.on('chest2')
        for i in range(6):
            yy = 1.42 - i * 0.045; r = 0.11 + 0.03 * math.sin(i / 5 * 3)
            for s in (-1, 1): g.tube(mat, [(0, yy, -0.08), (s * r * 0.8, yy, -0.07), (s * r, yy - 0.03, 0.02), (s * r * 0.6, yy - 0.05, 0.1), (s * 0.01, yy - 0.05, 0.11)], 0.01, 5)
        g.box(mat, 0, 1.3, 0.11, 0.03, 0.18, 0.015)
        for s in (-1, 1): g.rod(mat, (0, 1.45, 0.06), (s * 0.2, 1.44, -0.02), 0.012, seg=5)
        g.on('hips'); g.lathe(mat, [(0.06, 0.86), (0.14, 0.95), (0.15, 1.0)], 0, 0, -0.02, 10, s=(1, 1, 0.6), cap=False)
    g.both('ua', lambda: (g.rod(mat, j('uaL'), j('faL'), 0.022, 0.018, 6), g.ball(mat, *j('uaL'), 0.035, seg=8, rings=6)))
    g.both('fa', lambda: (g.rod(mat, j('faL'), j('handL'), 0.014, 0.012, 5), g.rod(mat, j('faL') + [0, 0, 0.02], j('handL') + [0, 0, 0.025], 0.01, seg=5), g.ball(mat, *j('faL'), 0.028, seg=8, rings=6)))
    def hand():
        h = j('handL'); g.box(mat, h[0] + 0.05, h[1], h[2], 0.08, 0.02, 0.07, 0.005)
        for i in range(4): g.rod(mat, (h[0] + 0.09, h[1], h[2] - 0.03 + i * 0.02), (h[0] + 0.17, h[1] - 0.03, h[2] - 0.03 + i * 0.02), 0.007, seg=4)
    g.both('hand', hand)
    if not limbs_only:
        g.both('th', lambda: g.rod(mat, j('thL'), j('shL'), 0.028, 0.022, 6))
        g.both('sh', lambda: (g.rod(mat, j('shL'), j('ftL'), 0.022, 0.016, 6), g.ball(mat, *j('shL'), 0.035, seg=8, rings=6)))
        g.both('ft', lambda: g.box(mat, j('ftL')[0], 0.03, 0.04, 0.08, 0.05, 0.22, 0.015))
g = G('skeleton'); g.mode = 2; g.on('chest2'); skull(g, BONE, glow('#40c0ff', 0.8)); bones(g); done(g)
g = G('lich'); g.mode = 2; g.on('chest2'); skull(g, M('#8a7a60', 0.7), glow('#ff1008', 1.0), M('#ffffff', 0.1, 0.5, 0.15)); bones(g, M('#7a6a50', 0.7), True); done(g)

# ---------------- heads for bodies covered by a `hide` (js/gfx/rig.js)
from beast import Beast, spline
def sw(g, mat, path, seg=12, sub=3, up=(0, 1, 0), **k): return Beast.sweep(g, mat, path, seg, sub, up, **k)
def spk(g, mat, a, b, r, bend=(0, 0, 0), seg=6, flat=1.0, n=3): return Beast.spike(g, mat, a, b, r, bend, seg, flat, n)
def ell(g, mat, x, y, z, a, b, c, seg=14, rings=10, **k): return g.ball(mat, x, y, z, 1, (a, b, c), seg, rings, **k)
def H(dx, dy, dz): return (dx, y + dy, z + dz)
def grow(g, k, dz=0.0): g.stack[-1] = T(0, y - 0.1, z + dz) @ S(k) @ T(0, -(y - 0.1), -z)

SIL = M('#c4c8d0', 0.32, 0.65)
g = G('ultra', 'head', True); g.sharp = 70; grow(g, 1.08)
sw(g, SIL, [(*H(0, -0.17, -0.01), 0.05, 0.055), (*H(0, -0.12, 0.03), 0.06, 0.085), (*H(0, -0.05, 0.02), 0.08, 0.105), (*H(0, 0.03, 0.01), 0.088, 0.112), (*H(0, 0.09, 0.0), 0.075, 0.098), (*H(0, 0.135, -0.005), 0.035, 0.05), (*H(0, 0.145, -0.005), 0.005, 0.005)], 20, 3, up=(0, 0, 1))
for s in (-1, 1):
    ell(g, glow('#fff0b0', 0.7), *H(s * 0.038, 0.0, 0.108), 0.027, 0.036, 0.02, rz=-s * 18)
    ell(g, SIL, *H(s * 0.088, -0.01, 0.0), 0.015, 0.04, 0.03, 8, 6)
g.ext(SIL, [(z + 0.125, y + 0.02), (z + 0.11, y + 0.1), (z + 0.05, y + 0.165), (z - 0.04, y + 0.175), (z - 0.12, y + 0.1), (z - 0.11, y - 0.02), (z, y + 0.05)], 0.022, axis='x', bev=0.008, seg=2)
g.box(M('#50545c', 0.4, 0.6), *H(0, -0.085, 0.118), 0.04, 0.008, 0.01)
done(g)
g = G('timer', 'chest2'); rx, cz, rz = torso(1.34)
g.ball(glow('#40c0ff', 0.9), 0, 1.34, cz + rz + 0.012, 0.032, (1, 1, 0.6)); g.torus(SIL, 0, 1.34, cz + rz + 0.01, 0.036, 0.009, 16, 6, rx=90); done(g)

g = G('android', 'head', True); g.sharp = 70; D1, D2 = PAINT(1, 1, 0.3, 0.8), PAINT(2, 1, 0.3, 0.8)
sw(g, D1, [(*H(0, -0.17, -0.01), 0.045, 0.05), (*H(0, -0.12, 0.03), 0.055, 0.08), (*H(0, -0.04, 0.02), 0.08, 0.105), (*H(0, 0.04, 0.01), 0.088, 0.11), (*H(0, 0.1, 0.0), 0.07, 0.09), (*H(0, 0.14, 0.0), 0.01, 0.01)], 16, 3, up=(0, 0, 1), power=2.6)
g.lathe(BLACK, [(0.094, -0.03), (0.098, 0), (0.094, 0.03)], *H(0, 0.0, 0.015), 16, ry=-75, arc=150, s=(0.95, 1, 1.15), cap=False)
g.lathe(PAINT(3, 1, 0.3, 0, 0.8), [(0.1, -0.008), (0.1, 0.008)], *H(0, 0.0, 0.015), 16, ry=-65, arc=130, s=(0.95, 1, 1.15), cap=False)
for s in (-1, 1): g.cyl(D2, *H(s * 0.09, 0, 0), 0.035, 0.02, rz=90)
g.box(D2, *H(0, 0.13, -0.01), 0.03, 0.03, 0.16, 0.01); done(g)

SK, SK2 = PAINT(1, 1, 0.65), PAINT(1, 0.75, 0.65)
g = G('brute', 'head', True); g.sharp = 75; grow(g, 1.3, 0.04)  # troll
bm = sw(g, SK, [(*H(0, -0.2, -0.03), 0.1, 0.1), (*H(0, -0.1, 0.03), 0.13, 0.13), (*H(0, 0.0, 0.04), 0.14, 0.15), (*H(0, 0.09, 0.03), 0.12, 0.13), (*H(0, 0.15, 0.01), 0.05, 0.06)], 18, 3, up=(0, 0, 1)); g.displace(bm, 0.008, 25)
ell(g, SK2, *H(0, -0.11, 0.12), 0.13, 0.07, 0.1)  # underbite
ell(g, M('#200808', 0.6), *H(0, -0.065, 0.185), 0.09, 0.018, 0.03, 10, 6)
sw(g, SK2, [(*H(-0.12, 0.04, 0.13), 0.025), (*H(-0.05, 0.035, 0.185), 0.035), (*H(0, 0.02, 0.19), 0.03), (*H(0.05, 0.035, 0.185), 0.035), (*H(0.12, 0.04, 0.13), 0.025)], 8, 2)
sw(g, SK, [(*H(0, 0.02, 0.17), 0.03), (*H(0, -0.02, 0.25), 0.035), (*H(0, -0.06, 0.27), 0.03)], 8, 2)
for s in (-1, 1):
    ell(g, glow('#ffc020', 0.7), *H(s * 0.055, 0.0, 0.18), 0.018, 0.014, 0.012, 8, 6)
    spk(g, BONE, H(s * 0.07, -0.09, 0.19), H(s * 0.1, 0.02, 0.23), 0.022, (s * 0.02, 0, 0.01))
    spk(g, SK, H(s * 0.12, 0.0, 0.02), H(s * 0.27, 0.07, -0.06), 0.05, flat=0.4)
for i in range(5): spk(g, M('#2a2620', 0.9), H((i - 2) * 0.03, 0.13, 0.06 - abs(i - 2) * 0.03), H((i - 2) * 0.05, 0.2, -0.12), 0.03, (0, 0.04, 0))
done(g)

g = G('cyclops', 'head', True); g.sharp = 75; grow(g, 1.2, 0.02)
sw(g, SK, [(*H(0, -0.2, -0.03), 0.1, 0.1), (*H(0, -0.11, 0.03), 0.12, 0.13), (*H(0, 0.0, 0.03), 0.145, 0.155), (*H(0, 0.1, 0.02), 0.13, 0.14), (*H(0, 0.17, 0.0), 0.05, 0.06)], 20, 3, up=(0, 0, 1))
ell(g, M('#301810', 0.6), *H(0, 0.02, 0.15), 0.075, 0.06, 0.05)
ell(g, M('#d8ccb0', 0.2), *H(0, 0.02, 0.155), 0.06, 0.05, 0.05, 16, 12); ell(g, glow('#e09010', 0.35), *H(0, 0.02, 0.198), 0.028, 0.028, 0.012); ell(g, BLACK, *H(0, 0.02, 0.208), 0.012, 0.02, 0.006, 8, 6)
sw(g, SK2, [(*H(-0.1, 0.06, 0.14), 0.02), (*H(0, 0.085, 0.19), 0.032), (*H(0.1, 0.06, 0.14), 0.02)], 8, 3)
sw(g, SK2, [(*H(-0.08, -0.02, 0.15), 0.012), (*H(0, -0.04, 0.19), 0.018), (*H(0.08, -0.02, 0.15), 0.012)], 8, 3)
ell(g, M('#200808', 0.6), *H(0, -0.1, 0.16), 0.07, 0.022, 0.03, 10, 6)
for i in range(6): g.box(BONE, *H((i - 2.5) * 0.02, -0.092 - (i % 2) * 0.016, 0.185 - abs(i - 2.5) * 0.006), 0.014, 0.018, 0.01)
spk(g, BONE, H(0, 0.13, 0.08), H(0, 0.3, 0.16), 0.04, (0, 0, -0.03), 8, n=4)
for s in (-1, 1): spk(g, SK, H(s * 0.13, 0.0, 0.0), H(s * 0.22, 0.06, -0.04), 0.04, flat=0.4)
done(g)
g = G('kilt'); g.kind = 2; g.on(skirt_w); skirt(g, PAINT(2, 1, 0.9), 0.62, 1.0, 0.28, 0.215, 11, 0.02, 33, 5, cz=0.015)
g.surf(0); g.on('hips'); belt(g, LEATHER, BRONZE, 1.0, 0.05); done(g)

g = G('golem'); g.mode = 2; g.on('chest2'); ST, ST2 = PAINT(1, 1, 0.9), PAINT(1, 0.7, 0.9)
g.on('chest2'); g.rock(ST, 0, 1.36, 0.02, 0.2, (1.25, 0.8, 0.85), 1, 2, 0.25); g.rock(ST2, 0, 1.45, -0.1, 0.17, (1.3, 0.8, 0.8), 11, 2, 0.3)
g.ball(PAINT(3, 1, 0.3, 0, 0.8), 0, 1.34, 0.19, 0.05, seg=6, rings=4)
g.on('hips'); g.rock(ST2, 0, 0.98, 0, 0.17, (1.2, 0.6, 0.85), 2, 2, 0.25)
g.on('head'); g.rock(ST, 0, y - 0.01, z + 0.04, 0.13, (1, 1, 1.05), 3, 2, 0.2); g.box(ST2, 0, y + 0.04, z + 0.15, 0.2, 0.05, 0.08, 0.015); g.box(ST2, 0, y - 0.1, z + 0.12, 0.16, 0.07, 0.12, 0.02)
for s in (-1, 1): g.box(PAINT(3, 1, 0.3, 0, 0.9), s * 0.045, y, z + 0.175, 0.05, 0.02, 0.03, rz=s * 15)
g.both('ua', lambda: (g.rock(ST, 0.24, 1.47, -0.02, 0.15, (1.1, 0.9, 1), 4, 2, 0.3), g.rock(ST2, 0.4, 1.43, -0.02, 0.08, (1.4, 1, 1), 5), spk(g, ST2, (0.24, 1.55, -0.02), (0.3, 1.75, -0.06), 0.06, n=1, seg=5)))
g.both('fa', lambda: g.rock(ST, 0.63, 1.43, -0.02, 0.1, (1.5, 1, 1), 6, 2, 0.25)); g.both('hand', lambda: g.rock(ST2, 0.84, 1.42, -0.02, 0.11, seed=7))
g.both('th', lambda: g.rock(ST2, 0.12, 0.72, 0, 0.11, (1, 1.6, 1), 8)); g.both('sh', lambda: g.rock(ST, 0.12, 0.32, 0.0, 0.1, (1, 1.7, 1), 9)); g.both('ft', lambda: g.rock(ST2, 0.12, 0.06, 0.05, 0.11, (1, 0.6, 1.4), 10))
done(g)

g = G('minotaur', 'head', True); g.sharp = 75; grow(g, 1.2, 0.02); g.kind = 1; g.on('head'); F, F2 = M('#4a3020', 0.9), M('#6a4a38', 0.8)
sw(g, F, [(*H(0, -0.16, -0.04), 0.11, 0.11), (*H(0, -0.04, 0.0), 0.14, 0.14), (*H(0, 0.08, 0.0), 0.12, 0.12), (*H(0, 0.14, -0.01), 0.05, 0.05)], 16, 3, up=(0, 0, 1))
sw(g, F, [(*H(0, 0.02, 0.02), 0.12, 0.12), (*H(0, -0.02, 0.14), 0.095, 0.1), (*H(0, -0.07, 0.25), 0.075, 0.07), (*H(0, -0.09, 0.3), 0.06, 0.05)], 14, 3, power=2.5)
g.surf(0); ell(g, M('#2a1c18', 0.4), *H(0, -0.085, 0.3), 0.07, 0.05, 0.035)
for s in (-1, 1):
    ell(g, BLACK, *H(s * 0.03, -0.08, 0.33), 0.014, 0.012, 0.01, 6, 4)
    sw(g, BONE, [(*H(s * 0.09, 0.08, 0), 0.045), (*H(s * 0.22, 0.08, 0), 0.038), (*H(s * 0.31, 0.16, 0.06), 0.024), (*H(s * 0.3, 0.3, 0.14), 0.002)], 10, 4)
    ell(g, glow('#ff3010', 0.7), *H(s * 0.085, 0.02, 0.13), 0.018, 0.014, 0.016, 8, 6)
    sw(g, F, [(*H(s * 0.05, 0.05, 0.16), 0.015), (*H(s * 0.1, 0.05, 0.12), 0.022), (*H(s * 0.12, 0.04, 0.06), 0.015)], 6, 2)
    spk(g, F2, H(s * 0.12, 0.02, -0.02), H(s * 0.24, -0.02, -0.04), 0.035, flat=0.4)
g.torus(GOLD, *H(0, -0.14, 0.31), 0.03, 0.006, 12, 4, rx=90); done(g)

g = G('snout', 'head', True); g.sharp = 75; grow(g, 1.35); g.kind = 3; g.on('head'); K1 = PAINT(1, 1, 0.5)
sw(g, K1, [(*H(0, 0.0, -0.12), 0.06, 0.07), (*H(0, 0.01, 0.0), 0.105, 0.11), (*H(0, 0.0, 0.1), 0.085, 0.08), (*H(0, -0.03, 0.2), 0.055, 0.05), (*H(0, -0.04, 0.29), 0.035, 0.03)], 14, 3)
sw(g, PAINT(1, 0.8, 0.5), [(*H(0, -0.08, 0.0), 0.08, 0.04), (*H(0, -0.085, 0.15), 0.05, 0.025), (*H(0, -0.075, 0.26), 0.025, 0.015)], 10, 2)
sw(g, K1, [(*H(0, -0.18, -0.03), 0.06, 0.06), (*H(0, -0.05, -0.02), 0.08, 0.08)], 10, 1, up=(0, 0, 1))
g.surf(0)
for s in (-1, 1):
    ell(g, glow('#ffe020', 0.7), *H(s * 0.07, 0.03, 0.12), 0.02, 0.016, 0.02, 8, 6)
    sw(g, BONE, [(*H(s * 0.05, 0.08, 0.0), 0.025), (*H(s * 0.08, 0.14, -0.08), 0.016), (*H(s * 0.09, 0.17, -0.18), 0.002)], 6, 3)
    for i in range(3): g.rod(BONE, H(s * (0.05 - i * 0.008), -0.065, 0.15 + i * 0.045), H(s * (0.05 - i * 0.008), -0.09, 0.15 + i * 0.045), 0.007, 0.001, 4)
done(g)

# reference joints travel with the kit
ref = Model('__ref', ao=0, ground=False); ref.box(BLACK, 0, 0, 0, 0.01, 0.01, 0.01); ref.extra = {'J': m['J'], 'eye': m['eye'], 'fit': m['fit']}; OUTS.append(ref)
export(OUTS, 'kit/gear.bin')
