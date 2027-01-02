"""Hero surfaces painted for the act: dressed masonry, cobbled setts, palace slabs and fish-scale roofing.
   python3 surfaces.py [name...]"""
import math, sys
import numpy as np
from painted import fbm, family


def grid(n): return np.mgrid[0:n, 0:n].astype(np.float32) / n


def hsh(a, b, s=0):
    v = np.sin(a * 127.1 + b * 311.7 + s * 74.7) * 43758.5453; return v - np.floor(v)


def ss(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t)


def courses(n, rows, per, seed, var=0.35):
    """Running bond of blocks with varied lengths. Returns (edge distance in row heights, id a, id b)."""
    y, x = grid(n); r = np.random.default_rng(seed)
    row = np.floor(y * rows).astype(int); fy = y * rows - row
    e = np.zeros_like(y); ida = np.zeros_like(y); idb = np.zeros_like(y)
    for i in range(rows):
        L = 1 + r.uniform(-var, var, per); L = L / L.sum(); cuts = np.concatenate([[0], np.cumsum(L)])
        m = row == i; u = (x[m] + r.random()) % 1; j = np.clip(np.searchsorted(cuts, u, 'right') - 1, 0, per - 1)
        dx = np.minimum(u - cuts[j], cuts[j + 1] - u) * rows; dy = np.minimum(fy[m], 1 - fy[m])
        e[m] = np.minimum(dx, dy); ida[m] = r.random(per)[j]; idb[m] = r.random(per)[j]
    return e, ida, idb


def masonry():
    n = 1024; e, a, b = courses(n, 8, 4, 3)
    g, f, w = fbm(n, 6, 5, 31), fbm(n, 64, 3, 32), fbm(n, 3, 3, 33)
    e = e + (f - 0.5) * 0.02
    joint = ss(0.0, 0.035, e); bev = ss(0.0, 0.09, e)
    pits = ss(0.78, 0.9, fbm(n, 48, 2, 34))
    h = bev * (0.8 + 0.15 * a) + g * 0.08 + f * 0.05 - pits * 0.06
    v = (0.84 + (a - 0.5) * 0.09 + (g - 0.5) * 0.1 + (f - 0.5) * 0.08 + (w - 0.5) * 0.08) * (0.74 + 0.26 * joint) - pits * 0.04
    c = np.dstack([v * (1.0 + (b - 0.5) * 0.05), v * 0.97, v * (0.92 - (b - 0.5) * 0.06)])
    family('masonry', c, np.clip(h, 0, 1), 0.72 + 0.15 * f + 0.1 * (1 - joint), 3.0, 0.6 + 0.4 * joint)


def setts():
    """Rounded cobbles in gently waving courses."""
    n = 1024; y, x = grid(n); rows, per = 16, 12
    wave = 0.012 * np.sin(x * math.tau * 2) + 0.006 * np.sin(x * math.tau * 5 + 1)
    v = ((y + wave) % 1) * rows; row = np.floor(v).astype(int) % rows; fy = v - np.floor(v)
    r = np.random.default_rng(9); E = np.zeros_like(y); A = np.zeros_like(y); B = np.zeros_like(y)
    for i in range(rows):
        L = 1 + r.uniform(-0.25, 0.25, per); L /= L.sum(); cuts = np.concatenate([[0], np.cumsum(L)])
        m = row == i; u = (x[m] + r.random()) % 1; j = np.clip(np.searchsorted(cuts, u, 'right') - 1, 0, per - 1)
        w = (cuts[j + 1] - cuts[j]) * rows; px = np.abs((u - cuts[j]) * rows - w / 2); py = np.abs(fy[m] - 0.5)
        rad = 0.2; qx = px - (w / 2 - rad); qy = py - (0.5 - rad)
        d = np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0) - rad
        E[m] = -d; A[m] = r.random(per)[j]; B[m] = r.random(per)[j]
    g, f, w = fbm(n, 8, 4, 41), fbm(n, 64, 3, 42), fbm(n, 3, 3, 43)
    E = E + (f - 0.5) * 0.05
    joint = ss(0.02, 0.08, E); dome = np.sqrt(ss(0.0, 0.35, E))
    h = dome * (0.6 + 0.15 * A) + f * 0.06
    val = (0.74 + (A - 0.5) * 0.14 + (g - 0.5) * 0.1 + (w - 0.5) * 0.1 + (f - 0.5) * 0.08) * (0.7 + 0.3 * joint) * (0.93 + 0.07 * dome)
    c = np.dstack([val * (1.04 + (B - 0.5) * 0.1), val * 0.96, val * (0.88 - (B - 0.5) * 0.1)])
    family('setts', c, np.clip(h, 0, 1), 0.6 + 0.2 * B + 0.2 * (1 - joint), 2.2, 0.7 + 0.3 * joint)


