"""Shared detail maps drawn from the Vitruvian donor: eyes, micro skin and expression wrinkles."""
import sys, os
import numpy as np, cv2
from scipy import ndimage
from geo import *
import gnm, skin, vit, portrait, faces
from portrait import blur, mblur, L, f32, up, G


def eye_tex(n=1024):
    """Same layout as before: R iris shading (0.5 neutral), G share of the inner colour, B veins. Iris edge at 0.25, pupil at 0.34 of it."""
    ic, ih, sc = vit.tex('Iris_Color', 1007), vit.tex('Iris_Height', 1007), vit.tex('Sclera_Color', 1005)
    S = n * 2; c = (np.arange(S) + 0.5) / S - 0.5; u, v = np.meshgrid(c, -c); r = np.hypot(u, v); d = np.stack([u, v], -1) / np.maximum(r, 1e-6)[..., None]
    IR, PR = 0.25, 0.085
    t = np.clip((r - PR) / (IR - PR), 0, 1)
    def at(img, rad):
        q = (0.5 + d * rad[..., None]).reshape(-1, 2)
        return sample(img, q).reshape((S, S) + img.shape[2:])
    rs = 0.15 + t * (0.46 - 0.15)
    col = at(ic, rs); h = at(ih, rs)
    lum = np.log(L(col) + 0.004)
    inside = (r > PR) & (r < IR)
    # shading with the broad falloff partly kept
    bins = np.minimum((t * 32).astype(int), 31)
    prof = np.array([lum[inside & (bins == b)].mean() for b in range(32)])
    broad = prof[bins]; fine = lum - broad
    hh = h - np.array([h[inside & (bins == b)].mean() for b in range(32)])[bins]
    det = 0.6 * fine / fine[inside].std() + 0.6 * hh / hh[inside].std()
    # the donor's crypts are coarse; fine radial fibres are drawn over them
    rng = np.random.default_rng(5); th = np.arctan2(v, u)
    def polar(nr, nt, br, bt):
        g = ndimage.gaussian_filter(rng.standard_normal((nr, nt)), (br, bt), mode=('nearest', 'wrap')); g /= g.std()
        g = np.concatenate([g, g[:, :1]], 1)
        return ndimage.map_coordinates(g, [t * (nr - 1), ((th + np.pi) / (2 * np.pi) % 1) * nt], order=1, mode='nearest')
    fib = 0.6 * polar(24, 700, 6, 1.0) + 0.5 * polar(12, 220, 4, 1.2)
    det = 0.65 * det + 0.6 * fib
    shade = np.exp(0.26 * np.tanh(det / 1.5) * 1.5 + 0.3 * (broad - prof[8:24].mean()))
    shade = np.clip(shade * (1 - 0.35 * ss(0.8, 1.0, t)), 0.05, 2.0)
    shade = np.where(r < PR, 1.0, shade) * 0.5
    warm = col[..., 0] / (col[..., 1] + 1e-3)
    inner = 1 - ss(0.15, 0.55, t + 0.08 * det)
    inner = np.clip(inner * 0.8 + 0.2 * ss(np.percentile(warm[inside], 30), np.percentile(warm[inside], 90), warm), 0, 1)
    # sclera: our map is an orthographic view of the eyeball, the donor's is angular
    ang = np.arcsin(np.clip(r * 2, 0, 1))
    s = at(sc, 0.16 + np.clip((ang - 0.42) / (1.57 - 0.42), 0, 1) * 0.26)
    red = (s[..., 0] - s[..., 1]) / (s[..., 0] + 1e-3)
    out = r > IR
    veins = np.clip((red - np.percentile(red[out], 10)) / (np.percentile(red[out], 97) - np.percentile(red[out], 10)), 0, 1)
    veins = np.clip(veins * 0.35 + np.clip((red - blur(red, 12)) * 6, 0, 1) * 0.7, 0, 1) * ss(IR, IR + 0.06, r)
    img = np.stack([shade, inner, veins], -1).astype(np.float32)
    save_img(cv2.resize(img, (n, n), interpolation=cv2.INTER_AREA), 'skin/eye.webp', 92)


