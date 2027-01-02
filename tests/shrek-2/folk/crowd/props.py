"""Things crowd members carry. Modelled about the grip: +Y up along the handle, +Z forward."""
from bake import *


def flat(col, slot=None, rough=0.7, metal=0.0, kind=C_CLOTH, emit=0.0, fn=None):
    c = lin(col)
    def paint(T, P, N):
        n = len(P); base = np.tile(c, (n, 1)); sl = np.full(n, SI[slot] if slot else 0)
        tone = 1 + 0.08 * fbm(P, 30, 2, 1)
        if fn: base, sl, tone = fn(P, N, base, sl, tone)
        d = sl > 0
        T.col = np.where(d[:, None], 0.5 * tone[:, None] * np.ones(3), base * tone[:, None])
        T.W[np.arange(n)[d], sl[d]] = 1
        T.rough[:] = rough; T.metal[:] = metal; T.kind[:] = kind; T.emit[:] = emit
    return paint


class Prop:
    def __init__(self, k=1.0): self.parts = []; self.k = k

    def add(self, m, paint, ref=None):
        m = m.copy(); m.v = m.v * self.k
        if m.n is None: m.normals()
        self.parts.append((m, paint, ref)); return self

    def rod(self, y0, y1, r, paint, seg=6, r1=None, x=0, z=0):
        r1 = r if r1 is None else r1
        return self.add(lathe([(0.001, y0), (r, y0), (r1, y1), (0.001, y1)], seg, c=(x, 0, z)), paint)

    def lathe(self, prof, paint, seg=10, c=(0, 0, 0), **kw): return self.add(lathe(prof, seg, c=c, **kw), paint)

    def ball(self, c, r, paint, seg=8, rings=5): return self.add(sphere(c, r, seg, rings), paint)

    def box(self, c, h, paint, rot=None):
        h = np.asarray(h, float); ms = []
        for ax in range(3):
            for sg in (-1, 1):
                u, v = (ax + 1) % 3, (ax + 2) % 3; G = np.zeros((2, 2, 3)); G[..., ax] = sg * h[ax]
                G[..., u] = [[-h[u], h[u]]] * 2; G[..., v] = [[-h[v]] * 2, [h[v]] * 2]; ms.append(grid(G, flip=sg < 0))
        return self.add(merge(ms).xform(t=c, rot=rot), paint)

    def sheet(self, G, paint): return self.add(grid(np.asarray(G, float)), paint)

    @property
    def low(self): return min(m.v[:, 1].min() for m, _, _ in self.parts)

    def pieces(self, bone, at, dens=0.8, R=None):
        out = []
        for m, paint, ref in self.parts:
            lo = m.copy(); lo.a = {}
            if R is not None: lo.xform(rot=R)
            lo.v = lo.v + at; lo.w = np.zeros((len(lo.v), NB)); lo.w[:, BI[bone]] = 1
            off, Rm = np.asarray(at), R
            def wrapped(T, P, N, paint=paint, off=off, Rm=Rm):
                Q = P - off
                if Rm is not None: Q = Q @ Rm; N = N @ Rm
                paint(T, Q / self.k, N)
            out.append(Piece(lo, None, None, 0, dens, dict(paint=wrapped, refs=ref or {SI['a']: lin('#8a3a3a'), SI['b']: lin('#c8b890'), SI['c']: lin('#4a5a7a')}, prop=True)))
        return out


WOOD = flat('#6a4a2e', rough=0.7, fn=lambda P, N, b, s, t: (b, s, 1 + 0.15 * fbm(P * [4, 0.3, 4], 20, 2, 3)))
IRON = flat('#9a9ea6', rough=0.35, metal=1, kind=C_METAL)
GOLD = flat('#c8a048', rough=0.3, metal=1, kind=C_METAL)
WICKER = flat('#a07a48', rough=0.9, fn=lambda P, N, b, s, t: (b, s, 0.85 + 0.25 * (np.sin(P[:, 1] * 260) * np.sin(np.arctan2(P[:, 0], P[:, 2]) * 14) > 0)))


def stripes(n, s1='a', s2='b', axis='ang'):
    def fn(P, N, b, s, t):
        v = (np.arctan2(P[:, 0], P[:, 2]) / np.pi * 0.5 + 0.5) * n if axis == 'ang' else P[:, {'x': 0, 'y': 1, 'z': 2}[axis]] * n
        return b, np.where((np.floor(v) % 2) == 0, SI[s1], SI[s2]), t
    return flat('#888888', fn=fn)


