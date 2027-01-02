"""Eyes, teeth, tongue, lashes, brows and the default paint of a face."""
import math, numpy as np
from sdf import *
from geo import *
from head import rotv


def eyeball(E, n=24, iris='#6b4a2a', iris2=None, pupil=0.42, white='#f1ebe2', ring=None, slit=0.0, size=None):
    """Left eyeball looking along E.gaze. Vertex colours carry a simple iris; `euv` holds the iris-plane coordinates
    the eye shader draws from."""
    size = size or E.iris
    F = look(E.gaze, E.F[:, 1])
    # rings dense over the iris
    ang_i = math.asin(min(size, 0.95))
    angs = np.concatenate([np.linspace(0, ang_i, max(4, n // 4))[:-1], [ang_i * 0.97, ang_i * 1.06], np.linspace(ang_i * 1.25, math.pi * 0.8, max(4, n // 4))])
    th = np.arange(n) / n * TAU
    A_, T_ = np.meshgrid(angs, th, indexing='ij')
    bulge = 1 + 0.035 * np.clip(1 - (A_ / ang_i) ** 2, 0, 1)
    L = np.stack([np.sin(A_) * np.cos(T_), np.sin(A_) * np.sin(T_), np.cos(A_)], -1) * bulge[..., None]
    P = E.c + (L * E.r) @ F.T
    euv = np.stack([L[..., 0] / size, L[..., 1] / size], -1)
    euv = np.where((A_ > math.pi / 2)[..., None], unit(np.concatenate([euv, np.zeros_like(euv[..., :1])], -1))[..., :2] * 3, euv)
    m = grid(P, close_u=True, uv=euv).weld(E.r * 1e-4)
    m.outward(E.c)
    m.a['uv'] = m.a.pop('duv'); m.a.pop('t', None)
    r = np.linalg.norm(m['uv'], axis=1)
    c1 = hexc(iris); c2 = hexc(iris2) if iris2 else np.minimum(c1 * 1.5 + 0.08, 1); cr = hexc(ring) if ring else c1 * 0.35
    col = np.tile(hexc(white), (len(m), 1)) * (1 - 0.25 * sstep(1.3, 2.6, r))[:, None]
    ic = mix(c2, c1, sstep(0.3, 0.8, r)[:, None]); ic = mix(ic, cr, sstep(0.8, 1.0, r)[:, None])
    col = np.where((r < 1.02)[:, None], ic, col); col = np.where((r < pupil)[:, None], 0.02, col)
    m.paint(col, 'gloss')
    return m


def eyes(H, n=24, **kw):
    l = eyeball(H.eye, n, **kw).bind('eyeL')
    return l.both()


def paint_face(H, skin, lip=None, lipw=0.6, blush=None, blushw=0.25, lid=None, lidw=0.3, socket=0.12, mouth='#5a1c1c', liner=None, linerw=0.0, mat='skin', nose=0.0, var=0.04):
    m = H.skin; V = m.v; E = H.eye; lm = H.lm
    Vm = V.copy(); Vm[:, 0] = np.abs(Vm[:, 0])
    feat, ft, fa, fu = m['feat'], m['ft'], m['fa'], m['fu']
    m.paint(skin, mat)
    base = hexc(skin)
    if var:
        nz = noise(V / H.size * 5 + 3.1, 3); nz2 = noise(V / H.size * 17, 2)
        m.a['col'] = m.a['col'] * (1 + var * nz + var * 0.5 * nz2)[:, None]
    bl = hexc(blush) if blush else np.clip(base * [1.12, 0.82, 0.78], 0, 1)
    g = lambda c, r: np.exp(-(((Vm - c) / r) ** 2).sum(1))
    cr = max(E.r * 1.8, H.mw * 0.6)
    bm = g(lm['cheek'], cr * 1.1)
    m.tint(bl, bm * blushw)
    if nose: m.tint(bl, g(lm['nose'], cr * 0.6) * nose)
    m.a['blush'] = np.clip(bm * 1.2 + g(lm['nose'], cr * 0.7) * 0.5, 0, 1) * (ft >= 0)
    # sockets
    de = H.de
    sock = np.exp(-(de / (E.r * 0.9)) ** 2) * (ft >= 0)
    m.shade(1 - socket * sock)
    if lid is not None: m.tint(lid, ((feat == 1) & (fu > 0)) * (1 - sstep(0.3, 0.9, ft)) * lidw)
    # lips
    lc = hexc(lip) if lip else np.clip(base * [0.95, 0.68, 0.66], 0, 1)
    lw = np.where(feat == 2, (1 - sstep(0.75, 1.15, ft)) * (1 - 0.5 * sstep(0.85, 1, fa)), 0)
    m.tint(lc, lw * lipw); m.a['lip'] = lw * (ft > -0.5)
    # lash line
    if liner is not None or linerw:
        ll = ((feat == 1) & (ft <= 0.01)) * np.where(fu > 0, 1.0, 0.45)
        m.tint(liner or '#2a1a14', ll * linerw)
    # inside of lids and mouth
    m.tint('#b06058', ((feat == 1) & (ft < 0)) * 0.7)
    inner = (feat == 2) & (ft < 0)
    mc = hexc(mouth)
    t_in = sstep(0.1, 0.45, -ft) * inner
    m.tint(mc, t_in)
    m.a['col'][inner] *= (1 - 0.6 * sstep(0.4, 1.0, -ft[inner]))[:, None]
    m.a['mat'][inner & (ft < -0.3)] = MAT['mouth']
    # occlusion
    ao = H.sc.ao(V, H.normals(), H.size * 0.25)
    ao = 0.35 + 0.65 * ao
    ao = np.where(inner, mix(0.8, 0.15, sstep(0.1, 0.8, -ft)), ao)
    ao = np.where((feat == 2) & (ft >= 0) & (ft < 0.4), ao * mix(0.6, 1, sstep(0, 0.4, ft)), ao)
    ao = np.where((feat == 1) & (ft < 0), 0.6, ao)
    m.a['ao'] = ao
    m.a['sss'] = np.zeros(len(m))
    return m


def teeth(face, n=7, h=None, w=1.0, depth=None, col='#efe6d0', gum='#9c4a48', span=0.75, lower=True, upper=True,
          point=0.0, canine=0.0, gap=0.06, drop=0.0, lift=0.0, lscale=0.8, jitter=0.0, seed=1, detail=1, sizes=None, tilt=0.0, lback=None, over=0.12, gums=True, skip=()):
    """Rows of teeth on the head's dental arch."""
    H = face.H; u = face.u; up = H.mup; rng = np.random.default_rng(seed)
    h = h or min(u * 0.24, H.cavh * 0.62); lback = h * 0.28 if lback is None else lback
    ss = np.linspace(0, 1, 80); path = H.arch(ss)
    L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))]); total = L[-1] * span
    at = lambda d: np.stack([np.interp(d, L, path[:, c]) for c in range(3)], -1)
    sizes = np.array((list(sizes) if sizes is not None else [1.2, 1.05, 1.0]) + [1.0] * n)[:n]
    edges = np.concatenate([[0], np.cumsum(sizes)]) / sizes.sum() * total
    out = []
    for row in ([1] if upper else []) + ([-1] if lower else []):
        sc = 1.0 if row > 0 else lscale; parts = []
        shift = up * ((drop if row > 0 else lift) * u)
        def frame_at(d):
            p = at(d); t = unit(at(min(d + total * 0.02, L[-1])) - at(max(d - total * 0.02, 0)))
            if d < total * 0.03: t = unit(t + [0.3, 0, 0])
            t = unit(t - up * (t @ up)); o = unit(np.cross(up, t))
            if o @ (p - H.bagc) < 0: o = -o
            return p, t, o
        for i in range(n):
            if (row, i) in skip: continue
            s0, s1 = edges[i], edges[i + 1]; d = (s0 + s1) / 2
            tw = (s1 - s0) * (1 - gap) * w
            p, t, o = frame_at(d)
            isc = canine and i == 2
            th_ = h * sc * (1 + jitter * rng.uniform(-1, 1)) * (1 + (canine if isc else 0)) * (0.85 if i >= n - 2 and not point else 1)
            dp = depth or tw * (0.6 if i < 3 else 0.95)
            off = 0 if row > 0 else lback
            tip = p + shift - o * off - up * row * h * (over if row > 0 else over * 0.3)
            if isc: tip = tip - up * row * h * canine * 0.6
            root = p + shift - o * (off + tilt * h + h * 0.1) + up * row * h * sc * 1.05
            k = 8 if detail else 5
            ts = np.array([0, 0.4, 0.75, 0.93, 1.0]) if detail else np.array([0, 0.7, 1.0])
            C = root + (tip - root) * ts[:, None]
            pt = max(point, 0.7 if isc else 0)
            prof = (1 - 0.18 * ts ** 6) * (1 - pt * ts ** 1.6 * 0.9)
            sec = np.array([(math.cos(a), math.sin(a)) for a in (np.arange(k) + 0.5) / k * TAU])
            if not pt: sec = np.sign(sec) * np.abs(sec) ** 0.55
            G = C[:, None] + t * (sec[None, :, :1] * tw * 0.5 * prof[:, None, None]) + o * (sec[None, :, 1:] * dp * 0.5 * (prof * (1 - 0.45 * ts))[:, None, None])
            tm = grid(G, close_u=True, cap1=True).outward(C.mean(0))
            tm.paint(col, 'teeth'); tm.a['ao'] = mix(0.5, 1.0, sstep(0.2, 0.75, tm['t'])) * (1 - 0.5 * (i / n) ** 1.5)
            tm.tint(hexc(col) * [0.93, 0.84, 0.68], (1 - tm['t']) * 0.7)
            parts.append(tm)
        if gums:
            ds = np.linspace(0, total, 12); fr = [frame_at(d) for d in ds]
            gp = np.array([p - o * ((0 if row > 0 else lback) + h * 0.3) for p, t, o in fr]) + shift + up * row * h * sc * 1.0
            gp[0, 0] = 0
            gm = sweep(gp, h * 0.28, 6, up=up, ry=h * 0.3, caps=(False, True)).paint(gum, 'mouth'); gm.a['ao'] = np.full(len(gm), 0.55)
            parts.append(gm)
        mm = join(parts)
        mm.v = H.contain(mm.v, H.thick * 0.9)
        mm = mm.both()
        face.ride(mm, 0.0 if row > 0 else 1.0); out.append(mm)
    return out


