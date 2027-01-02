"""Rebinds Rocketbox avatars to the shared 26-bone T-pose and packs them.
A baked mask separates skin, hair and garments per texel so the game can redress one body many ways,
and a dozen facial shapes let each face speak, blink and react."""
import json, os, sys, glob, shutil, re
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
from pack import Pack, OUT, ROOT, read
from fetch import CACHE
from sources import CAST

BONES = ['hips', 'spine', 'chest', 'chest2', 'neck', 'head']
for s in 'LR': BONES += [b + s for b in ('clav', 'ua', 'fa', 'hand', 'fing', 'fing2')]
for s in 'LR': BONES += [b + s for b in ('th', 'sh', 'ft', 'toe')]
PAR = [-1, 0, 1, 2, 3, 4, 3, 6, 7, 8, 9, 10, 3, 12, 13, 14, 15, 16, 0, 18, 19, 20, 0, 22, 23, 24]
SRC = {'hips': 'Pelvis', 'spine': 'Spine', 'chest': 'Spine1', 'chest2': 'Spine2', 'neck': 'Neck', 'head': 'Head'}
for s in 'LR':
    for a, b in (('clav', 'Clavicle'), ('ua', 'UpperArm'), ('fa', 'Forearm'), ('hand', 'Hand'), ('fing', 'Finger2'), ('fing2', 'Finger21'), ('th', 'Thigh'), ('sh', 'Calf'), ('ft', 'Foot'), ('toe', 'Toe0')):
        SRC[a + s] = f'{s} {b}'
BI = {b: i for i, b in enumerate(BONES)}

def unit(v): v = np.asarray(v, float); return v / np.linalg.norm(v)
def between(a, b):
    a, b = unit(a), unit(b); v = np.cross(a, b); c = a @ b
    K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + K + K @ K / (1 + c)
def frame(d, side):
    x = unit(d); z = unit(side - x * (x @ side)); return np.column_stack([x, np.cross(z, x), z])


def bn(k): return re.sub(r'^Bip\d+ ?', '', k)

def load(name):
    z = np.load(f'{CACHE}/rb/{name}.f.npz'); m = json.loads(str(z['meta']))
    J0 = {bn(k): np.array(v[0]) for k, v in m['joints'].items()}
    par = {bn(k): bn(v[1]) for k, v in m['joints'].items()}
    inv = {v: k for k, v in SRC.items()}
    def target(g):
        g = bn(g)
        if 'Finger' in g:
            s, f = g[0], g.split('Finger')[1]
            return BI[('hand' if f[0] == '0' else 'fing' if len(f) == 1 else 'fing2') + s]
        while g not in inv:
            g = par.get(g, '')
            if not g: return 0
        return BI[inv[g]]
    W = np.zeros((len(z['P']), 26)); inner = np.zeros(len(z['P'])); jaw = np.zeros(len(z['P']))
    for i, g in enumerate(m['groups']):
        W[:, target(g)] += z['W'][:, i]; b = bn(g)
        if b in ('LEye', 'REye', 'MTongue'): inner += z['W'][:, i]
        if b == 'MJaw' or par.get(b) == 'MJaw': jaw += z['W'][:, i]
    W /= np.maximum(W.sum(1, keepdims=True), 1e-6)
    A = np.array([J0[SRC[b]] for b in BONES]); R = [np.eye(3)] * 26; B = A.copy()
    for s, sg in (('L', 1), ('R', -1)):
        ax = np.array([sg, 0, 0.])
        ua, fa, ha, f1, f2 = [BI[k + s] for k in ('ua', 'fa', 'hand', 'fing', 'fing2')]
        tip = J0[f'{s} Finger22']
        R[ua] = between(A[fa] - A[ua], ax)
        R[fa] = between(A[ha] - A[fa], ax)
        side = J0[f'{s} Finger1'] - J0.get(f'{s} Finger4', J0.get(f'{s} Finger3'))
        R[ha] = frame(ax, np.array([0, 0, 1.])) @ frame(A[f1] - A[ha], side).T
        R[f1] = frame(ax, np.array([0, 0, 1.])) @ frame(A[f2] - A[f1], side).T
        R[f2] = frame(ax, np.array([0, 0, 1.])) @ frame(tip - A[f2], side).T
        th, sh, ft, to = [BI[k + s] for k in ('th', 'sh', 'ft', 'toe')]
        R[th] = between(A[sh] - A[th], [0, -1, -0.007]); R[sh] = between(A[ft] - A[sh], [0, -1, -0.08])
        d = A[to] - A[ft]; yaw = np.arctan2(d[0], d[2]); c, sn = np.cos(-yaw), np.sin(-yaw)
        R[ft] = R[to] = np.array([[c, 0, sn], [0, 1, 0], [-sn, 0, c]])
    for i in range(1, 26): B[i] = B[PAR[i]] + R[PAR[i]] @ (A[i] - A[PAR[i]])
    P = z['P']; Q = np.zeros_like(P); Rm = np.zeros((len(P), 3, 3))
    for i in range(26):
        Q += W[:, i:i + 1] * ((P - A[i]) @ R[i].T + B[i]); Rm += W[:, i, None, None] * R[i]
    NR = np.einsum('tkij,tkj->tki', Rm[z['T']], z['NR']); NR /= np.linalg.norm(NR, axis=2, keepdims=True) + 1e-9
    return dict(P=Q, W=W, J=B, T=z['T'], UV=z['UV'], NR=NR, MI=z['MI'], mats=m['mats'], eye=J0.get('LEye', B[5] + [0.03, 0.1, 0.09]), name=name,
                K=z['K'], shapes=m['shapes'], J0=J0, inner=inner, jaw=jaw)

