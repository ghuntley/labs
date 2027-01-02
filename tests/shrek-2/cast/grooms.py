"""Groomed hairstyles of the leads. Each returns (core mesh, Cards, ...) in head space."""
import math
import numpy as np
from groom import *
import groom as gr
import hairdos as hd
from hair import hairline


def wavy(P, N, amp, freq=1.5, ph=0.0, start=0.15):
    """Sideways S-wave along a path."""
    T, B, Nn = frames_along(P, N); t = np.linspace(0, 1, len(P))
    return P + B * (amp * np.sin(t * freq * 2 * np.pi + ph) * sstep(0, start + 0.2, t))[:, None]


def on_skull(W, d, off=0.0):
    d = norm(d); return W.S.c + d * (W.skull(d, True) + off)[..., None]


def outward(W, P, flat=0.0):
    d = (P - W.S.c) * A(1, 1 - flat, 1); return norm(d)


# ====================================================================== short hair
def crop(fp, C, line, n=420, L=0.05, vol=0.014, flow_=None, crown=(180, 62), w=0.011, kinds=('tuft', 'tuft2', 'tuftw'), wave=0.004, lift=0.5,
         lenf=None, volf=None, sway=0.25, seed=3, rows=7, clumps=60, build=None, stiff=2.0, grav=0.15, hug=0.5, messy=0.2, kinds2=('tuft2', 'fine'), pull=0.5):
    """Short hair grown strand-group by strand-group from the scalp. flow_(P, d)->comb direction."""
    W = Sculpt(fp, line, vol * 0.6, seed)
    if build: build(W.c, W)
    r = C.rng
    cd = sdir(*crown)
    def default(P, d):
        o = d - cd; return norm(o - d * (o * d).sum(1, keepdims=True) + 1e-6)
    fl = flow_ or default
    # core
    az = np.linspace(-180, 180, 48, endpoint=False); t = np.linspace(0, 1, 10)[:, None]
    src = norm(cd + norm(sdir(az, 40) - cd * (sdir(az, 40) @ cd)[:, None]) * 0.08)
    Dg = path3(src, sdir(az, np.minimum(line(az) + 32, 80)), W.root(az, 3), 10)
    G = W.feather(W.lay(W.hit(W.S.c, Dg), 2, True), 10, 0.002)
    W.sheet(G, True, sink=(0, 0.002), clumps=18, amp=0.002, t01=(0.2, 0.8))

    def batch(m, k_len, k_vol):
        a, e = scalp_roots(W, m, margin=0, rng=r); d = sdir(a, e); P0 = on_skull(W, d, -0.001)
        f = fl(P0, d); f = norm(f + r.normal(0, messy, f.shape) * 0.5)
        ln = L * k_len * (lenf(a, e) if lenf else 1.0) * r.uniform(0.75, 1.2, m)
        vv = vol * k_vol * (volf(a, e) if volf else np.ones(m)) * r.uniform(0.7, 1.2, m)
        d0 = norm(f + d * lift)
        G = grow(W, P0, d0, ln, rows, field=lambda P, t: fl(P, norm(P - W.S.c)) * 1.0, grav=grav, stiff=stiff, gap=lambda t: vv * sstep(0, 0.45, t) * (1 - 0.3 * sstep(0.6, 1, t)) + 0.001, hug=hug)
        return G, a, e
    # guides for clumping
    for share, kl, kv, kw_, kd, ao, tone in ((0.4, 0.9, 0.6, 1.3, kinds[:2], (0.35, 0.7), 0.85), (0.4, 1.0, 0.9, 1.0, kinds, (0.5, 0.95), 1.0), (0.2, 1.05, 1.1, 0.8, kinds2, (0.7, 1.0), 1.06)):
        G, a, e = batch(int(n * share), kl, kv)
        # gather tips toward neighbours
        tree = cKDTree(G[:, 0]); lead = r.choice(len(G), max(4, int(clumps * share * 2)), replace=False)
        _, gi = cKDTree(G[lead, 0]).query(G[:, 0]); s = np.linspace(0, 1, rows)
        G = lerp(G, G[lead[gi]] + (G[:, :1] - G[lead[gi], :1]) * 0.5, (pull * s ** 1.5)[None, :, None])
        for i, P in enumerate(G):
            N = outward(W, P)
            if wave: P = wavy(P, N, wave * r.uniform(0.5, 1.3), r.uniform(0.8, 1.4), r.uniform(0, 6.28))
            C.add(P, N, w * kw_ * r.uniform(0.8, 1.25), kd, ao, sway * (0.5 + kv * 0.5), (0.1, 1.0), tone, twist=r.uniform(-0.2, 0.2), taper=(0.7, 1.0, 0.85), lod=0 if kv > 1 else None)
    return W


