"""Close-up skin for hands on desktop tiers.
    python hands.py
A generated photograph of the back and palm of a hand (portraits/hands.jpg) is warped onto the hand of the body,
seen flat from above with the thumb turned so that its back faces up too. Both hands share it.
Writes skin/hands.hi.bin (where each body vertex falls in that view), skin/hand.hi.webp (colour relative to the
skin tone, halved) and skin/hand_n.hi.webp (normal x, y, and nail over roughness).
Each map holds the back of the hand on the left and the palm on the right.
"""
import numpy as np, cv2, os
from scipy import ndimage
from scipy.interpolate import RBFInterpolator
from geo import *
import people, shape, topo
from body import body
from rig import *
from portrait import lin, srgb, lum, blur, S

REF = 'm_dude'
W, H = 768, 1024
X0, X1, Y0, Y1 = -0.7, 1.25, -0.45, 2.15   # in lengths from wrist to middle knuckle
# The way the back of the thumb faces in the hand's frame (across, along, up), measured from its nail bed.
THUMB_BACK = norm(np.array([0.83, -0.5, 0.25]))

# Landmarks in the photograph, in pixels: per finger the tip and the three joints back toward the wrist.
PHOTO = {
    'back': dict(index=[(283, 56), (281, 125), (282, 192), (290, 318)], middle=[(363, 22), (362, 100), (361, 180), (362, 318)],
                 ring=[(432, 51), (431, 122), (428, 200), (422, 322)], pinky=[(513, 135), (510, 186), (502, 240), (482, 340)],
                 thumb=[(108, 282), (165, 352), (215, 425), (290, 530)], wrist=(378, 590), box=(0, 640),
                 edge=[(472, 590), (284, 590), (490, 470), (240, 500), (236, 388)]),
    'palm': dict(index=[(972, 56), (975, 130), (978, 200), (975, 318)], middle=[(890, 24), (893, 105), (898, 185), (903, 312)],
                 ring=[(821, 52), (825, 125), (831, 205), (843, 318)], pinky=[(752, 133), (756, 188), (764, 245), (788, 340)],
                 thumb=[(1178, 282), (1115, 345), (1062, 415), (985, 530)], wrist=(895, 585), box=(640, 1280),
                 edge=[(803, 585), (992, 585), (770, 470), (1035, 505), (1038, 385)]),
}


def frame():
    b = body(); bd = people.get_body(REF); V = shape.to_t(bd); J = bd['JT']
    return b, bd, V, J


def flat(P, J, s):
    """Position in the hand's plane (across toward the thumb, along the fingers) and height above it."""
    o = J['hand' + s]; k = np.linalg.norm(J['middle1' + s] - o); g = 1 if s == 'L' else -1
    q = (np.asarray(P) - o) / k
    return np.stack([q[..., 2], q[..., 0] * g, q[..., 1]], -1)


def to_px(q): return np.stack([(q[..., 0] - X0) / (X1 - X0) * W, (Y1 - q[..., 1]) / (Y1 - Y0) * H], -1)


def unturn(b, V, J, s):
    """The hand in its frame with the thumb rolled about its axis until its back faces up, and spread a little."""
    q = flat(V, J, s); g = 1 if s == 'L' else -1
    N = vnormals(V, b.skinT); n = np.stack([N[:, 2], N[:, 0] * g, N[:, 1]], 1)
    a, c = flat(J['thumb2' + s], J, s), flat(J['thumb3' + s], J, s)
    ax = norm(c - a); up = norm(np.array([0, 0, 1.0]) - ax * ax[2])
    back = norm(THUMB_BACK - ax * (THUMB_BACK @ ax))
    ang = np.arctan2(np.cross(back, up) @ ax, back @ up)
    w = wsum(b.W, ['thumb2' + s, 'thumb3' + s]) + 0.6 * b.W[:, BI['thumb1' + s]]
    w = ss(0.15, 0.85, np.clip(smooth(w, b.A, 4), 0, 1))
    out, on = q.copy(), n.copy()
    base = flat(J['thumb1' + s], J, s)
    for i in np.where(w > 1e-3)[0]:
        R = rot(ax, ang * w[i]); Sp = rot([0, 0, 1], -0.12 * w[i])
        out[i] = base + Sp @ (a + R @ (q[i] - a) - base); on[i] = Sp @ R @ n[i]
    return out, on


