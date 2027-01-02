"""Hand-sculpted heads. Each named role describes its own silhouette and features with these tools,
in head-local metres (eyes near y=0, facing +z). `face3` turns the sculpt into a rigged, painted face."""
import math
import numpy as np
from scipy.spatial import cKDTree
from kit import *
from surf import *
from head import *
from face import FaceParts


class Sculptor:
    """A clay head plus the landmarks the rig and painter need."""

    def __init__(self, **p):
        self.c = Clay(); self.c.k = 0.015
        self.p = dict(v=3, W=0.075, crown=0.108, chin=-0.115, zf=0.092, zb=-0.104, neck=0.05, neckz=-0.014, necklen=0.09,
                      ex=0.033, er=0.0165, browy=0.022, ny=-0.041, nw=0.018, ntip=0.011, my=-0.068, mw=0.027, fold=0.3,
                      eye={}, mouth={}, jawd={}, rig={}, topo={})
        self.p.update(p); self.I = {}

    def __getitem__(self, k): return self.p[k]

    # ---- probes
    def F(self, x, y): return float(self.c.surf(x, y, 0.5)[2])
    def at(self, x, y, dz=0.0): return A(x, y, self.F(x, y) + dz)
    def side(self, y, z, dx=0.0): return A(self.c.hit([[0.5, y, z]], [[-1, 0, 0]], 1)[0][0] + dx, y, z)

    # ---- masses
    def mass(self, rows, jaw=None, soft=0.02, e=2.2, k=0.01):
        """rows (y, halfwidth, zfront, zback[, e]). jaw: ((y, z) under the chin, (y, z) at the jaw angle) trims the underside."""
        c = self.c
        with c.group('add', k=k):
            c.loft(silhouette(sorted(rows), e), k=0.01, res=128)
            if jaw:
                p0 = A(0, *jaw[0]); d = norm(A(0, *jaw[1]) - p0); c.plane(p0, (0, d[2], -d[1]), k=soft)
        c.lo[1] = max(c.lo[1], self.p['chin'] - 0.03)
        self.p['zc'] = (self.p['zf'] + self.p['zb']) / 2 - 0.01
        return self

    def skull(self, rows, back=None, jaw=None, soft=0.022, e=2.2, top=None):
        """rows (y, halfwidth, zfront[, e]) from chin to brow; the cranium above and behind is filled in.
        back: (y, zback) keys."""
        p = self.p; W, cr, zf, zb = p['W'], p['crown'], p['zf'], p['zb']; zc = (zf + zb) / 2 - 0.01
        rows = [tuple(r) + ((e,) if len(r) == 3 else ()) for r in sorted(rows)]
        if top is None:
            y0, w0, f0, e0 = rows[-1]
            top = [(cr * 0.56, W * 0.95, zf - 0.005, 2.15), (cr * 0.79, W * 0.80, lerp(zc, zf, 0.80), 2.0), (cr * 0.93, W * 0.52, lerp(zc, zf, 0.52), 2.0), (cr, 0.006, zc + 0.006, 2.0)]
            top = [t for t in top if t[0] > y0 + 0.008]
        ch = p['chin']
        back = back or [(ch - 0.04, -0.03), (ch, -0.032), (ch * 0.7, -0.045), (ch * 0.4, zb + 0.03), (ch * 0.2, zb + 0.012), (0, zb + 0.002), (cr * 0.28, zb), (cr * 0.56, zb + 0.008),
                        (cr * 0.79, lerp(zc, zb, 0.78)), (cr * 0.93, lerp(zc, zb, 0.50)), (cr, zc - 0.006)]
        allr = rows + list(top)
        return self.mass([(y, w, f, float(pchip(back, y)), ee) for y, w, f, ee in allr], jaw or ((ch - 0.003, rows[1][2] - 0.02), (ch * 0.85, -0.01)), soft)

    def stroke(self, pts, r, amt, sym=True, n=8):
        """A soft brush stroke along (x, y) points: swells (amt>0) or sinks the surface."""
        P = curve(pts, n); t = np.linspace(0, 1, n); env = np.sin(np.pi * (0.1 + 0.8 * t))
        rr = np.interp(t, np.linspace(0, 1, np.size(r)), np.atleast_1d(r)); aa = np.interp(t, np.linspace(0, 1, np.size(amt)), np.atleast_1d(amt))
        step = np.linalg.norm(np.diff(P, axis=0), axis=1).mean()
        for (x, y), q, a_, w in zip(P, rr, aa, env):
            self.c.bump(self.at(x, y), (q, q, q * 1.6), a_ * w * min(1.0, step / (q * 1.4)), sym=sym)
        return self

    def neck(self, r=None, z=None, k=0.022, d=1.05, flare=1.06, top=-0.03):
        r = r or self.p['neck']; z = self.p['neckz'] if z is None else z; ch = self.p['chin']
        self.c.cone((0, ch - self.p['necklen'] - 0.05, z - 0.014), (0, top, z - 0.012), r * flare, r * 0.95, k=k, flat=(1.0, d), up=(0, 0, 1))
        return self

    def cords(self, amt=1.0, adam=0.0):
        """Neck tendons and, for men, an Adam's apple."""
        ch, r, z = self.p['chin'], self.p['neck'], self.p['neckz']
        if amt:
            a = A(r * 0.95, ch + 0.05, z - 0.01); b = A(r * 0.3, ch - self.p['necklen'] - 0.02, z + r * 0.85)
            self.c.cone(a, b, 0.010 * amt + 0.004, 0.008 * amt + 0.003, k=0.016, sym=True)
        if adam: self.c.ell(self.at(0, ch - 0.035, -0.008 + 0.004 * adam), (0.010, 0.014, 0.010), k=0.014)
        return self

    # ---- brushes on the surface
    def _fit(self, probe, want, make, guess):
        """Place a shape so the surface at `probe` moves by `want` along +z, whatever the blend adds."""
        z0 = self.F(*probe); n = len(self.c.ops); nd = len(self.c.data); lo, hi = self.c.lo.copy(), self.c.hi.copy()
        off = guess
        for _ in range(4):
            del self.c.ops[n:]; del self.c.data[nd:]; self.c.lo, self.c.hi = lo.copy(), hi.copy()
            make(off); err = (z0 + want) - self.F(*probe)
            if abs(err) < 2e-4: break
            off += err * 1.2
        else:
            del self.c.ops[n:]; del self.c.data[nd:]; make(off)
        return self

    def pad(self, x, y, r, out, k=0.02, rot=None, sym=True, e=None):
        """Ellipsoid sunk into the surface so that it stands `out` proud."""
        r = A(r); z = self.F(x, y)
        return self._fit((x, y), out, lambda o: self.c.ell((x, y, z + o), r, rot=rot, k=k, sym=sym, e=e), out - r[2] - k * 0.5)

    def dig(self, x, y, r, depth, k=0.015, rot=None, sym=True):
        r = A(r); z = self.F(x, y)
        return self._fit((x, y), -depth, lambda o: self.c.ell((x, y, z + o), r, rot=rot, k=k, mode='sub', sym=sym), r[2] - depth + k * 0.5)

    def bump(self, x, y, r, amt, sym=True):
        r = np.broadcast_to(A(r), (3,)) if np.size(r) == 3 else A(r[0], r[1], 0.04) if np.size(r) == 2 else A(r, r, 0.04)
        self.c.bump(self.at(x, y), r, amt, sym=sym); return self

    def ridge(self, pts, r, out, k=0.015, sym=True):
        """Raised ridge through (x, y) points. out: how far it stands proud (scalar or per point)."""
        n = len(pts); r = np.broadcast_to(A(r), (n,)); out = np.broadcast_to(A(out), (n,)); i = int(np.argmax(out))
        Z = [self.F(x, y) for x, y in pts]
        return self._fit(pts[i], out[i], lambda o: self.c.tube([(x, y, z + q_o - q + o) for (x, y), z, q, q_o in zip(pts, Z, r, out)], r, k=k, sym=sym), -k * 0.5)

    def groove(self, pts, r, depth, k=0.012, sym=True):
        """Soft furrow. depth is how far the surface sinks."""
        n = len(pts); r = np.broadcast_to(A(r), (n,)); depth = np.broadcast_to(A(depth), (n,)); i = int(np.argmax(depth))
        Z = [self.F(x, y) for x, y in pts]
        return self._fit(pts[i], -depth[i], lambda o: self.c.tube([(x, y, z + q - d * 1.5 + o) for (x, y), z, q, d in zip(pts, Z, r, depth)], r, k=k, mode='sub', sym=sym), k * 0.5)

    # ---- features
    def orbit(self, ex=None, er=None, sink=0.0, ez=None, depth=1.0, fill=1.0, w=1.5, h=1.1, tilt=0.0, bed=1.0, dy=0.0, k=None):
        """Seat the eyeball in a shallow hollow and pack flesh around it so the lids grow out of the face."""
        p = self.p; ex = p['ex'] = ex or p['ex']; er = p['er'] = er or p['er']
        if ez is None:
            # sit the ball so its lids meet the skin around it
            ez = 0.6 * (self.F(ex, 0.0) - er * 0.95) + 0.4 * (self.F(ex, -er * 0.9) - er * 1.05) - sink
        self.I['eye'] = A(ex, 0, ez); self.I['er'] = er
        c = self.c
        for dx, dy_, want, rad, kk in ((0.0, -0.8, 1.04 + 0.06 * bed, (1.8, 1.1), 0.8 * fill), (0.1, 1.0, 0.95 - 0.12 * depth, (1.8, 1.0), 0.7)):
            x, y = ex + dx * er, (dy_ + dy) * er; z = self.F(x, y)
            c.bump((x, y, z), (er * rad[0] * w / 1.5, er * rad[1] * h / 1.1, er * 2.0), float(np.clip((ez + want * er - z) * kk, -er * 0.4, er * 0.4)), sym=True)
        x = ex - er * 0.85; z = self.F(x, 0.0)
        c.bump((x, 0.0, z), (er * 0.7, er * 0.9, er * 1.5), float(np.clip((ez + er * 0.8 - z) * 0.6, -er * 0.3, 0)), sym=True)
        return self

    def nose(self, ny, out, nw, tip, bridge=0.0075, root=0.004, rooty=0.008, hump=0.0, lift=0.0, wing=1.0, wingy=0.0, wingz=0.0,
             k=0.014, wk=0.006, shape=(1.1, 0.92, 1.0), mid=1.0, body=1.0, nostril=0.8, drop=0.0, tipk=0.007, under=1.0, septum=1.0, humpat=0.45, flare=1.0):
        """ny: height of the tip centre. out: how far the tip stands off the face. nw: half width across the wings.
        tip, bridge: radii. hump bows the bridge out (negative scoops it). lift turns the tip up, drop hooks it down."""
        c, p = self.c, self.p
        zr = self.F(0, rooty - 0.004); zt = self.F(0, ny - tip * 0.8)
        sh = A(shape) * tip
        T = A(0, ny + lift - drop, zt + out - sh[2]); R = A(0, rooty, zr - 0.006 + root)
        yb = T[1] - sh[1] * 0.95 * under          # underside of the nose
        B = A(0, yb + tip * 0.2, self.F(0, yb) - 0.003)
        def along(f):
            s = f / humpat * 0.5 if f < humpat else 0.5 + (f - humpat) / (1 - humpat) * 0.5
            return lerp(R, T, f) + A(0, 0, hump * math.sin(s * math.pi))
        fs_ = np.linspace(0, 1, 7)
        with c.group('add', k=k):
            rad = [lerp(bridge, tip * 0.85, f ** 1.5) * (1 + (mid - 1) * math.sin(f * math.pi)) for f in fs_]
            c.tube([R + A(0, 0.012, -0.008)] + [along(f) for f in fs_], [bridge * 0.9] + rad, k=0.004)
            # the wedge of the sidewalls
            Q = []; rr = []
            for f in np.linspace(0.15, 1.0, 6):
                q = along(f); w_ = lerp(bridge * 1.0, max(nw * 0.6, sh[0] * 0.8) * body, f ** (1.4 / flare))
                Q.append(q - A(0, f * tip * 0.3, w_ * 0.7 + 0.002)); rr.append(w_ * 1.1)
            c.tube(Q, rr, k=0.010)
            c.ell(T, sh, k=tipk)
            c.cone(T - A(0, sh[1] * 0.35, sh[2] * 0.25), B, tip * 0.5 * septum, tip * 0.6 * septum, k=0.006)
            wr = tip * 0.6 * wing
            wc = A(nw - wr, T[1] - sh[1] * 0.38 + wingy, lerp(zt, T[2], 0.42) + wingz)
            c.ell(wc, (wr, wr * 0.85, wr * 1.3), k=wk, sym=True)
            c.cone(wc, A(nw * 0.4, T[1], zt - 0.008), wr * 0.85, wr * 1.0, k=wk, sym=True)
        nos = A(nw * 0.40, yb - tip * 0.08, lerp(zt, T[2], 0.6) + wingz * 0.5)
        if nostril: c.ell(nos, A(0.22, 0.2, 0.3) * tip * nostril, k=0.004, mode='sub', sym=True)
        p.update(ny=ny, nw=nw, ntip=tip, nbase=yb); self.I.update(tip=T + A(0, 0, sh[2]), nos=nos, root=R)
        return self

    def muzzle(self, out=0.008, w=1.45, h=0.030, dy=0.004, k=0.026, d=0.04):
        """The barrel of the mouth over the teeth."""
        return self.pad(0, self.p['my'] + dy, (self.p['mw'] * w, h, d), out, k=k, sym=False)

    def folds(self, amt=0.5, spread=0.0, low=0.012, r=0.005, k=0.014):
        """Nasolabial folds from the nose wings past the mouth corners."""
        p = self.p; nw, ny, mw, my = p['nw'], p['ny'], p['mw'], p['my']
        pts = [(nw + 0.006 + spread, ny - 0.002), (mw + 0.010 + spread, lerp(ny, my, 0.65)), (mw + 0.013 + spread, my - low)]
        self.I['foldline'] = pts; p['fold'] = amt
        if amt > 0: self.stroke(pts, [r * 1.3, r * 1.6, r * 1.3], -0.004 * amt)
        return self

    def info(self, cheek, brow=None, ear=None):
        p = self.p; I = self.I
        I.setdefault('cheek', self.at(*cheek))
        I['brow'] = self.at(*(brow or (p['ex'], p['browy'] + 0.002)))
        I.update(p=p, crown=p['crown'], chin=p['chin'], W=p['W'], zc=p.get('zc', -0.015), F=self.F)
        I['ear'] = A(ear) if ear is not None else A(self.side(-0.01, -0.005)[0], -0.012, -0.008)
        I.setdefault('foldline', [(p['nw'] + 0.006, p['ny'] - 0.002), (p['mw'] + 0.010, lerp(p['ny'], p['my'], 0.65)), (p['mw'] + 0.013, p['my'] - 0.012)])
        return self.c, I


