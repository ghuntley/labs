# Composes one face's skin maps: colour from fitted portraits (or the Vitruvian maps), filled out over the
# rest of the head, with relief, roughness, brows, stubble and the shade under the hair.
import functools
import numpy as np, cv2
from hk import *
import gnmh as gnm, lids, fields, photo, vit, solve
from fields import blur, mblur, lum, blob
from photo import lin, enc


@functools.lru_cache(None)
def F(n):
    """Template fields at any size."""
    base = fields.fields(1024)
    if n == 1024: return {k: v.astype(float) for k, v in base.items()}
    return {k: cv2.resize(v, (n, n), interpolation=cv2.INTER_LINEAR).astype(float) for k, v in base.items()}


def rs(a, n):
    if a.shape[0] == n: return a
    return cv2.resize(np.asarray(a, np.float32), (n, n), interpolation=cv2.INTER_AREA if n < a.shape[0] else cv2.INTER_CUBIC).astype(float)


@functools.lru_cache(None)
def mirror(n):
    """Where each texel's counterpart on the other side of the face lies."""
    def make():
        H = gnm.head(); m = fields.hmap(n); uv = fields.vuv()
        # vertices on the seam have two UVs; take the one nearest the mirrored layout
        k = H.faces(H.g('skin')); T = H.T[k]; U = gnm.head_uv()
        # mirror per triangle: find the triangle made of mirrored vertices
        key = {tuple(sorted(t)): i for i, t in enumerate(T)}
        out = np.zeros_like(U)
        for i, t in enumerate(T):
            mt = H.mirror[t]; j = key.get(tuple(sorted(mt)))
            if j is None: out[i] = uv[mt]; continue
            for c in range(3): out[i, c] = U[j][list(T[j]).index(mt[c])]
        _, cuv, CT = split_uv(np.arange(T.size).reshape(-1, 3), U)
        flat = out.reshape(-1, 2)
        mm = UVMap(cuv, CT, n)
        return mm.bake(flat).astype(np.float32)
    return cached(f'mirror1_{n}', make)


def flip(a):
    n = a.shape[0]; uv = mirror(n)
    return cv2.remap(np.asarray(a, np.float32), (uv[..., 0] * n - .5).astype(np.float32), ((1 - uv[..., 1]) * n - .5).astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE).astype(float)


def fill(a, w, n=None):
    """Spread the colour of weighted texels over the rest (push-pull)."""
    n = a.shape[0]
    def rec(c, w):
        if c.shape[0] <= 4:
            avg = c.sum((0, 1)) / max(w.sum(), 1e-6); return np.broadcast_to(avg, c.shape).copy()
        h = c.shape[0] // 2
        cs = cv2.resize(c, (h, h), interpolation=cv2.INTER_AREA); ws = cv2.resize(w, (h, h), interpolation=cv2.INTER_AREA)
        lo = cv2.resize(rec(cs, ws), c.shape[:2][::-1], interpolation=cv2.INTER_LINEAR)
        k = np.clip(w * 4, 0, 1)[..., None]
        return c / np.maximum(w, 1e-6)[..., None] * k + lo * (1 - k)
    w = np.asarray(w, np.float32); c = (a * w[..., None]).astype(np.float32)
    return rec(c, w).astype(float)


def clean_zone(n):
    f = F(n)
    return (f['face'] > .6) & (f['lipm'] < .05) & (f['brow'] < .1) & (np.minimum(f['dup'], f['dlo']) > .012) & (f['inside'] < .1) & (f['P'][..., 1] > .25) & (f['P'][..., 1] < .35)


# ------------------------------------------------------------------ portraits
def gather(views, ident, O, n=2048, hair=None):
    """Blend the de-lit colour of every view. The first view is the frontal one and leads."""
    f = F(n); P = f['P']
    cols, ws = [], []
    for k, (name, o) in enumerate(zip(views, O)):
        im = solve.portrait(name)
        col, conf, facing = photo.project(im, solve.load(name), ident, o, n)
        L = lin(photo.delight(col, conf, n))
        w = conf * ss(.3, .85, facing) ** 2
        if k == 0: w = w * 3 + conf * .02
        else:
            # side views only fill in: the features themselves come from the front
            core = ss(.0, .3, blob(P, [0, .27, .13], [.035, .06, .05]))
            w = w * (1 - .97 * core) * (1 - f['ears'] * .5)
        cols.append(L); ws.append(w)
    # match each side view to the front where both see the skin
    for k in range(1, len(cols)):
        both = np.minimum(ws[0], 1) * np.minimum(ws[k] * 2, 1) * (f['face'] > .3)
        if both.sum() < 100: continue
        g = (cols[0] * both[..., None]).sum((0, 1)) / np.maximum((cols[k] * both[..., None]).sum((0, 1)), 1e-6)
        cols[k] = cols[k] * np.clip(g, .6, 1.6)
        r = np.log((mblur(cols[0], both, n / 16) + .01) / (mblur(cols[k], both, n / 16) + .01))
        r = fill(rs(r, 256), rs(both, 256)); cols[k] = cols[k] * np.exp(np.clip(rs(r, n), -.3, .3))
    W = sum(ws); C = sum(c * w[..., None] for c, w in zip(cols, ws)) / np.maximum(W, 1e-6)[..., None]
    return C, np.clip(W, 0, 1)