def tex(name, key):
    fs = glob.glob(f'{CACHE}/rb/{name}/*{key}.tga')
    return Image.open(fs[0]) if fs else None

def raster(uv, attr, S):
    """Rasterise per-corner attributes into texture space."""
    out = np.zeros((S, S, attr.shape[2]), np.float32); hit = np.zeros((S, S), bool)
    px = np.stack([uv[..., 0] * S, (1 - uv[..., 1]) * S], -1)
    for t in range(len(px)):
        a, b, c = px[t]
        x0, y0 = np.maximum(np.floor(px[t].min(0)).astype(int), 0); x1, y1 = np.minimum(np.ceil(px[t].max(0)).astype(int) + 1, S)
        if x1 <= x0 or y1 <= y0: continue
        d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
        if abs(d) < 1e-9: continue
        ys, xs = np.mgrid[y0:y1, x0:x1] + 0.5
        w0 = ((b[1] - c[1]) * (xs - c[0]) + (c[0] - b[0]) * (ys - c[1])) / d
        w1 = ((c[1] - a[1]) * (xs - c[0]) + (a[0] - c[0]) * (ys - c[1])) / d
        w2 = 1 - w0 - w1; e = -0.02
        ins = (w0 >= e) & (w1 >= e) & (w2 >= e)
        if not ins.any(): continue
        v = w0[ins, None] * attr[t, 0] + w1[ins, None] * attr[t, 1] + w2[ins, None] * attr[t, 2]
        out[y0:y1, x0:x1][ins] = v; hit[y0:y1, x0:x1][ins] = True
    return out, hit

def fill(img, hit):
    """Bleed island edges outward so filtering never picks up empty texels."""
    _, (iy, ix) = ndi.distance_transform_edt(~hit, return_indices=True)
    return img[iy, ix]

def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def lab(rgb):
    lin = np.where(rgb <= 0.04045, rgb / 12.92, ((rgb + 0.055) / 1.055) ** 2.4)
    M = np.array([[0.4124, 0.3576, 0.1805], [0.2126, 0.7152, 0.0722], [0.0193, 0.1192, 0.9505]])
    xyz = lin @ M.T / np.array([0.9505, 1, 1.089])
    f = np.where(xyz > 0.008856, np.cbrt(xyz), 7.787 * xyz + 16 / 116)
    return np.stack([116 * f[..., 1] - 16, 500 * (f[..., 0] - f[..., 1]), 200 * (f[..., 1] - f[..., 2])], -1)

