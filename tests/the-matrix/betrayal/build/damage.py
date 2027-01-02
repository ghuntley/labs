"""Craters torn in walls during fights (view/wreck.js), composed from scanned plaster, timber and mortar.
Three columns (plaster, panelling, tile). The first two rows hold craters, the third a scatter of single rounds. `sh build.sh damage`."""
from texlib import *
import texlib

N = 384
y, x = grid(N); u = x * 2 - 1; v = y * 2 - 1
rad = np.hypot(u, v); ang = np.arctan2(v, u)


def crop(src, seed, m='diff', k=0.6):
    a = arr(scan(src, m), 1024); r = np.random.default_rng(seed); s = int(1024 * k)
    i, j = r.integers(0, 1024 - s, 2)
    return fit(a[i:i + s, j:j + s], (N, N))


def layer(src, seed, k=0.6, rot=0):
    c, n, d = crop(src, seed, 'diff', k), crop(src, seed, 'nor', k)[..., :2] * 2 - 1, crop(src, seed, 'disp', k)[..., 0]
    if rot: c, d, n = np.rot90(c), np.rot90(d), np.rot90(n)[..., ::-1] * [-1, 1]
    n = n - n.mean((0, 1)); n = n * min(6, max(1, 0.22 / max(n.std(), 1e-3)))
    return np.ascontiguousarray(c), np.ascontiguousarray(n), span(d)


def cracks(seed, n, length, width, holes=0):
    """Branching cracks (1) and stray bullet holes (core 1, rim 0.5)."""
    r = random.Random(seed); im, d = canvas(N, N, 0, 'L'); s = N / 256
    def walk(px, py, a, l, w):
        for i in range(int(l)):
            a += (r.random() - 0.5) * 0.9; nx, ny = px + math.cos(a) * 6 * s, py + math.sin(a) * 6 * s
            d.line([px, py, nx, ny], fill=255, width=max(1, round(w * s * (1 - i / l))))
            px, py = nx, ny
            if w > 1.5 and r.random() < 0.12: walk(px, py, a + r.choice((-0.8, 0.8)), l * 0.5, w * 0.6)
    for i in range(n):
        a = (i + r.random() * 0.8) / n * math.tau; walk(N / 2 + math.cos(a) * 40 * s, N / 2 + math.sin(a) * 40 * s, a, length * r.uniform(0.6, 1.2), width)
    im2, d2 = canvas(N, N, 0, 'L')
    for i in range(holes):
        a, q, R = r.random() * math.tau, r.uniform(70, 108) * s, r.uniform(2, 4) * s; px, py = N / 2 + math.cos(a) * q, N / 2 + math.sin(a) * q
        pts = [(px + math.cos(t) * R * r.uniform(1.2, 2.2), py + math.sin(t) * R * r.uniform(1.2, 2.2)) for t in np.linspace(0, math.tau, 9)[:-1]]
        d2.polygon(pts, fill=128); d2.ellipse([px - R, py - R, px + R, py + R], fill=255)
    f = lambda i: np.asarray(i.filter(ImageFilter.GaussianBlur(0.7)), np.float32) / 255
    return f(im), f(im2)


def shape(seed, rough):
    r = np.random.default_rng(seed); p = r.random(4) * 6
    k = 1 + 0.16 * np.sin(ang * 2 + p[0]) + 0.12 * np.sin(ang * 3 + p[1]) + 0.07 * np.sin(ang * 5 + p[3]) + 0.05 * np.sin(ang * 11 + p[2])
    # Several blows merged into one ragged wound.
    d = rad / k
    for _ in range(3):
        a, q, s = r.random() * 6.3, r.uniform(0.25, 0.42), r.uniform(0.35, 0.55)
        d = np.minimum(d, np.hypot(u - math.cos(a) * q, v - math.sin(a) * q) / s)
    return d + (noise(N, 6, seed, 5) - 0.5) * 0.35 + (rough - 0.5) * 0.2


