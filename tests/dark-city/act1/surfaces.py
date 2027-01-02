"""Tiling surfaces made for particular rooms. python3 surfaces.py [name...]"""
import sys, math
from texlib import *

S = {}
def surf(f): S[f.__name__] = f; return f


def emboss(m, s=2.0):
    return np.clip(blur(m, s, True) * 1.2, 0, 1)


@surf
def lincrusta():
    """Embossed dado paper: tall stems under arches with palmettes. One repeat is 0.6 m wide, 1.2 m tall."""
    w, h = 512, 1024; m = Mask(w, h); f = Mask(w, h)
    cx = w / 2
    # frieze
    for y in (14, 96): m.rect(-5, y, w + 5, y + 10)
    for i in range(4):
        x = i * 128 + 64
        m.arc(x, 80, 56, 44, 180, 360, 7); m.arc(x, 84, 30, 24, 180, 360, 6); m.ell(x, 78, 9)
        for a in range(5): leaf(m, x, 84, 40, 6, math.pi + (a + 0.5) / 5 * math.pi, 200)
    # arch and stems
    for x in (0, w):
        for dx in (-9, 9): m.rect(x + dx - 4, 330, x + dx + 4, h + 5)
        m.rect(x - 26, 318, x + 26, 336); m.rect(x - 18, 340, x + 18, 350)
    m.arc(cx, 330, 256, 200, 180, 360, 9); m.arc(cx, 340, 228, 176, 180, 360, 5)
    for i in range(15):
        a = math.pi + (i + 0.5) / 15 * math.pi; m.ell(cx + math.cos(a) * 242, 335 + math.sin(a) * 188, 5)
    # spandrels
    for sg in (-1, 1):
        x = cx + sg * 256
        for a in range(4): leaf(m, x, 230, 110 - a * 12, 13, -math.pi / 2 - sg * (0.25 + a * 0.38), 230, -sg * 0.15)
    # central palmette
    m.rect(cx - 5, 470, cx + 5, h + 5)
    for i in range(-4, 5):
        a = -math.pi / 2 + i * 0.3; L = 190 - abs(i) * 22
        leaf(m, cx, 470, L, 17, a, 255, i * 0.05)
        leaf(f, cx + math.cos(a) * 20, 470 + math.sin(a) * 20, L * 0.7, 3, a, 255, i * 0.05)
    m.ell(cx, 480, 34, 26); m.ell(cx, 480, 18, 12, 120)
    for sg in (-1, 1):
        curl(m, cx + sg * 90, 520, 55, math.pi if sg > 0 else 0, 1.4, 9, sg)
        m.line(bez((cx, 600), (cx + sg * 60, 600), (cx + sg * 150, 560), (cx + sg * 170, 470)), 8)
        for j in range(5): leaf(m, cx + sg * (40 + j * 28), 590 - j * 14, 60, 11, (-0.2 if sg > 0 else math.pi + 0.2) + sg * 0.5, 220, sg * 0.2)
        for j in range(4):
            y = 660 + j * 90
            leaf(m, cx, y + 40, 80, 14, -math.pi / 2 + sg * 0.9, 230, sg * 0.25)
            curl(m, cx + sg * 150, y + 30, 30, math.pi / 2, 1.2, 6, -sg)
        m.line([(cx + sg * 150, 620), (cx + sg * 150, h)], 4, 160)
    M = m.get(); F = f.get()
    xx, yy = grid(h, w)
    ground = (np.sin(xx * 0.8) * np.sin(yy * 0.8) * 0.5 + 0.5) * 0.12
    hgt = np.clip(emboss(M, 2.5) * 0.8 + emboss(M, 7) * 0.4 - emboss(F, 1.5) * 0.3 + ground * (1 - M) + noise(h, w, 40, 3) * 0.08, 0, 1.2) / 1.2
    wear = noise(h, w, 200, 5, 5)
    base = col('#2c4a4c'); hi = col('#5c7c74')
    a = mix(solid(h, w, base), hi, sstep(0.3, 0.9, hgt) * 0.7)
    a *= (0.75 + 0.4 * wear)[..., None] * (0.6 + 0.4 * cavity(hgt, 5))[..., None]
    a = mix(a, col('#4a4636'), sstep(0.7, 1, wear) * sstep(0.5, 0.9, hgt) * 0.4)
    save_surface('lincrusta', a, hgt, 0.55 - 0.25 * hgt, strength=7, half=False)


