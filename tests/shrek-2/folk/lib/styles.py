"""Hairstyles built from the grooming kit. All work in head-local coordinates (about 0.23 m tall heads)."""
import math
import numpy as np
from kit import *
from hair import *
from surf import M
from head import falloff


def A_(a): return np.abs((np.asarray(a, float) + 180) % 360 - 180)


def scalp_of(fp):
    I = fp.I; return Scalp(fp.h.clay, (0, 0.0, I['zc'] + 0.005), I['W'] * 1.3)


def out_of(S, P, flat=0.0):
    d = P - S.c; d = d * A(1, 1 - flat, 1); return norm(d)


def flow_back(P): return np.stack([P[:, 0] + P[:, 1] * 0.3, -P[:, 2] - P[:, 1] * 0.5], 1)
def flow_side(P): return np.stack([P[:, 2] + P[:, 1] * 0.2, np.abs(P[:, 0]) - P[:, 1] * 0.6], 1)


def swept_back(g, target=(180, -30), n=16, w=0.02, th=0.006, lift=1.0, cards=0.5, spread=8, part=0.0, rise=10, front=None, layers=1):
    """Locks running from the hairline (or a parting) to a gathering point at the back."""
    S = g.S; ta, te = target
    for s in (1, -1):
        for i in range(n * layers):
            f = (i % n + 0.5 * (i // n)) / (n - 0.5); f = min(f, 1)
            lay = lift * (0.97 + 0.08 * ((i * 0.618) % 1)) + 0.06 * (i // n)
            if part is not None and part is not False:
                a0, e0 = part_pt(s, f * 0.8, float(g.line(0)) + 1, 20, part)
                via = [(s * lerp(45, 170, f ** 0.8) + g.jit(3), lerp(30, te + 40, f) + rise * math.sin(f * 3.1 + 0.3)), (s * lerp(100, 172, f ** 0.8) + g.jit(3), lerp(8, te + 10, f))]
            else:
                az = lerp(3, 165, f); a0, e0 = s * az, float(g.line(az)) + 1
                via = [(s * lerp(az, 180, 0.25), e0 + rise * (1.6 - f)), (s * lerp(az, 180, 0.65), max(e0, te) + rise * (1.3 - f))]
            keys = slerp_keys(a0, e0, s * (ta - abs(g.jit(spread))), te + g.jit(spread * 0.6), via, 5)
            g.lock(g.path(keys, 14, lay, sink=(0.3, 0.7)), w * (1 + g.jit(0.2)), th, taper=(0.6, 1.0, 0.5))
            if g.rng.random() < cards: g.card(g.path(keys, 9, lay + 0.08, 0.005, sink=(0.7, 0.9)), w * 0.9)
    return g


def hanging(g, roots, L, w=0.02, th=0.007, avoid=(), gap=0.012, out=0.5, stiff=0.4, wave=0.0, wf=1.5, flip=0.0, curl_in=0.0, cards=0.5, n=14, taper=(0.6, 1.0, 0.15), pull=None, jit=0.1, sweep_back=0.0):
    """Strands that leave the scalp along `roots` (list of paths) and fall. Returns the full paths."""
    S = g.S; paths = []; cl = [S.clay, *avoid]
    for i, P0 in enumerate(roots):
        d0 = norm(P0[-1] - P0[-3]); o = norm((P0[-1] - S.c) * A(1, 0, 1))
        d = norm(d0 + o * out + A(0, 0, -sweep_back))
        ln = (L(i) if callable(L) else L) * (1 + g.jit(jit))
        P1 = hang(P0[-1], d, ln, n, grav=1.0, stiff=stiff, avoid=cl, gap=gap, wave=wave, wf=wf, ph=g.jit(3), pull=pull, side=tuple(o))
        t = np.linspace(0, 1, n)[:, None]
        if flip: P1 = P1 + o * flip * sstep(0.6, 1, t) ** 2 + A(0, 1, 0) * flip * 0.5 * sstep(0.8, 1, t) ** 2
        if curl_in: P1 = P1 - o * curl_in * sstep(0.6, 1, t) ** 2
        P = smooth_path(resample(np.vstack([P0, P1[1:]]), n + 6), 2)
        up = norm(norm((P - S.c) * A(1, 0, 1)) + A(0, 0.6, 0) * sstep(S.c[1], S.c[1] + 0.1, P[:, 1])[:, None])
        g.lock(P, w * (1 + g.jit(0.2)), th, taper=taper, up=up)
        if g.rng.random() < cards: g.card(P[2::2] + up[2::2] * th * 1.1, w, up=up[2::2])
        paths.append(P)
    return paths


def curtain(g, a0, a1, y0, y1, r_of, n=24, rows=10, off=0.0):
    """Inner mass under hanging hair so gaps never show through. r_of(az)->(top point, bottom point)."""
    az = np.linspace(a0, a1, n); G = []
    ends = [r_of(a) for a in az]
    for t in np.linspace(0, 1, rows): G.append(np.array([lerp(p, q, t) for p, q in ends]))
    m = orient_out(grid(np.array(G)), g.S.c); m.a['t'] = m.a['g'][:, 1] * 0.8; m.fill('seed', 0.2); g.locks.append(m); return m


def bun(c, axis, r, h=0.8, n=10, seed=1, w=None, turns=0.8):
    """Coiled bun sitting at c, bulging along axis."""
    rng = np.random.default_rng(seed); axis = norm(axis); R = frame(axis); c = A(c)
    core = sphere((0, 0, 0), 1, 10, 6); core.v *= A(r * 0.92, r * 0.92, r * h * 0.9); core.xform(t=c + axis * r * h * 0.5, rot=R); core.normals(); core.fill('t', 0.1); core.fill('seed', 0.4)
    ms = [core]; w = w or r * 0.32
    for i in range(n):
        t = np.linspace(0, 1, 9); a = i / n * 2 * np.pi + t * turns * 2 * np.pi
        pol = lerp(1.9, 0.25, t) + rng.uniform(-0.1, 0.1)
        q = np.stack([np.cos(a) * np.sin(pol) * r, np.sin(a) * np.sin(pol) * r, np.cos(pol) * r * h], 1)
        P = c + axis * r * h * 0.5 + q @ R.T
        ms.append(lock(P, w * 1.3, w * 0.45, up=norm(q @ R.T), taper=(0.6, 1, 0.3), seed=rng.random(), seg=4))
    return groom_merge(ms)


def roll(P, r, up, n=7, seed=0, turns=0.7):
    """A rolled tube of hair along P (barrel curl)."""
    rng = np.random.default_rng(seed); P = np.asarray(P, float); T, B, N = frames_along(P, up); t = np.linspace(0, 1, len(P))
    env = np.minimum(1, np.sin(np.pi * t) * 2.2) * 0.7 + 0.3
    core = sweep(P, r * env * 0.9, 8, capn=1); n = min(n, 3); core.fill('seed', 0.3); ms = [core]
    for i in range(n):
        a = i / n * 2 * np.pi + t * turns * 2 * np.pi; o = B * np.cos(a)[:, None] + N * np.sin(a)[:, None]
        ms.append(lock(P + o * (r * env * 0.85)[:, None], r * 0.7, r * 0.25, up=o, taper=(0.5, 1, 0.4), seed=rng.random(), seg=4))
    return groom_merge(ms)


def short_crop(g, n=70, L=40, w=0.014, th=0.006, crown=(180, 62), wave=6, lift=1.0, cards=0.4, swirl=0.0, sweep_=0.0, flick=0.0):
    """Short hair radiating from the crown. sweep_ pushes the front sideways (deg)."""
    for i in range(n):
        az = (i * 137.5) % 360 - 180; e0 = float(g.line(az))
        f = (i * 0.7548) % 1
        e_end = lerp(e0 - 2, 70, f ** 1.3 * 0.8)
        ln = L * (1 + g.jit(0.25))
        front = float(sstep(90, 20, abs(az)))
        da = swirl + sweep_ * front
        a1 = az + da * 0.5; a0 = az - da * 0.5
        e_st = min(88, e_end + ln)
        wv = wave * g.jit(1)
        keys = [(a0 * 1.0 + (crown[0] - a0) * 0.0, e_st), (lerp(a0, a1, 0.5) + wv, lerp(e_st, e_end, 0.5)), (a1, e_end)]
        lay = lift * (0.95 + 0.2 * g.rng.random())
        P = g.path(keys, 9, lay, sink=(0.6, 0.9))
        if flick: t = np.linspace(0, 1, 9)[:, None]; P = P + norm(P - g.S.c) * flick * t ** 2 * g.rng.random()
        g.lock(P, w * (1 + g.jit(0.25)), th, taper=(0.6, 1, 0.3), seg=5)
        if g.rng.random() < cards: g.card(P + norm(P - g.S.c) * th, w, cols=2)
    return g


def fringe(g, a0=70, e_top=25, n=40, w=0.014, th=0.006, down=1.0, back=0.3, cards=0.4, L=30):
    """Horseshoe of hair around the sides and back (bald crown)."""
    for i in range(n):
        s = 1 if i % 2 else -1; f = ((i // 2) + 0.5 * (i % 2)) / (n / 2)
        az = lerp(a0, 180, f); e0 = float(g.line(az)); et = e_top(az) if callable(e_top) else e_top
        k = (i * 0.618) % 1; es = lerp(e0 + 8, et, k)
        keys = [(s * az, es), (s * (az + 6 * back * 3), es - L * 0.5 * down), (s * (az + 10 * back * 3), max(es - L * down, e0 - 6))]
        P = g.path(keys, 7, 0.9 + 0.3 * g.rng.random(), sink=(0.3, 0.8))
        g.lock(P, w, th, taper=(0.5, 1, 0.25), seg=5)
        if g.rng.random() < cards: g.card(P + norm(P - g.S.c) * th, w, cols=2)
    return g


def band_shell(g, a0, e_top, n=30, rows=7, k=0.8):
    """Shell for a horseshoe fringe."""
    az = np.linspace(a0, 360 - a0, n); e0 = g.line(az); et = (e_top(A_(az)) if callable(e_top) else e_top + 0 * az)
    end = sstep(0, 18, np.minimum(az - a0, 360 - a0 - az))
    G = []
    for t in np.linspace(0, 1, rows):
        el = lerp(e0 - 2, lerp(e0 + 2, et, end), t)
        G.append(g.S.at(az, el, g.V(az, el) * k * np.sin(np.pi * t) ** 0.6 * end - 0.003))
    m = orient_out(grid(np.array(G)), g.S.c); m.fill('t', 0.1); m.fill('seed', 0.5); g.locks.append(m); return m


def hair_do(c, lk, H, cards, mat, cmat, hang_=None, name='hair'):
    """Put a groom on a Char. hang_: (y_top, y_bot, kind) in head space lets the lower hair swing."""
    from wardrobe import to_world, wear_head
    fp, sk = c.fp, c.sk
    ms = [(to_world(fp, H), mat, 'body')] + ([(to_world(fp, cards), cmat, 'body:cards')] if cards is not None else [])
    if hang_:
        y0, y1, kind = hang_[:3]; S = scalp_of(fp); R = S.R
        chains = []
        for j, (az, nm) in enumerate(((100, 'hl'), (180, 'hb'), (-100, 'hr'))):
            d = A(math.sin(math.radians(az)), 0, math.cos(math.radians(az)))
            p0 = S.c * A(1, 0, 1) + d * R * 0.85 + A(0, y0, 0); p1 = p0 + A(0, (y1 - y0) * 0.5, 0) + d * 0.01; p2 = p0 + A(0, y1 - y0, 0) + d * 0.015
            chains.append((az, sk.chain(f'{name}_{nm}', 'head', fp.W(np.array([p0, p1, p2])), k='spring', s=kind, col=0, stiff=hang_[3] if len(hang_) > 3 else 1.0)))
        for m, _, _ in ms:
            L = m.a['lp']; az, _e = S.ang(L); t = np.clip((y0 - L[:, 1]) / (y0 - y1), 0, 1)
            W = sk.zeros(len(L)).astype(float)
            # angular blend between the three chains
            u = np.where(az < -45, az + 360, az)
            u = np.clip(u, 100, 260); seg = (u > 180).astype(int); f = (u - 100 - seg * 80) / 80
            a = sstep(0, 0.35, t); b = sstep(0.4, 0.9, t)
            W[:, sk.idx['head']] = 1 - a
            for j, (_, ch) in enumerate(chains):
                wj = np.where(seg == j, 1 - f, 0) + np.where(seg + 1 == j, f, 0)
                W[:, sk.idx[ch[0]]] += wj * a * (1 - b); W[:, sk.idx[ch[1]]] += wj * a * b
            m.w = W.astype(np.float32)
    for m, mt, grp in ms: lk.add(m, mt, None if hang_ else 'head', group=grp, name=name)
    return ms[0][0]


# ====================================================================== complete styles
# Each returns (hair mesh, card mesh or None). `line` functions are shared with scalp painting.

def line_short(**kw): return hairline(**{**dict(front=40, temple=36, side=8, back=-42, burn=14), **kw})
def line_long(**kw): return hairline(**{**dict(front=38, temple=30, side=6, back=-45, burn=8), **kw})


def wavy_crop(fp, line=None, vol=0.014, fore=0.012, lock_=True, seed=3, n=64):
    """Short, tousled waves with a forelock falling on the brow."""
    S = scalp_of(fp); line = line or line_short()
    V = lambda a, el: (vol + fore * gauss(A_(a) - 15, 40) * gauss(el - 55, 22)) * (1 - 0.5 * sstep(10, -35, el))
    g = Groom(S, line, V, seed); g.shell(flow=flow_back, k=0.95)
    short_crop(g, n, 60, 0.022, 0.0055, wave=12, sweep_=30, flick=0.004, cards=0.4, lift=1.0)
    # front swept up and to one side
    for i in range(12):
        az = lerp(-40, 40, i / 11); e = float(line(az))
        keys = [(az, e), (az + 8, e + 14), (az + 22 + g.jit(6), e + 26 + g.jit(5))]
        g.lock(g.path(keys, 8, 1.1, 0.002, sink=(0.2, 0.6)), 0.018, 0.006, taper=(0.6, 1, 0.3), seg=5)
    if lock_:
        for i in range(4):
            o = i * 5 - 6
            P = over(S, [(o + 20, 68, 0.012), (o + 8, 55, 0.026), (o - 2, 42, 0.022), (o - 4 + i, 31 + i * 1.5, 0.012), (o + 4, 27 + i * 2, 0.010)], 12)
            g.lock(P, 0.011, 0.005, taper=(0.7, 1, 0.15), seg=5)
    return g.mesh(0.7), g.cardmesh()


def mane_bob(fp, line=None, L=0.13, vol=0.020, flip=0.03, wave=0.008, avoid=(), part=0.0, seed=5, n=16, front_open=1.0, curl_in=0.0, w=0.022, lift=0.012):
    """Parted hair falling to the jaw or shoulders, ends flicked out."""
    S = scalp_of(fp); line = line or line_long()
    V = lambda a, el: vol + lift * gauss(A_(a) - 35, 30) * gauss(el - 50, 25)
    g = Groom(S, line, V, seed); g.shell(flow=flow_side)
    roots, lens = [], []
    for lay in range(2):
        for s in (1, -1):
            for i in range(n):
                f = (i + 0.5 * lay) / n
                a0, e0 = part_pt(s, f, float(line(0)) + 2, 35, part)
                a1 = lerp(68 + 10 * front_open, 178, f ** 0.9)
                e1 = lerp(5, -15, f)
                keys = slerp_keys(a0, e0, s * a1, e1, [(s * lerp(40, 175, f ** 0.8), lerp(42, 45, f))], 4)
                roots.append(g.path(keys, 9, 0.8 + 0.3 * lay + 0.08 * g.rng.random(), sink=(0.3, 1.0))); lens.append(L * lerp(0.75, 1.0, min(1, f * 2.5)) * (1 - 0.08 * lay))
    hanging(g, roots, lambda i: lens[i], w, 0.008, avoid, gap=vol * 0.9, out=0.35, stiff=0.5, wave=wave, wf=1.2, flip=flip, curl_in=curl_in, cards=0.4, n=12, taper=(0.5, 1.0, 0.2), sweep_back=0.15)
    # backing curtain
    def ends(az):
        p = S.at(az, 10, vol * 0.6); d = norm((p - S.c) * A(1, 0, 1)); return p, p + d * 0.012 + A(0, -L * 0.85, 0)
    curtain(g, 80, 280, 0, 0, ends)
    m = g.mesh(0.0); d = m.v - S.c; d[:, 1] = np.maximum(d[:, 1], 0) + 0.01; m.n = norm(lerp(m.n, norm(d), 0.55))
    return m, g.cardmesh()


def pulled_back(fp, line=None, vol=0.018, target=(180, -25), part=0.0, puff=0.012, seed=4, n=15, w=0.022, rise=12, side=0.0, frame_=0.0, drop=0.07):
    """Hair gathered to one point at the back. Returns (mesh, cards, root point)."""
    S = scalp_of(fp); line = line or line_long()
    V = lambda a, el: (vol + puff * gauss(A_(a) - 45, 40) * gauss(el - 38, 28) + side * gauss(A_(a) - 80, 32) * gauss(el + 2, 30)) * (1 - 0.6 * sstep(130, 180, A_(a)) * sstep(target[1] + 40, target[1], el))
    g = Groom(S, line, V, seed); g.shell(flow=flow_side if part is not None else flow_back, k=0.97, n=48, rows=13)
    swept_back(g, target, n, w * 1.2, 0.005, part=part, rise=rise, cards=0.45)
    if part is not None:
        for s in (1, -1):
            for i in range(4):
                keys = slerp_keys(s * (4 + i * 8), float(line(4 + i * 8)), s * (125 + i * 8), target[1] + 12 - i * 2, [(s * (40 + i * 4), 32 - i * 2), (s * (75 + i * 3), 14 - i * 3)], 4)
                g.lock(g.path(keys, 12, 1.06 + 0.03 * i, 0.002, sink=(0.2, 0.5)), w * 0.9, 0.005, taper=(0.5, 1, 0.3))
                g.card(g.path(keys, 9, 1.18, 0.007, sink=(0.6, 0.8)), w * 0.7)
    for i in range(6):
        o = (i - 2.5) * 16
        g.lock(g.path([(180 + o * 1.5, 75), (180 + o * 1.3, lerp(75, target[1], 0.4)), (180 + o, lerp(75, target[1], 0.75)), (180 + o * 0.3, target[1])], 10, 1.03 + 0.03 * (i % 2), sink=(0.6, 0.7)), w * 1.2, 0.005, taper=(0.5, 1, 0.5))
    root = S.at(target[0], target[1], 0.01)
    if frame_:
        # full side masses that fall beside the face and sweep back to the gathering point
        W = fp.I['W']
        for s in (1, -1):
            core = []
            for i in range(9):
                f = i / 8; a0, e0 = part_pt(s, f * 0.35, float(line(0)) + 2, 40, part or 0)
                p0 = S.at(a0, e0, 0.004); p1 = S.at(s * (35 + f * 40), 48 - f * 5, vol + puff * 0.8)
                p2 = A(s * (W + frame_ * (0.8 + 0.3 * math.sin(f * 3))), 0.0 - 0.01 * f, lerp(0.035, -0.05, f))
                p3 = A(s * (W + frame_ * 0.7), -drop * (1 - 0.3 * f), lerp(0.015, -0.06, f))
                p4 = lerp(p3, root, 0.6) + A(s * 0.02, -0.005, -0.01)
                P = clear(curve([p0, p1, p2, p3, p4, root + A(s * 0.01, 0, 0.01)], 18), [fp.h.clay], 0.008)
                up = norm((P - S.c) * A(1, 0.5, 1))
                g.lock(P + up * 0.004 * (i % 2), w * 1.3, 0.010, taper=(0.5, 1.0, 0.4), up=up, prof=lambda t: pchip([(0, 0.5), (0.3, 1.0), (0.65, 1.0), (1, 0.4)], t))
                if i % 2 == 0: g.card(P[2::2] + up[2::2] * 0.011, w, up=up[2::2])
                core.append(P)
            C = np.mean(core, 0)[2:-1]; C = C - norm(C - S.c) * 0.008
            t = np.linspace(0, 1, len(C)); rr = np.sin(np.pi * t) ** 0.6
            cm = sweep(C, np.stack([0.045 * rr + 0.005, frame_ * 0.6 * rr + 0.004], 1), 10, up=norm(C - S.c), capn=1); cm.fill('seed', 0.3); g.locks.append(cm)
    return g.mesh(0.75), g.cardmesh(), root


def updo(fp, c, r, line=None, vol=0.012, seed=2, n=36, twist=40, w=0.02, lean=0.0, core_e=2.0, blend=0.06):
    """Hair swept up into a tall mass centred at c with radii r."""
    S = scalp_of(fp); line = line or line_long(front=40, temple=32, side=10, back=-40, burn=6)
    c, r = A(c), A(r)
    mass = Clay(); mass.ref(fp.h.clay, vol * 0.8, k=0); mass.ell(c, r, (lean, 0, 0), k=blend, e=core_e)
    # sample the combined volume from a spine between skull centre and mass centre
    top = c + A(0, r[1], 0)
    def at(az, t, off=0.0):
        az, t = np.broadcast_arrays(np.asarray(az, float), np.asarray(t, float))
        e0 = line(az); p0 = S.at(az, e0, 0)
        a = np.radians(az + twist * t); 
        # origin climbs the spine; rays fan from the hairline direction up to vertical
        o = lerp(S.c, c, sstep(0.1, 0.7, t)[..., None])
        d0 = norm(p0 - S.c); el = np.arcsin(np.clip(d0[..., 1], -1, 1)); el2 = lerp(el, np.radians(88), t ** 1.3)
        d = np.stack([np.sin(a) * np.cos(el2), np.sin(el2), np.cos(a) * np.cos(el2)], -1)
        sh = d.shape; dd = d.reshape(-1, 3); oo = np.broadcast_to(o, sh).reshape(-1, 3)
        h = mass.cast(oo, dd, 0.6, mode=2); h[h < 0] = 0.05
        return (oo + dd * (h + np.broadcast_to(off, sh[:-1]).ravel())[:, None]).reshape(sh)
    g = Groom(S, line, lambda a, e: vol + 0 * a, seed)
    az = np.linspace(-180, 180, 40, endpoint=False); ts = np.linspace(0, 1, 16)
    G = np.array([at(az, np.full(40, t), -0.004 * (1 - sstep(0, 0.1, t)) - 0.002) for t in ts])
    sh = orient_out(grid(G, close_u=True), S.c); sh.fill('t', 0.1); sh.fill('seed', 0.4); g.locks.append(sh)
    for i in range(n):
        a0 = i / n * 360 - 180 + g.jit(3); t = np.linspace(0.0, 0.97, 14)
        off = 0.006 * sstep(0, 0.2, t) + 0.002 * ((i * 0.618) % 1) - 0.005
        P = at(a0 + 0 * t, t, off); P = smooth_path(P, 2)
        up = norm(P - lerp(S.c, c, sstep(0.1, 0.7, t)[:, None]))
        g.lock(P, w * 1.2 * (1 + g.jit(0.2)), 0.0045, taper=(0.7, 1, 0.4), up=up)
        if i % 3 == 0: g.card(P[1::2] + up[1::2] * 0.006, w * 0.9, up=up[1::2])
    m = g.mesh(0); m.n = norm(lerp(m.n, mass.n(m.v, 0.006), 0.8))
    return m, g.cardmesh()


TONSURE = hairline(front=70, temple=60, side=10, back=-42, burn=10)


def tonsure(fp, line=None, vol=0.024, a0=66, top=30, seed=6, n=80):
    """Fringe of hair around a bald crown."""
    S = scalp_of(fp); line = line or TONSURE
    et = lambda a: top + 10 * sstep(90, 160, a) - 4 * sstep(100, 70, a)
    g = Groom(S, line, lambda a, el: vol * (1 - 0.4 * sstep(et(A_(a)) - 15, et(A_(a)) + 5, el)) * (1 + 0.3 * gauss(A_(a) - 105, 25)) + 0 * a, seed)
    band_shell(g, a0, et, k=0.95)
    for i in range(n):
        s = 1 if i % 2 else -1; f = ((i // 2) + 0.5 * (i % 2)) / (n / 2)
        az = lerp(a0 + 3, 178, f); e0 = float(line(az)); e1 = float(et(az)); k = (i * 0.618) % 1
        es = lerp(e0 + 14, e1, k); ee = max(e0 - 5, es - 30)
        keys = [(s * az, es), (s * (az + 10), lerp(es, ee, 0.5)), (s * (az + 16 + g.jit(4)), ee)]
        P = g.path(keys, 7, 1.0 + 0.25 * g.rng.random(), 0.002, sink=(0.4, 1.0))
        g.lock(P, 0.016, 0.007, taper=(0.6, 1, 0.3), seg=5)
        if i % 2: g.card(P + norm(P - S.c) * 0.008, 0.016, cols=2)
    return g.mesh(0.6), g.cardmesh()
