"""Heads with animation-ready topology: loops round the eyes and mouth, fitted over a sculpt.
Every vertex carries coordinates relative to the features, so one expression library fits all faces."""
import math, numpy as np
import sdf
from scipy.spatial import cKDTree
from scipy import sparse
from scipy.sparse.csgraph import dijkstra
from sdf import *
from geo import *
from chart import Chart, clip_half


def rotv(v, axis, ang):
    """Rotate vectors v about axis by per-vector angles."""
    axis = unit(axis); ang = np.asarray(ang, float)[..., None]
    c, s = np.cos(ang), np.sin(ang)
    return v * c + np.cross(axis, v) * s + axis * (v @ axis)[..., None] * (1 - c)


class Eye:
    def __init__(self, c, r, fwd=(0, 0, 1), up=(0, 1, 0), w=0.95, top=0.55, bot=0.42, tilt=0.0, peak=0.0, bpeak=0.0,
                 lid=0.10, reach=1.9, crease=0.5, close=-0.18, almond=0.8, gaze=None, iris=0.5, **kw):
        self.c, self.r = A(c), r
        self.F = look(fwd, up)                      # columns: out(+x), up, fwd
        self.w, self.top, self.bot, self.tilt, self.peak, self.bpeak = w, top, bot, tilt, peak, bpeak
        self.lid, self.reach, self.crease, self.close, self.almond = lid, reach, crease, close, almond
        self.gaze = unit(gaze) if gaze is not None else self.F[:, 2]
        self.iris = iris; self.kw = kw

    def dir(self, yaw, pitch):
        yaw, pitch = np.asarray(yaw), np.asarray(pitch)
        d = np.stack([np.sin(yaw) * np.cos(pitch), np.sin(pitch), np.cos(yaw) * np.cos(pitch)], -1)
        return d @ self.F.T

    def angles(self, p):
        q = (np.asarray(p) - self.c) @ self.F
        return np.arctan2(q[..., 0], q[..., 2]), np.arctan2(q[..., 1], np.hypot(q[..., 0], q[..., 2]))

    def mid(self, u): return self.tilt * u * self.w * 0.5

    def lidline(self, u, upper, top=None, bot=None):
        """pitch of the lid edge at u in -1 (inner) .. 1 (outer)."""
        top = self.top if top is None else top; bot = self.bot if bot is None else bot
        pk = self.peak if upper else self.bpeak
        uu = np.clip(u, -1, 1); s = (uu + 1) / 2
        g = math.log(0.5) / math.log(0.5 + pk * 0.25)
        prof = np.sin(np.pi * s ** g) ** self.almond
        return self.mid(uu) + (top if upper else -bot) * prof

    def outline(self, n):
        """n points round the opening starting at the outer corner, going over the top. returns u, upper flag, yaw, pitch"""
        h = n // 2
        th = np.arange(n) / n * TAU
        u = np.cos(th); upper = np.arange(n) < h
        yaw = u * self.w
        pitch = np.where(upper, self.lidline(u, True), self.lidline(u, False))
        return u, upper, yaw, pitch


class Mouth:
    def __init__(self, seam, hinge, lip=(0.012, 0.014), full=(0.006, 0.007), reach=None, depth=None, gap=0.0,
                 corner=0.3, open=0.32, teeth=None, bag=1.0, inward=None, **kw):
        """seam: 3D points from the centre of the lips to the left corner."""
        self.seam = A(seam); self.hinge = A(hinge)
        self.lip = lip if np.ndim(lip) else (lip, lip); self.full = full if np.ndim(full) else (full, full)
        self.reach, self.depth, self.gap, self.corner, self.open = reach, depth, gap, corner, open
        self.teeth = teeth or {}; self.bag = bag; self.inward = inward; self.kw = kw


