"""Eyes: shared iris and sclera texture, colours, and the strips that sit on the eyeball (tear line)."""
import functools
import numpy as np, cv2
from scipy import ndimage
from .geo import *
from . import lids, skinkit
from .skin import lin, srgb, lum, blur, S, mix, V3

IRIS = 0.44      # iris radius over eyeball radius
PUPIL = 0.32     # pupil radius over iris radius in the texture

# outer and inner iris colour, linear
COLORS = {'brown': ((0.060, 0.028, 0.014), (0.095, 0.048, 0.02)), 'dark': ((0.030, 0.016, 0.010), (0.045, 0.024, 0.013)),
          'hazel': ((0.10, 0.085, 0.035), (0.20, 0.10, 0.03)), 'amber': ((0.20, 0.10, 0.025), (0.26, 0.14, 0.03)),
          'green': ((0.075, 0.11, 0.06), (0.17, 0.12, 0.04)), 'blue': ((0.075, 0.115, 0.16), (0.12, 0.125, 0.12)),
          'grey': ((0.13, 0.15, 0.165), (0.17, 0.16, 0.14)),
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
    """Left half: iris, R shading (0.5 neutral), G share of the inner colour, B fine relief. Pupil at PUPIL of the half width.
    Right half: sclera colour over the front hemisphere (x, y in -1..1 eyeball radii)."""
    c = (np.arange(n) + 0.5) / n * 2 - 1; x, y = np.meshgrid(c, -c); r = np.hypot(x, y); th = np.arctan2(y, x)
    t = np.clip((r - PUPIL) / (1 - PUPIL), 0, 1)
    rng = np.random.default_rng(4)
    def polar(nr, nt, br, bt):
        g = ndimage.gaussian_filter(rng.standard_normal((nr, nt)), (br, bt), mode=('nearest', 'wrap')); g /= g.std()
        g = np.concatenate([g, g[:, :1]], 1)
        return ndimage.map_coordinates(g, [t * (nr - 1), ((th + np.pi) / (2 * np.pi) % 1) * nt], order=1)
    wav, jag = polar(4, 60, 0, 2.0), polar(3, 140, 0, 1.0)
    src = skinkit.image('iris')
    def at(img, rad):
        m = img.shape[0]; return cv2.remap(img, ((0.5 + np.cos(th) * rad) * m).astype(np.float32), ((0.5 - np.sin(th) * rad) * m).astype(np.float32), cv2.INTER_LINEAR)
    if src is not None:
        L = lum(lin(at(src, 0.135 + t * 0.30)))
        # take out most of the radial ramp, keep the fibres
        bins = np.minimum((t * 32).astype(int), 31); prof = ndimage.mean(L, bins, np.arange(32)); prof = ndimage.gaussian_filter1d(prof, 2)
        shade = L / np.interp(t * 32 - 0.5, np.arange(32), prof)
        shade = np.clip(shade, 0.3, 2.2) ** 0.8 * (0.85 + 0.25 * np.exp(-((t - 0.35) / 0.3) ** 2))
    else:
        shade = 1 + 0.3 * polar(30, 320, 6, 1.0)
    inner = 1 - ss(0.2, 0.45, t + 0.08 * jag + 0.05 * wav)
    shade = shade * (0.45 + 0.55 * ss(0.0, 0.08, t)) * (1 - 0.55 * ss(0.7, 1.0, t))
    fine = np.clip(0.5 + (shade - blur(shade, 3)) * 1.5, 0, 1)
    A = np.dstack([np.clip(shade * 0.5, 0, 1), inner, fine])
    sc = skinkit.image('sclera')
    u = np.clip((r - IRIS) / (1 - IRIS), 0, 1)
    if sc is not None:
        B = lin(at(sc, 0.16 + u ** 1.2 * 0.30))
        ref = np.median(B[(u > 0.05) & (u < 0.2)], 0); B = B / ref
        B = 1 + (B - 1) * 0.8
        B = np.clip(B, 0.2, 1.3) * V3(0.50, 0.45, 0.42)
    else:
        B = np.ones((n, n, 3)) * V3(0.62, 0.56, 0.52) * (1 - 0.3 * u)[..., None]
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
        for ring, up, wdt in ((l, 1, 0.0009), (u, -1, 0.0005)):
            P = lids.curve(V[ring], t); prof = np.sin(np.pi * t) ** 0.5
            for f in (0.0, 0.5, 1.0):
                p = P + np.array([0, up, 0.]) * (wdt * f * prof)[:, None] - c; d = norm(p)
                r = lids.EYE_R * (1 + 0.09 * ss(0.62, 0.0, np.arccos(np.clip(d[:, 2], -1, 1)))) + 0.00025 + 0.0003 * (1 - f)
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