def skinness(L, ref, tol=1.0):
    """How close a texel is to this person's skin. Hue matters most, lightness least."""
    hue = lambda v: np.arctan2(v[..., 2], v[..., 1]); ch = lambda v: np.hypot(v[..., 1], v[..., 2])
    dh = np.abs((hue(L) - hue(ref) + np.pi) % (2 * np.pi) - np.pi)
    rc = ch(L) / (ch(ref) + 1e-6); dl = L[..., 0] - ref[0]
    d = (dh / (0.28 * tol)) ** 2 + (np.log(rc + 0.05) / (0.5 * tol)) ** 2 + (np.minimum(dl, 0) / (26 * tol)) ** 2 + (np.maximum(dl, 0) / (18 * tol)) ** 2
    return 1 - ss(0.6, 1.8, d)

def clean(m, hit, S, k=1.0):
    m = ndi.gaussian_filter(fill(m, hit), S / 400 * k)
    return ss(0.35, 0.65, m)

def detail(L, groups, hit, S):
    """Shading of each garment relative to its own mean, so any cloth can take any colour."""
    out = np.full(L.shape, 0.5, np.float32)
    for g in groups:
        sel = g & hit
        if sel.sum() < 20: continue
        mu = np.median(L[sel]); sd = max(np.std(L[sel]), 6)
        out[sel] = np.clip(0.5 + (L[sel] - mu) / max(sd * 5, 60), 0, 1)
    return fill(out, hit)

# Per-avatar corrections where automatic separation needs help.
FIX = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'castfix.json'))) if os.path.exists(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'castfix.json')) else {}

