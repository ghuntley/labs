"""Civilian clothes, glasses and the ward gown. Suits, trousers and shoes are CC0 MakeHuman garments, refitted and recoloured."""
import numpy as np
from scipy import ndimage
from wear import *


def _l(c): return c[..., 0] * 0.3 + c[..., 1] * 0.59 + c[..., 2] * 0.11


def garment_mh(F, name, col, regions=(), contrast=0.8, tris=9000, ease=0.0, kind='cloth', rough=0.82, keep=None, density=1.2, folds=0.5, seed=1, n=1024):
    """A MakeHuman garment recoloured to `col`. regions: [(test(mean rgb, lowest height)->bool, colour)] per separate part."""
    g = from_mh(F, name, ease * F.s, keep)
    tex = g.meta['tex']
    im = load_img(tex['diffuse'], 'RGB', n).astype(float); l = _l(im)
    lab = g.comps(); fc = sample(im, g.UV.mean(1)).astype(float); cols = [col]
    for q in np.unique(lab):
        k = lab == q; mean = fc[k].mean(0); low = g.V[g.T[k]][..., 1].min() / F.h
        for test, c in regions:
            if test(mean, low):
                if c not in cols: cols.append(c)
                g.slot[k] = cols.index(c); break
    src, uv, TT = split_uv(g.T, g.UV); m = UVMap(uv, TT, n)
    slot = np.full((n, n), -1); slot[m.cov] = g.slot[m.tid]
    out = np.zeros_like(im)
    for i, c in enumerate(cols):
        k = slot == i
        if k.sum() < 20: continue
        ref = max(np.median(l[k]), 0.03)
        sh = np.clip(1 + (l[k] / ref - 1) * contrast, 0.4, 1.6)
        out[k] = hexc(c) * sh[:, None]
    if 'aomap' in tex: out *= (0.5 + 0.5 * load_img(tex['aomap'], 'L', n))[..., None]
    if 'normalmap' in tex: nr = load_img(tex['normalmap'], 'RGB', n).astype(float)
    else: nr = height_to_normal(ndimage.gaussian_filter(l, 1.0) * 4, 0.6)
    g = g.decimate(tris)
    return Piece(g, (1, 1, 1), kind, rough, tex=dilate(np.clip(out, 0, 1), m.cov), nrm=dilate(nr, m.cov), density=density, folds=folds, seed=seed)


def shoes(F, name, col='#1c1c1e', **k):
    p = garment_mh(F, name, col, contrast=0.7, tris=1400, kind='leather', rough=0.4, density=0.6, folds=0, n=512, **k)
    return p


def chest_skin(F, col, low=1.30):
    """Skin of the upper chest and shoulders, seen in open necklines."""
    k = (F.V[:, 1] > F.y(low)) & (np.abs(F.V[:, 0]) < 0.16 * F.s) & (wsum(F.W, ['head']) < 0.6)
    k[mh.NB:] = False; sel = k[F.T].all(1)
    g = G(F.V, F.T[sel], F.M.TUV[sel], 0, F.W).sub(np.ones(sel.sum(), bool))
    # tuck the top inside the head's own neck
    g.V = g.V - g.N * (0.002 + 0.012 * ss(F.J['neck'][1], F.J['neck'][1] + 0.05 * F.s, g.V[:, 1]))[:, None]
    g.decimate(900)
    return Piece(g, col, 'skin', 0.5, density=0.8)


LIGHT = lambda c, low: _l(c) > 0.78
WARM = lambda c, low: c[0] > c[2] * 1.08 and c[0] > c[1] * 1.05
LEGS = lambda c, low: low < 0.2


def outfit(main, col, shoe, regions=(), shoe_col='#1c1c1e', extra=(), **k):
    def make(F, hd):
        out = [garment_mh(F, main, col, regions, **k), shoes(F, shoe, shoe_col), chest_skin(F, hd.tone), hands(F, hd.tone)]
        for e in extra: out += e(F, hd)
        return out
    return make


def cloth_noise(c, k=1.0, seed=3):
    n1 = fbm3(c.P, 8, 3, seed) - 0.5; n2 = fbm3(c.P, 45, 2, seed + 1) - 0.5
    c.shade *= 1 + (n1 * 0.1 + n2 * 0.06) * k; c.h += n2 * 0.0004 * k