def chain(b, q, J, f, s='L'):
    """Tip and joints of one finger in the hand's plane, centred in the flesh of the finger."""
    seg = [q[b.W[:, BI[f'{f}{i}{s}']] > 0.5] for i in (3, 2, 1)]
    j = [flat(J[f'{f}{i}{s}'], J, s) for i in (3, 2, 1)]
    if f == 'thumb':
        c3, c2 = seg[0].mean(0), seg[1].mean(0); d = norm(c3 - c2)
        L = np.linalg.norm(j[0] - j[1]); L1 = np.linalg.norm(j[1] - j[2]); j[0] = (c3 + c2) / 2; j[1] = j[0] - d * L
        j[2] = j[1] - norm(j[1] - j[2]) * L1 * 0.9
    else:
        mid = lambda P: (P[:, 0].min() + P[:, 0].max()) / 2
        d = np.array([0, 1.0, 0])
        j[0] = np.array([(mid(seg[0]) + mid(seg[1])) / 2, j[0][1], 0]); j[1] = np.array([(mid(seg[1]) + mid(seg[2])) / 2, j[1][1], 0])
        j[2] = np.array([mid(seg[2]), j[2][1], 0])
    tip = j[0] + d * ((seg[0] - j[0]) @ d).max()
    if f != 'thumb': tip[0] = mid(seg[0])
    return [np.array([p[0], p[1], 0.0]) for p in [tip] + j]


def across(mask, p, t, most=60):
    """Distances from p to the edge of a mask on either side, square to t."""
    n = np.array([-t[1], t[0]]); out = []
    for sg in (1, -1):
        r = 0
        while r < most:
            x, y = np.round(p + n * sg * (r + 1)).astype(int)
            if not (0 <= x < mask.shape[1] and 0 <= y < mask.shape[0]) or not mask[y, x]: break
            r += 1
        out.append(r)
    return np.array(out, float), n


def fill_out(img, known, s=12):
    """Carry the colours of the known texels outward, smoothly."""
    k = known.astype(np.float32); out = img.copy(); done = known.copy()
    for r in (s / 4, s, s * 4, s * 12):
        w = blur(k, r); v = blur(img * k[..., None], r) / np.maximum(w, 1e-6)[..., None]
        m = ~done & (w > 0.02); out[m] = v[m]; done |= m
    out[~done] = img[known].mean(0)
    return out