def masks(c, kinds, S=512):
    name = c['name']; fx = FIX.get(name, {})
    P, W, J, T, UV, MI = c['P'], c['W'], c['J'], c['T'], c['UV'], c['MI']
    arm = W[:, 7:18].sum(1) - W[:, 12]; hand = W[:, [9, 10, 11, 15, 16, 17]].sum(1); leg = W[:, 18:].sum(1)
    attr = np.concatenate([P, arm[:, None], hand[:, None], leg[:, None], c['inner'][:, None], c['jaw'][:, None]], 1)
    R = {}
    for mi, kind in kinds.items():
        sel = MI == mi
        im = np.asarray(tex(name, kind + '_color').convert('RGBA').resize((S, S), Image.LANCZOS)).astype(np.float32) / 255
        g, hit = raster(UV[sel], attr[T[sel]], S)
        R[kind] = (im, lab(im[..., :3]), g, hit)
    out = {}
    # ---- head
    im, L, g, hit = R['head']; e = c['eye']; X, Y, Z = g[..., 0], g[..., 1] - e[1], g[..., 2] - e[2]
    k = e[0] / 0.032
    X, Y, Z = X / k, Y / k, Z / k
    gy, gx = np.mgrid[0:S, 0:S] / S
    # eyes, teeth and tongue sit on their own islands in the lower left
    lb, n = ndi.label(hit); main = 1 + np.argmax(ndi.sum(hit, lb, range(1, n + 1)))
    inner = g[..., 6] > 0.5
    for i in range(1, n + 1):
        if i == main: continue
        isl = lb == i
        if (g[..., 6][isl] > 0.3).mean() > 0.05 or (gx[isl].mean() < 0.36 and gy[isl].mean() > 0.68): inner |= isl
    cheek = hit & ~inner & (np.abs(np.abs(X) - 0.04) < 0.012) & (np.abs(Y + 0.035) < 0.012) & (Z > -0.02)
    brow = hit & ~inner & (np.abs(X) < 0.02) & (np.abs(Y - 0.04) < 0.008) & (Z > 0)
    ref = np.median(L[cheek | brow], 0)
    sk = skinness(L, ref, 1.25)
    # where hair can be: above and behind a hairline, plus the beard zone
    ang = np.arctan2(np.abs(X), Z + 0.09)  # 0 front, pi back
    line = np.interp(ang, [0, 0.5, 0.9, 1.25, 1.5, 1.9, 2.4, 3.2], [0.055, 0.05, 0.03, -0.03, 0.0, -0.03, -0.1, -0.12]) + fx.get('line', 0)
    scalp = ss(line - 0.012, line + 0.012, Y)
    ear = (np.abs(X) > 0.068) & (np.abs(Y + 0.015) < 0.03) & (np.abs(ang - 1.6) < 0.3)
    crown = hit & ~inner & (Y > 0.1)
    if fx.get('bald') or crown.sum() < 20: hair = np.zeros_like(Y)
    else:
        href = np.median(L[crown], 0)
        dist = lambda r: np.sqrt(((L - r) ** 2 * [0.35, 1.5, 1.5]).sum(-1))
        sep = np.sqrt(((href - ref) ** 2 * [0.35, 1.5, 1.5]).sum()) + 1e-6
        near = ss(-0.1, 0.3, (dist(ref) - dist(href)) / sep)
        core = ss(line + 0.015, line + 0.035, Y)
        hair = np.maximum(near * scalp, core) * (1 - ear * (1 - near))
        # loose hair hanging beside the face or down the back
        loose = np.maximum(ss(0.062, 0.075, np.abs(X)), ss(-0.06, -0.09, Z)) * ~ear
        hair = np.maximum(hair, ss(0.2, 0.5, (dist(ref) - dist(href)) / sep) * loose * (1 - sk))
        # islands below the face hold ponytails and buns
        if n > 1:
            for i in range(1, n + 1):
                isl = lb == i
                if i != main and not inner[isl].mean() > 0.3 and np.median(dist(href)[isl]) < np.median(dist(ref)[isl]) + 6: hair[isl] = 1
    if fx.get('beard'):
        my = (c['J0']['MBottomLip'][1] + c['J0']['MUpperLip'][1]) / 2 / k - e[1] / k
        top = np.interp(np.abs(X), [0, 0.02, 0.035, 0.055, 0.07, 0.08], [my + 0.024, my + 0.022, my + 0.012, my + 0.03, my + 0.07, my + 0.08])
        zone = ss(top + 0.006, top - 0.006, Y) * ss(my - 0.1, my - 0.075, Y) * ss(-0.075, -0.06, Z)
        lips = 1 - ss(0.7, 1.1, np.hypot(X / 0.026, (Y - my) / 0.009))
        chin = hit & ~inner & (np.abs(X) < 0.02) & (np.abs(Y - my + 0.03) < 0.01) & (Z > 0)
        bref = np.median(L[chin], 0); dd = lambda r: np.sqrt(((L - r) ** 2 * [0.5, 1.5, 1.5]).sum(-1))
        bs = np.sqrt(((bref - ref) ** 2 * [0.5, 1.5, 1.5]).sum()) + 1e-6
        hair = np.maximum(hair, ss(-0.6, 0.2, (dd(ref) - dd(bref)) / bs) * zone * (1 - lips * (Z > 0)))
    hair = clean(hair * ~inner, hit, S, fx.get('soft', 1.2)) * ~inner
    # the neck below the jaw may carry a collar
    skin = np.clip(1 - hair, 0, 1)
    skin[inner] = 0
    det = detail(L[..., 0], [hair > 0.5, skin > 0.5], hit, S)
    det[inner] = 0.5
    out['head'] = np.stack([fill(skin, hit), fill(hair, hit), det], -1)
    # ---- hair cards; lashes stay as they are
    if 'opacity' in R:
        im2, L2, g2, hit2 = R['opacity']
        X2, Y2, Z2 = g2[..., 0] / k, (g2[..., 1] - e[1]) / k, (g2[..., 2] - e[2]) / k
        lash = (np.abs(np.abs(X2) - 0.032) < 0.025) & (np.abs(Y2) < 0.018) & (Z2 > -0.005)
        vis = hit2 & (im2[..., 3] > 0.4)
        hm = fill((~lash).astype(np.float32), hit2)
        out['opacity'] = np.stack([np.zeros_like(hm), hm, detail(L2[..., 0], [vis & ~lash], vis, S) if vis.any() else hm * 0 + 0.5], -1)
    # ---- body
    im, L, g, hit = R['body']; X, Y, Z = g[..., 0], g[..., 1], g[..., 2]
    armw, handw, legw = g[..., 3], g[..., 4], g[..., 5]
    hip = J[0, 1]; kb = hip / 0.9
    hs = hit & (handw > 0.8)
    bref = np.median(L[hs], 0) if hs.sum() > 50 and not fx.get('gloves') else ref
    tol = fx.get('tol', 0.8)
    sk = np.maximum(skinness(L, bref, tol), skinness(L, ref, tol * 0.8))
    allowed = np.ones_like(Y)
    if not fx.get('barelegs'): allowed *= 1 - ss(0.4, 0.6, legw) * (armw < 0.5)
    if not fx.get('barechest'):
        # torso skin only around the neckline
        neck = J[4, 1]
        allowed *= np.where((armw < 0.5) & (legw < 0.5), ss(neck - 0.2 * kb, neck - 0.14 * kb, Y) * ss(0.13, 0.09, np.abs(X)), 1)
    if fx.get('noskin') or fx.get('gloves'): allowed *= 0
    sk = sk * allowed
    if not fx.get('gloves'): sk = np.maximum(sk, ss(0.5, 0.8, handw) * (np.abs(X) > J[9, 0] + 0.02))
    sk = clean(sk, hit, S, 1.2)
    # drop specks
    lb, n = ndi.label(sk > 0.5)
    if n:
        sizes = ndi.sum(np.ones_like(sk), lb, range(1, n + 1)); small = np.isin(lb, 1 + np.where(sizes < S * S / 1500)[0]); sk[small] = 0
    # garments: follow the real hem between top and trousers where the colours differ
    waist = hip + fx.get('waist', 0.07) * kb
    body = hit & (armw < 0.5) & (sk < 0.5)
    up = body & (np.abs(Y - (hip + 0.3 * kb)) < 0.06 * kb); lo = body & (np.abs(Y - (hip - 0.25 * kb)) < 0.06 * kb)
    legs = ss(waist + 0.01, waist - 0.01, Y)
    if up.sum() > 50 and lo.sum() > 50 and not fx.get('onepiece'):
        a, b = np.median(L[up], 0), np.median(L[lo], 0)
        if np.linalg.norm(a - b) > 14:
            dist = lambda r: np.sqrt(((L - r) ** 2 * [0.6, 1.5, 1.5]).sum(-1))
            band = (np.abs(Y - waist) < 0.16 * kb)
            cls = ss(-3, 3, dist(a) - dist(b))
            legs = np.where(band, cls, legs)
            legs = clean(legs, hit, S, 2.0)
    legs = np.where(armw > 0.5, 0, legs)
    boot = Y < 0.36 * kb
    cloth = hit & (sk < 0.5)
    det = detail(L[..., 0], [cloth & (legs < 0.5) & (armw < 0.5), cloth & (armw >= 0.5), cloth & (legs >= 0.5) & ~boot, cloth & (legs >= 0.5) & boot, hit & (sk >= 0.5)], hit, S)
    out['body'] = np.stack([fill(sk, hit), fill(legs, hit), det], -1)
    return out, ref