SHORTP = ((0, 0.8), (0.3, 1.0), (0.7, 0.95), (1, 0.7))


def tousle(C, p, n, w=0.012, ln=0.5, depth=0.008, kinds=('tuft', 'tuft2', 'tuftw'), wave=0.01, over=0.006, sway=0.25, t=(0.0, 1.0), u=(0, 1), rows=7, flick=0.004, drift=0.02, wf=1.2):
    """Overlapping short locks shingled over a patch, shaded as one mass."""
    fl = lambda P, N, s, f: P + N * (flick * C.rng.random() * s ** 2)[:, None]
    kw = dict(t=t, u=u, ln=ln, rows=rows, wave=wave, wf=wf, drift=drift, over=over, shape=fl, t01=(0.35, 0.9), kind=kinds, top=('fine',), prof=SHORTP, cols=3, round_=0.2, edge=0.95, rise=0.4)
    comb(C, p, int(n * 0.4), w * 1.4, depth * 0.35, th=w * 0.2, ao=(0.7, 0.88), sway=sway * 0.4, tone=0.95, subs=0, **kw)
    comb(C, p, int(n * 0.6), w, depth, th=w * 0.25, ao=(0.8, 1.0), sway=sway, subs=1, lod=0, **kw)


def radial(W, crown=(180, 62), swirl=0.0, rows=14, cols=56, ramp=10, keep=0.0, end=-2, inset=0.005, sweep_=None):
    """Flow patch radiating from the crown to the hairline over a Sculpt."""
    az = np.linspace(-180, 180, cols, endpoint=False); dst = W.root(az, end); d0 = sdir(*crown)
    sh = swirl + (sweep_(az) if sweep_ else 0)
    via = sdir(az - sh, np.minimum(W.line(az) + 32, 80))
    src = norm(d0 + norm(via - d0 * (via @ d0)[:, None]) * 0.08)
    t = (np.linspace(0, 1, rows) ** 1.1)[:, None]
    G = W.lay(W.hit(W.S.c, path3(src, via, dst, rows, 1.1)), 2, True)
    G = W.feather(G, ramp, 0.0, keep=(keep * sstep(80, 30, A_(az))[None] * (1 - 0.5 * sstep(0.85, 1.0, t))) if keep else None)
    return core(W, G, True, inset, (0.0, 0.93), t01=(0.3, 0.9), clumps=20)


def handsome(fp, line, col, col2):
    """Short, thick, wavy hair brushed forward and to one side, with a forelock over the brow."""
    C = Cards(col, col2, seed=3, gloss=0.55, var=0.03)
    W = Sculpt(fp, line, 0.012, 3); c = W.c
    c.ell((0.006, 0.090, 0.030), (0.062, 0.038, 0.058), k=0.04); c.ell((0, 0.07, -0.03), (0.072, 0.052, 0.08), k=0.04)
    c.ell((0.07, 0.04, 0.0), (0.02, 0.035, 0.06), k=0.03, sym=True)
    p = radial(W, (180, 64), 6, ramp=12, keep=0.6, sweep_=lambda az: -16 * sstep(90, 20, np.abs(az)))
    tousle(C, p, 120, 0.010, 0.55, 0.008, wave=0.012, over=0.006, flick=0.004, rows=7, u=(0.28, 0.72))
    for uu in ((0.0, 0.3), (0.7, 1.0)): tousle(C, p, 75, 0.009, 0.36, 0.005, wave=0.008, over=0.002, flick=0.0015, rows=6, u=uu, sway=0.15)
    # fuller waves over the top, sweeping across
    r = C.rng
    for i in range(18):
        a0 = lerp(-55, 40, (i + r.random()) / 18); e0 = r.uniform(60, 80)
        D = path3(sdir([a0 - 12], [e0]), sdir([a0 + 6], [e0 - 14]), sdir([a0 + 24], [float(line(a0 + 24)) + r.uniform(-1, 8)]), 10)[:, 0]
        s = np.linspace(0, 1, 10); P = W.hit(W.S.c, D, -0.002 + 0.014 * np.sin(np.pi * np.minimum(s * 1.1, 1)))
        P = lerp(P, on_skull(W, D, 0.010), (sstep(0.6, 1, s) * 0.7)[:, None])
        P = wavy(P, D, 0.004, 1.2, r.uniform(0, 6))
        tuft(C, P, D, 0.012, 0.004, kind=('tuftw', 'tuft'), top=('fine',), prof=SHORTP, subs=1, sway=0.4, t01=(0.35, 0.9), cols=3, round_=0.3, edge=0.92, ao=(0.8, 1))
    # the forelock
    for i, da in enumerate((-9, -3, 3, 9)):
        D = path3(sdir([da - 10], [70]), sdir([da - 2], [50]), sdir([da * 0.4 + 14], [25 + abs(i - 1.5) * 3]), 12)[:, 0]; s = np.linspace(0, 1, 12)
        P = on_skull(W, D, 0.006 + 0.026 * np.sin(np.pi * np.minimum(s * 1.05, 1)) ** 0.8 * (1 - 0.4 * s) + 0.003 * (i % 2))
        N = outward(W, P); P = wavy(P, N, 0.005, 1.0, 0.5 + i * 0.3)
        tuft(C, P, N, 0.012, 0.006, kind=('tuft2', 'tuft'), top=('fine',), prof=((0, 0.6), (0.3, 1), (0.7, 0.8), (1, 0.2)), subs=1, sway=0.6, t01=(0.35, 0.9), ao=(0.8, 1.0), cols=4, round_=0.4, core=W.extra if i == 1 else None)
    for s in (1, -1):
        for i in range(6):
            a = s * (74 + r.uniform(-5, 5)); e = float(line(a)) + 8
            D = sdir(a + np.linspace(0, 2 * s, 5), np.linspace(e, e - 10 - r.uniform(0, 3), 5))
            C.add(on_skull(W, D, np.linspace(0.004, 0.0015, 5)), D, 0.007, ('fine', 'tuft'), (0.8, 1.0), 0.1)
    return solid(W), C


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