# ====================================================================== helpers for painting
def seg_dist(Q, pts):
    """Distance from 2D points to a polyline, and the parameter 0..1 along it."""
    P = np.asarray(pts, float)[:, :2]; L = np.linalg.norm(np.diff(P, axis=0), axis=1); cum = np.concatenate([[0], np.cumsum(L)])
    best = np.full(len(Q), 1e9); par = np.zeros(len(Q))
    for i in range(len(P) - 1):
        d = P[i + 1] - P[i]; t = np.clip(((Q - P[i]) @ d) / max(L[i] ** 2, 1e-12), 0, 1)
        dist = np.linalg.norm(Q - (P[i] + t[:, None] * d), axis=1); m = dist < best
        best[m] = dist[m]; par[m] = (cum[i] + t[m] * L[i]) / cum[-1]
    return best, par


def sline(Q, pts, n=16):
    """Signed distance to a smooth 2D curve (positive on its left) and parameter along it."""
    P = curve(np.asarray(pts, float), n); L = np.linalg.norm(np.diff(P, axis=0), axis=1); cum = np.concatenate([[0], np.cumsum(L)])
    best = np.full(len(Q), 1e9); par = np.zeros(len(Q)); sg = np.ones(len(Q))
    for i in range(len(P) - 1):
        d = P[i + 1] - P[i]; q = Q - P[i]; t = np.clip((q @ d) / max(L[i] ** 2, 1e-12), 0, 1)
        dist = np.linalg.norm(q - t[:, None] * d, axis=1); m = dist < best
        best[m] = dist[m]; par[m] = (cum[i] + t[m] * L[i]) / cum[-1]; sg[m] = np.sign(d[0] * q[m, 1] - d[1] * q[m, 0])
    return best * sg, par


def g2(Q, c, r):
    q = (Q[:, :2] - A(c)[:2]) / A(r)[:2]; return np.exp(-(q * q).sum(1))