def laths(seed, pitch=0.09):
    """Strips of lath across the cell, snapped near the middle."""
    c, n, d = layer('rough_wood', seed, 0.5, rot=1)
    r = np.random.default_rng(seed); t = (v + 1 + 0.02 * (noise(N, 6, seed + 7, 2) - 0.5)) / pitch; i = t.astype(int); f = t % 1; b = r.random((40, 4))[i]
    jag = (noise(N, 90, seed + 1, 2, fx=5) - 0.5) * 0.5
    gap = np.abs(u - (b[..., 0] - 0.5) * 0.3) + jag < (b[..., 1] ** 1.5 * 0.34) * np.clip(1.3 - np.abs(v) * 2.6, 0, 1)
    on = ((f < 0.74 + 0.12 * b[..., 3]) & ~gap).astype(np.float32)
    col = grade(c, sat=0.55, mean=0.3, con=1.3, tint=(1, 0.9, 0.78)) * (0.65 + 0.6 * b[..., 2:3])
    # keys of plaster still clinging between the strips
    k = ss(0.55, 0.62, noise(N, 14, seed + 5, 4)) * (1 - gap)
    col = mix(col, np.array([0.5, 0.48, 0.43], np.float32) * (0.7 + 0.5 * d[..., None]), k); on = np.maximum(on, k)
    return col, n, on, d


def finish(col, h, n, a):
    """Fold the crater's own depth into shading and relief."""
    ao = cavity(h, 2.2); col = col * ao[..., None] * (0.9 + 0.12 * v)[..., None]
    big = normal(blur(h, 1.5), 14)[..., :2] * 2 - 1
    return col, unit(big + n * 0.8), a * (1 - ss(0.88, 0.98, rad)), ao


def plaster(seed):
    c, n, d = layer('cracked_concrete_wall', seed, 0.5)
    c2, n2, d2 = layer('rubble', seed + 1, 0.35)
    c = grade(c, sat=0.4, mean=0.62, con=1.3, tint=(1, 0.97, 0.9)); c2 = grade(c2, sat=0.5, mean=0.58, con=1.4, tint=(1, 0.96, 0.88))
    q = shape(seed, d); rim, mid, core = 0.58, 0.48, 0.36
    outer = ss(rim + 0.01, rim - 0.01, q); inner = ss(mid + 0.03, mid - 0.03, q + (d2 - 0.5) * 0.2 + (noise(N, 9, seed + 8, 3) - 0.5) * 0.2); hole = ss(core + 0.015, core - 0.015, q)
    lc, ln, on, ld = laths(seed + 2)
    col = mix(c, c2, inner); nn = mix(n, n2, inner)
    col = mix(col, lc * on[..., None] + 0.03, hole); nn = mix(nn, ln * on[..., None], hole)
    h = 1 - 0.25 * outer - 0.25 * inner - 0.5 * hole * (1 - 0.5 * on) + (d - 0.5) * 0.1 * outer
    cr, bh = cracks(seed, 10, 13, 2.6, 6)
    dust = (1 - ss(rim, rim + 0.28, q)) * ss(0.3, 0.8, noise(N, 12, seed + 3, 4)) * 0.5
    a = np.maximum(outer, dust)
    out = 1 - outer; ring = ss(0.2, 0.45, bh) * out; pit = np.maximum(ss(0.6, 0.9, bh), cr * 0.9) * out
    col = mix(col, c, ring); col = mix(col, np.array([0.06, 0.05, 0.04], np.float32), pit); a = np.maximum(a, np.maximum(ring, pit * 0.9))
    return finish(col, h - pit * 0.3 - ring * 0.1, nn, a)


