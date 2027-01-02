# python3 sculpt.py <workdir> [names...] : sculpts the alien busts that aliens.py renders.
# x right, -y toward the viewer, z up.
import sys, os, json, math
import numpy as np
from sdf import Sculpt, norm
from tex import fbm, vnoise
from kit import rot, bez

def curve(pts, n=6): return bez(pts, n)
def taper(a, b, n, p=1.0): return a + (b - a) * np.linspace(0, 1, n) ** p


class Bust:
    def __init__(s): s.parts = {}; s.eyes = []; s.extra = {}; s.hair = None
    def __call__(s, name, **m): s.parts[name] = (Sculpt(), m); return s.parts[name][0]
    def eye(s, c, r, look=(0, -1, 0), col=(0.8, 0.05, 0.03), slit=False, glow=0.3): s.eyes.append(dict(c=list(map(float, c)), r=r, look=list(map(float, norm(np.array(look, float)))), col=col, slit=slit, glow=glow))
    def save(s, path, cell=0.004):
        out = {}; meta = {'parts': {}, 'eyes': s.eyes, **s.extra}
        for k, (sc, m) in s.parts.items():
            disp = m.pop('disp', None); tint = m.pop('tint', None); v, t = sc.mesh(m.pop('cell', cell), disp, 0.02)
            if tint: out[k + '_c'] = tint(v).astype(np.float32); m['painted'] = 1
            out[k + '_v'] = v.astype(np.float32); out[k + '_t'] = t.astype(np.int32); meta['parts'][k] = m
        if s.hair: out['hair'] = s.hair[0].astype(np.float32); meta['hair'] = s.hair[1]
        np.savez(path, meta=json.dumps(meta), **out)


def wrinkle(a=0.002, f=60): return lambda p: (fbm(p * f, 3) - 0.5) * a * 2


def onto(S, p, n=6):
    """Pulls points onto the surface of a sculpt and returns them with normals."""
    p = np.array(p, float); e = 0.001
    def grad(q): return norm(np.stack([S.field(q + d) - S.field(q - d) for d in np.eye(3) * e], -1))
    for _ in range(n): p = p - grad(p) * S.field(p)[:, None]
    return p, grad(p)


