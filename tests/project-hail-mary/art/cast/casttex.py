# Texture pass for the cast: recolour hair, paint beards, soften painted lashes, pack roughness.
# Adapted from tests/electric-sheep/art/casttex.py.
# python3 casttex.py <work dir> <out dir> [ids...]
import sys, os, json, glob
import numpy as np, cv2
from PIL import Image
from concurrent.futures import ProcessPoolExecutor
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from roster import CAST
import face as FACE

def rd(f, mode='RGB'): return np.asarray(Image.open(f).convert(mode), np.float32) / 255
def rs(a, s): return cv2.resize(a, (s, s), interpolation=cv2.INTER_AREA)
def save(a, f, q=82):
    Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)).save(f, quality=q, method=5)
def lum(a): return a[..., 0] * 0.3 + a[..., 1] * 0.59 + a[..., 2] * 0.11
def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

def raster(P, T, UV, S, attrs):
    """Rasterise per-vertex attributes into uv space."""
    out = np.zeros((S, S, attrs.shape[1]), np.float32); cov = np.zeros((S, S), np.float32)
    pts = np.stack([UV[..., 0] * S, (1 - UV[..., 1]) * S], -1)
    for t, q in zip(T, pts):
        x0, y0 = np.maximum(np.floor(q.min(0)).astype(int), 0); x1, y1 = np.minimum(np.ceil(q.max(0)).astype(int) + 1, S)
        if x1 <= x0 or y1 <= y0: continue
        yy, xx = np.mgrid[y0:y1, x0:x1] + 0.5
        (ax, ay), (bx, by), (cx, cy) = q
        den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
        if abs(den) < 1e-9: continue
        w0 = ((by - cy) * (xx - cx) + (cx - bx) * (yy - cy)) / den; w1 = ((cy - ay) * (xx - cx) + (ax - cx) * (yy - cy)) / den; w2 = 1 - w0 - w1
        m = (w0 >= -0.02) & (w1 >= -0.02) & (w2 >= -0.02)
        val = w0[..., None] * attrs[t[0]] + w1[..., None] * attrs[t[1]] + w2[..., None] * attrs[t[2]]
        out[y0:y1, x0:x1][m] = val[m]; cov[y0:y1, x0:x1][m] = 1
    return out, cov

def dilate(a, cov, n=6):
    a = a * cov[..., None]; c = cov.copy()
    for _ in range(n):
        s = cv2.blur(a * c[..., None], (3, 3)); w = cv2.blur(c, (3, 3))
        if s.ndim == 2: s = s[..., None]
        new = (c == 0) & (w > 0); a[new] = s[new] / w[new][:, None]; c[new] = 1
    return a

def recolor(rgb, target, mask, ref):
    l = lum(rgb); t = np.array(target, np.float32)
    col = t * (np.clip(l / ref, 0, 2.2) ** 0.8)[..., None]
    return rgb * (1 - mask[..., None]) + col * mask[..., None]

def lower_lid(Q, T):
    """Fit the curve where the lower lid crosses an eyeball. Q is in units of the eye's radius."""
    xs, ys = np.linspace(-1.2, 1.2, 96), np.linspace(-0.8, 0.8, 64); X, Y = np.meshgrid(xs, ys)
    q = 1 - X * X - Y * Y; ball = np.sqrt(np.maximum(q, 0)); vis = q > 0
    for a, b, c in Q[T]:
        den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
        if abs(den) < 1e-9: continue
        w0 = ((b[1] - c[1]) * (X - c[0]) + (c[0] - b[0]) * (Y - c[1])) / den; w1 = ((c[1] - a[1]) * (X - c[0]) + (a[0] - c[0]) * (Y - c[1])) / den; w2 = 1 - w0 - w1
        vis &= ~((w0 >= 0) & (w1 >= 0) & (w2 >= 0) & (w0 * a[2] + w1 * b[2] + w2 * c[2] > ball))
    cols = [i for i in range(len(xs)) if vis[:, i].sum() > 2]
    return np.polyfit(xs[cols], [ys[np.argmax(vis[:, i])] for i in cols], 2), xs[cols[0]], xs[cols[-1]]