def tongue(face, col='#b0565a', length=None, width=None, y=None, back=None):
    H = face.H; u = face.u; up = H.mup; inw = H.inward
    front = H.arch(0.0); rear = H.arch(1.0)
    alen = (rear - front) @ inw; aw = rear[0]
    length = length or alen * 1.05; width = width or aw * 0.68
    tip = front + inw * (back if back is not None else u * 0.16) - up * (y if y is not None else H.cavh * 0.42)
    ts = np.linspace(0, 1, 8)
    C = tip + np.outer(ts * length, inw) + np.outer((np.sin(ts * 2.8) * 0.12 - ts ** 3 * 0.5) * H.cavh, up)
    r = width * np.array([0.4, 0.72, 0.9, 1, 1, 1, 0.95, 0.8])
    m = sweep(C, r, 10 if face.H.res > 0.6 else 6, up=up, ry=np.minimum(r * 0.4, H.cavh * 0.4), caps=(0.8, False)).paint(col, 'mouth')
    m.a['ao'] = mix(0.85, 0.3, m['t'])
    face.ride(m, 1.0)
    t = m['t']; w = (1 - t) ** 1.5
    if 'jawOpen' in face.K and not face.lite:
        m.k['tongueUp'] = np.outer(w, up * H.cavh * 0.8 - inw * u * 0.05)
        m.k['tongueOut'] = np.outer((1 - t * 0.7), -inw * u * 0.9 + up * H.cavh * 0.3)
    return m