def gathered(fp, C, line, shape, root, n=110, w=0.02, depth=0.010, cols=28, rows=22, vol=0.012, seed=5, kinds=(LONG, MID, ('mid2', 'wisp')), wave=0.012, sway=0.3, inset=0.008, guides=9, cols_=3, rows_=14, **kw):
    """Hair combed from a parting into a gather point. shape(W, s, u)->list of 3D keys from root to root-of-tail."""
    W = Wig(fp, line, vol, seed); ps = []
    for s in (1, -1):
        G = [guide(W, shape(W, s, u), rows, 0.004) for u in np.linspace(0, 1, guides)]
        p = flow(W, G, cols, rows, out=W.S.c + A(0, -0.03, 0))
        # roots start in the scalp
        t = np.linspace(0, 1, rows)[:, None]; d = norm(p.G - W.S.c); sk = W.S.c + d * (W.skull(d) - 0.002)[..., None]
        G2 = lerp(p.G, sk, ((1 - sstep(0, 0.12, t)) * 0.8)[..., None] * np.ones((1, cols, 1)))
        G2 = push_out(fp.h.clay, G2.reshape(-1, 3), np.where(np.repeat(t[:, 0], cols) > 0.15, 0.005, -0.01), 3).reshape(G2.shape)
        p = core(W, G2, False, lambda u, t: inset * sstep(0.0, 0.2, t) * (1 - 0.6 * sstep(0.8, 1, t)), (0.0, 1.0), out=W.S.c + A(0, -0.03, 0), t01=(0, 0.9), sidelip=(0.012, 0.0), clumps=9)
        dress(C, p, n, w, depth, kinds, rows=rows_, cols=cols_, wave=wave, wf=1.5, sway=sway, span=(0.0, 0.8), **{'jit': (0.05, 0.05), 'drift': 0.02, **kw})
        ps.append(p)
    hd.dome(W, 0.006, 25)
    return W, ps


def lobes(fp, line, keys, gather=-0.062, e1=50, seed=5, cols=24, rows=24, tie=0.02, part=0.0, inset=0.007, rise=0.012):
    """Parted hair through hand-set guides. keys: per guide (f along the part, [(az, y, radius), ...]); all end at the gather."""
    W = Wig(fp, line, 0.012, seed); e0 = float(line(0))
    d_g = sdir(180, math.degrees(math.atan2(gather, 0.1))); root = on_skull(W, d_g, 0.02); ps = []
    for s in (1, -1):
        G = []
        for i, (f, ks) in enumerate(keys):
            q = i / (len(keys) - 1); d0 = parting(s, np.array([f], float), e0, e1, part)[0]
            p0 = on_skull(W, d0, 0.003) - A(s * 0.006, 0, 0)
            ang = lerp(np.pi * 0.9, 0.05, q); end = root + A(s * math.sin(ang) * tie, math.cos(ang) * tie, 0.004)
            K = [at_cyl(W, s * a, y, r) for a, y, r in ks]
            G.append([p0, lerp(p0, K[0], 0.45) + d0 * rise * (0.6 + 0.6 * q)] + K + [end])
        p = styled(W, G, cols, rows, inset, sidelip=(sstep(0.05, 0.35, np.linspace(0, 1, int(rows * 0.7))) * 0.014, 0.0), out=W.S.c + A(0, -0.02, 0), root=0.08, smooth=3)
        ps.append(p)
    cap_(W, 0.006, 2)
    return W, root, ps


