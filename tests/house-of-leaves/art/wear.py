# The marks time leaves on surfaces.
#   assets/m/grime.webp   tileable masks: R smudges and handling, G scratches, B chips and pitting
#   assets/m/streaks.webp tileable masks: R rain streaks, G broad mottling, B fine speckle
#   assets/m/decals.webp  sixteen decals, four across and four down, in the order of DECALS in js/gfx/dress.js
#   python wear.py
import math
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy.ndimage import gaussian_filter, distance_transform_edt, zoom
from fetch import OUT

rng = np.random.default_rng(1952)


def fbm(n, base=4, octaves=5, gain=0.55, stretch=(1, 1)):
    """Tileable fractal noise, zero mean and unit spread."""
    acc = np.zeros((n, n)); amp = 1.0
    fy = np.fft.fftfreq(n)[:, None] * n * stretch[1]; fx = np.fft.fftfreq(n)[None, :] * n * stretch[0]; f = np.hypot(fx, fy)
    for o in range(octaves):
        c = base * 2 ** o
        v = np.real(np.fft.ifft2(np.fft.fft2(rng.standard_normal((n, n))) * np.exp(-((f - c) / (c * 0.6)) ** 2)))
        acc += v / v.std() * amp; amp *= gain
    return (acc / acc.std()).astype(np.float32)


def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def u8(a): return (np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)
def save(a, name, q=80): Image.fromarray(u8(a)).save(f'{OUT}/m/{name}.webp', quality=q, method=6)


def wrapped(n, draw, ss_=2):
    """Draw on a canvas that wraps at its edges."""
    im = Image.new('L', (n * ss_, n * ss_), 0); d = ImageDraw.Draw(im)
    for ox in (-1, 0, 1):
        for oy in (-1, 0, 1): draw(d, ox * n * ss_, oy * n * ss_, ss_)
    return np.asarray(im.resize((n, n), Image.LANCZOS), np.float32) / 255


