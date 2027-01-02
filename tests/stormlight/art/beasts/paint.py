"""Surface recipes shared by the creatures. `k` is the size in metres of the creature's typical detail."""
import numpy as np
from sculpt import noise, fbm, ridge, cells, cmix, hexc, sstep, norm, A


def wear(X, k, amt=1.0):
    """Convex edges, broken up by noise."""
    return sstep(0.25, 1.3, X.edge + 0.35 * X.form + 0.5 * noise(X.p, 3 / k, 21)) * amt


def crease(X): return sstep(-0.2, -1.4, X.edge + 0.3 * X.form)


def chitin(base, dark, light, k=1.0, rough=0.38, spots=0.3, worn=0.6, dust=None, tip=None, bands=0.0, belly=None, warm=None):
    """Layered shell: each plate darkens toward its root, with growth lines, fine pitting, scratches,
    pale worn edges and grime in the creases."""
    def paint(X):
        p = X.p; m = fbm(p, 0.7 / k, 3, 1); f = fbm(p, 6 / k, 3, 2); pl = X.tag == 2; sh = (X.s > 0) | (X.w > 0)
        own = (np.sin(X.id * 12.9898) * 43758.5453) % 1.0
        g = np.where(pl, X.s, np.where(sh, 0.35 + 0.4 * np.sin(X.s * 3.14), 0.55 + 0.25 * X.form.clip(-1, 1)))
        c = cmix(dark, base, sstep(-0.1, 0.9, g + 0.18 * m + 0.25 * (own - 0.5) + 0.15 * X.n[:, 1]))
        if warm is not None: c = cmix(c, warm, sstep(0.2, 1.6, fbm(p, 0.5 / k, 2, 9)) * 0.5)
        if belly is not None: c = cmix(c, belly, sstep(-0.1, -0.7, X.n[:, 1] + 0.2 * m) * 0.8)
        if bands:
            ln = np.sin((X.s * bands + 0.3 * m + 0.1 * f) * 6.283); c = c * (1 - 0.18 * sstep(0.6, 1.0, ln) * sh)[:, None]
        # streaks running along each plate
        st = noise(np.stack([X.w * 40, X.s * 3, X.id * 1.7], 1), 1.0, 3); c = c * (1 + 0.1 * st * sh + 0.07 * f)[:, None]
        d1, d2, r = cells(p, 11 / k, 3); sp = sstep(0.3, 0.12, d1) * (r > 1 - spots) * sstep(0.0, 1.0, fbm(p, 1.5 / k, 2, 4))
        c = cmix(c, light, sp * 0.35)
        if tip is not None: c = cmix(c, tip, sstep(0.45, 1.05, X.s + 0.08 * f) * (X.tag == 1))
        scr = sstep(0.75, 0.95, ridge(p * [1, 2.5, 0.6], 3 / k, 2, 15)) * sstep(0.3, 1.2, fbm(p, 1 / k, 2, 16))
        lipw = sstep(0.86, 1.0, X.s + 0.06 * f) * pl
        w = np.clip(np.maximum(wear(X, k, worn), lipw * worn) + scr * 0.35, 0, 1)
        c = cmix(c, light, w * 0.7)
        cr = np.maximum(crease(X), sstep(0.8, 0.35, X.near)); c = cmix(c, hexc(dark) * 0.4, cr * 0.75)
        c = c * (1 - 0.5 * X.under)[:, None]
        rg = rough + 0.05 * f + 0.07 * m + 0.04 * st * sh + 0.1 * w + 0.3 * cr
        if dust is not None:
            dc, h = dust; dd = sstep(h, 0, X.y + 0.35 * h * fbm(p, 2 / k, 3, 17)) * 0.7; c = cmix(c, dc, dd); rg = rg + (0.9 - rg) * dd
        return dict(col=c, rough=np.clip(rg, 0.15, 0.95), occ=1 - 0.3 * cr)

    def bump(X, p):
        d1, d2, r = cells(p, 12 / k, 5); pit = -sstep(0.3, 0.05, d1) * (r > 0.6)
        return k * (0.01 * fbm(p, 2.5 / k, 2, 6) + 0.012 * pit + 0.014 * ridge(p * [1, 1, 0.4], 3 / k, 2, 8))
    return dict(kind='shell', paint=paint, bump=bump)