def slabs():
    """Large dressed paving slabs in a basket pattern."""
    n = 1024; y, x = grid(n); N = 4
    u, v = x * N, y * N; iu, iv = np.floor(u), np.floor(v); fu, fv = u - iu, v - iv
    flip = ((iu + iv) % 2) == 1
    a, b = np.where(flip, fv, fu), np.where(flip, fu, fv)
    half = np.floor(b * 2); fb = (b * 2 - half) / 2
    e = np.minimum(np.minimum(a, 1 - a), np.minimum(fb, 0.5 - fb))
    A, B = hsh(iu * 2 + half, iv, 3), hsh(iu, iv * 2 + half, 4)
    g, f, w = fbm(n, 6, 5, 51), fbm(n, 64, 3, 52), fbm(n, 3, 3, 53)
    vein = np.abs(np.sin((x * 5 + y * 3 + g * 4 + A * 9) * math.pi)) ** 10
    e = e + (f - 0.5) * 0.006
    joint = ss(0.0, 0.012, e); bev = ss(0.0, 0.03, e)
    h = bev * (0.85 + 0.1 * A) + g * 0.04
    val = (0.78 + (A - 0.5) * 0.12 + (g - 0.5) * 0.1 + (w - 0.5) * 0.1 - vein * 0.04) * (0.6 + 0.4 * joint)
    c = np.dstack([val * (1.02 + (B - 0.5) * 0.06), val * 0.97, val * (0.9 - (B - 0.5) * 0.06)])
    family('slabs', c, np.clip(h, 0, 1), 0.45 + 0.2 * A + 0.3 * (1 - joint), 3.0, 0.6 + 0.4 * joint)


def scales():
    """Fish-scale roof tiles. Image rows run downward; each row overlaps the one below."""
    n = 1024; y, x = grid(n); rows, cols = 12, 10
    v = y * rows; r0 = np.floor(v)
    H = np.zeros_like(y); A = np.zeros_like(y); B = np.zeros_like(y); S = np.zeros_like(y); done = np.zeros(y.shape, bool)
    for off in (-1, 0):  # the row above hangs over this one
        r = r0 + off; u = x * cols + 0.5 * (r % 2); ci = np.floor(u); fu = u - ci - 0.5; fv = v - r  # 0..2
        inside = (fv < 1.0) | (np.hypot(fu, (fv - 1.0) * 0.9) < 0.5)
        m = inside & ~done
        edge = np.where(fv < 1.0, 0.5 - np.abs(fu), 0.5 - np.hypot(fu, (fv - 1.0) * 0.9))
        t = fv / 1.55
        H[m] = (0.35 + 0.6 * t * ss(0, 0.08, edge))[m]
        rr, cc = r % rows, ci % cols
        A[m] = hsh(rr, cc, 5)[m]; B[m] = hsh(rr, cc, 6)[m]; S[m] = (ss(0.3, 1.1, fv))[m]; done |= m
    g, f = fbm(n, 6, 4, 61), fbm(n, 64, 3, 62)
    val = (0.74 + (A - 0.5) * 0.18 + (g - 0.5) * 0.12 + (f - 0.5) * 0.08) * (0.62 + 0.38 * S)
    c = np.dstack([val * (1.03 + (B - 0.5) * 0.14), val, val * (0.97 - (B - 0.5) * 0.14)])
    family('scales', c, np.clip(H + f * 0.04, 0, 1), 0.5 + 0.25 * B, 5.0, 0.5 + 0.5 * S)