def lashes(face, length=None, col='#1c120e', n=None, lower=0.0, curl=0.5, thick=None, flare=0.4, cards=False):
    """Lashes along the upper lid of both eyes, riding the lid."""
    H = face.H; E = H.eye; r0 = H.erings[0]
    info = H.half['info'][r0]; V = H.skin.v[r0]
    length = length or E.r * 0.45; thick = thick or E.r * 0.05
    out = []
    for upper, L in ((True, length), (False, length * lower)):
        if L <= 0: continue
        sel = np.where((info[:, 3] > 0) == upper)[0]
        sel = sel[np.argsort(info[sel, 2])]
        P = V[sel]; uu = info[sel, 2]
        k = n or 14
        q = np.linspace(-0.85, 0.97, k)
        Q = np.stack([np.interp(q, uu, P[:, c]) for c in range(3)], 1)
        sg = 1 if upper else -1
        rad = unit(Q - E.c); EY = E.F[:, 1] * sg; EX = E.F[:, 0]
        ln = L * (0.35 + 0.65 * np.sin(np.pi * np.clip((q + 1.1) / 2.3, 0, 1)) ** 0.8) * (0.8 + flare * (q + 1) / 2)
        d1 = unit(rad + EY * 0.15 + EX * (q * 0.35)[:, None]); d2 = unit(rad * 0.6 + EY * (0.5 + curl) + EX * (q * 0.5)[:, None])
        root = Q - rad * E.r * 0.02
        mid = root + d1 * ln[:, None] * 0.5; tip = mid + d2 * ln[:, None] * 0.55
        # a continuous strip plus a dark liner
        G = np.stack([root, mid, tip], 1)
        strip = grid(G.transpose(1, 0, 2)[:, :, :], uv=np.stack(np.meshgrid(np.linspace(0, 1, k), [0, 0.5, 1]), -1))
        strip.a['uv'] = strip.a['duv'].copy()
        if cards:
            strip.paint(col, 'lash' if 'lash' in MAT else 'hair'); strip.meta['lash'] = True
            parts = [strip]
        else:
            parts = []
            for i in range(k):
                c = np.array([root[i], mid[i], tip[i]])
                parts.append(sweep(c, [thick, thick * 0.7, thick * 0.15], 3, caps=False))
            parts = [join(parts).paint(col, 'hair')]
        liner = sweep(Q + rad * E.r * 0.01, thick * (0.6 + 0.8 * np.sin(np.pi * (q + 1) / 2 * 0.9 + 0.1)) * (1.3 if upper else 0.6), 4, caps=False).paint(col, 'plain')
        parts.append(liner)
        for p in parts: out.append(p)
    m = join(out)
    # exact lid motion: take deltas from the rim only
    src = np.zeros(len(H.skin), bool); src[r0] = True; src[H.mp[r0]] = True
    return face.follow(m.both(), k=2, src=src)