def pennant(k=1):
    p = Prop(k); p.rod(-0.12, 0.55, 0.008, WOOD, 5); p.ball((0, 0.56, 0), 0.016, GOLD, 6, 4)
    G = [[(-0.3 * u, 0.56 - v * 0.22 * (1 - u) - 0.11 * u, -0.16 * u + 0.025 * math.sin(u * 7)) for u in np.linspace(0, 1, 6)] for v in (0, 0.5, 1)]
    return p.sheet(G, stripes(9, 'a', 'b', 'y'))


def banner(k=1):
    p = Prop(k); p.rod(-0.9, 1.3, 0.016, WOOD, 6); p.ball((0, 1.33, 0), 0.035, GOLD, 6, 4)
    G = [[(-0.5 * u * (1 - 0.25 * (1 - abs(v * 2 - 1)) * u), 1.26 - v * 0.5, -0.3 * u + 0.04 * math.sin(u * 6)) for u in np.linspace(0, 1, 6)] for v in (0, 0.5, 1)]
    def fn(P, N, b, s, t):
        d = np.abs(P[:, 1] - 1.01) + np.abs(P[:, 0] + 0.2) * 1.15
        return b, np.where(d < 0.13, SI['b'], SI['a']), t
    return p.sheet(G, flat('#888888', fn=fn))


def spear(k=1):
    p = Prop(k); p.rod(-1.0, 1.25, 0.017, WOOD, 6)
    p.lathe([(0.02, 1.22), (0.026, 1.27), (0.045, 1.36), (0.001, 1.58)], IRON, 6, s=(1, 1, 0.35))
    return p.lathe([(0.05, 1.12), (0.025, 1.22)], flat('#a02020'), 6)


def pitchfork(k=1):
    p = Prop(k); p.rod(-0.9, 0.75, 0.017, WOOD, 6); p.box((0, 0.76, 0), (0.09, 0.012, 0.012), IRON)
    for x in (-0.08, 0, 0.08): p.rod(0.76, 1.02, 0.009, IRON, 4, 0.002, x=x)
    return p


def torch(k=1):
    p = Prop(k); p.rod(-0.2, 0.4, 0.018, WOOD, 6, 0.03); p.lathe([(0.03, 0.32), (0.045, 0.36), (0.04, 0.44), (0.001, 0.45)], flat('#3a2a20'), 6)
    return p.lathe([(0.03, 0.43), (0.05, 0.5), (0.03, 0.58), (0.001, 0.68)], flat('#ff8a20', emit=1.0), 6)


def tankard(k=1):
    p = Prop(k); c = (0.0, 0, 0.07)
    p.lathe([(0.001, -0.07), (0.05, -0.07), (0.045, 0.08), (0.04, 0.08), (0.001, 0.06)], flat('#7a5a38', fn=lambda P, N, b, s, t: (np.where(((np.abs(P[:, 1] + 0.04) < 0.01) | (np.abs(P[:, 1] - 0.05) < 0.01))[:, None], lin('#55585c'), b), s, t)), 10, c=c)
    return p.ball((0, 0.08, 0.07), (0.045, 0.02, 0.045), flat('#e8e0c8'), 8, 3)


def goblet(k=1):
    return Prop(k).lathe([(0.001, -0.09), (0.035, -0.09), (0.008, -0.07), (0.008, 0.0), (0.035, 0.03), (0.04, 0.09), (0.034, 0.09), (0.001, 0.07)], GOLD, 8)


def fan(k=1):
    p = Prop(k); a = np.linspace(-1.1, 1.1, 9)
    G = [[(math.sin(t) * r, 0.02 + math.cos(t) * r, 0.006 * (i % 2)) for i, t in enumerate(a)] for r in (0.02, 0.1, 0.2)]
    def fn(P, N, b, s, t):
        r = np.hypot(P[:, 0], P[:, 1] - 0.02); return b, np.where(r > 0.17, SI['b'], SI['c']), 0.9 + 0.15 * np.sin(np.arctan2(P[:, 0], P[:, 1]) * 24)
    return p.sheet(G, flat('#888888', fn=fn, rough=0.5))


