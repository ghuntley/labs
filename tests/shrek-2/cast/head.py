"""Heads with animation-ready topology: a wrapped grid fitted to a clay sculpt, with concentric
loops around the eyes and mouth, lids that ride on the eyeballs, rolled lips and a mouth bag.
Facial shapes are generated from the same landmarks for every character."""
import math
import numpy as np
from scipy.spatial import cKDTree
from scipy.interpolate import RBFInterpolator
from kit import *


class Chart:
    """Maps 2D chart coords (a across, b up; roughly metres) to rays leaving a spine inside the head.
    keys: list of (b, oy, oz, pitch_deg). R: nominal radius."""

    def __init__(self, clay, keys, R, spread=0.0, tmax=1.0, axis_tilt=0.0):
        self.clay, self.R, self.spread, self.tmax = clay, R, spread, tmax
        k = np.array(keys, float); self.b0, self.b1 = k[0, 0], k[-1, 0]
        self.bs = np.linspace(self.b0, self.b1, 400)
        from scipy.interpolate import PchipInterpolator
        self.tab = PchipInterpolator(k[:, 0], k[:, 1:], axis=0)(self.bs)
        self.amax = math.pi * R
        self._tree = None; self.front_tilt = None

    def ray(self, a, b):
        a = np.asarray(a, float); b = np.clip(np.asarray(b, float), self.b0, self.b1)
        oy, oz, pt = [np.interp(b, self.bs, self.tab[:, i]) for i in range(3)]
        th = a / self.R; pt = np.radians(pt)
        if self.front_tilt is not None:
            # downward tilt only under the chin; elsewhere rays stay level so they never cross
            w = np.clip(np.cos(th), 0, 1) ** 1.5; pt = np.where(pt < 0, pt * lerp(self.front_tilt, 1, w) + 0 * th, pt)
        cp = np.cos(pt)
        d = np.stack([np.sin(th) * cp, np.sin(pt) * np.ones_like(th), np.cos(th) * cp], -1)
        ox = self.spread * self.R * np.sin(th) * cp
        o = np.stack([ox, oy, oz], -1)
        return o, d

    def hit(self, a, b, clay=None):
        o, d = self.ray(a, b); sh = o.shape
        o2, d2 = o.reshape(-1, 3), d.reshape(-1, 3)
        t = (clay or self.clay).cast(o2, d2, self.tmax, mode=2)
        bad = t < 0
        if bad.any(): t[bad] = self.R * 0.5
        return (o2 + d2 * t[:, None]).reshape(sh)

    def inv(self, P):
        if self._tree is None:
            A_, B_ = np.meshgrid(np.linspace(-self.amax, self.amax, 361), np.linspace(self.b0, self.b1, 300))
            self._ab = np.stack([A_.ravel(), B_.ravel()], 1); self._tree = cKDTree(self.hit(self._ab[:, 0], self._ab[:, 1]))
        P = np.asarray(P, float).reshape(-1, 3)
        _, i = self._tree.query(P); ab = self._ab[i].copy()
        st = self.R * 0.02
        for _ in range(12):
            p0 = self.hit(ab[:, 0], ab[:, 1]); e = self.R * 0.004
            pa = (self.hit(ab[:, 0] + e, ab[:, 1]) - p0) / e; pb = (self.hit(ab[:, 0], ab[:, 1] + e) - p0) / e
            r = P - p0
            J = np.stack([pa, pb], 2)  # n,3,2
            JtJ = np.einsum('nki,nkj->nij', J, J) + np.eye(2) * 1e-3
            dx = np.linalg.solve(JtJ, np.einsum('nki,nk->ni', J, r)[..., None])[..., 0]
            ab += np.clip(dx, -st, st)
        return ab


def ring_mesh(rings, closed=True):
    """Faces connecting consecutive rings (each an index array of equal length)."""
    F = []
    for A_, B_ in zip(rings[:-1], rings[1:]):
        n = len(A_); m = n if closed else n - 1
        for i in range(m):
            j = (i + 1) % n
            F += [(A_[i], A_[j], B_[j]), (A_[i], B_[j], B_[i])]
    return F




def D(base, over):
    o = dict(base)
    for k, v in (over or {}).items():
        o[k] = D(o[k], v) if isinstance(v, dict) and isinstance(o.get(k), dict) else v
    return o


EYE = dict(c=(0.03, 0, 0.08), r=0.014, yaw=0.0, pitch=0.0, roll=0.0,
           w_in=52, w_out=58,      # half opening angles (deg) toward nose / temple
           up=24, lo=20,           # opening elevation of upper / lower lid (deg)
           up_pk=0.45, lo_pk=0.55, # where along the width each lid peaks (0 inner .. 1 outer)
           up_pw=0.8, lo_pw=0.8,   # fullness exponents
           tilt=0.0,               # outer corner raise (deg)
           cin=0.0,                # inner corner drop offset
           thick=0.16,             # lid thickness / r
           lid_up=38, lid_lo=26,   # angular extent of lid beyond the margin (deg)
           crease=0.5, bulge=1.0,
           reach=(1.9, 1.9, 1.7),  # socket blend reach in r (out, up, down)
           sink=0.0)
MOUTH = dict(y=-0.06, w=0.03, curve=0.0, curve2=0.0,  # corner lift, and mid shaping
             lip_u=0.008, lip_l=0.010, full_u=0.004, full_l=0.005, bow=0.15, taper_u=0.6, taper_l=0.7,
             roll=0.004, depth=0.05, gap=0.0004, reach=(1.45, 0.022, 0.026), open_h=0.03,
             pout=0.0, corner_in=0.002, z=None, wrap=1.0)


