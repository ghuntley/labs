"""Bakes a sculpted head's own maps: albedo, relief and roughness, occlusion, scattering and gloss, and the
wrinkles that expressions bring out. heroes/shared/skin.js reads them."""
import os, math, numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree
from mask import *
from model import GAME


def strokes(Q, S, width, res=None, fade=0.5, seed=5):
    """Coverage at 2D points Q of tapered strokes S[n, k, 2]."""
    from PIL import Image, ImageDraw
    S = np.asarray(S, float); lo = S.reshape(-1, 2).min(0) - width * 4; hi = S.reshape(-1, 2).max(0) + width * 4
    res = res or width / 3; size = np.minimum(np.ceil((hi - lo) / res).astype(int) + 1, 3000); sc = (size - 1) / (hi - lo)
    im = Image.new('L', tuple(int(v) for v in size), 0); d = ImageDraw.Draw(im); rng = np.random.default_rng(seed)
    for s in S:
        q = (s - lo) * sc; a = rng.uniform(170, 255); k = len(q) - 1
        for i in range(k):
            t = i / k; d.line([tuple(q[i]), tuple(q[i + 1])], fill=int(a * (1 - fade * t)), width=max(1, int(round(width * sc[0] * (1 - 0.6 * t)))))
    img = ndimage.gaussian_filter(np.asarray(im, float) / 255, 0.8)
    uv = (Q - lo) * sc; ins = ((uv > 0) & (uv < size - 1)).all(1); out = np.zeros(len(Q))
    out[ins] = ndimage.map_coordinates(img, [uv[ins, 1], uv[ins, 0]], order=1)
    return out


def near_line(Q, C):
    """Distance from points to a polyline and the parameter along it."""
    C = np.asarray(C, float); L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))])
    s = np.linspace(0, L[-1], 400); P = np.stack([np.interp(s, L, C[:, i]) for i in range(C.shape[1])], 1)
    d, i = cKDTree(P).query(Q); return d, s[i] / L[-1]


class Paint:
    """Texels of the head in head space, with the maps being painted."""
    def __init__(self, P, N, F, texel, face):
        self.P, self.N, self.F, self.texel, self.face = P, N, F, texel, face
        self.n = len(P); self.Q = P.copy(); self.Q[:, 0] = np.abs(P[:, 0])
        self.x, self.y, self.z = self.Q[:, 0], P[:, 1], P[:, 2]
        self.col = np.zeros((self.n, 3)); self.h = np.zeros(self.n); self.rough = np.full(self.n, 0.5)
        self.ao = np.ones(self.n); self.sss = np.ones(self.n); self.spec = np.ones(self.n)
        self.wr = np.zeros((self.n, 3))      # wrinkle heights: raised brows, frown, smile and squint
        self.front = sstep(0.0, 0.5, N[:, 2])

    def __getitem__(self, k): return self.F[k]
    def tint(self, c, t):
        c = hexc(c) if isinstance(c, str) else np.asarray(c, float); t = np.clip(np.broadcast_to(np.asarray(t, float), self.n), 0, 1)
        self.col = self.col + (c - self.col) * t[:, None]; return self
    def mul(self, s, t=None):
        s = np.asarray(s, float)
        if t is not None: self.col = self.col * (1 + (s - 1) * np.clip(t, 0, 1)[:, None])
        else: self.col = self.col * (s[:, None] if s.ndim == 1 and len(s) == self.n else s)
        return self
    def g(self, c, r): return np.exp(-(((self.Q - A(c)) / A(r)) ** 2).sum(1))
    def g2(self, c, r): return np.exp(-(((self.Q[:, :2] - A(c)[:2]) / A(r)[:2]) ** 2).sum(1)) * self.fz
    def noise(self, f, o=3, seed=0, st=(1, 1, 1)): return noise(self.P * f * A(st) + seed * 17.31, o)
    def cells(self, f, seed=0): return cells(self.P * f + seed * 7.7)
    def line(self, C, w, sub=None):
        """Soft 2D stroke along (x, y) points on the front of the face. Returns (mask, along)."""
        C = np.asarray(C, float)[:, :2]; wm = np.max(w) * 3
        sel = np.where((self.x > C[:, 0].min() - wm) & (self.x < C[:, 0].max() + wm) & (self.y > C[:, 1].min() - wm) & (self.y < C[:, 1].max() + wm) & (self.fz > 0))[0]
        out, al = np.zeros(self.n), np.zeros(self.n)
        if len(sel):
            d, s = near_line(self.Q[sel, :2], spline(C, per=8) if len(C) > 2 else C)
            ww = np.interp(s, np.linspace(0, 1, len(w)), w) if np.ndim(w) else w
            out[sel] = np.exp(-(d / ww) ** 2) * self.fz[sel]; al[sel] = s
        return out, al
    def spots(self, f, amt, size=0.3, seed=0, soft=0.5):
        c = self.cells(f, seed); r = size * (0.6 + 0.8 * ((c[:, 2] * 13.7) % 1))
        return sstep(r, r * (1 - soft), c[:, 0]) * (c[:, 2] < amt)