def soften_lashes(col, nrm, g, k):
    """Fade the long lower lashes painted on the cheek, which read as spikes in close-up."""
    P = np.stack([g['P'][:, 0], g['P'][:, 2], -g['P'][:, 1]], 1).astype(np.float32); e0 = g['eyeL']; S = col.shape[0]
    T, UV = g['head'], g['headuv']
    for s in (1, -1):
        Q = (P - np.array([e0[0] * s, e0[2], -e0[1]], np.float32)) / 0.0155
        C = Q[T].mean(1); sel = (np.abs(C[:, 0]) < 1.8) & (np.abs(C[:, 1]) < 1.6) & (C[:, 2] > -0.2)
        curve, x0, x1 = lower_lid(Q, T[sel])
        px = np.stack([UV[sel][..., 0] * S, (1 - UV[sel][..., 1]) * S], -1)
        (a0, b0), (a1, b1) = np.maximum(px.min((0, 1)).astype(int) - 8, 0), np.minimum(px.max((0, 1)).astype(int) + 8, S)
        N = max(a1 - a0, b1 - b0); a0, b0 = min(a0, S - N), min(b0, S - N)
        pos, cov = raster(Q, T[sel], np.stack([(px[..., 0] - a0) / N, 1 - (px[..., 1] - b0) / N], -1), N, Q)
        pos = dilate(pos, cov, 4); x, y, z = pos[..., 0], pos[..., 1], pos[..., 2]
        ppm = float(np.median(1 / np.maximum(np.abs(np.gradient(x, axis=1))[cov > 0.5], 1e-3)))
        d = np.polyval(curve, np.clip(x, x0, x1)) - y
        w = ss(0.0, 0.12, d) * ss(0.8, 0.55, d) * ss(x0 - 0.25, x0 + 0.05, x) * ss(x1 + 0.25, x1 - 0.05, x) * (z > 0.1) * cov
        w = cv2.GaussianBlur(w.astype(np.float32), (0, 0), max(1, ppm * 0.03))
        c, n = col[b0:b0 + N, a0:a0 + N], nrm[b0:b0 + N, a0:a0 + N]
        ks = int(ppm * 0.3) | 1
        skin = cv2.GaussianBlur(cv2.morphologyEx(c, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (ks, ks))), (0, 0), ppm * 0.06)
        below = np.roll(c, -int(ppm * 0.6), axis=0)  # borrow pores from the cheek
        fill = skin * 0.97 + np.clip(below - cv2.GaussianBlur(below, (0, 0), ppm * 0.06), -0.04, 0.04)
        dark = cv2.GaussianBlur(cv2.dilate(ss(0.01, 0.07, lum(skin) - lum(c)).astype(np.float32), np.ones((3, 3))), (0, 0), 1)
        m = (np.clip(dark * 1.3, 0, 1) * w * k)[..., None]
        col[b0:b0 + N, a0:a0 + N] = c * (1 - m) + fill * m
        nrm[b0:b0 + N, a0:a0 + N] = n * (1 - m) + cv2.GaussianBlur(n, (0, 0), ppm * 0.08) * m

def suit(name, work, body, f, out):
    import pickle
    from suit import suit as make
    if os.path.exists(f'{out}/{name}_b.webp') and not os.environ.get('RESUIT'): return
    g = np.load(f'{work}/{body}.npz'); rest = pickle.load(open(f'{work}/{body}.pkl', 'rb'))['meta']['rest']
    make(name, g['P'], g['body'], g['bodyuv'], g['W'], rest, f, out, globals())

