"""Eyes: shared iris and sclera texture, colours, and the strips that sit on the eyeball (tear line)."""
import functools
import numpy as np, cv2
from scipy import ndimage
from .geo import *
from . import lids, skinkit
from .skin import lin, srgb, lum, blur, S, mix, V3

IRIS = 0.40      # iris radius over eyeball radius
PUPIL = 0.32     # pupil radius over iris radius in the texture

# outer and inner iris colour, linear
COLORS = {'brown': ((0.042, 0.025, 0.017), (0.056, 0.033, 0.021)), 'dark': ((0.028, 0.018, 0.013), (0.036, 0.023, 0.016)),
          'hazel': ((0.085, 0.075, 0.038), (0.15, 0.085, 0.032)), 'amber': ((0.17, 0.09, 0.028), (0.21, 0.12, 0.032)),
          'green': ((0.070, 0.095, 0.060), (0.13, 0.10, 0.045)), 'blue': ((0.090, 0.108, 0.118), (0.12, 0.115, 0.10)),
          'grey': ((0.11, 0.125, 0.135), (0.14, 0.135, 0.12)),
          'gold': ((0.30, 0.17, 0.02), (0.36, 0.22, 0.04)), 'violet': ((0.10, 0.06, 0.20), (0.14, 0.09, 0.20)),
          'red': ((0.28, 0.03, 0.02), (0.34, 0.06, 0.02)), 'copper': ((0.24, 0.08, 0.025), (0.30, 0.12, 0.03))}


def colors(c):
    if isinstance(c, str) and c in COLORS: return [np.array(v) for v in COLORS[c]]
    a = np.asarray(lin(hexc(c)) if isinstance(c, str) else c, float)
    # swatches are usually picked far brighter than any iris; keep the hue and ease the level
    l = float(lum(a))
    if l > 0.12: a = a * (0.12 + 0.2 * (1 - np.exp(-(l - 0.12) / 0.4))) / l
    return [a, a * [1.25, 1.1, 0.9] + [0.008, 0.005, 0.002]]


def texture(n=512):
    """Left half: iris, R shading of a fibrous (light) iris, G share of the inner colour, B shading of a velvety (dark) iris;
    0.5 is neutral. Pupil at PUPIL of the half width.
    Right half: sclera colour over the front hemisphere (x, y in -1..1 eyeball radii)."""
    c = (np.arange(n) + 0.5) / n * 2 - 1; x, y = np.meshgrid(c, -c); r = np.hypot(x, y); th = np.arctan2(y, x)
    t = np.clip((r - PUPIL) / (1 - PUPIL), 0, 1)
    rng = np.random.default_rng(4)
    def polar(nr, nt, br, bt, tt=None, aa=None):
        g = ndimage.gaussian_filter(rng.standard_normal((nr, nt)), (br, bt), mode=('nearest', 'wrap')); g /= g.std()
        g = np.concatenate([g, g[:, :1]], 1)
        tt = t if tt is None else tt; aa = th if aa is None else aa
        return ndimage.map_coordinates(g, [np.clip(tt, 0, 1) * (nr - 1), ((aa + np.pi) / (2 * np.pi) % 1) * nt], order=1)
    wav = polar(6, 40, 1, 1.5); wob = th + 0.05 * wav
    # collarette: a ragged ring a third of the way out
    jag = polar(2, 90, 0, 1.2) * 0.05 + polar(2, 24, 0, 1.0) * 0.06
    ring = 0.36 + jag
    inner = 1 - ss(-0.12, 0.18, t - ring)
    # fibrous iris
    f1 = polar(24, 720, 5, 0.8, aa=wob); f2 = polar(16, 260, 4, 1.0, aa=wob); f3 = polar(10, 70, 2, 1.5, aa=wob)
    crypt = ss(1.0, 2.2, polar(20, 110, 1.5, 1.2, aa=wob)) * ss(0.15, 0.35, t) * ss(0.85, 0.6, t)
    furrow = np.exp(-(((t - 0.72 - 0.02 * wav) / 0.02) ** 2)) * ss(0, 1, f3)
    fib = 1 + 0.18 * f1 + 0.16 * f2 + 0.10 * f3 - 0.28 * crypt - 0.12 * furrow + 0.18 * np.exp(-((t - ring) / 0.07) ** 2)
    src = skinkit.image('iris')
    def at(img, rad):
        m = img.shape[0]; return cv2.remap(img, ((0.5 + np.cos(th) * rad) * m).astype(np.float32), ((0.5 - np.sin(th) * rad) * m).astype(np.float32), cv2.INTER_LINEAR)
    if src is not None:
        L = lum(lin(at(src, 0.16 + t * 0.26)))
        bins = np.minimum((t * 32).astype(int), 31); prof = ndimage.gaussian_filter1d(ndimage.mean(L, bins, np.arange(32)), 2)
        fib = fib * np.clip(L / np.interp(t * 32 - 0.5, np.arange(32), prof), 0.5, 1.8) ** 0.35
    ramp = (0.8 + 0.2 * ss(0.0, 0.15, t)) * (1 - 0.3 * ss(0.6, 1.0, t))
    fib = np.clip(fib, 0.3, 1.9) * ramp
    # velvety iris: soft radial streaks and a few pits
    v1 = polar(12, 300, 4, 1.2, aa=wob); v2 = polar(8, 60, 2, 1.5, aa=wob)
    pits = ss(1.4, 2.8, polar(30, 120, 2.0, 1.5, aa=wob)) * ss(0.2, 0.4, t)
    vel = (1 + 0.10 * v1 + 0.08 * v2 - 0.12 * pits + 0.08 * np.exp(-((t - 0.5) / 0.25) ** 2)) * (0.85 + 0.15 * ss(0.0, 0.2, t)) * (1 - 0.22 * ss(0.55, 1.0, t))
    A = np.dstack([np.clip(fib * 0.5, 0, 1), inner, np.clip(vel * 0.5, 0, 1)])

    # sclera: warm off-white, pinker toward the corners, with fine branching vessels
    u = np.clip((r - IRIS) / (1 - IRIS), 0, 1)
    S2 = 2; m = n * S2; vein = np.zeros((m, m), np.float32); haze = np.zeros((m, m), np.float32)
    def vessel(p, d, L, w, depth):
        pts = [p]
        for _ in range(int(L / 6)):
            d = d + rng.normal(0, 0.28); d /= np.linalg.norm(d); p = p + d * 6; pts.append(p)
            if depth < 3 and rng.random() < 0.12:
                a = rng.choice([-1, 1]) * rng.uniform(0.4, 0.9); q = np.array([d[0] * np.cos(a) - d[1] * np.sin(a), d[0] * np.sin(a) + d[1] * np.cos(a)])
                vessel(p, q, L * 0.5, w * 0.7, depth + 1)
        pts = np.array(pts)
        for i in range(len(pts) - 1):
            f = 1 - i / len(pts)
            cv2.line(vein, tuple((pts[i] * 8).astype(int)), tuple((pts[i + 1] * 8).astype(int)), float(0.25 + 0.75 * f), max(1, int(round(w * (0.4 + 0.6 * f)))), cv2.LINE_AA, 3)
    for i in range(34):
        a = (rng.normal(0, 0.55) + (np.pi if i % 2 else 0)) if i < 28 else rng.uniform(0, 2 * np.pi)
        d = np.array([np.cos(a), np.sin(a)]); p = m / 2 + d * m / 2 * 1.0
        vessel(p, -d, m / 2 * rng.uniform(0.25, 0.55), rng.uniform(1.2, 2.6), 0)
    vein = cv2.resize(vein, (n, n), interpolation=cv2.INTER_AREA)
    haze = blur(vein, 5)
    vein = blur(vein, 0.7) * ss(0.05, 0.35, u)
    sc = skinkit.image('sclera')
    B = np.ones((n, n, 3))
    if sc is not None:
        Q = lin(at(sc, 0.2 + u ** 0.9 * 0.2)); Q = Q / np.median(Q[(u > 0.02) & (u < 0.12)], 0)
        B = B * np.clip(1 + (Q - 1) * 0.45, 0.6, 1.15)
    mot = ndimage.gaussian_filter(rng.standard_normal((n, n)), 10); mot /= mot.std()
    B = B * (1 + 0.03 * mot)[..., None]
    B = B * lerp(np.ones(3), np.array([1.0, 0.86, 0.82]), (ss(0.0, 0.8, u) * 0.8)[:, :, None])
    B = B * (1 - np.clip(vein * 0.4 + haze * 0.35, 0, 0.7)[..., None] * np.array([0.15, 0.7, 0.7]))
    B = B * V3(0.47, 0.415, 0.375)
    return np.hstack([A, srgb(B)])


