"""Clothes painted onto Rocketbox bodies. Each piece of a body's texture is sorted into a region
(top, sleeve, inner, tie, low, sock, shoe, skin) and dressed from a description such as
dict(c='#7a1f1c', fab='jersey', pat=('hoops', '#e8e0d0', .08), trim='#e8e0d0', num='10')."""
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage
import face as faces
from paintkit import C, lum, ss, mix, noise, grain, scan, font, normal_from, addn, z as zscore

REG = ['none', 'skin', 'top', 'sleeve', 'inner', 'tie', 'low', 'sock', 'shoe', 'sole', 'band']
RI = {r: i for i, r in enumerate(REG)}
# Bodies whose inner layer is told apart by colour: predicate on the median colour of a piece.
warm = lambda c: c[0] - c[2] > .07
pale = lambda c: lum(c) > .45
INNER = {
    'Male_Adult_07': dict(inner=warm, noskin=1), 'Male_Adult_12': dict(inner=pale), 'Male_Adult_04': dict(inner=lambda c: c[2] - c[0] > .15),
    'Male_Adult_05': dict(inner=lambda c: c[1] > c[0] and lum(c) < .3, noskin=1),
    'Male_Adult_02': dict(noskin=1), 'Male_Adult_14': dict(noskin=1), 'Male_Adult_01': dict(fix=lambda r, lo, hi, c: 'inner' if r == 'top' and lum(c) < .2 else None, nomix=1),
    'Female_Adult_01': dict(nomix=1), 'Female_Adult_11': dict(fix=lambda r, lo, hi, c: 'sock' if r == 'low' else None, nomix=1),
    'Construction_Male_02': dict(inner=lambda c: lum(c) > .35), 'Wood_Male_01': dict(noskin=1),
    'Business_Male_04': dict(fix=lambda r, lo, hi, c: 'inner' if r == 'top' and (lo[1] > 1.44 or (lo[1] > 1.28 and hi[0] < .1)) else None),
    'Business_Male_02': dict(inner=pale, tie=lambda c: c[2] - c[0] > .05 and lum(c) > .2, innersleeve=1), 'Male_Adult_13': dict(inner=lambda c: np.abs(c[0] - c[2]) < .03 and lum(c) > .3),
    'Business_Male_01': dict(inner=pale, tie=lambda c: c[0] - c[1] > .12),
    'Business_Male_03': dict(inner=pale, tie=lambda c: c[1] - c[0] > .03), 'Business_Male_05': dict(inner=lambda c: c[0] - c[1] > .1, tie=lambda c: False),
    'Business_Male_07': dict(tie=lambda c: lum(c) < .5), 'Medical_Male_03': dict(inner=lambda c: lum(c) < .6, tie=lambda c: False),
    'Medical_Male_01': dict(inner=lambda c: lum(c) < .6), 'Medical_Female_02': dict(inner=lambda c: c[2] - c[0] > .06),
    'Female_Adult_02': dict(inner=lambda c: c[2] - c[0] > .05), 'Female_Adult_05': dict(inner=lambda c: c[2] - c[0] > .03, noskin=1),
    'Female_Adult_07': dict(inner=lambda c: c[0] - c[1] > .25), 'Female_Adult_09': dict(inner=lambda c: lum(c) > .4, noskin=1),
    'Female_Adult_15': dict(fix=lambda r, lo, hi, c: 'sock' if r == 'low' and c[0] - c[2] > .15 else None, nomix=1),
    'Female_Adult_13': dict(fix=lambda r, lo, hi, c: 'low' if r == 'top' and hi[1] < 1.1 else None, nomix=1),
    'Business_Female_01': dict(inner=pale), 'Business_Female_04': dict(inner=lambda c: lum(c) > .3), 'Business_Female_02': dict(inner=lambda c: lum(c) > .3),
    'Male_Adult_03': dict(inner=lambda c: c[0] - c[1] > .08),
}
FAB = {  # scan, repeats, albedo detail, normal strength, roughness
    'jersey': ('jersey', 6, .035, .5, .86), 'denim': ('denim', 5, .05, .5, .84), 'wool': ('wool', 5, .07, .8, .92), 'fleece': ('fleece', 4, .06, .8, .95),
    'linen': ('linen', 6, .06, .7, .88), 'cord': ('cord', 5, .1, 1.2, .9), 'leather': ('leather', 4, .05, .7, .42), 'velvet': ('velvet', 4, .05, .5, .8),
    'nylon': ('jersey', 8, .02, .3, .5), 'suit': ('wool', 8, .04, .4, .8), 'satin': ('jersey', 8, .015, .2, .38),
}


def up(a, S): return np.asarray(Image.fromarray(np.asarray(a, np.float32), 'F').resize((S, S), Image.BILINEAR))
def near(a, S): return np.asarray(Image.fromarray(np.asarray(a, np.float32), 'F').resize((S, S), Image.NEAREST))


