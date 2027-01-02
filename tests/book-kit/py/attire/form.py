"""The dress form: a body measured into landmarks, cross-section profiles and a distance field.
Nothing here depends on a particular base mesh."""
import functools
import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree, ConvexHull
from .geo import *
from .rig import *
from .field import SDF, Rays, sample_surface

TAU = 2 * np.pi
# Reference heights on a 1.8 m adult. Garment specs quote heights in these units.
REF = dict(ground=0.0, ankle=0.08, knee=0.50, crotch=0.82, hip=0.95, waist=1.10, chest=1.30, shoulder=1.44, neck=1.52, chin=1.57, eye=1.69, crown=1.80)


def hull_radius(Q, ang):
    """Radius of the convex hull of 2D points Q (x, z) around the origin for each angle (0 = +z, +pi/2 = +x)."""
    try: H = Q[ConvexHull(Q).vertices]
    except Exception: return np.full(len(ang), np.linalg.norm(Q, axis=1).max() if len(Q) else 0.05)
    d = np.stack([np.sin(ang), np.cos(ang)], 1); a = H; e = np.roll(H, -1, 0) - H
    den = d[:, None, 0] * e[None, :, 1] - d[:, None, 1] * e[None, :, 0]; den = np.where(np.abs(den) < 1e-12, 1e-12, den)
    t = (a[None, :, 0] * e[None, :, 1] - a[None, :, 1] * e[None, :, 0]) / den
    u = (a[None, :, 0] * d[:, None, 1] - a[None, :, 1] * d[:, None, 0]) / den
    return np.where((u >= -1e-6) & (u <= 1 + 1e-6) & (t > 0), t, 0).max(1)


def wrap(a): return (np.asarray(a) + np.pi) % TAU - np.pi


class Tube:
    """Radial profile R[i, j] along an axis. Axis points C[i]; frames (F[i], S[i]); angle 0 along F, +pi/2 along S."""
    def __init__(self, t, C, F, S, R):
        self.t, self.C, self.F, self.S, self.R = map(np.asarray, (t, C, F, S, R))
        self.n = R.shape[1]; self.ang = np.arange(self.n) / self.n * TAU

    def copy(self, R=None): return Tube(self.t, self.C.copy(), self.F, self.S, (self.R if R is None else R).copy())

    def _i(self, t): return np.interp(t, self.t, np.arange(len(self.t)))

    def _lin(self, A, t):
        f = self._i(t); i = np.minimum(f.astype(int), len(self.t) - 2); u = (f - i)[..., None]
        return A[i] * (1 - u) + A[i + 1] * u

    def centre(self, t):
        t = np.asarray(t, float); c = self._lin(self.C, t)
        # extrapolate beyond the ends
        lo = np.minimum(t - self.t[0], 0)[..., None]; hi = np.maximum(t - self.t[-1], 0)[..., None]
        return c + lo * (self.C[1] - self.C[0]) / (self.t[1] - self.t[0]) + hi * (self.C[-1] - self.C[-2]) / (self.t[-1] - self.t[-2])

    def dir(self, t, a):
        t, a = np.broadcast_arrays(np.asarray(t, float), np.asarray(a, float))
        return np.cos(a)[..., None] * self._lin(self.F, t) + np.sin(a)[..., None] * self._lin(self.S, t)

    def r(self, t, a):
        t, a = np.broadcast_arrays(np.asarray(t, float), np.asarray(a, float))
        f = self._i(t); g = (a / TAU % 1.0) * self.n
        R = np.concatenate([self.R, self.R[:, :1]], 1)
        return ndimage.map_coordinates(R, [f.ravel(), g.ravel()], order=1, mode='nearest').reshape(t.shape)

    def at(self, t, a, off=0.0, r=None):
        rr = self.r(t, a) if r is None else r
        t, a, rr = np.broadcast_arrays(np.asarray(t, float), np.asarray(a, float), rr)
        return self.centre(t) + self.dir(t, a) * (rr + off)[..., None]

    def blur(self, st=1.0, sa=1.0): return self.copy(ndimage.gaussian_filter(self.R, (st, sa), mode=('nearest', 'wrap')))

    def girth(self, t):
        P = self.at(np.full(self.n, t), self.ang); return np.linalg.norm(np.roll(P, -1, 0) - P, axis=1).sum()


def _get(b, k, d=None):
    return b.get(k, d) if isinstance(b, dict) else getattr(b, k, d)