def profile(c, body):
    """Cross-sections of torso, left arm and left leg, used to fit gear to this body."""
    P, W, J, T = c['P'], c['W'], c['J'], c['T'][body]
    # sample triangle centroids too, since the mesh is sparse
    S = np.concatenate([P[np.unique(T)], P[T].mean(1), (P[T[:, 0]] + P[T[:, 1]]) / 2])
    SW = np.concatenate([W[np.unique(T)], W[T].mean(1), (W[T[:, 0]] + W[T[:, 1]]) / 2])
    arm = SW[:, 7:12].sum(1) + SW[:, 13:18].sum(1); leg = SW[:, 18:22].sum(1)
    hip, neck = J[0, 1], J[4, 1]
    def sec(sel, a, b, n=1):
        q = S[sel]
        if len(q) < 6: return None
        lo, hi = np.percentile(q, 3, 0), np.percentile(q, 97, 0)
        return [(lo[a] + hi[a]) / 2, (lo[b] + hi[b]) / 2, (hi[a] - lo[a]) / 2, (hi[b] - lo[b]) / 2]
    def run(ts, f, h):
        rows = [f((np.abs(ts_axis[0] - t) < h)) for t in ts]
        ok = [i for i, r in enumerate(rows) if r is not None]
        A = np.array([[np.interp(i, ok, [rows[o][k] for o in ok]) for k in range(4)] for i in range(len(ts))])
        return ndi.uniform_filter1d(A, 3, axis=0, mode='nearest')
    out = {}
    # torso from just below the hip to the neck
    ts = np.linspace(hip - 0.1 * hip / 0.9, neck, 12); ts_axis = [S[:, 1]]
    core = (arm < 0.35) & (np.abs(S[:, 0]) < J[7, 0] * 1.05)
    A = run(ts, lambda m: sec(m & core, 0, 2), 0.035); A[:, 0] = 0
    out['t'] = np.column_stack([ts, A])
    ts = np.linspace(J[7, 0], J[9, 0], 10); ts_axis = [S[:, 0]]
    out['a'] = np.column_stack([ts, run(ts, lambda m: sec(m & (SW[:, 7:10].sum(1) > 0.5), 1, 2), 0.03)])
    ts = np.linspace(J[20, 1], hip - 0.08, 10); ts_axis = [S[:, 1]]
    out['l'] = np.column_stack([ts, run(ts, lambda m: sec(m & (leg > 0.5) & (S[:, 0] > 0), 0, 2), 0.035)])
    return {k: [round(float(v), 4) for v in a.ravel()] for k, a in out.items()}