def vit_base(n, tone=0.0):
    m = vit.maps(n); return lerp(m['col'], m['dark'], tone)


def compose(C, W, n, o):
    """Finished albedo (linear) from gathered colour C with confidence W. o: look options."""
    f = F(n); P = f['P']; s = n / 1024
    zone = clean_zone(n)
    # what counts as skin in the portraits: not hair, not the shadowed underside, not deep in the sockets
    hl = fields.hairline(P, o.get('recede', 0), o.get('low', 0), o.get('soft', 0))
    th = np.arctan2(np.abs(P[..., 0]), P[..., 2] - .02)
    edge = lerp(.012, .03, ss(.5, 1.0, th)) + o.get('trim', 0)
    W = W * ss(-edge * .4, -edge * 1.4, hl)
    # below the jaw line the portraits hold mostly shadow
    jaw = np.interp(th, [0, .3, .6, .9, 1.2, 1.5], [.196, .2, .21, .222, .235, .25]) + o.get('jaw', 0)
    W = W * ss(jaw - .006, jaw + .008, P[..., 1]) * ss(1.35, 1.1, th)
    W = W * (1 - f['inside']) * (1 - o.get('noears', .6) * f['ears'])
    ref = np.median(C[zone & (W > .5)], 0)
    # hair and deep shadow that strayed onto the skin
    dark = lum(C) / lum(ref)
    feat = np.maximum.reduce([f['lipm'], f['brow'], ss(.02, .012, np.minimum(f['dup'], f['dlo'])), f['nose'] * ss(.275, .265, P[..., 1])])
    outer = ss(.9, .4, f['face'])
    stray = np.maximum(ss(.6, .4, dark), ss(.8, .62, dark) * outer) * (1 - np.clip(feat * 2, 0, 1)) * (1 - o.get('beardkeep', 0))
    stray = np.clip(blur(ndimage.maximum_filter(stray, int(5 * s)), 3 * s) * 1.5, 0, 1)
    W = W * (1 - stray)
    # leftover shading at the sides of the face is evened out
    side = ss(.45, 1.0, th) * (1 - np.clip(feat * 2, 0, 1))
    lo0 = mblur(C, W, 25 * s)
    C = C * lerp(np.ones(3), np.clip(ref / np.maximum(lo0, .01), .7, 1.6), (side * o.get('even', .7))[..., None])
    # the other side of the face lends what one side lacks
    Cf, Wf = flip(C), flip(W)
    k2 = (1 - W) * Wf * .8 * (1 - np.clip(feat, 0, 1))
    C = (C * W[..., None] + Cf * k2[..., None]) / np.maximum(W + k2, 1e-6)[..., None]; W = W + k2

    V = vit_base(n, o.get('tone', 0)); vref = np.median(V[zone], 0)
    V = V * (ref / vref)
    # take the baked shading out from under the jaw and off the neck
    low = ss(.25, .21, P[..., 1]) * (1 - np.clip(f['lipm'] * 3, 0, 1)) * (1 - ss(.222, .228, P[..., 1]) * ss(.035, .028, np.abs(P[..., 0])) * (P[..., 2] > .1))
    low = np.maximum(low, ss(.6, .2, f['face']) * (1 - f['ears'])) * (1 - f['inside'])
    vl = mblur(V, 1 - f['inside'], 20 * s)
    V = V * lerp(np.ones(3), np.clip(ref / np.maximum(vl, .01), .7, 1.8), low[..., None])
    # low frequencies continue outward from the portrait; fine detail comes from the Vitruvian skin
    src = W * (1 - np.clip(feat * 1.5, 0, 1))
    ratio = np.log((C + .01) / (V + .01))
    lo = fill(rs(mblur(ratio, src, 12 * s), 256), rs(src, 256))
    lo = blur(rs(lo, n), 10 * s)
    far = ss(0, .5, blur(rs(src, 256), 20)); far = rs(far, n)[..., None]
    base = (V + .01) * np.exp(np.clip(lo, -.5, .5) * (.4 + .6 * far)) - .01
    # ears keep their own colour from the base
    Wb = np.clip(blur(W, 3 * s) * 1.15, 0, 1) * (1 - f['inside'])
    # two-band blend so that edges do not show
    A = lerp(base, C, Wb[..., None])
    return A, ref


