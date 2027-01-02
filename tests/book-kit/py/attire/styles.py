"""Hairstyle and beard definitions. Coordinates are head-local reference metres (see groom.Head):
origin near the skull centre, +y up, +z forward, +x to the wearer's left."""
import numpy as np
from scipy import ndimage
from .geo import *
from .mesh import resample
from .groom import Groom, head_of, grow, lay, groups, outward, DOWN, TAU

STYLES = {}


def style(name, body='m'):
    def deco(f): STYLES[name] = (f, body); return f
    return deco


def V3(x, y, z): return np.stack(np.broadcast_arrays(x, y, z), -1).astype(float)
def az(q): return np.arctan2(np.abs(q[..., 0]), q[..., 2])
def top(q, a=0.03, b=0.085): return ss(a, b, q[..., 1])
def front(q, a=-0.02, b=0.08): return ss(a, b, q[..., 2])
def ramp(e, d=0.02): return ss(-0.002, d, e) ** 0.8
def blob(q, c, r): return np.exp(-(((q - np.asarray(c)) / np.asarray(r)) ** 2).sum(-1))
def lump(q, amt, f=25, seed=0): return np.maximum(0.3, 1 + (fbm3(q.reshape(-1, 3), f, 2, seed).reshape(q.shape[:-1]) - 0.5) * amt * 2.2)


def scalp(gr, **kw):
    """Signed field of the rooted scalp: the body's own mask when it has one, shifted by `kw`."""
    H = gr.H
    if 'scalp' in gr.F.masks:
        f = H.mask_field('scalp')
        if kw:
            q = H.loc(gr.F.V); f = f + H.hairline(q, **kw) - H.hairline(q)
        return lambda P: H.at(f, P)[0]
    return lambda P: H.scalp_field(P, **kw)


def comb(topf, side=(-0.8, -0.6), backf=None, a=0.025, b=0.075, whorl=(0.008, 0.09, -0.05)):
    """Flow over the head: topf(x, y, z) on top, (down, back) on the sides, down at the back."""
    def flow(q, N, s=0.0):
        x, y, z = q[..., 0], q[..., 1], q[..., 2]
        sd = V3(x * 3, side[0], side[1])
        bk = backf(x, y, z) if backf else V3(x * 4, -1.0, -0.3)
        d = lerp(norm(sd), norm(bk), ss(1.7, 2.4, az(q))[..., None])
        d = lerp(norm(d), norm(topf(x, y, z)), top(q, a, b)[..., None])
        if whorl is not None:
            r = q - np.asarray(whorl); k = 0.4 * np.exp(-(np.linalg.norm(r, axis=-1) / 0.03) ** 2)[..., None]
            d = lerp(norm(d), norm(r + np.cross(N, r) * 0.4), k)
        return norm(d)
    return flow


def gather(paths, g, amt, power=1.4, spread=0.35):
    """Pull each strand toward the first of its group."""
    lead = np.unique(g, return_index=True)[1][g]
    t = (np.linspace(0, 1, paths.shape[1]) ** power * amt)[None, :, None]
    return lerp(paths, paths[lead] + (paths[:, :1] - paths[lead][:, :1]) * spread, t)


