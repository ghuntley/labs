"""Hairstyle and beard definitions. Coordinates are head-local reference metres (see groom.Head)."""
import numpy as np
from .geo import *
from .groom import Groom, grow, clump, outward, DOWN, TAU

STYLES = {}


def style(name, body='m'):
    def deco(f): STYLES[name] = (f, body); return f
    return deco


def V(x, y, z): return np.array([x, y, z], float)
def tile(v, n): return np.tile(np.asarray(v, float), (n, 1))
def topness(q): return ss(0.02, 0.08, q[:, 1])


def scalp(gr, **kw):
    H = gr.H
    if 'scalp' in gr.F.masks and not kw:
        f = H.mask_field('scalp'); return lambda P: _at(H, f, P)
    return lambda P: H.scalp_field(P, **kw)


def _at(H, f, P):
    ti, bw, d = H.S.closest(P); return H.S.interp(f, ti, bw) - np.maximum(d - 0.01, 0)


def radial(q, c): return norm(q - np.asarray(c))


# ------------------------------------------------------------------ short styles
def short(F, id, length=0.06, side=0.025, vol=0.012, flow=None, n=700, seed=1, line=None, messy=0.12, clumpk=0.35, lift=0.5, tiles=('short', 'short2'), **kw):
    gr = Groom(F, id, seed=seed); H, rng = gr.H, gr.rng
    field = scalp(gr, **(line or {}))
    whorl = V(0.01, 0.09, -0.05)
    def default(q, N, s):
        r = radial(q, whorl); t = topness(q)[:, None]
        return norm(lerp(r * [1, 0.3, 1] + DOWN * 1.2, r + V(0.25, 0, 0.6), t))
    flow = flow or default
    L = lambda q: lerp(side, length, topness(q)) * (1 + 0.2 * ss(0.0, 0.08, q[:, 2]) * topness(q))
    volf = lambda q: lerp(vol * 0.35, vol, topness(q))
    gr.cap(field, lambda q, f: volf(q) * 0.35, flow, soft=0.012, shade=0.45)
    for layer, cnt, wk, tl, keep in ((0.2, n // 2, 0.022, ('shortd',), 1.0), (0.6, n, 0.016, tiles, 0.6), (1.0, n // 3, 0.013, ('shortw', 'short2'), 0.2)):
        P, N, f = gr.roots(cnt, field, lo=0.004)
        q = H.loc(P); l = L(q) * rng.uniform(0.8, 1.2, len(P)) * lerp(0.6, 1, ss(0, 0.02, f))
        v0 = volf(q) * (0.4 + 0.7 * layer)
        paths = grow(H, P, N, flow, l, K=6, rng=rng, lift=lift, vol=lambda s, q, v0=v0: v0 * (0.5 + 0.6 * np.sin(min(s * 1.2, 1) * np.pi * 0.8)), stiff=0.55, jitter=messy, hug=0.25, grav=0.15)
        paths = clump(paths, max(8, cnt // 5), clumpk, rng)
        gr.add(paths, wk, tl, layer=layer, taper=0.5, keep=keep, twist=0.25)
    # soft hairline
    P, N, f = gr.roots(160, field, lo=-0.002, hi=0.008)
    paths = grow(H, P, N, flow, L(H.loc(P)) * 0.5, K=4, rng=rng, lift=0.3, vol=0.003, jitter=0.2, hug=0.3)
    gr.add(paths, 0.012, 'edge', layer=0.8, alpha=0.7, keep=0.1)
    return gr


@style('crop')
def crop(F): return short(F, 'crop', 0.065, 0.022, 0.013)


@style('crop_messy')
def crop_messy(F): return short(F, 'crop_messy', 0.08, 0.035, 0.018, messy=0.3, clumpk=0.6, lift=0.8, seed=4)


# ------------------------------------------------------------------ long styles
def long(F, id, floor=-0.36, part=0.0, vol=0.012, n=520, wave=0.0, wfreq=2.5, seed=2, front=0.25, tiles=('lock', 'lock2'), length=0.6, K=16, tuck=0.0, **kw):
    """Hanging hair from a parting at x = part. floor: head-local height of the tips. front: share falling before the shoulders."""
    gr = Groom(F, id, seed=seed); H, rng = gr.H, gr.rng
    field = scalp(gr)
    def flow(q, N, s):
        sd = np.sign(q[:, 0] - part + 1e-6)
        back = ss(0.0, -0.06, q[:, 2])[:, None]
        side = np.stack([sd * 1.0, -0.5 - s + 0 * sd, -0.35 + 0 * sd], 1)
        rear = np.stack([q[:, 0] * 6, -1 + 0 * sd, -0.5 + 0 * sd], 1)
        return norm(lerp(side, rear, back))
    gr.cap(field, vol * 0.4, flow, soft=0.01, shade=0.4)
    for layer, cnt, wk, tl, keep in ((0.15, n // 3, 0.045, ('dense',), 1.0), (0.55, n // 2, 0.032, tiles, 0.6), (1.0, n // 4, 0.024, (tiles[-1], 'wisp'), 0.3)):
        P, N, f = gr.roots(cnt, field, lo=0.003)
        q = H.loc(P)
        v0 = vol * (0.3 + 1.2 * layer) * rng.uniform(0.8, 1.2, len(P))
        # hair from the temples may fall in front of the shoulders
        fwd = (q[:, 2] > 0.03) & (rng.random(len(P)) < front * 2)
        def push(p, s, fwd=fwd):
            qq = H.loc(p); m = ss(-0.10, -0.2, qq[:, 1])
            dz = np.where(fwd, 0.004, -0.003) * m * H.k
            # keep the face clear
            face = ss(0.075, 0.05, np.abs(qq[:, 0])) * ss(0.03, 0.07, qq[:, 2]) * ss(0.06, 0.02, qq[:, 1])
            return p + np.stack([np.sign(qq[:, 0] - part) * face * 0.006 * H.k, 0 * dz, dz], 1)
        ph = (H.az(q) * 3) + rng.normal(0, 0.4, len(P))
        paths = grow(H, P, N, flow, length * rng.uniform(0.95, 1.1, len(P)), K=K, rng=rng, lift=0.25, stiff=0.6, jitter=0.06,
                     vol=lambda s, q, v0=v0: v0 * ss(0, 0.08, s) + 0.012 * ss(-0.08, -0.2, q[:, 1]) * (0.5 + layer),
                     grav=lambda q, s: 0.3 + 2.5 * ss(0.02, -0.06, q[:, 1]) + s, hug=lambda q, s: 0.3 * ss(-0.06, 0.0, q[:, 1]),
                     wave=wave, wfreq=wfreq, phase=ph, push=push, floor=H.wld([0, floor, 0])[1] + rng.normal(0, 0.015, len(P)) * H.k, sub=3)
        paths = clump(paths, max(10, cnt // 4), 0.3, rng, 2.0)
        paths = H.sdf.push(paths, 0.004)
        gr.add(paths, wk, tl, layer=layer, taper=0.45, keep=keep, twist=0.3, root=0.6)
    P, N, f = gr.roots(30, field, lo=0.01)
    paths = grow(H, P, N, flow, 0.15, K=8, rng=rng, lift=0.6, vol=vol * 2.2, grav=1.0, jitter=0.3, stiff=0.7)
    gr.add(paths, 0.02, 'fly', layer=1.0, alpha=0.6, keep=0.0)
    gr.chains('hair', cols=10, rows=6)
    return gr


@style('long_wavy', 'f')
def long_wavy(F): return long(F, 'long_wavy', -0.38, part=0.02, wave=0.35, wfreq=2.2, tiles=('wave', 'wave2'), n=560)


@style('long_straight', 'f')
def long_straight(F): return long(F, 'long_straight', -0.40)


# ------------------------------------------------------------------ beards
def beard(F, id, length=0.018, vol=0.008, n=600, seed=3, cheek=0.0, **kw):
    gr = Groom(F, id, 'beard', seed); H, rng = gr.H, gr.rng; Q = H.q
    if 'beard' in F.masks and F.masks['beard'].max() > 0.5:
        f = np.maximum(H.mask_field('beard'), H.mask_field('moustache')); field = lambda P: _at(H, f, P)
    else: field = lambda P: H.beard_field(H.loc(P), cheek=cheek)
    mo = Q['mouth']
    def flow(q, N, s):
        sd = np.sign(q[:, 0] + 1e-6); mus = (ss(mo[1] - 0.005, mo[1] + 0.005, q[:, 1]) * ss(0.04, 0.025, np.abs(q[:, 0])))[:, None]
        return norm(lerp(np.stack([sd * 0.1, -1 + 0 * sd, 0.25 + 0 * sd], 1), np.stack([sd * 0.8, -1 + 0 * sd, 0.2 + 0 * sd], 1), mus))
    L = lambda q: length * lerp(1.3, 0.7, ss(mo[1] - 0.02, mo[1] + 0.05, q[:, 1]))
    gr.cap(field, vol * 0.3, flow, soft=0.012, edge=0.006, shade=0.5, alpha=0.85)
    for layer, cnt, wk, tl, keep in ((0.3, n // 2, 0.014, ('beard',), 1.0), (0.9, n, 0.011, ('beard', 'beard2'), 0.5)):
        P, N, f = gr.roots(cnt, field, lo=0.0)
        q = H.loc(P); e = lerp(0.5, 1, ss(0, 0.012, f))
        paths = grow(H, P, N, flow, L(q) * e * rng.uniform(0.7, 1.3, len(P)), K=4, rng=rng, lift=0.7, vol=vol * (0.4 + 0.7 * layer) * e, stiff=0.5, jitter=0.25, grav=0.4, hug=0.2)
        gr.add(paths, wk, tl, layer=layer, taper=0.5, keep=keep, twist=0.4)
    P, N, f = gr.roots(200, field, lo=-0.006, hi=0.006)
    paths = grow(H, P, N, flow, 0.012, K=3, rng=rng, lift=0.3, vol=0.0015, jitter=0.2, hug=0.5)
    gr.add(paths, 0.014, 'stubble', layer=1.0, alpha=0.8, keep=0.1, taper=0.2)
    return gr


@style('beard_short')
def beard_short(F): return beard(F, 'beard_short')
