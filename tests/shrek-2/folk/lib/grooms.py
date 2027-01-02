"""Groomed hairstyles for the named roles. Each style returns a Do: a solid core, strand cards and
how it hangs, all in head space."""
import math
import numpy as np
from groom import *
import groom as gr
import hairdos as hd
from hair import hairline, lock
from body import ring_fix
from scipy.ndimage import gaussian_filter


def wavy(P, N, amp, freq=1.5, ph=0.0, start=0.15):
    """Sideways S-wave along a path."""
    T, B, Nn = frames_along(P, N); t = np.linspace(0, 1, len(P))
    return P + B * (amp * np.sin(t * freq * 2 * np.pi + ph) * sstep(0, start + 0.2, t))[:, None]


def on_skull(W, d, off=0.0):
    d = norm(d); return W.S.c + d * (W.skull(d, True) + off)[..., None]


def outward(W, P, flat=0.0):
    d = (P - W.S.c) * A(1, 1 - flat, 1); return norm(d)



SHORTP = ((0, 0.8), (0.3, 1.0), (0.7, 0.95), (1, 0.7))


def tousle(C, p, n, w=0.012, ln=0.5, depth=0.008, kinds=('tuft', 'tuft2', 'tuftw'), wave=0.01, over=0.006, sway=0.25, t=(0.0, 1.0), u=(0, 1), rows=6, flick=0.004, drift=0.02, wf=1.2, subs=0):
    """Overlapping short locks shingled over a patch, shaded as one mass."""
    fl = lambda P, N, s, f: P + N * (flick * C.rng.random() * s ** 2)[:, None]
    kw = dict(t=t, u=u, ln=ln, rows=rows, wave=wave, wf=wf, drift=drift, over=over, shape=fl, t01=(0.35, 0.9), kind=kinds, top=('fine',), prof=SHORTP, cols=3, round_=0.2, edge=0.95, rise=0.4)
    comb(C, p, int(n * 0.4), w * 1.4, depth * 0.35, th=w * 0.2, ao=(0.7, 0.88), sway=sway * 0.4, tone=0.95, subs=0, **kw)
    comb(C, p, int(n * 0.6), w, depth, th=w * 0.25, ao=(0.8, 1.0), sway=sway, subs=subs, lod=0, **kw)


def radial(W, crown=(180, 62), swirl=0.0, rows=14, cols=48, ramp=10, keep=0.0, end=-2, inset=0.005, sweep_=None):
    """Flow patch radiating from the crown to the hairline over a Sculpt."""
    az = np.linspace(-180, 180, cols, endpoint=False); dst = W.root(az, end); d0 = sdir(*crown)
    sh = swirl + (sweep_(az) if sweep_ else 0)
    via = sdir(az - sh, np.minimum(W.line(az) + 32, 80))
    src = norm(d0 + norm(via - d0 * (via @ d0)[:, None]) * 0.08)
    t = (np.linspace(0, 1, rows) ** 1.1)[:, None]
    G = W.lay(W.hit(W.S.c, path3(src, via, dst, rows, 1.1)), 2, True)
    G = W.feather(G, ramp, 0.0, keep=(keep * sstep(80, 30, A_(az))[None] * (1 - 0.5 * sstep(0.85, 1.0, t))) if keep else None)
    return core(W, G, True, inset, (0.0, 0.93), t01=(0.3, 0.9), clumps=20)



# ====================================================================== gathered hair
def guide(W, keys, n=20, gap=0.006, avoid=()):
    """Smooth 3D guide through keys, kept off the head."""
    P = curve(np.asarray(keys, float), n)
    return clear(P, [W.fp.h.clay, *avoid], gap, 3) if gap is not None else P


def sph(W, az, el, off=0.0): return on_skull(W, sdir(az, el), off)


def part_at(W, s, f, e0=None, e1=40, off=0.0, lift=0.0):
    e0 = float(W.line(0)) if e0 is None else e0
    return on_skull(W, parting(s, np.array([f], float), e0, e1, off)[0], lift)


def mirror_keys(keys, s): return [A(k) * A(s, 1, 1) for k in keys]



def tendrils(C, p, n=3, L=0.03, t=(0.3, 0.62), w=0.007, u=0.01):
    for i in range(n):
        P, N = p.at(np.full(10, u + i * 0.015), np.linspace(t[0], t[1] + i * 0.03, 10), 0.010)
        P = extend(P, L * (0.8 + 0.3 * i), 0.5, 4); N = np.vstack([N, np.repeat(N[-1:], 4, 0)])
        C.add(wavy(P, N, 0.004, 1.5, i * 2), N, w, ('wisp', 'fly'), (0.8, 1.0), 0.9, (0.3, 1.0), lod=0)



