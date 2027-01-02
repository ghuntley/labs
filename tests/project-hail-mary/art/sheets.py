"""Authored PBR sheets for built surfaces (js/gfx/surface.js, keys 'sheet:<name>').
A Sheet is a height field in millimetres with colour, roughness, metalness and emission,
drawn with signed-distance shapes. Output: t_<name>.webp, n_<name>.webp (normal xy, roughness),
h_<name>.webp (height, metalness, emission)."""
import os, glob
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage
from pack import OUT, SRC


def rgb(c):
    if not isinstance(c, str): return np.array(c, np.float32)
    return np.array([int(c[i:i + 2], 16) / 255 for i in (1, 3, 5)], np.float32)


def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def fnoise(shape, scale, seed=0, octaves=4, wrap=True):
    """Tileable fractal noise in about -1..1; `scale` is the size of the largest features in pixels."""
    r = np.random.default_rng(seed); h, w = shape; out = np.zeros(shape, np.float32); amp = 1; tot = 0
    for o in range(octaves):
        s = scale / 2 ** o; gh, gw = max(1, round(h / s)), max(1, round(w / s))
        g = r.uniform(-1, 1, (gh, gw)).astype(np.float32)
        out += amp * ndimage.zoom(g, (h / gh, w / gw), order=3, mode='grid-wrap', grid_mode=True)[:h, :w]; tot += amp; amp *= 0.5
    return out / tot * 1.8


_fonts = {}
def font(px, bold=True):
    k = (int(px), bold)
    if k not in _fonts:
        c = glob.glob('/usr/share/fonts/**/LiberationSans%s.ttf' % ('-Bold' if bold else '-Regular'), recursive=True) + glob.glob('/usr/share/fonts/**/DejaVuSans%s.ttf' % ('-Bold' if bold else ''), recursive=True)
        _fonts[k] = ImageFont.truetype(c[0], int(px)) if c else ImageFont.load_default(int(px))
    return _fonts[k]


