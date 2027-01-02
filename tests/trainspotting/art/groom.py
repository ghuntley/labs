"""Hair grown over a scalp, moustaches and stubble, shaped faces, spectacles and hats."""
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage
from scipy.spatial import cKDTree
from rig import BONES, BI, norm
from paintkit import C, lum, ss, mix, noise, grain, normal_from

B = None  # build_cast, bound at import


def frame(d):
    e = d['P']['LEye']; return np.array([0, e[1], e[2]])


# ------------------------------------------------------------------ face
def shape_face(parts, d, o):
    """Small changes of build in the face: narrow, jaw, chin, gaunt, nose."""
    f = o.get('face')
    if not f: return
    F = frame(d)
    for p in parts:
        if p is None: continue
        q = p.v - F; x, y, z = q[:, 0], q[:, 1], q[:, 2]; ax = np.abs(x); sg = np.sign(x)
        keep = ss(-.2, -.13, y)
        dx = np.zeros_like(x); dy = np.zeros_like(x); dz = np.zeros_like(x)
        if f.get('narrow'): dx -= x * f['narrow'] * keep * ss(-.2, -.1, z)
        if f.get('jaw'):
            k = np.exp(-((y + .09) / .035) ** 2) * ss(-.12, -.05, z); dx += x * f['jaw'] * k
        if f.get('chin'):
            k = np.exp(-(x / .03) ** 2 - ((y + .115) / .025) ** 2) * ss(-.03, .01, z); dy -= f['chin'] * k; dz += f['chin'] * .4 * k
        if f.get('gaunt'):
            g = f['gaunt']
            k = np.exp(-((ax - .045) / .018) ** 2 - ((y + .058) / .018) ** 2) * ss(-.06, -.01, z)
            dx -= sg * .006 * g * k; dz -= .006 * g * k
            k2 = np.exp(-((ax - .065) / .02) ** 2 - ((y - .02) / .02) ** 2) * ss(-.08, -.03, z); dx -= sg * .004 * g * k2
        if f.get('nose'):
            k = np.exp(-(x / .014) ** 2 - ((y + .03) / .02) ** 2) * ss(.02, .04, z); dz += f['nose'] * k; dx += x * f.get('nosew', 0) * k
        if f.get('neck'):
            k = ss(-.1, -.15, y) * ss(-.3, -.24, y); czn = -.075
            dx += x * f['neck'] * k; dz += (z - czn) * f['neck'] * k
        if f.get('full'):  # flesh over the cheeks and under the jaw
            k = np.exp(-((y + .07) / .04) ** 2) * ss(-.12, -.04, z); dx += x * f['full'] * k; dz += .02 * f['full'] * k * ss(-.05, .02, z)
        if f.get('brow'):
            k = np.exp(-((y - .018) / .012) ** 2) * ss(.0, .02, z); dz += f['brow'] * k
        p.v = p.v + np.stack([dx, dy, dz], 1)


def marks(p, d):
    """Where this face's mouth, nose and chin really are, relative to the eyes."""
    F = frame(d); q = p.v - F; out = p.mouth < .5
    mid = out & (np.abs(q[:, 0]) < .006) & (q[:, 2] > .0)
    M = q[mid]; tip = M[M[:, 2].argmax()]
    lw = out & (p.face[:, 1] > .5)
    if 'talk' in p.k and lw.any():
        t = p.k['talk'][:, 1]; c = lw & (np.abs(q[:, 0]) < .008)
        up_, dn = c & (t > -.005), c & (t < -.01)
        seam = (q[up_, 1].min() + q[dn, 1].max()) / 2 if up_.any() and dn.any() else (d['P']['MUpperLip'] - F)[1] - .005
    else: seam = (d['P']['MUpperLip'] - F)[1] - .005
    cw = abs((d['P']['LMouthCorner'] - F)[0]) * .95
    # where the nose meets the upper lip
    sub = float(np.clip(tip[1] - .014, seam + .019, seam + .026))
    return dict(seam=seam, tip=tip[1], base=tip[1] - .014, sub=sub, cw=cw, chin=seam - .05)