def fill_back(W, C, root, n=20, a0=70):
    """Under-layer from the lower hairline to the gather, closing gaps beneath the main fall."""
    az = np.linspace(a0, 360 - a0, 30); t = np.linspace(0, 1, 10)[:, None]
    d0 = sdir(az, W.line(az) - 2); d1 = sdir(az, np.maximum(W.line(az) + 40, 30))
    G = on_skull(W, arc(d1, d0, None, 10), 0.008)
    end = root + np.stack([np.sin(np.radians(az)) * 0.02, -0.012 + 0 * az, 0.01 + 0 * az], 1)
    G = lerp(G, end[None], (sstep(0.3, 1.0, t) ** 1.5)[..., None])
    G = push_out(W.fp.h.clay, G.reshape(-1, 3), 0.006, 3).reshape(G.shape)
    p = core(W, G, False, 0.004, (0, 1), t01=(0.3, 0.9), out=W.S.c + A(0, -0.02, 0))
    layer(C, p, n, 0.016, ('dense', 'mid'), lift=0.003, rows=7, ao=(0.35, 0.6), sway=0.2, tone=0.85, span=(0.1, 0.8))
    return p


def cap_(W, off=0.01, margin=6):
    """Close-fitting layer over the whole scalp, so no gap shows skin."""
    az = np.linspace(-180, 180, 24, endpoint=False)[None]; t = np.linspace(0, 1, 7)[:, None]
    D = sdir(az + 0 * t, lerp(88, W.line(az) + margin, t))
    return W.sheet(on_skull(W, D, off * (1 - sstep(0.5, 1, t)) - 0.002), True, sink=(0, 0.002), clumps=14, amp=0.001, t01=(0.1, 0.4))


def band_(path, i=2, r=0.025, w=0.02, th=0.005):
    """A flat wrapped hair tie."""
    P = np.asarray(path, float); d = norm(P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)])
    prof = [(r - th, -w / 2), (r - th * 0.3, -w / 2), (r, -w * 0.3), (r * 1.02, 0), (r, w * 0.3), (r - th * 0.3, w / 2), (r - th, w / 2)]
    return lathe(prof, 12, c=P[i], rot=frame_y(d))



def ringlet(C, p0, d, L, r=0.008, turns=3, w=0.008, n=4, sway=0.8, kinds=('mid', 'mid2', 'wisp')):
    """A hanging spiral curl."""
    d = norm(d); R = frame(d); k = int(turns * 6) + 3; t = np.linspace(0, 1, k); ph = C.rng.uniform(0, 6.28)
    axis = A(p0) + np.outer(t * L, d)
    for i in range(n):
        a = t * turns * 2 * np.pi + ph + i * 0.5; rr = r * sstep(0, 0.2, t) * (1 - 0.35 * t) * (1 - 0.12 * i)
        o = np.outer(np.cos(a), R[:, 0]) + np.outer(np.sin(a), R[:, 1])
        C.add(axis + o * rr[:, None], o, w, kinds, (0.6, 1.0), sway, (0.3, 1.0), lod=1 if i < 2 else 0)


def braid_ring(C, path, w, up, turns=None, closed=False, taper=1.0):
    """A plait lying along a path, for crowns and wrapped buns: lobes cross in a herringbone over a flat core.
    w: half width. Returns the core."""
    P = np.asarray(path, float)
    if closed: P = np.vstack([P, P[:1]])
    U = np.broadcast_to(np.asarray(up, float), (len(path), 3))
    if closed: U = np.vstack([U, U[:1]])
    L = plen(P); n = int(round(turns or max(4, L / (w * 1.15)))); n += n % 2
    Q = resample(P, 240); T, B, N = frames_along(Q, norm(resample(U, 240)))
    if closed: T[0] = T[-1] = norm(Q[1] - Q[-2]); B[0] = B[-1] = norm(np.cross(N[0], T[0]) * np.sign(np.cross(N[1], T[1]) @ B[1]))
    at = lambda f: (lambda i: (Q[i], B[i], N[i]))(np.clip(np.round(np.asarray(f) * 239).astype(int), 0, 239))
    wid = lambda f: w * lerp(1.0, taper, f) * (1.0 if closed else np.minimum(1, 0.45 + 8 * np.minimum(f, 1 - f)))
    idx = np.linspace(0, 239, max(8, n)).astype(int); ff = idx / 239; ww = wid(ff)
    base = sweep(Q[idx] - N[idx] * (ww * 0.1)[:, None], np.stack([ww * 0.9, ww * 0.4], 1), 6, up=N[idx], cap=(not closed, not closed), capn=1)
    base.fill('seed', 0.2); base.fill('t', 0.4); base.fill('under', 0.4); ms = [base]
    s = np.linspace(0, 1, 5); span = 2.8 / n
    for i in range(n):
        sd = 1 if i % 2 else -1; f0 = (i - 0.6) / n; f = f0 + span * s
        f = f % 1 if closed else np.clip(f, 0, 1)
        q, b, nn = at(f); ww = wid(f)[:, None]
        # each lobe leaves the outer edge and dives under the next one past the centre
        x = sd * lerp(0.8, -0.4, s ** 0.9); h = 0.05 + 0.38 * np.sin(np.pi * np.minimum(s * 1.05, 1)) ** 0.7 - 0.2 * sstep(0.6, 1, s)
        C_ = q + b * x[:, None] * ww + nn * h[:, None] * ww; o = norm(nn + b * x[:, None] * 0.6)
        k = np.sin(np.pi * (0.15 + 0.75 * s)) ** 0.5
        m = lock(C_ - o * ww * 0.12, ww[:, 0] * 0.5 * k, ww[:, 0] * 0.26 * k, up=o, seg=5, prof=lambda q_: np.ones_like(q_), seed=(i * 0.37) % 1)
        m.fill('t', 0.5); m.a['under'] = 0.4 * (1 - np.sin(np.pi * np.clip(m.a['g'][:, 1], 0, 1))); ms.append(m)
        C.add(C_ + o * ww * 0.17, o, ww[:, 0] * 0.48, 'blunt', np.array([0.75, 0.95, 1.0, 0.9, 0.65]), 0.03, (0.45, 0.6), taper=(0.7, 1.0, 0.6), span=(0.2, 0.7), cols=3, bend=0.4, lod=1)
    return merge(ms)