def wood(seed):
    c, n, d = layer('rough_wood', seed, 0.5)
    c = grade(c, sat=0.8, mean=0.58, con=1.2, tint=(1.05, 0.95, 0.8))
    r = np.random.default_rng(seed); lanes = 26; t = (u + 1 + 0.06 * (noise(N, 4, seed, 3) - 0.5)) / 2 * lanes; i = np.clip(t.astype(int), 0, lanes); f = t % 1; b = r.random((lanes + 1, 4))[i]
    # Torn along the grain: an upright gash fraying into fibres.
    fib = noise(N, 3, seed + 1, 4, fx=48) - 0.5; fib2 = noise(N, 8, seed + 2, 3, fx=90) - 0.5
    q = np.hypot(u * 1.15, v * 0.9) + fib * 0.6 + fib2 * 0.2 + (noise(N, 4, seed + 3, 3) - 0.5) * 0.3
    spike = ss(0.47, 0.45, q); hole = ss(0.01, -0.01, q - 0.24 + fib2 * 0.2)
    _, bh = cracks(seed, 0, 0, 0, 10)
    ring = ss(0.2, 0.45, bh); pit = ss(0.6, 0.9, bh)
    m = np.maximum(spike, ring); hole = np.maximum(hole, pit * (1 - spike))
    col = c * (0.85 + 0.3 * b[..., 2:3]) * (1 - 0.3 * ss(0.5, 0.25, q))[..., None]; col = mix(col, np.array([0.04, 0.03, 0.025], np.float32), hole)
    h = 1 - 0.3 * m + 0.15 * b[..., 2] * m - 0.6 * hole
    return finish(col, h, n, blur(np.maximum(m, hole), 0.6))


def tile(seed):
    """Glazed tiles knocked out along their joints, with chipped edges and crazed neighbours."""
    c, n, d = layer('cracked_concrete_wall', seed, 0.6)
    c2, n2, d2 = layer('rubble', seed + 1, 0.4)
    c = grade(c, sat=0.35, mean=0.4, con=1.3, tint=(1, 0.98, 0.9)); c2 = grade(c2, sat=0.4, mean=0.5, con=1.3)
    r = np.random.default_rng(seed); q = shape(seed, d)
    T = 0.4; tu, tv = (u + 1) / T, (v + 1) / T; i, j = tu.astype(int), tv.astype(int); fu, fv = tu % 1, tv % 1
    b = r.random((6, 6, 3))[j, i]; cq = np.hypot((i + 0.5) * T - 1, (j + 0.5) * T - 1)
    out = (cq + (b[..., 0] - 0.5) * 0.4 < 0.52).astype(np.float32)
    # fragments left clinging in the corners of knocked-out tiles, and bites taken from those around
    jag = (noise(N, 10, seed + 4, 4) - 0.5) * 0.5
    corner = np.hypot(np.where(b[..., 1] > 0.5, fu, 1 - fu), np.where(b[..., 2] > 0.5, fv, 1 - fv))
    gone = np.where(out > 0, (corner + jag > 0.25 + 0.5 * b[..., 1] * (cq > 0.3)).astype(np.float32), ((q < 0.62) & (corner + jag < 0.55)).astype(np.float32))
    gone = np.maximum(gone, (q < 0.3).astype(np.float32)) * (rad < 0.85)
    lc, ln, on, ld = laths(seed + 3, 0.13); deep = ss(0.3, 0.27, q + jag * 0.3)
    k2 = ss(0.45, 0.55, noise(N, 8, seed + 6, 4))
    col = mix(c, c2, k2); nn = mix(n, n2, k2)
    # combed mortar ridges
    ridge = 0.5 + 0.5 * np.sin((u + v * 0.3) * 90); col = col * (0.85 + 0.2 * ridge)[..., None]
    col = mix(col, lc * on[..., None] + 0.03, deep); nn = mix(nn, ln * on[..., None], deep)
    edge = np.clip(blur(gone, 3) * 2.2, 0, 1) * (1 - gone); chip = ss(0.25, 0.4, edge + jag * 0.6)
    cr, _ = cracks(seed, 14, 12, 2.4)
    k = cr * (1 - gone)
    col = mix(col, np.array([0.82, 0.8, 0.72], np.float32) * (0.8 + 0.3 * d[..., None]), chip)
    col = mix(col, np.array([0.08, 0.08, 0.07], np.float32), k)
    dust = (1 - ss(0.5, 0.9, q)) * 0.25 * noise(N, 10, seed, 4)
    h = 1 - 0.45 * gone - 0.15 * chip - 0.5 * deep * (1 - 0.5 * on) + (d - 0.5) * 0.15 * gone + 0.05 * ridge * gone - 0.2 * k
    return finish(col, h, nn, np.maximum.reduce([blur(gone, 0.6), chip, k * 0.85, dust]))


