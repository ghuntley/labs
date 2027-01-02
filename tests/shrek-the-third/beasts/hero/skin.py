"""Skin for hero faces: colour zones, mottling, creases, region roughness, cavity and micro-detail strength,
painted per texel from the landmarks of a FaceParts. Everything is in head-local units."""
import math
import numpy as np
from scipy.spatial import cKDTree
from kit import *
from head import falloff, D

# Defaults by kind of skin. Tints multiply the base colour.
HUMAN = dict(kind='human', fore=(1.02, 1.02, 0.97), mid=(1.02, 0.97, 0.96), low=(0.98, 0.99, 1.02), zone=1.0,
             red=(1.03, 0.95, 0.94), mel=(0.96, 0.95, 0.94), var=1.0, under=(0.94, 0.92, 0.97),
             age=0.15, pores=1.0, freckle=0.0, freckleC=(0.72, 0.55, 0.45), moles=0, spots=0.0, stubble=0.0,
             shine=1.0, crease=1.0, cav=1.0, relief=1.0, seed=1, wet=1.0)
OGRE = dict(HUMAN, kind='ogre', fore=(1.03, 1.03, 0.96), mid=(1.03, 0.98, 0.95), low=(0.97, 0.99, 1.0),
            red=(1.05, 0.96, 0.94), mel=(0.94, 0.96, 0.92), var=1.3, under=(0.94, 0.93, 0.92), age=0.5, pores=1.2, spots=0.5, crease=1.1)


def tint(t, f, w):
    w = np.clip(w, 0, 1)[:, None]; t.col = t.col * (1 + (np.asarray(f, float) - 1) * w)


def line_d(Q, pts, n=48):
    """Distance from 2D points to a polyline, with the parameter along it and the signed side."""
    C = curve(np.asarray(pts, float), n); d, i = cKDTree(C).query(Q)
    T = norm(np.gradient(C, axis=0))[i]; r = Q - C[i]
    return d, i / (n - 1), np.sign(T[:, 0] * r[:, 1] - T[:, 1] * r[:, 0])


def groove(d, w):
    """Crease profile: a narrow valley with soft shoulders. Returns 0..1 depth."""
    return np.exp(-(d / w) ** 2)


class Face:
    """Landmarks of one face in head space, mirrored to +x."""

    def __init__(self, fp):
        h, r = fp.h, fp.r; I = getattr(fp, 'I', None); p = I['p'] if I else {}
        self.fp, self.h, self.r = fp, h, r
        self.fs, self.er, self.U = r.fs, r.er, r.U
        self.eye, self.mouth, self.corner, self.nose, self.cheek, self.brow = r.ec, r.mc, r.corner, A(r.nose), A(r.cheek), A(r.brow)
        self.mw = h.M['w']; self.lipu, self.lipl = h.M['lip_u'], h.M['lip_l']
        k = self.k = self.fs / 0.08           # 1 for a canonical human head
        V = h.m.v
        if I:
            self.nos = A(I['nos']); self.nw = p['nw']; self.nt = p['ntip']; self.chin = I['chin']; self.crown = I['crown']; self.W = I['W']; self.fold = p['fold']
        else:
            L = fp.S.get('marks', {})
            self.nos = A(L.get('nos', self.nose + A(0.012, -0.012, -0.012) * k)); self.nw = L.get('nw', 0.02 * k); self.nt = L.get('nt', 0.012 * k)
            self.chin = L.get('chin', self.mouth[1] - 0.05 * k); self.crown = L.get('crown', V[:, 1].max()); self.W = L.get('W', 0.075 * k); self.fold = L.get('fold', 0.5)
        self.ny = self.nos[1] + self.nt * 0.6
        c, R = h.eye_frame(1); E = h.E
        self.cin = c + R @ h.sph(*[x[0] for x in h.lid_angles(np.array([0.]), True)[:2]], self.er)
        self.cout = c + R @ h.sph(*[x[0] for x in h.lid_angles(np.array([1.]), True)[:2]], self.er)
        self.zc = self.eye[2] - self.fs * 0.9


