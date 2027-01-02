"""Branchlet sprays for tree foliage: shoots carrying scanned leaves in species-like arrangements.

Each builder returns a foliage.Spray about one unit tall whose stem enters at (0, -0.5, 0).
"""
import math
import numpy as np
from .foliage import Spray, along, sprites, blade_tex, solid, UP, FWD
from .meshkit import nrm, perp, rot, rand_unit, card


def leaves(src, color, keep=0.3, **kw):
    return sprites(src, color=color, keep=keep, **kw)


def shoot(S, sp, o, d, L, k, lvl=0, depth=2):
    """One shoot with side shoots and leaves. k holds the species parameters."""
    r = S.r
    P = S.path(o, d, L, 6, curl=np.array([0, k.get('curl', 0.0), 0]) * (1 if lvl else 0.5), wob=k.get('wob', 0.1), flat=0.6)
    th = k.get('thick', 0.008) * (0.65 ** lvl) * (0.6 + L)
    S.twig(P, th, th * 0.35, sides=4)
    if lvl < depth:
        n = k.get('side', 5) if lvl == 0 else k.get('sub', 2)
        n = max(0, int(round(n * r.uniform(0.75, 1.25))))
        sg = r.choice([-1, 1])
        for i in range(n):
            t0 = k.get('start', 0.15)
            t = t0 + (0.8 - t0) * (i + r.uniform(0.1, 0.9)) / n
            p, tg = along(P, t); sg = -sg if r.random() < 0.85 else sg
            ang = r.uniform(*k.get('angle', (0.55, 1.0))) * (1.15 - 0.45 * t)
            ax = nrm(FWD + r.normal(size=3) * k.get('twist', 0.45))
            cd = rot(tg, ax, sg * ang)
            cl = L * k.get('reach', 0.6) * (1.05 - k.get('taper', 0.55) * t) * r.uniform(0.7, 1.2)
            shoot(S, sp, p, cd, cl, k, lvl + 1, depth)
    ll = k.get('leaf', 0.14); mode = k.get('mode', 'alt')
    cnt = int(round(k.get('per', 8) * r.uniform(0.75, 1.25) * (0.7 if lvl == 0 and depth else 1.0)))
    grp = S.tint(k.get('gvar', 0.08), k.get('ghue', 0.05))
    face0 = nrm(FWD + r.normal(size=3) * k.get('face', 0.35))
    for i in range(cnt):
        if mode == 'tuft':      # rosettes crowded at the tip
            t = 1 - (r.random() ** 2.2) * k.get('span', 0.5)
        else:
            t = 1 - (i + r.uniform(0, 0.6)) / cnt * k.get('span', 0.85)
        t = min(t, 0.999); p, tg = along(P, t)
        if mode == 'tuft':
            ax = rot(FWD, tg, r.uniform(-1.6, 1.6))
            ld = rot(tg, ax, r.uniform(0.25, 1.35))
        else:
            sg = 1 if i % 2 else -1
            ax = nrm(face0 + r.normal(size=3) * 0.3)
            ld = rot(tg, ax, sg * r.uniform(0.5, 1.1) * (1.1 - 0.6 * t ** 3))
        ld = nrm(ld + np.array([0, -k.get('droop', 0.1), 0]))
        s = sp[r.integers(len(sp))]
        size = ll * r.uniform(0.75, 1.2) * (0.8 + 0.3 * t if mode != 'tuft' else 1.0)
        col = grp * S.tint(k.get('var', 0.12), k.get('hue', 0.06))
        S.leaf(s, p, ld, size, face=face0, roll=k.get('roll', 0.6), bend=r.uniform(0.05, 0.35), fold=r.uniform(0.05, 0.3), col=col, segs=3, across=2)


def spray(seed, sp, **k):
    S = Spray(seed, k.get('bark', (0.08, 0.065, 0.05)))
    shoot(S, sp, np.array([0, -0.5, 0]), nrm([S.r.normal() * 0.12, 1, 0]), k.get('main', 0.8), k, 0, k.get('depth', 2))
    return S


