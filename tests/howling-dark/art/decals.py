# Decals laid over floors and walls: cracks, stains, scorch marks, puddles, paint and growth.
#   python3 tests/howling-dark/art/decals.py
# decals.webp is a 4x4 atlas of colour and coverage; decals_n.webp holds normal x, normal y and roughness.
# The order of CELLS must match DECALS in games/howling-dark/js/dressing.js.
import os, math
import numpy as np, cv2
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '../../../games/howling-dark/assets/tex')
N = 256
Y, X = (np.mgrid[0:N, 0:N].astype(np.float32) + .5) / N * 2 - 1
RAD = np.hypot(X, Y); ANG = np.arctan2(Y, X)


def noise(seed, lo=2, hi=48, slope=1.0, stretch=1.0):
    r = np.random.default_rng(seed)
    fy, fx = np.fft.fftfreq(N)[:, None] * N, np.fft.fftfreq(N)[None, :] * N * stretch
    f = np.sqrt(fx ** 2 + fy ** 2)
    amp = np.where((f >= lo) & (f <= hi), 1 / np.maximum(f, 1) ** slope, 0)
    a = np.fft.ifft2(np.fft.fft2(r.standard_normal((N, N))) * amp).real
    return np.clip(a / (a.std() * 2.5), -1, 1).astype(np.float32)


def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def blur(a, s): return cv2.GaussianBlur(a.astype(np.float32), (0, 0), s)
def blank(): return np.zeros((N, N), np.float32)
def full(v): return np.full((N, N), v, np.float32)
def col(c, k=None):
    c = np.array([int(c[i:i + 2], 16) / 255 for i in (1, 3, 5)], np.float32)
    o = np.broadcast_to(c, (N, N, 3)).copy()
    return o if k is None else o * k[..., None]
def mix(a, b, t): return a * (1 - t[..., None]) + b * t[..., None]
def px(x, y): return (int((x + 1) / 2 * N), int((y + 1) / 2 * N))
def line(im, pts, v=1., w=1): cv2.polylines(im, [np.int32([px(*p) for p in pts])], False, float(v), max(1, int(w)), cv2.LINE_AA)
def disc(im, x, y, r, v=1., w=-1): cv2.circle(im, px(x, y), max(1, int(r * N / 2)), float(v), w, cv2.LINE_AA)
def worn(seed, k=.5): return ss(-.1, .25, noise(seed, 6, 90, .9) + k - .3)
EDGE = ss(1.0, .82, np.maximum(abs(X), abs(Y)))


def blob(seed, r=.6, rough=.3): return r - RAD + noise(seed, 1, 12, 1.5) * rough + noise(seed + 100, 10, 40) * rough * .12


def crack():
    r = np.random.default_rng(1); im = blank()
    def grow(x, y, a, L, w, depth):
        pts = [(x, y)]
        for i in range(int(L / .04)):
            a += r.normal(0, .28); x += math.cos(a) * .04; y += math.sin(a) * .04
            if math.hypot(x, y) > .9: break
            line(im, [pts[-1], (x, y)], 1, w * (1 - i * .04 / L) + 1); pts.append((x, y))
            if depth and r.random() < .08: grow(x, y, a + r.choice([-1, 1]) * r.uniform(.5, 1.1), L * .5, w * .6, depth - 1)
    for i in range(4): grow(0, 0, i * 1.57 + r.uniform(-.4, .4), 1.0, 2.5, 2)
    halo = blur(im, 6) * 2.2
    A = np.clip(im * .95 + halo * .5 * ss(-.3, .5, noise(2, 8, 60)), 0, 1)
    return col('#1a1612'), A, -blur(im, 1.2) * 3, full(.9)


def stain():
    b = blob(3, .55, .35); n = noise(4, 4, 60)
    ring = np.exp(-((b - .03) / .025) ** 2) * .5
    A = np.clip(ss(0, .3, b) * (.55 + .3 * n) + ring * ss(-.2, .4, n), 0, .85)
    return col('#2a2018', 1 + .3 * n), A, n * .3, full(.75) - A * .3


def oil():
    b = blob(5, .5, .3); r = np.random.default_rng(6); im = blank()
    for _ in range(14):
        a, d = r.uniform(0, 6.3), r.uniform(.5, .82); disc(im, math.cos(a) * d, math.sin(a) * d, r.uniform(.008, .03))
    A = np.maximum(ss(0, .12, b), blur(im, 1))
    sheen = noise(7, 3, 10)
    C = np.dstack([.04 + .012 * np.sin(sheen * 9 + k * 2.1) for k in range(3)]) * (1 + ss(.2, 0, b)[..., None])
    return C, A * .75, blur(A, 3) * 2, full(.12) + .1 * noise(8, 4, 30)


def scorch():
    rays = noise(9, 3, 40); streak = np.interp(ANG, np.linspace(-3.2, 3.2, 40), np.random.default_rng(10).uniform(-1, 1, 40)).astype(np.float32)
    b = .62 - RAD + streak * .1 + rays * .15
    A = ss(0, .45, b) * .95
    C = mix(col('#3a3028'), col('#0c0a09'), ss(.05, .4, b))
    return C, A, rays * 1.5 * A, full(.95)


