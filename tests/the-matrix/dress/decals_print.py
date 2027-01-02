"""Posters, flyers, notices and graffiti. All wording is invented."""
import math
import numpy as np
from decalkit import *
from decals_wear import blob


def paper(c, seed, age=0.5, tear=0.3, margin=6, curl=True):
    """Turn flat artwork into a weathered pasted sheet."""
    h, w = c.shape[:2]; rng = np.random.default_rng(seed)
    x, y = grid(h, w); X, Y = x * w, y * h
    g = fbm(h, w, seed, 4, 6, 0.6); f = fbm(h, w, seed + 1, 30, 3)
    d = np.minimum(np.minimum(X, w - X), np.minimum(Y, h - Y)) - margin
    d = d + (f - 0.5) * 3 * (0.5 + age)
    # torn corners and bites
    for _ in range(int(tear * 6)):
        side = rng.integers(4); t = rng.uniform(0, 1)
        cx, cy = [(t * w, 0), (t * w, h), (0, t * h), (w, t * h)][side]
        if rng.random() < 0.6:
            cx, cy = rng.choice([0, w]), rng.choice([0, h])
        R = rng.uniform(0.08, 0.3) * min(w, h) * (0.5 + tear)
        d = np.minimum(d, np.hypot(X - cx, Y - cy) - R + (g - 0.5) * R * 1.2 + (f - 0.5) * 10)
    a = sstep(0, 1.2, d)
    # fading, yellowing, dirt
    c = desat(c, 0.25 + 0.4 * age)
    c = mix(c, hexc('#b9b09a'), 0.12 + 0.3 * age)
    c = c * (1 - (0.25 * age) * sstep(0.4, 0.9, g))[..., None]
    streak = fbm(h, w, seed + 2, 12, 4, aniso=(1, 6))
    c = c * (1 - 0.3 * age * sstep(0.5, 0.9, streak) * (1 - y * 0.6))[..., None]
    c = c * (0.8 + 0.2 * sstep(0, 14, d))[..., None]
    c = np.minimum(c, 0.86)
    # paste wrinkles and folds
    wr = fbm(h, w, seed + 3, 4, 3, aniso=(1, 2.2))
    hgt = (np.abs(wr - 0.5)) * 2.2 * (0.3 + age) + np.exp(-((x - 0.5) / 0.006) ** 2) * 1.5 * curl + np.exp(-((y - 0.5) / 0.005) ** 2) * 1.5 * curl
    hgt = hgt + a * 1.0
    n = nrm(blur(hgt, 1.5), 1.3)
    sh = blur(np.roll(a, (2, 2), (0, 1)), 2) * 0.45
    return D('#0d0c0a', sh, None, 0.9).over(D(c, a, n, 0.75 + 0.2 * f))


def halftone(v, cell=6):
    h, w = v.shape; y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    u, t = (x + y) * 0.7071 / cell, (x - y) * 0.7071 / cell
    d = np.hypot(u - np.round(u), t - np.round(t))
    return sstep(0.1, -0.1, d - np.sqrt(np.clip(v, 0, 1)) * 0.62)


def figure(cv, cx, cy, s, c):
    """Head and shoulders silhouette."""
    cv.ell(cx, cy - s * 0.35, s * 0.26, s * 0.33, c)
    cv.poly(spline([(cx - s * 0.75, cy + s * 0.75), (cx - s * 0.62, cy + s * 0.2), (cx - s * 0.15, cy + 0.02 * s), (cx + s * 0.15, cy + 0.02 * s), (cx + s * 0.62, cy + s * 0.2), (cx + s * 0.75, cy + s * 0.75)], 6), c)


def skyline(cv, x0, x1, y, hmax, c, rng):
    x = x0
    while x < x1:
        bw = rng.uniform(10, 30); bh = rng.uniform(0.3, 1) * hmax
        cv.rect(x, y - bh, min(x1, x + bw), y, c); x += bw