def tileable(a):
    """Cross-fade a patch with itself shifted by half, so it repeats."""
    n = a.shape[0]; w = np.minimum(np.arange(n), n - 1 - np.arange(n)) / (n / 2); w = np.clip(w * 2.5, 0, 1)
    w = np.minimum(w[:, None], w[None]); b = np.roll(a, (n // 2, n // 2), (0, 1))
    m = a.mean(); return m + ((a - m) * w + (b - m) * (1 - w)) / np.sqrt(w ** 2 + (1 - w) ** 2)


def pore_tile(n=256):
    """Tileable micro skin from a patch of the donor's cheek: R,G normal, B mottling, A stubble dots."""
    import OpenEXR
    with OpenEXR.File(f'{vit.D}/textures/4K/Skin_Height.1001.exr') as x:
        ch = x.channels(); h = ch[list(ch)[0]].pixels.astype(np.float32)
    # find the patch on the cheek
    M = vit.mesh(); T, U, _ = vit.part('head'); R = vit.head_fit()
    uv, _, _ = vit.lookup(R, T, U, np.zeros(len(T), int), np.array([[0.040, 0.268, 0.108]]))
    cx, cy = int(uv[0, 0] * 4096), int((1 - uv[0, 1]) * 4096)
    p = h[cy - 192:cy + 192, cx - 192:cx + 192]
    p = cv2.resize(p, (n, n), interpolation=cv2.INTER_AREA)
    p = p - ndimage.gaussian_filter(p, 10, mode='reflect'); p = tileable(p / p.std())
    p = np.tanh(p / 2.5) * 2.5
    nr = height_to_normal(p.astype(float), 0.35, True)
    rng = np.random.default_rng(3)
    dots = (rng.random((n, n)) < 0.04).astype(np.float32)
    k = np.zeros((7, 7), np.float32); cv2.line(k, (3, 1), (3, 5), 1.0, 1)
    dots = np.clip(ndimage.convolve(dots, k, mode='wrap'), 0, 1)
    skin.save4([nr[..., 0], nr[..., 1], fbm2(n, 6, 4, 9), dots], 'skin/pores.webp', 90)


def strain(D):
    """Per vertex: how much the skin is squeezed by displacement D, and the direction of the squeeze."""
    import faces
    H = gnm.head(); V = H.V; W = V + D; T = H.T[H.faces(H.g('skin_exterior'))]; A = faces.head_adj()
    comp = np.zeros(len(V)); dirv = np.zeros((len(V), 6)); cnt = np.zeros(len(V))
    for i in range(3):
        a, b = T[:, i], T[:, (i + 1) % 3]
        e0, e1 = V[b] - V[a], W[b] - W[a]
        l0 = np.linalg.norm(e0, axis=1) + 1e-9; s = 1 - np.linalg.norm(e1, axis=1) / l0
        d = e0 / l0[:, None]; c = np.maximum(s, 0)
        o = np.stack([d[:, 0] * d[:, 0], d[:, 1] * d[:, 1], d[:, 2] * d[:, 2], d[:, 0] * d[:, 1], d[:, 0] * d[:, 2], d[:, 1] * d[:, 2]], 1) * c[:, None]
        for j in (a, b):
            np.add.at(comp, j, c); np.add.at(dirv, j, o); np.add.at(cnt, j, 1)
    comp = smooth(comp / np.maximum(cnt, 1), A, 8); dirv = smooth(dirv / np.maximum(cnt, 1)[:, None], A, 12)
    M = np.zeros((len(V), 3, 3)); M[:, 0, 0], M[:, 1, 1], M[:, 2, 2] = dirv[:, 0], dirv[:, 1], dirv[:, 2]
    M[:, 0, 1] = M[:, 1, 0] = dirv[:, 3]; M[:, 0, 2] = M[:, 2, 0] = dirv[:, 4]; M[:, 1, 2] = M[:, 2, 1] = dirv[:, 5]
    _, vec = np.linalg.eigh(M + np.eye(3) * 1e-12)
    return comp, vec[:, :, 2]


def wrinkles(n=1024):
    """Folds that come and go with expression, in the three groups the face drives: raised brows; squeezed eyes and
    cheeks; frown, sneer and the fold beside the mouth. Each fold is laid where the matching action squeezes the skin.
    Replaces the colour channels of skin/h4."""
    X = gnm.xr(); H = gnm.head(); g = G(n); rng = np.random.default_rng(21)
    bez = skin.bez

    def fold(c, pts, v, w, wob=0.0004):
        pts = np.array(pts, float); t = np.linspace(0, 1, len(pts))
        d = np.gradient(pts, axis=0); nrm = norm(np.stack([-d[:, 1], d[:, 0]], 1))
        ph = rng.uniform(0, 6.28, 2)
        pts = pts + nrm * (wob * (np.sin(t * 7 + ph[0]) + 0.5 * np.sin(t * 17 + ph[1])))[:, None]
        skin.tapered(c, pts, v * rng.uniform(0.75, 1.0), w)

    def both(c, a, b, d, v, w, jit=0.0008):
        for sg in (1, -1):
            q = [np.array(p) + rng.normal(0, jit, 2) for p in (a, b, d)]
            fold(c, bez(*q) * [sg, 1], v, w)

    C = [skin.Canvas() for _ in range(3)]
    # forehead: long shallow arcs, broken here and there
    for i in range(5):
        y0 = 0.331 + i * 0.0072; half = 0.044 - abs(i - 1.5) * 0.004
        xs = np.linspace(-half, half, 60)
        ys = y0 + 0.003 * np.exp(-((np.abs(xs) - 0.026) / 0.016) ** 2) - 0.002 * (np.abs(xs) / half) ** 4
        cut = rng.integers(18, 42)
        P = np.stack([xs, ys], 1)
        fold(C[0], P[:cut + 6], 1.0 - 0.13 * i, 6, 0.0005); fold(C[0], P[cut - 4:], 1.0 - 0.13 * i, 6, 0.0005)
    # crow's feet and the lines under the eye
    for sg in (1, -1):
        o = np.array([0.0465, 0.2995])
        for a in np.radians(np.linspace(-55, 35, 6) + rng.normal(0, 5, 6)):
            d = np.array([np.cos(a), np.sin(a)]); L = rng.uniform(0.010, 0.017)
            fold(C[1], bez(o + d * 0.003, o + d * (0.003 + L * 0.5) + [0, 0.001], o + d * (0.003 + L) - [0, 0.001]) * [sg, 1], 0.9, 5)
    both(C[1], [0.021, 0.2935], [0.032, 0.2890], [0.044, 0.2935], 0.9, 5)
    both(C[1], [0.024, 0.2900], [0.033, 0.2855], [0.045, 0.2900], 0.6, 5)
    both(C[1], [0.030, 0.2850], [0.040, 0.2810], [0.050, 0.2850], 0.4, 6)
    # frown lines, the bridge and sides of the nose, the folds from nose to mouth and below
    both(C[2], [0.0050, 0.309], [0.0075, 0.318], [0.0068, 0.329], 1.0, 6)
    both(C[2], [0.0105, 0.313], [0.0125, 0.319], [0.0135, 0.325], 0.5, 5)
    fold(C[2], bez([-0.008, 0.3065], [0, 0.3040], [0.008, 0.3065]), 0.8, 5)
    fold(C[2], bez([-0.006, 0.3025], [0, 0.3005], [0.006, 0.3025]), 0.5, 4)
    both(C[2], [0.011, 0.300], [0.014, 0.293], [0.017, 0.284], 0.6, 5)
    both(C[2], [0.014, 0.302], [0.018, 0.295], [0.022, 0.288], 0.4, 5)
    both(C[2], [0.0195, 0.265], [0.031, 0.247], [0.0335, 0.221], 1.0, 11)
    both(C[2], [0.0275, 0.262], [0.038, 0.248], [0.041, 0.230], 0.35, 8)
    both(C[2], [0.0265, 0.229], [0.0305, 0.219], [0.0295, 0.207], 0.55, 7)
    fold(C[2], bez([-0.012, 0.2125], [0, 0.2165], [0.012, 0.2125]), 0.5, 8)

    drive = [{'inner_brow_raiser': 1, 'outer_brow_raiser': 1}, {'lid_tightener': 1, 'cheek_raiser': 1},
             {'brow_lowerer': 1, 'nose_wrinkler': 1, 'upper_lip_raiser': 0.6, 'lip_corner_puller': 0.8}]
    out = []
    for c, spec, s in zip(C, drive, (9, 7, 10)):
        a = blur(c.a, s); c.a = f32(a / a.max())
        comp, _ = strain(X.xr(spec)); comp = smooth(comp, faces.head_adj(), 20)
        k = portrait.bake(comp, n); k = np.clip(k / np.percentile(k[g['face'] > 0.5], 95), 0, 1)
        out.append(np.clip(c.uv() * (0.55 + 0.6 * k), 0, 1))
    a = load_img(os.path.join(OUT, 'skin/h4.webp'))[n:, :, 0]
    skin.save4([*out, a], 'skin/h4.webp', 90)
    return out


def mouth_tex(n=1024):
    """Teeth, gums and tongue. Each tooth keeps its own form: warmer at the neck, greyer and thinner at the edge,
    shaded where it meets its neighbours. The row fades toward the corners of the mouth."""
    import teeth as T_
    H = gnm.head(); V = H.V
    k = H.faces(H.g('upper_teeth_and_gums', 'lower_teeth_and_gums')); kt = H.faces(H.g('tongue'))
    T = np.concatenate([H.T[k], H.T[kt]]); uv = np.concatenate([H.TUV[k] * [1, 0.75] + [0, 0.25], H.TUV[kt] * [0.5, 0.25]])
    src, uv, TT = split_uv(T, uv); m = UVMap(uv, TT, n)
    A = adjacency(T, len(V))
    ist = H.G['teeth'] > 0.5
    teeth = smooth(ist.astype(float), A, 1)
    Nn = vnormals(V, T); idx = np.unique(T)
    ao = np.ones(len(V)); ao[idx] = ao_points(V[idx], Nn[idx], V, T, 48, 0.008, 768, 0.0003)
    ao = smooth(ao, A, 1)
    across, crown, tone, outw = np.zeros(len(V)), np.full(len(V), 0.5), np.ones(len(V)), np.ones(len(V))
    rng = np.random.default_rng(7)
    for i, o, out, tan, up in T_.each_tooth():
        P = V[i]
        a = (P - o) @ tan; across[i] = a / max(np.abs(a).max(), 1e-4)
        h = (P[:, 1] - P[:, 1].min()) / max(np.ptp(P[:, 1]), 1e-4)
        crown[i] = 1 - h if up else h
        tone[i] = rng.uniform(0.95, 1.04)
        outw[i] = Nn[i] @ out
    P = m.get(V, T); t = ss(0.3, 0.7, m.get(teeth, T)); oc = m.get(ao, T)
    ac, cr, tn, ow = m.get(across, T), m.get(crown, T), m.get(tone, T), m.get(outw, T)
    low = m.get(H.g('lower_teeth_and_gums').astype(float), T) > 0.5; tongue = m.get(H.g('tongue').astype(float), T) > 0.5
    enamel = lerp(np.array([0.60, 0.49, 0.38]), np.array([0.68, 0.62, 0.54]), ss(0.15, 0.6, cr)[:, None])
    enamel = lerp(enamel, np.array([0.56, 0.55, 0.54]), (ss(0.78, 1.0, cr) * 0.7)[:, None])
    gap = ss(0.55, 1.0, np.abs(ac))
    form = (1 - 0.32 * gap) * (0.8 + 0.2 * ss(-0.2, 0.8, ow)) * (0.85 + 0.15 * ss(0.1, 0.5, cr))
    streak = 1 + 0.03 * (noise3(P * [1, 0.15, 1], 2500, 3) - 0.5)
    enamel = enamel * (tn * form * streak)[:, None] * lerp(np.ones(3), [1.0, 0.93, 0.88], gap[:, None])
    gum = np.array([0.50, 0.24, 0.22]) * (0.9 + 0.2 * fbm3(P, 400, 2, 5))[:, None]
    col = lerp(gum, enamel, t[:, None])
    pap = fbm3(P, 1800, 2, 9)
    groove = 1 - 0.15 * np.exp(-(P[:, 0] / 0.002) ** 2)
    col[tongue] = (np.array([0.55, 0.28, 0.26]) * ((0.85 + 0.3 * pap) * groove)[:, None])[tongue]
    depth = ss(0.085, 0.122, P[:, 2])
    side = 1 - 0.4 * ss(0.010, 0.028, np.abs(P[:, 0]))
    lip = np.where(low, 0.8 * (0.85 + 0.15 * ss(0.0, 0.7, cr)), 0.8 + 0.2 * ss(0.1, 0.8, cr))
    lip = np.where(tongue, 0.85, lip)
    col = col * ((0.7 + 0.3 * oc) * (0.3 + 0.7 * depth) * side * lip)[:, None]
    save_img(m.img(col), 'skin/mouth.webp', 92)


if __name__ == '__main__':
    for a in sys.argv[1:] or ['eye_tex', 'pore_tile', 'wrinkles', 'mouth_tex']: globals()[a]()