def prepare(fp):
    """Per-vertex coordinates and measurements the painter and the shader read."""
    h, m, r = fp.h, fp.m, fp.r; a = m.a; V = m.v; n = len(V); F = Face(fp)
    isM, isE, bag = a['feat'] == 1, a['feat'] == 2, a['bag'] > 0
    # lip coordinate: 0 on the lip line, 1 on the border, growing outward
    lf = np.full(n, 3.0); nl = h.n_lip; lipf = [0.0, 0.18, 0.42, 0.7, 1.0] if nl == 5 else [0.0, 0.4, 1.0]
    for i, ids in enumerate(h.mouth_rings): lf[ids] = lipf[i] if i < nl else 1.0 + 2.0 * (i - nl + 1) / (len(h.mouth_rings) - nl + 1)
    lf[bag] = -0.3 * a['bag'][bag]
    a['lipf'] = lf
    a['msx'] = np.where(isM, a['ms'], np.clip(V[:, 0] / F.mw, -1.5, 1.5)); a['msd'] = np.where(isM, a['mside'], np.where(r.jaw > 0.5, -1.0, 1.0))
    a['ekk'] = np.where(isE, a['ek'], 2.2); a['eupx'] = np.where(isE, a['eup'], 0.0); a['etx'] = np.where(isE, a['et'], 0.5)
    # away from lids and lips the sculpt itself tells where creases lie
    cw = np.where(isE, sstep(1.2, 2.0, a['ek']), 1.0); cw = np.where(isM, sstep(1.5, 3.0, lf), cw); cw[bag] = 0
    a['clayw'] = cw
    # curvature: how tightly the surface bends, for scattering
    G = adjacency(m); deg = np.maximum(np.asarray(G.sum(1)).ravel(), 1)
    # 1/radius, positive when convex: sum over edges of (dn . dp) / (dp . dp)
    e = np.vstack([m.f[:, [0, 1]], m.f[:, [1, 2]], m.f[:, [2, 0]]]); dp = V[e[:, 1]] - V[e[:, 0]]; dn = m.n[e[:, 1]] - m.n[e[:, 0]]
    ce = (dn * dp).sum(1) / np.maximum((dp * dp).sum(1), 1e-12); curv = np.zeros(n); cnt = np.zeros(n)
    for j in (0, 1): np.add.at(curv, e[:, j], ce); np.add.at(cnt, e[:, j], 1)
    curv /= np.maximum(cnt, 1)
    curv = m.smoothed(8, 0.6, 0, None, np.clip(curv, -100 / F.k, 200 / F.k))
    a['curv'] = np.where(bag, 0.0, np.clip(0.3 + curv * 0.012 * F.k, 0.15, 1.0))
    # transmission: thin flesh lets light through
    Q = V * A(1, 1, 1); Q[:, 0] = np.abs(Q[:, 0])
    wing = falloff(Q, F.nos + A(F.nw * 0.3, F.nt * 0.5, 0), F.nt * 2.2)
    tr = fp.S.get('trans', 0.12) + 0.45 * wing + 0.25 * np.where(isE, 1 - sstep(0.5, 1.3, a['ek']), 0) + 0.15 * (lf < 1.2)
    if 'p1' not in a: a['p1'] = np.where(bag, 0.0, np.clip(tr, 0, 1))
    return F


