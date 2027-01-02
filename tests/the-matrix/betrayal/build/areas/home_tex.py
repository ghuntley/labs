"""Surfaces of the Oracle's apartment."""
from texlib import *

R = random.Random(17)


def petal(cx, cy, a, L, W, n=10):
    pts = []
    for s in (1, -1):
        for i in (range(n + 1) if s > 0 else range(n, -1, -1)):
            t = i / n; w = W * math.sin(math.pi * t) ** 0.8 * s; r = L * t
            pts.append((cx + math.cos(a) * r - math.sin(a) * w, cy + math.sin(a) * r + math.cos(a) * w))
    return pts


def blossom(d, x, y, r, col, dark, mid, n=6, rot=0.0):
    for ring, (k, c) in enumerate(((1.0, dark), (0.9, col), (0.6, dark), (0.52, col))):
        for i in range(n):
            a = rot + (i + 0.5 * (ring // 2)) / n * math.tau; d.polygon(petal(x, y, a, r * k, r * k * 0.36), fill=c)
    d.ellipse([x - r * .2, y - r * .2, x + r * .2, y + r * .2], fill=mid)
    for i in range(8):
        a = i * 0.785; px, py = x + math.cos(a) * r * .13, y + math.sin(a) * r * .13; d.ellipse([px - r * .04, py - r * .04, px + r * .04, py + r * .04], fill=dark)


# ---------------------------------------------------------------- kitchen wallpaper: dense green and gold flowers
N = 1024
im, d = canvas(N, N, rgb('#8a8c58'))
items = []
for i in range(900): items.append(('leaf', R.uniform(0, N), R.uniform(0, N), R.uniform(30, 70), R.uniform(0, 6.3), R.choice(['#66743e', '#74804a', '#8e9050', '#5c6c3c', '#a09c5a', '#7a8450'])))
for i in range(6):
    for j in range(6): items.append(('big', (i + 0.5 * (j % 2)) * N / 6 + R.uniform(-40, 40), j * N / 6 + R.uniform(-40, 40), R.uniform(48, 66), R.uniform(0, 6.3), R.choice(['#c0a85a', '#b4a058', '#c4b878', '#aaa060'])))
for i in range(110): items.append(('small', R.uniform(0, N), R.uniform(0, N), R.uniform(18, 32), R.uniform(0, 6.3), R.choice(['#cfc08a', '#b8a868', '#a8b080'])))
for kind, x, y, r, a, c in items:
    for ox in (-N, 0, N):
        for oy in (-N, 0, N):
            X, Y = x + ox, y + oy
            if not (-120 < X < N + 120 and -120 < Y < N + 120): continue
            if kind == 'leaf':
                d.polygon(petal(X, Y, a, r, r * 0.26), fill=rgb(c)); d.line([X, Y, X + math.cos(a) * r * .9, Y + math.sin(a) * r * .9], fill=rgb(c, 1.18), width=2)
            elif kind == 'big': blossom(d, X, Y, r, rgb(c), rgb(c, 0.72), rgb('#7a6a38'), 9, a)
            else: blossom(d, X, Y, r, rgb(c), rgb(c, 0.75), rgb('#8a7040'), 5, a)
a = arr(im.filter(ImageFilter.GaussianBlur(1.6)), N)
ink = blur(lum(a), 2)
age = arr(scan('decrepit_wallpaper'), N); age = z(lum(age))
a = grade(a, sat=1.0, con=0.9, mean=0.5, tint=(1.04, 1.0, 0.9)) * (1 + 0.035 * age)[..., None]
y, x = grid(N); seam = ss(0.004, 0.0, np.minimum((x * 2) % 1, 1 - (x * 2) % 1))
a = a * (1 - 0.18 * seam)[..., None]
write('home_paper', a, h=ink * 1.2 + age * 0.03 - seam * 0.3, k=1.5, rough=0.72 - 0.25 * (ink - ink.mean()) + 0.04 * age, ao=1 - 0.3 * seam, npx=512)

# ---------------------------------------------------------------- waiting room paper: faint damask stripes
N = 512; y, x = grid(N)
u, v = (x * 4) % 1 - 0.5, (y * 4 + (np.floor(x * 4) % 2) * 0.5) % 1 - 0.5
r_, t_ = np.hypot(u * 1.3, v), np.arctan2(v, u)
ogee = np.abs(np.abs(u) - 0.25 * (1 + np.cos(v * math.tau)) * 0.9)
motif = ss(0.03, 0.0, ogee) * 0.8 + ss(0.02, -0.02, r_ - (0.12 + 0.05 * np.cos(t_ * 4)))
stripe = 0.5 + 0.5 * np.cos(x * 32 * math.tau)
pl = lum(arr(scan('beige_wall_002'), N)); pl = z(pl - blur(pl, 20))
a = np.ones((N, N, 3), np.float32) * C('#c4c6ac') * (1 - 0.07 * motif - 0.015 * stripe + 0.025 * pl)[..., None]
write('home_damask', a, h=blur(motif, 1.2) * 0.4 + pl * 0.05, k=1.5, rough=0.78 - 0.15 * motif + 0.03 * pl, ao=1.0, npx=256)

# ---------------------------------------------------------------- kitchen tile: green glaze with a pale rosette
N = 1024; T = 4; y, x = grid(N)
col, h, face, rnd = tiles(T, T, ['#5a7a68', '#62826c', '#56766a', '#68866e'], '#7a7c6a', gw=0.022, seed=5, var=0.05, dirt=0.25, bevel=0.05, n=N)
u, v = (x * T) % 1 - 0.5, (y * T) % 1 - 0.5; r_, t_ = np.hypot(u, v), np.arctan2(v, u)
def ring(rad, w=0.012): return ss(w, w * 0.4, np.abs(r_ - rad))
def dots(n, rad, s):
    k = np.round(t_ / math.tau * n) / n * math.tau; return ss(s, s * 0.6, np.hypot(u - np.cos(k) * rad, v - np.sin(k) * rad))
def pet(n, r0, r1, w):
    k = ((t_ / math.tau * n) % 1 - 0.5) * math.tau / n * r_; t = (r_ - r0) / (r1 - r0); half = w * np.sin(np.clip(t, 0, 1) * math.pi)
    return ss(0.006, -0.004, np.abs(k) - half) * ((t > 0) & (t < 1))
cu, cv = 0.5 - np.abs(u), 0.5 - np.abs(v); cr, ct = np.hypot(cu, cv), np.arctan2(cv, cu)
corner = ss(0.012, 0.004, np.abs(cr - (0.13 + 0.03 * np.cos(ct * 12)))) + ss(0.05, 0.04, cr)
pat = np.clip(ring(0.36) + ring(0.31, 0.007) + dots(24, 0.335, 0.011) + pet(12, 0.13, 0.29, 0.028) * (1 - 0.7 * pet(12, 0.17, 0.26, 0.01)) + ring(0.11) + pet(8, 0.02, 0.1, 0.02) + dots(12, 0.12 + 0.0, 0.0 + 0.001) + corner, 0, 1)
pat = pat * (0.65 + 0.35 * noise(N, 32, 8, 3))
glaze = noise(N, 16, 9, 4)
col = mix(col * (0.9 + 0.2 * glaze)[..., None], C('#a9b89a'), pat * 0.6 * face)
grime_ = ss(0.45, 0.9, noise(N, 4, 10, 5))
col = col * (1 - 0.2 * grime_)[..., None]
hh = np.clip(h, 0, 1) * (0.9 + 0.06 * pat + 0.04 * glaze)
write('home_tile', col, h=hh, k=3.0, relief=True, rough=(0.16 + 0.22 * grime_ + 0.06 * rnd[..., 0] + 0.05 * pat) * face + 0.9 * (1 - face), ao=0.6 + 0.4 * face, opx=512, kb=110)

# ---------------------------------------------------------------- worn painted cabinetry and enamel, tinted per vertex
N = 512; y, x = grid(N)
grain = lum(arr(scan('fine_grained_wood'), N)); grain = z(grain - blur(grain, 16))
brush = z(noise(N, 6, 21, 3, fx=96)); broad = noise(N, 4, 22, 5)
chip = ss(0.86, 0.88, noise(N, 24, 23, 4) * 0.6 + noise(N, 5, 24, 3) * 0.4)
a = (0.86 + 0.005 * grain + 0.004 * brush + 0.07 * (broad - 0.5))[..., None] * np.ones(3, np.float32)
a = mix(a, C('#c8b8a0'), chip * 0.6)
write('home_paint', a, h=0.015 * grain + 0.02 * brush + 0.3 * broad - 0.2 * chip, k=1.5, rough=0.42 + 0.16 * (broad - 0.5) + 0.04 * brush + 0.3 * chip, ao=1 - 0.2 * chip, npx=512)

# enamel: faint mottling, baked-on stains and fine crazing
d1, d2, _ = cells(N, 28, 3); craze = ss(0.05, 0.0, d2 - d1) * ss(0.5, 0.7, noise(N, 4, 31))
stain = ss(0.55, 0.95, noise(N, 5, 32, 5)); fine = noise(N, 64, 33, 2)
a = np.ones((N, N, 3), np.float32) * 0.9 * (0.97 + 0.05 * fine)[..., None]
a = mix(a, C('#b09a70'), stain * 0.22) * (1 - 0.12 * craze)[..., None]
write('home_enamel', a, h=noise(N, 32, 34, 2) * 0.15 - craze * 0.1, k=1.5, rough=0.2 + 0.25 * stain + 0.06 * fine + 0.2 * craze, ao=1.0, npx=256)

# laminate with a flecked pattern and scuffs
fl = noise(N, 128, 41, 1); fl2 = noise(N, 48, 42, 2); scuff = ss(0.5, 0.9, noise(N, 4, 43, 5))
a = np.ones((N, N, 3), np.float32) * (0.82 + 0.12 * (fl2 - 0.5) + 0.1 * ss(0.7, 0.8, fl))[..., None]
write('home_lam', a, h=fl2 * 0.1, k=1.0, rough=0.3 + 0.2 * scuff + 0.05 * fl, ao=1.0, npx=256)

# ---------------------------------------------------------------- floor, wood, cloth
scanned('home_lino', 'linoleum_brown', px=512, grade=lambda a: grade(a, sat=0.9, con=1.8, tint=(1.08, 0.86, 0.78), mean=0.36), rough=(0.42, 0.1), lift=0.08, npx=256)
scanned('home_wood', 'walnut_veneer', px=512, grade=lambda a: neutral(a, 0.62, 1.5, 0.55), rough=(0.42, 0.08), lift=0.07, npx=256)
scanned('home_velvet', 'velour_velvet', px=512, grade=lambda a: neutral(a, 0.7, 1.6, 0.0), rough=(0.85, 0.06), lift=0.12, npx=256)
scanned('home_check', 'gingham_check', px=256, grade=lambda a: neutral(a, 0.72, 0.8, 0.0), rough=(0.85, 0.05), lift=0.1, npx=256)

# ---------------------------------------------------------------- rug: a faded Persian field
W, H = 1024, 840; S2 = 2
im, d = canvas(W * S2, H * S2, rgb('#84402e')); w2, h2 = W * S2, H * S2
red, navy, ivory, gold, sage, dk = map(rgb, ('#8a4030', '#4a3a3a', '#b09a78', '#a07a48', '#70704e', '#4a2a20'))
k = 0
for wd, c in ((30, dk), (14, gold), (26, ivory), (150, navy), (26, ivory), (14, gold), (20, dk)):
    d.rectangle([k, k, w2 - k, h2 - k], fill=c); k += wd
def along(off, step, fn):
    for X in np.arange(off, w2 - off + 1, (w2 - 2 * off) / round((w2 - 2 * off) / step)): fn(X, off); fn(X, h2 - off)
    for Y in np.arange(off + step, h2 - off - 1, (h2 - 2 * off) / round((h2 - 2 * off) / step)): fn(off, Y); fn(w2 - off, Y)
along(57, 40, lambda X, Y: d.polygon([(X, Y - 10), (X + 10, Y), (X, Y + 10), (X - 10, Y)], fill=red))
along(233, 40, lambda X, Y: d.polygon([(X, Y - 10), (X + 10, Y), (X, Y + 10), (X - 10, Y)], fill=navy))
cnt = [0]
def bord(X, Y):
    cnt[0] += 1
    for i in range(4): d.polygon(petal(X, Y, i * 1.5708 + 0.785, 70, 14), fill=sage)
    blossom(d, X, Y, 52, red if cnt[0] % 2 else gold, dk, ivory, 8)
along(145, 150, bord)
field = k
for i, X in enumerate(range(field + 40, w2 - field, 90)):
    for j, Y in enumerate(range(field + 40, h2 - field, 90)):
        X2 = X + (45 if j % 2 else 0)
        if X2 > w2 - field - 30: continue
        for q in range(4): d.polygon(petal(X2, Y, q * 1.5708, 34, 9), fill=dk if (i + j) % 2 else sage)
        d.ellipse([X2 - 8, Y - 8, X2 + 8, Y + 8], fill=gold if (i + j) % 3 else ivory)
cx, cy = w2 / 2, h2 / 2
def medal(cx, cy, s, cols):
    for i, c in enumerate(cols):
        q = s * (1 - i * 0.17); d.polygon([(cx + math.cos(t) * q * 1.25 * (1 + 0.08 * math.cos(t * 16)), cy + math.sin(t) * q * (1 + 0.08 * math.cos(t * 16))) for t in np.linspace(0, math.tau, 200)], fill=c)
for sx, sy in ((0, 0), (1, 0), (0, 1), (1, 1)):
    m, md = canvas(w2, h2, 0, 'L'); layer, ld = canvas(w2, h2, navy); X, Y = (w2 - field if sx else field), (h2 - field if sy else field)
    md.pieslice([X - 420, Y - 420, X + 420, Y + 420], 0, 360, fill=255); md.rectangle([0, 0, w2, field], fill=0); md.rectangle([0, h2 - field, w2, h2], fill=0); md.rectangle([0, 0, field, h2], fill=0); md.rectangle([w2 - field, 0, w2, h2], fill=0)
    for rr, c in ((400, gold), (385, navy), (300, ivory), (290, red), (200, navy)): ld.ellipse([X - rr, Y - rr, X + rr, Y + rr], fill=c)
    blossom(ld, X, Y, 180, gold, dk, ivory, 12); im.paste(layer, (0, 0), m)
for s in (-1, 1): medal(cx + s * 560, cy, 90, [gold, navy, ivory])
medal(cx, cy, 400, [gold, navy, ivory, red, navy])
for i in range(16):
    t = i / 16 * math.tau; blossom(d, cx + math.cos(t) * 375, cy + math.sin(t) * 300, 26, ivory, dk, gold, 6)
blossom(d, cx, cy, 120, gold, dk, ivory, 12)
a = arr(im, (W, H))
carp = arr(scan('dirty_carpet'), 512); pile = z(lum(carp) - blur(lum(carp), 8)); pile = np.tile(pile, (2, 2))[:H, :W]
worn = fit(noise(512, 3, 51, 5), (W, H)); abrash = fit(noise(512, 40, 52, 2, fx=1), (W, H))
a = grade(a, sat=0.75, con=0.65, mean=0.36) * (1 + 0.1 * pile + 0.15 * (abrash - 0.5))[..., None]
a = mix(a, C('#7a6a58'), ss(0.4, 0.9, worn) * 0.4)
write('home_rug', a, h=pile * 0.08 + blur(lum(a), 2), k=2.5, rough=0.92 - 0.1 * worn, ao=np.clip(0.9 + 0.06 * pile, 0, 1), npx=512, q=72)

# ---------------------------------------------------------------- hammered copper relief: three rosettes
W, H = 768, 336
y, x = (np.mgrid[0:H, 0:W].astype(np.float32) + 0.5); cw = W / 3
u, v = ((x % cw) / cw - 0.5) * 2, (y / H - 0.5) * 2 * 1.1
r_, t_ = np.hypot(u, v), np.arctan2(v, u)
def lobe(n, r0, r1, ph=0):
    t = np.clip((r_ - r0) / (r1 - r0), 0, 1); c = np.abs(((t_ + ph) / math.tau * n) % 1 - 0.5) * 2; w = np.maximum(np.sin(t * math.pi), 0) ** 0.6
    return np.sqrt(np.clip(1 - (c / np.maximum(w, 1e-3)) ** 2, 0, 1)) * (0.5 + 0.5 * w)
sq = np.maximum(np.abs(u), np.abs(v) / 1.1)
nz = fit(noise(512, 24, 61, 4), (W, H)); fine = fit(noise(512, 96, 62, 2), (W, H))
h = 0.25 + np.maximum(0.5 * lobe(16, 0.25, 0.86), 0.7 * lobe(10, 0.08, 0.55, 0.3)) + 0.5 * np.exp(-(r_ / 0.13) ** 2) + 0.25 * np.exp(-((r_ - 0.88) / 0.04) ** 2)
h += 0.35 * np.sqrt(np.clip(1 - ((np.abs(u) - 0.8) ** 2 + (np.abs(v) - 0.9) ** 2) / 0.03, 0, 1)) + 0.12 * nz * ss(0.9, 1.0, r_) + 0.4 * ss(0.9, 0.97, sq)
h = span(blur(h + 0.15 * nz + 0.05 * fine, 1.2), 0.5, 99.7)
high = ss(0.35, 0.75, h + (h - blur(h, 10)) * 2.5)
a = mix(C('#5a3420'), C('#d89a68'), high) * (0.9 + 0.2 * fine)[..., None]
write('home_relief', a, h=h, k=10, relief=True, rough=0.55 - 0.25 * high + 0.08 * (nz - 0.5), ao=cavity(h, 2.0), metal=ss(0.3, 0.5, high), npx=512, kb=120)

# ---------------------------------------------------------------- daylight beyond the windows
N = 256; y, x = grid(N)
sky = mix(C('#f4f6f0'), C('#d8dcc8'), y)
bld = ss(0.35, 0.45, y + 0.1 * (np.floor(x * 5) % 2)) * (0.75 + 0.25 * ((x * 20) % 1 > 0.4) * ((y * 12) % 1 > 0.4))
tree = ss(0.5, 0.65, noise(N, 4, 71, 5) + 0.4 * (y - 0.6))
a = mix(sky, C('#b8b4a4'), bld * 0.6); a = mix(a, C('#8a9a70'), tree * 0.7)
picture('home_view', blur(a, 5))

# ---------------------------------------------------------------- labels, spines, pictures and papers
S = Sheet('home_sheet', 1024, pad=4, bg=(120, 110, 95))


def box_label(bg, fg, name, sub, seed):
    def f(d, w, h, im):
        r = random.Random(seed); d.rectangle([0, 0, w, h], fill=rgb(bg)); d.rectangle([0, h * .62, w, h], fill=rgb(fg, 0.9))
        d.ellipse([w * .2, h * .36, w * .8, h * .78], fill=rgb(fg)); d.ellipse([w * .26, h * .4, w * .74, h * .74], fill=rgb(bg, 1.25))
        for i in range(14): px, py = w * r.uniform(.34, .66), h * r.uniform(.47, .67); d.ellipse([px - 6, py - 5, px + 6, py + 5], fill=rgb('#c89a50', r.uniform(.7, 1.1)))
        label(d, (w / 2, h * .18), name, 30, rgb(fg), 'serif', w - 12); label(d, (w / 2, h * .88), sub, 13, rgb(bg), 'sans', w - 10)
        return np.asarray(im.convert('RGB')).astype(np.float32) / 255 * (0.85 + 0.15 * fit(noise(128, 6, seed), (w, h)))[..., None]
    return f


for i, (bg, fg, n, s) in enumerate([('#a83a28', '#f0e0b8', 'OATS', 'ROLLED WHOLE'), ('#d8a830', '#6a2a18', 'Flakes', 'TOASTED CORN'), ('#e8e0cc', '#2a4a7a', 'FLOUR', 'PLAIN WHITE'), ('#3a6a4a', '#f0e8c8', 'Tea', 'BREAKFAST BLEND'),
                                    ('#e8e4d8', '#a83a28', 'SUGAR', 'GRANULATED'), ('#5a3a28', '#e8c890', 'Cocoa', 'DUTCH PROCESS'), ('#2e5a8a', '#f0f0e8', 'RICE', 'LONG GRAIN'), ('#c86a28', '#fff0d0', 'Pasta', 'SEMOLINA')]):
    S.add(f'box{i}', 120, 160, box_label(bg, fg, n, s, i), rough=0.6)


def tin_label(bg, fg, name):
    def f(d, w, h, im):
        d.rectangle([0, 0, w, h], fill=rgb(bg)); d.rectangle([0, 8, w, 14], fill=rgb(fg)); d.rectangle([0, h - 14, w, h - 8], fill=rgb(fg))
        for c in (w * .25, w * .75): label(d, (c, h / 2), name, 22, rgb(fg), 'serif', w * .45)
    return f


for i, (bg, fg, n) in enumerate([('#8a2a20', '#e8d8b0', 'Coffee'), ('#2a4a3a', '#d8c080', 'Biscuits'), ('#d8ccb0', '#7a3a28', 'Salt'), ('#3a4a6a', '#e8e0c8', 'Honey')]):
    S.add(f'tin{i}', 160, 80, tin_label(bg, fg, n), rough=0.35)


SPINES = ['#6a2a22', '#2e4a3a', '#2a3a5a', '#8a6a30', '#5a3a50', '#b0a080', '#3a3a36', '#6a4a2a', '#7a5a3a', '#4a5a6a', '#a04a2a', '#c8b890']
def spine(i):
    def f(d, w, h, im):
        c = SPINES[i]; g = rgb('#d8c088') if i not in (5, 11) else rgb('#3a2a20'); d.rectangle([0, 0, w, h], fill=rgb(c))
        for yy in (14, 22, h - 22, h - 14): d.rectangle([0, yy, w, yy + 2], fill=g)
        if i % 3 == 0: d.rectangle([3, 40, w - 3, 80], fill=rgb(c, 0.6))
        for yy in range(46, 130, 9): d.rectangle([w / 2 - 3, yy, w / 2 + 3, yy + 5], fill=g)
        a = np.asarray(im.convert('RGB')).astype(np.float32) / 255; yy, xx = grid(h, w)
        return a * (0.7 + 0.35 * np.sin(xx * math.pi))[..., None]
    return f
for i in range(12): S.add(f'spine{i}', 28, 180, spine(i), rough=0.6)


def painting(i):
    """Loose oil sketches: landscapes and still lifes built from many soft strokes."""
    def f(d, w, h, im):
        r = random.Random(100 + i); n = np.random.default_rng(i); yy, xx = grid(h, w)
        skies = [('#8a9aa0', '#d8c8a0'), ('#6a7a8a', '#c8b8a0'), ('#a8a088', '#e0c890'), ('#5a6a70', '#b0a890')]
        if i < 4:
            s0, s1 = skies[i]; a = mix(C(s0), C(s1), np.clip(yy * 1.8, 0, 1))
            for k, (base, c) in enumerate(((0.5, '#6a7478'), (0.6, '#5a6448'), (0.72, '#4a5030'), (0.85, '#6a5a38'))):
                ridge = base + 0.12 * (fit(noise(128, 3, i * 10 + k, 4), (w, h))[5] - 0.5) * (2 - k * 0.4)
                a = mix(a, C(c) * (0.8 + 0.4 * fit(noise(128, 8, k + i * 7, 4), (w, h)))[..., None], ss(-0.01, 0.01, yy - ridge[None]))
            for t in range(5):
                tx, ty, tr = r.uniform(.1, .9), r.uniform(.55, .75), r.uniform(.05, .12); m = ss(tr, tr * .7, np.hypot(xx - tx, (yy - ty) * 0.8) + 0.03 * fit(noise(128, 16, t, 2), (w, h)))
                a = mix(a, C('#3a4428') * (0.7 + 0.8 * np.clip(1 - (xx - tx + tr) / (2 * tr), 0, 1))[..., None], m)
        else:
            a = mix(C('#2a2018'), C('#5a4430'), np.clip(1 - np.hypot(xx - .4, yy - .4), 0, 1)); a = mix(a, C('#6a5040'), ss(0.68, 0.7, yy))
            for k in range(5):
                fx, fy, fr = r.uniform(.3, .7), r.uniform(.6, .72), r.uniform(.07, .11); dd = np.hypot(xx - fx, yy - fy); c = C(r.choice(['#a83a20', '#c8a040', '#7a8a40', '#c86a28']))
                a = mix(a, c * np.clip(1.2 - 1.3 * np.hypot(xx - fx + fr * .4, yy - fy + fr * .4) / (fr * 1.6), 0.15, 1.2)[..., None], ss(fr, fr * .92, dd))
            if i == 5:
                a = mix(C('#3a3028'), C('#6a5a48'), np.clip(1 - np.hypot(xx - .5, yy - .4), 0, 1)); vase = (np.abs(xx - .5) < 0.08 + 0.05 * np.sin((yy - .55) * 8)) & (yy > .55) & (yy < .9)
                a = mix(a, C('#5a7088') * (1.2 - (xx - .4) * 4).clip(.3, 1.2)[..., None], vase * 1.0)
                for k in range(16):
                    fx, fy = .5 + r.gauss(0, .13), .35 + r.gauss(0, .1); a = mix(a, C(r.choice(['#c8b8a0', '#b85a50', '#c8a050', '#a86a80'])), ss(.06, .03, np.hypot(xx - fx, yy - fy)))
        # brushwork
        st = fit(noise(128, 40, i + 50, 2, fx=12), (w, h)); a = a * (0.88 + 0.24 * st)[..., None]
        a = grade(a, sat=0.75, mean=0.38) * (1 - 0.5 * np.clip(np.hypot(xx - .5, yy - .5) - 0.3, 0, 1))[..., None]
        return a
    return f
for i in range(6): S.add(f'art{i}', 160, 128 if i < 4 else 160, painting(i), rough=0.4)


def drawing(i):
    def f(d, w, h, im):
        r = random.Random(i); d.rectangle([0, 0, w, h], fill=(236, 232, 218))
        cols = [(200, 60, 50), (50, 90, 180), (60, 140, 70), (230, 170, 40), (150, 80, 160)]
        if i == 0:
            d.rectangle([30, 60, 90, 110], outline=cols[0], width=4); d.polygon([(24, 60), (60, 28), (96, 60)], outline=cols[1], width=4); d.line([0, 112, w, 112], fill=cols[2], width=6); d.ellipse([92, 10, 116, 34], outline=cols[3], width=4)
        elif i == 1:
            for k in range(5): d.arc([10 + k * 8, 30 + k * 8, 110 - k * 8, 150 - k * 8], 180, 360, fill=cols[k], width=6)
        else:
            for k in range(7): px, py = r.randrange(15, 105), r.randrange(20, 120); d.line([px, py, px, 140], fill=cols[2], width=3); d.ellipse([px - 10, py - 10, px + 10, py + 10], outline=cols[k % 5], width=5)
        return np.asarray(im.filter(ImageFilter.GaussianBlur(0.8)).convert('RGB')).astype(np.float32) / 255
    return f
for i in range(3): S.add(f'draw{i}', 120, 140, drawing(i), rough=0.8)


def note(i):
    def f(d, w, h, im):
        r = random.Random(i + 9); d.rectangle([0, 0, w, h], fill=[(240, 236, 220), (236, 220, 140), (220, 230, 236)][i])
        for yy in range(14, h - 10, 11):
            xx = 10
            while xx < w - 20:
                l = r.randrange(6, 22); d.line([xx, yy, min(w - 8, xx + l), yy + r.randrange(-1, 2)], fill=(60, 60, 90), width=2); xx += l + 5
    return f
for i in range(3): S.add(f'note{i}', 80, 100, note(i), rough=0.8)


def calendar(d, w, h, im):
    d.rectangle([0, 0, w, h], fill=(232, 228, 214)); painting_ = img(painting(1)(d, w - 16, 70, im)); im.paste(painting_, (8, 8))
    label(d, (w / 2, 90), 'APRIL', 14, (120, 40, 30), 'serif')
    for i in range(7):
        for j in range(5): d.rectangle([10 + i * 17, 102 + j * 14, 25 + i * 17, 114 + j * 14], outline=(150, 150, 140))
S.add('calendar', 140, 180, calendar, rough=0.5)


def clock(d, w, h, im):
    d.rectangle([0, 0, w, h], fill=(226, 220, 200)); c = w / 2
    for i in range(60):
        a = i / 60 * math.tau; r0 = c * (0.78 if i % 5 == 0 else 0.86); d.line([c + math.cos(a) * r0, c + math.sin(a) * r0, c + math.cos(a) * c * .92, c + math.sin(a) * c * .92], fill=(30, 30, 30), width=4 if i % 5 == 0 else 1)
    d.line([c, c, c + 30, c - 22], fill=(20, 20, 20), width=6); d.line([c, c, c - 12, c - 50], fill=(20, 20, 20), width=4)
S.add('clock', 128, 128, clock, rough=0.3)


def dial(d, w, h, im):
    """Control strip of the range."""
    d.rectangle([0, 0, w, h], fill=(58, 54, 50))
    for i in range(6):
        c = (i + .5) * w / 6
        for k in range(9): a = math.pi * (0.7 + k * 0.2); d.line([c + math.cos(a) * 15, 24 + math.sin(a) * 15, c + math.cos(a) * 20, 24 + math.sin(a) * 20], fill=(220, 215, 200), width=2)
S.add('dials', 240, 48, dial, rough=0.35)


def oven(d, w, h, im):
    yy, xx = grid(h, w); a = mix(C('#14120e'), C('#a8581e'), np.exp(-((yy - 0.5) / 0.32) ** 2) * np.exp(-((xx - 0.5) / 0.4) ** 2) * 0.7)
    for r_ in (0.3, 0.5, 0.7): a = a * (1 - 0.8 * ss(0.03, 0.0, np.abs(yy - r_)))[..., None]
    return a * (0.85 + 0.15 * ((xx * 40) % 1 > 0.5))[..., None]
S.add('oven', 160, 100, oven, rough=0.15)


def pages(d, w, h, im):
    a = np.ones((h, w, 3), np.float32) * C('#d8ccb0'); return a * (0.85 + 0.15 * np.random.default_rng(3).random((h, 1, 1)))
S.add('pages', 64, 64, pages, rough=0.9)


def game(i):
    def f(d, w, h, im):
        bg, fg, n = [('#3a5a8a', '#e8d8a0', 'VOYAGE'), ('#7a8a5a', '#f0e8d0', 'Garden'), ('#8a4a3a', '#f0d8a0', 'WORDS')][i]
        d.rectangle([0, 0, w, h], fill=rgb(bg)); d.rectangle([6, 6, w - 6, h - 6], outline=rgb(fg), width=3); label(d, (w / 2, h / 2), n, 26, rgb(fg), 'serif', w - 24)
    return f
for i in range(3): S.add(f'game{i}', 160, 40, game(i), rough=0.5)
S.write(rough=0.6, k=0.6, npx=256, opx=256, q=80)
