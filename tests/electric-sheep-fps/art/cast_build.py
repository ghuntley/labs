# Dresses the extracted Rocketbox avatars as the cast and packs them. Adapted from tests/neuromancer/art.
# python3 cast_build.py <rocketbox dir> <extracted dir> [names...]   (MESH_ONLY=1 keeps the textures)
import sys, os, glob, json
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
sys.path.insert(0, os.path.dirname(__file__))
from pack import Pack, ROOT

BONES = ['hips', 'spine', 'chest', 'chest2', 'neck', 'head', 'clavL', 'uaL', 'faL', 'handL', 'fingL', 'fing2L', 'clavR', 'uaR', 'faR', 'handR', 'fingR', 'fing2R', 'thL', 'shL', 'ftL', 'toeL', 'thR', 'shR', 'ftR', 'toeR']
# regions: 0 skin/head, 1 top, 2 legs, 3 shoes, 4 hands, 5 forearms
def region(b):
    n = BONES[b]
    if n.startswith(('th', 'sh')): return 2
    if n.startswith(('ft', 'toe')): return 3
    if n.startswith(('hand', 'fing')): return 4
    if n.startswith('fa'): return 5
    return 1

def hexc(h): return np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)])

# top, legs, shoes: (colour, contrast). tan: skin tint. hair: colour. bulk: torso widening.
# skirt: pieces of the legs centred above this height belong to the top. robe: add a long robe in the top colour.
# stripes: bands around the coat, leaving the pale blouse beneath it and small trimmings plain.
CAST = {
    'rick': dict(src='Male_Adult_07', hero=1, top=('#6b5a44', 0.8), legs=('#2c2a28', 1), rough=0.8),
    'isidore': dict(src='Male_Adult_02', hero=1, top=('#7a7466', 0.9), legs=('#4a443c', 1), hair='#4a443e', rough=0.95),
    'iran': dict(src='Female_Adult_14', hero=1, top=('#6a4a5a', 0.9), legs=('#3a3440', 1), hair='#2a1c16', rough=0.9),
    'rachael': dict(src='Female_Adult_09', hero=1, top=('#6e2a30', 0.8), legs=('#1c1c22', 1), hair='#121012', skirt=0.8, rough=0.65, stripes=('#9c7c4c', '#34465a')),
    'rachael2': dict(src='Female_Adult_09', hero=1, mesh='rachael', top=('#5a6a78', 0.8), legs=('#1c1c22', 1), hair='#121012', skirt=0.8, rough=0.4, scales=1),
    'pris': dict(src='Female_Adult_09', hero=1, mesh='rachael', top=('#4e5446', 0.8), legs=('#3e342c', 1), hair='#1a1412', skirt=0.8, rough=0.95),
    'roy': dict(src='Business_Male_07', hero=1, top=('#8a8070', 0.9), legs=('#4a4034', 0.8), bulk=1.14, belly=0.04, arms=1.15, rough=0.9),
    'irmgard': dict(src='Female_Adult_04', hero=1, top=('#6e5678', 0.7), legs=('#2a2630', 1), shoes=('#151515', 1), rough=0.8, roughl=0.4),
    'luba': dict(src='Female_Adult_07', hero=1, top=('#b88a34', 0.8), legs=('#1e1e24', 1.0), rough=0.5, roughl=0.35),
    'pamina': dict(src='Female_Adult_11', hero=1, top=('#4a6a9a', 0.9), legs=('#2c3048', 0.3), shoes=('#8a7040', 0.8), rough=0.7),
    'bryant': dict(src='Business_Male_06', hero=1, top=('#5c5448', 0.9), legs=('#4a443c', 0.8), hair='#6e3c22', bulk=1.08, belly=0.04, rough=0.85),
    'resch': dict(src='Business_Male_01', hero=1, top=('#3a3a36', 1.0), legs=('#2e2e2c', 1), slim=0.9, rough=0.7),
    'garland': dict(src='Business_Male_03', hero=1, top=('#2e3440', 1.0), legs=('#2e3440', 1), rough=0.6),
    'mercer': dict(src='Male_Adult_03', hero=1, top=('#6a5c4a', 0.55), legs=('#54483a', 0.6), shoes=('#3a3028', 0.7), tan=('#a08870', 0.3), rough=1.0, slim=0.94, robe=1),
    'eldon': dict(src='Business_Male_04', hero=1, top=('#4a4e58', 0.7), legs=('#3e424c', 0.8), rough=0.6),
    'polokov': dict(src='Male_Adult_05', hero=1, top=('#6a5c4c', 0.7), legs=('#3a3430', 1), bulk=1.15, belly=0.07, tan=('#e09080', 0.35), rough=0.9),
    'barbour': dict(src='Male_Adult_13', hero=1, rough=0.9),
    'ann': dict(src='Female_Adult_15', hero=1, top=('#9a5e34', 0.8), legs=('#3a2a24', 0.4), skirt=0.65, hair='#7c4024', rough=0.8),
    'sloat': dict(src='Medical_Male_03', hero=1, top=('#a8a8a0', 0.8), hair='#7c7a76', tan=('#a0a098', 0.4), slim=0.9, rough=0.9),
    'milt': dict(src='Gardener_Male_01', hero=1, top=('#3a5478', 0.6), legs=('#34486a', 0.4), shoes=('#2a2420', 0.7), bulk=1.12, rough=0.95),
    'salesman': dict(src='Business_Male_05', hero=1, top=('#6a4a2a', 1.0), legs=('#5a3e24', 1), rough=0.5),
    'crams': dict(src='Pilot_Male_02', hero=1, top=('#24365e', 0.8), legs=('#1e2c4c', 0.8), bulk=1.1, rough=0.7),
    'cop': dict(src='Pilot_Male_01', top=('#24365e', 0.8), legs=('#1e2c4c', 0.8), rough=0.7),
    'cop2': dict(src='Security_Female_01', top=('#24365e', 0.8), legs=('#1e2c4c', 0.8), rough=0.7),
    'guard': dict(src='Security_Male_01', top=('#5a5e66', 1.0), legs=('#2a2c32', 1), rough=0.6),
    'gunner': dict(src='Male_Adult_10', top=('#3a3c44', 1), legs=('#24262a', 1), rough=0.5),
    'gunner2': dict(src='Business_Female_04', top=('#4a2e30', 1), legs=('#2a2426', 1), rough=0.5),
    'rusher': dict(src='Male_Adult_06', top=('#8a8478', 0.8), legs=('#3a3a3a', 1), rough=0.8),
    'thief': dict(src='Male_Adult_17', top=('#4a4436', 0.6), legs=('#2e2c28', 1), rough=0.9),
    'partner': dict(src='Female_Adult_01', hero=1, top=('#3e5a5a', 1.0), legs=('#2a2e30', 1), rough=0.6),
    'papageno': dict(src='Male_Adult_08', top=('#3e7a4a', 0.9), legs=('#7a5a2a', 1), rough=0.9),
    'stagehand': dict(src='Male_Adult_14', top=('#b0a080', 0.8), legs=('#a89878', 0.8), rough=0.9),
    'civ1': dict(src='Business_Female_02', rough=0.8),
    'civ2': dict(src='Business_Male_02', rough=0.8),
    'civ3': dict(src='Male_Adult_11', rough=0.8),
    'sergeant': dict(src='Police_Male_03', top=('#2a3a5a', 1.0), legs=('#1e2c4c', 1), bulk=1.1, belly=0.05, rough=0.7),
    'clerk': dict(src='Business_Female_01', top=('#5a4a5a', 1.0), rough=0.8),
    'chassis': dict(src='Police_Male_02', top=('#26282a', 0.6), legs=('#26282a', 0.6), shoes=('#1a1a1a', 0.6), rough=0.5),
    'killer': dict(src='Male_Adult_18', top=('#1a1816', 0.8), legs=('#141210', 0.8), shoes=('#141210', 0.8), rough=1.0),
}

