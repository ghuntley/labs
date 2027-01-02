# Foliage atlases and ground surfaces for the gardens. Registered through orbitart.
import math, random, functools
import numpy as np, cv2
from common import *
import art, tex
from art import rs, lum, nrm, paste, foliage
from gentex import h2n, pnoise, blur, sstep, mix, col, cavity
from orbitart import made, reg

@functools.lru_cache(None)
def spr(i, S=128, rot=0):
    out = []
    for q in art.sprites(i):
        q = np.rot90(q, rot).copy() if rot else q
        h, w = q.shape[:2]; k = S / max(h, w); out.append(rs(q, max(4, int(w * k)), max(4, int(h * k))))
    return out

def line(dst, pts, w, c):
    m = np.zeros(dst.shape[:2], np.uint8)
    for i in range(len(pts) - 1): cv2.line(m, tuple(int(v) for v in pts[i]), tuple(int(v) for v in pts[i + 1]), 255, max(1, int(w * (1 - 0.7 * i / len(pts)))), cv2.LINE_AA)
    a = m[..., None] / 255.0; dst[..., :3] = dst[..., :3] * (1 - a) + np.array(c, np.float32) * a; dst[..., 3:] = np.maximum(dst[..., 3:], a)

def spray(S, leaf, seed, n=260, size=0.13, tint=(1, 1, 1), twigs=9, spread=1.1, flowers=None, fk=0.0, ftints=((1, 1, 1),), fsize=0.8, droop=0.0, fill=0.0):
    """A branch spray growing up from the bottom centre, leaves along its twigs."""
    R = random.Random(seed); dst = np.zeros((S, S, 4), np.float32); sp = spr(leaf); fl = spr(flowers) if flowers else None
    base = np.array([S / 2, S * 0.97]); stems = []
    main = [base + (math.sin(t * 3 + seed) * S * 0.04, -t * S * 0.8) for t in np.linspace(0, 1, 8)]
    stems.append(main)
    for i in range(twigs):
        t = 0.15 + 0.7 * i / twigs; o = main[min(7, int(t * 7))]; sg = 1 if i % 2 else -1; a = sg * spread * R.uniform(0.6, 1.1) * (1.1 - t * 0.6)
        L = S * (0.42 - 0.2 * t) * R.uniform(0.8, 1.1)
        stems.append([o + (math.sin(a) * L * u, -math.cos(a) * L * u + droop * L * u * u - 0.1 * L * u * u) for u in np.linspace(0, 1, 5)])
    for j, st in enumerate(stems): line(dst, st, S * (0.014 if j == 0 else 0.008), (0.28, 0.22, 0.16))
    items = []
    for j in range(n):
        st = R.choice(stems); u = R.uniform(0.15, 0.999) * (len(st) - 1); k = int(u); p = st[k] + (st[k + 1] - st[k]) * (u - k)
        d = st[k + 1] - st[k]; a = math.atan2(d[0], -d[1]) + R.choice([-1, 1]) * R.uniform(0.2, 1.3)
        p = p + np.array([R.gauss(0, S * 0.03 + fill * S), R.gauss(0, S * 0.03 + fill * S)])
        items.append((j / n, p, a))
    for (t, p, a) in items:
        L = size * S * R.uniform(0.7, 1.3); sh = 0.5 + 0.55 * t + R.uniform(-0.12, 0.12); hv = R.uniform(-0.1, 0.1)
        p = np.clip(p, S * 0.1, S * 0.9)
        if fl and t > 0.45 and R.random() < fk: paste(dst, R.choice(fl), p[0], p[1], L * fsize, R.uniform(0, 6.3), min(1.1, sh + 0.2), R.choice(ftints))
        else: paste(dst, R.choice(sp), p[0], p[1], L, a, sh, (tint[0] * (1 + hv), tint[1], tint[2] * (1 - hv)))
    return dst