def bouquet(k=1):
    p = Prop(k); p.rod(-0.08, 0.1, 0.015, flat('#4a6a30'), 5, 0.04)
    for i, (x, y, z) in enumerate(((0, 0.16, 0), (0.05, 0.13, 0.02), (-0.05, 0.13, 0.01), (0.01, 0.13, -0.05), (0, 0.12, 0.05))):
        p.ball((x, y, z), 0.04, flat(['#d84a5a', '#f0d060', '#f0e8e0', '#e88aa0', '#f0d060'][i]), 6, 4)
    return p


def kerchief(k=1):
    p = Prop(k)
    G = [[(-u * 0.16 * (1 - 0.3 * v), 0.02 + v * 0.22, -u * 0.08 + 0.03 * math.sin(v * 5 + u * 3)) for u in np.linspace(0, 1, 4)] for v in np.linspace(0, 1, 4)]
    return p.sheet(G, flat('#888888', 'b'))


def parasol(k=1):
    p = Prop(k); p.rod(-0.1, 0.95, 0.009, WOOD, 5)
    p.lathe([(0.5, 0.72), (0.42, 0.82), (0.25, 0.92), (0.001, 0.97)], stripes(10, 'c', 'b'), 10)
    return p.lathe([(0.5, 0.68), (0.5, 0.72)], flat('#888888', 'b'), 10)


def cane(k=1):
    p = Prop(k); p.rod(-0.85, 0.05, 0.012, flat('#2e2018', rough=0.4), 5, 0.014); return p.ball((0, 0.07, 0), 0.025, GOLD, 6, 4)


def basket(k=1):
    p = Prop(k); c = (0.1, -0.2, 0.02)
    p.lathe([(0.001, 0), (0.11, 0), (0.15, 0.14), (0.155, 0.16), (0.14, 0.16), (0.001, 0.12)], WICKER, 10, c=c)
    a = np.linspace(0, np.pi, 7); P = np.stack([np.full(7, c[0]), c[1] + 0.15 + np.sin(a) * 0.14, c[2] + np.cos(a) * 0.14], 1)
    p.add(sweep(P, 0.01, 4, cap=(False, False)), WICKER)
    for i, (x, z) in enumerate(((0.05, 0.04), (-0.04, 0.05), (0, -0.06), (0.06, -0.05))):
        p.ball((c[0] + x, c[1] + 0.15, c[2] + z), 0.045, flat(['#b8302a', '#d8a030', '#7aa040', '#b8302a'][i], rough=0.4), 6, 4)
    return p


def crate(k=1):
    p = Prop(k)
    planks = flat('#8a6a44', rough=0.85, fn=lambda P, N, b, s, t: (b, s, t * (0.7 + 0.3 * (np.abs(((P[:, 1] + 0.5) * 12) % 1 - 0.5) < 0.44))))
    return p.box((0, 0, 0), (0.2, 0.13, 0.14), planks)


def bottles(k=1):
    p = crate(k)
    for i, x in enumerate((-0.12, -0.04, 0.04, 0.12)):
        for z in (-0.06, 0.06):
            col = ['#60e080', '#e060c0', '#60b0f0', '#f0c040'][(i + (z > 0)) % 4]
            p.lathe([(0.03, 0.12), (0.035, 0.17), (0.012, 0.21), (0.012, 0.25), (0.001, 0.25)], flat(col, rough=0.2, emit=0.6), 6, c=(x, 0, z))
    return p


def flask(k=1):
    return Prop(k).lathe([(0.001, -0.08), (0.06, -0.07), (0.065, -0.02), (0.02, 0.05), (0.02, 0.11), (0.001, 0.11)], flat('#50c878', rough=0.2, emit=0.8), 8)


def ladle(k=1):
    """Long paddle hooked over the rim of a vat taller than its user. The shaft leans forward in use."""
    p = Prop(k); lean = math.atan2(0.3, 1.0); R = rot_axis((1, 0, 0), -lean)
    W = lambda up, fw: R @ np.array([0, up, fw])
    p.rod(-0.5, 0.95, 0.03, WOOD, 6)
    top = R.T @ np.array([0, 0.9, 0])
    path = [W(top[1] + u, top[2] + f) for u, f in ((0, 0), (0.2, 0.08), (0.32, 0.25), (0.32, 0.5), (0.15, 0.75), (-0.4, 1.0))]
    p.add(sweep(np.array(path), 0.032, 5, cap=(False, False)), WOOD)
    p.box(W(top[1] - 0.52, top[2] + 1.05), (0.11, 0.18, 0.02), WOOD, rot=R @ rot_axis((1, 0, 0), -0.42))
    return p


