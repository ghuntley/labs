# Made surfaces of the period: wallpapers, lead roofing, birch bark, heather, distant facades.
import numpy as np, math, random, cv2
from common import rnd
from gentex import gen, pnoise, blur, cavity, uv, col, sstep, mix, h2n
from gentex2 import grey, _seamless


def _age(c, seed, k=1.0):
    S = c.shape[0]; n = pnoise(S, 4, seed, 5); f = pnoise(S, 128, seed + 1, 2)
    return np.clip(c * (1 - 0.18 * k * sstep(0.45, 0.9, n))[..., None] * (0.96 + 0.08 * f)[..., None], 0, 1).astype(np.float32)


@gen('morris', 0.9, v=1)
def _morris():
    import art
    c = _seamless(art.rs(art.src('morris')[40:-40, 60:-60], 1024, 1024)); l = c.mean(-1)
    return dict(c=_age(c, 3), h=l, bump=1.5, r=0.75)


def _paper(seed, bg, fg, kind):
    def b():
        S = 1024; x, y = uv(S)
        if kind == 'stripe':
            u = (x * 8) % 1; m = ((u > 0.1) & (u < 0.4)).astype(np.float32) * 0.6 + ((np.abs(u - 0.7) < 0.02) | (np.abs(u - 0.78) < 0.01))
        elif kind == 'damask':
            n = 4; v = y * n; u = x * n + (np.floor(v) % 2) * 0.5; a, b_ = np.abs(u % 1 - 0.5), v % 1 - 0.5
            r = np.sqrt(a * a + b_ * b_); th = np.arctan2(b_, a)
            shape = 0.3 + 0.1 * np.cos(th * 6) + 0.05 * np.cos(th * 14)
            m = sstep(shape, shape - 0.02, r) * (0.55 + 0.45 * (np.sin(r * 60 + th * 3) > 0))
            m = np.maximum(m, sstep(0.02, 0.0, np.abs(a + np.abs(b_) - 0.5)) * 0.7)
        elif kind == 'floral':
            n = 6; v = y * n; u = x * n + (np.floor(v) % 2) * 0.5; a, b_ = u % 1 - 0.5, v % 1 - 0.5
            r = np.sqrt(a * a + b_ * b_); th = np.arctan2(b_, a); m = sstep(0.02, 0, r - (0.16 + 0.07 * np.cos(th * 5)))
            leaf = sstep(0.02, 0, np.abs(np.sqrt((a - 0.25) ** 2 * 1 + (b_ - 0.2) ** 2 * 4) - 0.0) - 0.1)
            c = mix(mix(np.ones((S, S, 3), np.float32) * col(bg), col('#6a7a58'), leaf * 0.8), col(fg), m)
            return dict(c=_age(c, seed, 1.5), h=m.astype(np.float32) * 0.3, bump=2, r=0.8)
        else:
            m = ((np.abs(((x + y) * 10) % 1 - 0.5) < 0.05) | (np.abs(((x - y) * 10) % 1 - 0.5) < 0.05)).astype(np.float32) * 0.6
        m = blur(m.astype(np.float32), 1.2)
        c = mix(np.ones((S, S, 3), np.float32) * col(bg), col(fg), m)
        return dict(c=_age(c, seed, 1.5), h=m * 0.4, bump=2, r=0.8 - 0.2 * m)
    return b
gen('wp_stripe', 1.06)(_paper(1, '#b8a888', '#8a6a50', 'stripe'))
gen('wp_damask', 1.06)(_paper(2, '#5a2a24', '#8a5a3a', 'damask'))
gen('wp_damask2', 1.06)(_paper(3, '#3e4a3a', '#6a7450', 'damask'))
gen('wp_floral', 1.06)(_paper(4, '#c8b898', '#a05a58', 'floral'))
gen('wp_trellis', 1.06)(_paper(5, '#a8a890', '#7a8068', 'trellis'))


@gen('lead', 2.4, d=0.03, m=0.4)
def _lead():
    """Lead roofing in bays with rolls."""
    S = 1024; x, y = uv(S); u = (x * 4) % 1; roll = sstep(0.06, 0.0, np.minimum(u, 1 - u))
    n = pnoise(S, 6, 7, 6); f = pnoise(S, 64, 8, 3); streak = pnoise(S, (64, 4), 9, 3)
    h = roll + n * 0.3; c = grey(0.42 + 0.15 * n + 0.08 * f + 0.1 * streak) * col('#c8ccd0')
    return dict(c=c, h=blur(h.astype(np.float32), 2), bump=20, r=0.5 + 0.3 * n)