def chignon(C, c, axis, r, h=0.85, n=9, turns=0.8):
    """A coiled knot of broad twisted locks."""
    axis = norm(axis); R = frame(axis); c = A(c); t = np.linspace(0, 1, 12)
    for i in range(n):
        a = i / n * 2 * np.pi + t * turns * 2 * np.pi + C.rng.uniform(-0.1, 0.1); pol = lerp(2.0, 0.15, t)
        rr = r * (1.0 + 0.06 * (i % 2))
        loc = np.stack([np.cos(a) * np.sin(pol), np.sin(a) * np.sin(pol), np.cos(pol) * h], 1) * rr
        P = c + loc @ R.T
        tuft(C, P, norm(P - c), r * 0.36, r * 0.16, prof=((0, 0.6), (0.3, 1), (0.8, 0.8), (1, 0.3)), subs=1, sway=0.08, t01=(0.3, 0.8), span=(0.1, 0.8), ao=(0.7, 1.0), cols=3, lod=i % 2)
    m = sphere((0, 0, 0), 1, 12, 8); m.v = m.v * A(r * 0.92, r * h * 0.9, r * 0.92); m.xform(t=c, rot=frame_y(axis)); m.normals(); m.fill('t', 0.4); m.fill('seed', 0.5); m.fill('under', 0.2)
    return m