SKIN = dict(col='#d8a080', col2=None, col2w=0.4, mottle=0.04, grain=0.02,
            lip='#b06a60', lipw=0.7, uplip=1.0, lipsoft=(1.0, 0.7), liprough=0.36, lipdark=0.35, liplines=1.0,
            blush='#d8705e', blushw=0.3, blushr=0.42, nosew=0.6, chinw=0.3,
            shade=None, form=0.5, socket=0.25, lid=None, lidw=0.35, lowlid=0.3,
            liner='#2a1810', linerw=0.6, linert=0.22, lowliner=0.2, water='#8a5a50',
            crease=0.3, fold=0.3, under=0.3, corner=0.35, nostril='#2a1410', nosr=0.004,
            rough=0.5, tzone=0.1, pores=1.0, poref=900, broww=0.8, wrinkle=1.0, freckles=0.0, freckc='#8a5030',
            stubble=0.0, stubc='#5a5048', zones=0.5, sss=1.0,
            real=1.0, realtone=1.0, age=0.0, micro=0.03)


def paint_skin(T, face, S):
    H, R = face.H, face.R; S = over(SKIN, S); fs, er, U = R.fs, R.er, R.U
    base = hexc(S['col']); T.col = np.tile(base, (T.n, 1))
    shade = hexc(S['shade']) if S['shade'] else base * [0.72, 0.58, 0.55]
    ec, mc, c = R.ec, R.mc, R.c
    T.fz = sstep(ec[2] - er * 3.5, ec[2] - er * 1.5, T.z)
    fz = T.fz; k = fs / 0.08
    n1, n2, n3 = T.noise(2.2 / fs, 3, 1), T.noise(9 / fs, 3, 2), T.noise(40 / fs, 2, 3)
    T.mul(1 + S['mottle'] * n1 + S['mottle'] * 0.5 * n2 + S['grain'] * n3)
    if S['col2']: T.tint(S['col2'], np.clip(0.5 + 1.2 * T.noise(1.6 / fs, 3, 4), 0, 1) * S['col2w'])
    # warm and cool zones of a face
    if S['zones']:
        z = S['zones']
        T.mul([1.03, 1.0, 0.95], z * sstep(0, fs * 0.6, T.y) * fz)
        T.mul([0.96, 0.99, 1.03], z * sstep(mc[1] + U * 0.3, mc[1] - U * 0.8, T.y) * fz)
    # blood near the surface
    bl = T.g(R.cheek, fs * S['blushr']) + S['nosew'] * T.g(R.nose, fs * 0.24) + S['chinw'] * T.g(R.chin, fs * 0.3)
    T.tint(S['blush'], np.clip(bl, 0, 1) * S['blushw'] * (0.85 + 0.3 * n2))
    T.blush = np.clip(bl, 0, 1)
    if S['freckles']:
        zone = np.clip(1.4 * T.g2(mix(R.nose, ec, 0.55) + [0, -er * 0.6, 0], (fs * 0.6, fs * 0.28)), 0, 1)
        T.tint(S['freckc'], (T.spots(260 / k, 0.5, 0.28, 1) + 0.7 * T.spots(420 / k, 0.4, 0.3, 2)) * zone * S['freckles'])
    # modelling from the sculpt itself: hollows deepen, high points lift
    cav = T['cav']; ao = T['ao0']
    T.tint(shade, np.clip((1 - ao) * 1.3 * (1 - 0.5 * T['isE']) + np.maximum(-cav, 0) * 2.5, 0, 1) * S['form'])
    T.mul(1 + 0.08 * S['form'] * np.clip(cav * 3, 0, 1))
    # eyes
    isE = T['isE']; ek = T['ek']; up = T['eup']; et = T['et']
    de = np.linalg.norm((T.Q - ec) / [1.25, 1.0, 1.6], axis=1) / er
    T.tint(shade, sstep(2.3, 1.1, de) * S['socket'] * fz)
    lidm = isE * (1 - sstep(0.5, 1.7, ek))
    T.tint(S['lid'] or shade, lidm * mix(S['lowlid'], 1.0, sstep(-0.5, 0.5, up)) * S['lidw'])
    T.tint(shade, isE * np.exp(-((ek - 1.0) / 0.18) ** 2) * sstep(0.2, 0.8, up) * np.sin(np.pi * np.clip(et, 0, 1)) * S['crease'])
    # nose and mouth
    M = H.M; ala = R.ala
    fl, _ = T.line([(ala[0] + 0.004 * k, ala[1] + 0.002 * k), (mix(ala[0], c[0], 0.7) + 0.008 * k, mix(ala[1], c[1], 0.55)), (c[0] + 0.011 * k, c[1] - 0.004 * k), (c[0] + 0.010 * k, c[1] - 0.016 * k)], [0.003 * k, 0.0045 * k, 0.004 * k, 0.002 * k])
    T.tint(shade, fl * S['fold']); T.h -= fl * 0.0004 * k * S['fold'] * 2
    ul = T.g2((0, mc[1] - M['lip_l'] - 0.006 * k), (U * 0.6, 0.005 * k)); T.tint(shade, ul * S['under'])
    T.tint(shade, T.g(c + [0.001, 0, 0], U * 0.2) * S['corner'])
    T.tint(shade, T.g2((0, ala[1] - 0.008 * k), (ala[0] * 0.8, 0.005 * k)) * S['under'] * 0.8)
    T.tint(shade, T.g2((ala[0] * 0.75, mix(ala[1], 0, 0.5)), (0.006 * k, 0.014 * k)) * S['under'] * 0.5)
    if S['stubble']:
        zone = sstep(ala[1] + 0.004 * k, ala[1] - 0.012 * k, T.y - np.maximum(T.x - c[0] * 1.2, 0) * 0.9) * sstep(R.chin[1] - 0.06 * k, R.chin[1] - 0.02 * k, T.y) * sstep(ec[2] - 0.09 * k, ec[2] - 0.06 * k, T.z)
        gr = T.noise(1600 / k, 1, 8) * 0.5 + 0.5
        T.tint(S['stubc'], zone * S['stubble'] * (0.6 + 0.8 * gr)); T.h += zone * S['stubble'] * (gr - 0.5) * 0.0003 * k
    # roughness and pores
    tz = np.clip(T.g(R.nose, fs * 0.3) + T.g2((0, R.brow[1] + fs * 0.35), (fs * 0.5, fs * 0.25)) + 0.6 * T.g(R.cheek + [0, fs * 0.1, 0], fs * 0.25), 0, 1)
    T.rough = S['rough'] - S['tzone'] * tz + 0.05 * n2
    pm = S['pores'] * (0.5 + 0.8 * tz) * (1 - lidm)
    T.ao = np.clip(mix(S.get('aomin', 0.35), 1.0, ao), 0, 1); T.sss = np.full(T.n, S['sss']) * np.ones(T.n); T.spec = 0.75 + 0.25 * tz
    import donor
    if S['real'] and donor.have():
        # relief, mottling and sheen of real skin, laid over the face by its landmarks
        Dn = donor.onto(face, T.P); tr = Dn['trust'] * (1 - lidm) * (1 - isE * (1 - sstep(1.2, 1.9, ek)))
        mic = donor.triplanar(T.P, T.N, S['micro'] * k)
        fine = mix(mic * 0.8, Dn['fine'], tr); T.real = Dn
        rel = fine * pm * S['real']
        T.h += (rel * 0.00007 + Dn['mid'] * tr * 0.00007 * S['real'] + Dn['age'] * tr * 0.00016 * S['age']) * k
        cav = np.clip(-fine - 0.3, 0, 2.5) * np.minimum(pm, 1.5)
        T.mul(1 - 0.018 * cav); T.mul(1 + 0.022 * Dn['tone'] * tr * S['realtone'])
        T.mul(1 - 0.03 * np.clip(-Dn['age'], 0, 2.5) * tr * S['age'])
        T.tint(S['blush'], np.clip(Dn['red'], 0, 3) * 0.05 * tr * S['realtone'])
        T.rough = T.rough + 0.035 * Dn['rough'] * tr + 0.03 * cav
        T.spec = T.spec * (1 - 0.18 * cav); T.ao = T.ao * (1 - 0.03 * cav)
    else:
        pc = T.cells(S['poref'] / k, 3); pore = sstep(0.35, 0.05, pc[:, 0]) * (pc[:, 2] > 0.35)
        T.h -= pore * 0.00012 * k * pm; T.h += n3 * 0.00008 * k * S['pores']; T.mul(1 - 0.03 * pore * pm)
        T.spec = T.spec * (1 - 0.4 * pore * np.minimum(pm, 1))
    for f in face.paints: f(T)
    # nostrils
    if 'nos' in H.lm: T.tint(S['nostril'], sstep(1.5, 0.6, np.linalg.norm((T.Q - H.lm['nos']) / (A([1, 0.8, 1.3]) * S['nosr']), axis=1)) * S.get('nosw', 0.9) * (sstep(0.3, -0.3, T.N[:, 1]) if S.get('nosdown') else 1))
    # lips
    isM = T['isM']; lf = T['lf']; am = np.abs(T['ms'])
    lip = isM * sstep(S['lipsoft'][0], S['lipsoft'][1], lf + 0.04 * n3) * (1 - sstep(S.get('lipend', 0.7), 0.98, am))
    lc = hexc(S['lip'])
    T.tint(lc, lip * S['lipw'] * mix(1.0, S['uplip'], sstep(-0.5, 0.5, T['mside'])))
    T.mul(lc / max(lc.max(), 1e-3) * 0.75 + 0.1, lip * sstep(0.45, 0.0, lf) * S['lipdark'])
    T.mul(1 + 0.06 * lip * np.exp(-((lf - 0.45) / 0.2) ** 2) * (T['mside'] < 0))
    T.shade_seam = isM * sstep(0.16, 0.0, lf)
    T.tint(lc * [0.35, 0.22, 0.22], T.shade_seam * 0.7)
    ll = np.sin(T.P[:, 0] / U * 70 + 4 * T.noise(200 / k, 1, 6)) * 0.5 + 0.5
    T.h = T.h * (1 - lip) - lip * ll ** 3 * 0.00012 * k * S['liplines']
    T.rough = mix(T.rough, S['liprough'] + 0.08 * ll, lip); T.spec = mix(T.spec, 1.0, lip)
    T.lip = lip
    # brows
    if face.brow is not None:
        b = face.brow; C = b['C']; w = b['w']
        sel = np.where((np.abs(T.y - C[:, 1].mean()) < w * 8 + 0.01 * k) & (T.x < C[:, 0].max() + w * 4) & (T.z > C[:, 2].min() - 0.02 * k))[0]
        if len(sel):
            d, s = near_line(T.Q[sel, :2], C[:, :2]); hw = w * np.interp(s, [0, 0.3, 1], b['taper'])
            nt = b.get('neat', 0.0)
            body = np.zeros(T.n); body[sel] = sstep(hw * mix(1.25, 1.1, nt), hw * mix(0.35, 0.6, nt), d) * (mix(0.35, 0.5, nt) + mix(0.65, 0.5, nt) * sstep(0, 0.18, s))
            st = np.zeros(T.n); st[sel] = strokes(T.Q[sel, :2], b['hairs'], max(w * b.get('hw', 0.1), T.texel * 0.8))
            T.tint(b['col'], body * S['broww'] * b.get('fill', 0.6)); T.tint(b['col'], st * min(1, S['broww'] * 1.3))
            T.h += st * 0.0003 * k * (1 - 0.6 * nt); T.rough = mix(T.rough, 0.7, np.maximum(body, st)); T.spec *= 1 - 0.7 * np.maximum(body, st); T.sss *= 1 - 0.6 * body
    for f in face.over: f(T)
    # lid margins
    arc = np.sin(np.pi * np.clip(et, 0, 1))
    lt = S['linert'] * (0.5 + 0.9 * et) * (0.4 + 0.6 * arc ** 0.5)
    T.tint(S['liner'], isE * sstep(lt, lt * 0.35, ek) * sstep(-0.2, 0.4, up) * S['linerw'])
    T.tint(S['liner'], isE * sstep(0.25, 0.0, ek) * sstep(0.2, -0.4, up) * S['lowliner'] * (0.3 + 0.7 * et))
    wet = isE * sstep(0.04, -0.3, ek) * sstep(0.3, -0.3, up)
    T.tint(S['water'], wet * 0.8); T.rough = mix(T.rough, 0.15, wet)
    T.ao = T.ao * (1 - 0.5 * isE * sstep(0.1, -0.8, ek))
    wrinkles(T, face, S['wrinkle'])
    for f in face.last: f(T)