def lobe_dress(C, ps, n=14, w=0.022, depth=0.007, wave=0.012, sway=0.3, rows=16, **kw):
    prof = ((0, 0.8), (0.2, 1.0), (0.65, 0.95), (1, 0.4))
    kw.setdefault('fit', 2.6)
    for p in ps:
        lay = lambda s: 1 - 0.7 * sstep(0.75, 1, s)
        comb(C, p, n - 2, w * 1.3, depth * 0.35, rows=rows - 4, u=(0.03, 0.98), prof=prof, subs=0, ao=(0.6, 0.8), tone=0.94, sway=sway * 0.4, span=(0.08, 0.8), lay=lay, jit=(0.0, 0.03), cols=4, sink=0.003, rise=0.2, **kw)
        comb(C, p, n, w, depth, rows=rows, u=(0.03, 0.97), prof=prof, subs=2, ao=(0.7, 1.0), sway=sway, span=(0.05, 0.82), lay=lay, wave=wave, wf=1.3, jit=(0.03, 0.04), lod=0, sink=0.003, rise=0.3, **kw)
        edge_roll(C, p, 0, 3, w * 0.8, 0.018, t=(0.06, 0.97), span=(0.1, 0.8), sway=sway, prof=((0, 0.5), (0.3, 1), (1, 0.5)))
        strays(C, p, 7, 0.008, depth * 1.8, (0.15, 0.9))


MAIDEN = [  # (along the part, [(az, y, radius)])
    (0.00, [(16, 0.084, 0.092), (38, 0.070, 0.100), (55, 0.032, 0.100), (65, -0.016, 0.094), (82, -0.058, 0.084), (120, -0.078, 0.080)]),
    (0.15, [(34, 0.116, 0.078), (58, 0.090, 0.104), (74, 0.040, 0.112), (84, -0.014, 0.104), (100, -0.058, 0.092), (132, -0.078, 0.088)]),
    (0.35, [(74, 0.126, 0.056), (90, 0.098, 0.094), (100, 0.046, 0.113), (108, -0.010, 0.107), (120, -0.054, 0.096), (145, -0.074, 0.094)]),
    (0.60, [(125, 0.124, 0.048), (128, 0.100, 0.088), (130, 0.050, 0.112), (134, -0.004, 0.111), (142, -0.046, 0.103), (158, -0.066, 0.100)]),
    (0.85, [(160, 0.120, 0.048), (160, 0.100, 0.086), (160, 0.055, 0.111), (162, 0.006, 0.115), (165, -0.036, 0.108), (170, -0.058, 0.104)]),
    (1.00, [(180, 0.116, 0.052), (180, 0.100, 0.086), (180, 0.058, 0.111), (180, 0.010, 0.116), (180, -0.030, 0.110), (180, -0.052, 0.106)]),
]


def scaled(keys, f=1.0, top=1.0, low=1.0):
    return [(q, [(a, y * (top if y > 0 else low), 0.07 + (r - 0.07) * f) for a, y, r in ks]) for q, ks in keys]


def swoop(C, p, u0=0.05, u1=0.3, w=0.022, n=4, spread=0.07, lift=0.013, t=(0.08, 0.92), sway=0.35, rows=16, **kw):
    """A broad overlapping swoop of locks crossing over the main mass from u0 to u1."""
    r = C.rng; s = np.linspace(0, 1, rows)
    for i in range(n):
        o = i - (n - 1) / 2
        tt = lerp(t[0] + r.uniform(0, 0.06), t[1] - r.uniform(0, 0.08), s); uu = np.clip(lerp(u0, u1, s ** 0.9) + o * spread, 0, 1)
        off = lift * (1 - 0.15 * abs(o)) * np.sin(np.pi * s) ** 0.6 - 0.006 * (1 - sstep(0, 0.2, s))
        P, N = p.at(uu, tt, off)
        tuft(C, P, N, w * r.uniform(0.9, 1.1), **{'prof': ((0, 0.4), (0.3, 1.0), (0.7, 0.9), (1, 0.3)), 'subs': 2, 'sway': sway, 't01': (tt[0], tt[-1]), 'span': (0.05, 0.85), 'ao': (0.75, 1.0), **kw})