def mass(S, leaf, seed, n=500, size=0.1, tint=(1, 1, 1), flowers=None, fk=0.0, ftints=((1, 1, 1),), fsize=1.0, lobes=9, flat=1.0):
    """A rounded clump of foliage with a ragged edge."""
    R = random.Random(seed); dst = np.zeros((S, S, 4), np.float32); sp = spr(leaf); fl = spr(flowers) if flowers else None
    lb = [(0, 0, 0.2)] + [(math.cos(a) * 0.25 * R.uniform(0.6, 1.15), math.sin(a) * 0.25 * R.uniform(0.6, 1.15) * flat, R.uniform(0.07, 0.14)) for a in [i * 2.4 for i in range(lobes)]]
    for j in range(n):
        lx, ly, lr = R.choice(lb); a = R.uniform(0, 6.3); d = lr * math.sqrt(R.random()); t = j / n
        x, y = S * (0.5 + lx + math.cos(a) * d), S * (0.5 + ly + math.sin(a) * d * flat); L = size * S * R.uniform(0.7, 1.3)
        sh = 0.45 + 0.6 * t + R.uniform(-0.12, 0.12) - (y / S - 0.5) * 0.4; hv = R.uniform(-0.1, 0.1)
        if fl and t > 0.4 and R.random() < fk: paste(dst, R.choice(fl), x, y, L * fsize, R.uniform(0, 6.3), min(1.15, sh + 0.25), R.choice(ftints))
        else:
            ang = math.atan2(x - S / 2, S / 2 - y) + R.uniform(-1.1, 1.1); paste(dst, R.choice(sp), x - math.sin(ang) * L / 2, y + math.cos(ang) * L / 2, L, ang, sh, (tint[0] * (1 + hv), tint[1], tint[2] * (1 - hv)))
    return dst

def blade(dst, x, y, L, a, bend, w, c0, c1, n=7):
    """A tapered curved blade drawn into an RGBA canvas."""
    pts = []; px, py = x, y
    for i in range(n + 1):
        t = i / n; ang = a + bend * t; pts.append((px, py, ang, t)); px += math.sin(ang) * L / n; py -= math.cos(ang) * L / n
    for i in range(n):
        (x0, y0, a0, t0), (x1, y1, a1, t1) = pts[i], pts[i + 1]; w0, w1 = w * (1 - t0 ** 1.5) + 0.4, w * (1 - t1 ** 1.5) + 0.2
        q = np.array([(x0 - math.cos(a0) * w0, y0 - math.sin(a0) * w0), (x0 + math.cos(a0) * w0, y0 + math.sin(a0) * w0), (x1 + math.cos(a1) * w1, y1 + math.sin(a1) * w1), (x1 - math.cos(a1) * w1, y1 - math.sin(a1) * w1)])
        c = tuple(float(v) for v in (np.array(c0) * (1 - t1) + np.array(c1) * t1)) + (1.0,)
        cv2.fillConvexPoly(dst, np.round(q * 4).astype(np.int32), c, cv2.LINE_AA, 2)
    return pts[-1][:2]

def blossom(dst, x, y, r, c, R, petals=5, mid=(0.9, 0.7, 0.2)):
    for k in range(petals):
        a = k * 6.283 / petals + R.random() * 0.3; cv2.circle(dst, (int(x + math.cos(a) * r * 0.6), int(y + math.sin(a) * r * 0.6)), max(1, int(r * 0.5)), (*[float(v) * R.uniform(0.85, 1.05) for v in c], 1.0), -1, cv2.LINE_AA)
    cv2.circle(dst, (int(x), int(y)), max(1, int(r * 0.3)), (*mid, 1.0), -1, cv2.LINE_AA)