def mallet(k=1):
    p = Prop(k); p.rod(-0.08, 0.3, 0.015, WOOD, 5); return p.box((0, 0.32, 0), (0.04, 0.045, 0.09), IRON)


def sack(k=1):
    return Prop(k).ball((0, 0, 0), (0.22, 0.16, 0.16), flat('#a89878', rough=0.95), 8, 6)


def bread(k=1):
    p = Prop(k); p.lathe([(0.001, -0.1), (0.16, -0.1), (0.2, 0.02), (0.001, 0.0)], WICKER, 10)
    for x in (-0.08, 0.0, 0.08): p.ball((x, 0.04, 0), (0.045, 0.05, 0.14), flat('#b8803a'), 6, 4)
    return p


def scroll(k=1):
    return Prop(k).rod(-0.12, 0.16, 0.025, flat('#d8c8a0', fn=lambda P, N, b, s, t: (b, np.where(np.abs(P[:, 1] - 0.02) < 0.015, SI['a'], 0), t)), 6)


def broom(k=1):
    p = Prop(k); p.rod(-0.62, 0.6, 0.018, WOOD, 5); return p.lathe([(0.15, -0.86), (0.05, -0.6), (0.02, -0.58)], flat('#b89a58', rough=0.9), 6, s=(1, 1, 0.5))


def balloons(k=1):
    p = Prop(k)
    for i, (x, y, z, c) in enumerate(((0, 1.0, 0, '#d83a4a'), (0.16, 0.88, 0.05, '#e8b830'), (-0.15, 0.9, -0.04, '#3a7ad0'))):
        p.add(sweep(np.array([(0, 0, 0), (x, y - 0.14, z)]), 0.004, 3, cap=(False, False)), flat('#e0e0e0'))
        p.ball((x, y, z), (0.13, 0.16, 0.13), flat(c, rough=0.25, kind=C_SHINE), 8, 6)
    return p


def sign(k=1):
    p = Prop(k); p.rod(-0.15, 0.5, 0.012, WOOD, 5)
    def fn(P, N, b, s, t):
        x, y = P[:, 0] / 0.09, (P[:, 1] - 0.6) / 0.09
        heart = ((x * x + (y * 1.1 - np.sqrt(np.abs(x)) * 0.6) ** 2) < 1.0)
        return np.where(heart[:, None], lin('#c8283a'), b), s, t
    return p.box((0, 0.6, 0), (0.2, 0.14, 0.01), flat('#e4d8bc', fn=fn))


def tray(k=1):
    p = Prop(k); p.lathe([(0.001, 0.02), (0.2, 0.02), (0.22, 0.04), (0.001, 0.035)], IRON, 10)
    for a in (0, 2.1, 4.2): p.lathe([(0.008, 0.04), (0.008, 0.1), (0.03, 0.13), (0.035, 0.19), (0.001, 0.17)], GOLD, 6, c=(0.1 * math.cos(a), 0, 0.1 * math.sin(a)))
    return p


PROPS = dict(broom=(broom, 'stir'), balloons=(balloons, 'flag'), sign=(sign, 'flag'), tray=(tray, 'tray'), ladle=(ladle, 'ladle'), pennant=(pennant, 'flag'), banner=(banner, 'pole'), spear=(spear, 'pole'), pitchfork=(pitchfork, 'pole'), torch=(torch, 'flag'), tankard=(tankard, 'cup'), goblet=(goblet, 'cup'),
             fan=(fan, 'fan'), bouquet=(bouquet, 'flag'), kerchief=(kerchief, 'flag'), parasol=(parasol, 'parasol'), cane=(cane, 'cane'), basket=(basket, 'basket'),
             crate=(crate, 'load'), bottles=(bottles, 'load'), flask=(flask, 'cup'), mallet=(mallet, 'hammer'), sack=(sack, 'load'), bread=(bread, 'load'), scroll=(scroll, 'flag'))