# ------------------------------------------------------------------ sculpted short styles
def sculpt(F, id, thick, flow, length, n=900, seed=1, line=None, over=0.008, jitter=0.1, clumps=160, clumpk=0.4, wave=0.0, tiles=('short', 'short2'),
           width=0.016, K=6, shell=0.55, soft=0.014, fly=40, lift=1.0, where=None, kind='hair', field=None, dense='shortd', wisp='shortw', edge=140, wref=0.05, cap_a=1.0, rise=0.25):
    """Hair combed inside a volume. thick(q, e) and length(q, e) in reference metres; e is the distance inside the hairline."""
    gr = Groom(F, id, kind, seed); H, rng = gr.H, gr.rng
    field = field or scalp(gr, **(line or {}))
    lowk = (lambda q: ss(0.0, -0.06, q[..., 1])) if kind == 'hair' else (lambda q: 0 * q[..., 1])
    gr.cap(field, lambda q, f: thick(q, f) * shell, flow, soft=soft, shade=0.6, edge=0.008 if kind == 'hair' else 0.005, out=0.5,
           alpha=lambda q, f: cap_a * (1 - 0.6 * lowk(q) * (1 - ss(0.0, 0.03, f))))
    overf = over if callable(over) else (lambda q: over)
    for layer, cnt, wk, tl, keep in ((0.25, n // 3, 1.5, (dense,), 1.0), (0.65, n // 2, 1.0, tiles, 0.6), (1.0, n // 3, 0.85, (tiles[-1], wisp), 0.3)):
        P, N, f = gr.roots(cnt, field, lo=0.003, where=where)
        if not len(P): continue
        q = H.loc(P); g = groups(P, max(6, clumps * cnt // n), rng); ng = g.max() + 1
        gl = rng.uniform(0.8, 1.2, ng)[g]; gb = rng.normal(0, jitter * 1.5, ng)[g]; gid = rng.random(ng)[g]; gp = rng.uniform(0, TAU, ng)[g]
        L = length(q, f) * gl * rng.uniform(0.9, 1.1, len(P))
        rag = rng.uniform(0.3, 1.3, len(P))
        stop = lambda p, s: field(p) < -overf(H.loc(p)) * rag
        hk = (0.45 + 0.65 * layer) * rng.uniform(0.85, 1.15, ng)[g][:, None] * lift
        height = lambda qq, t: thick(qq, field(qq)) * hk * (0.3 + 0.7 * ss(0, 0.4, t)) * (1 + rise * t) + 0.0008
        paths = lay(H, P, flow, L, height, K=K, rng=rng, jitter=jitter * 0.6, bias=gb, stop=stop, wave=wave, phase=gp + rng.normal(0, 0.3, len(P)))
        if clumpk: paths = gather(paths, g, clumpk)
        w = width * wk * np.clip(L / wref, 0.6, 1.3)
        al = 1 - 0.5 * lowk(q) * (1 - ss(0.0, 0.025, f))
        gr.add(paths, w, tl, layer=layer, taper=0.55, keep=keep, twist=0.3, root=0.8, alpha=al, rnd=np.clip(gid * 0.7 + rng.random(len(P)) * 0.3, 0, 1), jitter=0.5)
    if edge:
        P, N, f = gr.roots(edge, field, lo=-0.003, hi=0.01)
        paths = lay(H, P, flow, rng.uniform(0.012, 0.022, len(P)), lambda qq, t: 0.0008 + 0.0015 * t, K=3, rng=rng, jitter=0.2)
        gr.add(paths, 0.013, 'edge' if kind == 'hair' else 'stubble', layer=0.8, alpha=0.6, keep=0.1, taper=0.3)
    if fly:
        P, N, f = gr.roots(fly, field, lo=0.015, where=lambda q, f: top(q, 0.0, 0.06))
        paths = lay(H, P, flow, length(H.loc(P), f) * 1.1, lambda qq, t: thick(qq, field(qq)) * (0.8 + 0.5 * t) + 0.002, K=6, rng=rng, jitter=0.3)
        gr.add(paths, 0.016, 'fly', layer=1.0, alpha=0.55, keep=0.0)
    return gr


def short(F, id, vol=0.012, side=0.003, L=0.06, quiff=0.005, sweep=0.25, fwd=-1.0, lumps=0.4, seed=1, **kw):
    """Short back and sides, longer on top."""
    def thick(q, e):
        t = top(q, 0.03, 0.085); f = front(q, -0.04, 0.08)
        v = side + vol * t + quiff * t * f + quiff * blob(q, [0.01, 0.09, 0.07], [0.05, 0.03, 0.04])
        return v * lump(q, lumps, 25, seed) * ramp(e, 0.03) * (0.35 + 0.65 * ss(-0.08, 0.0, q[..., 1]))
    flow = comb(lambda x, y, z: V3(sweep + x * 4, 0.4, fwd))
    return sculpt(F, id, thick, flow, lambda q, e: 0.022 + L * top(q) * (0.55 + 0.45 * front(q, -0.06, 0.06)), seed=seed, **kw)


@style('crop')
def crop(F): return short(F, 'crop', 0.014, 0.004, 0.05, 0.007, sweep=0.3, line=dict(recede=0.004), jitter=0.14, clumpk=0.55, lumps=0.5, rise=0.4, fly=60)


@style('crop_messy')
def crop_messy(F):
    def thick(q, e):
        v = 0.007 + 0.012 * top(q, 0.01, 0.08) + 0.012 * blob(q, [0.012, 0.09, 0.075], [0.055, 0.03, 0.045])
        return v * lump(q, 0.8, 22, 5) * ramp(e, 0.025) * (0.5 + 0.5 * ss(-0.09, -0.02, q[..., 1]))
    flow = comb(lambda x, y, z: V3(0.5 + 0.3 * ss(-0.04, 0.08, z) + x * 3, 0.3, lerp(0.6, 0.2, ss(-0.02, 0.08, z))), (-0.9, -0.3))
    return sculpt(F, 'crop_messy', thick, flow, lambda q, e: 0.035 + 0.045 * top(q, 0.0, 0.07), seed=4, over=lambda q: 0.006 + 0.012 * front(q, 0.03, 0.08),
                  jitter=0.2, clumpk=0.6, clumps=110, wave=0.15, fly=70)


@style('side_part')
def side_part(F):
    px = 0.035
    def thick(q, e):
        x = q[..., 0]; t = top(q, 0.03, 0.085)
        groove = np.exp(-((x - px) / 0.006) ** 2) * ss(-0.04, 0.02, q[..., 2])
        v = 0.003 + 0.011 * t * (0.55 + 0.45 * ss(px, px - 0.03, x)) + 0.005 * blob(q, [0.0, 0.09, 0.07], [0.045, 0.03, 0.05])
        return v * (1 - 0.5 * groove) * ramp(e, 0.02) * (0.4 + 0.6 * ss(-0.09, -0.02, q[..., 1]))
    topf = lambda x, y, z: V3(np.where(x > px, 1.0, -1.0) * (0.9 - 0.5 * ss(0.0, -0.07, z)), 0.2, -0.7 - ss(0.01, -0.06, z))
    return sculpt(F, 'side_part', thick, comb(topf, (-0.6, -1.0)), lambda q, e: 0.025 + 0.06 * top(q), seed=5, jitter=0.05, clumpk=0.3, over=0.005, fly=15, line=dict(recede=0.006))


# ------------------------------------------------------------------ long styles
def fall(H, P, theta, yend, lift, cur, off, y0=-0.02, drift=None, K=18, tuck=0.0, n1=10, n2=24):
    """Paths from roots P over the skull to azimuth `theta` at height y0, then down the curtain to yend.
    lift: clearance over the skull; off: clearance over the curtain; drift(y) -> azimuth shift."""
    q = H.loc(P); n = len(P); d0 = norm(q)
    y0 = np.minimum(np.broadcast_to(y0, (n,)), q[:, 1] - 0.01)
    E = H.loc(cur(y0, theta, off)); d1 = norm(E)
    t = np.linspace(0, 1, n1)[None, :, None]
    # leave the parting sideways first, then turn down
    mid = norm(lerp(d0, d1, 0.5) + np.stack([np.sign(d1[:, 0]) * 0.25, np.full(n, 0.1), np.zeros(n)], 1) * (q[:, 1:2] > 0.05))
    d = norm((1 - t) ** 2 * d0[:, None] + 2 * t * (1 - t) * mid[:, None] + t ** 2 * d1[:, None])
    r0 = np.linalg.norm(q, axis=1)[:, None]; r1 = np.linalg.norm(E, axis=1)[:, None]
    tt = t[..., 0]
    rs = H.dome(d) + lift[:, None] * ss(0, 0.5, tt)
    r = np.maximum(rs, lerp(r0, r1, tt ** 2)) ; r = lerp(r, r1, ss(0.6, 1, tt)); r[:, 0] = r0[:, 0]
    A = H.wld(d * r[..., None])
    u = np.linspace(0, 1, n2)[None, 1:]
    y = lerp(y0[:, None], yend[:, None], u)
    a = theta[:, None] + (drift(y) if drift else 0)
    o = off[:, None] * (1 + 0.0 * u) - tuck * ss(0.75, 1, u)
    Bp = cur(y, a, o)
    out = np.concatenate([A, Bp], 1)
    out = np.stack([resample(p, K, False) for p in out])
    sm = ndimage.gaussian_filter1d(out, 0.8, axis=1, mode='nearest'); sm[:, 0] = out[:, 0]; sm[:, -1] = out[:, -1]
    return sm


def long(F, id, floor=-0.48, part=0.0, vol=0.012, n=480, wave=0.0, wlen=0.12, seed=2, fore=0.3, tiles=('lock', 'lock2'), K=18, clumpk=0.4,
         open_=1.05, tuck=0.0, flare=0.0, layers=0.03, gap=0.012, relax=0.3):
    """Hanging hair from a parting at x = part. floor: head-local height of the tips. fore: share falling before the shoulders.
    open_: azimuth where the curtain starts beside the face."""
    gr = Groom(F, id, seed=seed); H, rng = gr.H, gr.rng
    field = scalp(gr)
    def flow(q, N, s=0.0):
        x, z = q[..., 0], q[..., 2]; sd = np.sign(x - part + 1e-6)
        return norm(lerp(V3(sd, -0.6, -0.4), V3(x * 5, -1.0, -0.6), ss(-0.02, -0.07, z)[..., None]))
    groove = lambda q: np.exp(-((q[..., 0] - part) / 0.005) ** 2) * ss(-0.05, -0.01, q[..., 2])
    gr.cap(field, lambda q, f: vol * 0.45 * (1 - 0.7 * groove(q)), flow, soft=0.012, shade=0.5, alpha=lambda q, f: 1 - 0.6 * groove(q))
    cur = H.curtain(gap, relax)
    sh = H.loc(F.joints[7])[1]   # shoulder height
    hangs = floor < sh
    for layer, cnt, wk, tl, keep in ((0.15, n // 3, 0.045, ('dense',), 1.0), (0.55, n // 2, 0.032, tiles, 0.6), (1.0, n // 4, 0.024, (tiles[-1], 'wisp'), 0.3)):
        P, N, f = gr.roots(cnt, field, lo=0.004)
        q = H.loc(P); g = groups(P, max(10, cnt // 5), rng); ng = g.max() + 1
        sd = np.sign(q[:, 0] - part + 1e-6)
        # order around the curtain: front of the scalp first
        u = np.clip((0.10 - q[:, 2]) / 0.2, 0, 1) ** 0.9
        u = np.clip(u * 0.85 + 0.15 * ss(0.0, 0.07, np.abs(q[:, 0] - part)) * (1 - u) * 0.5, 0, 1)
        th = lerp(open_, np.pi - 0.02, u) + rng.normal(0, 0.03, len(P))
        fwd = (rng.random(ng)[g] < 1) & (u < fore)
        lift = vol * (0.4 + 1.0 * layer) * rng.uniform(0.85, 1.15, ng)[g]
        off = 0.004 + 0.022 * layer * rng.uniform(0.8, 1.2, ng)[g] + flare
        yend = floor + rng.normal(0, layers * 0.5, ng)[g] + rng.normal(0, 0.006, len(P)) + (0.06 * fwd if hangs else 0) + 0.03 * (1 - u) * (0 if hangs else 0.3)
        if hangs:
            # below the jaw locks pass in front of or behind the shoulder
            tgt = np.where(fwd, lerp(0.55, 1.0, np.clip(u / max(fore, 1e-3), 0, 1)), lerp(2.15, np.pi - 0.02, np.clip((u - fore) / (1 - fore), 0, 1)))
            dth = (tgt - th)[:, None]
            drift = lambda y: sd[:, None] * dth * ss(-0.08, sh + 0.02, y)
        else: drift = None
        paths = fall(H, P, sd * th, yend, lift, cur, off, drift=drift, K=K, tuck=tuck)
        paths = gather(paths, g, clumpk, 1.6, 0.5)
        if wave:
            # coherent waves phased by height, so neighbouring locks move together
            Nn = outward(H, paths); S = norm(np.cross(norm(np.gradient(paths, axis=1)), Nn))
            yq = H.loc(paths)[..., 1]; ph = rng.normal(0, 0.45, ng)[g][:, None] + (sd * th)[:, None] * 2.0
            a = -yq / wlen * TAU + ph; amp = wave * H.k * ss(0.02, -0.12, yq)
            paths = paths + S * (np.sin(a) * amp)[..., None] + Nn * ((np.cos(a) * 0.5 + 0.3) * amp)[..., None]
        paths[:, 2:] = H.sdf.push(paths[:, 2:], 0.005)
        gr.add(paths, wk, tl, layer=layer, taper=0.45, keep=keep, twist=0.2, root=0.6, rnd=np.clip(rng.random(ng)[g] * 0.7 + rng.random(len(P)) * 0.3, 0, 1), jitter=0.5)
    P, N, f = gr.roots(120, field, lo=-0.002, hi=0.008, where=lambda q, f: ss(0.0, 0.04, q[:, 2]))
    paths = lay(H, P, flow, rng.uniform(0.015, 0.03, len(P)), lambda qq, t: 0.0008 + 0.003 * t, K=4, rng=rng, jitter=0.15)
    gr.add(paths, 0.014, 'edge', layer=0.8, alpha=0.6, keep=0.1, taper=0.3, sim=-1)
    if floor < -0.1: gr.chains('hair', cols=10, rows=6 if hangs else 4)
    return gr


@style('long_wavy', 'f')
def long_wavy(F): return long(F, 'long_wavy', -0.50, part=0.02, wave=0.011, wlen=0.13, tiles=('lock', 'wave'), n=520, vol=0.014)


@style('long_straight', 'f')
def long_straight(F): return long(F, 'long_straight', -0.52)


@style('bob', 'f')
def bob(F): return long(F, 'bob', -0.15, part=0.025, vol=0.014, n=420, K=12, tuck=0.012, layers=0.01, open_=0.95, clumpk=0.3, relax=0.1)


# ------------------------------------------------------------------ beards
def beard(F, id, length=0.014, vol=0.005, n=1100, seed=3, chin=0.7):
    H = head_of(F); mo = H.q['mouth']; mw = abs(H.q['mouthCornerL'][0])
    if 'beard' in F.masks and F.masks['beard'].max() > 0.5:
        f = H.mask_field('beard+moustache'); field = lambda P: H.at(f, P)[0]
    else: field = lambda P: H.beard_field(H.loc(P))
    mus = lambda q: ss(mo[1] - 0.004, mo[1] + 0.004, q[..., 1]) * ss(mw + 0.012, mw, np.abs(q[..., 0])) * (q[..., 2] > 0.06)
    def flow(q, N, s=0.0):
        sd = np.sign(q[..., 0] + 1e-6)
        return norm(lerp(V3(-sd * 0.15, -1.0, 0.3), V3(sd * 0.7, -1.0, 0.2), mus(q)[..., None]))
    low = lambda q: ss(mo[1] + 0.03, mo[1] - 0.04, q[..., 1])
    thick = lambda q, e: vol * (0.5 + chin * low(q)) * ramp(e, 0.016) * (1 - 0.3 * mus(q))
    L = lambda q, e: length * (0.6 + chin * low(q)) * lerp(0.6, 1, ss(0, 0.012, e)) * (1 - 0.25 * mus(q))
    over = lambda q: 0.003 * (1 - ss(mw + 0.01, mw, np.abs(q[..., 0])) * (np.abs(q[..., 1] - mo[1]) < 0.02))
    gr = sculpt(F, id, thick, flow, L, n=n, seed=seed, over=over, jitter=0.2, clumps=300, clumpk=0.3, tiles=('beard', 'beard2'), width=0.011, K=4, shell=0.4,
                soft=0.014, fly=0, kind='beard', field=field, dense='beard', wisp='beard2', edge=200, lift=1.3, wref=0.016, cap_a=0.8, rise=0.3)
    gr.meta['shine'] = 0.7
    return gr


@style('beard_short')
def beard_short(F): return beard(F, 'beard_short')