def grade(A, ref, o):
    """Bring the skin to the tone the body wears, and adjust saturation."""
    want = lin(hexc(o['skin'])) if 'skin' in o else ref
    g = lerp(np.ones(3), want / ref, o.get('match', 1.0))
    A = A * g; ref = ref * g
    l = lum(A)[..., None]; A = l + (A - l) * o.get('sat', 1.0)
    if 'contrast' in o: A = ref * (np.maximum(A, 1e-4) / ref) ** o['contrast']
    return np.clip(A, 0, 1), ref


def sharpen(A, n, k=.5):
    s = n / 1024; L = np.log(A + .01)
    d = L - blur(L, 1.5 * s)
    return np.maximum(np.exp(L + np.clip(d, -.3, .3) * k) - .01, 0)


def paint(A, ref, n, o, seed=1):
    """Brows, makeup, stubble, the scalp under hair and the inside of the mouth. Returns albedo and masks."""
    f = F(n); P = f['P']; s = n / 1024; rng = np.random.default_rng(seed)
    hair = lin(hexc(o.get('hair', '#4a3524'))); browc = lin(hexc(o.get('browc', o.get('hair', '#4a3524'))))
    M = {}
    # brows
    b = o.get('brow')
    bm = np.zeros((n, n))
    if b is not None:
        strip = fields.brow_strip(**{k: v for k, v in b.items() if k != 'k'}, seed=seed)
        bm = fields.front_to_uv(strip, 1024, fields.BROW_BOX) if n == 1024 else front(strip, n, fields.BROW_BOX)
        A = lerp(A, browc * (.7 + .6 * fields.grain(n, seed, 1.5 * s)[..., None].clip(-1, 1) * .3 + .1), (np.clip(bm, 0, 1) * b.get('k', .8))[..., None])
    M['brow'] = np.clip(bm, 0, 1)
    # makeup
    lip = f['lipm']
    if 'lip' in o:
        lc = lin(hexc(o['lip'])); sh = np.clip(lum(A) / max(np.median(lum(A)[lip > .7]), 1e-3), .5, 1.4)
        A = lerp(A, lc * sh[..., None], (lip * o.get('lipk', .6))[..., None])
    if o.get('blush'):
        z = blob(P, [.042, .272, .11], [.022, .018, .05]) * o['blush']
        A = lerp(A, A * [1.06, .80, .82], z[..., None])
    up = (f['dup'] < f['dlo']) & (P[..., 1] > .296)
    if o.get('shadow'):
        z = np.exp(-(f['dup'] / .009) ** 2) * up * (1 - f['inside']) * ss(.0, .006, f['dcorner'])
        z = blur(z, 2 * s) * o.get('shadowk', .5); sc = lin(hexc(o['shadow']))
        A = lerp(A, sc * (lum(A) / lum(ref))[..., None], z[..., None])
    liner = np.exp(-(f['dup'] / o.get('linerw', .0016)) ** 2) * up * ss(.002, .008, f['dcorner'])
    liner = np.maximum(liner, np.exp(-(f['dlo'] / .0012) ** 2) * ~up * .45 * ss(.004, .012, f['dcorner']))
    A = lerp(A, np.array([.02, .012, .01]), (liner * o.get('liner', .5))[..., None])
    # stubble
    st = np.zeros((n, n))
    if o.get('stubble'):
        full, _, _ = fields.beard_fields(P, f, lip)
        dots = fields.strand_noise(n, seed, max(2, int(2 * s)), .5)
        st = full * o['stubble']
        A = lerp(A, A * [.86, .85, .88], (st * .6)[..., None])
        A = lerp(A, browc * 1.2, (st * dots * .35)[..., None])
    M['stubble'] = st
    # scalp under the hair
    hl = fields.hairline(P, o.get('recede', 0), o.get('low', 0), o.get('soft', 0))
    nz = fields.grain(n, seed + 3, 10 * s) * .0015
    strands = fields.strand_noise(n, seed + 1, int(6 * s), .6)
    bare = (1 - np.clip(f['ears'] * 2, 0, 1)) * (1 - f['inside']) * o.get('scalp', 1)
    sc = ss(-.004, .016, hl + nz) * bare
    # single hairs thicken toward the line, combed back from the face
    fine = hairline_hairs(hl + nz, n, seed) * bare
    A = lerp(A, A * .72, (ss(-.016, .004, hl + nz) * bare * .6)[..., None])
    A = lerp(A, hair * 1.1, (fine * .75)[..., None])
    A = lerp(A, lerp(A * .55, hair * (.7 + .6 * strands[..., None]), .85), sc[..., None])
    M['scalp'] = np.maximum(sc, fine * .5)
    # inside: wet lip, then the dark of the mouth; the sockets behind the lids
    inside = f['inside']
    depth = ss(.125, .085, P[..., 2] + np.abs(P[..., 0]) * .6)
    flesh = lerp(ref * [.55, .28, .26], np.array([.03, .007, .006]), depth[..., None])
    sock = ref * [.6, .35, .32]
    A = lerp(A, lerp(flesh, sock, f['socket'][..., None]), inside[..., None])
    return A, M