def posters():
    W, H = 256, 360
    rng = np.random.default_rng(11)
    out = []
    # 1 gig poster
    cv = Canvas(W, H, '#1d1c1b')
    cv.ell(128, 150, 92, c='#a8322a')
    for i in range(7):
        cv.rect(30, 150 + i * 14, 226, 154 + i * 14 + i, '#1d1c1b')
    figure(cv, 128, 175, 110, '#1d1c1b')
    cv.text(128, 40, 'STATIC BLOOM', 44, '#d8d0bc', 'bold', fit=224, squeeze=0.7)
    cv.text(128, 285, 'LIVE AT THE UNDERPASS', 22, '#d8d0bc', 'bold', fit=220, squeeze=0.8)
    cv.text(128, 312, 'FRI 14 NOV  ·  DOORS 9PM', 15, '#b8a070', 'sans', fit=210)
    cv.text(128, 334, 'with LOW MERIDIAN + HOLLOW TAPE', 12, '#a09a8c', 'sans', fit=210)
    out.append(('poster1', cv.out(), 0.5, 0.4))
    # 2 club night
    cv = Canvas(W, H, '#c9b458')
    for i in range(-H, W, 36):
        cv.poly([(i, H), (i + 16, H), (i + 16 + 120, 200), (i + 120, 200)], '#23221f')
    cv.rect(0, 0, W, 205, '#c9b458')
    cv.text(128, 62, 'SUB', 96, '#23221f', 'heavy', fit=220); cv.text(128, 140, 'LEVEL', 80, '#23221f', 'heavy', fit=224)
    cv.text(128, 190, 'ALL NIGHT  /  NO PHOTOS', 15, '#7a2a20', 'bold', fit=220)
    cv.rect(40, 262, 216, 312, '#c9b458'); cv.text(128, 287, 'WAREHOUSE 9', 30, '#23221f', 'bold', fit=164, squeeze=0.8)
    out.append(('poster2', cv.out(), 0.55, 0.5))
    # 3 film one-sheet
    x, y = grid(H, W)
    sky = mix(hexc('#27404a'), hexc('#b98a55'), sstep(0.1, 0.75, y))
    cv = Canvas(W, H, '#000000'); cv.im.paste(Image.fromarray(to8(sky)).resize(cv.im.size))
    cv.ell(170, 190, 40, c='#e0c090'); skyline(cv, 0, W, 270, 110, '#1a2226', rng); cv.rect(0, 268, W, H, '#1a2226')
    figure(cv, 90, 215, 90, '#10161a')
    cv.text(128, 36, 'ONE CITY. NO WAY OUT.', 13, '#d9d2c0', 'sans', fit=200, track=1)
    cv.text(128, 292, 'GLASS HARBOUR', 40, '#e2d6b8', 'serifb', fit=230, squeeze=0.8)
    greek(cv, 40, 318, 216, 346, '#7d8280', rng, 4, 1)
    out.append(('poster3', cv.out(), 0.4, 0.3))
    # 4 product advert
    cv = Canvas(W, H, '#d6d0c0')
    cv.rect(0, 0, W, 230, '#3f6a5c')
    cv.rect(98, 70, 158, 215, '#d9d4c4', r=12); cv.rect(112, 40, 144, 80, '#d9d4c4', r=6); cv.rect(114, 30, 142, 44, '#8a2f28', r=3)
    cv.rect(98, 120, 158, 170, '#8a2f28'); cv.text(128, 145, 'KOLA', 22, '#e6dcc4', 'serifi', fit=54)
    cv.text(128, 262, 'Stay awake.', 38, '#2c3a34', 'serifi', fit=220)
    cv.text(128, 300, 'NORTHGATE KOLA', 20, '#8a2f28', 'bold', fit=200, track=2)
    greek(cv, 50, 322, 206, 344, '#77736a', rng, 5, 1)
    out.append(('poster4', cv.out(), 0.6, 0.4))
    # 5 exhibition
    cv = Canvas(W, H, '#b9b4a8')
    cv.rect(24, 24, 232, 232, '#2e3236'); cv.ell(100, 110, 58, c='#b0643a'); cv.rect(120, 90, 210, 210, '#6f8a8c'); cv.poly([(40, 220), (130, 120), (180, 220)], '#d0c8b0')
    cv.text(24, 262, 'FORM / SIGNAL', 30, '#2e3236', 'bold', 'lm', fit=208)
    cv.text(24, 292, 'Municipal Gallery of Modern Works', 13, '#4a4c4c', 'sans', 'lm', fit=208)
    cv.text(24, 326, '03.10 — 12.01', 18, '#b0643a', 'monob', 'lm')
    out.append(('poster5', cv.out(), 0.35, 0.2))
    # 6 boxing / event bill
    cv = Canvas(W, H, '#cfc4a4')
    cv.rect(10, 10, 246, 350, None, outline='#7c2a22', width=5)
    cv.text(128, 44, 'TONIGHT ONLY', 26, '#7c2a22', 'slab', fit=210)
    cv.text(128, 110, 'IRON', 90, '#26231f', 'heavy', fit=210); cv.text(128, 190, 'CIRCUIT', 70, '#26231f', 'heavy', fit=214)
    cv.rect(30, 232, 226, 238, '#7c2a22')
    cv.text(128, 264, 'TWELVE ROUNDS', 28, '#7c2a22', 'bold', fit=200, squeeze=0.8)
    cv.text(128, 298, 'MERCER ST. ARMORY', 18, '#26231f', 'serifb', fit=200)
    cv.text(128, 326, 'RINGSIDE $25  ·  HALL $10', 13, '#26231f', 'serif', fit=200)
    out.append(('poster6', cv.out(), 0.7, 0.6))
    for i, (n, c, age, tear) in enumerate(out):
        add(n, paper(c, 900 + i, age, tear), 'print', 0.62, 'wall', 'over', 320, hard=0.9, spin=0, layer=2)

    # pasted cluster of overlapping bills
    CW, CH = 512, 320
    acc = D('#000000', np.zeros((CH, CW), np.float32), None, 0.9)
    spots = [(10, 30, 0), (150, 8, 3), (300, 40, 1), (90, 90, 5), (250, 100, 2), (350, 20, 0)]
    for j, (px, py, k) in enumerate(spots):
        c = resize(out[k][1], 210, 150)
        p = paper(c, 950 + j, 0.7 - j * 0.06, 0.8 - j * 0.1, 4)
        sl = (slice(py, py + 210), slice(px, px + 150))
        s = D(acc.c[sl], acc.a[sl], acc.n[sl], acc.r[sl]).over(p)
        acc.c[sl], acc.a[sl], acc.n[sl], acc.r[sl] = s.c, s.a, s.n, s.r
    add('posters', acc.crop(), 'print', 1.9, 'wall', 'over', 448, group='bills', hard=0.9, spin=0, layer=2)

    # torn remains of old bills
    S = 320; acc = D('#000000', np.zeros((S, S), np.float32), None, 0.9)
    for j in range(4):
        c = resize(out[(j * 2 + 1) % 6][1], S, S)
        f = blob(S, 970 + j, 0.62 - j * 0.1, 0.6, 4)
        a = sstep(0, 0.02, f) * edge(S, m=0.03)
        c = mix(desat(c, 0.6), hexc('#a59c88'), 0.55 - j * 0.08)
        c = mix(hexc('#b0a894'), c, sstep(0.0, 0.05, f))
        acc = acc.over(D(c * 0.9, a, nrm(blur(a, 1) + fbm(S, S, j, 8, 4), 2), 0.9))
    add('poster_torn', acc, 'print', 1.1, 'wall', 'over', 256, group='torn')


