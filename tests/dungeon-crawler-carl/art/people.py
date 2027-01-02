"""The human cast. python3 people.py [name ...]"""
import sys, math
from human import *
from kit import M, spike, tuft, lerp, unit, X2
from sculpt import Sculpt, A, frame


def comp(which):
    """Keep the top or bottom garment of a two-piece suit."""
    def f(h, q, lab):
        lows = {c: q.v[lab == c][:, 1].min() for c in np.unique(lab)}
        top = np.array([lows[c] > h.J['hips'][1] - 0.35 for c in lab])
        return (top if which == 'top' else ~top)[q.f[:, 0]]
    return f


def weave(P, f=300): return np.sin(P[..., 0] * f * 6.28 + P[..., 2] * f * 4) * np.sin(P[..., 1] * f * 6.28)


def cloth(col, col2=None, folds=1.0, rough=0.9):
    def f(h, t):
        n = noise3(t.P, 9, 1); fold = noise3(t.P * [1, 0.35, 1], 22, 2)
        c = C(col) * (0.8 + 0.4 * n[..., None]) * (0.85 + 0.3 * fold[..., None])
        if col2: c = c * (1 - sstep(0.45, 0.6, n)[..., None]) + C(col2) * sstep(0.45, 0.6, n)[..., None]
        t.alb = c.astype(np.float32); t.h = fold * 6 * folds + weave(t.P) * 0.15; t.rough[:] = rough
    return f


def leather(col, rough=0.45):
    def f(h, t):
        n = noise3(t.P, 14, 3); g = noise3(t.P, 160, 4, 2); fold = noise3(t.P * [1, 0.5, 1], 30, 5)
        t.alb = (C(col) * (0.75 + 0.5 * n[..., None]) * (0.9 + 0.2 * g[..., None])).astype(np.float32)
        t.h = fold * 5 + g * 1.5; t.rough[:] = rough + (n - 0.5) * 0.3
    return f


def soft3(p, f=10, seed=0, oct=2):
    """Value noise without the facets of linear interpolation, for broad folds."""
    global _soft
    if '_soft' not in globals(): _soft = np.random.default_rng(5).random((32, 32, 32)).astype(np.float32)
    out = 0; amp = 1; tot = 0
    for o in range(oct):
        q = (p * f * 2.03 ** o + seed * 5.1 + o * 2.7).reshape(-1, 3).T
        out = out + amp * ndimage.map_coordinates(_soft, q, order=3, mode='grid-wrap').reshape(p.shape[:-1]); tot += amp; amp *= 0.45
    return out / tot


def hide(col, rough=0.5):
    """Worn jacket leather: broad soft creases, fine grain and rubbed patches."""
    def f(h, t):
        n = soft3(t.P, 12, 3); g = noise3(t.P, 200, 4, 2); w = soft3(t.P * [1, 1.3, 1], 16, 5, 3); m = soft3(t.P, 45, 6)
        crease = sstep(0.08, 0.0, np.abs(w - 0.5)) * sstep(0.4, 0.65, soft3(t.P, 6, 8))
        rub = sstep(0.55, 0.8, soft3(t.P, 20, 11))
        t.alb = (C(col) * (0.88 + 0.24 * n[..., None]) * (0.9 + 0.2 * g[..., None]) * (1 - 0.1 * crease[..., None]) * (1 + 0.12 * rub[..., None])).astype(np.float32)
        t.h = w * 6 + m * 1.6 - crease * 1.2 + g * 0.6; t.rough[:] = rough + (n - 0.5) * 0.16 + rub * 0.08 - crease * 0.05
    return f


def plain(col, rough=0.5, metal=0.0, var=0.15, f=20):
    def p(h, t):
        n = noise3(t.P, f, 6); t.alb = (C(col) * (1 - var + 2 * var * n[..., None])).astype(np.float32); t.h = n * 2; t.rough[:] = rough; t.metal[:] = metal
    return p


def plaid(a, b, f=14):
    def p(h, t):
        P = t.P * f; u = np.sin((P[..., 0] + P[..., 2]) * 6.28); v = np.sin(P[..., 1] * 6.28)
        k = ((sstep(-0.2, 0.2, u) + sstep(-0.2, 0.2, v)) * 0.5)[..., None]
        thin = (sstep(0.9, 0.97, np.abs(u)) + sstep(0.9, 0.97, np.abs(v)))[..., None] * 0.25
        fold = noise3(t.P * [1, 0.4, 1], 20, 2)
        t.alb = ((C(a) * (1 - k) + C(b) * k) * (0.8 + 0.4 * fold[..., None]) + thin * 0.3).astype(np.float32); t.h = fold * 6 + weave(t.P) * 0.2
    return p


def hearts(h, t):
    P = t.P; s = 0.055
    u = (P[..., 0] + P[..., 2] * 0.8) / s; v = P[..., 1] / s
    u = u + (np.floor(v) % 2) * 0.5
    x = (u % 1 - 0.5) * 3.4; y = (v % 1 - 0.45) * 3.4
    d = (x * x + y * y - 1) ** 3 - x * x * y ** 3
    k = sstep(0.05, -0.05, d)[..., None]
    fold = noise3(P * [1, 0.4, 1], 20, 2)
    t.alb = ((C('#e8e4dc') * (1 - k) + C('#c81e2a') * k) * (0.85 + 0.3 * fold[..., None])).astype(np.float32); t.h = fold * 6 + weave(P) * 0.2