# ------------------------------------------------------------------ masks
def grime(n=512):
    # smudges: soft wipes dragged in arcs, over a cloudy film
    wipes = [(rng.uniform(0, n), rng.uniform(0, n), rng.uniform(30, 120), rng.uniform(0, 360), rng.uniform(20, 70), rng.uniform(6, 22), int(rng.uniform(60, 200))) for _ in range(46)]
    def wipe(d, ox, oy, s):
        for x, y, r, a, span, w, v in wipes: d.arc([(x - r) * s + ox, (y - r) * s + oy, (x + r) * s + ox, (y + r) * s + oy], a, a + span, fill=v, width=int(w * s))
    sm = gaussian_filter(wrapped(n, wipe), 5, mode='wrap')
    smudge = np.clip(0.42 + 0.16 * fbm(n, 3) + 0.9 * sm * (0.6 + 0.4 * fbm(n, 12, 3)), 0, 1)

    # scratches: clusters of fine lines sharing a direction, and a few long gouges
    lines = []
    for _ in range(26):
        cx, cy, a0 = rng.uniform(0, n), rng.uniform(0, n), rng.uniform(0, math.pi)
        for _ in range(rng.integers(3, 12)):
            a = a0 + rng.normal(0, 0.12); L = rng.uniform(8, 60); x, y = cx + rng.normal(0, 14), cy + rng.normal(0, 14)
            lines.append((x, y, x + math.cos(a) * L, y + math.sin(a) * L, int(rng.uniform(70, 230)), 1))
    for _ in range(40):
        a = rng.uniform(0, math.pi); L = rng.uniform(30, 140); x, y = rng.uniform(0, n, 2)
        lines.append((x, y, x + math.cos(a) * L, y + math.sin(a) * L, int(rng.uniform(90, 255)), 2 if rng.random() < 0.2 else 1))
    def scratch(d, ox, oy, s):
        for x0, y0, x1, y1, v, w in lines: d.line([x0 * s + ox, y0 * s + oy, x1 * s + ox, y1 * s + oy], fill=v, width=w * s // 1 + 1)
    scr = np.clip(wrapped(n, scratch) * 1.3, 0, 1)

    # chips: a ragged field whose values are spread evenly, so that a threshold eats in steadily
    f = fbm(n, 6, 5, 0.7) + 0.5 * fbm(n, 24, 3)
    chips = (f.ravel().argsort().argsort().reshape(n, n) / (n * n)).astype(np.float32)
    save(np.dstack([smudge, scr, chips]), 'grime', 82)


def streaks(n=512):
    # rain running down a wall: narrow columns that start and fade
    col = fbm(n, 20, 3, 0.5, (1, 14)); wide = fbm(n, 5, 3, 0.5, (1, 5))
    st = np.clip(0.5 + 0.22 * col + 0.16 * wide, 0, 1)
    mottle = np.clip(0.5 + 0.2 * fbm(n, 4, 6, 0.6), 0, 1)
    speck = np.clip(0.5 + 0.2 * fbm(n, 40, 3, 0.8), 0, 1)
    save(np.dstack([st, mottle, speck]), 'streaks', 80)


# ------------------------------------------------------------------ decals
N = 384
yy, xx = (np.mgrid[0:N, 0:N].astype(np.float32) + 0.5) / N * 2 - 1
rr = np.hypot(xx, yy)


def nz(base=4, o=5, g=0.55, st=(1, 1)): return fbm(N, base, o, g, st)
def canvas(): im = Image.new('L', (N * 2, N * 2), 0); return im, ImageDraw.Draw(im)
def arr(im, blur=0): return np.asarray((im.filter(ImageFilter.GaussianBlur(blur)) if blur else im).resize((N, N), Image.LANCZOS), np.float32) / 255
def edge(m=0.08): return ss(1.0, 1.0 - m, np.maximum(abs(xx), abs(yy)))
def rgba(col, a):
    col = np.broadcast_to(np.asarray(col, np.float32), (N, N, 3)) if np.ndim(col) == 1 else col
    return np.dstack([col, a * edge()])
def tint(c, v): return np.asarray(c, np.float32)[None, None, :] * v[..., None]


def walk(d, x, y, a, L, w, depth=0, wander=0.4, branch=0.08):
    step = 14; a0 = a
    for i in range(int(L / step)):
        a += rng.normal(0, wander) + (a0 - a) * 0.3; nx, ny = x + math.cos(a) * step, y + math.sin(a) * step
        ww = max(3.0, w * (1 - i * step / L * 0.8)); d.line([x, y, nx, ny], fill=255, width=int(round(ww))); d.ellipse([nx - ww / 2, ny - ww / 2, nx + ww / 2, ny + ww / 2], fill=255)
        if depth < 3 and rng.random() < branch: walk(d, nx, ny, a + rng.choice([-1, 1]) * rng.uniform(0.4, 1.1), L * rng.uniform(0.25, 0.5), ww * 0.7, depth + 1, wander, branch)
        x, y = nx, ny


def crack(seed_kind):
    im, d = canvas(); C = N
    if seed_kind == 0: walk(d, C - 60, 50, math.pi / 2 - 0.2, 660, 10, branch=0.14)
    else:
        # one wandering fracture across a slab, forking as it goes
        walk(d, 90, 300, 0.25, 600, 9, wander=0.3, branch=0.16); walk(d, 330, 360, 1.5, 260, 6, 1, 0.3, 0.12)
    c = arr(im, 1); halo = np.clip(gaussian_filter(c, 7) * 3, 0, 1) * (0.6 + 0.4 * nz(10))
    a = np.clip(c * 0.95 + halo * 0.3, 0, 1)
    return rgba(tint((0.07, 0.06, 0.05), 1 + halo * (1 - c) * 2), a)


def leak():
    # water that has run down from above: dark fingers and a tide line
    t = (yy + 1) / 2
    cols = nz(10, 3, 0.5, (1, 30)); side = ss(0.95, 0.2, abs(xx) + 0.2 * nz(4, 3))
    reach = (0.3 + 0.12 * nz(5, 3, 0.5, (1, 40))) * (0.4 + side)
    body = ss(reach, reach - 0.3, t) * side
    fingers = ss(0.2, 1.8, cols) * ss(reach + 0.5 * side, reach - 0.1, t) * side
    tide = np.exp(-((t - reach + 0.1) / 0.03) ** 2) * side * ss(-0.5, 1, nz(6))
    a = np.clip(body * (0.5 + 0.15 * nz(8)) + fingers * 0.4 + tide * 0.25, 0, 0.85) * ss(0, 0.08, t)
    return rgba(tint((0.2, 0.15, 0.09), 0.8 + 0.3 * nz(10)), a)


def damp():
    f = 0.62 - rr + 0.16 * nz(3, 5)
    body = ss(0, 0.3, f); ring = np.exp(-((f - 0.03) / 0.03) ** 2) + 0.6 * np.exp(-((f - 0.2) / 0.025) ** 2)
    ring *= ss(-1, 1, nz(5))
    a = np.clip(body * (0.3 + 0.1 * nz(6, 4)) + ring * 0.35, 0, 0.8)
    return rgba(tint((0.24, 0.17, 0.09), 1 - 0.4 * np.clip(ring, 0, 1)), a)


def scuffs():
    # a few marks dragged along the surface, each starting hard and trailing off, over a faint rubbed haze
    r = np.random.default_rng(41); a = np.zeros((N, N), np.float32)
    streak = nz(24, 3, 0.6, (8, 1)); fine = nz(60, 2, 0.6, (5, 1))
    for cx, cy in ((-0.25, 0.15), (0.3, -0.1), (0.0, 0.35)):
        for _ in range(5):
            x0, y0 = cx + r.normal(0, 0.16), cy + r.normal(0, 0.1); L = r.uniform(0.12, 0.4); w = r.uniform(0.008, 0.03)
            tilt, bend = r.normal(0, 0.12), r.normal(0, 0.5)
            u = (xx - x0) / L; v = yy - y0 - tilt * (xx - x0) - bend * (xx - x0) ** 2
            along = ss(-1, -0.85, u) * ss(1, -0.3, u)
            a = np.maximum(a, np.exp(-(v / (w * (1.2 - 0.5 * (u + 1) / 2))) ** 2) * along * r.uniform(0.35, 1))
    a = a * np.clip(0.75 + 0.35 * streak + 0.2 * fine, 0.1, 1.2)
    haze = ss(0.95, 0.1, np.hypot(xx * 0.9, (yy - 0.1) * 1.6) + 0.15 * nz(4, 3)) * np.clip(0.5 + 0.3 * streak, 0, 1)
    return rgba((0.1, 0.09, 0.08), np.clip(a * 0.55 + haze * 0.16, 0, 0.6) * ss(1, 0.7, rr))


def dirt():
    f = 0.85 - rr + 0.15 * nz(3, 4); g = nz(30, 3, 0.8)
    a = ss(0, 0.7, f) * np.clip(0.6 + 0.18 * nz(6, 4) + 0.15 * g, 0, 1)
    return rgba(tint((0.16, 0.13, 0.1), 0.8 + 0.3 * g), a * 0.75)


def oil():
    f = 0.5 - rr + 0.1 * nz(3, 4); a = ss(0, 0.2, f) * 0.8
    im, d = canvas()
    for _ in range(25):
        x, y = rng.normal(N, 150, 2); r = rng.uniform(3, 16); d.ellipse([x - r, y - r, x + r, y + r], fill=200)
    a = np.maximum(a, arr(im, 2) * 0.8) * ss(1, 0.8, rr)
    sheen = 0.5 + 0.5 * np.sin(f * 30 + nz(4) * 2)
    col = np.dstack([0.03 + 0.03 * sheen, 0.03 + 0.02 * (1 - sheen), 0.035 + 0.04 * sheen * 0.5])
    return rgba(col, a * (0.75 + 0.25 * ss(0, 0.3, f)))


def layer(): im = Image.new('RGBA', (N * 2, N * 2), (0, 0, 0, 0)); return im, ImageDraw.Draw(im)
def done(im):
    a = np.asarray(im.resize((N, N), Image.LANCZOS), np.float32) / 255
    clear = a[..., 3] < 0.1
    if clear.any():
        ix = distance_transform_edt(clear, return_distances=False, return_indices=True); a[..., :3] = a[ix[0], ix[1], :3]
    a[..., 3] *= edge(); return a
def c8(c, k=1.0, a=255): return tuple(int(np.clip(v * k * 255, 0, 255)) for v in c) + (a,)


def leaves():
    im, d = layer(); pal = [(0.55, 0.28, 0.08), (0.62, 0.42, 0.1), (0.4, 0.2, 0.08), (0.45, 0.14, 0.06), (0.36, 0.3, 0.12)]
    for _ in range(46):
        r = abs(rng.normal(0, 0.33)); th = rng.uniform(0, 6.28); x, y = N + math.cos(th) * r * N, N + math.sin(th) * r * N
        if r > 0.8: continue
        L = rng.uniform(26, 48); a = rng.uniform(0, 6.28); c = pal[rng.integers(5)]; k = rng.uniform(0.7, 1.15)
        ca, sa = math.cos(a), math.sin(a); P = lambda u, v: (x + u * ca - v * sa, y + u * sa + v * ca)
        ts = np.linspace(-1, 1, 9); wid = [L * 0.45 * (1 - t * t) ** 0.8 for t in ts]
        d.polygon([P(t * L + 4, w + 4) for t, w in zip(ts, wid)] + [P(t * L + 4, -w + 4) for t, w in zip(ts[::-1], wid[::-1])], fill=(10, 8, 5, 120))
        d.polygon([P(t * L, w) for t, w in zip(ts, wid)], fill=c8(c, k)); d.polygon([P(t * L, -w) for t, w in zip(ts, wid)], fill=c8(c, k * 0.8))
        d.line([P(-L * 1.3, 0), P(L, 0)], fill=c8(c, 0.5), width=2)
    return done(im)


def litter():
    im, d = layer()
    for i in range(16):
        r = abs(rng.normal(0, 0.35)); th = rng.uniform(0, 6.28); x, y = N + math.cos(th) * min(r, 0.75) * N, N + math.sin(th) * min(r, 0.75) * N
        a = rng.uniform(0, 6.28); ca, sa = math.cos(a), math.sin(a); P = lambda u, v: (x + u * ca - v * sa, y + u * sa + v * ca)
        if i % 3 == 0:  # a cigarette end
            d.line([P(-12, 0), P(4, 0)], fill=c8((0.75, 0.5, 0.25)), width=7); d.line([P(4, 0), P(12, 0)], fill=c8((0.8, 0.78, 0.72)), width=7)
        elif i % 3 == 1:  # a torn scrap
            w, h = rng.uniform(18, 40), rng.uniform(14, 30); c = [(0.72, 0.7, 0.64), (0.6, 0.52, 0.4), (0.55, 0.2, 0.15), (0.3, 0.38, 0.5)][rng.integers(4)]
            pts = [(-w, -h), (w * 0.2, -h * 1.1), (w, -h * 0.6), (w * 0.8, h * 0.3), (w, h), (-w * 0.3, h * 0.8), (-w, h)]
            d.polygon([P(u + 4, v + 4) for u, v in pts], fill=(0, 0, 0, 110)); d.polygon([P(u, v) for u, v in pts], fill=c8(c, rng.uniform(0.7, 1)))
            d.polygon([P(u, v) for u, v in pts[:4]], fill=c8(c, 0.62))
        else:
            for _ in range(4):
                u, v, s = rng.normal(0, 30), rng.normal(0, 30), rng.uniform(3, 8); d.ellipse([x + u - s, y + v - s, x + u + s, y + v + s], fill=c8((0.35, 0.32, 0.28), rng.uniform(0.6, 1.3)))
    return done(im)


def moss():
    f = 0.6 - rr + 0.22 * nz(4, 5); g = nz(40, 3, 0.8); clump = nz(14, 3)
    a = ss(0.0, 0.15, f + 0.12 * g) * 0.95
    col = tint((0.16, 0.2, 0.07), np.clip(0.8 + 0.35 * clump + 0.25 * g, 0.3, 1.6))
    return rgba(col, a)


def grate():
    # a cast iron cover set in the road
    r = rr; disc = ss(0.86, 0.84, r); rim = ss(0.74, 0.76, r)
    gx, gy = (xx + yy) * 9, (xx - yy) * 9; studs = ss(0.3, 0.2, np.maximum(abs(gx % 1 - 0.5), abs(gy % 1 - 0.5))) * (r < 0.68)
    ring = np.exp(-((r - 0.7) / 0.012) ** 2) + np.exp(-((r - 0.3) / 0.012) ** 2)
    v = 0.16 + 0.08 * studs * (r > 0.32) + 0.06 * rim - 0.1 * ring + 0.03 * nz(12)
    rust = ss(0.3, 1.5, nz(5)) * 0.6
    col = np.dstack([v * (1 + rust), v * (1 + rust * 0.3), v * (1 - rust * 0.3)])
    gap = np.exp(-((r - 0.87) / 0.02) ** 2)
    return rgba(col * (1 - gap[..., None] * 0.8), np.maximum(disc, gap * 0.9))


def tracks():
    im, d = canvas()
    for i in range(6):
        x = N + (70 if i % 2 else -70) + rng.normal(0, 10); y = 120 + i * 105
        d.ellipse([x - 40, y - 80, x + 40, y + 14], fill=230); d.ellipse([x - 30, y + 24, x + 30, y + 80], fill=230)
        for k in range(6): d.line([x - 40, y - 62 + k * 14, x + 40, y - 62 + k * 14], fill=110, width=5)
    a = arr(im, 2.5) * np.clip(0.75 + 0.3 * nz(12, 4), 0, 1) * (0.35 + 0.65 * (yy + 1) / 2)
    return rgba((0.14, 0.1, 0.07), a * 0.8)


def peel():
    f = 0.55 - np.hypot(xx * 1.1, yy * 0.9) + 0.17 * nz(3, 6, 0.5)
    hole = ss(0.0, 0.015, f); lip = np.exp(-((f + 0.0) / 0.015) ** 2); inner = ss(0.25, 0.27, f + 0.08 * nz(6, 4))
    g = nz(16, 3) * 0.6
    col = tint((0.42, 0.39, 0.34), 0.85 + 0.15 * g) * (1 - 0.35 * inner[..., None])
    shade = gaussian_filter(hole, 3); col = col * (0.55 + 0.45 * np.roll(shade, 5, 0))[..., None]
    col = col * (1 - lip[..., None] * 0.6)
    return rgba(col, np.maximum(hole * 0.95, lip * 0.6))


def rust():
    t = (yy + 1) / 2; cols = nz(12, 3, 0.5, (1, 25)); src = np.exp(-((t - 0.12) / 0.06) ** 2) * ss(0.7, 0.2, abs(xx))
    run = ss(0.2, 1.6, cols) * ss(0.95, 0.1, t + 0.2 * nz(6, 2, 0.5, (1, 20))) * ss(0.1, 0.15, t) * ss(0.8, 0.3, abs(xx))
    a = np.clip(src * (0.7 + 0.3 * nz(10)) + run * 0.7, 0, 0.9)
    return rgba(tint((0.36, 0.15, 0.05), 0.8 + 0.3 * nz(10)), a)


def soot():
    ang = np.arctan2(yy, xx); rays = 0.5 + 0.5 * np.sin(ang * 17 + nz(3) * 2)
    f = 0.85 - rr + 0.1 * nz(3, 4) + 0.12 * rays * rr
    a = ss(0, 0.7, f) ** 1.3 * (0.9 + 0.1 * nz(8, 3))
    return rgba((0.025, 0.022, 0.02), np.clip(a, 0, 0.92))


def claws():
    # four long gouges, as something heavy left them in passing
    im, d = canvas(); im2, d2 = canvas()
    for k in range(4):
        x0, y0 = 190 + k * 95 + rng.normal(0, 6), 90 + abs(k - 1.5) * 50; L = rng.uniform(420, 560)
        pts = [(x0 + 120 * t * t + 30 * t, y0 + L * t) for t in np.linspace(0, 1, 30)]
        for i in range(29):
            t = i / 29; w = 3 + 16 * math.sin(math.pi * min(1, t * 1.1)) ** 0.7
            d.line([pts[i], pts[i + 1]], fill=255, width=int(w)); d2.line([(pts[i][0] + w * 0.7, pts[i][1]), (pts[i + 1][0] + w * 0.7, pts[i + 1][1])], fill=255, width=int(w * 0.5) + 1)
    g = arr(im, 2); lipm = arr(im2, 3) * (1 - g)
    col = tint((0.02, 0.02, 0.022), np.ones_like(g)) + lipm[..., None] * np.array([0.5, 0.5, 0.52])
    return rgba(col, np.clip(g * 0.95 + lipm * 0.5, 0, 1))


DECALS = [lambda: crack(0), lambda: crack(1), leak, damp, scuffs, dirt, oil, leaves, litter, moss, grate, tracks, peel, rust, soot, claws]

if __name__ == '__main__':
    grime(); streaks()
    A = np.zeros((N * 4, N * 4, 4), np.float32)
    for i, f in enumerate(DECALS): A[(i // 4) * N:(i // 4 + 1) * N, (i % 4) * N:(i % 4 + 1) * N] = f()
    Image.fromarray(u8(A), 'RGBA').save(f'{OUT}/m/decals.webp', quality=70, alpha_quality=70, method=6, exact=True)
