# Surfaces and modelling helpers for the rebuilt course craft.
import os, math, random, hashlib, json
import numpy as np, cv2
from common import *
from craftlib import *
from craftlib import mirror
import surf, fonts
from gentex import pnoise, blur, sstep, uv, h2n, cavity

VER = '4'


def _layer(name, f):
    name = 'c2_' + name; st = f'{surf.IMG}/{name}.v'
    if not (surf.has_image(name) and os.path.exists(st) and open(st).read() == VER):
        d = f(); c = np.clip(d.pop('c'), 0, 1).astype(np.float32); neutral = d.pop('neutral', True)
        h = d.pop('h', None)
        if h is not None: d['n'] = h2n(h.astype(np.float32), d.pop('bump', 3.0), wrap=d.get('tile', True))[..., :2] * 2 - 1
        d.setdefault('tile', True)
        surf.image(name, c, src='gen', **d)
        i = surf.info(name); i['neutral'] = neutral; json.dump(i, open(f'{surf.IMG}/{name}.json', 'w')); surf._ii[name] = i
        open(st, 'w').write(VER)
    return name


def _grey(v): return np.repeat(np.asarray(v, np.float32)[..., None], 3, -1)


def _split(R, x, y, w, h, k, out, mn):
    if k <= 0 or (w < 2 * mn and h < 2 * mn): out.append((x, y, w, h)); return
    if w >= h and w >= 2 * mn or h < 2 * mn:
        c = int(w * R.uniform(0.35, 0.65)); _split(R, x, y, c, h, k - 1, out, mn); _split(R, x + c, y, w - c, h, k - 1, out, mn)
    else:
        c = int(h * R.uniform(0.35, 0.65)); _split(R, x, y, w, c, k - 1, out, mn); _split(R, x, y + c, w, h - c, k - 1, out, mn)


def _skin(S=512, seed=3):
    """Aircraft skin: fine panel lines, fastener rows, access hatches and faint streaks."""
    R = random.Random(seed); H = np.ones((S, S), np.float32); V = np.ones((S, S), np.float32); Ro = np.full((S, S), 0.32, np.float32)
    rects = []; _split(R, 0, 0, S, S, 5, rects, 70)
    for x, y, w, h in rects:
        V[y:y + h, x:x + w] = R.uniform(0.94, 1.03); Ro[y:y + h, x:x + w] = R.uniform(0.26, 0.4)
        cv2.rectangle(H, (x, y), (x + w, y + h), 0.0, 2)
        if R.random() < 0.6:
            for t in range(10, w - 6, 12): cv2.circle(H, (x + t, y + 7), 1, 0.6, -1)
            for t in range(10, h - 6, 12): cv2.circle(H, (x + 7, y + t), 1, 0.6, -1)
        k = R.random()
        if k < 0.3:
            a, b, c, d = x + 18, y + 18, x + w - 18, y + h - 18
            cv2.rectangle(H, (a, b), (c, d), 0.3, 1)
            for p in ((a + 5, b + 5), (c - 5, b + 5), (a + 5, d - 5), (c - 5, d - 5)): cv2.circle(H, p, 2, 0.4, -1)
        elif k < 0.42:
            for t in range(y + 20, y + h - 20, 6): cv2.line(H, (x + 20, t), (x + w - 20, t), 0.2, 2)
    st = pnoise(S, (24, 3), seed, 3); n = pnoise(S, 6, seed + 1, 4)
    cav = cavity(H, 3, 1.5)
    c = V * (0.8 + 0.2 * cav) * (0.95 + 0.07 * st) * 0.8
    return dict(c=_grey(c), h=blur(H, 0.8), bump=2.0, r=np.clip(Ro + (n - 0.5) * 0.15 + (1 - cav) * 0.3, 0, 1), m=0.0, size=1.2)