def hx(v): return '#%02x%02x%02x' % tuple(int(x * 255 + 0.5) for x in np.clip(v, 0, 1))


def landmarks(fp):
    """Face landmarks in head space, filled in for heads built without a Sculptor."""
    I = getattr(fp, 'I', None) or {}; p = I.get('p', {}); r = fp.r; h = fp.h
    k = r.fs / 0.078
    ex, ey, ez = r.ec; my = h.mouth_c[1]; mw = abs(r.corner[0])
    ny = p.get('ny', r.nose[1]); nw = p.get('nw', mw * 0.65)
    L = dict(k=k, ex=ex, ey=ey, ez=ez, er=r.er, my=my, mw=mw, ny=ny, nw=nw, ntip=p.get('ntip', nw * 0.6), by=r.brow[1], cheek=r.cheek, nose=r.nose,
             chin=I.get('chin', my - (ey - my) * 0.65), crown=I.get('crown', ey + (ey - my) * 1.5), W=I.get('W', ex * 2.2), fold=p.get('fold', 0.3), z0=ez - r.er * 2.5)
    L['foldline'] = I.get('foldline', [(nw + 0.006 * k, ny - 0.002 * k), (mw + 0.010 * k, lerp(ny, my, 0.65)), (mw + 0.013 * k, my - 0.012 * k)])
    return L