def paint_face(a, ctx, o):
    """Called from dress_head with the texel positions relative to the eyes."""
    x, y, z, S, hm, hit, front, skin, lips, eyeball, inner = [ctx[k] for k in ('x', 'y', 'z', 'S', 'hm', 'hit', 'front', 'skin', 'lips', 'eyeball', 'inner')]
    P = ctx['P']; F = ctx['F']
    mk = ctx['mk']; seam, base, cw = mk['seam'], mk['base'], mk['cw']
    lipm = (1 - ss(.8, 1.05, np.hypot(x / (cw * .95), (y - seam) / .009))) * (z > .01)
    lips = lipm
    ax = np.abs(x); sm = (1 - hm) * ~inner * ~eyeball
    gr = grain(S, 5, .6 * S / 512); n1 = noise(S, 10, 3); n2 = noise(S, 40, 4, 2)
    if o.get('young'):  # soften creases
        L = lum(a); det = L - ndimage.gaussian_filter(L, S / 120)
        a = a - (np.clip(det, -.1, .1) * o['young'] * sm * (y < .0) * front * (1 - lips))[..., None]
    if o.get('flush'):
        k = np.exp(-((ax - .042) / .02) ** 2 - ((y + .035) / .018) ** 2) + .8 * np.exp(-(x / .015) ** 2 - ((y - mk['tip']) / .015) ** 2)
        a = a * (1 + (k * o['flush'] * front * sm)[..., None] * np.array([.06, -.12, -.1]))
    if o.get('tired'):
        t = o['tired']
        k = np.exp(-((ax - .032) / .017) ** 2 - ((y + .017) / .008) ** 2) * front * sm
        a = a * (1 - (k * t)[..., None] * np.array([.22, .3, .22]))
        k2 = np.exp(-((ax - .046) / .014) ** 2 - ((y + .06) / .02) ** 2) * front * sm
        a = a * (1 - (k2 * t * .16)[..., None])
    if o.get('pallor'):
        L = lum(a)[..., None]; g = o['pallor'] * sm[..., None]
        a = a * (1 - g) + (L * np.array([1.06, 1.0, .9])) * g
    if o.get('stubble'):
        col, amt = o['stubble'] if isinstance(o['stubble'], tuple) else ('#3a2c24', o['stubble'])
        top = mk['sub'] + np.clip(ax - .03, 0, 1) * .5 + np.clip(-z - .01, 0, 1) * .9
        k = ss(top + .008, top - .008, y + (n2 - .5) * .006) * ss(seam - .09, seam - .06, y) * ss(-.085, -.06, z) * (1 - lips) * sm
        a = mix(a, C(col) * (.8 + .4 * lum(a)[..., None]), np.clip(k * amt * (.55 + .3 * gr), 0, .9))
    if o.get('tache'):
        import locks
        a = locks.paint_tache(a, ctx, o)
    if o.get('beard'):
        col = C(o['beard'])
        top = mk['sub'] + np.clip(ax - .03, 0, 1) * .4 + np.clip(-z - .01, 0, 1) * 1.1
        k = ss(top + .005, top - .005, y + (n2 - .5) * .006) * ss(seam - .08, seam - .06, y) * ss(-.08, -.065, z) * (1 - lips) * sm
        strand = .8 + .2 * np.sin(x * 1800 + n2 * 10) + .15 * gr
        a = mix(a, col * strand[..., None], np.clip(k, 0, 1)); ctx['painted'] = np.maximum(ctx['painted'], k.astype(np.float32))
    if o.get('brows'):
        col, amt = o['brows']; k = np.exp(-((ax - .032) / .022) ** 4 - ((y - .016) / .008) ** 2) * front
        dark = ss(lum(skin) * .85, lum(skin) * .55, lum(a)); a = mix(a, C(col), k * dark * amt)
    if o.get('lipstick'):
        a = mix(a, C(o['lipstick']) * (.5 + lum(a)[..., None]), lips * .6)
    if o.get('crop'):  # close-cropped hair painted over the scalp
        col, amt = o['crop']
        k = scalp_mask(x, y, z, o.get('line', 0)) * hit
        k = np.clip(k + (n2 - .5) * .5 * (k > .02) * (k < .98), 0, 1)
        sh = np.clip(lum(a) / max(lum(skin), .1), .6, 1.2)
        a = mix(a, C(col) * (sh * (1 + .18 * gr))[..., None], k * amt)
    return a


def scalp_mask(x, y, z, line=0., soft=.008):
    """Where hair grows, from positions relative to the eyes."""
    ang = np.abs(np.arctan2(x, z + .07))  # 0 front, pi back
    edge = np.interp(ang, [0, .3, .55, .9, 1.2, 1.4, 1.5, 1.6, 1.8, 2.1, 2.6, 3.15], [.064, .064, .066, .052, .03, .0, -.01, .022, .024, .0, -.07, -.085]) + line
    return ss(edge - .004, edge + soft, y) * (np.hypot(x, z + .07) < .2)


