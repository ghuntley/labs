"""Layered strand-card hair. Guides are grown over the scalp or along a flow field, gathered into
clumps, and laid down as ribbons that sample the baked strand atlas (strands.py).
Cards carry their colour per vertex, occlusion baked from the depth inside the mass, and a sway weight."""
import math
import numpy as np
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter
from kit import *
from surf import M
from strands import tile
from hair import hairline, smooth_path, clear, hang, Scalp
from hairdos import Wig, Sculpt, Patch, sdir, sang, gnorm, gsamp, across, parting, path3, arc, proxy, soft_line, wig_mat
from styles import A_, scalp_of

CORE = 0.6   # share of a flow grid kept by the solid core beneath the cards
LONG = ('dense', 'dense2'); MID = ('mid', 'mid2'); SHORT = ('tuft', 'tuft2')


def ribbon(P, N, w, kind='mid', col=(0.3, 0.2, 0.1), ao=1.0, sway=0.0, gloss=0.6, cols=2, bend=0.2, twist=0.0, seed=0.5, flip=False, span=(0.0, 1.0), lod=1, vn=None, taper=None):
    """One card along path P. w: half width. col: sRGB, single or per point. vn: shading normals."""
    P = np.asarray(P, float); n = len(P); t = np.linspace(0, 1, n)
    N = np.broadcast_to(np.asarray(N, float), P.shape)
    T, B, Nn = frames_along(P, N)
    if np.any(twist):
        tw = np.broadcast_to(np.asarray(twist, float), (n,))[:, None]; B, Nn = B * np.cos(tw) + Nn * np.sin(tw), Nn * np.cos(tw) - B * np.sin(tw)
    W = np.broadcast_to(np.asarray(w, float), (n,)).copy()
    if taper is not None: W = W * np.interp(t, np.linspace(0, 1, len(taper)), taper)
    x = np.linspace(-1, 1, cols)
    G = P[:, None] + B[:, None] * (W[:, None] * x[None])[..., None] - Nn[:, None] * (W[:, None] * bend * x[None] ** 2)[..., None]
    x0, y0, x1, y1 = tile(kind, flip)
    u = (x + 1) / 2; v = lerp(span[0], span[1], t)
    uv = np.stack(np.broadcast_arrays(lerp(x0, x1, u)[None], lerp(y0, y1, v)[:, None]), -1)
    m = grid(G, uv=uv)
    rep = lambda a: np.repeat(np.broadcast_to(np.asarray(a, float), (n,) + np.shape(a)[1:] if np.ndim(a) > 1 else (n,)), cols, 0)
    m.a['kuv'] = m.a.pop('uv'); g = m.a.pop('g'); m.a['duv'] = np.stack([g[:, 0], rep(v)], 1); m.meta.pop('grid', None)
    m.n = rep(norm(np.broadcast_to(np.asarray(vn if vn is not None else Nn, float), P.shape)))
    c = np.broadcast_to(rgb(col) if isinstance(col, str) else np.asarray(col, float), P.shape)
    m.a['aux'] = np.hstack([rep(c), np.full((n * cols, 1), gloss)])
    m.a['ao'] = rep(ao); m.a['p1'] = rep(sway); m.a['t'] = rep(t)
    m.fill('emit', seed); m.fill('lodk', float(lod))
    return m


def join(ms):
    m = merge(ms); m.meta = dict(noocc=True, noao=True, norebind=True, nohelp=True); return m


STRAND = M('strand', '#808080')


class Cards:
    """Collects ribbons with a shared palette."""

    def __init__(self, col, col2=None, root=None, tip=None, seed=1, gloss=0.6, var=0.06):
        self.c0 = rgb(col); self.c1 = rgb(col2) if col2 is not None else np.clip(self.c0 * 1.25 + 0.02, 0, 1)
        self.cr = rgb(root) if root is not None else self.c0 * 0.7; self.ct = rgb(tip) if tip is not None else np.clip(self.c1 * 1.05, 0, 1)
        self.rng = np.random.default_rng(seed); self.ms = []; self.gloss = gloss; self.var = var; self.k = 0

    def pick(self, kinds): return kinds if isinstance(kinds, str) else kinds[self.rng.integers(len(kinds))]

    def colour(self, t, mix=None, tone=1.0):
        mix = self.rng.random() ** 1.3 if mix is None else mix
        c = lerp(self.c0, self.c1, mix) * tone * (1 + self.rng.uniform(-self.var, self.var))
        c = lerp(np.broadcast_to(c, (len(t), 3)), self.cr, (sstep(0.3, 0.0, t) * 0.6)[:, None])
        return np.clip(lerp(c, self.ct * tone, (sstep(0.55, 1.0, t) * 0.35)[:, None]), 0, 1)

    def add(self, P, N, w, kinds=MID, ao=(0.6, 1.0), sway=0.3, t01=(0.0, 1.0), tone=1.0, mix=None, lod=None, **kw):
        n = len(P); t = np.linspace(0, 1, n); self.k += 1
        a = lerp(ao[0], ao[1], sstep(0, 0.6, t)) if np.ndim(ao) == 1 and len(ao) == 2 and n != 2 else ao
        s = sway * t ** 1.5 if np.isscalar(sway) else sway
        # every other card survives the middle level of detail
        lod = (1 if self.k % 2 == 0 else 0) if lod is None else lod
        m = ribbon(P, N, w, self.pick(kinds), self.colour(lerp(t01[0], t01[1], t), mix, tone), a, s, kw.pop('gloss', self.gloss), seed=self.rng.random(), flip=self.rng.random() < 0.5, lod=lod, **kw)
        self.ms.append(m); return m

    def mesh(self): return join(self.ms) if self.ms else None