def wrinkles(T, face, amt):
    """Folds that appear with expression. Channel 0: raised brows. 1: frown and sneer. 2: smile and squint."""
    if not amt: return
    R, H = face.R, face.H; fs, er, U = R.fs, R.er, R.U; k = fs / 0.08; b = R.brow; ec, c = R.ec, R.c
    wob = T.noise(30 / k, 2, 11) * 0.004 * k
    # forehead
    y0 = b[1] + fs * 0.16; sp = fs * 0.13
    yy = (T.y - y0 + wob + 0.006 * k * np.cos(T.x / (fs * 0.5) * 2.5)) / sp
    zone = sstep(-0.6, 0.2, yy) * sstep(3.6, 2.6, yy) * sstep(fs * 0.75, fs * 0.4, T.x) * T.fz
    T.wr[:, 0] = -(np.cos(yy * TAU) * 0.5 + 0.5) ** 3 * zone * amt * np.clip(0.6 + T.noise(25 / k, 2, 12), 0.2, 1)
    # between the brows and across the nose
    gl, _ = T.line([(0.007 * k, b[1] - er * 0.6), (0.009 * k, b[1] + er * 0.2), (0.012 * k, b[1] + er * 1.0)], [0.0015 * k, 0.0022 * k, 0.001 * k])
    gl2, _ = T.line([(0.0, b[1] - er * 0.75), (0.008 * k, b[1] - er * 0.7), (0.013 * k, b[1] - er * 0.9)], 0.0018 * k)
    nb = mix(R.nose, A([0, 0, R.nose[2]]), 0.5)
    ny = (T.y - nb[1] + T.x * 0.5) / (0.006 * k)
    nz = T.g2((0.008 * k, nb[1]), (0.014 * k, 0.012 * k))
    T.wr[:, 1] = -np.clip(gl + gl2 * 0.8 + (np.cos(ny * TAU) * 0.5 + 0.5) ** 4 * nz * 0.8, 0, 1) * amt
    # smile folds, crow's feet, under the eyes
    ala = R.ala
    fl, _ = T.line([(ala[0] + 0.005 * k, ala[1] + 0.003 * k), (mix(ala[0], c[0], 0.7) + 0.010 * k, mix(ala[1], c[1], 0.55)), (c[0] + 0.013 * k, c[1] - 0.002 * k), (c[0] + 0.012 * k, c[1] - 0.018 * k)], [0.002 * k, 0.003 * k, 0.003 * k, 0.0015 * k])
    q = T.Q[:, :2] - [ec[0] + er * 1.0, ec[1]]; an = np.arctan2(q[:, 1], q[:, 0]); d = np.hypot(q[:, 0], q[:, 1]) / er
    crow = (np.cos(an * 16) * 0.5 + 0.5) ** 5 * sstep(0.3, 0.7, d) * sstep(1.9, 1.1, d) * sstep(1.1, 0.7, np.abs(an)) * T.fz
    q2 = (T.Q[:, :2] - ec[:2]) / [er * 1.35, er * 1.15]; d2 = np.hypot(q2[:, 0], q2[:, 1])
    bagl = np.exp(-((d2 - 1.15) / 0.07) ** 2) * sstep(-0.2, -0.6, q2[:, 1]) * T.fz
    T.wr[:, 2] = -np.clip(fl + crow * 0.7 + bagl * 0.7, 0, 1) * amt