def maiden(fp, line, col, col2, full=1.0):
    """Fiona's hair: two full lobes rising from a centre part, curving in along the jaw to a low tie."""
    C = Cards(col, col2, seed=5, gloss=0.6, var=0.04)
    W, root, ps = lobes(fp, line, scaled(MAIDEN, full))
    lobe_dress(C, ps)
    for s, p in zip((1, -1), ps):
        swoop(C, p, 0.30, 0.12, n=4)
        tendrils(C, p, 2, 0.025, (0.35, 0.6))
    fill_back(W, C, root)
    return solid(W), C, root


def tendrils(C, p, n=3, L=0.03, t=(0.3, 0.62), w=0.007, u=0.01):
    for i in range(n):
        P, N = p.at(np.full(10, u + i * 0.015), np.linspace(t[0], t[1] + i * 0.03, 10), 0.010)
        P = extend(P, L * (0.8 + 0.3 * i), 0.5, 4); N = np.vstack([N, np.repeat(N[-1:], 4, 0)])
        C.add(wavy(P, N, 0.004, 1.5, i * 2), N, w, ('wisp', 'fly'), (0.8, 1.0), 0.9, (0.3, 1.0), lod=0)


def roll_edge(C, p, n=14, w=0.016, depth=0.02, side=0, t=(0.05, 0.95), rows=14, kinds=('dense2', 'mid', 'mid2'), span=(0, 0.85), sway=0.3):
    """Cards wrapping around the open edge of a patch, giving the fall thickness."""
    u0, u1 = (0.0, 0.08) if side == 0 else (1.0, 0.92)
    for i in range(n):
        q = (i + 0.5) / n; a = q * math.pi * 0.9
        s = np.linspace(t[0] + C.rng.uniform(0, 0.08), t[1] - C.rng.uniform(0, 0.08), rows)
        P, N = p.at(np.full(rows, u0), s); P1, _ = p.at(np.full(rows, u1), s); o = norm(P - P1)
        env = np.sin(np.pi * np.clip((s - t[0]) / (t[1] - t[0]), 0, 1)) ** 0.5
        d = depth * 0.5 * env
        rad = N * math.cos(a) + o * math.sin(a)
        Q = P - N * d[:, None] + rad * (d + 0.004)[:, None]
        C.add(Q, rad, w * C.rng.uniform(0.8, 1.2), kinds, (0.7 - 0.3 * q, 1.0 - 0.4 * q), sway, (s[0], s[-1]), 1 - 0.15 * q, vn=norm(rad + N * 0.6), span=span, taper=(0.6, 1, 0.8))


def fill_back(W, C, root, n=40, a0=70):
    """Under-layer from the lower hairline to the gather, closing gaps beneath the main fall."""
    az = np.linspace(a0, 360 - a0, 30); t = np.linspace(0, 1, 10)[:, None]
    d0 = sdir(az, W.line(az) - 2); d1 = sdir(az, np.maximum(W.line(az) + 40, 30))
    G = on_skull(W, arc(d1, d0, None, 10), 0.008)
    end = root + np.stack([np.sin(np.radians(az)) * 0.02, -0.012 + 0 * az, 0.01 + 0 * az], 1)
    G = lerp(G, end[None], (sstep(0.3, 1.0, t) ** 1.5)[..., None])
    G = push_out(W.fp.h.clay, G.reshape(-1, 3), 0.006, 3).reshape(G.shape)
    p = core(W, G, False, 0.004, (0, 1), t01=(0.3, 0.9), out=W.S.c + A(0, -0.02, 0))
    layer(C, p, n, 0.016, ('dense', 'mid'), lift=0.003, rows=10, ao=(0.35, 0.6), sway=0.2, tone=0.85, span=(0.1, 0.8))
    return p


def cap_(W, off=0.01, margin=6):
    """Close-fitting layer over the whole scalp, so no gap shows skin."""
    az = np.linspace(-180, 180, 32, endpoint=False)[None]; t = np.linspace(0, 1, 9)[:, None]
    D = sdir(az + 0 * t, lerp(88, W.line(az) + margin, t))
    return W.sheet(on_skull(W, D, off * (1 - sstep(0.5, 1, t)) - 0.002), True, sink=(0, 0.002), clumps=14, amp=0.001, t01=(0.1, 0.4))