def bough(seed, make, n=9, fan=0.9, scale=0.5, bark=(0.08, 0.065, 0.05), hang=0.0, depth=0.25, variants=4):
    """A whole bough for distant LODs: sprays set along a forked limb."""
    S = Spray(seed, bark); r = S.r
    lib = [make(seed * 31 + i) for i in range(variants)]
    o = np.array([0, -0.5, 0])
    M = S.path(o, UP, 0.55, 6, wob=0.1); S.twig(M, 0.008, 0.004)
    limbs = [M]
    for i in range(4):
        p, tg = along(M, 0.12 + 0.2 * i)
        P = S.path(p, rot(tg, FWD, (1 if i % 2 else -1) * r.uniform(0.6, 1.0) * fan), 0.42 * (1 - i * 0.12), 4, wob=0.12); S.twig(P, 0.005, 0.003); limbs.append(P)
    for i in range(n):
        P = limbs[i % len(limbs)]; t = 0.999 if i < len(limbs) else r.uniform(0.2, 0.95)
        p, tg = along(P, t)
        d = nrm(tg + r.normal(size=3) * [0.45, 0.3, 0.25] * (0.4 if i < len(limbs) else 1) - UP * hang)
        # frame: +y of the spray goes along d, +z stays roughly toward the viewer
        x = nrm(np.cross(d, FWD + r.normal(size=3) * 0.4)); z = np.cross(x, d)
        Rm = np.stack([x, d, z], 1); kk = scale * r.uniform(0.8, 1.15)
        base = p - d * 0.08 * kk + [0, 0, r.normal() * depth * 0.3]
        S.S.extend(lib[r.integers(len(lib))].S, lambda Q, Rm=Rm, kk=kk, base=base: ((Q - o) * kk) @ Rm.T + base, lambda N, Rm=Rm: N @ Rm.T, r.uniform(0.8, 1.12))
    return S


class Needles:
    def __init__(self, S, color, tip, trans=0.5):
        self.S = S
        self.mats = [S.mat(blade_tex(np.asarray(color) * k, np.asarray(tip) * k, 6, 24, trans, 0.35)) for k in (0.8, 1.0, 1.2)]
        self.buf = {m: ([], [], []) for m in self.mats}

    def add(self, p, d, l, w, n, col, m):
        sd = np.cross(d, FWD + self.S.r.normal(size=3) * 0.4); sd = sd / (np.linalg.norm(sd) + 1e-9) * w
        b = self.buf[self.mats[m]]; b[0].append((p - sd, p + sd, p + d * l + sd, p + d * l - sd)); b[1].append(n); b[2].append(col)

    def flush(self):
        uv = np.array([[0, 1], [1, 1], [1, 0], [0, 0]], float)
        for m, (q, n, c) in self.buf.items():
            if not q: continue
            k = len(q); I = (np.array([[0, 1, 2], [0, 2, 3]])[None] + np.arange(k)[:, None, None] * 4).reshape(-1, 3)
            self.S.S.add(np.array(q).reshape(-1, 3), I, np.tile(uv, (k, 1)), np.repeat(np.array(n), 4, 0), np.repeat(np.array(c), 4, 0), m)


def spruce(seed, color=(0.03, 0.052, 0.028), n_side=12, needle=0.04, dens=1.0, width=0.55, tip=(0.06, 0.09, 0.035), levels=2, hang=0.0, w=0.16):
    """A spruce or fir bough: a flat herringbone of needled shoots."""
    S = Spray(seed, (0.07, 0.05, 0.035)); r = S.r
    N = Needles(S, color, tip)

    def cover(P, L, lvl):
        cnt = int(L / needle * 11 * dens); grp = S.tint(0.12, 0.04)
        seg = np.cumsum(np.r_[0, np.linalg.norm(np.diff(P, axis=0), axis=1)]); seg /= seg[-1]
        T = np.diff(P, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True)
        for t in r.random(cnt):
            i = min(len(T) - 1, np.searchsorted(seg, t, 'right') - 1); u = (t - seg[i]) / (seg[i + 1] - seg[i])
            p = P[i] * (1 - u) + P[i + 1] * u; tg = T[i]
            s1 = np.cross(tg, FWD); s1 /= np.linalg.norm(s1) + 1e-9
            a = r.uniform(0, 6.283); rad = math.cos(a) * s1 + math.sin(a) * FWD * 0.6
            d = tg * 0.8 + rad * 0.75; d /= np.linalg.norm(d)
            l = needle * r.uniform(0.7, 1.2) * (1 - 0.45 * max(0, t - 0.75) * 4)
            young = t > 0.7 and r.random() < 0.7
            N.add(p, d, l, l * w, nrm(rad + FWD * 0.5), grp * r.uniform(0.85, 1.15), 2 if young else r.integers(2))

    def grow(o, d, L, lvl):
        P = S.path(o, d, L, 5, curl=(0, 0.25 - hang, 0), wob=0.07, flat=0.4)
        if lvl < 2: S.twig(P, 0.007 * (1 - lvl * 0.4), 0.002, sides=3)
        if lvl < levels:
            k = n_side if lvl == 0 else max(1, int(L / 0.055))
            for i in range(k):
                t = (0.06 if lvl == 0 else 0.15) + 0.85 * (i + r.random() * 0.7) / k
                for sg in ((1, -1) if lvl == 0 else ((1,) if i % 2 else (-1,))):
                    if r.random() < 0.1: continue
                    p, tg = along(P, min(t, 0.99))
                    cd = nrm(rot(tg, FWD, sg * r.uniform(0.75, 1.05)) + [0, 0, r.normal() * 0.18])
                    cl = (L * width * (1 - t * 0.85) * min(1, 0.6 + t * 3) if lvl == 0 else min(0.16, L * 0.45) * (1 - t * 0.5)) * r.uniform(0.65, 1.15)
                    if cl > 0.02: grow(p, cd, cl, lvl + 1)
        if lvl or levels == 0: cover(P, L, lvl)
        else: cover(P[2:], L * 0.6, lvl)
    grow(np.array([0, -0.5, 0]), UP, 0.95, 0)
    N.flush(); return S