def raster(m, uv, keys, W, H):
    cols = [m.v, m.n] + [m[k].reshape(len(m), -1) for k in keys]
    X = fp(np.concatenate(cols, 1)); C = X.shape[1]
    g = np.zeros((H, W, C), np.float32); tid = np.full((H, W), -1, np.int32)
    lib().raster(ptr(fp(uv)), ptr(X), C, ptr(ip(m.f)), len(m.f), W, H, ptr(g), ptr(tid))
    on = tid >= 0; G = g[on].astype(float); F = {}; c = 6
    for k, x in zip(keys, cols[2:]): F[k] = G[:, c] if x.shape[1] == 1 else G[:, c:c + x.shape[1]]; c += x.shape[1]
    return on, tid[on], G[:, :3], unit(G[:, 3:6]), F


def slopes(img, on):
    def s(ax):
        a, b = np.roll(img, -1, ax), np.roll(img, 1, ax); la, lb = np.roll(on, -1, ax), np.roll(on, 1, ax)
        a, b = np.where(la, a, img), np.where(lb, b, img); return (a - b) / np.maximum(la.astype(int) + lb, 1)
    return s(1), s(0)


def bleed(img, on):
    _, (iy, ix) = ndimage.distance_transform_edt(~on, return_indices=True); return img[iy, ix]