@gen('birch', 1.0, d=0.01, res=512)
def _birch():
    S = 512; x, y = uv(S); n = pnoise(S, 6, 11, 5); l = pnoise(S, (6, 48), 12, 3); p = pnoise(S, (4, 10), 13, 4)
    dark = np.maximum(sstep(0.72, 0.8, l), sstep(0.68, 0.74, p))
    c = mix(grey(0.78 + 0.15 * n) * col('#f0ece4'), col('#2a2622'), dark)
    return dict(c=c, h=(1 - dark) * 0.5 + n * 0.3, bump=5, r=0.7)


@gen('heather', 2.0, d=0.06)
def _heather():
    S = 1024; R = rnd(5); c = np.zeros((S, S, 3), np.float32); c[:] = col('#2a2a18'); h = np.zeros((S, S), np.float32)
    big = pnoise(S, 5, 3, 4)
    for _ in range(9000):
        x, y = R.integers(0, S, 2); fl = R.random() < 0.25 + big[y, x] * 0.6
        cc = (col('#7a4a78') if R.random() < 0.7 else col('#9a5a88')) if fl else col('#4a4a28') if R.random() < 0.6 else col('#5a4430')
        cc = tuple(float(v) for v in cc * R.uniform(0.6, 1.25)); r = int(R.integers(3, 9))
        for ox in (-S, 0, S):
            for oy in (-S, 0, S):
                if -10 < x + ox < S + 10 and -10 < y + oy < S + 10: cv2.circle(c, (int(x + ox), int(y + oy)), r, cc, -1); cv2.circle(h, (int(x + ox), int(y + oy)), r, float(R.uniform(0.4, 1)), -1)
    h = blur(h, 3) * 0.6 + big * 0.4
    return dict(c=blur(c, 1), h=h, bump=10, r=0.9, ao=cavity(h, 8, 2))


@gen('moorland', 3.0, d=0.05)
def _moorland():
    S = 1024; R = rnd(8); c = np.zeros((S, S, 3), np.float32); c[:] = col('#2a2418'); h = np.zeros((S, S), np.float32)
    big = pnoise(S, 4, 3, 4); mid = pnoise(S, 16, 4, 3)
    pal = [col('#5e4458'), col('#6e5068'), col('#54404e')]; gr = [col('#4a4428'), col('#5a4a30'), col('#3e3a24')]
    for _ in range(14000):
        x, y = (int(v) for v in R.integers(0, S, 2)); fl = R.random() < (big[y, x] * 0.7 + mid[y, x] * 0.5 - 0.25)
        cc = tuple(float(v) for v in (pal if fl else gr)[int(R.integers(0, 3))] * R.uniform(0.6, 1.3)); r = int(R.integers(2, 7)); hv = float(R.uniform(0.4, 1))
        for ox in (-S, 0, S):
            for oy in (-S, 0, S):
                if -8 < x + ox < S + 8 and -8 < y + oy < S + 8: cv2.circle(c, (x + ox, y + oy), r, cc, -1); cv2.circle(h, (x + ox, y + oy), r, hv, -1)
    h = blur(h, 2.5) * 0.5 + mid * 0.5
    return dict(c=blur(c, 0.8), h=h, bump=10, r=0.9, ao=cavity(h, 8, 2))


