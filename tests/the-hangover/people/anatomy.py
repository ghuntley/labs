"""Eyes, teeth, tongue and lashes of a fitted head."""
import functools
import numpy as np, cv2
from lib import *
import skull as G
from complexion import gb, lin, srgb

IRIS = .0064          # radius of the iris in template metres; the model's eyeball is large, so the iris is too
SPAN = .0165          # half width of the eye texture in metres


def eyeball(seg=24):
    """One eyeball about the origin, looking along +z, with the bulge of the cornea. uv is a frontal projection."""
    ang = np.r_[np.linspace(.08, .5, 6), np.linspace(.62, 1.9, 7)]
    th = np.linspace(0, 2 * np.pi, seg, endpoint=False)
    A, T_ = np.meshgrid(ang, th, indexing='ij')
    D = np.concatenate([[[0, 0, 1.]], np.stack([np.sin(A) * np.cos(T_), np.sin(A) * np.sin(T_), np.cos(A)], -1).reshape(-1, 3)])
    r = G.EYE_R + .0016 * ss(.5, 0, np.r_[0, A.ravel()]) ** 1.2
    V = D * r[:, None]; T = [[0, 1 + i, 1 + (i + 1) % seg] for i in range(seg)]
    for k in range(len(ang) - 1):
        for i in range(seg):
            a, b = 1 + k * seg + i, 1 + k * seg + (i + 1) % seg; T += [[a, a + seg, b + seg], [a, b + seg, b]]
    T = outward(V, np.array(T), np.zeros(3))
    # behind the equator the texture folds back in, harmlessly
    q = V[:, :2] / SPAN; q = np.where(V[:, 2:] < 0, norm(q) * .95, q)
    return V, T, .5 + .5 * q


@functools.lru_cache(None)
def eye_layers(n=512):
    """Iris fibres, the share of its inner colour, veins and the radius, in iris radii."""
    def make():
        S = n * 2; rng = np.random.default_rng(4)
        c = ((np.arange(S) + .5) / S - .5) * 2 * SPAN / IRIS; u, v = np.meshgrid(c, -c); r, th = np.hypot(u, v), np.arctan2(v, u)
        PR = .31; t = np.clip((r - PR) / (1 - PR), 0, 1); bend = [0.]
        def polar(nr, nt, br, bt):
            g = ndimage.gaussian_filter(rng.standard_normal((nr, nt)), (br, bt), mode=('nearest', 'wrap')); g /= g.std(); g = np.c_[g, g[:, :1]]
            return ndimage.map_coordinates(g, [t * (nr - 1), ((th + bend[0] + np.pi) / (2 * np.pi) % 1) * nt], order=1, mode='nearest')
        bend[0] = .02 * polar(10, 40, 1.5, 2.5)
        wav, jag = polar(4, 90, 0, 3.), polar(3, 150, 0, 1.)
        inner = 1 - ss(.15, .45, t + .1 * jag + .05 * wav)
        ropes = polar(30, 320, 6, 1.); fib = .6 * ropes + .4 * polar(60, 800, 10, .9)
        crypts = ss(.1, .9, -ropes) * ss(.1, 1., polar(20, 90, 1.2, 1.2)) * ss(.2, .38, t) * (1 - ss(.55, .8, t))
        coll = np.exp(-((t - .32 - .05 * wav) / .05) ** 2)
        shade = (1 + .42 * fib) * (1 - .5 * crypts) * (1 + .25 * coll) * (1 - .55 * (1 - ss(0, .08, t))) * (1.15 - .3 * t)
        veins = np.zeros((S, S), np.float32)
        for _ in range(60):
            walk = [(rng.choice([0, np.pi]) + rng.normal(0, .7), 2.6, rng.choice([1., .6, .5, .3]))]; stop = 1 + rng.uniform(.15, .6)
            while walk:
                a, rad, w = walk.pop(); turn = 0.
                while rad > stop:
                    turn = .97 * turn + rng.normal(0, .0005); a += turn; rad -= .004
                    veins[int((.5 - rad * IRIS / SPAN / 2 * np.sin(a)) * S) % S, int((.5 + rad * IRIS / SPAN / 2 * np.cos(a)) * S) % S] += w
                    if rng.random() < .005 and w > .4: walk.append((a + rng.choice([-1, 1]) * .05, rad, w * .6))
        core, halo = gb(veins, 1.2), gb(veins, 5)
        veins = np.clip(core / np.quantile(core[core > 0], .97) * .7 + halo / np.quantile(halo, .99) * .35, 0, 1) * ss(1.05, 1.5, r)
        return [cv2.resize(np.asarray(a, np.float32), (n, n), interpolation=cv2.INTER_AREA) for a in (shade, inner, veins, r, t)]
    return G.cached(f'eye3_{n}', make)