def pine(seed, color=(0.035, 0.058, 0.028), tufts=22, needle=0.1, per=220, tip=(0.06, 0.085, 0.035), spread=1.0):
    """Pine shoots: woody forks ending in brushes of long needles."""
    S = Spray(seed, (0.06, 0.045, 0.035)); r = S.r; N = Needles(S, color, tip)

    def brush(P):
        grp = S.tint(0.12, 0.04)
        for _ in range(per):
            t = r.uniform(0.2, 0.999); p, tg = along(P, t)
            s1 = perp(tg); s2 = np.cross(tg, s1); a = r.uniform(0, 6.283); rad = math.cos(a) * s1 + math.sin(a) * s2
            d = nrm(tg * (0.3 + t * 1.1) + rad); l = needle * r.uniform(0.7, 1.2)
            N.add(p, d, l, 0.0045, nrm(rad + FWD * 0.4), grp * r.uniform(0.85, 1.15), 2 if t > 0.85 else r.integers(2))
    M = S.path([0, -0.5, 0], UP, 0.6, 6, wob=0.12); S.twig(M, 0.009, 0.005)
    ends = [M]
    for i in range(6):
        p, tg = along(M, 0.15 + 0.12 * i)
        P = S.path(p, nrm(rot(tg, FWD, (1 if i % 2 else -1) * r.uniform(0.6, 1.1) * spread) + [0, 0, r.normal() * 0.3]), r.uniform(0.3, 0.45) * (1 - i * 0.07), 4, curl=(0, 0.5, 0), wob=0.12)
        S.twig(P, 0.006, 0.004); ends.append(P)
    for i in range(tufts):
        E = ends[i % len(ends)]; p, tg = along(E, 0.999 if i < len(ends) else r.uniform(0.3, 0.95))
        d = nrm(tg * 0.6 + UP * 0.5 + r.normal(size=3) * [0.6, 0.2, 0.35])
        P = S.path(p, d, needle * r.uniform(1.3, 2.0), 3, wob=0.05); S.twig(P, 0.005, 0.004, sides=3); brush(P)
    N.flush(); return S


# ------------------------------------------------------------------ species
C_OAK, C_BEECH, C_BIRCH = (0.05, 0.078, 0.03), (0.062, 0.098, 0.03), (0.075, 0.11, 0.034)
KINDS = {
    'oak': (lambda: leaves('LeafSet016', C_OAK, 0.2), dict(mode='tuft', side=8, sub=4, leaf=0.15, per=16, span=0.7, reach=0.68, start=0.1, wob=0.18, angle=(0.6, 1.1), roll=0.7, thick=0.009)),
    'beech': (lambda: leaves('LeafSet024', C_BEECH, 0.2), dict(mode='alt', side=7, sub=3, leaf=0.12, per=10, span=0.9, reach=0.65, wob=0.08, angle=(0.7, 1.05), roll=0.55, twist=0.3, thick=0.007, bark=(0.1, 0.09, 0.08))),
    'birch': (lambda: leaves('LeafSet014', C_BIRCH, 0.2), dict(mode='alt', side=9, sub=3, leaf=0.12, per=14, span=0.95, reach=0.75, wob=0.1, angle=(0.45, 0.85), roll=0.8, thick=0.006, bark=(0.07, 0.05, 0.04), droop=-0.3)),
    'hazel': (lambda: leaves('LeafSet009', (0.058, 0.092, 0.03), 0.2), dict(mode='alt', side=7, sub=3, leaf=0.15, per=10, span=0.85, reach=0.6, wob=0.1, angle=(0.5, 0.95), roll=0.6)),
    'bush': (lambda: leaves('LeafSet022', (0.05, 0.082, 0.03), 0.2), dict(mode='alt', side=8, sub=3, leaf=0.14, per=13, span=0.9, reach=0.65, wob=0.14, angle=(0.6, 1.1), roll=0.7, start=0.08)),
}
SOURCES = {'oak': 'LeafSet016', 'beech': 'LeafSet024', 'birch': 'LeafSet014', 'hazel': 'LeafSet009', 'bush': 'LeafSet022'}