# ====================================================================== skin
def complexion(fp, o):
    """Region colour and roughness, pores, freckles, blemishes, and form baked from the sculpt."""
    S = fp.S; Lm = landmarks(fp); k = Lm['k']; ex, ey, er, my, mw, ny, nw = (Lm[q] for q in ('ex', 'ey', 'er', 'my', 'mw', 'ny', 'nw'))
    g = lambda n, d: o.get(n, d)
    base = rgb(S['col']); seed = g('seed', 1)
    red = rgb(g('red', base * A(1.02, 0.80, 0.76))); warm = rgb(g('warm', base * A(1.03, 1.0, 0.90))); cool = rgb(g('cool', base * A(0.90, 0.93, 1.0)))
    under = rgb(g('under', base * A(0.86, 0.78, 0.84))); sh = rgb(S['shadow'])
    clay = fp.h.clay; R = fp.R
    m = fp.m; a = m.a
    # where the sculpt, not the modelled lids and lips, defines the surface
    bw = sstep(er * 1.6, er * 2.8, np.linalg.norm(np.c_[np.abs(m.v[:, 0]), m.v[:, 1:]] - fp.r.ec, axis=1)); bw[a['feat'] == 2] = 0; bw[a['feat'] == 1] = sstep(0.55, 0.1, a['mring'][a['feat'] == 1]) * (a['bag'][a['feat'] == 1] == 0)
    bw[fp.h.bottom] = 0; a['bakew'] = np.clip(m.smoothed(3, 0.5, 0, None, bw), 0, 1) * g('bake', 0.7)
    a['cavd'] = a['bag'] / 6.0
    isE = a['feat'] == 2
    a['lcr'] = np.where(isE & (a['eup'] > 0), np.exp(-((a['ek'] - 1.0) / 0.16) ** 2) * sstep(0.05, 0.3, a['et']) * sstep(1.0, 0.85, a['et']), 0.0)
    a['lin'] = np.where(isE & (a['eup'] >= 0), sstep(0.3, 0.05, a['ek']) * (0.45 + 0.55 * sstep(0.0, 0.5, a['et'])), 0.0) if fp.h.E.get('wrap') else np.zeros(len(m.v))
    liner = S.get('liner'); linerA = S.get('linerA', 0)
    if fp.h.E.get('wrap') and liner is not None: S['liner'] = None
    fl = np.array(Lm['foldline'])
    rng = np.random.default_rng(seed)
    moles = [(rng.uniform(-0.05, 0.05) * k, rng.uniform(my - 0.02 * k, ey + 0.04 * k), rng.uniform(0.0006, 0.0012) * k) for _ in range(g('moles', 0))]
    moles += list(g('marks', []))

    def paint(t, Q, L):
        x, y = Q[:, 0], Q[:, 1]; fr = sstep(Lm['z0'] - 0.03 * k, Lm['z0'] + 0.01 * k, L[:, 2])
        n1 = fbm(L, 60 / k, 3, seed); n2 = fbm(L, 220 / k, 2, seed + 5); n3 = fbm(L, 700 / k, 2, seed + 9)
        # zones: golden forehead, ruddy middle, cooler jaw
        zA = g('zones', 0.6)
        fore = sstep(ey + er, ey + er * 3, y) * fr
        mid = np.exp(-((y - lerp(ey, ny, 0.75)) / (0.028 * k)) ** 2) * sstep(-0.08 * k, 0.0, L[:, 2] - Lm['z0'])
        low = sstep(my + 0.005 * k, my - 0.03 * k, y)
        t.mix(warm, fore * 0.5 * zA); t.mix(red, mid * (0.45 + 0.3 * n1) * zA); t.mix(cool, low * 0.5 * zA)
        # uneven blood flow
        t.mix(red * A(1.0, 0.92, 0.92), np.clip(n1 * 1.6 + 0.1, 0, 1) * g('blotch', 0.14))
        t.mul(1 + n2 * g('grain', 0.025) + n3 * 0.015)
        # chin, knuckles of the cheek, nose wings and lids run redder
        t.mix(red, g2(Q, (0, lerp(my, Lm['chin'], 0.7)), (0.02 * k, 0.014 * k)) * fr * 0.35 * zA)
        t.mix(red * A(1, 0.9, 0.9), g2(Q, (nw * 0.9, ny - 0.004 * k), (0.008 * k, 0.007 * k)) * fr * 0.5 * zA)
        # under-eye and inner corner
        q = (Q[:, :2] - A(ex, ey)) / er; d = np.hypot(q[:, 0] / 1.3, q[:, 1])
        ue = np.exp(-((d - 1.15) / 0.35) ** 2) * sstep(0.2, -0.5, q[:, 1]) * fr
        t.mix(under, ue * g('underA', 0.3))
        t.mix(sh, g2(Q, (ex - er * 1.15, ey + er * 0.1), (er * 0.45, er * 0.7)) * fr * 0.2)
        # lid crease
        if fp.h.E.get('wrap'): cr_ = np.clip(t['lcr'], 0, 1) ** 1.5
        else: cr_ = np.exp(-((np.hypot(q[:, 0] / 1.25, q[:, 1] / 0.95) - g('creaseR', 1.0)) / 0.09) ** 2) * sstep(0.1, 0.5, q[:, 1]) * fr
        t.mix(sh, cr_ * g('creaseA', 0.3)); t.h = t.h - cr_ * 0.0003 * k
        # folds beside the nose, under the lip, at the corners
        sd, par = sline(Q[:, :2], fl); env = sstep(0, 0.15, par) * sstep(1, 0.7, par) * fr
        fa = min(1.3, 0.3 + Lm['fold'] * 0.7) * g('foldA', 1.0)
        ln = np.exp(-(sd / (0.0035 * k)) ** 2) * env
        t.mix(sh, ln * 0.22 * fa); t.h = t.h - ln * 0.0005 * k * fa
        ul = g2(Q, (0, my - 0.017 * k), (mw * 0.55, 0.004 * k)) * fr; t.mix(sh, ul * 0.25); t.h = t.h - ul * 0.0004 * k
        co = g2(Q, (mw * 1.02, my), (0.004 * k, 0.0045 * k)) * fr; t.mix(sh, co * 0.35)
        ph = np.exp(-((x - 0.0045 * k) / (0.0025 * k)) ** 2) * np.exp(-((y - lerp(my, ny, 0.5)) / (0.006 * k)) ** 2) * fr; t.h = t.h + ph * 0.0004 * k
        # freckles
        fk = g('freckles', 0.0)
        if fk:
            reg = np.clip(g2(Q, (ex * 0.8, lerp(ey, ny, 0.75)), (0.04 * k, 0.02 * k)) * 1.3 + g('freckleAll', 0.0), 0, 1) * fr
            for sc, sd_, amt in ((330, 5, 1.0), (520, 6, 0.7)):
                w = worley(L, sc / k, sd_ + seed); rad = 0.18 + 0.22 * ((w[:, 2] * 7.7) % 1)
                t.mix(g('freckleCol', '#8a4a2a'), (w[:, 2] > 0.45) * sstep(rad, rad * 0.4, w[:, 0]) * reg * fk * amt)
        for mx, my_, mr in moles:
            t.mix(g('moleCol', '#5a3020'), sstep(mr, mr * 0.5, np.hypot(L[:, 0] - mx, y - my_)) * fr * 0.7)
        # age
        age = g('age', 0.0)
        if age:
            C = crease_field(Lm, Q, L, fr, g)
            hh = np.minimum(C[:, 0], 0) * 0.8 + np.minimum(C[:, 1], 0) * 0.6 + np.minimum(C[:, 2], 0)
            t.h = t.h + hh * 0.0007 * k * age; t.mul(1 + hh * 0.16 * age)
            w = worley(L, 90 / k, 21); t.mix(base * A(0.8, 0.68, 0.6), (w[:, 2] > 0.8) * sstep(0.35, 0.1, w[:, 0]) * 0.25 * age * fr)
        # stubble with individual follicles
        if g('stubble', None) is not None:
            sm = g('stubbleMask', None); sm = sm(Q, L, Lm) if sm else beard_mask(Q, L, Lm)
            w = worley(L, 1400 / k, 31); dots = sstep(0.45, 0.15, w[:, 0])
            t.dye2(g('stubble', '#4a3a34'), sm * g('stubbleA', 0.25) * (0.6 + 0.6 * dots) * (0.85 + 0.3 * n2)); t.rough = t.rough + sm * 0.08
        # roughness by region: oily T-zone, matte cheeks and jaw
        tz = np.maximum(g2(Q, (0, ey + 0.045 * k), (0.035 * k, 0.018 * k)), g2(Q, (0, lerp(ey, ny, 0.6)), (0.012 * k, 0.03 * k)))
        tz = np.maximum(tz, g2(Q, (0, lerp(my, Lm['chin'], 0.65)), (0.015 * k, 0.01 * k)) * 0.7) * fr
        t.rough = t.rough - tz * g('oil', 0.08) + g2(Q, Lm['cheek'] + A(0.01 * k, -0.01 * k, 0), (0.03 * k, 0.03 * k)) * 0.06 + n1 * 0.04
        # pores, coarsest on nose and cheeks
        w = worley(L, 900 / k, 41); pm = (0.35 + 0.65 * np.maximum(tz, mid * fr)) * g('pores', 1.0)
        t.h = t.h - sstep(0.4, 0.0, w[:, 0]) * 0.00012 * k * pm
        # form from the sculpt: its normals, and the shade gathered in its hollows
        bwt = t['bakew']
        if bwt.max() > 0.01 and len(L) > 20000:
            sel = np.where(bwt > 0.01)[0]; P = clay.project(L[sel], 0, 3); cn = clay.n(P, 0.0015 * k)
            sub = sel[:: max(1, len(sel) // 40000)]; Ps = clay.project(L[sub], 0, 3)
            aos = clay.ao(Ps, clay.n(Ps, 0.0015 * k), 0.018 * k)
            dd, ii = cKDTree(L[sub]).query(L[sel], 6); ww = 1 / (dd + 3e-4); ao = (aos[ii] * ww).sum(1) / ww.sum(1)
            cw = cn @ R.T; agree = sstep(0.7, 0.92, (cw * t.N[sel]).sum(1)) * sstep(0.004 * k, 0.0015 * k, np.linalg.norm(P - L[sel], axis=1))
            nn = t.N.copy(); nn[sel] = norm(lerp(t.N[sel], cw, (bwt[sel] * agree)[:, None])); t.nrm = nn
            cav = np.zeros(len(L)); cav[sel] = np.clip((1 - ao - 0.08) * g('cavity', 1.0), 0, 1) * bwt[sel]
            t.col = t.col * (1 - cav[:, None] * (1 - g('cavTint', A(0.62, 0.45, 0.42))) * 0.8)

    def post(t, Q, L):
        fr = sstep(Lm['z0'] - 0.03 * k, Lm['z0'] + 0.01 * k, L[:, 2])
        lip = sstep(*S.get('lipE', (0.25, 0.7)), t['lipm'])
        # lips: fine vertical lines, deeper toward the seam, a soft sheen on the lower lip
        wob = fbm(L * A(1, 0.15, 1), 1500 / k, 2, 3)
        t.h = t.h + lip * wob * 0.00025 * k; t.mul(1 - lip * (0.10 * np.clip(wob + 0.3, 0, 1)))
        t.mix(rgb(S['lip']) * A(0.75, 0.6, 0.65), lip * sstep(0.8, 1.0, t['seam'] + lip * 0.3) * 0.3)
        # moist, pink lower lid margin
        lo = t['marg'] * (1 - t['lidu']); t.mix(g('waterline', '#a86a60'), lo * g('waterA', 0.35)); t.rough = lerp(t.rough, 0.25, lo * 0.8)
        t.keep = False
        if liner is not None: t.mix(liner, np.clip(t['lin'] * 1.3, 0, 1) * linerA)
        # the mouth falls off quickly into the dark
        cav = t['cav']; cd = t['cavd']
        inner = sstep(0.05, 0.3, cav)
        t.mix(S.get('inner', rgb(S['lip']) * A(0.7, 0.5, 0.5)), inner * 0.8)
        t.mix(S['cavity'], sstep(0.12, 0.4, cd)); t.rough = lerp(t.rough, 0.45, inner)
        if g('creases', True):
            C = crease_field(Lm, Q, L, fr * (1 - inner), g)
            t.crease = 0.5 + 0.5 * np.clip(C, -1, 1)
    return paint, post


def beard_mask(Q, L, Lm):
    k = Lm['k']; x, y = Q[:, 0], Q[:, 1]
    top = lerp(Lm['ny'] - Lm['ntip'] * 1.1, Lm['my'] - 0.004 * k, sstep(Lm['mw'] * 0.5, Lm['mw'] * 1.5, x))
    top = lerp(top, Lm['ey'] - 0.01 * k, sstep(Lm['z0'], Lm['z0'] - 0.05 * k, L[:, 2]))
    return sstep(top + 0.006 * k, top - 0.008 * k, y) * sstep(Lm['chin'] - 0.06 * k, Lm['chin'] - 0.02 * k, y) * sstep(Lm['z0'] - 0.09 * k, Lm['z0'] - 0.06 * k, L[:, 2])


def crease_field(Lm, Q, L, fr, g):
    """Signed heights of expression creases. R: forehead lines, or chin dimples low down.
    G: frown lines between the brows, or scrunch lines on the nose. B: smile folds and crow's feet."""
    k = Lm['k']; ex, ey, er, my, mw, ny, nw, by = (Lm[q] for q in ('ex', 'ey', 'er', 'my', 'mw', 'ny', 'nw', 'by'))
    x, y = Q[:, 0], Q[:, 1]; out = np.zeros((len(Q), 3)); wob = fbm(L, 50 / k, 2, 77); brk = np.clip(0.8 + fbm(L, 40 / k, 2, 78) * 0.6, 0.5, 1)
    def line(d, w): return -np.exp(-(d / w) ** 2) + 0.2 * np.exp(-((np.abs(d) - w * 2.0) / (w * 1.4)) ** 2)
    # forehead: a few soft arcs
    nl = g('lines', 3); sp = 0.011 * k
    for i in range(nl):
        yy = by + 0.014 * k + i * sp + 0.003 * k * np.cos(L[:, 0] / k * 40 + i * 1.7) + wob * 0.0015 * k - (x / (0.05 * k)) ** 2 * 0.005 * k
        reach = (0.046 - 0.007 * i) * k
        out[:, 0] += line(y - yy, 0.003 * k) * sstep(reach, reach * 0.3, x) * brk * (0.6 - 0.12 * i)
    # chin: pebbling and the fold under the lip
    cy = lerp(my, Lm['chin'], 0.62); cm = g2(Q, (0, cy), (mw * 0.7, 0.012 * k))
    w = worley(L, 180 / k, 51)
    out[:, 0] += (sstep(0.0, 0.7, w[:, 0]) - 0.5) * cm * 0.35 + line(y - (my - 0.017 * k) + (x / mw) ** 2 * 0.004 * k, 0.003 * k) * sstep(mw, mw * 0.3, x) * 0.7
    # frown: a pair of upright furrows
    d = x - (0.0075 * k + (y - by) * 0.2) - wob * 0.001 * k
    out[:, 1] += line(d, 0.003 * k) * np.exp(-((y - by - 0.002 * k) / (0.009 * k)) ** 2) * sstep(ey, ey + 0.012 * k, y) * 0.8
    # scrunch beside the bridge
    sy = lerp(ey, ny, 0.35)
    for i in range(2):
        yy = sy + (i - 0.5) * 0.008 * k - (x / (0.02 * k)) ** 2 * 0.010 * k
        out[:, 1] += line(y - yy - wob * 0.001 * k, 0.002 * k) * sstep(0.024 * k, 0.012 * k, x) * sstep(ey - 0.002 * k, ey - 0.010 * k, y) * 0.6
    # smile fold: a furrow with a roll of cheek outside it
    fl = np.array(Lm['foldline']); fl = np.vstack([fl, fl[-1] + A(0.001, -0.012) * k])
    sd, par = sline(Q[:, :2], fl); env = sstep(0.0, 0.15, par) * sstep(1.0, 0.7, par)
    out[:, 2] += (-np.exp(-(sd / (0.005 * k)) ** 2) * 0.6 + 0.4 * np.exp(-((sd - 0.012 * k) / (0.010 * k)) ** 2)) * env
    # crow's feet
    q = Q[:, :2] - A(ex + er * 0.95, ey); an = np.arctan2(q[:, 1], q[:, 0]); dd = np.hypot(q[:, 0], q[:, 1])
    fan = np.sin(an * 9 + wob * 1.0); out[:, 2] += -np.maximum(fan, 0) ** 2 * sstep(0.004 * k, 0.010 * k, dd) * sstep(0.024 * k, 0.013 * k, dd) * sstep(1.1, 0.6, np.abs(an)) * 0.5 * g('crow', 1.0)
    # bunching under the eye
    q = (Q[:, :2] - A(ex, ey)) / er; d = np.hypot(q[:, 0] / 1.35, q[:, 1] / 1.0)
    out[:, 2] += -np.exp(-((d - 1.35) * er / (0.004 * k)) ** 2) * sstep(-0.4, -0.9, q[:, 1]) * 0.35
    return out * fr[:, None]


def crease_drive(fp):
    """Per-vertex choice of what drives each crease channel (see shade.js)."""
    Lm = landmarks(fp); k = Lm['k']; V = fp.m.v; o = fp.skin_out
    low = sstep(Lm['my'] + 0.012 * k, Lm['my'], V[:, 1])
    nose = sstep(Lm['ey'] + 0.008 * k, Lm['ey'] - 0.002 * k, V[:, 1])
    side = sstep(-0.012 * k, 0.012 * k, V[:, 0])
    on = (fp.m.a['bag'] == 0) * 1.0
    o.a['aux'] = np.stack([low, nose, side, on], 1)[fp.skin_src]
    amt = fp.S.get('creaseK', 1.0)
    fp.ex.setdefault('face', {})['crease'] = [0, round(1.1 * amt, 3), 0, round(min(1.5, amt), 3)]


# ====================================================================== mouth
def tooth(w, h, d, kind='incisor', seg=10):
    """One tooth, biting edge at y=0, root toward +y, front toward +z. w, d: half sizes."""
    if kind == 'incisor': prof = [(0.0, 0.92, 0.4), (0.12, 1.0, 0.75), (0.6, 1.0, 1.0), (1.2, 0.85, 0.9)]
    elif kind == 'canine': prof = [(-0.03, 0.6, 0.4), (0.15, 0.97, 0.8), (0.6, 1.0, 1.0), (1.2, 0.85, 0.9)]
    elif kind == 'fang': prof = [(-0.1, 0.06, 0.06), (0.15, 0.4, 0.4), (0.4, 0.7, 0.7), (0.65, 0.95, 0.95), (0.85, 1.0, 1.0), (1.1, 0.85, 0.85)]
    elif kind == 'peg': prof = [(0.0, 0.6, 0.45), (0.15, 1.0, 0.95), (0.6, 1.0, 1.0), (1.1, 0.85, 0.85)]
    else: prof = [(0.0, 0.75, 0.7), (0.15, 1.0, 1.0), (1.1, 0.85, 0.85)]
    a = np.linspace(0, 2 * np.pi, seg, endpoint=False); ca, sa = np.cos(a), np.sin(a)
    sq = lambda v: np.sign(v) * np.abs(v) ** (0.45 if kind in ('incisor', 'canine') else 0.6)
    G = np.array([np.stack([sq(sa) * w * pw, np.full(seg, y * h), sq(ca) * d * pd], 1) for y, pw, pd in prof])
    G = np.concatenate([G[:1] * A(0.3, 1, 0.3), G])
    m = grid(G, close_u=True); m.a['root'] = np.clip(m.v[:, 1] / h, 0, 1); m.a['edge'] = np.abs(m.v[:, 0]) / w
    return m


def dentition(fp, w=None, h=None, n=4, depth=None, over=0.5, arch=0.9, sweep_=1.3, col=None, uneven=0.02, gap=0.0, kinds=None, lower=True, upper=True,
              skip=(), fangs=0.0, buck=0.0, y=0.0, tuck=0.0012, gum=1.15, lh=0.85, lw=0.93, sizes=None, stain='#d8c8a8', dark=0.6, ltip=0.4, seed=3, backing=True):
    """Individual teeth set along a dental arch, with a scalloped gum line kept mostly out of sight."""
    hd, M_ = fp.h, fp.h.M
    w = w or M_['w'] * 0.86; th = h or M_['w'] * 0.34
    c = hd.mouth_c + hd.mouth_up * y; inw, up = hd.mouth_in, hd.mouth_up; X = A(1, 0, 0)
    rec = depth if depth is not None else M_['roll'] * 1.2 + th * 0.25
    line = hd.mouth_line(np.linspace(0, 1, 12)); rec_c = (line[-1] - line[0]) @ inw
    rng = np.random.default_rng(seed); fp.strip = True
    kinds = kinds or (['incisor', 'incisor', 'canine'] + ['molar'] * 8)[:n]
    sizes = sizes or ([1.25, 1.0, 1.05] + [1.0] * 8)[:n]
    tc = rgb(col or fp.S['teeth'])
    def tp(t):
        t.mix(stain, sstep(0.5, 1.0, t['root']) * 0.4); t.mix(tc * A(0.9, 0.92, 0.95), sstep(0.2, 0.0, t['root']) * 0.4)
        t.mul(1 - 0.16 * sstep(0.6, 1.0, t['edge'])); t.mul(0.96 + 0.05 * t['tv'])
    tm = M('tooth', tuple(tc), 0.28, tp, dens=0.4)
    gm = M('wet', fp.S['gum'], 0.35, lambda t: t.mul(0.8 + 0.3 * t['gl']), dens=0.3)
    back_total = 0.0
    for js in ([1] if upper else []) + ([-1] if lower else []):
        ww = w * (1 if js > 0 else lw); rc = rec + (0 if js > 0 else th * 0.38)
        dep = max(rec_c * arch, ww * 0.6)
        def arcp(s):
            ang = np.asarray(s) * sweep_
            return c + np.outer(np.sin(ang) / math.sin(sweep_) * ww, X) + np.outer(rc + (1 - np.cos(ang)) / (1 - math.cos(sweep_)) * dep, inw)
        # even spacing by arc length
        ss = np.linspace(0, 1, 200); PP = arcp(ss); cum = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(PP, axis=0), axis=1))])
        sz = np.array(sizes if js > 0 else [0.85, 0.9, 1.0] + list(sizes[3:]) if kinds[0] == 'incisor' else sizes, float)[:n]; edges = np.concatenate([[0], np.cumsum(sz)]) / sz.sum() * cum[-1]
        tip0 = -over * th if js > 0 else th * ltip
        pieces = []; roots = []
        for side in (1, -1):
            for i in range(n):
                mid = (edges[i] + edges[i + 1]) / 2; s = np.interp(mid, cum, ss) * side
                p = arcp([s])[0]; tg = norm(arcp([s + 0.01])[0] - arcp([s - 0.01])[0]); fw = norm(np.cross(tg, up))
                if fw @ inw > 0: fw = -fw
                pitch = (edges[i + 1] - edges[i]) / 2
                kd = kinds[i]; ln = th * {'incisor': 1.0 if i == 0 else 0.9, 'canine': 1.05, 'molar': 0.8, 'peg': 1.0, 'fang': 1.0}[kd] * (1 + uneven * rng.uniform(-1, 1))
                if js < 0: ln *= lh
                if i == 0: ln *= 1 + buck
                if kd == 'canine' and fangs: kd = 'fang'; ln *= 1 + fangs
                roots.append((s, p + up * js * (tip0 + ln * gum)))
                if (js, side, i) in skip: continue
                g = tooth(pitch * (1.16 - gap), ln, pitch * (0.62 if kd == 'incisor' else 0.85 if kd != 'molar' else 1.0), kd, 6 if i < 3 and js > 0 else 4)
                g.fill('tv', rng.random())
                tw = uneven * 2.0 * rng.uniform(-1, 1)
                bx = norm(np.cross(up * js, fw)); 
                R3 = np.stack([bx, up * js, fw], 1) @ rotm(uneven * 60 * rng.uniform(-1, 1), math.degrees(tw), 0)
                g.xform(t=p + up * js * (tip0 + (th * 0.08 if (i == 1 and js > 0 and kd == 'incisor') else 0)), rot=R3); g.normals(); pieces.append(g)
        if backing and not skip and gap < 0.05:
            # a recessed strip behind the row closes the dark slits between teeth
            s2 = np.linspace(-0.98, 0.98, 12); P2 = arcp(s2) + inw * th * 0.06
            G = np.array([P2 + up * js * (tip0 + f * th * (lh if js < 0 else 1)) for f in (0.08, 1.3)])
            bk = grid(G); bk.a['root'] = np.repeat([0.2, 1.0], 12); bk.fill('edge', 1.0); bk.fill('tv', 0.0)
            if (bk.n @ inw).sum() > 0: bk.flip()
            pieces.append(bk)
        T = merge(pieces)
        back = fp.clearance(T.v, inw, tuck) if tuck else 0.0
        T.v = T.v + inw * back; back_total = max(back_total, back) if js > 0 else back_total
        lat = np.abs((T.v - c) @ X) / ww; deep = np.clip(((T.v - c) @ inw - rc - back) / dep, 0, 1)
        T.a['ao'] = np.clip((1.0 - 0.5 * deep ** 1.5 * dark - 0.12 * T.a['root']) * (1.0 if js > 0 else 0.9), 0.4, 1)
        mo = lambda V: {k_: (d_ * 0.7 if k_.startswith('smile') else d_) for k_, d_ in fp.teeth_mo(V, js, th).items()}
        fp.add(T, tm, mo(T.v))
        if gum and js > 0:
            roots.sort(key=lambda r: r[0]); K = 20; s2 = np.linspace(-1.02, 1.02, K); P2 = arcp(s2) + inw * (back + th * 0.05)
            hgt = np.interp(s2, [r[0] for r in roots], [((r[1] - c) @ up) * js for r in roots])
            along = np.interp(np.abs(s2), ss, cum); ph = np.interp(along, edges, np.arange(n + 1)) % 1
            scal = (np.abs(ph - 0.5) * 2) ** 2 * th * 0.22
            tg2 = norm(np.gradient(P2, axis=0)); fw2 = norm(np.cross(tg2, up)); fw2 *= np.sign(-(fw2 @ inw))[:, None]
            rows = [(0.0, 0.08, 0.0), (0.2, 0.26, 1.0), (1.1, 0.0, 0.4)]
            G = np.array([P2 + np.outer((hgt - scal * (1 - min(r_, 1)) + r_ * th) * js, up) + fw2 * o_ * th for r_, o_, _ in rows])
            Gm = grid(G); Gm.a['gl'] = np.repeat([r[2] for r in rows], K)
            if (Gm.n[K:2 * K] * fw2).sum() < 0: Gm.flip()
            Gm.a['ao'] = np.clip(0.75 - 0.4 * np.abs(np.tile(s2, len(rows))), 0.3, 1)
            fp.add(Gm, gm, mo(Gm.v))
    fp.teeth_at = (c + inw * (rec + back_total), w, th)