def taped(d, seed=0):
    h, w = d.shape; cv = Canvas(w, h)
    cv.poly([(w * 0.36, 2), (w * 0.64, 0), (w * 0.65, 16), (w * 0.35, 18)])
    return d.over(D('#b8ad8a', cv.out() * 0.75, None, 0.4))


def flyers():
    W, H = 180, 240; rng = np.random.default_rng(21)

    def tabs(c, n=8):
        d = paper(c, int(rng.integers(1e6)), 0.25, 0.0, 5, False)
        x0 = 5; tw = (W - 10) / n
        for i in range(n):
            xa = int(x0 + i * tw)
            d.a[int(H * 0.74):, xa:xa + 1] = 0
            if rng.random() < 0.35:
                d.a[int(H * 0.74) + int(rng.integers(0, 8)):, xa:int(xa + tw)] = 0
        return d

    def tabbed(bg, ink, head, sub, seed):
        cv = Canvas(W, H, bg)
        cv.text(W / 2, 34, head, 30, ink, 'bold', fit=156, squeeze=0.85)
        cv.text(W / 2, 62, sub, 14, ink, 'sans', fit=156)
        greek(cv, 20, 82, 160, 160, ink, rng, 7, 1)
        for i in range(8):
            for k in range(6):
                cv.rect(12 + i * 21.2, 186 + k * 7, 18 + i * 21.2, 190 + k * 7, ink)
        return taped(tabs(cv.out()))
    add('flyer1', tabbed('#d8d4c8', '#2a2a2a', 'ROOM TO LET', '$450 / month · share bath', 1), 'print', 0.24, 'wall', 'over', 224, spin=0, hard=0.9, layer=2)
    add('flyer2', tabbed('#c8b860', '#3a2a20', 'GUITAR LESSONS', 'all levels · first one free', 2), 'print', 0.24, 'wall', 'over', 224, spin=0, hard=0.9, layer=2)
    # lost cat
    cv = Canvas(W, H, '#d6d2c6'); cv.text(W / 2, 30, 'MISSING', 36, '#8a2620', 'heavy', fit=156)
    cv.rect(34, 54, 146, 160, '#8d8a82'); cv.ell(90, 128, 34, 30, '#1e1e1e'); cv.ell(90, 92, 22, 19, '#1e1e1e')
    cv.poly([(70, 86), (72, 62), (86, 76)], '#1e1e1e'); cv.poly([(110, 86), (108, 62), (94, 76)], '#1e1e1e')
    cv.ell(82, 92, 3, 4, '#b8b060'); cv.ell(98, 92, 3, 4, '#b8b060')
    cv.text(W / 2, 178, 'Answers to Juniper', 14, '#2a2a2a', 'serifb', fit=156); cv.text(W / 2, 200, 'REWARD  555-0142', 16, '#2a2a2a', 'bold', fit=156)
    greek(cv, 30, 214, 150, 230, '#555555', rng, 5)
    add('flyer3', taped(paper(cv.out(), 31, 0.35, 0.15, 5, False)), 'print', 0.24, 'wall', 'over', 224, spin=0, hard=0.9, layer=2)
    # notice
    cv = Canvas(W, H, '#d4d4cc'); cv.rect(10, 12, 170, 52, '#7c2a22'); cv.text(W / 2, 32, 'NOTICE', 30, '#e0dccf', 'bold', fit=150)
    cv.text(W / 2, 70, 'TO ALL TENANTS', 16, '#2a2a2a', 'bold', fit=150)
    greek(cv, 18, 88, 162, 190, '#444444', rng, 6); cv.line(spline([(90, 212), (105, 200), (110, 216), (125, 204), (150, 210)]), '#2a3a6a', 1.6)
    add('notice', taped(paper(cv.out(), 32, 0.3, 0.1, 5, False)), 'print', 0.24, 'wall', 'over', 224, spin=0, hard=0.9, layer=2)
    # memo / office sheet
    cv = Canvas(W, H, '#d8d8d2'); cv.text(18, 26, 'MEMORANDUM', 15, '#333333', 'monob', 'lm', fit=140); cv.rect(18, 38, 162, 40, '#555555')
    greek(cv, 18, 52, 162, 130, '#666666', rng, 6)
    for i in range(6):
        bh = rng.uniform(15, 60); cv.rect(30 + i * 22, 210 - bh, 44 + i * 22, 210, '#5a6a78')
    cv.rect(24, 210, 164, 212, '#333333')
    add('memo', taped(paper(cv.out(), 33, 0.1, 0.0, 5, False)), 'print', 0.22, 'wall', 'over', 224, spin=0, hard=0.9, layer=2)
    # cluster of handbills
    CW, CH = 400, 290; acc = D('#000000', np.zeros((CH, CW), np.float32), None, 0.9)
    words = [('CASH FOR GOLD', '#c9b25a'), ('MOVERS', '#d0ccc0'), ('WE BUY CARS', '#b98a8a'), ('DJ KESSLER', '#8aa0a8'), ('LOCKSMITH 24H', '#d0ccc0'), ('ROOMMATE?', '#a8b08a'), ('YARD SALE', '#c8a070')]
    for j, (t, bg) in enumerate(words):
        w, h = 110, 140; cv = Canvas(w, h, bg); cv.text(w / 2, 28, t, 22, '#262626', 'bold', fit=92, squeeze=0.8)
        if j % 2:
            cv.ell(w / 2, 70, 22, c='#3a3a3a')
        else:
            greek(cv, 12, 50, 98, 92, '#444444', rng, 6)
        greek(cv, 12, 100, 98, 128, '#444444', rng, 6)
        p = paper(cv.out(), 40 + j, rng.uniform(0.2, 0.6), rng.uniform(0, 0.4), 4, False)
        px, py = int(4 + (j % 4) * 92 + rng.integers(0, 6)), int(4 + (j // 4) * 128 + rng.integers(0, 8))
        px = min(px, CW - w); py_ = min(py, CH - h); sl = (slice(py_, py_ + h), slice(px, px + w))
        s = D(acc.c[sl], acc.a[sl], acc.n[sl], acc.r[sl]).over(p)
        acc.c[sl], acc.a[sl], acc.n[sl], acc.r[sl] = s.c, s.a, s.n, s.r
    add('flyers', acc.crop(), 'print', 0.9, 'wall', 'over', 320, group='bills', spin=0, hard=0.85, layer=2)


# ------------------------------------------------------------------ graffiti
# Loose single-stroke capitals on a 0..1 grid (y down).
GLYPH = {
    'A': [[(0, 1), (.5, 0), (1, 1)], [(.2, .65), (.8, .6)]], 'B': [[(0, 1), (0, 0), (.8, .1), (.7, .45), (0, .5), (.9, .6), (.8, .95), (0, 1)]],
    'C': [[(1, .15), (.5, 0), (0, .4), (.1, .85), (.6, 1), (1, .85)]], 'D': [[(0, 0), (0, 1), (.7, .9), (1, .5), (.7, .1), (0, 0)]],
    'E': [[(1, 0), (0, 0), (0, 1), (1, 1)], [(0, .5), (.7, .5)]], 'G': [[(1, .15), (.5, 0), (0, .4), (.1, .85), (.6, 1), (1, .8), (1, .55), (.55, .55)]],
    'H': [[(0, 0), (0, 1)], [(1, 0), (1, 1)], [(0, .5), (1, .5)]], 'I': [[(.5, 0), (.5, 1)]],
    'K': [[(0, 0), (0, 1)], [(1, 0), (0, .55), (1, 1)]], 'L': [[(0, 0), (0, 1), (1, 1)]], 'M': [[(0, 1), (.1, 0), (.5, .6), (.9, 0), (1, 1)]],
    'N': [[(0, 1), (0, 0), (1, 1), (1, 0)]], 'O': [[(.5, 0), (0, .4), (.2, .95), (.8, .95), (1, .4), (.5, 0)]],
    'P': [[(0, 1), (0, 0), (.9, .1), (.8, .5), (0, .5)]], 'F': [[(1, 0), (0, 0), (0, 1)], [(0, .5), (.7, .5)]],
    'R': [[(0, 1), (0, 0), (.9, .1), (.8, .5), (0, .5), (1, 1)]], 'S': [[(1, .1), (.4, 0), (0, .25), (.5, .5), (1, .75), (.6, 1), (0, .9)]],
    'T': [[(0, 0), (1, 0)], [(.5, 0), (.5, 1)]], 'U': [[(0, 0), (.05, .8), (.5, 1), (.95, .8), (1, 0)]], 'V': [[(0, 0), (.5, 1), (1, 0)]],
    'W': [[(0, 0), (.25, 1), (.5, .3), (.75, 1), (1, 0)]], 'X': [[(0, 0), (1, 1)], [(1, 0), (0, 1)]], 'Y': [[(0, 0), (.5, .5), (1, 0)], [(.5, .5), (.5, 1)]],
    'Z': [[(0, 0), (1, 0), (0, 1), (1, 1)]], '0': [[(.5, 0), (0, .5), (.5, 1), (1, .5), (.5, 0)]], '3': [[(0, .05), (.9, .1), (.4, .5), (1, .7), (.5, 1), (0, .9)]],
    '7': [[(0, 0), (1, 0), (.4, 1)]], '9': [[(.9, .4), (.4, .5), (0, .25), (.5, 0), (1, .3), (.8, 1)]],
}


def hand(cv, s, x, y, size, width, rng, slant=0.25, jit=0.08, smooth=True, track=0.72, col=1, flow=False):
    cx = x; ends = []; chain = []
    for ch in s:
        if ch == ' ':
            cx += size * 0.45; continue
        sc = size * (rng.uniform(0.88, 1.12) if not flow else (1.25 if not chain else rng.uniform(0.7, 1.0))); oy = y + rng.normal(0, size * 0.05) + (size - sc) * 0.8
        for st in GLYPH[ch]:
            pts = []
            for i, (u, v) in enumerate(st):
                u += rng.normal(0, jit); v += rng.normal(0, jit)
                if i in (0, len(st) - 1):
                    u += rng.normal(0, jit); v += rng.normal(0, jit * 1.3)
                pts.append((cx + (u * 0.62 + (1 - v) * slant) * sc, oy + v * sc))
            if flow:
                if chain and math.dist(chain[-1], pts[-1]) < math.dist(chain[-1], pts[0]):
                    pts = pts[::-1]
                chain += pts
            else:
                cv.line(spline(pts, 6) if smooth and len(pts) > 2 else pts, col, width * rng.uniform(0.85, 1.15))
            ends += pts
        cx += size * track * rng.uniform(0.9, 1.08)
    if chain:
        sp = spline(chain, 8)
        for i in range(len(sp) - 1):
            (ax, ay), (bx, by) = sp[i], sp[i + 1]
            k = 0.55 + 0.75 * abs(by - ay) / (math.hypot(bx - ax, by - ay) + 1e-6)
            cv.line([sp[i], sp[i + 1]], col, width * k)
    return cx, ends


def spray(m, seed, drips=6, soft=1.6):
    h, w = m.shape; rng = np.random.default_rng(seed)
    cv = Canvas(w, h); ys, xs = np.where(m > 0.8)
    for _ in range(drips if len(ys) else 0):
        i = rng.integers(len(ys)); L = rng.uniform(10, h * 0.22)
        cv.line([(xs[i], ys[i]), (xs[i] + rng.normal(0, 0.7), min(h - 6, ys[i] + L))], 1, rng.uniform(1.5, 3))
    core = np.maximum(m, cv.out())
    over = blur(core, soft * 3) * 0.35 * (0.5 + fbm(h, w, seed, 60, 2))
    return np.clip(blur(core, soft * 0.6) * 1.1 + over, 0, 1)


def weathered(a, seed, k=0.3):
    h, w = a.shape
    return a * (1 - k * sstep(0.4, 0.8, fbm(h, w, seed, 6, 6, 0.6))) * (0.85 + 0.15 * fbm(h, w, seed + 1, 50, 2))


def graffiti():
    rng = np.random.default_rng(77)
    # marker and spray tags
    for i, (word, col, wd) in enumerate([('KREO', '#1c1c1e', 7), ('VAST', '#7a2420', 9), ('SKEW', '#c8c8c0', 8), ('MOZE', '#27406a', 6)]):
        w, h = 384, 200; cv = Canvas(w, h)
        end, pts = hand(cv, word, 50, 50, 100, wd, rng, slant=0.4, jit=0.06, track=0.6, flow=True)
        cv.line(spline([(30, 165), (150, 150), (260, 160), (min(w - 20, end + 20), 120)]), 1, wd * 0.8)
        if i % 2:
            cv.line([(min(w - 20, end + 20), 120), (end - 10, 118)], 1, wd * 0.8); cv.line([(min(w - 20, end + 20), 120), (end + 12, 145)], 1, wd * 0.8)
        else:
            for k in range(3):
                cv.line([(60 + k * 22, 40), (66 + k * 22, 18)], 1, wd * 0.7)
        a = weathered(spray(cv.out(), 100 + i, 5 if wd > 7 else 0, 1.4 if wd > 7 else 0.6), 110 + i)
        add(f'tag{i + 1}', D(col, a * 0.92, None, 0.6).crop(), 'print', 1.1 + 0.15 * i, 'wall', 'over', 288, spin=0, layer=1)
    # scrawl
    w, h = 512, 200; cv = Canvas(w, h)
    hand(cv, 'NO SLEEP', 30, 30, 70, 7, rng, 0.15, 0.07, False); hand(cv, 'IN ZONE 9', 70, 115, 55, 6, rng, 0.1, 0.07, False)
    add('scrawl', D('#8c2a22', weathered(spray(cv.out(), 120, 9), 121, 0.4) * 0.9, None, 0.6).crop(), 'print', 1.8, 'wall', 'over', 384, group='tag', spin=0, layer=1)

    # throw-ups: fat outlined letters
    for i, (word, fill, fill2, line) in enumerate([('DUSK', '#8f9aa0', '#5d6f7c', '#1a1a1c'), ('ORBIT', '#a8643c', '#7c3a2c', '#e0d8c8'), ('HUSH', '#6f8a6a', '#3f5f58', '#16181a')]):
        w, h = 512, 256
        cv = Canvas(w, h); cv.text(w / 2, h / 2 - 8, word, 190, 1, 'heavy', fit=400, track=-6)
        m = cv.out()
        dx, dy = (fbm(h, w, 130 + i, 3, 2) - 0.5) * 26, (fbm(h, w, 140 + i, 3, 2) - 0.5) * 26
        x, y = grid(h, w)
        m = warp(m, dx + (y - 0.5) * 40, dy)
        dist = ndimage.distance_transform_edt(m < 0.5) - ndimage.distance_transform_edt(m >= 0.5)
        body = sstep(7, 5, dist); outer = sstep(15, 13, dist)
        shadow = sstep(15, 13, ndimage.shift(dist, (9, 8), order=1, mode='nearest'))
        g = fbm(h, w, 150 + i, 5, 4)
        fc = mix(hexc(fill), hexc(fill2), sstep(0.35, 0.65, y + (g - 0.5) * 0.3))
        hl = sstep(0, -3, dist) * sstep(-9, -5, dist) * sstep(0.5, 0.3, y) * (np.roll(dist, 6, 0) > dist)
        fc = mix(fc, hexc('#e8e4d8'), hl * 0.7)
        c = mix(solid(h, w, '#141414'), hexc(line), outer); c = mix(c, fc, body)
        a = np.maximum(outer, shadow * 0.9)
        a = weathered(np.clip(blur(a, 1.0) + blur(a, 5) * 0.25, 0, 1), 160 + i, 0.45)
        add(f'throwup{i + 1}', D(desat(c, 0.3), a * 0.93, None, 0.55).crop(), 'print', 2.4, 'wall', 'over', 448, group='graffiti', spin=0, hard=0.8, layer=1)

    # stencil
    S = 256; cv = Canvas(S, S)
    cv.ell(128, 100, 78, 44); cv.ell(128, 100, 62, 30, 0.0); cv.ell(128, 100, 26); cv.ell(136, 92, 7, c=0.0)
    for k in range(7):
        a_ = math.pi * (1.15 + k * 0.1167); cv.line([(128 + math.cos(a_) * 92, 110 + math.sin(a_) * 66), (128 + math.cos(a_) * 112, 110 + math.sin(a_) * 86)], 1, 7)
    cv.rect(124, 50, 132, 72, 0.0); cv.rect(124, 128, 132, 150, 0.0)
    cv.text(128, 190, 'LOOK UP', 54, 1, 'heavy', fit=220, squeeze=0.8)
    for k in range(8):
        cv.rect(20 + k * 30, 186, 23 + k * 30, 194, 0.0)
    add('stencil', D('#1e1e20', weathered(spray(cv.out(), 170, 4, 1.2), 171, 0.4) * 0.9, None, 0.7).crop(), 'print', 0.9, 'wall', 'over', 256, spin=0, layer=1)
    # buffed-over patch
    w, h = 384, 256; x, y = grid(h, w)
    cv = Canvas(w, h)
    for k in range(9):
        yy = 50 + k * 19 + rng.normal(0, 4); cv.line([(50 + rng.uniform(0, 30), yy), (w - 50 - rng.uniform(0, 30), yy + rng.normal(0, 5))], 1, 34)
    m = cv.out(); f = fbm(h, w, 180, 30, 3, aniso=(3, 1))
    a = sstep(0.3, 0.6, blur(m, 3) + (f - 0.5) * 0.5)
    add('buff', D(solid(h, w, '#77756c') * (0.92 + 0.12 * f)[..., None], a * 0.95, nrm(f, 1.5), 0.8), 'print', 2.0, 'wall', 'over', 256, spin=0, tint=1, op=0.85)


def build():
    posters(); flyers(); graffiti()