def rounds(kind, seed):
    """A loose scatter of single bullet strikes, each with a spalled rim."""
    r = np.random.default_rng(seed)
    src = {'plaster': 'cracked_concrete_wall', 'wood': 'rough_wood', 'tile': 'cracked_concrete_wall'}[kind]
    c, n, d = layer(src, seed, 0.5)
    c = grade(c, sat=0.8, mean=0.6, con=1.2, tint=(1.05, 0.95, 0.8)) if kind == 'wood' else grade(c, sat=0.3, mean=0.72 if kind == 'tile' else 0.62, con=1.2, tint=(1, 0.98, 0.92))
    fib = noise(N, 4, seed + 1, 3, fx=60) - 0.5; jag = noise(N, 24, seed + 2, 4) - 0.5
    rim = np.zeros((N, N), np.float32); pit = rim.copy(); dust = rim.copy()
    im, dr = canvas(N, N, 0, 'L')
    for i in range(7):
        a, q = r.random() * 6.3, 0.62 * math.sqrt(r.random()); cx, cy = math.cos(a) * q * 1.2, math.sin(a) * q * 0.8
        R = r.uniform(0.07, 0.16); du, dv = u - cx, v - cy
        if kind == 'wood': e = np.hypot(du * 1.5, dv * 0.6) / R + fib * 1.6
        else: e = np.hypot(du, dv) / R + jag * 1.1 + (d - 0.5) * 0.4
        rim = np.maximum(rim, ss(1.05, 0.95, e)); pit = np.maximum(pit, ss(0.42, 0.32, np.hypot(du, dv) / R + jag * 0.3))
        dust = np.maximum(dust, (1 - ss(1, 2.4, e)) * 0.35)
        if kind != 'wood':
            px, py = (cx + 1) / 2 * N, (cy + 1) / 2 * N
            for _ in range(5):
                t = r.random() * 6.3; x0, y0 = px, py
                for _ in range(int(r.integers(4, 9))):
                    t += r.uniform(-0.4, 0.4); x1, y1 = x0 + math.cos(t) * 7, y0 + math.sin(t) * 7; dr.line([x0, y0, x1, y1], fill=255, width=2); x0, y0 = x1, y1
    cr = np.asarray(im.filter(ImageFilter.GaussianBlur(0.6)), np.float32) / 255 * (1 - rim)
    dust = dust * ss(0.3, 0.8, noise(N, 12, seed + 3, 4))
    col = mix(c, np.array([0.05, 0.045, 0.04], np.float32), np.maximum(pit, cr))
    h = 1 - 0.35 * rim - 0.6 * pit - 0.2 * cr + (d - 0.5) * 0.1 * rim
    return finish(col, h, n, np.maximum.reduce([rim, pit, cr * 0.85, dust]))


C_, N_, A_, O_ = [], [], [], []
for row in range(3):
    cells_ = [f(100 + row * 17 + i * 5) for i, f in enumerate((plaster, wood, tile))] if row < 2 else [rounds(k, 300 + i) for i, k in enumerate(('plaster', 'wood', 'tile'))]
    for L, i in ((C_, 0), (N_, 1), (A_, 2), (O_, 3)): L.append(np.concatenate([c[i] for c in cells_], 1))
col, nrm, a, ao = (np.concatenate(L, 0) for L in (C_, N_, A_, O_))
write('damage', np.clip(col, 0, 1), nrm=nrm, alpha=np.clip(a, 0, 1), rough=0.9, ao=ao, npx=576, opx=192, q=60)
if __name__ == '__main__': texlib.done('damage')