def tex(src, name, kind, ch='color'):
    f = sorted(glob.glob(f'{src}/{name}/*_{kind}_{ch}.tga'))
    return Image.open(f[0]) if f else None

def islands(tris, uv):
    """Label of the UV island each triangle lies in."""
    key = np.concatenate([tris.reshape(-1, 1), np.round(uv.reshape(-1, 2) * 8192)], 1).astype(np.int64)
    _, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.reshape(-1, 3); n = inv.max() + 1
    g = coo_matrix((np.ones(len(inv) * 2), (np.r_[inv[:, 0], inv[:, 1]], np.r_[inv[:, 1], inv[:, 2]])), shape=(n, n))
    return connected_components(g, directed=False)[1][inv[:, 0]]

def garments(P, J, tris, uv, vreg, skirt=9):
    """Gives each whole UV island to one garment, so that dyes end at seams and not along triangles."""
    I = islands(tris, uv); r = vreg[tris[:, 0]].copy(); hip = J[0, 1]
    for i in np.unique(I):
        s = I == i; c = np.bincount(r[s], minlength=6) / s.sum(); y = P[tris[s]].reshape(-1, 3)[:, 1]
        if c[4] > 0.6: g = 4
        elif c[3] > 0.6: g = 3
        elif y.min() < hip - 0.4: g = 2
        elif y.max() > hip + 0.25: g = 1
        elif y.min() > hip - 0.25 and y.max() > hip + 0.12: g = 1
        else: g = 2 if c[2] + c[3] > c[1] + c[5] else 1
        if g == 2 and y.mean() > skirt: g = 1
        r[s] = g
    return r