def band_(path, i=2, r=0.025, w=0.02, th=0.005):
    """A flat wrapped hair tie."""
    P = np.asarray(path, float); d = norm(P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)])
    prof = [(r - th, -w / 2), (r - th * 0.3, -w / 2), (r, -w * 0.3), (r * 1.02, 0), (r, w * 0.3), (r - th * 0.3, w / 2), (r - th, w / 2)]
    return lathe(prof, 16, c=P[i], rot=frame_y(d))


def swept_lobes(fp, line, build, open_=52, drop=-0.07, gather=-0.06, back=40, vol=0.014, rows=22, cols=28, inset=0.008, seed=5, part=0.0, e1=40, lift=0.0, turn=1.6, groove=0.25, shape=None, mid_el=14, tuck=0.5):
    """Parted hair over a sculpted volume: out from the part, down beside the face, then back to a gather at the nape."""
    W = Sculpt(fp, line, vol, seed); build(W.c, W)
    e0 = float(line(0)); d_g = sdir(180, math.degrees(math.atan2(gather, 0.1))); root = on_skull(W, d_g, 0.02)
    u = np.linspace(0, 1, cols)[None]; t = np.linspace(0, 1, rows)[:, None]; ps = []
    from body import ring_fix
    for s in (1, -1):
        d0 = parting(s, u[0], e0, e1, part)
        n1 = rows // 3 + 1
        azm = lerp(open_, 180, u[0] ** 1.1); d1 = sdir(s * azm, mid_el + 0 * azm)
        via = norm(d0 + d1 + A(0, 0.35, 0.1) * (1 - u[0])[:, None])
        G1 = W.hit(W.S.c, path3(d0, via, d1, n1))
        n2 = rows - n1 + 1; t2 = np.linspace(0, 1, n2)[:, None]
        low = lerp(drop, gather, sstep(0.2, 1.0, u))
        hh = lerp(W.h_of(float(mid_el)), low, np.sin(np.minimum(t2 * 1.25, 1) * np.pi / 2))
        az2 = np.minimum(180, azm[None] + (back + 60 * u) * t2 ** turn + 0 * u)
        az2 = lerp(az2, 180, sstep(0.5, 1.0, t2) * 0.6)
        G2 = W.surf(s * az2, hh)
        ang = lerp(np.pi * 0.85, 0.0, u[0]); tgt = root + np.stack([s * np.sin(ang) * 0.022, np.cos(ang) * 0.02, 0 * ang], 1)
        k = sstep(0.35, 1.0, t2) ** 1.3
        G2 = lerp(G2, tgt[None], k[..., None])
        G = np.concatenate([G1, G2[1:]]); G = np.stack([resample(G[:, j], rows) for j in range(cols)], 1); G = ring_fix(G, 3, False)
        G = push_out(fp.h.clay, G.reshape(-1, 3), np.where((t + 0 * u).ravel() > 0.3, 0.006, 0.004), 3).reshape(G.shape); G = ring_fix(G, 2, False)
        # close the seams at the part and down the back
        px = parting(s, u[0], e0, e1, part); seam = W.hit(W.S.c, px) ; seam[:, 0] -= s * 0.006
        G = lerp(G, seam[None] + (G - G[:1]), (1 - sstep(0.0, 0.2, t))[..., None])
        bk = sstep(0.8, 1.0, u) * (1 - sstep(0.7, 0.95, t)); G[..., 0] = lerp(G[..., 0], -s * 0.006, bk)
        G = W.embed(G, t, 0.10, -0.004, groove)
        az_, el_ = sang(G - W.S.c); above = sstep(-6, 14, el_ - line(az_)) * (1 - sstep(0.2, 0.4, t)) * (1 - sstep(0.0, 0.2, u))
        G = W.embed(G, u + 0 * t, 0.14, -0.002, tuck * above)
        if shape is not None: G = shape(s, u, t, G, W)
        ps.append(core(W, G, False, lambda u_, t_: inset * sstep(0, 0.15, t_), (0, 1), out=W.S.c + A(0, -0.03, 0), t01=(0, 0.9), sidelip=(0.014, 0.0), clumps=9))
    cap_(W, 0.010)
    return W, root, ps