def wrap_top(F, hd, col='#641c22', dark='#2a2a2e', trim='#b08a50'):
    """A long wrap tunic with an asymmetric fall, over charcoal trousers."""
    s = F.s; J = F.J; B, D, T_ = hexc(col), hexc(dark), hexc(trim)
    trousers = garment_mh(F, 'toigo_wool_pants', dark, tris=2600, ease=0.006, keep=lambda c: c[:, 1] < F.y(1.0), folds=1.0, density=0.9)
    field = top_field(F, hem=1.0, sleeve=1.93, front=0.0, rise=0.01)
    def ease(C):
        e = 0.016 + 0.008 * ss(0.5, 1.6, C['ta']) * C['arm']
        return e * s * (1 - 0.4 * ss(1.75, 1.93, C['ta']) * C['arm'])
    g = shell(F, field, ease=ease, relax=16, drape=1.0, fall=0.12, loose=0.8)
    # let the cloth fall straight from the chest
    C = F.coords(g.V, g.W); fr = (C['arm'] < 0.3) & (g.V[:, 2] > J['spine'][2])
    for x0 in np.arange(-0.16, 0.161, 0.02) * s:
        k = np.where(fr & (np.abs(g.V[:, 0] - x0) < 0.012 * s) & (g.V[:, 1] < J['uaL'][1]))[0]
        k = k[np.argsort(-g.V[k, 1])]; z = -9; ly = 0
        for i in k:
            z = max(g.V[i, 2], z - 0.12 * (ly - g.V[i, 1])) if z > -9 else g.V[i, 2]; ly = g.V[i, 1]; g.V[i, 2] = z
    g.V = taubin(g.V, g.A, 20, mask=(1 - ss(0.1, 0.5, C['arm']))); g.V = F.mS.push_out(g.V, 0.008)
    g = subdivide(g); add_folds(g, F, 0.7, 21)
    raw = g.copy(); g = unwrap(g.decimate(6500), F)
    def paint(c):
        C = c.C; arm = C['arm'] > 0.5; tor = ~arm; x, y = c.x / s, c.ry; front = c.z > J['chest'][2]
        # the wrap crosses from the left shoulder to the right hip
        d = (x - (y - 1.3) * 0.45)
        fr = tor & front & (np.abs(x) < 0.17)
        c.fill(inside(-d, 0.002) * fr, B * 0.82)
        c.fill(inside(0.012 - np.abs(d + 0.012)) * fr, D, rough=0.7, lift=0.002)
        c.fill(inside(0.0015 - np.abs(d + 0.026)) * fr, T_, rough=0.35, metal=0.8, lift=0.0008)
        # gathers running with the wrap
        c.h += fr * 0.0012 * np.sin(d * 2 * np.pi / 0.05 + fbm3(c.P, 6, 2, 4) * 4) * ss(0.0, 0.05, d)
        c.line(np.where(tor & ~front, x, 9), stitch=0)
        c.line(np.where(tor, np.abs(x) - 0.15, 9), stitch=0)
        u = C['ta']
        c.panel(np.where(arm, (u - 1.7) * 0.28, -1), D, rough=0.75, lift=0.0015)
        c.fill(inside(np.where(arm, 0.002 - np.abs((u - 1.69) * 0.28), -1)), T_, rough=0.35, metal=0.8)
        cloth_noise(c)
    out = [trousers, Piece(hem(g, 0.004), B, 'cloth', 0.78, paint=paint, folds=1.3, seed=21, density=1.3)]
    tor = raw.V[np.abs(raw.V[:, 0]) < 0.25 * s]
    tail = skirt(F, 1.04, 0.80, ease=0.016, flare=0.05, gap=0.35, gap_top=0.02, rows=10, cols=48, folds=11, famp=0.008, seed=4, zc=J['spine'][2],
                 extra=np.r_[tor, trousers.g.V], join=tor, hemline=lambda th: -0.07 * s * np.sin(th), follow=0.6)
    def tpaint(c):
        v = c.get(c.g.va['gv']); u = c.get(c.g.va['gu'])
        e = np.minimum(np.minimum(u, 1 - u) * 1.0, (1 - v) * 0.25)
        c.fill(inside(0.02 - e), D, rough=0.7, lift=0.0015)
        c.fill(inside(0.0015 - np.abs(e - 0.024)), T_, rough=0.35, metal=0.8)
        cloth_noise(c)
    out.append(Piece(tail, B, 'cloth', 0.78, paint=tpaint, density=1.0))
    sash = band(F, 1.06, 0.07 * s, 0.008, 0.006, 48, extra=tor, zc=J['spine'][2])
    def spaint(c):
        v = c.get(c.g.va['gv']); c.h += 0.0015 * np.sin(v * 18 + c.C['th'] * 2); c.shade *= 0.92 + 0.08 * np.sin(v * 18 + c.C['th'] * 2)
    out.append(Piece(sash, D, 'cloth', 0.6, paint=spaint, density=0.8))
    p, n = on_surface(surf(sash), np.array([[-0.08 * s, F.y(1.06), 0]]), 0.004)
    out.append(Piece(attach(ellipsoid(p[0], np.array([0.016, 0.016, 0.006]) * s, 12, 6), sash), T_, 'metal', 0.3, 1.0, density=0.5))
    col_ = stand_collar(F, hd.neckP, J['neck'][1] - 0.012 * s, 0.045 * s, flare=0.012, off=0.005, gap=0.0, drop=0.01)
    def cpaint(c):
        v = c.get(c.g.va['gv']); c.fill(inside(0.03 - np.abs(v - 0.9), 0.02), T_, rough=0.35, metal=0.8)
        c.h += 0.0008 * np.sin(v * 14)
    out.append(Piece(col_, B, 'cloth', 0.78, paint=cpaint, density=1.2))
    out.append(Piece(yoke_fill(F, col_, raw), B, 'cloth', 0.78, density=0.6))
    out += [shoes(F, 'toigo_ankle_boots_female', '#1e1c1e'), hands(F, hd.tone)]
    return out