class Head:
    """sc: sculpt of the head (closed, no eye or mouth holes). The left half is built and mirrored.
    base: optional (v, f) full mesh to graft onto; otherwise one is made from sc."""

    def __init__(self, sc, eye, mouth, size, res=1.0, ne=None, nm=None, rings=None, lm=None, density=1.0, extra=(),
                 margin=None, base=None, cell=None, select=None, limit=None, up=(0, 1, 0), tris=None, front=(0, 0, 1), free=False):
        self.sc, self.eye, self.mouth, self.size, self.res = sc, eye, mouth, size, res
        self.ne = ne or max(12, int(round(28 * res / 4)) * 4)
        self.nm = nm or max(8, int(round(14 * res / 2)) * 2)       # segments per half lip
        self.nr = rings or max(3, int(round(6 * res)))
        self.lm = {k: A(v) for k, v in (lm or {}).items()}; self.density = density; self.extra = [A(p) for p in extra]
        self.front = unit(front)
        if base is None:
            cell = cell or size / 70
            b = sc.mesh(cell, tris or int(5000 * res * res + 1500))
            base = (b.v, b.f)
        bv, bf = clip_half(*base)
        # seeds covering the features and the midline between them
        E, M = eye, mouth
        ec = sc.hit(E.c + E.F[:, 2] * E.r * 4, -E.F[:, 2], E.r * 6)
        seeds = [ec] + [sc.proj(E.c + (E.F[:, 0] * a + E.F[:, 1] * b + E.F[:, 2]) * E.r * 1.5, it=10) for a, b in ((1, 0), (-1, 0), (0, 1), (0, -1))]
        seeds += list(sc.proj(M.seam, it=10)) + [sc.proj(p, it=10) for p in self.extra] + [sc.proj(p, it=10) for k, p in self.lm.items() if np.ndim(p) and len(p) == 3]
        seeds = np.array(seeds); seeds[:, 0] = np.maximum(seeds[:, 0], 0)
        if free: seeds = seeds[np.abs(sc.d(seeds)) < size * 0.02]       # drop seeds whose projection ran away
        top = seeds[np.argmax(seeds @ unit(up))].copy(); top[0] = 0
        mid = np.array([sc.proj(mix(top, M.seam[0], t) + self.front * size * 0.1, it=12) for t in np.linspace(0, 1, 8)]); mid[:, 0] = 0
        if free: mid = mid[np.abs(sc.d(mid)) < size * 0.02]
        self.ch = Chart(sc, bv, bf, np.concatenate([seeds, mid]), margin or size * 0.22, up, select, limit, M.seam if free else None)
        self.build()

    # ------------------------------------------------------------ layout
    def build(self):
        ch, E, M, S = self.ch, self.eye, self.mouth, self.size
        V2, V3, F, info, fixed = [], [], [], [], []

        def add(p2, p3, feat, t, a, up, fx=1.0):
            i0 = len(V2); k = len(p2)
            t, a, up, fx = (np.broadcast_to(np.asarray(q, float), k) for q in (t, a, up, fx))
            for j in range(k):
                V2.append(np.asarray(p2[j], float)); V3.append(np.asarray(p3[j], float)); info.append((feat, t[j], a[j], up[j])); fixed.append(fx[j])
            return np.arange(i0, i0 + k)

        fine, coarse = S * 0.026 / (self.res * self.density), S * 0.06 / (self.res * self.density)
        border2 = ch.uv[ch.outer]; border_tree = cKDTree(resample(border2, 300))
        free = ch.free
        region = np.concatenate([border2, ch.uv[ch.mid[1:-1]]])

        # ---------------- mouth (half)
        m = self.nm
        seam3 = resample(spline(M.seam, per=8) if len(M.seam) > 2 else M.seam, m + 1)
        seam3 = self.sc.proj(seam3); seam3[0, 0] = 0
        seam2 = ch.to2(seam3)
        if free: s0 = ch.arc_of(seam3[0]); seam2[0] = ch.along(s0)
        else: seam2[0, 0] = 0
        for _ in range(3): seam2[1:-1] = 0.5 * seam2[1:-1] + 0.25 * (seam2[:-2] + seam2[2:])
        self.seam3, self.seam2 = seam3, seam2
        L2 = np.linalg.norm(np.diff(seam2, axis=0), axis=1).sum(); L3 = np.linalg.norm(np.diff(seam3, axis=0), axis=1).sum()
        k2 = L2 / L3; self.k2 = k2; self.mw = L3
        T2 = unit(np.gradient(seam2, axis=0)); T2[0] = unit(T2[1] * [1, 0.3])
        for _ in range(4): T2[1:-1] = unit(T2[:-2] + T2[1:-1] * 2 + T2[2:])
        N2 = np.stack([-T2[:, 1], T2[:, 0]], 1)
        a = np.linspace(0, 1, m + 1)
        nc = max(2, int(round(3 * self.res)))
        reach = M.reach or L3 * 0.6
        ru, rl, rc = (np.array(M.kw.get('reach3', (reach * 0.8, reach, reach * 0.8))) * k2)

        def mloop(du, dl, dc, shape=1.0):
            pw = M.kw.get('taper', 2.2)
            pr = np.clip(1 - a ** pw, 0, 1) ** 0.6
            ou = du * (1 - shape + shape * pr); ol = dl * (1 - shape + shape * pr)
            cmin = min(dc, max(du, dl)); ramp = sstep(0.4, 1.0, a)
            ou = np.maximum(ou, cmin * 0.8 * ramp); ol = np.maximum(ol, cmin * 0.8 * ramp)
            up_ = seam2 + N2 * ou[:, None]; lo_ = seam2 - N2 * ol[:, None]
            ang = np.linspace(0, math.pi, 2 * nc + 1)[1:-1]
            c0 = seam2[-1]; t0, n0 = T2[-1], N2[-1]
            fan = np.array([c0 + n0 * math.cos(q) * mix(ou[-1], ol[-1], q / math.pi) + t0 * math.sin(q) * dc for q in ang])
            if free:
                # the first point of each lip walks along the curved midline and its neighbours follow
                bend = (1 - sstep(0, 0.5, a))[:, None]
                up_ = up_ + (ch.along(s0 + ou[0]) - up_[0]) * bend; lo_ = lo_ + (ch.along(s0 - ol[0]) - lo_[0]) * bend
                return np.concatenate([up_, fan, lo_[::-1]])
            P = np.concatenate([up_, fan, lo_[::-1]])
            P[0] = (0, seam2[0, 1] + ou[0]); P[-1] = (0, seam2[0, 1] - ol[0])
            P[1:-1, 0] = np.maximum(P[1:-1, 0], 2e-3 * S)
            return P

        along = np.concatenate([a, np.ones(2 * nc - 1), a[::-1]])
        side = np.concatenate([np.ones(m + 1), np.cos(np.linspace(0, math.pi, 2 * nc + 1)[1:-1]), -np.ones(m + 1)])
        self.m_along, self.m_side = along, side
        lipu, lipl = M.lip[0] * k2, M.lip[1] * k2
        gap = max(M.gap * k2, S * 4e-4)
        nl = max(2, int(round(3 * self.res))); no = max(2, self.nr - 1)
        # shrink the mouth patch until it sits inside the region
        for _ in range(20):
            o2 = mloop(ru, rl, rc, 0.25)
            ends = (s0 - rl > fine and s0 + ru < ch.arc[-1] - fine) if free else (ch.uv[ch.mid[0], 1] < o2[-1, 1] - fine and ch.uv[ch.mid[-1], 1] > o2[0, 1] + fine)
            if inside(o2[1:-1], region).all() and border_tree.query(o2)[0].min() > fine and ends: break
            ru, rl, rc = max(ru * 0.92, lipu * 1.5), max(rl * 0.92, lipl * 1.5), max(rc * 0.92, lipu)
        sched = []
        for i in range(nl + 1):
            t = i / nl
            sched.append((t, mloop(gap + lipu * t, gap + lipl * t, gap * 2 + (lipu + lipl) * 0.15 * t, 1.0)))
        for i in range(1, no + 1):
            t = i / no; tt = t ** 1.15
            sched.append((1 + t, mloop(mix(lipu, ru, tt), mix(lipl, rl, tt), mix((lipu + lipl) * 0.15, rc, tt), 1 - 0.75 * tt)))
        self.m_out2 = sched[-1][1]

        # ---------------- eye
        n = self.ne; u, upper, yaw, pitch = E.outline(n)
        th = np.arange(n) / n * TAU; cu, su = np.cos(th), np.sin(th)
        rim3 = E.c + E.dir(yaw, pitch) * E.r * (1 + E.lid)
        rim2 = ch.to2(self.sc.proj(rim3, it=10))
        # outer loop laid out in the chart around the rim, so it is always well formed
        cen = rim2.mean(0)
        # chart directions of the eye's axes
        ax2 = unit(ch.to2(self.sc.proj(E.c + (E.F[:, 2] + E.F[:, 0] * 0.8) * E.r, it=10)) - cen)
        ay2 = np.array([-ax2[1], ax2[0]])
        if ay2 @ (ch.to2(self.sc.proj(E.c + (E.F[:, 2] + E.F[:, 1] * 0.8) * E.r, it=10)) - cen) < 0: ay2 = -ay2
        rel = rim2 - cen; hw = np.abs(rel @ ax2).max(); hh_t = (rel @ ay2).max(); hh_b = -(rel @ ay2).min()
        ext = E.kw.get('ext', 1.0); ex, et, eb = ext if np.ndim(ext) else (ext, ext, ext)
        grow = E.r * (E.reach - 1) * 0.9
        ow = hw + grow * ex; ot = hh_t + grow * 1.05 * et; ob = hh_b + grow * 0.95 * eb
        # squarish ellipse
        sq = lambda z: np.sign(z) * np.abs(z) ** 0.85
        out2 = cen + np.outer(sq(cu) * ow, ax2) + np.outer(np.where(su > 0, sq(su) * ot, sq(su) * ob), ay2)
        full_m = self.m_out2 if free else np.concatenate([self.m_out2, self.m_out2[-2:0:-1] * [-1, 1]])
        if free: midtree = cKDTree(resample(ch.curve, 300))
        mtree = cKDTree(resample(full_m, 300, True))
        lim = np.ones(n)
        for _ in range(60):
            o2 = cen + (out2 - cen) * lim[:, None]
            near_mid = (midtree.query(o2)[0] < fine) if free else (o2[:, 0] < max(fine * 0.8, S * 0.012))
            bad = inside(o2, full_m) | (mtree.query(o2)[0] < fine * 1.2) | near_mid | ~inside(o2, region) | (border_tree.query(o2)[0] < fine)
            if not bad.any(): break
            lim[bad] *= 0.96
        for _ in range(4): lim = np.minimum(lim, 0.25 * np.roll(lim, 1) + 0.5 * lim + 0.25 * np.roll(lim, -1) + 0.01); lim = 0.25 * np.roll(lim, 1) + 0.5 * lim + 0.25 * np.roll(lim, -1)
        out2 = cen + (out2 - cen) * lim[:, None]
        # never inside the rim
        d_o = np.linalg.norm(out2 - cen, axis=1); d_r = np.linalg.norm(rim2 - cen, axis=1)
        if free:
            # keep each spoke pointing its own way so the loop cannot fold
            d_o = np.maximum(d_o, d_r * 1.25)
            for _ in range(3): d_o = np.maximum(0.25 * np.roll(d_o, 1) + 0.5 * d_o + 0.25 * np.roll(d_o, -1), d_r * 1.15)
            out2 = cen + unit(out2 - cen) * d_o[:, None]
        else: out2 = np.where((d_o < d_r * 1.25)[:, None], cen + unit(rim2 - cen) * (d_r * 1.25)[:, None], out2)
        out3 = ch.to3(out2)

        prev = None; erings = []
        hold, bl = E.kw.get('hold', 0.1), E.kw.get('blend', 0.9)
        for i in range(self.nr + 1):
            t = i / self.nr; tt = t ** 1.25
            p2 = rim2 + (out2 - rim2) * tt
            skin = ch.to3(p2) if i < self.nr else out3
            d0 = unit(rim3 - E.c); d1 = unit(skin - E.c)
            dl = unit(d0 + (d1 - d0) * min(1, tt * 1.0))
            lidp = E.c + dl * E.r * (1 + E.lid * (1 + 0.8 * t))
            w = sstep(hold, bl, t)
            p3 = lidp * (1 - w) + skin * w
            cr = E.crease * np.exp(-((t - E.kw.get('crease_at', 0.5)) / 0.14) ** 2) * np.where(upper, 1.0, E.kw.get('lcrease', 0.3)) * np.clip(1 - np.abs(u) ** 3, 0, 1)
            p3 = p3 - unit(p3 - E.c) * (cr * E.r * 0.08)[:, None]
            q = p3 - E.c; l = np.linalg.norm(q, axis=1, keepdims=True)
            p3 = E.c + q / l * np.maximum(l, E.r * (1 + E.lid * (1 - 0.3 * t)))
            if i == self.nr: p3 = out3
            idx = add(p2, p3, 1, t, u, np.where(upper, 1.0, -1.0), 1.0 if i < self.nr else 0.5)
            erings.append(idx)
            if prev is not None: F.append(bridge(prev, idx))
            prev = idx
        self.erings = erings

        prev = None; mrings = []
        for t, p2 in sched:
            p3 = ch.to3(p2); p3[0, 0] = 0; p3[-1, 0] = 0
            nrm = self.sc.n(p3, S * 0.01)
            prof = np.clip(1 - along ** 2.5, 0, 1) ** 0.7
            full = np.where(side > 0, M.full[0], M.full[1]) * prof
            h = full * (np.sin(np.pi * (0.12 + 0.88 * t)) ** 0.8) - full * 0.35 * (1 - t) ** 3 if t <= 1 else np.zeros(len(p2))
            h = h - M.kw.get('tuck', max(M.full) * 0.9) * sstep(0.7, 1.0, along) * max(0, 1 - t / 1.5)
            p3 = p3 + nrm * h[:, None]; p3[0, 0] = 0; p3[-1, 0] = 0
            idx = add(p2, p3, 2, t, along, side, 1.0 if t < 2 else 0.5)
            mrings.append(idx)
            if prev is not None: F.append(bridge(prev, idx, closed=False))
            prev = idx
        self.mrings = mrings

        # ---------------- fill
        feat_pts = np.concatenate([out2, self.m_out2] + ([ch.to2(self.sc.proj(np.array(self.extra), it=10))] if self.extra else []))
        ftree = cKDTree(feat_pts); fall = S * 0.25
        spacing = lambda P: fine + (coarse - fine) * sstep(0, fall, ftree.query(P)[0])

        def adaptive(y0, y1):
            if free:
                ss = np.linspace(y0, y1, 200); P = ch.along(ss); s = spacing(P)
                cnt = np.concatenate([[0], np.cumsum(np.abs(np.diff(ss)) / s[1:])]); k = max(1, int(round(cnt[-1])))
                return ch.along(np.interp(np.linspace(0, cnt[-1], k + 1), cnt, ss))[1:-1]
            ys = np.linspace(y0, y1, 200); P = np.stack([np.zeros(200), ys], 1); s = spacing(P)
            cnt = np.concatenate([[0], np.cumsum(np.abs(np.diff(ys)) / s[1:])]); k = max(1, int(round(cnt[-1])))
            return np.stack([np.zeros(k + 1), np.interp(np.linspace(0, cnt[-1], k + 1), cnt, ys)], 1)[1:-1]

        def addfill(p, p3=None, fx=0.0):
            p = np.asarray(p).reshape(-1, 2)
            if p3 is None:
                p3 = ch.to3(p)
                if len(p): p3[(p[:, 0] == 0) | (free and fx == 1.0), 0] = 0
            return add(p, p3, 0, 0, 0, 0, fx)
        ie = addfill(border2, ch.v[ch.outer], 1.0)
        if free:
            it = addfill(adaptive(ch.arc[-1], s0 + ru), fx=1.0); ib = addfill(adaptive(s0 - rl, 0.0), fx=1.0)
        else:
            it = addfill(adaptive(border2[0, 1], V2[mrings[-1][0]][1]), fx=1.0)
            ib = addfill(adaptive(V2[mrings[-1][-1]][1], border2[-1, 1]), fx=1.0)
        outer = np.concatenate([ie[:1], it, mrings[-1], ib, ie[::-1][:-1]]).astype(int)
        O2 = np.array([V2[i] for i in outer]); H2 = np.array([V2[i] for i in erings[-1]])
        ifill = addfill(fill2d(O2, [H2], spacing, seed=3))
        allidx = np.concatenate([outer, erings[-1], ifill]).astype(int)
        Q = np.array([V2[i] for i in allidx]); no_, nh = len(outer), len(erings[-1])
        ov, tf, orig = cdt(Q, np.concatenate([loop_edges(np.arange(no_)), loop_edges(np.arange(nh) + no_)]))
        if (orig < 0).any() or len(ov) != len(Q):
            self.debug = (Q, O2, H2); raise RuntimeError('face chart constraints cross; enlarge margin or shrink patches')
        c = ov[tf].mean(1); tf = tf[inside(c, O2) & ~inside(c, H2)]
        F.append(allidx[orig[tf]])

        V2 = np.array(V2); V3 = np.array(V3); F = np.concatenate(F); info = np.array(info); fixed = np.array(fixed)
        e1, e2 = V2[F[:, 1]] - V2[F[:, 0]], V2[F[:, 2]] - V2[F[:, 0]]
        cw = e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0] < 0
        F[cw] = F[cw][:, ::-1]

        Madj = adjacency(len(V3), F); free = fixed < 1
        onmid = V2[:, 0] == 0
        if ch.free:
            onmid = np.zeros(len(V2), bool); onmid[np.concatenate([it, ib, [ie[0], ie[-1]]] + [r[[0, -1]] for r in mrings]).astype(int)] = True
        V3[onmid, 0] = 0
        for _ in range(6):
            V3n = smooth(V3, Madj, 1, 0.5, fixed)
            V3[free] = self.sc.proj(V3n[free], it=3, step=S * 0.02)
        soft = np.where((info[:, 0] == 1) & (info[:, 1] > 0.55), 0.4, np.where((info[:, 0] == 2) & (info[:, 1] > 1.3), 0.5, np.where(info[:, 0] == 0, 0.2, 1.0)))
        soft[onmid] = 1; soft[ie] = 1
        for _ in range(4): V3 = smooth(V3, Madj, 1, 0.5, soft)
        V3[onmid, 0] = 0; V3[:, 0] = np.maximum(V3[:, 0], 0)
        V3[~onmid, 0] = np.maximum(V3[~onmid, 0], 1e-6)

        # ---------------- stitch to the rest of the base mesh
        nface = len(V3)
        if len(ch.rest_f):
            remap = -np.ones(len(ch.base_v), int); remap[ch.idx[ch.outer]] = ie
            used = np.unique(ch.rest_f); new = used[remap[used] < 0]; remap[new] = nface + np.arange(len(new))
            RV = ch.base_v[new]; RF = remap[ch.rest_f]
            # match winding with the face
            RF = self._match(RF, F, ie)
            V3 = np.concatenate([V3, RV]); F = np.concatenate([F, RF])
            V2 = np.concatenate([V2, np.zeros((len(RV), 2))]); info = np.concatenate([info, np.tile([-1.0, 0, 0, 0], (len(RV), 1))])
        self.nface = nface
        self.half = dict(V2=V2, V3=V3, F=F, info=info)
        self._assemble()

    # ------------------------------------------------------------ full mesh with lids and mouth bag
    def _assemble(self):
        H = self.half; E, M = self.eye, self.mouth
        V3, F, info, V2 = H['V3'], H['F'], H['info'], H['V2']
        n0 = len(V3)
        verts = [V3]; infos = [info]; uvs = [V2]; faces = [F]; cnt = n0
        def add(p, feat, t, a, up, uv=None):
            nonlocal cnt
            k = len(p); verts.append(p); infos.append(np.stack([np.full(k, feat), np.broadcast_to(t, k), np.broadcast_to(a, k), np.broadcast_to(up, k)], 1))
            uvs.append(uv if uv is not None else np.zeros((k, 2))); i = np.arange(cnt, cnt + k); cnt += k; return i

        # inner lid: margin thickness then a tuck behind the eyeball
        r0 = self.erings[0]; u, up = info[r0, 2], info[r0, 3]
        d0 = unit(V3[r0] - E.c)
        cen = unit(d0.mean(0))
        r1 = add(E.c + unit(d0 + (cen - d0) * 0.02) * E.r * 1.005, 1, -0.5, u, up, V2[r0])
        r2 = add(E.c + unit(d0 - (cen - d0) * 0.25) * E.r * 0.93, 1, -1.0, u, up, V2[r0])
        b1 = bridge(r1, r0); b2 = bridge(r2, r1)
        faces += [self._match(b1, F, r0), ]
        faces += [self._match(b2, faces[-1], r1)]

        # inner lips and the oral cavity, built round a dental arch
        m0 = self.mrings[0]; al, sd = info[m0, 2], info[m0, 3]
        P0 = V3[m0]; m = self.nm; seam = self.seam3; u = self.mw
        inward = unit(M.inward) if M.inward is not None else unit((M.hinge - seam[0]) * [0, 0.25, 1])
        self.inward = inward
        upv = unit(np.cross([1, 0, 0], -inward)); upv = upv if upv[1] > 0 else -upv
        if 'up' in M.kw: upv = unit(M.kw['up']); inward = self.inward = unit(inward - upv * (inward @ upv))
        self.mup = upv
        sn = self.sc.n(seam, self.size * 0.03); sn[0, 0] = 0; sn = unit(sn - np.outer(sn @ upv, upv) * 0.7)
        self.sn = sn
        thick = M.kw.get('thick', max((M.lip[0] + M.lip[1]) * 0.5, u * 0.1)); self.thick = thick
        o0 = seam[0] * [0, 1, 1]
        # arch half-width and length from the seam's extent in the oral frame
        rel = seam - o0; sw = rel[:, 0].max(); sl = (rel @ inward).max()
        aw = M.kw.get('archw', sw * 0.78); alen = M.kw.get('archl', max(sl * 1.1 + u * 0.25, u * 0.75))
        aset = M.kw.get('set', thick * 1.5); ah = M.kw.get('cavh', u * 0.42)
        self.cavh = ah
        def arch(s, grow=0.0):
            """Point on the left half of the dental arch, s 0..1 front to back."""
            s = np.asarray(s, float); th_ = s * math.pi / 2
            ex = M.kw.get('archp', 2.4)
            x = (aw + grow) * np.sin(th_) ** (2 / ex)
            z = aset - grow + (alen + grow) * (1 - np.cos(th_) ** (2 / ex))
            return o0 + np.multiply.outer(x, [1, 0, 0]) + np.multiply.outer(z, inward) + upv * M.kw.get('archy', 0.0)
        self.arch = arch; self.o0 = o0
        depth = M.depth or (aset + alen * 1.25); self.depth = depth
        self.bagc = o0 + inward * (aset + alen * 0.6)
        clear = thick * 0.7
        def contain(p, c=clear):
            p = np.array(p, float)
            for _ in range(4):
                dd = self.sc.d(p); out = dd > -c
                if not out.any(): break
                p[out] -= self.sc.n(p[out], self.size * 0.01) * (dd[out] + c)[:, None]
            p[:, 0] = np.maximum(p[:, 0], 0); return p
        self.contain = contain
        ai = np.minimum((al * m).round().astype(int), m)
        loc_in = unit(-sn[ai] * 0.6 + inward * 0.6)
        # cavity parameter for each loop vertex: 0 centre .. 1 corner
        cs = np.where(np.abs(sd) > 0.99, al, 1.0)
        wall = arch(cs * 0.92, grow=thick * 0.5)
        hgt = ah * (0.35 + 0.65 * (1 - cs ** 3)) 
        rings_ = []
        seal = M.kw.get('seal', 0.12)
        r1 = P0 + loc_in * thick * 0.55 - np.outer(sd * thick * seal, upv)
        r2 = mix(P0 + loc_in * thick * 1.2, wall, 0.5) + np.outer(sd * hgt * 0.55, upv)
        r3 = wall + inward * thick * 0.3 + np.outer(sd * hgt, upv)
        backc = o0 + inward * depth
        ang = np.linspace(0, math.pi, len(m0))
        ell = lambda c, w, h: c + np.outer(np.sin(ang) * w, [1, 0, 0]) + np.outer(np.cos(ang) * h, upv)
        r4 = mix(r3 + inward * alen * 0.3, ell(o0 + inward * (aset + alen * 0.95), aw * 0.95, ah * 0.95), 0.6)
        r5 = ell(backc, aw * 0.55, ah * 0.6)
        seq = [(0.15, r1), (0.4, r2), (0.6, r3), (0.8, r4), (1.0, r5)]
        if 'gape' in M.kw:
            # long snouts: the cavity follows the lips inward, then closes over the palate and floor
            ins, hu, hl = M.kw['gape']
            hn = unit(sn - np.outer(sn @ upv, upv)); hn[0] = -inward
            for _ in range(4): hn[1:-1] = unit(hn[:-2] + hn[1:-1] * 2 + hn[2:])
            hn = hn[ai]; base = seam[ai]
            hh = np.where(sd > 0, hu, hl) * (1 - 0.8 * sstep(0.6, 1.0, cs)) * sd
            w1 = base - hn * ins
            mid_ = base * [0, 1, 1] + inward * ins * (1 - cs)[:, None]
            r1 = base - hn * ins * 0.45 - np.outer(sd * thick * seal, upv)
            r2 = w1 + np.outer(hh * 0.7, upv)
            r3 = mix(w1, mid_, 0.45) + np.outer(hh, upv)
            r4 = mix(mix(w1, mid_, 0.8) + inward * sl * 0.25, ell(backc - inward * sl * 0.15, aw * 0.8, (hu + hl) * 0.5), 0.6)
            r5 = ell(backc, aw * 0.5, (hu + hl) * 0.35)
            seq = [(0.15, r1), (0.4, r2), (0.6, r3), (0.8, r4), (1.0, r5)]
        if self.res < 0.6: seq = [(0.15, r1), (0.5, r3), (1.0, r5)]
        prev = m0; prevf = F; self.brings = []
        for t, p in seq:
            p = np.array(p)
            if t > 0.2: p = contain(p)
            p[0, 0] = 0; p[-1, 0] = 0; p[1:-1, 0] = np.maximum(p[1:-1, 0], 1e-5)
            idx = add(p, 2, -t, al, sd, V2[m0])
            bf = self._match(bridge(idx, prev, closed=False), prevf, prev)
            faces.append(bf); prev, prevf = idx, bf; self.brings.append(idx)
        cidx = add(contain((backc + inward * u * 0.15)[None]) * [0, 1, 1], 2, -1.2, 0.0, 0.0, V2[m0[:1]])
        cap = np.stack([prev[:-1], prev[1:], np.full(len(prev) - 1, cidx[0])], 1)
        faces.append(self._match(cap, prevf, prev))

        V = np.concatenate(verts); I = np.concatenate(infos); UV = np.concatenate(uvs); FF = np.concatenate(faces)
        # mirror
        mid = np.abs(V[:, 0]) < 1e-9
        V[mid, 0] = 0
        mp = np.arange(len(V)); k = (~mid).sum(); mp[~mid] = len(V) + np.arange(k)
        self.mp = mp
        Vall = np.concatenate([V, V[~mid] * [-1, 1, 1]]); Iall = np.concatenate([I, I[~mid]]); UVall = np.concatenate([UV, UV[~mid] * [-1, 1]])
        Fall = np.concatenate([FF, mp[FF][:, ::-1]])
        lr = np.concatenate([np.where(mid, 0, 1.0), -np.ones(k)])
        be = boundary(Fall); ei = np.unique(be) if len(be) else np.zeros(0, int); self.edge_idx = ei[Iall[ei, 1] >= 0]
        mesh = Mesh(Vall, Fall, feat=Iall[:, 0], ft=Iall[:, 1], fa=Iall[:, 2], fu=Iall[:, 3], lr=lr, c2=UVall)
        self.skin = mesh; self.nskin = len(Vall)
        self._fields()

    def _match(self, newf, oldf, ring):
        """Flip newf if it runs the same way as oldf along shared edges."""
        rs = set(ring.tolist())
        oe = set()
        for f in oldf[np.isin(oldf, ring).sum(1) >= 2]:
            for i in range(3):
                a, b = int(f[i]), int(f[(i + 1) % 3])
                if a in rs and b in rs: oe.add((a, b))
        same = opp = 0
        for f in newf[:200]:
            for i in range(3):
                e = (int(f[i]), int(f[(i + 1) % 3]))
                if e in oe: same += 1
                elif e[::-1] in oe: opp += 1
        return newf[:, ::-1].copy() if same > opp else newf

    def ring(self, idx, side=1): return idx if side > 0 else self.mp[idx]

    # ------------------------------------------------------------ semantic fields
    def _fields(self):
        m = self.skin; V = m.v; E, M, S = self.eye, self.mouth, self.size
        feat, ft, fa, fu = m['feat'], m['ft'], m['fa'], m['fu']
        outer = (ft >= 0)
        e = edges_of(m.f); e = np.unique(e, axis=0)
        # graph over the outer skin only
        eo = e[outer[e[:, 0]] & outer[e[:, 1]]]
        w = np.linalg.norm(V[eo[:, 0]] - V[eo[:, 1]], axis=1) + 1e-9
        G = sparse.coo_matrix((w, (eo[:, 0], eo[:, 1])), (len(V), len(V))).tocsr()
        self.G = G
        lipm = (feat == 2) & (ft == 0)
        up_src = np.where(lipm & (fu > 0.5) & (fa < 0.8))[0]; lo_src = np.where(lipm & (fu < -0.5) & (fa < 0.8))[0]
        du = dijkstra(G, False, up_src, min_only=True); dl = dijkstra(G, False, lo_src, min_only=True)
        big = S * 3; du = np.minimum(du, big); dl = np.minimum(dl, big)
        self.du, self.dl = du, dl
        eye_src = np.where((feat == 1) & (ft == 0))[0]
        self.de = np.minimum(dijkstra(G, False, eye_src, min_only=True), big)

        # jaw weight
        mw = self.mw
        corner = self.seam3[-1]; c0 = self.seam3[0]
        g = sstep(-0.25 * mw, 0.25 * mw, du - dl)                     # 1 on the lower side
        near = sstep(1.3 * mw, 0.3 * mw, np.minimum(du, dl))
        # geometric: below the plane through the mouth corners and hinge
        ax = unit(c0 - M.hinge); nrm = unit(np.cross([1, 0, 0], ax))
        if nrm[1] < 0: nrm = -nrm
        self.jax, self.jn = ax, nrm
        h = (V - corner) @ nrm
        # tilt the dividing plane up toward the hinge
        fwd = (V - M.hinge) @ ax; span = (corner - M.hinge) @ ax
        geo_ = sstep(0.25 * mw, -0.35 * mw, h - M.kw.get('jtilt', 0.0) * (span - fwd))
        jw = mix(geo_, g, near)
        # along the lips the corners move half way
        lipzone = (feat == 2)
        # share of the jaw's motion along the lips: corners travel about `corner` of the way
        cw = M.corner; ramp = sstep(M.kw.get('cstart', 0.3), 1.0, fa) ** 1.3
        upperw = cw * ramp; lowerw = 1 - (1 - cw) * ramp
        lipw = np.where(fu >= 0, mix(cw, upperw, fu), mix(cw, lowerw, -fu))
        self.lipw = lipw
        blendw = np.where(lipzone, 1 - sstep(0.6, 2.0, ft), 0)
        jw = mix(jw, lipw, blendw)
        # fade toward the hinge and down the throat
        fade = sstep(-0.1 * span, M.kw.get('jfade', 0.75) * span, fwd)
        under = M.kw.get('under', 1.6 * mw)
        fade = fade * sstep(-under * 1.5, -under * 0.8, h)
        if 'jmask' in M.kw: fade = fade * M.kw['jmask'](V)
        jw = jw * np.maximum(fade, blendw * (ft <= 1))
        # bag
        inner = (feat == 2) & (ft < 0)
        jw[inner] = mix(lipw[inner], 0.5 - 0.5 * np.sign(fu[inner]) * np.minimum(1, np.abs(fu[inner]) * 2), sstep(0.15, 0.55, -ft[inner]))
        jw[inner & (ft < -1.1)] = 0.3
        jw[(feat == 1)] = 0
        Madj = m.adj(); self.adj = Madj
        pin = ((feat == 2) & (ft <= 0.5)) | (feat == 1)
        jw = smooth(jw, Madj, 6, 0.5, pin.astype(float))
        # keep the rim of the head still
        if len(self.edge_idx):
            dr = np.minimum(dijkstra(G, False, self.edge_idx, min_only=True), big); self.drim = dr
            rimfade = sstep(0, S * M.kw.get('rimfade', 0.12), dr)
            jw = np.where(outer, jw * rimfade, jw)
        else: self.drim = np.full(len(V), big); rimfade = np.ones(len(V))
        self.rimfade = np.where(outer, rimfade, 1.0)
        self.jw = jw
        m.a['jaw'] = jw

        # landmarks
        lm = self.lm
        ec = E.c; r = E.r
        def on(p): return self.sc.proj(A(p)[None], it=12)[0]
        X, Y, Z = E.F[:, 0], E.F[:, 1], E.F[:, 2]
        lm.setdefault('brow_in', on(ec + (-X * 0.75 + Y * 1.25 + Z * 0.8) * r))
        lm.setdefault('brow_mid', on(ec + (X * 0.1 + Y * 1.55 + Z * 0.8) * r))
        lm.setdefault('brow_out', on(ec + (X * 1.2 + Y * 1.25 + Z * 0.5) * r))
        lm.setdefault('cheek', on(mix(ec - Y * r * 2.2, corner, 0.35) + X * r * 0.5))
        lm.setdefault('nose', on(mix(c0, ec * [0, 1, 1], 0.5) + A([0, 0, r * 2])))
        lm.setdefault('ala', on(mix(c0, ec * [0, 1, 1], 0.42) + A([r * 0.9, 0, r])))
        lm.setdefault('chin', on(c0 - self.mup * mw * 0.9))
        for k in lm: lm[k] = A(lm[k])
        lm['corner'] = corner; lm['mouth'] = c0; lm['eye'] = ec

    def normals(self):
        """Smooth normals: the sculpt's own away from lids and lips."""
        m = self.skin; n = vnormals(m.v, m.f); feat, ft = m['feat'], m['ft']
        w = np.where(feat <= 0, 1.0, np.where(feat == 1, sstep(0.6, 1.0, ft), sstep(1.2, 2.0, ft)))
        sn = self.sc.n(m.v, self.size * 0.004)
        w = w * sstep(0.5, 0.8, (sn * n).sum(1))
        return unit(n * (1 - w[:, None]) + sn * w[:, None])