def band(inner, y, col, w=0.03):
    def p(h, t):
        inner(h, t); m = sstep(y - w, y - w + 0.005, t.P[..., 1])[..., None]
        t.alb = t.alb * (1 - m) + C(col) * m * (0.9 + 0.1 * np.sin(t.P[..., 0] * 900)[..., None]); t.h = t.h + m[..., 0] * 2
    return p


def sc(): return Sculpt(bones=HB)


def hems(*ys, tol=0.035):
    def f(v):
        v = v.copy()
        for y in ys: v[np.abs(v[:, 1] - y) < tol, 1] = y
        return v
    return f


# ------------------------------------------------------------------ Carl
CARL = {**macro('male', (1, 0, 0), 0.85, 0.05, ideal=0.8), 'torso/torso-vshape-incr': 0.5, 'torso/torso-muscle-pectoral-incr': 0.5, 'torso/torso-muscle-dorsi-incr': 0.5,
        'torso/measure-shoulder-dist-incr': 0.4, 'stomach/stomach-tone-incr': 0.6, 'arms/*-upperarm-muscle-incr': 0.7, 'arms/*-upperarm-shoulder-muscle-incr': 0.6,
        'arms/*-lowerarm-muscle-incr': 0.6, 'neck/measure-neck-circ-incr': 0.4, 'legs/*-upperleg-muscle-incr': 0.5, 'legs/*-lowerleg-muscle-incr': 0.5,
        'chin/chin-width-incr': 0.5, 'chin/chin-prominent-incr': 0.3, 'chin/chin-bones-incr': 0.5, 'head/head-square': 0.4, 'eyebrows/eyebrows-trans-down': 0.3,
        'eyebrows/eyebrows-angle-down': 0.3, 'cheek/*-cheek-bones-incr': 0.3, 'nose/nose-hump-incr': 0.3, 'eyes/*-eye-scale-incr': 0.2,
        'expression/units/caucasian/eyebrows-left-down': 0.3, 'expression/units/caucasian/eyebrows-right-down': 0.3}


def rim(q):
    """The longest boundary loop of a piece, as vertex indices in order."""
    f = q.f; e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]])
    have = set(map(tuple, e)); nxt = {a: b for a, b in e if (b, a) not in have}; best = []
    while nxt:
        a = next(iter(nxt)); loop = [a]
        while a in nxt:
            a = nxt.pop(a)
            if a == loop[0]: break
            loop.append(a)
        if len(loop) > len(best): best = loop
    return np.array(best)


def sweep(name, path, w, across, out, prof, part='body', closed=False):
    """Sweeps a profile [(across, out), ...] along a path. `prof` may vary per point: (n, m, 2)."""
    n = len(path); prof = np.broadcast_to(np.asarray(prof, float), (n, *np.shape(prof)[-2:])); m = prof.shape[1]
    v = (path[:, None] + across[:, None] * prof[..., :1] + out[:, None] * prof[..., 1:]).reshape(-1, 3)
    i, j = np.meshgrid(np.arange(n if closed else n - 1), np.arange(m - 1), indexing='ij'); i, j = i.ravel(), j.ravel()
    a, b, c, d = i * m + j, ((i + 1) % n) * m + j, ((i + 1) % n) * m + j + 1, i * m + j + 1
    f = np.concatenate([np.stack([a, b, c], 1), np.stack([a, c, d], 1)])
    return Piece(name, v, f, np.zeros((len(f), 3, 2)), np.repeat(w, m, 0), part=part)


def relax_path(p, it=8, k=0.5):
    p = p.copy()
    for _ in range(it): p[1:-1] = p[1:-1] * (1 - k) + (p[:-2] + p[2:]) * k / 2
    return p