def hide(base, dark, k=1.0, rough=0.55, fold=1.0, axis=(0, 0, 1), belly=None, scales=0.0):
    """Leathery skin with folds across `axis` and pebbling."""
    ax = norm(axis); st = 1 - 0.75 * np.abs(ax)
    def folds(p): return np.sin((p @ ax) * 22 / k + 3 * fbm(p, 1.2 / k, 2, 11))
    def paint(X):
        p = X.p; m = fbm(p, 1.2 / k, 3, 12); fo = folds(p)
        c = cmix(dark, base, sstep(-1.3, 1.2, m + 0.4 * fo * fold))
        if belly is not None: c = cmix(c, belly, sstep(0.0, -0.7, X.n[:, 1] + 0.2 * m) * 0.85)
        cr = np.maximum(crease(X), sstep(0.7, 0.3, X.near)); c = cmix(c, hexc(dark) * 0.5, cr * 0.6)
        c = cmix(c, hexc(base) * 1.3, wear(X, k, 0.5))
        return dict(col=c, rough=np.clip(rough + 0.1 * m - 0.08 * fo * fold, 0.2, 0.95), occ=1 - 0.25 * cr - 0.12 * fold * sstep(0, -1, fo))
    def bump(X, p):
        d1, d2, r = cells(p, 16 / k, 13); peb = sstep(0.0, 0.25, d2 - d1)
        return k * (0.012 * fold * folds(p) + (0.004 + 0.012 * scales) * peb + 0.006 * fbm(p * st, 4 / k, 2, 14))
    return dict(kind='hide', paint=paint, bump=bump)


def hornmat(base, tip, k=1.0, rough=0.35, rings=14):
    def paint(X):
        f = fbm(X.p, 6 / k, 2, 31); g = np.sin(X.s * rings * 6.283 + f) * 0.5 + 0.5
        c = cmix(base, tip, sstep(0.1, 0.95, X.s + 0.1 * f)) * (0.88 + 0.16 * g * (1 - X.s))[:, None]
        return dict(col=c, rough=rough + 0.2 * (1 - X.s) + 0.05 * f)
    return dict(kind='bone', paint=paint)


def eye(c, glow=0.0, iris=None):
    def paint(X):
        col = X.col(c)
        if iris is not None: col = cmix(col, iris, sstep(0.3, 0.9, noise(X.p, 40, 3) * 0.5 + 0.5) * 0.5)
        return dict(col=col, rough=0.08, glow=glow)
    return dict(kind='eye', paint=paint)


def flat(c, rough=0.5, glow=0.0, kind='hide'):
    return dict(kind=kind, paint=lambda X: dict(col=X.col(c), rough=rough, glow=glow))


def stone(base, dark, light, k=1.0, glowc=None, heat=None, strata=1.0):
    """Fractured, layered rock. heat(X) -> 0..1 lights the cracks from within."""
    def crack(p):
        q = p + 0.25 * k * np.stack([noise(p, 0.8 / k, 41), noise(p, 0.8 / k, 42), noise(p, 0.8 / k, 43)], 1)
        d1, d2, r = cells(q, 0.9 / k, 44); return d2 - d1, r, q
    def layer(p): return np.sin(p[:, 1] * 5 / k + 2.5 * fbm(p, 0.5 / k, 2, 45))
    def paint(X):
        p = X.p; m = fbm(p, 0.6 / k, 4, 46); f = fbm(p, 6 / k, 3, 47); e, r, q = crack(p); ly = layer(p) * strata
        c = cmix(dark, base, sstep(-1.5, 1.3, m + 0.5 * ly + (r - 0.5) * 0.8)) * (1 + 0.14 * f)[:, None]
        w = wear(X, k, 1.0); c = cmix(c, light, w * 0.6)
        ck = sstep(0.07, 0.015, e) * sstep(-0.8, 0.3, fbm(p, 0.5 / k, 2, 48)); cr = np.maximum(crease(X), sstep(0.75, 0.35, X.near))
        c = cmix(c, hexc(dark) * 0.4, np.maximum(ck * 0.8, cr * 0.6))
        out = dict(col=c, rough=np.clip(0.85 + 0.08 * f - 0.15 * w, 0.5, 1), occ=1 - 0.4 * np.maximum(ck, cr))
        if heat is not None:
            h = np.clip(heat(X), 0, 1); g = np.clip(sstep(0.03 + 0.12 * h, 0.0, e) * sstep(0.05, 0.5, h) + h * cr * 0.8, 0, 1)
            out['col'] = cmix(cmix(c, hexc(dark) * 0.5, h * 0.4), glowc, g); out['glow'] = g; out['occ'] = out['occ'] + (1 - out['occ']) * g
        return out
    def bump(X, p):
        e, r, q = crack(p); d1, d2, _ = cells(p, 4 / k, 49)
        return k * (0.05 * sstep(0.0, 0.1, e) + 0.03 * (r - 0.5) + 0.02 * strata * layer(p) + 0.025 * ridge(p, 2.5 / k, 3, 50) + 0.01 * sstep(0, 0.3, d2 - d1))
    return dict(kind='stone', paint=paint, bump=bump)