def hairline_hairs(hl, n, seed):
    """Short hairs drawn in the texture across the hairline, sparse outside it and dense within."""
    rng = np.random.default_rng(seed + 11); s = n / 1024
    m = fields.hmap(1024).cov; m = cv2.resize(m.astype(np.uint8), (n, n), interpolation=cv2.INTER_NEAREST) > 0
    gy, gx = np.gradient(blur(hl, 4 * s))
    ys, xs = np.where(m & (hl > -.012) & (hl < .02))
    p = ss(-.012, .012, hl[ys, xs]) ** 1.5 + .01
    k = rng.choice(len(ys), int(9000 * s), p=p / p.sum())
    img = np.zeros((n, n), np.float32)
    for i in k:
        y, x = ys[i], xs[i]; d = np.array([gx[y, x], gy[y, x]]); d /= np.linalg.norm(d) + 1e-12
        a = np.arctan2(d[1], d[0]) + rng.normal(0, .35); L = rng.uniform(5, 12) * s
        b = a + rng.normal(0, .3)
        pts = np.array([[x, y], [x + np.cos(a) * L / 2, y + np.sin(a) * L / 2], [x + np.cos(a) * L / 2 + np.cos(b) * L / 2, y + np.sin(a) * L / 2 + np.sin(b) * L / 2]])
        cv2.polylines(img, [(pts * 8).astype(np.int32)], False, float(rng.uniform(.3, .9)), 1, cv2.LINE_AA, 3)
    return np.clip(blur(img, .5 * s) * 1.3, 0, 1)


def front(canvas, n, box):
    f = F(n); P = f['P']; H, W = canvas.shape[:2]; x0, y0, x1, y1 = box
    cx = (P[..., 0] - x0) / (x1 - x0) * W; cy = (1 - (P[..., 1] - y0) / (y1 - y0)) * H
    out = cv2.remap(np.asarray(canvas, np.float32), cx.astype(np.float32), cy.astype(np.float32), cv2.INTER_LINEAR, borderValue=0)
    return out * ss(.04, .07, P[..., 2]) * (1 - f['inside'])


def relief(A, W, n, o, M, seed=1):
    """Normal map, roughness and cavity."""
    f = F(n); P = f['P']; s = n / 1024; m = vit.maps(n)
    vh = m['h']; vh = fields.soft_clip((vh - blur(vh, 6 * s)) * 60, 1.0) * ss(.002, .006, np.minimum(f['dup'], f['dlo']))
    if o.get('age'): a = m['age']; vh = vh + (a - blur(a, 12 * s)) * 40 * o['age']
    L = np.log(lum(A) + .02)
    ph = (L - blur(L, 5 * s)) * 2.2
    ph = fields.soft_clip(ph, .6)
    feat = ss(.004, .012, np.minimum(f['dup'], f['dlo']))
    h = vh * o.get('bump', 1.0) * (1 - .5 * W) + ph * W * feat * o.get('pbump', 1.0)
    h = h + rs(fields.lip_lines(1024), n) * .5 * f['lipm']
    h = h + M['brow'] * .6 + M['stubble'] * fields.grain(n, seed + 9, .8) * .15
    h = h * (1 - f['inside'])
    nr = height_to_normal(blur(h, .6), 1.6 * s)
    cav = np.clip(.5 + (h - blur(h, 3 * s)) * .8, 0, 1)
    # roughness by region: oilier on the forehead, nose and chin
    vr = m['rough']; vr = np.clip(vr - blur(vr, 20 * s), -.1, .1)
    tz = np.maximum(blob(P, [0, .285, .13], [.02, .04, .05]), blob(P, [0, .345, .12], [.04, .02, .05]) * .8)
    r = .52 + np.clip(vr, -.2, .2) * .5 - .1 * tz - .04 * blob(P, [0, .205, .13], [.02, .015, .03])
    r = r + o.get('rough', 0) + (fields.grain(n, seed + 5, 8 * s)) * .02
    r = lerp(r, o.get('lipr', .36), f['lipm'])
    r = r + .25 * M['brow'] + .3 * M['scalp'] + .08 * M['stubble']
    wet = np.exp(-(np.minimum(f['dup'], f['dlo']) / .0018) ** 2)
    r = lerp(r, .18, wet)
    return nr, np.clip(r, .1, 1), cav