def carl():
    h = Human('carl', CARL, 1.88, curl=0.8, size=2048)
    J = h.J; V = h.V; hip = J['hips'][1]; sh = J['upperArmL']; kn = J['shinL']

    def ink(h, t):
        # goblin pass tattoo on the left forearm
        a, b = J['foreArmL'], J['handL']; c = lerp(a, b, 0.5) + [0, 0.035, 0.01]
        d = t.P - c; r = np.hypot(d[..., 0], d[..., 2] * 1.3)
        m = (sstep(0.035, 0.03, r) * (0.5 + 0.5 * sstep(0.3, 0.6, noise3(t.P, 120, 9))) * (t.NN[..., 1] > 0))[..., None] * 0.8
        t.alb = t.alb * (1 - m) + C('#1e3a1a') * m
    t = h.skin('young_caucasian_male', 2048, brow='eyebrow009', scalp='#2e2018', stubble=0.22, paint=ink); t.weight = 1.3
    h.eyes('brownlight'); h.hair('short02', '#3a2a1e', 512, 1.5)

    # open leather jacket tailored over the torso
    hem = hip - 0.03; gap = lambda y: 0.03 + sstep(sh[1] - 0.3, sh[1] + 0.08, y) * 0.055
    opening = (V[:, 2] > 0.02) & (np.abs(V[:, 0]) < gap(V[:, 1]))
    cuffx = J['handL'][0] - 0.02
    sel = (V[:, 1] > hem) & (np.abs(V[:, 0]) < cuffx) & (h.gw('neck', 'head', 'jaw', 'jaw') < 0.5) & ~opening
    def jedge(v):
        v = v.copy(); x = np.abs(v[:, 0])
        m = (v[:, 2] > 0.0) & (x < gap(v[:, 1]) + 0.04) & (v[:, 1] < sh[1] + 0.03); v[m, 0] = np.sign(v[m, 0]) * (gap(v[m, 1]) * sstep(sh[1] + 0.03, sh[1] - 0.04, v[m, 1]) + x[m] * sstep(sh[1] - 0.04, sh[1] + 0.03, v[m, 1]))
        m = v[:, 1] < hem + 0.04; v[m, 1] = hem
        m = x > cuffx - 0.04; v[m, 0] = np.sign(v[m, 0]) * cuffx
        return v
    def drape(v, n):
        k = sstep(hip + 0.25, hem, v[:, 1])[:, None] * (np.abs(v[:, 0]) < 0.3)[:, None]
        rad = norm(v * [1, 0, 1.2]); return v + rad * k * 0.025
    jk = h.shell('jacket', sel, 0.02, 30, 'body', drape, hide=False, edge=jedge)
    # smooth the front opening and neckline, carrying the cloth beside it along
    loop = rim(jk); corner = lambda s: np.argmin(np.linalg.norm(jk.v[loop] - [0.03 * s, hem, 0.16], axis=1))
    loop = np.roll(loop, -corner(1))
    if jk.v[loop[3], 1] < jk.v[loop[-4], 1]: loop = np.r_[loop[:1], loop[:0:-1]]
    loop = loop[:corner(-1) + 1]
    d0 = relax_path(jk.v[loop], 12) - jk.v[loop]
    Ad = adjacency(jk.f, len(jk.v)); disp = np.zeros_like(jk.v)
    for _ in range(6): disp[loop] = d0; disp = smooth(disp, Ad, 1, 0.5)
    disp[loop] = d0; jk.v = jk.v + disp
    jn = vnormals(jk.v, jk.f)
    path, pw, pn = jk.v[loop].copy(), jk.w[loop], relax_path(jn[loop], 10)
    tan = norm(np.gradient(path, axis=0)); across = norm(np.cross(pn, tan))
    if (across * (path - [0, 1.3, 0.05]) * [1, 0, 0]).sum() < 0: across = -across   # points into the cloth
    nk = J['neck']
    # rolled front edges and a stand collar that folds outward around the neck
    up = sstep(sh[1] - 0.06, sh[1] + 0.07, path[:, 1])
    ang = np.linspace(-0.6, 3.6, 7)
    roll = np.stack([0.012 - 0.014 * np.cos(ang), 0.002 + 0.008 * np.sin(ang)], 1)
    fold = np.array([[0.004, -0.012], [-0.004, 0.0], [-0.008, 0.03], [-0.002, 0.046], [0.012, 0.044], [0.03, 0.022], [0.04, 0.004]]) * [1, 0.8]
    prof = roll[None] * (1 - up[:, None, None]) + fold[None] * up[:, None, None]
    lift = norm(pn * (1 - up[:, None]) + np.array([0, 1.0, 0]) * up[:, None] * 1.5)
    side = norm(across - lift * (across * lift).sum(1, keepdims=True))
    tr = sweep('collar', path, pw, side, lift, prof)
    tn = vnormals(tr.v, tr.f).reshape(len(path), -1, 3)
    if (tn[:, 3] * lift).sum() < 0: tr.f = tr.f[:, ::-1].copy()
    def jpaint(h, t):
        hide('#4a3224', 0.5)(h, t); P = t.P; x = np.abs(P[..., 0])
        edge = sstep(0.02, 0.012, x - gap(P[..., 1])) * (P[..., 2] > 0)
        zipm = sstep(0.006, 0.003, np.abs(x - gap(P[..., 1]) - 0.008)) * (P[..., 2] > 0)
        hemm = sstep(hem + 0.06, hem + 0.055, P[..., 1]); cuff = sstep(J['handL'][0] - 0.07, J['handL'][0] - 0.065, x)
        seam = sstep(0.004, 0.0, np.abs(P[..., 1] - (sh[1] - 0.1))) * (x < sh[0]) + sstep(0.004, 0, np.abs(x - sh[0] - 0.01))
        pocket = sstep(0.006, 0.002, np.abs((P[..., 1] - hip - 0.12) - (x - 0.12) * 0.8)) * (x > 0.09) * (x < 0.17) * (P[..., 2] > 0)
        dark = np.clip(hemm + cuff + seam + edge * 0.6, 0, 1)[..., None]
        t.alb = t.alb * (1 - 0.45 * dark); mt = np.clip(zipm + pocket, 0, 1)
        # leather pales where hems, cuffs and shoulders rub
        rub = np.maximum.reduce([sstep(0.035, 0.0, P[..., 1] - hem), sstep(cuffx - 0.035, cuffx, x), sstep(0.035, 0.012, x - gap(P[..., 1])) * (P[..., 2] > 0), sstep(0.6, 0.95, t.NN[..., 1]) * 0.35])
        rub = np.clip(rub * sstep(0.3, 0.65, noise3(P, 60, 12)), 0, 1)[..., None]
        t.alb = t.alb * (1 - rub * 0.4) + C('#8a6a50') * rub * 0.4; t.rough = t.rough + rub[..., 0] * 0.15
        t.alb = (t.alb * (1 - mt[..., None] * 0.7) + C('#8a8478') * mt[..., None] * 0.7).astype(np.float32)
        t.h = t.h + hemm * 2 + cuff * 2 - seam * 2 + edge * 2
    jk = h.tailor(jk, jpaint, 1024, 0.9, target=5000)
    jk.n = vnormals(jk.v, jk.f)
    cutx = -(sh[0] + 0.09)
    rs = jk.c[:, 0] < cutx
    h.pieces.remove(jk); h.pieces += [jk.clone(~rs, 'body'), jk.clone(rs, 'sleeveR')]
    h.tailor(tr, hide('#3e2a1e', 0.45), 256, 0.8)

    armR = (V[:, 0] < cutx + 0.03) & (h.gw('upperArmR', 'foreArmR') > 0.3)
    armL = (V[:, 0] > -cutx - 0.03) & (h.gw('upperArmL', 'foreArmL') > 0.3)
    torso = (h.gw('spine', 'chest', 'upperChest', 'shoulder', 'upperArm') > 0.5) & (V[:, 1] > hip + 0.02)
    front = (np.abs(V[:, 0]) < gap(V[:, 1]) + 0.09) & (V[:, 2] > -0.06)
    h.hidden |= (armL & (V[:, 0] < J['handL'][0] - 0.05)) | (torso & ~front & ~armR & (V[:, 1] > hip + 0.1))
    h.hidden |= (V[:, 1] > hip + 0.1) & (V[:, 1] < sh[1] - 0.02) & (np.abs(V[:, 0]) < 0.2) & ~front

    # boxers
    top, bot = hip + 0.07, kn[1] + (hip - kn[1]) * 0.42
    sel = (V[:, 1] < top + 0.02) & (V[:, 1] > bot) & (np.abs(V[:, 0]) < 0.3)
    def flare(v, n):
        k = sstep(hip - 0.02, bot, v[:, 1])[:, None]
        cx = np.sign(v[:, 0]) * kn[0]; rad = norm(np.stack([v[:, 0] - cx, np.zeros(len(v)), v[:, 2] - kn[2] + 0.02], 1))
        out = v + rad * k * 0.035
        inner = np.sign(rad[:, 0]) != np.sign(v[:, 0]); out[inner] = v[inner] + rad[inner] * k[inner] * 0.008
        return out
    bx = h.shell('boxers', sel, 0.014, 25, 'boxers', flare, edge=hems(top + 0.01, bot))
    bx2 = copy.copy(bx); bx2.part = 'boxers2'
    h.tailor(bx, band(plaid('#3a5a8a', '#a8b8c8', 16), top, '#2a3a5a'), 512, 1.0, target=1800)
    h.tailor(bx2, band(hearts, top, '#c81e2a'), 512, 1.0, target=1800)

    # trollskin shirt
    sel = (V[:, 1] > hip + 0.03) & (np.abs(V[:, 0]) < sh[0] + 0.14) & (h.gw('neck', 'head', 'jaw') < 0.6)
    def troll(h, t):
        n = noise3(t.P, 12, 7); c = noise3(t.P, 90, 8, 2)
        t.alb = (C('#4e6a52') * (0.7 + 0.6 * n[..., None]) * (0.85 + 0.3 * c[..., None])).astype(np.float32); t.h = c * 3 + n * 3; t.rough[:] = 0.5
    h.tailor(h.shell('shirt', sel, 0.006, 8, 'shirt', hide=False), troll, 512, 0.6, target=2000)

    # fingerless gloves
    for s, sg in (('L', 1), ('R', -1)):
        x = V[:, 0] * sg; hx = abs(J['hand' + s][0]); fx = abs(J['grip' + s][0]) + 0.015
        sel = (x > hx - 0.02) & (x < fx + 0.012) & (V[:, 1] > J['hand' + s][1] - 0.035)
        h.tailor(h.shell('glove' + s, sel, 0.004, 3, 'glove' + s, hide=False), leather('#1c1a1a'), 128, 1.0, target=500)

    # spiked kneepads
    sel = (np.abs(V[:, 1] - kn[1]) < 0.09) & (np.abs(V[:, 0]) < 0.3)
    def fur(h, t):
        n = noise3(t.P * [1, 0.3, 1], 80, 3); t.alb = (C('#4a3c30') * (0.6 + 0.8 * n[..., None])).astype(np.float32); t.h = n * 4; t.rough[:] = 0.85
    h.tailor(h.shell('pads', sel, 0.016, 8, 'pads', hide=False, edge=hems(kn[1] + 0.085, kn[1] - 0.085)), fur, 256, 0.8, target=800)
    g = sc(); M(g, 'thorn', 'bone', '#d8ccb0', '#5a4a38'); M(g, 'plate', 'leather', '#2e2620', '#1a1410')
    for s, sg in (('L', 1), ('R', -1)):
        k = J['shin' + s]; g.use('plate', 'shin' + s, k=0.01)
        fz = V[(np.abs(V[:, 1] - k[1]) < 0.02) & (V[:, 0] * sg > 0)][:, 2].max()
        g.ell((k[0], k[1], fz + 0.012), (0.06, 0.07, 0.03))
        for i in range(9):
            a = i * 2.4; r = 0.012 + i * 0.005; d = A([math.cos(a) * r * 12, math.sin(a) * r * 12, 1])
            spike(g, (k[0] + math.cos(a) * r, k[1] + math.sin(a) * r, fz + 0.03), d, 0.09, 0.008, mat='thorn', k=0.004)
    h.sculpt('thorns', g, 900, 0.003, bone='shinL', res=256, part='pads', weight=0.8)
    q = h.pieces[-1]; q.w = np.zeros((len(q.v), len(HB))); q.w[q.v[:, 0] > 0, HI['shinL']] = 1; q.w[q.v[:, 0] <= 0, HI['shinR']] = 1

    # Grull gauntlet on the right hand
    g = sc(); M(g, 'steel', 'metal', '#3a3a40', '#15151a', rough=0.35, wear=0.4); M(g, 'edge', 'metal', '#b0b4bc', '#50545c', rough=0.25)
    hv = V[V[:, 0] < J['handR'][0] + 0.01]; c = (hv.min(0) + hv.max(0)) / 2; e = (hv.max(0) - hv.min(0)) / 2
    g.use('steel', 'handR', k=0.008)
    g.box(c, e * [1.0, 0.95, 1.0] + 0.008, r=0.02)
    g.cyl(J['handR'] + [0.0, 0, 0], J['handR'] + [0.13, 0, 0], 0.045, 0.055, rnd=0.01)
    for i in range(4):
        z = c[2] + (i - 1.5) * e[2] * 0.5
        spike(g, (c[0] - e[0], c[1] + 0.01, z), (-1, 0.1, 0), 0.05, 0.012, mat='edge', k=0.004)
        spike(g, (c[0], c[1] + e[1], z), (-0.4, 1, 0), 0.035, 0.01, mat='edge', k=0.004)
    for i in range(3): spike(g, J['handR'] + [0.03 + i * 0.04, 0.045, 0], (0.5, 1, 0), 0.05, 0.012, mat='edge', k=0.004)
    h.sculpt('gauntlet', g, 1200, 0.003, bone='handR', res=256, part='gauntlet', weight=1.2)

    # pink crocs
    g = sc(); M(g, 'croc', 'flat', '#f06aa8', '#e85aa0', rough=0.5); M(g, 'hole', 'flat', '#5a1a3a', rough=0.8)
    for s, sg in (('L', 1), ('R', -1)):
        fv = V[(V[:, 1] < 0.07) & (V[:, 0] * sg > 0)]; c = (fv.min(0) + fv.max(0)) / 2; e = (fv.max(0) - fv.min(0)) / 2
        g.use('croc', 'foot' + s, k=0.02)
        g.box((c[0], 0.015, c[2]), (e[0] + 0.01, 0.015, e[2] + 0.012), r=0.014)
        g.ell((c[0], 0.04, c[2] + e[2] * 0.35), (e[0] + 0.014, 0.05, e[2] * 0.75))
        g.ell((c[0], 0.09, c[2] - e[2] * 0.6), (e[0] * 0.9, 0.06, e[2] * 0.5), op='sub', k=0.01)
        g.torus((c[0], 0.06, c[2] - e[2] * 0.45), e[0] + 0.008, 0.008, R=(-20, 0, 0), k=0.005)
        for i in range(7):
            a = i * 0.9; g.ell((c[0] + math.cos(a) * 0.025, 0.085, c[2] + e[2] * 0.4 + math.sin(a) * 0.04), 0.008, op='sub', mat='hole', k=0.002)
    g.plane((0, 0, 0), (0, -1, 0))
    q = h.sculpt('crocs', g, 1200, 0.004, bone='footL', res=256, part='crocs', weight=0.8)
    q.w = np.zeros((len(q.v), len(HB))); q.w[q.v[:, 0] > 0, HI['footL']] = 1; q.w[q.v[:, 0] <= 0, HI['footR']] = 1

    # lowered hood of the nightgaunt cloak
    g = sc(); M(g, 'wing', 'leather', '#1a171c', '#2c2630', rough=0.5); M(g, 'rib', 'bone', '#4a4448', '#1a171c')
    nk = J['neck']; g.use('wing', 'upperChest', k=0.03)
    back = V[(np.abs(V[:, 1] - nk[1] + 0.05) < 0.03) & (np.abs(V[:, 0]) < 0.05)][:, 2].min()
    g.torus((0, nk[1] - 0.01, nk[2] + 0.0), 0.11, 0.035, R=(12, 0, 0))
    g.ell((0, nk[1] - 0.02, back - 0.04), (0.13, 0.09, 0.06))
    for x in X2:
        spike(g, (0.08 * x, nk[1] + 0.02, back - 0.05), (0.5 * x, 1, -0.5), 0.1, 0.03)
        g.cone((0.1 * x, nk[1] - 0.01, nk[2] + 0.08), (0.2 * x, sh[1] + 0.06, sh[2]), 0.03, 0.03)
    g.ell((0, nk[1] - 0.06, nk[2] + 0.14), 0.02, mat='rib', k=0.005)
    h.sculpt('hood', g, 900, 0.005, bone='upperChest', res=256, part='hood', weight=0.8)

    # split out skin that optional gear covers
    body = h.body; vis = ~h.hidden[T0].all(1); body.keep(vis)
    c = body.c
    isArm = (c[:, 0] < cutx + 0.02) & (c[:, 0] > J['handR'][0] + 0.03) & (c[:, 1] > hip)
    isChest = (np.abs(c[:, 0]) < sh[0] + 0.1) & (c[:, 1] > hip + 0.06) & (c[:, 1] < sh[1] - 0.08)
    hw = body.w[:, [HI[b] for b in ('head', 'jaw', 'neck')]].sum(1)[body.f].mean(1) > 0.5
    n0 = vnormals(h.V, T0); _, bi = cKDTree(h.V).query(body.v); body.n = n0[bi]
    def sub(m, part, n):
        q = simplify(body.clone(m, part), n); _, i = cKDTree(h.V).query(q.v); q.n = n0[i]; return q
    parts = h.split_head(sub(~isArm & ~isChest, 'body', 11000)) + [sub(isArm & ~hw, 'armR', 900), sub(isChest & ~hw & ~isArm, 'chest', 900)]
    h.pack(parts + h.pieces)


