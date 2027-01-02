"""Shared maps of the scanned head: eyes and lashes (gparts.webp), micro skin (gpores.webp) and creases (gcrease.webp)."""
import numpy as np, cv2
from scipy import ndimage
from common import *
from mesh import *
from gskin import f32, blur, srgb, L_, sstep as ss, fields, creases
import ghead as gnm, gkit, vit

IRIS = .41   # angular radius of the iris on the eyeball; js/cast/skin.js uses the same


def eye(n):
    """R iris shading (.5 neutral), G share of the inner colour, B veins. Laid out by angle from the axis, as gkit.eyeball."""
    c = (np.arange(n) + .5) / n - .5; u, v = np.meshgrid(c, -c); r = np.hypot(u, v) * 2; r = np.where(r < .5, r, .5 + (r - .5) * 2.5); th = np.arctan2(v, u)
    t = r / IRIS
    # the Vitruvian iris runs from .2 to .98 of its half width
    src = vit.tex('Iris_Color', 1024); hgt = vit.tex('Iris_Height', 1024)
    P0 = .2; tt = np.clip((t - P0) / (1 - P0), 0, 1); q = .30 + .62 * tt
    mx, my = f32((.5 + q * .5 * np.cos(th)) * 1024), f32((.5 - q * .5 * np.sin(th)) * 1024)
    col = cv2.remap(src, mx, my, cv2.INTER_LINEAR); h = cv2.remap(hgt, mx, my, cv2.INTER_LINEAR)
    l = np.log(L_(col) + .005); ring = (t > .3) & (t < .95)
    # fibres, freed of the broad falloff of the source
    fib = (l - blur(l, n / 40)) / (l[ring].std() * .5) * .6 + (h - blur(h, n / 40)) / (h[ring].std() * .7) * .6
    fib = np.tanh(fib * .8)
    # fine radial striations
    rng = np.random.default_rng(11); K = 720; st = ndimage.gaussian_filter1d(rng.normal(size=K), 1.2, mode='wrap'); st /= st.std()
    wob = ndimage.gaussian_filter1d(rng.normal(size=K), 8, mode='wrap'); wob /= wob.std()
    ang = (th / (2 * np.pi) + .5) * K
    ray = np.interp((ang + 6 * np.sin(tt * 7 + wob[ang.astype(int) % K])) % K, np.arange(K + 1), np.r_[st, st[0]])
    # collarette, brighter ciliary zone, soft limbal ring
    coll = .36 + .05 * wob[ang.astype(int) % K]
    prof = .95 + .2 * np.exp(-((tt - .5) / .3) ** 2) - .1 * np.exp(-((tt - coll - .06) / .05) ** 2)
    prof = prof * (.75 + .25 * ss(0, .1, tt)) * (1 - .5 * ss(.8, 1.02, t))
    sh = prof * (1 + .26 * fib + .1 * ray * ss(.2, .5, tt))
    inner = np.clip(1 - ss(coll - .12, coll + .2, tt + fib * .08), 0, 1)
    # veins of the sclera
    sc = vit.tex('Sclera_Color', 1024); a = np.clip((r - IRIS) / (1.75 - IRIS), 0, 1); q = .16 + .14 * a
    s = cv2.remap(sc, f32((.5 + q * np.cos(th)) * 1024), f32((.5 - q * np.sin(th)) * 1024), cv2.INTER_LINEAR)
    red = -np.log(s[..., 1] + .01); vein = np.clip((red - blur(red, n / 30)) * 3, 0, 1) * ss(1.1, 1.8, t)
    return np.dstack([np.clip(sh * .5, 0, 1), inner, vein])