class Form:
    """body: dict or object with V, T, joints, W (or J + W), in the T-pose; or V in the fitting pose with `M` (bind->fit matrices)."""
    def __init__(self, body):
        V = np.asarray(_get(body, 'V'), float); T = np.asarray(_get(body, 'T'), np.int64)
        W = np.asarray(_get(body, 'W'), float)
        if W.ndim == 2 and W.shape[1] == 4: W = dense(_get(body, 'J'), W)
        self.nb = max(NB, W.shape[1])
        if W.shape[1] < NB: W = np.pad(W, ((0, 0), (0, NB - W.shape[1])))
        self.parents = list(_get(body, 'parents', PARENTS)); self.bones = list(_get(body, 'bones', BONES))
        self.joints = np.asarray(_get(body, 'joints'), float).reshape(-1, 3)   # bind (T) pose
        M = _get(body, 'M')
        if M is None:
            M, PJ = tailor_pose(self.joints[:NB]); self.VT = V; self.V = skin(V, M, W); self.PJ = PJ
        else:
            self.V = V; self.VT = _get(body, 'VT'); self.PJ = np.asarray(_get(body, 'fit_joints'), float)
            if self.VT is None: self.VT = unskin(V, M, W)
        self.M = np.asarray(M, float); self.T = T; self.W = W
        self.id = _get(body, 'id', 'body'); self.key = digest(np.round(self.V[::7], 4))
        sex = _get(body, 'sex', 0.5); self.sex = {'m': 1.0, 'f': 0.0}.get(sex, sex) if isinstance(sex, str) else float(sex)
        self.age = float(_get(body, 'age', 30) or 30)
        self.minor = bool(_get(body, 'minor', False)) or self.age < 18
        self.region = _get(body, 'region'); self.measures = _get(body, 'measures') or {}; self.topo = _get(body, 'topo')
        self.hair = _get(body, 'hair'); self.skin = _get(body, 'skin')
        self.h = float(self.V[:, 1].max()); self.s = self.h / 1.8
        self.masks = {k: np.asarray(v, float) for k, v in (_get(body, 'masks') or {}).items()}
        self.given = {k: np.asarray(v, float) for k, v in (_get(body, 'landmarks') or {}).items()}
        self.shapes = _get(body, 'shapes') or {}
        self.curves = _get(body, 'curves') or {}
        self.J = {n: self.PJ[i] for i, n in enumerate(self.bones[:len(self.PJ)])}
        self.N = vnormals(self.V, T)
        # canonical weights: helper bones fold onto their canonical ancestor
        Wc = W[:, :NB].copy()
        self.owner = list(range(NB))
        for i in range(NB, W.shape[1]):
            p = self.parents[i]
            while p >= NB: p = self.parents[p]
            nm = self.bones[i] if i < len(self.bones) else ''
            # half-rotation helpers sit on the parent but belong to the limb they follow
            for key, own in (('halfShoulder', 'ua'), ('halfElbow', 'fa'), ('halfHip', 'th'), ('halfKnee', 'sh')):
                if nm.startswith(key) and own + nm[-1] in B: p = B[own + nm[-1]]
            self.owner.append(p)
            Wc[:, p] += W[:, i]
        self.Wc = Wc; self.PW = part_weights(Wc)
        self.part = {p: self.PW[:, i] for i, p in enumerate(PARTS)}
        self.armw = self.part['armL'] + self.part['armR'] + self.part['handL'] + self.part['handR']
        self.legw = self.part['legL'] + self.part['legR'] + self.part['footL'] + self.part['footR']
        self._c = {}
        self._measure()

    def memo(self, k, fn):
        if k not in self._c: self._c[k] = fn()
        return self._c[k]

    # ------------------------------------------------------------ lazy fields
    def tris(self, mask): return self.T[mask[self.T].all(1)]

    @property
    def rays(self): return self.memo('rays', lambda: Rays(self.V, self.T))
    @property
    def S(self): return self.memo('S', lambda: Surface(self.V, self.T))
    @property
    def sdf(self):
        return self.memo('sdf', lambda: cached(f'sdf_{self.key}', lambda: SDF.from_mesh(self.V, self.T, 0.006 * max(self.s, 0.8), 0.12)))
    @property
    def sdf_core(self):
        """Body without arms and hands."""
        def make():
            return cached(f'sdfc_{self.key}', lambda: self._cut_sdf(self.armw < 0.5))
        return self.memo('sdfc', make)

    def _cut_sdf(self, keep, h=None):
        """SDF of a subset of the body; cut openings are capped."""
        T = self.tris(keep); V = self.V; extra = []; caps = []
        for l in loops(T):
            if len(l) < 3: continue
            ci = len(V) + len(extra); extra.append(V[l].mean(0))
            caps.append(np.stack([np.roll(l, -1), l, np.full(len(l), ci)], 1))
        if extra: V = np.concatenate([V, extra]); T = np.concatenate([T] + caps)
        full = self.sdf
        return SDF.from_mesh(V, T, h or full.h, bounds=(full.o, full.o + (np.array(full.G.shape) - 1.5) * full.h))

    @property
    def samples(self):
        def make():
            P, ti, bw = sample_surface(self.V, self.T, spacing=0.006 * self.s)
            return P, (self.PW[self.T[ti]] * bw[..., None]).sum(1)
        return self.memo('samples', make)

    # ------------------------------------------------------------ landmarks
    def _front(self, x, y, back=False):
        x, y = np.broadcast_arrays(np.atleast_1d(x).astype(float), np.atleast_1d(y).astype(float))
        sg = -1 if back else 1
        O = np.stack([x.ravel(), y.ravel(), np.full(x.size, sg * 1.0)], 1)
        d, t, p = self.rays.hit(O, [0, 0, -sg]); p[t < 0] = np.nan
        return p.reshape(x.shape + (3,))

    def _measure(self):
        J, V, s, g = self.J, self.V, self.s, self.given
        L = {}
        eye = (J['eyeL'] + J['eyeR']) / 2
        head = V[self.part['head'] > 0.5]
        crown = head[np.argmax(head[:, 1])].copy(); crown[0] = 0
        hs = (crown[1] - eye[1]) / 0.115   # head scale
        self.hs = hs
        ys = eye[1] + np.linspace(-0.20, 0.10, 301) * hs
        prof = self._front(0.0, ys)[:, 2] - eye[2]
        ok = np.isfinite(prof); prof = np.interp(ys, ys[ok], prof[ok]); rel = (ys - eye[1]) / hs
        def pick(a, b, f=np.argmax):
            k = np.where((rel >= a) & (rel <= b))[0]; return k[f(prof[k])]
        i_n = pick(-0.07, -0.01)
        k = np.where((rel < rel[i_n] - 0.004) & (rel > rel[i_n] - 0.03))[0][::-1]
        sl = np.gradient(ndimage.gaussian_filter1d(prof, 1.5), ys)
        flat = np.where(sl[k] < 0.35)[0]; i_sub = k[flat[0]] if len(flat) else pick(rel[i_n] - 0.02, rel[i_n] - 0.008, np.argmin)
        # menton: where the profile falls back under the chin
        k = np.where((rel < rel[i_n] - 0.05) & (rel > rel[i_n] - 0.13))[0]
        i_c = k[np.argmax(prof[k])]
        drop = np.where((rel < rel[i_c]) & (prof < prof[i_c] - 0.022 * hs))[0]
        i_m = drop.max() if len(drop) else pick(-0.14, -0.10)
        P = lambda i: np.array([0, ys[i], eye[2] + prof[i]])
        L.update(crown=crown, noseTip=P(i_n), subnasale=P(i_sub), chin=P(i_c), menton=P(i_m))
        i_na = pick(-0.015, 0.02, np.argmin); L['nasion'] = P(i_na)
        lips = self.masks.get('lips')
        if lips is not None and (lips > 0.5).any():
            Q = V[lips > 0.5]; my = (Q[:, 1].min() + Q[:, 1].max()) / 2; mw = np.abs(Q[:, 0]).max()
        else:
            my = lerp(ys[i_sub], ys[i_m], 0.36); mw = 0.025 * hs
        L['mouth'] = self._front(0, my)[0]
        L['mouthCornerL'] = self._front(mw, my)[0]
        back = self._front(0.0, eye[1] + np.linspace(-0.03, 0.06, 10) * hs, True)
        L['occiput'] = back[np.nanargmin(back[:, 2])]
        L['forehead'] = self._front(0, eye[1] + 0.05 * hs)[0]
        L['hairline'] = self._front(0, eye[1] + 0.068 * hs)[0]
        L['headCenter'] = np.array([0, eye[1] + 0.012 * hs, (L['forehead'][2] + L['occiput'][2]) / 2 - 0.004 * hs])
        ears = self.masks.get('ears')
        if ears is not None and (ears > 0.5).sum() > 10:
            E = V[(ears > 0.5) & (V[:, 0] > 0)]
        else:
            band = head[(np.abs(head[:, 1] - eye[1] + 0.02 * hs) < 0.04 * hs) & (head[:, 0] > 0) & (head[:, 2] < eye[2] - 0.04 * hs)]
            E = band[band[:, 0] > np.percentile(band[:, 0], 80)]
        ec = E.mean(0); L['earL'] = np.array([np.percentile(E[:, 0], 15), ec[1], ec[2] + 0.004 * hs])
        L['earTopL'] = E[np.argmax(E[:, 1])]; L['earLobeL'] = E[np.argmin(E[:, 1])]
        L['eyeL'] = J['eyeL'].copy()
        L['browMidL'] = self._front(J['eyeL'][0] * 1.05, eye[1] + 0.02 * hs)[0]
        L['nape'] = self._front(0, L['menton'][1] + 0.01 * hs, True)[0]
        L['jawAngleL'] = np.array([L['earL'][0] * 0.85, my - 0.012 * hs, ec[2] + 0.005 * hs])

        # torso
        P_, PW = self.samples
        core = (PW[:, 3:7].sum(1) < 0.5)
        mid = P_[(np.abs(P_[:, 0]) < 0.012 * s) & (P_[:, 1] < J['thL'][1] + 0.05) & (P_[:, 1] > J['shL'][1])]
        cy = np.percentile(mid[:, 1], 1) if len(mid) else J['thL'][1] - 0.1 * s
        cy = np.clip(cy, J['thL'][1] - 0.16 * s, J['thL'][1] - 0.05 * s)
        L['crotch'] = np.array([0, cy, J['thL'][2]])
        for k2, v in g.items(): L[k2] = v
        for k2 in list(L):
            if k2.endswith('L') and k2[:-1] + 'R' not in g: L[k2[:-1] + 'R'] = L[k2] * [-1, 1, 1]
        self.L = L
        self._neck(core)

        # torso profile
        sh = J['uaL'][1]; hip = J['thL'][1]
        Q = P_[core & (np.abs(P_[:, 0]) < 0.32 * s)]
        band = Q[np.abs(Q[:, 1] - lerp(hip, sh, 0.5)) < 0.03]
        self.zc = float((band[:, 2].min() + band[:, 2].max()) / 2)
        self.core_pts = Q
        y0, y1 = 0.02, self.nk['c'][1]
        t = np.linspace(y0, y1, 120); ang = np.arange(72) / 72 * TAU
        R = np.zeros((len(t), 72)); order = np.argsort(Q[:, 1]); Qs = Q[order]
        for i, y in enumerate(t):
            a, b = np.searchsorted(Qs[:, 1], [y - 0.012, y + 0.012]); q = Qs[a:b]
            if y > sh - 0.12 * s: q = q[np.abs(q[:, 0]) < J['uaL'][0] + 0.01]
            R[i] = hull_radius(np.stack([q[:, 0], q[:, 2] - self.zc], 1), ang) if len(q) > 8 else (R[i - 1] if i else 0.1)
        C = np.stack([0 * t, t, 0 * t + self.zc], 1)
        self.torso = Tube(t, C, np.tile([0, 0, 1.], (len(t), 1)), np.tile([1., 0, 0], (len(t), 1)), R).blur(0.8, 0.8)
        width = R[:, 18] + R[:, 54]
        k = np.where((t > hip + 0.08 * s) & (t < sh - 0.2 * s))[0]
        wy = t[k[np.argmin(width[k])]] if len(k) else lerp(hip, sh, 0.3)
        self.y_waist = float(lerp(lerp(hip, sh, 0.30), np.clip(wy, lerp(hip, sh, 0.24), lerp(hip, sh, 0.36)), 0.5))
        # chest line: measured against the lean of the torso so that a forward belly does not drag it down
        front = R[:, 4:10].mean(1) + R[:, 62:68].mean(1); depth = front / 2 + (R[:, 26:32].mean(1) + R[:, 40:46].mean(1)) / 2
        k = np.where((t > sh - 0.19 * s) & (t < sh - 0.10 * s))[0]
        c0 = sh - 0.14 * s
        self.y_chest = float(lerp(c0, t[k[np.argmax(depth[k])]], 0.5)) if len(k) else c0
        self._ref = np.array([REF[k2] for k2 in REF])
        self._own = np.array([0, J['ftL'][1], J['shL'][1], L['crotch'][1], hip, self.y_waist, self.y_chest, sh, self.nk['c'][1], L['menton'][1], eye[1], self.h])
        self._own = np.maximum.accumulate(self._own + np.arange(len(self._own)) * 1e-4)

    def _neck(self, core):
        J, s = self.J, self.s
        sh = J['uaL'][1]; men = self.L['menton'][1]
        ys = np.linspace(men - 0.012 * s, sh, 40)
        zf = self._front(0, ys)[:, 2]; zb = self._front(0, ys, True)[:, 2]
        zc = zb + np.minimum(zf - zb, 0.13 * s) * 0.5
        O = np.stack([np.full(len(ys), 0.6), ys, zc], 1)
        # cast from inside outward so the arms are ignored
        d, _, _ = self.rays.hit(np.stack([0 * ys, ys, zc], 1), [1, 0, 0]); d = np.where(np.isfinite(d), d, 0.3)
        rx = float(np.min(d[:8])); rz = float(np.clip((zf[2] - zb[2]) / 2, rx * 0.8, rx * 1.3))
        j = int(np.argmax(d > rx * 1.5)) if (d > rx * 1.5).any() else 12
        yb = float(np.clip(ys[j], sh + 0.05 * s, men - 0.035 * s))
        up = norm([0, 1, 0.40]); f = norm(np.array([0, 0, 1.]) - up * up[2])
        self.nk = dict(c=np.array([0, yb, zb[j] + rz]), rx=rx, rz=rz, up=up, f=f)

    def y(self, v):
        """Map a height on the 1.8 m reference body onto this body."""
        v = np.asarray(v, float)
        return np.interp(v, self._ref, self._own) + np.maximum(v - 1.8, 0) * self.s + np.minimum(v, 0)

    def yref(self, v): return np.interp(v, self._own, self._ref)

    # ------------------------------------------------------------ limbs
    def limb(self, name):
        """Tube along 'armL' (t: 0 shoulder, 1 elbow, 2 wrist) or 'legL' (t: 0 hip, 1 knee, 2 ankle). Angle 0 faces forward, +pi/2 outward/up."""
        return self.memo('limb' + name, lambda: self._limb(name))

    def _limb(self, name):
        kind, s = name[:3], name[3]; g = 1 if s == 'L' else -1
        a, b, c = [self.J[k + s] for k in (('ua', 'fa', 'hand') if kind == 'arm' else ('th', 'sh', 'ft'))]
        P_, PW = self.samples; pi = PARTS.index(name)
        w = PW[:, pi] + (PW[:, 0] * 0 if kind == 'arm' else 0)
        Q = P_[(w > 0.5)]
        t = np.linspace(-0.2 if kind == 'arm' else 0.0, 2.1, 47 if kind == 'arm' else 43)
        C = np.array([a + (b - a) * u if u <= 1 else b + (c - b) * (u - 1) for u in t])
        ax = norm(np.gradient(C, axis=0)); ax = norm(ndimage.gaussian_filter1d(ax, 1.5, axis=0, mode='nearest'))
        F = norm(np.array([0, 0, 1.]) - ax * ax[:, 2:3]); S = np.cross(ax, F) * (g if kind == 'arm' else -g)
        # arm: S points up/out; leg: S points out
        if kind == 'arm' and S[10, 1] < 0: S = -S
        if kind == 'leg' and S[10, 0] * g < 0: S = -S
        n = 32; ang = np.arange(n) / n * TAU; R = np.zeros((len(t), n)); C2 = C.copy()
        for i in range(len(t)):
            r = Q - C[i]; al = r @ ax[i]; k = np.abs(al) < 0.012 * self.s
            q = np.stack([r[k] @ S[i], r[k] @ F[i]], 1); q = q[np.linalg.norm(q, axis=1) < 0.16 * self.s]
            if len(q) < 8: R[i] = R[i - 1] if i else 0.05; continue
            R[i] = hull_radius(q, ang)
            if (R[i] <= 0).any(): R[i][R[i] <= 0] = R[i][R[i] > 0].mean() if (R[i] > 0).any() else 0.05
        # fill unreliable ends
        good = (t > (0.25 if kind == 'arm' else 0.4)) & (t < 2.0)
        gi = np.where(good)[0]; R[:gi[0]] = R[gi[0]]; R[gi[-1] + 1:] = R[gi[-1]]
        return Tube(t, C, F, S, R).blur(1.0, 0.8)

    def limb_t(self, name, P):
        """Parameter t and angle of points around a limb."""
        kind, s = name[:3], name[3]
        a, b, c = [self.J[k + s] for k in (('ua', 'fa', 'hand') if kind == 'arm' else ('th', 'sh', 'ft'))]
        d0, d1 = b - a, c - b; l0, l1 = np.linalg.norm(d0), np.linalg.norm(d1); d0, d1 = d0 / l0, d1 / l1
        t0 = (P - a) @ d0 / l0; t1 = (P - b) @ d1 / l1
        second = (P - b) @ norm(d0 + d1) > 0
        t = np.where(second, np.maximum(1 + t1, 1), np.minimum(t0, 1))
        tb = self.limb(name); r = P - tb.centre(t)
        ang = np.arctan2((r * tb._lin(tb.S, t)).sum(-1), (r * tb._lin(tb.F, t)).sum(-1))
        return t, ang

    def theta(self, P): return np.arctan2(P[..., 0], P[..., 2] - self.zc)

    # ------------------------------------------------------------ weights
    def weights(self, P, parts=None, k=8, sigma=0.01):
        """Skin weights of the nearest body surface, optionally restricted to some parts."""
        key = 'wt' + (','.join(parts) if parts else '')
        def make():
            if parts: idx = np.where(sum(self.part[p] for p in parts) > 0.5)[0]
            else: idx = np.arange(len(self.V))
            return idx, cKDTree(self.V[idx])
        idx, tree = self.memo(key, make)
        d, i = tree.query(np.asarray(P).reshape(-1, 3), k=k)
        w = np.exp(-((d - d[:, :1]) / sigma) ** 2) + 1e-6; w /= w.sum(1, keepdims=True)
        return (self.W[idx[i]] * w[..., None]).sum(1)

    def canon(self, W):
        """Weights folded onto the canonical bones."""
        if W.shape[1] <= NB: return W
        C = W[:, :NB].copy()
        for i in range(NB, W.shape[1]): C[:, self.owner[i]] += W[:, i]
        return C

    def to_bind(self, V, W): return unskin(V, self.M, W)
    def n_to_bind(self, N, W): return unskin_n(N, self.M, W)