def painter(fp, F, extra):
    S, h = fp.S, fp.h
    K = D(OGRE if S.get('kind') == 'ogre' else HUMAN, S.get('look', {}))
    fs, er, k, U = F.fs, F.er, F.k, F.U
    sd = int(K['seed']) * 7
    base = rgb(S['col']); mm = 0.001 * k          # one canonical millimetre
    ex, ey = F.eye[0], F.eye[1]; my, mw, ny, nw = F.mouth[1], F.mw, F.ny, F.nw
    by = F.brow[1]; age = K['age']
    rng = np.random.default_rng(sd)
    # nasolabial fold, tear trough, mentolabial crease
    fold = [(nw * 1.05 + 2 * mm, ny + 3 * mm), (lerp(nw, mw, 0.6) + 9 * mm, lerp(ny, my, 0.5)), (mw + 11 * mm, my - 2 * mm), (mw + 10 * mm, my - 14 * mm)]
    trough = [(F.cin[0] + 1 * mm, F.cin[1] - 3 * mm), (ex - er * 0.5, ey - er * 1.05), (ex + er * 0.1, ey - er * 1.3)]
    brow_tree = None
    if hasattr(fp, 'browline'):
        bl = curve(fp.browline, 80); brow_tree = cKDTree(bl)
    ybot = h.m.v[h.bottom, 1].mean()
    moles = [A(x, y) for x, y in (K['moles'] if isinstance(K['moles'], (list, tuple)) else [])]
    if isinstance(K['moles'], int):
        for _ in range(K['moles']): moles.append(A(rng.choice([-1, 1]) * rng.uniform(0.3, 0.8) * F.W, rng.uniform(my - 0.01 * k, ny + 0.01 * k)))

    def P(t):
        L = t['lp']; X = np.abs(L[:, 0]); Q = np.stack([X, L[:, 1], L[:, 2]], 1); y = L[:, 1]; q2 = Q[:, :2]
        lf, msx, msd, ek, eup, et = t['lipf'], t['msx'], t['msd'], t['ekk'], t['eupx'], t['etx']
        cav = t['cav']; inside = sstep(0.05, 0.3, cav); outside = 1 - inside
        front = sstep(F.zc - 0.2 * fs, F.zc + 0.25 * fs, L[:, 2])
        up_ = sstep(-0.3, 0.3, eup)
        # ---- cavity of the sculpt
        cw = np.clip(t['clayw'], 0, 1) * K['relief'] * front * sstep(F.chin - 0.1 * fs, F.chin + 0.15 * fs, y)
        V0 = t['v0'] if 'v0' in t.a else L
        cavity = np.ones(t.n); convex = np.zeros(t.n)
        sel = np.where(cw > 0.02)[0]
        if len(sel):
            Pc = h.clay.project(V0[sel], it=4, h=0.0008 * k); Nc = h.clay.n(Pc, 0.0015 * k); w = cw[sel]
            c1 = np.clip(h.clay.d(Pc + Nc * 3 * mm) / (3 * mm), 0, 1.5); c2 = np.clip(h.clay.d(Pc + Nc * 9 * mm) / (9 * mm), 0, 1.5)
            # only tight creases count; broad hollows are left to the vertex occlusion
            cv = 1 - 0.8 * np.clip(0.92 - c1, 0, 0.6) - 0.35 * np.clip(0.85 - c2, 0, 0.5)
            cavity[sel] = lerp(1.0, np.clip(cv, 0.45, 1), w)
            convex[sel] = sstep(1.02, 1.25, c2) * w
            convex[sel] = sstep(1.02, 1.25, c2) * w
        # ---- zones
        n1 = fbm(L, 2.2 / fs, 3, sd + 1); n2 = fbm(L, 9 / fs, 3, sd + 2); n3 = fbm(L, 32 / fs, 2, sd + 3)
        t.mul(1 + S['mottle'] * 0.6 * n1 + 0.012 * K['var'] * n2 + 0.010 * K['var'] * n3)
        if 'col2' in S: t.mix(S['col2'], np.clip(0.5 + n1, 0, 1) * S.get('col2A', 0.3))
        zf = sstep(ey, by + 0.25 * fs, y); zl = sstep(lerp(ny, my, 0.3), my - 0.2 * fs, y); zm = np.clip(1 - zf - zl, 0, 1)
        zk = K['zone'] * (0.4 + 0.6 * front) * sstep(F.chin - 0.5 * fs, F.chin, y)
        tint(t, K['fore'], zf * zk); tint(t, K['mid'], zm * zk); tint(t, K['low'], zl * zk * sstep(F.chin - 0.6 * fs, F.chin - 0.1 * fs, y))
        # uneven blood and pigment
        r1 = fbm(L, 7 / fs, 4, sd + 4); r2 = fbm(L, 4.5 / fs, 3, sd + 5)
        tint(t, K['red'], sstep(-0.05, 0.35, r1) * 0.7 * K['var'] * (0.5 + zm))
        tint(t, K['mel'], sstep(0.0, 0.4, r2) * 0.6 * K['var'])
        # ---- blood near the surface
        asym = 1 + 0.12 * np.sign(L[:, 0]) * (1 if sd % 2 else -1)
        bl = falloff(Q, F.cheek, fs * S.get('blushR', 0.42) * 1.1) * asym + falloff(Q, F.nose, fs * 0.28) * S.get('noseA', 0.8)
        bl = bl + 0.45 * falloff(Q, F.nos + A(nw * 0.4, F.nt * 0.5, 0), F.nt * 1.8) + 0.35 * falloff(Q, A(0, lerp(F.chin, my, 0.35), F.mouth[2]), fs * 0.3)
        bl = np.clip(bl * (0.95 + 0.3 * r1), 0, 1.2)
        t.mix(S['blush'], bl * S['blushA']); t.mask = np.clip(bl * 1.2, 0, 1)
        # ---- around the eyes
        qe = (q2 - A(ex, ey)) / er; de = np.hypot(qe[:, 0] / 1.25, qe[:, 1])
        so = falloff(Q, F.eye + A(0, er * 0.2, er * 0.5), A(er * 2.0, er * 1.6, er * 2.5))
        t.mix(S['shadow'], so * S['socketA'] * 0.8)
        tint(t, K['under'], np.exp(-((de - 1.15) / 0.35) ** 2) * sstep(0.1, -0.5, qe[:, 1]) * front)
        lidm = (1 - sstep(0.7, 1.6, ek))
        lo_ = S.get('lidLo', 0.4); t.mix(S['lid'], lidm * (lo_ + (1 - lo_) * up_) * S['lidA'])
        # ---- relief
        H = np.zeros(t.n); C = np.zeros(t.n)
        def cut(g, depth, dark=1.0):
            nonlocal H, C
            H = H - g * depth * mm; C = np.maximum(C, g * dark * min(1, depth * 1.2))
        cr = K['crease']
        # lid crease
        lc = groove(ek - 1.02, 0.16) * up_ * sstep(0.05, 0.3, et) * sstep(1.0, 0.85, et)
        cut(lc, 0.5 * cr, 0.9)
        # fine lines on and under the lids
        fine = np.sin(ek * 26 + n2 * 6) * 0.5 + 0.5
        H = H + (fine ** 3) * 0.06 * mm * (1 - sstep(1.0, 1.8, ek)) * (0.4 + age)
        d, u, _ = line_d(q2, trough); cut(groove(d, 2.2 * mm) * sstep(1.0, 0.5, u) * front, 0.35 * cr * (0.5 + age), 0.5)
        # nasolabial fold
        d, u, side = line_d(q2, fold); fk = min(1.3, 0.3 + F.fold * 0.8) * cr * (0.6 + 0.6 * age)
        env = sstep(0.0, 0.12, u) * sstep(1.0, 0.55, u) * front
        cut(groove(d, 3.2 * mm) * env, 0.5 * fk, 0.45)
        H = H + groove(d - 6 * mm, 5 * mm) * (side > 0) * env * 0.5 * mm * fk
        # under the lower lip
        ul = np.exp(-((y - (my - F.lipl - 6 * mm) + 0.25 * (X / mw) ** 2 * 8 * mm) / (3.5 * mm)) ** 2 - (X / (mw * 0.65)) ** 2) * front
        cut(ul, 0.5 * cr, 0.5)
        # mouth corners
        dc = np.linalg.norm((Q - F.corner) / A(1, 1.3, 2), axis=1); cut(groove(dc, 3.2 * mm) * outside, 0.5, 0.8)
        # philtrum
        ph_y = sstep(my + F.lipu * 0.8, my + F.lipu + 3 * mm, y) * sstep(F.nos[1] + 1 * mm, F.nos[1] - 4 * mm, y) * front
        px = (4.5 + 2.0 * sstep(F.nos[1], my, y)) * mm
        H = H + groove(X - px, 2.2 * mm) * ph_y * 0.45 * mm * cr; cut(groove(X, 2.5 * mm) * ph_y, 0.25 * cr, 0.3)
        # alar crease around the nostril wing
        wc = F.nos + A(nw * 0.35, F.nt * 0.65, -F.nt * 0.4); dw = np.linalg.norm((Q - wc) / A(1.0, 0.95, 1.3), axis=1) / (F.nt * 0.85)
        cut(groove(dw - 1.0, 0.2) * sstep(wc[2] + F.nt * 0.6, wc[2], L[:, 2]) * sstep(wc[0] - F.nt * 0.5, wc[0], X), 0.35 * cr, 0.5)
        # age: forehead, frown lines, crow's feet
        if age > 0.05:
            wob = fbm(L * A(0.3, 1, 1), 6 / fs, 2, sd + 8)
            for i in range(3):
                yy = by + (0.17 + i * 0.13) * fs + 0.03 * fs * np.cos(L[:, 0] / fs * 4 + i * 1.7) + wob * 0.02 * fs
                brk = sstep(-0.25, 0.15, fbm(L, 4 / fs, 2, sd + 20 + i))
                cut(groove(y - yy, 1.1 * mm) * sstep(0.62 * fs, 0.25 * fs, X) * front * brk, 0.45 * age * (1 - 0.2 * i), 0.6)
            for s_ in (1, -1):
                gx = s_ * (0.07 * fs + 0.02 * fs * (y - by) / (0.2 * fs))
                cut(groove(L[:, 0] - gx - wob * 2 * mm, 1.2 * mm) * groove(y - by - 0.02 * fs, 0.12 * fs) * front, 0.5 * age, 0.6)
            qc = q2 - F.cout[:2]; ang = np.arctan2(qc[:, 1], qc[:, 0]); rr = np.hypot(qc[:, 0], qc[:, 1])
            fan = np.maximum(np.sin(ang * 11 + wob * 3), 0) ** 8
            cut(fan * sstep(2 * mm, 7 * mm, rr) * sstep(er * 1.5, er * 0.7, rr) * sstep(1.2, 0.7, np.abs(ang)) * sstep(F.zc - 0.4 * fs, F.zc, L[:, 2]), 0.4 * age, 0.5)
        # broad unevenness of the flesh
        H = H + fbm(L, 10 / fs, 2, sd + 9) * 0.12 * mm * K['var'] * outside
        # ---- marks
        if K['freckle']:
            w = worley(L, 1 / (3.2 * mm), sd + 11); fm = falloff(Q, A(ex * 0.8, lerp(ey, ny, 0.6), F.cheek[2]), A(0.75 * fs, 0.32 * fs, 0.8 * fs))
            tint(t, K['freckleC'], (w[:, 2] > 0.5) * sstep(0.32, 0.1, w[:, 0] + n3 * 0.1) * fm * K['freckle'] * (0.5 + w[:, 2] * 0.5))
        if K['spots']:
            w = worley(L, 1 / (12 * mm), sd + 12); sp = (w[:, 2] > 0.82) * sstep(0.2, 0.04, w[:, 0]) * K['spots'] * (1 - falloff(Q, F.mouth, fs * 0.9))
            tint(t, K['mel'], sp * 1.5); H = H + sp * 0.2 * mm
        for mo in moles:
            dm = np.hypot(L[:, 0] - mo[0], y - mo[1]); g = sstep(1.3 * mm, 0.8 * mm, dm) * front
            tint(t, (0.55, 0.42, 0.36), g * 0.8); H = H + g * 0.3 * mm
        # ---- stubble
        stb = np.zeros(t.n)
        if K['stubble'] or S.get('stubble') is not None:
            amt = K['stubble'] or S.get('stubbleA', 0.3)
            if 'stubbleMask' in S: sm = S['stubbleMask'](Q, t)
            else:
                edge = lerp(lerp(ny, my, 0.25), ey - 0.45 * fs, sstep(mw * 0.6, F.W * 0.95, X)) + n2 * 4 * mm
                sm = sstep(edge + 6 * mm, edge - 8 * mm, y) * sstep(F.zc - 0.5 * fs, F.zc - 0.1 * fs, L[:, 2]) * sstep(F.chin - 0.55 * fs, F.chin - 0.2 * fs, y)
            sm = sm * sstep(1.1, 1.8, lf)
            w = worley(L, 1 / (1.3 * mm), sd + 13); dots = sstep(0.45, 0.15, w[:, 0]) * (w[:, 2] > 0.3)
            col = rgb(S['stubble']) if S.get('stubble') is not None else base * A(0.62, 0.62, 0.68)
            t.mix(col, sm * amt * (0.55 + 0.6 * dots)); stb = sm * amt; H = H + dots * sm * 0.08 * mm
        # ---- bed under the brows
        if brow_tree is not None and S.get('brow') is not None:
            d, i = brow_tree.query(Q); bw = fp.broww * np.interp(i / 79, [0, 0.3, 1], [0.9, 1.0, 0.45])
            t.mix(S['brow'], sstep(bw * 1.5, bw * 0.4, d + n3 * bw * 0.3) * S['browA'])
        # meet the body's plainer skin at the neck seam
        neck = sstep(ybot + 0.5 * fs, ybot + 0.05 * fs, y)
        t.col = lerp(t.col, base * (1 + 0.02 * n1)[:, None], (neck * 0.8)[:, None]); H = H * (1 - neck)
        t.h = t.h + H * fp.k
        for f in extra: f(t, Q, L)
        # ---- lips
        e0, e1 = S.get('lipEdge', (1.12, 0.82))
        lip = sstep(e0, e1, lf + n3 * 0.06) * sstep(1.02, 0.9, np.abs(msx))
        lipc = rgb(S['lip'])
        lines = fbm(np.stack([msx * 22, lf * 1.2 + msd * 3, msd], 1), 1.0, 1, sd + 14)
        lcol = lipc * (1 + 0.10 * lines)[:, None] * lerp(A(0.92, 0.82, 0.84), A(1.04, 1.0, 1.0), sstep(0.0, 0.6, lf)[:, None])
        t.mix(lcol, lip * S['lipA'])
        t.h = t.h + lip * lines * 0.16 * mm * fp.k + groove(lf - 1.05, 0.12) * (msd > 0) * sstep(0.9, 0.5, np.abs(msx)) * 0.25 * mm * fp.k
        # ---- roughness and pores by region
        tz = np.maximum.reduce([falloff(Q, F.nose, fs * 0.36), falloff(Q, A(0, lerp(ey, ny, 0.4), F.nose[2]), A(0.16, 0.4, 0.6) * fs),
                                falloff(Q, A(0, by + 0.28 * fs, F.brow[2]), A(0.5, 0.28, 0.6) * fs) * 0.8, falloff(Q, A(0, lerp(F.chin, my, 0.3), F.mouth[2]), fs * 0.25) * 0.6])
        cheekz = falloff(Q, F.cheek, fs * 0.5)
        rgh = t.rough - 0.10 * K['shine'] * tz + 0.04 * cheekz + 0.03 * n2 + 0.02 * n3 + 0.08 * stb - 0.03 * convex
        rgh = lerp(rgh, 0.42, lidm * 0.7)
        rgh = lerp(rgh, S.get('lipR', 0.38) + 0.04 * lines - 0.06 * sstep(0.35, 0.0, lf), lip)
        pore = 0.45 + 0.55 * np.maximum(tz, falloff(Q, lerp(F.cheek, F.nose, 0.35), fs * 0.4)) + 0.1 * n2
        pore = pore * K['pores'] * (1 - 0.8 * lidm) * (1 - lip) * (0.6 + 0.4 * front)
        # ---- lid margins
        marg = 1 - sstep(0.0, 0.22, ek)
        wet = (1 - sstep(-0.2, 0.03, ek)) * (1 - up_ * 0.6)
        t.mix(lerp(base, rgb('#c87a70'), 0.4), wet * 0.7)
        if S.get('liner') is not None:
            lw = S.get('linerW', 0.3)
            ln = (1 - sstep(lw * 0.3, lw, ek)) * sstep(-0.6, -0.1, ek)
            t.mix(S['liner'], ln * (S.get('linerLo', 0.35) + (1 - S.get('linerLo', 0.35)) * up_) * S['linerA'] * sstep(0.0, 0.15, et))
        else: t.mix(S['shadow'], marg * 0.5)
        rgh = lerp(rgh, 0.18, wet * K['wet'])
        # ---- cavity
        cavity = np.clip(cavity * (1 - 0.45 * np.clip(C, 0, 1)), 0, 1)
        cavity = lerp(np.ones(t.n), cavity, K['cav'])
        seam = (1 - sstep(0.0, 0.3, lf)) * outside
        t.mul(1 - 0.45 * seam * S.get('seamA', 1.0))
        tint(t, (0.84, 0.76, 0.74) if K['kind'] == 'human' else (0.84, 0.80, 0.74), (1 - cavity) * 0.7)
        # ---- inside the mouth
        t.mix(rgb(S['gum']) * 0.8, sstep(0.1, 0.4, cav)); t.mix(S['cavity'], sstep(0.4, 0.8, cav)); t.mask = t.mask * (1 - cav)
        t.rough = np.clip(lerp(lerp(rgh + 0.1 * (1 - cavity), S['rough'], neck), 0.45, sstep(0.2, 0.5, cav)), 0.08, 1)
        t.cavity = lerp(cavity, 0.3, inside); t.pore = lerp(np.clip(pore, 0, 1), 0.45, neck) * outside
        t.h = t.h * (1 - inside)
        if getattr(fp, 'wrinkles', None): t.wrinkle = fp.wrinkles(F, K, t, Q, L, front) * outside * fp.k
    return P


