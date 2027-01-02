# Carries the colour of fitted portraits into the head's texture layout and takes the light out of it.
import numpy as np, cv2
from scipy.interpolate import RBFInterpolator
from hk import *
import gnmh as gnm, lids, solve, fields
from fields import blur, mblur, lum


def lin(c): return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
def enc(c): c = np.clip(c, 0, 1); return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)


def backdrop(im):
    """1 on the person, 0 on the plain grey backdrop and grey clothing."""
    h, w = im.shape[:2]
    bg = np.median(np.concatenate([im[:40, :40].reshape(-1, 3), im[:40, -40:].reshape(-1, 3)]), 0)
    sat = im.max(-1) - im.min(-1)
    warm = (im[..., 0] - im[..., 2]) - (bg[0] - bg[2])
    m = ss(0.04, 0.09, warm)
    m = cv2.morphologyEx(m.astype(np.float32), cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8))
    return cv2.erode(m, np.ones((7, 7), np.uint8)).astype(float)


def project(im, det, ident, view, n=2048):
    """Colour (sRGB) and confidence per texel from one view."""
    H = gnm.head(); m = fields.hmap(n); T = m.ST
    V = H.shape(ident, view['expr']); R, t, K = view['R'], view['t'], view['K']
    q, C = solve.proj(V, R, t, K)
    idx = det['idx'][:663]; res = det['pts'][:663] - q[idx]
    # take up what the fit left over, so that lids, lips and nostrils land exactly
    sig = det['sig'][:663]; err = np.linalg.norm(res, axis=1)
    ok = (sig < np.percentile(sig, 85)) & (err < 12 * im.shape[1] / 1024) & (H.V[idx][:, 2] > 0.04)
    src = q[idx][ok]; dst = res[ok]
    _, u = np.unique(np.round(src / 6), axis=0, return_index=True)
    f = RBFInterpolator(src[u], dst[u], kernel='thin_plate_spline', smoothing=40.0)
    near = ss(120, 30, cKDTree(src[u]).query(q)[0])
    qw = q + f(q) * near[:, None]
    h, w = im.shape[:2]
    occ = np.concatenate([T, H.T[H.faces(H.g('eye_exteriors'))]])
    _, _, zb = raster(np.c_[q, C[:, 2]], occ, w, h)
    Nc = vnormals(C, T)
    P = m.get(C, T); Nq = norm(m.get(Nc, T)); Q = m.get(q, T); QW = m.get(qw, T)
    xi = np.clip(Q[:, 0].astype(int), 0, w - 1); yi = np.clip(Q[:, 1].astype(int), 0, h - 1)
    zmax = ndimage.maximum_filter(np.where(np.isinf(zb), 9, zb), 3)
    vis = ss(0.004, 0.0015, P[:, 2] - zmax[yi, xi])
    facing = (Nq * norm(-P)).sum(1)
    conf = vis * ss(0.25, 0.6, facing)
    conf *= sample_px(backdrop(im), QW)
    col = sample_px(im, QW, cv2.INTER_CUBIC)
    return m.img(col), m.img(conf, 0, False), m.img(facing, 0, False)


def sample_px(im, Q, interp=cv2.INTER_LINEAR):
    k = 1024; pad = (-len(Q)) % k
    X = np.concatenate([Q, np.zeros((pad, 2))]).astype(np.float32).reshape(-1, k, 2)
    o = cv2.remap(np.asarray(im, np.float32), X[..., 0] - 0.5, X[..., 1] - 0.5, interp, borderMode=cv2.BORDER_REPLICATE)
    return o.reshape((-1,) + o.shape[2:])[:len(Q)].astype(float)


def sh9(N):
    x, y, z = N[..., 0], N[..., 1], N[..., 2]
    return np.stack([np.ones_like(x), x, y, z, x * y, y * z, 3 * z * z - 1, x * z, x * x - y * y], -1)


def delight(col, conf, n, k=0.8):
    """Divide out the broad shading the portrait was lit with. Works in linear light."""
    F = fields.fields(1024); up = lambda a: cv2.resize(a, (n, n), interpolation=cv2.INTER_LINEAR).astype(float)
    N = norm(up(F['N'])); ao = up(F['wide']); face = up(F['face'])
    L = lin(col); l = lum(L)
    use = (conf > 0.8) & (face > 0.5) & (up(F['lipm']) < 0.1) & (up(F['brow']) < 0.2) & (np.minimum(up(F['dup']), up(F['dlo'])) > 0.012)
    B = np.concatenate([sh9(N), ao[..., None]], -1)
    A = B[use][::7]; y = np.log(l[use][::7] + 1e-3); w = np.ones(len(y))
    for _ in range(5):
        R = np.eye(A.shape[1]) * len(y) * 0.002; R[0, 0] = 0
        c = np.linalg.solve((A * w[:, None]).T @ A + R, (A * w[:, None]).T @ y)
        r = y - A @ c; s = 1.5 * np.median(np.abs(r)) + 1e-3; w = 1 / np.maximum(1, np.abs(r) / s)
    shade = B @ c; shade -= np.median(shade[use])
    shade = blur(np.clip(shade, -0.5, 0.4), n / 200)
    return enc(L / np.exp(shade * k)[..., None])