# ------------------------------------------------------------------ everyone else
def person(name, sex, race, skin, height, old=0.0, muscle=0.2, weight=0.0, extra=None, hair=None, hcol=None, eyes='brown', curl=0.4, size=768, stubble=0, brow='#2a1c14', tint=None, paint=None):
    spec = {**macro(sex, race, muscle, weight, old), **(extra or {})}
    h = Human(name, spec, height, curl=curl, size=size, sex=sex)
    h.skin(skin, 1024, brow='eyebrow001' if sex == 'male' else 'eyebrow010', brow_col=brow, scalp=hcol if hair else None, stubble=stubble, tint=tint, paint=paint)
    h.eyes(eyes)
    if hair: h.hair(hair, hcol, 512, 1.2, target=2500)
    return h


def finish(h, n=2600): h.build(n, 2400)


def hat(h, kind, col, col2='#111111'):
    g = sc(); J = h.J; e = h.eyeL
    hv = h.V[h.gw('head') > 0.8]; c = (hv.min(0) + hv.max(0)) / 2; r = (hv.max(0) - hv.min(0)) / 2
    top = hv[:, 1].max(); cz = c[2] - 0.01; rx, rz = r[0] * 0.92, r[2] * 0.98
    cy = e[1] + 0.035
    if kind == 'beanie':
        M(g, 'k', 'cloth', col, col, scale=300, bump=1); M(g, 'b', 'cloth', col2, col2, scale=300, bump=1)
        g.use('k', 'head', k=0.01)
        with g.group(): g.ell((0, cy, cz), (rx + 0.012, top - cy + 0.025, rz + 0.012)); g.plane((0, cy - 0.01, cz), (0, -1, 0.15))
        with g.group(k=0.004): g.ell((0, cy, cz), (rx + 0.018, top - cy + 0.03, rz + 0.018)); g.plane((0, cy - 0.012, cz), (0, -1, 0.15)); g.plane((0, cy + 0.03, cz), (0, 1, -0.15))
        g.box((0, cy + 0.012, cz + rz + 0.012), (0.014, 0.008, 0.006), mat='b', k=0.003)
    elif kind == 'cap':
        M(g, 'k', 'metal', col, '#30343a', rough=0.35); g.use('k', 'head', k=0.005)
        with g.group(): g.ell((0, cy, cz), (rx + 0.015, top - cy + 0.02, rz + 0.015)); g.plane((0, cy, cz), (0, -1, 0.2))
        g.ell((0, top + 0.015, cz), (0.012, 0.012, rz * 0.8))
    elif kind == 'trapper':
        M(g, 'k', 'plaid', col, col2, scale=22); M(g, 'f', 'fur', '#6a5440', '#8a7458'); g.use('k', 'head', k=0.015)
        with g.group(): g.ell((0, cy, cz), (rx + 0.02, top - cy + 0.03, rz + 0.02)); g.plane((0, cy - 0.01, cz), (0, -1, 0.1))
        g.box((0, cy + 0.02, cz + rz + 0.015), (rx * 0.8, 0.03, 0.015), r=0.012, mat='f')
        for x in X2: g.ell((x * (rx + 0.02), cy - 0.06, cz), (0.018, 0.07, 0.05), mat='f')
    elif kind == 'towel':
        M(g, 'k', 'cloth', col, col2, scale=200, bump=1); g.use('k', 'head', k=0.03)
        with g.group(noise=0.006, freq=40, nk=3):
            g.ell((0, cy + 0.04, cz), (rx + 0.03, 0.1, rz + 0.03)); g.ell((0, cy + 0.12, cz + 0.02), (0.07, 0.06, 0.08)); g.plane((0, cy - 0.01, cz), (0, -1, 0.2))
    elif kind == 'vet':
        M(g, 'k', 'cloth', col, col); M(g, 'b', 'metal', '#d0a840', '#806020'); g.use('k', 'head', k=0.01)
        with g.group(): g.ell((0, cy + 0.01, cz), (rx + 0.012, top - cy + 0.02, rz + 0.012)); g.plane((0, cy, cz), (0, -1, 0.1))
        g.ell((0, cy + 0.005, cz + rz + 0.03), (rx * 0.85, 0.007, 0.06)); g.ell((0, cy + 0.05, cz + rz + 0.005), (0.025, 0.015, 0.01), mat='b', k=0.003)
    return h.sculpt('hat', g, 700, 0.005, bone='head', res=256, weight=1.5)


