"""Facial hair, hairstyles, hats, helmets and other trimmings. Head-local coordinates unless noted."""
import math
import numpy as np
from scipy.ndimage import gaussian_filter
from folk import *


# ====================================================================== helpers
def lm(fp):
    """Landmarks of a face."""
    I = fp.I; p = I['p']
    class L: pass
    l = L(); l.I = I; l.p = p; l.my = p['my']; l.mw = p['mw']; l.ny = p['ny']; l.nw = p['nw']; l.nt = p['ntip']; l.chin = I['chin']; l.W = I['W']; l.zc = I['zc']
    l.ex, l.er = I['eye'][0], I['er']; l.crown = I['crown']; l.jw = I['W'] * p.get('jaw', 0.95); l.jy = p.get('jawy', I['chin'] + 0.03)
    l.lu = fp.h.M['lip_u']; l.ll = fp.h.M['lip_l']
    return l


def surf(fp, pts, lift=0.0):
    P = np.asarray(pts, float); Q, N = fp.on(P[:, 0], P[:, 1], lift); return Q, N


def radial(fp, az, y, off=0.0, zc=None):
    """Points on the head at azimuth (deg) and height, cast outward from the axis."""
    az, y = np.broadcast_arrays(np.asarray(az, float), np.asarray(y, float)); zc = fp.I['zc'] if zc is None else zc
    a = np.radians(az); d = np.stack([np.sin(a), 0 * a, np.cos(a)], -1); o = np.stack([0 * a, y, np.full(a.shape, zc)], -1)
    t = fp.h.clay.cast(o.reshape(-1, 3), d.reshape(-1, 3), 0.4, mode=2).reshape(a.shape); t = np.where(t < 0, 0.04, t)
    return o + d * (t + off)[..., None]


MOUTH_SHAPES = ['jawOpen', 'smileL', 'smileR', 'frownL', 'frownR', 'cheekL', 'cheekR', 'lipUpL', 'lipUpR', 'wide', 'pucker', 'funnel', 'press', 'lipDown', 'bite', 'shift', 'sneer', 'puff']


def on_face(fp, m, mat, gain=1.0, smooth=4, jaw=None, anchor=None, only=MOUTH_SHAPES):
    """Attach geometry that moves with the face. anchor(P)->P picks where each vertex samples the skin."""
    P = anchor(m.v) if anchor else m.v
    mo = fp.follow(P, gain, only=only)
    if smooth:
        for k in mo: mo[k] = m.smoothed(smooth, 0.5, 0, None, mo[k])
    if jaw is not None: mo['jawOpen'] = fp.jaw_delta(m.v, 1.0) * np.asarray(jaw)[:, None]
    return fp.add(m, mat, mo)


def hm_of(fp, **kw):
    kw.setdefault('clump', 0.012); kw.setdefault('dens', 1.0)
    return hairmat(fp.hcol, slot=fp.hslot, **kw)


