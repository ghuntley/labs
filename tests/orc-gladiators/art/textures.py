"""Tileable PBR textures for the arena, generated from periodic noise."""
import os, sys, numpy as np
from PIL import Image
from scipy import ndimage

OUT = os.environ.get('ART_OUT', os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../games/orc-gladiators/assets'))
N = 1024
rng = np.random.default_rng(5)
yy, xx = np.mgrid[0:N, 0:N] / N


def noise(f, n=N, aniso=(1, 1), seed=None):
    """Periodic fractal-ish band noise in [-1, 1] via FFT filtering."""
    r = np.random.default_rng(seed) if seed is not None else rng
    w = r.normal(size=(n, n))
    F = np.fft.fft2(w)
    ky = np.fft.fftfreq(n)[:, None] * n * aniso[0]; kx = np.fft.fftfreq(n)[None, :] * n * aniso[1]
    k = np.sqrt(kx ** 2 + ky ** 2)
    F *= np.exp(-(k / f) ** 2)
    o = np.real(np.fft.ifft2(F)); return o / (o.std() + 1e-9) / 2.5


def fbm(f=4, oct=6, gain=0.5, **kw):
    o = sum(noise(f * 2 ** i, **kw) * gain ** i for i in range(oct) if f * 2 ** i < N / 2)
    return o / sum(gain ** i for i in range(oct) if f * 2 ** i < N / 2) * 1.6


def cells(g, jitter=0.9, n=N, warp=None):
    """Periodic worley: f1, f2, id."""
    pts = (np.stack(np.meshgrid(np.arange(g), np.arange(g), indexing='ij'), -1) + 0.5 + (rng.random((g, g, 2)) - 0.5) * jitter) / g
    ids = rng.random((g, g))
    Y, X = (yy, xx) if warp is None else ((yy + warp[0]) % 1, (xx + warp[1]) % 1)
    cy, cx = (Y * g).astype(int) % g, (X * g).astype(int) % g
    f1 = np.full((n, n), 9.); f2 = f1.copy(); id_ = np.zeros((n, n))
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            iy, ix = (cy + dy) % g, (cx + dx) % g
            ddy = (pts[iy, ix, 0] - Y + 0.5) % 1 - 0.5; ddx = (pts[iy, ix, 1] - X + 0.5) % 1 - 0.5
            d = np.hypot(ddy, ddx) * g
            closer = d < f1
            f2 = np.where(closer, f1, np.minimum(f2, d)); id_ = np.where(closer, ids[iy, ix], id_); f1 = np.minimum(f1, d)
    return f1, f2, id_


def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def col(h): return np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)])
def mix(a, b, t): t = np.asarray(t)[..., None]; return a * (1 - t) + b * t
def blur(a, s): return ndimage.gaussian_filter(a, s, mode='wrap')