def shoulders(h):
    g = sc(); M(g, 'm', 'metal', '#2a2a30', '#101014', rough=0.3); M(g, 'glow', 'glow', '#40a0ff', '#a0e0ff')
    for s, sg in (('L', 1), ('R', -1)):
        p = h.J['upperArm' + s]; g.use('m', 'shoulder' + s, k=0.01)
        with g.group():
            with g.group(shell=0.012): g.ell(p + [0.01 * sg, 0.0, 0], (0.12, 0.1, 0.11))
            g.plane(p + [0, 0.0, 0], (0.3 * sg, -1, 0))
        g.torus(p + [0.01 * sg, 0.03, 0], 0.108, 0.007, mat='glow', k=0.003)
        for i in range(3): spike(g, p + [sg * (i * 0.04 - 0.02), 0.1 - i * 0.012, 0], (sg * (0.3 + i * 0.4), 1, 0), 0.08, 0.018)
    return h.sculpt('pads', g, 900, 0.005, bone='shoulderL', res=256, weight=1.2)


def sided(q, l, r):
    q.w = np.zeros((len(q.v), len(HB))); q.w[q.v[:, 0] > 0, HI[l]] = 1; q.w[q.v[:, 0] <= 0, HI[r]] = 1


def scrubs(h, col, badge=False):
    def top(h, t):
        cloth(col)(h, t)
        if badge:
            m = (np.abs(t.P[..., 0] - 0.09) < 0.03) & (np.abs(t.P[..., 1] - (h.J['upperChest'][1] + 0.02)) < 0.02) & (t.NN[..., 2] > 0.3)
            t.alb[m] = C('#f0f0f0')
    V = h.V; hip = h.J['hips'][1]; sh = h.J['upperArmL']
    sel = (V[:, 1] > hip - 0.08) & (np.abs(V[:, 0]) < sh[0] + 0.16) & (h.gw('neck', 'head', 'jaw') < 0.6) & ~((V[:, 1] > sh[1] - 0.07) & (np.abs(V[:, 0]) < (V[:, 1] - sh[1] + 0.07) * 0.5) & (V[:, 2] > 0))
    h.tailor(h.shell('top', sel, 0.02, 40, edge=hems(hip - 0.07)), top, 512, 1.0, target=1800)
    sel = (V[:, 1] < hip + 0.05) & (V[:, 1] > 0.1) & (np.abs(V[:, 0]) < 0.35)
    h.tailor(h.shell('legs', sel, 0.016, 25, edge=hems(0.1)), cloth(col), 512, 0.8, target=1500)


