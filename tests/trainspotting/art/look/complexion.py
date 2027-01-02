"""What makes skin look alive once the photographs have been laid on the head: the shade of the sockets lifted out,
blood where blood shows, uneven pigment, broken capillaries, the shadow of a beard, and pores."""
import functools
import numpy as np, cv2
from scipy import ndimage
from geo import *
from headmaps import blur, mblur, lum, blob, grain, snoise, hmap, Canvas, tapered, soft_clip
import headmodel as gnm


def blood(alb, k):
    """More (k > 0) or less blood under the skin: green and blue are taken up, red hardly."""
    k = np.asarray(k)[..., None]
    return alb * np.exp(-k * np.array([0.0, 0.36, 0.32]))


def pigment(alb, k):
    """More (k > 0) or less melanin."""
    return alb * np.exp(-np.asarray(k)[..., None] * np.array([0.16, 0.26, 0.38]))


def ease_sockets(alb, base, F, dedge, brow, k=0.6):
    """Lifts the broad shade the photographs left round the eyes. A little of it stays, as tiredness."""
    s = alb.shape[0] / 1024
    zone = np.clip(np.maximum(ss(0.022, 0.008, dedge), np.maximum(F['orbit'], F['under'] * 0.8) * 1.2), 0, 1)
    zone = blur(zone, 6 * s) * (1 - np.clip(blur(brow, 3 * s) * 1.8, 0, 1)) * (1 - F['inside'])
    w = (1 - F['inside']) * (1 - np.clip(brow * 2, 0, 1)) * ss(0.002, 0.005, dedge) + 1e-3
    broad = mblur(alb, w, 7 * s)
    want = base * np.array([0.9, 0.86, 0.86])
    gain = np.clip(want / np.maximum(broad, 1e-3), 1.0, 2.2)
    return alb * gain ** (zone * k)[..., None]


@functools.lru_cache(None)
def zones(n=1024):
    from headmaps import fields
    F = {k: v.astype(float) for k, v in fields(n).items()}; P = F['P']
    cheek = blob(P, [0.040, 0.270, 0.105], [0.020, 0.016, 0.04])
    nose = np.maximum(blob(P, [0, 0.266, 0.142], [0.016, 0.012, 0.02]), blob(P, [0.014, 0.261, 0.13], [0.008, 0.008, 0.015]))
    bridge = blob(P, [0, 0.285, 0.13], [0.008, 0.014, 0.02]) * 0.5
    chin = blob(P, [0, 0.198, 0.125], [0.018, 0.012, 0.03]) * 0.5
    fore = blob(P, [0, 0.342, 0.12], [0.04, 0.014, 0.05])
    return dict(cheek=cheek, nose=nose, bridge=bridge, chin=chin, fore=fore, ear=np.clip(F['ears'] * 1.3, 0, 1))


def capillaries(n, seed, count=40):
    """Fine branching red threads over the cheeks and the wings of the nose."""
    rng = np.random.default_rng(seed + 50); c = Canvas(R=2048)
    for i in range(count):
        sg = 1 if i % 2 else -1
        if i % 4 == 0: p = np.array([0.013 + rng.normal(0, 0.003), 0.262 + rng.normal(0, 0.004)]); L = 0.005
        else: p = np.array([0.038 + rng.normal(0, 0.008), 0.270 + rng.normal(0, 0.007)]); L = rng.uniform(0.006, 0.014)
        walkers = [(p, rng.uniform(0, 6.28), L, 1.0)]
        while walkers:
            q, a, l, v = walkers.pop(); pts = [q.copy()]; m = 10
            for j in range(m):
                a += rng.normal(0, 0.35); q = q + np.array([np.cos(a), np.sin(a)]) * l / m; pts.append(q.copy())
                if v > 0.5 and rng.random() < 0.18: walkers.append((q.copy(), a + rng.choice([-1, 1]) * 0.7, l * 0.5, v * 0.6))
            tapered(c, np.array(pts) * [sg, 1], v * rng.uniform(0.5, 1.0), 4)
    return np.clip(blur(c.uv(n), 0.8 * n / 1024) * 1.6, 0, 1)


def enliven(alb, base, F, o, skin, beard):
    """Brings life into the albedo. `skin` masks bare skin."""
    n = alb.shape[0]; s = n / 1024; Z = zones(n); m = hmap(n); H = gnm.head()
    pts = m.get(H.V, m.ST); seed = o.get('seed', 1) * 10 + 100
    nz = lambda f, i, oc=3: m.img(snoise(pts, f, seed + i, oc))
    k = o.get('blood', 1.0); var = o.get('vary', 1.0)
    n1, n2, n3, n4 = nz(45, 1), nz(140, 2), nz(60, 3), nz(400, 4, 2)
    # blood gathers in cheeks, nose, ears and chin, unevenly
    flow = np.clip(Z['cheek'] * 0.9 + Z['nose'] + Z['bridge'] + Z['ear'] * 0.8 + Z['chin'], 0, 1.2)
    flow = flow * (0.85 + 0.2 * n2)
    b = (0.32 * flow + 0.06) * k + (0.06 * n1 + 0.04 * n2 + 0.03 * n4) * var
    out = blood(alb, b * skin)
    # pigment lies a little heavier on the forehead and in patches
    out = pigment(out, (0.1 * Z['fore'] + 0.07 * n3 + 0.03 * n4) * var * skin)
    if o.get('capillaries'):
        out = blood(out, capillaries(n, o.get('seed', 1)) * o['capillaries'] * 0.8 * skin)
    if o.get('shadow'):  # the cool shadow of a beard under the skin
        sh = blur(beard, 5 * s) * (0.8 + 0.25 * n2) * o['shadow'] * skin
        out = out * np.exp(-np.clip(sh, 0, 1.5)[..., None] * np.array([0.42, 0.36, 0.28]))
    if o.get('freckles'):
        rng = np.random.default_rng(seed); sp = np.zeros((n, n))
        w = (np.clip(Z['cheek'] + Z['nose'] + Z['bridge'] + 0.3 * Z['fore'], 0, 1) * skin).ravel()
        ids = rng.choice(n * n, int(900 * o['freckles']), p=w / w.sum()); sp.ravel()[ids] = rng.uniform(0.4, 1.0, len(ids))
        sp = np.clip(blur(sp, 1.3 * s) * 14, 0, 1)
        out = pigment(out, sp * 1.1)
    return np.clip(out, 0, 1)


@functools.lru_cache(None)
def pores(n=1024):
    """Pits of pores over the whole layout, about a millimetre apart on the face."""
    def make():
        rng = np.random.default_rng(21); s = n / 1024
        sp = np.zeros((n, n)); k = int(60000 * s * s)
        sp[rng.integers(0, n, k), rng.integers(0, n, k)] = rng.uniform(0.3, 1.0, k)
        return (blur(sp, 0.8 * s) * 5 * s * s).astype(np.float32)
    return cached(f'pores1_{n}', make).astype(float)
