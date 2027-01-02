"""Paints the static decal atlas: python3 tests/shrek-the-third/world/decals.py [preview.jpg]
Writes assets/world/decals.webp (colour + alpha), decals_n.webp (normal x, y and height) and world/decalcells.js."""
import math, os, sys, random, json
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import pictures as PC
from pictures import fbm, rgb, sh, mx, font

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.join(HERE, '../../../games/shrek-the-third')
C = 256; N = 512; GX = 8
Y, X = np.mgrid[0:N, 0:N].astype(np.float32) / N
R = np.hypot(X - .5, Y - .5) * 2
A = np.arctan2(Y - .5, X - .5)

def col(h): return np.array(rgb(h), np.float32) / 255
def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def blur(a, s): return ndimage.gaussian_filter(a, s)
def mix(a, b, t):
    a = col(a) if isinstance(a, str) else a; b = col(b) if isinstance(b, str) else b
    return a * (1 - t[..., None]) + b * t[..., None]
def solid(h): return np.ones((N, N, 3), np.float32) * col(h)
def fine(seed, s=1.): return blur(np.random.default_rng(seed).random((N, N)).astype(np.float32), s)
def edge(): return ss(.5, .44, np.maximum(abs(X - .5), abs(Y - .5)))
def blob(seed, r=.7, rough=.35, soft=.08, cells=4):
    n = fbm(N, seed, cells, 5); return ss(0, soft, (r - R) + (n - .5) * rough * 2)

class L:
    """Greyscale mask drawn in 0..1 units."""
    def __init__(s): s.im = Image.new('L', (N, N), 0); s.d = ImageDraw.Draw(s.im)
    def line(s, pts, w, v=255):
        q = [(x * N, y * N) for x, y in pts]; s.d.line(q, fill=v, width=max(1, int(w * N)), joint='curve')
        for x, y in (q[0], q[-1]): r = w * N / 2; s.d.ellipse([x - r, y - r, x + r, y + r], fill=v)
    def poly(s, pts, v=255): s.d.polygon([(x * N, y * N) for x, y in pts], fill=v)
    def ell(s, x, y, rx, ry=None, v=255): ry = rx if ry is None else ry; s.d.ellipse([(x - rx) * N, (y - ry) * N, (x + rx) * N, (y + ry) * N], fill=v)
    def ring(s, x, y, r, w, v=255): s.d.ellipse([(x - r) * N, (y - r) * N, (x + r) * N, (y + r) * N], outline=v, width=max(1, int(w * N)))
    def a(s): return np.asarray(s.im, np.float32) / 255

class Paint:
    """Layered colour painting with matching height."""
    def __init__(s): s.im = Image.new('RGBA', (N, N), (0, 0, 0, 0)); s.d = ImageDraw.Draw(s.im); s.h = Image.new('L', (N, N), 0); s.hd = ImageDraw.Draw(s.h)
    def poly(s, pts, c, h=128, a=255):
        q = [(x * N, y * N) for x, y in pts]; s.d.polygon(q, fill=(*rgb(c), a)); s.hd.polygon(q, fill=h)
    def line(s, pts, c, w, h=128, a=255):
        q = [(x * N, y * N) for x, y in pts]; s.d.line(q, fill=(*rgb(c), a), width=max(1, int(w * N)), joint='curve'); s.hd.line(q, fill=h, width=max(1, int(w * N)))
    def ell(s, x, y, rx, ry, c, h=128, a=255):
        b = [(x - rx) * N, (y - ry) * N, (x + rx) * N, (y + ry) * N]; s.d.ellipse(b, fill=(*rgb(c), a)); s.hd.ellipse(b, fill=h)
    def out(s):
        a = np.asarray(s.im, np.float32) / 255; return a[..., :3].copy(), a[..., 3].copy(), np.asarray(s.h, np.float32) / 255

def leafpts(x, y, a, L_, w, shape='oval', n=10):
    ca, sa = math.cos(a), math.sin(a); l, r = [], []
    for i in range(n + 1):
        t = i / n
        k = math.sin(math.pi * t ** .8) ** .8
        if shape == 'oak': k = math.sin(math.pi * t) * (.7 + .3 * math.cos(t * 20))
        if shape == 'petal': k = math.sin(math.pi * t ** 1.5) ** .6
        o = k * w * L_ * .5; px, py = x + ca * (t - .5) * L_, y + sa * (t - .5) * L_
        l.append((px - sa * o, py + ca * o)); r.append((px + sa * o, py - ca * o))
    return l, r

def shadowed(c, a, h, k=.45, s=4):
    """Adds a soft contact shadow under painted bits."""
    shd = np.clip(blur(a, s) * 1.3, 0, 1) * k
    al = a + shd * (1 - a)
    return c * (a / np.maximum(al, 1e-3))[..., None], al, h