def eye_tex(n, col, inner=None, red=0.):
    shade, inn, veins, r, t = eye_layers()
    col = lin(hexc(col)); inner = lin(hexc(inner)) if inner is not None else col * [1.25, 1.0, .7]
    iris = mix(col, inner, inn[..., None]) * shade[..., None]
    iris = iris * (1 - .7 * ss(.7, 1.0, r))[..., None]                      # the dark limbal ring
    iris = iris * ss(.27, .35, r)[..., None] + .004
    white = lin(np.array([.68, .63, .59])) * np.ones((512, 512, 3))
    white = mix(white, lin(np.array([.66, .47, .42])), (ss(1.15, 2.3, r) * .85)[..., None])
    white = mix(white, lin(np.array([.62, .25, .22])), (veins * (.35 + .6 * red))[..., None])
    white = white * mix(np.ones(3), np.array([1., .8, .78]), red)
    out = mix(iris, white, ss(.92, 1.12, r)[..., None])
    return cv2.resize(srgb(out), (n, n), interpolation=cv2.INTER_AREA)


# ------------------------------------------------------------------ mouth
@functools.lru_cache(None)
def teeth():
    """(vertices, centre, outward, across, upper) of each tooth."""
    H = G.head(); V = H.V; ist = H.g('teeth'); lab = islands(H.n, H.T[ist[H.T].all(1)]); out = []
    for c in np.unique(lab[ist]):
        i = np.where(ist & (lab == c))[0]; o = V[i].mean(0); d = norm([o[0], 0, o[2] - .085])
        out.append((i, o, d, np.array([d[2], 0, -d[0]]), bool(H.g('upper_teeth_and_gums')[i[0]])))
    return out


@functools.lru_cache(None)
def tidy_teeth():
    """Squares off the front teeth so that the row reads as one even edge."""
    H = G.head(); V = H.V; D = np.zeros_like(V); rows = {True: [], False: []}
    for i, o, d, tan, up in teeth():
        if o[2] > .1: rows[up].append(((V[i, 1] * (-1 if up else 1)).max(), i, o, tan))
    for up, row in rows.items():
        sg = -1 if up else 1
        for edge, i, o, tan in row:
            P = V[i]; a = (P - o) @ tan; hw = np.abs(a).max(); h = P[:, 1] * sg; t = (h - h.min()) / np.ptp(h)
            level = mix(edge, np.mean([e for e, _, q, _ in row if np.linalg.norm(q - o) < .011]), .6)
            bins = np.linspace(-hw, hw, 7); prof = np.array([h[(a >= b0 - 1e-6) & (a <= b1 + 1e-6)].max(initial=h.min()) for b0, b1 in zip(bins[:-1], bins[1:])])
            # no two teeth are quite alike
            jit = np.random.default_rng(int(i[0])); level = level + jit.normal(0, .00025)
            dh = np.clip((level - .0006 * (a / hw) ** 4 - np.interp(a, (bins[:-1] + bins[1:]) / 2, prof)) * .6, -.0012, .0015) * ss(.3, 1, t)
            D[i] = tan * (a * .09 * ss(.3, .9, t))[:, None] + np.array([0, sg, 0.]) * dh[:, None] + d * (jit.normal(0, .0002) + a * jit.normal(0, .05))[:, None]
    return D


@functools.lru_cache(None)
def mouth_mesh():
    H = G.head(); k = H.faces(H.g('upper_teeth_and_gums', 'lower_teeth_and_gums')); kt = H.faces('tongue')
    T = np.concatenate([H.T[k], H.T[kt]]); uv = np.concatenate([G.in_box(H.UV[k], G.MOUTH_BOX), G.in_box(H.UV[kt], G.TONGUE_BOX)])
    return T, uv


def lost_tooth():
    """The upper front tooth on the figure's left, which can go missing."""
    return min((t for t in teeth() if t[4] and t[1][0] > 0), key=lambda t: t[1][0])[0]


