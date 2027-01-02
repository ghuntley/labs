# Finishing for hero faces: crisper detail, the lines of middle age, and a roughness map
# that follows the face (oilier on the forehead and nose, wetter on the lips).
import numpy as np, cv2


def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def lum(a): return a[..., 0] * 0.3 + a[..., 1] * 0.59 + a[..., 2] * 0.11


def sharpen(col, k=0.5):
    K = col.shape[0] / 1024
    fine = col - cv2.GaussianBlur(col, (0, 0), 1.2 * K)
    mid = col - cv2.GaussianBlur(col, (0, 0), 6 * K)
    return np.clip(col + fine * k + mid * k * 0.3, 0, 1)


def seg(px, py, a, b):
    """Distance from points to a segment, and how far along it they lie."""
    a, b = np.array(a), np.array(b); d = b - a
    t = np.clip(((px - a[0]) * d[0] + (py - a[1]) * d[1]) / (d @ d), 0, 1)
    return np.hypot(px - a[0] - t * d[0], py - a[1] - t * d[1]), t


def age(col, nrm, X, Y, F, lm, k):
    """X across the face (mirrored), Y up, both in metres from between the eyes; F the front mask."""
    if k <= 0: return col, nrm
    K = col.shape[0] / 1024
    ex, my, ny, cx = lm['ex'], lm['my'], lm['ny'], lm['cx']
    rng = np.random.default_rng(11)
    wob = cv2.GaussianBlur(rng.normal(size=X.shape).astype(np.float32), (0, 0), 14 * K); wob /= wob.std() + 1e-6
    brk = cv2.GaussianBlur(rng.normal(size=X.shape).astype(np.float32), (0, 0), 20 * K); brk = ss(-0.8, 0.8, brk / (brk.std() + 1e-6))
    Yw = Y + wob * 0.0018
    h = np.zeros_like(X)
    def crease(d, t, w=0.0012, depth=1.0):
        return -depth * 0.6 * np.exp(-(d / (w * 1.5)) ** 2) * np.maximum(np.sin(np.pi * np.clip(t, 0, 1)), 0) ** 0.7
    # forehead lines
    for i, y in enumerate((0.034, 0.044, 0.054)):
        d = Yw - y - 0.004 * np.cos(X * 60); h += -0.3 * brk * np.exp(-(d / 0.0016) ** 2) * ss(0.045 - i * 0.006, 0.02, X) * ss(0.0, 0.01, X)
    # frown lines between the brows
    h += crease(*seg(X, Yw, (0.006, 0.008), (0.008, 0.026)), 0.001, 0.8)
    # crow's feet
    for a in (-0.5, -0.1, 0.3):
        o = np.array([ex + 0.017, -0.002]); h += crease(*seg(X, Yw, o, o + 0.016 * np.array([np.cos(a), np.sin(a)])), 0.0009, 0.7)
    # under the eyes
    d = np.hypot((X - ex) / 1.3, Yw + 0.002) - 0.014; h += -0.35 * np.exp(-(d / 0.003) ** 2) * ss(-0.006, -0.012, Yw)
    # from the nose past the corners of the mouth
    h += crease(*seg(X, Yw, (0.019, ny + 0.004), (cx + 0.012, my - 0.006)), 0.003, 1.0)
    h += crease(*seg(X, Yw, (cx + 0.004, my - 0.006), (cx + 0.006, my - 0.026)), 0.0016, 0.6)
    h = (h * F * k).astype(np.float32)
    h = cv2.GaussianBlur(h, (0, 0), 1.5 * K)
    gx, gy = cv2.Sobel(h, cv2.CV_32F, 1, 0, ksize=3), cv2.Sobel(h, cv2.CV_32F, 0, 1, ksize=3)
    n = nrm.copy(); n[..., 0] -= gx * 0.35; n[..., 1] += gy * 0.35
    # a little unevenness of tone
    spots = cv2.GaussianBlur(rng.normal(size=X.shape).astype(np.float32), (0, 0), 5 * K); spots /= spots.std() + 1e-6
    c = col * (1 + 0.12 * h)[..., None] * (1 - 0.03 * k * np.clip(spots - 1, 0, 2) * F)[..., None]
    return np.clip(c, 0, 1), np.clip(n, 0, 1)


def roughness(base, X, Y, F, lm):
    my, ny, cx = lm['my'], lm['ny'], lm['cx']
    tzone = np.maximum(ss(0.02, 0.008, X) * ss(ny - 0.01, ny, Y) * ss(0.03, 0.01, Y), ss(0.045, 0.025, X) * ss(0.02, 0.03, Y) * ss(0.065, 0.05, Y))
    lips = ss(1.0, 0.7, np.hypot(X / (cx * 0.95), (Y - my - 0.003) / 0.009))
    r = base - 0.08 * tzone * F
    return r * (1 - lips * F) + 0.38 * lips * F