# ------------------------------------------------------------------ each returns (rgb, alpha, height)
def crack(seed, arms=5, long=False):
    r = random.Random(seed); m = L()
    def walk(x, y, a, n, w, d=0):
        a0 = a
        for i in range(n):
            a += r.uniform(-.35, .35); a += (a0 - a) * .15; st = .025; nx, ny = x + math.cos(a) * st, y + math.sin(a) * st
            if not (.06 < nx < .94 and .06 < ny < .94): return
            ww = w * (1 - i / n * .8); m.line([(x, y), (nx, ny)], ww)
            if d < 2 and r.random() < .16: walk(nx, ny, a + r.choice((-1, 1)) * r.uniform(.5, 1.1), int(n * .5), ww * .7, d + 1)
            x, y = nx, ny
    if long:
        walk(.5, .08, math.pi / 2, 36, .03)
    else:
        for i in range(arms): walk(.5, .5, i / arms * 6.283 + r.uniform(-.3, .3), r.randint(13, 20), .034)
        for k in (.08, .16):
            pts = [(.5 + math.cos(t) * k * r.uniform(.8, 1.2), .5 + math.sin(t) * k * r.uniform(.8, 1.2)) for t in np.linspace(0, 6.283, 12)]
            for i in range(11):
                if r.random() < .6: m.line([pts[i], pts[i + 1]], .016)
    c = blur(m.a(), .8); halo = blur(c, 8)
    al = np.clip(c + halo * .9, 0, 1)
    return mix('#4a4038', '#120e0c', c), al, .6 - c * .6 - halo * .2

def stain(seed, c='#3a2a1a', k=.85):
    b = blob(seed, .62, .4, .35); n = fbm(N, seed + 1, 8, 4)
    rim = np.clip(b - blur(b, 14), 0, 1) * 2.5
    al = np.clip((b * (.45 + .5 * n) + rim * .6) * k, 0, 1)
    return mix(c, sh_hex(c, .6), n), al, np.full((N, N), .5, np.float32)

def sh_hex(c, k): return '#%02x%02x%02x' % sh(c, k)

def spill(seed):
    r = random.Random(seed); m = L()
    m.ell(.5, .5, .22, .18)
    for i in range(14):
        a = r.uniform(0, 6.3); d = r.uniform(.15, .3); m.ell(.5 + math.cos(a) * d, .5 + math.sin(a) * d, r.uniform(.04, .1))
    for i in range(3): m.ring(r.uniform(.3, .7), r.uniform(.3, .7), .09, .012)
    b = ss(.3, .7, blur(m.a(), 8) + (fbm(N, seed, 10) - .5) * .5); rim = np.clip(b - blur(b, 6), 0, 1) * 3
    return solid('#3a2410'), np.clip(b * .5 + rim * .5, 0, .85), np.full((N, N), .5, np.float32)

def moss(seed):
    b = blob(seed, .72, .5, .4, 5); n = fbm(N, seed + 3, 24, 3); f = fine(seed, 1.2); f = (f - f.mean()) * 6 + .5
    clump = fbm(N, seed + 7, 12, 3)
    al = ss(.3, .65, b * (.5 + clump * 1.0) + (n - .5) * .5 + (f - .5) * .2)
    h = np.clip(al * (.4 + .6 * clump) + (f - .5) * .3, 0, 1)
    c = mix('#26380f', '#6a8428', np.clip(h * .9 + (n - .5) * .6, 0, 1)) * (.8 + .4 * f[..., None])
    return c, al, h

def puddle(seed, r=.68):
    n = fbm(N, seed, 4, 5); d = (r - R) + (n - .5) * .9
    core = ss(.04, .14, d); damp = ss(-.2, .04, d)
    al = np.maximum(core * (.7 + .25 * ss(.1, .4, d)), damp * .5)
    c = mix('#2e2820', '#262a2c', core)
    return c, al, .5 - core * .3 + (1 - core) * (fbm(N, seed + 2, 16) - .5) * .2

def leaves(seed, pal, n=70, shape='oval', size=.09, w=.55):
    r = random.Random(seed); p = Paint()
    for i in range(n):
        a = r.uniform(0, 6.3); d = abs(r.gauss(0, .17)); d = min(d, .4); x, y = .5 + math.cos(a) * d, .5 + math.sin(a) * d
        c = sh(r.choice(pal), r.uniform(.75, 1.15)); an = r.uniform(0, 6.3); L_ = size * r.uniform(.7, 1.3); h = 60 + int(180 * i / n)
        l, rr = leafpts(x, y, an, L_, w, shape); mid = [((u[0] + v[0]) / 2, (u[1] + v[1]) / 2) for u, v in zip(l, rr)]
        p.poly(l + rr[::-1], sh(c, .8), h); p.poly(l + mid[::-1], c, min(255, h + 20)); p.line([mid[0], mid[-2]], sh(c, 1.2), .004, h)
    return shadowed(*p.out())

def scorch(seed):
    n = fbm(N, seed, 6, 5)
    rays = np.interp(A, np.linspace(-3.15, 3.15, 40), np.random.default_rng(seed).random(40))
    rays = blur(rays.astype(np.float32), 10)
    d = .5 - R + (n - .5) * .7 + (rays - .5) * .3 * ss(.2, .6, R)
    al = ss(-.3, .3, d) * (.75 + .3 * fbm(N, seed + 9, 16)) ; al = np.clip(al, 0, .95)
    c = mix('#3a2a20', '#0c0a09', ss(0, .4, d)) * (.8 + .5 * n[..., None])
    return c, al, .5 + (n - .5) * .2 * al

def mud(seed):
    b = blob(seed, .6, .45, .12, 5); n = fbm(N, seed + 1, 14, 4); r = random.Random(seed); m = L()
    for i in range(40):
        a = r.uniform(0, 6.3); d = r.uniform(.28, .44); m.ell(.5 + math.cos(a) * d, .5 + math.sin(a) * d, r.uniform(.006, .025))
    al = np.maximum(b, blur(m.a(), 1))
    h = np.clip(al * (.5 + .5 * n), 0, 1)
    return mix('#2e2014', '#6a4c30', n * .8 + al * .2), al * .95, blur(h, 1.5)