def fallback(c, n=128):
    """A plain coloured eye for renderers without the eye shader, in the eyeball's own UVs."""
    y, x = (np.mgrid[0:n, 0:n] + 0.5) / n - 0.5; a = np.hypot(x, y) / 0.5 * 2.3; ir = np.arcsin(IRIS)
    img = np.ones((n, n, 3)) * V3(0.5, 0.45, 0.42) * (1 - 0.3 * ss(0.6, 1.4, a))[..., None]
    img = lerp(img, np.asarray(c), ss(ir + 0.03, ir - 0.03, a)[..., None])
    return srgb(lerp(img, np.array([0.005] * 3), ss(0.15, 0.12, a)[..., None]))


# ------------------------------------------------------------------ strips over the eyeball
K = 14


@functools.lru_cache(None)
def _rings():
    out = []
    for sg in (1, -1):
        u, l = lids.margins(sg); out.append((sg, u, l))
    return out


def tear(V, J):
    """A thin wet strip along the lower lid and a little along the upper."""
    out = []
    for sg, u, l in _rings():
        c = J[lids.eye_of(sg)]; t = np.linspace(0.06, 0.94, K)
        for ring, up, wdt in ((l, 1, 0.0007), (u, -1, 0.0004)):
            P = lids.curve(V[ring], t); prof = np.sin(np.pi * t) ** 0.5
            for f in (0.0, 0.5, 1.0):
                p = P + np.array([0, up, 0.]) * (wdt * f * prof)[:, None] - c; d = norm(p)
                r = lids.EYE_R * (1 + 0.04 * ss(0.5, 0.0, np.arccos(np.clip(d[:, 2], -1, 1)))) + 0.0002 + 0.0003 * (1 - f)
                out.append(c + d * r[:, None])
    return np.concatenate(out)


def grid(rows, cols, count, flip):
    T, uv = [], []
    for g in range(count):
        o = g * rows * cols
        for i in range(rows):
            for j in range(cols): uv.append((j / (cols - 1), i / (rows - 1)))
        for i in range(rows - 1):
            for j in range(cols - 1):
                a = o + i * cols + j; b, c, d = a + 1, a + cols, a + cols + 1
                T += [[a, c, d], [a, d, b]] if not flip[g] else [[a, d, c], [a, b, d]]
    return np.array(uv), np.array(T)