@gen('hedgecore', 1.5, d=0.0, res=512)
def _hedgecore():
    S = 512; R = rnd(21); c = np.zeros((S, S, 3), np.float32); c[:] = col('#10180c'); h = np.zeros((S, S), np.float32)
    for i in range(5000):
        x, y = (int(v) for v in R.integers(0, S, 2)); k = 0.35 + 0.75 * i / 5000; a = int(R.integers(0, 180)); L = int(R.integers(5, 11))
        cc = tuple(float(v) for v in col('#4a6a30') * k * R.uniform(0.7, 1.2))
        for ox in (-S, 0, S):
            for oy in (-S, 0, S):
                if -12 < x + ox < S + 12 and -12 < y + oy < S + 12: cv2.ellipse(c, (x + ox, y + oy), (L, L // 2), a, 0, 360, cc, -1); cv2.ellipse(h, (x + ox, y + oy), (L, L // 2), a, 0, 360, k, -1)
    return dict(c=c, h=blur(h, 1.5), bump=8, r=0.7)


@gen('baize', 1.0, n=0.8, mode='cloth', res=512)
def _baize():
    S = 512; f = pnoise(S, 128, 4, 2); n = pnoise(S, 6, 5, 3); return dict(c=grey(0.8 + 0.1 * f + 0.08 * n), h=f, bump=1.5, r=0.95)


@gen('canvascloth', 0.8, n=0.8, mode='cloth', res=512)
def _canvas():
    S = 512; x, y = uv(S); w = (np.sin(x * math.tau * 128) * np.sin(y * math.tau * 128)).astype(np.float32); n = pnoise(S, 5, 6, 5)
    return dict(c=grey(0.8 + 0.06 * w - 0.2 * sstep(0.5, 0.9, n)), h=w * 0.3 + n, bump=2, r=0.9)


@gen('stripes', 0.8, n=0.8, mode='cloth', res=512)
def _stripes():
    S = 512; x, y = uv(S); m = blur(((x * 4) % 1 < 0.5).astype(np.float32), 1); w = pnoise(S, 128, 2, 2); n = pnoise(S, 5, 3, 4)
    return dict(c=grey((0.95 - 0.6 * m) * (0.92 + 0.1 * w) * (0.9 + 0.15 * n)), h=w, bump=1.5, r=0.9)


def _facade(seed, wall, lit=0.0, cols=4, rows=4):
    """A tileable far facade: 4 x 4 bays."""
    def b():
        S = 1024; R = random.Random(seed); B = S // cols; c = np.ones((S, S, 3), np.float32) * col(wall); h = np.full((S, S), 0.6, np.float32); r = np.full((S, S), 0.85, np.float32)
        c *= (0.85 + 0.3 * pnoise(S, 8, seed, 5))[..., None]
        for i in range(cols):
            for j in range(rows):
                x0, y0 = i * B + B // 4 + 8, j * B + B // 5; x1, y1 = (i + 1) * B - B // 4 - 8, (j + 1) * B - B // 6
                c[y0 - 12:y1 + 10, x0 - 10:x1 + 10] = col(wall) * 1.25; h[y0 - 12:y1 + 10, x0 - 10:x1 + 10] = 0.8
                on = R.random() < lit; g = col('#e0a860') * R.uniform(0.6, 1.2) if on else col('#1c2026') * R.uniform(0.7, 1.6)
                c[y0:y1, x0:x1] = g; h[y0:y1, x0:x1] = 0.2; r[y0:y1, x0:x1] = 0.2
                if R.random() < 0.4: c[y0:y0 + (y1 - y0) // 3, x0:x1] = g * 0.5 + col(wall) * 0.4
                mx, my = (x0 + x1) // 2, (y0 + y1) // 2; c[y0:y1, mx - 3:mx + 3] = 0.6; c[my - 3:my + 3, x0:x1] = 0.6
        for j in range(rows): c[j * B:j * B + 10] *= 1.2; h[j * B:j * B + 10] = 0.9
        return dict(c=np.clip(c, 0, 1), h=blur(h, 2), bump=12, r=r)
    return b
gen('far_brick', 12.0)(_facade(1, '#6a5444'))
gen('far_stone', 12.0)(_facade(2, '#9a9080'))
gen('far_render', 12.0)(_facade(3, '#b0a088'))
gen('far_dark', 12.0)(_facade(4, '#4a4440'))
gen('far_lit', 12.0)(_facade(5, '#3a3430', 0.35))


@gen('decocarpet', 2.0, res=512)
def _decocarpet():
    S = 512; x, y = uv(S); u, v = (x * 4) % 1 - 0.5, (y * 4) % 1 - 0.5
    d = np.abs(u) + np.abs(v); r = np.hypot(u, v - 0.5); a = np.arctan2(u, 0.5 - v)
    c = np.ones((S, S, 3), np.float32) * col('#4a1418')
    c = mix(c, col('#8a6a30'), sstep(0.03, 0.015, np.abs(d - 0.42)))
    c = mix(c, col('#1e3a40'), sstep(0.3, 0.28, d))
    c = mix(c, col('#8a6a30'), sstep(0.2, 0.18, r) * (np.sin(a * 9) > 0))
    c = mix(c, col('#7a2a24'), sstep(0.12, 0.1, np.hypot(u, v)))
    f = pnoise(S, 128, 3, 2); n = pnoise(S, 4, 4, 4)
    return dict(c=c * (0.7 + 0.4 * f)[..., None] * (0.75 + 0.4 * n)[..., None], h=f, bump=2, r=0.95)


@gen('gilt', 1.0, m='map', res=512)
def _gilt():
    S = 512; n = pnoise(S, 6, 31, 5); f = pnoise(S, 64, 32, 2)
    c = mix(col('#b08a48'), col('#5a4020'), sstep(0.45, 0.8, n) * 0.8) * (0.9 + 0.2 * f)[..., None]
    return dict(c=c, h=n + f * 0.3, bump=3, r=0.3 + 0.35 * n, m=0.9 - 0.5 * sstep(0.5, 0.8, n))


@gen('organpipes', 2.0, m=0.7, res=512)
def _organpipes():
    S = 512; x, y = uv(S); u = (x * 16) % 1; i = np.floor(x * 16)
    h = np.sqrt(np.clip(1 - (u * 2 - 1) ** 2, 0, 1)); mouth = ((np.abs(y - (0.3 + 0.1 * np.sin(i * 1.7))) < 0.015) & (np.abs(u - 0.5) < 0.25)).astype(np.float32)
    c = mix(col('#a89878') * (0.5 + 0.5 * h)[..., None], col('#100c08'), mouth)
    return dict(c=c, h=h, bump=20, r=0.35)