def splat(seed):
    """Neutral so it can be tinted."""
    r = random.Random(seed); m = L(); m.ell(.5, .5, .17)
    for i in range(16):
        a = r.uniform(0, 6.3); d = r.uniform(.2, .36); w = r.uniform(.02, .05)
        m.line([(.5, .5), (.5 + math.cos(a) * d, .5 + math.sin(a) * d)], w); m.ell(.5 + math.cos(a) * d, .5 + math.sin(a) * d, w * .8)
    for i in range(30):
        a = r.uniform(0, 6.3); d = r.uniform(.25, .45); m.ell(.5 + math.cos(a) * d, .5 + math.sin(a) * d, r.uniform(.005, .02))
    al = ss(.4, .6, blur(m.a(), 3)); h = blur(al, 6); n = fbm(N, seed, 12)
    return solid('#ffffff') * (.75 + .25 * n[..., None]), al, h

def dirt(seed, a='#6a5038', b='#8a7050', k=.8):
    bb = blob(seed, .6, .5, .4, 5); n = fbm(N, seed + 1, 20, 3); f = fine(seed, 1); f = np.clip((f - .5) * 5 + .5, 0, 1)
    al = np.clip(bb * (.5 + .7 * n) * k + (f > .8) * bb * .3, 0, 1)
    return mix(a, b, n) * (.85 + .3 * f[..., None]), al, .5 + (n - .5) * .4 + (f - .5) * .2

def grime(seed):
    """Dirt gathering along the foot of a wall; the bottom edge is the floor."""
    n = fbm(N, seed, 6, 5); st = ndimage.zoom(fbm(N, seed + 1, 16, 3), (.15, 1), order=1); st = np.resize(st, (N, N))
    v = ss(.15, 1., Y + (n - .5) * .5) * (.6 + .6 * st)
    side = ss(0, .2, X) * ss(1, .8, X)
    return mix('#3a3024', '#2a3020', n), np.clip(v * side * .75, 0, 1), np.full((N, N), .5, np.float32)

def drip(seed):
    """Streaks running down from the top edge."""
    r = random.Random(seed); m = L()
    for i in range(26):
        x = r.gauss(.5, .15); L_ = r.uniform(.2, .9) * (1 - abs(x - .5)); w = r.uniform(.008, .04)
        pts = [(x + math.sin(t * 9 + i) * .006, .04 + t * L_) for t in np.linspace(0, 1, 12)]
        for j in range(11): m.line([pts[j], pts[j + 1]], w * (1 - j / 14), int(255 * (1 - j / 12)))
    a = blur(m.a(), 3); n = fbm(N, seed, 10)
    top = ss(.5, 0, np.hypot((X - .5) * 1.2, (Y - .05) * 4)) * .6
    return mix('#2a2a20', '#3a3a24', n), np.clip((a * .7 + top) * (.5 + n) * .8, 0, .85) * edge() * ss(.03, .2, Y), np.full((N, N), .5, np.float32)

def chipped(seed):
    """Plaster fallen away to show brick."""
    b = ss(.48, .52, blob(seed, .6, .6, .3, 5) + (fbm(N, seed + 4, 24, 2) - .5) * .5)
    rows = 9; yy = Y * rows; row = np.floor(yy); xx = X * 4.5 + (row % 2) * .5; cx = np.floor(xx)
    fy, fx = yy - row, xx - cx; mort = np.minimum(np.minimum(fy, 1 - fy) * 2, np.minimum(fx, 1 - fx) * 4)
    brick = ss(.08, .16, mort); tone = (np.sin(row * 12.9 + cx * 78.2) * 437.5) % 1
    n = fbm(N, seed + 1, 20)
    c = mix('#7a4a3a', '#9a6450', tone.astype(np.float32)) * (.8 + .4 * n[..., None]); c = mix(col('#8a8074'), c, brick)
    inner = np.clip(1 - blur(b, 10), 0, 1); c = c * (1 - inner[..., None] * 1.2).clip(.3, 1)
    rim = np.clip(blur(b, 3) - b, 0, 1)
    al = np.maximum(b, rim * 1.5).clip(0, 1)
    c = mix(col('#8a8070'), c, b)
    return c, al, .8 - b * .5 + brick * b * .2

def cobweb(seed):
    r = random.Random(seed); m = L(); o = (.03, .03); angs = np.linspace(.05, 1.52, 8) + [r.uniform(-.06, .06) for _ in range(8)]
    for a in angs: m.line([o, (o[0] + math.cos(a) * .95, o[1] + math.sin(a) * .95)], .005)
    for k in range(1, 11):
        d = k * .085
        for i in range(7):
            if r.random() < .12: continue
            a0, a1 = angs[i], angs[i + 1]; am = (a0 + a1) / 2
            m.line([(o[0] + math.cos(a0) * d, o[1] + math.sin(a0) * d), (o[0] + math.cos(am) * d * .92, o[1] + math.sin(am) * d * .92), (o[0] + math.cos(a1) * d, o[1] + math.sin(a1) * d)], .004, 200)
    a = blur(m.a(), .7); dust = blob(seed, 1.2, .3, .6) * ss(1, 0, np.hypot(X, Y)) * .12
    return solid('#e8e8e4'), np.clip(a * .8 + dust, 0, 1) * ss(1., .7, np.hypot(X, Y)), np.full((N, N), .5, np.float32)