def grime(col):
    def p(h, t):
        t.alb = recolor(t.alb, col); n = noise3(t.P, 8, 3); t.alb = t.alb * (0.7 + 0.6 * n[..., None])
    return p


def flat(col):
    """Recolour and flatten printed logos."""
    def p(h, t):
        cloth(col)(h, t); t.nrm = bump_to_n(t.h, 2.0)
    return p


def frank():
    h = person('frank', 'male', (1, 0, 0), 'middleage_caucasian_male', 1.82, old=0.3, muscle=0.6, curl=0.8, stubble=0.35, extra={'chin/chin-width-incr': 0.3, 'head/head-rectangular': 0.5})
    h.wear('male_casualsuit04', keep=comp('top'), paint=grime('#1e1e22')); h.wear('male_casualsuit04', keep=comp('bot'), paint=lambda h, t: t.__setattr__('alb', t.alb * (0.55 + 0.5 * noise3(t.P, 7, 1)[..., None])))
    h.wear('shoes03', target=1200); hat(h, 'beanie', '#1c2c4a', '#69be28'); sided(shoulders(h), 'shoulderL', 'shoulderR'); finish(h)


def maggie():
    h = person('maggie', 'female', (1, 0, 0), 'middleage_caucasian_female', 1.7, old=0.3, muscle=0.7, weight=-0.2, hair='short04', hcol='#5a3a24', curl={'L': 0.4, 'R': 0.8})
    h.wear('male_casualsuit05', keep=comp('top'), paint=grime('#2a201c'), rough=0.45, target=2500)
    h.wear('female_casualsuit01', keep=comp('bot'), col='#b8bcc4', rough=0.3, metal=0.9); h.wear('shoes03', col='#8a8e96', rough=0.3, metal=0.8, target=1200); finish(h)