def raster(P, tris, uv, reg, S):
    """Per-texel position and region of a texture, spread past the island edges."""
    im = Image.new('I', (S, S), 0); d = ImageDraw.Draw(im)
    q = np.stack([uv[..., 0] * S, (1 - uv[..., 1]) * S], -1)
    for i, t in enumerate(q): d.polygon([tuple(p) for p in t], fill=i + 1)
    m = np.asarray(im, np.int64)
    idx = ndimage.distance_transform_edt(m == 0, return_distances=False, return_indices=True)
    inside = m > 0; t = m[idx[0], idx[1]] - 1
    yy, xx = np.mgrid[0:S, 0:S] + 0.5
    a, b, c = q[t, 0], q[t, 1], q[t, 2]
    v0, v1, v2 = b - a, c - a, np.stack([xx, yy], -1) - a
    dot = lambda u, v: (u * v).sum(-1)
    d00, d01, d11, d20, d21 = dot(v0, v0), dot(v0, v1), dot(v1, v1), dot(v2, v0), dot(v2, v1)
    den = d00 * d11 - d01 * d01; den = np.where(np.abs(den) < 1e-9, 1e-9, den)
    v = np.clip((d11 * d20 - d01 * d21) / den, 0, 1); w = np.clip((d00 * d21 - d01 * d20) / den, 0, 1)
    k = np.maximum(1, v + w); v, w = v / k, w / k
    T = P[tris[t]]
    pos = T[..., 0, :] * (1 - v - w)[..., None] + T[..., 1, :] * v[..., None] + T[..., 2, :] * w[..., None]
    return np.asarray(reg)[t], pos.astype(np.float32), inside

def lum(a): return a[..., 0] * .3 + a[..., 1] * .59 + a[..., 2] * .11

def skinmask(a, ref):
    # chroma distance to the face colour
    s = a.sum(-1, keepdims=True) + 1e-3; c = a / s; r = ref / ref.sum()
    d = np.sqrt(((c[..., :2] - r[:2]) ** 2).sum(-1))
    l = lum(a); lr = lum(ref)
    m = np.clip(1 - (d - 0.025) / 0.03, 0, 1) * np.clip((l / lr - 0.45) / 0.2, 0, 1) * np.clip((1.6 - l / lr) / 0.3, 0, 1)
    return ndimage.gaussian_filter(m, 1.2)

def dye(a, mask, col, k):
    l = lum(a); w = mask > 0.5
    if w.sum() < 10: return a
    mean = max(np.median(l[w]), 0.04)
    # contrast eases off at both ends, so that a pale shirt under a dark coat stays cloth and does not burn out
    rel = np.exp(0.75 * np.tanh(np.log(np.maximum(l, 0.01) / mean) * k / 0.75))
    c = hexc(col)
    # keep some absolute detail on very dark dyes
    out = c * rel[..., None] + np.clip(rel - 1, 0, 2)[..., None] * 0.04
    return a * (1 - mask[..., None]) + np.clip(out, 0, 1) * mask[..., None]

def ramp(v, a, b): return np.clip((v - a) / (b - a), 0, 1)

