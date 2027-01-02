"""Brings the detail of a close-up of the same face into an enlarged copy of the front portrait."""
import numpy as np, cv2


def grey(a): return cv2.cvtColor((np.clip(a, 0, 1) * 255).astype(np.uint8), cv2.COLOR_RGB2GRAY)


def register(base, z):
    """Affine map from close-up pixels to base pixels."""
    sift = cv2.SIFT_create(4000)
    ka, da = sift.detectAndCompute(grey(z), None); kb, db = sift.detectAndCompute(grey(base), None)
    m = cv2.BFMatcher().knnMatch(da, db, k=2)
    good = [a for a, b in (p for p in m if len(p) == 2) if a.distance < 0.8 * b.distance]
    if len(good) < 12: return None, 0
    A = np.float32([ka[g.queryIdx].pt for g in good]); B = np.float32([kb[g.trainIdx].pt for g in good])
    M, inl = cv2.estimateAffinePartial2D(A, B, method=cv2.RANSAC, ransacReprojThreshold=6.0, maxIters=5000)
    return M, int(inl.sum()) if inl is not None else 0


def enlarge(base, z, S=2, keep=0.6):
    """`base` enlarged S times, with the fine detail (and part of the middle detail) of the close-up `z` laid in."""
    M, n = register(base, z)
    if M is None or n < 15: print('  zoom: no match'); return None
    h, w = base.shape[:2]; W, H = w * S, h * S
    big = cv2.resize(base, (W, H), interpolation=cv2.INTER_LANCZOS4)
    M2 = M.copy() * S; M2[:, 2] += (S - 1) / 2
    zh, zw = z.shape[:2]
    wz = cv2.warpAffine(z, M2, (W, H), flags=cv2.INTER_AREA if np.hypot(*M2[0, :2]) < 1 else cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
    edge = np.zeros((zh, zw), np.float32); p = int(0.08 * zw); edge[p:-p, p:-p] = 1; edge = cv2.GaussianBlur(edge, (0, 0), p / 2.5)
    mask = cv2.warpAffine(edge, M2, (W, H))
    ys, xs = np.where(mask > 0.01); y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    a, b = big[y0:y1, x0:x1].copy(), wz[y0:y1, x0:x1].copy(); mk = mask[y0:y1, x0:x1]
    # match colour, then pull the features onto those of the portrait
    sig = 14.0 * S
    bl = lambda im, s: cv2.GaussianBlur(im, (0, 0), s)
    def prep(im):
        g = im.mean(2); g = g - bl(g, 20 * S); return (np.clip(g * 4 + 0.5, 0, 1) * 255).astype(np.uint8)
    dis = cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM)
    fl = dis.calc(prep(a), prep(b), None)
    fl = np.clip(fl, -25 * S, 25 * S); fl = np.stack([bl(fl[..., i], 6 * S) for i in range(2)], -1)
    yy, xx = np.mgrid[0:a.shape[0], 0:a.shape[1]].astype(np.float32)
    b = cv2.remap(b, xx + fl[..., 0], yy + fl[..., 1], cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
    la, lb = bl(a, sig), bl(b, sig)
    # where the two disagree in structure, trust the portrait
    sa, sb = bl(a, 3 * S) - la, bl(b, 3 * S) - lb
    err = bl(np.abs(sa - sb).mean(2), 6 * S)
    agree = np.clip(1.5 - err / 0.05, 0, 1)
    fine = 2.0 * S
    ma, mb = bl(a, fine), bl(b, fine)
    out = la + (ma - la) * (1 - keep) + (mb - lb) * keep + (b - mb)
    k = (mk * agree)[..., None]
    big[y0:y1, x0:x1] = a * (1 - k) + out * k
    print(f'  zoom: {n} matches, x{1 / np.hypot(*M[0, :2]):.2f}, kept {float((k[..., 0][mk > 0.5]).mean()):.2f}', flush=True)
    return np.clip(big, 0, 1).astype(np.float32)