class Head:
    def __init__(self, clay, chart, eye, mouth, jaw, res=1.0, **kw):
        self.clay, self.chart = clay, chart
        self.E = D(EYE, eye); self.M = D(MOUTH, mouth); self.J = dict(jaw); self.kw = kw; self.res = res
        self.build()

    # ------------------------------------------------------------ layout
    def front(self, x, y):
        """Surface point seen from the front at (x, y)."""
        x, y = np.broadcast_arrays(np.asarray(x, float), np.asarray(y, float))
        z0 = self.kw.get('z0', 1.0)
        O = np.stack([x.ravel(), y.ravel(), np.full(x.size, z0)], 1)
        return self.clay.hit(O, np.tile([0, 0, -1.], (x.size, 1)), 3.0).reshape(x.shape + (3,))

    def mouth_line(self, s):
        """3D points of the closed lip line for s in [-1, 1]."""
        M = self.M; s = np.asarray(s, float)
        if 'path' in M:  # explicit half path from centre to corner
            P = curve(M['path'], 64); t = np.linspace(0, 1, 64)
            q = np.stack([np.interp(np.abs(s), t, P[:, i]) for i in range(3)], -1)
            q[..., 0] *= np.sign(s) + (s == 0)
            return self.clay.project(q.reshape(-1, 3)).reshape(q.shape)
        x = s * M['w']; y = M['y'] + M['curve'] * s ** 2 + M['curve2'] * np.sin(np.abs(s) * np.pi)
        return self.front(x, y)

    def eye_frame(self, side=1):
        E = self.E
        R = rotm(-E['pitch'], E['yaw'], E['roll'])
        c = A(E['c'])
        if side < 0:
            S = np.diag([-1., 1, 1]); return S @ c, S @ R
        return c, R

    def lid_angles(self, t, upper, st=None):
        """(az, el) in radians of the lid margin at t (0 inner .. 1 outer)."""
        E = self.E; st = st or {}
        t = np.asarray(t, float)
        az = np.radians(lerp(-E['w_in'], E['w_out'], t))
        base = np.radians(E['tilt']) * (t - 0.5) * 1.0 + np.radians(E['cin']) * (1 - t) ** 2
        def arc(pk, pw):
            u = np.where(t < pk, 0.5 * t / pk, 0.5 + 0.5 * (t - pk) / (1 - pk))
            return np.maximum(np.sin(np.pi * np.clip(u, 0, 1)), 0) ** pw
        up = np.radians(E['up']) * arc(E['up_pk'], E['up_pw']); lo = -np.radians(E['lo']) * arc(E['lo_pk'], E['lo_pw'])
        return az, base, up, lo

    @staticmethod
    def sph(az, el, r):
        az, el, r = np.broadcast_arrays(az, el, r)
        return np.stack([np.sin(az) * np.cos(el) * r, np.sin(el) * r, np.cos(az) * np.cos(el) * r], -1)

    def build(self):
        ch, E, M, kw = self.chart, self.E, self.M, self.kw
        q = self.res
        n = lambda k: max(2, int(round(k * q / 2)) * 2)
        # ---- landmarks in chart space
        ec, eR = self.eye_frame(1); r = E['r']
        mc = self.mouth_line(np.array([0., 1.]))
        ro, ru, rd = [x * r for x in E['reach']]
        mw, mu, md = M['reach'][0], M['reach'][1], M['reach'][2]
        # eye block extents on the surface: probe around the eye in its frame
        def eprobe(dx, dy):
            p = ec + eR @ A(dx, dy, 0); d = eR[:, 2]
            t = self.clay.cast((p + d * 0.3)[None], -d[None], 0.6)[0]
            return p + d * (0.3 - t) if t > 0 else self.clay.project(p[None], it=12)[0]
        lm3 = np.array([eprobe(0, 0), eprobe(-ro * kw.get('e_in', 0.85), 0), eprobe(ro, 0), eprobe(0, ru), eprobe(0, -rd)])
        # mouth block extents
        mline = self.mouth_line(np.linspace(0, 1, 9))
        tdir = norm(mline[-1] - mline[-3]); upv = A(kw.get('mup', (0, 1, 0)))
        ext = (mw - 1) * M['w']
        mside = self.clay.project((mline[-1] + tdir * ext)[None], it=12)[0]
        mtop = self.clay.project((mline[0] + upv * mu)[None], it=12)[0]
        mbot = self.clay.project((mline[0] - upv * md)[None], it=12)[0]
        if kw.get('level') and hasattr(ch, 'level'): ch.level(mline, kw['level'] if kw['level'] is not True else 0.25)
        ab = ch.inv(np.vstack([lm3, mc, [mside, mtop, mbot]]))
        e_c, e_i, e_o, e_t, e_b, m_c, m_k, m_s, m_t, m_b = ab
        self.lm = ab
        # ---- template indices
        # columns (half): 0 centre .. nc back seam
        c_ei = n(kw.get('c_ei', 2)); c_ew = n(kw.get('c_ew', 10)); c_side = n(kw.get('c_side', 14))
        c_eo = c_ei + c_ew; nc = c_eo + c_side
        c_m = n(kw.get('c_m', 10))
        r_nk, r_ch, r_m, r_mid, r_e, r_top = n(kw.get('r_nk', 4)), n(kw.get('r_ch', 6)), n(kw.get('r_m', 8)), n(kw.get('r_mid', 8)), n(kw.get('r_e', 8)), n(kw.get('r_top', 12))
        j_m0 = r_nk + r_ch; j_m1 = j_m0 + r_m; j_e0 = j_m1 + r_mid; j_e1 = j_e0 + r_e; nr = j_e1 + r_top
        b_chin = ch.inv(self.clay.project(A(kw['chin'])[None], it=12))[0][1] if 'chin' in kw else lerp(ch.b0, m_b[1], 0.5)
        b_chin = min(b_chin, m_b[1] - 1e-3)
        rows_k = [(0, ch.b0), (r_nk, b_chin), (j_m0, m_b[1]), (j_m0 + r_m / 2, m_c[1]), (j_m1, m_t[1]), (j_e0, e_b[1]), (j_e0 + r_e / 2, e_c[1]), (j_e1, e_t[1]), (nr, ch.b1)]
        jj = np.arange(nr + 1.)
        rk = np.array(rows_k); assert np.all(np.diff(rk[:, 1]) > 0), rk
        brow = np.interp(jj, rk[:, 0], rk[:, 1])
        # column mapping at the eye rows and at the mouth rows
        a_side = kw.get('a_side', 0.5) * ch.amax
        def colmap(keys):
            k = np.array(keys + [(nc, ch.amax)]); assert np.all(np.diff(k[:, 1]) > 0), k
            return pchip([(a, b) for a, b in k], np.arange(nc + 1.))
        ii = np.arange(nc + 1.)
        ei_a = max(e_i[0], e_c[0] * 0.18)
        col_e = colmap([(0, 0), (c_ei, ei_a), (c_ei + c_ew / 2, e_c[0]), (c_eo, e_o[0])])
        col_m = colmap([(0, 0), (c_m, m_s[0])])
        col_u = colmap([(0, 0), (c_eo, max(e_o[0], min(a_side, e_o[0] * 1.1)))])
        GA = np.zeros((nr + 1, nc + 1)); GB = np.repeat(brow[:, None], nc + 1, 1)
        if 'col_u' in kw: col_u = colmap([(0, 0), (c_eo, kw['col_u'] * ch.amax)])
        for j in range(nr + 1):
            if j > j_m1: GA[j] = lerp(lerp(col_m, col_e, float(sstep(j_m1, j_e0, j))), col_u, float(sstep(j_e1, nr, j)))
            else: GA[j] = lerp(col_u, col_m, float(sstep(0, j_m0, j)))
        # full grid, columns -nc..nc-1 (wrap at back)
        cols = np.arange(-nc, nc)
        FA = np.where(cols < 0, -1, 1)[None] * GA[:, np.abs(cols)]
        FB = GB[:, np.abs(cols)]
        # optional custom warp of chart rows away from the face (e.g. raise rows at the back)
        if 'warp' in kw: FA, FB = kw['warp'](FA, FB, self)
        NC = len(cols)
        P = ch.hit(FA, FB)
        idx = np.arange((nr + 1) * NC).reshape(nr + 1, NC)
        ci = lambda i: (i + nc) % NC
        # blocks: (i0, i1, j0, j1)
        blocks = {'mouth': (-c_m, c_m, j_m0, j_m1), 'eyeL': (c_ei, c_eo, j_e0, j_e1), 'eyeR': (-c_eo, -c_ei, j_e0, j_e1)}
        hole = np.zeros((nr, NC), bool)
        for (i0, i1, j0, j1) in blocks.values():
            for i in range(i0, i1): hole[j0:j1, ci(i)] = True
        F = []
        for j in range(nr):
            for i in range(NC):
                if hole[j, i]: continue
                a, b, c, d = idx[j, i], idx[j, (i + 1) % NC], idx[j + 1, (i + 1) % NC], idx[j + 1, i]
                F += [(a, b, c), (a, c, d)]
        self.V = [P.reshape(-1, 3)]; self.nv = len(self.V[0]); self.F = F
        self.attrs = {'ab': [(np.arange(self.nv), np.stack([FA.ravel(), FB.ravel()], 1))]}
        # top cap
        top = P[-1].mean(0); o, d = ch.ray(np.zeros(1), np.full(1, ch.b1)); tp = ch.hit(np.zeros(1), np.full(1, ch.b1))
        t_i = self.addv(tp, ab=[[0, ch.b1]])[0]
        for i in range(NC): self.F.append((idx[nr, i], idx[nr, (i + 1) % NC], t_i))
        self.grid_idx = idx; self.base_n = self.nv

        def loop(i0, i1, j0, j1):
            """Boundary loop starting at mid-right going up (counter-clockwise seen from front)."""
            jm = (j0 + j1) // 2; L = []
            L += [(i1, j) for j in range(jm, j1)]; L += [(i, j1) for i in range(i1, i0, -1)]
            L += [(i0, j) for j in range(j1, j0, -1)]; L += [(i, j0) for i in range(i0, i1)]; L += [(i1, j) for j in range(j0, jm)]
            return np.array([idx[j, ci(i)] for i, j in L]), (i1 - i0, j1 - j0)
        Vall = lambda: np.vstack(self.V)
        self.Vall = Vall
        L, (bw, bh) = loop(*blocks['mouth']); self.build_mouth(L, bw, bh)
        if E.get('wrap'):
            for nm, sd in (('eyeL', 1), ('eyeR', -1)):
                L, (bw, bh) = loop(*blocks[nm]); self.round_block(L, bw, bh, sd)
        L, (bw, bh) = loop(*blocks['eyeL']); self.build_eye(L, bw, bh, 1)
        L, (bw, bh) = loop(*blocks['eyeR']); self.build_eye(L, bw, bh, -1)
        self.finish()

    def addv(self, P, **at):
        P = np.asarray(P, float).reshape(-1, 3); i = np.arange(self.nv, self.nv + len(P)); self.V.append(P); self.nv += len(P)
        for k, v in at.items():
            v = np.asarray(v, float)
            if v.ndim == 0 or (v.ndim == 1 and len(v) != len(P)) or (k in ('ab',) and v.ndim == 1): v = np.broadcast_to(v, (len(P),) + v.shape)
            self.attrs.setdefault(k, []).append((i, v))
        return i

    # ------------------------------------------------------------ loop parameter
    @staticmethod
    def loop_param(bw, bh):
        """For a loop starting mid-right going CCW: returns s in [-1,1] (along width), upper flag, and angle."""
        n = 2 * (bw + bh); k = np.arange(n)
        h = bh // 2
        # corners at k = h (top right), h+bw (top left), h+bw+bh (bottom left), h+2bw+bh (bottom right)
        # distribute: the width parameter runs so that side vertices crowd toward the corners
        per = np.zeros(n); 
        # rectangle coords
        x = np.zeros(n); y = np.zeros(n)
        for q in range(n):
            if q < h: x[q], y[q] = 1, q / h
            elif q < h + bw: x[q], y[q] = 1 - 2 * (q - h) / bw, 1
            elif q < h + bw + bh: x[q], y[q] = -1, 1 - 2 * (q - h - bw) / bh
            elif q < h + 2 * bw + bh: x[q], y[q] = -1 + 2 * (q - h - bw - bh) / bw, -1
            else: x[q], y[q] = 1, -1 + (q - h - 2 * bw - bh) / h
        return x, y

    def loop_s(self, bw, bh, side_share=0.25):
        """Arc parameter u in [0,1): 0 at right corner, 0.25 top, 0.5 left corner, 0.75 bottom."""
        h = bh // 2; n = 2 * (bw + bh); half = bw + bh
        # positions along the upper half from right corner to left corner
        seg = np.concatenate([np.full(h, side_share * bw / max(bh, 1) * 1.0), np.full(bw, 1.0), np.full(h, side_share * bw / max(bh, 1))])
        c = np.concatenate([[0], np.cumsum(seg)]); c /= c[-1]
        u = np.concatenate([c[:-1] * 0.5, 0.5 + c[:-1] * 0.5])
        return u

    # ------------------------------------------------------------ mouth
    def build_mouth(self, L, bw, bh):
        M, ch = self.M, self.chart
        V = self.Vall(); B = V[L]
        u = self.loop_s(bw, bh, self.kw.get('m_share', 0.5))
        upper = u < 0.5
        # s: +1 at u=0, -1 at u=0.5 ; use a cosine-ish spacing so points spread evenly
        ph = np.where(upper, u * 2, (1 - u) * 2)  # 0..1 from +x corner to -x corner
        s = 1 - 2 * ph
        s = lerp(s, np.cos(ph * np.pi), 0.35)
        sg = np.where(upper, 1., -1.)
        corner = np.isclose(u, 0) | np.isclose(u, 0.5)
        sg_ = np.where(corner, 0., sg)
        C = self.mouth_line(s)
        # surface frame along the line
        e = 0.02
        T = norm(self.mouth_line(np.clip(s + e, -1, 1)) - self.mouth_line(np.clip(s - e, -1, 1)))
        Nn = self.clay.n(C, 0.002)
        upv = norm(np.cross(Nn, T))  # T along +x, N out => N x T = up
        self.mouth_frame = (C, T, Nn, upv, s, sg_)
        a_s = np.abs(s)
        # lip heights along s
        hu = M['lip_u'] * np.maximum(1 - a_s ** 2.2, 0) ** M['taper_u'] * (1 - M['bow'] * np.exp(-(s / 0.12) ** 2) + M['bow'] * 0.6 * np.exp(-((a_s - 0.25) / 0.15) ** 2))
        hl = M['lip_l'] * np.maximum(1 - a_s ** 2.0, 0) ** M['taper_l']
        h = np.where(upper, hu, hl) * (sg_ != 0)
        full = np.where(upper, M['full_u'], M['full_l']) * np.maximum(1 - a_s ** 2, 0) ** 0.7 * (sg_ != 0)
        outdir = upv * sg_[:, None]
        # at corners go sideways
        cdir = T * np.sign(s)[:, None]
        nrng = max(4, int(round(self.kw.get('m_rings', 7) * self.res)))
        # ring fractions: first rings cover the lip
        lipf = [0.0, 0.18, 0.42, 0.7, 1.0] if self.res > 0.7 else [0.0, 0.4, 1.0]
        outer = max(3, nrng - 2)
        rings = []
        # lip outer edge on surface
        def on(P): return self.clay.project(P, it=10)
        edge = on(C + outdir * h[:, None] + cdir * (M['corner_in'] * 0.5) * (sg_ == 0)[:, None])
        lip_rings = []
        fan = M.get('fan', 0.0)
        if fan:
            # open the collapsed rings at the corners into a small fan
            cw_ = sstep(0.55, 1.0, a_s)
            fdir = norm(outdir * (1 - 0.5 * cw_)[:, None] + cdir * cw_[:, None])
            fo_ = (fdir * (fan * cw_)[:, None])
            edge = on(C + outdir * h[:, None] + fo_)
            sink_ = (fan * 0.3 * sstep(0.8, 1.0, a_s))[:, None]
        for f in lipf:
            base = on(C + outdir * (h * f)[:, None] + (fo_ * f if fan else 0)) if f > 0 else C.copy()
            bulge = np.interp(f, [0, 0.18, 0.42, 0.7, 1.0], M.get('prof', [0.0, 0.75, 1.0, 0.7, 0.12]))
            nn = self.clay.n(base, 0.002)
            p = base + nn * (full * bulge)[:, None]
            if f == 0: p = C - Nn * (M['roll'] * 0.45 * ((1 - 0.6 * cw_)[:, None] if fan else 1)) + outdir * M['gap']
            if fan: p = p - Nn * sink_ * (1 - f)
            lip_rings.append(p)
        # outer rings from lip edge to boundary, interpolated in chart space
        out_rings = []
        eab = ch.inv(edge); bab = self.attrs['ab'][0][1][L]
        cab = ch.inv(C)
        # even out the boundary correspondence: aim first along the perpendicular, later at the boundary vertex
        oab = eab - cab
        if not fan: oab[sg_ == 0] = (cab - ch.inv(self.mouth_line(s * 0.9)))[sg_ == 0] * 0.5
        odir = oab / np.maximum(np.linalg.norm(oab, axis=1, keepdims=True), 1e-9)
        span = np.linalg.norm(bab - eab, axis=1, keepdims=True)
        mid = eab + odir * span * 0.45
        if fan:
            d3 = norm(edge - C); sp3 = np.linalg.norm(B - edge, axis=1, keepdims=True)
            d3 = norm(lerp(d3, norm(B - edge), 0.4)); mid3 = edge + d3 * sp3 * 0.5
        for k in range(1, outer):
            t = (k / outer) ** 1.2
            if fan: out_rings.append(on((1 - t) ** 2 * edge + 2 * (1 - t) * t * mid3 + t * t * B)); continue
            q2 = (1 - t) ** 2 * eab + 2 * (1 - t) * t * mid + t * t * bab
            out_rings.append(ch.hit(q2[:, 0], q2[:, 1]))
        if M.get('blend'):
            # carry the fullness of the lips out into the surrounding skin so they grow from the face
            e0 = M.get('prof', [0, 0, 0, 0, 0.12])[-1]
            for k in range(len(out_rings)):
                t = ((k + 1) / outer) ** 1.2; fall = max(0.0, 1 - t / M['blend']) ** 2
                if fall > 0: out_rings[k] = out_rings[k] + self.clay.n(out_rings[k], 0.003) * (full * e0 * fall)[:, None]
        allr = lip_rings + out_rings; self.n_lip = len(lip_rings)
        ids = []
        nl = len(lip_rings)
        for k, p in enumerate(allr):
            lipw = np.full(len(p), float(np.interp(lipf[k], [0, 0.7, 1.0], [1, 0.9, 0.25])) if k < nl else 0.0) * np.clip(1.15 - a_s ** 4, 0, 1)
            ringf = k / len(allr)
            ids.append(self.addv(p, lip=lipw, mring=np.full(len(p), 1 - ringf), ms=s, mside=sg_, jawc=np.where(sg_ < 0, 1.0, np.where(sg_ > 0, 0.0, 0.5)), feat=np.full(len(p), 1.0)))
        rr = ids + [L]
        # faces: rings go outward; loop is CCW; outward surface => (inner_i, outer_i, outer_j)
        for A_, B_ in zip(rr[:-1], rr[1:]): self.F += ring_mesh([B_, A_])
        self.mouth_rings = ids; self.mouth_L = L
        # ---- inside: roll and bag
        cen = self.mouth_line(np.array([0.]))[0]
        inward = norm(M.get('inward', (0, 0, -1)))
        mup = norm(np.cross(inward * -1, A(1, 0, 0)))
        dep, oh = M['depth'], M['open_h']
        bagc = cen + inward * dep * 0.55
        inner = []
        # roll ring
        r1 = C - Nn * M['roll'] * 1.3 + inward * M['roll'] * 0.6 + outdir * (M['roll'] * 0.6 + M['gap'])
        specs = [(r1, 0.3)]
        width = M['w']
        for k, (dd, hh, ww) in enumerate([(0.22, 0.55, 1.0), (0.5, 1.0, 0.95), (0.8, 0.9, 0.75), (1.0, 0.45, 0.4)]):
            # bag cross-section
            ang = (1 - s) / 2 * np.pi
            xs = np.cos(ang) * width * ww * M.get('bagw', 1.0)
            ys = np.sin(ang) * oh * hh * np.where(upper, 0.8, 1.0) * sg
            c0 = cen + inward * dep * dd
            # follow the mouth curvature near the front
            follow = (C - cen) - np.outer((C - cen) @ A(1, 0, 0), A(1, 0, 0))
            p = c0 + np.outer(xs, A(1, 0, 0)) + np.outer(ys, mup) + follow * (1 - dd) ** 1.5 * 0.9
            if 'path' in M: p = lerp(r1 + inward * dep * dd * 0.3 + outdir * oh * hh * 0.5, p, min(1, dd * 1.6))
            if fan:
                # keep the bag inside the skin
                O_ = p - inward * 0.3; tt_ = self.clay.cast(O_, np.tile(inward, (len(p), 1)), 0.6)
                push = np.where(tt_ > 0, np.maximum(tt_ - 0.3 + 0.006, 0), 0); p = p + inward * push[:, None]
            specs.append((p, 1.0))
        pid = ids[0]; self.bag = []
        for k, (p, dk) in enumerate(specs):
            i = self.addv(p, lip=np.full(len(p), 0.6 if k == 0 else 0.0), cav=np.full(len(p), 0.35 if k == 0 else min(1, 0.5 + k * 0.25)), ms=s, mside=sg_,
                          jawc=np.where(sg_ < 0, 1.0, np.where(sg_ > 0, 0.0, 0.5)), feat=np.full(len(p), 1.0), mring=np.ones(len(p)), bag=np.full(len(p), float(k + 1)))
            self.F += ring_mesh([pid, i]); pid = i; self.bag.append(i)
        end = self.addv((cen + inward * dep * 1.08)[None], cav=[1.0], jawc=[0.5], feat=[1.0], mring=[1.0], bag=[6.0])[0]
        for q in range(len(pid)): self.F.append((pid[q], pid[(q + 1) % len(pid)], end))
        self.mouth_c = cen; self.mouth_in = inward; self.mouth_up = mup

    # ------------------------------------------------------------ eye
    def build_eye(self, L, bw, bh, side):
        E = self.E; r = E['r']
        c, R = self.eye_frame(side)
        V = self.Vall()
        if side < 0:
            # mirror loop so that it starts at the outer corner and runs over the top
            n = len(L); L = L[(n // 2 - np.arange(n)) % n]
        B = V[L]
        u = self.loop_s(bw, bh, self.kw.get('e_share', 0.8))
        upper = u < 0.5
        ph = np.where(upper, u * 2, (1 - u) * 2)       # 0 outer .. 1 inner
        t = 1 - ph
        t = lerp(t, 0.5 - 0.5 * np.cos(t * np.pi), 0.5)
        az, base, up, lo = self.lid_angles(t, upper)
        corner = np.isclose(u, 0) | np.isclose(u, 0.5)
        sg = np.where(corner, 0., np.where(upper, 1., -1.))
        el = base + np.where(upper, up, lo)
        W = lambda p: p @ R.T + c
        th = E['thick'] * r
        ext = np.radians(np.where(upper, E['lid_up'], E['lid_lo']))
        # angular outward direction in (az, el)
        mid_az = np.radians((E['w_out'] - E['w_in']) / 2)
        # lids extend mostly vertically; near corners sideways
        cw = np.abs(t - 0.5) * 2
        daz_dir = (t - 0.5) * 2
        def lid_pt(k, el_=el, scale=1.0):
            """k=0 at margin .. 1 at outer edge of lid."""
            fall = (1 - cw ** 3 * 0.6)
            de = sg * ext * k * fall
            da = daz_dir * np.radians(14) * k * (cw ** 2)
            return az + da, el_ + de
        rings = []; info = []
        # margin: inner edge sits on the ball, slightly tucked
        tuck = np.radians(4)
        th = th * np.where(upper, 1.0, E.get('low_th', 0.6)) * (1 - 0.5 * cw ** 4)
        rings.append(W(self.sph(az, el - sg * tuck, r * 0.985))); info.append((-1, 1.0))
        rings.append(W(self.sph(az, el, r + th * 0.25))); info.append((0, 1.0))
        a2, e2 = lid_pt(0.06); rings.append(W(self.sph(a2, e2 + sg * np.radians(1.5), r + th * 0.85))); info.append((0.06, 1.0))
        ks = [0.3, 0.6, 1.0] if self.res > 0.7 else [0.5, 1.0]
        if E.get('wrap'):
            self.wrap_lids(rings, info, (B - c) @ R, W, (rings[2] - c) @ R, t, sg, th, r)
            ks = []
        for k in ks:
            a2, e2 = lid_pt(k)
            rad = r + th * (1.0 + 0.5 * E['bulge'] * math.sin(math.pi * k) ) - th * E['crease'] * (k ** 3) * np.where(upper, 1.0, 0.0)
            rad = rad * np.ones_like(az) if np.ndim(rad) == 0 else rad
            rings.append(W(self.sph(a2, e2, rad))); info.append((k, 1.0))
        outer_lid = rings[-1]
        nout = 1 if E.get('wrap') else max(2, int(round(self.kw.get('e_rings', 4) * self.res)))
        # blend to boundary. Resample correspondence is by index; smooth the path.
        ch = self.chart; oab = ch.inv(outer_lid); bab = self.attrs['ab'][0][1][L]
        for k in range(1, nout):
            f = k / nout
            q2 = lerp(oab, bab, f); pr = ch.hit(q2[:, 0], q2[:, 1])
            p = lerp(lerp(outer_lid, B, f), pr, sstep(0.0, self.kw.get('e_blend', 0.8), f))
            # stay outside the eyeball
            d = p - c; l = np.linalg.norm(d, axis=1); mn = r + th * 0.9
            p = c + d * (np.maximum(l, mn) / l)[:, None]
            rings.append(p); info.append((1 + f, 1 - f))
        ids = []
        for p, (k, w) in zip(rings, info):
            loc = (p - c) @ R
            ids.append(self.addv(p, eside=np.full(len(p), float(side)), ek=np.full(len(p), k), ew=np.full(len(p), w), et=t, eup=sg, feat=np.full(len(p), 2.0)))
        rr = ids + [L]
        for A_, B_ in zip(rr[:-1], rr[1:]):
            self.F += ring_mesh([B_, A_]) if side > 0 else ring_mesh([A_, B_])
        if side > 0: self.eyeL = ids; self.eyeL_loop = L
        else: self.eyeR = ids; self.eyeR_loop = L

    def round_block(self, L, bw, bh, sd):
        """Round the square hole around an eye into an oval that stays off the nose."""
        E = self.E; o = E['wrap'] if isinstance(E['wrap'], dict) else {}; r = E['r']; c, R = self.eye_frame(sd)
        u = self.loop_s(bw, bh, self.kw.get('e_share', 0.8))
        ang = u * 2 * np.pi; dx, dy = np.cos(ang) * sd, np.sin(ang)
        ro, ru, rd = [q * r for q in E['reach']]; ri = min(ro * self.kw.get('e_in', 0.85), (abs(c[0]) - o.get('clear', r * 0.6)))
        ri = max(ri, r * 1.05)
        sq = lambda v: np.sign(v) * np.abs(v) ** 0.8
        loc = np.stack([sq(dx) * np.where(dx > 0, ro, ri), sq(dy) * np.where(dy > 0, ru, rd), np.full(len(L), r * 5)], 1)
        O = loc @ R.T + c; h = self.clay.cast(O, np.tile(-R[:, 2], (len(L), 1)), r * 12)
        P = np.where((h > 0)[:, None], O - R[:, 2] * h[:, None], self.V[0][L])
        self.V[0][L] = lerp(self.V[0][L], P, o.get('round', 1.0))
        self.V[0][L] = self.clay.project(self.V[0][L], it=6)

    def wrap_lids(self, rings, info, Bl, W, Ml, t, sg, th, r):
        """Lids grown out of the face. Rings are laid out here; seat_lids() settles their depth."""
        E = self.E; o = E['wrap'] if isinstance(E['wrap'], dict) else {}
        g = lambda k, d: o.get(k, d)
        arc = np.maximum(np.sin(np.pi * t), 0) ** 0.6
        cen = A((Ml[:, 0].max() + Ml[:, 0].min()) / 2, Ml[:, 1].mean())
        out = norm(np.c_[(Ml[:, 0] - cen[0]) * 0.7, (Ml[:, 1] - cen[1]) * 2.0 + sg * r * 0.35])
        span = np.linalg.norm(Bl[:, :2] - Ml[:, :2], axis=1)
        lidh = np.where(sg > 0, r * g('lid', 0.36), r * g('low', 0.28)) * (0.4 + 0.6 * arc)
        lidh = np.minimum(lidh, span * 0.55)
        C1 = Ml[:, :2] + out * lidh[:, None]
        C1 = lerp(C1, lerp(Ml[:, :2], Bl[:, :2], (lidh / span)[:, None]), 0.3)
        mid = C1 + norm(C1 - Ml[:, :2]) * np.linalg.norm(Bl[:, :2] - C1, axis=1)[:, None] * 0.35
        for k, f in [(0.35, 0), (0.7, 0), (1.0, 0), (1.0, 0.14), (1.0, 0.32), (1.0, 0.53), (1.0, 0.76)]:
            xy = lerp(Ml[:, :2], C1, k) if f == 0 else (1 - f) ** 2 * C1 + 2 * (1 - f) * f * mid + f * f * Bl[:, :2]
            z = lerp(Ml[:, 2], Bl[:, 2], k * 0.3 + f * 0.7)
            rings.append(W(np.c_[xy, z])); info.append((k if f == 0 else 1 + f, 1 - f))

    def seat_lids(self, m):
        """Carry the face smoothly onto the lids: the step between lid and sculpt is spread over a wide area."""
        E = self.E; o = E['wrap'] if isinstance(E['wrap'], dict) else {}; g = lambda k, d: o.get(k, d)
        r = E['r']; a = m.a; isE = a['feat'] == 2; isM = a['feat'] == 1
        reach = r * g('reach', 2.6)
        for s in (1, -1):
            c, R = self.eye_frame(s); ids = self.eyeL if s > 0 else self.eyeR
            loc = (m.v - c) @ R
            dist = np.linalg.norm(loc[:, :2] * A(0.85, 1.0), axis=1)
            reg = ((isE & (a['eside'] == s)) | (~isE & ~isM & (dist < reach) & (loc[:, 2] > -r * 3) & (m.v[:, 0] * s > g('clear', r * 0.6) * 0.8)))
            reg[self.bottom] = False
            sel = np.where(reg)[0]; inner = np.concatenate(ids[:3]); free = np.setdiff1d(sel, inner)
            # sculpt depth under each vertex
            O = (np.c_[loc[free, :2], np.full(len(free), r * 6)]) @ R.T + c
            h = self.clay.cast(O, np.tile(-R[:, 2], (len(free), 1)), r * 16)
            zf = np.where(h > 0, r * 6 - h, loc[free, 2])
            zf = np.where(isE[free], zf, loc[free, 2])
            Z = loc[:, 2].copy(); Z[free] = zf
            t, sg, ek = a['et'], a['eup'], a['ek']
            arc = np.maximum(np.sin(np.pi * np.clip(t, 0, 1)), 0) ** 0.6
            th = E['thick'] * r * np.where(sg > 0, 1.0, E.get('low_th', 0.6))
            def shell(xy, rr):
                q = (xy ** 2).sum(1); return np.sqrt(np.maximum(rr * rr - q, 0)) - np.maximum(np.sqrt(q) - rr, 0) * 1.2
            # pinned: the margin, and the upper lid riding the ball
            fixed = ~reg; val = np.zeros(len(m.v))
            mg = ids[2]; Om = (np.c_[loc[mg, :2], np.full(len(mg), r * 6)]) @ R.T + c
            hm = self.clay.cast(Om, np.tile(-R[:, 2], (len(mg), 1)), r * 16); Z[mg] = np.where(hm > 0, r * 6 - hm, loc[mg, 2])
            fixed[inner] = True; val[mg] = loc[mg, 2] - Z[mg]
            d0 = harmonic(m, fixed, val)
            for i in ids[3:6]:
                u = i[(sg[i] > 0) & (arc[i] > 0.3)]
                zs = shell(loc[u, :2], r + th[u]) - r * g('fold', 0.05) * (ek[u] ** 4) * arc[u]
                zb = Z[u] + d0[u]
                zs = lerp(zb, np.clip(zs, zb - r * g('tuck', 0.12), zb + r * 0.12), sstep(0.3, 0.85, arc[u]))
                fixed[u] = True; val[u] = zs - Z[u]
            d = harmonic(m, fixed, val)
            # ease out toward the rim of the region
            d = d * np.where(isE, 1.0, sstep(reach, reach * 0.55, dist) * sstep(-r * 2.5, -r * 0.8, loc[:, 2]))
            z = Z + d
            k = np.where(ek <= 1, ek, 1 + (ek - 1) * 2.2)
            up = (sg > 0) * isE * arc; lo = (sg < 0) * isE * arc
            z = z + r * (up * g('hood', 0.05) * np.exp(-((k - 1.5) / 0.35) ** 2) + lo * g('roll', 0.03) * np.exp(-((k - 0.6) / 0.4) ** 2)
                         + lo * g('bag', 0.0) * (np.exp(-((k - 1.0) / 0.4) ** 2) - 0.8 * np.exp(-((k - 1.7) / 0.3) ** 2)))
            z = np.where(isE & (np.linalg.norm(loc[:, :2], axis=1) < r * 1.05), np.maximum(z, shell(loc[:, :2], r + th * 0.8)), z)
            new = loc[free].copy(); new[:, 2] = z[free]
            m.v[free] = new @ R.T + c
        # a light fairing across the seam between the two eyes and the block edge
        w = np.where(isE, sstep(0.6, 1.5, a['ek']), 0.0)
        ring_ = np.zeros(len(m.v)); ring_[self.eyeL_loop] = 1; ring_[self.eyeR_loop] = 1
        w = np.maximum(w, np.clip(m.smoothed(8, 0.6, 0, None, ring_) * 4, 0, 1) * (~isM)) * 0.7
        w[isE & (a['ek'] < 0.6)] = 0
        m.v = m.smoothed(6, 0.5, -0.52, w)

    # ------------------------------------------------------------ assemble
    def finish(self):
        V = np.vstack(self.V); F = np.array(self.F)
        m = Mesh(V, F)
        for k, lst in self.attrs.items():
            sh = lst[0][1].shape[1:]; X = np.zeros((len(V),) + sh)
            for i, v in lst: X[i] = v
            m.a[k] = X
        m.a['vid'] = np.arange(len(V), dtype=float)
        # relax the transition rings and nearby base to even out quads
        self.raw = m
        used = np.unique(F); remap = -np.ones(len(V), int); remap[used] = np.arange(len(used))
        m = m.take(used, remap[F]); self.remap = remap
        for nm in ('mouth_rings', 'bag', 'eyeL', 'eyeR'): setattr(self, nm, [remap[i] for i in getattr(self, nm)])
        self.mouth_L, self.eyeL_loop, self.eyeR_loop = remap[self.mouth_L], remap[self.eyeL_loop], remap[self.eyeR_loop]
        g = self.grid_idx; self.top = remap[self.base_n - 1]; self.bottom = remap[g[0]]
        a = m.a
        w = np.ones(len(m.v))
        isM = a['feat'] == 1; isE = a['feat'] == 2
        w[isM] = ((a['lip'][isM] <= 0) & (a['bag'][isM] == 0)) * 1.0
        w[self.mouth_rings[self.n_lip - 1]] = 0
        w[isE] = (a['ek'][isE] > 1.0) * 1.0
        if self.E.get('wrap'):
            w[isE] = 0; w[self.eyeL_loop] = 0; w[self.eyeR_loop] = 0
        w[self.bottom] = 0; w[self.top] = 0
        core = ((isM | isE) & (w == 0)).astype(float)
        near = m.smoothed(int(14 * self.res), 0.8, 0, None, core)
        near = np.clip(near * 4, 0, 1)
        w = w * np.maximum(near, self.kw.get('relax_all', 0.0))
        free = w > 1e-3
        # membrane relax then reproject; socket vertices keep some of their bridged position
        bridge = np.where(isE, 1 - sstep(1.0, 1.0 + self.kw.get('e_blend', 0.8), a['ek']), 0.0)
        for it in range(self.kw.get('relax', 25)):
            S = m.smoothed(2, 0.5, 0, w)
            Pp = S.copy(); Pp[free] = self.clay.project(S[free], it=4)
            m.v = lerp(Pp, S, bridge[:, None])
        for sd in (1, -1):
            c, _ = self.eye_frame(sd); r = self.E['r']; sel = free & (np.linalg.norm(m.v - c, axis=1) < r * 2.5)
            d = m.v[sel] - c; l = np.linalg.norm(d, axis=1); mn = r * (1 + self.E['thick'])
            m.v[sel] = c + d * (np.maximum(l, mn) / l)[:, None]
        if self.kw.get('socket'):
            # fair the skin between lids and face into one continuous surface
            ks, it = self.kw['socket']
            ws = np.where(isE, sstep(0.25, 0.9, a['ek']), 0.0)
            ring_ = np.zeros(len(m.v)); ring_[self.eyeL_loop] = 1; ring_[self.eyeR_loop] = 1
            ws = np.maximum(ws, np.clip(m.smoothed(6, 0.6, 0, None, ring_) * 3, 0, 1) * (~isM)) * ks
            ws[isE & (a['ek'] < 0.25)] = 0
            for _ in range(it):
                m.v = m.smoothed(2, 0.5, -0.52, ws)
                for sd in (1, -1):
                    c, _ = self.eye_frame(sd); r = self.E['r']; d = m.v - c; l = np.linalg.norm(d, axis=1); mn = r * (1 + self.E['thick'] * 0.8)
                    sel = (ws > 0) & (l < mn); m.v[sel] = c + d[sel] * (mn / l[sel])[:, None]
        if self.kw.get('even'):
            # spread base quads evenly away from the features
            w2 = ((~isM) & (~isE)) * 1.0 * (1 - near * (0.0 if self.E.get('wrap') else 0.7)); w2[self.bottom] = 0; w2[self.top] = 0
            for L_ in (self.mouth_L, self.eyeL_loop, self.eyeR_loop): w2[L_] = 0
            fr2 = w2 > 0.02
            for it in range(self.kw['even']):
                S = m.smoothed(2, 0.5, 0, w2); S[fr2] = self.clay.project(S[fr2], it=3); m.v = S
        if self.E.get('wrap'): self.seat_lids(m)
        if 'post' in self.kw: self.kw['post'](self, m)
        if self.kw.get('asym'):
            # gentle unevenness; eyeballs stay put, so lids are left alone
            keep = np.ones(len(m.v))
            for sd in (1, -1):
                c, _ = self.eye_frame(sd); keep *= sstep(self.E['r'] * 1.3, self.E['r'] * 2.6, np.linalg.norm(m.v - c, axis=1))
            keep[self.bottom] = 0; keep = m.smoothed(4, 0.5, 0, None, keep)
            dlt = np.zeros_like(m.v)
            for c, r, d in self.kw['asym']:
                q = (m.v - A(c)) / A(r); dlt += np.exp(-(q * q).sum(1))[:, None] * A(d)
            m.v = m.v + dlt * keep[:, None]
        m.normals()
        if self.M.get('fan'):
            # soften normals where rings crowd at the mouth corners
            cw2 = np.where(isM & (a['bag'] == 0), sstep(0.7, 0.95, np.abs(a['ms'])) * sstep(1.0, 0.9, a['mring']), 0)
            sn = norm(m.smoothed(6, 0.6, 0, None, m.n)); cn = self.clay.n(m.v, 0.004)
            m.n = norm(lerp(m.n, norm(sn + cn), cw2[:, None]))
        self.m = m
        return m


# ====================================================================== facial rig
def falloff(P, c, r):
    """Smooth radial falloff, 1 at c -> 0 at r (r scalar or 3-vector)."""
    q = (P - np.asarray(c)) / np.asarray(r, float)
    d = np.sqrt((q * q).sum(-1)); t = np.clip(1 - d, 0, 1)
    return t * t * (3 - 2 * t)


class FaceRig:
    """Generates named expression shapes (per-vertex deltas) for a Head."""

    def __init__(self, h, **o):
        self.h = h; m = h.m; self.m = m; a = m.a; V = m.v; self.V = V
        E, M, J = h.E, h.M, h.J
        self.o = o
        g = lambda k, d=1.0: o.get(k, d)
        self.g = g
        self.U = U = o.get('U') or M['w']        # mouth unit
        ec = A(E['c']); self.ec = ec; self.er = E['r']
        self.mc = mc = h.mouth_c
        self.fs = fs = o.get('fs') or np.linalg.norm(ec - mc)   # face scale
        isM = a['feat'] == 1; bag = a['bag'] > 0
        side = a['mside']
        # ---------------- jaw weights
        hinge = A(J['hinge']); self.hinge = hinge
        corner = h.mouth_line(np.array([1.0]))[0]; self.corner = corner
        fixed = np.zeros(len(V), bool); val = np.zeros(len(V))
        core = isM & ((a['lip'] > 0) | bag) & (side != 0)
        fixed |= core; val[core] = (side[core] < 0)
        # split plane through corner and hinge
        mup = h.mouth_up
        q = V * A(0, 1, 1); cq = corner * A(0, 1, 1); hq = hinge * A(0, 1, 1)
        tdir = norm(hq - cq); nrm_ = norm(np.cross(A(1, 0, 0), tdir))
        if nrm_ @ mup < 0: nrm_ = -nrm_
        hgt = (q - cq) @ nrm_                     # >0 above the jaw split
        along = (q - cq) @ tdir; Lc = np.linalg.norm(hq - cq)
        band = J.get('band', 0.35) * fs
        upper_fix = (~isM) & (hgt > band * np.clip(0.4 + along / Lc, 0.4, 1.2)) 
        upper_fix |= (~isM) & (along > Lc * 1.05)
        # in front of the corners the lips decide; pin far regions only
        lower_fix = (~isM) & (hgt < -band) & (along < Lc * 0.8)
        neck = J.get('neck')   # (point, normal): beyond this plane weights go to 0 (normal points toward the jaw)
        if neck is not None:
            npt, nn = A(neck[0]), norm(neck[1]); nd = (V - npt) @ nn
            lower_fix &= nd > J.get('neck_w', 0.05)
            nf = (~isM) & (nd < 0); 
        else: nf = np.zeros(len(V), bool)
        nf[h.bottom] = True
        fixed |= upper_fix | nf; val[upper_fix | nf] = 0
        lf = lower_fix & ~fixed; fixed |= lf; val[lf] = 1
        # mouth corners pinned half only at the very lip
        cc = isM & (side == 0) & (a['mring'] >= 1.0) & ~bag
        fixed |= cc & False
        jw = harmonic(m, fixed, val)
        jw = np.clip(jw, 0, 1)
        # sharpen near the lips so the mouth opens as a lens
        inner = isM & ~bag
        k = np.clip((a['mring'] - 0.3) / 0.7, 0, 1) * inner
        lens = np.where(side < 0, 1.0, 0.0) * np.ones(len(V))
        # corners: lens profile
        prof = np.maximum(1 - np.abs(a['ms']) ** 2.5, 0) ** 0.8
        lensw = np.where(side < 0, lerp(J.get('corner', 0.45), 1.0, prof), np.where(side > 0, lerp(J.get('corner', 0.45), 0.0, np.maximum(1 - np.abs(a['ms']) ** 2, 0) ** 0.6), J.get('corner', 0.45)))
        wl = sstep(0.35, 0.75, a['mring']) * isM
        wl = np.where(bag, 1.0, wl)
        if True:
            lensw_b = np.where(bag & (side != 0), np.where(side < 0, 1.0, 0.0), lensw)
            lensw_b = np.where(bag, lerp(lensw, lensw_b, sstep(1, 3, a['bag'])), lensw_b)
        jw2 = lerp(jw, lensw_b, wl)
        # re-solve with lip values pinned for a clean falloff
        fixed2 = (fixed & ~isM) | (isM & (wl >= 0.99)); val2 = np.where(isM, jw2, val)
        jw = np.clip(harmonic(m, fixed2, val2), 0, 1)
        self.jaw = jw
        a['jaw'] = jw
        # ---------------- masks
        x = V[:, 0]
        self.sL = sstep(-0.25 * U, 0.25 * U, x); self.sR = 1 - self.sL
        self.front = (~bag).astype(float)
        self.shapes = {}
        self.make()

    def mir(self, p, s): return np.asarray(p, float) * A(s, 1, 1)

    def add(self, name, d):
        self.shapes[name] = self.shapes.get(name, 0) + d

    def surf(self, x, y):
        return self.h.front(x, y)

    def make(self):
        h, V, a, g, U, fs = self.h, self.V, self.m.a, self.g, self.U, self.fs
        E, M, J = h.E, h.M, h.J
        jw = self.jaw; mc = self.mc; er = self.er
        isM = a['feat'] == 1; bagk = a['bag']; isE = a['feat'] == 2
        up = h.mouth_up; fw = -h.mouth_in; X = A(1, 0, 0)
        N = self.m.n
        # attenuation of lip-driven motion into the bag and protection of lids
        lipzone = np.where(isM, sstep(0.0, 0.8, a['mring']), 0.0)
        deep = 1 - sstep(1, 4, bagk)
        lidmask = np.where(isE, sstep(1.0, 1.9, a['ek']), 1.0)
        ms = a['ms']; mside = a['mside']
        upperlip = np.where(isM, (mside > 0) * 1.0, (jw < 0.5) * 1.0) ; lowerlip = 1 - np.where(isM & (mside != 0), (mside > 0) * 1.0, sstep(0.6, 0.4, jw))
        upperlip = 1 - lowerlip
        # smooth versions for use away from lips
        def S(d, it=2):
            return self.m.smoothed(it, 0.5, 0, None, d) if it else d
        amp = g('amp', 1.0)
        # oriented falloff and brow frame for muzzles that do not point along +Z
        MF = np.stack([X, up, fw], 1)
        def fo(P, c, r):
            if 'mframe' not in self.o or np.ndim(r) == 0: return falloff(P, c, r)
            return falloff((P - np.asarray(c)) @ MF, np.zeros(3), r)
        bup, bfw = (norm(self.o['bup']), norm(self.o.get('bfw', (0, 0, 1)))) if 'bup' in self.o else (up, fw)

        # ---- jaw open
        ang = math.radians(J.get('open', 16))
        P = rot_about(V, self.hinge, X, ang * jw)
        d = P - V
        # corners draw inward a little, upper lip lifts slightly
        for s in (1, -1):
            c = self.mir(self.corner, s); w = fo(V, c, U * 0.9)
            d -= np.outer(w * deep, X * s * U * 0.10)
        wu = fo(V, mc + up * U * 0.2, A(U * 1.2, U * 0.6, U * 1.2)) * upperlip * deep
        d += np.outer(wu, up * U * g('open_lift', 0.12))
        self.add('jawOpen', d)

        # ---- per side shapes
        for s, sf in ((1, 'L'), (-1, 'R')):
            sm = self.sL if s > 0 else self.sR
            c = self.mir(self.corner, s); ec = self.mir(self.ec, s); sx = X * s
            out = norm(sx * 1.0)
            cheek = self.mir(A(self.o['cheek']), s) if 'cheek' in self.o else self.surf(s * (self.ec[0] + er * 0.3), lerp(mc[1], ec[1], 0.42))
            self.cheek = cheek * A(s, 1, 1)
            # smile
            k = g('smile', 1.0) * amp
            # a broad U-shaped lift: grows smoothly from the centre of the lips to the corner, fades beyond it
            relc = V - mc; ax_ = (relc @ sx) / U; ay_ = (relc @ up - (c - mc) @ up * np.clip(ax_, 0, 1)) / U
            along_ = np.clip(ax_, 0, 1.0) ** 1.7 * sstep(2.4, 1.1, ax_)
            vert = np.exp(-(np.where(ay_ > 0, ay_ / 0.95, ay_ / 1.1) / g('smile_r', 1.0)) ** 2)
            dep_ = sstep(U * 2.6, U * 1.2, -((V - c) @ fw))
            w = np.minimum(along_, 1.15) * vert * dep_ * deep * lidmask
            w = w * sstep(0.15 * fs, 0.55 * fs, np.linalg.norm(V - ec, axis=1))
            d = np.outer(w, (up * 0.28 + sx * 0.22 - fw * 0.16) * U * k)
            wc = fo(V, cheek, fs * 0.62 * g('cheek_r', 1.0)) * sm * lidmask * sstep(0.1 * fs, 0.4 * fs, V[:, 0] * s)
            d += np.outer(wc, (bup * 0.05 + bfw * 0.03 + sx * 0.02) * fs * k)
            # stretch the lips thinner toward the corner
            self.add('smile' + sf, d)
            # frown
            k = g('frown', 1.0) * amp
            w = fo(V, c, A(U * 1.15, U * 1.0, U * 1.6)) * deep
            self.add('frown' + sf, np.outer(w, (-up * 0.32 + sx * 0.06 - fw * 0.05) * U * k))
            # cheek raise
            wc = fo(V, cheek + bup * fs * 0.08, fs * 0.6 * g('cheek_r', 1.0)) * sm * lidmask
            wc = wc * sstep(0.1 * fs, 0.4 * fs, V[:, 0] * s)
            self.add('cheek' + sf, np.outer(wc, (bup * 0.09 + bfw * 0.05) * fs * g('cheekA', 1.0)))
            # upper lip raise (sneer-ish when one sided)
            lc = h.mouth_line(np.array([0.45 * s]))[0]
            w = fo(V, lc + up * U * 0.1, A(U * 0.95, U * 0.75, U * 1.3)) * upperlip * deep
            w = w * sstep(-0.5 * U, 0.1 * U, V[:, 0] * s)
            self.add('lipUp' + sf, np.outer(w, (up * 0.26 + fw * 0.05) * U * g('lipup', 1.0)))
            # brows
            bc = self.mir(A(self.o['brow']), s) if 'brow' in self.o else self.surf(s * self.ec[0], ec[1] + er * g('brow_h', 1.9))
            self.brow = bc * A(s, 1, 1)
            bw = g('brow_w', 2.4) * er; bh = g('brow_r', 2.0) * er
            strict = sstep(-0.6 * er, 0.6 * er, V[:, 0] * s)
            above = sstep(ec[1] - er * 0.6, ec[1] + er * 1.0, V[:, 1]) if 'brow_mask' not in self.o else self.o['brow_mask'](V)
            bm = strict * above * lidmask * self.front
            ka = g('browA', 1.0) * er
            pin, pout = bc - sx * er * 1.0, bc + sx * er * 0.9
            if 'brow_in' in self.o: pin, pout = self.mir(self.o['brow_in'], s), self.mir(self.o['brow_out'], s)
            R3 = A(bw, bh, bh * 1.6)
            # plateau-shaped influence so the whole brow travels instead of kinking
            axb = pout - pin; Lb = np.linalg.norm(axb); axb = axb / Lb
            tb = ((V - pin) @ axb) / Lb; near_ = pin + np.outer(np.clip(tb, 0, 1) * Lb, axb)
            q_ = V - near_; qy = q_ @ bup; qz = q_ @ bfw
            wb = np.exp(-((np.where(qy > 0, qy / (bh * 1.1), qy / (bh * 0.75))) ** 2) - (qz / (bh * 1.6)) ** 2 - (np.abs((q_ @ axb)) / (bw * 0.6)) ** 2) * bm
            tc = np.clip(tb, -0.3, 1.3)
            self.add('browUp' + sf, np.outer(wb * (0.85 + 0.25 * np.sin(np.pi * np.clip(tb, 0, 1))), bup * 0.62 * ka + bfw * 0.04 * ka))
            self.add('browIn' + sf, np.outer(wb, bup * ka) * lerp(0.62, -0.22, np.clip(tc, 0, 1))[:, None] - np.outer(wb * (1 - np.clip(tc, 0, 1)), sx * 0.12 * ka))
            self.add('browDn' + sf, np.outer(wb, bup * ka) * lerp(-0.62, -0.22, np.clip(tc, 0, 1))[:, None] + np.outer(wb, bfw * 0.14 * ka) - np.outer(wb * (1 - np.clip(tc, 0, 1)), sx * 0.3 * ka))

        # ---- symmetric mouth shapes
        mw = fo(V, mc, A(U * 1.9, U * 1.15, U * 1.8)) * deep
        rel = V - mc; rx = rel @ X; ry = rel @ up
        # wide (E / I)
        k = g('wide', 1.0)
        d = np.outer(mw * rx, X * 0.28 * k) - np.outer(mw, fw * U * 0.08)
        tight = lipzone * deep
        d -= np.outer(tight * ry, up * 0.25)
        self.add('wide', d)
        # pucker (U) and funnel (O)
        k = g('pucker', 1.0)
        pw = fo(V, mc, A(U * 1.8, U * 1.2, U * 1.8)) * deep
        cen = np.exp(-(rx / (U * 0.9)) ** 2)
        d = -np.outer(pw * rx, X * 0.45 * k) + np.outer(pw * (0.4 + 0.6 * cen), fw * U * 0.30 * k)
        d -= np.outer(tight * (upperlip - lowerlip) * cen, up * U * 0.01)
        self.add('pucker', d)
        # funnel: round open lips (used with some jaw)
        lens = np.maximum(1 - np.abs(ms) ** 2, 0) * isM
        d = -np.outer(pw * rx, X * 0.36 * k) + np.outer(pw, fw * U * 0.2 * k)
        d += np.outer(tight * lens * (upperlip - lowerlip * 0.6), up * U * 0.18)
        self.add('funnel', d)
        # press (M)
        tl = (np.clip(a['mring'] * 1.6 - 0.6, 0, 1) * isM) * deep
        d = -np.outer(tl, fw * U * 0.10) - np.outer(tl * (upperlip - lowerlip), up * U * 0.035)
        d += np.outer(fo(V, mc - up * U * 0.7, U * 0.9) * deep, up * U * 0.06)
        self.add('press', d)
        # lower lip down
        w = fo(V, mc - up * U * 0.25, A(U * 1.15, U * 0.8, U * 1.4)) * lowerlip * deep
        self.add('lipDown', np.outer(w, (-up * 0.26 + fw * 0.06) * U))
        # bite (F/V): lower lip rolls up and back, upper lip lifts
        w = fo(V, mc - up * U * 0.15, A(U * 1.2, U * 0.6, U * 1.4)) * lowerlip * deep
        w_u = fo(V, mc + up * U * 0.15, A(U * 1.1, U * 0.6, U * 1.4)) * upperlip * deep
        self.add('bite', np.outer(w, (up * 0.10 - fw * 0.24) * U) + np.outer(w_u, (up * 0.12 + fw * 0.03) * U))
        # shift sideways (signed)
        w = fo(V, mc, A(U * 2.0, U * 1.3, U * 2.0)) * (0.3 + 0.7 * deep)
        self.add('shift', np.outer(w, X * U * 0.35) - np.outer(w * rx / U, fw * U * 0.12))
        # sneer: nose wrinkle and both sides of upper lip
        nose = A(self.o['nose']) if 'nose' in self.o else self.surf(0, lerp(mc[1], self.ec[1], 0.5))
        self.nose = nose
        w = fo(V, nose - up * fs * 0.05, A(fs * 0.55, fs * 0.5, fs * 0.7)) * lidmask * deep * (1 - jw)
        self.add('sneer', np.outer(w, (up * 0.09 + fw * 0.01) * fs * g('sneerA', 1.0)))
        # puff cheeks
        d = np.zeros_like(V)
        for s in (1, -1):
            c = self.mir(self.cheek, s) * 1.0; c = lerp(c, self.mir(self.corner, s), 0.5) + X * s * U * 0.3
            w = fo(V, c, fs * 0.6) * self.front * lidmask
            d += N * (w * fs * 0.16)[:, None]
        self.add('puff', S(d, 2))
        if g('rich', False): self.rich(fo, dict(up=up, fw=fw, X=X, deep=deep, lidmask=lidmask, tight=tight, upperlip=upperlip, lowerlip=lowerlip, rx=rx, ry=ry, bup=bup, bfw=bfw))
        self.lids()

    def rich(self, fo, q):
        """Extra channels for speech and strain, and fuller versions of the shared shapes."""
        h, V, a, g, U, fs = self.h, self.V, self.m.a, self.g, self.U, self.fs
        up, fw, X, deep, lidmask, tight, ul, ll, rx, ry = (q[k] for k in ('up', 'fw', 'X', 'deep', 'lidmask', 'tight', 'upperlip', 'lowerlip', 'rx', 'ry'))
        jw, mc, er, N = self.jaw, self.mc, self.er, self.m.n
        isM = a['feat'] == 1; ms = a['ms']
        S = lambda d, it=2: self.m.smoothed(it, 0.5, 0, None, d)
        # chin bunch: the pad of the chin rides up and pushes the lower lip out
        cc = mc - up * U * g('chin_d', 1.15) - fw * U * 0.2
        w = fo(V, cc, A(U * 1.0, U * 0.8, U * 1.4)) * ll * deep
        w2 = fo(V, mc - up * U * 0.3, A(U * 0.9, U * 0.6, U * 1.3)) * ll * deep
        self.add('chin', np.outer(w, (up * 0.16 + fw * 0.05) * U) + np.outer(w2, (up * 0.07 + fw * 0.08) * U))
        # nostrils flare
        d = np.zeros_like(V); nw = g('nw', U * 0.65)
        for s in (1, -1):
            c = self.nose + X * s * nw * 0.85 - up * nw * 0.25 - fw * nw * 0.6
            w = fo(V, c, A(nw * 0.9, nw * 0.8, nw * 1.2)) * (1 - jw) * lidmask
            d += np.outer(w, (X * s * 0.22 + up * 0.10) * nw)
        self.add('flare', d)
        # jaw thrust
        self.add('jawFwd', np.outer(jw, (fw * 0.22 - up * 0.03) * U * g('jawfwd', 1.0)))
        # stronger, rounder pucker and funnel: corners travel in and the lips roll out
        k = g('pucker', 1.0)
        pw = fo(V, mc, A(U * 2.1, U * 1.3, U * 2.0)) * deep
        cen = np.exp(-(rx / (U * 0.8)) ** 2)
        ring = np.clip(a['mring'] * 1.4 - 0.4, 0, 1) * isM * deep
        # a plateau across the lips so the corners come all the way in
        plat = np.where(isM, sstep(0.1, 0.7, a['mring']), 0.0) * deep
        plat = np.maximum(plat, S(plat, 3))
        pull = np.maximum(pw, plat)
        self.shapes['pucker'] = -np.outer(pull * rx, X * 0.40 * k) + np.outer(pull * (0.55 + 0.45 * cen), fw * U * 0.30 * k) \
            + np.outer(ring * (ul - ll) * cen, up * U * 0.03)
        sq = np.maximum(1 - np.abs(ms) ** 3, 0) ** 0.6 * isM
        self.shapes['funnel'] = -np.outer(pull * rx, X * 0.30 * k) + np.outer(pull, fw * U * 0.22 * k) + np.outer(np.maximum(tight, ring) * sq * (ul - ll * 0.7), up * U * 0.14)
        # cheeks hollow slightly when the lips purse
        for s in (1, -1):
            c = lerp(self.mir(self.cheek, s), self.mir(self.corner, s), 0.55) + X * s * U * 0.45
            w = fo(V, c, fs * 0.45) * self.front * lidmask
            self.add('pucker', -N * (w * fs * 0.035)[:, None]); self.add('funnel', -N * (w * fs * 0.025)[:, None])
        # the jaw drags the cheeks down a little and stretches the skin beside the mouth
        for s, sf in ((1, 'L'), (-1, 'R')):
            ch = self.mir(self.cheek, s); c = self.mir(self.corner, s); sx = X * s; sm = self.sL if s > 0 else self.sR
            w = fo(V, lerp(ch, c, 0.4), fs * 0.5) * self.front * lidmask * sstep(0.1 * fs, 0.35 * fs, V[:, 0] * s)
            self.add('jawOpen', np.outer(w, -up * fs * 0.035) - N * (w * fs * 0.02)[:, None])
            # smile: bunch the flesh beside the nose and above the corner
            fold = lerp(c, ch, 0.45) + sx * U * 0.25
            w = fo(V, fold, A(U * 0.8, U * 0.8, U * 1.5)) * self.front * lidmask * sm
            self.add('smile' + sf, N * (w * U * 0.10 * g('smile', 1.0))[:, None] + np.outer(w, up * U * 0.06))
            # frown: push flesh down and out below the corner
            w = fo(V, c - up * U * 0.35 + sx * U * 0.15, U * 0.8) * self.front
            self.add('frown' + sf, N * (w * U * 0.07)[:, None] - np.outer(w, up * U * 0.05))
            # brows knit the skin between them
            bc = self.mir(self.brow, s); gl = A(s * er * 0.45, bc[1], bc[2])
            w = fo(V, gl, A(er * 0.8, er * 1.1, er * 2)) * lidmask * self.front
            self.add('browDn' + sf, N * (w * er * 0.10)[:, None])

    # ------------------------------------------------------------ lids
    def lid_deform(self, s, close_u=0.0, close_l=0.0, tilt=0.0, meet=0.28):
        """Delta for moving lids of eye s. close_u/close_l: 1 = fully to the meeting line, <0 opens.
        tilt>0 lowers the inner upper lid (angry), <0 lowers the outer (sad)."""
        h, V, a, E = self.h, self.V, self.m.a, self.h.E
        c, R = h.eye_frame(s)
        sel = np.where((a['feat'] == 2) & (a['eside'] == s))[0]
        d = np.zeros_like(V)
        t, sg, ek = a['et'][sel], a['eup'][sel], a['ek'][sel]
        az, base, up, lo = h.lid_angles(t, sg > 0)
        meet_el = lo + (up - lo) * meet
        # displacement of the margin in elevation
        du = (meet_el - up) * close_u - np.radians(1.0) * (close_u >= 1)
        dl = (meet_el - lo) * close_l + np.radians(1.5) * (close_l >= 1) + np.radians(2.0) * max(close_u, 0) * (close_l < 1)
        arc = np.sin(np.pi * t)
        du = du + (-tilt * (0.5 - t) * 2 * np.radians(16) - abs(tilt) * np.radians(5)) * arc ** 0.7
        de = np.where(sg > 0, du, np.where(sg < 0, dl, 0))
        # follow weight across the lid
        w = np.where(ek <= 1, 1 - 0.72 * np.clip(ek, 0, 1) ** 1.3, 0.28 * np.clip(1 - (ek - 1) / 0.8, 0, 1))
        loc = (V[sel] - c) @ R
        # rotate about local x axis
        ang = -de * w   # positive rotation about +x moves +z toward -y
        co, si = np.cos(ang), np.sin(ang)
        y, z = loc[:, 1] * co - loc[:, 2] * si, loc[:, 1] * si + loc[:, 2] * co
        new = np.stack([loc[:, 0], y, z], 1)
        d[sel] = (new - loc) @ R.T
        return d

    def lids(self):
        g = self.g
        for s, sf in ((1, 'L'), (-1, 'R')):
            self.add('blink' + sf, self.lid_deform(s, 1.0, 1.0))
            self.add('squint' + sf, self.lid_deform(s, 0.18, g('squint', 0.55) , meet=0.3) )
            # fold lid attitude into brow shapes
            self.add('browDn' + sf, self.lid_deform(s, 0.12, 0.1, tilt=g('lid_tilt', 1.0)))
            self.add('browIn' + sf, self.lid_deform(s, 0.05, 0.0, tilt=-g('lid_tilt', 1.0)))
            self.add('browUp' + sf, self.lid_deform(s, -0.22, -0.05))
            self.add('cheek' + sf, self.lid_deform(s, 0.0, 0.3))
        self.add('eyeWide', self.lid_deform(1, -0.5, -0.4) + self.lid_deform(-1, -0.5, -0.4))


def std_chart(clay, chin, crown, R, zc=0.0, neck=None, eye_y=0.0, tilt=28, spread=0.25, top=None):
    """Chart for an upright head. chin/crown: y of chin underside and crown top. neck: y where the mesh ends."""
    neck = chin - (crown - chin) * 0.35 if neck is None else neck
    hh = crown - chin; piv = lerp(eye_y, crown, 0.25) if top is None else top
    low = chin + hh * 0.22
    keys = [(neck - hh * 0.3, neck, zc - R * 0.1, -8), (chin - hh * 0.12, low - hh * 0.06, zc, -tilt - 12), (chin + hh * 0.08, low, zc, -tilt * 0.6),
            (lerp(chin, eye_y, 0.6), lerp(chin, eye_y, 0.62), zc, -4), (eye_y, eye_y, zc, 0), (piv + hh * 0.1, piv, zc, 22), (piv + (crown - piv) * 1.9, piv, zc, 90)]
    return Chart(clay, keys, R, spread=spread, tmax=R * 4)


def head_uv(h, mag=2.2, sigma=None):
    """Split the head mesh along the back seam and around the mouth bag; sets a['kuv'] and returns (mesh, src index)."""
    m, ch = h.m, h.chart; a = m.a; V = m.v
    ab = a['ab'].copy(); feat = a['feat'] > 0
    # chart coords for feature vertices: relax harmonically from the base grid (keeps lids and lips unfolded)
    inner_fixed = ~feat.copy(); bagv = a['bag'] > 0
    # pin the innermost rings, slightly opened so lips and lid margins get texels
    r0 = h.mouth_rings[0]; q0 = ch.inv(V[r0]); cen = q0.mean(0)
    ab[r0] = cen + (q0 - cen) * A(0.97, 1) + np.outer(a['mside'][r0], (0, h.M['w'] * 0.06)); inner_fixed[r0] = True
    for ids, L in ((h.eyeL, h.eyeL_loop), (h.eyeR, h.eyeR_loop)):
        ring = ids[1]; q1 = ch.inv(V[ring]); c1 = ab[L].mean(0); ext = np.ptp(ab[L], 0)
        rel = (q1 - q1.mean(0)); rel = rel / np.maximum(np.ptp(rel, 0), 1e-6) * ext * 0.5
        ab[ids[0]] = c1 + rel * 0.9; inner_fixed[ids[0]] = True
    for k in range(2):
        # seam vertices have a = -amax; features are far from the seam
        ab[:, k] = harmonic(m, inner_fixed, ab[:, k])
    if h.M.get('fan'):
        # concentric layout inside each feature block: never folds, whatever the 3D shape
        def rings_uv(ids, L, inner, wts):
            Bq = ab[L]; c1 = Bq.mean(0); rel = Bq - c1
            # smooth the boundary shape for the inner rings
            sm = rel.copy()
            for _ in range(4): sm = sm * 0.5 + (np.roll(sm, 1, 0) + np.roll(sm, -1, 0)) * 0.25
            sm *= np.ptp(rel, 0) / np.maximum(np.ptp(sm, 0), 1e-9)
            for r_, f in zip(ids, wts):
                ab[r_] = c1 + lerp(sm * A(inner), rel, f) if f < 1 else Bq
        n_ = len(h.mouth_rings); nl = h.n_lip
        rings_uv(h.mouth_rings, h.mouth_L, (0.62, 0.12), [0.45 * k / (nl - 1) if k < nl else 0.45 + 0.55 * (k - nl + 1) / (n_ - nl + 1) for k in range(n_)])
        for ids, L in ((h.eyeL, h.eyeL_loop), (h.eyeR, h.eyeR_loop)):
            rings_uv(ids, L, (0.45, 0.25), list(np.linspace(0, 1, len(ids) + 1)[:-1]))
    # magnify around the face centre
    fc = A(0, (h.lm[5][1] + h.lm[0][1]) / 2)
    sg = sigma or ch.R * 0.75
    # radial magnification that stays monotonic: r' = r + (mag-1)*sg*(1-exp(-r/sg))*... integrate density 1+(mag-1)exp(-(r/sg)^2)
    rs = np.linspace(0, ch.amax * 3, 2000); dens = 1 + (mag - 1) * np.exp(-(rs / sg) ** 2); cum = np.concatenate([[0], np.cumsum((dens[1:] + dens[:-1]) / 2 * np.diff(rs))])
    def warp(q):
        d = q - fc; r = np.linalg.norm(d, axis=1); return fc + d * (np.interp(r, rs, cum) / np.maximum(r, 1e-9))[:, None]
    F = m.f; isbag = bagv[F].any(1)
    # outer surface with seam split
    Fo = F[~isbag]; q = ab.copy()
    span = np.ptp(q[Fo][:, :, 0], axis=1); cross_ = span > ch.amax
    src = list(range(len(V))); extra = {}
    Fo = Fo.copy()
    for fi in np.where(cross_)[0]:
        for k in range(3):
            v = Fo[fi, k]
            if q[v, 0] < 0 and v != h.top:
                if v not in extra: extra[v] = len(src); src.append(v)
                Fo[fi, k] = extra[v]
    Q = np.vstack([q, q[list(extra)] + A(2 * ch.amax, 0)] if extra else [q])
    # top vertex: give each wedge its own copy
    tv = np.where((Fo == h.top).any(1))[0]; Ql = [Q]; nxt = len(Q); add = []
    for fi in tv:
        k = np.where(Fo[fi] == h.top)[0][0]; oth = [Fo[fi, j] for j in range(3) if j != k]
        add.append([Q[oth, 0].mean(), ch.b1 + ch.R * 0.05]); src.append(h.top); Fo[fi, k] = nxt; nxt += 1
    Q = warp(np.vstack([Q] + ([np.array(add)] if add else [])))
    # bag island: unrolled strip
    Fb = F[isbag].copy(); bmap = {}; bq = []
    ring0 = list(h.mouth_rings[0]); n0 = len(ring0); pos = {v: (i, 0) for i, v in enumerate(ring0)}
    for r_, ids in enumerate(h.bag): 
        for i, v in enumerate(ids): pos[v] = (i, r_ + 1)
    per = 2 * h.M['w'] * 1.2; dep = h.M['depth'] * 0.5; org = Q.min(0) - A(0, dep * 1.6 + 0.02 * ch.R * 10)
    for fi in range(len(Fb)):
        ids = [pos.get(v, (None, len(h.bag) + 1)) for v in Fb[fi]]
        cols = [i for i, _ in ids if i is not None]; wrap = (max(cols) - min(cols)) > n0 / 2 if cols else False
        for k in range(3):
            v = Fb[fi, k]; i, r_ = ids[k]
            if i is None: key = (v, fi); uvq = (np.mean([(n0 if (wrap and c_ == 0) else c_) for c_ in cols]) / n0, r_)
            else:
                ii = n0 if (wrap and i == 0) else i; key = (v, ii); uvq = (ii / n0, r_)
            if key not in bmap: bmap[key] = nxt; nxt += 1; src.append(v); bq.append(org + A(uvq[0] * per, uvq[1] / (len(h.bag) + 1) * dep))
            Fb[fi, k] = bmap[key]
    Q = np.vstack([Q, np.array(bq)]); src = np.array(src)
    o = m.take(src, np.vstack([Fo, Fb])); used = np.unique(o.f); rm = -np.ones(len(src), int); rm[used] = np.arange(len(used))
    o = o.take(used, rm[o.f]); o.a['kuv'] = (Q[used] - Q[used].min(0)) * 0.6
    return o, src[used]


def neck_chart(clay, chin, crown, R, zc=0.0, neck=None, zn=None, tilt=30, spread=0.25, eye_y=0.0, reach=None):
    """Chart for heads ending in a neck of any length: rays tilt down only toward the chin and never cross."""
    hh = crown - chin; neck = chin - hh * 0.3 if neck is None else neck; zn = zc if zn is None else zn
    piv = lerp(eye_y, crown, 0.25); reach = reach or R * 0.9
    drop = reach * math.tan(math.radians(tilt))
    y1 = max(chin + drop * 0.9, neck + drop * 1.15)          # origin height whose front ray meets the chin underside
    y1 = min(y1, lerp(chin, eye_y, 0.45)); tl = min(tilt, math.degrees(math.atan((y1 - neck) / reach * 0.85)))
    y2 = max(lerp(chin, eye_y, 0.6), y1 + hh * 0.08)
    keys = [(neck - hh * 0.1, neck, zn, 0), (y1 - hh * 0.08, y1, lerp(zn, zc, 0.6), -tl), (y2, y2, zc, -tl * 0.15), (eye_y, eye_y, zc, 0),
            (piv + hh * 0.1, piv, zc, 22), (piv + (crown - piv) * 1.9, piv, zc, 90)]
    ch = Chart(clay, keys, R, spread=spread, tmax=R * 4); ch.front_tilt = 0.0
    return ch