def raster_ids(uv, t, ids, S):
    """Nearest-filled map of a per-triangle label."""
    im = Image.new('I', (S, S), -1); d = ImageDraw.Draw(im)
    P = np.stack([uv[:, 0] * S, (1 - uv[:, 1]) * S], 1)
    for tri, i in zip(t, ids): d.polygon([tuple(q) for q in P[tri]], fill=int(i))
    a = np.asarray(im).copy(); hit = a >= 0
    ix = ndimage.distance_transform_edt(~hit, return_distances=False, return_indices=True)
    return a[ix[0], ix[1]], hit


def sample(col, uv):
    S = col.shape[0]
    return col[np.clip(((1 - uv[:, 1]) * S).astype(int), 0, S - 1), np.clip((uv[:, 0] * S).astype(int), 0, S - 1), :3]


def skinlike(a, ref):
    s = a.sum(-1, keepdims=True) + 1e-3; c = a / s; r = ref / ref.sum()
    d = np.linalg.norm(c - r, axis=-1)
    return np.clip(1 - (d - .04) / .04, 0, 1) * np.clip((lum(a) - lum(ref) * .45) / .1, 0, 1)


def pieces(B, p, name, o):
    """Sorts the pieces of the body into regions. Returns per-vertex region and a mixed-skin flag."""
    lab = faces.islands(p.uv * 8000, p.t, len(p.v)); px = sample(p.src, p.uv)
    leg, arm, hand = B.wsum(p, B.LEGS), B.wsum(p, B.ARMS), B.wsum(p, B.HANDS)
    ref = np.median(px[hand > .9], 0); sk = skinlike(px, ref)
    rule = {**INNER.get(name, {}), **o.get('rule', {})}
    reg = np.zeros(len(lab), int); mixed = np.zeros(len(lab), bool)
    for c in np.unique(lab):
        s = lab == c; v = p.v[s]; mc = np.median(px[s], 0); lo, hi = v.min(0), v.max(0)
        L, A, Hn, K = leg[s].mean(), arm[s].mean(), hand[s].mean(), sk[s].mean()
        ax = np.abs(v[:, 0]).max()
        if Hn > .6 and K > .3: r = 'skin'
        elif hi[1] < .04: r = 'sole'
        elif hi[1] < .2 and K > .6 and lo[1] > .02: r = 'skin'  # the instep above a court shoe
        elif hi[1] < .2 or (L > .8 and hi[1] < .5 and rule.get('boots')): r = 'shoe'
        elif K > .6 and not rule.get('noskin') and not (s.sum() < 60 and ax < .15 and lo[1] > 1.3): r = 'skin'
        elif L > .5: r = 'sock' if hi[1] < .55 else 'low'
        elif A > .5 and hi[0] - lo[0] < .06 and np.abs(v[:, 0]).min() > .5 and 'inner' not in rule: r = 'skin'  # a watch or wristband
        elif 'tie' in rule and ax < .075 and lo[1] > 1.0 and rule['tie'](mc) and A < .2: r = 'tie'
        elif 'inner' in rule and rule['inner'](mc) and not (A > .5 and not rule.get('innersleeve')): r = 'inner'
        elif A > .5: r = 'sleeve'
        else: r = 'top'
        if 'fix' in rule: r = rule['fix'](r, lo, hi, mc) or r
        reg[s] = RI[r]
        if r == 'skin' and K <= .6: mixed[s] = True; reg[s] = RI['band']
        if r in ('top', 'sleeve', 'low', 'inner') and K > .12 and not rule.get('noskin') and not rule.get('nomix'): mixed[s] = True
    return reg, mixed, ref