def strands(roots, nrm, length, flow, rng, K=7, droop=0.5, clump=0.5, wave=0.1):
    """Hair grown from roots, combed along `flow` and gathered into locks."""
    n = len(roots); t = np.linspace(0, 1, K)[None, :, None]
    L = np.broadcast_to(length, (n,))[:, None, None] * rng.uniform(0.75, 1.15, (n, 1, 1))
    d0 = norm(nrm + flow * 0.6); d1 = norm(flow + nrm * 0.25 + np.array((0, 0, -droop)))
    P = np.zeros((n, K, 3)); P[:, 0] = roots - nrm * 0.003
    for k in range(1, K):
        u = k / (K - 1); P[:, k] = P[:, k - 1] + norm(d0 * (1 - u) + d1 * u) * L[:, 0] / (K - 1)
    P += rng.normal(0, 1, (n, 1, 3)) * L * wave * t ** 1.5
    P += np.sin(t * 7 + rng.uniform(0, 6, (n, 1, 3))) * L * 0.03 * t
    G = P[rng.choice(n, max(4, n // 40), replace=False)]
    near = np.argmin(((roots[:, None] - G[None, :, 0]) ** 2).sum(-1), 1)
    return P + (G[near] - P) * clump * t ** 1.2


def glatun(jaw=0.0, snout=1.0, skin=(0.035, 0.10, 0.30), mane=(0.8, 0.8, 0.82), cloth=(0.25, 0.08, 0.06), trim=(0.8, 0.6, 0.2), bulk=1.0, crest=1.0, old=0.0, seed=1, style='tunic', brow=0.0, ear=1.0):
    B = Bust(); rng = np.random.default_rng(seed); A = lambda *v: np.array(v, float)
    L = 0.085 * snout; y0 = -0.06; tipy = y0 - L
    def folds(p):
        # creases across the snout and fine grain
        along = np.clip((-p[:, 1] - 0.07) / 0.05, 0, 1) * np.clip((p[:, 2] + 0.06) / 0.03, 0, 1)
        w = (np.sin(p[:, 1] * 300 + fbm(p * 30, 2) * 10) * 0.5 + 0.5) * np.clip(fbm(p * 35 + 5, 2) * 3 - 1.1, 0, 1)
        neck = np.clip((-p[:, 2] - 0.12) / 0.04, 0, 1)
        return (fbm(p * 70, 3) - 0.5) * (0.0012 + old * 0.002) + w ** 3 * along * (0.0016 + old * 0.002) + (np.sin(p[:, 2] * 260 + fbm(p * 20, 2) * 8) * 0.5 + 0.5) ** 4 * neck * 0.0015 * (0.5 + old)
    def tint(v):
        # darker over the skull, warmer and paler at the muzzle and throat
        x, y, z = v.T; n = fbm(v * 25 + seed * 7, 3)
        top = np.clip((z - 0.02) / 0.1, 0, 1); muz = np.clip((-y - 0.08) / (L + 0.02), 0, 1); low = np.clip((-z - 0.07) / 0.08, 0, 1)
        c = np.array(skin)[None] * np.ones((len(v), 3))
        c = c * (1 - 0.45 * top[:, None]) * (0.75 + 0.5 * n[:, None])
        warm = np.array(skin) * np.array((1.9, 1.1, 1.0)) + 0.012
        c = c + (warm - c) * (0.65 * muz ** 1.5)[:, None]
        c = c + (np.array(skin) * 1.6 + 0.015 - c) * (0.5 * low)[:, None]
        spot = np.clip((fbm(v * 90 + 3, 2) - 0.62) * 8, 0, 1) * (0.3 + 0.5 * top)
        return c * (1 - 0.5 * spot[:, None])
    S = B('skin', col=skin, rough=0.42, sss=0.2, bump=0.35, scale=260, var=0.0, hide=1, tint=tint, disp=folds, cell=0.0032)
    b = bulk
    S.ball((0, 0.015, 0.03), (0.09 * b, 0.105, 0.095), 0.03)                    # cranium
    S.ball((0, -0.02, -0.035), (0.092 * b, 0.085, 0.07), 0.04)                  # cheeks
    for g in (-1, 1):
        S.ball((g * 0.06 * b, -0.03, -0.05), (0.04 * b, 0.055, 0.045), 0.04)    # jowls
        S.ball((g * 0.064 * b, -0.055, 0.002), (0.02, 0.035, 0.014), 0.03)      # cheekbone
    S.limb((0, -0.04, -0.005), (0, tipy, -0.028), 0.066 * (0.9 + 0.1 * b), 0.042, 0.04)   # snout
    S.limb((0, -0.06, 0.04), (0, tipy + 0.01, 0.0), 0.03, 0.024, 0.04)              # bridge
    tip = A(0, tipy - 0.032, -0.028)
    S.ball(tip, (0.05, 0.016, 0.04), 0.01)                                      # nose disc
    for g in (-1, 1):
        S.ball(tip + (g * 0.019, -0.016, -0.002), (0.009, 0.018, 0.014), 0.005, sub=True, rot=rot('y', g * 15))
    
    for g in (-1, 1):
        look = norm(A(g * 0.45, -1, 0.03)); e = A(g * 0.052, -0.064, 0.036); r = 0.0155
        S.limb((g * 0.02, -0.09, 0.062 - brow * 0.01), (g * 0.078, -0.05, 0.064 + brow * 0.004), 0.014, 0.012, 0.025)   # brow ridge
        S.ball(e + look * 0.016, 0.021, 0.014, sub=True)
        S.ball(e - look * 0.002, r * 1.15, 0.01)                                 # lids
        side = norm(np.cross(look, (0, 0, 1))); up = np.cross(side, look)
        R = np.column_stack([side, look, up])
        S.ball(e + look * 0.012 - up * 0.001, (0.019, 0.02, 0.0085), 0.003, sub=True, rot=R)
        B.eye(e, r, look, (0.32, 0.025, 0.015), False, 0.06)
        # ear: a flattened leaf
        root = A(g * 0.07 * b, 0.03, 0.065); d = norm(A(g * 0.8, 0.1, 0.5)); ln = 0.055 * ear
        fw = norm(np.cross(d, (0, 0.3, 1))) ; fw = norm(np.array((g * 0.3, -1, 0.2)) - d * (np.array((g * 0.3, -1, 0.2)) @ d)); wd = np.cross(d, fw)
        R = np.column_stack([d, fw, wd])
        S.ball(root + d * ln * 0.7, (ln, 0.011, 0.032), 0.02, rot=R)
        S.ball(root + d * ln * 1.35, (ln * 0.55, 0.008, 0.016), 0.015, rot=R)
        S.ball(root + d * ln * 0.85 + fw * 0.012, (ln * 0.75, 0.01, 0.021), 0.006, sub=True, rot=R)
    S.limb((0, 0.02, -0.05), (0, 0.045, -0.25), 0.07 * b, 0.086 * b, 0.04)     # neck
    # mouth
    dz = -jaw * 0.02; mz = -0.074
    S.chain([(0, 0.0, -0.075), (0, y0 - L * 0.45, -0.09 + dz * 0.6), (0, tipy + 0.02, -0.086 + dz)], [0.054 * b, 0.037, 0.022], 0.02)
    S.ball((0, -0.01, -0.115), (0.045 * b, 0.05, 0.03), 0.03)                    # throat
    S.ball((0, tipy - 0.01, mz + dz * 0.4), (0.07, 0.04 + L * 0.6, 0.003 + jaw * 0.011), 0.005, sub=True)
    M = B('mouth', col=(0.04, 0.008, 0.012), rough=0.4); M.ball((0, tipy + 0.02 + L * 0.3, mz + dz * 0.4), (0.028, L * 0.55, 0.012 + jaw * 0.016), 0.01)
    T = B('teeth', col=(0.6, 0.55, 0.44), rough=0.3, cell=0.0025)
    for i in range(-4, 5):
        if not jaw and i: continue
        t = i * 0.3; xx, yy = math.sin(t) * 0.024, tipy + 0.03 - math.cos(t) * 0.022
        T.ball((xx, yy, mz + 0.012 - jaw * 0.009), (0.0038, 0.004, 0.006), 0.001)
    # mane: real strands from the brow down the back of the neck
    N = 2600; u = rng.random(N); a = np.radians(-25 + u * 175)
    roots = np.stack([rng.normal(0, 0.016, N), 0.015 + np.sin(a) * 0.1, 0.03 + np.cos(a) * 0.095], 1)
    low = u > 0.62; roots[low] = np.stack([rng.normal(0, 0.02, low.sum()), np.full(low.sum(), 0.11), -0.0 - (u[low] - 0.62) / 0.38 * 0.2], 1)
    roots, nrm = onto(S, roots)
    flow = norm(np.stack([roots[:, 0] * 8, np.full(N, 0.9), 0.5 - u * 1.2], 1))
    ln = (0.05 + 0.07 * np.sin(np.clip(u * 1.3, 0, 1) * np.pi) ** 0.7) * crest
    B.hair = (strands(roots, nrm, ln, flow, rng, droop=0.35, clump=0.55), mane)
    # garment
    G = B('cloth', col=cloth, rough=0.75, bump=0.25, scale=500, var=0.15, weave=1, cell=0.004, disp=lambda p: (np.sin(p[:, 0] * 70 + fbm(p * 12, 2) * 9) * 0.0025 + (fbm(p * 40, 2) - 0.5) * 0.003) * np.clip((-p[:, 2] - 0.21) / 0.05, 0, 1))
    G.ball((0, 0.05, -0.40), (0.19 * b, 0.12 * b, 0.19), 0.05)
    for g in (-1, 1):
        G.limb((g * 0.06, 0.05, -0.235), (g * 0.17 * b, 0.05, -0.295), 0.058, 0.064 * b, 0.05)
        G.limb((g * 0.18 * b, 0.05, -0.30), (g * 0.21 * b, 0.04, -0.5), 0.064 * b, 0.058, 0.04)
    G.limb((0, 0.045, -0.25), (0, 0.045, -0.2), 0.102 * b, 0.094 * b, 0.02)     # standing collar
    G.limb((0, 0.045, -0.26), (0, 0.045, -0.12), 0.08 * b, 0.083 * b, 0.004, sub=True)
    G.ball((0, 0.045, -0.10), (0.2, 0.2, 0.095), 0.004, sub=True)
    F = B('trim', col=trim, rough=0.32, metal=1.0, cell=0.0028, bump=0.1, scale=200)
    ring = [A(math.cos(t) * 0.1 * b, 0.045 + math.sin(t) * 0.1 * b, -0.203) for t in np.linspace(0, 2 * np.pi, 49)]
    ring, n = onto(G, ring); ring[:, 2] = -0.203; F.chain(ring, [0.0055] * len(ring), 0.003)
    # piping laid on the cloth
    def pipe(pts, r=0.004):
        P, n = onto(G, curve(pts, 8)); P = P + n * 0.001; F.chain(P, [r] * len(P), 0.002)
    if style == 'tunic':
        for g in (-1, 1): pipe([(g * 0.07, -0.04, -0.215), (g * 0.05, -0.07, -0.26), (g * 0.012, -0.08, -0.31), (g * 0.012, -0.09, -0.45)])
        for g in (-1, 1): pipe([(g * 0.09, 0.03, -0.22), (g * 0.17 * b, 0.03, -0.24), (g * 0.25 * b, 0.03, -0.32)], 0.005)
    elif style == 'uniform':
        pipe([(0, -0.06, -0.21), (0, -0.09, -0.42)], 0.005)
        for g in (-1, 1):
            P, n = onto(G, [A(g * 0.17 * b, 0.04, -0.22)])
            G2 = F; G2.ball(P[0], (0.055, 0.04, 0.01), 0.004, rot=rot('y', g * 20))
            for i in range(3):
                Q, n = onto(G, [A(g * (0.07 + i * 0.018), -0.08, -0.29)]); F.ball(Q[0], (0.007, 0.006, 0.012), 0.002)
    else:  # robe: layered sash and a chain of office
        for k in (0, 1):
            pipe([(-0.09, -0.02, -0.22 - k * 0.02), (0.0, -0.08, -0.30 - k * 0.025), (0.12, -0.07, -0.36 - k * 0.03), (0.2, -0.03, -0.40 - k * 0.03)], 0.006 - k * 0.002)
        P, n = onto(G, curve([(-0.1, -0.03, -0.23), (0, -0.08, -0.31), (0.1, -0.03, -0.23)], 10))
        for p in P[::2]: F.ball(p + (0, -0.004, 0), 0.008, 0.003)
    P, n = onto(G, [A(0, -0.08, -0.305)])
    F.ball(P[0], (0.02, 0.01, 0.02), 0.004)
    E = B('gem', col=(0.2, 0.8, 1.0), emit=(0.2, 0.8, 1.0), k=3 + jaw * 6, cell=0.003); E.ball(P[0] + (0, -0.009, 0), 0.008, 0.002)
    B.extra = {'target': (0.0, -0.04 - (L - 0.085) * 0.5, -0.075), 'dist': 1.55 + (L - 0.085) * 1.5, 'yaw': 30, 'gain': 0.8}
    return B


def rangora(jaw=0.0, **_):
    B = Bust()
    def hide(v):
        top = np.clip((v[:, 2] + 0.06) / 0.14, 0, 1)[:, None]; band = (np.sin(v[:, 1] * 90 + v[:, 2] * 60 + fbm(v * 15, 2) * 8) * 0.5 + 0.5)[:, None]
        c = np.array((0.30, 0.25, 0.15)) * (1 - top) + np.array((0.10, 0.11, 0.045)) * top
        return c * (1 - 0.55 * top * np.clip(band * 2 - 0.8, 0, 1)) * (0.7 + 0.6 * fbm(v * 40, 3))[:, None]
    S = B('skin', col=(0.13, 0.15, 0.06), rough=0.42, sss=0.1, bump=0.8, scale=160, var=0.0, scales=1, tint=hide, disp=wrinkle(0.004, 35))
    S.ball((0, 0.03, 0.03), (0.075, 0.11, 0.08), 0.03)
    S.limb((0, -0.03, 0.02), (0, -0.25, -0.01), 0.06, 0.032, 0.04, squash=(1.15, 1, 1.1))
    dz = -jaw * 0.06
    S.chain([(0, 0.02, -0.05), (0, -0.12, -0.06 + dz * 0.5), (0, -0.24, -0.05 + dz)], [0.05, 0.036, 0.022], 0.02)
    S.chain(curve([(0, 0.06, 0.0), (0, 0.12, -0.12), (0, 0.10, -0.28)], 4), taper(0.06, 0.10, 9), 0.04)
    for g in (-1, 1):
        S.limb((g * 0.03, -0.08, 0.072), (g * 0.07, 0.06, 0.085), 0.014, 0.018, 0.03)
        S.ball((g * 0.06, 0.04, -0.01), (0.03, 0.06, 0.045), 0.03)
        e = np.array((g * 0.058, -0.04, 0.045)); S.ball(e + (g * .008, 0, 0), 0.022, 0.006, sub=True); B.eye(e, 0.02, (g * 0.8, -0.6, 0), (0.9, 0.6, 0.05), True)
        S.ball((g * 0.018, -0.265, 0.012), 0.007, 0.004, sub=True)
    S.ball((0, -0.15, -0.035 + dz * 0.4), (0.06, 0.14, 0.008 + jaw * 0.012), 0.006, sub=True)
    M = B('mouth', col=(0.25, 0.05, 0.05), rough=0.3); M.limb((0, -0.02, -0.04 + dz * .2), (0, -0.2, -0.035 + dz * .6), 0.035, 0.015, 0.01)
    T = B('teeth', col=(0.85, 0.8, 0.65), rough=0.3, cell=0.0025)
    for i in range(9):
        y = -0.08 - i * 0.02; w = 0.042 - i * 0.0025
        for g in (-1, 1): T.limb((g * w, y, -0.022 - i * 0.001), (g * w, y - 0.004, -0.048 - i * 0.001), 0.006, 0.001, 0.001)
    H = B('horn', col=(0.16, 0.08, 0.04), rough=0.4, bump=0.4, scale=100, var=0.3)
    for i in range(8):
        u = i / 7; b = np.array((0, -0.02 + u * 0.2, 0.10 - max(0, u - 0.4) * 0.5)); l = 0.10 - abs(u - 0.3) * 0.08
        H.chain(curve([b, b + (0, 0.04, l * 0.6), b + (0, 0.10, l)], 3), taper(0.016, 0.002, 7), 0.005)
    C = B('cloth', col=(0.06, 0.05, 0.045), rough=0.5, metal=0.6, bump=0.3, scale=120, var=0.3)
    C.ball((0, 0.10, -0.42), (0.24, 0.15, 0.18), 0.05)
    for g in (-1, 1): C.limb((g * 0.08, 0.10, -0.27), (g * 0.22, 0.10, -0.33), 0.07, 0.075, 0.05)
    C.limb((0, 0.10, -0.30), (0, 0.10, -0.25), 0.125, 0.115, 0.02)
    C.limb((0, 0.10, -0.30), (0, 0.10, -0.15), 0.10, 0.10, 0.004, sub=True)
    # layered plate armour over the shoulders and chest
    P = B('plate', col=(0.20, 0.15, 0.08), rough=0.38, metal=1.0, bump=0.25, scale=90, var=0.4)
    F = B('trim', col=(0.6, 0.4, 0.12), rough=0.3, metal=1.0, cell=0.003)
    for g in (-1, 1):
        for k in range(3):
            c = np.array((g * (0.20 + k * 0.035), 0.10, -0.255 - k * 0.04)); R = rot('y', g * (18 + k * 14)); r = (0.10 - k * 0.008, 0.115 - k * 0.01, 0.035)
            P.ball(c, r, 0.004, rot=R)
        for k in range(3): H.limb((g * (0.17 + k * 0.04), 0.10, -0.24 - k * 0.012), (g * (0.19 + k * 0.055), 0.11, -0.17 - k * 0.02), 0.014, 0.002, 0.004)
    for k in range(3):
        z = -0.31 - k * 0.045; pts, n = onto(C, curve([(-0.13, -0.02, z + 0.02), (0, -0.06, z - 0.01), (0.13, -0.02, z + 0.02)], 8))
        P.chain(pts, [0.016] * len(pts), 0.004); F.chain(pts + n * 0.012 + (0, 0, -0.012), [0.004] * len(pts), 0.002)
    ring, n = onto(C, [np.array((math.cos(t) * 0.12, 0.10 + math.sin(t) * 0.12, -0.25)) for t in np.linspace(0, 2 * np.pi, 49)])
    ring[:, 2] = -0.25; F.chain(ring, [0.007] * len(ring), 0.003)
    B.extra = {'target': (0, -0.06, -0.08), 'dist': 1.95, 'yaw': 40}
    return B


def horvath(jaw=0.0, **_):
    B = Bust(); rng = np.random.default_rng(4)
    def hide(v):
        n = fbm(v * 30, 4)[:, None]; k = np.clip((fbm(v * 80, 2) - 0.55) * 6, 0, 1)[:, None]
        return (np.array((0.05, 0.012, 0.03)) + np.array((0.22, 0.05, 0.06)) * np.clip(n * 2.2 - 0.7, 0, 1)) * (1 - 0.6 * k)
    S = B('skin', col=(0.16, 0.04, 0.07), rough=0.25, sss=0.15, coat=0.8, bump=0.5, scale=70, var=0.0, tint=hide, disp=wrinkle(0.004, 30))
    S.chain(curve([(0, 0, 0), (0, 0.06, 0.14), (0, 0.16, 0.28), (0, 0.26, 0.36)], 5), taper(0.10, 0.02, 16, 1.3), 0.04)
    for g in (-1, 1):
        S.ball((g * 0.09, 0.17, 0.27), (0.09, 0.012, 0.07), 0.03, rot=rot('x', -40) @ rot('y', g * 20))
        e = np.array((g * 0.085, -0.04, 0.0)); S.ball(e, 0.04, 0.02); B.eye(e + (g * 0.018, -0.018, 0), 0.03, (g * 0.6, -0.8, 0), (0.9, 0.15, 0.05), True, 1.5)
    for i in range(10):
        a = i / 10 * 2 * np.pi; c, s_ = math.cos(a), math.sin(a); l = rng.uniform(0.25, 0.38); sp = 1 + jaw * 0.5
        p0 = np.array((c * 0.06, s_ * 0.06, -0.06))
        P = curve([p0, p0 + (c * .05 * sp, s_ * .05 * sp, -l * .35), p0 + (c * .08 * sp + rng.normal(0, .03), s_ * .08 * sp - .03, -l * .7), p0 + (c * .14 * sp, s_ * .12 * sp - .05, -l)], 5)
        S.chain(P, taper(0.028, 0.005, len(P)), 0.012)
    G = B('spots', col=(1, 0.3, 0.2), emit=(1, 0.25, 0.15), k=4 + jaw * 6, cell=0.003)
    for i in range(26):
        u = rng.uniform(0.1, 0.8); a = rng.uniform(-2.6, -0.5); c = np.array((0, 0.26 * u, 0.36 * u)); r = 0.10 - 0.08 * u ** 1.3
        G.ball(c + (math.cos(a) * r, math.sin(a) * r * 0.9, 0), 0.006, 0.002)
    B.extra = {'target': (0, 0.03, 0.02), 'dist': 2.45, 'yaw': 25}
    return B


def beetle(jaw=0.0, shell=(0.03, 0.06, 0.08), **_):
    B = Bust()
    S = B('shell', col=shell, rough=0.25, metal=0.7, coat=1.0, bump=0.15, scale=60, var=0.5)
    S.ball((0, 0.10, -0.12), (0.20, 0.16, 0.20), 0.02)
    S.ball((0, 0.02, 0.02), (0.15, 0.11, 0.09), 0.015)
    S.ball((0, -0.08, 0.06), (0.085, 0.08, 0.065), 0.015)
    S.chain(curve([(0, -0.12, 0.10), (0, -0.18, 0.17), (0, -0.17, 0.25)], 4), taper(0.025, 0.004, 9), 0.015)
    for g in (-1, 1):
        B.eye((g * 0.07, -0.11, 0.07), 0.026, (g * 0.7, -0.7, 0.1), (0.1, 0.8, 0.5), False, 1.2)
        o = jaw * 0.03
        S.chain(curve([(g * 0.04, -0.13, 0.03), (g * (0.07 + o), -0.20, 0.01), (g * (0.015 + o), -0.25, 0.0)], 4), taper(0.016, 0.003, 9), 0.006)
        S.chain(curve([(g * 0.05, -0.12, 0.10), (g * 0.12, -0.16, 0.20), (g * 0.20, -0.14, 0.24)], 4), taper(0.006, 0.004, 9), 0.004)
        S.ball((g * 0.20, -0.14, 0.24), (0.02, 0.012, 0.012), 0.005)
        for k in range(2): S.chain([(g * 0.12, 0.0, -0.08 - k * 0.1), (g * 0.24, -0.10, -0.10 - k * 0.1), (g * (0.16 - k * .02), -0.22, -0.04 - k * 0.14)], [0.022, 0.016, 0.006], 0.008)
    T = B('tool', col=(0.7, 0.7, 0.75), rough=0.2, metal=1, cell=0.003); T.limb((0.16, -0.22, -0.04), (0.10, -0.30, 0.04), 0.006, 0.001, 0.002)
    B.extra = {'target': (0, -0.05, 0.02), 'dist': 1.85, 'yaw': 25, 'gain': 2.2}
    return B


def ogut(jaw=0.0, **_):
    B = Bust()
    S = B('skin', col=(0.5, 0.2, 0.6), rough=0.35, sss=0.3, coat=0.4, bump=0.3, scale=50, rainbow=1)
    P = curve([(0, 0.25, -0.40), (0.05, 0.10, -0.30), (0, 0.05, -0.12), (0, 0.0, 0.02)], 3)
    for i, p in enumerate(P): S.ball(p, 0.085 - abs(i - 5) * 0.004, 0.012)
    S.ball((0, -0.03, 0.08), (0.10, 0.095, 0.09), 0.02)
    for g in (-1, 1):
        B.eye((g * 0.05, -0.105, 0.10), 0.026, (g * 0.3, -1, 0), (0.1, 0.05, 0.2), False, 0.2)
        B.eye((g * 0.085, -0.07, 0.07), 0.014, (g * 0.7, -0.7, 0), (0.1, 0.05, 0.2), False, 0.2)
        S.chain(curve([(g * 0.04, -0.02, 0.15), (g * 0.10, 0.0, 0.27), (g * 0.18, -0.06, 0.30)], 4), taper(0.01, 0.005, 9), 0.008); S.ball((g * 0.18, -0.06, 0.30), 0.018, 0.005)
        for k in (3, 5, 7): S.limb(P[k] + (g * 0.06, -0.03, 0), P[k] + (g * 0.10, -0.11, -0.03), 0.018, 0.01, 0.01)
    M = B('mouth', col=(0.1, 0.0, 0.05), rough=0.3); M.ball((0, -0.118, 0.045), (0.025, 0.01, 0.006 + jaw * 0.014), 0.005)
    B.extra = {'target': (0, 0, 0.06), 'dist': 1.8, 'yaw': 22}
    return B


KINDS = {
    'wat': (glatun, dict(cloth=(0.14, 0.055, 0.025), crest=1.25, seed=1, brow=-0.3)),
    'gorku': (glatun, dict(skin=(0.045, 0.07, 0.22), mane=(0.75, 0.72, 0.65), cloth=(0.07, 0.015, 0.07), bulk=1.15, crest=0.8, old=1, seed=2, style='robe', brow=0.5, ear=0.85)),
    'glatun': (glatun, dict(skin=(0.03, 0.13, 0.28), mane=(0.85, 0.8, 0.7), cloth=(0.06, 0.14, 0.12), trim=(0.7, 0.7, 0.75), seed=3)),
    'riang': (glatun, dict(skin=(0.035, 0.085, 0.28), mane=(0.9, 0.9, 0.9), cloth=(0.03, 0.045, 0.10), crest=0.6, seed=4, style='uniform', brow=0.8, ear=0.9)),
    'saenc': (glatun, dict(skin=(0.08, 0.11, 0.42), mane=(0.85, 0.45, 0.65), cloth=(0.3, 0.2, 0.05), trim=(0.9, 0.9, 0.9), bulk=0.92, crest=1.5, snout=0.85, seed=5, brow=-0.8, ear=1.1)),
    'drath': (glatun, dict(snout=1.7, skin=(0.06, 0.09, 0.27), mane=(0.6, 0.6, 0.65), cloth=(0.08, 0.08, 0.065), trim=(0.5, 0.5, 0.5), bulk=0.9, crest=0.7, seed=6, brow=0.3, ear=1.2)),
    'kolu': (glatun, dict(snout=1.35, skin=(0.035, 0.12, 0.22), mane=(0.5, 0.45, 0.4), cloth=(0.12, 0.09, 0.06), trim=(0.5, 0.35, 0.2), bulk=1.25, crest=0.6, old=0.6, seed=7, brow=0.7, ear=0.8)),
    'glatun2': (glatun, dict(snout=1.8, skin=(0.055, 0.075, 0.34), mane=(0.9, 0.85, 0.75), cloth=(0.10, 0.02, 0.025), bulk=0.95, crest=0.9, seed=8, style='robe', ear=1.15)),
    'rangora': (rangora, {}), 'horvath': (horvath, {}), 'beetle': (beetle, {}), 'ogut': (ogut, {}),
}

if __name__ == '__main__':
    out = sys.argv[1]; os.makedirs(out, exist_ok=True)
    for n in sys.argv[2:] or KINDS:
        f, o = KINDS[n]
        for j in ((0,) if os.environ.get('ONE') else (0, 1)): f(jaw=float(j), **o).save(f'{out}/{n}_{j}.npz')
        print(n, flush=True)