def deco():
    """Heraldic banners. Eight tall cells (128 x 512) across the top, eight short ones (128 x 256) below."""
    from PIL import Image, ImageDraw, ImageFilter
    from painted import OUT
    S = 2; im = Image.new('RGBA', (1024 * S, 1024 * S), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    hexc = lambda h: tuple(int(h[i:i + 2], 16) for i in (1, 3, 5)) + (255,)

    def crown(cx, cy, r, c):
        d.polygon([(cx - r, cy + r * 0.5), (cx - r * 1.1, cy - r * 0.5), (cx - r * 0.5, cy), (cx, cy - r * 0.8), (cx + r * 0.5, cy), (cx + r * 1.1, cy - r * 0.5), (cx + r, cy + r * 0.5)], fill=c)
        d.rectangle([cx - r, cy + r * 0.62, cx + r, cy + r * 0.85], fill=c)
        for px, py in ((-1.1, -0.6), (0, -0.9), (1.1, -0.6)): d.ellipse([cx + px * r - r * 0.14, cy + py * r - r * 0.14, cx + px * r + r * 0.14, cy + py * r + r * 0.14], fill=c)

    def shield(cx, cy, r, c, c2):
        pts = [(cx - r, cy - r), (cx + r, cy - r), (cx + r, cy + r * 0.1)] + [(cx + r * math.cos(t), cy + r * 0.1 + r * 1.2 * math.sin(t)) for t in np.linspace(0, math.pi, 16)]
        d.polygon(pts, fill=c)
        d.polygon([(cx - r * 0.8, cy - r * 0.8), (cx, cy - r * 0.8), (cx, cy), (cx - r * 0.8, cy)], fill=c2)
        d.polygon([(cx, cy), (cx + r * 0.8, cy), (cx + r * 0.8, cy + r * 0.1)] + [(cx + r * 0.8 * math.cos(t), cy + r * 0.1 + r * 0.95 * math.sin(t)) for t in np.linspace(0, math.pi / 2, 8)], fill=c2)

    def star(cx, cy, r, c, n=8):
        d.polygon([(cx + math.cos(i * math.pi / n) * r * (1 if i % 2 == 0 else 0.45), cy + math.sin(i * math.pi / n) * r * (1 if i % 2 == 0 else 0.45)) for i in range(n * 2)], fill=c)

    def lily(cx, cy, r, c):
        d.polygon([(cx, cy - r * 1.2), (cx + r * 0.35, cy - r * 0.3), (cx, cy + r * 0.3), (cx - r * 0.35, cy - r * 0.3)], fill=c)
        for s in (-1, 1):
            d.polygon([(cx + s * r * px, cy + r * py) for px, py in ((0.1, 0.2), (0.25, -0.3), (0.6, -0.6), (0.95, -0.5), (1.05, -0.15), (0.85, 0.1), (0.8, -0.2), (0.55, -0.25), (0.35, 0.2))], fill=c)
            d.polygon([(cx, cy + r * 0.2), (cx + s * r * 0.5, cy + r * 0.9), (cx + s * r * 0.1, cy + r * 0.7)], fill=c)
        d.rectangle([cx - r * 0.5, cy + r * 0.15, cx + r * 0.5, cy + r * 0.35], fill=c)
        d.polygon([(cx - r * 0.15, cy + r * 0.3), (cx + r * 0.15, cy + r * 0.3), (cx, cy + r * 1.1)], fill=c)

    def chev(cx, cy, r, c):
        for o in (-0.5, 0.3): d.polygon([(cx - r, cy + (o + 0.5) * r), (cx, cy + (o - 0.3) * r), (cx + r, cy + (o + 0.5) * r), (cx + r, cy + (o + 0.95) * r), (cx, cy + (o + 0.15) * r), (cx - r, cy + (o + 0.95) * r)], fill=c)

    def diamond(cx, cy, r, c):
        d.polygon([(cx, cy - r * 1.2), (cx + r * 0.8, cy), (cx, cy + r * 1.2), (cx - r * 0.8, cy)], fill=c)

    sets = [('#243e8e', '#e8bc48', 'royal'), ('#e0b040', '#243e8e', 'lily'), ('#8e1e28', '#e8bc48', 'chev'), ('#8e1e28', '#e8bc48', 'diamond'),
            ('#2a5a3e', '#e8d8a0', 'star'), ('#5a2a6a', '#e8bc48', 'lily'), ('#e8e0cc', '#8e1e28', 'chev'), ('#243e8e', '#f0e8d0', 'star')]
    for i, (a, b, kind) in enumerate(sets):
        a, b = hexc(a), hexc(b)
        for tall in (True, False):
            w, h = 128 * S, (512 if tall else 256) * S; x0, y0 = i * w, 0 if tall else 512 * S
            def outline(m):
                n = w * 0.5
                return [(x0 + m, y0 + m), (x0 + w - m, y0 + m), (x0 + w - m, y0 + h - m * 2.2), (x0 + w / 2, y0 + h - n - m * 1.2), (x0 + m, y0 + h - m * 2.2)]
            d.polygon(outline(2 * S), fill=b); d.polygon(outline(7 * S), fill=a); d.line(outline(12 * S) + [outline(12 * S)[0]], fill=b, width=2 * S)
            cx, r = x0 + w / 2, w * 0.3; cy = y0 + (h * 0.36 if tall else h * 0.4)
            if kind == 'royal':
                crown(cx, cy - r * (1.9 if tall else 1.15), r * (0.8 if tall else 0.5), b); shield(cx, cy + r * 0.3, r * (1 if tall else 0.75), b, a)
            else: {'lily': lily, 'chev': chev, 'diamond': diamond, 'star': star}[kind](cx, cy, r, b)
            if tall:
                for j in range(3): diamond(cx, y0 + h * (0.6 + j * 0.08), r * 0.35, b)
                d.rectangle([x0 + 16 * S, y0 + 26 * S, x0 + w - 16 * S, y0 + 32 * S], fill=b)
            else: d.rectangle([x0 + 16 * S, y0 + 20 * S, x0 + w - 16 * S, y0 + 25 * S], fill=b)
    # plain swatches along the bottom
    d.rectangle([0, 768 * S, 1024 * S, 1024 * S], fill=(200, 190, 170, 255))
    im = im.resize((1024, 1024), Image.LANCZOS); A = np.asarray(im).astype(np.float32) / 255
    n = fbm(1024, 16, 4, 71); y, x = grid(1024)
    weave = 0.94 + 0.06 * np.sin(x * 1024 * 1.6) * np.sin(y * 1024 * 1.6)
    A[..., :3] *= ((0.86 + 0.2 * n) * weave)[..., None]
    # bleed colour into the cut-outs so mip edges stay clean
    rgb = Image.fromarray((np.clip(A[..., :3], 0, 1) * 255).astype(np.uint8)); al = Image.fromarray((A[..., 3] * 255).astype(np.uint8))
    bg = rgb.filter(ImageFilter.GaussianBlur(12)); out = Image.composite(rgb, bg, al.point(lambda v: 255 if v > 128 else 0)); out.putalpha(al)
    out.save(f'{OUT}/deco.webp', 'WEBP', quality=88, method=6)


ALL = [masonry, setts, slabs, scales, deco]
if __name__ == '__main__':
    for fn in ALL:
        if len(sys.argv) < 2 or fn.__name__ in sys.argv[1:]: fn(); print(fn.__name__)
