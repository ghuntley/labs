"""Low-poly people for instanced crowds: a few silhouettes on one 13-bone skeleton."""
import numpy as np
from geo import *
from garment import *
from tailor import *
from coats import coords, torso_pts
from pieces import top, legs
from rig import *
import shape

CB = ['hips', 'chest', 'head', 'upperArmL', 'foreArmL', 'upperArmR', 'foreArmR', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR']
CP = [-1, 0, 1, 1, 3, 1, 5, 0, 7, 8, 0, 10, 11]
# colour regions: 0 skin, 1 top, 2 legs, 3 hair, 4 shoes, 5 shirt/accent, 6 dark (eyes, tie)
SKIN, TOP, LEGS, HAIR, SHOE, ACC, DARK = range(7)


def cmap(n):
    for i, c in enumerate(CB):
        if n == c: return i
    if n in ('spine',): return 0
    if n in ('upperChest', 'shoulderL', 'shoulderR', 'neck'): return 1
    if n in ('jaw', 'eyeL', 'eyeR'): return 2
    s = n[-1]
    if n.startswith('toe'): return CB.index('foot' + s)
    return CB.index('foreArm' + s)


MAP = np.array([cmap(n) for n in BONES[:NCANON]])


def reduce_w(W):
    W = canon_w(W); o = np.zeros((len(W), len(CB)))
    for i in range(NCANON): o[:, MAP[i]] += W[:, i]
    # share the spine between hips and chest
    sp = W[:, BI['spine']]; o[:, 0] -= sp * 0.5; o[:, 1] += sp * 0.5
    return o


class Mesh:
    def __init__(self): self.P, self.N, self.J, self.W, self.R, self.T, self.n = [], [], [], [], [], [], 0

    def add(self, V, T, W, region, shade=None, tris=None):
        if tris and len(T) > tris:
            T = simplify(V, T, tris, flags=['Permissive'] if tris < 400 else [])
        u, T = submesh(T); V, W = V[u], W[u]
        reg = np.broadcast_to(region, (len(u),)) if np.ndim(region) == 0 else region[u]
        sh = np.ones(len(u)) if shade is None else shade[u]
        o = np.argsort(-W, 1)[:, :2]; w = np.take_along_axis(W, o, 1); w = w / w.sum(1, keepdims=True)
        self.P.append(V); self.N.append(vnormals(V, T)); self.J.append(o); self.W.append(w[:, 0]); self.R.append(np.stack([reg, sh], 1)); self.T.append(T + self.n); self.n += len(u)


def person(F, kind, hair='short', sleeve=1.95, skirt_len=None, coat=False, bag=False, tris=1.0):
    b = F.b; M = Mesh()
    toT = lambda V, W: shape.to_t(F.bd, V, canon_w(W))
    Wf = reduce_w(F.Wh)
    T = lambda n: int(n * tris)
    # head
    H = gnm.head(); hv = np.full((b.n, 3), -9.0); hv[b.hm] = H.V
    hk = b.ishead & b.B.g('skin_exterior')
    hT = b.skinT[hk[b.skinT].all(1)]
    from skin import hairline
    hl = hairline(hv)
    reg = np.full(b.n, SKIN)
    if hair != 'bald': reg[hl > 0.004] = HAIR
    V = F.V.copy(); N = F.N
    if hair != 'bald': V = V + N * (ss(0.0, 0.03, hl) * (0.012 if hair == 'short' else 0.018) * hk)[:, None]
    # face shading: eyes, brows, mouth
    x, y, z = np.abs(hv[:, 0]), hv[:, 1], hv[:, 2]
    sh = np.ones(b.n)
    sh -= 0.6 * np.exp(-(((x - 0.031) / 0.014) ** 2 + ((y - 0.303) / 0.007) ** 2)) * (z > 0.08)
    sh -= 0.5 * np.exp(-(((x - 0.033) / 0.02) ** 2 + ((y - 0.322) / 0.005) ** 2)) * (z > 0.08)
    sh -= 0.35 * np.exp(-((x / 0.022) ** 2 + ((y - 0.232) / 0.006) ** 2)) * (z > 0.1)
    M.add(V, hT, Wf, reg, sh, T(420))
    if hair in ('long', 'bob'):
        c = F.V[b.hm][H.g('skin_exterior')].mean(0); L = 0.30 if hair == 'long' else 0.16
        a = np.linspace(1.0, 2 * np.pi - 1.0, 12); v = np.linspace(0, 1, 6)
        A, Vv = np.meshgrid(a, v); r = 0.085 + 0.02 * np.sin(np.minimum(Vv * 2, 1) * 1.57)
        P = np.stack([c[0] + r * np.sin(A) * 0.95, c[1] + 0.07 - Vv * (L + 0.07), c[2] - 0.02 + r * np.cos(A) * 1.1 - Vv * 0.02], -1)
        g = orient(grid(P), c); W = np.zeros((len(g.V), len(CB))); W[:, 2] = 1 - g.va['gv'] * 0.5; W[:, 1] = g.va['gv'] * 0.5
        M.add(g.V, g.T, W, HAIR)
    if hair == 'bun':
        c = F.V[b.hm][H.g('skin_exterior')].mean(0); g = ellipsoid(c + [0, 0.07, -0.1], np.array([0.045, 0.045, 0.04]), 8, 6)
        W = np.zeros((len(g.V), len(CB))); W[:, 2] = 1; M.add(g.V, g.T, W, HAIR)
    if hair == 'cap':
        c = F.V[b.hm][H.g('skin_exterior')].mean(0)
        g = ellipsoid(c + [0, 0.075, -0.005], np.array([0.095, 0.075, 0.11]), 12, 6); g = g.sub(g.V[g.T].mean(1)[:, 1] > c[1] + 0.06)
        g = g + rbox(c + [0, 0.07, 0.13], [0.15, 0.012, 0.09], 0.005, 1)
        W = np.zeros((len(g.V), len(CB))); W[:, 2] = 1; M.add(g.V, g.T, W, ACC)

    def put(g, region, n, shade=None):
        M.add(toT(g.V, g.W), g.T, reduce_w(g.W), region, shade, T(n))

    # exposed skin: hands, forearms, legs
    C = F.C
    def skin(mask, n):
        k = mask[F.mT].all(1); M.add(toT(F.mV, F.Wh[F.mid]), F.mT[k], Wf[F.mid], SKIN, None, T(n))
    hand = (wsum(b.W, HAND['L'] + HAND['R']) > 0.3) & b.skin
    M.add(toT(F.V, F.Wh), b.skinT[hand[b.skinT].all(1)], Wf, SKIN, None, T(120))
    if sleeve < 1.9: skin((C['arm'] > 0.4) & (C['ta'] > max(sleeve, 0) - 0.1), 160)

    suit = kind == 'suit'
    up = top(F, 0.86 if suit else 0.95, sleeve, 0.016 if suit or coat else 0.01, 1.0, 0.5, 0, 0, 1500, front=0.01, v=0.16 if suit else 0.0)
    put(up, TOP, 420)
    if suit:
        fr = top(F, 1.25, 0.0, 0.006, 0, 0, 0, 0, 600, front=0.0, field=lambda C: np.minimum(0.07 - C['ax'], C['z'] - 0.02))
        put(fr, ACC, 60)
        S = surf(fr); ys = np.linspace(F.nk['c'][1] - 0.04, F.y(1.33), 5); P, _ = on_surface(S, np.stack([0 * ys, ys], 1), 0.006)
        w = np.linspace(0.012, 0.025, 5)[:, None]
        g = grid(np.stack([P - [1, 0, 0] * w, P + [1, 0, 0] * w], 1)); g.W = F.weights(g.V); put(g, DARK, 20)
    if skirt_len is None:
        lg = legs(F, 1.0, 1.97, 0.014, 0.9, 0.05, 0.3, 0, 0, 1500); put(lg, LEGS, 360)
    else:
        skin((C['leg'] > 0.5) & (C['y'] < F.y(skirt_len) + 0.08) & (C['y'] > 0.08), 200)
    if skirt_len is not None or coat:
        bot = skirt_len if skirt_len is not None else 0.45
        sk, cl = skirt(F, 1.02 if not coat else 0.95, bot, 0.02 if not coat else 0.035, 0.05 if not coat else 0.08, gap=0.25 if coat else 0, gap_top=0.05 if coat else 0, rows=6, cols=18, thick=0, famp=0.01)
        W = np.zeros((len(sk.V), NBONE)); t = ss(0, 0.8, sk.va['gv']) * 0.7; l = np.clip(0.5 + sk.V[:, 0] / 0.2, 0, 1)
        W[:, BI['thighL']] = t * l; W[:, BI['thighR']] = t * (1 - l); W[:, 0] = 1 - t; sk.W = W
        put(sk, TOP if coat or kind == 'dress' else LEGS, 300)
    # shoes
    for s in 'LR':
        a, t = F.J['foot' + s], F.J['toe' + s]; c = (a + t) / 2; c[1] = 0.05; c[2] += 0.01
        g = rbox(c, [0.105, 0.1, 0.27], 0.035, 1); g.V[:, 1] -= np.maximum(g.V[:, 2] - c[2], 0) * 0.25 * (g.V[:, 1] > 0.05)
        W = np.zeros((len(g.V), NBONE)); W[:, BI['foot' + s]] = 1; g.W = W; put(g, SHOE, 100)
    if bag:
        p = F.bd['JT']['handR'] + [-0.1, 0, 0]
        g = rbox(p + [-0.17, 0, 0], [0.3, 0.09, 0.4], 0.02, 1); W = np.zeros((len(g.V), len(CB))); W[:, 6] = 1; M.add(g.V, g.T, W, SHOE)
    J = np.array([F.bd['JT'][n] for n in CB])
    return M, J


VARIANTS = {
    'suit_m': ('m_avg', dict(kind='suit')),
    'suit_bag': ('m_avg', dict(kind='suit', bag=True, hair='bald')),
    'suit_f': ('f_lean', dict(kind='suit', hair='bob', skirt_len=0.5)),
    'coat_m': ('m_avg', dict(kind='coat', coat=True)),
    'coat_f': ('f_lean', dict(kind='coat', coat=True, hair='long')),
    'casual_m': ('m_avg', dict(kind='casual', sleeve=0.6)),
    'casual_f': ('f_lean', dict(kind='casual', sleeve=0.5, hair='bun')),
    'dress_f': ('f_lean', dict(kind='dress', sleeve=0.0, hair='long', skirt_len=0.62)),
    'tank_m': ('m_avg', dict(kind='casual', sleeve=0.0, hair='cap')),
}


def main():
    pk = Pack(bones=CB, parents=CP, variants={})
    for name, (body, kw) in VARIANTS.items():
        F = form(body); M, J = person(F, **kw)
        P = np.concatenate(M.P); N = np.concatenate(M.N); Jx = np.concatenate(M.J); W = np.concatenate(M.W); R = np.concatenate(M.R); T = np.concatenate(M.T)
        pk.meta['variants'][name] = dict(j=r4(J, 3), h=F.h, pos=pk.add(np.round(P * 8000), 'i2', 3), nrm=pk.add(np.round(N * 127), 'i1'),
                                         skin=pk.add(np.stack([Jx[:, 0], Jx[:, 1], np.round(W * 255), R[:, 0]], 1), 'u1'), shade=pk.add(np.round(np.clip(R[:, 1], 0, 1) * 255), 'u1'),
                                         tri=pk.add(T, 'u2', 1))
        print(name, len(T))
    pk.save('crowd.bin')


if __name__ == '__main__': main()