def main():
    b, bd, V, J = frame(); bt = topo.body_topo()
    # ---- per vertex of the shared body
    n = bt.nv; out = np.zeros((n, 4)); views = {}
    for s in 'LR':
        hw = wsum(b.W, HAND[s]); arm = hw + b.W[:, BI['foreArm' + s]]
        q, nn = views[s] = unturn(b, V, J, s)
        k = (arm > 0.2) & (q[:, 1] > Y0 - 1.0)
        fade = ss(Y0 + 0.05, 0.15, q[:, 1]) * k
        px = to_px(q)
        o = np.stack([px[:, 0] / W, 1 - px[:, 1] / H, nn[:, 2] * 0.5 + 0.5, fade], 1)[bt.vid]
        out = np.where(k[bt.vid][:, None], o, out)
    pk = Pack(n=n); pk.meta['q'] = pk.add(np.round(np.clip(out, 0, 1) * 65535), 'u2')
    pk.save('skin/hands.hi.bin')

    # ---- the view of the left hand
    q = views['L'][0]; arm = wsum(b.W, HAND['L'] + ['foreArmL']) > 0.3
    T = b.skinT[arm[b.skinT].all(1) & (q[b.skinT][..., 1] > Y0 - 0.2).all(1)]
    px = to_px(q)
    C = {f: [to_px(p) for p in chain(b, q, J, f)] for f in FINGERS}
    fmask = {}
    for f in FINGERS:
        w = wsum(b.W, [f'{f}{i}L' for i in (1, 2, 3)]) > 0.4
        fmask[f] = raster(np.c_[px, q[:, 2] + 5], T[w[T].all(1)], W, H)[0] >= 0
    photo = load_img(os.path.join(HERE, 'portraits/hands.jpg'))
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32); along = Y1 - yy / H * (Y1 - Y0); acr = X0 + xx / W * (X1 - X0)
    cols, nrms = [], []
    for side in ('back', 'palm'):
        L = PHOTO[side]; src, dst = [], []
        flip = -1 if side == 'back' else 1   # the photograph is mirrored against this view on the back
        x0, x1 = L['box']; im = photo[:, x0:x1].copy()
        mask = ndimage.binary_opening(im.max(-1) > 0.2, iterations=2); mask = ndimage.binary_fill_holes(mask)
        P = {f: np.array(L[f], float) - [x0, 0] for f in FINGERS}
        # take the photographed nails out; nails are drawn below to fit the mesh
        gone = np.zeros(mask.shape, np.uint8)
        if side == 'back':
            for f in FINGERS:
                a, e = P[f][0], P[f][1]; t = norm(e - a); th = f == 'thumb'
                c = a + (e - a) * (0.22 if th else 0.3)
                cv2.ellipse(gone, tuple(int(v) for v in np.round(c)), (30, 34) if th else (19, 26), float(np.degrees(np.arctan2(t[1], t[0])) - 90), 0, 360, 1, -1)
        gone = gone > 0
        for f in FINGERS:
            c, ph = C[f], P[f]
            for i in range(4):
                if i == 3 and f == 'thumb': continue
                dst.append(c[i]); src.append(ph[i])
                if i < 3 and not (f == 'thumb' and i == 2):
                    for u in ((0.4,) if i == 2 else (0.35, 0.75)):
                        m = c[i] + (c[i + 1] - c[i]) * u; t = norm(c[i + 1] - c[i])
                        pm = ph[i] + (ph[i + 1] - ph[i]) * u; pt = norm(ph[i + 1] - ph[i])
                        r, nr_ = across(fmask[f], m, t, 90); rp, pn = across(mask, pm, pt, 45)
                        if i == 2 or rp.max() >= 45 or r.max() >= 90:
                            r = np.full(2, min(r.min(), 48)); rp = np.full(2, min(rp.min(), 27))
                        if flip < 0: rp = rp[::-1]
                        for j, sg in enumerate((1, -1)):
                            dst.append(m + nr_ * sg * r[j] * 0.85); src.append(pm + pn * sg * flip * rp[j] * 0.85)
        # the outline: both sides of the wrist, the outer edge of the palm, the heel of the thumb and the web beside it
        sel = arm & (q[:, 1] > -0.2)
        def edge(y, sg):
            r = q[sel & (np.abs(q[:, 1] - y) < 0.04)]; return np.array([r[:, 0].min() if sg < 0 else r[:, 0].max(), y])
        web = (flat(J['index1L'], J, 'L')[:2] * 0.55 + flat(J['thumb2L'], J, 'L')[:2] * 0.45)
        for p, e in zip([edge(0.0, -1), edge(0.0, 1), edge(0.5, -1), edge(0.3, 1), web], L['edge']):
            dst.append(to_px(p)); src.append(np.array(e, float) - [x0, 0])
        wc = (edge(0.0, -1) + edge(0.0, 1)) / 2
        dst.append(to_px(wc)); src.append(np.array(L['wrist'], float) - [x0, 0])
        dst.append(to_px(wc - [0, 0.4])); src.append(np.array(L['wrist'], float) - [x0, -110])
        src, dst = np.array(src), np.array(dst)
        known = ndimage.binary_erosion(mask, iterations=6) & ~gone
        im = fill_out(lin(im), known, 10)
        rbf = RBFInterpolator(dst, src, kernel='thin_plate_spline', smoothing=30.0)
        gy, gx = np.mgrid[0:H + 8:8, 0:W + 8:8]
        mp = rbf(np.stack([gx.ravel(), gy.ravel()], 1).astype(float)).reshape(gx.shape + (2,)).astype(np.float32)
        mp = cv2.resize(mp, (gx.shape[1] * 8, gx.shape[0] * 8), interpolation=cv2.INTER_LINEAR)[4:4 + H, 4:4 + W]
        col = np.maximum(cv2.remap(im, mp[..., 0], mp[..., 1], cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE), 0)
        z = -q[:, 2] if side == 'back' else q[:, 2]
        tid, _, _ = raster(np.c_[px, z + 5], T, W, H); cov = tid >= 0
        inner = ndimage.binary_erosion(cov, iterations=5)
        col = fill_out(col, inner, 8)
        # relative to the tone of the back of the hand
        ref = inner & (along > 0.3) & (along < 0.9)
        if side == 'back': tone = np.median(col[ref], 0)
        rel = col / tone
        ll = np.log(np.maximum(lum(rel), 0.05)).astype(np.float32)
        wgt = inner.astype(np.float32)
        mb = lambda a, s: blur(a * wgt, s) / np.maximum(blur(wgt, s), 1e-3)
        broad = mb(ll, 30)
        # take out the broad shading and tame the deeper shadows of the photograph; the palm stays a little paler
        keep = 0.0 if side == 'back' else 0.14
        det = ll - broad
        mid = mb(det, 7)
        # the fold at the root of the thumb is form, which the mesh already has
        root = np.exp(-(((acr - 0.3) / 0.2) ** 2 + ((along - 0.35) / 0.3) ** 2)) if side == 'back' else 0 * acr
        calm = (det - mid) * 1.05 + 0.2 * np.tanh(mid / 0.2) * (0.95 - 0.75 * root)
        calm = np.where(inner, calm, 0)
        ch = rel / np.maximum(lum(rel), 1e-3)[..., None]
        mch = np.median(ch[ref], 0)
        ch = 1 + (np.clip(ch / mch, 0.8, 1.25) - 1) * 1.1
        # blood shows at knuckles and fingertips
        red = np.zeros((H, W), np.float32)
        for f in FINGERS:
            for i, k in ((0, 0.8), (1, 0.5), (2, 0.8), (3, 0.7 if side == 'back' else 0.3)):
                p = C[f][i] + ((C[f][1] - C[f][0]) * 0.4 if i == 0 else 0)
                red = np.maximum(red, k * np.exp(-((xx - p[0]) ** 2 + (yy - p[1]) ** 2) / (2 * 28.0 ** 2)))
        ch = ch * (1 + red[..., None] * np.array([0.04, -0.07, -0.07]))
        if side == 'palm': ch = ch * np.array([1.0, 1.03, 1.06])
        rel = fill_out((np.exp(calm + keep)[..., None] * ch).astype(np.float32), inner, 8)
        ll = np.log(np.maximum(lum(rel), 0.05)).astype(np.float32)
        fine = blur(ll, 1.2) - blur(ll, 5); meso = blur(ll, 5) - blur(ll, 14)
        hgt = (np.clip(fine, -0.18, 0.18) * 1.0 + np.clip(meso, -0.18, 0.18) * 1.0) * blur(wgt, 3)
        cav = np.clip(-fine * 4, 0, 1)
        rough = (0.52 if side == 'back' else 0.58) + 0.12 * cav
        nail = np.zeros((H, W), np.float32)
        if side == 'back':
            for f in FINGERS:
                a, e = C[f][0], C[f][1]; t = e - a; ln = np.linalg.norm(t); t = t / ln; nn = np.array([-t[1], t[0]])
                r, _ = across(fmask[f], a + t * ln * 0.45, t, 90); r = r.mean()
                u = ((xx - a[0]) * t[0] + (yy - a[1]) * t[1]) / ln; v = ((xx - a[0]) * nn[0] + (yy - a[1]) * nn[1]) / r
                # a rounded plate, squarer at the free edge
                cu, hl = (0.36, 0.27) if f == 'thumb' else (0.37, 0.3)
                du = (u - cu) / hl; pw = np.where(du > 0, 2.4, 3.5)
                e2 = (np.abs(v) / 0.66) ** 2.6 + np.abs(du) ** pw
                m = (S(1.1, 0.9, e2) * fmask[f]).astype(np.float32)
                fold = S(1.7, 1.05, e2) * (1 - m) * fmask[f]
                free = S(-0.55, -0.8, du); moon = S(0.45, 0.8, du - 0.3 * v * v)
                plate = np.ones((H, W, 3), np.float32) * np.array([1.12, 1.08, 1.16], np.float32)
                plate = plate * (1 + 0.02 * np.sin(v * 40))[..., None]
                plate = lerp(plate, np.array([1.3, 1.45, 1.55], np.float32), (free * 0.8)[..., None])
                plate = lerp(plate, np.array([1.15, 1.2, 1.25], np.float32), (moon * 0.6)[..., None])
                rel = lerp(rel * (1 - 0.3 * fold)[..., None], plate, m[..., None])
                hgt = hgt * (1 - m) + 0.08 * blur(m, 2.5) - 0.05 * fold
                nail = np.maximum(nail, m)
        hgt = hgt.astype(np.float32)
        dx = cv2.Sobel(hgt, cv2.CV_32F, 1, 0) / 8; dy = cv2.Sobel(hgt, cv2.CV_32F, 0, 1) / 8
        nr = norm(np.stack([-dx * 13, dy * 13, np.ones_like(dx)], -1))
        # third channel: 0..0.5 roughness of skin, above that nail
        third = np.where(nail > 0.5, 0.5 + 0.5 * nail, np.clip(rough, 0, 1) * 0.5)
        cols.append(srgb(np.clip(rel, 0, 1.9) * 0.5)); nrms.append(np.stack([nr[..., 0] * 0.5 + 0.5, nr[..., 1] * 0.5 + 0.5, third], -1))
        if os.environ.get('DEBUG'):
            dbg = srgb(rel * np.array([0.45, 0.25, 0.18])); dbg[~cov] *= 0.3; save_img(dbg, f'/tmp/v/hand_{side}.jpg')
    save_img(np.concatenate(cols, 1), 'skin/hand.hi.webp', 90)
    save_img(np.concatenate(nrms, 1), 'skin/hand_n.hi.webp', 90)


if __name__ == '__main__': main()