def puddle():
    b = blob(11, .62, .22)
    A = ss(-.08, .02, b) * (.55 + .4 * ss(0, .1, b))
    return col('#0a0c10'), A, noise(12, 10, 40) * .15, np.where(b > 0, .04, .35).astype(np.float32)


def scuff():
    r = np.random.default_rng(13); im = blank()
    for _ in range(70):
        x, y = r.normal(-.3, .2), r.normal(0, .25); L = r.uniform(.2, .8); bend = r.normal(.15, .1)
        line(im, [(x + L * t, y + bend * t * t) for t in np.linspace(0, 1, 8)], r.uniform(.2, .8), r.integers(1, 4))
    A = blur(im, .8) * ss(-.5, .3, noise(14, 6, 60)) * .8
    return col('#16140f'), A, -blur(im, 1) * 1.5, full(.6)


def hazard():
    band = (abs(Y) < .32) & (abs(X) < .92)
    s = ((X + Y) * 4) % 1 < .5
    C = np.where(s[..., None], col('#c89a20'), col('#16140f'))
    A = band * worn(15, .62) * .9
    return C * (1 + .15 * noise(16, 4, 60))[..., None], A.astype(np.float32), blur(A, 1) * .8, full(.6)


def chevron():
    im = blank()
    for k in (-.45, 0, .45):
        pts = np.int32([px(x, y + k) for x, y in ((-.55, .2), (0, -.2), (.55, .2), (.55, .38), (0, -.02), (-.55, .38))])
        cv2.fillPoly(im, [pts], 1., cv2.LINE_AA)
    for s in (-1, 1): line(im, [(s * .75, -.8), (s * .75, .85)], 1, 5)
    A = im * worn(17, .6) * .85
    return col('#d8d4c8'), A, blur(A, 1) * .8, full(.6)


def grate():
    box = np.maximum(abs(X), abs(Y))
    outer = ss(.86, .84, box); inner = ss(.72, .70, box)
    bars = ss(.25, .4, abs(((Y * 7) % 1) - .5)) ; bars = np.maximum(bars, ss(.05, .03, abs(X)))
    hole = inner * (1 - bars)
    n = noise(18, 4, 60)
    C = mix(col('#5a5c60', 1 + .3 * n), col('#080808'), hole)
    bolt = blank()
    for sx in (-1, 1):
        for sy in (-1, 1): disc(bolt, sx * .78, sy * .78, .035)
    H = blur(outer * 2 - hole * 4 + bolt * 1.5, 1.2)
    return C, outer, H, np.where(hole > .5, .9, .45 + .15 * n).astype(np.float32)


def moss():
    b = blob(19, .55, .45); n = noise(20, 12, 100, .8); m = noise(21, 4, 30)
    A = ss(0, .15, b + n * .25) * (.7 + .3 * ss(-.5, .5, n))
    C = mix(col('#2c3a14'), col('#5a6a24'), ss(-.6, .6, m + n * .5))
    return C, A, (n + m) * 2.5 * A, full(.95)


