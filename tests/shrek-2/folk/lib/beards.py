"""Strand-grown facial hair. Each style lays a flow patch over the skin, tints the skin beneath so the
hair grows out of it, adds a thin core where the mass is thick, and combs locks of strand cards over it.
Everything rides the face's expression shapes."""
import math
import numpy as np
from scipy.spatial import cKDTree
from kit import *
from surf import M
import groom as gr
from groom import Cards, tuft, comb, layer, strays, STRAND
from hairdos import Patch, gnorm, gsamp, wig_mat
from hair import groom_merge, smooth_path, lock
from body import ring_fix

SHAPES = ['jawOpen', 'jawFwd', 'chin', 'smileL', 'smileR', 'frownL', 'frownR', 'cheekL', 'cheekR', 'wide', 'pucker', 'funnel', 'press', 'lipDown', 'shift', 'puff']
UPPER = ['smileL', 'smileR', 'frownL', 'frownR', 'lipUpL', 'lipUpR', 'wide', 'pucker', 'funnel', 'press', 'shift', 'sneer', 'puff']
KINDS = ('tuft', 'tuft2', 'beard')
PROF = ((0, 0.7), (0.3, 1.0), (0.7, 0.9), (1, 0.45))


class Marks:
    def __init__(self, fp):
        I = fp.I; p = I['p']; h = fp.h
        self.my, self.mw = h.mouth_c[1], abs(fp.r.corner[0]); self.lu, self.ll = h.M['lip_u'], h.M['lip_l']
        self.ny, self.nw, self.nt = p['ny'], p['nw'], p['ntip']; self.nb = p.get('nbase', p['ny'] - p['ntip'])
        self.chin, self.W, self.zc = I['chin'], I['W'], I['zc']; self.jy = p.get('jawy', I['chin'] + 0.03)
        self.mz = h.mouth_c[2]; self.ex, self.er = I['eye'][0], I['er']


def around(fp, az, y, off=0.0):
    """Points and normals on the fitted skin at azimuth (deg) and height, cast in from outside."""
    az, y = np.broadcast_arrays(np.asarray(az, float), np.asarray(y, float)); sh = az.shape
    a = np.radians(az.ravel()); d = np.stack([np.sin(a), 0 * a, np.cos(a)], 1); o = np.stack([0 * a, y.ravel(), np.full(a.size, fp.I['zc'])], 1)
    t, i, uv = fp.obvh.cast(o + d * 0.4, -d, 0.4); ok = i >= 0
    P = o + d * (0.4 - t)[:, None]; N = d.copy()
    if ok.any(): N[ok] = norm(fp.obvh.sample(fp.outer.n, i[ok], uv[ok]))
    if (~ok).any():
        r = fp.h.clay.cast(o[~ok], d[~ok], 0.4, mode=2); P[~ok] = o[~ok] + d[~ok] * np.where(r > 0, r, 0.05)[:, None]
    return (P + N * np.broadcast_to(off, sh).ravel()[:, None]).reshape(sh + (3,)), N.reshape(sh + (3,))


def patch(G, c, N=None):
    if N is None:
        N = gnorm(G)
        if ((G - c) * N).sum() < 0: N = -N
    return Patch(G, N, False)


def cards_of(fp, col=None, col2=None, seed=7, gloss=0.4):
    col = col or fp.hcol; return Cards(col, col2 if col2 is not None else getattr(fp, 'hcol2', None), seed=seed, gloss=gloss, var=0.07)