def ringlet(C, p0, d, L, r=0.008, turns=3, w=0.008, n=4, sway=0.8, kinds=('mid', 'mid2', 'wisp')):
    """A hanging spiral curl."""
    d = norm(d); R = frame(d); k = int(turns * 8) + 4; t = np.linspace(0, 1, k); ph = C.rng.uniform(0, 6.28)
    axis = A(p0) + np.outer(t * L, d)
    for i in range(n):
        a = t * turns * 2 * np.pi + ph + i * 0.5; rr = r * sstep(0, 0.2, t) * (1 - 0.35 * t) * (1 - 0.12 * i)
        o = np.outer(np.cos(a), R[:, 0]) + np.outer(np.sin(a), R[:, 1])
        C.add(axis + o * rr[:, None], o, w, kinds, (0.6, 1.0), sway, (0.3, 1.0), lod=1 if i < 2 else 0)


def braid_ring(C, path, w, up, turns=None, closed=False):
    """A plait lying along a path (for crowns and wrapped buns). Returns its core."""
    from hair import braid
    P = resample(np.asarray(path, float), 60); L = plen(P); turns = turns or max(3, L / (w * 3.2)); n = int(turns * 8)
    Q = resample(P, n); U = np.broadcast_to(np.asarray(up, float), P.shape) if np.ndim(up) == 1 else resample(np.asarray(up, float), 60)
    T, B, N = frames_along(Q, norm(resample(U, n))); t = np.linspace(0, 1, n); ms = []
    for s in range(3):
        ph = t * turns * 2 * np.pi + s * 2 * np.pi / 3
        Cc = Q + B * (np.sin(ph) * w * 0.55)[:, None] + N * (np.sin(2 * ph) * w * 0.25)[:, None]
        m = sweep(Cc, w * 0.5 * np.minimum(1, 0.4 + 6 * np.minimum(t, 1 - t)), 6, up=N, capn=1); m.fill('seed', s * 0.3); m.fill('t', 0.5); m.fill('under', 0.1); ms.append(m)
        for i0 in range(0, n - 6, 8):
            idx = np.arange(i0, min(n, i0 + 12), 2); o = norm(Cc[idx] - Q[idx] + N[idx] * w * 0.5)
            C.add(Cc[idx] + o * w * 0.52, o, w * 0.5, ('mid', 'mid2'), (0.75, 1.0), 0.05, (0.4, 0.8), taper=(0.6, 1, 0.7), span=(0.2, 0.7))
    return merge(ms)


def chignon(C, c, axis, r, h=0.85, n=9, turns=0.8):
    """A coiled knot of broad twisted locks."""
    axis = norm(axis); R = frame(axis); c = A(c); t = np.linspace(0, 1, 16)
    for i in range(n):
        a = i / n * 2 * np.pi + t * turns * 2 * np.pi + C.rng.uniform(-0.1, 0.1); pol = lerp(2.0, 0.15, t)
        rr = r * (1.0 + 0.06 * (i % 2))
        loc = np.stack([np.cos(a) * np.sin(pol), np.sin(a) * np.sin(pol), np.cos(pol) * h], 1) * rr
        P = c + loc @ R.T
        tuft(C, P, norm(P - c), r * 0.36, r * 0.16, prof=((0, 0.6), (0.3, 1), (0.8, 0.8), (1, 0.3)), subs=1, sway=0.08, t01=(0.3, 0.8), span=(0.1, 0.8), ao=(0.7, 1.0), cols=4, lod=i % 2)
    m = sphere((0, 0, 0), 1, 16, 10); m.v = m.v * A(r * 0.92, r * h * 0.9, r * 0.92); m.xform(t=c, rot=frame_y(axis)); m.normals(); m.fill('t', 0.4); m.fill('seed', 0.5); m.fill('under', 0.2)
    return m


def maiden_ball(fp, line, col, col2):
    """For the ball: the same soft framing, swept up into a coiled chignon wrapped in a plait, with loose curls."""
    C = Cards(col, col2, seed=8, gloss=0.65, var=0.04)
    keys = [(q, [(a + (12 * (j / 5) if a < 170 else 0), y if y > 0 else y * 0.55 + 0.012 * j / 5, r) for j, (a, y, r) in enumerate(ks)]) for q, ks in scaled(MAIDEN, 0.95, 1.05)]
    W, root, ps = lobes(fp, line, keys, gather=-0.005, seed=8)
    lobe_dress(C, ps, wave=0.02, sway=0.25)
    for s, p in zip((1, -1), ps):
        swoop(C, p, 0.28, 0.12, n=3, sway=0.25)
        tendrils(C, p, 3, 0.045, (0.3, 0.55), 0.009)
    fill_back(W, C, root)
    ax = norm(A(0, 0.2, -1)); c0 = root + ax * 0.022
    W.extra.append(chignon(C, c0, ax, 0.05, 0.85))
    # a plait wound around its base
    R = frame(ax); a = np.linspace(0, 2 * np.pi * 1.05, 50)
    loc = np.stack([np.cos(a) * 0.05, np.sin(a) * 0.05, -0.012 + 0 * a], 1)
    ring = c0 + loc @ R.T
    W.extra.append(braid_ring(C, ring, 0.012, norm(ring - c0)))
    return solid(W), C, root