def brandon():
    h = person('brandon', 'male', (0, 0, 1), 'young_african_male', 1.78, muscle=0.3, weight=0.9, hair='short04', hcol='#151210', curl=0.8, brow='#151210', extra={'head/head-round': 0.6, 'stomach/stomach-pregnant-incr': 0.4})
    h.wear('male_casualsuit05', keep=comp('top'), paint=grime('#7a2a22'), grow=0.03, rough=0.6, target=2500); h.wear('male_casualsuit05', keep=comp('bot'))
    h.wear('shoes03', target=1200); finish(h)


def chris():
    h = person('chris', 'male', (0, 0, 1), 'young_african_male', 1.9, muscle=0.5, weight=0.2, curl=0.6, brow='#151210')
    h.wear('male_casualsuit02', keep=comp('top'), paint=flat('#3c4a3a')); h.wear('male_casualsuit02', keep=comp('bot'))
    h.wear('shoes03', target=1200); hat(h, 'cap', '#9aa0a8'); finish(h)


def yolanda():
    h = person('yolanda', 'female', (0.6, 0.2, 0.2), 'middleage_caucasian_female', 1.5, old=0.45, weight=1.0, hair='rehmanpolanski_hair_bun_brown', hcol='#2a1e18', tint=(0.82, 0.68, 0.58), curl=0.7,
               extra={'head/head-round': 0.7, 'head/head-fat-incr': 0.6, 'stomach/stomach-pregnant-incr': 0.5})
    scrubs(h, '#3a8a8a', True); h.wear('shoes05', target=1000); finish(h)


def imani():
    h = person('imani', 'female', (0.1, 0, 0.9), 'young_african_female', 1.65, muscle=0.1, weight=-0.9, hair='ponytail01', hcol='#151210', brow='#151210', curl=0.8, extra={'eyes/*-eye-bag-incr': 0.8})
    scrubs(h, '#6a4a8a'); h.wear('shoes05', target=1000); finish(h)


def agatha():
    h = person('agatha', 'female', (1, 0, 0), 'old_caucasian_female', 1.55, old=1.0, weight=0.3, curl=0.7, brow='#8a8480', eyes='grey', extra={'eyes/*-eye-scale-incr': 1.0, 'head/head-age-incr': 1.0, 'nose/nose-volume-incr': 0.6})
    h.wear('toigo_fisherman_sweater', paint=grime('#5a4a3a'), grow=0.02, target=2000); h.wear('toigo_wool_pants', col='#3a3a44'); h.wear('shoes03', target=1000)
    hat(h, 'trapper', '#b02020', '#151515')
    g = sc(); cols = ['#8a6a2a', '#4a6a4a', '#7a3a5a', '#3a5a7a']
    for i, c in enumerate(cols): M(g, f's{i}', 'cloth', c, '#2a2420', scale=200, bump=1)
    nk = h.J['neck']
    for i in range(4): g.use(f's{i}', 'upperChest'); g.torus(nk + [0, 0.03 - i * 0.035, 0.01], 0.085 + i * 0.012, 0.035, R=(10 - i * 7, 0, (i % 2) * 12 - 6), k=0.01)
    g.use('s1', 'upperChest'); g.cone(nk + [0.06, -0.05, 0.12], nk + [0.08, -0.45, 0.17], 0.035, 0.03, sq=(1.3, 0.4))
    g.use('s2', 'upperChest'); g.cone(nk + [-0.05, -0.05, 0.12], nk + [-0.1, -0.35, 0.17], 0.035, 0.03, sq=(1.3, 0.4))
    h.sculpt('scarf', g, 1200, 0.006, bone='upperChest', res=256, weight=1.2); finish(h)