def extend(P, L, droop=0.0, k=3):
    """Continue a path past its end."""
    if L <= 0: return P
    d = norm(P[-1] - P[-2]); out = [P[-1]]
    for i in range(k):
        d = norm(d + A(0, -droop, 0)); out.append(out[-1] + d * L / k)
    return np.vstack([P, out[1:]])


def plen(P): return float(np.linalg.norm(np.diff(P, axis=0), axis=1).sum())


# ====================================================================== grooming over flow patches
def layer(C, p, n, w=0.02, kinds=MID, t=(0.0, 1.0), u=(0.0, 1.0), jit=(0.1, 0.1), lift=0.004, rise=0.3, drift=0.03, wave=0.0, wf=2.0,
          rows=8, ao=(0.55, 1.0), sway=0.3, over=0.0, droop=0.2, clump=0, pull=0.5, cols=2, bend=0.25, twist=0.15, taper=(0.7, 1.0, 0.9),
          tone=1.0, t01=None, span=(0.0, 1.0), sink=0.004, stag=True, lod=None, ln=None, shape=None, wj=0.25):
    """Scatter n cards over flow patch p. clump>0 gathers neighbours toward shared guides.
    ln: fixed length in t (cards start anywhere in t)."""
    r = C.rng; guides = (np.arange(clump) + r.uniform(0.2, 0.8, clump)) / max(clump, 1) if clump else None
    gph = r.uniform(0, 6.28, max(clump, 1)); gmix = r.random(max(clump, 1)); gend = r.uniform(0, 1, max(clump, 1))
    for i in range(n):
        f = (i + r.uniform(0.1, 0.9)) / n if stag else r.random()
        sp = t[1] - t[0]
        if clump: gi = int(np.argmin(np.abs(guides - f))); ph, mx, ge = gph[gi], lerp(gmix[gi], r.random(), 0.4), lerp(gend[gi], r.random(), 0.5)
        else: ph, mx, ge = r.uniform(0, 6.28), None, r.random()
        if ln:
            L = ln * r.uniform(0.75, 1.25); a = t[0] + ((i * 0.618034 + r.uniform(0, 0.1)) % 1) * max(sp - L * 0.6, 0); b = min(t[1], a + L)
        else: a = t[0] + r.uniform(0, jit[0]) * sp; b = t[1] - ge * jit[1] * sp
        s = np.linspace(0, 1, rows); tt = lerp(a, b, s)
        ff = f + r.uniform(-drift, drift) * s
        if clump: ff = lerp(ff, guides[gi], pull * sstep(0.1, 1.0, s))
        ff = ff + wave * np.sin(tt * wf * 2 * np.pi + ph) * sstep(0, 0.3, s)
        uu = lerp(u[0], u[1], ff if p.closed else np.clip(ff, 0, 1))
        lf = lift * r.uniform(0.6, 1.4)
        off = lf * sstep(0, rise, s) - sink * (1 - sstep(0, rise * 0.6, s))
        P, N = p.at(uu, tt, off)
        if shape is not None: P = shape(P, N, s, f)
        if over:
            P2 = extend(P, over * r.uniform(0.4, 1.3), droop); N = np.vstack([N, np.repeat(N[-1:], len(P2) - len(P), 0)])
            P = resample(P2, rows); N = norm(resample(N, rows))
        C.add(P, N, w * r.uniform(1 - wj, 1 + wj), kinds, ao, sway, t01 or (a, b), tone, mx, lod, cols=cols, bend=bend,
              twist=r.uniform(-twist, twist) * s, taper=taper, span=span)