class Cloth:
    """Everything known about each texel of a body."""
    def __init__(s, B, p, d, name, o):
        s.B, s.p, s.d, s.o, s.S = B, p, d, o, p.col.shape[0]
        S = s.S; M = 384 if S > 512 else 256
        reg, mixed, s.ref = pieces(B, p, name, o); s.vreg = reg
        R, _ = raster_ids(p.uv, p.t, reg[p.t[:, 0]] + 16 * mixed[p.t[:, 0]], S)
        s.reg, mx = R % 16, R >= 16
        s.bandm = s.reg == RI['band']; mx = mx & ~s.bandm
        attr = np.concatenate([p.v, p.n], 1)
        G, hit = B.raster(p, attr, M)
        G = np.stack([up(G[..., i], S) for i in range(6)], -1)
        s.x, s.y, s.z, s.nx, s.ny, s.nz = [G[..., i] for i in range(6)]
        s.hit = near(hit, S) > .5
        if o.get('split', True):  # sleeves cut in one piece with the torso
            s.reg = np.where((s.reg == RI['top']) & (np.abs(s.x) > d['T']['upperArmL'][0] + .015) & (s.y > 1.2), RI['sleeve'], s.reg)
        s.src = p.src[..., :3].astype(np.float32); s.L = lum(s.src)
        sk = (s.reg == RI['skin']).astype(np.float32)
        if mx.any():
            k = ndimage.gaussian_filter(skinlike(s.src, s.ref), S / 300); sk = np.maximum(sk, ss(.35, .6, k) * mx)
        s.skin = sk
        T = d['T']; s.T = T; s.H = T['hips'][1] / .9
        s.ax = np.abs(s.x); s.front = s.z > .0
        # around each limb: angle about the arm (0 on top) and about the leg (0 in front)
        ua = T['upperArmL']; s.armA = np.arctan2(s.z - ua[2], s.y - ua[1]); s.armT = (s.ax - ua[0]) / (T['handL'][0] - ua[0])
        th = T['thighL']; s.legX = s.ax - th[0]; s.legA = np.arctan2(s.legX, s.z - th[2])
        s.out = s.src.copy(); s.rough = np.full((S, S), .85, np.float32); s.bump = np.zeros((S, S), np.float32)
        s.flat = np.zeros((S, S), np.float32); s.fabn = np.zeros((S, S, 2), np.float32)
        # distance from the neckline of the top
        s.neckd = np.full((S, S), 1., np.float32)
        nk = T['neck']; tt = p.t[reg[p.t[:, 0]] == RI['top']]
        if len(tt):
            _, w = np.unique(np.round(p.v * 5000), axis=0, return_inverse=True); w = w.ravel()
            e = np.sort(w[np.concatenate([tt[:, [0, 1]], tt[:, [1, 2]], tt[:, [2, 0]]])], 1); E, cnt = np.unique(e, axis=0, return_counts=True)
            pos = np.zeros((w.max() + 1, 3)); pos[w] = p.v; E = pos[E[cnt == 1]]
            mid = E.mean(1); E = E[(np.hypot(mid[:, 0], mid[:, 2] - nk[2]) < .13) & (mid[:, 1] > nk[1] - .2)]
            if len(E):
                from scipy.spatial import cKDTree
                pts = np.concatenate([E[:, 0] * (1 - u) + E[:, 1] * u for u in np.linspace(0, 1, 6)])
                sel = s.reg == RI['top']
                s.neckd[sel] = cKDTree(pts).query(np.stack([s.x[sel], s.y[sel], s.z[sel]], 1))[0]
        s.n1 = noise(S, 6, 11); s.n2 = noise(S, 24, 12, 3); s.gr = grain(S, 13, .7)

    def m(s, *names):
        return np.isin(s.reg, [RI[n] for n in names]).astype(np.float32) * (1 - s.skin)

    def shade(s, m, k=.8, flat=0.):
        """Light and shade of the source cloth inside mask m."""
        w = (m > .5) & s.hit
        if w.sum() < 20: w = m > .5
        if w.sum() < 5: return np.ones_like(s.L)
        L = s.L; med = max(float(np.median(L[w])), .04)
        r = np.log(np.maximum(L, .015) / med)
        if med < .16:  # near-black cloth lifted to a paler colour: its noise must not come up with it
            q = 1 - med / .16; r = ndimage.gaussian_filter(r, s.S / 400 * q + .01) * (1 - .55 * q)
        if flat:
            # keep only soft folds: drop prints, stripes and trim
            q = max(1, s.S // 128); sm = np.where(w, np.clip(r, -.4, .3), 0)[::q, ::q]; ww = w[::q, ::q].astype(np.float32)
            sg = 128 / 28; f = ndimage.gaussian_filter(sm, sg) / np.maximum(ndimage.gaussian_filter(ww, sg), .02)
            f = up(f, s.S); fine = np.clip(r - ndimage.gaussian_filter(r, 1.5), -.04, .04)
            # soft folds of our own, so that wiped cloth is not dead flat
            fold = noise3(s.x, s.y * 2.2, s.z, 16, 41) * .07 + noise3(s.x, s.y * 1.5, s.z, 37, 42) * .035
            r = r * (1 - flat) + (f * 1.1 + fine * .5 + fold) * flat
        return np.exp(np.clip(r * k, -1.0, .45))


def noise3(x, y, z, f, seed=0):
    r = np.random.default_rng(seed); out = 0
    for i in range(5):
        d = r.normal(size=3); d /= np.linalg.norm(d); out = out + np.sin((x * d[0] + y * d[1] + z * d[2]) * f * (1 + i * .37) + r.random() * 6)
    return out / 2.2


def band(v, w=.5, e=.06):
    """Soft square wave over phase v (one period per unit)."""
    f = v - np.floor(v); return ss(0, e, f) * (1 - ss(w, w + e, f))


def pattern(K, g, m, limb):
    """Colour of a garment before shading."""
    c = C(g['c']) * np.ones((K.S, K.S, 3), np.float32)
    pats = g.get('pat') or []
    if pats and isinstance(pats[0], str): pats = [pats]
    x, y, z = K.x, K.y, K.z
    # along the garment and across it, in metres
    if limb == 'arm': u, v = K.armA * .06, K.ax
    elif limb == 'leg': u, v = K.legA * .08, y
    else: u, v = np.arctan2(x, z) * .16, y
    for pt in pats:
        kind, col = pt[0], C(pt[1]); a = pt[2] if len(pt) > 2 else .08; b = pt[3] if len(pt) > 3 else None
        if kind == 'hoops': t = band(v / a, b or .5)
        elif kind == 'stripes': t = band((x if limb == 'body' else u) / a, b or .5)
        elif kind == 'pin': t = band((x if limb == 'body' else u) / a, .12, .05) * (b or .6)
        elif kind == 'diag': t = band((u + v) / a, b or .3)
        elif kind == 'check':
            t1, t2 = band(u / a, .5, .04), band(v / a, .5, .04); t = (t1 + t2) * .42
            c = mix(c, col, t); t = np.maximum(band(u / a + .25, .08, .03), band(v / a + .25, .08, .03)) * .5; col = C(b) if b else col * .4
        elif kind == 'gingham': t = (band(u / a) + band(v / a)) * .45
        elif kind == 'argyle':
            du, dv = u / a, v / (a * 1.3); q = np.abs((du % 1) - .5) + np.abs((dv % 1) - .5)
            t = 1 - ss(.46, .5, q); c = mix(c, col, t)
            t = (1 - ss(.02, .05, np.abs(((du + dv + .5) % 1) - .5))) + (1 - ss(.02, .05, np.abs(((du - dv + .5) % 1) - .5))); t = np.clip(t, 0, 1) * .8; col = C(b or '#d8c8a0')
        elif kind == 'camo':
            n = noise3(x, y, z, 1 / a * 3, 3) + noise3(x, y, z, 1 / a * 9, 4) * .35
            t = ss(.05, .12, n); c = mix(c, col, t)
            n2 = noise3(x, y, z, 1 / a * 4, 8) + noise3(x, y, z, 1 / a * 11, 9) * .35; t = ss(.3, .36, n2); col = C(b or '#1e1c18')
        elif kind == 'swirl':
            n = noise3(x, y, z, 1 / a * 1.2, 5); n2 = noise3(x, y, z, 1 / a * 3, 6)
            t = band((v + n * a * .8 + x * .4) / a, .4, .15); c = mix(c, col, t * .85)
            t = ss(.35, .5, n2 + .3 * np.sin(v / a * 9 + n * 4)) * .7; col = C(b or '#e0a030')
        elif kind == 'floral':
            n = noise3(x, y, z, 1 / a * 5, 21) + noise3(x, y, z, 1 / a * 13, 22) * .5
            t = ss(.35, .42, n); c = mix(c, col, t); t = ss(.4, .46, noise3(x, y, z, 1 / a * 6, 23) + noise3(x, y, z, 90, 2) * .4); col = C(b or '#3a6a3a')
        elif kind == 'dots':
            du, dv = (u / a + .5 * np.floor(v / a)) % 1 - .5, (v / a) % 1 - .5; t = 1 - ss(.18, .24, np.hypot(du, dv))
        elif kind == 'band':  # one band across, centred at a
            t = 1 - ss(b / 2, b / 2 + .004, np.abs(v - a))
        elif kind == 'above': t = ss(a, a + .005, v)
        elif kind == 'below': t = 1 - ss(a, a + .005, v)
        elif kind == 'side':  # stripes down the outside of a limb
            q = (K.armA if limb == 'arm' else K.legA - 1.57) * .07 if limb != 'body' else (np.abs(K.z) + (K.ax < .13))
            t = 1 - ss(a, a + .003, np.abs(q))
            if b: t = np.maximum(t, 1 - ss(a, a + .003, np.abs(np.abs(q) - b)))
        elif kind == 'panel': t = ss(a, a + .005, K.ax) if limb == 'body' else np.zeros_like(x)
        elif kind == 'chevron': t = 1 - ss(b / 2, b / 2 + .004, np.abs(y - a - K.ax * .7)) if limb == 'body' else np.zeros_like(x)
        elif kind == 'sash': t = 1 - ss(b / 2, b / 2 + .004, np.abs((y - a) - x * .9)) if limb == 'body' else np.zeros_like(x)
        elif kind == 'half': t = ss(0, .004, x)
        elif kind == 'sparkle': t = ss(1.3, 2.2, K.gr) * a; K.rough = np.where(m > .5, K.rough - t * .3, K.rough)
        elif kind == 'sequin':  # rows of small discs, a few of them flashing
            row = np.floor(v / a); du = u / a + .5 * (row % 2); cl = np.floor(du)
            h = np.sin(cl * 12.9898 + row * 78.233) * 43758.5453; h = h - np.floor(h)
            fu, fv = du - cl - .5, v / a - row - .5; disc_ = 1 - ss(.25, .5, np.hypot(fu, fv))
            c = c * (.82 + .3 * disc_ * (.5 + h))[..., None]
            t = ss(.7, 1., h) * disc_ * .85
            K.bump += (disc_ * .5 + (h - .5) * .8) * m; K.seq = (h, m)
            if b: c = mix(c, C(b), (h < .1) * disc_ * .8)
        elif kind == 'strap':  # a narrow strap from one shoulder to the other hip
            t = (1 - ss(b / 2, b / 2 + .003, np.abs((y - a) + x * 1.6) / 1.9)) if limb == 'body' else np.zeros_like(x)
        elif kind == 'tie':  # tie-dye
            n = noise3(x, y, z, 1 / a * 2, 31); t = .5 + .5 * np.sin(n * 5); c = mix(c, col, t); t = ss(.2, .8, noise3(x, y, z, 1 / a * 2.5, 32)); col = C(b or '#30c0c0')
        elif kind == 'knit':
            t = (.5 + .5 * np.sin(u / a * 6.283)) * .5; K.bump += np.sin(u / a * 6.283) * .6 * m
        elif kind == 'quilt':
            t = 1 - ss(.0, .12, np.abs((v / a) % 1 - .5)); K.bump += (np.abs(np.sin(v / a * 3.14)) * 1.5) * m; t = (1 - ss(0, .1, np.abs((v / a + .5) % 1 - .5))) * .7
        elif kind == 'arrows':  # the broad arrow of old prison cloth
            du, dv = (u / a + .5 * np.floor(v / a)) % 1 - .5, (v / a) % 1 - .5
            def stroke(ang, L=.3):
                ca, sa = np.cos(ang), np.sin(ang); px_, py_ = du * ca - (dv - .25) * sa, du * sa + (dv - .25) * ca
                return (1 - ss(.05, .07, np.abs(px_))) * ss(-L * 1.7, -L * 1.6, py_) * (1 - ss(0, .03, py_))
            t = np.maximum(stroke(0), np.maximum(stroke(.7, .25), stroke(-.7, .25)))
        elif kind == 'tartan':
            t1 = np.maximum(band(u / a, .3, .03), band(v / a, .3, .03)) * .6 + band(u / a, .3, .03) * band(v / a, .3, .03) * .4
            c = mix(c, col, t1); t = np.maximum(band(u / a + .35, .05, .02), band(v / a + .35, .05, .02)) * .8; col = C(b or '#d8c060')
        elif kind == 'splash':  # loud abstract print
            n = noise3(x, y, z, 1 / a * 2.5, 51) + noise3(x, y, z, 1 / a * 8, 52) * .4
            c = mix(c, col, ss(.15, .2, n)); n2 = noise3(x * 2, y, z, 1 / a * 3, 53)
            t = ss(.3, .35, n2 + .3 * np.sin(y * 40 + x * 25)); col = C(b or '#e8c020')
        elif kind == 'zigzag':
            zz = np.abs((u / a) % 1 - .5) * a; t = band((v + zz) / a, b or .4)
        elif kind == 'blocks':  # shell-suit panels
            q = (y - a) + K.ax * .8 if limb == 'body' else (v - a)
            c = mix(c, col, ss(0, .005, q)); t = 1 - ss(.03, .035, np.abs(q + .02)); col = C(b or '#f0f0f0')
        elif kind == 'grad': t = ss(a, b, v)
        elif kind == 'smiley':
            if limb == 'body':
                rr = np.hypot(x, y - a); e1 = np.hypot(K.ax - .035, y - a - .03)
                t = np.maximum(1 - ss(.012, .015, e1), (1 - ss(.008, .011, np.abs(rr - .065))) * (y < a - .01)) * (z > 0)
            else: t = np.zeros_like(x)
        elif kind == 'disc': t = (1 - ss(b, b + .004, np.hypot(x, y - a))) * (z > 0) if limb == 'body' else np.zeros_like(x)
        elif kind == 'rib': t = (.5 + .5 * np.sin(u / a * 6.283)) * .35; K.bump += np.sin(u / a * 6.283) * .8 * m
        else: raise ValueError(kind)
        c = mix(c, col, np.asarray(t, np.float32) * np.ones_like(x))
    return c


def stamp(K, text, cx, cy, h, back=True, f='anton', w=None):
    """Coverage of text laid on the front or back of the torso."""
    im = Image.new('L', (512, 256), 0); d = ImageDraw.Draw(im); ft = font(f, 200)
    bb = d.textbbox((256, 128), text, font=ft, anchor='mm'); d.text((256, 128), text, font=ft, fill=255, anchor='mm')
    a = np.asarray(im.crop(bb), np.float32) / 255; H, W = a.shape
    w = w or h * W / H
    sx = (-K.x if back else K.x) - cx
    u = (sx / w + .5) * W; v = (.5 - (K.y - cy) / h) * H
    ok = (u >= 0) & (u < W - 1) & (v >= 0) & (v < H - 1) & ((K.z < 0) if back else (K.z > 0))
    out = np.zeros_like(K.x); out[ok] = ndimage.map_coordinates(a, [v[ok], u[ok]], order=1)
    return out


def disc(K, cx, cy, r): return (1 - ss(r * .9, r, np.hypot(K.x - cx, K.y - cy))) * (K.z > 0)


_fab = {}
def fabric(fab, S):
    key = (fab[0], fab[1], S)
    if key not in _fab:
        sc = scan(fab[0], 128); r = int(np.ceil(S / 128)) * 2
        t = np.tile(np.dstack([sc.det(8), sc.nor[..., :2] * 2 - 1]), (r, r, 1))
        n = int(128 * fab[1]); t = np.stack([np.asarray(Image.fromarray(t[:n, :n, i].astype(np.float32), 'F').resize((S, S), Image.BILINEAR)) for i in range(3)], -1)
        _fab[key] = (t[..., 0], t[..., 1:])
    return _fab[key]


def garment(K, g, m, limb, extent=None):
    if isinstance(g, str): g = dict(c=g)
    if m.sum() < 10: return
    w = (m > .5) & K.hit
    if w.sum() < 10: w = m > .5
    fab = FAB[g.get('fab', 'jersey')]
    flat = g.get('flat', 0.)
    sh = K.shade(m, g.get('k', .75), flat)
    if g.get('keep'):  # the source's own colours, shifted
        c = K.src * C(g['keep']) / np.maximum(sh[..., None], .3); sh = sh
    else: K.seq = None; c = pattern(K, g, m, limb)
    x, y, z = K.x, K.y, K.z
    y0, y1 = np.percentile(y[w], [1, 99.5])
    if limb == 'arm': a0, a1 = np.percentile(K.ax[w], [1, 99])
    def lay(col, t):
        nonlocal c; c = mix(c, C(col), np.clip(t, 0, 1).astype(np.float32))
    if g.get('trim'):
        tw = g.get('tw', .022)
        if limb == 'arm': lay(g['trim'], ss(a1 - tw - .003, a1 - tw, K.ax))
        elif limb == 'body':
            lay(g['trim'], (1 - ss(tw, tw + .003, K.neckd)) * (K.neckd < .5))
            if g.get('hem'): lay(g['trim'], 1 - ss(y0 + tw, y0 + tw + .003, y))
        elif limb == 'leg': lay(g['trim'], 1 - ss(y0 + tw, y0 + tw + .003, y))
    if g.get('vneck') and limb == 'body':
        nk = K.T['neck']; dep = g.get('vdepth', .13); e = (nk[1] - .02 - y)
        t = (1 - ss(0, .004, K.ax - (.07 * (1 - e / dep)))) * (z > 0) * (e > -.05)
        lay(g['vneck'], t)
    if g.get('num') and limb == 'body': lay(g.get('numc', '#f0f0f0'), stamp(K, g['num'], 0, 1.27 * K.H, .17))
    if g.get('logo') and limb == 'body': lay(g.get('logoc', '#f0f0f0'), stamp(K, g['logo'], 0, g.get('logoy', 1.3) * K.H, g.get('logoh', .06), False, g.get('logof', 'archivo'), g.get('logow')))
    if g.get('badge') and limb == 'body': lay(g['badge'], disc(K, .085, 1.36 * K.H, .022))
    if g.get('oval') and limb == 'body':
        e = np.hypot(x / .1, (y - 1.3 * K.H) / .055); lay(g['oval'], (1 - ss(.95, 1, e)) * (z > 0))
    if g.get('braces') and limb == 'body':
        bx = np.where(z > 0, .09, .09 * np.clip((y - 1.05) / .4, 0, 1))
        lay(g['braces'], 1 - ss(.014, .017, np.abs(K.ax - bx)))
    if g.get('zip') and limb == 'body':
        lay(g['zip'], (1 - ss(.004, .007, K.ax)) * (z > 0))
    if g.get('buttons') and limb == 'body':
        by = (y % .09) - .045; lay(g['buttons'], (1 - ss(.006, .008, np.hypot(x, by))) * (z > 0))
        c = c * (1 - .18 * ((1 - ss(.012, .016, K.ax)) * (z > 0)))[..., None]
    if g.get('collar') and limb == 'body': lay(g['collar'], 1 - ss(.03, .034, K.neckd))
    if g.get('pocket') and limb == 'body':  # a kangaroo pocket
        py = y - (y0 + .13); t = (1 - ss(0, .004, np.maximum(K.ax - (.12 - np.maximum(py, 0) * .5), np.abs(py) - .08))) * (z > 0)
        lay(g['pocket'], t)
    if g.get('waistband') and limb == 'body': lay(g['waistband'], 1 - ss(.018, .022, np.abs(y - g.get('wby', 1.05) * K.H)))
    if g.get('boots') and limb == 'leg':
        bc, bh = g['boots']; t = 1 - ss(bh * K.H, bh * K.H + .005, y); lay(bc, t)
        lace = (1 - ss(.012, .015, np.abs(K.legX))) * (z > .02) * t * (y > .1) * band(y / .02, .5); lay(g.get('lace', '#c8b040'), lace * .8)
        K.bootm = np.maximum(getattr(K, 'bootm', 0), t * m)
    if g.get('belt') and limb == 'leg':
        lay(g['belt'], ss(y1 - .045, y1 - .04, y))
    if g.get('fade'):  # worn pale over thighs and knees, or elbows and chest
        if limb == 'leg': f = (np.exp(-((y - .72 * K.H) / .16) ** 2) + .7 * np.exp(-((y - .5 * K.H) / .07) ** 2)) * ss(-.02, .06, z) * np.exp(-(K.legX / .06) ** 2)
        elif limb == 'arm': f = np.exp(-((K.armT - .5) / .2) ** 2) * .7
        else: f = np.exp(-((y - 1.3 * K.H) / .12) ** 2) * np.exp(-((K.ax - .09) / .07) ** 2)
        f = np.clip(f * (.6 + .8 * K.n2), 0, 1) * g['fade']; c = mix(c, np.minimum(c * 1.35 + .04, .9), f)
    if g.get('wear'): c = c * (1 + (K.n1 - .5) * g['wear'])[..., None]
    det, nn = fabric(fab, K.S)
    c = c * (1 + np.clip(det, -2.5, 2.5) * fab[2] * g.get('det', 1))[..., None]
    if g.get('stain'):
        st = ss(.62, .75, K.n1 * .6 + K.n2 * .4) * g['stain']; c = mix(c, c * np.array([.62, .55, .45]), st)
    if g.get('crumple'):
        cr = noise3(x, y * 1.6, z, 28, 77) + noise3(x, y * 1.3, z, 55, 78) * .5
        sh = sh * (1 + cr * .1 * g['crumple']); K.bump += cr * .35 * g['crumple'] * m
    if g.get('close') and limb == 'body':  # a plain front where the source had a placket
        cl = ((1 - ss(.03, .06, K.ax)) * (z > 0)).astype(np.float32) * m
        sh = sh * (1 - cl) + (1 + noise3(x, y * 2.2, z, 16, 41) * .06) * cl; K.flat = np.maximum(K.flat, cl)
    out = c * sh[..., None]
    out = np.where(out > .85, .85 + .15 * np.tanh((out - .85) / .15), out)
    K.out = mix(K.out, out, m)
    r = g.get('r', fab[4]); K.rough = K.rough * (1 - m) + (r + (K.n2 - .5) * .08 - (sh - 1) * .1) * m
    if g.get('boots') and limb == 'leg': K.rough = K.rough * (1 - K.bootm) + .4 * K.bootm
    if not g.get('keep') and K.seq is not None: K.rough = K.rough * (1 - m) + (.28 + .2 * (1 - K.seq[0])) * m
    K.flat = np.maximum(K.flat, m * g.get('nflat', min(1, flat * 1.1)))
    K.fabn = K.fabn * (1 - m[..., None]) + nn * fab[3] * .6 * m[..., None]


def dress(B, p, d, name, o, skin_new=None):
    K = Cloth(B, p, d, name, o); W = o['w']
    if K.bandm.any() and not o.get('watch'): p.t = p.t[K.vreg[p.t[:, 0]] != RI['band']]
    top = W.get('top')
    if top is not None:
        if 'sleeve' in W or isinstance(top, str):
            garment(K, top, K.m('top'), 'body'); garment(K, W.get('sleeve', top), K.m('sleeve'), 'arm')
        else:
            garment(K, top, K.m('top'), 'body'); garment(K, {k: v for k, v in top.items() if k not in ('num', 'logo')}, K.m('sleeve'), 'arm')
    elif 'sleeve' in W: garment(K, W['sleeve'], K.m('sleeve'), 'arm')
    inner = W.get('inner', top if W.get('one', True) else None)
    if inner is not None: garment(K, inner, K.m('inner'), 'body')
    tie = W.get('tie', inner)
    if tie is not None: garment(K, tie, K.m('tie'), 'body')
    if 'low' in W: garment(K, W['low'], K.m('low'), 'leg')
    sock = W.get('sock', W.get('low'))
    if sock is not None: garment(K, sock, K.m('sock'), 'leg')
    if 'shoe' in W:
        g = W['shoe'] if isinstance(W['shoe'], dict) else dict(c=W['shoe'])
        garment(K, {'fab': 'leather', 'k': .6, **g}, K.m('shoe'), 'leg')
        garment(K, {'fab': 'leather', 'k': .4, 'c': g.get('sole', '#1c1a18')}, K.m('sole'), 'leg')
    else: K.rough = np.where(np.isin(K.reg, [RI['shoe'], RI['sole']]), .5, K.rough)
    # skin
    sk = K.skin.copy(); col = K.src
    if K.bandm.any():  # the shadow a wristband left on the skin
        near_ = (sk > .5) & (K.armT > .8) & (K.armT < 1.08) & (skinlike(col, K.ref) < .7)
        near_ = ndimage.gaussian_filter(ndimage.binary_dilation(near_, iterations=3).astype(np.float32), 1.5) * (sk > .5)
        col = mix(col, K.ref * .97, near_)
    if K.bandm.any(): col = np.where(K.bandm[..., None], K.ref * .95, col); sk = np.maximum(sk, K.bandm)
    if skin_new is not None:
        g = np.clip(skin_new / np.maximum(K.ref, .05), .3, 2.5)
        if g.max() > 1.25:  # lifting dark skin a long way: keep its shading, take the new hue
            sh = np.clip(lum(col) / max(float(lum(K.ref)), .05), .5, 1.4)[..., None]
            col = skin_new * (1 + (sh - 1) * .8) * (1 + (sh - 1) * np.array([-.1, .1, .15]))
        else: col = col * g
    K.out = mix(K.out, col, sk)
    if 'cutaway' in W:  # sleeves taken off beyond this point along the arm
        cut_ = (K.armT > W['cutaway']) & (K.y > 1.1) & np.isin(K.reg, [RI['sleeve'], RI['top']])
        if 'unbuttoned' in W:  # a collar worn open this far down
            e = K.T['neck'][1] - .02 - K.y; cut_ |= (K.z > 0) & (e > -.05) & (K.ax < .065 * (1 - e / W['unbuttoned'])) & np.isin(K.reg, [RI['top'], RI['inner']])
        m = ndimage.gaussian_filter(cut_.astype(np.float32), .7)
        tone_ = skin_new if skin_new is not None else K.ref
        sh = K.shade(m, .25, 1.) * (.94 + .08 * K.n2)
        K.out = mix(K.out, np.minimum(tone_ * sh[..., None], 1), m); sk = np.maximum(sk, m)
        K.flat = np.maximum(K.flat, m); K.fabn = K.fabn * (1 - m[..., None]); K.bump = K.bump * (1 - m)
    # cloth painted over bare limbs
    bare = sk.copy()
    if 'legs' in W:  # trousers or socks over bare legs: (garment, from, to)
        for g, a, b in W['legs']:
            m = sk * (K.y > a * K.H) * (K.y < b * K.H) * (K.y < 1.1)
            m = ndimage.gaussian_filter(m.astype(np.float32), .7)
            garment(K, {'k': .35, 'flat': .6, **(dict(c=g) if isinstance(g, str) else g)}, m, 'leg'); bare = bare * (1 - m)
    if 'arms' in W:
        for g, a, b in W['arms']:
            m = ndimage.gaussian_filter((sk * (K.armT > a) * (K.armT < b) * (K.y > 1.1)).astype(np.float32), .7)
            garment(K, {'k': .35, 'flat': .6, **(dict(c=g) if isinstance(g, str) else g)}, m, 'arm'); bare = bare * (1 - m)
    if 'chest' in W:  # fill a low neckline
        g, a = W['chest']; m = ndimage.gaussian_filter((sk * (K.ax < .2) * (K.y > 1.0) * (K.y < a)).astype(np.float32), .7)
        garment(K, {'k': .3, 'flat': .7, **(dict(c=g) if isinstance(g, str) else g)}, m, 'body'); bare = bare * (1 - m)
    if 'over' in W:  # anything laid over cloth or skin alike: (garment, limb, test(K))
        for g, limb, test in W['over']:
            m = ndimage.gaussian_filter(np.asarray(test(K), np.float32) * np.ones_like(K.x), .7)
            garment(K, {'k': .4, 'flat': .6, **(dict(c=g) if isinstance(g, str) else g)}, m, limb); bare = bare * (1 - m)
    if 'ink' in W:  # a tattoo on the left forearm
        m = (sk * (K.x > 0) * (K.y > 1.1) * (np.abs(K.armT - .68) < .07) * (np.abs(K.armA - .6) < .7)).astype(np.float32)
        m = ndimage.gaussian_filter(m * (noise3(K.x, K.y, K.z, 160, 5) > -.2), 1.)
        K.out = mix(K.out, C(W['ink']), m * .6)
    cloth = 1 - bare
    if o.get('dirt'):
        m = np.clip((.6 * K.H - K.y) / .5 + (K.n1 - .5) * .8, 0, 1) * o['dirt'] * cloth
        K.out = mix(K.out, C('#4a3a2a') * (.6 + lum(K.out)[..., None]), m)
    if o.get('grime'):
        m = ss(.45, .8, K.n1 * .7 + K.n2 * .3) * o['grime'] * cloth
        K.out = K.out * (1 - .35 * m[..., None])
    p.col = np.clip(K.out, 0, 1)
    N = p.nor.shape[0] if p.nor is not None else 256
    if p.nor is None: p.nor = np.full((N, N, 3), [.5, .5, 1.], np.float32)
    dn = lambda q: up(q, N)
    b = dn(bare); fl = dn(K.flat)[..., None]
    nor = p.nor * (1 - fl) + np.array([.5, .5, 1.]) * fl
    bump = ndimage.gaussian_filter(dn(K.bump), .8)
    bn = normal_from(bump, .5)[..., :2] * 2 - 1
    fn = np.stack([dn(K.fabn[..., i]) for i in range(2)], -1)
    xy = np.clip((nor[..., :2] * 2 - 1) + bn + fn, -.95, .95)
    p.nor = np.dstack([xy * .5 + .5, np.ones((N, N))])
    spec = p.spec if p.spec is not None else np.full((N, N), 10, np.float32)
    r = dn(K.rough); r = r * (1 - b) + (.58 - .14 * B.gloss(spec, b > .5)) * b
    B.finish(p, r, b)
    return K
