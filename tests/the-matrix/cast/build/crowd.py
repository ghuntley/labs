"""Low-poly people for instanced crowds: a few silhouettes on one 13-bone skeleton."""
import numpy as np
from geo import *
from garment import *
from tailor import *
from coats import coords, torso_pts
from pieces import top, legs, slim, tuck
from rig import *
import shape

CB = ['hips', 'chest', 'head', 'upperArmL', 'foreArmL', 'upperArmR', 'foreArmR', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR']
CP = [-1, 0, 1, 1, 3, 1, 5, 0, 7, 8, 0, 10, 11]
# colour regions
SKIN, TOP, LEGS, HAIR, SHOE, ACC, TIE, BAG, STOCKING, BLOUSE = range(10)  # the last two vary per person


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
    def __init__(self): self.P, self.N, self.J, self.W, self.R, self.T, self.n = [], [], [], [], [], [], 0; self.opt = 0

    def add(self, V, T, W, region, shade=None, tris=None):
        if tris and len(T) > tris:
            if np.ndim(region): T = simplify(V, T, tris, (region[:, None] / 8.0), [0.05])
            else: T = simplify(V, T, tris, flags=['Permissive'] if tris < 400 else [])
        u, T = submesh(T); V, W = V[u], W[u]
        reg = np.broadcast_to(region, (len(u),)) if np.ndim(region) == 0 else region[u]
        sh = np.ones(len(u)) if shade is None else shade[u]
        N = vnormals(V, T)
        if len(np.unique(reg)) > 1:  # crisp region borders
            tr = reg[T]; tr = np.where(tr[:, 1] == tr[:, 2], tr[:, 1], tr[:, 0])
            key = T * 16 + tr[:, None]; kk, inv = np.unique(key, return_inverse=True)
            T = inv.reshape(-1, 3); src = kk // 16; reg = kk % 16; V, W, sh, N = V[src], W[src], sh[src], N[src]
        o = np.argsort(-W, 1)[:, :2]; w = np.take_along_axis(W, o, 1); w = w / np.maximum(w.sum(1, keepdims=True), 1e-6)
        self.P.append(V); self.N.append(N); self.J.append(o); self.W.append(w[:, 0]); self.R.append(np.stack([reg + 16 * self.opt, sh], 1)); self.T.append(T + self.n); self.n += len(V)


def rigid(g, b):
    W = np.zeros((len(g.V), len(CB))); W[:, b] = 1; return W


def person(F, kind, hair='short', sleeve=1.95, skirt_len=None, coat=False, bag=False, tris=1.0, tie=True, hat=None, scarf=False, open_=False, vest=False, apron=False, hem=None, tights=False, neck=None, alts=()):
    b = F.b; M = Mesh()
    toT = lambda V, W: shape.to_t(F.bd, V, canon_w(W))
    Wf = reduce_w(F.Wh)
    T = lambda n: int(n * tris)
    # head
    H = gnm.head(); hv = np.full((b.n, 3), -9.0); hv[b.hm] = H.V
    hk = b.ishead & b.B.g('skin_exterior')
    hT = b.skinT[hk[b.skinT].all(1)]
    from skin import hairline
    hl = hairline(hv, 0.03 if hair == 'thin' else 0.0)
    reg = np.full(b.n, SKIN)
    if hair != 'bald': reg[hl > 0.004] = HAIR
    if hair == 'thin': reg[(hv[:, 1] > 0.35)] = SKIN
    V = F.V.copy(); N = F.N
    vol = {'short': 0.012, 'full': 0.022, 'thin': 0.006, 'curly': 0.035, 'crop': 0.005}.get(hair, 0.016)
    if hair != 'bald': V = V + N * (ss(0.0, 0.03, hl) * vol * (reg == HAIR) * hk)[:, None]
    # face shading: eyes, brows, mouth
    x, y, z = np.abs(hv[:, 0]), hv[:, 1], hv[:, 2]
    sh = np.ones(b.n)
    sh -= 0.6 * np.exp(-(((x - 0.031) / 0.016) ** 2 + ((y - 0.303) / 0.010) ** 2)) * (z > 0.08)
    sh -= 0.5 * np.exp(-(((x - 0.033) / 0.022) ** 2 + ((y - 0.322) / 0.007) ** 2)) * (z > 0.08)
    sh -= 0.35 * np.exp(-((x / 0.022) ** 2 + ((y - 0.232) / 0.008) ** 2)) * (z > 0.1)
    sh -= 0.2 * ss(0.22, 0.17, y) * hk
    M.add(V, hT, Wf, reg, sh, T(420))
    HV = F.V[b.hm][H.g('skin_exterior')]; c = HV.mean(0); top_y = HV[:, 1].max(); hw = np.percentile(np.abs(HV[:, 0]), 97)
    hc = np.array([0, top_y - 0.11, c[2] - 0.01])
    def hairdo(hair):
        if hair in ('long', 'bob', 'shoulder'):
          L = {'long': 0.32, 'bob': 0.13, 'shoulder': 0.22}[hair]
          a = np.linspace(1.05, 2 * np.pi - 1.05, 13); v = np.linspace(0, 1, 7)
          A, Vv = np.meshgrid(a, v); r = (hw * 0.95 + 0.01 + 0.012 * np.sin(np.minimum(Vv * 2.2, 1) * 1.57)) * (0.75 + 0.25 * ss(0, 0.3, Vv)) - (0.012 * Vv ** 3 if hair == 'bob' else -0.01 * Vv)
          P = np.stack([r * np.sin(A), hc[1] + 0.08 - Vv * (L + 0.08), hc[2] - 0.01 + r * np.cos(A) * 1.12 - Vv * (0.05 if L > 0.2 else 0.01)], -1)
          g = orient(grid(P), hc); W = np.zeros((len(g.V), len(CB))); k = g.va['gv'] * (0.6 if L > 0.2 else 0.1); W[:, 2] = 1 - k; W[:, 1] = k
          M.add(g.V, g.T, W, HAIR, 1 - 0.3 * g.va['gv'])
        if hair == 'bun':
          g = ellipsoid(hc + [0, 0.05, -0.11], np.array([0.045, 0.045, 0.04]), 8, 6); M.add(g.V, g.T, rigid(g, 2), HAIR)
        if hair == 'pony':
          g = tube(spline([hc + [0, 0.03, -0.09], hc + [0, 0.0, -0.14], hc + [0, -0.12, -0.14], hc + [0, -0.2, -0.12]], 6), np.linspace(0.03, 0.012, 6), 6)
          M.add(g.V, g.T, rigid(g, 2), HAIR)
    if alts:  # each person wears one of these
        for i, h_ in enumerate((hair, *alts)): M.opt = i + 1; hairdo(h_)
        M.opt = 0
    else: hairdo(hair)
    if hat == 'cap':
        g = ellipsoid(hc + [0, 0.05, 0.0], np.array([hw + 0.018, 0.085, 0.115]), 12, 7); g = g.sub(g.V[g.T].mean(1)[:, 1] > hc[1] + 0.04)
        g = g + rbox(hc + [0, 0.05, 0.14], [0.15, 0.012, 0.09], 0.005, 1); M.add(g.V, g.T, rigid(g, 2), TIE)
    if hat == 'fedora':
        g = tube([hc + [0, 0.05, 0], hc + [0, 0.06, 0]], 0.17, 14) + tube([hc + [0, 0.05, 0], hc + [0, 0.15, 0]], [0.108, 0.09], 12)
        g.V[:, 0] *= 0.9; M.add(g.V, g.T, rigid(g, 2), TIE)
    if hat == 'beanie':
        g = ellipsoid(hc + [0, 0.05, -0.005], np.array([hw + 0.02, 0.1, 0.12]), 12, 7); g = g.sub(g.V[g.T].mean(1)[:, 1] > hc[1] + 0.03)
        M.add(g.V, g.T, rigid(g, 2), TIE)

    def put(g, region, n, shade=None):
        M.add(toT(g.V, g.W), g.T, reduce_w(g.W), region, shade, T(n))

    C = F.C
    def skin(mask, n):
        k = mask[F.mT].all(1); M.add(toT(F.mV, F.Wh[F.mid]), F.mT[k], Wf[F.mid], SKIN, None, T(n))
    # mitten hands read better than decimated fingers
    for s_, sg, bn in (('L', 1, 4), ('R', -1, 6)):
        p = F.bd['JT']['hand' + s_]
        g = ellipsoid(p + [sg * 0.075, -0.005, 0], np.array([0.085, 0.022, 0.042]), 8, 6); M.add(g.V, g.T, rigid(g, bn), SKIN)
    if sleeve < 1.9: skin((C['arm'] > 0.3) & (C['ta'] > max(sleeve, -0.2) - 0.12), 160)

    suit = kind == 'suit'; shirt = kind == 'shirt'
    nk = F.nk['c'][1]
    if suit or coat:
        fld = (lambda C: np.where((C['z'] > 0) & (C['arm'] < 0.5), C['ax'] - 0.06, 1.0)) if open_ else None
        up = top(F, hem or (0.84 if suit else 0.98), sleeve, 0.018 if coat else 0.015, 1.0, 0.6, 0, 0, 1500, field=fld, front=0.01, v=0.0 if open_ else 0.2, vw=0.075)
        put(up, TOP, 420)
        fr = top(F, 0.95 if open_ else 1.22, 0.0, 0.006, 0.5, 0, 0, 0, 800, front=0.0, field=lambda C: np.minimum(0.1 - C['ax'], C['z'] - 0.0))
        put(fr, ACC if tie else BLOUSE, 80)
        if tie:
            S = surf(fr); ys = np.linspace(nk - 0.04, F.y(1.08 if open_ else 1.28), 6); P, _ = on_surface(S, np.stack([0 * ys, ys], 1), 0.008)
            w = np.linspace(0.014, 0.03, 6)[:, None]
            g = grid(np.stack([P - [1, 0, 0] * w, P + [1, 0, 0] * w], 1)); g.W = F.weights(g.V); put(g, TIE, 20)
        # collar showing at the back of the neck
        cl = collar(F, None, 0.035, 0.008, 0.004, 0, 0.0, n=12, thick=0); put(cl, ACC if tie else BLOUSE, 80)
    else:
        up = top(F, hem or (1.0 if shirt else 0.93), sleeve, 0.01, 1.0, 0.5, 0, 0, 1500, **(neck or dict(front=0.02 if kind != 'dress' else 0.07)))
        put(up, TOP, 400)
        if shirt and tie:
            S = surf(up); ys = np.linspace(nk - 0.04, F.y(1.06), 6); P, _ = on_surface(S, np.stack([0 * ys, ys], 1), 0.01)
            w = np.linspace(0.014, 0.035, 6)[:, None]
            g = grid(np.stack([P - [1, 0, 0] * w, P + [1, 0, 0] * w], 1)); g.W = F.weights(g.V); put(g, TIE, 20)
        if vest:
            v_ = top(F, 0.95, -0.01, 0.03, 1.0, 0.6, 0, 0, 1000, v=0.15, field=lambda C: np.where(C['z'] > 0, C['ax'] - 0.05, 1.0)); put(v_, ACC, 200)
        if apron:
            S = surf(up)
            ap = patch(S, lambda U, V: ((U - 0.5) * (0.2 + 0.12 * ss(0.3, 0.45, V)), lerp(F.y(1.36), F.y(0.95), V)), 5, 6, 0.015, 0, src=up); put(ap, ACC, 80)
    if scarf:
        if scarf == 'some': M.opt = 4
        sc = collar(F, None, 0.05, 0.03, 0.0, 0, 0.0, n=12, thick=0, rise=-0.02); put(sc, TIE, 80); M.opt = 0
    if skirt_len is None:
        lg = legs(F, 1.03, 1.97, 0.016, 0.9, 0.05, 0.3, 0, 0, 1500)
        if coat:  # keep trousers inside the coat tails
            slim(lg, F, 0.7, 0.004, lambda C: ss(F.y(coat) - 0.1, F.y(coat) + 0.1, C['y']))
        elif hem and hem < 1.0: tuck(lg, F, hem - 0.02, 0.004, 0.04)
        put(lg, LEGS, 340)
    else:
        k = ((C['leg'] > 0.5) & (C['y'] < F.y(skirt_len) + 0.1) & (C['y'] > 0.07))[F.mT].all(1)
        M.add(toT(F.mV, F.Wh[F.mid]), F.mT[k], Wf[F.mid], SHOE if tights else STOCKING, None, T(200))
    if skirt_len is not None or coat or apron:
        bot = skirt_len if skirt_len is not None else (coat if coat is not True else 0.45) if coat else 0.55
        sk, cl = skirt(F, 1.04 if not coat else 1.0, bot, 0.02 if not coat else 0.045, 0.04 if not coat else 0.10, gap=0.3 if coat else 0, gap_top=0.3 if open_ else 0.05 if coat else 0,
                       arc=(-1.3, 1.3) if apron else None, rows=6, cols=18, thick=0, famp=0.01)
        W = np.zeros((len(sk.V), NBONE)); t = ss(0, 0.8, sk.va['gv']) * (0.9 if coat else 0.75); l = np.clip(0.5 + sk.V[:, 0] / 0.2, 0, 1)
        W[:, BI['thighL']] = t * l; W[:, BI['thighR']] = t * (1 - l); W[:, 0] = 1 - t; sk.W = W
        put(sk, ACC if apron else TOP if coat or kind == 'dress' else LEGS, 300)
    # shoes
    for s in 'LR':
        a, t = F.J['foot' + s], F.J['toe' + s]; c = (a + t) / 2; c[1] = 0.05; c[2] += 0.01
        g = rbox(c, [0.105, 0.1, 0.27], 0.035, 1); g.V[:, 1] -= np.maximum(g.V[:, 2] - c[2], 0) * 0.25 * (g.V[:, 1] > 0.05)
        W = np.zeros((len(g.V), NBONE)); W[:, BI['foot' + s]] = 1; g.W = W; put(g, SHOE, 80)
    JT = F.bd['JT']
    if bag in ('shoulder', 'tote'): M.opt = 5
    if bag == 'case' or bag is True:
        g = rbox(JT['handR'] + [-0.27, 0, 0], [0.3, 0.09, 0.4], 0.02, 1); M.add(g.V, g.T, rigid(g, 6), BAG)
    if bag == 'tote':
        g = rbox(JT['handL'] + [0.3, 0, 0], [0.32, 0.12, 0.3], 0.03, 1); M.add(g.V, g.T, rigid(g, 4), BAG)
    if bag == 'shoulder':
        p = JT['upperArmL'] + [0.03, -0.42, 0.0]
        g = rbox(p + [-0.02, 0, 0], [0.08, 0.22, 0.28], 0.03, 1) + tube([p + [-0.03, 0.1, 0], JT['upperArmL'] + [-0.05, 0.05, 0]], 0.012, 4); M.add(g.V, g.T, rigid(g, 1), BAG)
    if bag == 'umbrella':
        p = JT['handR'] + [-0.1, 0, 0.02]
        g = tube([p + [0.05, 0, 0], p + [-0.15, 0, 0.03], p + [-0.6, 0, 0.1]], [0.015, 0.035, 0.008], 6); M.add(g.V, g.T, rigid(g, 6), BAG)
    if bag == 'pack':
        p = JT['chest'] + [0, 0.05, -0.2]
        g = rbox(p, [0.3, 0.42, 0.16], 0.05, 1); M.add(g.V, g.T, rigid(g, 1), BAG)
    M.opt = 0
    J = np.array([JT[n] for n in CB])
    return M, J


VARIANTS = {
    'suit_m': ('m_avg', dict(kind='suit', scarf='some')),
    'suit_bag': ('m_avg', dict(kind='suit', bag='case', hair='thin')),
    'suit_heavy': ('m_heavy', dict(kind='suit', hair='bald')),
    'suit_open': ('m_lean', dict(kind='suit', open_=True, hair='full', bag='shoulder')),
    'suit_hat': ('m_avg', dict(kind='suit', hat='fedora')),
    'shirt_m': ('m_slight', dict(kind='shirt', sleeve=1.3, hair='crop', bag='case')),
    'suit_f': ('f_lean', dict(kind='suit', hair='bob', alts=('pony', 'long'), skirt_len=0.5, tie=False, bag='shoulder')),
    'suit_f2': ('f_avg', dict(kind='suit', hair='bun', alts=('shoulder', 'bob'), tie=False, bag='shoulder', scarf='some')),
    'blouse_f': ('f_avg', dict(kind='shirt', tie=False, hair='shoulder', alts=('bun', 'pony'), skirt_len=0.42, bag='tote', sleeve=1.2)),
    'coat_m': ('m_avg', dict(kind='coat', coat=0.45, scarf='some')),
    'coat_long': ('m_lean', dict(kind='coat', coat=0.25, scarf=True, hair='crop')),
    'coat_f': ('f_lean', dict(kind='coat', coat=0.5, hair='long', alts=('bun', 'bob'), tie=False, bag='shoulder', scarf='some')),
    'suit_lean': ('m_lean', dict(kind='suit', hair='crop', bag='umbrella', hem=0.80)),
    'suit_old': ('m_heavy', dict(kind='suit', hair='thin', scarf=True)),
    'vest_m': ('m_avg', dict(kind='shirt', vest=True, hair='short', tie=True)),
    'suit_f3': ('f_heavy', dict(kind='suit', hair='curly', skirt_len=0.45, tie=False, tights=True, bag='shoulder')),
    'suit_f4': ('f_lean', dict(kind='suit', hair='pony', alts=('long', 'bun'), open_=True, tie=False, bag='tote')),
    'dress_f3': ('f_lean', dict(kind='dress', sleeve=1.3, hair='bob', alts=('long', 'pony'), skirt_len=0.5, bag='shoulder', neck=dict(front=0.03))),
    'knit_f': ('f_avg', dict(kind='casual', sleeve=1.9, hair='long', scarf=True, bag='shoulder', hem=0.92)),
    'coat_f2': ('f_avg', dict(kind='coat', coat=0.3, hair='bun', alts=('long', 'shoulder'), tie=False, scarf=True)),
    'suit_bag2': ('m_slight', dict(kind='suit', bag='case', hair='full')),
    'suit_tall': ('m_lean', dict(kind='suit', hair='full', hem=0.80)),
    'dress_f4': ('f_avg', dict(kind='dress', sleeve=1.9, hair='shoulder', alts=('bun', 'bob'), skirt_len=0.4, scarf='some', neck=dict(front=0.02))),
    'coat_m3': ('m_heavy', dict(kind='coat', coat=0.55, hair='thin', scarf='some')),
    'coat_m2': ('m_heavy', dict(kind='coat', coat=0.55, hat='fedora', bag='case', open_=True)),
    'casual_m': ('m_avg', dict(kind='casual', sleeve=0.6)),
    'casual_m2': ('m_heavy', dict(kind='casual', sleeve=1.9, vest=True, hat='beanie')),
    'pack_m': ('m_slight', dict(kind='casual', sleeve=1.9, bag='pack', hair='full')),
    'casual_f': ('f_avg', dict(kind='casual', sleeve=0.5, hair='pony', bag='tote')),
    'vendor_m': ('m_avg', dict(kind='casual', sleeve=1.2, apron=True, hat='cap')),
    'dress_f': ('f_lean', dict(kind='dress', sleeve=0.0, hair='long', skirt_len=0.62)),
    'dress_f2': ('f_avg', dict(kind='dress', sleeve=0.6, hair='curly', skirt_len=0.4)),
    'tank_m': ('m_avg', dict(kind='casual', sleeve=0.0, hat='cap')),
    'tank_m2': ('m_bulk', dict(kind='casual', sleeve=0.0, hair='bald')),
}


def one(name):
    body, kw = VARIANTS[name]; F = form(body); M, J = person(F, **kw); c = np.concatenate
    return F.h, J, c(M.P), c(M.N), c(M.J), c(M.W), c(M.R), c(M.T)


def main():
    pk = Pack(bones=CB, parents=CP, variants={})
    from multiprocessing import Pool
    for b in {v[0] for v in VARIANTS.values()}: form(b)
    with Pool(4) as pool: res = pool.map(one, list(VARIANTS))
    for name, (h, J, P, N, Jx, W, R, T) in zip(VARIANTS, res):
        pk.meta['variants'][name] = dict(j=r4(J, 3), h=h, pos=pk.add(np.round(P * 8000), 'i2', 3), nrm=pk.add(np.round(N * 127), 'i1'),
                                         skin=pk.add(np.stack([Jx[:, 0], Jx[:, 1], np.round(W * 255), R[:, 0]], 1), 'u1'), shade=pk.add(np.round(np.clip(R[:, 1], 0, 1) * 255), 'u1'),
                                         tri=pk.add(T, 'u2', 1))
        print(name, len(T))
    pk.save('crowd.bin')


if __name__ == '__main__': main()