def dress(C, p, n=60, w=0.022, depth=0.010, kinds=(LONG, MID, ('mid2', 'wisp')), rows=12, fly=8, cols=3, **kw):
    """Three layers over a patch: a dense dark base, a body of clumps, and loose strands on top."""
    base = dict(kw); over = base.pop('over', 0.0); clump = base.pop('clump', max(3, n // 6)); sway = base.pop('sway', 0.3)
    layer(C, p, int(n * 0.4), w * 1.35, kinds[0], lift=depth * 0.25, rows=rows, ao=(0.4, 0.75), sway=sway * 0.4, over=over * 0.6, tone=0.9, cols=cols, **{**base, 'jit': (0.02, min(0.08, base.get('jit', (0, 0.08))[1]))})
    layer(C, p, int(n * 0.4), w, kinds[1], lift=depth * 0.65, rows=rows, ao=(0.5, 0.95), sway=sway * 0.7, over=over, clump=clump, **base)
    k3 = {**base, 'jit': (0.3, 0.15)}
    layer(C, p, int(n * 0.25), w * 0.7, kinds[2], lift=depth, rows=rows, ao=(0.7, 1.0), sway=sway, over=over * 1.3, clump=clump, tone=1.08, lod=0, **k3)
    if fly: layer(C, p, fly, w * 0.6, 'fly', lift=depth * 1.8, rows=max(6, rows - 4), ao=(0.9, 1.0), sway=min(1, sway * 2), over=over * 1.5 + 0.01, lod=0, stag=False, **{**base, 'jit': (0.4, 0.2), 'drift': 0.08})


def flyaways(C, p, n=12, w=0.012, lift=0.015, t=(0.1, 0.9), u=(0, 1), ln=0.4, sway=0.8):
    layer(C, p, n, w, 'fly', t=t, u=u, ln=ln, lift=lift, rows=6, ao=(0.9, 1.0), sway=sway, drift=0.1, wave=0.03, lod=0, stag=False, twist=0.6)


def hairline_fuzz(C, W, n=40, az=(-70, 70), L=0.02, w=0.008, dirn=None, kinds=('edge', 'fine'), lift=0.004, back=4.0, ao=(0.6, 0.9)):
    """Short fine strands that soften the hairline. dirn(az, el, d)->direction in space."""
    r = C.rng
    for i in range(n):
        a = lerp(az[0], az[1], (i + r.random()) / n); e = float(W.line(a)) - back * r.uniform(0.3, 1.2)
        d0 = sdir(a, e); p0 = W.S.c + d0 * W.skull(d0, True)
        g = dirn(a, e, d0) if dirn else A(0, 1, -0.3)
        g = norm(g - d0 * (g @ d0)); s = np.linspace(0, 1, 5)[:, None]; l = L * r.uniform(0.6, 1.3)
        D = norm(p0 + g * l * s - W.S.c); P = W.S.c + D * (W.skull(D, True) + 0.0008 + lift * s[:, 0] ** 1.5)[:, None]
        C.add(P, D, w * r.uniform(0.7, 1.3), kinds, ao, 0.2, (0.0, 0.4), lod=0)


def under_mat(col, col2=None, dark=0.92, **kw):
    """Paint for the solid core beneath the cards."""
    c0 = rgb(col) * dark; c1 = (rgb(col2) if col2 is not None else rgb(col) * 1.2) * dark
    kw.setdefault('depth', 0.16); kw.setdefault('v', 0.14); kw.setdefault('rough', 0.6); kw.setdefault('dens', 0.7)
    return wig_mat(tuple(np.clip(c0, 0, 1)), tuple(np.clip(c1, 0, 1)), **kw)


def shrink(p, d, t0=0.0, t1=1.0):
    """A copy of a patch moved along its normals."""
    return Patch(p.G + p.N * d, p.N, p.closed)


def core(W, G, closed=False, inset=0.006, trim=(0.0, 0.92), **kw):
    """Solid, darker mass under the cards. Returns the outer patch the cards ride on."""
    G = np.asarray(G, float); out = kw.pop('out', None); o = W.S.c if out is None else A(out)
    N = gnorm(G, closed)
    if ((G - o) * N).sum() < 0: N = -N
    R, Cn = G.shape[:2]; Cn = max(6, int(Cn * CORE)); u = (np.arange(Cn) / Cn if closed else np.linspace(0, 1, Cn))[None]; t = np.linspace(trim[0], trim[1], max(5, int(R * CORE)))[:, None]
    ins = inset(u, t) if callable(inset) else inset
    Gi = gsamp(G, u + 0 * t, t + 0 * u, closed) - norm(gsamp(N, u + 0 * t, t + 0 * u, closed)) * np.asarray(ins)[..., None]
    kw.setdefault('sink', (0.004, 0.006)); kw.setdefault('amp', 0.002); kw.setdefault('clumps', 12)
    W.sheet(Gi, closed, out=out, **kw)
    return Patch(G, N, closed)


# ====================================================================== free locks, tails, buns
def lock_cards(C, P, N, w=0.015, n=5, kinds=MID, spread=1.0, thick=0.5, ao=(0.5, 1.0), sway=0.5, pull=0.6, t01=(0.1, 1.0), jit=0.15, **kw):
    """A bundle of cards around one guide, converging toward the tip."""
    r = C.rng; P = np.asarray(P, float); k = len(P); s = np.linspace(0, 1, k)
    T, B, Nn = frames_along(P, np.broadcast_to(np.asarray(N, float), P.shape))
    for i in range(n):
        a = (i / n) * 2 * np.pi + r.uniform(-0.4, 0.4); rad = r.uniform(0.3, 1.0) * spread
        o = (B * math.cos(a) + Nn * math.sin(a) * thick) * (w * rad * (1 - pull * s) * (0.5 + 0.5 * sstep(0, 0.2, s)))[:, None]
        e = max(4, int(round(k * (1 - r.uniform(0, jit)))))
        Q = resample(P[:e] + o[:e], k); up = norm(resample(Nn[:e], k) + 0.5 * norm(o[0] + 1e-9))
        dep = 0.75 + 0.25 * (math.sin(a) * 0.5 + 0.5)
        C.add(Q, up, w * r.uniform(0.6, 0.9), kinds, (ao[0] * dep, ao[1] * dep), sway, t01, vn=resample(Nn[:e], k), twist=r.uniform(-0.5, 0.5), **kw)


def tube_patch(P, rad, up=(0, 0, -1), cols=16, flat=1.0, twist=0.0):
    """Closed flow patch around a path, for tails and rolls."""
    P = np.asarray(P, float); n = len(P); T, B, N = frames_along(P, up); rad = np.broadcast_to(np.asarray(rad, float), (n,))
    a = np.linspace(0, 2 * np.pi, cols, endpoint=False)[None] + twist * np.linspace(0, 1, n)[:, None]
    D = B[:, None] * np.cos(a)[..., None] + N[:, None] * (np.sin(a) * flat)[..., None]
    return Patch(P[:, None] + D * rad[:, None, None], norm(D), True)


def tail_cards(C, path, w=0.03, n=50, taper=0.4, flat=0.85, up=(0, 0, -1), kinds=('dense2', 'mid', 'wisp'), rows=10, cw=None, sway=0.6, wave=0.03):
    """A loose tail of hair. Returns a core mesh."""
    P = resample(np.asarray(path, float), 20); t = np.linspace(0, 1, 20)
    env = w * (0.55 + 0.45 * sstep(0, 0.2, t)) * lerp(1, taper, sstep(0.4, 1, t))
    p = tube_patch(P, env, up, 16, flat)
    cw = cw or w * 0.6
    layer(C, p, n // 2, cw * 1.2, kinds[0], lift=0.0, sink=0.006, rows=rows, ao=(0.4, 0.75), sway=sway * 0.5, jit=(0.05, 0.15), cols=3, tone=0.9)
    layer(C, p, n // 2, cw, kinds[1], lift=w * 0.15, rows=rows, ao=(0.55, 1.0), sway=sway, jit=(0.1, 0.2), clump=7, wave=wave, wf=1.5)
    layer(C, p, n // 4, cw * 0.7, kinds[2], lift=w * 0.3, rows=rows, ao=(0.7, 1.0), sway=min(1, sway * 1.4), jit=(0.3, 0.2), wave=wave * 1.5, lod=0)
    m = sweep(P[:-3:2], np.stack([env[:-3:2] * 0.8, env[:-3:2] * 0.8 * flat], 1), 8, up=up, capn=1); m.fill('seed', 0.3); m.fill('under', 0.3)
    return m


def bun_cards(C, c, axis, r, h=0.8, n=36, turns=0.9, kinds=('dense', 'mid'), cw=None, rows=12):
    """A coiled bun. Returns a core mesh."""
    axis = norm(axis); R = frame(axis); c = A(c); cols = 24
    t = np.linspace(0, 1, 16)[:, None]; a = np.linspace(0, 2 * np.pi, cols, endpoint=False)[None] + t * turns * np.pi
    pol = lerp(2.1, 0.1, t)
    q = np.stack([np.cos(a) * np.sin(pol) * r, np.sin(a) * np.sin(pol) * r, np.cos(pol) * r * h + 0 * a], -1)
    G = c + q @ R.T; p = Patch(G, norm(G - c), True); cw = cw or r * 0.32
    layer(C, p, n // 2, cw * 1.2, kinds[0], lift=0.001, rows=rows, ao=(0.45, 0.85), sway=0.05, jit=(0.1, 0.1), t01=(0.3, 0.8))
    layer(C, p, n // 2, cw, kinds[1], lift=r * 0.08, rows=rows, ao=(0.6, 1.0), sway=0.15, jit=(0.25, 0.15), t01=(0.3, 0.9), clump=6)
    m = grid(c + (G - c) * 0.93, close_u=True); orient_out(m, c); m.fill('t', 0.4); m.fill('seed', 0.5); m.fill('under', 0.2)
    return m


def plait_cards(C, path, w, turns=None, up=(0, 0, -1), taper=0.55, tuft=0.16, per=1):
    """Cards riding the three strands of hair.braid(), plus a loose tuft."""
    from hair import braid
    P = np.asarray(path, float); L = plen(P); turns = turns or max(3, L / (w * 3.0)); n = int(turns * 10)
    body = resample(P, 200); Lb = int(200 * (1 - tuft)); Q = resample(body[:Lb], n)
    T, B, N = frames_along(Q, up); t = np.linspace(0, 1, n); ww = w * lerp(1, taper, t)
    for s in range(3):
        ph = t * turns * 2 * np.pi + s * 2 * np.pi / 3
        Cc = Q + B * (np.sin(ph) * ww * 0.55)[:, None] + N * (np.sin(2 * ph) * ww * 0.22)[:, None]
        rr = ww * 0.48 * (1 + 0.12 * np.cos(2 * ph))
        for i0 in range(0, n - 6, 8):
            idx = np.arange(i0, min(n, i0 + 13), 2)
            for j in range(per):
                o = norm((Cc[idx] - Q[idx]) + N[idx] * ww[idx, None] * 0.4 + B[idx] * ww[idx, None] * (j - (per - 1) / 2) * 0.6)
                C.add(Cc[idx] + o * rr[idx, None] * 1.0, o, rr[idx] * 0.95, ('mid', 'mid2'), (0.75, 1.0), 0.1, (0.4, 0.8), taper=(0.6, 1, 0.7), span=(0.2, 0.75))
    if tuft > 0:
        E = resample(body[Lb - 6:], 8); tt = np.linspace(0, 1, 8)[:, None]
        for i in range(10):
            a = i / 10 * 2 * np.pi + C.rng.uniform(-0.2, 0.2); o = B[-1] * math.cos(a) + N[-1] * math.sin(a)
            C.add(E + o * ww[-1] * (0.5 + tt * C.rng.uniform(0.5, 1.3)), o, ww[-1] * 0.55, ('tuft', 'tuft2', 'fine'), (0.5, 1.0), 0.8, (0.6, 1.0))
    # a few strays
    for i in range(8):
        i0 = C.rng.integers(0, n - 12); idx = np.arange(i0, i0 + 12, 2); a = C.rng.uniform(0, 6.28); o = B[idx] * math.cos(a) + N[idx] * math.sin(a)
        C.add(Q[idx] + o * ww[idx, None] * (1.0 + 0.5 * np.linspace(0, 1, 6))[:, None], o, w * 0.4, 'fly', (0.9, 1), 0.6, lod=0)
    import hair
    hair.BRAID_SEG = 6
    try: b = braid(P, w * 0.97, n=int(turns * 7), turns=turns, up=up, taper=taper, tuft=tuft, seg=6)
    finally: hair.BRAID_SEG = 4
    b.fill('under', 0.0); return b


# ====================================================================== wearing
def wear(c, lk, core_mesh, cards, col, col2=None, hang_=None, name='hair', group='groom', shine=1.0, tone=0.7, shadow=False, mat=None, **kw):
    """Put a groom on a look: solid core (may be None) and strand cards, both in head space."""
    from styles import hair_do
    from wardrobe import to_world
    from hair import groom_merge
    cm = cards.mesh() if isinstance(cards, Cards) else cards
    mat = mat or under_mat(col, col2, **kw)
    if core_mesh is None: core_mesh = Mesh(np.zeros((3, 3)) + [[0, 0, 0], [1e-3, 0, 0], [0, 1e-3, 0]], [[0, 1, 2]]).normals(); empty = True
    else: empty = False; core_mesh = groom_merge([core_mesh]) if 'duv' not in core_mesh.a else core_mesh
    n0 = len(lk.items); H = hair_do(c, lk, core_mesh, cm, mat, STRAND, hang_, name)
    new = lk.items[n0:]; del lk.items[n0:]
    for g, m, mo in new:
        if g == 'body:cards': lk.items.append((group, m, mo)); m.meta['nohelp'] = True
        elif not empty: lk.items.append((g, m, mo))
    lk.__dict__.setdefault('gex', {})[group] = dict(shine=shine, tone=tone, **({'shadow': True} if shadow else {}))
    return H


def wear_tail(c, lk, path, core_mesh, cards, col, col2=None, kind='braid', name='tail', ties=(), tiemat=None, segs=4, group='groom', mat=None, **kw):
    from wardrobe import to_world, dangle, bind_to
    from hair import groom_merge
    pts = c.fp.W(resample(np.asarray(path, float), segs + 1)); m = to_world(c.fp, groom_merge([core_mesh]))
    dangle(c, m, pts, 'head', kind, name, col=0, rad=0.03, **kw); lk.add(m, mat or under_mat(col, col2, dark=0.85), name=name)
    cm = cards.mesh() if isinstance(cards, Cards) else cards
    if cm is not None:
        lk.add(bind_to(c, to_world(c.fp, cm), m), STRAND, group=group, name=name); lk.__dict__.setdefault('gex', {}).setdefault(group, dict(shine=1.0, tone=0.7))
    for t in ties: lk.add(bind_to(c, to_world(c.fp, t), m), tiemat, name='tie')
    return m


def on_face(fp, core_mesh, cards, col, col2=None, **kw):
    """Attach a groom straight to a FaceParts, for previews."""
    from hair import groom_merge
    if core_mesh is not None:
        m = groom_merge([core_mesh]); m.meta['keep'] = True; fp.add(m, under_mat(col, col2, **kw))
    cm = cards.mesh() if isinstance(cards, Cards) else cards
    if cm is not None: cm.meta['group'] = 'groom'; fp.add(cm, STRAND); fp.ex['groom'] = dict(shine=1.0, tone=0.7)
    return fp


# ====================================================================== flow fields
def flow(W, guides, cols=24, rows=20, onto=None, out=None):
    """Patch through hand-placed guide paths. onto(G)->G may press it onto a surface."""
    G = across([np.asarray(g, float) for g in guides], cols, rows)
    if onto is not None: G = onto(G)
    N = gnorm(G); o = W.S.c if out is None else A(out)
    if ((G - o) * N).sum() < 0: N = -N
    return Patch(G, N, False)


def grow(W, roots, dirs, L, n=12, field=None, grav=0.3, stiff=1.0, gap=0.006, avoid=(), lift=None, hug=0.0):
    """Grow many guides at once. roots, dirs: (m, 3). L: lengths. field(P, t)->desired direction.
    hug pulls guides back toward the scalp at distance `gap`."""
    P = np.array(roots, float); d = norm(np.array(dirs, float)); m = len(P); L = np.broadcast_to(np.asarray(L, float), (m,))
    st = (L / (n - 1))[:, None]; out = [P.copy()]; cl = [W.fp.h.clay, *avoid]
    gp = gap if callable(gap) else (lambda t: gap)
    for i in range(1, n):
        t = i / (n - 1)
        want = A(0, -1, 0) * grav + (field(P, t) if field else 0)
        d = norm(d * stiff + want)
        Q = P + d * st; g = gp(t)
        for c in cl: Q = push_out(c, Q, g, 3)
        if hug:
            c = cl[0]; dist = c.d(Q) - g; Q = Q - c.n(Q, 0.002) * (np.maximum(dist, 0) * hug)[:, None]
        Q = P + norm(Q - P) * st; d = norm(Q - P); P = Q; out.append(P.copy())
    return np.stack(out, 1)


def scalp_roots(W, n, az=(-180, 180), margin=2.0, top=88, rng=None, pw=1.0):
    """Evenly scattered root directions over the scalp."""
    rng = rng or W.rng; out = []
    i = np.arange(n * 3) + 0.5; u = (i * 0.618034) % 1; v = (i * 0.7548777) % 1
    a = lerp(az[0], az[1], u) + rng.uniform(-3, 3, len(i)); e0 = W.line(a) + margin
    # uniform in area
    s0, s1 = np.sin(np.radians(e0)), math.sin(math.radians(top)); e = np.degrees(np.arcsin(lerp(s0, s1, v ** pw)))
    return a[:n], e[:n]


def fields(fn, *a, inset=0.006, trim=(0.0, 0.95), solid=True, ck=None, **kw):
    """Run one of the hairdos generators for its flow alone. Returns (result, patches)."""
    import hairdos
    got = []
    def grab(W, G, closed, out, t01):
        if solid:
            hairdos.RAW = None
            try: p = core(W, G, closed, inset, trim, **{'out': out, 't01': t01, **(ck or {})})
            finally: hairdos.RAW = grab
        else:
            N = gnorm(G, closed); o = W.S.c if out is None else A(out); p = Patch(G, -N if ((G - o) * N).sum() < 0 else N, closed)
        got.append(p); return p
    hairdos.RAW = grab
    try: res = fn(*a, **kw)
    finally: hairdos.RAW = None
    return res, got


def solid(W):
    ms = W.shells + W.locks + W.extra
    return merge(ms) if ms else None


# ====================================================================== shaped locks
def shell_card(P, N, w, th, kind='dense', col=(0.3, 0.2, 0.1), ao=1.0, sway=0.0, gloss=0.6, cols=5, arc=1.0, round_=0.6, seed=0.5, flip=False, span=(0.0, 1.0), lod=1, edge=0.8):
    """An arched card: the rounded back of a lock. w, th: half width and height. Shading rounds over the arch
    and darkens toward its edges."""
    P = np.asarray(P, float); n = len(P); t = np.linspace(0, 1, n)
    N = np.broadcast_to(np.asarray(N, float), P.shape); T, B, Nn = frames_along(P, N)
    W = np.broadcast_to(np.asarray(w, float), (n,))[:, None, None]; H = np.broadcast_to(np.asarray(th, float), (n,))[:, None, None]
    x = np.linspace(-1, 1, cols); a = (x * arc * np.pi / 2)[None, :, None]
    sx, sy = np.sin(a), np.cos(a)
    G = P[:, None] + B[:, None] * W * sx + Nn[:, None] * H * (sy - 1)
    nr = norm(B[:, None] * sx * (H + 1e-5) + Nn[:, None] * sy * (W + 1e-5))
    vn = norm(lerp(np.broadcast_to(Nn[:, None], nr.shape), nr, round_))
    x0, y0, x1, y1 = tile(kind, flip); v = lerp(span[0], span[1], t)
    uv = np.stack(np.broadcast_arrays(lerp(x0, x1, (x + 1) / 2)[None], lerp(y0, y1, v)[:, None]), -1)
    m = grid(G, uv=uv)
    rep = lambda q: np.repeat(np.broadcast_to(np.asarray(q, float), (n,)), cols)
    m.a['kuv'] = m.a.pop('uv'); g = m.a.pop('g'); m.a['duv'] = np.stack([g[:, 0], rep(v)], 1); m.meta.pop('grid', None)
    m.n = vn.reshape(-1, 3)
    c = np.broadcast_to(rgb(col) if isinstance(col, str) else np.asarray(col, float), P.shape)
    m.a['aux'] = np.hstack([np.repeat(c, cols, 0), np.full((n * cols, 1), gloss)])
    m.a['ao'] = rep(ao) * np.tile(lerp(1.0, edge, np.abs(x) ** 2), n); m.a['p1'] = rep(sway); m.a['t'] = rep(t)
    m.fill('emit', seed); m.fill('lodk', float(lod))
    return m


def tuft(C, P, N, w, th=None, prof=((0, 0.5), (0.25, 1.0), (0.7, 0.9), (1, 0.3)), kind=('dense', 'dense2'), top=('mid', 'mid2'), subs=2, ao=(0.55, 1.0), sway=0.3,
         t01=(0.0, 1.0), tone=1.0, mix=None, span=(0.0, 1.0), cols=4, arc=0.85, round_=0.45, lod=1, edge=0.82, sub_w=0.6, loose=1.0, core=None):
    """One coherent lock of hair: a rounded body with a few finer clumps riding on it."""
    r = C.rng; P = np.asarray(P, float); n = len(P); t = np.linspace(0, 1, n)
    N = np.broadcast_to(np.asarray(N, float), P.shape)
    k = pchip(list(prof), t) if prof is not None else np.ones(n)
    W = np.broadcast_to(np.asarray(w, float), (n,)) * k; H = (W * 0.35 if th is None else np.broadcast_to(np.asarray(th, float), (n,)) * k)
    mix = r.random() ** 1.3 * 0.9 if mix is None else mix
    tt = lerp(t01[0], t01[1], t); col = C.colour(tt, mix, tone)
    A_ = lerp(ao[0], ao[1], sstep(0, 0.5, t)) if np.ndim(ao) == 1 and len(ao) == 2 else np.broadcast_to(ao, (n,))
    S_ = sway * t ** 1.5 if np.isscalar(sway) else sway
    C.k += 1
    C.ms.append(shell_card(P, N, W, H, C.pick(kind), col, A_, S_, C.gloss, cols, arc, round_, r.random(), r.random() < 0.5, span, lod, edge))
    T, B, Nn = frames_along(P, N)
    for i in range(subs):
        a = (lerp(-0.7, 0.7, (i + r.uniform(0.2, 0.8)) / subs)) * arc * np.pi / 2
        i0 = int(r.uniform(0, 0.3) * n); i1 = n - int(r.uniform(0, 0.12) * n); sl = slice(i0, max(i1, i0 + 3))
        aa = a + r.uniform(-0.25, 0.25) * loose * t
        o = B * (W * np.sin(aa))[:, None] + Nn * (H * (np.cos(aa) - 1) + 0.0012 + 0.002 * loose * t)[:, None]
        nn = norm(lerp(Nn, norm(B * np.sin(aa)[:, None] * 0.6 + Nn * np.cos(aa)[:, None]), round_))
        m = len(P[sl]); s = np.linspace(0, 1, m)
        C.ms.append(ribbon((P + o)[sl], nn[sl], np.maximum(W[sl] * sub_w, 0.002), C.pick(top), C.colour(tt[sl], np.clip(mix + r.uniform(-0.2, 0.5), 0, 1), tone * 1.04),
                           np.minimum(1, A_[sl] * 1.05), S_[sl] * 1.2 if np.ndim(S_) else S_, C.gloss, 2, 0.2, 0.0, r.random(), r.random() < 0.5, (span[0], min(1, span[1] + 0.1)), 0, nn[sl], (0.6, 1.0, 0.8)))
    if core is not None:
        from hair import lock
        e = max(3, int(n * 0.85)); m = lock((P - Nn * H[:, None] * 0.8)[:e], W[:e] * 0.8, H[:e] * 0.7, up=Nn[:e], seg=6, prof=lambda q: np.ones_like(q), seed=r.random())
        m.fill('under', 0.3); core.append(m)


def comb(C, p, n, w=None, depth=0.008, t=(0.0, 1.0), u=(0.0, 1.0), jit=(0.05, 0.08), rows=10, ln=None, wave=0.0, wf=1.5, drift=0.02, over=0.0, droop=0.2,
         overlap=1.5, rise=0.25, sink=0.006, shape=None, lay=None, stagger=0.5, fit=0.0, **kw):
    """Lay n locks side by side over a flow patch. ln: fixed length in t, for shingled short hair.
    fit: narrow locks where the flow converges, to this many times the local spacing."""
    r = C.rng; ph0 = r.uniform(0, 6.28)
    if w is None:
        a, _ = p.at(np.full(5, u[0]), np.linspace(0.2, 0.8, 5)); b, _ = p.at(np.full(5, u[1] if not p.closed else u[0] + (u[1] - u[0]) / n), np.linspace(0.2, 0.8, 5))
        w = float(np.linalg.norm(a - b, axis=1).mean()) / (1 if p.closed else n) * 0.5 * overlap
    for i in range(n):
        f = (i + 0.5 + r.uniform(-0.25, 0.25)) / n; sp = t[1] - t[0]
        if ln:
            L = ln * r.uniform(0.8, 1.2); a = t[0] + ((i * 0.618034 + r.uniform(0, 0.08)) % 1) * max(sp - L * 0.7, 0); b = min(t[1], a + L)
            f = (i * 0.7548777 + r.uniform(0, 0.05)) % 1
        else: a = t[0] + r.uniform(0, jit[0]) * sp; b = t[1] - r.uniform(0, jit[1]) * sp
        s = np.linspace(0, 1, rows); tt = lerp(a, b, s)
        # neighbours share most of their wave, so locks flow together
        ph = ph0 + f * 5 + r.uniform(-0.6, 0.6)
        ff = f + r.uniform(-drift, drift) * s + wave * np.sin(tt * wf * 2 * np.pi + ph) * sstep(0, 0.3, s)
        uu = lerp(u[0], u[1], ff if p.closed else np.clip(ff, 0, 1))
        lf = depth * (0.7 + 0.6 * ((i % 2) * stagger + r.random() * (1 - stagger)))
        off = lf * sstep(0, rise, s) - sink * (1 - sstep(0, rise * 0.7, s))
        if lay is not None: off = off * lay(s)
        P, N = p.at(uu, tt, off)
        if shape is not None: P = shape(P, N, s, f)
        if over:
            P2 = extend(P, over * r.uniform(0.5, 1.3), droop); N = norm(resample(np.vstack([N, np.repeat(N[-1:], len(P2) - len(P), 0)]), rows)); P = resample(P2, rows)
        o = dict(kw); o.setdefault('t01', (a, b))
        ww = w * r.uniform(0.85, 1.2)
        if fit:
            du = (u[1] - u[0]) / n; lo_, hi_ = (uu - du, uu + du) if p.closed else (np.clip(uu - du, 0, 1), np.clip(uu + du, 0, 1))
            A0, _ = p.at(lo_, tt); A1, _ = p.at(hi_, tt); X = (A1 - A0) / np.maximum(hi_ - lo_, 1e-6)[:, None] * du
            Tg = norm(np.gradient(P, axis=0)); X = X - Tg * (X * Tg).sum(1, keepdims=True)
            sp_ = np.convolve(np.pad(np.linalg.norm(X, axis=1), 2, mode='edge'), np.ones(5) / 5, 'valid')
            ww = np.clip(sp_ * 0.5 * fit * ww / w, w * 0.3, ww)
        tuft(C, P, N, ww, **o)


def strays(C, p, n=10, w=0.008, lift=0.012, t=(0.1, 0.95), u=(0, 1), ln=0.5, sway=0.8, kinds=('fly', 'wisp')):
    layer(C, p, n, w, kinds, t=t, u=u, ln=ln, lift=lift, rows=6, ao=(0.85, 1.0), sway=sway, drift=0.06, wave=0.02, lod=0, stag=False, twist=0.4)


# ====================================================================== hand-guided styles
def at_cyl(W, az, y, rad):
    """Point around the head's vertical axis."""
    a = np.radians(az); return np.stack(np.broadcast_arrays(np.sin(a) * rad, y, W.S.c[2] + np.cos(a) * rad), -1)


def styled(W, guides, cols=24, rows=22, inset=0.006, gap=0.006, out=None, lip=0.0, sidelip=(0.0, 0.0), root=0.10, smooth=2, t01=(0.0, 0.9), trim=(0.0, 1.0), solid_=True, avoid=(), clumps=8, amp=0.002):
    """A flow patch through hand-placed guides (each a list of 3D keys), with a solid core beneath."""
    from body import ring_fix
    G = across([curve(np.asarray(g, float), rows) for g in guides], cols, rows)
    t = np.linspace(0, 1, rows)[:, None] + np.zeros((1, cols))
    cl = [W.fp.h.clay, *avoid]
    for _ in range(3):
        Q = G.reshape(-1, 3)
        for c in cl: Q = push_out(c, Q, np.where(t.ravel() > root, gap, -0.02), 3)
        G = ring_fix(Q.reshape(G.shape), smooth, False)
    o = W.S.c + A(0, -0.03, 0) if out is None else A(out)
    if not solid_:
        N = gnorm(G); return Patch(G, -N if ((G - o) * N).sum() < 0 else N, False)
    return core(W, G, False, lambda u, t: inset * sstep(0.0, 0.15, t), trim, out=o, t01=t01, sidelip=sidelip, lip=lip, clumps=clumps, amp=amp, sink=(0.003, 0.004))


def edge_roll(C, p, side=0, n=3, w=0.014, depth=0.016, t=(0.03, 0.97), rows=10, **kw):
    """Locks wrapped round the open edge of a patch, so the fall has thickness and a clean outline."""
    u0, u1 = (0.0, 0.1) if side == 0 else (1.0, 0.9)
    for i in range(n):
        q = (i + 0.3) / n; a = q * math.pi * 0.75
        s = np.linspace(t[0], t[1], rows); P, N = p.at(np.full(rows, u0), s); P1, _ = p.at(np.full(rows, u1), s); o = norm(P - P1)
        env = np.sin(np.pi * np.clip((s - t[0]) / (t[1] - t[0]), 0, 1)) ** 0.5; d = depth * 0.5 * env
        rad = norm(N * math.cos(a) + o * math.sin(a))
        Q = P - N * d[:, None] + rad * (d + 0.003)[:, None]
        tuft(C, Q, norm(rad + N * 0.3), w * (0.4 + 0.6 * env), **{'ao': (0.6 - 0.2 * q, 0.95 - 0.3 * q), 'tone': 1 - 0.12 * q, 'subs': 1, 'prof': ((0, 0.6), (0.3, 1), (1, 0.5)), 't01': (s[0], s[-1]), **kw})