def from_cast(b):
    """Form from a cast Body (cast.body.Body) in its fitting pose."""
    if getattr(b, 'fit', 'A') != 'A': b = b.in_pose('A')
    bones = list(b.bones); assert bones[:NB] == list(BONES), 'unexpected bone order'
    JT = np.array([b.JT[n] for n in bones]); JA = np.array([b.J[n] for n in bones])
    M = np.zeros((len(bones), 3, 4)); M[:, :, :3] = b.fitR; M[:, :, 3] = JA - np.einsum('nij,nj->ni', b.fitR, JT)
    reg = np.array(b.regions)[np.asarray(b.region)]
    masks = dict(b.masks); masks.setdefault('face', (reg == 'face').astype(float))
    rec = getattr(b, 'recipe', None) or {}
    return Form(dict(V=b.V, VT=b.VT, T=b.T, W=b.W, joints=JT, fit_joints=JA, M=M, bones=bones, parents=list(b.parents), id=b.meta.get('id', 'body'),
                     sex=b.meta.get('sexK', b.meta.get('sex', 0.5)), age=b.meta.get('age', 30), minor=bool(b.minor), masks=masks, landmarks=b.landmarks,
                     shapes=b.morphs, curves=b.curves, region=reg, measures=b.measures, topo=b.topo, hair=(rec.get('hair') or {}).get('color'),
                     skin=(rec.get('skin') or {}).get('color')))


CAST_BODIES = os.path.join(HOME, 'lib/cast/bodies')


@functools.lru_cache(None)
def dev(name='m'):
    """A development body: a cast library body (base_m, base_f, ...), a .body.bin path, or a MakeHuman stand-in (m, f, ...)."""
    path = name if name.endswith('.bin') else os.path.join(CAST_BODIES, name + '.body.bin')
    if os.path.exists(path):
        from cast import body
        return from_cast(body.load(path))
    from . import devbody
    return Form(devbody.get(name))


def base(name='m'):
    """The reference body shared assets are cut for: cast's when its library is present."""
    c = {'m': 'base_m', 'f': 'base_f', 't': 'base_t', 'c': 'base_c'}.get(name)
    if c and os.path.exists(os.path.join(CAST_BODIES, c + '.body.bin')): return dev(c)
    return dev(name)