def _scales(S=512, seed=5):
    """Overlapping machined scales for Kuang's hide."""
    x, y = uv(S); n = 16; R = rnd(seed)
    row = np.floor(y * n); fx = (x * n + (row % 2) * 0.5) % 1; fy = (y * n) % 1
    col_ = np.floor(x * n + (row % 2) * 0.5) % n
    val = R.random((n, n)).astype(np.float32)[row.astype(int) % n, col_.astype(int)]
    d = np.abs(fx - 0.5) * 1.2 + fy * 0.8
    h = np.clip(1 - d, 0, 1) * 0.7 + fy * 0.3
    edge = sstep(0.0, 0.12, np.minimum(np.minimum(fx, 1 - fx), fy))
    c = (0.55 + 0.35 * val) * (0.5 + 0.5 * edge)
    return dict(c=_grey(c), h=blur(h.astype(np.float32), 1.0), bump=5.0, r=(0.12 + 0.18 * val + (1 - edge) * 0.2).astype(np.float32), m=0.9, size=1.6)


def _sail(S=512, seed=7):
    """Ripstop sailcloth: a reinforcing grid, stitched seams and creases."""
    x, y = uv(S); g = ((x * 64) % 1 < 0.12) | ((y * 64) % 1 < 0.12)
    seam = sstep(0.012, 0.004, np.abs(((x * 4) % 1) - 0.5) )
    stitch = seam * (((y * 128) % 1) < 0.5)
    cr = pnoise(S, (6, 20), seed, 4); n = pnoise(S, 4, seed + 1, 4)
    panel = (np.floor(x * 4 + 0.5) % 4) % 2
    h = g * 0.15 + seam * 0.5 + cr * 0.6
    c = (0.7 + 0.08 * panel + 0.06 * g + 0.15 * (n - 0.5)) * (1 - 0.25 * seam) + stitch * 0.15
    return dict(c=_grey(c), h=blur(h.astype(np.float32), 0.7), bump=3.0, r=(0.55 + 0.2 * n).astype(np.float32), m=0.0, size=1.5)


def _gel(S=512, seed=9):
    """Gel-coated fibreglass: faint orange peel, a few shut lines and polish swirls."""
    n = pnoise(S, 48, seed, 2); m = pnoise(S, 5, seed + 1, 4)
    H = np.ones((S, S), np.float32) * 0.5 + n * 0.05
    L = np.zeros((S, S), np.float32)
    cv2.line(L, (0, 170), (S, 170), 1, 2); cv2.line(L, (300, 170), (300, S), 1, 2); cv2.line(L, (120, 0), (120, 170), 1, 2)
    c = (0.85 + 0.06 * (m - 0.5)) * (1 - 0.6 * L)
    return dict(c=_grey(c), h=blur(H - L * 0.5, 0.8), bump=2.5, r=(0.16 + 0.1 * m + L * 0.4).astype(np.float32), m=0.0, size=1.4)


def _worn(S=512, seed=11):
    """Old industrial enamel over steel: chipped patches, scratches, grime in the seams."""
    R = random.Random(seed); H = np.ones((S, S), np.float32); rects = []; _split(R, 0, 0, S, S, 3, rects, 140)
    for x, y, w, h in rects:
        cv2.rectangle(H, (x, y), (x + w, y + h), 0.0, 3)
        for p in ((x + 12, y + 12), (x + w - 12, y + 12), (x + 12, y + h - 12), (x + w - 12, y + h - 12)): cv2.circle(H, p, 4, 1.4, -1, cv2.LINE_AA)
    n = pnoise(S, 8, seed, 5); f = pnoise(S, 32, seed + 1, 3); cav = cavity(H, 6, 2)
    chip = sstep(0.74, 0.77, f * 0.6 + n * 0.4 + (1 - cav) * 0.3)
    sc = np.zeros((S, S), np.float32)
    for _ in range(25):
        x, y = R.randrange(S), R.randrange(S); a = R.uniform(0, 3.14); l = R.randrange(8, 50)
        cv2.line(sc, (x, y), (int(x + math.cos(a) * l), int(y + math.sin(a) * l)), 1, 1, cv2.LINE_AA)
    chip = np.maximum(chip, sc * 0.7)
    c = (0.8 + 0.08 * (n - 0.5)) * (0.7 + 0.3 * cav) * (1 - chip * 0.35)
    return dict(c=_grey(c), h=blur(H - chip * 0.2, 0.8), bump=2.5, r=np.clip(0.42 + (n - 0.5) * 0.25 + (1 - cav) * 0.3 - chip * 0.1, 0, 1), m=chip * 0.9, size=1.0)