def tongue3(fp, w=None, l=None, col=None, reach=1.0):
    """A shaped tongue that can lift behind the teeth and push out between them."""
    hd, M_ = fp.h, fp.h.M; c, tw, th = fp.teeth_at
    w = w or tw * 0.66; l = l or M_['depth'] * 0.8; inw, up = hd.mouth_in, hd.mouth_up; X = A(1, 0, 0)
    R, S = 7, 8; t = np.linspace(0, 1, R); a = np.linspace(0, 2 * np.pi, S, endpoint=False)
    wid = w * (0.25 + 0.75 * np.sin(np.minimum(t / 0.45, 1) * np.pi / 2) ** 0.7); thk = th * (0.18 + 0.32 * sstep(0, 0.5, t))
    o = c + inw * th * 0.7 - up * th * 0.6
    cen = o + np.outer(t * l, inw) + np.outer(th * 0.5 * np.sin(t * np.pi * 0.9), up)
    cx, cy = np.cos(a), np.sin(a)
    groove = 1 - 0.25 * np.exp(-(cx / 0.25) ** 2) * (cy > 0)
    G = cen[:, None] + X * (wid[:, None] * cx[None])[..., None] + up * (thk[:, None] * (cy * groove)[None])[..., None]
    G = np.concatenate([(cen[0] - inw * th * 0.1)[None, None] + 0 * G[:1], G])
    m = grid(G, close_u=True); orient_out(m, cen[R // 2])
    tt = np.concatenate([np.repeat(np.concatenate([[0], t]), S), np.concatenate([[0], t])]); m.a['tt'] = tt
    m.a['ao'] = lerp(1.0, 0.5, sstep(0.1, 0.8, tt))
    tipw = (1 - sstep(0.0, 0.75, tt)) ** 1.3
    narrow = -np.outer((m.v - c) @ X, X) * (tipw * 0.3)[:, None]
    mo = {'jawOpen': fp.jaw_delta(m.v),
          'tongueUp': np.outer(tipw, up * th * 1.9 - inw * th * 0.5) + narrow * 0.6,
          'tongueOut': np.outer(tipw ** 0.6, (-inw * th * 3.2 + up * th * 1.0) * reach) + narrow}
    for k_ in ('jawFwd',):
        if k_ in fp.r.shapes: mo[k_] = np.tile(fp.r.shapes[k_][np.argmax(fp.r.jaw)], (len(m.v), 1))
    colr = rgb(col or fp.S['tongue'])
    fp.add(m, M('wet', tuple(colr), 0.32, lambda q: (q.mul(0.9 + 0.2 * fbm(q.P, 900, 2)), q.mix(colr * A(0.8, 0.6, 0.65), sstep(0.3, 1, q['tt']))), dens=0.35), mo)


# ====================================================================== eyes
def lid_ring(fp, s, k=1, upper=None):
    h = fp.h; a = fp.m.a; ids = (h.eyeL if s > 0 else h.eyeR)[k]
    if upper is not None: ids = ids[a['eup'][ids] == upper]; ids = ids[np.argsort(a['et'][ids])]
    return ids


def ride(fp, idx, w=None, idx2=None):
    """Morphs copied from head vertices (optionally blended between two)."""
    S = fp.stack[idx] if idx2 is None else lerp(fp.stack[idx], fp.stack[idx2], w[:, None, None])
    return {nm: S[:, j] for j, nm in enumerate(fp.names) if np.abs(S[:, j]).max() > 1e-6}


def along_lid(fp, s, upper, k, ring=1):
    ids = lid_ring(fp, s, ring, upper); tt = fp.m.a['et'][ids]
    j = np.clip(np.searchsorted(tt, k) - 1, 0, len(tt) - 2); f = np.clip((k - tt[j]) / np.maximum(tt[j + 1] - tt[j], 1e-6), 0, 1)
    return lerp(fp.m.v[ids[j]], fp.m.v[ids[j + 1]], f[:, None]), ids[j], ids[j + 1], f


def tearline(fp, col='#9a7068', car='#a85a55', size=0.5):
    """A wet meniscus where the lower lid meets the eye, and the caruncle in the inner corner."""
    h = fp.h; r = h.E['r']
    for s in (1, -1):
        c, R = h.eye_frame(s); k = np.linspace(0.04, 0.96, 10)
        P, i0, i1, f = along_lid(fp, s, -1, k, 1)
        d = norm(P - c); upv = R[:, 1]; env = np.sin(np.pi * (k - 0.04) / 0.92) ** 0.5
        hgt = r * 0.07 * size * env
        rows = [c + d * r * 0.995 + upv * hgt[:, None] * 1.0, c + d * (r * 1.008) + upv * hgt[:, None] * 0.2, c + d * r * 1.03 - upv * hgt[:, None] * 0.6]
        m = grid(np.array(rows))
        if (m.n * (m.v - c)).sum() < 0: m.flip()
        m.fill('ao', 0.8)
        rep = lambda v: np.tile(v, 3)
        fp.add(m, M('tear', col, 0.06, dens=0.2), ride(fp, rep(i0), rep(f), rep(i1)))
        # caruncle
        az, base, _, _ = h.lid_angles(np.array([0.06]), True)
        q = c + R @ h.sph(az[0], base[0], r * 0.97)
        g = sphere((0, 0, 0), 1, 6, 3); g.v = g.v * A(r * 0.16, r * 0.13, r * 0.10) * size; g.xform(t=q, rot=R if s > 0 else R @ np.diag([-1, 1, 1])); g.normals(); g.fill('ao', 0.6)
        fp.add(g, M('tear', car, 0.15, dens=0.2), {})


def lashes3(fp, length=0.45, col='#1c120c', lower=0.0, curl=0.5, flare=0.4, kind='lash', n=12, droop=0.0):
    """Lash strips cut from the strand atlas."""
    from groom import ribbon, STRAND
    h = fp.h; r = h.E['r']
    from strands import tile
    for s in (1, -1):
        c, R = h.eye_frame(s)
        for upper, L, kd in ((1, length, kind), (-1, lower, 'lash2')):
            if L <= 0: continue
            k = np.linspace(0.05, 0.98, n) if upper > 0 else np.linspace(0.35, 0.95, n // 2); Q, i0, i1, f = along_lid(fp, s, upper, k, 2)
            out = norm(Q - c); upv = R[:, 1] * upper; fwv = R[:, 2]; side = R[:, 0]
            ln = r * L * (0.4 + 0.6 * sstep(0.0, 0.6, k)) * (1 + flare * (k - 0.5))
            d1 = norm(out * 0.35 + fwv * 1.0 - upv * (0.1 + droop) + side * 0.1); d2 = norm(out * 0.3 + fwv * 0.8 + upv * (0.2 + curl * 0.9) + side * 0.3)
            rows = np.array([Q - out * r * 0.04, Q + d1 * ln[:, None] * 0.4, Q + (d1 * 0.4 + d2 * 0.35) * ln[:, None], Q + (d1 * 0.4 + d2 * 0.7) * ln[:, None]])
            x0, y0, x1, y1 = tile(kd)
            uv = np.stack(np.broadcast_arrays(lerp(x0, x1, (k - k[0]) / (k[-1] - k[0]))[None], lerp(y0, y1, np.array([0, 0.35, 0.68, 1.0]) if upper > 0 else np.array([0.2, 0.45, 0.72, 1.0]))[:, None]), -1)
            m = grid(rows, uv=uv); m.a['kuv'] = m.a.pop('uv'); m.a['duv'] = m.a.pop('g'); m.meta = dict(group='groom', noocc=True, noao=True)
            m.n = np.tile(norm(fwv + upv * 0.4), (len(m.v), 1)); m.fill('aux', [*(rgb(col) if upper > 0 else np.clip(rgb(col) * 2.2 + 0.08, 0, 1)), 0.0]); m.fill('ao', 0.9); m.fill('p1', 0.0); m.fill('lodk', 1.0 if upper > 0 else 0.0)
            rep = lambda v: np.tile(v, 4)
            fp.add(m, STRAND, ride(fp, rep(i0), rep(f), rep(i1)))
    fp.ex.setdefault('groom', dict(shine=0.9, tone=0.6))


def brows3(fp, pts, w, col='#3a2418', col2=None, taper=(0.8, 1.0, 0.3), kind='brow', layers=2, lift=0.0007, asym=(0, 0), hairs=0, hairlen=1.0, n=12, fill=0.8):
    """Brows of layered strand cards over a soft painted base. asym: (dy, dx) offset of the right brow."""
    from groom import ribbon, join, STRAND
    P2 = curve(pts, n); t = np.linspace(0, 1, n); wd = w * np.interp(t, [0, 0.3, 1], taper)
    P, N = fp.on(P2[:, 0], P2[:, 1]); fp.browline = curve(P, 60); fp.broww = w * 0.8; fp.browtaper = np.interp(np.linspace(0, 1, 60), t, wd / w)
    fp.S['brow'] = col; fp.S['browA'] = 0.0
    c0 = rgb(col); c1 = rgb(col2) if col2 is not None else np.clip(c0 * 1.3 + 0.03, 0, 1)
    from strands import tile
    only = [k for k in fp.names if k.startswith(('brow', 'sneer', 'cheek', 'squint', 'eyeWide'))]
    rng = np.random.default_rng(5)
    tree = cKDTree(fp.browline); tp = fp.browtaper
    def under(tx, Q, L):
        d, i = tree.query(Q); ww = w * tp[i]; nz = fbm(L * A(0.5, 1.2, 1), 1200, 2, 8)
        tx.dye2(c0, sstep(ww * 1.15, ww * 0.55, d + nz * ww * 0.15) * fill * sstep(0.0, 0.15, i / 59 + 0.04)); tx.rough = tx.rough + 0.15 * sstep(ww * 1.2, ww * 0.5, d)
    fp.extra_paint.append(under)
    for s in (1, -1):
        ms = []
        Q2 = P2 * A(s, 1) + (A(-asym[1], asym[0]) * (0.5 + t[:, None]) if s < 0 else 0)
        for li in range(layers):
            off = (li - (layers - 1) / 2) * 0.12
            T2 = norm(np.gradient(Q2, axis=0)); U2 = np.stack([-T2[:, 1] * s, T2[:, 0] * s], 1)
            # the tile's hairs fill about half its height
            half = wd * (2.0 if li == 0 else 1.7)
            sh = (0.1 if li else 0)
            rows = []; vs = (-1, -0.5, 0, 0.5, 1)
            for v in vs:
                q = Q2 + U2 * ((v * half) + off * wd)[:, None] + T2 * sh * w * 3
                Pp, Nn = fp.on(q[:, 0], q[:, 1])
                # ride over the highest skin nearby, so the card never dips into the lid
                for dx_, dy_ in ((0, 0.4), (0, -0.4), (0.4, 0), (-0.4, 0)):
                    q2 = q + (U2 * dy_ + T2 * dx_) * wd[:, None]; P2_, _ = fp.on(q2[:, 0], q2[:, 1]); Pp[:, 2] = np.maximum(Pp[:, 2], P2_[:, 2])
                rows.append(Pp + A(0, 0, 1) * lift * (1.6 + li * 1.2) * fp.r.fs / 0.078)
            G = np.array(rows)[::-1]   # first row on top
            G[1:-1, :, 2] = np.maximum(G[1:-1, :, 2], (G[:-2, :, 2] + G[2:, :, 2]) / 2)
            x0, y0, x1, y1 = tile(kind)
            uv = np.stack(np.broadcast_arrays(lerp(x0, x1, t)[None], lerp(y0, y1, np.linspace(0.0, 1.0, 5))[:, None]), -1)
            m = grid(G, uv=uv); m.a['kuv'] = m.a.pop('uv'); m.a['duv'] = m.a.pop('g')[:, ::-1].copy(); m.meta.pop('grid', None)
            _, nn = fp.onto(m.v); m.n = nn
            m.fill('aux', [*lerp(c0, c1, li / max(layers - 1, 1) * 0.7), 0.12]); m.fill('ao', 0.9 + 0.1 * li); m.fill('p1', 0.0); m.fill('emit', rng.random()); m.fill('lodk', 1.0 if li == 0 else 0.0)
            ms.append(m)
        Pc, Nc = fp.on(Q2[:, 0], Q2[:, 1]); T = norm(np.gradient(Pc, axis=0))
        for i in range(hairs):
            u = rng.uniform(0.03, 0.9); j = min(int(u * (n - 1)), n - 2); sd = norm(np.cross(Nc[j], T[j])) * s
            o = rng.uniform(-0.8, 0.8); p = Pc[j] + sd * o * wd[j]
            d = norm(T[j] + sd * (1.0 * (1 - u) ** 2 - o * 0.4 + rng.uniform(-0.3, 0.3)) + Nc[j] * 0.3)
            L = w * rng.uniform(1.6, 2.8) * hairlen; q = np.array([p, p + d * L * 0.5 + Nc[j] * w * 0.3, p + d * L + Nc[j] * w * 0.2 - sd * L * 0.15])
            ms.append(ribbon(q, Nc[j], w * 0.45, 'fine', lerp(c0, c1, rng.random()), 0.95, 0.0, 0.15, seed=rng.random(), lod=0, vn=Nc[j]))
        G = join(ms); G.meta['group'] = 'groom'
        fp.add(G, STRAND, follow=1.0, only=only)
    fp.ex.setdefault('groom', dict(shine=0.9, tone=0.6))


# ====================================================================== assembly
def skin3(col, fem=False, **kw):
    c = rgb(col)
    base = dict(col=col, col2=hx(c * A(1.0, 0.94, 0.92)), col2A=0.25, lip=hx(c * A(0.84, 0.66, 0.66)), lipA=0.65, lipR=0.36, blush=hx(c * A(1.0, 0.76, 0.74)), blushA=0.25,
                shadow=hx(c * A(0.62, 0.50, 0.50)), socketA=0.14, lid=hx(c * A(0.86, 0.74, 0.74)), lidA=0.35, liner='#3a2018', linerA=0.6, rough=0.55, mottle=0.02, blushR=0.45, noseA=0.6, dk=1.5, seamA=0.8,
                lipE=(0.2, 0.75), linerLo=0.1, lidLo=0.2, aoF=0.45, cavity='#2a0c0c', gum='#8a3a3c', teeth='#e4dac6', tongue='#b05a60', mag=2.8)
    if fem: base.update(lip=hx(lerp(c, rgb('#b04850'), 0.55)), lipA=0.8, lipR=0.32, blushA=0.32, liner='#24140e', linerA=0.95, lidA=0.4, rough=0.54)
    return D(base, kw)


def dress_face(fp, look=None, brows=None, lashes=None, teeth=None, tongue=None, tear=None, paint=None, paints=(), dens=1.6, post_=()):
    """Skin, features and mouth for any rigged head. Call instead of fp.skin/brows/lashes/teeth/tongue."""
    look = look or {}
    if brows: brows3(fp, **brows)
    pt, post = complexion(fp, look)
    fp.skin(paint, dens)
    fp.extra_paint.append(pt)
    for q in paints: fp.extra_paint.append(q(fp) if getattr(q, 'late', False) else q)
    fp.post_paint.append(post)
    for q in post_: fp.post_paint.append(q(fp) if getattr(q, 'late', False) else q)
    if look.get('creases', True): crease_drive(fp)
    else: fp.ex.setdefault('face', {})
    # thin flesh lets light through
    Lm = landmarks(fp); V = fp.m.v; Q = V * A(1, 1, 1); Q[:, 0] = np.abs(Q[:, 0])
    tr = 0.12 + 0.35 * falloff(Q, Lm['nose'], Lm['nw'] * 1.6) + 0.15 * fp.m.a['lipm'] + 0.1 * fp.m.a['lidm']
    fp.skin_out.a['p1'] = np.where(fp.m.a['bag'] > 0, 0, tr)[fp.skin_src]
    if tear is not False: tearline(fp, **(tear or {}))
    if lashes: lashes3(fp, **lashes)
    if teeth is not False:
        dentition(fp, **(teeth or {})); tongue3(fp, **(tongue or {}))
    return fp


def late(fn): fn.late = True; return fn


def face3(build, sk, origin, scale, skin, look=None, brows=None, lashes=None, teeth=None, tongue=None, tear=None, paints=(), ears=1.0, ear_out=18, ear_kw=None, scalp=None, res=1.0, fem=False, dens=1.6, post=()):
    """build(S: Sculptor) sculpts the head and returns S.info(...)."""
    import people
    S = Sculptor()
    probe = getattr(build, 'p', {}); S.p.update(probe)
    if 'necky' in people.NECK_HINT: S.p['necklen'] = S.p['chin'] - people.NECK_HINT['necky']
    elif 'y' in people.NECK_HINT: S.p['necklen'] = float(np.clip(S.p['chin'] - (people.NECK_HINT['y'] - origin[1]) / scale, 0.03, 0.12))
    c, I = build(S); p = I['p']; g = p.get; er, mw, my = I['er'], g('mw'), g('my')
    ch = neck_chart(c, g('chin'), g('crown'), g('W') * 1.15, zc=I['zc'] + 0.01, neck=g('chin') - g('necklen'), zn=g('neckz'), tilt=g('tilt', 30))
    eye = D(dict(c=tuple(I['eye']), r=er, yaw=10, up=21, lo=18, w_in=54, w_out=62, tilt=3, up_pw=0.7, lo_pw=0.75, thick=0.10, lid_up=34, lid_lo=20, crease=0.45, bulge=0.4, low_th=0.6, reach=(1.6, 1.7, 1.5), open=True, wrap=True), g('eye'))
    gapn = g('nbase', g('ny') - g('ntip')) - my
    mouth = D(dict(y=my, w=mw, curve=0.001, lip_u=0.0065, lip_l=0.0085, full_u=0.0034, full_l=0.0044, bow=0.15, roll=0.003, gap=0.0001, depth=0.045, open_h=0.02,
                   taper_u=0.8, taper_l=0.85, corner_in=0.002, fan=0.003, prof=[0.0, 0.7, 1.0, 0.8, 0.45], blend=0.7), g('mouth'))
    if 'reach' not in mouth: mouth['reach'] = (1.5, max(min(0.016, gapn * 0.72), mouth['lip_u'] + 0.004), max(min(0.022, (my - g('chin')) * 0.5), mouth['lip_l'] + 0.007))
    jaw = D(dict(hinge=(0, -0.03, -0.005), open=17, neck=((0, g('chin') - 0.012, 0.0), (0, 1, 0.7)), neck_w=0.03, corner=0.35), g('jawd'))
    topo = D(dict(r_mid=12, c_ew=12, c_side=14, r_top=10, r_nk=6, r_ch=8, c_m=12, c_ei=4, r_m=10, r_e=10, m_rings=8, e_rings=5, even=20, e_share=0.6), g('topo'))
    if g('asym'): topo['asym'] = g('asym')
    if 'post' in people.NECK_HINT: topo['post'] = people.NECK_HINT['post']
    h = Head(c, ch, eye, mouth, jaw, res=res, chin=(0, g('chin') - 0.002, g('zf') - 0.04), **topo)
    r = FaceRig(h, **D(dict(cheek=tuple(I['cheek']), brow=tuple(I['brow']), nose=tuple(I['tip']), lipup=1.15, wide=0.85, rich=True, nw=g('nw'), chin_d=(my - g('chin')) * 0.62 / mw), g('rig')))
    fp = FaceParts(h, r, sk, origin, skin, scale); fp.I = I
    if brows is not None:
        b = dict(brows); ex = g('ex'); by = g('browy') + 0.002 + b.pop('y', 0.0); arch = b.pop('arch', 0.004); tilt = b.pop('tilt', 0.0); x0 = b.pop('x0', 0.55); x1 = b.pop('x1', 1.55)
        b.setdefault('pts', [(ex - er * x0 * 1.6, by - 0.002 - tilt), (ex - er * 0.2, by + arch * 0.6), (ex + er * 0.7, by + arch), (ex + er * x1, by - 0.003 + tilt)])
        b.setdefault('w', 0.0026 if fem else 0.0042); b.setdefault('kind', 'brow' if fem else 'brow2'); brows = b
    if lashes is None: lashes = dict(length=0.5) if fem else dict(length=0.2, col='#2a1a12', kind='lash2', curl=0.3)
    pl = list(paints)
    if scalp:
        from hair import Scalp
        Sc = Scalp(c, (0, 0.0, I['zc'] + 0.005), I['W'] * 1.3); pl.append(scalp3(Sc, *scalp))
    dress_face(fp, look, brows, lashes or None, teeth, tongue, tear, lambda t, Q, L: t.mix(skin.get('nostril', '#3a1a14'), falloff(Q, I['nos'], A(g('ntip') * 0.45, g('ntip') * 0.35, g('ntip') * 0.7)) * 0.7), pl, dens, post)
    if ears: people.add_ears(fp, skin['col'], ears, ear_out, **(ear_kw or {}))
    fp.ex['face']['lods'] = ((0.45, 0.015, 3600), (0.2, 0.06, 1400))
    return fp


def scalp3(S, line, col, amt=0.9, soft=7):
    """Scalp tint that fades out in fine streaks, so the hairline has no hard edge."""
    def f(t, Q, L):
        az, el = S.ang(L); e = line(az)
        st = fbm(L * A(1, 0.5, 1), 500, 2, 4) * 0.6 + fbm(L, 90, 2, 5) * 0.6
        w = sstep(e - soft, e + soft * 0.6, el + st * soft * 0.5)
        t.dye2(col, w * amt); t.rough = lerp(t.rough, 0.7, w)
    return f


def head(**p):
    """Decorator carrying the landmarks a sculpt needs before it is built (chin, crown...)."""
    def deco(fn): fn.p = p; return fn
    return deco
