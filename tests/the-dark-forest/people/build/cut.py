"""Tailoring: jackets and coats whose collar and lapels run in one piece along a roll line, raised pockets,
shoulder boards, insignia and other fittings."""
import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree
from collars import *


def front_surf(g):
    S = surf(g); k = S.FN[:, 2] > 0.05
    return Surface(S.V, S.T[k])


def back_surf(g):
    S = surf(g); k = S.FN[:, 2] < -0.05
    return Surface(S.V, S.T[k])


class Front:
    """The opening of a tailored jacket: a roll line from the break point up each side of the chest and round the neck.
    brk: height of the break (reference metres). x0: half width of the opening below it. cutaway: how far the fronts part below."""
    def __init__(self, F, brk=1.16, x0=0.0, off=0.014, cutaway=0.0, hem=0.82, side=1.25, bow=0.004, flare=0.0, under=0.006):
        self.F = F; s = self.s = F.s; self.N = N = neck(F.name)
        self.off = off * s; self.side = side
        self.K = N.at(np.array([N.base(side) - 0.004 * s]), np.array([side]), self.off)[0]
        self.yb = float(F.y(brk)); self.x0 = x0 * s; self.cut = cutaway * s; self.yh = float(F.y(hem)); self.bow = bow * s; self.flare = flare * s
        self.under = under * s

    def x(self, y):
        """Half width of the opening at height y."""
        t = np.clip((y - self.yb) / (self.K[1] - self.yb), 0, 1.3)
        up = lerp(self.x0, self.K[0], t) + self.bow * np.sin(np.pi * np.minimum(t, 1))
        b = np.clip((self.yb - y) / max(self.yb - self.yh, 0.05), 0, 1.5)
        lo = self.x0 + self.cut * b ** 2.2 + self.flare * b
        return np.where(y > self.yb, up, lo)

    def field(self, C):
        F, N = self.F, self.N; s = self.s
        P = np.stack([C['x'], C['y'], C['z']], 1); h, th, x, z = F.neck_coords(P)
        nk = np.maximum(N.base(th) + 0.014 * s - h, np.hypot(x, z) - 0.15 * s)
        o = C['ax'] - self.x(C['y']) + self.under
        if self.x0 <= 0 and self.cut <= 0: o = np.where(C['y'] < self.yb, 1.0, o)
        elif self.x0 <= 0: o = np.where((C['y'] < self.yb) & (self.x(C['y']) < 0.004), 1.0, o)
        o = np.where(C['z'] > N.c[2] - 0.01 * s, o, 1.0)
        o = np.where(C['y'] > self.K[1] + 0.01 * s, 1.0, o)
        return np.where(C['arm'] > 0.5, 1.0, np.minimum(nk, o))

    def collar(self, g, lapel=0.085, stand=0.028, leaf=0.042, kind='notch', gorge=0.80, slot=0, lslot=None, thick=0.005, roll=0.008, n=34, spread=0.5, lift=0.002):
        """Collar and lapels in one strip. kind: notch, peak, shawl, plain."""
        F, N, s = self.F, self.N, self.s
        S = front_surf(g); SA = surf(g)
        # stations along the left half: chest then neck
        nc = n
        # gorge sits where the lapel ends; put stations exactly on the notch
        t = np.unique(np.round(np.r_[np.linspace(0, 1, nc), gorge - 0.01, gorge, gorge + 0.012, gorge + 0.05, gorge + 0.09], 4))
        ys = lerp(self.yb, self.K[1], t); xs = self.x(ys)
        Pc, Nc = on_surface(S, np.stack([xs + 0.008 * s, ys], 1), 0.0)
        zc_ = ndimage.gaussian_filter1d(ndimage.median_filter(Pc[:, 2], 5, mode='nearest'), 1.5, mode='nearest')
        C = np.stack([xs, ys, zc_], 1)
        C = lerp(C, self.K, ss(0.82, 1.0, t)[:, None])
        A = np.linspace(self.side, np.pi, 16)[1:]
        Bk = N.at(N.base(A) - 0.004 * s, A, self.off)
        R = np.concatenate([C, Bk]); m = len(R)
        R = ndimage.gaussian_filter1d(R, 0.8, axis=0, mode='nearest'); R[0] = C[0]; R[-1] = Bk[-1]
        u = np.r_[t, 1 + (A - self.side) / (np.pi - self.side)]
        k = ss(gorge - 0.08, 1.3, u)          # 0 lapel .. 1 collar
        # outward direction across the strip
        T = norm(np.gradient(R, axis=0))
        dch = norm(np.cross(T, [0, 0, 1.]))
        if dch[nc // 2, 0] < 0: dch = -dch
        ang = np.r_[np.full(len(t), self.side), A]
        rad = N.dir(ang)
        # lapel width profile
        if kind == 'shawl': w = lapel * np.interp(t, [0, 0.3, 0.6, 0.85, 1], [0.02, 0.55, 0.95, 1.0, 0.7])
        elif kind == 'plain': w = lapel * np.interp(t, [0, 0.5, 0.9, 1], [0.6, 0.8, 1.0, 0.8])
        else:
            q = t / gorge
            wl = lapel * np.interp(q, [0, 0.2, 0.5, 0.8, 1.0], [0.03, 0.38, 0.72, 0.92, 1.0])
            wc = np.interp(t, [gorge, gorge + 0.012, gorge + 0.05, gorge + 0.09, 1], [0.55, 0.55, 0.6, 0.8, 0.7]) * lapel
            w = np.where(t <= gorge, wl, wc)
        w = np.r_[w * s, np.full(len(A), leaf * s)]
        w = lerp(w, leaf * s, ss(0.95, 1.35, u))
        # where the outer edge leans along the line
        lean = np.zeros(m)
        if kind in ('notch', 'peak'):
            q = np.clip(u / gorge, 0, 1)
            lean = np.where(u <= gorge, (0.04 if kind == 'peak' else 0.012) * q ** 3, -0.004 * ss(1.0, gorge, u)) * s
        st = stand * s * k
        up = N.up
        # cross-section: stand, roll, leaf
        prof = [(0, 0.0), (0, 0.6), (0, 1.0), (1, 0.5), (1, 1.0)] + [(2, v) for v in (0.2, 0.4, 0.6, 0.8, 1.0)]
        rows = []
        rr = 0.003 * s
        for ph, v in prof:
            # chest: folded flat outward
            if ph == 0: cx, cz = -0.004 * s * (1 - v) + 0 * w, -0.002 * s + roll * s * v
            elif ph == 1: cx, cz = rr * v * 1.5 + 0 * w, roll * s * (1 + 0.15 * np.sin(v * 3))
            else: cx, cz = rr * 1.5 + (w - rr * 1.5) * v, roll * s * (1 - v) ** 1.5 + 0.006 * s + lift * s * v
            rk = ss(0.0, 0.25, u)
            ch = R + dch * cx[:, None] + T * (lean * (v if ph == 2 else 0))[:, None] + np.array([0, 0, 1.]) * (cz * (0.3 + 0.7 * rk))[:, None]
            # neck: up the stand and down outside
            if ph == 0: o, hh = 0.004 * s * (1 - v) + 0 * w, lerp(-0.025 * s, st, v)
            elif ph == 1: o, hh = rr * (1 - np.cos(v * 2.6)) + 0 * w, st + rr * np.sin(v * 2.6)
            else: o, hh = 2 * rr + w * spread * v ** 1.2, st - w * 1.15 * v
            nk = R + rad * o[:, None] + up * hh[:, None]
            rows.append(lerp(ch, nk, k[:, None]))
        P = np.array(rows)
        # lay the lapel on the chest
        Q = P.reshape(-1, 3); kk = np.tile(k, len(prof)); vv = np.repeat([v if ph == 2 else 0 for ph, v in prof], m)
        zz = on_surface(S, Q[:, :2] + [0.004 * s, 0], 0.0)[0][:, 2].reshape(len(prof), m)
        zz = ndimage.gaussian_filter(ndimage.median_filter(zz, (1, 5), mode='nearest'), (0.7, 1.2), mode='nearest')
        hgt = Q[:, 2] - np.tile(R[:, 2], len(prof))
        Q[:, 2] = lerp(zz.ravel() + hgt, Q[:, 2], np.maximum(kk, 0))
        P = Q.reshape(len(prof), m, 3)
        # mirror into one strip
        M = np.concatenate([P, (P * [-1, 1, 1])[:, -2::-1]], 1)
        full = np.concatenate([k, k[-2::-1]])
        # the leaf rests on the shoulders
        L = M[6:].reshape(-1, 3).copy(); gap = np.tile(0.004 * s + 0.004 * s * full, len(prof) - 6)
        for _ in range(4):
            L = SA.push_out(L, gap)
            G3 = L.reshape(len(prof) - 6, -1, 3); sm = ndimage.gaussian_filter(G3, (0.6, 1.0, 0), mode='nearest')
            L = lerp(G3, sm, full[None, :, None]).reshape(-1, 3)
        M[6:] = SA.push_out(L, gap * 0.8).reshape(len(prof) - 6, -1, 3)
        c = grid(M, slot=slot)
        # outward faces of the leaf
        i0 = 7 * (M.shape[1] - 1); fc = c.V[c.T[i0:i0 + M.shape[1]]].mean(1)
        out = fc - np.array([0, N.c[1] - 0.3 * s, N.c[2] - 0.05 * s])
        if (fnormals(c.V, c.T[i0:i0 + M.shape[1]]) * out).sum() < 0: c.flip()
        uu = np.concatenate([u, u[-2::-1]])
        c.va['ru'] = np.tile(uu, len(prof)); c.va['gorge'] = np.full(len(c.V), gorge)
        if lslot is not None: c.slot[c.va['ru'][c.T].mean(1) < gorge] = lslot
        c = solidify(c, thick * s)
        W = g.W[cKDTree(g.V).query(c.V)[1]]
        c.W = smooth(collar_weights(W, 0.3), c.A, 4)
        return c


def p_collar(F, pid=1):
    """Stitching along the edge of collar and lapels, and the gorge seam."""
    def p(B):
        k = B.pid == pid
        if not k.any() or 'ru' not in B.g.va: return
        ru = B.get(B.g.va['ru']); gg = B.get(B.g.va['gorge'])
        w = max(0.0012, B.texel)
        B.seam(np.where(k, (B.gv - 0.95) * 0.12, 1), w, 0.0007, 0.0)
        B.seam(np.where(k & (B.gv > 0.45), (ru - gg) * 0.3, 1), w, 0.0012, 0.0)
    return p


# ------------------------------------------------------------------ fittings
def on_front(g, x, y, off=0.0, back=False):
    S = back_surf(g) if back else front_surf(g)
    P, N = on_surface(S, [[x, y]], off, (0, 0, 1.0) if back else (0, 0, -1.0))
    return P[0], N[0]


def basis(n, up=(0, 1, 0.)):
    n = norm(n); up = norm(np.asarray(up, float) - n * (n @ up)); return np.stack([np.cross(up, n), up, n], 1)


def flap_pocket(F, g, x, y, w, h, flap=0.04, slot=0, bslot=None, off=0.004, point=0.0, body_=True, back=False, S=None):
    """A patch pocket with a flap, in reference coordinates."""
    s = F.s; S = S or (back_surf(g) if back else front_surf(g)); d = (0, 0, 1.0) if back else (0, 0, -1.0)
    cx, cy, w, h, flap = x * s, float(F.y(y)), w * s, h * s, flap * s
    out = []
    if body_:
        def ol(U, V):
            r = 1 - 0.12 * ss(0.85, 1.0, V)
            return cx + (U - 0.5) * w * r, cy + h / 2 - V * h
        out.append(patch(S, ol, 6, 6, off, 0.004, d, slot, src=g, lift=lambda U, V: 0.003 * np.sin(np.pi * U) * np.sin(np.pi * V)))
    if flap:
        def fl(U, V):
            return cx + (U - 0.5) * w * 1.06, cy + h / 2 + 0.004 - V * (flap + point * s * (1 - np.abs(2 * U - 1)))
        f = patch(S, fl, 7, 4, off + 0.006, 0.004, d, slot, src=g, lift=lambda U, V: 0.002 * V)
        out.append(f)
        if bslot is not None: out.append(buttons(f, [(cx, cy + h / 2 - flap * 0.75)], 0.007 * s, bslot, d))
    return merge(out)


def welt(F, g, x, y, w, h=0.022, tilt=0.0, slot=0):
    s = F.s; cx, cy = x * s, float(F.y(y))
    return patch(front_surf(g), lambda U, V: (cx + (U - 0.5) * w * s, cy + (0.5 - V) * h * s + (U - 0.5) * tilt * s * np.sign(x or 1)), 6, 2, 0.004, 0.004, slot=slot, src=g)


def board(F, g, w=0.045, L=0.10, slot=1, off=0.004, inset=0.0, stripes=0, sslot=2, thick=0.006, stud=None):
    """Shoulder boards lying on top of the shoulders."""
    s = F.s; S = surf(g); k = S.FN[:, 1] > 0.1; S = Surface(S.V, S.T[k]); out = []
    sx = F.J['upperArmL'][0]; zc0 = F.J['upperArmL'][2] - 0.005 * s
    L = min(L, (sx - 0.10 * s) / s)
    for sg in (1, -1):
        uu = np.linspace(0.1, 0.9, 9); P, _ = on_surface(S, np.stack([sg * (sx - 0.012 * s - inset * s - uu * L * s), 0 * uu, 0 * uu + zc0], 1), 0.0, (0, -1, 0.))
        fit = np.polyfit(uu, P[:, 1], 2); fit[2] += 0.001
        def lay(u0, u1, ww, o, sl, nu=8, taper=0.75):
            U, V = np.meshgrid(np.linspace(u0, u1, nu), np.linspace(-1, 1, 4))
            x = sg * (sx - 0.012 * s - inset * s - U * L * s); z = zc0 + V * w * s / 2 * lerp(1, taper, U)
            P, _ = on_surface(S, np.stack([x.ravel(), 0 * x.ravel(), z.ravel()], 1), 0.0, (0, -1, 0.))
            y = P[:, 1].reshape(U.shape)
            # a stiff board: one straight slope along the shoulder
            y = np.broadcast_to(np.polyval(fit, U), U.shape) + 0 * V
            G3 = np.stack([x, y + o + 0.002 * (1 - V ** 2), z], -1)
            b = grid(G3, slot=sl)
            if fnormals(b.V, b.T)[:, 1].mean() < 0: b.flip()
            return solidify(b, thick)
        b = lay(0, 1, w, off, slot); bind(b, g); out.append(b)
        for i in range(stripes):
            u0 = 0.12 + i * 0.15; out.append(bind(lay(u0, u0 + 0.06, w, off + 0.002, sslot, 2), g))
        if stud is not None:
            p = b.V[np.argmin(np.abs(b.V[:, 0]) + np.abs(b.V[:, 2] - zc0) * 2)] + [sg * 0.015 * s, 0.002, 0]
            p[2] = zc0; out.append(attach(ellipsoid(p, np.array([0.007, 0.004, 0.007]) * s, 8, 4, slot=stud), g))
    return merge(out)


def star(c, R, r, slot=0, rays=4, depth=0.004, inner=0.22, minor=0.0):
    """A faceted star in the plane of basis R (x right, y up, z out). Four long sword-like rays by default."""
    pts = []
    n = rays * 2
    for i in range(n):
        a = np.pi / 2 + i * 2 * np.pi / n
        rad = r if i % 2 == 0 else r * inner
        pts.append((np.cos(a) * rad, np.sin(a) * rad))
        if minor and i % 2 == 1:
            pts[-1] = (np.cos(a - 0.25) * rad, np.sin(a - 0.25) * rad)
            pts += [(np.cos(a) * r * minor, np.sin(a) * r * minor), (np.cos(a + 0.25) * rad, np.sin(a + 0.25) * rad)]
    pts = np.array(pts); m = len(pts)
    V = np.concatenate([[[0, 0, depth]], np.c_[pts, np.zeros(m)], np.c_[pts, np.full(m, -depth)]])
    i = np.arange(m); j = (i + 1) % m
    T = np.concatenate([np.stack([0 * i, 1 + i, 1 + j], 1), np.stack([1 + i, 1 + m + i, 1 + m + j], 1), np.stack([1 + i, 1 + m + j, 1 + j], 1)])
    g = G(V @ R.T + c, T, slot=slot); g.UV = V[T][..., :2]
    return g


def insignia(c, R, r=0.02, slot=0):
    """The Space Force emblem: a star whose four rays are drawn out like swords."""
    return star(c, R, r, slot, 4, r * 0.22, 0.2, 0.5)


def pin(F, g, x, y, r=0.018, slot=2, kind='star', off=0.004):
    p, n = on_front(g, x * F.s, float(F.y(y)), off); n = norm(n * [0.6, 0.6, 1]); R = basis(n); r *= F.s
    if kind == 'star': o = insignia(p, R, r, slot)
    elif kind == 'bar': o = rbox(p, [r * 2.6, r * 0.8, 0.005], 0.0015, 1, R, slot)
    elif kind == 'disc': o = disc(p, n, r, 0.004, slot, 14)
    else: o = star(p, R, r, slot, 5, r * 0.25, 0.45)
    return attach(o, g)


def ribbons(F, g, x, y, slot=3, slot2=2, rows=2, cols=3):
    """A small block of service ribbons."""
    p, n = on_front(g, x * F.s, float(F.y(y)), 0.003); R = basis(norm(n * [0.6, 0.6, 1])); out = []
    for i in range(rows):
        for j in range(cols):
            c = p + R @ np.array([(j - (cols - 1) / 2) * 0.026, i * 0.011, 0]) * F.s
            out.append(rbox(c, np.array([0.025, 0.010, 0.004]) * F.s, 0.001, 1, R, slot if (i + j) % 2 == 0 else slot2))
    return attach(merge(out), g)


def collar_tabs(F, N, h=0.018, off=0.012, a=0.55, slot=2, size=(0.03, 0.016)):
    out = []
    for sg in (1, -1):
        A = np.array([sg * a]); p = N.at(N.base(A) + h * F.s, A, off * F.s)[0]
        out.append(rbox(p, np.array([*size, 0.004]) * F.s, 0.0015, 1, basis(N.dir(A)[0], N.up), slot))
    return out


def sleeve_rings(F, g, n=3, t=1.78, slot=1, gap=0.05, h=0.012):
    return merge([limb_over(F, g, sd, 'arm', t - i * gap, h * F.s, 0.003, slot, 0.003) for sd in 'LR' for i in range(n)])


def zip_pull(F, g, x, y, slot=2):
    p, n = on_front(g, x, y, 0.004)
    return attach(rbox(p - [0, 0.012, 0], [0.012, 0.03, 0.004], 0.0015, 1, basis(n), slot), g)


def wrist(F, g, t=1.97, h=0.05, slot=0, ease=0.004, thick=0.005):
    return [limb_over(F, g, sd, 'arm', t - h / 0.54, h * F.s, ease, slot, thick) for sd in 'LR']


def shirt_cuffs(F, g, t=1.93, slot=3):
    """A little shirt showing past a jacket sleeve."""
    return [limb_over(F, g, sd, 'arm', t - 0.06, 0.055 * F.s, -0.006, slot, 0.004) for sd in 'LR']


def bridge(g, F, top=1.0):
    """Cloth hangs straight across the hollow between the legs."""
    C = coords(g, F); k = (C['arm'] < 0.3)
    ys = np.linspace(g.V[k, 1].min(), F.y(top), 12)
    if ys[-1] - ys[0] < 0.04: return g
    z0 = zc(F); ang, R = profile(F, ys, 72, z0, g.V[k])
    R = ndimage.gaussian_filter(R, (1, 1.5), mode=('nearest', 'wrap'))
    x, y, z = g.V.T; th = np.arctan2(x, z - z0); r = np.hypot(x, z - z0)
    tgt = ndimage.map_coordinates(np.concatenate([R, R[:, :1]], 1), [np.clip((y - ys[0]) / (ys[1] - ys[0]), 0, 11), (th + np.pi) / (2 * np.pi) * 72], order=1, mode='nearest')
    d = smooth(np.maximum(tgt - r, 0) * k * ss(ys[-1], ys[-1] - 0.08, y), g.A, 2)
    g.V = g.V + np.stack([np.sin(th), 0 * th, np.cos(th)], 1) * d[:, None]
    return g


# ------------------------------------------------------------------ shells
def jshell(F, field, ease=0.02, arm=None, seed=1, folds=0.7, tris=5000, shoulder=0.006, flare=0.004, fall=0.1, drape=1.0, loose=0.7, N=None, off=0.012, extra=None, legs_=0.0):
    def ex(C):
        e = shoulder * np.exp(-(C['ta'] / 0.3) ** 2) * ss(F.y(1.40), F.y(1.47), C['y']) + flare * ss(1.2, 2.0, C['ta']) * ss(0.3, 0.7, C['arm'])
        return e + (extra(C) if extra else 0)
    if F.name.startswith('f') and drape > 0.8:  # tailoring bridges the bust
        ex0 = ex; ex = lambda C: ex0(C) + 0.008 * ss(0.4, 0.1, C['arm']) * np.exp(-((C['y'] - F.y(1.33)) / 0.08) ** 2) * ss(0.0, 0.08, C['z'])
        loose = max(loose, 1.0)
    ez = ease_fn(ease, ease * 0.7 + 0.004 if arm is None else arm, extra=ex)
    g = shell(F, field, ez, relax=14, drape=drape, loose=loose, fall=fall, legs=legs_)
    g.W = smooth(g.W, g.A, 5)
    if folds:
        C = coords(g, F)
        add_folds(g, F, folds, seed, 0.5, np.where(C['arm'] > 0.5, ss(0.2, 0.7, C['ta']), ss(F.y(1.46), F.y(1.32), g.V[:, 1])))
    if not legs_: bridge(g, F)
    if N is not None: seat_neck(g, N, off, 0.012)
    return g.decimate(tris)


def cutf_(F, front, hem, sleeve=1.95, more=None):
    return allf(front.field if hasattr(front, 'field') else front, (lambda C: sleeves(C, sleeve)) if sleeve > 0 else (lambda C: sleeveless(F, C, -sleeve)), lambda C: above(F, C, hem), more)


def button_row(F, g, x, y0, y1, n, r=0.009, slot=2):
    """y0, y1 in body metres."""
    return buttons(g, [(x * F.s, y) for y in np.linspace(y0, y1, n)], r * F.s, slot)


def sack(F, name, hem=0.82, brk=1.17, x0=0.0, cutaway=0.05, ease=0.02, lapel=0.085, kind='notch', btn=2, seed=3, folds=0.7, res=512, extra=(), paint=None,
         pockets=True, sleeve=1.93, cuffs_=True, tris=5000, col=None, double=False, shoulder=0.007, fall=0.1, flare=0.0, seams='tailored', side=1.25, arm=None):
    """A tailored jacket. slots: 0 cloth, 1 trim, 2 buttons, 3 shirt cuffs."""
    fr = Front(F, brk, x0, 0.010 + ease * 0.3, cutaway, hem, side, flare=flare)
    g = jshell(F, cutf_(F, fr, hem, sleeve), ease, arm, seed, folds * 0.8, tris, shoulder, 0.004, fall, N=fr.N, off=0.012 + ease * 0.3)
    parts = [g, fr.collar(g, lapel, kind=kind, **(col or {}))]
    if btn:
        y1 = max(fr.yb - 0.11 * F.s * (btn - 1), F.y(hem) + 0.1 * F.s)
        if double: parts += [button_row(F, g, sg * 0.055, fr.yb, y1, btn) for sg in (1, -1)]
        else: parts.append(button_row(F, g, x0 + (0.018 if x0 else 0.004), fr.yb - 0.005, y1, btn))
    if pockets:
        parts += [flap_pocket(F, g, sg * 0.105, hem + 0.15, 0.13, 0.05, 0.045, body_=False) for sg in (1, -1)]
        parts.append(welt(F, g, 0.105, 1.335, 0.09, 0.02, 0.008))
    if cuffs_: parts += shirt_cuffs(F, g, sleeve)
    parts += [e(g, F) for e in extra]
    def p(B):
        if not x0: B.seam(np.where(frontm(B, F) & (B.P[:, 1] < fr.yb), B.P[:, 0] - (-0.03 if double else 0.012) * F.s, 1.0), max(0.0015, B.texel), 0.0016, 0.0)
    return finish(F, name, parts, paints(p, p_collar(F), paint), seed, folds, res, 0.005, seams)


def long_coat(F, name, hem=0.45, waist=1.04, brk=1.2, x0=0.0, ease=0.024, lapel=0.09, kind='notch', btn=3, seed=5, folds=0.8, flare=0.06, gap=0.12, res=512,
              extra=(), paint=None, col=None, famp=0.01, sleeve=1.95, hemline=None, double=False, tris=4500, sleeve_flare=0.006, seams='tailored', front=None, collar_=None, cuffs_=False):
    """A long coat with a hanging skirt. slots: 0 cloth, 1 trim, 2 buttons, 3 shirt cuffs."""
    fr = Front(F, brk, x0, 0.012 + ease * 0.3, 0.0, waist) if front is None else front
    g = jshell(F, cutf_(F, fr, waist, sleeve), ease, None, seed, folds * 0.7, tris, 0.008, sleeve_flare, 0.1, N=neck(F.name), off=0.014 + ease * 0.3)
    level_hem(g, F, waist)
    parts = [g, collar_(g, F) if collar_ else fr.collar(g, lapel, kind=kind, **{'stand': 0.032, 'leaf': 0.05, 'thick': 0.007, 'roll': 0.012, **(col or {})})]
    y0 = (fr.yb if front is None else F.y(1.40)) - 0.01
    if btn:
        for x in ((0.06, -0.06) if double else (x0 + (0.02 if x0 else 0.008),)): parts.append(button_row(F, g, x, y0, F.y(waist) + 0.04, btn, 0.011))
    if cuffs_: parts += shirt_cuffs(F, g, sleeve - 0.02)
    parts += [e(g, F) for e in extra]
    gt = float(np.arcsin(min(0.9, x0 / 0.15))) if x0 else 0.01
    L = waist - hem
    sk, cl = hang_skirt(F, waist, hem, g, True, ease + 0.004, flare, rows=int(np.clip(L * 24, 8, 18)), cols=52, folds=9, famp=famp, seed=seed, gap=max(gap, gt), gap_top=gt, hemline=hemline)
    def p(B):
        if not x0: B.seam(np.where(frontm(B, F) & (B.P[:, 1] < y0 + 0.02), B.P[:, 0] - 0.015, 1.0), max(0.0015, B.texel), 0.0016, 0.0)
    return skirted(F, name, parts, sk, cl, paints(p, p_collar(F), paint), seed, folds, res, 0.006, seams, folds)