def _mech(S=512, seed=13):
    """Dense machinery for recesses: ribs, pipes, blocks and grilles."""
    R = random.Random(seed); H = np.full((S, S), 0.1, np.float32); V = np.full((S, S), 0.3, np.float32); rects = []; _split(R, 0, 0, S, S, 7, rects, 28)
    for x, y, w, h in rects:
        k = R.random(); v = R.uniform(0.4, 1.0); lv = R.uniform(0.4, 1)
        if k < 0.4: H[y + 2:y + h - 2, x + 2:x + w - 2] = lv; V[y:y + h, x:x + w] = v
        elif k < 0.7:
            for t in range(y + 3, y + h - 4, 6): H[t:t + 3, x + 3:x + w - 3] = lv
            V[y:y + h, x:x + w] = v * 0.7
        else:
            for t in range(x + 4, x + w - 6, 10):
                for q in range(-3, 4): H[y:y + h, t + q] = lv * math.sqrt(1 - (q / 4) ** 2)
            V[y:y + h, x:x + w] = v
    cav = cavity(H, 4, 2)
    return dict(c=_grey(V * cav * 0.8), h=blur(H, 1), bump=5, r=(0.35 + 0.3 * (1 - cav)).astype(np.float32), m=0.8, size=0.8)


def _tread(S=256, seed=15):
    x, y = uv(S); ch = ((y * 8 + np.abs((x * 2) % 1 - 0.5) * 2) % 1) < 0.3
    gr = (np.abs((x * 3) % 1 - 0.5) < 0.06)
    h = 1 - (ch | gr).astype(np.float32); n = pnoise(S, 16, seed, 3)
    return dict(c=_grey(0.5 + 0.4 * h + 0.1 * n), h=blur(h, 1), bump=4, r=0.85, m=0.0, size=0.3)


def skin(c, r=None, m=0.0, sc=1.0, **k): return Mat(_layer('skin', _skin), c, r, m, sc=sc, **k)
def scales(c, r=None, sc=1.0, **k): return Mat(_layer('scales', _scales), c, r, None, sc=sc, **k)
def sail(c, sc=1.0, **k): return Mat(_layer('sail', _sail), c, sc=sc, **k)
def gel(c, r=None, sc=1.0, **k): return Mat(_layer('gel', _gel), c, r, 0.0, sc=sc, **k)
def worn(c, sc=1.0, **k): return Mat(_layer('worn', _worn), c, sc=sc, **k)
def mech(c='#6a6e76', sc=1.0, **k): return Mat(_layer('mech', _mech), c, sc=sc, **k)
def tread(c='#2a2a2c', **k): return Mat(_layer('tread', _tread), c, **k)


def decal(text, c='#e8e8e0', f='tech', wear=0.2, bg=None):
    """Lettering of our own, so that no shared picture is touched. -> (material, aspect)"""
    key = hashlib.md5(repr((text, c, f, wear, bg)).encode()).hexdigest()[:8]
    def mk():
        from PIL import Image, ImageDraw
        F = fonts.font(f, 80); b = F.getbbox(text); w, h = b[2] - b[0] + 24, b[3] - b[1] + 24
        im = Image.new('L', (w, h)); ImageDraw.Draw(im).text((12 - b[0], 12 - b[1]), text, font=F, fill=255)
        W = 256 if w / h > 2 else 128; H = max(32, int(2 ** round(math.log2(W * h / w))))
        a = np.asarray(im.resize((W, H), Image.LANCZOS), np.float32) / 255
        n = cv2.resize(pnoise(128, 16, len(text), 3), (W, H))
        col = np.ones((H, W, 3), np.float32) * np.array(hexc(c), np.float32)
        if bg: return dict(c=col * a[..., None] + np.array(hexc(bg), np.float32) * (1 - a[..., None]), tile=False, neutral=False, r=0.5)
        return dict(c=col, o=(a * (1 - wear * sstep(0.5, 0.75, n))).astype(np.float32), tile=False, neutral=False, r=0.6)
    n = _layer('t' + key, mk); i = surf.info(n)
    return (surf.pic(n) if bg else surf.pic(n, mode='decal', x=1.0)), i['w'] / i['h']