def small(kind, seed):
    f, k = KINDS[kind]; return spray(seed, f(), **k)


def large(kind, seed, n=13):
    f, k = KINDS[kind]
    return bough(seed, lambda s: spray(s, f(), **{**k, 'leaf': k['leaf'] * 1.25, 'per': k['per'] * 0.8}), n=n, scale=0.4, fan=1.1, bark=k.get('bark', (0.08, 0.065, 0.05)))


def _boughs(make, n=7, scale=0.5, **kw):
    return lambda seed: bough(seed, make, n=n, scale=scale, variants=3, **kw)


SPRUCE = dict(color=(0.034, 0.058, 0.03), tip=(0.065, 0.095, 0.04))
RECIPES = {}
for _i, _k in enumerate(KINDS):
    RECIPES[_k] = (lambda k, o: lambda i: small(k, o + i))(_k, 100 * (_i + 1))
    RECIPES[_k + '_b'] = (lambda k, o: lambda i: large(k, o + i))(_k, 100 * (_i + 1) + 50)
RECIPES['spruce'] = lambda i: spruce(700 + i, **SPRUCE)
RECIPES['spruce_b'] = lambda i: bough(750 + i, lambda s: spruce(s, n_side=9, needle=0.06, dens=0.8, **SPRUCE), n=9, scale=0.5, fan=1.2, variants=3)
RECIPES['pine'] = lambda i: pine(800 + i)
RECIPES['pine_b'] = lambda i: bough(850 + i, lambda s: pine(s, tufts=14, needle=0.13, per=160), n=8, scale=0.5, fan=1.1, variants=3)