def combed(C, p, n=12, w=None, depth=0.007, rows=14, sway=0.25, wave=0.01, u=(0.02, 0.98), t=(0.0, 1.0), fly=5, kind=('dense', 'dense2'), top=('mid', 'mid2'),
           prof=((0, 0.6), (0.2, 1.0), (0.7, 0.95), (1, 0.5)), span=(0.05, 0.85), over=0.0, jit=(0.06, 0.06), **kw):
    """Two layers of combed locks over any flow patch."""
    comb(C, p, max(3, n * 3 // 4), w and w * 1.3, depth * 0.35, t=t, u=u, rows=rows - 4, prof=prof, subs=0, ao=(0.55, 0.8), tone=0.92, sway=sway * 0.4, span=span, jit=(0.0, jit[1] * 0.5), cols=4, sink=0.002, kind=kind, over=over * 0.6, overlap=1.4, **kw)
    comb(C, p, n, w, depth, t=t, u=u, rows=rows, prof=prof, subs=2, ao=(0.65, 1.0), sway=sway, span=span, wave=wave, wf=1.3, jit=jit, lod=0, sink=0.003, kind=kind, top=top, over=over, **kw)
    if fly: strays(C, p, fly, (w or 0.02) * 0.35, depth * 1.8, (max(t[0], 0.15), min(t[1], 0.92)), u)


def powdered(fp, col, col2):
    """An eighteenth-century powdered wig: tall swept-back front and rolled sides."""
    C = Cards(col, col2, root=hx_(rgb(col) * 0.85), seed=4, gloss=0.3, var=0.03)
    def build(c, W):
        c.ell((0, 0.085, 0.0), (0.100, 0.075, 0.122), rot=(-12, 0, 0), k=0.04)
        c.ell((0, 0.105, 0.05), (0.078, 0.062, 0.07), k=0.04)
        c.ell((0.082, 0.03, -0.01), (0.032, 0.06, 0.07), k=0.03, sym=True)
    (W, r, _), ps = fields(hd.swept, fp, build, soft_line(40, 30, 12, -40), vol=0.02, target=(180, -22), plen=0.0, bow=0.0, ramp=6, keep=0.8, inset=0.006)
    for p in ps: combed(C, p, 14, 0.022, 0.007, sway=0.1, wave=0.01)
    for s in (1, -1):
        for j, (y, x) in enumerate(((0.0, 0.106), (-0.036, 0.102))):
            P = curve([(s * (x - 0.014), y, 0.045), (s * x, y, 0.0), (s * (x - 0.01), y, -0.05), (s * (x - 0.04), y, -0.09)], 14)
            W.extra.append(barrel(C, P, 0.021, (s, 0, 0)))
    return solid(W), C, r


def hx_(v): return tuple(np.clip(v, 0, 1))


def barrel(C, P, r, up, n=10, turns=1.0):
    """A rolled curl: strands wind around a tube."""
    t = np.linspace(0, 1, len(P)); env = r * (0.3 + 0.7 * np.minimum(1, np.sin(np.pi * t) * 2.5) ** 0.7)
    T, B, N = frames_along(P, up); a = np.linspace(0, 2 * np.pi * turns, 16)[:, None]
    D = B[None] * np.cos(a)[..., None] + N[None] * np.sin(a)[..., None]
    G = P[None] + D * env[None, :, None] + T[None] * (a / 6.28 * r * 0.5)[..., None]
    m = grid(G, close_u=False); orient_out(m, P[len(P) // 2]); m.fill('t', 0.5); m.fill('seed', 0.3); m.fill('under', 0.0)
    p = Patch(G, norm(D), False)
    comb(C, p, n, plen(P) / n * 0.8, 0.0025, th=0.002, rows=12, kind='blunt', subs=0, cols=3, ao=(0.9, 1.0), sway=0.05, t01=(0.5, 0.6), span=(0.2, 0.6), jit=(0.0, 0.0), u=(0.1, 0.9), prof=((0, 1.0), (1, 1.0)), sink=0.0, drift=0.0, round_=0.2, edge=0.95)
    return m