def tag(g, text, x, y, z, h, c='#e8e8e0', ry=0.0, f='tech', wear=0.2, bg=None):
    m, ar = decal(text, c, f, wear, bg); g.panel(m, x, y, z, h * ar, h, ry)


# ------------------------------------------------------------------ shapes
def hull(keys, n=24, m=16, e=0.7, eb=None, crease=None, caps=True):
    """Smooth closed body through keys (z, half width, top y, bottom y[, waist y[, x]]).
    The waist is where the section is widest. Returns a function-backed Shell."""
    return Shell(keys, e, eb if eb is not None else e, crease)


class Shell:
    def __init__(s, keys, e=0.7, eb=0.7, crease=None):
        K = []
        for k in keys:
            z, w, t, b = k[:4]; mid = k[4] if len(k) > 4 and k[4] is not None else (t + b) / 2; x = k[5] if len(k) > 5 else 0.0
            K.append((z, w, t, b, mid, x))
        s.f = curve(K); s.z0 = min(k[0] for k in K); s.z1 = max(k[0] for k in K); s.e, s.eb, s.crease = e, eb, crease
    def p(s, z, a, off=0.0):
        z, a = np.broadcast_arrays(A(z), A(a)); q = s.f(z); w, t, b, mid, cx = (q[..., i] for i in range(5))
        c, sn = np.cos(a), np.sin(a); e = np.where(sn < 0, s.eb, s.e)
        x = np.sign(c) * np.abs(c) ** e * w; y = np.sign(sn) * np.abs(sn) ** e * np.where(sn < 0, mid - b, t - mid)
        if s.crease: x, y = s.crease(z, a, x, y)
        P = np.stack([cx + x, mid + y, z], -1)
        return P + s.n(z, a) * A(off)[..., None] if np.any(A(off) != 0) else P
    def n(s, z, a):
        z, a = A(z), A(a); dz = (s.z1 - s.z0) * 0.004
        return norm(np.cross(s.p(z, a + 0.01) - s.p(z, a - 0.01), s.p(np.minimum(z + dz, s.z1), a) - s.p(np.maximum(z - dz, s.z0), a)))
    def skin(s, z0=None, z1=None, a0=0.0, a1=TAU, nz=24, na=24, off=0.0, caps=None, hole=None):
        z0 = s.z0 if z0 is None else z0; z1 = s.z1 if z1 is None else z1; full = abs(a1 - a0 - TAU) < 1e-6
        Z, An = np.meshgrid(np.linspace(z0, z1, nz + 1), np.linspace(a0, a1, na + 1), indexing='ij')
        P = s.p(Z, An, off); m = grid(P)
        if hole is not None:
            keep = ~hole(m.P[m.I].mean(1)); m = Mesh(m.P, m.N, m.UV, m.I[keep])
        ms = [m]
        if caps if caps is not None else full:
            for i, sg in ((0, -1), (-1, 1)):
                r = P[i, :-1]
                if np.ptp(r, 0).max() < 1e-4: continue
                c = r.mean(0); k = len(r); I = np.array([(0, 1 + j, 1 + (j + 1) % k) for j in range(k)])
                if sg < 0: I = I[:, ::-1]
                Q = np.vstack([c, r]); N = np.tile([0, 0, float(sg)], (k + 1, 1)); ms.append(Mesh(Q, N, boxuv(Q, N), I))
        return join(ms)
    def plate(s, z0, z1, a0, a1, t=0.02, nz=6, na=6, edge=0.12, lift=0.0, skew=0.0):
        ramp = lambda n: np.r_[0, np.linspace(edge, 1 - edge, max(2, n - 1)), 1]
        T_, U_ = np.meshgrid(ramp(nz), ramp(na), indexing='ij')
        k = np.minimum(np.minimum(T_, 1 - T_), np.minimum(U_, 1 - U_)); o = lift + t * np.clip(k / edge, 0, 1) - 0.2 * t
        return grid(s.p(z0 + (z1 - z0) * T_ + skew * (U_ - 0.5), a0 + (a1 - a0) * U_, o))
    def line(s, z0, z1, a, n=16, off=0.0, a1=None):
        t = np.linspace(0, 1, n); return s.p(z0 + (z1 - z0) * t, a + ((a if a1 is None else a1) - a) * t, off)
    def hoop(s, z, n=32, off=0.0, a0=0.0, a1=TAU): return s.p(np.full(n + 1, z), np.linspace(a0, a1, n + 1), off)
    def frame(s, z, a, off=0.0):
        p = s.p(z, a, off); n = s.n(z, a); y = norm(A((0, 0, 1)) - n * n[2]); x = np.cross(y, n)
        m = np.eye(4); m[:3, 0], m[:3, 1], m[:3, 2], m[:3, 3] = x, y, n, p; return m