def combed(C, p, n=12, w=None, depth=0.007, rows=10, sway=0.25, wave=0.01, u=(0.02, 0.98), t=(0.0, 1.0), fly=4, subs=1, kind=('dense', 'dense2'), top=('mid', 'mid2'),
           prof=((0, 0.6), (0.2, 1.0), (0.7, 0.95), (1, 0.5)), span=(0.05, 0.85), over=0.0, jit=(0.06, 0.06), **kw):
    """Two layers of combed locks over any flow patch, shaded as one mass."""
    kw = {'th': (w or 0.02) * 0.2, 'round_': 0.25, 'edge': 0.93, 'loose': 0.6, **kw}
    comb(C, p, max(3, n * 3 // 4), w and w * 1.35, depth * 0.35, t=t, u=u, rows=max(5, rows - 3), prof=prof, subs=0, ao=(0.75, 0.9), tone=0.96, sway=sway * 0.4, span=span, jit=(0.0, jit[1] * 0.5), cols=3, sink=0.002, kind=kind, over=over * 0.6, overlap=1.4, **kw)
    comb(C, p, n, w, depth, t=t, u=u, rows=rows, prof=prof, subs=subs, cols=3, ao=(0.82, 1.0), sway=sway, span=span, wave=wave, wf=1.3, jit=jit, lod=0, sink=0.003, kind=kind, top=top, over=over, **kw)
    if fly: strays(C, p, fly, (w or 0.02) * 0.35, depth * 1.8, (max(t[0], 0.15), min(t[1], 0.92)), u)


def hx_(v): return tuple(np.clip(v, 0, 1))


def barrel(C, P, r, up, n=7, turns=1.0):
    """A rolled curl: strands wind around a tube."""
    t = np.linspace(0, 1, len(P)); env = r * (0.3 + 0.7 * np.minimum(1, np.sin(np.pi * t) * 2.5) ** 0.7)
    T, B, N = frames_along(P, up); a = np.linspace(0, 2 * np.pi * turns, 12)[:, None]
    D = B[None] * np.cos(a)[..., None] + N[None] * np.sin(a)[..., None]
    G = P[None] + D * env[None, :, None] + T[None] * (a / 6.28 * r * 0.5)[..., None]
    m = grid(G, close_u=False); orient_out(m, P[len(P) // 2]); m.fill('t', 0.5); m.fill('seed', 0.3); m.fill('under', 0.0)
    p = Patch(G, norm(D), False)
    comb(C, p, n, plen(P) / n * 0.8, 0.0025, th=0.002, rows=8, kind='blunt', subs=0, cols=3, ao=(0.9, 1.0), sway=0.05, t01=(0.5, 0.6), span=(0.2, 0.6), jit=(0.0, 0.0), u=(0.1, 0.9), prof=((0, 1.0), (1, 1.0)), sink=0.0, drift=0.0, round_=0.2, edge=0.95)
    return m


# ====================================================================== styles
class Do:
    """One hairstyle under construction."""
    def __init__(self, fp, col=None, col2=None, seed=3, gloss=0.55, var=0.035, **kw):
        self.fp = fp; self.col = col or fp.hcol; self.col2 = col2 if col2 is not None else getattr(fp, 'hcol2', None)
        self.C = Cards(self.col, self.col2, seed=seed, gloss=gloss, var=var, **kw); self.W = None; self.ps = []; self.root = None; self.hang = None; self.extra = []

    @property
    def core(self):
        ms = ([solid(self.W)] if self.W is not None else []) + self.extra
        ms = [m for m in ms if m is not None]
        return merge(ms) if ms else None


SHORT = hairline(front=41, temple=37, side=10, back=-42, burn=10)
LONG_ = soft_line(40, 32, 8, -44)


def fuzz(D_, n=24, az=(-75, 75), L=0.018, dirn=None, back=0.004, w=0.007, **kw):
    """Fine strands that start just outside the hairline and run into the flow, softening its edge."""
    C, W = D_.C, D_.W; r = C.rng; per = max(4, n // max(len(D_.ps), 1))
    for p in D_.ps:
        us = np.linspace(0, 1, 200, endpoint=not p.closed); R0, _ = p.at(us, np.zeros(200)); a, _ = sang(R0 - W.S.c)
        ok = us[(a > az[0]) & (a < az[1])]
        if not len(ok): continue
        for i in range(per):
            u = ok[min(len(ok) - 1, int((i + r.random()) / per * len(ok)))]; s = np.linspace(0, 1, 5)
            P, N = p.at(np.full(5, u), s * r.uniform(0.18, 0.28))
            d = norm(P[0] - P[2]); d0 = norm(P[0] - W.S.c); d = norm(d - d0 * (d @ d0))
            root = on_skull(W, P[0] + d * back * r.uniform(0.3, 1.3) - W.S.c, 0.0008)
            Q = P + N * (0.0012 + 0.003 * s)[:, None]; Q[0] = root; Q[1] = lerp(root, Q[2], 0.5) + N[1] * 0.0012
            C.add(Q, N, w * r.uniform(0.8, 1.3), ('mid', 'mid2'), (0.8, 0.95), 0.05, (0.1, 0.35), taper=(0.6, 1.0, 0.8), span=(0.0, 0.6), lod=0)


def short(fp, line=None, vol=0.012, fore=0.012, n=150, w=0.011, ln=0.5, depth=0.007, wave=0.01, over=0.005, sweep_=0.0, swirl=6, keep=0.5, build=None, seed=3, flick=0.003, **kw):
    """Short hair brushed out from the crown. sweep_ pushes the front to one side."""
    D_ = Do(fp, seed=seed, **kw); line = line or SHORT; W = D_.W = Sculpt(fp, line, vol, seed); I = fp.I; cr = I['crown']
    W.c.ell((0.004, cr - 0.014, 0.03), (0.062, 0.026 + fore, 0.058), k=0.04); W.c.ell((0, cr - 0.035, -0.03), (I['W'] - 0.004, 0.05, 0.08), k=0.04)
    if build: build(W.c, W)
    p = radial(W, (180, 64), swirl, ramp=12, keep=keep, sweep_=(lambda az: -sweep_ * sstep(90, 20, np.abs(az))) if sweep_ else None); D_.ps = [p]
    tousle(D_.C, p, int(n * 0.45), w, ln, depth, wave=wave, over=over, flick=flick, u=(0.28, 0.72))
    for uu in ((0.0, 0.3), (0.7, 1.0)): tousle(D_.C, p, int(n * 0.28), w * 0.95, ln * 0.7, depth * 0.7, wave=wave * 0.7, over=over * 0.4, flick=flick * 0.4, rows=5, u=uu, sway=0.15)
    strays(D_.C, p, 6, 0.006, depth * 1.6, (0.3, 0.9))
    return D_


ROOTED = ((0, 0.7), (0.25, 1.0), (0.7, 0.95), (1, 0.5))


def rooted(inset=0.003): return lambda u, t: inset * sstep(0.02, 0.25, t)


def swept(fp, line=None, vol=0.012, lift=0.015, at=(180, -25), part=0.0, bow=0.2, n=11, w=0.02, depth=0.006, wave=0.008, keep=0.6, ramp=8, side=0.0, build=None, gather=0.004, seed=4, sway=0.2, rows=10, fly=4, **kw):
    """Hair combed back from the hairline toward `at`. part>0 opens a parting."""
    D_ = Do(fp, seed=seed, **kw); line = line or SHORT; I = fp.I; cr, W0 = I['crown'], I['W']
    def b(c, W):
        c.ell((0, cr - 0.02 + lift * 0.4, 0.03), (W0 - 0.005, 0.034 + lift, 0.075), k=0.04); c.ell((0, cr - 0.045, -0.04), (W0, 0.055, 0.075), k=0.04)
        if side: c.ell((W0 - 0.004, 0.01, -0.01), (0.02 + side, 0.05, 0.06), k=0.03, sym=True)
        if build: build(c, W)
    (W, r, _), ps = fields(hd.swept, fp, b, line, vol=vol, target=at, plen=part, bow=bow, ramp=ramp, keep=keep, gather=gather, seed=seed, inset=rooted(), trim=(0.0, 1.0), ck=dict(sink=(0.002, 0.003), amp=0.001))
    D_.W, D_.root, D_.ps = W, r, ps
    for p in ps: combed(D_.C, p, n, w, depth, rows=rows, t=(0.04, 1.0), sway=sway, wave=wave, fit=2.4, prof=ROOTED, span=(0.0, 0.85), jit=(0.06, 0.05), fly=fly, rise=0.35)
    fuzz(D_, 30)
    return D_


def falling(fp, L=0.10, line=None, vol=0.016, full=0.015, flip=0.0, curl_in=0.0, wave=0.0, open_=62, part=0.0, n=12, w=0.022, depth=0.007, lift=0.0, back=0.0, build=None, seed=3,
            hem=None, blunt=False, over=0.012, sway=0.35, rows=11, shape=None, **kw):
    """Parted hair falling to y=-L. Long hair falls behind the shoulders."""
    D_ = Do(fp, seed=seed, **kw); line = line or LONG_; I = fp.I; W0, zc, cr = I['W'], I['zc'], I['crown']; long_ = L > 0.16
    if long_: back = back or 0.07; open_ = max(open_, 70)
    def b(c, W):
        r = W0 + vol + full; zb = 0.10 + vol + full
        if long_: rs = [(-L - 0.08, r * 1.05 + flip, 0.0, zb + back + flip, zc - 0.03), (-L, r * 1.1 + flip, 0.0, zb + back, zc - 0.03), (-0.17, r * 1.15, 0.02, zb + back * 0.8, zc - 0.02), (-0.09, r * 1.02, 0.06, zb + back * 0.3, zc)]
        else: rs = [(-L - 0.08, r + flip - curl_in, 0.08, zb + flip - curl_in, zc), (-L, r + flip * 0.6 - curl_in * 0.5, 0.085, zb + flip * 0.5 - curl_in * 0.3, zc), (min(-0.04, -L * 0.6), r, 0.09, zb, zc)]
        rs += [(0.0, r, 0.095, zb, zc), (cr * 0.5, r * 0.92, 0.09, zb * 0.92, zc), (cr * 0.92, r * 0.6, 0.07, zb * 0.6, zc)]
        c.loft(sorted({round(q[0], 3): q for q in rs}.values()), k=0.03)
        c.ell((0.035, cr - 0.02 + lift * 0.5, 0.055), (0.05, 0.033 + lift, 0.06), rot=(-10, 20, -20), k=0.035, sym=True)
        if build: build(c, W)
    def sh(s, u, t, G, W):
        if wave: G = G + norm((G - W.S.c) * A(1, 0, 1)) * (wave * np.sin(t * (8 + L * 40) + u * 5) * sstep(0.35, 0.7, t))[..., None]
        return shape(s, u, t, G, W) if shape else G
    op = open_ if callable(open_) else ((lambda t: open_ - 10 + 50 * sstep(0.3, 0.75, t)) if long_ else (lambda t: open_ - 8 + 20 * t))
    (W, _), ps = fields(hd.sculpt_falling, fp, b, hem or (lambda u: -L + 0.025 * (1 - u) ** 2), line, vol=vol, open_=op, shape=sh, seed=seed, part=part, rag=0.0 if blunt else 0.006, inset=0.007, trim=(0.0, 0.96))
    D_.W, D_.ps = W, ps
    # fold the core's hem under so the fall has an inside
    for p in ps:
        G = p.G[::2, ::2]; N = p.N[::2, ::2]; U = np.array([G[-1] - N[-1] * 0.008, G[-1] - N[-1] * 0.02 + A(0, 0.004, 0), G[-3] - N[-3] * 0.024])
        m = grid(U); m.fill('t', 0.95); m.fill('under', 0.7); m.fill('seed', 0.3)
        if (m.n[:G.shape[1], 1]).mean() > 0: m.flip()
        W.extra.append(m)
    kind = ('blunt', 'dense') if blunt else (('wave', 'dense') if wave else ('dense', 'dense2'))
    prof = ((0, 0.6), (0.2, 1.0), (0.8, 1.0), (1, 0.85)) if blunt else ((0, 0.6), (0.2, 1.0), (0.7, 0.95), (1, 0.45))
    for p in ps:
        combed(D_.C, p, n, w, depth, rows=rows + (3 if long_ else 0), sway=sway, wave=0.02 if wave else 0.008, kind=kind, top=('wave2', 'mid') if wave else ('mid', 'mid2'), prof=prof, span=(0.05, 0.97), over=over, jit=(0.08, 0.02 if blunt else 0.07), t=(0.03, 1.0))
        edge_roll(D_.C, p, 0, 2, w * 0.7, 0.016, t=(0.2, 0.98), sway=sway, cols=3, subs=0)
    cap_(W, 0.006, 6)
    if L > 0.07: D_.hang = (-0.04 if long_ else 0.0, -L, 'hair', 2.2 if long_ else 1.6)
    return D_


def bowl(fp, L=0.06, vol=0.018, full=0.012, fringe=0.04, n=30, w=0.02, seed=2, open_=58, blunt=True, **kw):
    """Pageboy cut radiating from the crown, with a straight fringe."""
    D_ = Do(fp, seed=seed, **kw); I = fp.I; W0, zc, cr = I['W'], I['zc'], I['crown']
    W = D_.W = Sculpt(fp, soft_line(30, 26, 0, -45), vol, seed); r = W0 + vol + full; zb = 0.105 + vol + full
    W.c.loft([(-L - 0.05, r * 0.95, 0.10, zb - 0.01, zc), (-L, r * 1.02, 0.105, zb, zc), (0.0, r * 1.04, 0.118, zb + 0.004, zc), (cr * 0.5, r, 0.116, zb, zc), (cr * 0.95, r * 0.7, 0.09, 0.09, zc), (cr + vol + full, 0.02, 0.02, 0.02, zc)], k=0.03)
    cols, rows = 48, 14; az = np.linspace(-180, 180, cols, endpoint=False); aa = np.abs(az)
    hem = pchip([(0, fringe), (35, fringe - 0.002), (open_, 0.0), (open_ + 20, -L), (180, -L)], aa); t = np.linspace(0, 1, rows)[:, None]
    h = lerp(W.h_of(86), np.where(hem > 0, W.h_of(np.degrees(np.arctan2(hem, 0.11))), hem)[None], t)
    G = W.lay(W.surf(az[None] + 0 * t, h), 2, True)
    p = core(W, G, True, 0.006, (0.0, 0.97), lip=0.012, t01=(0.3, 1.0)); D_.ps = [p]
    combed(D_.C, p, n, w, 0.006, u=(0, 1), t=(0.15, 1.0), kind=('blunt',) if blunt else ('dense', 'dense2'), prof=((0, 0.5), (0.3, 1.0), (1, 0.9 if blunt else 0.5)), span=(0.1, 0.98), over=0.004 if blunt else 0.012, jit=(0.1, 0.01 if blunt else 0.06), sway=0.25, fit=2.2)
    return D_


def rim_of(H):
    """f(az deg)->(height, radius) of a hat's rim, measured around the head's axis."""
    P = H.W(np.stack([np.sin(H.a) * H.r, 0 * H.a, np.cos(H.a) * H.r], 1)); zc = H.fp.I['zc']
    a = np.degrees(np.arctan2(P[:, 0], P[:, 2] - zc)); o = np.argsort(a); r = np.hypot(P[:, 0], P[:, 2] - zc)
    return lambda az: (np.interp(az, a[o], P[o, 1], period=360), np.interp(az, a[o], r[o], period=360))


def beneath(fp, L=0.07, vol=0.012, a0=68, top=0.05, n=16, w=0.018, flare=0.0, curl_in=0.0, wave=0.0, seed=3, blunt=False, over=0.008, fringe=None, hat=None, short_=0.45, sweep_=0.0, hug=False, open_=None, rows=8, **kw):
    """Hair showing below a hat or helmet. hat: a gear.Hat whose rim the hair leaves from. fringe: height of a
    fringe across the brow. short_: share of the length kept at the front edge. hug keeps short hair on the skull."""
    from beards import around
    D_ = Do(fp, seed=seed, **kw); W = D_.W = Wig(fp, LONG_, vol, seed); zc = fp.I['zc']
    full = fringe is not None
    cols, nr = (48, 10) if full else (32, 10)
    az = np.linspace(-180, 180, cols, endpoint=False) if full else np.linspace(a0, 360 - a0, cols)
    if hat is not None: ytop, rtop = rim_of(hat)(az); ytop = ytop + 0.012
    else: ytop = np.full(cols, float(top)); rtop = None
    aa = A_(az)
    if full:
        op = open_ or a0; end = sstep(op - 22, op + 14, aa); yend = np.minimum(lerp(fringe, -L, end), ytop - 0.02)
    else:
        end = sstep(0, 28, np.minimum(az - a0, 360 - a0 - az)); yend = lerp(ytop - 0.012, -L, short_ + (1 - short_) * end) if short_ > 0 else lerp(ytop - 0.01, -L, end ** 0.7)
    T0, _ = around(fp, az, ytop); r0 = np.hypot(T0[:, 0], T0[:, 2] - zc)
    if rtop is not None: r0 = np.minimum(np.maximum(r0, rtop - 0.012), rtop - 0.004)
    G = []; prev = r0; sgn = np.sign((az + 180) % 360 - 180)
    for tt in np.linspace(0, 1, nr):
        y = lerp(ytop, yend, tt); az2 = az + sgn * sweep_ * tt * (1 - sstep(120, 170, aa))
        a = np.radians(az2); d = np.stack([np.sin(a), 0 * a, np.cos(a)], 1)
        P, _ = around(fp, az2, y if hug else np.maximum(y, -0.03)); r1 = np.hypot(P[:, 0], P[:, 2] - zc)
        r = (lerp(r0, r1, sstep(0, 0.3, tt)) if hug else (np.maximum(r1, prev) if tt > 0 else r0)); prev = r
        k = (0.35 + 0.65 * end) if not full else (0.3 + 0.7 * end)
        rr = r + vol * (0.15 + 1.0 * math.sin(min(tt * 1.5, 1) * 1.57)) * k + (flare * tt ** 2 - curl_in * sstep(0.55, 1, tt)) * end + wave * math.sin(tt * 9) * tt
        if hug: rr = rr - vol * 0.6 * sstep(0.6, 1, tt)
        G.append(A(0, 0, zc) + d * rr[:, None] + np.outer(y, A(0, 1, 0)))
    G = ring_fix(np.array(G), 2, full)
    p = core(W, G, full, min(0.005, vol * 0.4), (0.0, 0.95), lip=0.0 if hug else (0.007 if full else 0.012), sidelip=(0, 0) if full or hug else (0.012, 0.012), t01=(0.4, 1.0), out=W.S.c - A(0, 0.03, 0), sink=(0.0, 0.004), amp=0.0015); D_.ps = [p]
    kw2 = dict(rows=rows, t=(0.05, 1.0), kind=('blunt',) if blunt else ('dense', 'dense2'), top=('wave2', 'mid') if wave else ('mid', 'mid2'),
               prof=((0, 0.8), (0.3, 1.0), (1, 0.85 if blunt else 0.5)), span=(0.15, 0.98), over=over, sway=0.3, wave=0.02 if wave else 0.008, jit=(0.1, 0.02 if blunt else 0.1))
    if full:
        # the fringe is too short for full locks: a row of short tufts over a clean edge
        f0 = (180 - (op - 10)) / 360; f1 = 1 - f0
        for uu in ((0.0, f0), (f1, 1.0)): combed(D_.C, p, max(4, int(n * f0)), w, 0.005, u=uu, **kw2)
        layer(D_.C, p, 16, w * 0.6, ('tuft', 'tuft2'), t=(0.2, 1.0), u=(f0 - 0.02, f1 + 0.02), jit=(0.2, 0.0), lift=0.002, sink=0.001, rows=4, ao=(0.85, 1.0), sway=0.1, over=0.002, t01=(0.5, 0.9), span=(0.2, 0.9), drift=0.005, twist=0.0)
    else: combed(D_.C, p, n, w, 0.005, u=(0.03, 0.97), **kw2)
    if not full and not hug:
        for sd in (0, 1): edge_roll(D_.C, p, sd, 2, w * 0.7, 0.014, t=(0.1, 0.98), rows=7, sway=0.3, cols=3, subs=0)
    if L > 0.1: D_.hang = (-0.02, -L, 'hair', 1.8)
    return D_


def fringe(fp, vol=0.016, a0=66, top=26, n=50, w=0.012, back=0.06, seed=6, line=None, ln=0.6, over=0.006, **kw):
    """A horseshoe of hair around a bald crown."""
    D_ = Do(fp, seed=seed, **kw)
    (W, _), ps = fields(hd.horseshoe, fp, line or hairline(front=70, temple=60, side=10, back=-42, burn=10), vol, a0, top, seed, back=back, inset=0.004, trim=(0.0, 0.95))
    D_.W, D_.ps = W, ps
    tousle(D_.C, ps[0], n, w, ln, 0.006, over=over, u=(0.04, 0.96), t=(0.05, 1.0), sway=0.15)
    return D_


def updo(fp, secs, line=None, vol=0.010, twist=25, n=26, w=0.022, depth=0.006, extra=None, seed=2, wave=0.008, blend=0.04, pole=None, ramp=0.16, fly=4, rows=12, **kw):
    """Hair swept up from the hairline into a tall mass. secs: loft rows (y, rx, rzf, rzb, cz)."""
    D_ = Do(fp, seed=seed, **kw)
    (W, _), ps = fields(hd.bouffant, fp, secs, line or soft_line(40, 32, 10, -40), vol=vol, seed=seed, twist=twist, extra=extra, blend=blend, pole=pole, ramp=ramp, inset=rooted(), trim=(0.0, 1.0), n=0, ck=dict(sink=(0.002, 0.0), amp=0.001))
    D_.W, D_.ps = W, ps
    combed(D_.C, ps[0], n, w, depth, rows=rows, u=(0, 1), t=(0.05, 0.97), sway=0.1, wave=wave, fit=2.4, jit=(0.08, 0.08), prof=ROOTED, span=(0.0, 0.85), fly=fly, rise=0.35)
    fuzz(D_, 36, (-80, 80))
    return D_


def curls(fp, line=None, vol=0.018, n=40, r=0.02, seed=3, build=None, **kw):
    """A head of tight curls: coiled locks over a rounded mass."""
    D_ = Do(fp, seed=seed, gloss=0.45, **kw); W = D_.W = Sculpt(fp, line or SHORT, vol, seed)
    W.c.ell((0, fp.I['crown'] - 0.03, 0.0), (fp.I['W'], 0.05, 0.09), k=0.04)
    if build: build(W.c, W)
    p = radial(W, (180, 70), 0, ramp=10, keep=0.5, inset=0.004); D_.ps = [p]; C = D_.C; g = C.rng
    tousle(C, p, 60, 0.013, 0.35, 0.005, kinds=('tuftw', 'beard'), wave=0.03, over=0.004, rows=5)
    for i in range(n):
        u = (i * 0.618034) % 1; t = 0.12 + 0.82 * ((i * 0.7548777) % 1); P, N = p.at(np.array([u]), np.array([t]), 0.002); P, N = P[0], N[0]
        F = frame(N); rr = r * g.uniform(0.8, 1.25); s = np.linspace(0, 1, 9); a = g.uniform(0, 6.28) + s * 5.0 * (1 if i % 2 else -1)
        rad = rr * (1 - 0.6 * s); Q = P + (np.outer(np.cos(a), F[:, 0]) + np.outer(np.sin(a), F[:, 1])) * rad[:, None] + N * (rr * 0.5 * np.sin(s * 2.6) - 0.004)[:, None]
        tuft(C, Q, norm(N + (Q - P) * 30), rr * 0.5, rr * 0.25, prof=SHORTP, kind=('tuftw', 'tuft'), subs=0, cols=3, ao=(0.7, 1.0), sway=0.2, t01=(0.4, 0.9), lod=i % 2, round_=0.3)
    return D_


def bun(D_, r=0.045, h=0.85, off=0.0, n=8, axis=None):
    ax = norm(D_.root - D_.W.S.c) if axis is None else norm(axis)
    D_.extra.append(chignon(D_.C, D_.root + ax * (r * 0.3 + off), ax, r, h, n)); return D_


def locks(D_, keys, w=0.014, th=0.006, n=3, spread=0.012, rows=10, gap=0.006, sway=0.4, wave=0.0, up=None, kind=('dense', 'dense2'), core_=True, **kw):
    """A few hand-placed locks through 3D keys."""
    W, C = D_.W, D_.C; P0 = guide(W, keys, rows, gap)
    for i in range(n):
        o = (i - (n - 1) / 2); N = outward(W, P0) if up is None else np.broadcast_to(norm(up), P0.shape); T, B, Nn = frames_along(P0, N); s = np.linspace(0, 1, rows)
        P = P0 + B * (o * spread * (1 - 0.5 * s))[:, None] + Nn * (0.003 * (i % 2))
        if wave: P = wavy(P, N, wave, 1.3, i * 0.7)
        e = rows - int(C.rng.integers(0, 2)); tuft(C, P[:e], N[:e], w, th, **{'kind': kind, 'subs': 1, 'cols': 3, 'sway': sway, 't01': (0.3, 1.0), 'ao': (0.75, 1.0), 'lod': 1 - i % 2, **kw})
        if core_ and i == n // 2:
            m = lock((P - Nn * th)[:e - 1], w * (1 + 0.4 * n), th, up=Nn[:e - 1], taper=(0.5, 1, 0.2), seg=6); m.fill('under', 0.3); D_.extra.append(m)
    return P0


def plume(P, w, col, col2=None, up=(0, 1, 0), n=12, layers=3, sway=0.6, seed=1):
    """A soft feather of crossed strand cards. Returns (quill mesh, cards mesh)."""
    P = curve(np.asarray(P, float), n); C = Cards(col, col2, root=tuple(rgb(col) * 0.85), tip=tuple(np.clip(rgb(col) * 1.1, 0, 1)), seed=seed, gloss=0.25, var=0.03)
    for i in range(layers):
        C.add(P, np.broadcast_to(norm(up), P.shape), w * (1 - 0.12 * i), 'plume', (0.75, 1.0), sway, twist=(i - (layers - 1) / 2) * 0.7, cols=3, bend=0.3, lod=1 if i == layers // 2 else 0)
    t = np.linspace(0, 1, n); k = np.sin(np.pi * np.clip(t * 0.95 + 0.05, 0, 1)) ** 0.6
    m = sweep(P, np.stack([w * 0.45 * k + 0.0015, w * 0.08 * k + 0.0012], 1), 4, up=up, capn=1)
    return m, C.mesh()