def shrink(img, n):
    from PIL import Image
    if img.shape[0] == n: return img
    return np.stack([np.asarray(Image.fromarray(img[..., i].astype(np.float32), 'F').resize((n, n), Image.LANCZOS)) for i in range(img.shape[2])], -1)


def bake_face(face, m, base, size=2048, small=1024, extra=()):
    """m: unwrapped outer skin with 'buv'. extra: [(mesh with buv, painter, density)] packed below the head.
    Writes the maps and returns their paths."""
    H = face.H; keys = ['isE', 'ek', 'eup', 'et', 'isM', 'lf', 'ms', 'mside', 'ao0', 'cav', 'onskin'] + [k for k in ('seam',) if k in m.a]
    lo, hi = m['buv'].min(0), m['buv'].max(0); ext = hi - lo; pad = 8 / size
    band = 0.16 if extra else 0.0
    sc2 = np.array([1 - 2 * pad, 1 - 2 * pad - band]) / ext; sc2 = np.minimum(sc2, sc2.min() * 1.6); sc = sc2.mean()
    uv = (m['buv'] - lo) * sc2 + pad
    m.a['uv1'] = uv; m.a['baked'] = np.ones(len(m))
    on, tid, P, N, F = raster(m, uv, keys, size, size)
    T = Paint(P, N, F, 1 / (sc * size) / 2.0, face)
    paint_skin(T, face, face.S)
    # tangent frames per triangle
    f = m.f; e1, e2 = m.v[f[:, 1]] - m.v[f[:, 0]], m.v[f[:, 2]] - m.v[f[:, 0]]; d1, d2 = uv[f[:, 1]] - uv[f[:, 0]], uv[f[:, 2]] - uv[f[:, 0]]
    det = d1[:, 0] * d2[:, 1] - d2[:, 0] * d1[:, 1]; det = np.where(np.abs(det) < 1e-14, 1e-14, det)
    Tu = (e1 * d2[:, 1:] - e2 * d1[:, 1:]) / det[:, None]; Tv = (e2 * d1[:, :1] - e1 * d1[:, :1]) / det[:, None]
    lu, lv = np.linalg.norm(Tu, axis=1) / size, np.linalg.norm(Tv, axis=1) / size
    med = np.median(lu[tid]); lu, lv = np.clip(lu, med * 0.4, med * 3), np.clip(lv, med * 0.4, med * 3)
    def img(x):
        o = np.zeros((size, size) + x.shape[1:], np.float32); o[on] = x; return o
    su, sv = slopes(img(T.h), on); su, sv = -su[on] / lu[tid], -sv[on] / lv[tid]
    # the sculpt's own relief, finer than the mesh
    w = F['onskin'] * (1 - T.lip); sel = w > 0.02
    sn = N.copy(); sn[sel] = H.clay.n(H.clay.proj(P[sel], it=3), 0.0008)
    dn = (sn - N * (sn * N).sum(1, keepdims=True)) * (w * sstep(0.7, 0.9, (sn * N).sum(1)))[:, None]
    su = su + (dn * unit(Tu[tid])).sum(1); sv = sv + (dn * unit(Tv[tid])).sum(1)
    l = np.hypot(su, sv); kk = np.minimum(1, 0.9 / np.maximum(l, 1e-9))
    col = img(np.clip(T.col, 0, 1)); nrm = img(np.stack([su * kk * 0.5 + 0.5, sv * kk * 0.5 + 0.5, np.clip(T.rough, 0, 1)], 1))
    msk = img(np.stack([np.clip(T.ao, 0, 1), np.clip(T.sss, 0, 1), np.clip(T.spec, 0, 1)], 1))
    wr = img(np.clip(0.5 + T.wr * 0.5, 0, 1))
    filled = on.copy()
    # vertex colours for the lowest tier
    def vcol(mesh, u, im, ok):
        px = np.clip((u * size).astype(int), 0, size - 1); mesh.a['col'] = im[px[:, 1], px[:, 0]].astype(float)
    x0 = pad
    for em, painter, dens in extra:
        elo, ehi = em['buv'].min(0), em['buv'].max(0); ee = ehi - elo; s2 = min(sc * dens, (band - 2 * pad) / ee[1])
        euv = (em['buv'] - elo) * s2 + [x0, 1 - band + pad]; x0 += ee[0] * s2 + 2 * pad
        em.a['uv1'] = euv; em.a['baked'] = np.ones(len(em))
        ek_ = [k for k in ('t', 'inner', 'ao') if k in em.a]
        on2, _, P2, N2, F2 = raster(em, euv, ek_, size, size)
        E = Paint(P2, N2, F2, 1 / (s2 * size), face); E.col = np.tile(hexc(face.S.get('col', SKIN['col'])), (E.n, 1)); E.rough[:] = face.S.get('rough', 0.5); E.fz = np.ones(E.n)
        painter(E)
        col[on2] = np.clip(E.col, 0, 1); nrm[on2] = np.stack([np.full(E.n, 0.5), np.full(E.n, 0.5), E.rough], 1)
        msk[on2] = np.stack([E.ao, E.sss, E.spec], 1); wr[on2] = 0.5; filled |= on2
    _, (iy, ix) = ndimage.distance_transform_edt(~filled, return_indices=True)
    col, nrm, msk, wr = [q[iy, ix] for q in (col, nrm, msk, wr)]
    vcol(m, uv, col, filled)
    for em, _, _ in extra: vcol(em, em['uv1'], col, filled)
    face.maps = dict(c=col, n=nrm, m=msk, w=wr)
    path = base if os.path.isabs(base) else os.path.join(GAME, base); rel = base.replace(WORK + '/wip', 'wip')
    out = {}
    for k, im, n, q in (('c', col, size, 88), ('n', nrm, size, 86), ('m', msk, 512, 88), ('w', wr, small, 90)):
        save(f'{path}_{k}.webp', shrink(im, n), q); out[k] = f'{rel}_{k}.webp'
    if size > small:
        for k, im, n in (('c', col, small), ('n', nrm, 512)): save(f'{path}_{k}1.webp', shrink(im, n), 86); out[k + '1'] = f'{rel}_{k}1.webp'
    return out