def both(a0, a1):
    """An angular span on the +x side and its mirror on -x."""
    return ((a0, a1), (PI - a1, PI - a0))


def facet(st, outline, bev=0.01, seg=1, angle=30):
    """Bevelled faceted hull. st: [(z, w, h, y[, x])]."""
    return hard([sec(q[0], outline, q[1], q[2], q[3] if len(q) > 3 else 0, q[4] if len(q) > 4 else 0) for q in st], bev, seg, angle)


def wing(secs, n=8, flat=False, c0=0.0, c1=1.0, grow=1.0):
    """A foil, or the slice of its chord between c0 and c1 (for flaps and leading edges)."""
    S = [(x, y, z + c * c0, c * (c1 - c0), t * grow * (1 if c0 == 0 and c1 == 1 else max(0.35, 1 - abs((c0 + c1) / 2 - 0.3) * 1.2))) for x, y, z, c, t in secs]
    return foil(S, n, flat=flat)


def along(secs, f, lift=0.0):
    """Points at chord fraction f along a wing."""
    return [(x, y + lift * t, z + c * f) for x, y, z, c, t in secs]


def tyre(g, x, y, z, r, w, rim, rub=None, spokes=5, n=32, ri=0.62, kind='spoke', cap=None, caliper=None, both_sides=False):
    """A road wheel about x with a shouldered tyre, dished rim, spokes and brake disc. Face toward +x."""
    rub = rub or rubber('#1e1e20', 0.85); ri = r * ri; h = w / 2
    with g.at(x, y, z):
        side = [(ri, -h * 0.8), (ri + (r - ri) * 0.35, -h * 0.98), (ri + (r - ri) * 0.7, -h), (r * 0.97, -h * 0.9), (r, -h * 0.7)]
        g.lathe(rub, 0, 0, 0, side, n, axis='x', angle=60); g.lathe(rub, 0, 0, 0, [(a, -b) for a, b in side[::-1]], n, axis='x', angle=60)
        g.lathe(tread(), 0, 0, 0, [(r, -h * 0.7), (r * 1.004, 0), (r, h * 0.7)], n, axis='x', angle=60)
        for sd in ((1, -1) if both_sides else (1,)):
            with g.at(m=Sc(sd, 1, 1)):
                g.lathe(rim, 0, 0, 0, [(ri * 1.03, h * 0.8), (ri * 1.0, h * 0.9), (ri * 0.93, h * 0.88), (ri * 0.9, h * 0.7), (ri * 0.88, 0)], n, axis='x', angle=40)
                g.lathe(iron('#202022'), 0, 0, 0, [(ri * 0.9, h * 0.05), (0, h * 0.05)], 16, axis='x')
                g.lathe(steel('#8a8a8a', 0.35), 0, 0, 0, [(ri * 0.78, h * 0.25), (ri * 0.35, h * 0.25)], 20, axis='x')
                if caliper: g.cc(caliper, h * 0.3, ri * 0.6, ri * 0.3, h * 0.25, ri * 0.3, ri * 0.4, 0.01)
                if kind == 'disc':
                    g.lathe(rim, 0, 0, 0, [(ri * 0.92, h * 0.6), (ri * 0.7, h * 0.75), (ri * 0.3, h * 0.8), (0, h * 0.8)], n, axis='x', angle=40)
                    for i in range(spokes):
                        a = i * TAU / spokes; g.cyl(iron('#151515'), h * 0.74, math.cos(a) * ri * 0.6, math.sin(a) * ri * 0.6, ri * 0.13, h * 0.06, 8, axis='x')
                else:
                    for i in range(spokes):
                        for o in ((-0.13, 0.13) if kind == 'twin' else (0,)):
                            with g.at(rx=i * TAU / spokes + o):
                                ww = ri * (0.07 if kind == 'twin' else 0.13)
                                g.add(rim, prism([(-ww, ri * 0.2), (ww, ri * 0.2), (ww * 0.7, ri * 0.93), (-ww * 0.7, ri * 0.93)], h * 0.22, h * 0.05), T(h * 0.62, 0, 0) @ Ry(PI / 2))
                g.lathe(cap or rim, 0, 0, 0, [(ri * 0.3, h * 0.4), (ri * 0.28, h * 0.75), (ri * 0.2, h * 0.85), (0, h * 0.88)], 14, axis='x')
                for i in range(5):
                    a = i * TAU / 5; g.cyl(steel(), h * 0.75, math.cos(a) * ri * 0.22, math.sin(a) * ri * 0.22, ri * 0.035, h * 0.12, 6, axis='x')
        if not both_sides: g.lathe(iron('#202022'), 0, 0, 0, [(0, -h * 0.6), (ri, -h * 0.8)], 14, axis='x')


