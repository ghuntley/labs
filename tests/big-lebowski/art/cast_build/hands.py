"""Close-up skin for hands on desktop tiers.
    python hands.py
A generated photograph of the back and palm of a hand (portraits/hands.jpg) is warped onto the hand of the body,
seen flat from above. Both hands share it. Writes skin/hands.hi.bin (where each body vertex falls in that view),
skin/hand.hi.webp (colour relative to the skin tone, halved) and skin/hand_n.hi.webp (normal x, y, and nail over roughness).
Each map holds the back of the hand on the left and the palm on the right.
"""
import numpy as np, cv2, os
from scipy import ndimage
from scipy.interpolate import RBFInterpolator
from geo import *
import people, shape, topo
from body import body
from rig import *
from portrait import lin, srgb, lum, blur, S, mix, mblur

REF = 'm_dude'
W, H = 768, 1024
X0, X1, Y0, Y1 = -0.75, 1.05, -0.3, 2.1   # in lengths from wrist to middle knuckle

# Landmarks in the photograph, in pixels: per finger the tip and the three joints back toward the wrist.
PHOTO = {
    'back': dict(index=[(283, 58), (281, 125), (281, 192), (290, 318)], middle=[(363, 24), (362, 100), (361, 180), (362, 318)],
                 ring=[(432, 53), (431, 122), (428, 205), (424, 328)], pinky=[(512, 136), (508, 188), (500, 242), (482, 350)],
                 thumb=[(110, 284), (158, 345), (205, 420), (285, 530)], wrist=(378, 585), box=(0, 640),
                 edge=[(470, 585), (285, 585), (488, 470), (245, 500), (232, 385)]),
    'palm': dict(index=[(972, 58), (975, 130), (978, 200), (975, 318)], middle=[(890, 26), (893, 105), (898, 185), (905, 312)],
                 ring=[(822, 53), (826, 125), (832, 205), (845, 318)], pinky=[(752, 134), (756, 188), (765, 245), (790, 340)],
                 thumb=[(1176, 282), (1118, 340), (1062, 420), (985, 530)], wrist=(895, 580), box=(640, 1280),
                 edge=[(805, 580), (990, 580), (770, 470), (1020, 515), (1040, 385)]),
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


def chain(b, V, J, f, s='L'):
    """Tip and joints of one finger in the hand's plane."""
    w = b.W[:, BI[f'{f}3{s}']] > 0.5
    j = [flat(J[f'{f}{i}{s}'], J, s) for i in (3, 2, 1)]
    d = norm(j[0] - j[1]); P = flat(V[w], J, s)
    tip = j[0] + d * ((P - j[0]) @ d).max()
    return [tip] + j


def dorsal(b, V, J, s):
    """How far each vertex faces out of the back of the hand, -1..1. The thumb has a back of its own."""
    N = vnormals(V, b.skinT); g = 1 if s == 'L' else -1
    up = np.array([0, 1.0, 0])
    tw = wsum(b.W, [f'thumb{i}{s}' for i in (2, 3)]) + 0.5 * b.W[:, BI[f'thumb1{s}']]
    ax = norm(J[f'thumb3{s}'] - J[f'thumb2{s}'])
    tb = norm(np.array([0.2 * g, 0.75, 0.65])); tb = norm(tb - ax * (tb @ ax))
    tw = np.clip(smooth(tw, b.A, 3), 0, 1)[:, None]
    D = norm(lerp(up, tb, tw))
    return (N * D).sum(1)


def main():
    b, bd, V, J = frame(); bt = topo.body_topo()
    # ---- per vertex of the shared body
    n = bt.nv; out = np.zeros((n, 4))
    for s in 'LR':
        hw = wsum(b.W, HAND[s]); arm = hw + b.W[:, BI['foreArm' + s]]
        q = flat(V, J, s); d = dorsal(b, V, J, s)
        k = (arm > 0.2) & (q[:, 1] > Y0 - 1.0)
        fade = ss(Y0 + 0.05, 0.25, q[:, 1]) * k
        px = to_px(q)
        o = np.stack([px[:, 0] / W, 1 - px[:, 1] / H, d * 0.5 + 0.5, fade], 1)[bt.vid]
        out = np.where(k[bt.vid][:, None], o, out)
    pk = Pack(n=n); pk.meta['q'] = pk.add(np.round(np.clip(out, 0, 1) * 65535), 'u2')
    pk.save('skin/hands.hi.bin')

    # ---- the view of the left hand
    q = flat(V, J, 'L'); arm = wsum(b.W, HAND['L'] + ['foreArmL']) > 0.3
    T = b.skinT[arm[b.skinT].all(1) & (q[b.skinT][..., 1] > Y0 - 0.2).all(1)]
    px = to_px(q)
    photo = load_img(os.path.join(HERE, 'portraits/hands.jpg'))
    cols, nrms = [], []
    for side in ('back', 'palm'):
        L = PHOTO[side]; src, dst = [], []
        for f in FINGERS:
            c = chain(b, V, J, f); ph = np.array(L[f], float)
            for i in range(4):
                dst.append(to_px(c[i])); src.append(ph[i])
                if i < 3 and not (f == 'thumb' and i == 2):
                    # either side of the finger, so that its width is matched too
                    a, e = to_px(c[i]), to_px(c[i + 1]); m = (a + e) / 2; t = norm(e - a); nrm = np.array([-t[1], t[0]])
                    pm = (ph[i] + ph[i + 1]) / 2; pt = norm(ph[i + 1] - ph[i]); pn = np.array([-pt[1], pt[0]])
                    w = b.W[:, BI[f'{f}{3 - i}L']] > 0.5; r = np.percentile(np.abs((px[w] - m) @ nrm), 95)
                    rp = 24 if f != 'pinky' else 20
                    if f == 'thumb': rp = 30
                    for sg in (1, -1):
                        # the photograph is mirrored against this view on the back
                        flip = -1 if side == 'back' else 1
                        dst.append(m + nrm * sg * r * 0.8); src.append(pm + pn * sg * flip * rp * 0.8)
        # the outline: both sides of the wrist, the outer edge of the palm, the heel of the thumb and the web beside it
        sel = arm & (q[:, 1] > -0.2)
        def edge(y, sg):
            r = q[sel & (np.abs(q[:, 1] - y) < 0.04)]; return np.array([r[:, 0].min() if sg < 0 else r[:, 0].max(), y])
        web = (flat(J['index1L'], J, 'L')[:2] * 0.55 + flat(J['thumb2L'], J, 'L')[:2] * 0.45)
        for p, e in zip([edge(0.05, -1), edge(0.05, 1), edge(0.5, -1), edge(0.35, 1), web], L['edge']):
            dst.append(to_px(p)); src.append(np.array(e, float))
        dst.append(to_px(np.array([0.0, 0.05]))); src.append(np.array(L['wrist'], float))
        dst.append(to_px(np.array([0.0, -0.3]))); src.append(np.array(L['wrist'], float) + [0, 100])
        src, dst = np.array(src), np.array(dst)
        # fill outside the photographed hand with its own edge colour
        x0, x1 = L['box']; im = photo[:, x0:x1].copy()
        mask = ndimage.binary_opening(im.max(-1) > 0.2, iterations=2); mask = ndimage.binary_fill_holes(mask)
        mask = ndimage.binary_erosion(mask, iterations=5)
        im = dilate(im, mask)
        rbf = RBFInterpolator(dst, src - [x0, 0], kernel='thin_plate_spline', smoothing=20.0)
        gy, gx = np.mgrid[0:H + 8:8, 0:W + 8:8]
        mp = rbf(np.stack([gx.ravel(), gy.ravel()], 1).astype(float)).reshape(gx.shape + (2,)).astype(np.float32)
        mp = cv2.resize(mp, (gx.shape[1] * 8, gx.shape[0] * 8), interpolation=cv2.INTER_LINEAR)[4:4 + H, 4:4 + W]
        col = lin(cv2.remap(im, mp[..., 0], mp[..., 1], cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE))
        z = -q[:, 2] if side == 'back' else q[:, 2]
        tid, _, _ = raster(np.c_[px, z + 5], T, W, H); cov = tid >= 0
        inner = ndimage.binary_erosion(cov, iterations=6)
        # relative to the tone of the back of the hand
        yy, xx = np.mgrid[0:H, 0:W]; along = Y1 - yy / H * (Y1 - Y0)
        ref = inner & (along > 0.3) & (along < 0.9)
        if side == 'back': tone = np.median(col[ref], 0)
        rel = col / tone
        l = lum(rel); ll = np.log(np.maximum(l, 0.05)).astype(np.float32)
        wgt = inner.astype(np.float32)
        broad = blur(ll * wgt, 40) / np.maximum(blur(wgt, 40), 1e-3)
        # take out the broad shading, keep some of the difference between back and palm
        keep = 0.0 if side == 'back' else 0.12
        gain = np.exp(-(broad - keep) * 0.8)
        rel = rel * gain[..., None]
        ch = rel / np.maximum(lum(rel), 1e-3)[..., None]
        mch = np.median(ch[ref], 0)
        ch = ch / mch if side == 'back' else ch / mch * np.array([1.0, 1.04, 1.08])
        rel = np.clip(lum(rel)[..., None] * ch, 0, 1.9)
        ll = np.log(np.maximum(lum(rel), 0.05)).astype(np.float32)
        # nails
        nail = np.zeros((H, W), np.float32)
        if side == 'back':
            for f in FINGERS:
                c = chain(b, V, J, f); a, e = to_px(c[0]), to_px(c[1]); t = e - a; ln = np.linalg.norm(t); t /= ln; nn = np.array([-t[1], t[0]])
                w = b.W[:, BI[f'{f}3L']] > 0.5; r = np.percentile(np.abs((px[w] - (a + e) / 2) @ nn), 95)
                u = ((xx - a[0]) * t[0] + (yy - a[1]) * t[1]) / ln; v = ((xx - a[0]) * nn[0] + (yy - a[1]) * nn[1]) / r
                e2 = (np.abs(v) / 0.62) ** 3 + (np.abs(u - 0.36) / 0.3) ** 3
                nail = np.maximum(nail, S(1.15, 0.85, e2))
        # relief from the creases
        fine = blur(ll, 1.0) - blur(ll, 5); meso = blur(ll, 5) - blur(ll, 16)
        hgt = (np.clip(fine, -0.2, 0.2) * 1.0 + np.clip(meso, -0.2, 0.2) * 1.2) * (1 - nail) + blur(nail, 2) * 0.12
        hgt = (hgt * blur(wgt, 3)).astype(np.float32)
        dx = cv2.Sobel(hgt, cv2.CV_32F, 1, 0) / 8; dy = cv2.Sobel(hgt, cv2.CV_32F, 0, 1) / 8
        nr = norm(np.stack([-dx * 14, dy * 14, np.ones_like(dx)], -1))
        # third channel: 0..0.5 roughness of skin, above that nail
        cav = np.clip(-fine * 4, 0, 1)
        rough = (0.5 if side == 'back' else 0.56) + 0.15 * cav
        third = np.where(nail > 0.5, 0.5 + 0.5 * nail, np.clip(rough, 0, 1) * 0.5)
        cols.append(srgb(rel * 0.5)); nrms.append(np.stack([nr[..., 0] * 0.5 + 0.5, nr[..., 1] * 0.5 + 0.5, third], -1))
        if os.environ.get('DEBUG'):
            dbg = srgb(rel * 0.25); dbg[~cov] *= 0.4; save_img(dbg, f'/tmp/v/hand_{side}.jpg')
    save_img(np.concatenate(cols, 1), 'skin/hand.hi.webp', 90)
    save_img(np.concatenate(nrms, 1), 'skin/hand_n.hi.webp', 90)


if __name__ == '__main__': main()