def elle():
    h = person('elle', 'female', (1, 0, 0), 'old_caucasian_female', 1.58, old=1.0, weight=-0.3, hair='short01', hcol='#d8d4d0', brow='#a8a4a0', eyes='blue')
    h.wear('toigo_fisherman_sweater', paint=grime('#b07a9a'), grow=0.01, target=1800); h.wear('toigo_wool_pants', col='#6a6a7a'); h.wear('shoes05', col='#c8a0b0', target=800); finish(h, 1800)


def elder():
    h = person('elder', 'male', (0.8, 0.1, 0.1), 'old_caucasian_male', 1.7, old=1.0, weight=0.1, brow='#a8a4a0', eyes='grey')
    h.wear('male_casualsuit03', keep=comp('top'), target=2000); h.wear('male_casualsuit03', keep=comp('bot'), col='#6a6050'); h.wear('shoes03', target=800); hat(h, 'vet', '#1a2440'); finish(h, 1800)


def elder2():
    h = person('elder2', 'female', (0.2, 0.2, 0.6), 'old_african_female', 1.6, old=1.0, weight=0.5, hair='short03', hcol='#b8b4b0', brow='#6a6460')
    h.wear('toigo_fisherman_sweater', paint=grime('#6a8ab0'), grow=0.01, target=1800, mask=-1.0); h.wear('toigo_wool_pants', col='#4a4a5a'); h.wear('shoes05', target=800); finish(h, 1800)


def lexis():
    h = person('lexis', 'female', (0.1, 0.9, 0), 'young_asian_female', 1.65, weight=-1.0, muscle=0.0, hair='ponytail01', hcol='#d8b870', brow='#8a6a40', eyes='green',
               extra={'head/head-scale-horiz-decr': 1.6, 'head/head-scale-vert-incr': 0.6, 'chin/chin-triangle': 0.8, 'eyes/*-eye-scale-incr': 0.5, 'torso/torso-scale-horiz-decr': 0.6})
    h.wear('female_elegantsuit01', paint=flat('#1a1a1e')); h.wear('shoes03', target=800); finish(h)


def lijun():
    h = person('lijun', 'male', (0, 1, 0), 'young_asian_male', 1.74, hair='short04', hcol='#151210', brow='#151210', extra={'head/head-oval': 0.5})
    h.wear('male_worksuit01', target=3000); h.wear('shoes03', target=1000); finish(h)


def zhang():
    h = person('zhang', 'male', (0, 1, 0), 'middleage_asian_male', 1.78, old=0.3, muscle=0.5, weight=0.3, brow='#151210', extra={'head/head-square': 0.6})
    h.wear('male_casualsuit04', keep=comp('top'), paint=flat('#8a8478')); h.wear('male_casualsuit04', keep=comp('bot'), col='#4a4a40'); h.wear('shoes03', target=1000); finish(h)


def parsons():
    h = person('parsons', 'female', (1, 0, 0), 'old_caucasian_female', 1.6, old=0.9, weight=0.4, brow='#6a6460', extra={'expression/units/caucasian/eyebrows-left-down': 0.8, 'expression/units/caucasian/eyebrows-right-down': 0.8})
    h.wear('toigo_fisherman_sweater', paint=grime('#c8b8d8'), grow=0.015, target=1800); h.wear('toigo_wool_pants', col='#c8b8d8'); hat(h, 'towel', '#e8e0d0', '#c8c0b0'); finish(h, 1800)


def crawler():
    h = person('crawler', 'male', (0.5, 0.3, 0.2), 'young_caucasian_male2', 1.8, muscle=0.6, hair='short01', hcol='#4a3020', curl=0.8, stubble=0.3)
    h.wear('male_casualsuit02', keep=comp('top'), paint=flat('#b0b0b0'), mask=-1.0); h.wear('male_casualsuit02', keep=comp('bot')); h.wear('shoes03', target=1000); finish(h, 2000)


def crawler2():
    h = person('crawler2', 'female', (0.5, 0.3, 0.2), 'young_caucasian_female', 1.7, muscle=0.5, hair='ponytail01', hcol='#7a3a1a', curl=0.8)
    h.wear('female_casualsuit01', keep=comp('top'), paint=flat('#b0b0b0'), mask=-1.0); h.wear('female_casualsuit01', keep=comp('bot')); h.wear('shoes03', target=1000); finish(h, 2000)


CAST = ['carl', 'frank', 'maggie', 'brandon', 'chris', 'yolanda', 'imani', 'agatha', 'elle', 'elder', 'elder2', 'lexis', 'lijun', 'zhang', 'parsons', 'crawler', 'crawler2']
if __name__ == '__main__':
    for n in sys.argv[1:] or CAST:
        print('==', n, flush=True)
        try: globals()[n]()
        except Exception:
            import traceback; traceback.print_exc()