def fender(g, mat, inner, x, y, z, r, w, a0, a1, n=18, lip=0.04, drop=0.0):
    """A crowned mudguard over a wheel. Angles from straight up, positive toward +z."""
    th, u = np.meshgrid(np.linspace(a0, a1, n + 1), np.linspace(-1, 1, 9), indexing='ij')
    rr = r - lip * np.abs(u) ** 3 - drop * np.maximum(u, 0) ** 4
    P = np.stack([x + u * w / 2, y + rr * np.cos(th), z + rr * np.sin(th)], -1)
    m = outward(grid(P), (x, y, z)); g.add(mat, m); g.add(inner, m.flip())
    for j in (0, -1): g.tube(mat, P[:, j], 0.008, 4)


def coil(g, a, b, r, mat, spring_c=None, turns=8):
    a, b = A(a), A(b); d = b - a
    g.rod(mat, a, a + d * 0.6, r * 0.55, 10); g.rod(chrome(r=0.15), a + d * 0.5, b, r * 0.3, 8)
    spring(g, spring_c or mat, a + d * 0.12, a + d * 0.88, r, r * 0.16, turns)
    for t in (0.1, 0.9): g.rod(mat, a + d * (t - 0.02), a + d * (t + 0.02), r * 1.15, 10)
    g.ball(mat, *a, r * 0.6, 8); g.ball(mat, *b, r * 0.6, 8)


def hose(g, mat, pts, r, n=6, k=5): g.tube(mat, spline(pts, k), r, n, caps=False)


def bolts(g, mat, pts, r=0.01, axis='y'):
    for p in pts: g.cyl(mat, *p, r, r * 0.7, 6, axis=axis, caps='t')