def footprints(seed, paw=False):
    m = L(); r = random.Random(seed)
    for i in range(5):
        x = .5 + (.09 if i % 2 else -.09) + r.uniform(-.01, .01); y = .12 + i * .19
        if paw:
            m.ell(x, y + .02, .035, .03)
            for k in range(4): a = -2.5 + k * .62; m.ell(x + math.cos(a) * .05, y + .02 + math.sin(a) * .055, .015, .018)
        else:
            m.ell(x, y - .03, .04, .06); m.ell(x, y + .065, .03, .032)
    a = blur(m.a(), 2); n = fbm(N, seed, 16)
    return solid('#3a2a1c'), np.clip(a * (.45 + .6 * n), 0, .8), .6 - a * .5

def ruts(seed):
    n = fbm(N, seed, 10); a = np.zeros((N, N), np.float32)
    for x in (.3, .7): a += np.exp(-((X - x - (n - .5) * .04) / .045) ** 2)
    fade = ss(0, .25, Y) * ss(1, .75, Y)
    return mix('#3a2a1c', '#5a4430', n), np.clip(a * fade * (.5 + .6 * n), 0, .8), .6 - a * fade * .5

def straw(seed):
    r = random.Random(seed); p = Paint()
    for i in range(260):
        a = r.uniform(0, 6.3); d = min(abs(r.gauss(0, .16)), .38); x, y = .5 + math.cos(a) * d, .5 + math.sin(a) * d
        an = r.uniform(0, 3.14); l = r.uniform(.03, .08)
        p.line([(x - math.cos(an) * l, y - math.sin(an) * l), (x + math.cos(an) * l, y + math.sin(an) * l)], sh(r.choice(['#c8a850', '#d8bc68', '#a88838', '#e0c880']), r.uniform(.8, 1.1)), .007, 60 + i * 190 // 260)
    return shadowed(*p.out(), k=.35, s=3)

def confetti(seed):
    r = random.Random(seed); p = Paint()
    for i in range(220):
        a = r.uniform(0, 6.3); d = min(abs(r.gauss(0, .18)), .44); x, y = .5 + math.cos(a) * d, .5 + math.sin(a) * d; an = r.uniform(0, 3.14); l, w = .012, .007
        ca, sa = math.cos(an), math.sin(an)
        p.poly([(x + ca * u - sa * v, y + sa * u + ca * v) for u, v in ((-l, -w), (l, -w), (l, w), (-l, w))], r.choice(['#e84a5a', '#f0c040', '#4aa8e8', '#70c860', '#b070e0', '#f08ab0']), 140)
    return shadowed(*p.out(), k=.3, s=2)

def ivy(seed):
    r = random.Random(seed); p = Paint()
    def vine(x, y, a, n, d=0):
        for i in range(n):
            a += r.uniform(-.3, .3); a += (-math.pi / 2 + (.5 - x) * 1.5 - a) * .15; nx, ny = x + math.cos(a) * .03, y + math.sin(a) * .03
            if not (.1 < nx < .9 and ny > .12): return
            p.line([(x, y), (nx, ny)], '#4a3a24', .008, 60)
            for s in (-1, 1):
                if r.random() < .8:
                    c = sh(r.choice(['#3a6a24', '#4a7a2a', '#2e5a20', '#5a8a30']), r.uniform(.8, 1.2)); la = a + s * 1.1; L_ = .075 * (1 - i / n * .5)
                    l, rr = leafpts(nx + math.cos(la) * L_ * .5, ny + math.sin(la) * L_ * .5, la, L_, .8, 'oak', 8); p.poly(l + rr[::-1], c, 120 + r.randint(0, 100)); p.poly(l + [l[0]], sh(c, 1.15), 200)
            if d < 2 and r.random() < .15: vine(nx, ny, a + r.choice((-1, 1)) * .7, max(6, n // 2), d + 1)
            x, y = nx, ny
    for x in (.3, .42, .55, .68): vine(x, .97, -math.pi / 2 + (x - .5) * 2, r.randint(18, 32))
    return shadowed(*p.out(), k=.5, s=5)

def rune(seed):
    r = random.Random(seed); m = L()
    for rr, w in ((.45, .014), (.41, .006), (.3, .01), (.12, .008)): m.ring(.5, .5, rr, w)
    pts = [(.5 + math.cos(-1.5708 + i * 2.513) * .3, .5 + math.sin(-1.5708 + i * 2.513) * .3) for i in range(6)]
    m.line(pts, .01)
    for i in range(24):
        a = i / 24 * 6.283; cx, cy = .5 + math.cos(a) * .355, .5 + math.sin(a) * .355
        q = [(cx + r.uniform(-.02, .02), cy + r.uniform(-.02, .02)) for _ in range(3)]; m.line(q, .008)
    a = blur(m.a(), 1); g = blur(a, 8)
    return solid('#ffffff'), np.clip(a + g * .6, 0, 1), np.full((N, N), .5, np.float32)

def chalk(seed, kind):
    r = random.Random(seed); m = L(); j = lambda: r.uniform(-.006, .006)
    def ln(pts, w=.02): m.line([(x + j(), y + j()) for x, y in pts], w)
    def box(x0, y0, x1, y1): ln([(x0, y0), (x1, y0), (x1, y1), (x0, y1), (x0, y0)])
    if kind == 'hopscotch':
        rows = [1, 1, 2, 1, 2, 1]; h = .14
        for i, k in enumerate(rows):
            y = .92 - (i + 1) * h
            if k == 1: box(.42, y, .58, y + h)
            else: box(.34, y, .5, y + h); box(.5, y, .66, y + h)
            m.d.text(((.5 if k == 1 else .42) * N, (y + h / 2) * N), str(i + 1), font=font(.07 * N), fill=255, anchor='mm')
    elif kind == 'tally':
        for g in range(5):
            x0, y0 = .15 + (g % 3) * .25, .25 + (g // 3) * .3
            for i in range(4): ln([(x0 + i * .04, y0), (x0 + i * .04 + .01, y0 + .2)])
            if g < 4: ln([(x0 - .03, y0 + .16), (x0 + .17, y0 + .04)])
    else:  # mark on a stage floor
        ln([(.3, .3), (.7, .7)], .04); ln([(.7, .3), (.3, .7)], .04)
    a = blur(m.a(), 1.2); f = np.clip((fine(seed, .8) - .5) * 6 + .6, 0, 1)
    return solid('#f0ece0'), a * f * .85, np.full((N, N), .5, np.float32)

def graffiti(seed, kind):
    r = random.Random(seed); p = Paint()
    def stroke(pts, c, w=.035):
        p.line(pts, sh(c, .35), w * 1.7); p.line(pts, c, w)
    D_ = []
    def drips(c, n=8, y0=.55): D_.append((c, n))
    def text(t, y, s, c):
        f = font(s * N); p.d.text((N / 2, y * N), t, font=f, fill=(*rgb(c), 255), anchor='mm', stroke_width=int(.018 * N), stroke_fill=(*sh(c, .3), 255))
    circ = lambda cx, cy, rr, a0=0, a1=6.4, n=30, sy=1: [(cx + math.cos(t) * rr, cy + math.sin(t) * rr * sy) for t in np.linspace(a0, a1, n)]
    if kind == 0:  # crown struck out
        c = '#e8b830'; q = [(.25, .62), (.2, .35), (.37, .48), (.5, .28), (.63, .48), (.8, .35), (.75, .62), (.25, .62)]
        drips(c, 6, .6); stroke(q, c); stroke([(.22, .25), (.78, .75)], '#c82a2a', .04); stroke([(.78, .25), (.22, .75)], '#c82a2a', .04)
    elif kind == 1:
        c = '#7ab83a'; drips(c, 8, .7); stroke(circ(.5, .52, .26), c); stroke([(.3, .36), (.2, .24)], c); stroke([(.7, .36), (.8, .24)], c)
        p.ell(.41, .47, .03, .035, c); p.ell(.59, .47, .03, .035, c); stroke(circ(.5, .52, .14, .4, 2.7, 12), c, .025)
    elif kind == 2:
        c = '#d84a8a'; drips(c, 7, .55); text('BOO!', .45, .26, c); stroke([(.15, .66), (.5, .7), (.85, .64)], '#f0d040', .025)
    elif kind == 3:  # skull and bones
        c = '#e8e4d8'; stroke([(.25, .6), (.75, .85)], c); stroke([(.75, .6), (.25, .85)], c)
        p.ell(.5, .4, .2, .19, sh(c, .3)); p.ell(.5, .4, .18, .17, c); p.poly([(.4, .5), (.6, .5), (.58, .66), (.42, .66)], c)
        for x in (.43, .57): p.ell(x, .41, .045, .05, '#2a2420')
        p.poly([(.5, .47), (.47, .53), (.53, .53)], '#2a2420')
        for x in (.46, .5, .54): p.line([(x, .58), (x, .66)], '#2a2420', .01)
    else:
        c = '#4a8ae0'; drips(c, 6, .58); text('GO TEAM', .42, .15, c)
        pts = [(.5 + math.cos(-1.5708 + i * 2.513) * .12, .72 + math.sin(-1.5708 + i * 2.513) * .12) for i in range(6)]; stroke(pts, '#f0c040', .02)
    for c, n in D_:
        al0 = p.out()[1]
        for _ in range(n):
            xi = int(r.uniform(.25, .75) * N); ys = np.nonzero(al0[:, xi] > .5)[0]
            if not len(ys): continue
            x, y = xi / N, ys[-1] / N - .01; l = min(r.uniform(.04, .16), .93 - y)
            if l > .02: p.line([(x, y), (x, y + l)], c, .009); p.ell(x, y + l, .008, .01, c)
    c, a, _ = p.out(); n = fbm(N, seed, 12); f = np.clip((fine(seed, 1) - .5) * 5 + .5, 0, 1)
    spray = blur(a, 6) * .25
    al = np.clip(a * (.65 + .4 * n) * (.8 + .3 * f), 0, .95)
    idx = ndimage.distance_transform_edt(a < .5, return_distances=False, return_indices=True)
    return c[idx[0], idx[1]], np.maximum(al, spray * f), np.full((N, N), .5, np.float32)

def poster(seed, fn, tear=True):
    r = random.Random(seed); P = PC.P('#808080', seed, N); fn(P); P.grain(.1)
    m = L(); x0, x1, y0, y1 = .05, .95, .05, .95
    # the quad is stretched to portrait at run time
    art = np.asarray(P.im.resize((int((x1 - x0) * N), int((y1 - y0) * N)), Image.LANCZOS), np.float32) / 255
    c = np.zeros((N, N, 3), np.float32); c[int(y0 * N):int(y0 * N) + art.shape[0], int(x0 * N):int(x0 * N) + art.shape[1]] = art
    pts = []
    corners = [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]; cut = r.randrange(4) if tear else -1
    for i in range(4):
        a, b = corners[i], corners[(i + 1) % 4]
        for t in np.linspace(0, 1, 16)[:-1]:
            x, y = a[0] + (b[0] - a[0]) * t + r.uniform(-.004, .004), a[1] + (b[1] - a[1]) * t + r.uniform(-.004, .004)
            if cut >= 0:
                cx, cy = corners[cut]; d = math.hypot(x - cx, y - cy)
                if d < .16: k = (.16 - d) * .8 + r.uniform(0, .03); x += (.5 - x) * k * 2; y += (.5 - y) * k * 2
            pts.append((x, y))
    m.poly(pts); a = blur(m.a(), .7)
    n = fbm(N, seed, 5); c = c * (.82 + .25 * n[..., None]) * np.array([1, .97, .9], np.float32)
    crease = np.exp(-((Y - .5) / .006) ** 2) * .12; c = c * (1 - crease[..., None])
    for nx in (.12, .88):  # nails
        d = np.hypot(X - nx, Y - .1); c = np.where((d < .012)[..., None], col('#2a2420'), c)
    return shadowed(c, a, .5 + a * .2 + (n - .5) * .3, k=.5, s=5)

def p_fair(p):
    p.paper('#ecdcb0'); p.text('FAYRE', 50, 16, 18, '#2a6a3a')
    for i, c in enumerate(['#c83a3a', '#e8b030', '#3a6ac8', '#3a9a4a', '#c85a9a']): p.poly([(8 + i * 17, 30), (25 + i * 17, 30), (16 + i * 17, 44)], c)
    p.line([(5, 30), (95, 30)], '#5a3a20', 1); PC.tree(p, 30, 78, 16); PC.castle(p, 66, 78, 14); p.scribble(20, 86, 80, 1, 6)
def p_lost(p):
    p.paper('#e0d0b0'); p.text('LOST', 50, 15, 18, '#3a2414'); p.ell(50, 55, 18, 14, '#e8e0d0', '#3a2414', 1.5); p.ell(62, 40, 10, 9, '#e8e0d0', '#3a2414', 1.5)
    p.poly([(55, 35), (56, 26), (61, 32)], '#e8e0d0', '#3a2414', 1); p.poly([(64, 32), (70, 26), (70, 36)], '#e8e0d0', '#3a2414', 1)
    for x in (59, 66): p.ell(x, 40, 1.6, c='#3a2414')
    p.line([(33, 58), (22, 50), (24, 40)], '#3a2414', 2); p.scribble(18, 80, 82, 2, 7)
def p_sale(p):
    p.rect(0, 0, 100, 100, '#e8c040'); p.star(50, 50, 48, '#c8302a', 12, .7); p.text('SALE', 50, 44, 17, '#fff0c0'); p.text('HALF OFF', 50, 60, 8, '#fff0c0'); p.grain(.08)
def p_show(p):
    p.grad('#3a1a5a', '#1a0a2a'); [p.star(p.r.uniform(8, 92), p.r.uniform(8, 60), 3, '#f0d060') for _ in range(12)]
    p.text('ONE NIGHT', 50, 16, 11, '#f0d060'); p.ell(40, 48, 13, 16, '#f0e0c0'); p.ell(62, 52, 13, 16, '#d8c0a0')
    for x, s in ((40, 1), (62, -1)):
        p.ell(x - 5, 46 + (x > 50) * 4, 3, 2, '#2a1a2a'); p.ell(x + 5, 46 + (x > 50) * 4, 3, 2, '#2a1a2a')
        if s > 0: p.arc(x, 50, 7, 20, 160, '#2a1a2a', 2)
        else: p.arc(x, 64, 7, 200, 340, '#2a1a2a', 2)
    p.text('ONLY', 50, 84, 14, '#f0d060'); p.grain(.06)
def p_decree(p):
    p.paper('#e8dcc0'); PC.crown(p, 50, 18, 11, '#a07a20'); p.text('DECREE', 50, 36, 12, '#5a1a1a'); p.scribble(16, 48, 84, 5, 7); p.ell(70, 86, 8, c='#a01a20'); p.ell(70, 86, 5, c='#c02a30')

def papers(seed):
    r = random.Random(seed); p = Paint()
    for i in range(7):
        x, y, a = r.uniform(.28, .72), r.uniform(.28, .72), r.uniform(0, 3.14); w, h = .09, .12; ca, sa = math.cos(a), math.sin(a)
        T = lambda u, v: (x + ca * u - sa * v, y + sa * u + ca * v)
        p.poly([T(-w, -h), T(w, -h), T(w, h), T(-w, h)], sh('#e8dcc0', r.uniform(.8, 1.05)), 80 + i * 20)
        for k in range(7): p.line([T(-w * .7, -h * .7 + k * .028), T(w * r.uniform(.2, .7), -h * .7 + k * .028)], '#6a5a48', .006, 80 + i * 20)
    return shadowed(*p.out(), k=.4, s=4)

def embers(seed):
    c, a, h = scorch(seed); n = fbm(N, seed + 5, 20, 3); e = ss(.62, .75, n) * ss(.6, .1, R)
    return mix(c, col('#ff7a20'), e), a, h

def ash(seed): return dirt(seed, '#2a2826', '#6a6660', .9)


def medallion(seed):
    """Inlaid floor compass."""
    ring = lambda r0, r1: ss(r0 - .005, r0, R) * ss(r1 + .005, r1, R)
    k = np.abs(((A / (math.pi / 4)) % 1) - .5) * 2; k2 = np.abs(((A / (math.pi / 2)) % 1) - .5) * 2
    star = (R < .25 + .55 * k2 ** 3).astype(np.float32); star2 = (R < .2 + .35 * k ** 2).astype(np.float32)
    half = (((A / (math.pi / 2)) % 1) > .5).astype(np.float32)
    c = mix('#c8b898', '#8a3a2a', star2); c = mix(c, mix('#2a3a5a', '#c8a048', half), star)
    rg = np.maximum(ring(.82, .9), ring(.74, .77)); c = mix(c, col('#b08a40'), rg)
    al = np.maximum.reduce([star, star2, rg])
    n = fbm(N, seed, 10); return c * (.85 + .25 * n[..., None]), blur(al, .8) * (.8 + .2 * n), .5 + al * .1

def grate(seed):
    inside = ((abs(X - .5) < .36) & (abs(Y - .5) < .36)).astype(np.float32); frame = inside * (((abs(X - .5) > .3) | (abs(Y - .5) > .3))).astype(np.float32)
    bars = ((np.abs(((X - .2) / .1) % 1 - .5) < .22) | (abs(Y - .5) < .025)).astype(np.float32) * inside
    iron = np.maximum(frame, bars); n = fbm(N, seed, 12)
    c = mix(col('#080808'), mix('#3a3a3c', '#6a4a34', ss(.5, .8, n)), iron)
    return c, blur(inside, .8), .2 + blur(iron, 2) * .7

def scuff(seed):
    r = random.Random(seed); m = L()
    for i in range(30):
        x, y, a, l = r.uniform(.25, .75), r.uniform(.25, .75), r.gauss(0, .4), r.uniform(.05, .2)
        m.line([(x + math.cos(a) * t, y + math.sin(a) * t + (t * 2) ** 2 * .05) for t in np.linspace(-l, l, 8)], r.uniform(.004, .015), r.randint(80, 220))
    a = blur(m.a(), 1.5)
    return solid('#2a2420'), a * .7 * ss(1, .6, R), np.full((N, N), .5, np.float32)

GREEN = ['#5a8a2a', '#6a9a30', '#4a7a24', '#8aa040', '#7a7a2a']
AUTUMN = ['#c84a1a', '#e0802a', '#e8b030', '#a83a1a', '#8a5a2a']

# name: (painter, defaults) size m, rough, opacity, wall (upright on walls), tint, glow, bump
D = [
    ('crack', lambda: crack(1), dict(size=2.2)), ('crack2', lambda: crack(2, 7), dict(size=2.2)), ('crack3', lambda: crack(3, long=True), dict(size=2.4, wall=1)),
    ('stain', lambda: stain(4), dict(size=2, rough=.6)), ('stain2', lambda: stain(5, '#2a2420', .9), dict(size=2, rough=.6)), ('spill', lambda: spill(6), dict(size=1.4, rough=.4)),
    ('moss', lambda: moss(7), dict(size=2.2, bump=2)), ('moss2', lambda: moss(8), dict(size=2.2, bump=2)),
    ('puddle', lambda: puddle(9), dict(size=2.4, rough=.04, wet=1, bump=.3)), ('puddle2', lambda: puddle(19, .6), dict(size=2.4, rough=.04, wet=1, bump=.3)),
    ('leaves', lambda: leaves(10, GREEN, 130), dict(size=2.4, rough=.7)), ('leaves2', lambda: leaves(11, GREEN, 80, 'oak', .12, .6), dict(size=2.4, rough=.7)),
    ('autumn', lambda: leaves(12, AUTUMN, 130, 'oak', .11, .65), dict(size=2.4, rough=.7)), ('autumn2', lambda: leaves(13, AUTUMN, 180, 'oval', .08), dict(size=2.4, rough=.7)),
    ('scorch', lambda: scorch(14), dict(size=3)), ('scorch2', lambda: scorch(15), dict(size=3)),
    ('mud', lambda: mud(16), dict(size=2.2, rough=.35, bump=1.5)), ('mud2', lambda: mud(17), dict(size=2.2, rough=.35, bump=1.5)),
    ('splat', lambda: splat(18), dict(size=1.2, rough=.3, tint='#c8302a')), ('splat2', lambda: splat(28), dict(size=1.2, rough=.3, tint='#c8302a')),
    ('dirt', lambda: dirt(20), dict(size=3)), ('sand', lambda: dirt(21, '#c8a878', '#e0c898'), dict(size=3)), ('dust', lambda: dirt(22, '#a89a88', '#c8bca8', .5), dict(size=3)), ('ash', lambda: ash(23), dict(size=2.5)),
    ('grime', lambda: grime(24), dict(size=3, wall=1)), ('drip', lambda: drip(25), dict(size=2.5, wall=1, rough=.5)), ('drip2', lambda: drip(26), dict(size=2.5, wall=1, rough=.5)),
    ('chipped', lambda: chipped(27), dict(size=1.8, bump=2, wall=1)), ('cobweb', lambda: cobweb(29), dict(size=1.2, wall=1)),
    ('footprints', lambda: footprints(30), dict(size=2.6)), ('pawprints', lambda: footprints(31, True), dict(size=2.2)), ('ruts', lambda: ruts(32), dict(size=4, bump=1.5)),
    ('straw', lambda: straw(33), dict(size=2)), ('petals', lambda: leaves(34, ['#c81a30', '#e03a50', '#f07a90'], 120, 'petal', .045, .8), dict(size=2.2, rough=.6)),
    ('blossom', lambda: leaves(35, ['#f8c0d0', '#fff0f4', '#f0a0b8'], 140, 'petal', .04, .8), dict(size=2.2, rough=.6)), ('confetti', lambda: confetti(36), dict(size=2.4, rough=.6)),
    ('ivy', lambda: ivy(37), dict(size=3, wall=1, rough=.6, bump=1.5)), ('rune', lambda: rune(38), dict(size=3, tint='#a080ff', glow=2.5)),
    ('hopscotch', lambda: chalk(39, 'hopscotch'), dict(size=3)), ('tally', lambda: chalk(40, 'tally'), dict(size=.8, wall=1)), ('mark', lambda: chalk(41, 'x'), dict(size=.6, tint='#e8d8a0')),
    ('graffiti', lambda: graffiti(42, 0), dict(size=1.8, wall=1, rough=.7)), ('graffiti2', lambda: graffiti(43, 1), dict(size=1.6, wall=1, rough=.7)), ('graffiti3', lambda: graffiti(44, 2), dict(size=1.8, wall=1, rough=.7)),
    ('graffiti4', lambda: graffiti(45, 3), dict(size=1.5, wall=1, rough=.7)), ('graffiti5', lambda: graffiti(46, 4), dict(size=1.8, wall=1, rough=.7)),
    ('poster', lambda: poster(47, PC.poster2), dict(size=1, wall=1, bump=.5, aspect=.75)), ('poster2', lambda: poster(48, PC.poster1), dict(size=1, wall=1, bump=.5, aspect=.75)), ('poster3', lambda: poster(49, PC.poster3), dict(size=1, wall=1, bump=.5, aspect=.75)),
    ('poster4', lambda: poster(50, p_fair), dict(size=1, wall=1, bump=.5, aspect=.75)), ('poster5', lambda: poster(51, p_lost), dict(size=.9, wall=1, bump=.5, aspect=.75)), ('poster6', lambda: poster(52, p_sale), dict(size=1, wall=1, bump=.5, aspect=.75)),
    ('poster7', lambda: poster(53, p_show), dict(size=1.1, wall=1, bump=.5, aspect=.75)), ('poster8', lambda: poster(54, p_decree, False), dict(size=1, wall=1, bump=.5, aspect=.75)),
    ('wanted', lambda: poster(55, PC.wanted), dict(size=.9, wall=1, bump=.5, aspect=.75)), ('notice', lambda: poster(56, PC.notice, False), dict(size=1.2, wall=1, bump=.5)),
    ('papers', lambda: papers(57), dict(size=1.6)), ('embers', lambda: embers(58), dict(size=3, ember=1)), ('medallion', lambda: medallion(59), dict(size=4, rough=.35, bump=.5)),
    ('grate', lambda: grate(60), dict(size=1, rough=.5, bump=2)), ('scuff', lambda: scuff(61), dict(size=2)),
    ('soot', lambda: scorch(62), dict(size=2.5, wall=1, opacity=.7)), ('wet', lambda: stain(63, '#1a2028', .8), dict(size=2, rough=.15, wet=.6)), ('dirt2', lambda: dirt(64, '#5a4430', '#7a6044'), dict(size=3)),
]

def main():
    gy = math.ceil(len(D) / GX); A_ = np.zeros((gy * C, GX * C, 4), np.float32); M = C // 2; B = np.zeros((gy * M, GX * M, 3), np.float32); B[..., :] = (.5, .5, .5)
    table = {}
    for i, (name, fn, o) in enumerate(D):
        c, a, h = fn(); c = np.clip(np.asarray(c, np.float32), 0, 1); a = np.clip(np.asarray(a, np.float32), 0, 1)
        if name not in ('grime', 'cobweb', 'ivy'): a = a * edge()
        else: a = a * ss(.5, .48, np.maximum(abs(X - .5), abs(Y - .5)))
        # bleed colour into clear texels
        mask = a > .05
        if mask.any() and not mask.all():
            idx = ndimage.distance_transform_edt(~mask, return_distances=False, return_indices=True); c = c[idx[0], idx[1]]
        rs = lambda im, n: np.asarray(Image.fromarray((np.clip(im, 0, 1) * 255 + .5).astype(np.uint8)).resize((n, n), Image.LANCZOS), np.float32) / 255
        x, y = i % GX, i // GX
        A_[y * C:(y + 1) * C, x * C:(x + 1) * C, :3] = rs(c, C); A_[y * C:(y + 1) * C, x * C:(x + 1) * C, 3] = rs(a, C)
        hh = blur(rs(np.asarray(h, np.float32), M), .8); k = o.get('bump', 1) * 6
        dy, dx = np.gradient(hh); nx, ny = -dx * k, dy * k; l = np.sqrt(nx * nx + ny * ny + 1)
        B[y * M:(y + 1) * M, x * M:(x + 1) * M] = np.dstack([nx / l * .5 + .5, ny / l * .5 + .5, hh])
        table[name] = {'i': i, **{k: v for k, v in o.items() if k != 'bump'}}
    out = os.path.join(GAME, 'assets/world'); os.makedirs(out, exist_ok=True)
    im = Image.fromarray((A_ * 255 + .5).astype(np.uint8), 'RGBA'); im.save(os.path.join(out, 'decals.webp'), quality=85, alpha_quality=85, exact=True, method=5)
    Image.fromarray((B * 255 + .5).astype(np.uint8), 'RGB').save(os.path.join(out, 'decals_n.webp'), quality=80, method=5)
    with open(os.path.join(GAME, 'world/decalcells.js'), 'w') as f:
        f.write('// Generated by tests/shrek-the-third/world/decals.py.\nexport const DECAL_GRID = [%d, %d];\nexport const DECAL_CELLS = {\n' % (GX, gy))
        for k, v in table.items(): f.write(f'  {k}: {json.dumps(v)},\n')
        f.write('};\n')
    if len(sys.argv) > 1:
        bg = Image.new('RGBA', im.size, (150, 140, 125, 255)); bg.alpha_composite(im); bg.convert('RGB').save(sys.argv[1], quality=85)

if __name__ == '__main__': main()