def roots(fp, G, col, amt=0.75, soft=0.004, reach=0.012):
    """Tint the skin under a patch, fading out in fine streaks."""
    u, t = np.meshgrid(np.linspace(0, 1, 60), np.linspace(0, 1, 30)); Q = gsamp(G, u, t).reshape(-1, 3)
    Q, _ = fp.onto(Q); tree = cKDTree(Q)
    # distance inside the patch, so the tint thins toward its border
    du = np.linalg.norm(np.diff(G[len(G) // 2], axis=0), axis=1).sum(); dt = np.linalg.norm(np.diff(G[:, G.shape[1] // 2], axis=0), axis=1).sum()
    inside = np.minimum(np.minimum(u, 1 - u) * du, np.minimum(t, 1 - t) * dt).ravel()
    def f(tx, Qm, L):
        d, i = tree.query(L, distance_upper_bound=reach + soft); ok = np.isfinite(d)
        if not ok.any(): return
        i = np.minimum(i, len(Q) - 1); st = fbm(L * A(1, 0.35, 1), 900, 2, 17)
        w = np.where(ok, sstep(-soft, soft, inside[i] - np.maximum(np.where(ok, d, 1) - 0.0015, 0) + st * soft * 0.8), 0) * (1 - sstep(0.2, 0.6, tx['lipm']))
        tx.dye2(col, w * amt * (0.85 + 0.25 * st)); tx.rough = lerp(tx.rough, 0.7, w * amt)
    fp.extra_paint.append(f)


def core_of(G, N, inset=0.002, t01=(0.3, 0.9), step=2, seed=0.4):
    R, C = G.shape[:2]; ri = np.unique(np.r_[np.arange(0, R, step), R - 1]); ci = np.unique(np.r_[np.arange(0, C, step), C - 1])
    u = np.linspace(0, 1, C)[None]; t = np.linspace(0, 1, R)[:, None]
    edge = np.minimum(np.minimum(u, 1 - u), np.minimum(t, 1 - t))
    H = G - N * (inset + 0.003 * (1 - sstep(0, 0.25, edge)))[..., None]
    H = H[ri][:, ci]; m = grid(H)
    if (m.n * N[ri][:, ci].reshape(-1, 3)).sum() < 0: m.flip()
    m.a['t'] = np.repeat(lerp(t01[0], t01[1], t[ri, 0]), len(ci)); m.fill('seed', seed); m.fill('under', 0.1)
    return m


def attach(fp, core, C, col=None, col2=None, gain=0.85, only=SHAPES, anchor=None, jaw=None, smooth=3):
    """Put a beard on the face. anchor(P)->P chooses where each vertex reads the skin's motion.
    jaw(P, w)->w adjusts how much of the jaw's swing each vertex takes."""
    col = col or fp.hcol; col2 = col2 if col2 is not None else getattr(fp, 'hcol2', None)
    def motion(m, sm):
        P = anchor(m.v) if anchor else m.v
        i, uv, _ = fp.obvh.closest(P); S = fp.obvh.sample(fp.stack[fp.outer_ids], i, uv) * gain
        if sm and len(m.f):
            S = m.smoothed(sm, 0.5, 0, None, S.reshape(len(P), -1)).reshape(S.shape)
        mo = {k: S[:, j] for j, k in enumerate(fp.names) if k in only and np.abs(S[:, j]).max() > 5e-4}
        if jaw is not None:
            w = jaw(m.v, fp.obvh.sample(fp.h.m.a['jaw'][fp.outer_ids], i, uv))
            if sm: w = m.smoothed(sm, 0.5, 0, None, w)
            mo['jawOpen'] = fp.jaw_delta(m.v) * np.clip(w, 0, 1)[:, None]
        return mo
    if core is not None:
        m = groom_merge(core if isinstance(core, list) else [core]); m.meta['keep'] = True
        slot = getattr(fp, 'hslot', None)
        mat = gr.under_mat(col, col2, dark=0.85, clump=0.006, dens=1.0, **({'dye': (slot, col)} if slot else {}))
        fp.add(m, mat, motion(m, smooth))
    cm = C.mesh()
    if cm is not None:
        cm.meta['group'] = 'groom'; fp.add(cm, STRAND, motion(cm, 0))
        fp.ex.setdefault('groom', dict(shine=0.8, tone=0.6))


def shingle(C, p, n, w, ln=0.6, depth=0.004, rows=5, over=0.003, kinds=KINDS, sway=0.1, t=(0.0, 1.0), u=(0.02, 0.98), wave=0.01, droop=0.2, fine=0.3, **kw):
    """Overlapping short locks over a beard patch."""
    o = dict(t=t, u=u, ln=ln, rows=rows, wave=wave, wf=1.0, drift=0.02, over=over, droop=droop, kind=kinds, top=('fine',), prof=PROF, cols=3, round_=0.3, edge=0.92, rise=0.35, sink=0.0015, t01=(0.3, 0.95), sway=sway, span=(0.1, 0.95), **kw)
    comb(C, p, max(2, int(n * 0.45)), w * 1.3, depth * 0.4, th=w * 0.25, ao=(0.72, 0.9), tone=0.95, subs=0, lod=1, **o)
    comb(C, p, max(2, int(n * 0.55)), w, depth, th=w * 0.3, ao=(0.75, 1.0), subs=0, lod=0, **o)
    if fine: layer(C, p, int(n * fine), w * 0.7, ('fine', 'tuft2'), t=t, u=u, ln=ln * 0.9, lift=depth * 1.3, rows=4, ao=(0.85, 1.0), sway=sway * 1.5, over=over * 1.5, lod=0, sink=0.001, t01=(0.4, 1.0), tone=1.06)


# ====================================================================== styles
def moustache(fp, w=1.25, h=1.0, th=0.005, droop=0.006, curl=0.0, lift=0.0, gap=0.0, point=0.35, n=9, col=None, col2=None, over=0.002, sweep_=1.0, hang_=0.0, prof=None, seed=7, free=0.0):
    """Moustache combed down and outward. w: reach in mouth half widths. h: share of the upper lip covered.
    droop lowers the ends; curl turns them up off the face. hang_ lets strands fall over the lip."""
    l = Marks(fp); C = cards_of(fp, col, col2, seed); col = col or fp.hcol; r = C.rng
    top = l.nb - 0.002 + lift; bot = l.my + l.lu * 0.5 + lift - hang_; span = max(top - bot, 0.010) * h
    prof = prof or [(0, 0.85), (0.25, 1.0), (0.6, 0.9), (1, point)]
    reach = l.mw * w; mid0 = lerp(bot, top, 0.5)
    def spine(u):
        x = 0.0005 + gap + u * reach - curl * 0.7 * sstep(0.8, 1.0, u) ** 2
        y = mid0 - droop * u ** 1.7 + curl * sstep(0.6, 1.0, u) ** 2
        return x, y
    half = lambda u: span * 0.5 * pchip(prof, np.clip(u, 0, 1))
    cores = []
    for s in (1, -1):
        def place(u, v):
            """u along the moustache, v -1 (top) .. 1 (bottom)."""
            x, y = spine(u); x2, y2 = spine(np.minimum(u + 0.03, 1.0)); x1, y1 = spine(np.maximum(u - 0.03, 0.0))
            T = norm(np.stack([x2 - x1, y2 - y1], -1)); Dn = np.stack([T[..., 1], -T[..., 0]], -1)
            q = np.stack([x, y], -1) + Dn * (v * half(u))[..., None]
            P, N = fp.on(s * np.maximum(q[..., 0], 0.0003), q[..., 1])
            off = np.maximum(sstep(0.55, 1.0, u) * (1.0 if curl else 0.0), free * sstep(0.4, 1.0, u))
            if np.max(off) > 0:
                z0 = fp.on(np.array([s * reach * 0.5]), np.array([mid0]))[0][0, 2]
                P = P.copy(); P[..., 2] = lerp(P[..., 2], np.maximum(P[..., 2], z0 - 0.003), off); N = norm(lerp(N, A(0, 0, 1.) + 0 * N, off[..., None]))
            return P, N
        u, v = np.meshgrid(np.linspace(0, 1, 15), np.linspace(-1, 1, 7), indexing='ij')
        P, N = place(u, v); P = ring_fix(P, 2, False); N = norm(ring_fix(N, 4, False))
        roots(fp, P, col, 0.85, 0.0018)
        body = th * np.sqrt(np.maximum(1 - v ** 2, 0)) * (0.6 + 0.4 * sstep(0.0, 0.25, u)) * (1 - 0.7 * sstep(0.6, 1.0, u))
        G = P + N * (0.0008 + body)[..., None]; p = Patch(G, N, False)
        if th > 0.002:
            H = G[:, 1:6] - N[:, 1:6] * (th * 0.35 + 0.0025 * (np.abs(v[:, 1:6]) ** 2) + 0.003 * sstep(0.7, 1, u[:, 1:6]))[..., None]
            if not gap: H[0, :, 0] = -s * 0.002
            H = H[:-1:2]; m = grid(H)
            if (m.n * N[:-1:2, 1:6].reshape(-1, 3)).sum() < 0: m.flip()
            m.fill('t', 0.6); m.fill('seed', 0.3 + 0.2 * s); m.fill('under', 0.2); cores.append(m)
        cw = max(0.0032, span * 0.42)
        for i in range(n * 2):
            top_ = i >= n; f = (i % n + (0.75 if top_ else 0.25) + r.uniform(-0.15, 0.15)) / n
            u0 = f * 0.8; L = r.uniform(0.28, 0.42) * sweep_
            ss = np.linspace(0, 1, 5); uu = np.minimum(u0 + L * ss, 1.0); v0 = r.uniform(-1.0, -0.6); vv = lerp(v0, r.uniform(0.75, 1.05), ss)
            lf = (0.0012 + th * 0.25) * (1.0 if top_ else 0.3) * sstep(0, 0.5, ss)
            Q, Nq = p.at(0.5 + 0.5 * np.clip(vv, -1, 1) * 0.9, uu, lf)
            Q = Q + A(0, -1, 0.2) * ((over + hang_ * 0.5) * ss ** 2)[:, None]
            if i % n == 0 and not gap: Q[:, 0] -= s * 0.002 * (1 - ss)
            tuft(C, Q, Nq, cw * (1.0 if top_ else 1.3) * (1 - 0.35 * u0), th * 0.25, prof=((0, 0.8), (0.35, 1.0), (1, 0.55)), kind=('tuft', 'tuft2'), subs=0, cols=3,
                 ao=(0.85, 1.0) if top_ else (0.75, 0.9), tone=1.0 if top_ else 0.95, sway=0.05, t01=(0.45, 0.9), lod=0 if top_ else 1, round_=0.2, edge=0.97, span=(0.2, 0.92))
    attach(fp, cores or None, C, col, col2, 0.75, UPPER, anchor=lambda Q: Q + A(0, 0.006, 0))


def goatee(fp, w=0.75, th=0.006, length=0.02, point=0.6, patch_=0.5, top=0.0, n=16, col=None, col2=None, fwd=0.1, seed=8, ring=0.0, bottom=0.0):
    """Chin beard. patch_: width of the tuft under the lip. ring>0 joins it to the moustache around the mouth."""
    l = Marks(fp); C = cards_of(fp, col, col2, seed); col = col or fp.hcol
    cols, rows = 13, 13; u = np.linspace(-1, 1, cols)[None]; t = np.linspace(0, 1, rows)[:, None]
    y0 = l.my - l.ll - 0.004 - top; y1 = l.chin + 0.008 + bottom
    hw = l.mw * w * lerp(patch_, 1.0, sstep(0.0, 0.5, t)) * (1 - point * 0.85 * sstep(0.5, 1.0, t))
    # hug the chin, then carry on below it
    tc = 0.7 if length > 0.012 else 0.92
    yc = lerp(y0, y1, np.minimum(t / tc, 1.0)) + 0 * u; P, N = fp.on(u * hw, yc)
    P = ring_fix(P, 2, False); N = norm(ring_fix(N, 4, False))
    roots(fp, P, col, 0.7, 0.0025)
    body = th * np.sqrt(np.maximum(1 - u ** 2 * 0.95, 0)) * sstep(0.0, 0.5, t) * (1 - 0.6 * sstep(0.75, 1, t))
    ext = np.clip((t - tc * 0.7) / (1 - tc * 0.7), 0, 1) ** 1.2
    G = P + N * (0.0006 + body)[..., None] + A(0, -1, fwd) * (length * ext)[..., None]
    G = G - A(0, 0, 1) * (0.008 * ext ** 1.5)[..., None] * np.ones_like(u)[..., None]
    G = ring_fix(G, 1, False)
    cores = []
    if th > 0.0025:
        # a closed spindle: front over the chin, back tucked under the jaw
        inner = fp.onto((P - A(0, 0.006, 0.025) * sstep(0.3, 0.8, t)[..., None]).reshape(-1, 3))[0].reshape(P.shape)
        F = G - N * th * 0.45 - A(0, 0, 0.003) * (1 - sstep(0.05, 0.4, t))[..., None]
        B = lerp(inner, F - A(0, -0.003, 0.005), (ext * 0.9)[..., None])
        B = lerp(B, F, (np.abs(u) ** 3)[..., None]); mid = (F + B).mean(1, keepdims=True) / 2; sh_ = (0.85 - 0.4 * sstep(0.7, 1, t))[..., None]; F = lerp(mid, F, sh_); B = lerp(mid, B, sh_)
        S = np.concatenate([F[::2, ::2], B[::2, ::2][:, -2:0:-1]], 1); S[-1] = lerp(S[-1], S[-1].mean(0), 0.7)
        m = grid(S, close_u=True); orient_out(m, S.mean((0, 1))); m.a['t'] = 0.4 + 0.5 * m.a['g'][:, 1]; m.fill('seed', 0.4); m.a['under'] = (m.a['g'][:, 0] > 0.55) * 0.5
        cores.append(m)
    p = Patch(G, norm(lerp(N, A(0, -0.1, 1.) + 0 * N, 0.5)), False)
    shingle(C, p, n, max(0.0035, l.mw * w / 4.5), ln=0.7, depth=th * 0.25 + 0.001, rows=5, over=0.002 + length * 0.3, droop=0.3, u=(0.08, 0.92), fine=0.25, fit=3.0)
    if ring:
        for s in (1, -1):
            tt = np.linspace(0, 1, 9)[:, None]; uu = np.linspace(-1, 1, 5)[None]
            cx = l.mw * lerp(1.1, 0.75 * w, tt ** 1.3) + 0.002 * (1 - tt); cy = lerp(l.my - 0.004, lerp(y0, y1, 0.85), tt)
            Q, Nq = fp.on(s * (cx + uu * 0.0032 * ring * (0.8 + 0.6 * tt)), cy + 0 * uu); Q = ring_fix(Q, 2, False); Nq = norm(ring_fix(Nq, 3, False))
            roots(fp, Q, col, 0.55, 0.003)
            shingle(C, Patch(Q + Nq * 0.0008, Nq, False), 6, 0.003, ln=0.6, depth=0.0008, rows=4, over=0.001, fine=0)
    attach(fp, cores or None, C, col, col2, 0.6, jaw=lambda V, w0: np.maximum(w0, sstep(l.my - 0.01, l.my - 0.025, V[:, 1])))


def sideburns(fp, low=0.0, w=1.0, th=0.004, fwd=0.0, n=10, col=None, col2=None, point=0.5, seed=9, az=74, top=0.03):
    """Burns in front of the ears. low extends them below the mouth line; fwd sweeps them onto the cheek."""
    l = Marks(fp); C = cards_of(fp, col, col2, seed); col = col or fp.hcol; cores = []
    for s in (1, -1):
        t = np.linspace(0, 1, 9)[:, None]; u = np.linspace(-1, 1, 7)[None]
        y = lerp(top, l.my + 0.02 - low, t); c = az - fwd * 14 * t ** 1.5; hw = (5 + 3 * np.sin(np.pi * t * 0.8)) * w * (1 - point * sstep(0.6, 1, t))
        P, N = around(fp, s * (c + u * hw), y + 0 * u); P = ring_fix(P, 2, False); N = norm(ring_fix(N, 3, False))
        G = P + N * (0.0008 + th * np.sqrt(np.maximum(1 - u ** 2 * 0.9, 0)) * (1 - 0.6 * sstep(0.6, 1, t)))[..., None]
        roots(fp, P, col, 0.8, 0.003)
        if th > 0.003: cores.append(core_of(G, N, th * 0.35))
        shingle(C, patch(G, None, N), n, 0.005 * w, ln=0.55, depth=th * 0.5 + 0.001, rows=5, over=0.003, fine=0.25)
    attach(fp, cores or None, C, col, col2, 0.7)


def beard(fp, th=0.010, length=0.0, width=1.0, top=0.0, cheek=1.0, point=0.3, side=1.0, n=70, col=None, col2=None, fwd=0.25, fork=0.0, seed=5, strap=0.0, stache=True, cw=None, ln=0.55, **kw):
    """Full beard over jaw and chin. length carries the front mass below the chin. strap narrows it to the jawline."""
    l = Marks(fp); C = cards_of(fp, col, col2, seed); col = col or fp.hcol; rng = np.random.default_rng(seed); zc = l.zc
    cols, rows = 31, 13; amax = 82 * side; az = np.linspace(-amax, amax, cols); aa = np.abs(az) / amax
    ca = min(math.degrees(math.atan2(l.mw * 1.1, l.mz - zc)) / amax, 0.4)
    yjaw = pchip([(0, l.chin + 0.004), (0.4, lerp(l.chin, l.jy, 0.45)), (0.75, l.jy - 0.004), (1.0, l.jy + 0.012)], aa)
    ytop = pchip([(0, l.my - l.ll - 0.006), (ca * 0.9, l.my - l.ll - 0.006), (ca * 1.5, l.my - 0.002 + top), (0.62, lerp(l.my - 0.004, -0.040, cheek) + top), (0.85, lerp(l.my, -0.02, cheek)), (1.0, lerp(l.my, 0.0, cheek))], aa)
    ytop = lerp(ytop, yjaw + 0.022, strap * (1 - sstep(0.8, 1.0, aa)))
    front = (1 - sstep(0.05, 0.75, aa)) ** (0.6 + point * 1.5); edge = 1 - 0.8 * sstep(0.82, 1.0, aa)
    base, _ = around(fp, az, yjaw + 0.012); d = norm((base - A(0, 0, zc)) * A(1, 0, 1)); r0 = np.linalg.norm((base - A(0, 0, zc))[:, [0, 2]], axis=1)
    ph = rng.uniform(0, 6, 2); cl = np.sin(az * 0.35 + ph[0]) * 0.6 + np.sin(az * 0.8 + ph[1]) * 0.4
    ext = length * front * (1 + 0.08 * cl) * (1 - fork * np.exp(-(az / 9.0) ** 2))
    G, S = [], []
    for t in np.linspace(0, 1, rows):
        ys = lerp(ytop, yjaw - 0.004, t); y = ys - ext * t ** 1.3
        P, _ = around(fp, az, np.maximum(ys, yjaw + 0.012)); S.append(P)
        r = np.linalg.norm((P - A(0, 0, zc))[:, [0, 2]], axis=1)
        k = th * sstep(0.0, 0.5, t) ** 0.8 * (0.7 + 0.6 * front) * edge + th * 0.15 * cl * t
        r = lerp(r, np.maximum(r, r0), sstep(0.0, 0.05, yjaw + 0.012 - y)) + k + 0.001
        Q = A(0, 0, zc) + d * r[:, None]; Q[:, 1] = y
        Q[:, 0] *= 1 + (width - 1) * t * (0.4 + front) - point * 0.7 * (t ** 2) * min(1, length / 0.08); Q[:, 2] += ext * fwd * t ** 1.3
        G.append(Q)
    G = ring_fix(np.array(G), 2, False); S = np.array(S)
    roots(fp, S, col, 0.8, 0.005, 0.02)
    cen = A(0, l.my, zc); p = patch(G, cen)
    inner, _ = around(fp, az, yjaw - 0.018, -0.004)
    under = lerp(G[-1], inner, 0.5); under[:, 1] = G[-1][:, 1] + ext * 0.25 - 0.004
    tipr = G[-1] + (inner - G[-1]) * A(0.25, 0.0, 0.25) - A(0, 0.005, 0)
    ci = np.arange(0, cols, 2); GG = np.concatenate([(G - p.N * th * 0.3)[::2], tipr[None], under[None], inner[None]])[:, ci]
    m = grid(GG); nr = len(GG) - 3
    if ((m.v[:nr * len(ci)] - cen) * m.n[:nr * len(ci)]).sum() < 0: m.flip()
    m.a['t'] = np.repeat(np.r_[np.linspace(0.3, 0.9, nr), 1, 1, 1], len(ci)); m.a['under'] = np.repeat(np.r_[np.zeros(nr), 0.1, 0.5, 0.9], len(ci)); m.fill('seed', 0.2)
    cw = cw or 0.009
    shingle(C, p, n, cw, ln=ln, depth=th * 0.5 + 0.002, rows=6, over=0.006 + length * 0.15, droop=0.3, t=(0.0, 1.0), sway=0.15)
    strays(C, p, 8, 0.005, th * 0.8 + 0.004, (0.3, 1.0), ln=0.4, sway=0.4)
    def jaw(V, w0): return np.maximum(w0, sstep(l.chin + 0.02, l.chin - 0.01, V[:, 1]) * sstep(-0.01, 0.04, V[:, 2]))
    attach(fp, [m], C, col, col2, 0.7, jaw=jaw, smooth=4)
    if stache: moustache(fp, col=col, col2=col2, **{**dict(w=1.35, droop=0.012, point=0.5, th=max(th * 0.6, 0.005)), **kw})