def hairmask(head, ref, P, tris, uv, eye, S):
    """Hair on the head texture: whatever over the scalp and nape is darker than the face."""
    I = islands(tris, uv); big = np.bincount(I).argmax()
    part, hp, inside = raster(P, tris, uv, np.where(I == big, 1, 2), S)
    x, y, z = np.abs(hp[..., 0]), hp[..., 1] - eye[1], hp[..., 2] - eye[2]
    l = ndimage.gaussian_filter(lum(head), S / 400); lf = lum(ref)
    back = (part == 1) & inside & (z < -0.12) & (y > -0.03) & (y < 0.06)
    lh = min(np.percentile(l[back], 40), lf * 0.7)
    t = (lf - l) / (lf - lh)
    zone = np.maximum(ramp(y, 0.035, 0.055), ramp(-z, 0.055, 0.08) * ramp(y, -0.17, -0.14))
    zone = np.maximum(zone, ramp(x, 0.05, 0.065) * ramp(y, -0.01, 0.015) * ramp(-z, 0.01, 0.03))
    # ears stay skin
    ear = ramp(x, 0.072, 0.08) * ramp(z, -0.125, -0.115) * ramp(-z, 0.07, 0.08) * ramp(y, -0.06, -0.05) * ramp(-y, -0.02, -0.01)
    m = ramp(t, 0.3, 0.7) * zone * (1 - 0.8 * ear)
    # close the gaps that highlights leave
    m = np.maximum(m, ndimage.grey_closing(m, size=(S // 80, S // 80)))
    return ndimage.gaussian_filter(m, S / 400) * (part == 1)

# ------------------------------------------------------------------ robe
# A long, plain robe lofted around the body, in place of its clothes. Its cloth fills the top of the body texture.
ROBE_V = (0.42, 0.99); SLEEVE_V = (0.2, 0.4)

def tube(R, uvf):
    """R: rings x around x 3. -> P, N, tris, uv"""
    n, m, _ = R.shape
    du = np.roll(R, -1, 1) - np.roll(R, 1, 1); dv = np.gradient(R, axis=0)
    N = np.cross(du, dv); N /= np.linalg.norm(N, axis=-1, keepdims=True) + 1e-9
    if ((R - R.mean(1, keepdims=True)) * N).sum() < 0: N = -N; flip = True
    else: flip = False
    T, U = [], []
    for i in range(n - 1):
        for j in range(m):
            a, b, c, d = (i, j), (i, j + 1), (i + 1, j + 1), (i + 1, j)
            for t in ((a, b, c), (a, c, d)):
                if flip: t = t[::-1]
                T.append([p * m + q % m for p, q in t]); U.append([uvf(q / m, p / (n - 1)) for p, q in t])
    return R.reshape(-1, 3), N.reshape(-1, 3), np.array(T), np.array(U)

def folds(a, t):
    """Hanging folds around the robe; a in turns, t from hem (0) to collar (1)."""
    w = 2 * np.pi * a
    f = np.sin(9 * w + 1.3 * np.sin(3 * w + t * 2)) * 0.6 + np.sin(14 * w + 2 + t * 3) * 0.3 + np.sin(5 * w + 0.7) * 0.5
    return f * (0.25 + 0.75 * (1 - t) ** 1.2) * (1 - 0.7 * np.exp(-((t - 0.64) / 0.04) ** 2))

def robe(P, N, W, J, tris, uv, kind, vreg, F):
    bt = np.where(kind == 0)[0]; g = garments(P, J, tris[bt], uv[bt], vreg)
    hip, sh = J[0, 1], J[7, 1]; top, hem = J[4, 1] + 0.025, 0.13
    # profile: height, half width, front, back
    K = np.array([[hem, .26, .2, .2], [.5, .225, .165, .165], [hip, .195, .15, .145], [hip + .13, .17, .14, .125], [hip + .3, .185, .15, .135],
                  [sh - .1, .19, .145, .135], [sh - .03, .19, .125, .125], [sh + .025, .175, .105, .11], [sh + .065, .13, .088, .092], [top, .072, .075, .072]])
    n, m = 44, 64
    t = np.linspace(0, 1, n); y = hem + (top - hem) * t
    prof = np.stack([ndimage.gaussian_filter1d(np.interp(y, K[:, 0], K[:, k]), 1.2, mode='nearest') for k in (1, 2, 3)], 1)
    a = np.arange(m) / m; ang = 2 * np.pi * a + np.pi   # seam at the back
    sx, cz = np.sin(ang), np.cos(ang)
    depth = np.where(cz[None] > 0, prof[:, 1:2], prof[:, 2:3])
    e = 0.85; ex, ez = np.sign(sx) * np.abs(sx) ** e, np.sign(cz) * np.abs(cz) ** e
    f = 1 + 0.07 * folds(a[None], t[:, None])
    R = np.stack([prof[:, 0:1] * ex[None] * f, np.repeat(y[:, None], m, 1), depth * ez[None] * f], -1)
    R[..., 1] += (1 - t[:, None]) ** 12 * 0.012 * np.sin(7 * ang + 1)[None]
    parts = [tube(R, lambda u, v: (0.005 + 0.99 * u, ROBE_V[0] + (ROBE_V[1] - ROBE_V[0]) * v))]
    Q = parts[0][0]; w = np.zeros((len(Q), W.shape[1]))
    # trunk weights follow the spine; below the hips each side follows its leg, shared across the middle
    chain = [0, 1, 2, 3, 4]; ys = J[chain, 1]
    for i, b in enumerate(chain):
        lo = ys[i - 1] if i else -9; hi = ys[i + 1] if i < 4 else 9
        w[:, b] = np.where(Q[:, 1] < ys[i], ramp(Q[:, 1], lo, ys[i]) if i else 1, 1 - ramp(Q[:, 1], ys[i], hi) if i < 4 else 1)
    w[:, 3] += w[:, 4] * 0.6; w[:, 4] *= 0.4
    clav = ramp(np.abs(Q[:, 0]), 0.08, 0.2) * ramp(Q[:, 1], sh - 0.15, sh) * 0.6
    w *= (1 - clav)[:, None]; w[:, 6] = clav * (Q[:, 0] > 0); w[:, 12] = clav * (Q[:, 0] <= 0)
    leg = 0.85 * ramp(hip + 0.05 - Q[:, 1], 0, 0.35); side = ramp(Q[:, 0], -0.1, 0.1)
    shin = 0.55 * ramp(J[19, 1] + 0.15 - Q[:, 1], 0, 0.35)
    w *= (1 - leg)[:, None]
    for s_, o in ((side, 18), (1 - side, 22)): w[:, o] = leg * s_ * (1 - shin); w[:, o + 1] = leg * s_ * shin
    ws = [w]
    # loose sleeves
    for sg, o in ((1, 7), (-1, 13)):
        x0, x1 = J[o, 0] * sg - 0.1, J[o + 2, 0] * sg - 0.02
        tt = np.linspace(0, 1, 22); aa = np.arange(24) / 24 * 2 * np.pi
        r = np.interp(tt, [0, .1, .2, .35, .65, 1], [.03, .06, .07, .066, .062, .07])[:, None]
        r = r * (1 + 0.05 * np.sin(6 * aa[None] + tt[:, None] * 6))
        S_ = np.stack([np.repeat(sg * (x0 + (x1 - x0) * tt)[:, None], 24, 1), sh - 0.012 + r * np.cos(aa)[None], J[o, 2] + r * np.sin(aa)[None]], -1)
        parts.append(tube(S_, lambda u, v, k=(sg < 0): (0.005 + 0.5 * k + 0.49 * u, SLEEVE_V[0] + (SLEEVE_V[1] - SLEEVE_V[0]) * v)))
        q = parts[-1][0]; ax = q[:, 0] * sg; w = np.zeros((len(q), W.shape[1]))
        el = J[o + 1, 0] * sg; fa = ramp(ax, el - 0.06, el + 0.06); root = 1 - ramp(ax, x0, x0 + 0.14)
        w[:, o + 1] = fa; w[:, o] = (1 - fa) * (1 - root); w[:, o - 1] = root * 0.6; w[:, 3] = root * 0.4
        ws.append(w)
    keep = np.ones(len(tris), bool); keep[bt[(g == 1) | (g == 2)]] = False
    tris, uv, kind = [tris[keep]], [uv[keep]], [kind[keep]]
    Ps, Ns, Ws, Rs, n0 = [P], [N], [W], [vreg], len(P)
    for (p, nn, tr, u), w in zip(parts, ws):
        Ps.append(p); Ns.append(nn); Ws.append(w); Rs.append(np.ones(len(p), int)); tris.append(tr + n0); uv.append(u); kind.append(np.zeros(len(tr), int)); n0 += len(p)
    if F is not None: F = np.concatenate([F, np.zeros((n0 - len(P), F.shape[1]))])
    return np.concatenate(Ps), np.concatenate(Ns), np.concatenate(Ws), np.concatenate(tris), np.concatenate(uv), np.concatenate(kind), np.concatenate(Rs), F

def robe_cloth(S, col):
    """Coarse, dusty cloth for the robe. -> colour, height"""
    rng = np.random.default_rng(11)
    def noise(sx, sy):
        z = ndimage.gaussian_filter(rng.standard_normal((S, S)), (sy, sx), mode='wrap'); return z / z.std()
    yy, xx = np.mgrid[0:S, 0:S] / S; v = 1 - yy
    t = np.clip((v - ROBE_V[0]) / (ROBE_V[1] - ROBE_V[0]), 0, 1); a = (xx - 0.005) / 0.99
    body = v > ROBE_V[0] - 0.01
    f = np.where(body, folds(a, t), 0.5 * np.sin(xx * 2 * np.pi * 12 + (v - 0.2) * 30))
    weave = np.sin(xx * S * 1.6) * np.sin(yy * S * 1.6)
    h = f * 0.8 + noise(5, 16) * 0.15 + noise(1.2, 1.2) * 0.05 + weave * 0.03
    k = 1 + 0.1 * f + 0.05 * noise(24, 24) + 0.025 * noise(5, 5) + 0.02 * weave
    # a cord at the waist and a darker hem
    cord = body * np.exp(-((t - 0.64) / 0.008) ** 2); k = k * (1 - 0.35 * cord); h = h + cord * 1.5
    dust = body * (1 - ramp(t, 0, 0.3)) * np.clip(0.6 + 0.3 * noise(10, 10), 0, 1)
    c = hexc(col)[None, None] * k[..., None]
    c = c * (1 - 0.35 * dust[..., None]) + np.array([.5, .45, .38]) * 0.35 * dust[..., None]
    return np.clip(c, 0, 1), h

def build(key, C, SRC, EX):
    D = np.load(f'{EX}/{C["src"]}.npz')
    P, N, W, J, tris, uv, tm = (D[k].copy() for k in ('P', 'N', 'W', 'J', 'tris', 'uv', 'tm'))
    mats = list(D['mats']); eye = D['eye']
    S = 1024 if C.get('hero') else 512
    keep = np.array([mats[m] in ('body', 'head', 'opacity') for m in tm])
    tris, uv, tm = tris[keep], uv[keep], tm[keep]
    kind = np.array([{'body': 0, 'head': 1, 'opacity': 2}[mats[m]] for m in tm])
    dom = W.argmax(1); vreg = np.array([region(b) for b in dom])
    # hips cloth below the belt reads as legs
    vreg[(dom == 0) & (P[:, 1] < J[0, 1] + 0.02)] = 2

    # shaping
    torso = W[:, [0, 1, 2, 3, 6, 12]].sum(1) + 0.5 * W[:, [18, 22]].sum(1) * (P[:, 1] > J[0, 1] - 0.2)
    sc = C.get('bulk', C.get('slim', 1.0))
    Q = P.copy()
    if sc != 1:
        f = 1 + (sc - 1) * np.clip(torso, 0, 1)
        Q[:, 0] *= f; Q[:, 2] = J[2, 2] + (P[:, 2] - J[2, 2]) * f
        armw = W[:, 7:18].sum(1) - W[:, 12]
        Q[:, 0] += np.sign(P[:, 0]) * np.clip(armw, 0, 1) * J[7, 0] * (sc - 1)
        J[7:12, 0] += J[7, 0] * (sc - 1); J[13:18, 0] += J[13, 0] * (sc - 1)
    if 'belly' in C:
        g = np.exp(-((P[:, 1] - (J[1, 1] + 0.05)) / 0.16) ** 2) * np.clip(P[:, 2] / 0.1, 0, 1) * np.clip(torso, 0, 1)
        Q[:, 2] += g * C['belly']
    if 'arms' in C:
        for s, o in ((1, 7), (-1, 13)):
            w = W[:, o:o + 2].sum(1)[:, None]
            c = np.array([0, J[o, 1], J[o, 2]])
            off = (P - c) * np.array([0, 1, 1])
            Q += off * (C['arms'] - 1) * w
    P0 = P; P = Q

    out = f'{ROOT}/cast/{key}'
    HS = 512 if C.get('hero') else 256
    H = S + HS
    if not os.environ.get('MESH_ONLY'): textures(C, SRC, out, P0, J, tris, uv, kind, vreg, S, HS, H, eye)
    if 'mesh' in C: print(key, 'texture only'); return
    F = D['F'] if 'F' in D else None
    if C.get('robe'): P, N, W, tris, uv, kind, vreg, F = robe(P, N, W, J, tris, uv, kind, vreg, F)
    geometry(D, out, P, N, W, J, tris, uv, kind, vreg, eye, S, HS, H, F)

def textures(C, SRC, out, P0, J, tris, uv, kind, vreg, S, HS, H, eye):
    body = np.asarray(tex(SRC, C['src'], 'body').convert('RGB').resize((S, S), Image.LANCZOS), np.float32) / 255
    head = np.asarray(tex(SRC, C['src'], 'head').convert('RGB').resize((HS, HS), Image.LANCZOS), np.float32) / 255
    head0 = head; body0 = body
    ref = np.median(head[int(HS * .36):int(HS * .44), int(HS * .40):int(HS * .46)].reshape(-1, 3), 0)
    bt = kind == 0
    reg, pos, _ = raster(P0, tris[bt], uv[bt], garments(P0, J, tris[bt], uv[bt], vreg, C.get('skirt', 9)), S)
    sk = np.where(reg == 4, np.maximum(skinmask(body, ref), 0.85), 0)
    cloth = 1 - sk
    soft = lambda m: ndimage.gaussian_filter(m.astype(np.float32), 1.0)
    rough = np.full((S, S), C.get('rough', 0.7), np.float32)
    top = soft(reg == 1) * cloth
    if C.get('top'): body = dye(body, top, *C['top'])
    if C.get('stripes'):
        # level bands around the body, and rings around the sleeves so that they lie level when the arms hang
        T_, U_ = tris[bt], uv[bt]; I = islands(T_, U_); kindof = np.zeros(len(T_), int)
        for i in np.unique(I):
            s_ = I == i; q = P0[T_[s_]].reshape(-1, 3); u_ = np.clip(U_[s_].mean(1), 0, 1)
            l_ = lum(body0[((1 - u_[:, 1]) * (S - 1)).astype(int), (u_[:, 0] * (S - 1)).astype(int)]).mean()
            kindof[s_] = 1 if np.ptp(q, 0).max() < 0.05 else 2 if l_ > 0.45 else 3 if np.abs(q[:, 0]).max() > J[8, 0] else 0
        part, _, _ = raster(P0, T_, U_, kindof, S)
        along = np.where(part == 3, J[7, 1] - (np.abs(pos[..., 0]) - J[7, 0]), pos[..., 1])
        f = along * 16; band = np.floor(f).astype(int) % 4; e = np.clip(np.minimum(f % 1, 1 - f % 1) * 8, 0, 1)
        coat = top * soft((part == 0) | (part == 3))
        for k, c in enumerate(C['stripes']): body = dye(body, coat * (band == k * 2 + 1) * e, c, 0.7)
        body = dye(body, top * soft(part == 2), '#b8a890', 0.5)
    if C.get('scales'):
        yy_, xx_ = np.mgrid[0:S, 0:S] / (S / 70)
        xx_ = xx_ + (np.floor(yy_) % 2) * 0.5
        r_ = np.hypot(xx_ % 1 - .5, yy_ % 1)
        body = np.clip(body * (1 - top[..., None] * (0.35 * np.clip((r_[..., None] - .5) * 8, 0, 1) - 0.1)), 0, 1)
    if C.get('legs'):
        body = dye(body, soft(reg == 2) * cloth, *C['legs'])
        rough = np.where(reg == 2, C.get('roughl', C.get('rough', .7)), rough)
    if C.get('shoes'): body = dye(body, soft(reg == 3), *C['shoes']); rough = np.where(reg == 3, .5, rough)
    rough = rough * (1 - sk) + 0.5 * sk
    op = tex(SRC, C['src'], 'opacity')
    op = np.asarray(op.convert('RGBA').resize((HS, HS), Image.LANCZOS), np.float32) / 255 if op and (kind == 2).any() else None
    yy, xx = np.mgrid[0:HS, 0:HS] / HS
    ht = kind == 1; I = islands(tris[ht], uv[ht])
    part, hp, _ = raster(P0, tris[ht], uv[ht], np.where(I == np.bincount(I).argmax(), 1, 2), HS)
    inner = (part == 2) & (yy > .6) & (xx < .36)   # teeth, tongue and eyes
    if 'tan' in C:
        col, k = C['tan']; c = hexc(col); c = c / lum(c) * lum(ref) * (0.85 if lum(c) < .55 else 1.05)
        tint = lambda a: np.clip(a * (1 - k) + (lum(a) / lum(ref))[..., None] * c * k, 0, 1)
        body = body * (1 - sk[..., None]) + tint(body) * sk[..., None]
        hm = (~inner)[..., None]; head = np.where(hm, tint(head), head)
    if 'hair' in C:
        hm = hairmask(head0, ref, P0, tris[ht], uv[ht], eye, HS)
        hm = np.maximum(hm, ((part == 2) & ~inner).astype(np.float32))
        head = dye(head, hm, C['hair'], 0.6)
        if op is not None: op[..., :3] = dye(op[..., :3], (op[..., 3] > .1).astype(np.float32), C['hair'], 0.6)

    def dat(kindn, size, r):
        n = tex(SRC, C['src'], kindn, 'normal')
        n = np.asarray(n.convert('RGB').resize((size, size), Image.LANCZOS), np.float32) / 255 if n else np.dstack([np.full((size, size), .5)] * 2)
        s = tex(SRC, C['src'], kindn, 'specular')
        s = np.asarray(s.convert('L').resize((size, size), Image.LANCZOS), np.float32) / 255 if s else 0
        return np.dstack([n[..., 0], n[..., 1], np.clip(r - s * 0.6, 0.15, 1)])

    A = np.zeros((H, S, 4), np.float32); A[..., 3] = 1
    B = np.zeros((H, S, 3), np.float32); B[...] = (.5, .5, .7)
    A[:S, :, :3] = body; A[S:, :HS, :3] = head
    B[:S] = dat('body', S, rough); B[S:, :HS] = dat('head', HS, np.full((HS, HS), .5))
    if C.get('robe'):
        c, h = robe_cloth(S, C['top'][0]); rows = int(S * (1 - SLEEVE_V[0] + 0.02))
        gy, gx = np.gradient(ndimage.gaussian_filter(h, 1.0))
        A[:rows, :, :3] = c[:rows]
        B[:rows] = np.dstack([np.clip(.5 - gx * 1.8, 0, 1), np.clip(.5 + gy * 1.8, 0, 1), np.full((S, S), .92)])[:rows]
    if op is not None:
        # bleed colour under transparent texels
        m = op[..., 3] > .3
        if m.any():
            idx = ndimage.distance_transform_edt(~m, return_distances=False, return_indices=True)
            op[..., :3] = op[idx[0], idx[1], :3]
        A[S:, HS:] = op
    else: A[S:, HS:, :3] = .1
    img = lambda a, mode: Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8), mode)
    os.makedirs(f'{ROOT}/cast', exist_ok=True)
    (img(A, 'RGBA') if op is not None else img(A[..., :3], 'RGB')).save(out + '.webp', quality=74, method=5)
    bi = img(B, 'RGB')
    if S == 1024: bi = bi.resize((512, 768), Image.LANCZOS)
    bi.save(out + '_n.webp', quality=75, method=5)

def geometry(D, out, P, N, W, J, tris, uv, kind, vreg, eye, S, HS, H, F):
    # split vertices on uv seams
    u = np.clip(uv, 0, 1)
    U = np.where(kind[:, None] == 0, u[..., 0], (u[..., 0] + (kind[:, None] == 2)) * HS / S)
    V = np.where(kind[:, None] == 0, (1 - u[..., 1]) * S / H, (S + (1 - u[..., 1]) * HS) / H)
    order = np.argsort(kind == 2, kind='stable')
    flat = np.stack([tris[order].ravel(), np.round(U[order].ravel() * 65535), np.round(V[order].ravel() * 65535)], 1).astype(np.int64)
    uniq, inv = np.unique(flat, axis=0, return_inverse=True)
    vi = uniq[:, 0]
    top4 = np.argsort(-W[vi], 1)[:, :4]; w4 = np.take_along_axis(W[vi], top4, 1); w4 /= w4.sum(1, keepdims=True)
    w8 = np.round(w4 * 255).astype(np.int32); w8[:, 0] += 255 - w8.sum(1)
    isb = uniq[:, 2] < S / H * 65535
    pk = Pack()
    q = np.round(P[vi] / 2 * 32767).astype(np.int32)
    geo = dict(p=pk.add(np.diff(q, axis=0, prepend=0).T.astype('<i2')), nr=pk.add(np.round(N[vi] * 127).T.astype('i1')),
               t=pk.add(np.diff(uniq[:, 1:], axis=0, prepend=0).T.astype('<i4').astype('<u2')), j=pk.add(top4.T.astype('u1')), w=pk.add(w8.T.astype('u1')),
               g=pk.add(np.where(isb, vreg[vi], 0).astype('u1')), i=pk.add(np.diff(inv.ravel(), prepend=0).astype('<u2')))
    # head extents for fitting accessories
    hv = P[np.unique(tris[kind == 1])]
    band = hv[np.abs(hv[:, 1] - eye[1]) < 0.02]
    meta = dict(J=[round(float(x), 4) for x in J.ravel()], n=len(vi), **geo,
                eye=[round(float(x), 4) for x in eye], f=int(D['fem']),
                hd=[round(float(x), 4) for x in (np.abs(band[:, 0]).max(), band[:, 2].max(), band[:, 2].min(), hv[:, 1].max())])
    if F is not None:
        # jaw, shade inside the mouth, brows, mouth corners; only the vertices that use them
        F = F[vi].copy(); F = np.clip(F / np.maximum(F.max(0), 0.3), 0, 1)
        hu, hv = uniq[:, 1] / 65535 * S / HS, (uniq[:, 2] / 65535 * H - S) / HS; q = P[vi] - D['lip']
        inside = (hu < 0.22) & (hv > 0.6) & (np.abs(q[:, 0]) < 0.045) & (np.abs(q[:, 1]) < 0.03) & (q[:, 2] > -0.1)
        F[:, 1] = np.where(inside, np.clip(0.45 - q[:, 2] * 12, 0.45, 1), 0)
        F = np.round(F * 255).astype('u1'); on = np.where(F.any(1))[0]
        meta['fi'] = pk.add(np.diff(on, prepend=0).astype('<u2')); meta['fw'] = pk.add(F[on].T)
        meta['jaw'] = [round(float(x), 4) for x in D['jaw'][1:]]
    sz = pk.save(out + '.bin', meta)
    print(os.path.basename(out), len(vi), sz // 1024, os.path.getsize(out + '.webp') // 1024, os.path.getsize(out + '_n.webp') // 1024)

if __name__ == '__main__':
    SRC, EX = sys.argv[1:3]
    ROOT = os.environ.get('OUT', ROOT)
    for k in sys.argv[3:] or CAST: build(k, CAST[k], SRC, EX)