def tiles(n, px, c1, c2, seed, grout='#2a2a24', var=0.25, g=0.06, jit=0.0):
    N = n * px; xx, yy = grid(N, N); r = rng(seed)
    ix, iy = (xx // px).astype(int), (yy // px).astype(int)
    u, v = (xx % px) / px, (yy % px) / px
    e = np.minimum(np.minimum(u, 1 - u), np.minimum(v, 1 - v))
    tone = r.random((n, n)).astype(np.float32)[iy, ix]; tone2 = r.random((n, n)).astype(np.float32)[iy, ix]
    return N, ix, iy, u, v, e, tone, tone2


@surf
def greentile():
    """Hand-glazed green wall tiles, 8 x 8 to 0.8 m."""
    N, ix, iy, u, v, e, t, t2 = tiles(8, 128, 0, 0, 11)
    n1 = noise(N, N, 90, 12, 4); n2 = noise(N, N, 300, 13, 4); fine = noise(N, N, 8, 14, 2)
    face = sstep(0.025, 0.05, e); dome = sstep(0.02, 0.16, e)
    c = mix(solid(N, N, '#1f4a34'), col('#3f6e44'), np.clip(t * 0.6 + (n1 - 0.5) * 0.6, 0, 1))
    c = mix(c, col('#12382c'), sstep(0.75, 1, t2) * 0.7)
    c = mix(c, col('#6a8450'), (1 - sstep(0.04, 0.14, e)) * 0.25)
    c *= (0.8 + 0.35 * n2)[..., None]
    a = mix(solid(N, N, '#3a3a30') * (0.7 + 0.5 * fine)[..., None], c, face)
    hgt = dome * 0.8 + n1 * 0.2 * face + (t - 0.5) * 0.1
    save_surface('greentile', a, hgt, mix(np.full((N, N, 1), 0.9, np.float32), (0.12 + 0.2 * n2 * t2)[..., None], face)[..., 0], strength=5)


@surf
def bathfloor():
    """Green octagon floor tiles with small ochre and dark insets."""
    n, px = 8, 128; N, ix, iy, u, v, e, t, t2 = tiles(n, px, 0, 0, 21)
    xx, yy = grid(N, N); du, dv = np.minimum(u, 1 - u), np.minimum(v, 1 - v); d = du + dv; cut = 0.3
    inset = d < cut
    ed = np.where(inset, (cut - d) * 0.7, np.minimum(e, (d - cut) * 0.7))
    cx, cy = ((xx + px / 2) // px).astype(int) % n, ((yy + px / 2) // px).astype(int) % n
    n1 = noise(N, N, 80, 22, 4); n2 = noise(N, N, 350, 23, 5); fine = noise(N, N, 6, 24, 2)
    c = mix(solid(N, N, '#24402c'), col('#46663a'), np.clip(t * 0.6 + (n1 - 0.5) * 0.7, 0, 1))
    ci = np.where((((cx + cy) % 2) == 0)[..., None], col('#6e5a30'), col('#16201c')) * (0.8 + 0.4 * n1)[..., None]
    c = np.where(inset[..., None], ci, c) * (0.7 + 0.45 * n2)[..., None]
    face = sstep(0.015, 0.04, ed)
    a = mix(solid(N, N, '#1c1c16') * (0.7 + 0.6 * fine)[..., None], c, face)
    hgt = sstep(0.01, 0.1, ed) * 0.85 + n1 * 0.1
    save_surface('bathfloor', a, hgt, 0.85 - face * (0.6 - 0.3 * n2), strength=5)


def wrapped(fn, w, h, x, y, R):
    for dx in (-w, 0, w):
        for dy in (-h, 0, h):
            if -R < x + dx < w + R and -R < y + dy < h + R: fn(x + dx, y + dy)


@surf
def rosewall():
    """Faded chintz wallpaper: sprigs of roses on cream. One repeat is 0.55 m."""
    N = 1024; r = rng(31)
    im = Image.new('RGB', (N, N), (196, 176, 140)); d = ImageDraw.Draw(im)
    for x in range(0, N, 64): d.rectangle([x, 0, x + 22, N], fill=(186, 164, 128))
    hm = Image.new('L', (N, N), 0); hd = ImageDraw.Draw(hm)
    def rose(x, y, R, tone):
        for i in range(5):
            a = i * 1.256 + tone; d.ellipse([x + math.cos(a) * R * .45 - R * .6, y + math.sin(a) * R * .45 - R * .6, x + math.cos(a) * R * .45 + R * .6, y + math.sin(a) * R * .45 + R * .6], fill=(176, 84, 84), outline=(130, 56, 60), width=2)
        d.ellipse([x - R * .62, y - R * .62, x + R * .62, y + R * .62], fill=(160, 62, 70))
        for i in range(4):
            q = R * (.55 - i * .12); d.arc([x - q, y - q, x + q, y + q], 40 * i + tone * 50, 40 * i + tone * 50 + 220, fill=(110, 36, 46), width=4)
        hd.ellipse([x - R, y - R, x + R, y + R], fill=200)
    def lf(x, y, a, L):
        ca, sa = math.cos(a), math.sin(a)
        P = [(x + ca * L * t - sa * L * .28 * math.sin(t * math.pi) * s, y + sa * L * t + ca * L * .28 * math.sin(t * math.pi) * s) for s, ts in ((1, np.linspace(0, 1, 8)), (-1, np.linspace(1, 0, 8))) for t in ts]
        d.polygon(P, fill=(104, 112, 78)); d.line([(x, y), (x + ca * L, y + sa * L)], fill=(80, 88, 60), width=2); hd.polygon(P, fill=120)
    for j in range(4):
        for i in range(4):
            cx, cy = i * 256 + (j % 2) * 128 + 64, j * 256 + 100; ph = r.uniform(0, 6)
            def sprig(x, y):
                for k in range(7): lf(x, y + 10, ph + k * 0.9, 62)
                rose(x - 22, y - 8, 30, ph); rose(x + 26, y + 14, 24, ph + 1); rose(x + 6, y - 44, 15, ph + 2)
                for k in range(3):
                    a = ph + k * 2.1 + .4; bx, by = x + math.cos(a) * 95, y + math.sin(a) * 95
                    for q in range(5): d.ellipse([bx + math.cos(q * 1.26) * 7 - 6, by + math.sin(q * 1.26) * 7 - 6, bx + math.cos(q * 1.26) * 7 + 6, by + math.sin(q * 1.26) * 7 + 6], fill=(120, 124, 150))
            wrapped(sprig, N, N, cx, cy, 130)
    a = blur(arr(im), 1.0, True); n = noise(N, N, 300, 32, 5); f = noise(N, N, 6, 33, 2)
    g = a.mean(-1, keepdims=True); a = g + (a - g) * 0.75
    a = a * (0.72 + 0.3 * n)[..., None] * col('#d8c8a8') * (0.96 + 0.08 * f)[..., None]
    hgt = blur(arr(hm), 2, True) * 0.5 + f * 0.2
    save_surface('rosewall', a, hgt, 0.8 - 0.1 * hgt, strength=2)


@surf
def stripewall():
    """Dingy striped wallpaper with a small medallion. One repeat is 0.5 m."""
    N = 512; X, Y = grid(N, N)
    u = (X % 128) / 128
    band = sstep(0.08, 0.1, u) * (1 - sstep(0.42, 0.44, u)); pin = (np.abs(u - 0.5) < 0.015) | (np.abs(u - 0.02) < 0.012)
    m = Mask(N, N)
    for i in range(4):
        for j in range(4):
            x, y = i * 128 + 96, j * 128 + 64 + (i % 2) * 64
            def med(x, y):
                m.poly([(x, y - 26), (x + 14, y), (x, y + 26), (x - 14, y)]); m.poly([(x, y - 16), (x + 8, y), (x, y + 16), (x - 8, y)], 0); m.ell(x, y, 5)
                for s in (-1, 1): m.ell(x, y + s * 36, 3)
            wrapped(med, N, N, x, y, 50)
    M = m.get(); n = noise(N, N, 200, 41, 5); f = noise(N, N, 5, 42, 2)
    st = ndi.zoom(rng(43).random((4, 64)).astype(np.float32), (128, 8), order=1, mode='grid-wrap')
    a = mix(solid(N, N, '#6e6a52'), col('#5a5c46'), band)
    a = mix(a, col('#8a7a50'), np.maximum(M, pin * 0.7) * 0.8)
    a = a * (0.7 + 0.4 * n)[..., None] * (1 - 0.18 * sstep(0.6, 1, st))[..., None] * (0.95 + 0.1 * f)[..., None]
    hgt = blur(M, 1.5, True) * 0.6 + band * 0.15 + f * 0.2
    save_surface('stripewall', a, hgt, 0.75 - 0.2 * M, strength=2.5)


if __name__ == '__main__':
    for k in sys.argv[1:] or S: S[k]()