class Sheet:
    """w, h in pixels; mm = millimetres per pixel. Coordinates in pixels, y down."""
    def __init__(s, w, h, mm=1.5, col='#808080', rough=0.5, metal=0.0, seed=1, wrap=False):
        s.w, s.h, s.mm, s.wrap = w, h, mm, wrap; s.r = np.random.default_rng(seed); s.seed = seed
        s.H = np.zeros((h, w), np.float32); s.C = np.empty((h, w, 3), np.float32); s.C[:] = rgb(col)
        s.R = np.full((h, w), rough, np.float32); s.M = np.full((h, w), metal, np.float32); s.E = np.zeros((h, w), np.float32)

    # ---- regions
    def win(s, x0, y0, x1, y1, pad=2):
        a, b, c, d = max(0, int(x0) - pad), max(0, int(y0) - pad), min(s.w, int(np.ceil(x1)) + pad), min(s.h, int(np.ceil(y1)) + pad)
        Y, X = np.mgrid[b:d, a:c].astype(np.float32); return (slice(b, d), slice(a, c)), X + 0.5, Y + 0.5

    def sd_rect(s, x, y, w, h, r=0, pad=2):
        sl, X, Y = s.win(x, y, x + w, y + h, pad)
        qx, qy = np.abs(X - x - w / 2) - w / 2 + r, np.abs(Y - y - h / 2) - h / 2 + r
        return sl, np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0) - r

    def sd_circ(s, x, y, r, pad=2):
        sl, X, Y = s.win(x - r, y - r, x + r, y + r, pad); return sl, np.hypot(X - x, Y - y) - r

    def sd_line(s, pts, r, pad=2):
        P = np.array(pts, np.float32); sl, X, Y = s.win(*P.min(0) - r, *P.max(0) + r, pad); d = np.full(X.shape, 1e9, np.float32)
        for (ax, ay), (bx, by) in zip(P[:-1], P[1:]):
            ex, ey = bx - ax, by - ay; t = np.clip(((X - ax) * ex + (Y - ay) * ey) / max(ex * ex + ey * ey, 1e-6), 0, 1)
            d = np.minimum(d, np.hypot(X - ax - ex * t, Y - ay - ey * t))
        return sl, d - r

    def sd_poly(s, pts, pad=2):
        P = np.array(pts, np.float32); sl, X, Y = s.win(*P.min(0), *P.max(0), pad)
        _, d = s.sd_line(list(pts) + [pts[0]], 0, pad); inside = np.zeros(X.shape, bool)
        for (ax, ay), (bx, by) in zip(P, np.roll(P, -1, 0)):
            if ay != by: inside ^= ((ay > Y) != (by > Y)) & (X < (bx - ax) * (Y - ay) / (by - ay) + ax)
        return sl, np.where(inside, -d, d)

    # ---- operations on a shape (sl, d)
    def paint(s, sh, col=None, rough=None, metal=None, emit=None, a=1.0):
        sl, d = sh; m = np.clip(0.5 - d, 0, 1) * a
        if col is not None: s.C[sl] += (rgb(col) - s.C[sl]) * m[..., None]
        for arr, v in ((s.R, rough), (s.M, metal), (s.E, emit)):
            if v is not None: arr[sl] += (v - arr[sl]) * m

    def lift(s, sh, z, bev=3, mode='add', round_=True, **k):
        """Raise (or sink, z<0) a shape by z mm with a bevel of `bev` pixels."""
        sl, d = sh; t = np.clip(-d / max(bev, 0.5), 0, 1); t = np.sqrt(1 - (1 - t) ** 2) if round_ else t
        if mode == 'add': s.H[sl] += z * t
        elif mode == 'max': s.H[sl] = np.maximum(s.H[sl], np.where(d < 0, z * t, -1e9))
        elif mode == 'set': s.H[sl] += (z - s.H[sl]) * t
        if k: s.paint(sh, **k)

    def dome(s, sh, z, r, **k):
        sl, d = sh; t = np.clip(-d / r, 0, 1); s.H[sl] += z * np.sqrt(1 - (1 - t) ** 2)
        if k: s.paint(sh, **k)

    def groove(s, sh, z=3, w=2):
        sl, d = sh; s.H[sl] -= z * ss(w, 0, np.abs(d))

    def text(s, x, y, msg, px, col='#222222', a=0.9, anchor='la', bold=True, z=0, rot=0, emit=None):
        f = font(px, bold); l, t, r, b = f.getbbox(msg); W, H = r - l + 8, b - t + 8
        im = Image.new('L', (W, H)); ImageDraw.Draw(im).text((4 - l, 4 - t), msg, 255, f)
        if rot: im = im.rotate(rot, expand=True)
        m = np.asarray(im, np.float32) / 255; H, W = m.shape
        x0 = int(x - (W / 2 if anchor[0] == 'm' else W if anchor[0] == 'r' else 0)); y0 = int(y - (H / 2 if anchor[1] == 'm' else 0))
        s.stamp(x0, y0, m, col, a, z, emit)

    def stamp(s, x0, y0, m, col, a=1.0, z=0, emit=None):
        x0, y0 = int(x0), int(y0); H, W = m.shape; ax, ay = max(0, -x0), max(0, -y0); bx, by = min(W, s.w - x0), min(H, s.h - y0)
        if bx <= ax or by <= ay: return
        m = m[ay:by, ax:bx]; sl = (slice(y0 + ay, y0 + by), slice(x0 + ax, x0 + bx))
        s.C[sl] += (rgb(col) - s.C[sl]) * (m * a)[..., None]
        if z: s.H[sl] += z * m
        if emit is not None: s.E[sl] = np.maximum(s.E[sl], m * emit)

    # ---- fittings
    def screw(s, x, y, r=5, col='#9a9ea2'):
        sh = s.sd_circ(x, y, r); s.groove(s.sd_circ(x, y, r + 1.5, 4), 1.5, 1.5)
        s.dome(sh, 1.5, r, col=col, rough=0.35, metal=0.9)
        a = s.r.uniform(0, 3.14); c, n = np.cos(a) * r * 0.7, np.sin(a) * r * 0.7
        s.lift(s.sd_line([(x - c, y - n), (x + c, y + n)], max(0.8, r * 0.18)), -1.2, 1, col='#3a3c40')

    def screws(s, x, y, w, h, inset=12, r=4, step=None):
        nx = max(1, round((w - 2 * inset) / step)) if step else 1; ny = max(1, round((h - 2 * inset) / step)) if step else 1
        for i in range(nx + 1):
            for j in range(ny + 1):
                if 0 < i < nx and 0 < j < ny: continue
                s.screw(x + inset + i * (w - 2 * inset) / nx, y + inset + j * (h - 2 * inset) / ny, r)

    def plate(s, x, y, w, h, col, z=6, r=8, bev=5, gap=3, rough=0.45, metal=0.0):
        s.lift(s.sd_rect(x - gap, y - gap, w + 2 * gap, h + 2 * gap, r + gap), -4, 2, col='#26282b', rough=0.7, metal=0)
        s.lift(s.sd_rect(x, y, w, h, r), z + 4, bev, col=col, rough=rough, metal=metal)

    def louvres(s, x, y, w, h, n=8, col='#55595e', vertical=False):
        s.lift(s.sd_rect(x, y, w, h, 4), -10, 3, col='#141518', rough=0.8, metal=0)
        p = (w if vertical else h) / n
        for i in range(n):
            sl, X, Y = s.win(x, y + i * p, x + w, y + (i + 1) * p, 0) if not vertical else s.win(x + i * p, y, x + (i + 1) * p, y + h, 0)
            t = ((X - x - i * p) if vertical else (Y - y - i * p)) / p; on = (t > 0.1) & (t < 0.85)
            s.H[sl] += np.where(on, 3 + 6 * t, 0); s.C[sl][on] = rgb(col); s.R[sl][on] = 0.5; s.M[sl][on] = 0.4

    def grille(s, x, y, w, h, p=10, col='#6a6e74'):
        s.lift(s.sd_rect(x, y, w, h, 4), -4, 2, col=col, rough=0.45, metal=0.6)
        sl, X, Y = s.win(x + 4, y + 4, x + w - 4, y + h - 4, 0)
        row = np.floor((Y - y) / p); u = ((X - x + (row % 2) * p / 2) % p) - p / 2; v = ((Y - y) % p) - p / 2
        d = np.hypot(u, v) - p * 0.3; m = np.clip(0.5 - d, 0, 1)
        s.H[sl] -= 6 * m; s.C[sl] += (rgb('#101113') - s.C[sl]) * m[..., None]; s.M[sl] *= 1 - m

    def label(s, x, y, w, msg, col='#e8e6dc', ink='#1c1c1c', px=13, bar=None):
        h = px + 12; s.lift(s.sd_rect(x, y, w, h, 2), 0.4, 1, col=col, rough=0.6, metal=0)
        if bar: s.paint(s.sd_rect(x, y, 8, h, 1), bar)
        s.text(x + w / 2 + (4 if bar else 0), y + h / 2, msg, px, ink, anchor='mm')

    def hazard(s, x, y, w, h, a='#d8a818', b='#1e1e1e', p=24):
        sl, X, Y = s.win(x, y, x + w, y + h, 0); m = ss(0.45, 0.55, np.abs(((X + Y) / p) % 1 - 0.5) * 2)
        s.C[sl] = rgb(a) * (1 - m[..., None]) + rgb(b) * m[..., None]; s.R[sl] = 0.55; s.M[sl] = 0

    def led(s, x, y, col, r=4):
        s.lift(s.sd_circ(x, y, r + 3), 1, 1.5, col='#1a1b1d', rough=0.4, metal=0.3); s.dome(s.sd_circ(x, y, r), 2, r, col=col, rough=0.2, metal=0, emit=1.0)

    def knob(s, x, y, r=12, col='#2a2c30'):
        s.lift(s.sd_circ(x, y, r + 4), 1.5, 2, col='#8a8e94', rough=0.35, metal=0.9)
        s.lift(s.sd_circ(x, y, r), 10, 3, col=col, rough=0.5, metal=0)
        a = s.r.uniform(-2.5, 0.5); s.paint(s.sd_line([(x, y), (x + np.cos(a) * r * 0.8, y + np.sin(a) * r * 0.8)], 1.3), '#e8e8e8')

    def toggle(s, x, y, guard=None):
        if guard: s.lift(s.sd_rect(x - 11, y - 18, 22, 36, 3), 8, 3, col=guard, rough=0.4, metal=0)
        s.lift(s.sd_circ(x, y, 8), 2, 2, col='#a0a4a8', rough=0.3, metal=1)
        d = -1 if s.r.random() < 0.6 else 1; s.dome(s.sd_line([(x, y), (x, y + d * 12)], 3.5), 10, 3.5, col='#c8ccd0', rough=0.25, metal=1)

    def button(s, x, y, w, h, col, lit=0.0):
        s.lift(s.sd_rect(x - 3, y - 3, w + 6, h + 6, 4), 1, 2, col='#18191c', rough=0.5, metal=0)
        s.lift(s.sd_rect(x, y, w, h, 3), 5, 3, col=col, rough=0.3, metal=0, emit=lit)

    def cable(s, pts, r=6, col='#202226', z=None, rough=0.55, metal=0.0):
        s.dome(s.sd_line(pts, r), z if z is not None else r * s.mm, r, col=col, rough=rough, metal=metal)

    def quilt(s, x, y, w, h, nx, ny, col, z=14):
        sl, X, Y = s.win(x, y, x + w, y + h, 0); u = (X - x) / w * nx; v = (Y - y) / h * ny
        fu, fv = u % 1, v % 1; e = np.minimum(np.minimum(fu, 1 - fu) * w / nx, np.minimum(fv, 1 - fv) * h / ny)
        t = np.clip(e / (min(w / nx, h / ny) * 0.5), 0, 1); s.H[sl] += z * np.sqrt(t) * (0.95 + 0.12 * fnoise(t.shape, 60, s.seed + int(x)))
        s.C[sl] = rgb(col) * (0.92 + 0.08 * t)[..., None]; s.R[sl] = 0.9; s.M[sl] = 0
        st = (np.abs(e - 6) < 1) & (((X + Y) // 5) % 2 == 0); s.C[sl][st] *= 0.8

    # ---- finishing
    def grain(s, amt=0.03, rough=0.06, bump=0.15, scale=80):
        n = fnoise((s.h, s.w), scale, s.seed + 11); f = fnoise((s.h, s.w), 6, s.seed + 12, 2)
        s.C *= (1 + amt * n + amt * 0.5 * f)[..., None]; s.R += rough * n + rough * 0.5 * f; s.H += bump * f

    def cavity(s):
        mode = 'wrap' if s.wrap else 'nearest'; k = 1 / s.mm
        a = np.maximum(ndimage.gaussian_filter(s.H, 6 * k, mode=mode) - s.H, 0); b = np.maximum(ndimage.gaussian_filter(s.H, 30 * k, mode=mode) - s.H, 0)
        return np.clip(1 - a * 0.09 - b * 0.035, 0.25, 1)

    def wear(s, amt=0.5, dirt=0.4, bare='#a8aaac'):
        mode = 'wrap' if s.wrap else 'nearest'
        edge = np.clip((s.H - ndimage.gaussian_filter(s.H, 4 / s.mm * 1.5, mode=mode)) / 2.5, 0, 1)
        n = fnoise((s.h, s.w), 40, s.seed + 21, 4); w = ss(0.35, 0.6, edge * (0.6 + n) * amt * 1.6) * (1 - s.E)
        s.C += (rgb(bare) - s.C) * (w * 0.7)[..., None]; s.M += (0.9 - s.M) * w * 0.7; s.R += (0.35 - s.R) * w * 0.7
        cav = 1 - s.cavity(); g = np.clip(cav * 1.5 + 0.3 * fnoise((s.h, s.w), 120, s.seed + 22), 0, 1) * dirt * (1 - s.E)
        s.C *= 1 - g[..., None] * np.array([0.4, 0.45, 0.5], np.float32); s.R += g * 0.2

    def paste(s, o, x, y):
        sl = (slice(y, y + o.h), slice(x, x + o.w))
        for a in 'HCRME': getattr(s, a)[sl] = getattr(o, a)

    def save(s, name, depth, q=84, ao=0.8, half=True, preview=None):
        """depth: millimetres spanned by the height map."""
        mode = 'wrap' if s.wrap else 'nearest'
        H = ndimage.gaussian_filter(s.H, 0.7, mode=mode)
        gy, gx = np.gradient(np.pad(H, 1, mode='wrap' if s.wrap else 'edge')); gx, gy = gx[1:-1, 1:-1] / s.mm, gy[1:-1, 1:-1] / s.mm
        n = np.dstack([-gx, gy, np.ones_like(gx)]); n /= np.linalg.norm(n, axis=2, keepdims=True)
        occ = 1 - (1 - s.cavity()) * ao * (1 - s.E)
        C = np.clip(s.C * occ[..., None] ** 0.6, 0, 1)
        u8 = lambda a: (np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)
        top = np.percentile(H, 99.9); hh = np.clip(1 + (H - top) / depth, 0, 1)
        Image.fromarray(u8(C)).save(f'{OUT}/t_{name}.webp', quality=q, method=6)
        Image.fromarray(u8(np.dstack([n[..., 0] * 0.5 + 0.5, n[..., 1] * 0.5 + 0.5, np.clip(s.R, 0.05, 1)]))).save(f'{OUT}/n_{name}.webp', quality=q, method=6)
        hm = Image.fromarray(u8(np.dstack([ndimage.gaussian_filter(hh, 1.0, mode=mode), s.M, s.E])))
        if half: hm = hm.resize((s.w // 2, s.h // 2), Image.LANCZOS)
        hm.save(f'{OUT}/h_{name}.webp', quality=88, method=6)
        if preview:
            L = np.array([-0.5, 0.6, 0.62]); d = np.clip((n * L).sum(2), 0, 1)
            Image.fromarray(u8(C * (0.3 + 0.9 * d)[..., None])).save(preview, quality=88)
        print(name, ' '.join(f'{p} {os.path.getsize(f"{OUT}/{p}_{name}.webp") // 1000}K' for p in 'tnh'))