def lash(w, h):
    """Coverage of the lashes; upper lids in the top half, roots at the top of each."""
    S = 3; img = np.zeros((h * S, w * S), np.float32); rng = np.random.default_rng(2); W, Hh = w * S, h * S
    def row(y0, L0, n, wmax, alpha, spread, per):
        clump = cx = 0
        for i in range(n):
            if i % per == 0: clump = rng.normal(0, spread * .6) * S; cx = (i + per / 2) / n * W
            x = (i + rng.random()) / n * W; L = L0 * rng.uniform(.65, 1.); lean = clump + (cx - x) * .6 + rng.normal(0, spread * S); t = np.linspace(0, 1, 12)
            xs = x + lean * t ** 1.4; ys = y0 + L * t; al = alpha * rng.uniform(.7, 1)
            for k in range(11): cv2.line(img, (int(xs[k]), int(ys[k])), (int(xs[k + 1]), int(ys[k + 1])), float(al * (1 - .55 * t[k] ** 1.5)), max(1, int(round(wmax * S * (1 - t[k] ** 1.5 * .75)))), cv2.LINE_AA)
    row(0, Hh * .48, 150, 2.4, 1., 4, 5); row(Hh * .5, Hh * .44, 70, 1.5, .55, 6, 3)
    yy = np.arange(Hh)[:, None] / Hh; xx = np.arange(W)[None] / W
    img = np.maximum(img, ss(.1, 0, yy) * .85) * ss(.08, .25, xx) * ss(.97, .88, xx)
    return cv2.resize(f32(img), (w, h), interpolation=cv2.INTER_AREA)


def cell(r, S, pad=.004):
    x, y, w, h = r; return slice(int(round((y + pad) * S)), int(round((y + h - pad) * S))), slice(int(round((x + pad) * S)), int(round((x + w - pad) * S)))


def pores(n=256):
    """Tileable micro skin: rg normal, b height."""
    from scipy.spatial import cKDTree
    def worley(cells, seed):
        rng = np.random.default_rng(seed); pts = rng.random((cells * cells, 2)) * n
        tiled = np.concatenate([pts + [i * n, j * n] for i in (-1, 0, 1) for j in (-1, 0, 1)]); yy, xx = np.mgrid[0:n, 0:n]
        d, i = cKDTree(tiled).query(np.stack([xx.ravel(), yy.ravel()], 1), k=2); return d[:, 0].reshape(n, n) / (n / cells), d[:, 1].reshape(n, n) / (n / cells), (i[:, 0] % len(pts)).reshape(n, n)
    rng = np.random.default_rng(3); d1, _, i1 = worley(26, 3); e1, e2, _ = worley(12, 4); f1, f2, _ = worley(20, 6)
    var = rng.uniform(.2, 1., i1.max() + 1)[i1] ** 1.5; size = rng.uniform(.14, .26, i1.max() + 1)[i1]
    patchy = np.clip(.5 + noise(n, 20, 8) * .6, 0, 1)
    h = -np.exp(-(d1 / size) ** 2) * var - (np.exp(-((e2 - e1) / .07) ** 2) * .25 + np.exp(-((f2 - f1) / .08) ** 2) * .15) * patchy + noise(n, 3, 5) * .1
    h = ndimage.gaussian_filter(h, .9, mode='wrap')
    return np.dstack([bump(h, 1.6, True) * .5 + .5, np.clip(.6 + h * .5, 0, 1)])


def crease_map(S=1024):
    """rg normal of the creases expressions raise, b their depth."""
    F = fields(S); c = creases(S, 5); h = -sum(c) * F.ext
    gy, gx = np.gradient(blur(h, .8)); k = .0012 / F.texel
    n = norm(np.dstack([-gx * k, gy * k, np.ones_like(h)]))
    return np.dstack([n[..., :2] * .5 + .5, np.clip(-h, 0, 1)])


def write(S=1024):
    out = np.zeros((S, S, 3), np.float32)
    a = cell(gkit.EYE, S); e = eye(a[0].stop - a[0].start); out[:S // 2, :S // 2] = cv2.copyMakeBorder(f32(e), a[0].start, S // 2 - a[0].stop, a[1].start, S // 2 - a[1].stop, cv2.BORDER_REPLICATE)
    b = cell(gkit.LASH, S); out[int(S * .75):, :S // 2] = 0; l = lash(b[1].stop - b[1].start, b[0].stop - b[0].start); out[b] = l[..., None]
    save(out, 'gparts.webp', 90); save(pores(), 'gpores.webp', 90); save(crease_map(), 'gcrease.webp', 88)


if __name__ == '__main__': write()