def kinds_of(c):
    kinds = {}
    for mi, mn in enumerate(c['mats']):
        kind = 'body' if 'body' in mn else 'head' if 'head' in mn else 'opacity' if 'opacity' in mn else None
        if kind is None: print('skip material', mn); continue
        kinds[mi] = kind
    return kinds

def graft_legs(c, kinds, M, donor, cut, upto):
    """Swap a skirt for another avatar's trousered legs. The donor's legs run up under the hem."""
    d = load(donor); dk = kinds_of(d); DM, _ = masks(d, dk, 512)
    low = lambda o, k, y: np.array([k.get(m) == 'body' for m in o['MI']]) & (o['P'][o['T']][:, :, 1].max(1) < y)
    keep, take = ~low(c, kinds, cut), low(d, dk, upto)
    used, inv = np.unique(d['T'][take], return_inverse=True)
    P = d['P'][used].copy(); tuck = 1 - 0.1 * ss(cut - 0.06, cut + 0.02, P[:, 1])
    P[:, 0] *= tuck; P[:, 2] = (P[:, 2] + 0.02) * tuck - 0.02
    n, mi = len(c['P']), len(c['mats'])
    c.update(P=np.concatenate([c['P'], P]), W=np.concatenate([c['W'], d['W'][used]]), K=np.concatenate([c['K'], d['K'][:, used] * 0], 1),
             T=np.concatenate([c['T'][keep], inv.reshape(-1, 3) + n]), UV=np.concatenate([c['UV'][keep], d['UV'][take]]),
             NR=np.concatenate([c['NR'][keep], d['NR'][take]]), MI=np.concatenate([c['MI'][keep], np.full(take.sum(), mi)]), mats=c['mats'] + ['legs'])
    kinds[mi] = 'legs'; m = DM['body'].copy(); m[..., 0] = 0; m[..., 1] = 1; M['legs'] = m; M['body'][..., 1] = 0