@functools.lru_cache(None)
def mouth_tex(n=2048):
    """Colour and roughness of teeth, gums and tongue over the whole strip."""
    def make():
        H = G.head(); V = H.V; T, uv = mouth_mesh(); hgt = int(np.ceil(G.STRIP * n))
        xy = uv.reshape(-1, 2); h = Hits(np.stack([xy[:, 0] * n, (1 - xy[:, 1]) * n - (n - hgt)], 1), np.arange(T.size).reshape(-1, 3), n, hgt, 1.5)
        I = T.ravel(); A = adjacency(H.n, T); N = vnorm(V, T); idx = np.unique(T)
        ao = np.ones(H.n); ao[idx] = BVH(V, T).ao(V[idx], N[idx], 24, .01, .0004); ao = relax(ao, A, 2)
        across, crown, tone, warm = np.zeros(H.n), np.full(H.n, .5), np.ones(H.n), np.zeros(H.n); rng = np.random.default_rng(7)
        for i, o, d, tan, up in teeth():
            P = V[i]; a = (P - o) @ tan; across[i] = a / max(np.abs(a).max(), 1e-4)
            c = (P[:, 1] - P[:, 1].min()) / max(np.ptp(P[:, 1]), 1e-4); crown[i] = 1 - c if up else c; tone[i] = rng.uniform(.92, 1.04)
            warm[i] = rng.uniform(0, .6) + .6 * np.exp(-((abs(o[0]) - .017) / .004) ** 2)   # canines are yellower
        g = lambda a: h.get(np.asarray(a, float)[I])
        P = g(V); t = ss(.25, .75, g(relax(H.g('teeth') * 1., A, 1))); oc = g(ao); ac, cr, tn, wm = g(across), g(crown), g(tone), g(warm)
        low = g(H.g('lower_teeth_and_gums')) > .5; tg = g(H.g('tongue')) > .5
        en = mix(np.array([.66, .54, .41]), np.array([.76, .70, .61]), ss(.05, .6, cr)[..., None])
        en = en * (1 - wm[..., None] * np.array([0, .05, .14]))
        en = mix(en, np.array([.62, .61, .6]), (ss(.78, 1, cr) * .6)[..., None])
        # faint ridges down each crown, and shade in the gaps between teeth
        ridge = 1 + .03 * np.sin(ac * 7 + tn * 90)
        en = en * (tn * ridge * (1 - .22 * np.abs(ac) ** 2.5))[..., None]
        col = mix(np.array([.5, .24, .22]), en, t[..., None]); col[tg] = [.56, .29, .27]
        depth = ss(.085, .124, P[..., 2]); side = 1 - .5 * ss(.01, .028, np.abs(P[..., 0]))
        # the lips shade the teeth nearest them
        lip = np.where(tg, .75, np.where(low, .78 * (.8 + .2 * ss(0, .8, cr)), .8 + .2 * ss(.15, .85, cr)))
        col = col * ((.75 + .25 * oc) * (.2 + .8 * depth) * side * lip)[..., None]
        return col.astype(np.float32), mix(.3, .24, t).astype(np.float32), h.cov
    return G.cached(f'mouth4_{n}', make)


# ------------------------------------------------------------------ lashes
def lash_frame(V, ring, c, up, u):
    P = V[ring]; p = G.curve(P, u); t = norm(G.curve(P, u + .06) - G.curve(P, u - .06))
    r = norm(p - c); away = norm(np.cross(t, r)); return p, t, r, away * np.sign(away[:, 1:2] + 1e-9) * up


@functools.lru_cache(None)
def lash_rows():
    """For each lid, the skin vertices on the front edge of its rim, where lashes grow."""
    H = G.head(); V = H.V; out = []
    for sg, j in ((1, 2), (-1, 3)):
        for up, ring in zip((1, -1), G.margins(sg)):
            K = 14 if up > 0 else 10; u = np.linspace(.1 if up > 0 else .22, .95, K); p, t, r, away = lash_frame(V, ring, H.J[j], up, u)
            mine, other = G.lid_dist(sg, 'up' if up > 0 else 'lo'), G.lid_dist(sg, 'lo' if up > 0 else 'up')
            skin = np.where(H.g('skin_exterior') & (mine < .006) & (mine < other))[0]; edge = []
            for k in range(K):
                d = V[skin] - p[k]; al, o = d @ away[k], d @ r[k]
                ok = (np.abs(d @ t[k]) < .0018) & (al < .0012) & (o > -.0005) & (o < .0045)
                edge.append(skin[ok][np.argmax(o[ok] - 1.6 * al[ok])] if ok.any() else ring[np.argmin(np.linalg.norm(V[ring] - p[k], axis=1))])
            out.append((sg, j, up, ring, u, np.array(edge)))
    return out


