# Made surfaces: hull plating, grilles, fabrics and the like.
import numpy as np, math, random, cv2
from common import rnd
from gentex import gen, pnoise, blur, cavity, uv, col, sstep, mix, h2n

def grey(v): return np.repeat(np.asarray(v, np.float32)[..., None], 3, 2)

def bsp(R, x, y, w, h, depth, out, mn=96):
    if depth <= 0 or (w < mn * 2 and h < mn * 2) or (depth < 3 and R.random() < 0.25): out.append((x, y, w, h)); return
    if (w > h and w >= mn * 2) or h < mn * 2:
        k = int(w * R.uniform(0.3, 0.7)) // 16 * 16; k = max(mn, min(w - mn, k)); bsp(R, x, y, k, h, depth - 1, out, mn); bsp(R, x + k, y, w - k, h, depth - 1, out, mn)
    else:
        k = int(h * R.uniform(0.3, 0.7)) // 16 * 16; k = max(mn, min(h - mn, k)); bsp(R, x, y, w, k, depth - 1, out, mn); bsp(R, x, y + k, w, h - k, depth - 1, out, mn)

def plating(seed, S=1024, mn=128, depth=5, greeble=0.6, bolts=True, grime=0.5, base=0.7):
    R = random.Random(seed); H = np.zeros((S, S), np.float32); V = np.full((S, S), base, np.float32); Ro = np.full((S, S), 0.45, np.float32); Mt = np.zeros((S, S), np.float32)
    rects = []; bsp(R, 0, 0, S, S, depth, rects, mn)
    for x, y, w, h in rects:
        g = 3; lv = R.uniform(0.7, 1.0); H[y + g:y + h - g, x + g:x + w - g] = lv; V[y:y + h, x:x + w] = base * R.uniform(0.9, 1.08); Ro[y:y + h, x:x + w] = R.uniform(0.35, 0.55)
        t = R.random(); i = 18; x0, y0, x1, y1 = x + i, y + i, x + w - i, y + h - i
        if x1 - x0 > 40 and y1 - y0 > 40 and t < greeble:
            k = R.random()
            if k < 0.3:  # louvres
                H[y0:y1, x0:x1] = 0.2; V[y0:y1, x0:x1] = base * 0.35
                for yy in range(y0 + 4, y1 - 8, 12): H[yy:yy + 7, x0 + 4:x1 - 4] = np.linspace(0.4, 0.8, 7)[:, None]; V[yy:yy + 7, x0 + 4:x1 - 4] = base * 0.8
            elif k < 0.55:  # inset hatch
                H[y0:y1, x0:x1] = lv - 0.25; H[y0 + 4:y1 - 4, x0 + 4:x1 - 4] = lv - 0.1
                cx = (x0 + x1) // 2; H[y1 - 22:y1 - 12, cx - 16:cx + 16] = 0.2; V[y1 - 22:y1 - 12, cx - 16:cx + 16] = 0.2
            elif k < 0.8:  # raised blocks
                for _ in range(R.randint(2, 6)):
                    bw, bh = R.randint(12, max(13, (x1 - x0) // 2)), R.randint(10, max(11, (y1 - y0) // 2)); bx, by = R.randint(x0, max(x0, x1 - bw)), R.randint(y0, max(y0, y1 - bh))
                    H[by:by + bh, bx:bx + bw] = lv + R.uniform(0.05, 0.2); V[by:by + bh, bx:bx + bw] = base * R.uniform(0.6, 1.1); Mt[by:by + bh, bx:bx + bw] = R.choice([0, 1])
            else:  # ribs
                for xx in range(x0, x1 - 6, 16): H[y0:y1, xx:xx + 8] = lv + 0.12
        if bolts:
            for bx, by in ((x + 11, y + 11), (x + w - 11, y + 11), (x + 11, y + h - 11), (x + w - 11, y + h - 11)):
                cv2.circle(H, (bx, by), 4, float(lv + 0.15), -1, cv2.LINE_AA); cv2.circle(Mt, (bx, by), 4, 1.0, -1)
    Hb = blur(H, 1.6); ao = cavity(Hb, 6, 2.5) * cavity(Hb, 2, 2)
    edge = np.clip((Hb - blur(Hb, 5)) * 6, 0, 1); n1 = pnoise(S, 8, seed, 5); n2 = pnoise(S, 48, seed + 1, 3)
    wear = sstep(0.45, 0.7, edge * (0.2 + n2) * (0.3 + grime)) * 0.8
    dirt = sstep(0.45, 0.85, n1) * grime + (1 - ao) * grime
    v = V * (0.94 + 0.12 * n2) * (1 - 0.35 * np.clip(dirt, 0, 1)); v = np.where(H < 0.05, 0.12, v)
    v = mix(v, np.full_like(v, 0.85), wear)
    return dict(c=grey(v), h=Hb, bump=10, ao=ao, r=np.clip(Ro + dirt * 0.3 - wear * 0.15 + (n2 - 0.5) * 0.1, 0.1, 1), m=np.maximum(Mt, wear * 0.9))

@gen('hull', 2.5, n=0.7, d=0.02, m='map')
def _hull(): return plating(1)
@gen('hull2', 2.0, n=0.7, d=0.025, m='map')
def _hull2(): return plating(7, mn=96, depth=6, greeble=0.85, grime=0.8)
@gen('clean', 3.0, n=0.8, d=0.012, m='map')
def _clean(): return plating(3, mn=256, depth=3, greeble=0.25, bolts=False, grime=0.05, base=0.8)
@gen('deckplate', 2.0, n=0.65, d=0.015, m='map', mode='floor')
def _deck():
    S = 1024; x, y = uv(S); P = plating(11, mn=512, depth=2, greeble=0, grime=0.6)
    u, v = (x * 32) % 1 - 0.5, (y * 32) % 1 - 0.5; alt = ((np.floor(x * 32) + np.floor(y * 32)) % 2) * 2 - 1
    a = (u + v * alt) * 0.707; b = (u - v * alt) * 0.707; bump = sstep(0.12, 0.06, np.abs(a)) * sstep(0.45, 0.35, np.abs(b))
    P['h'] = P['h'] + bump * 0.15 * (P['h'] > 0.1); P['m'] = np.maximum(P['m'], bump * 0.8 + 0.3); return P

@gen('grate', 1.0, n=0.6, d=0.03, m=0.8)
def _grate():
    S = 512; x, y = uv(S); a = np.abs((x * 16) % 1 - 0.5); b = np.abs((y * 4) % 1 - 0.5)
    h = np.maximum(sstep(0.3, 0.38, a), sstep(0.46, 0.48, b)).astype(np.float32); n = pnoise(S, 8, 4)
    return dict(c=grey((0.05 + h * 0.6) * (0.8 + 0.4 * n)), h=blur(h, 1), bump=8, r=0.5 + 0.2 * n)
@gen('louver', 1.0, n=0.7, d=0.03)
def _louver():
    S = 512; x, y = uv(S); h = ((y * 16) % 1).astype(np.float32); return dict(c=grey(0.3 + 0.6 * h), h=h, bump=12, r=0.5)
@gen('perf', 0.5, n=0.7, d=0.005, m=0.8, res=512)
def _perf():
    S = 512; x, y = uv(S); u = (x * 24 + (np.floor(y * 24) % 2) * 0.5) % 1 - 0.5; v = (y * 24) % 1 - 0.5; h = sstep(0.25, 0.33, np.sqrt(u * u + v * v)).astype(np.float32)
    return dict(c=grey(0.08 + 0.7 * h), h=h, bump=4, r=0.4)
@gen('slats', 1.2, n=0.7, d=0.03)
def _slats():
    S = 1024; x, y = uv(S); i = np.floor(x * 16); f = (x * 16) % 1; h = (sstep(0.08, 0.14, f) * sstep(0.92, 0.86, f)).astype(np.float32)
    g = pnoise(S, (128, 4), 5, 3); tone = rnd(5).uniform(0.85, 1.1, 16)[i.astype(int)]
    return dict(c=grey((0.1 + h * 0.65 * tone) * (0.85 + 0.3 * g)), h=blur(h, 1.5), bump=10, r=0.5 + 0.2 * g)
@gen('fluted', 1.0, n=0.75, d=0.025)
def _fluted():
    S = 512; x, y = uv(S); h = np.sqrt(np.clip(1 - (((x * 12) % 1) * 2 - 1) ** 2, 0, 1)).astype(np.float32); return dict(c=grey(0.55 + 0.3 * h), h=h, bump=14, r=0.4)
@gen('seams', 2.4, n=0.8, d=0.006)
def _seams():
    S = 1024; x, y = uv(S); f = np.minimum(np.abs((x * 2) % 1 - 0.5), 1); g = np.abs((y * 2) % 1 - 0.5)
    h = (1 - sstep(0.494, 0.498, np.maximum(f, g))).astype(np.float32); n = pnoise(S, 6, 9, 5)
    return dict(c=grey((0.4 + 0.4 * h) * (0.96 + 0.08 * n)), h=blur(h, 1.2), bump=6, r=0.45 + 0.15 * n)
@gen('padding', 1.0, n=0.8, d=0.03, mode='cloth')
def _pad():
    S = 512; x, y = uv(S); u = ((x * 4) % 1) * 2 - 1; v = ((y * 4) % 1) * 2 - 1; h = ((1 - np.abs(u) ** 4) * (1 - np.abs(v) ** 4)).astype(np.float32); n = pnoise(S, 64, 3, 2)
    return dict(c=grey((0.6 + 0.25 * h) * (0.95 + 0.1 * n)), h=h + n * 0.03, bump=14, r=0.85)
@gen('carbon', 0.3, d=0.002, res=512)
def _carbon():
    S = 512; x, y = uv(S); i, j = np.floor(x * 32), np.floor(y * 32); k = ((i + j) % 4) < 2; f = np.where(k, (x * 32) % 1, (y * 32) % 1); h = np.sin(f * math.pi).astype(np.float32)
    return dict(c=grey(0.06 + 0.08 * h * np.where(k, 1, 0.6)), h=h, bump=2, r=0.25 + 0.1 * h)
@gen('circuit', 1.0, d=0.004)
def _circuit():
    S = 1024; R = random.Random(4); T = np.zeros((S, S), np.float32); C = np.zeros((S, S), np.float32)
    for _ in range(260):
        x, y = R.randrange(0, S, 8), R.randrange(0, S, 8); dx, dy = R.choice([(1, 0), (0, 1), (-1, 0), (0, -1)])
        for _ in range(R.randint(2, 5)):
            l = R.randrange(16, 160, 8); nx, ny = x + dx * l, y + dy * l; cv2.line(T, (x, y), (nx, ny), 1.0, 2); x, y = nx, ny
            dx, dy = R.choice([(dx, dy), (1, 1), (1, -1), (-1, 1), (dy, dx)])
        cv2.circle(T, (x, y), 4, 1.0, -1)
    for _ in range(40):
        w, h = R.randrange(24, 120, 8), R.randrange(24, 120, 8); x, y = R.randrange(0, S - w, 8), R.randrange(0, S - h, 8)
        C[y:y + h, x:x + w] = 1; T[y - 6:y + h + 6:6, x:x + w] = 1
        for p in range(x + 4, x + w - 4, 8): T[y - 6:y, p:p + 4] = 1; T[y + h:y + h + 6, p:p + 4] = 1
    c = mix(np.ones((S, S, 3), np.float32) * col('#0e2a22'), col('#b08a40'), T); c = mix(c, col('#141416'), C)
    return dict(c=c, h=blur(T * 0.3 + C, 1), bump=6, r=0.4 - 0.15 * T, m=T * (1 - C))
@gen('raked2', 2.0, n=0.7, d=0.03)
def _raked():
    S = 1024; x, y = uv(S); n = pnoise(S, 256, 2, 2); h = (0.5 + 0.5 * np.sin(y * 16 * math.tau)).astype(np.float32) * 0.8 + n * 0.2
    return dict(c=grey((0.55 + 0.25 * h) * (0.8 + 0.4 * n)), h=h, bump=16, r=0.95)
@gen('pooltile', 1.0, n=0.85, d=0.004, r=(0.1, 0.4))
def _pt():
    S = 512; x, y = uv(S); u, v = (x * 16) % 1, (y * 16) % 1; h = (sstep(0.03, 0.1, np.minimum.reduce([u, v, 1 - u, 1 - v]))).astype(np.float32)
    t = rnd(1).uniform(0.85, 1.05, (16, 16))[(y * 16).astype(int), (x * 16).astype(int)]
    return dict(c=grey(0.6 + 0.3 * h * t), h=h, bump=3, r=1 - h)
@gen('checker2', 2.0, d=0.003, mode='floor')
def _ck():
    S = 1024; x, y = uv(S); k = ((np.floor(x * 4) + np.floor(y * 4)) % 2).astype(np.float32); u, v = (x * 4) % 1, (y * 4) % 1
    h = sstep(0.0, 0.012, np.minimum.reduce([u, v, 1 - u, 1 - v])).astype(np.float32); n = pnoise(S, 6, 3, 6); vein = sstep(0.02, 0, np.abs(n - 0.5)) * 0.15
    c = mix(np.ones((S, S, 3), np.float32) * col('#d8d2c8') * (0.92 + 0.1 * n[..., None]) - vein[..., None], col('#1c1c20') + vein[..., None] * 1.5, k)
    return dict(c=c * (0.5 + 0.5 * h[..., None]), h=h, bump=3, r=0.12 + 0.1 * n + (1 - h) * 0.5)
@gen('carpetpat', 2.0, n=0.75, mode='std')
def _cp():
    S = 1024; x, y = uv(S); u, v = ((x * 4) % 1) - 0.5, ((y * 4) % 1) - 0.5; r = np.sqrt(u * u + v * v); a = np.arctan2(v, u)
    p = sstep(0.03, 0.0, np.abs(r - 0.3 - 0.06 * np.sin(a * 8))) + sstep(0.02, 0, np.abs(np.abs(u) + np.abs(v) - 0.5)) + sstep(0.12, 0.1, r + 0.03 * np.sin(a * 6))
    n = pnoise(S, 256, 1, 2); return dict(c=grey((0.55 + 0.35 * np.clip(p, 0, 1)) * (0.85 + 0.3 * n)), h=(n * 0.5 + np.clip(p, 0, 1) * 0.3).astype(np.float32), bump=3, r=0.95)
@gen('arcadecarpet', 3.0)
def _ac():
    S = 1024; R = random.Random(2); c = np.ones((S, S, 3), np.float32) * col('#120c2a')
    for _ in range(90):
        x, y = R.randrange(S), R.randrange(S); k = tuple(float(v) for v in col(R.choice(['#ff3080', '#30c0ff', '#ffd030', '#40ff90', '#a050ff']))); s = R.randrange(10, 40); t = R.random()
        if t < 0.33: cv2.circle(c, (x, y), s, k, 5, cv2.LINE_AA)
        elif t < 0.66: cv2.polylines(c, [np.array([[x, y - s], [x + s, y + s], [x - s, y + s]])], True, k, 5, cv2.LINE_AA)
        else: cv2.polylines(c, [np.array([[x + i * 14, y + (i % 2) * 16] for i in range(6)])], False, k, 5, cv2.LINE_AA)
    n = pnoise(S, 256, 1, 2); return dict(c=c * (0.7 + 0.4 * n[..., None]), h=n, bump=2, r=0.95)
@gen('awning', 1.0, mode='cloth', res=512)
def _aw():
    S = 512; x, y = uv(S); k = (np.floor(x * 4) % 2).astype(np.float32); n = pnoise(S, 128, 1, 2); return dict(c=grey((0.35 + 0.6 * k) * (0.92 + 0.1 * n)), h=n, bump=2, r=0.9)
@gen('chainlink', 1.0, mode='cut', m=0.7, res=512)
def _cl():
    S = 512; x, y = uv(S); a = np.abs(((x + y) * 10) % 1 - 0.5); b = np.abs(((x - y) * 10) % 1 - 0.5); o = np.maximum(sstep(0.07, 0.04, a), sstep(0.07, 0.04, b)).astype(np.float32)
    return dict(c=grey(0.45 + 0.2 * pnoise(S, 8, 1)), o=o, r=0.5)
@gen('mesh', 1.0, mode='cut', m=0.6, res=512)
def _mesh():
    S = 512; x, y = uv(S); o = np.maximum(sstep(0.1, 0.07, np.abs((x * 16) % 1 - 0.5)), sstep(0.1, 0.07, np.abs((y * 16) % 1 - 0.5))).astype(np.float32)
    return dict(c=grey(np.full((S, S), 0.5)), o=o, r=0.5)
@gen('netting', 1.0, mode='cut', res=512)
def _netting():
    S = 512; x, y = uv(S); a = np.abs(((x + y) * 8) % 1 - 0.5); b = np.abs(((x - y) * 8) % 1 - 0.5); o = np.maximum(sstep(0.16, 0.12, a), sstep(0.16, 0.12, b)).astype(np.float32)
    return dict(c=grey(0.7 + 0.3 * pnoise(S, 32, 1)), o=o, r=0.9)
@gen('bars', 1.0, mode='cut', m=0.6, res=512)
def _bars():
    S = 512; x, y = uv(S); o = np.maximum(sstep(0.12, 0.1, np.abs((x * 8) % 1 - 0.5)), sstep(0.03, 0.025, np.abs((y * 2) % 1 - 0.5))).astype(np.float32)
    return dict(c=grey(np.full((S, S), 0.6)), o=o, r=0.5)
@gen('cablebundle', 0.5, res=512, d=0.01)
def _cb():
    S = 512; x, y = uv(S); n = pnoise(S, 4, 3, 2); f = x * 12 + (n - 0.5) * 0.6; i = np.floor(f).astype(int) % 12; h = np.sin((f % 1) * math.pi).astype(np.float32)
    pal = np.array([col(c) for c in ['#1a1a1a', '#7a1c18', '#1c2c60', '#8a7020', '#2a2a2a', '#206040', '#555555', '#a0a0a0', '#1a1a1a', '#a04a10', '#303030', '#501860']])
    return dict(c=pal[i] * (0.4 + 0.6 * h[..., None]), h=h, bump=8, r=0.45)
@gen('gold', 0.5, m=1, res=256)
def _gold():
    S = 256; n = pnoise(S, 8, 1, 4); return dict(c=np.ones((S, S, 3), np.float32) * col('#d8a848') * (0.8 + 0.3 * n[..., None]), h=n, bump=3, r=0.2 + 0.2 * n)
@gen('coffer', 2.0, n=0.75, d=0.08)
def _coffer():
    S = 1024; x, y = uv(S); u, v = np.abs((x * 2) % 1 - 0.5), np.abs((y * 2) % 1 - 0.5); d = np.maximum(u, v)
    h = (sstep(0.36, 0.4, d) * 0.6 + sstep(0.42, 0.44, d) * 0.4 + sstep(0.12, 0.08, np.sqrt(u * u + v * v)) * 0.5).astype(np.float32)
    return dict(c=grey(0.6 + 0.25 * h), h=blur(h, 2), bump=20, ao=cavity(h, 20, 2), r=0.6)
@gen('wainscot', 1.2, n=0.7, d=0.025)
def _wain():
    S = 1024; x, y = uv(S); u = np.minimum((x * 2) % 1, 1 - (x * 2) % 1) * 0.5; v = np.minimum(y, 1 - y); d = np.minimum(u, v)
    h = (1 - sstep(0.06, 0.07, d) * 0.6 + sstep(0.09, 0.13, d) * 0.5).astype(np.float32); g = pnoise(S, (96, 4), 8, 3)
    return dict(c=grey((0.6 + 0.2 * h) * (0.85 + 0.3 * g)), h=blur(h, 1.5), bump=14, ao=cavity(h, 8, 2), r=0.4 + 0.15 * g)
@gen('spice', 0.5, n=0.8, res=256)
def _spice():
    S = 256; n = pnoise(S, 128, 1, 2); return dict(c=grey(0.6 + 0.4 * n), h=n, bump=4, r=1.0)
@gen('turf', 2.0, n=0.6, d=0.01, res=512)
def _turf():
    S = 512; n = pnoise(S, 256, 5, 2); m = pnoise(S, 6, 6); return dict(c=grey((0.4 + 0.5 * n) * (0.85 + 0.3 * m)), h=n, bump=4, r=0.95)
@gen('fiberglass', 1.5, n=0.85, res=512, v=2)
def _fg():
    S = 512; n = pnoise(S, 6, 12, 5); f = pnoise(S, 128, 3, 2); return dict(c=grey(0.85 * (0.97 + 0.04 * n) * (0.98 + 0.04 * f)), h=f * 0.3 + n * 0.3, bump=1.5, r=0.35 + 0.12 * n)
@gen('enamel', 1.0, n=0.8, m='map', res=512)
def _enamel():
    """Painted metal with chips."""
    S = 512; n = pnoise(S, 8, 21, 6); f = pnoise(S, 64, 22, 3); chip = sstep(0.70, 0.72, n * 0.7 + f * 0.3).astype(np.float32)
    return dict(c=grey((0.8 - 0.25 * chip) * (0.92 + 0.12 * f) * (1 - 0.15 * sstep(0.5, 0.8, n))), h=1 - chip + f * 0.1, bump=3, r=0.4 + 0.2 * f - 0.1 * chip, m=chip)

def _photo(name, cell=None, S=1024):
    import art
    a = art.cell(name, 2, 2, cell) if cell is not None else art.src(name)
    return art.rs(a, S, S)
def _seamless(a):
    S = a.shape[0]; x, y = uv(S); w = (sstep(0.0, 0.25, np.minimum(x, 1 - x)) * sstep(0.0, 0.25, np.minimum(y, 1 - y)))[..., None]
    return a * w + np.roll(a, (S // 2, S // 2), (0, 1)) * (1 - w)
def _relief(c, k=1.0, r=0.6, bump=8):
    l = c @ np.array([0.3, 0.59, 0.11], np.float32); h = np.clip(0.5 + (blur(l, 1.5) - blur(l, 24)) * 2 * k, 0, 1).astype(np.float32)
    return dict(c=c, h=h, bump=bump, r=np.clip(r - (h - 0.5) * 0.4, 0.1, 1), ao=cavity(h, 6, 1.5))
@gen('aerial', 320.0, sat=0.85)
def _aerial():
    c = _seamless(_photo('aerial')); l = c.mean(-1); return dict(c=c, h=blur(l, 3), bump=6, r=0.9)
@gen('iznikt', 1.2, d=0.004, res=512)
def _iznik(): return _relief(_photo('patterns', 0, 512), 0.5, 0.2, 3)
@gen('damaskt', 1.2, res=512, mode='cloth')
def _damaskt(): return _relief(_seamless(_photo('patterns', 3, 512)), 0.6, 0.7, 4)
@gen('gothict', 2.0, d=0.05, res=512)
def _gothict(): return _relief(_photo('shelves-d', 2, 512), 1.5, 0.5, 12)
@gen('bookst', 2.0, d=0.04, res=512)
def _bookst(): return _relief(_photo('shelves-a', 0, 512), 1.5, 0.7, 10)
@gen('chiprug', 4.0, res=1024, mode='cloth', v=2)
def _chiprug():
    """A carpet woven in the pattern of a microchip."""
    import art
    A = art.acg('Chip006', 1024); l = A['c'] @ np.array([0.3, 0.59, 0.11], np.float32); l = (l - l.min()) / (l.max() - l.min())
    x, y = uv(1024); weave = (np.sin(x * 1024 * 1.6) * np.sin(y * 1024 * 1.6) * 0.5 + 0.5).astype(np.float32)
    c = mix(np.ones((1024, 1024, 3), np.float32) * col('#2a1a1c'), col('#8a6a40'), sstep(0.3, 0.7, l) * 0.8) * (0.8 + 0.3 * weave[..., None])
    return dict(c=c, h=(l * 0.6 + weave * 0.4).astype(np.float32), bump=3, r=0.95)
@gen('cloisonne', 0.2, res=512, m='map')
def _cloisonne():
    S = 512; x, y = uv(S); u, v = (x * 8) % 1 - 0.5, (y * 8 + (np.floor(x * 8) % 2) * 0.5) % 1 - 0.5
    r = np.sqrt(u * u + v * v); a = np.arctan2(v, u); pet = 0.3 + 0.12 * np.cos(a * 6)
    wire = np.maximum(sstep(0.04, 0.02, np.abs(r - pet)), sstep(0.04, 0.02, np.abs(r - 0.1))).astype(np.float32)
    wire = np.maximum(wire, sstep(0.46, 0.48, np.maximum(np.abs(u), np.abs(v))).astype(np.float32))
    c = np.where((r < pet)[..., None], col('#1a8a80'), col('#1a2a80')); c = np.where((r < 0.1)[..., None], col('#b01828'), c)
    c = mix(c.astype(np.float32), col('#d8a848'), wire)
    return dict(c=c, h=wire, bump=4, r=0.15 + wire * 0.15, m=wire)