# ------------------------------------------------------------------ undergrowth and dry country
def scales(seed, color=(0.06, 0.078, 0.05), tip=(0.09, 0.11, 0.065), n=16, bark=(0.1, 0.075, 0.06)):
    """Juniper and cypress foliage: dense, irregular cords of scale leaves."""
    S = Spray(seed, bark); r = S.r; N = Needles(S, color, tip, 0.4)

    def cord(o, d, L, lvl, grp):
        P = S.path(o, d, L, 4, curl=(0, 0.3, 0), wob=0.2, flat=0.7)
        if lvl < 2: S.twig(P, 0.008 * (0.6 ** lvl), 0.003, sides=3)
        if lvl < 3:
            k = (n // 2, 6, 4)[lvl]
            for i in range(k):
                t = (0.2 if lvl == 0 else 0.1) + 0.75 * (i + r.random()) / k
                p, tg = along(P, min(t, 0.99))
                cd = rot(tg, nrm(FWD + r.normal(size=3) * 0.5), (1 if i % 2 else -1) * r.uniform(0.5, 1.0))
                cord(p, cd, L * (0.55 if lvl == 0 else 0.5) * (1.1 - 0.6 * t) * r.uniform(0.7, 1.2), lvl + 1, grp if lvl else S.tint(0.12, 0.04))
        if lvl >= 1:
            for t in r.random(int(L * 500)):
                p, tg = along(P, min(t, 0.999)); j = r.normal(size=3); j /= np.linalg.norm(j)
                N.add(p, nrm(tg + j * 0.8), 0.03 * r.uniform(0.7, 1.3), 0.007, nrm(j + FWD * 0.6), grp * r.uniform(0.85, 1.15), 2 if t > 0.8 and lvl == 3 else r.integers(2))
    cord(np.array([0, -0.5, 0]), UP, 0.85, 0, np.ones(3))
    N.flush(); return S


def brush(seed, color, tip, bark=(0.14, 0.12, 0.1), stems=7, leaf=0.05, per=60, w=0.2, bare=0.25, flowers=None, nfl=0):
    """Wiry shrub shoots fanning upward, clothed in tiny leaves."""
    S = Spray(seed, bark); r = S.r; N = Needles(S, color, tip, 0.5); ends = []

    def grow(o, d, L, lvl):
        P = S.path(o, d, L, 5, curl=(0, 0.5, 0), wob=0.16, flat=0.6)
        S.twig(P, 0.007 * (0.6 ** lvl), 0.0025, sides=3)
        if lvl < 2:
            k = 6 if lvl == 0 else 3
            for i in range(k):
                t = bare + (0.9 - bare) * (i + r.random()) / k; p, tg = along(P, t)
                grow(p, rot(tg, nrm(FWD + r.normal(size=3) * 0.5), r.choice([-1, 1]) * r.uniform(0.35, 0.8)), L * 0.45 * (1.1 - 0.6 * t) * r.uniform(0.7, 1.2), lvl + 1)
        ends.append(P[-1]); grp = S.tint(0.12, 0.05)
        for t in 1 - r.random(int(per * (0.6 + L))) ** 1.3 * 0.8:
            p, tg = along(P, min(t, 0.999)); j = r.normal(size=3); j /= np.linalg.norm(j)
            l = leaf * r.uniform(0.7, 1.3)
            N.add(p, nrm(tg * 0.8 + j), l, l * w, nrm(j + FWD * 0.7), grp * r.uniform(0.85, 1.15), 2 if t > 0.75 else r.integers(2))
    for i in range(stems):
        a = (i / (stems - 1) - 0.5) * 1.7 + r.normal() * 0.1
        grow(np.array([r.normal() * 0.03, -0.5, r.normal() * 0.05]), np.array([math.sin(a), math.cos(a), r.normal() * 0.2]), 0.8 * r.uniform(0.7, 1.1) * (1 - 0.2 * abs(a)), 0)
    N.flush()
    if flowers:
        from .foliage import flower_head
        for _ in range(nfl):
            flower_head(S, ends[r.integers(len(ends))] + [0, 0, 0.08], nrm([r.normal() * 0.5, 0.4, 1]), 0.025, flowers, center=flowers, petals=5, pw=0.8)
    return S


def sward(seed, c0=(0.04, 0.065, 0.018), c1=(0.1, 0.14, 0.04), n=220, dry=(0.3, 0.25, 0.12), dry_k=0.2, heads=0, head_src='Foliage002', head_col=None, weeds=0, weed_src='LeafSet020', width=0.014, spread=0.3, bend=0.4, h=0.85):
    """A clump of meadow: blades, scanned seed heads and broad weeds."""
    from .foliage import tuft

    def extra(S):
        r = S.r
        if heads:
            sp = [q for q in sprites(head_src, color=head_col, keep=0.5, res=512, min_px=1500, max_n=12) if q.aspect < 0.16 and q.tex.shape[0] > 300] or sprites(head_src, color=head_col, keep=0.5, res=512, min_px=400)[:1]
            for _ in range(heads):
                x = r.normal() * 0.12; S.leaf(sp[r.integers(len(sp))], [x, -0.5, r.normal() * 0.08], nrm([x * 1.5 + r.normal() * 0.12, 1, 0]), h * r.uniform(0.95, 1.3), roll=0.3, bend=0.1, fold=0, col=S.tint(0.12, 0.04), segs=4, across=1)
        if weeds:
            sp = sprites(weed_src, color=tuple(np.asarray(c1) * 0.75), keep=0.2)
            for _ in range(weeds):
                a = r.uniform(-1.2, 1.2); S.leaf(sp[r.integers(len(sp))], [r.normal() * 0.05, -0.5, r.normal() * 0.1], nrm([math.sin(a), math.cos(a), r.normal() * 0.3]), h * r.uniform(0.35, 0.6), roll=0.6, bend=0.3, col=S.tint(0.12, 0.05), segs=4)
    return tuft(seed, c0, c1, n=n, h=h, spread=spread, width=width, bend=bend, dry=dry, dry_k=dry_k, base=0.16, heads=extra)


def herb(seed, src='LeafSet005', color=(0.06, 0.1, 0.03), n=14, L=0.6, spread=0.9):
    """A rosette of broad leaves, such as dock or corn lily."""
    S = Spray(seed); r = S.r; sp = sprites(src, color=color, keep=0.2)
    for i in range(n):
        a = (i / (n - 1) - 0.5) * 2 * spread + r.normal() * 0.1
        S.leaf(sp[r.integers(len(sp))], [r.normal() * 0.04, -0.5, r.normal() * 0.1], nrm([math.sin(a), math.cos(a) + 0.2, r.normal() * 0.4]), L * r.uniform(0.7, 1.1) * (1 - 0.25 * abs(a)), roll=0.6, bend=0.3, fold=0.25, col=S.tint(0.12, 0.05), segs=5)
    return S


from . import foliage as _F
KINDS['scrub'] = (lambda: _F.L('small'), dict(mode='alt', side=9, sub=4, leaf=0.1, per=14, span=0.8, reach=0.65, wob=0.22, angle=(0.5, 1.0), roll=0.8, start=0.1, bark=(0.12, 0.1, 0.08)))
KINDS['gorse'] = (lambda: leaves('LeafSet022', (0.045, 0.07, 0.03), 0.2), dict(mode='tuft', side=9, sub=4, leaf=0.1, per=16, span=0.7, reach=0.65, wob=0.16, angle=(0.5, 1.0), roll=0.8, start=0.08))
SOURCES.update(scrub='searsia_lucida', gorse='LeafSet022', fern='fern_02', sward='Foliage002', sward2='Foliage004', weeds='LeafSet020', herb='LeafSet005', drygrass='Foliage002', marram='Foliage004')
for _i, _k in enumerate(('scrub', 'gorse')):
    RECIPES[_k] = (lambda k, o: lambda i: small(k, o + i))(_k, 1100 + 100 * _i)
    RECIPES[_k + '_b'] = (lambda k, o: lambda i: large(k, o + i))(_k, 1150 + 100 * _i)
JUN = dict(color=(0.055, 0.072, 0.045), tip=(0.085, 0.105, 0.06))
RECIPES['juniper'] = lambda i: scales(900 + i, **JUN)
RECIPES['juniper_b'] = lambda i: bough(950 + i, lambda s: scales(s, n=12, **JUN), n=16, scale=0.55, fan=1.2, variants=3, bark=(0.1, 0.075, 0.06))
CYP = dict(color=(0.03, 0.05, 0.026), tip=(0.05, 0.075, 0.035))
RECIPES['cypress'] = lambda i: scales(1000 + i, **CYP)
RECIPES['cypress_b'] = lambda i: bough(1050 + i, lambda s: scales(s, n=12, **CYP), n=16, scale=0.55, fan=1.3, variants=3)
RECIPES['sage'] = lambda i: brush(1300 + i, (0.085, 0.1, 0.075), (0.13, 0.145, 0.115))
RECIPES['sage_b'] = lambda i: bough(1350 + i, lambda s: brush(s, (0.085, 0.1, 0.075), (0.13, 0.145, 0.115), leaf=0.07, per=45), n=8, scale=0.55, fan=1.2, variants=3)
RECIPES['fern'] = lambda i: _F.fern_cell(i)
RECIPES['sward'] = lambda i: sward(1400 + i, heads=10, dry_k=0.15 + 0.25 * i, head_col=(0.2, 0.17, 0.08))
RECIPES['sward2'] = lambda i: sward(1410 + i, heads=12, head_src='Foliage004', head_col=(0.16, 0.16, 0.07), dry_k=0.3)
RECIPES['weeds'] = lambda i: sward(1420 + i, n=140, weeds=14, h=0.7)
RECIPES['herb'] = lambda i: herb(1430 + i)
RECIPES['flowers'] = lambda i: _F.flowers(90 + i, [[(_F.WHITE, 'daisy'), (_F.WHITE, 'umbel'), (_F.YEL, 'cup')], [(_F.YEL, 'cup'), (_F.VIO, 'spike'), (_F.WHITE, 'daisy')]][i % 2])
RECIPES['drygrass'] = lambda i: sward(1440 + i, c0=(0.1, 0.08, 0.045), c1=(0.3, 0.25, 0.14), n=240, width=0.011, heads=8, head_col=(0.3, 0.24, 0.13), dry=(0.36, 0.3, 0.18), dry_k=0.4, spread=0.45)
RECIPES['marram'] = lambda i: sward(1450 + i, c0=(0.07, 0.08, 0.045), c1=(0.18, 0.19, 0.1), n=200, width=0.013, heads=6, head_src='Foliage004', head_col=(0.3, 0.26, 0.15), dry=(0.34, 0.29, 0.18), dry_k=0.35, bend=0.5)