def bucket(g, lea, shell, w=0.48, d=0.46, h=0.6, lean=0.25, trim=None, head=True):
    """A bolstered seat; the sitting surface is at y=0, facing -z."""
    g.add(shell, superellipsoid(w, 0.1, d, 0.4, n=16, m=8), T(0, -0.1, 0))
    g.add(lea, cushion(w * 0.62, 0.08, d * 0.92, 0.4), T(0, -0.08, 0))
    for s in (-1, 1): g.add(lea, superellipsoid(w * 0.22, 0.13, d, 0.7, n=10, m=6), T(s * w * 0.4, -0.03, 0))
    with g.at(0, -0.04, d / 2 - 0.02, rx=lean):
        g.add(shell, superellipsoid(w, h, 0.08, 0.4, n=16, m=10), T(0, h / 2, 0.05))
        for i in range(4): g.add(lea, superellipsoid(w * 0.6, h / 4 * 0.95, 0.08, 0.5, n=10, m=6), T(0, h * (i + 0.5) / 4, 0.0))
        for s in (-1, 1):
            g.add(lea, superellipsoid(w * 0.22, h * 0.85, 0.14, 0.7, n=10, m=8), T(s * w * 0.4, h * 0.45, -0.01))
            if trim: g.cc(trim, s * w * 0.18, h * 0.5, -0.045, 0.04, h * 0.9, 0.01, 0)
        if head: g.add(lea, superellipsoid(w * 0.55, 0.18, 0.1, 0.6, n=12, m=8), T(0, h + 0.1, 0.03))


def lamp(g, x, y, z, r, c='#fff4e0', e=6, axis='-z', rim=None, d=0.06):
    g.cyl(rim or chrome(), x, y, z, r * 1.15, d, 16, axis=axis, bev=r * 0.1)
    v = {'z': (0, 0, 1), '-z': (0, 0, -1), 'x': (1, 0, 0), '-x': (-1, 0, 0), 'y': (0, 1, 0)}[axis]
    g.cyl(glow(c, e), x + v[0] * d, y + v[1] * d, z + v[2] * d, r * 0.9, 0.006, 16, axis=axis)


def jet(g, x, y, z, r, L, mat, hot, e=8, n=16, petals=10):
    """Turbine exhaust with overlapping petals, opening toward +z."""
    zlathe(g, mat, [(r * 0.95, z), (r * 1.05, z + L * 0.2), (r * 1.02, z + L * 0.4)], x, y, n, angle=40)
    for i in range(petals):
        a = i * TAU / petals; da = TAU / petals * 0.56
        P = lambda rr, zz, aa: (x + math.cos(aa) * rr, y + math.sin(aa) * rr, zz)
        k = 1.0 + 0.03 * (i % 2)
        Q = A([[P(r * 1.02 * k, z + L * 0.35, a - da), P(r * 1.02 * k, z + L * 0.35, a + da)], [P(r * 0.82 * k, z + L, a - da * 0.9), P(r * 0.82 * k, z + L, a + da * 0.9)]])
        m = outward(grid(Q), (x, y, z + L / 2)); g.add(mat, m); g.add(iron('#1a1a1a'), m.flip())
    zlathe(g, glow(hot, e * 0.3), [(r * 0.8, z + L * 0.9), (r * 0.75, z + L * 0.2)], x, y, n)
    g.add(glow(hot, e), disc(r * 0.76, n), T(x, y, z + L * 0.2) @ Rx(PI / 2))
    zlathe(g, iron('#2a2a2a'), [(r * 0.3, z + L * 0.2), (0.0, z + L * 0.7)], x, y, 10)


def grime(g, n0=0, y0=0.0, y1=0.6, k=0.55, tint=(1.0, 0.95, 0.9)):
    """Darken everything added since part n0 toward the ground."""
    for p in g.parts[n0:]:
        if p.mat.mode in ('emit', 'glass', 'decal', 'screen', 'pulse'): continue
        t = np.clip((p.mesh.P[:, 1] - y0) / (y1 - y0), 0, 1)[:, None]
        c = (k + (1 - k) * t) * (np.array(tint) + (1 - np.array(tint)) * t)
        p.mesh = p.mesh.copy(); p.mesh.C = c if p.mesh.C is None else p.mesh.C * c