def grass(W, H, seed, n=160, c0='#2a3c16', c1='#6e8a3a', hmax=0.95, wmax=3.0, lean=0.35, flowers=0, fcols=(), wide=0.42, heads=0):
    R = random.Random(seed); K = 2; W2, H2 = W * K, H * K; dst = np.zeros((H2, W2, 4), np.float32); A_, B_ = col(c0), col(c1)
    for i in range(n):
        u = R.uniform(-1, 1) if wide > 0.3 else max(-1, min(1, R.gauss(0, 0.5))); x = W2 * (0.5 + u * wide); env = (1 - 0.55 * abs(u) ** 2.5)
        L = H2 * hmax * R.uniform(0.45, 1.0) * env; sh = 0.55 + 0.5 * i / n; hv = np.array([R.uniform(0.9, 1.15), 1, R.uniform(0.85, 1.1)])
        if R.random() < 0.08: hv = hv * (1.35, 1.05, 0.8)
        blade(dst, x, H2 + 2, L, u * 0.25 + R.uniform(-0.15, 0.15), R.uniform(-lean, lean) * 2 + u * 0.3, wmax * K * R.uniform(0.6, 1.2), A_ * sh, np.minimum(1, B_ * sh * hv))
    for i in range(heads):
        u = R.uniform(-0.8, 0.8); x, y = blade(dst, W2 * (0.5 + u * wide), H2, H2 * R.uniform(0.75, 0.97), u * 0.2, R.uniform(-0.3, 0.3), 1.6 * K, A_, B_ * 1.1)
        cv2.ellipse(dst, (int(x), int(y + 12)), (5, 16), R.randint(-20, 20), 0, 360, (0.62, 0.55, 0.38, 1.0), -1, cv2.LINE_AA)
    for i in range(flowers):
        u = R.uniform(-0.85, 0.85); x, y = blade(dst, W2 * (0.5 + u * wide), H2, H2 * R.uniform(0.55, 0.92) * (1 - 0.3 * abs(u)), u * 0.2, R.uniform(-0.3, 0.3), 1.8 * K, A_, B_)
        blossom(dst, x, y, R.uniform(5, 8) * K * W / 256, R.choice(fcols), R)
    return rs(dst, W, H)