def glasses(F, hd, col='#2a2420', w=0.023, h=0.016, thick=0.0014, sq=3.0):
    import gnmh
    k = hd.k; H = gnmh.head(); P = hd.neckP
    eL, eR = F.J['eyeL'], F.J['eyeR']; mid = (eL + eR) / 2
    # the frame stands clear of the brow and cheeks
    near = P[(np.abs(np.abs(P[:, 0]) - eL[0]) < w * 0.7 * k) & (np.abs(P[:, 1] - mid[1]) < h * 0.6 * k)]
    zf = max(np.percentile(near[:, 2], 95) + 0.004 * k, mid[2] + 0.024 * k)
    a = np.linspace(0, 2 * np.pi, 40, endpoint=False)
    ca, sa = np.cos(a), np.sin(a)
    ex = np.sign(ca) * np.abs(ca) ** (2 / sq); ey = np.sign(sa) * np.abs(sa) ** (2 / sq)
    frame_ = []
    wrap = lambda x: zf - (np.abs(x) / (0.06 * k)) ** 2 * 0.008 * k
    for sg, e in ((1, eL), (-1, eR)):
        cx, cy = e[0] + sg * 0.002 * k, e[1] - 0.001 * k
        x = cx + ex * w * k * (1 - 0.08 * np.maximum(-ey, 0)); y = cy + ey * h * k
        ring = np.stack([x, y, wrap(x)], 1)
        frame_.append(tube(ring, thick * k, 6, closed=True, up=[0, 0, 1]))
        # temple arm back over the ear
        ear = hd.W[H.g('ears') & (H.V[:, 0] * sg > 0)]
        hinge = np.array([cx + sg * w * k, cy + h * 0.4 * k, wrap(cx + sg * w * k)])
        top_ = np.array([sg * (np.abs(ear[:, 0]).min() + 0.006 * k), min(ear[:, 1].max() - 0.008 * k, hinge[1]), ear[:, 2].max() - 0.012 * k])
        side_x = np.abs(P[(np.abs(P[:, 1] - hinge[1]) < 0.01) & (np.abs(P[:, 2] - (zf + top_[2]) / 2) < 0.01), 0]).max() + 0.004 * k
        m = np.array([sg * max(side_x, abs(hinge[0])), lerp(hinge[1], top_[1], 0.5), lerp(zf, top_[2], 0.5)])
        end = top_ + [0, -0.018 * k, -0.03 * k]
        frame_.append(tube(spline([hinge, hinge + [sg * 0.004, 0, -0.008], m, top_, end], 16), thick * 0.8 * k, 5))
    ix = eL[0] + 0.002 * k - w * k
    br = spline([[-ix, mid[1] + 0.004 * k, wrap(ix)], [0, mid[1] + 0.008 * k, zf + 0.002 * k], [ix, mid[1] + 0.004 * k, wrap(ix)]], 8)
    frame_.append(tube(br, thick * 0.9 * k, 6))
    return [Piece(attach(merge(frame_), bone='head'), col, 'hard', 0.3, 0.1, density=0.6)]


