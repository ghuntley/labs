"""Light baked per vertex for an interior: area sources with soft shadows and falloff, shaped by the facing of each
surface, and one diffuse bounce gathered through the room. Replaces the stock volume bake for the set it is given.

    B = Bake(s)
    B.panel(centre, across, up, power, ch=0)     # a window; emits toward across x up
    B.bulb(p, power, ch=1, r=.1, to=None, cone=.8)
    B.beam(centre, across, up, direction, power)  # sunlight through the same opening
    B.install()
Channel 0 is daylight and channel 1 lamplight, as in scene.py."""
import math, time
import numpy as np
import scene
from kit import nrm, V


class Bake:
    def __init__(s, st, bounce=.55, floor=(.03, .02), gamma=.75, wrap=.35, gain=(1, 1), rays=10, cell=.06):
        s.st, s.src, s.bounce, s.floor, s.gamma, s.wrap, s.gain, s.rays, s.cell = st, [], bounce, np.array(floor, float), gamma, wrap, np.array(gain, float), rays, cell

    def _w(s, p): return s.st.w(p)
    def _d(s, d): return s.st.R @ np.asarray(d, float)

    def panel(s, c, across, up, power=1., ch=0, n=(3, 4), reach=14., lean=None):
        """A rectangle of light centred on c with half-extents `across` and `up`. `lean` (world-local dir, k) favours one direction."""
        c, a, u = s._w(c), s._d(across), s._d(up); N = nrm(np.cross(a, u))
        P = np.array([c + a * ((i + .5) / n[0] * 2 - 1) + u * ((j + .5) / n[1] * 2 - 1) for i in range(n[0]) for j in range(n[1])])
        area = 4 * np.linalg.norm(a) * np.linalg.norm(u)
        s.src.append(dict(P=P, N=N, pw=power * area, ch=ch, reach=reach, soft=area / 3, lean=None if lean is None else (nrm(s._d(lean[0])), lean[1])))
        return s

    def bulb(s, p, power=1., ch=1, r=.12, to=None, cone=.9, reach=8., n=4, skip=.0):
        """A small round source, or a spot aimed at `to` with half-angle `cone`."""
        c = s._w(p); k = np.arange(n) + .5; a = k * 2.4; y = 1 - 2 * k / n; q = np.sqrt(1 - y * y)
        P = c + np.stack([q * np.cos(a), y, q * np.sin(a)], 1) * r
        s.src.append(dict(P=P, N=None, pw=power, ch=ch, reach=reach, soft=.25 + r * r * 4, to=None if to is None else nrm(s._w(to) - c), cone=math.cos(cone), skip=skip))
        return s

    def beam(s, c, across, up, d, power=1., ch=0, soft=.04, reach=14.):
        """Parallel light let in through the opening at c and travelling along d, with edges softened by `soft` radians."""
        c, a, u, d = s._w(c), s._d(across), s._d(up), nrm(s._d(d))
        s.src.append(dict(beam=True, c=c, a=a, u=u, d=d, pw=power, ch=ch, soft=soft, reach=reach))
        return s

    def _beam(s, L, rc, Vec, X, Nn, rng):
        c, a, u, d = L['c'], L['a'], L['u'], L['d']; N = nrm(np.cross(a, u))
        t = ((X - c) @ N) / (d @ N)  # distance travelled from the plane of the opening
        Q = X - t[:, None] * d - c
        i, j = Q @ a / (a @ a), Q @ u / (u @ u)
        near = np.where((t > 0) & (t < L['reach']) & (np.abs(i) < 1.4) & (np.abs(j) < 1.4))[0]
        acc = np.zeros(len(near))
        if not len(near): return near, acc
        P = X[near]; k = s.rays
        for _ in range(k):
            D = nrm(-d + rng.normal(0, L['soft'], (len(near), 3)))
            tt = ((c - P) @ N) / (D @ N); Q = P + D * tt[:, None] - c
            ok = (np.abs(Q @ a / (a @ a)) < 1) & (np.abs(Q @ u / (u @ u)) < 1)
            e = np.where(ok, L['pw'], 0.) * np.clip(1 - (tt / L['reach']) ** 2, 0, 1)
            if Nn is not None: e = e * np.clip(((D * Nn[near]).sum(1) + s.wrap * .5) / (1 + s.wrap * .5), 0, 1)
            idx = np.where(e > 0)[0]
            vis = np.fromiter((rc(Vec(o), dd, max(0., l))[0] is None for o, dd, l in zip(P[idx].tolist(), D[idx].tolist(), tt[idx].tolist())), float, len(idx))
            acc[idx] += e[idx] * vis
        return near, acc / k

    def direct(s, bvh, X, Nn=None, rng=None):
        rc, Vec = bvh.ray_cast, scene.Vector
        out = np.zeros((len(X), 2)); rng = rng or np.random.default_rng(3)
        for L in s.src:
            if L.get('beam'):
                near, acc = s._beam(L, rc, Vec, X, Nn, rng); out[near, L['ch']] += acc; continue
            P = L['P']; m = len(P); C = P.mean(0)
            near = np.where(np.linalg.norm(X - C, axis=1) < L['reach'])[0]
            if not len(near): continue
            Q = X[near]; acc = np.zeros(len(near))
            # each vertex sees a rotated handful of the samples
            k = min(m, s.rays); off = rng.integers(0, m, len(near))
            for j in range(k):
                S = P[(off + j * max(1, m // k)) % m]; D = S - Q; d2 = (D * D).sum(1); d = np.sqrt(d2) + 1e-6; D /= d[:, None]
                e = L['pw'] / (d2 + L['soft']) * np.clip(1 - (d / L['reach']) ** 4, 0, 1)
                if L['N'] is not None:
                    e = e * np.clip(-(D @ L['N']), 0, 1)
                    if L['lean'] is not None: ld, lk = L['lean']; e = e * ((1 - lk) + lk * 2.5 * np.clip(-(D @ ld), 0, 1) ** 4)
                elif L['to'] is not None:
                    cs = -(D @ L['to']); e = e * np.clip((cs - L['cone']) / max(.05, (1 - L['cone']) * .6), 0, 1)
                if Nn is not None:
                    f = (D * Nn[near]).sum(1); e = e * np.clip((f + s.wrap) / (1 + s.wrap), 0, 1)
                idx = np.where(e > L['pw'] * 2e-4)[0]; skip = L.get('skip', 0)
                Ql, Dl, dl = Q[idx].tolist(), D[idx].tolist(), (d[idx] - skip).tolist()
                vis = np.fromiter((rc(Vec(o), dd, max(0., l))[0] is None for o, dd, l in zip(Ql, Dl, dl)), float, len(idx))
                acc[idx] += e[idx] * vis
            out[near, L['ch']] += acc / k
        return out

    def install(s):
        st = s.st
        if not st.emit: st.light(0, 1, 0, power=.001, kind='fill')
        base_emit = scene.emit_groups; save = st.save
        def volume(bvh, bounds):
            s.bvh = bvh; s.bounds = bounds; return s.volume(bvh, bounds)
        def emit(pk, arrs, bake=None, prefix='', rel=None):
            if bake is not None and getattr(s, 'E', None) is not None: s.vertices(arrs, bake)
            return base_emit(pk, arrs, bake, prefix, rel)
        def run(**k):
            st.volume = volume; scene.emit_groups = emit
            try: save(**k)
            finally: scene.emit_groups = base_emit
        st.save = run
        return s

    def volume(s, bvh, bounds):
        t0 = time.time(); rc, Vec = bvh.ray_cast, scene.Vector
        lo, hi = np.array(bounds[0], float), np.array(bounds[1], float); size = hi - lo
        cell = max(.4, (np.prod(size) / 9000) ** (1 / 3)); N = np.maximum(2, np.ceil(size / cell).astype(int) + 1); step = size / (N - 1)
        s.lo, s.N, s.step = lo, N, step
        G = np.stack(np.meshgrid(*[lo[i] + np.arange(N[i]) * step[i] for i in range(3)], indexing='ij'), -1).reshape(-1, 3)
        Gi = np.clip(G, lo + .12, hi - .12)
        D = s.direct(bvh, Gi).reshape(*N, 2)
        # bounce: light thrown back from the surfaces around a coarser lattice of probes
        H = scene.hemi(24, 0); dirs = np.concatenate([H[:, [0, 2, 1]], H[:, [0, 2, 1]] * [1, -1, 1]])
        sub = (slice(None, None, 2),) * 3; Gc = Gi.reshape(*N, 3)[sub].reshape(-1, 3)
        hits, own = [], []
        for i, o in enumerate(Gc.tolist()):
            for d in dirs.tolist():
                h = rc(Vec(o), d, 20.)
                if h[0] is not None:
                    n = np.array(h[1]); n = n if n @ d < 0 else -n; hits.append((np.array(h[0]) + n * .03, n)); own.append(i)
        B = np.zeros((len(Gc), 2))
        if hits:
            hp = np.array([h[0] for h in hits]); hn = np.array([h[1] for h in hits])
            key = np.round(np.c_[hp * 3, hn]).astype(int); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
            E = s.direct(bvh, hp[first], hn[first])[inv.ravel()]
            np.add.at(B, np.array(own), E / len(dirs))
        B = B.reshape(*D[sub].shape)
        idx = [np.minimum((np.arange(N[i]) + 0) // 2, B.shape[i] - 1) for i in range(3)]
        B = _blur(B[idx[0]][:, idx[1]][:, :, idx[2]], 2) * s.bounce * 2.2
        s.B = B
        E = _blur(D, 1) * .6 + B
        s.scale = np.array([max(np.percentile(E[..., c], 99), 1e-4) for c in range(2)])
        s.E = s.tone(E)
        print(f'  bake volume {time.time() - t0:.1f}s', flush=True)
        sample = lambda P: s.look(s.E, P)
        sample.meta = dict(lo=[round(float(x), 3) for x in lo], size=[round(float(x), 3) for x in size], n=[int(x) for x in N])
        sample.data = np.round(s.E.transpose(2, 1, 0, 3) * 255)
        return sample

    def tone(s, E):
        live = np.array([any(L['ch'] == c for L in s.src) for c in range(2)], float)
        return np.clip((np.clip(E / s.scale, 0, 4) ** s.gamma) * s.gain + s.floor, 0, 1) * live

    def look(s, A, P):
        q = np.clip((P - s.lo) / s.step, 0, s.N - 1.001); i = q.astype(int); f = q - i; out = 0
        for dx in (0, 1):
            for dy in (0, 1):
                for dz in (0, 1):
                    w = (f[:, 0] if dx else 1 - f[:, 0]) * (f[:, 1] if dy else 1 - f[:, 1]) * (f[:, 2] if dz else 1 - f[:, 2])
                    out = out + A[i[:, 0] + dx, i[:, 1] + dy, i[:, 2] + dz] * w[:, None]
        return out

    def vertices(s, arrs, bake):
        t0 = time.time(); mats = [m for m in arrs if m not in scene.NOBAKE]
        X = np.concatenate([arrs[m][0] for m in mats]); Nn = np.concatenate([arrs[m][1] for m in mats])
        key = np.round(np.c_[X / s.cell, Nn * 1.5]).astype(np.int64)
        _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.ravel()
        P, Q = X[first], Nn[first]
        D = s.direct(s.bvh, P + Q * .025, Q)
        B = s.look(s.B, P + Q * .3)
        # bounced light arrives mostly from the open room
        E = s.tone(D * .8 + B)[inv]
        o = 0
        for m in mats:
            n = len(arrs[m][0]); b = bake[m]; b[:, 1:3] = np.maximum(E[o:o + n] * (.3 + .7 * b[:, :1]), [.005, 0]); o += n
        print(f'  bake {len(P)} points {time.time() - t0:.1f}s', flush=True)


def _blur(a, k=1):
    for _ in range(k):
        for ax in range(3):
            p = np.pad(a, [(1, 1) if i == ax else (0, 0) for i in range(4)], mode='edge')
            sl = lambda o: tuple(slice(o, o + a.shape[i]) if i == ax else slice(None) for i in range(4))
            a = (p[sl(0)] + 2 * p[sl(1)] + p[sl(2)]) / 4
    return a


def tessellate(st, edge=.4, least=.12):
    """Splits large triangles so that baked light has somewhere to land."""
    for m, L in st.g.items():
        if m in scene.NOBAKE: continue
        out = []
        for v, n, uv, c, t in L:
            A = v[t]; ar = np.linalg.norm(np.cross(A[:, 1] - A[:, 0], A[:, 2] - A[:, 0]), axis=1) / 2
            el = np.max([np.linalg.norm(A[:, i] - A[:, (i + 1) % 3], axis=1) for i in range(3)], 0)
            big = (el > edge * 1.3) & (ar > least * .25)
            if not big.any(): out.append((v, n, uv, c, t)); continue
            D = np.concatenate([v, n, uv, c], 1); keep = [t[~big]]; extra = []; o = len(v)
            for k in sorted(set(np.minimum(np.ceil(el[big] / edge), 24).astype(int))):
                T = t[big & (np.minimum(np.ceil(el / edge), 24).astype(int) == k)]
                W, idx = [], {}
                for i in range(k + 1):
                    for j in range(k + 1 - i): idx[i, j] = len(W); W.append((1 - (i + j) / k, i / k, j / k))
                F = []
                for i in range(k):
                    for j in range(k - i):
                        F.append((idx[i, j], idx[i + 1, j], idx[i, j + 1]))
                        if i + j < k - 1: F.append((idx[i + 1, j], idx[i + 1, j + 1], idx[i, j + 1]))
                W, F = np.array(W), np.array(F)
                extra.append(np.einsum('wv,tvc->twc', W, D[T]).reshape(-1, 11)); keep.append((F[None] + o + np.arange(len(T))[:, None, None] * len(W)).reshape(-1, 3)); o += len(T) * len(W)
            D = np.concatenate([D] + extra)
            out.append((D[:, :3], nrm(D[:, 3:6]), D[:, 6:8], D[:, 8:11], np.concatenate(keep)))
        st.g[m] = out