def one(job):
    cid, work, out = job; spec = CAST.get(cid, {})
    info = json.load(open(f'{work}/{cid}.json')); g = np.load(f'{work}/{cid}.npz')
    def find(d, pre, k):
        g_ = sorted(glob.glob(f'{d}/{pre}_{k}.tga')) or sorted(glob.glob(f'{d}/{pre}_{k}_*.tga'))
        return g_[0] if g_ else f'{d}/{pre}_{k}.tga'
    f = lambda k: find(info.get('bdir', info['dir']), info.get('bprefix', info['prefix']), k) if k.startswith('body') else find(info['dir'], info['prefix'], k)
    bP, bT, bUV, bW = (g['bP'], g['bT'], g['bUV'], g['bW']) if 'bP' in g else (g['P'], g['body'], g['bodyuv'], g['W'])
    P = g['P']; eye = g['eyeL']; mouth = g['mouth']; brow = g['brow']; headp = g['headp']
    S = 512
    pos, cov = raster(P, g['head'], g['headuv'], S, P.astype(np.float32)); pos = dilate(pos, cov)
    x, y, z = np.abs(pos[..., 0]), pos[..., 1], pos[..., 2]
    front = ss(eye[1] + 0.06, eye[1] + 0.02, y)
    # face region (skin), excluding the mouth interior island in the lower left of the atlas
    yy, xx = np.mgrid[0:S, 0:S] / S
    # mouth interior: geometry tucked behind the lips
    innerT = (P[g['head']].mean(1)[:, 1] > mouth[1] + 0.004) & (np.abs(P[g['head']].mean(1)[:, 0]) < 0.035) & (np.abs(P[g['head']].mean(1)[:, 2] - mouth[2]) < 0.04)
    uvc = g['headuv'].mean(1); innerT &= (uvc[:, 0] < 0.25) & (uvc[:, 1] < 0.4)
    _, inner = raster(P, g['head'][innerT], g['headuv'][innerT], S, P[:, :1].astype(np.float32))
    inner = cv2.dilate(inner, np.ones((5, 5), np.uint8))
    face = front * ss(0.075, 0.06, x) * ss(mouth[2] - 0.06, mouth[2] - 0.04, z) * ss(brow[2] + 0.06, brow[2] + 0.035, z) * (1 - inner)
    hero = spec.get('hero'); S2 = 2048 if hero else 1024; K = S2 / 1024
    if spec.get('suit'): suit('suit_' + ('f' if 'Female' in spec['body'] else 'm'), work, spec['body'], f, out)
    if spec.get('share'): return cid
    col = rs(rd(f('head_color')), S2); nrm = rs(rd(f('head_normal')), S2); spc = lum(rs(rd(f('head_specular')), S2))
    if spec.get('clean'):
        # paint out jewellery baked into the neck by carrying the skin above and below it across
        y0, y1, x0, x1 = int(0.655 * S2), int(0.725 * S2), int(0.36 * S2), int(0.64 * S2)
        t = np.linspace(0, 1, y1 - y0)[:, None, None]
        w = np.zeros((S2, S2), np.float32); w[y0:y1, x0:x1] = 1; w = cv2.GaussianBlur(w, (0, 0), 8 * K)[..., None] * 1.0
        w = np.clip(w * 1.6, 0, 1)
        for img in (col, nrm):
            soft = cv2.GaussianBlur(img, (0, 0), 6 * K); fill = img.copy()
            fill[y0:y1] = soft[y0 - 4][None] * (1 - t) + soft[y1 + 4][None] * t
            img[:] = img * (1 - w) + fill * w
    if spec.get('lashes'): soften_lashes(col, nrm, g, spec['lashes'])
    up = lambda a: cv2.resize(a.astype(np.float32), (S2, S2), interpolation=cv2.INTER_LINEAR)
    if spec.get('neck'):
        # carry neck skin down over the dark seam at the foot of the head
        chk = (np.abs(x - 0.035) < 0.01) & (np.abs(z - (eye[2] - 0.03)) < 0.01) & (front > 0.5)
        sc = np.median(rs(col, S)[chk], 0) * 0.9
        w = up(ss(mouth[2] - 0.07, mouth[2] - 0.1, z) * (1 - inner)) * ss(0.5, 0.56, np.mgrid[0:S2, 0:S2][0] / S2) * (np.mgrid[0:S2, 0:S2][1] / S2 > 0.2)
        col = col * (1 - w[..., None]) + sc * w[..., None]
    faceU, innerU = up(face), up(inner)
    hairimg = rd(f('opacity_color'), 'RGBA') if os.path.exists(f('opacity_color')) and 'hair' in info['parts'] else None
    if 'hair' in spec:
        top = (z > brow[2] + 0.07) & (cov > 0)
        chk = (np.abs(x - 0.035) < 0.01) & (np.abs(z - (eye[2] - 0.03)) < 0.01) & (front > 0.5)
        small = rs(col, S)
        hc, sc = np.median(small[top], 0), np.median(small[chk], 0)
        lab = lambda c: cv2.cvtColor(c.astype(np.float32), cv2.COLOR_RGB2Lab)
        L = lab(col); hl, sl = lab(hc[None, None])[0, 0], lab(sc[None, None])[0, 0]
        wts = np.array([0.6, 1.5, 1.5], np.float32)
        dh = np.linalg.norm((L - hl) * wts, axis=-1); ds = np.linalg.norm((L - sl) * wts, axis=-1)
        region = up(np.maximum(ss(brow[2] + 0.015, brow[2] + 0.04, z), ss(eye[1] + 0.03, eye[1] + 0.06, y)) * (1 - inner))
        m = ss(-4, 6, ds - dh) * region
        m = np.maximum(m, up(ss(brow[2] + 0.06, brow[2] + 0.08, z)))
        if spec.get('clean'):
            # everything on the scalp that is not plainly skin, plus the hair island in the corner of the atlas
            Y, X = np.mgrid[0:S2, 0:S2] / S2
            m = np.maximum(m, ss(14, 26, ds) * up(np.maximum(ss(brow[2] + 0.01, brow[2] + 0.03, z), ss(eye[1] + 0.035, eye[1] + 0.055, y)) * (1 - inner)))
            isle = ((X > 0.5) & (Y > 0.62) & (up(cov) > 0) & (up(y) > eye[1] + 0.1)).astype(np.uint8)
            isle = cv2.morphologyEx(isle, cv2.MORPH_CLOSE, np.ones((int(40 * K),) * 2, np.uint8))
            m = np.maximum(m, cv2.dilate(isle, np.ones((int(24 * K),) * 2, np.uint8)).astype(np.float32))
            m = np.where((Y > 0.6) & (isle == 0), 0, m)
        m = cv2.GaussianBlur(m.astype(np.float32), (0, 0), 2 * K)
        if spec.get('soft'):
            # thin out toward the hairline so that grey hair does not end in a hard rim
            wide = cv2.GaussianBlur(m, (0, 0), 14 * K)
            m = m * ss(0.45, 0.95, wide) * 0.85 + m * 0.15
        col = recolor(col, spec['hair'], m, max(float(lum(hc)), 0.05))
        if hairimg is not None:
            mm = hairimg[..., 3] > 0.5; r2 = np.median(lum(hairimg[..., :3])[mm])
            hairimg[..., :3] = recolor(hairimg[..., :3], spec['hair'], np.ones(mm.shape, np.float32), max(r2, 0.05) * 1.15)
    beardA = 0
    if 'beard' in spec:
        # vandyke: a moustache over the lip and a pointed chin beard, drawn hair by hair
        mz = mouth[2] + 0.005
        zc = mz + 0.0125 - (x / 0.03) ** 2 * 0.007
        mous = ss(0.0075, 0.002, np.abs(z - zc)) * ss(0.034, 0.02, x)
        wch = 0.017 - np.clip((mz - z - 0.024) * 0.45, 0, 0.012)
        chin = ss(wch + 0.006, wch - 0.008, x) * ss(mz - 0.007, mz - 0.02, z) * ss(mz - 0.066, mz - 0.048, z) * ss(mouth[1] + 0.05, mouth[1] + 0.03, y)
        jaw = ss(mz + 0.0 + x * 0.5, mz - 0.03 + x * 0.5, z) * ss(mz - 0.07, mz - 0.045, z) * np.maximum(ss(0.018, 0.03, x), ss(mz - 0.008, mz - 0.02, z)) * 0.8
        if 'under' in spec: jaw = ss(mz - 0.004 + x * 0.45, mz - 0.035 + x * 0.45, z) * ss(mz - 0.068, mz - 0.04, z) * np.maximum(ss(0.018, 0.03, x), ss(mz - 0.008, mz - 0.02, z)) * 0.7
        b = up(np.maximum(mous, np.maximum(chin, jaw)) * ss(eye[1] + 0.09, eye[1] + 0.06, y) * (1 - inner) * cov)
        b = cv2.GaussianBlur(b, (0, 0), 2.5 * K)
        rng = np.random.default_rng(3)
        ys, xs = np.where(b > 0.04); y0, y1, x0, x1 = max(0, ys.min() - 30), min(S2, ys.max() + 30), max(0, xs.min() - 30), min(S2, xs.max() + 30)
        SS = 2; hairs = np.zeros(((y1 - y0) * SS, (x1 - x0) * SS), np.uint8); tone = np.zeros_like(hairs)
        cx = (x0 + x1) / 2
        for _ in range(int(60000)):
            i = rng.integers(len(ys)); hy, hx = ys[i] + rng.random(), xs[i] + rng.random()
            if rng.random() > b[int(hy), int(hx)] * 1.15: continue
            ang = (hx - cx) / (x1 - x0) * 1.1 + rng.normal(0, 0.22); ln = rng.uniform(3, 7) * K
            p0 = (int((hx - x0) * SS), int((hy - y0) * SS)); p1 = (int(p0[0] + np.sin(ang) * ln * SS), int(p0[1] + np.cos(ang) * ln * SS))
            cv2.line(hairs, p0, p1, 255, 1, cv2.LINE_AA); cv2.line(tone, p0, p1, int(rng.uniform(90, 255)), 1)
        dn = lambda a: cv2.resize(a, (x1 - x0, y1 - y0), interpolation=cv2.INTER_AREA).astype(np.float32) / 255
        H = np.zeros((S2, S2), np.float32); Tn = np.zeros((S2, S2), np.float32)
        H[y0:y1, x0:x1] = dn(hairs); Tn[y0:y1, x0:x1] = dn(tone)
        under = cv2.GaussianBlur(b, (0, 0), 3 * K)
        alpha = np.clip(H * 0.8 * b + under * spec.get('under', 0.3), 0, 0.85 if 'under' in spec else 0.8) * spec['beard']
        shade = np.clip(lum(cv2.GaussianBlur(col, (0, 0), 8 * K)) / 0.55, 0.6, 1.2)
        bc = np.array(spec.get('beardc', (0.17, 0.12, 0.09)), np.float32) * ((0.7 + 0.7 * Tn) * shade)[..., None]
        col = col * (1 - alpha[..., None]) + bc * alpha[..., None]
        spc = spc * (1 - alpha)
        beardA = alpha
    # roughness from the specular map; pack into a half-res map: R rough, G skin mask
    rough = np.clip(0.66 - spc * 0.9, 0.46, 0.72)
    lm = dict(ex=abs(eye[0]), my=mouth[2] - eye[2], ny=g['nose'][2] - eye[2], cx=abs(g['corner'][0]))
    FX, FY, FF = up(x), up(z - eye[2]), up(front * (1 - inner) * cov)
    if hero: col = FACE.sharpen(col, 0.45)
    col, nrm = FACE.age(col, nrm, FX, FY, FF, lm, spec.get('age', 0))
    rough = FACE.roughness(rough, FX, FY, FF, lm)
    rough = rough * (1 - innerU) + 0.3 * innerU
    skin = np.clip(faceU + 0.0, 0, 1)
    # broader skin mask for subsurface: anything skin coloured outside the atlas islands
    hsv = cv2.cvtColor((np.clip(col, 0, 1) * 255).astype(np.uint8), cv2.COLOR_RGB2HSV).astype(np.float32) / 255
    skinc = ((hsv[..., 0] < 0.12) | (hsv[..., 0] > 0.95)) & (hsv[..., 1] > 0.15) & (hsv[..., 2] > 0.2)
    skin = np.maximum(skin, cv2.GaussianBlur(skinc.astype(np.float32), (0, 0), 3 * K) * (1 - innerU))
    if 'under' in spec: skin = skin * (1 - beardA * 0.4); rough = np.maximum(rough, 0.7 * beardA)
    orm = np.stack([rough, skin, innerU], -1)
    save(col, f'{out}/{cid}_h.webp', 86 if hero else 82); save(rs(nrm, 1536 if hero else 768), f'{out}/{cid}_hn.webp', 84); save(rs(orm, 512 if hero else 256), f'{out}/{cid}_hm.webp', 80)
    B = 1024 if spec.get('hero') else 512
    bc = rs(rd(f('body_color')), B); BN = 768 if hero else 512; bn = rs(rd(f('body_normal')), BN)
    bs = lum(rs(rd(f('body_specular')), 256)) if os.path.exists(f('body_specular')) else np.full((256, 256), 0.1, np.float32)
    if any(k in spec for k in ('top', 'legs', 'stripes', 'desat')):
        hand = bW[:, [9, 13]].sum(1)
        attrs = np.c_[bP, hand].astype(np.float32)
        bp, bcov = raster(bP, bT, bUV, 256, attrs); bp = dilate(bp, bcov, 8)
        bp = cv2.resize(bp, (B, B), interpolation=cv2.INTER_LINEAR)
        lab = lambda c: cv2.cvtColor(np.ascontiguousarray(c, np.float32), cv2.COLOR_RGB2Lab)
        chk = (np.abs(x - 0.035) < 0.01) & (np.abs(z - (eye[2] - 0.03)) < 0.01) & (front > 0.5)
        sc = np.median(rs(rd(f('head_color')), S)[chk], 0)
        L = lab(bc); sl = lab(sc[None, None])[0, 0]
        dist = np.linalg.norm((L - sl) * np.array([0.5, 1.6, 1.6], np.float32), axis=-1)
        skinb = np.maximum(ss(16, 8, dist) * spec.get('skinprot', 1.0), ss(0.3, 0.6, bp[..., 3]))
        if spec.get('gloves'): skinb = skinb * 0
        cloth = 1 - cv2.GaussianBlur(skinb.astype(np.float32), (0, 0), 1.5)
        waist = spec.get('waist', 0.98 if 'Female' in spec['src'] else 1.0)
        upper = ss(waist - 0.03, waist + 0.03, bp[..., 2])
        upper = np.maximum(upper, ss(0.25, 0.3, np.abs(bp[..., 0])))
        lower = (1 - upper) * ss(0.1, 0.14, bp[..., 2])
        l0 = lum(bc)
        if 'desat' in spec: bc = bc * (1 - cloth[..., None] * spec['desat']) + l0[..., None] * cloth[..., None] * spec['desat']
        for k, reg in (('top', upper), ('legs', lower)):
            if k not in spec: continue
            m = (reg * cloth).astype(np.float32)
            ref = max(float(np.median(l0[m > 0.6])) if (m > 0.6).any() else 0.3, 0.04)
            t = np.array(spec[k], np.float32)
            shade = np.clip(l0 / ref, 0, 2.5) ** spec.get('flat', 0.8)
            if spec.get('even'):  # drop a loud print but keep the weave
                knit = cv2.GaussianBlur(np.random.default_rng(5).random(l0.shape).astype(np.float32), (0, 0), 0.8); shade = (1 + (knit - 0.5) * 0.8) * shade
            colr = t * shade[..., None]
            if k == 'top' and 'stripes' in spec:
                cols = np.array(spec['stripes'], np.float32)
                band = (np.floor((bp[..., 0] + bp[..., 1] * 0.5) * 28).astype(int)) % len(cols)
                colr = cols[band] * (np.clip(l0 / ref, 0.3, 1.8) ** 0.5)[..., None]
            bc = bc * (1 - m[..., None]) + colr * m[..., None]
    if spec.get('hands'):
        # bring a borrowed body's hands toward the tone of the face
        chk = (np.abs(x - 0.035) < 0.01) & (np.abs(z - (eye[2] - 0.03)) < 0.01) & (front > 0.5)
        sc = np.median(rs(col, S)[chk], 0)
        hm, hc = raster(bP, bT, bUV, 256, bW[:, [9, 13]].sum(1)[:, None].astype(np.float32)); hm = cv2.resize(dilate(hm, hc, 8), (B, B))
        hm = ss(0.3, 0.6, hm)
        gain = (sc * 0.95 / np.maximum(np.median(bc[hm > 0.9], 0), 0.03)) ** spec['hands']
        bc = bc * (1 + (gain - 1) * hm[..., None])
    if spec.get('even'): bn = bn * 0.25 + np.array([0.5, 0.5, 1], np.float32) * 0.75
    if not spec.get('suit'):
        save(bc, f'{out}/{cid}_b.webp', 80)
        # body normal xy + roughness in b
        save(np.stack([bn[..., 0], bn[..., 1], np.clip(0.85 - rs(bs, BN) * 1.5, 0.3, 0.95)], -1), f'{out}/{cid}_bn.webp', 80)
    if hairimg is not None:
        HS = 1024 if hero else 512; h = rs(hairimg, HS)
        # bleed colour into transparent texels
        a = h[..., 3:]; pm = cv2.GaussianBlur(h[..., :3] * a, (0, 0), HS / 64); w = cv2.GaussianBlur(a[..., 0], (0, 0), HS / 64)[..., None]
        fill = pm / np.maximum(w, 1e-3); h[..., :3] = np.where(a > 0.3, h[..., :3], fill * (w > 0.01) + h[..., :3] * (w <= 0.01))
        save(h, f'{out}/{cid}_a.webp', 70 if hero else 80)
    if 'extra' in info['parts']: save(rs(rd(f('equipment_color')), 512), f'{out}/{cid}_x.webp', 80)
    return cid

if __name__ == '__main__':
    work, out = sys.argv[1:3]; ids = sys.argv[3:] or list(CAST)
    with ProcessPoolExecutor(4) as ex: print(len(list(ex.map(one, [(i, work, out) for i in ids]))), 'textured')