def body(col, col2=None, amt=1.0, rough=0.5, kind='human', scale=1.0, extra=(), **kw):
    """Skin for necks, arms and bodies, matching the face painter."""
    from surf import M
    K = D(OGRE if kind == 'ogre' else HUMAN, {})
    def f(t):
        s = 12 / scale; n1 = fbm(t.P, s, 3, 31); n2 = fbm(t.P, s * 5, 3, 32); r1 = fbm(t.P, s * 2.5, 3, 33)
        t.mul(1 + (0.04 * n1 + 0.02 * n2) * amt * K['var'])
        if col2 is not None: t.mix(col2, np.clip(0.5 + 0.8 * n1, 0, 1) * 0.3)
        tint(t, K['red'], sstep(0.0, 0.35, r1) * 0.5 * amt); tint(t, K['mel'], sstep(0.0, -0.35, r1) * 0.5 * amt)
        t.rough = t.rough + 0.05 * n2; t.cavity = np.ones(t.n); t.pore = np.full(t.n, 0.45 * min(1.3, K['pores']))
    kw.setdefault('p1', 0.12)
    return M('skin', col, rough, [f, *extra], **kw)


def ear(col, blush='#c06050', inner='#7a3a30', a=0.25, b=0.5, rough=0.5, **kw):
    def f(t):
        n = fbm(t.P, 60, 2, 41); t.mul(1 + 0.04 * n)
        t.mix(blush, a * (0.6 + 0.4 * t.get('t', 1.0)) + 0 * t.x); t.mix(inner, t['inner'] * b)
        t.mask = np.full(t.n, 0.8); t.cavity = 1 - 0.6 * t['inner']; t.pore = np.full(t.n, 0.3); t.rough = t.rough + 0.04 * n
    from surf import M
    return M('skin', col, rough, f, **kw)