def atlas(cells, cols, rows, S=512):
    out = np.zeros((rows * S, cols * S, 4), np.float32)
    for i, c in enumerate(cells):
        c = c.copy(); e = np.ones((S, S), np.float32); r = np.minimum(np.arange(S), np.arange(S)[::-1]); e *= np.clip((r - 2) / 6, 0, 1)[None]; e *= np.clip((r - 2) / 6, 0, 1)[:, None]
        c[..., 3] *= e; out[(i // cols) * S:(i // cols + 1) * S, (i % cols) * S:(i % cols + 1) * S] = c
    return out

def fin(dst, r=0.6, sat=0.8, gain=0.85):
    d = foliage(dst, r); d.pop('n'); d['q'] = 72; c = d['c']; l = lum(c)[..., None]; d['c'] = np.clip((l + (c - l) * sat) * gain, 0, 1).astype(np.float32); return d

# ob_leaf atlas, 2x2: 0 broadleaf spray, 1 broadleaf mass, 2 small-leaf spray, 3 flowering mass
@made('ob_leaf', v=5)
def _leaf():
    S = 512
    return fin(atlas([spray(S, 'LeafSet024', 1, 800, 0.085, (0.8, 0.9, 0.75), twigs=13, fill=0.035), mass(S, 'LeafSet014', 2, 1300, 0.08, (0.78, 0.88, 0.75), lobes=13),
                      spray(S, 'LeafSet022', 3, 800, 0.09, (0.85, 0.92, 0.78), twigs=13, fill=0.035), mass(S, 'LeafSet024', 4, 1100, 0.08, (0.8, 0.9, 0.75), 'FlowerSet001', 0.12, ((1.1, 1.05, 1.0), (1.15, 0.8, 0.85)), 1.0, lobes=13)], 2, 2))

def twigs(S, seed):
    R = random.Random(seed); dst = np.zeros((S, S, 4), np.float32); m = np.zeros((S, S), np.uint8)
    def br(x, y, a, L, w, d):
        for _ in range(4):
            a += R.uniform(-0.25, 0.25); nx, ny = x + math.sin(a) * L / 4, y - math.cos(a) * L / 4
            cv2.line(m, (int(x), int(y)), (int(nx), int(ny)), 255, max(1, int(w)), cv2.LINE_AA); x, y = nx, ny
            if d < 4 and R.random() < 0.6: br(x, y, a + R.choice([-1, 1]) * R.uniform(0.4, 0.9), L * 0.55, w * 0.6, d + 1)
        if d < 4: br(x, y, a + R.uniform(-0.3, 0.3), L * 0.6, w * 0.6, d + 1)
    br(S / 2, S - 4, 0, S * 0.36, 7, 0); br(S / 2, S - 4, -0.5, S * 0.3, 5, 1); br(S / 2, S - 4, 0.5, S * 0.3, 5, 1)
    a = m / 255.0; dst[..., :3] = col('#4a4038'); dst[..., 3] = np.clip(a * 1.6, 0, 1); return dst

def bamboo(S, seed):
    R = random.Random(seed); K = 2; Z = S * K; dst = np.zeros((Z, Z, 4), np.float32)
    for k in range(7):
        a = -1.1 + k * 0.36 + R.uniform(-0.1, 0.1); L = Z * R.uniform(0.5, 0.7); x, y = Z / 2, Z * 0.95
        for j in range(10):
            t = j / 10; ang = a + a * 0.6 * t; x += math.sin(ang) * L / 10; y -= math.cos(ang) * L / 10 - 0.02 * L * t
            if j > 1:
                for _ in range(3):
                    g = R.uniform(0.75, 1.2); blade(dst, x, y, Z * R.uniform(0.14, 0.22), ang + R.uniform(-1.2, 1.2), R.uniform(-0.5, 0.5) + (0.6 if ang > 0 else -0.6), Z * 0.014, np.array([0.16, 0.26, 0.08]) * g, np.array([0.36, 0.5, 0.16]) * g, 5)
    return rs(dst, S, S)

# ob_leaf2 atlas: 0 needles, 1 maple, 2 bare twigs, 3 bamboo
@made('ob_leaf2', v=5)
def _leaf2():
    S = 512
    return fin(atlas([mass(S, 'LeafSet019', 5, 600, 0.15, (0.8, 0.95, 0.85), flat=0.75, lobes=13), spray(S, 'LeafSet010', 6, 600, 0.1, (1.3, 0.42, 0.3), twigs=13, fill=0.04), twigs(S, 7), bamboo(S, 8)], 2, 2))

def vine(S, seed, leaf='LeafSet029', tint=(0.8, 0.95, 0.7), flowers=None, ftints=((1, 1, 1),)):
    """Strands of creeper hanging from the top edge."""
    R = random.Random(seed); dst = np.zeros((S, S, 4), np.float32); sp = spr(leaf); fl = spr(flowers) if flowers else None
    for k in range(11):
        x = S * (0.1 + 0.8 * k / 10) + R.uniform(-10, 10); L = S * R.uniform(0.35, 0.92) * (1 - abs(k - 5) / 9); ph = R.uniform(0, 6)
        pts = [(x + math.sin(t * 5 + ph) * S * 0.03, 6 + t * L) for t in np.linspace(0, 1, 12)]; line(dst, pts, 3, (0.25, 0.25, 0.12))
        for j in range(int(L / 9)):
            t = R.random() ** 1.3; p = pts[min(11, int(t * 12))]; sz = S * R.uniform(0.06, 0.1) * (1.1 - 0.5 * t)
            if fl and R.random() < 0.45: paste(dst, R.choice(fl), p[0] + R.gauss(0, 12), p[1], sz * 1.1, R.uniform(0, 6), R.uniform(0.7, 1.1), R.choice(ftints))
            else: paste(dst, R.choice(sp), p[0], p[1], sz, math.pi + R.uniform(-1.3, 1.3), R.uniform(0.55, 1.05), tint)
    return dst

# ob_leaf3 atlas: 0 ivy mass, 1 bougainvillea, 2 hanging vine, 3 hanging flowers
@made('ob_leaf3', v=5)
def _leaf3():
    S = 512; pk = ((1.25, 0.35, 0.75), (1.2, 0.5, 0.9), (1.2, 0.3, 0.5))
    return fin(atlas([mass(S, 'LeafSet029', 9, 1000, 0.09, (0.7, 0.85, 0.7), lobes=13), mass(S, 'LeafSet024', 10, 1100, 0.08, (0.8, 0.9, 0.75), 'FlowerSet001', 0.35, pk, 1.1, lobes=13),
                      vine(S, 11), vine(S, 12, 'LeafSet024', (0.8, 0.9, 0.7), 'FlowerSet001', pk)], 2, 2))

def bigleaf(W, H, seed, c0, c1, kind=0):
    """One large tropical leaf, base at the bottom."""
    R = random.Random(seed); y, x = np.mgrid[0:H, 0:W].astype(np.float32); u = (x / W - 0.5) * 2; v = 1 - y / H
    t = np.clip((v - 0.12) / 0.86, 0, 1)
    prof = np.maximum(np.sin(np.pi * t ** (0.75 if kind == 0 else 0.6)), 0) ** (0.8 if kind == 0 else 0.6) * 0.92
    if kind == 1: prof = prof * (0.75 + 0.25 * np.sin(t * 40) ** 2)
    vein = ((t * 14 - np.abs(u) * 3.0) % 1.0); vm = sstep(0.12, 0.0, np.abs(vein - 0.5) * 2 - 0.0) 
    inside = (np.abs(u) < prof) & (v > 0.12)
    if kind == 0: inside &= ~((vein < 0.06) & (np.abs(u) > prof * 0.45) & (np.sin(t * 23 + seed) > 0.2))
    stem = (np.abs(u) < 0.025) & (v < 0.95)
    o = (inside | stem).astype(np.float32); o = blur(o, 0.8, False)
    n = art.nz(W, H, 8, seed)
    c = mix(np.ones((H, W, 3), np.float32) * col(c0), col(c1), np.clip(t * 0.7 + np.abs(u) * 0.4 + (n - 0.5) * 0.4, 0, 1))
    c = c * (0.85 + 0.2 * np.sin(vein * np.pi))[..., None] * (1 + 0.25 * vm[..., None]); c = np.where((np.abs(u) < 0.02)[..., None], col(c1) * 1.2, c)
    return np.dstack([np.clip(c, 0, 1), o]).astype(np.float32)

# ob_tropic: 4x2 cells of 256x512
@made('ob_tropic', 2.0, v=5)
def _tropic():
    W, H = 256, 512; out = np.zeros((H * 2, W * 4, 4), np.float32)
    spec = [('#1e4a1c', '#5a8a30', 0), ('#24501e', '#7aa040', 1), ('#5a1a50', '#d04a90', 0), ('#0e4a5a', '#30b0a0', 1), ('#7a2a10', '#f09020', 0), ('#2a1a6a', '#8060e0', 1), ('#6a1020', '#e04030', 0), ('#3a5a10', '#c0d030', 1)]
    for i, (a, b, k) in enumerate(spec): out[(i // 4) * H:(i // 4 + 1) * H, (i % 4) * W:(i % 4 + 1) * W] = bigleaf(W, H, i, a, b, k)
    return fin(out, 0.45, 0.85, 0.9)

# ob_grass: 4x2 cells of 256x256 -> stored 1024x512
@made('ob_grass', 2.0, v=7)
def _grass():
    W = 256; out = np.zeros((W * 2, W * 4, 4), np.float32)
    wh, ye, pu, rd, bl_ = (0.95, 0.95, 0.9), (0.98, 0.8, 0.2), (0.6, 0.4, 0.85), (0.9, 0.25, 0.2), (0.4, 0.55, 0.95)
    cells = [grass(W, W, 1, 260, '#3e5422', '#7c9a48', 0.9, 2.4), grass(W, W, 2, 220, '#405424', '#8a9c50', 0.95, 2.2, heads=6),
             grass(W, W, 3, 150, '#3a5020', '#7a9a48', 0.8, 2.4, flowers=16, fcols=(wh, wh, ye)), grass(W, W, 4, 150, '#3a5020', '#7a9a48', 0.8, 2.4, flowers=14, fcols=(pu, bl_, wh)),
             grass(W, W, 5, 140, '#3a5020', '#7a9a48', 0.8, 2.4, flowers=12, fcols=(rd, ye, (1, 0.6, 0.2))), grass(W, W, 6, 130, '#34342a', '#8a846c', 0.95, 2.2, lean=0.5, heads=10, wide=0.25),
             grass(W, W, 7, 160, '#30342a', '#7a7c66', 0.9, 2.4, lean=0.45), grass(W, W, 8, 60, '#24381a', '#5a7a3a', 0.98, 5, lean=0.2, wide=0.2)]
    for i, c in enumerate(cells): out[(i // 4) * W:(i // 4 + 1) * W, (i % 4) * W:(i % 4 + 1) * W] = c
    return fin(out, 0.7, 0.9, 1.0)

# ------------------------------------------------------------------ ground
def _scan(src, S=1024):
    M_ = tex._maps(src); return {k: (v if v.shape[0] == S else rs(v, S, S)) for k, v in M_.items()}
def _h(M_):
    h = M_.get('h', lum(M_['c'])); lo, hi = np.percentile(h, [1, 99]); return np.clip((h - lo) / max(hi - lo, 1e-3), 0, 1).astype(np.float32)

@made('ob_turf', v=2)
def _turf():
    """Meadow turf: two scans blended so that neither repeats plainly."""
    S = 1024; a = _scan('acg:Grass004'); b = _scan('ph:leafy_grass')
    t = sstep(0.42, 0.62, pnoise(S, 3, 7, 4)); t2 = pnoise(S, 6, 8, 3)
    ca = a['c'] * (0.5 + 0.5 * a['ao'][..., None]); cb = b['c'] / b['c'].mean((0, 1)) * ca.mean((0, 1)) * np.array([1.05, 1.0, 0.9], np.float32)
    c = mix(ca, cb, t * 0.7); l = lum(c)[..., None]; c = (l + (c - l) * 0.85) * (0.85 + 0.3 * t2[..., None])
    c = c * np.array([0.95, 1.0, 0.95], np.float32)
    n = mix(a['n'][..., :2], b['n'][..., :2], t * 0.7) * 2 - 1
    return dict(c=c, n=n, r=0.9, h=mix(_h(a), _h(b), t), d=0.025, tile=True, size=3.0, q=65)

@made('ob_raked', v=4)
def _raked():
    """Black gravel raked into long waves."""
    S = 1024; g = _scan('ph:gravel_floor', 512); g = {k: np.tile(v, (2, 2) + (1,) * (v.ndim - 2)) for k, v in g.items()}
    y, x = np.mgrid[0:S, 0:S].astype(np.float32) / S
    w = y * 20 + 0.6 * np.sin(x * math.tau) + 0.25 * np.sin(x * math.tau * 3 + 1) + 0.5 * (pnoise(S, 3, 21, 3) - 0.5)
    r = 0.5 + 0.5 * np.sin(w * math.tau); r = r ** 0.8; amp = 0.55 + 0.6 * pnoise(S, 4, 22, 3); r = np.clip(0.5 + (r - 0.5) * amp, 0, 1)
    gh = _h(g); h = np.clip(r * 0.6 + gh * 0.45, 0, 1).astype(np.float32)
    l = lum(g['c']); l = l / l.mean()
    c = (np.array([0.19, 0.19, 0.2], np.float32) * (0.86 + 0.2 * r[..., None]) * (0.25 + 0.75 * l[..., None]))
    n = h2n(blur(r, 3), 5)[..., :2] * 2 - 1 + (g['n'][..., :2] * 2 - 1) * 1.0
    return dict(c=c, n=np.clip(n, -1, 1), r=0.85, h=h, d=0.015, tile=True, size=2.4)

@made('ob_land', v=2)
def _land():
    from orbitart import src
    import gentex2
    c = gentex2._seamless(rs(src('land'), 1024, 1024)); return dict(c=rs(c, 768, 768) * 0.9, r=0.9, tile=True, size=420.0, q=60)

def skyland():
    import os
    from orbitart import src
    f = f'{OUT}/sky/ob_land.webp'
    if not os.path.exists(f):
        c = src('land'); n = c.shape[0]; c = rs(c[int(n * 0.18):int(n * 0.78), int(n * 0.2):int(n * 0.8)], 1024, 1024)
        l = lum(c)[..., None]; c = np.clip((l + (c - l) * 1.25 - 0.4) * 1.15 + 0.38, 0, 1); save_img(c.astype(np.float32), f, 65)
    return 'ob_land'

def _ist():
    from orbitart import src
    c = rs(src('istanbul'), 1024, 576)[200:470].copy(); c = rs(c, 1024, 256); H, W = c.shape[:2]
    l = lum(c); y = np.arange(H)[:, None] / H
    # flood the sky down each column until the silhouette begins
    ref = cv2.dilate(l, np.ones((1, 61), np.uint8)); ref = blur(ref, 6, False)
    dark = ((ref - l) > 0.07) | (y > 0.47)
    o = np.maximum.accumulate(dark, axis=0).astype(np.float32); o[:int(H * 0.2)] = 0
    o = blur(o, 0.8, False)
    return dict(c=c, o=o.astype(np.float32), r=0.9)
reg('ob_istanbul', _ist, 4.0, v=3)

@made('ob_soil')
def _soil():
    """Soft-edged patch of bare earth or moss, for blending ground."""
    S = 256; g = _scan('ph:forest_ground_04', 512)['c'][:S, :S]; d = art.radial(S); n = pnoise(S, 6, 3, 4)
    o = sstep(0.15, 0.6, (1 - d) * 1.4 - n * 0.6)
    return dict(c=g, o=o.astype(np.float32), r=0.95)

@made('ob_litter')
def _litter():
    """Fallen leaves."""
    S = 512; R = random.Random(4); dst = np.zeros((S, S, 4), np.float32); sp = spr('LeafSet027')
    for _ in range(90):
        a = R.uniform(0, 6.3); d = abs(R.gauss(0, 0.17)) * S; d = min(d, S * 0.4)
        paste(dst, R.choice(sp), S / 2 + math.cos(a) * d, S / 2 + math.sin(a) * d, S * R.uniform(0.05, 0.09), R.uniform(0, 6.3), R.uniform(0.5, 0.9), (0.8, 0.7, 0.6))
    return fin(dst, 0.8, 0.7, 0.9)

@made('ob_frost')
def _frost():
    S = 256; d = art.radial(S); n = pnoise(S, 5, 13, 5); f = pnoise(S, 64, 14, 2)
    o = sstep(0.2, 0.8, (1 - d) * 1.3 - n * 0.7) * (0.4 + 0.6 * f)
    return dict(c=np.ones((S, S, 3), np.float32) * col('#d8e0f0'), o=(o * 0.7).astype(np.float32), r=0.6)

@made('ob_lily')
def _lily():
    S = 256; y, x = (np.mgrid[0:S, 0:S].astype(np.float32) + 0.5) / S * 2 - 1; r = np.hypot(x, y); a = np.arctan2(y, x)
    o = ((r < 0.92 + 0.03 * np.sin(a * 9)) & (np.abs(a) > 0.12)).astype(np.float32)
    v = 0.5 + 0.5 * np.cos(a * 22); c = mix(np.ones((S, S, 3), np.float32) * col('#2e4a22'), col('#5a7a34'), np.clip(r * 0.6 + v * 0.15 + pnoise(S, 6, 2) * 0.3, 0, 1))
    return dict(c=c, o=blur(o, 1, False), n=nrm(v * 0.3 + r, 3), r=0.35)