# ====================================================================== facial hair
def moustache(fp, w=1.25, th=0.007, droop=0.004, curl_=0.0, lift=0.0, fat=1.0, mat=None, n=9, point=0.3, gap=0.0):
    """Moustache over the upper lip. w: reach relative to mouth width. curl_ turns the tips up."""
    l = lm(fp); y0 = l.my + l.lu + max(l.ny - l.nt - l.my - l.lu, 0.006) * 0.4 + lift
    t = np.linspace(0, 1, n)
    x = 0.001 + gap + t * l.mw * w; y = y0 - droop * t ** 1.5 + curl_ * sstep(0.55, 1.0, t) ** 2
    x = x - curl_ * 0.5 * sstep(0.8, 1.0, t)
    P, N = surf(fp, np.stack([x, y], 1))
    if curl_:
        # tips leave the face
        k = sstep(0.5, 1.0, t)[:, None]; free = P.copy(); free[:, 2] = np.maximum(P[:, 2], P[n // 2, 2] - 0.004); P = lerp(P, free, k)
    P = smooth_path(P, 2)
    prof = pchip([(0, 0.55), (0.25, 1.0), (0.65, 0.85), (1, point)], t)
    P = P + N * (th * 0.35 * fat)
    m = sweep(P, np.stack([th * 1.25 * prof * fat + 0.0008, th * 0.75 * prof * fat + 0.0006], 1), 6, up=N, capn=1)
    m.a['uv'] = m.a['uv'][:, ::-1].copy(); m.fill('seed', 0.4); m.a['t'] = 0.3 + m.a['t'] * 0.6
    g = both(m)
    # sample the skin just above the lip so the moustache stays with the upper lip
    return on_face(fp, g, mat or hm_of(fp), 0.8, 3, anchor=lambda Q: Q + A(0, 0.006, 0))


def beard(fp, th=0.012, length=0.0, width=1.0, top=0.0, cheek=1.0, point=0.3, mat=None, n=24, rows=9, stache=True, side=1.0, locks=0, seed=1, fork=0.0, fwd=0.3, **kw):
    """Full beard over jaw and chin. length extends the front mass below the chin."""
    l = lm(fp); rng = np.random.default_rng(seed); zc = l.zc
    amax = 84 * side
    az = np.linspace(-amax, amax, n); aa = np.abs(az) / amax
    ca = min(math.degrees(math.atan2(l.mw * 1.1, 0.105)) / amax, 0.4)
    ytop = pchip([(0, l.my - l.ll - 0.010), (ca * 0.9, l.my - l.ll - 0.009), (ca * 1.5, l.my - 0.004 + top), (0.62, lerp(l.my - 0.004, -0.040, cheek) + top), (0.85, lerp(l.my, -0.022, cheek)), (1.0, lerp(l.my, -0.004, cheek))], aa)
    # lower edge of the jaw
    yjaw = pchip([(0, l.chin + 0.004), (0.4, lerp(l.chin, l.jy, 0.45)), (0.75, l.jy - 0.004), (1.0, l.jy + 0.012)], aa)
    front = (1 - sstep(0.05, 0.75, aa)) ** (0.6 + point * 1.5)
    edge = 1 - 0.85 * sstep(0.8, 1.0, aa)
    base = radial(fp, az, yjaw + 0.012, 0, zc); d = norm((base - A(0, 0, zc)) * A(1, 0, 1))
    r0 = np.linalg.norm((base - A(0, 0, zc))[:, [0, 2]], axis=1)
    ph = rng.uniform(0, 6, 2); clump = np.sin(az * 0.45 + ph[0]) * 0.6 + np.sin(az * 0.9 + ph[1]) * 0.4
    ext = length * front * (1 + 0.06 * clump) * (1 - fork * np.exp(-(az / 9.0) ** 2))
    G_ = []
    ts = np.linspace(0, 1, rows)
    for t in ts:
        y = lerp(ytop, yjaw - 0.006, t) - ext * t ** 1.3
        P = radial(fp, az, np.maximum(y, yjaw + 0.012), 0, zc)
        r = np.linalg.norm((P - A(0, 0, zc))[:, [0, 2]], axis=1)
        k = th * sstep(0.0, 0.45, t) ** 0.8 * (0.7 + 0.6 * front) * edge - 0.003 * (1 - sstep(0, 0.25, t)) + th * 0.18 * clump * t
        # below the jaw the mass keeps its depth, then tapers
        hang_ = sstep(0.0, 0.05, yjaw + 0.012 - y)
        r = lerp(r, np.maximum(r, r0), hang_) + k
        Q = A(0, 0, zc) + d * r[:, None]; Q[:, 1] = y
        Q[:, 0] *= 1 + (width - 1) * t * (0.4 + front) - point * 0.7 * (t ** 2) * min(1, length / 0.08)
        Q[:, 2] += ext * fwd * t ** 1.3
        G_.append(Q)
    G_ = ring_fix(np.array(G_), 2, False)
    inner = radial(fp, az, yjaw - 0.015, -0.006, zc)
    under = lerp(G_[-1], inner, 0.5); under[:, 1] = G_[-1][:, 1] + ext * 0.25 - 0.004
    tipr = G_[-1] + (inner - G_[-1]) * A(0.25, 0.0, 0.25) - A(0, 0.005, 0)
    GG = np.concatenate([G_, tipr[None], under[None], inner[None]])
    m = grid(GG); cen = A(0, l.my, zc)
    R = len(GG)
    if ((m.v[:rows * n] - cen) * m.n[:rows * n]).sum() < 0: m.flip()
    tt = np.concatenate([ts, [1, 1, 1]]); m.a['t'] = np.repeat(0.2 + 0.75 * tt, n); m.a['under'] = np.repeat(np.r_[np.zeros(rows), 0.1, 0.5, 0.9], n); m.fill('seed', 0.2)
    ms = [m]
    for i in range(locks):
        j = int(np.clip((i + rng.uniform(0.2, 0.8)) / locks * (n - 6) + 3, 2, n - 3)); s0 = int(rng.integers(2, 4))
        Q = G_[s0:, j].copy(); N = norm((Q - cen) * A(1, 0.2, 1)); s = np.linspace(0, 1, len(Q))[:, None]
        Q = Q + N * (0.0008 - 0.005 * (1 - s) ** 2)
        Q = np.vstack([Q, Q[-1] + norm(Q[-1] - Q[-2]) * (0.006 + 0.1 * ext[j])]); N = np.vstack([N, N[-1:]])
        ms.append(lock(Q, 0.016, 0.003, up=N, taper=(0.4, 1, 0.2), seed=rng.random(), seg=4))
    g = groom_merge(ms)
    V = g.v
    i_, uv_, _ = fp.obvh.closest(V); w0 = fp.obvh.sample(fp.h.m.a['jaw'][fp.outer_ids], i_, uv_)
    below = sstep(l.chin + 0.02, l.chin - 0.01, V[:, 1]) * sstep(-0.01, 0.04, V[:, 2])
    w = np.clip(g.smoothed(4, 0.5, 0, None, np.maximum(w0, below)), 0, 1)
    on_face(fp, g, mat or hm_of(fp), 0.7, 4, jaw=w)
    if stache: moustache(fp, mat=mat, **D(dict(w=1.35, droop=0.012, point=0.5), kw))
    return g


def goatee(fp, th=0.008, length=0.02, w=0.7, mat=None, stache=True, **kw):
    l = lm(fp); n, rows = 9, 6; u = np.linspace(-1, 1, n); G_ = []
    y0 = l.my - l.ll - 0.004; y1 = l.chin + 0.004
    for t in np.linspace(0, 1, rows):
        hw = l.mw * w * (0.8 + 0.3 * math.sin(t * 3)) * (1 - 0.75 * t ** 2 if length > 0.01 else 1 - 0.3 * t)
        y = lerp(y0, y1, t); P, N = surf(fp, np.stack([u * hw, np.full(n, y)], 1))
        k = th * np.sqrt(np.maximum(1 - u ** 2, 0)) * sstep(0, 0.4, t) + 0.0005
        G_.append(P + N * k[:, None] - A(0, 1, 0) * length * t ** 2 + A(0, 0, 0.2) * length * t)
    G_ = np.array(G_); back = G_[-1] * A(0.8, 1, 1) - A(0, -0.004, 0.02); G_ = np.concatenate([G_, back[None]])
    m = grid(G_)
    if m.n[:n * rows, 2].mean() < 0: m.flip()
    m.a['t'] = np.repeat(np.linspace(0.2, 1, rows + 1), n); m.fill('seed', 0.6); m.fill('under', 0.0)
    on_face(fp, groom_merge([m]), mat or hm_of(fp), 0.6, 2, jaw=np.ones(len(m.v)))
    if stache: moustache(fp, mat=mat, **kw)
    return m


def chops(fp, th=0.012, low=0.0, w=1.0, mat=None):
    """Sideburns / mutton chops."""
    l = lm(fp); rows, n = 7, 6; ms = []
    for s in (1, -1):
        G_ = []
        for t in np.linspace(0, 1, rows):
            y = lerp(0.015, lerp(l.my, l.jy, 0.6) - low, t); c = 76 - 16 * t * w; hw = (6 + 11 * math.sin(min(t * 1.1, 1) * 2.6)) * w
            u = np.linspace(-1, 1, n); k = th * np.sqrt(np.maximum(1 - u ** 2 * 0.9, 0)) * (0.3 + 0.7 * math.sin(min(t, 0.95) * 2.8)) - 0.001
            G_.append(radial(fp, s * (c + u * hw), np.full(n, y), k))
        G_ = np.array(G_); m = grid(G_)
        if ((m.v - A(0, -0.03, l.zc)) * m.n).sum() < 0: m.flip()
        m.a['t'] = np.repeat(np.linspace(0.2, 1, rows), n); m.fill('seed', 0.3 * s + 0.5); m.fill('under', 0.0); ms.append(m)
    return on_face(fp, groom_merge(ms), mat or hm_of(fp), 0.8, 2)


def beard_paint(fp, amt=0.8, col=None, cheek=1.0, stache=True, soft=0.006):
    """Painted stubble or close beard, in the hair dye slot."""
    l = lm(fp); col = col or fp.hcol
    def f(t, Q, L):
        x, y, z = Q[:, 0], Q[:, 1], Q[:, 2]
        top = np.interp(x / l.W, [0, 0.3, 0.45, 0.7, 1.0], [l.my - 0.012, l.my - 0.012, l.my + 0.002, lerp(l.my, -0.035, cheek), lerp(l.my, -0.01, cheek)])
        m = sstep(top + soft, top - soft, y) * sstep(l.zc - 0.01, l.zc + 0.02, z) * sstep(l.chin - 0.035, l.chin - 0.01, y)
        if stache:
            s_ = sstep(l.my + 0.0, l.my + 0.006, y) * sstep(l.ny - l.nt * 0.6, l.ny - l.nt * 1.2, y) * sstep(l.mw * 1.35, l.mw * 1.0, x) * (z > 0.04)
            m = np.maximum(m, s_)
        lip = sstep(0.1, 0.5, t['lipm'])
        n = fbm(L * A(1, 0.4, 1), 500, 2, 3)
        t.dye2(col, np.clip(m * (1 - lip) * amt * (0.85 + 0.3 * n), 0, 1)); t.h = t.h + m * n * 0.0003
    return f


# ====================================================================== hairstyles -> (Wig, extras, hang)
def h_crop(fp, vol=0.012, fore=0.0, seed=3, n=40, **kw):
    def build(c, W):
        c.ell((0.0, 0.085, 0.04), (0.065, 0.03 + fore, 0.06), k=0.04); c.ell((0, 0.07, -0.03), (0.072, 0.048, 0.08), k=0.04)
    o = D(dict(vol=vol, n=n, w=0.015, th=0.005, wave=0.02, lift=0.005, keep=0.4, swirl=8, seed=seed), kw)
    W, _ = hd.tousled(fp, build, hairline(front=40, temple=36, side=9, back=-42, burn=10), **o); return W, [], None


def h_slick(fp, vol=0.012, lift=0.02, seed=4, **kw):
    def build(c, W):
        c.ell((0, 0.085 + lift * 0.4, 0.03), (0.07, 0.035 + lift, 0.075), k=0.04); c.ell((0, 0.06, -0.04), (0.075, 0.055, 0.075), k=0.04)
    o = D(dict(vol=vol, target=(180, -25), plen=0.0, bow=0.15, ramp=8, n=12, w=0.02, th=0.003, keep=0.7, seed=seed, gather=0.004), kw)
    W, _, _ = hd.swept(fp, build, hairline(front=41, temple=37, side=10, back=-42, burn=8), **o); return W, [], None


def h_part(fp, vol=0.013, part=18, seed=5, **kw):
    def build(c, W):
        c.ell((0.02, 0.088, 0.035), (0.06, 0.035, 0.065), k=0.04); c.ell((0, 0.065, -0.03), (0.075, 0.05, 0.08), k=0.04)
    o = D(dict(vol=vol, target=(180, -30), plen=0.5, bow=0.5, ramp=10, n=12, w=0.02, th=0.004, keep=0.6, seed=seed, gather=0.004), kw)
    W, _, _ = hd.swept(fp, build, hairline(front=40, temple=36, side=10, back=-42, burn=10), **o); return W, [], None


def h_bob(fp, L=0.10, vol=0.018, full=0.02, flip=0.0, wave=0.0, open_=62, seed=3, part=0.0, curl_in=0.0, back=0.0, **kw):
    """Parted hair falling to y=-L. Long hair (L>0.16) falls behind the shoulders."""
    I = fp.I; W0 = I['W']; zc = I['zc']; long_ = L > 0.16
    if long_: back = back or 0.07; open_ = max(open_, 70)
    def build(c, W):
        r = W0 + vol + full; zb = 0.10 + vol + full
        if long_:
            rows = [(-L - 0.08, r * 1.05 + flip, 0.0, zb + back + flip, zc - 0.03), (-L, r * 1.1 + flip, 0.0, zb + back, zc - 0.03), (-0.17, r * 1.15, 0.02, zb + back * 0.8, zc - 0.02), (-0.09, r * 1.02, 0.06, zb + back * 0.3, zc)]
        else:
            rows = [(-L - 0.08, r + flip - curl_in, 0.08, zb + flip - curl_in, zc), (-L, r + flip * 0.6 - curl_in * 0.5, 0.085, zb + flip * 0.5, zc), (min(-0.04, -L * 0.6), r, 0.09, zb, zc)]
        rows += [(0.0, r, 0.095, zb, zc), (0.05, r * 0.92, 0.09, zb * 0.92, zc), (0.095, r * 0.6, 0.07, zb * 0.6, zc)]
        rows = sorted({round(q[0], 3): q for q in rows}.values())
        c.loft(rows, k=0.03)
        c.ell((0.035, 0.085, 0.055), (0.05, 0.035, 0.06), rot=(-10, 20, -20), k=0.035, sym=True)
    def shape(s, u, t, G, W):
        if not wave: return G
        rad = norm((G - W.S.c) * A(1, 0, 1)); return G + rad * (wave * np.sin(t * (8 + L * 40) + u * 5) * sstep(0.35, 0.7, t))[..., None]
    o = D(dict(vol=vol, open_=(lambda t: open_ - 10 + 50 * sstep(0.3, 0.75, t)) if long_ else (lambda t: open_ - 8 + 20 * t), shape=shape, n=14, w=0.022, th=0.004, over=0.012, amp=0.004, seed=seed, part=part), kw)
    W, _ = hd.sculpt_falling(fp, build, lambda u: -L + 0.025 * (1 - u) ** 2, soft_line(40, 32, 8, -45), **o)
    return W, [], ((-0.04 if long_ else 0.0, -L, 'hair', 2.2 if long_ else 1.5) if L > 0.07 else None)


def h_bowl(fp, vol=0.02, L=0.06, seed=2):
    """Pageboy cut with a straight fringe."""
    I = fp.I; W0 = I['W']; zc = I['zc']
    W = Sculpt(fp, soft_line(30, 26, 0, -45), vol, seed)
    r = W0 + vol + 0.012
    W.c.loft([(-L - 0.05, r * 0.95, 0.10, 0.115, zc), (-L, r * 1.02, 0.105, 0.125, zc), (0.0, r * 1.05, 0.118, 0.13, zc), (0.05, r, 0.118, 0.125, zc), (0.10, r * 0.7, 0.09, 0.09, zc), (0.135, 0.02, 0.02, 0.02, zc)], k=0.03)
    cols, rows = 32, 10; az = np.linspace(-180, 180, cols, endpoint=False); aa = np.abs(az)
    hem = pchip([(0, 0.042), (35, 0.040), (55, 0.0), (75, -L), (180, -L)], aa)
    t = np.linspace(0, 1, rows)[:, None]
    h = lerp(W.h_of(86), np.where(hem > 0, W.h_of(np.degrees(np.arctan2(hem, 0.11))), hem)[None], t)
    G = W.surf(az[None] + 0 * t, h); G = W.lay(G, 2, True)
    p = W.sheet(G, True, sink=(0, 0), clumps=12, amp=0.003, lip=0.012, t01=(0.3, 1.0), out=W.S.c)
    W.comb(p, 24, 0.02, 0.004, t=(0.2, 1.0), rows=7)
    return W, [], None


def h_bun(fp, vol=0.014, at=(180, 10), r=0.045, puff=0.012, seed=4, side=0.0, **kw):
    def build(c, W):
        c.ell((0, 0.07, 0.02), (0.075, 0.045 + puff, 0.085), k=0.04)
        if side: c.ell((0.07, 0.0, -0.01), (0.02 + side, 0.05, 0.06), k=0.03, sym=True)
    o = D(dict(vol=vol, target=at, plen=0.4, n=12, w=0.02, th=0.003, seed=seed, keep=0.5), kw)
    W, root, _ = hd.swept(fp, build, soft_line(40, 32, 8, -42), **o)
    d = sdir(*at); return W, [coil(root - d * 0.008, d, r, 0.85, 5, seed)], None


def h_updo(fp, h=0.10, r=(0.075, 0.08, 0.085), z=-0.03, lean=-12, seed=2, **kw):
    W, _ = hd.beehive(fp, (0, h, z), r, soft_line(40, 32, 10, -40), lean=lean, seed=seed, **kw); return W, [], None


def h_fringe(fp, vol=0.02, a0=68, top=28, seed=6):
    W, _ = hd.horseshoe(fp, hairline(front=70, temple=60, side=10, back=-42, burn=10), vol, a0, top, seed, n=24); return W, [], None


def h_curls(fp, vol=0.02, n=26, r=0.026, seed=3, low=-30, line=None, flat=0.8):
    """A mass of round curls."""
    W, p = hd.crop(fp, line or hairline(front=38, temple=32, side=6, back=-42, burn=6), vol, seed=seed, n=0)
    rng = np.random.default_rng(seed); ex = []
    for i in range(n):
        u = (i * 0.618034) % 1; t = 0.1 + 0.85 * ((i * 0.7548777) % 1)
        P, N = p.at(np.array([u]), np.array([t]), 0.0); P, N = P[0], N[0]
        rr = r * rng.uniform(0.8, 1.2); m = lathe([(0.9, -0.3), (1.0, 0.2), (0.7, 0.75), (0.15, 1.0)], 7); m.xform(t=P, rot=frame_y(N), s=(rr, rr * flat, rr)); m.fill('seed', rng.random()); m.fill('t', 0.6); m.fill('under', 0.0); ex.append(m)
    return W, ex, None


def h_under(fp, L=0.07, vol=0.012, seed=3, a0=70):
    """Hair showing below a hat or helmet."""
    W = Wig(fp, soft_line(40, 32, 6, -45), vol, seed)
    cols, rows = 20, 6; az = np.linspace(a0, 360 - a0, cols); t = np.linspace(0, 1, rows)[:, None]
    top = radial(fp, az, np.full(cols, 0.05), vol * 0.5)
    G = []
    end = sstep(0, 25, np.minimum(az - a0, 360 - a0 - az))
    for i, tt in enumerate(t[:, 0]):
        y = lerp(0.05, -L * (0.4 + 0.6 * end), tt); P = radial(fp, az, np.maximum(y, -0.02), vol)
        d = norm((top - A(0, 0.05, fp.I['zc'])) * A(1, 0, 1)); r0 = np.linalg.norm((top - A(0, 0.05, fp.I['zc']))[:, [0, 2]], axis=1)
        r1 = np.maximum(np.linalg.norm((P - A(0, 0, fp.I['zc']))[:, [0, 2]], axis=1), r0 + vol * 0.6 * math.sin(tt * 2.5))
        G.append(A(0, 0, fp.I['zc']) + d * r1[:, None] + np.outer(y, A(0, 1, 0)))
    p = W.sheet(np.array(G), False, sink=(0, 0), clumps=8, amp=0.003, lip=0.01, sidelip=(0.008, 0.008), t01=(0.4, 1.0), out=W.S.c - A(0, 0.03, 0))
    W.comb(p, 14, 0.018, 0.004, t=(0.2, 1.0), over=0.008)
    return W, [], None


def put_hair(o, style, col=HAIR, col2=None, slot='hair', **kw):
    W, ex, hang_ = style
    H = groom_merge([W.mesh(0.7), *ex]) if ex else W.mesh(0.7)
    o.hairmesh = H
    return hair_do(o.c, o.lk, H, None, hairmat(col, col2, slot, **kw), None, hang_)


def put_tail(o, root, d0=(0, -0.3, -1), L=0.25, w=0.03, kind='tail', col=HAIR, col2=None, slot='hair', tiec='#6a2a2a', name='lock', pull=None, gap=0.03, **kw):
    path = drape_path(o.c, root, d0, L, gap, pull=pull)
    if kind == 'braid': m = groom_merge([braid(path, w, taper=0.6, tuft=0.18)])
    else: m, _ = tail(path, w, 10, **kw)
    pts = o.fp.W(resample(path, 4)); wm = to_world(o.fp, m)
    dangle(o.c, wm, pts, 'head', 'braid' if kind == 'braid' else 'hair', name, col=0, rad=0.03); o.lk.add(wm, hairmat(col, col2, slot), name=name)
    if tiec:
        for i, rr in ((2, w * 0.75),) + (((int(len(path) * 0.8), w * 0.6),) if kind == 'braid' else ()):
            o.lk.add(bind_to(o.c, to_world(o.fp, tie(path, i, rr, 0.016)), wm), fabric(tiec, 'silk', dens=0.5), name='tie')
    return path


def gathered(fp, at=(180, -20), vol=0.014, puff=0.01, seed=4, **kw):
    def build(c, W): c.ell((0, 0.07, 0.02), (0.075, 0.045 + puff, 0.085), k=0.04)
    o = D(dict(vol=vol, target=at, plen=0.4, n=12, w=0.02, th=0.003, seed=seed, keep=0.5), kw)
    W, root, _ = hd.swept(fp, build, soft_line(40, 32, 8, -42), **o); return (W, [], None), root


# ====================================================================== hats
class Hat:
    """Frame for headwear: a ring around the skull and an up axis."""
    def __init__(self, fp, y=0.06, tilt=10, off=0.014, n=24, roll_=0.0):
        self.fp = fp; P, up = head_ring(fp, y, tilt, off, n)
        self.c = P.mean(0); self.R = rotm(-tilt, 0, roll_); self.n = n
        loc = (P - self.c) @ self.R; self.a = np.arctan2(loc[:, 0], loc[:, 2]); self.r = np.hypot(loc[:, 0], loc[:, 2])
        self.rx, self.rz = np.abs(loc[:, 0]).max(), np.abs(loc[:, 2]).max()

    def W(self, L): return np.asarray(L, float) @ self.R.T + self.c
    def put(self, m): return m.xform(t=self.c, rot=self.R)

    def lathe(self, prof, mod=None, close=True, shift=None):
        """prof: [(scale or ('+', metres), height)] from the bottom outward/up. Follows the head outline."""
        a = self.a; d = np.stack([np.sin(a), 0 * a, np.cos(a)], 1); G = []
        for i, (s, h) in enumerate(prof):
            r = self.r + s[1] if isinstance(s, tuple) else self.r * s
            r = np.broadcast_to(r, a.shape).astype(float); hh = np.full(a.shape, float(h))
            if mod: r, hh = mod(i, a, r, hh)
            Q = d * np.maximum(r, 0.001)[:, None] + np.outer(hh, A(0, 1, 0))
            if shift: Q = Q + shift(i, h)
            G.append(Q)
        G = np.array(G); m = grid(G, close_u=True)
        m.a['row'] = np.concatenate([np.repeat(np.arange(len(prof), dtype=float), self.n), np.arange(len(prof), dtype=float)])
        m.a['ang'] = np.concatenate([np.tile(a, len(prof)), np.full(len(prof), a[0])])
        return self.put(m)


def hat_cap(fp, h=0.10, flare=1.25, y=0.055, tilt=8, off=0.016, dome=0.01, lean=0.0):
    """Tall flat-topped cap of the royal household."""
    H = Hat(fp, y, tilt, off)
    sh = (lambda i, z: A(0, 0, -lean * max(z, 0) / h))
    return H, H.lathe([(0.94, 0.01), (1.0, -0.004), (1.02, 0.012), (lerp(1, flare, 0.5), h * 0.5), (flare, h), (flare * 0.97, h + 0.006), (flare * 0.6, h + dome), (0.01, h + dome * 1.3)], shift=sh)


def hat_brim(fp, h=0.10, brim=0.07, top=0.8, y=0.06, tilt=8, off=0.016, droop=0.0, pinch=0.0, n=24, up=None):
    H = Hat(fp, y, tilt, off, n)
    def mod(i, a, r, hh):
        if i in (1, 2, 3):
            k = 0.5 if i in (1,) else 1.0
            hh = hh + (-droop + (up(a) if up else 0)) * k
        if pinch and i >= 5: r = r * (1 - pinch * np.exp(-((np.abs(a) - 0.6) / 0.4) ** 2))
        return r, hh
    return H, H.lathe([(0.97, 0.004), (('+', brim * 0.5), 0.0), (('+', brim), -0.002), (('+', brim), 0.005), (('+', 0.004), 0.012), (lerp(1, top, 0.6), h * 0.6), (top, h), (top * 0.6, h + 0.012 - pinch * 0.1), (0.01, h + 0.014 - pinch * 0.15)], mod)


def hat_beret(fp, size=1.5, h=0.06, y=0.06, tilt=10, roll_=12, off=0.016, pleats=0):
    H = Hat(fp, y, tilt, off, 28, roll_)
    mod = (lambda i, a, r, hh: (r * (1 + (0.05 * np.sin(a * pleats) if pleats and 2 <= i <= 5 else 0)), hh))
    return H, H.lathe([(0.95, 0.005), (1.0, -0.004), (1.03, 0.015), (size, h * 0.5), (size * 0.95, h * 0.8), (size * 0.6, h), (0.01, h * 1.05)], mod)


def hat_cone(fp, h=0.25, bend=0.08, y=0.06, tilt=10, off=0.016, brim=0.0, side=0.0, r1=0.02, rows=8, floppy=1.0):
    """Pointed hat whose tip bends backward."""
    H = Hat(fp, y, tilt, off, 20); prof = [(0.95, 0.005)]
    if brim: prof += [(('+', brim), -0.004), (('+', brim), 0.003)]
    prof += [(1.02, 0.0)]
    i0 = len(prof)
    for t in np.linspace(0.12, 1, rows): prof.append((lerp(1.0, r1, t ** floppy), h * t))
    prof.append((0.01, h * 1.02))
    def sh(i, z):
        t = max(z, 0) / h; return A(side * t ** 2, -bend * 0.5 * t ** 3, -bend * t ** 2)
    return H, H.lathe(prof, shift=sh)


def hat_band(H, h0=0.004, h1=0.025, s0=1.0, s1=1.0, off=0.004):
    return H.lathe([(('+', -0.002), h0), (('+', off), h0 + 0.002), ((s1 / s0) * 1.0 + off / 0.1, h1), (s1 * 0.98, h1 + 0.002)])


def feather(P, w=0.025, n=10, up=(0, 1, 0), seed=0.3):
    """Solid stylised plume along a path."""
    P = curve(P, n); t = np.linspace(0, 1, n); k = np.sin(np.pi * np.clip(t * 0.95 + 0.05, 0, 1)) ** 0.6 * (1 + 0.12 * np.sin(t * 30))
    m = sweep(P, np.stack([w * k + 0.002, w * 0.3 * k + 0.0015], 1), 6, up=up, capn=1); return m


def plume_mat(col, slot=None):
    return M('feather', col, 0.7, [lambda t: (t.mul(0.85 + 0.2 * np.sin(t.v * 300 + t.u * 200)), t.tone(np.clip(rgb(col) * 1.2, 0, 1), t['t'] * 0.5))], **dy(slot))


# ====================================================================== helmets
def helm_shell(fp, grow=0.022, low=-0.10, n=28, rows=10, open_=52, brow=0.035, flare=0.012, peak=0.0, fwd=0.0):
    """Helmet bowl, open over the face unless brow is below the chin. Returns (grid crown->rim, clay)."""
    I = fp.I; zc = I['zc']; W = I['W'] + grow + 0.006; zf = 0.112 + grow + fwd; zb = 0.108 + grow; top = I['crown'] + grow + 0.012
    cl = Clay()
    cl.loft([(-0.2, W + flare * 1.5, zf * 0.95 + flare, zb + flare * 1.5, zc), (low, W + flare, zf * 0.97 + flare * 0.5, zb + flare, zc), (-0.03, W, zf, zb, zc), (0.03, W, zf, zb, zc),
             (top * 0.62, W * 0.88, zf * 0.88, zb * 0.88, zc), (top * 0.86, W * 0.6, zf * 0.62, zb * 0.62, zc), (top + peak, 0.012, 0.03, 0.03, zc - 0.005)], k=0.01)
    az = np.linspace(-180, 180, n, endpoint=False); aa = np.abs(az)
    rim = pchip([(0, brow), (open_ * 0.75, brow - 0.006), (open_, lerp(brow, low, 0.45)), (open_ + 16, low), (180, low - 0.012)], aa)
    c = A(0, 0.02, zc); a = np.radians(az); dh = np.stack([np.sin(a), 0 * a, np.cos(a)], 1)
    # walk each meridian: over the dome, then down the wall
    G = []
    for t in np.linspace(0.02, 1, rows):
        # parameter s in [0,1]: angle from the pole; beyond the equator continue downward
        end = np.where(rim > c[1], np.arctan2(0.11, rim - c[1]), np.pi / 2 + (c[1] - rim) / 0.11)
        s = t * end; up_ = s <= np.pi / 2
        d = dh * np.sin(np.minimum(s, np.pi / 2))[:, None] + A(0, 1, 0) * np.cos(np.minimum(s, np.pi / 2))[:, None]
        o = c - np.outer(np.maximum(s - np.pi / 2, 0) * 0.11, A(0, 1, 0))
        G.append(cl.hit(o, d, 0.5, mode=2))
    return np.array(G), cl


def shell(G, closed=True, thick=0.005, lip=(False, True), center=None):
    """Solid-edged shell from a grid, facing away from `center`."""
    m = shell_from(G, closed, 0.0); c = G.reshape(-1, 3).mean(0) if center is None else A(center)
    fl = ((m.v - c) * m.n).sum() < 0
    m = shell_from(G, closed, thick, lip, flip=fl, side=not closed); m.a['u'] = m.a['uv'][:, 0]; return m


def two_sided(G, closed=False, gap=0.003, center=None):
    m = shell_from(G, closed, 0.0); c = G.reshape(-1, 3).mean(0) if center is None else A(center)
    if ((m.v - c) * m.n).sum() < 0: m.flip()
    i = m.copy().flip(); i.v = i.v + i.n * gap; i.fill('lining', 1.0); o = merge([m, i]); o.a['u'] = o.a['uv'][:, 0]; return o


# ====================================================================== accessories on the face
def glasses(fp, o, col='#3a2a20', w=0.02, h=0.017, r=0.0022, cat=0.0, lens=None, fwd=0.014, y=-0.003, cls='gloss'):
    fr, ln = spectacles(fp, w, h, 0.008, r, fwd, y, cat)
    fp.add(fr, M(cls, col, 0.3, dens=0.5))
    if lens: fp.add(ln, M('gloss', lens, 0.1, dens=0.4))
    return fr


def eyepatch(fp, side=1, col='#1a1412'):
    l = lm(fp); c = l.I['eye'] * A(side, 1, 1)
    a = np.linspace(0, 2 * np.pi, 12, endpoint=False); G = []
    for s in (0.02, 0.6, 1.0):
        x = c[0] + np.cos(a) * l.er * 1.45 * s; y = c[1] + np.sin(a) * l.er * 1.25 * s
        P, N = fp.on(x, y, 0.004); P[:, 2] = np.maximum(P[:, 2], c[2] + l.er + 0.006 - 0.012 * s); G.append(P)
    m = grid(np.array(G), close_u=True)
    if m.n[:, 2].mean() < 0: m.flip()
    fp.add(m, M('leather', col, 0.5, dens=0.5))
    az = np.linspace(0, 360, 24, endpoint=False)
    y = 0.028 - 0.03 * np.cos(np.radians(az - side * 25))
    P = radial(fp, az, y, 0.004); fp.add(sweep(P, 0.0025, 4, closed=True), M('leather', col, 0.5, dens=0.4))


def wart(fp, x, y, r=0.004, col=None):
    P, N = fp.on(np.array([x]), np.array([y]), 0.0); c = rgb(col or fp.col) * 0.8
    fp.add(sphere(P[0], r, 6, 4), M('skin', c, 0.5, dens=0.5), follow=1.0)


# ====================================================================== body trimmings (world space)
def apron(o, mat, y0=0.25, y1=None, w=0.75, gap=0.03, bib=None, rig=None, flare=0.05, src=None):
    """Apron skirt over whatever skirt was built last, with an optional bib up to torso fraction `bib`."""
    k = o.k; y1 = o.knee - 0.1 * k if y1 is None else y1
    if getattr(o, 'G', None) is not None and rig is not False and len(o.G) > 5:
        G = o.G; n = G.shape[1]; c = n // 2; cen = G.mean(1)
        ytop = G[0, c, 1]; S_ = []
        for t in np.linspace(0.02, 1, 7):
            row = []
            for u in np.linspace(-1, 1, 11):
                yb = y1 + 0.06 * k * abs(u) ** 4; y = lerp(ytop, yb, t)
                fi = np.interp(-y, -G[:, c, 1], np.arange(len(G))); i0 = min(int(fi), len(G) - 2); f = fi - i0
                R_ = lerp(G[i0], G[i0 + 1], f); C_ = lerp(cen[i0], cen[i0 + 1], f)
                j = c + u * w * lerp(0.8, 1.0, t) / (2 * np.pi) * n; j0 = int(j); p = lerp(R_[j0 % n], R_[(j0 + 1) % n], j - j0)
                row.append(p + norm((p - C_) * A(1, 0, 1)) * (0.012 + 0.012 * t) * k)
            S_.append(row)
        S_ = np.array(S_)
        m = cloth(S_, False, 0.004 * k, (False, True)); m.a['u'] = m.a['uv'][:, 0]; (rig or o.rig)(m); o.add(m, mat, name='apron')
    else:
        o.skirt(mat, y0, y1, flare, 5, 0.008, n=14, gap=gap, a=(-w, w), closed=False, chains=3, segs=2, follow=0.8, name='apron', inner=0.4)
    if bib is not None:
        hw = 0.10 * k; ys = np.linspace(o.Y(bib), o.Y(y0) - 0.01, 7); xs = np.linspace(-1, 1, 9)
        G = np.array([[o.b.front(x * hw * lerp(0.8, 1.15, i / 6), y, 0.022 * k) for x in xs] for i, y in enumerate(ys)])
        if src is not None:
            Q, N = on_mesh(src, G.reshape(-1, 3), (0, 0, -1), 0.008 * k); G = Q.reshape(G.shape)
        G = ring_fix(G, 2, False); m = cloth(G, False, 0.004 * k, (True, False)); m.a['u'] = m.a['uv'][:, 0]
        o.b.bind(m, 4); o.add(m, mat, name='bib')
        for s in (1, -1):
            p0 = G[0, -2 if s > 0 else 1]; zc, rx, rz, ny = o.neck_r()
            P = curve([p0, o.b.front(s * rx * 1.3, o.sy + 0.01, 0.02 * k) + A(0, 0.01, 0), A(s * (rx + 0.02 * k), ny, zc), A(0, ny - 0.01, zc - rz - 0.02 * k)], 8)
            st = band(P, 0.025 * k, 0.004 * k, out=norm(P - A(0, o.sy - 0.1, zc)), closed=False); o.b.bind(st, 2); o.add(st, mat, name='strap')


def epaulettes(o, mat, fringe=None, size=1.0):
    k = o.k; ua = o.ua; r0 = o.b.limbs['upperarm'][2][0]
    c = ua + A(0.01, r0 * 0.95 + 0.012 * k, 0) * A(k, 1, 1)
    m = sphere(c, (0.06 * k * size, 0.016 * k, 0.055 * k * size), 10, 4); m.meta['norebind'] = True
    o.both(m, mat, 'h_upperarm_l', name='epaulette')
    if fringe is not None:
        a = np.linspace(-1.6, 1.6, 10); P = c + np.stack([np.cos(a) * 0.06 * k * size, 0 * a, np.sin(a) * 0.055 * k * size], 1)
        G = np.array([P, P + A(0.012 * k, -0.035 * k, 0)]); f = two_sided(G, False, 0.002, c - A(0, 0.02, 0)); f.meta['norebind'] = True
        o.both(f, fringe, 'h_upperarm_l')


def pouch(o, mat, a=1.2, y=0.15, s=(0.045, 0.055, 0.03)):
    k = o.k; p = o.T.at(np.array([a]), np.array([o.Y(y)]), 0.045 * k)[0] - A(0, 0.04 * k, 0)
    m = sphere(p, A(s) * k, 8, 6, rot=rotm(0, math.degrees(a), 0)); return o.add(m, mat, 'hips', name='pouch')


def ruff(o, mat, w=0.07, h=0.03, n=48, pleats=16):
    """Pleated ruff collar."""
    k = o.k; zc, rx, rz, y = o.neck_r(); a = np.linspace(-np.pi, np.pi, n, endpoint=False); d = np.stack([np.sin(a), 0 * a, np.cos(a)], 1)
    r0 = 1 / np.sqrt((d[:, 0] / rx) ** 2 + (d[:, 2] / rz) ** 2) + 0.008 * k; z = np.sin(a * pleats)
    c = A(0, y - 0.005, zc)
    G = np.array([c + d * r0[:, None] + A(0, h * 0.3 * k, 0), c + d * (r0 + w * k)[:, None] + np.outer(z * h * 0.5 * k + h * 0.2 * k, A(0, 1, 0)),
                  c + d * (r0 + w * k)[:, None] + np.outer(z * h * 0.5 * k - h * 0.3 * k, A(0, 1, 0)), c + d * r0[:, None] - A(0, h * 0.4 * k, 0)])
    m = cloth(G, True, 0.0); m.a['u'] = m.a['uv'][:, 0]; return o.add(m, mat, {'upperchest': 0.7, 'neck': 0.3}, name='ruff')


def jabot(o, src, mat, y=0.95, L=0.12, w=0.04):
    """Frilled cravat down the chest."""
    k = o.k; ms = []
    for i in range(3):
        yy = o.Y(y) - i * L * k / 3; Q, N = on_mesh(src, [(0, yy, 0)], (0, 0, -1), 0.006)
        u = np.linspace(-1, 1, 9); ww = w * k * (1 - i * 0.15)
        top = Q[0] + np.outer(u * ww * 0.5, A(1, 0, 0)); bot = Q[0] + np.outer(u * ww, A(1, 0, 0)) + A(0, -L * k * 0.45, 0.02 * k) + np.outer(np.sin(u * 9) * 0.006 * k, A(0, 0, 1))
        ms.append(two_sided(np.array([top, bot]), False, 0.002, Q[0] - A(0, 0, 0.1)))
    return o.on(merge(ms), src, mat)


def coat_tails(o, mat, y0=0.2, y1=None, open0=0.5, open1=1.3, flare=0.08, **kw):
    y1 = o.knee - 0.05 if y1 is None else y1
    return o.overskirt(mat, y0, y1, open0, open1, flare=flare, n=22, rows=7, folds=5, famp=0.012, **kw)


def lapels(o, src, mat, y0=0.45, y1=1.0, w=0.05, x0=0.02, x1=0.08):
    k = o.k; ms = []
    for s in (1, -1):
        G = []
        for t in np.linspace(0, 1, 7):
            y = lerp(o.Y(y1), o.Y(y0), t); xi = lerp(x1, x0, t) * k; ww = w * k * (0.5 + 0.5 * math.sin(min(1, t * 1.6 + 0.2) * 1.6)) * (1 - t ** 2 * 0.9)
            G.append([(s * xi, y, 0), (s * (xi + ww * 0.5), y, 0), (s * (xi + ww), y + 0.01 * k, 0)])
        G = np.array(G, float); Q, N = on_mesh(src, G.reshape(-1, 3), (0, 0, -1), 0.006 * k); G = Q.reshape(G.shape); G[:, 2] += A(0, 0, 0.006 * k)
        ms.append(two_sided(G, False, 0.004, G.mean((0, 1)) - A(0, 0, 0.2)))
    return o.on(merge(ms), src, mat)


def shoe_buckles(o, mat=None):
    b = o.b; k = o.k; ft = b['foot']; p = A(ft[0], b.p['foot'] * 0.36 * 1.35, ft[2] + b.p['foot'] * 0.45)
    return o.both(buckle(p, norm((0, 1, 0.6)), 0.04 * k, 0.03 * k, 0.005 * k, up=(0, 0.6, -1)), mat or metal(GOLD, 0.3), 'foot_l')