def brows(face, pts=None, w=None, th=None, col='#3a2618', n=10, lift=None, taper=(0.8, 1.0, 0.35), hairs=0, mat='hair', sink=0.3, seed=0):
    """A sculpted brow strip over the left brow (mirrored), riding the skin."""
    H = face.H; lm = H.lm; e = H.eye.r
    pts = A(pts) if pts is not None else np.array([lm['brow_in'], lm['brow_mid'], lm['brow_out']])
    w = w or e * 0.28; th = th or w * 0.45
    C = H.sc.proj(resample(spline(pts, per=8), n), it=10)
    N = H.sc.n(C, e * 0.2)
    t = np.linspace(0, 1, n); prof = np.interp(t, [0, 0.35, 1], taper) * w
    prof[0] *= 0.6
    C2 = C + N * th * (0.5 - sink) + (0 if lift is None else N * lift)
    m = sweep(C2, prof, 6, up=N, ry=np.full(n, th) * (0.5 + 0.5 * prof / w), caps=True)
    m.paint(col, mat); m.shade(0.85 + 0.3 * (noise(m.v / e * 3, 2) * 0.5 + 0.5))
    parts = [m]
    rng = np.random.default_rng(seed)
    T = unit(np.gradient(C, axis=0)); S = unit(np.cross(N, T))
    for i in range(hairs):
        s = rng.uniform(0, 0.95); j = min(int(s * (n - 1)), n - 2); f = s * (n - 1) - j
        p = mix(C[j], C[j + 1], f) + S[j] * rng.uniform(-0.8, 0.8) * prof[j]
        d = unit(T[j] + S[j] * rng.uniform(-0.5, 0.5) * (1 - s * 0.7) + N[j] * 0.1)
        L = w * rng.uniform(0.9, 1.5)
        c = np.array([p, p + d * L * 0.5 + N[j] * th * 1.1, p + d * L + N[j] * th * 0.6])
        parts.append(sweep(c, [th * 0.35, th * 0.3, th * 0.06], 3, caps=False).paint(hexc(col) * rng.uniform(0.7, 1.3), mat))
    m = join(parts).both()
    return face.follow(m, k=4)