# ------------------------------------------------------------------ grown hair
def hair_atlas(col, kind, S=512, seed=1, root=None):
    """Left half: solid mass of strands. Right half: four tufts with alpha."""
    r = np.random.default_rng(seed); base = C(col); root = C(root) if root else base * .55
    yy, xx = np.mgrid[0:S, 0:S] / S
    if kind == 'curl':
        n = noise(S, 8, seed); w = np.sin((xx * 40 + n * 6) * 6.283) * .5 + .5
        w2 = np.sin((yy * 30 + noise(S, 10, seed + 1) * 5) * 6.283) * .5 + .5
        t = np.clip(.25 + .45 * w * w2 + .4 * (noise(S, 16, seed + 2) - .3) + .08 * grain(S, seed), 0, 1.2)
    else:
        st = ndimage.gaussian_filter(r.random((S, S)), (S / 20, .7), mode='wrap'); st = (st - st.mean()) / st.std()
        t = np.clip(.6 + .22 * st + .3 * (noise(S, 8, seed) - .5), 0, 1.2)
    out = np.ones((S, S, 4), np.float32)
    out[..., :3] = mix(root, base, np.clip(t, 0, 1)) * (1 + np.maximum(t - 1, 0))[..., None]
    # tufts
    K = 2; im = Image.new('L', (S * K, S * K), 0); sh = Image.new('L', (S * K, S * K), 128)
    d, e = ImageDraw.Draw(im), ImageDraw.Draw(sh)
    for i in range(4):
        x0 = (S // 2 + i * S // 8) * K; W = S // 8 * K; H = S * K
        cx = x0 + W / 2
        ph0 = r.uniform(0, 6.28); fr0 = r.uniform(2, 3.5)
        for j in range(60 if kind != 'curl' else 40):
            off = r.normal(0, .16) * W; L = H * r.uniform(.55, .98); ph = ph0 + r.normal(0, .5); amp = W * r.uniform(.12, .22); fr = fr0 * r.uniform(.9, 1.1)
            val = int(r.uniform(60, 255)); pts = []
            for s in np.linspace(0, 1, 40):
                if kind == 'curl': px = cx + off * (1 - .7 * s) + amp * np.sin(ph + s * fr * 6.283) * min(1, s * 3)
                elif kind == 'spike': px = cx + off * 1.3 * (1 - s) ** 1.1 + amp * .2 * np.sin(ph + s * 5)
                else: px = cx + off * (1 - .6 * s) + amp * .5 * np.sin(ph + s * 4)
                pts.append((float(np.clip(px, x0 + 4, x0 + W - 4)), float(H - s * L)))
            wd = int(r.integers(2, 5))
            d.line(pts, fill=255, width=wd); e.line(pts, fill=val, width=wd)
    A = np.asarray(im.resize((S, S), Image.LANCZOS), np.float32) / 255; V = np.asarray(sh.resize((S, S), Image.LANCZOS), np.float32) / 255
    right = xx >= .5
    along = 1 - yy  # root at the bottom
    tc = np.clip(ss(0, .45, along) * (.45 + .75 * V), 0, 1.2)
    tuft = mix(root, base, np.clip(tc, 0, 1)) * (1 + np.maximum(tc - 1, 0))[..., None]
    out[..., :3] = np.where(right[..., None], tuft, out[..., :3]); out[..., 3] = np.where(right, np.clip(A * 1.6, 0, 1), 1)
    return out


class Skull:
    """Radius of the head about its centre, by direction."""
    def __init__(s, head, d):
        s.F = frame(d); s.c = s.F + [0, .02, -.07]
        q = head.v - s.c; s.q = q[q[:, 1] > -.16]
        s.r = np.linalg.norm(s.q, axis=1); s.tree = cKDTree(s.q / s.r[:, None])
        s.top = head.v[:, 1].max() - s.F[1]

    def rad(s, D):
        D = norm(np.atleast_2d(D)); _, i = s.tree.query(D, 8)
        return s.r[i].max(1)

    def at(s, D, off=0.):
        D = norm(np.atleast_2d(D)); return s.c + D * (s.rad(D) + off)[:, None]


def dirs(az, el):
    return np.stack([np.sin(az) * np.cos(el), np.sin(el), np.cos(az) * np.cos(el)], -1)


def edge_el(az, line=0., sk=None):
    """Elevation of the hairline seen from the skull's centre."""
    a = np.abs((az + np.pi) % (2 * np.pi) - np.pi)
    return np.interp(a, [0, .5, .9, 1.25, 1.45, 1.7, 2.1, 2.6, 3.15], [.5, .48, .32, .12, -.1, .1, -.2, -.75, -.85]) + line


class Geo:
    def __init__(s): s.v, s.n, s.uv, s.t, s.c, s.k = [], [], [], [], [], 0
    def add(s, v, t, uv, n=None, c=1.):
        v = np.asarray(v, float); n = B.vnorm(v, t) if n is None else n
        s.v.append(v); s.n.append(n); s.uv.append(uv); s.t.append(np.asarray(t) + s.k); s.k += len(v)
        s.c.append(np.broadcast_to(np.asarray(c, float), (len(v), 3)) if np.ndim(c) else np.full((len(v), 3), c))
    def grid(s, G, uv, closed=False, n=None, c=1., out=None):
        v, t, u = B.grid(G, closed)
        if closed: uv = np.concatenate([uv, uv[:, :1]], 1); n = None if n is None else np.concatenate([n, n[:, :1]], 1); c = np.concatenate([c, c[:, :1]], 1) if np.ndim(c) > 1 else c
        uv = uv.reshape(-1, 2); n = None if n is None else n.reshape(-1, 3)
        if out is not None:
            fn = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
            if (fn * (v[t[:, 0]] - out)).sum() < 0: t = t[:, ::-1]
        s.add(v, t, uv, n, np.asarray(c).reshape(-1, 3) if np.ndim(c) > 1 else c)
    def done(s): return np.concatenate(s.v), np.concatenate(s.n), np.concatenate(s.uv), np.concatenate(s.t), np.concatenate(s.c)


def grow(head, d, g):
    """g: dict(kind='curl'|'spike'|'mop'|'bob', c=colour, vol=thickness, n=tufts, len=..., fringe=...)"""
    kind = g.get('kind', 'curl'); sk = Skull(head, d); r = np.random.default_rng(g.get('seed', 3))
    vol = g.get('vol', .02); line = g.get('line', 0.); geo = Geo()
    rows, cols = 14, 40
    az = np.linspace(-np.pi, np.pi, cols, endpoint=False); e0 = edge_el(az, line)
    front = np.cos(az)
    def thick(az, s):
        a = np.abs((az + np.pi) % (2 * np.pi) - np.pi)
        side = g.get('side', 1.) ; back = g.get('back', 1.); topk = g.get('top', 1.)
        k = np.interp(a, [0, 1.5, 3.14], [g.get('front', 1.), side, back])
        k = k + (topk - k) * ss(.4, 1, s)
        return vol * k * (.25 + .75 * ss(0, .35, s))
    G = np.zeros((rows, cols, 3)); N = np.zeros_like(G); U = np.zeros((rows, cols, 2))
    for i in range(rows):
        s = i / (rows - 1); el = e0 + (np.pi / 2 - e0) * s ** .9
        D = dirs(az, el); R = sk.rad(D)
        R = ndimage.gaussian_filter1d(R, 1.2, mode='wrap')
        bump = (np.sin(az * 9 + s * 7) * np.sin(az * 5 - s * 11)) * g.get('lump', .25) * vol
        G[i] = sk.c + D * (R + thick(az, s) * .8 + bump - (.006 if i == 0 else 0))[:, None]; N[i] = D
        U[i] = np.stack([.02 + .46 * (np.abs(az) / np.pi), np.full(cols, .05 + .9 * s)], 1)
    if not g.get('nocap'): geo.grid(G, U, True, N, out=sk.c)
    n = g.get('n', 160); L0 = g.get('len', .05); W0 = g.get('w', .03)
    for j in range(n):
        a = r.uniform(-np.pi, np.pi); s = r.uniform(.05, 1) ** .8
        e = edge_el(a, line); el = e + (np.pi / 2 - .05 - e) * s
        D = dirs(a, el); R = sk.rad(D)[0]; th = float(thick(a, s))
        root = sk.c + D * (R + th * .55)
        down = np.array([0, -1., 0]); tang = norm(down - D * (down @ D)) if abs(D[1]) < .97 else norm(np.array([np.sin(a), 0, np.cos(a)]))
        side = norm(np.cross(D, tang))
        L = L0 * r.uniform(.7, 1.3); W = W0 * r.uniform(.7, 1.3)
        fr = max(0, np.cos(a))
        if kind == 'spike':
            dirn = norm(D + np.array([0, .5, 0]) + tang * -.3 * (1 - fr) + np.array([0, 0, .5]) * fr * g.get('fwd', .6) + r.normal(0, .25, 3))
            pts = [root + dirn * L * u + tang * L * .15 * u * u for u in np.linspace(0, 1, 4)]
        else:
            lift = g.get('lift', .5)
            sweep = g.get('sweep', 0.) * np.array([1., 0, 0]) * fr
            dirn = norm(tang + D * lift + r.normal(0, .3, 3) + sweep)
            if fr > .5: L *= g.get('fringe', .8)
            pts = []; ph = r.uniform(0, 6.28)
            for u in np.linspace(0, 1, 7):
                p = root + dirn * L * u + down * L * .35 * u * u
                if kind == 'curl': p = p + side * np.sin(ph + u * 9) * W * .3 * u
                q = p - sk.c; l = np.linalg.norm(q); Rl = sk.rad(q)[0] if u > 0 else R
                want = Rl + th * (.3 + .9 * np.sin(min(u, .8) * 2.2)) * (1 - .5 * u)
                if g.get('hug', kind == 'curl'): p = sk.c + q / l * (want + (W * .25 * np.cos(ph + u * 9) * u if kind == 'curl' else 0))
                elif l < want and u < .9: p = sk.c + q / l * want
                pts.append(p)
        pts = np.array(pts); ax_ = norm(pts[-1] - pts[0])
        across = norm(np.cross(ax_, D) + D * r.normal(0, .5))
        if kind == 'spike': across = norm(np.cross(ax_, r.normal(size=3)))
        for cr in ((across, norm(np.cross(ax_, across))) if kind == 'spike' else (across,)):
            Q = np.stack([pts - cr * W / 2, pts + cr * W / 2], 1)
            i = r.integers(4); u0 = .5 + i * .125 + .006; u1 = u0 + .113
            uv = np.stack([np.stack([np.full(len(pts), u0), np.full(len(pts), u1)], 1), np.repeat(np.linspace(.01, .99, len(pts))[:, None], 2, 1)], -1)
            nn = np.repeat(norm(D + [0, .3, 0])[None, None], len(pts), 0).repeat(2, 1)
            geo.grid(Q, uv, False, nn)
    v, nrm, uv, t, _ = geo.done()
    p = B.Part(v, nrm, uv, t, B.rigid(v, 'head'), hair_atlas(g['c'], kind, g.get('res', 512), g.get('seed', 3), g.get('root')), None, 'hair')
    return p


def lashes(p, d):
    """Which vertices of a source's loose hair are lashes or brows. A fringe hanging over the brow is neither."""
    import face as faces
    q = p.v - frame(d); near = (np.abs(q[:, 1] - .01) < .035) & (q[:, 2] > -.012) & (np.abs(q[:, 0]) < .066)
    lab = faces.islands(p.uv * 8000, p.t, len(p.v)); out = near.copy()
    for c in np.unique(lab):
        s = lab == c
        if near[s].any() and (q[s, 1].max() > .06 or np.abs(q[s, 0]).max() > .075): out[s] = False
    return out


def soften(p, head, d):
    """Lights loose hair like the head beneath it, so that no card shows as a dark sliver."""
    src = head.v[head.mouth < .5]; nrm = head.n[head.mouth < .5]
    dist, i = cKDTree(src).query(p.v, 6); w = 1 / (dist + .004); w /= w.sum(1, keepdims=True)
    n = (nrm[i] * w[..., None]).sum(1)
    out = norm(p.v - (frame(d) + [0, .0, -.07]))
    k = ss(.02, .06, dist[:, 0])[:, None]
    p.n = norm(norm(n) * (1 - k) + out * k)
    return p


def crop_hair(p):
    """Trims a hair part's texture to what its triangles use."""
    H, W = p.col.shape[:2]
    x0, x1 = int(max(0, p.uv[:, 0].min() * W - 2)), int(min(W, p.uv[:, 0].max() * W + 3))
    y0, y1 = int(max(0, (1 - p.uv[:, 1].max()) * H - 2)), int(min(H, (1 - p.uv[:, 1].min()) * H + 3))
    p.uv = np.stack([(p.uv[:, 0] * W - x0) / (x1 - x0), 1 - ((1 - p.uv[:, 1]) * H - y0) / (y1 - y0)], 1)
    p.col = p.col[y0:y1, x0:x1]; return p


def merge_hair(a, b):
    """Puts two hair parts side by side in one texture."""
    if a is None: return b
    S = max(a.col.shape[1], b.col.shape[1]); H = S if S <= 256 else S * 3 // 4
    rs = lambda c: np.asarray(Image.fromarray((np.clip(c, 0, 1) * 255).astype(np.uint8)).resize((S * 3 // 4 if S > 256 else S, H), Image.LANCZOS), np.float32) / 255
    col = np.concatenate([rs(a.col), rs(b.col)], 1)
    ua = np.stack([np.clip(a.uv[:, 0], 0, 1) * .5, a.uv[:, 1]], 1); ub = np.stack([.5 + b.uv[:, 0] * .5, b.uv[:, 1]], 1)
    k = {m: np.concatenate([a.k.get(m, np.zeros_like(a.v)), np.zeros_like(b.v)]) for m in a.k}
    return B.Part(np.concatenate([a.v, b.v]), np.concatenate([a.n, b.n]), np.concatenate([ua, ub]), np.concatenate([a.t, b.t + len(a.v)]), np.concatenate([a.W, b.W]), col, None, 'hair', k)


# ------------------------------------------------------------------ hard accessories
class Kit:
    """Small rigid things worn on the body, gathered into one vertex-coloured part with its own gloss."""
    def __init__(s): s.items = []
    def add(s, v, t, col, bone='head', gloss=.5, n=None, W=None, out=None):
        v = np.asarray(v, float); t = np.asarray(t)
        if out is not None:
            fn = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
            o = v[t].mean(1) - out
            if (fn * o).sum() < 0: t = t[:, ::-1]
        n = B.vnorm(v, t) if n is None else n
        c = C(col) if isinstance(col, str) else np.asarray(col, float)
        s.items.append((v, n, t, np.broadcast_to(c, v.shape).copy(), B.rigid(v, bone) if W is None else W, np.broadcast_to(np.asarray(gloss, float), (len(v),)).copy()))
        return s

    def tube(s, P, r, col, bone='head', gloss=.5, m=6, closed=False, **kw):
        P = np.asarray(P, float); n = len(P)
        if closed: P = np.concatenate([P, P[:1]]); n += 1
        T = norm(np.gradient(P, axis=0)); ref = np.array([0, 1., 0]) if abs(T[0, 1]) < .9 else np.array([1., 0, 0])
        G = np.zeros((n, m, 3)); N = np.zeros_like(G); th = np.linspace(0, 2 * np.pi, m, endpoint=False)
        X = norm(np.cross(T[0], ref))
        for i in range(n):
            X = norm(X - T[i] * (X @ T[i])); Y = np.cross(T[i], X)
            rr = r[i] if np.ndim(r) else r
            N[i] = np.cos(th)[:, None] * X + np.sin(th)[:, None] * Y; G[i] = P[i] + N[i] * rr
        v, t, _ = B.grid(G, True); nn = np.concatenate([N, N[:, :1]], 1).reshape(-1, 3)
        fn = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
        if (fn * nn[t[:, 0]]).sum() < 0: t = t[:, ::-1]
        if 'W' in kw and callable(kw['W']): kw['W'] = kw['W'](v)
        return s.add(v, t, col, bone, gloss, nn, **kw)

    def ball(s, c, r, col, bone='head', gloss=.5, n=12, m=8, **kw):
        a = np.linspace(0, 2 * np.pi, n, endpoint=False); G = np.zeros((m, n, 3)); r = np.broadcast_to(r, 3)
        for i in range(m):
            th = np.pi * (.02 + .96 * i / (m - 1)); G[i] = np.stack([np.sin(a) * np.sin(th), np.full(n, np.cos(th)), np.cos(a) * np.sin(th)], 1)
        v, t, _ = B.grid(G * r + c); nn = norm((v - c) / r ** 2)
        return s.add(v, t, col, bone, gloss, nn, out=np.asarray(c), **kw)

    def sheet(s, G, col, bone='head', gloss=.5, closed=False, out=None, **kw):
        v, t, _ = B.grid(np.asarray(G, float), closed)
        if not isinstance(col, str) and np.ndim(col) == 3:
            col = (np.concatenate([col, col[:, :1]], 1) if closed else col).reshape(-1, 3)
        if 'W' in kw and callable(kw['W']): kw['W'] = kw['W'](v)
        return s.add(v, t, col, bone, gloss, out=None if out is None else np.asarray(out, float), **kw)

    def part(s):
        if not s.items: return None
        off = 0; V, N, T, Cc, W, Gl = [], [], [], [], [], []
        for v, n, t, c, w, g in s.items:
            V.append(v); N.append(n); T.append(t + off); Cc.append(c); W.append(w); Gl.append(g); off += len(v)
        p = B.Part(np.concatenate(V), np.concatenate(N), np.zeros((off, 2)), np.concatenate(T), np.concatenate(W), kind='kit')
        p.vc = np.concatenate(Cc); p.gloss = np.concatenate(Gl); return p


def glasses(K, head, d, col='#1a1614', kind='round', lens=None, size=1., th=.0022):
    F = frame(d); ex = abs(d['P']['LEye'][0]) + .002
    q = head.v - F
    near = q[(np.abs(np.abs(q[:, 0]) - ex) < .02) & (np.abs(q[:, 1]) < .025)]
    zf = max(near[:, 2].max(), .02) + .008
    side = q[(np.abs(q[:, 1] - .005) < .015) & (q[:, 2] < -.03) & (q[:, 2] > -.07)]
    hw = np.abs(side[:, 0]).max() + .003 if len(side) else .075
    rx, ry = {'round': (.024, .022), 'square': (.027, .019), 'aviator': (.028, .023), 'big': (.029, .025), 'half': (.024, .012)}[kind]
    rx *= size; ry *= size; pw = {'round': 1, 'square': .55, 'aviator': .8, 'big': .7, 'half': .7}[kind]
    yc = -.012 if kind == 'half' else -.002
    for sg in (1, -1):
        a = np.linspace(0, 2 * np.pi, 24, endpoint=False); ca, sa = np.cos(a), np.sin(a)
        px = np.sign(ca) * np.abs(ca) ** pw * rx; py = np.sign(sa) * np.abs(sa) ** pw * ry
        if kind == 'aviator': py = py - .006 * np.clip(-sa, 0, 1) * np.clip(ca * .8 + .3, 0, 1); py = np.minimum(py, ry * .8)
        X = sg * (ex + px); Z = zf - np.maximum(np.abs(X) - .02, 0) * .25
        ring = np.stack([X, yc + py, Z], 1) + F
        K.tube(ring, th, col, closed=True, gloss=.7)
        if lens:
            c = ring.mean(0) + [0, 0, .003]; v = np.concatenate([[c], ring]); i = np.arange(24)
            t = np.stack([np.zeros(24, int), i + 1, (i + 1) % 24 + 1], 1)
            K.add(v, t, lens, gloss=.95, out=c - [0, 0, .1])
        o = np.array([sg * (ex + rx), yc + ry * .4, zf - (ex + rx - .02) * .25])
        K.tube(np.array([o, [sg * hw, .008, -.01], [sg * (hw + .002), .006, -.07], [sg * (hw - .004), -.015, -.1]]) + F, th * .9, col, gloss=.7)
    K.tube(np.array([[-(ex - rx), yc + .006, zf], [0, yc + .01, zf + .006], [ex - rx, yc + .006, zf]]) + F, th, col, gloss=.7)


# ------------------------------------------------------------------ borrowed hair
def tone(a, m, col, root=None, k=1.):
    """Recolours hair by its own light and shade, whatever colour it began."""
    L = lum(a); sel = m > .5
    if sel.sum() < 20: return a
    # even out broad patches of light and dark
    S = a.shape[0]; q = max(1, S // 128); w = sel[::q, ::q].astype(np.float32); sg = 128 / 14
    br = ndimage.gaussian_filter(L[::q, ::q] * w, sg) / np.maximum(ndimage.gaussian_filter(w, sg), .03)
    br = np.asarray(Image.fromarray(br.astype(np.float32), 'F').resize((a.shape[1], S), Image.BILINEAR))
    gm = float(np.median(L[sel])); L = L * np.clip(gm / np.maximum(br, .01), .5, 2.5) ** .7
    lo, mid, hi = np.percentile(L[sel], [4, 50, 97])
    t = np.where(L < mid, .5 * (L - lo) / max(mid - lo, 1e-3), .5 + .5 * (L - mid) / max(hi - mid, 1e-3))
    t = np.clip(.5 + (t - .5) * k, -.1, 1.15)[..., None]
    c = C(col) * .92; r = C(root) * .92 if root is not None else c * .45; h = np.minimum(c * 1.2 + .03, 1)
    out = np.where(t < .5, r + (c - r) * (t * 2), c + (h - c) * ((t - .5) * 2))
    return mix(a, out, m)


def swell(v, F, g, w=1.):
    """Moves hair outward from the skull: puff, lift, fwd, drop, wide, spikes."""
    c0 = np.array([0, .02, -.07]); q = v - F - c0; r = np.linalg.norm(q, axis=1); D = q / r[:, None]
    el = np.arcsin(np.clip(D[:, 1], -1, 1)); az = np.arctan2(D[:, 0], D[:, 2])
    e = ss(0, .5, el - edge_el(az, g.get('edge', 0))) * w
    up_ = ss(.2, 1.1, el) * w; fr = np.clip(D[:, 2], 0, 1)
    q2 = q + D * (g.get('puff', 0) * e)[:, None]
    q2[:, 1] += g.get('lift', 0) * up_ * (.4 + .6 * e)
    q2[:, 2] += g.get('fwd', 0) * up_ * fr
    if g.get('drop'): q2[:, 1] -= g['drop'] * ss(.0, -.6, el) * ss(1.2, 2.2, np.abs(az)) * w
    if g.get('wide'): q2[:, 0] *= 1 + g['wide'] * e
    if g.get('spikes'):
        n = np.sin(D[:, 0] * 23 + D[:, 2] * 9) * np.sin(D[:, 2] * 21 - D[:, 1] * 13) + .5 * np.sin(D[:, 1] * 31 + D[:, 0] * 17)
        q2 = q2 + D * (g['spikes'] * np.clip(n, 0, 2) * e)[:, None]
    return F + c0 + q2


def wig(head, d, g, S=512):
    """Hair lifted off another avatar: the cap of its scalp and its loose cards.
    g: dict(src=, c=, root=, k=, puff=, lift=, fwd=, drop=, wide=, line=)"""
    import face as faces
    sd = B.load(g['src']); F0, F1 = frame(sd), frame(d)
    cap = B.sub(sd, lambda m: m.endswith('_head'), S, 'head', 256)
    cards = B.sub(sd, lambda m: m.endswith('_opacity'), S, 'hair')
    R, hit = B.raster(cap, cap.v - F0, 256)
    R = np.stack([B.up(R[..., i], S) for i in range(3)], -1); hit = B.up(hit.astype(np.float32), S) > .5
    x, y, z = R[..., 0], R[..., 1], R[..., 2]
    a = cap.col; L = lum(a)
    face = (np.abs(np.abs(x) - .04) < .012) & (np.abs(y + .035) < .01) & (z > -.01) & hit
    skin = np.median(a[face], 0)
    dark = ss(lum(skin) * g.get('th', .7), lum(skin) * (g.get('th', .7) - .2), L)
    zone = scalp_mask(x, y, z, g.get('line', -.035)) * ~((np.abs(x) < .065) & (y < .03) & (z > -.03))
    core = scalp_mask(x, y, z, .03)
    # long hair hangs below the scalp line, away from the face and neck
    hang = ((np.abs(x) > .085) | (z < -.15) | ((y < -.1) & (np.hypot(x, z + .08) > .1))) & (g.get('long', False))
    lower = (np.arange(S)[:, None] > S * .6) & (np.arange(S)[None, :] > S * .36)
    inner = (np.arange(S)[:, None] > S * .6) & (np.arange(S)[None, :] < S * .36)
    m = np.maximum(zone * np.maximum(dark, core * g.get('all', .0)), hang * dark) * ~inner
    m = np.maximum(m, core * ~inner)
    if g.get('long'): m = np.maximum(m, lower * hit * 1.)
    m = ndimage.gaussian_filter(m.astype(np.float32), S / 500)
    m = np.clip((m - .35) / .4 + grain(S, 8, .8) * .12 * (m > .05), 0, 1) * hit
    ix = ndimage.distance_transform_edt(~hit, return_distances=False, return_indices=True)
    mf = m[ix[0], ix[1]]
    vm = mf[np.clip(((1 - cap.uv[:, 1]) * S).astype(int), 0, S - 1), np.clip((cap.uv[:, 0] * S).astype(int), 0, S - 1)]
    # keep triangles that touch hair; the alpha cuts the edge
    cen = cap.uv[cap.t].mean(1); cm = mf[np.clip(((1 - cen[:, 1]) * S).astype(int), 0, S - 1), np.clip((cen[:, 0] * S).astype(int), 0, S - 1)]
    cap.t = cap.t[(vm[cap.t].max(1) > .3) | (cm > .3)]
    B.compact(cap)
    solid = (mf > .9) & hit
    col = tone(a, solid.astype(np.float32), g['c'], g.get('root'), g.get('k', 1.))
    jx = ndimage.distance_transform_edt(~solid, return_distances=False, return_indices=True); col = col[jx[0], jx[1]]
    capA = np.dstack([col, mf])
    if cards is not None:
        q = cards.v - F0; lash = (np.abs(q[:, 1] - .01) < .035) & (q[:, 2] > -.012) & (np.abs(q[:, 0]) < .066)
        lab = faces.islands(cards.uv * 8000, cards.t, len(cards.v)); drop = np.zeros(len(q), bool)
        for c in np.unique(lab):
            s_ = lab == c
            if lash[s_].mean() > .5 or s_.sum() < 4: drop[s_] = True
            if g.get('cut') is not None and q[s_, 1].mean() < g['cut']: drop[s_] = True
        cards.t = cards.t[~drop[cards.t].any(1)]; B.compact(cards)
        cc = tone(cards.col[..., :3], (cards.col[..., 3] > .3).astype(np.float32), g['c'], g.get('root'), g.get('k', 1.))
        jx = ndimage.distance_transform_edt(cards.col[..., 3] <= .3, return_distances=False, return_indices=True); cc = cc[jx[0], jx[1]]
        cardA = np.dstack([cc, np.clip(cards.col[..., 3] * g.get('alpha', 1.15), 0, 1)])
    # fit: donor skull to this skull
    c0 = np.array([0, .02, -.07]); sk = Skull(head, d)
    def fit(v, off):
        q = v - F0 - c0; r = np.linalg.norm(q, axis=1); D = q / r[:, None]
        el = np.arcsin(np.clip(D[:, 1], -1, 1)); az = np.arctan2(D[:, 0], D[:, 2])
        e = ss(0, .5, el - edge_el(az, g.get('line', 0) * 8))
        up_ = ss(.2, 1.1, el); fr = np.clip(D[:, 2], 0, 1)
        sc = np.array(g.get('scale', (1, 1, 1)))
        q2 = q * sc
        q2 = q2 + D * ((g.get('puff', 0) * e + off))[:, None]
        q2[:, 1] += g.get('lift', 0) * up_ * (.4 + .6 * e)
        q2[:, 2] += g.get('fwd', 0) * up_ * fr
        if g.get('drop'): q2[:, 1] -= g['drop'] * ss(.0, -.6, el) * ss(1.2, 2.2, np.abs(az))
        if g.get('wide'): q2[:, 0] *= 1 + g['wide'] * e
        if g.get('spikes'):
            n = np.sin(D[:, 0] * 23 + D[:, 2] * 9) * np.sin(D[:, 2] * 21 - D[:, 1] * 13) + .5 * np.sin(D[:, 1] * 31 + D[:, 0] * 17)
            q2 = q2 + D * (g['spikes'] * np.clip(n, 0, 2) * e)[:, None]
        # never inside this head
        r2 = np.linalg.norm(q2, axis=1); D2 = q2 / r2[:, None]; mn = sk.rad(D2) + off
        near_ = (el > -.9) & (r < .2)
        r3 = np.where(near_, np.maximum(r2, mn), r2)
        return F1 + c0 + D2 * r3[:, None]
    cap.v = fit(cap.v, .003)
    # the cap's rim sinks into the skin, so that the edge is soft
    soft = ndimage.gaussian_filter(mf, S / 60)
    vm = soft[np.clip(((1 - cap.uv[:, 1]) * S).astype(int), 0, S - 1), np.clip((cap.uv[:, 0] * S).astype(int), 0, S - 1)]
    cc0 = F1 + c0; cap.v = cap.v - norm(cap.v - cc0) * ((1 - ss(.5, .95, vm)) * .007)[:, None]
    def weights(v):
        W = B.rigid(v, 'head'); k = ss(-.1, -.22, v[:, 1] - F1[1]) * .7
        W[:, BI['head']] = 1 - k; W[:, BI['neck']] = k * .5; W[:, BI['upperChest']] = k * .5; return W
    # only the rows of the texture the cap uses are kept
    r0, r1 = int(max(0, (1 - cap.uv[:, 1].max()) * S - 4)), int(min(S, (1 - cap.uv[:, 1].min()) * S + 4))
    cuv = np.stack([cap.uv[:, 0], 1 - ((1 - cap.uv[:, 1]) * S - r0) / (r1 - r0)], 1)
    A = B.Part(cap.v, cap.n, cuv, cap.t, weights(cap.v), capA[r0:r1], None, 'hair')
    if cards is None or not len(cards.t): return A
    cards.v = fit(cards.v, .004)
    Bp = B.Part(cards.v, cards.n, cards.uv, cards.t, weights(cards.v), cardA, None, 'hair')
    return merge_hair(A, Bp)


ON_HEAD = {'glasses': glasses}
ON_BODY = {}


def hair_mask(a, x, y, z, hit, skin, o):
    """How much of each texel of a head is hair, judged against the colours of the cheek and of the crown."""
    S = a.shape[0]
    feat = lambda c: np.concatenate([c * 1.0, (c / (c.sum(-1, keepdims=True) + .05))[..., :2] * 1.5], -1)
    f = feat(ndimage.gaussian_filter(a, (S / 700, S / 700, 0)))
    crown = hit & (y > .1)
    hc = np.median(f[crown], 0) if crown.sum() > 20 else feat(skin * .3)
    sc = feat(skin)
    ax = f - sc; dr = hc - sc; t = (ax @ dr) / max(dr @ dr, 1e-4)
    k = ss(.25, .7, t)
    # a generous outline of where short hair can be
    ang = np.abs(np.arctan2(x, z + .07))
    edge = np.interp(ang, [0, .5, .9, 1.15, 1.3, 1.5, 1.75, 2.1, 2.6, 3.15], [.04, .04, .03, .0, -.03, -.03, -.03, -.08, -.12, -.13]) + o.get('scalp', 0)
    zone = ss(edge - .01, edge + .01, y)
    if o.get('longhair'): zone = np.maximum(zone, ((np.abs(x) > .07) | (z < -.1) | (y > .03)) * 1.)
    if o.get('longhair') == 2:  # dark hair framing the face: everything dark that joins the crown
        dark = (t > .5) & hit & ~((np.abs(x) < .058) & (y < .03) & (y > -.03) & (z > -.03))
        lab, n = ndimage.label(dark | ((y > .09) & hit))
        ids = np.unique(lab[(y > .09) & hit & (lab > 0)])
        joined = ndimage.binary_dilation(np.isin(lab, ids), iterations=max(2, S // 150))
        zone = np.maximum(zone, joined * 1.)
    core = scalp_mask(x, y, z, .025)
    m = np.maximum(k * zone, core * (0 if o.get('bald') else 1) * np.maximum(k, ss(.0, .3, t)))
    if o.get('fullscalp'):
        fs = o['fullscalp'] if o['fullscalp'] != 1 else .0
        m = np.maximum(m, scalp_mask(x, y + (noise(S, 60, 5, 2) - .5) * .006, z, fs, .012) * .92)
    m = ndimage.gaussian_filter(m.astype(np.float32), S / 600)
    return m