def build(key, name, size=768, head=None):
    c = load(name)
    S = size; hs = head or S // 2
    if hs == S:  # hero layout: full-size face beside the body, cards below
        AW, AH = S, S * 5 // 2; boxes = {'body': (0, 0, S), 'head': (0, S, S), 'opacity': (0, 2 * S, S // 2)}
    else: AW, AH = S, S * 3 // 2; boxes = {'body': (0, 0, S), 'head': (0, S, S // 2), 'opacity': (S // 2, S, S // 2)}
    kinds = kinds_of(c); M, ref = masks(c, kinds, 512)
    legs = FIX.get(name, {}).get('legs')
    if legs:
        graft_legs(c, kinds, M, *legs); boxes['legs'] = (S // 2, 2 * S, S // 2) if hs == S else (0, AH, S // 2)
        if hs != S: AH += S // 2
    P, W, T, UV, NR, MI = c['P'], c['W'], c['T'], c['UV'], c['NR'], c['MI']
    atlas = Image.new('RGBA', (AW, AH), (40, 40, 40, 255)); nrm = Image.new('RGB', (AW // 2, AH // 2), (128, 128, 200))
    mask = Image.new('RGB', (AW // 2, AH // 2), (0, 0, 128))
    for mi, kind in kinds.items():
        x, y, w = boxes[kind]
        tn, tk = (legs[0], 'body') if kind == 'legs' else (name, kind)
        im = tex(tn, tk + '_color').convert('RGBA')
        if kind == 'opacity':  # bleed colour under transparent texels to avoid dark fringes
            a = np.asarray(im.resize((w, w), Image.LANCZOS)).copy(); a[..., :3] = fill(a[..., :3], a[..., 3] > 60); im = Image.fromarray(a)
        else: im = im.resize((w, w), Image.LANCZOS); im.putalpha(255)
        atlas.paste(im, (x, y))
        mask.paste(Image.fromarray((np.clip(M[kind], 0, 1) * 255).astype('u1')).resize((w // 2, w // 2), Image.BILINEAR), (x // 2, y // 2))
        n = tex(tn, tk + '_normal'); sp = tex(tn, tk + '_specular')
        if n is not None:
            na = np.asarray(n.convert('RGB').resize((w // 2, w // 2), Image.LANCZOS)).copy()
            s = np.asarray(sp.convert('L').resize((w // 2, w // 2))).astype(float) / 255 if sp else np.full(na.shape[:2], 0.3)
            na[..., 2] = np.clip(235 - s * 170, 90, 240)
            nrm.paste(Image.fromarray(na), (x // 2, y // 2))
    arm = W[:, 7:12].sum(1) + W[:, 13:18].sum(1)
    seen = {}; vp, vn, vu, vj, vw, vr, va, src = [], [], [], [], [], [], [], []; idx = {0: [], 1: []}
    for t in range(len(T)):
        if MI[t] not in kinds: continue
        kind = kinds[MI[t]]; x, y, w = boxes[kind]; part = {'body': 0, 'legs': 0, 'head': 1, 'opacity': 2}[kind]
        for k in range(3):
            i = T[t, k]; u, v = UV[t, k]
            U = (x + np.clip(u, 0, 1) * w) / AW; V = (y + (1 - np.clip(v, 0, 1)) * w) / AH
            kk = (i, part, round(U, 4), round(V, 4), *np.round(NR[t, k], 1))
            if kk not in seen:
                seen[kk] = len(vp); o = np.argsort(-W[i])[:4]; ww = W[i][o]; ww = ww / ww.sum()
                vp.append(P[i]); vn.append(NR[t, k]); vu.append((U, V)); vj.append(o); vw.append(ww); vr.append(part); va.append(arm[i]); src.append(i)
            idx[1 if kind == 'opacity' else 0].append(seen[kk])
    vp, vn, vu, vj, vw, vr, va, src = map(np.array, (vp, vn, vu, vj, vw, vr, va, src))
    return dict(c=c, P=vp, N=vn, UV=vu, Ji=vj, Wt=vw, reg=vr, arm=va, src=src, idx=idx, atlas=atlas, nrm=nrm, mask=mask, key=key,
                fit=profile(c, np.isin(MI, [m for m, k in kinds.items() if k in ('body', 'legs')])))

def save(b):
    key = b['key']; pk = Pack(); sc = 2.0; c = b['c']
    dt = np.dtype([('p', '<i2', 4), ('n', 'i1', 4), ('uv', '<u2', 2), ('j', 'u1', 4), ('w', 'u1', 4)])
    v = np.zeros(len(b['P']), dt)
    v['p'][:, :3] = np.round(b['P'] / sc * 32767); v['p'][:, 3] = b['reg']
    v['n'][:, :3] = np.round(b['N'] * 127); v['n'][:, 3] = np.round(np.clip(b['arm'], 0, 1) * 127)
    v['uv'] = np.round(b['UV'] * 65535); v['j'] = b['Ji']
    w = np.round(b['Wt'] * 255).astype(int); w[:, 0] += 255 - w.sum(1); v['w'] = w
    ind = np.array(b['idx'][0] + b['idx'][1])
    # facial shapes, stored sparsely over the vertices that move
    K = c['K'][:, b['src']]; K[:, b['reg'] == 0] = 0
    mv = np.where(np.abs(K).max((0, 2)) > 0.0004)[0]; ks = float(np.abs(K).max()) or 1
    kq = np.round(K[:, mv] / ks * 127).astype('i1')
    J0 = c['J0']; mouth = (J0['MBottomLip'] + J0['MUpperLip']) / 2
    r4 = lambda a: [round(float(x), 4) for x in a]
    pk.meta = dict(J=r4(c['J'].ravel()), sc=sc, n=len(v), v=pk.add(v.view('u1'), 'u1'), i=pk.add(ind, '<u2'),
                   cut=len(b['idx'][0]), eye=r4(c['eye']), mouth=r4(mouth), f=int('Female' in c['name']), fit=b['fit'],
                   shapes=c['shapes'], ks=ks, mv=pk.add(mv, '<u2'), k=pk.add(kq, 'i1'))
    pk.save(f'cast/{key}.bin')
    b['atlas'].save(f'{OUT}/cast/{key}.webp', quality=82, method=6)
    b['nrm'].save(f'{OUT}/cast/{key}_n.webp', quality=75, method=6)
    b['mask'].save(f'{OUT}/cast/{key}_m.webp', quality=85, method=6)

def anims():
    m, a = read(f'{ROOT}/games/inception/assets/anim.bin')
    pk = Pack(); pk.meta = dict(bones=m['bones'], par=m['par'], clips=m['clips'], q=pk.add(a(m['q'], '<i2'), '<i2'), h=pk.add(a(m['h'], '<i2'), '<i2'))
    pk.save('anim.bin')
    shutil.copy(f'{ROOT}/games/inception/assets/MIT-rocketbox.txt', f'{OUT}/MIT-rocketbox.txt')

LEAD = {'parzival', 'aech', 'art3mis'}
HERO = {'daito', 'og', 'halliday', 'sorrento', 'helen', 'gilmore'}
def one(k):
    save(build(k, CAST[k], 1024, 1024) if k in LEAD else build(k, CAST[k], 1024 if k in HERO else 640))

if __name__ == '__main__':
    from multiprocessing import Pool
    anims()
    with Pool(4) as p: p.map(one, sys.argv[1:] or list(CAST))