def save(name, alb, h, rough, strength=4.0, size=N):
    hb = blur(h, 0.7)
    dx = (np.roll(hb, -1, 1) - np.roll(hb, 1, 1)) * strength * N / 256; dy = (np.roll(hb, -1, 0) - np.roll(hb, 1, 0)) * strength * N / 256
    nrm = np.stack([-dx, dy, np.ones_like(h)], -1); nrm /= np.linalg.norm(nrm, axis=-1, keepdims=True)
    cav = np.clip(0.5 + (h - blur(h, 12)) * 4, 0, 1)
    ao = np.clip(1 - np.maximum(blur(h, 10) - h, 0) * 5, 0.35, 1)
    alb = alb * (0.55 + 0.45 * ao)[..., None]
    im = lambda a, s=size: Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).resize((s, s), Image.LANCZOS)
    im(alb).save(f'{OUT}/{name}_a.webp', quality=80, method=6)
    # normal xy in RG, roughness in B
    im(np.stack([nrm[..., 0] * 0.5 + 0.5, nrm[..., 1] * 0.5 + 0.5, np.broadcast_to(rough, h.shape)], -1)).save(f'{OUT}/{name}_n.webp', quality=82, method=6)
    print(name, os.path.getsize(f'{OUT}/{name}_a.webp') // 1024, os.path.getsize(f'{OUT}/{name}_n.webp') // 1024, flush=True)


def sand():
    big, mid, fine = fbm(3, 5), fbm(12, 5), noise(300)
    grain = rng.random((N, N))
    warp = fbm(4, 3)
    ripple = np.sin((yy * 22 + xx * 6 + warp * 2.5) * 2 * np.pi) * 0.5 + 0.5
    rmask = ss(-0.1, 0.4, fbm(3, 3))
    f1, f2, i = cells(40)
    peb = ss(0.28, 0.12, f1) * (i > 0.86)
    f1b, _, ib = cells(110)
    grit = ss(0.35, 0.1, f1b) * (ib > 0.6)
    # scuffs
    scuff = fbm(8, 4, aniso=(1, 3))
    h = big * 0.25 + mid * 0.12 + ripple * 0.05 * rmask + fine * 0.012 + grain * 0.012 + peb * 0.12 + grit * 0.03 + scuff * 0.08
    a = mix(col('#a07c58'), col('#b8946c'), ss(-0.9, 0.9, big + mid * 0.6))
    a = mix(a, col('#86684c'), ss(-0.2, 1.0, fbm(5, 5)) * 0.5)
    a *= (0.93 + 0.14 * grain)[..., None] * (1 + fine * 0.06 + mid * 0.08)[..., None]
    a = mix(a, mix(col('#6a5a50'), col('#a89880'), (i * 7) % 1), peb)
    a = mix(a, col('#5e4634'), grit * 0.5)
    save('sand', a, h, 0.92 - peb * 0.3, 4)


def blocks(rows=8, cols=4, mortar=0.006, name='wall', c1='#857260', c2='#a08c74', c3='#6a5a4c'):
    """Coursed ashlar."""
    warp = (fbm(16, 3) * 0.004, fbm(16, 3) * 0.004)
    Y, X = (yy + warp[0]) % 1, (xx + warp[1]) % 1
    r = (Y * rows).astype(int); fy = Y * rows - r
    h = np.zeros((N, N)); idm = np.zeros((N, N)); edge = np.zeros((N, N))
    for k in range(rows):
        n = cols + rng.integers(-1, 2)
        w = rng.uniform(0.6, 1.4, n); w /= w.sum(); cuts = np.concatenate([[0], np.cumsum(w)])
        off = rng.random(); m = r == k
        u = (X[m] + off) % 1; j = np.clip(np.searchsorted(cuts, u) - 1, 0, n - 1)
        dx = np.minimum(u - cuts[j], cuts[j + 1] - u); dy = np.minimum(fy[m], 1 - fy[m]) / rows
        edge[m] = np.minimum(dx, dy); idm[m] = rng.random(n)[j]
    chip = fbm(24, 4)
    e = edge + chip * 0.004 - ss(0.3, 0.7, fbm(14, 3)) * 0.012
    face = ss(mortar * 0.2, mortar * 1.8, e)
    rough = fbm(10, 6); pits = ss(0.35, 0.6, fbm(40, 3))
    f1, f2, _ = cells(7, warp=(fbm(8, 3) * 0.03, fbm(8, 3) * 0.03))
    crack = ss(0.03, 0.0, f2 - f1) * ss(0.1, 0.3, fbm(4, 2))
    h = face * (0.6 + idm * 0.15) + rough * 0.12 * face - pits * 0.06 - crack * 0.1 + ss(0, 0.05, e) * 0.1
    a = mix(col(c1), col(c2), idm)
    a = mix(a, col(c3), ss(0.75, 1, (idm * 13) % 1) * 0.6)
    a *= (1 + rough * 0.22 + noise(120) * 0.05)[..., None]
    a *= (1 - pits * 0.15)[..., None]
    streak = fbm(6, 4, aniso=(4, 0.5))
    a = mix(a, a * 0.7, ss(-0.2, 0.9, streak) * 0.6)
    a = mix(a, a * 1.18, ss(0.025, 0.008, e) * face * 0.6)
    a = mix(col('#4a3e34') * (1 + rough * 0.3)[..., None], a, ss(0.0, 0.5, face))
    a *= (1 - crack * 0.6)[..., None]
    save(name, a, h, 0.85 - face * 0.1 + rough * 0.1, 3)


def flag():
    """Irregular flagstones."""
    w1, w2 = fbm(6, 3) * 0.02, fbm(6, 3) * 0.02
    f1, f2, i = cells(6, 0.8, warp=(w1, w2))
    e = (f2 - f1) + fbm(20, 3) * 0.05
    face = ss(0.03, 0.12, e)
    rough = fbm(8, 6)
    g1, g2, _ = cells(16, warp=(w1 * 2, w2 * 2))
    crack = ss(0.04, 0, g2 - g1) * (i > 0.5) * face
    h = face * (0.5 + i * 0.2) + rough * 0.1 - crack * 0.15 + ss(0.1, 0.5, e) * 0.1
    a = mix(col('#6e6258'), col('#8e7e6a'), i) * (1 + rough * 0.22)[..., None]
    a = mix(col('#8a6a48') * (1 + noise(200) * 0.2)[..., None], a, ss(0.2, 0.7, face))
    a *= (1 - crack * 0.5)[..., None]
    save('flag', a, h, 0.8 + (1 - face) * 0.15, 3)


def rock():
    w = (fbm(4, 4) * 0.05, fbm(4, 4) * 0.05)
    strata = fbm(5, 5, aniso=(0.35, 3))
    f1, f2, i = cells(7, warp=w)
    g1, g2, j = cells(20, warp=(w[0] * 0.5, w[1] * 0.5))
    n = fbm(6, 7)
    ridge = 1 - np.abs(fbm(5, 6)) * 2.2
    cr = blur(ss(0.12, 0, f2 - f1), 2) * ss(-0.3, 0.3, fbm(5, 3)); cr2 = blur(ss(0.1, 0, g2 - g1), 1.5) * 0.6
    h = n * 0.35 + ridge * 0.25 + strata * 0.3 + blur(i, 3) * 0.15 + blur(j, 2) * 0.06 - cr * 0.2 - cr2 * 0.06
    a = mix(col('#6e4632'), col('#a87a58'), ss(-0.8, 0.8, strata * 0.9 + n * 0.6 + (i - 0.5) * 0.3))
    a = mix(a, col('#54403a'), ss(0.0, 0.9, fbm(5, 4)) * 0.6)
    a *= (1 - cr * 0.35 - cr2 * 0.15)[..., None]
    save('rock', a, h, 0.9, 3)


def wood():
    n = 6; X = xx * n; k = X.astype(int); fx = X - k
    ids = rng.random(n)[k]
    g = fbm(6, 5, aniso=(8, 0.4))
    rings = np.sin((xx * 60 + g * 6 + ids * 10) * 2 * np.pi) * 0.5 + 0.5
    gap = ss(0.0, 0.05, np.minimum(fx, 1 - fx))
    fine = noise(200, aniso=(10, 0.5))
    h = gap * (0.5 + ids * 0.1) + rings * 0.04 + fine * 0.03 + g * 0.1
    a = mix(col('#4a3020'), col('#7a5636'), np.clip(ids * 0.5 + rings * 0.25 + g * 0.5, 0, 1)) * (1 + fine * 0.2)[..., None]
    a *= (0.3 + 0.7 * gap)[..., None]
    save('wood', a, h, 0.75 + rings * 0.1, 3, 512)


def misc():
    # tileable RGBA noise for skies, fog and effects
    n = 256
    ch = [fbm(4, 6, n=n), fbm(8, 5, n=n), fbm(16, 4, n=n)]
    ch = [np.clip(c / c.std() * 0.17 + 0.5, 0, 1) for c in ch]
    Image.fromarray((np.stack(ch, -1) * 255).astype(np.uint8)).save(f'{OUT}/noise.webp', quality=90, method=6)


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    for f in (sys.argv[1:] or ['sand', 'blocks', 'flag', 'rock', 'wood', 'misc']): globals()[f]()