def cowl(F, hd):
    """Interface cowl over the upper head, eyes and ears."""
    k = hd.k; c = hd.to(np.array([0, 0.295, 0.015]))
    P = hd.neckP - c; r = np.linalg.norm(P, axis=1)
    th = np.arctan2(P[:, 0], P[:, 2]); el = np.arcsin(P[:, 1] / r)
    A = np.linspace(-np.pi, np.pi, 64, endpoint=False)
    # lower edge: across the bridge of the nose, down over the ears, to the nape
    edge = np.interp(np.abs(A), [0, 0.25, 0.7, 1.1, 1.5, 2.0, 3.2], [-0.08, -0.17, -0.2, -0.45, -0.6, -0.58, -0.52])
    rows = 18; v = np.linspace(0, 1, rows)
    E = edge[None] + (1.55 - edge[None]) * v[:, None]
    R = np.zeros((rows, 64))
    for j, a in enumerate(A):
        da = np.abs((th - a + np.pi) % (2 * np.pi) - np.pi)
        for i in range(rows):
            kk = (da < 0.15 + v[i] * 0.6) & (np.abs(el - E[i, j]) < 0.1)
            R[i, j] = r[kk].max() if kk.any() else 0.1 * k
    R = ndimage.gaussian_filter(ndimage.maximum_filter(R, 3, mode=('nearest', 'wrap')), 1.5, mode=('nearest', 'wrap')) + 0.005 * k
    R = R - 0.004 * k * (v[:, None] == 0)
    D = np.stack([np.cos(E) * np.sin(A)[None], np.sin(E), np.cos(E) * np.cos(A)[None]], -1)
    Q = c + D * R[..., None]
    g = solidify(orient(grid(Q, True), c), 0.004)
    def paint(cc):
        u, vv = cc.get(cc.g.va['gu']), cc.get(cc.g.va['gv'])
        cc.fill(inside(0.08 - vv, 0.01), '#3a4048', rough=0.6)
        cc.line((vv - 0.45) * 0.2, stitch=0); cc.line((u - 0.5) * 0.5, stitch=0)
        for q in (0.25, 0.75): cc.line((u - q) * 0.5, stitch=0)
    out = [Piece(attach(g, bone='head'), '#b8bec4', 'hard', 0.5, 0.1, paint=paint, density=1.2)]
    i = 4; sel = np.where(np.abs(A) < 0.9)[0]
    out.append(Piece(attach(tube(Q[i, sel] + D[i, sel] * 0.001, 0.0018 * k, 5), bone='head'), '#3a7aa0', 'glow', density=0.4))
    for sg in (1, -1):
        j = np.argmin(np.abs(A - sg * 1.6)); p = Q[3, j]; d = D[3, j]
        out.append(Piece(attach(tube([p - d * 0.005, p + d * 0.012 * k], [0.022 * k, 0.018 * k], 16), bone='head'), '#4a5058', 'metal', 0.35, 0.8, density=0.5))
        out.append(Piece(attach(tube([p + d * 0.011 * k, p + d * 0.014 * k], 0.008 * k, 10), bone='head'), '#3a7aa0', 'glow', density=0.3))
    return out