def lash_points(V, J, scale=1., shut=0.):
    out = []
    for sg, j, up, ring, u, edge in lash_rows():
        p, t, r, away = lash_frame(V, ring, J[j], up, u); mid = np.sin(np.pi * np.clip(u, 0, 1) ** .85)
        L = ((.0068 if up > 0 else .0034) * (.4 + .6 * mid) * scale)[:, None]
        off = ndimage.gaussian_filter1d(V[edge] - p, 1.2, axis=0, mode='nearest')
        root = p + off - r * .0004 - away * .0001
        # lashes leave the lid pointing forward and a little across the eye, then curl away from it
        fwd = norm(r * [1, .3, 1] + [0, 0, .5]); lift = norm(np.array([0, up, 0.]) - fwd * (fwd[:, 1:2] * up))
        lean = np.tan(np.radians(-15 + 45 * u))[:, None]
        a0, a1 = (np.radians(-22), np.radians(14)) if up > 0 else (np.radians(8), np.radians(32))
        if up > 0: a0, a1 = mix(a0, np.radians(-50), shut), mix(a1, np.radians(-35), shut); L = L * (1 - .2 * shut)
        else: L = L * (1 - .7 * shut)
        d0 = norm(np.cos(a0) * fwd + np.sin(a0) * lift + lean * .5 * t); d1 = norm(np.cos(a1) * fwd + np.sin(a1) * lift + lean * t)
        p1 = root + d0 * L * .5; out += [root, p1, p1 + d1 * L * .55]
    return np.concatenate(out)


def lash_mesh():
    """uv in 0..1 of a lash cell (upper lashes in the top half, lower in the bottom; roots at the bottom of each) and triangles."""
    uv, T, o = [], [], 0
    for sg, j, up, ring, u, dep in lash_rows():
        K = len(u); v0 = .5 if up > 0 else 0.
        for f in (.02, .5, .98): uv += [(x, v0 + f * .5) for x in u]
        for r in range(2):
            for i in range(K - 1):
                a = o + r * K + i; T += [[a, a + 1, a + K + 1], [a, a + K + 1, a + K]]
        o += 3 * K
    return np.array(uv), np.array(T)


def lash_tex(W=512, H=256):
    rng = np.random.default_rng(2); out = np.zeros((H, W), np.float32); k = 10; t = np.linspace(0, 1, k)[None]
    for y0, n, rad, al, spread in ((H / 2, 170, 1.4, 1., 4), (H, 60, 1., .5, 7)):
        u = (np.arange(n) + rng.random(n)) / n; x = u[:, None] * W; L = (H / 2 - 4) * rng.uniform(.55, 1, (n, 1))
        cl = np.repeat(rng.normal(0, spread, n // 4 + 1), 4)[:n, None]; cx = (np.floor(np.arange(n) / 4) * 4 + 2)[:, None] / n * W
        X = x + (cl + (cx - x) * .5 + rng.normal(0, spread * .5, (n, 1))) * t ** 1.4; Yy = y0 - 1 - L * t
        _, a = draw_strands(np.stack([X, Yy, rad * (1 - .7 * t ** 2) + 0 * X, 0 * X + 1, al * (1 - .6 * t ** 1.5) + 0 * X], -1), W, H)
        out = np.maximum(out, a)
    yy = (np.arange(H)[:, None] % (H / 2)) / (H / 2); xx = np.arange(W)[None] / W
    out[:H // 2] = np.maximum(out[:H // 2], ss(.78, .98, yy[:H // 2]) * .9)
    return out * ss(.08, .25, xx) * ss(.97, .88, xx)


# ------------------------------------------------------------------ tear line
TEAR_K = 16


def tear_points(V, J):
    """A narrow meniscus of moisture where each lower lid meets the eyeball: three rows from the lid up onto the eye."""
    out = []
    for sg, j in ((1, 2), (-1, 3)):
        ring = G.margins(sg)[1]; c = J[j]; u = np.linspace(.08, .92, TEAR_K)
        p, t, r, away = lash_frame(V, ring, c, -1, u)
        h = (.0009 * np.sin(np.pi * u) ** .5)[:, None]
        on = lambda q, e: c + norm(q - c) * (G.EYE_R + e)
        # from the wet rim of the lid, across the crease and up onto the eyeball
        out += [on(p + away * .0001, .0013), on(p - away * (h * .7 + .0003), .0008), on(p - away * (h * 1.5 + .0004), .00015)]
    return np.concatenate(out)


def tear_mesh():
    K = TEAR_K; T = []; N = []; f = []
    for e in range(2):
        o = e * 3 * K
        for r in range(2):
            for i in range(K - 1):
                a = o + r * K + i; q = [[a, a + 1, a + K + 1], [a, a + K + 1, a + K]]; T += q if not e else [x[::-1] for x in q]
        f += [0.] * K + [.5] * K + [1.] * K
    return np.array(T), np.array(f)