def leaves():
    r = np.random.default_rng(22); C = col('#6a4a20'); A = blank(); H = blank()
    pal = ['#7a5a28', '#8a6a34', '#5e3e20', '#6a6230', '#54422a', '#7e4a28']
    for _ in range(110):
        a, d = r.uniform(0, 6.3), abs(r.normal(0, .38))
        if d > .8: continue
        im = blank(); s = int(r.uniform(5, 10))
        cv2.ellipse(im, px(math.cos(a) * d, math.sin(a) * d), (s, s // 2), r.uniform(0, 180), 0, 360, 1., -1, cv2.LINE_AA)
        C = mix(C, col(pal[r.integers(6)], full(r.uniform(.7, 1.2))), im); A = np.maximum(A, im); H = H + im * r.uniform(.5, 1.5)
    return C, A, blur(H, 1.5) * 1.5, full(.7)


def frost():
    b = blob(23, .6, .4); r = np.random.default_rng(24); im = blank()
    def fern(x, y, a, L, d):
        for i in range(int(L / .03)):
            nx, ny = x + math.cos(a) * .03, y + math.sin(a) * .03; line(im, [(x, y), (nx, ny)], 1, 1 + d); x, y = nx, ny; a += r.normal(0, .08)
            if d and i % 3 == 2:
                for s in (-1, 1): fern(x, y, a + s * 1.0, L * .4 * (1 - i * .03 / L), d - 1)
    for i in range(14): fern(r.normal(0, .25), r.normal(0, .25), r.uniform(0, 6.3), r.uniform(.3, .6), 2)
    n = noise(25, 10, 100)
    A = np.clip(ss(-.1, .5, b) * (.6 + .4 * n) + blur(im, .7) * .35 * ss(.95, .5, RAD), 0, .92)
    return col('#dce8f4'), A, (n + blur(im, 1)) * 1.5, full(.5) - im * .3


def drips():
    """Runs down a wall from the top of the cell."""
    r = np.random.default_rng(26); im = blank()
    for _ in range(34):
        x = r.uniform(-.8, .8); L = r.uniform(.3, 1.7) * (1 - abs(x) * .6); w = r.integers(2, 9)
        pts = [(x + .01 * math.sin(t * 9 + x * 20), -.9 + L * t) for t in np.linspace(0, 1, 12)]
        for i in range(11): line(im, pts[i:i + 2], (1 - i / 11) * r.uniform(.5, 1), w * (1 - i / 14))
    top = ss(-.95, -.8, Y) * ss(-.3, -.85, Y) * ss(.9, .4, abs(X)) * .7
    A = np.clip(blur(im, 2.5) * 1.5 + top * (.6 + .5 * noise(27, 6, 60)), 0, .85)
    return col('#3a2818'), A, blur(im, 2) * .8, full(.55)


def sigil():
    """A sunburst inlaid in the floor."""
    im = blank()
    for rr, w in ((.86, 5), (.78, 2), (.3, 4), (.22, 2)): disc(im, 0, 0, rr, 1, w)
    disc(im, 0, 0, .14)
    for i in range(16):
        a = i * math.pi / 8; L = .74 if i % 2 == 0 else .55; w = .09 if i % 2 == 0 else .06
        pts = [px(math.cos(a - w) * .34, math.sin(a - w) * .34), px(math.cos(a) * L, math.sin(a) * L), px(math.cos(a + w) * .34, math.sin(a + w) * .34)]
        cv2.fillPoly(im, [np.int32(pts)], 1., cv2.LINE_AA)
    for i in range(48): a = i * math.pi / 24; disc(im, math.cos(a) * .82, math.sin(a) * .82, .012)
    n = noise(28, 6, 80)
    return col('#b08a48', 1 + .2 * n), im * (.75 + .25 * ss(-.6, 0, n)), blur(im, 1.2) * 2.5, full(.35) + .1 * n


def drift():
    b = blob(29, .6, .4); n = noise(30, 20, 110, .6); rip = np.sin((X * 14 + Y * 5 + noise(31, 2, 8) * 4))
    A = ss(-.05, .45, b + n * .12) * .85
    return col('#a08a68', 1 + .12 * n + .06 * rip), A, (rip * .8 + n * .6) * A, full(.95)


def glyph():
    """Rings and strokes of an older script, cut into stone."""
    r = np.random.default_rng(32); im = blank()
    for rr, w in ((.85, 3), (.6, 3), (.36, 3)):
        a0 = r.uniform(0, 360); cv2.ellipse(im, px(0, 0), (int(rr * N / 2),) * 2, 0, a0, a0 + r.uniform(250, 330), 1., w, cv2.LINE_AA)
    for i in range(22):
        a = i / 22 * 6.283; c, s = math.cos(a), math.sin(a); P = lambda u, v: (c * u - s * v, s * u + c * v)
        line(im, [P(.66, 0), P(.79, 0)], 1, 2)
        for _ in range(2):
            u = r.uniform(.67, .78); line(im, [P(u, 0), P(u + r.uniform(-.04, .04), r.choice([-1, 1]) * .05)], 1, 2)
    for i in range(7):
        a = i / 7 * 6.283; disc(im, math.cos(a) * .48, math.sin(a) * .48, r.uniform(.03, .07), 1, 2 if i % 2 else -1)
    disc(im, 0, 0, .1, 1, 3)
    return col('#c8d0e0'), im * (.6 + .4 * ss(-.7, .2, noise(33, 6, 80))), -blur(im, 1.2) * 2.5, full(.5)


CELLS = [crack, stain, oil, scorch, puddle, scuff, hazard, chevron, grate, moss, leaves, frost, drips, sigil, drift, glyph]

if __name__ == '__main__':
    CA = np.zeros((N * 4, N * 4, 4), np.float32); NA = np.zeros((N * 4, N * 4, 3), np.float32)
    for i, f in enumerate(CELLS):
        C, A, H, R = f(); A = np.clip(A, 0, 1) * (EDGE if f is not drips else ss(1, .9, np.maximum(abs(X), abs(Y))))
        H = H.astype(np.float32); gy, gx = np.gradient(H)
        n = np.dstack([-gx, gy, np.ones_like(H)]); n /= np.linalg.norm(n, axis=-1, keepdims=True)
        y, x = i // 4 * N, i % 4 * N
        CA[y:y + N, x:x + N] = np.dstack([np.clip(C, 0, 1), A]); NA[y:y + N, x:x + N] = np.dstack([n[..., :2] * .5 + .5, np.clip(R, 0, 1)])
    u8 = lambda a: (a * 255 + .5).astype(np.uint8)
    Image.fromarray(u8(CA), 'RGBA').save(f'{OUT}/decals.webp', quality=75, alpha_quality=80, method=6, exact=True)
    Image.fromarray(u8(NA)).save(f'{OUT}/decals_n.webp', quality=70, method=6)
    print(sum(os.path.getsize(f'{OUT}/decals{s}.webp') for s in ('', '_n')) // 1024, 'K')