def gown(F, hd):
    """Full-length clinical gown under a clean sheet."""
    s = F.s; J = F.J
    g = shell(F, top_field(F, hem=0.95, sleeve=1.5, front=0.01, rise=0.005), ease=0.018 * s, relax=14, drape=0.9, fall=0.1, loose=0.8)
    g = subdivide(g); add_folds(g, F, 1.2, 31); raw = g.copy(); g = unwrap(g.decimate(4000), F)
    def gp(c):
        x, y = c.x / s, c.ry
        dots = (np.hypot((x + 0.5 * 0.04 * (np.floor(y / 0.04) % 2)) % 0.04 - 0.02, y % 0.04 - 0.02) < 0.005)
        c.fill(dots * 0.35, '#8a9cac'); cloth_noise(c, 0.6)
    out = [Piece(hem(g, 0.004), '#b4c0c8', 'cloth', 0.9, paint=gp, folds=1.2, seed=31)]
    col_ = stand_collar(F, hd.neckP, J['neck'][1] - 0.02 * s, 0.02 * s, flare=0.012, off=0.004, gap=0.0, drop=0.005)
    out += [Piece(col_, '#a4b2bc', 'cloth', 0.9, density=0.6), Piece(yoke_fill(F, col_, raw), '#b4c0c8', 'cloth', 0.9, density=0.5)]
    tor = raw.V[np.abs(raw.V[:, 0]) < 0.25 * s]
    # the sheet: a broad drape from the chest past the feet
    sheet = skirt(F, 1.22, -0.12, ease=0.03, flare=0.06, rows=26, cols=56, folds=7, famp=0.015, seed=8, zc=J['spine'][2], extra=tor, follow=0.0, fall=0.05,
                  shape=lambda th, vv: 0.4 + 0.8 * np.abs(np.sin(th)))
    # spread sideways and settle flat against the bed behind
    zc = J['spine'][2]; zb = sheet.V[:, 2].min(); v = sheet.va['gv']
    sheet.V[:, 0] *= 1 + 0.25 * ss(0.05, 0.5, v)
    back = sheet.V[:, 2] < zc
    sheet.V[back, 2] = lerp(sheet.V[back, 2], zb, 0.6 * ss(0.0, 0.3, v[back]))
    # tucked in past the feet
    e = ss(0.86, 1.0, v); sheet.V[:, 2] = lerp(sheet.V[:, 2], zb + 0.01, e * 0.95); sheet.V[:, 0] *= 1 - 0.1 * e
    def sp(c):
        v = c.get(c.g.va['gv']); u = c.get(c.g.va['gu'])
        c.fill(inside(0.12 - v, 0.005), '#e4e8ea', lift=0.004)
        c.line((v - 0.12) * 1.2, stitch=0)
        c.h += 0.004 * np.sin(u * 60 + fbm3(c.P, 4, 2, 2) * 8) * ss(0.1, 0.4, v)
        cloth_noise(c, 0.5)
    out.append(Piece(sheet, '#d8dde0', 'cloth', 0.9, paint=sp))
    # bare forearms
    k = (np.abs(F.V[:, 0]) > lerp(J['faL'][0], J['handL'][0], 0.35)) & (np.abs(F.V[:, 0]) < J['handL'][0])
    k[mh.NB:] = False; sel = k[F.T].all(1)
    arm = G(F.V, F.T[sel], F.M.TUV[sel], 0, F.W).sub(np.ones(sel.sum(), bool)).decimate(600)
    out += [Piece(arm, hd.tone, 'skin', 0.55, density=0.7), hands(F, hd.tone)] + cowl(F, hd)
    return out, dict(noHair=True, still=True)


def mark(hd, col):
    """Where a chromatophore butterfly sits: centre, frame and colour in bind space."""
    import gnmh, lids
    H = gnmh.head(); N = vnormals(hd.W, lids.skin_tris())
    i = np.argmin(np.where(H.g('skin_exterior'), np.linalg.norm(H.V - [0.05, 0.274, 0.098], axis=1), 9))
    n = norm(N[np.linalg.norm(hd.W - hd.W[i], axis=1) < 0.01].mean(0) * [1, 0.3, 1]); u0 = np.array([0.25, 1, 0]); up = norm(u0 - n * (n @ u0)); rt = np.cross(up, n)
    return dict(c=r4(hd.W[i]), x=r4(rt), y=r4(up), r=round(0.010 * hd.k, 4), col=[round(float(v), 4) for v in hexc(col) ** 2.2])
