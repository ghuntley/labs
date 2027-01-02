"""Surface layers for the shared sets. Same packing as tests/spaceballs/fleet/surfaces.py.
  python3 tests/spaceballs/sets/surfaces.py [cache dir] [--preview out.jpg]
"""
import sys, os, json, math
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../fleet'))
from surfaces import *
import surfaces as S0


def col(h):
    h = h.lstrip('#'); return (np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)], np.float32)) ** 2.2


def wall():
    """Interior bulkhead panels: large clean plates, seams, fasteners, the odd access hatch."""
    c = Canvas(.55, .7); r = rng(201)
    cs, _ = cells(202, 120, .5, 2)
    for x, y, w, h in cs:
        z = r.uniform(.85, .92); tone = r.uniform(.95, 1.04)
        c.rect(x + 2, y + 2, w - 4, h - 4, z, tone, bev=3, rough=r.uniform(-.06, .06))
        k = r.random()
        if k < .35 and w > 80 and h > 80:
            c.rect(x + 18, y + 18, w - 36, h - 36, z - .08, tone * .95, bev=4)
        elif k < .55 and w > 80 and h > 60:
            for i in range(y + h - 60, y + h - 16, 7): c.rect(x + 20, i, w - 40, 3, z - .25, tone * .55, bev=1)
        elif k < .7 and w > 80 and h > 80:
            c.rect(x + 24, y + 24, 50, 60, z - .1, tone * .8, bev=1); c.rect(x + 26, y + 26, 46, 56, z, tone, bev=2); c.rect(x + 60, y + 48, 6, 12, z + .06, .8, bev=1)
        for i in (x + 9, x + w - 9):
            for j in (y + 9, y + h - 9): c.disc(i, j, 2.5, z + .04, tone * .85, bev=1)
    return finish_hard(c, 203, .35, 4, .4, .5)


def deck():
    """Polished deck plates."""
    c = Canvas(.6, .75); r = rng(211)
    s = N // 2
    for i in range(2):
        for j in range(2):
            c.rect(i * s + 1, j * s + 1, s - 2, s - 2, .9, r.uniform(.93, 1.05), bev=2, rough=r.uniform(-.05, .05))
            for a in (10, s - 10):
                for b in (10, s - 10): c.disc(i * s + a, j * s + b, 3, .95, .85, bev=1)
    l = finish_hard(c, 212, .5, 3, 0, .5)
    l.rough += (fbm(N, 5, 213) - .5) * .35
    return l


def grate():
    x, y = grid()
    u, v = (x * 16) % 1, (y * 4) % 1
    bar = np.maximum(ss(.32, .22, np.abs(u - .5)), ss(.06, .04, np.abs(v - .5)))
    fr = ss(.03, .02, np.minimum(np.minimum(x, 1 - x), np.minimum(y, 1 - y)))
    h = blur(np.maximum(bar, fr), 1)
    n = fbm(N, 6, 221)
    return L((.12 + .88 * h) * (1 + (n - .5) * .4), h, (1 - h) * .3 + (n - .5) * .2, bump=6, cav=1 - h)


def lightgrid():
    """Backlit ceiling and floor panels divided by mullions."""
    x, y = grid(); k = 4
    u, v = (x * k) % 1, (y * k) % 1
    d = np.minimum(np.minimum(u, 1 - u), np.minimum(v, 1 - v))
    m = ss(.06, .1, d)
    r = rng(231); var = r.uniform(.75, 1, (k, k))[(y * k).astype(int), (x * k).astype(int)]
    soft = .7 + .3 * ss(.05, .5, d)
    diff = 1 + (fbm(N, 20, 232, 3) - .5) * .15
    return L(.25 + .75 * m * soft, 1 - m * .6, m * -.2, m * var * soft * diff, bump=4, cav=m * 0)


def buttons():
    """A console face: rows of keys, toggles, readouts. Full colour; mask lights the lamps."""
    r = rng(241)
    alb = np.zeros((N, N, 3), np.float32) + col('#8c8e90'); h = np.full((N, N), .5, np.float32); m = np.zeros((N, N), np.float32); ro = np.zeros((N, N), np.float32)
    pal = [col(c) for c in ('#e8e4d8', '#d8d4c8', '#303236', '#d83a28', '#e8a020', '#40b060', '#4080d8', '#f0f0f0')]
    def R(x, y, w, hh, c, z=None, e=None, rr=None):
        x, y, w, hh = int(x), int(y), int(w), int(hh)
        alb[y:y + hh, x:x + w] = c
        if z is not None: h[y:y + hh, x:x + w] = z
        if e is not None: m[y:y + hh, x:x + w] = e
        if rr is not None: ro[y:y + hh, x:x + w] = rr
    cs = []
    for i in range(2):
        for j in range(2): split(r, i * 256, j * 256, 256, 256, 70, cs, 0, .3)
    for x, y, w, hh in cs:
        R(x + 3, y + 3, w - 6, hh - 6, col('#6e7074') * r.uniform(.8, 1.2), .55)
        k = r.random(); x0, y0, w0, h0 = x + 12, y + 12, w - 24, hh - 24
        if k < .4:
            s = int(r.choice([14, 18, 24])); nx, ny = w0 // s, h0 // s
            base = r.integers(0, 8)
            for i in range(nx):
                for j in range(ny):
                    ci = base if r.random() < .7 else r.integers(0, 8); lit = ci >= 3 and r.random() < .8
                    R(x0 + i * s, y0 + j * s, s - 5, s - 5, pal[ci], .8, r.uniform(.5, 1) if lit else 0, -.2)
        elif k < .55:
            R(x0, y0, w0, h0, col('#0a1410'), .4, 0, -.35)
            c = col(r.choice(['#40e080', '#ffb040', '#50b0ff']))
            for j in range(6, h0 - 8, 9): R(x0 + 6, y0 + j, r.integers(8, max(9, w0 - 12)), 4, c, None, .8)
        elif k < .7:
            n = max(2, w0 // 16)
            for i in range(n):
                R(x0 + i * 16 + 5, y0 + 4, 4, h0 - 8, col('#151515'), .3)
                R(x0 + i * 16, y0 + r.integers(4, max(5, h0 - 16)), 14, 12, pal[r.integers(0, 3)], .95)
        elif k < .82:
            n = max(2, w0 // 10); c = col(r.choice(['#ff9030', '#50e070', '#ff4030']))
            for i in range(n):
                lv = r.uniform(.2, 1)
                for j in range(0, h0 - 6, 8):
                    on = (1 - j / h0) < lv
                    R(x0 + i * 10, y0 + j, 7, 5, c if on else col('#202020'), .6, .9 if on else 0)
        else:
            for i in range(0, w0 - 16, 22):
                for j in range(0, h0 - 20, 28):
                    R(x0 + i + 4, y0 + j + 4, 10, 16, col('#202022'), .6); R(x0 + i + 7, y0 + j + (0 if r.random() < .5 else 10), 4, 14, col('#d0d0d0'), 1.0)
                    R(x0 + i + 2, y0 + j + 23, 14, 2, col('#e8e8e8'))
    h = blur(h, .8); cav = cavity(h, 3)
    alb *= (1 - cav * .5)[..., None]
    return L(alb, h, ro, m, bump=4, cav=cav, keep=True)


def carpet():
    """Seventies shag."""
    a = noise(N, 150, 251); b = noise(N, 70, 252); c = fbm(N, 5, 253); d = noise(N, 110, 254, (.5, 2))
    h = np.clip(.5 + (a - .5) * 1.4 + (b - .5) * .9 + (d - .5) * .6, 0, 1)
    t = (.6 + .6 * h) * (1 + (c - .5) * .35)
    return L(t, h, h * 0, bump=3, cav=(1 - h) * .6)


def panelwood():
    """Grooved seventies wall panelling."""
    l = scan('american_walnut_veneer', .6, 1.3, 1, 1, flat=True, rot=True)
    x, y = grid(); r = rng(261)
    edges = np.cumsum([0] + list(r.uniform(.6, 1.4, 8))); edges /= edges[-1]
    idx = np.clip(np.searchsorted(edges, x[0]) - 1, 0, 7)
    d = np.minimum(x[0] - edges[idx], edges[idx + 1] - x[0])
    g = ss(.002, .008, d)[None, :].repeat(N, 0)
    tone = r.uniform(.8, 1.15, 8)[idx][None, :]
    alb = l.alb.copy()
    for i in range(8): alb[:, idx == i] = np.roll(alb[:, idx == i], int(r.integers(0, N)), 0)
    return L(alb * (tone * (.35 + .65 * g))[..., None], .4 + .6 * g, l.rough, bump=5, cav=1 - g)


def retro():
    """Seventies upholstery: overlapping arcs in harvest colours."""
    x, y = grid(); k = 4
    out = np.zeros((N, N, 3), np.float32)
    pal = [col(c) for c in ('#c8661e', '#e0a030', '#6a3a1c', '#e8d0a0', '#8a5a20')]
    u, v = x * k, y * k * 2
    done = np.zeros((N, N), bool)
    for off in (1, 0, -1):
        row = np.floor(v) + off
        uu = (u + (row % 2) * .5) % 1 - .5; vv = v - row
        d = np.sqrt(uu ** 2 + (vv / 2) ** 2)
        inside = (d < .5) & ~done
        band = np.minimum((d / .5 * 5).astype(int), 4)
        for i in range(5): out[inside & (band == i)] = pal[i]
        done |= inside
    out[~done] = pal[2]
    w = noise(N, 200, 271); n = fbm(N, 6, 272)
    return L(out * (1 + (w - .5) * .5 + (n - .5) * .25)[..., None], .6 + (w - .5) * .6, w * 0, bump=1.5, keep=True)


def damask():
    S_ = 3; M = N * S_; im = Image.new('L', (M, M), 0); d = ImageDraw.Draw(im)
    def motif(cx, cy, s):
        def leaf(a, l, w, o=0):
            pts = []
            for t in np.linspace(0, 1, 12): pts.append((o + t * l, math.sin(t * math.pi) * w))
            for t in np.linspace(1, 0, 12): pts.append((o + t * l, -math.sin(t * math.pi) * w))
            ca, sa = math.cos(a), math.sin(a)
            d.polygon([(cx + (px * ca - py * sa) * s, cy + (px * sa + py * ca) * s) for px, py in pts], fill=255)
        leaf(-math.pi / 2, .9, .16); leaf(math.pi / 2, .7, .12)
        for sg in (-1, 1):
            for a, l, w in ((-.9, .75, .13), (-.35, .7, .12), (.25, .6, .11), (.8, .5, .09)):
                leaf(a if sg > 0 else math.pi - a, l, w, .08)
            for i in range(20):
                t = i / 20; a = t * 5; rr = .22 * (1 - t)
                px, py = cx + sg * (.55 + math.cos(a) * rr) * s, cy + (.55 + math.sin(a) * rr) * s
                q = .05 * s * (1 - t * .6); d.ellipse([px - q, py - q, px + q, py + q], fill=255)
        d.ellipse([cx - .14 * s, cy - .14 * s, cx + .14 * s, cy + .14 * s], fill=0)
        d.ellipse([cx - .07 * s, cy - .07 * s, cx + .07 * s, cy + .07 * s], fill=255)
    st = M / 2
    for i in range(-1, 4):
        for j in range(-1, 4):
            motif(i * st + st / 2, j * st + st / 2, st * .36); motif(i * st, j * st, st * .2)
    m = np.asarray(im.resize((N, N), Image.LANCZOS), np.float32) / 255
    w = noise(N, 220, 281); n = fbm(N, 5, 282)
    return L((.72 + .45 * m) * (1 + (w - .5) * .2 + (n - .5) * .2), .5 + m * .3 + (w - .5) * .2, -m * .3, bump=2, cav=m * 0)


def rug():
    """A palace carpet: medallions and borders, full colour."""
    x, y = grid(); k = 2
    u, v = (x * k) % 1 - .5, (y * k) % 1 - .5
    red, navy, gold, cream = col('#7a1418'), col('#1a2448'), col('#c89a40'), col('#d8c8a0')
    out = np.zeros((N, N, 3), np.float32) + red
    dia = np.abs(u) + np.abs(v); a = np.arctan2(v, u); rr = np.hypot(u, v)
    out[np.abs(dia - .5) < .02] = gold
    out[dia > .62] = navy
    lob = .26 + .05 * np.cos(a * 8)
    out[rr < lob] = navy; out[np.abs(rr - lob) < .015] = gold
    out[rr < .15 + .04 * np.cos(a * 8 + .4)] = cream; out[rr < .09] = red; out[rr < .04] = gold
    cu, cv = (x * k + .5) % 1 - .5, (y * k + .5) % 1 - .5; cr = np.hypot(cu, cv); ca = np.arctan2(cv, cu)
    out[cr < .1 + .04 * np.cos(ca * 6)] = gold; out[cr < .05] = red
    fu, fv = (x * 16) % 1 - .5, (y * 16) % 1 - .5
    dots = (np.hypot(fu, fv) < .12) & (rr > .36) & (dia < .46)
    out[dots] = gold
    w = noise(N, 200, 291); n = fbm(N, 4, 292)
    out = np.stack([blur(out[..., i], .7) for i in range(3)], -1)
    return L(out * (1 + (w - .5) * .5 + (n - .5) * .4)[..., None], .6 + (w - .5) * .5, w * 0, bump=1.5, keep=True)


def checker():
    """Marble checkerboard floor."""
    l = scan('marble_01', 0, 1.5, 1, .5, flat=True)
    x, y = grid(); k = 2
    c = ((np.floor(x * k) + np.floor(y * k)) % 2)
    u, v = (x * k) % 1, (y * k) % 1
    d = np.minimum(np.minimum(u, 1 - u), np.minimum(v, 1 - v)); g = ss(0, .008, d)
    t = l.alb.mean(-1); t = t / t.mean()
    alb = np.where(c > 0, t, .12 * (1 + (t - 1) * 2.5).clip(.3, 3)) * (.5 + .5 * g)
    return L(alb, .6 + .4 * g, (1 - g) * .4 + l.rough * .5, bump=2, cav=1 - g)


def marble():
    """Veined white marble, generated so it tiles cleanly."""
    x, y = grid()
    w1 = fbm(N, 3, 301, 6); w2 = fbm(N, 6, 302, 5)
    v1 = np.abs(np.sin((x * 2 + y + w1 * 2.2) * math.pi)); v2 = np.abs(np.sin((x - y * 2 + w2 * 2.5) * math.pi))
    vein = np.exp(-v1 * 14) * .7 + np.exp(-v2 * 24) * .4
    t = 1 - vein * .45 + (w1 - .5) * .2
    return L(t, .9 - vein * .05, vein * .08 + (w2 - .5) * .1, bump=.5, cav=vein * 0)


def tiles():
    """Glazed square tiles."""
    c = Canvas(.3, .6); r = rng(311); k = 8; s = N // k
    for i in range(k):
        for j in range(k): c.rect(i * s + 2, j * s + 2, s - 4, s - 4, .9, r.uniform(.94, 1.04), bev=4, rough=r.uniform(-.05, .05))
    c.r[c.h < .5] = .6
    return L(c.t * (1 + (fbm(N, 6, 312) - .5) * .1), c.h, c.r, bump=3)


def gingham():
    x, y = grid(); k = 8
    a = (np.floor(x * k) % 2); b = (np.floor(y * k) % 2)
    w = noise(N, 200, 321)
    t = (a + b) / 2
    out = col('#f0e8dc') * (1 - t[..., None]) + col('#b01818') * t[..., None]
    return L(out * (1 + (w - .5) * .3)[..., None], .6 + (w - .5) * .5, w * 0, bump=1.5, keep=True)


def tuft():
    """Buttoned upholstery."""
    x, y = grid(); k = 4
    u, v = (x + y) * k, (x - y) * k
    fu, fv = u % 1 - .5, v % 1 - .5
    h = np.clip(1 - (np.abs(fu) ** 3 + np.abs(fv) ** 3) * 8, 0, 1) ** .5
    d = np.hypot(.5 - np.abs(fu), .5 - np.abs(fv)); h = h * (.4 + .6 * ss(0, .3, d))
    n = fbm(N, 40, 331, 3)
    h = np.clip(h + (n - .5) * .1, 0, 1)
    return L(.55 + .5 * h, h, (1 - h) * .1, bump=10, cav=(1 - h) * .7)


def leaves():
    """Clipped hedge foliage."""
    S_ = 2; M = N * S_; r = rng(341)
    im = Image.new('L', (M, M), 40); d = ImageDraw.Draw(im)
    for i in range(2600):
        cx, cy = r.uniform(0, M, 2); a = r.uniform(0, 6.28); l = r.uniform(14, 26) * S_; w = l * .45
        v = int(70 + 185 * (i / 2600) * r.uniform(.6, 1))
        ca, sa = math.cos(a), math.sin(a)
        pts = [(px * ca - py * sa, px * sa + py * ca) for px, py in ((-l, 0), (-l * .4, w), (l * .4, w * .8), (l, 0), (l * .4, -w * .8), (-l * .4, -w))]
        for ox in (-M, 0, M):
            for oy in (-M, 0, M):
                if -60 < cx + ox < M + 60 and -60 < cy + oy < M + 60: d.polygon([(cx + ox + px, cy + oy + py) for px, py in pts], fill=v)
    h = np.asarray(im.resize((N, N), Image.LANCZOS), np.float32) / 255
    n = fbm(N, 6, 342)
    t = (.25 + 1.1 * h) * (1 + (n - .5) * .5)
    alb = np.stack([t * (1 + (n - .5) * .5), t, t * .9], -1)
    return L(alb, blur(h, 1.5), (1 - h) * .2, bump=6, cav=1 - h)


def stained():
    """Leaded stained glass, full colour."""
    r = rng(351); x, y = grid()
    n = 70; P = r.uniform(0, 1, (n, 2))
    d1 = np.full((N, N), 9.); d2 = d1.copy(); idx = np.zeros((N, N), int)
    for i, (px, py) in enumerate(P):
        dx = np.abs(x - px); dx = np.minimum(dx, 1 - dx); dy = np.abs(y - py); dy = np.minimum(dy, 1 - dy)
        d = np.sqrt(dx * dx + dy * dy * 1.6)
        closer = d < d1; d2 = np.where(closer, d1, np.minimum(d2, d)); idx[closer] = i; d1 = np.minimum(d1, d)
    pal = np.array([col(c) for c in ('#b01828', '#1840b0', '#e0a020', '#208048', '#7030a0', '#e8d8b0', '#2060c0', '#c03020')])
    pick = r.integers(0, len(pal), n)
    lead = ss(.004, .01, d2 - d1)
    nz_ = fbm(N, 12, 352)
    out = pal[pick][idx] * (lead * (.7 + .6 * nz_))[..., None] + .01
    return L(out, 1 - lead * .5, (1 - lead) * .4, lead * (.6 + .5 * nz_), bump=3, keep=True)


def books():
    """A shelf of spines."""
    r = rng(361); out = np.zeros((N, N, 3), np.float32); h = np.zeros((N, N), np.float32)
    pal = [col(c) for c in ('#6a1a18', '#1a3a2a', '#1c2a50', '#5a3a1c', '#8a6a30', '#3a1a30', '#a08a60', '#202020')]
    rows = 2; rh = N // rows
    for j in range(rows):
        x = 0
        while x < N:
            w = int(min(r.integers(14, 34), N - x)); top = int(r.integers(20, 70)); c = pal[r.integers(0, len(pal))] * r.uniform(.7, 1.3)
            y0, y1 = j * rh + top, (j + 1) * rh - 14
            prof = np.sin(np.linspace(.3, 2.84, w))
            out[y0:y1, x:x + w] = c * (.6 + .4 * prof)[None, :, None]; h[y0:y1, x:x + w] = .6 + .4 * prof
            for b in (20, 30, y1 - y0 - 30): out[y0 + b:y0 + b + 4, x + 2:x + max(3, w - 2)] = col('#c8a050')
            x += w
        out[(j + 1) * rh - 14:(j + 1) * rh] = col('#4a2c18'); h[(j + 1) * rh - 14:(j + 1) * rh] = 1
    out += .005
    return L(out, blur(h, 1), h * 0, bump=4, keep=True)


def tapes():
    """Rows of videotape spines."""
    r = rng(371); out = np.zeros((N, N, 3), np.float32) + .01; h = np.zeros((N, N), np.float32)
    pal = [col(c) for c in ('#d8d6d0', '#d8d6d0', '#c8c6c0', '#c8a030', '#c8a030', '#a03028', '#34507a', '#202020', '#d8d6d0', '#b86a30')]
    rows = 2; rh = N // rows; w = 32
    for j in range(rows):
        for i in range(N // w):
            x = i * w; y0 = j * rh + 40; y1 = (j + 1) * rh - 16; c = pal[r.integers(0, len(pal))]
            out[y0:y1, x + 1:x + w - 1] = c; h[y0:y1, x + 1:x + w - 1] = 1
            ink = .02 if c.mean() > .2 else .8
            for q in range(y0 + 30, y1 - 50, 14):
                if r.random() < .85: out[q:q + 9, x + 10:x + 22] = ink
            out[y0 + 6:y0 + 20, x + 4:x + w - 4] = pal[r.integers(0, len(pal))]
        out[(j + 1) * rh - 16:(j + 1) * rh] = col('#707478'); h[(j + 1) * rh - 16:(j + 1) * rh] = 1
    return L(out, blur(h, 1), h * 0, bump=3, keep=True)




def ribs():
    """Fine horizontal ribbing, as on bulkheads and roller shutters."""
    x, y = grid(); f = (y * 24) % 1
    h = np.sin(f * math.pi) ** .6
    n = fbm(N, 5, 381)
    return L((.7 + .3 * h) * (1 + (n - .5) * .25), h, (1 - h) * .15 + (n - .5) * .2, bump=4, cav=(1 - h) * .6)


def sand():
    x, y = grid()
    w = fbm(N, 3, 391, 3); f = (y * 14 + w * 3) % 1
    h = np.where(f < .7, f / .7, (1 - f) / .3); h = blur(h, 2)
    g = noise(N, 220, 392)
    return L((.85 + .2 * h) * (1 + (g - .5) * .25), np.clip(h * .8 + g * .2, 0, 1), g * 0, bump=4, cav=(1 - h) * .3)


def coffer():
    """Raised and fielded wall panelling."""
    c = Canvas(.7, 1)
    for i in range(2):
        for j in range(2):
            x, y = i * 256, j * 256
            c.rect(x + 24, y + 24, 208, 208, .4, .85, bev=6); c.rect(x + 44, y + 44, 168, 168, .85, 1.02, bev=18)
    return finish_hard(c, 401, .2, 5, 0, .6)


def gilt():
    """Carved gilt moulding running along u."""
    x, y = grid()
    u, v = (x * 8) % 1 - .5, (y * 2) % 1
    egg = np.sqrt(np.clip(1 - (u / .38) ** 2 - ((v - .5) / .32) ** 2, 0, 1))
    band = np.maximum(ss(.1, .04, v), ss(.9, .96, v)) * .8
    bead = np.sqrt(np.clip(1 - (((x * 24) % 1 - .5) / .5) ** 2 - ((v - .14) / .05) ** 2, 0, 1)) * .7
    h = np.clip(.2 + np.maximum(np.maximum(egg * .8, band), bead), 0, 1)
    n = fbm(N, 8, 411)
    return L((.45 + .7 * h) * (1 + (n - .5) * .3), h, (1 - h) * .25, bump=8, cav=1 - h)


def circuit():
    """Glowing schematic lines for sci-fi wall displays."""
    r = rng(421); im = Image.new('L', (N, N), 0); d = ImageDraw.Draw(im)
    for _ in range(60):
        x, y = r.integers(0, 32, 2) * 16; v = int(r.uniform(90, 255)); pts = [(x, y)]
        for _ in range(4):
            if r.random() < .5: x += int(r.integers(-6, 7)) * 16
            else: y += int(r.integers(-6, 7)) * 16
            pts.append((x, y))
        d.line(pts, fill=v, width=3); d.rectangle([x - 5, y - 5, x + 5, y + 5], outline=v, width=2)
    for i in range(0, N, 64): d.line([i, 0, i, N], fill=30); d.line([0, i, N, i], fill=30)
    m = np.asarray(im, np.float32) / 255
    return L(.15 + m * 1.5, np.full((N, N), .9), m * 0 - .2, m, bump=1, cav=m * 0)


def city():
    """Distant lit windows for skylines."""
    r = rng(431); m = np.zeros((N, N), np.float32); t = np.ones((N, N), np.float32)
    for j in range(0, N, 16):
        on = r.random() < .6
        for i in range(0, N, 16):
            if r.random() < .2: on = not on
            t[j + 3:j + 12, i + 3:i + 12] = .5
            if on and r.random() < .8: m[j + 3:j + 12, i + 3:i + 12] = r.uniform(.3, 1); t[j + 3:j + 12, i + 3:i + 12] = 1.5
    return L(t, np.where(t == 1, .9, .6), m * 0, m, bump=2)


def vinyl():
    """Vinyl wall covering: a fine pebbled grain and the faintest mottling."""
    l = scan('leather_white', 0, .5, 2, .7, flat=True)
    n = fbm(N, 3, 441); g = noise(N, 180, 442)
    l.alb = l.alb * (1 + (n - .5) * .07 + (g - .5) * .05)[..., None]
    l.rough = l.rough * .5 + (n - .5) * .15; l.cav = l.cav * .3
    return l


def cord():
    """Wide-wale corduroy, ribs running up v."""
    x, y = grid(); k = 48
    f = (x * k) % 1; rib = np.sin(f * math.pi) ** .7
    fz = noise(N, 200, 451); st = fbm(N, 12, 452, 3, aniso=(.3, 3)); n = fbm(N, 4, 453)
    h = np.clip(rib * .8 + (fz - .5) * .25, 0, 1)
    return L((.62 + .45 * rib) * (1 + (st - .5) * .3 + (n - .5) * .2 + (fz - .5) * .2), h, (1 - rib) * .1, bump=2.5, cav=(1 - rib) * .5)


def velour():
    """Crushed velour upholstery with a soft sheen."""
    l = scan('scuba_suede', 0, 1.4, 1, 1.2, flat=True)
    n = fbm(N, 5, 461, 4); fz = noise(N, 220, 462)
    l.alb = l.alb * (1 + (n - .5) * .3 + (fz - .5) * .18)[..., None]
    l.rough = (n - .5) * .3
    return l


def weave():
    """Heavy slubbed curtain cloth."""
    l = scan('hessian_230', 0, 1.1, 1, 1.0, flat=True)
    s = fbm(N, 30, 471, 3, aniso=(.15, 4))
    l.alb = l.alb * (1 + (s - .5) * .22)[..., None]
    return l


def shag():
    """Deep pile carpet in clumps."""
    l = scan('curly_teddy_natural', 0, 1.5, 2, 1.6)
    n = fbm(N, 4, 481); c = fbm(N, 24, 482, 3)
    l.alb = l.alb * (1 + (n - .5) * .3 + (c - .5) * .4)[..., None]
    l.h = np.clip(l.h * .7 + c * .3, 0, 1)
    return l


def quilt():
    """Square padded panels, as lining a cabin."""
    x, y = grid(); k = 4
    u, v = (x * k) % 1, (y * k) % 1
    a, b = 1 - np.abs(u * 2 - 1), 1 - np.abs(v * 2 - 1)
    h = ((1 - (1 - a) ** 4) * (1 - (1 - b) ** 4)) ** .6
    n = fbm(N, 30, 491, 3); w = fbm(N, 10, 492, 3)
    h = np.clip(h + (n - .5) * .06 + (w - .5) * .1 * (1 - h), 0, 1)
    return L((.6 + .45 * h) * (1 + (n - .5) * .08), h, (1 - h) * .1, bump=7, cav=(1 - h) * .6)


def hide2():
    """Worn, creased leather."""
    return scan('leather_red_02', 0, 1.2, 1, 1.3, flat=True)


def console_face():
    """A restrained 1980s console: pale grey plates, banks of small keys, toggles, a few amber and red lamps."""
    r = rng(501)
    alb = np.zeros((N, N, 3), np.float32) + col('#8a8884'); h = np.full((N, N), .5, np.float32); m = np.zeros((N, N), np.float32); ro = np.zeros((N, N), np.float32)
    def R(x, y, w, hh, c, z=None, e=None, rr=None):
        x, y, w, hh = int(x), int(y), int(w), int(hh)
        alb[y:y + hh, x:x + w] = c
        if z is not None: h[y:y + hh, x:x + w] = z
        if e is not None: m[y:y + hh, x:x + w] = e
        if rr is not None: ro[y:y + hh, x:x + w] = rr
    lamps_ = [col(c) for c in ('#ff4a28', '#ffa030', '#ffd070', '#f0f0e8', '#70d080')]
    keys_ = [col(c) for c in ('#c8c6c0', '#b0aea8', '#5a5a5c', '#3a3a3c')]
    cs = []
    for i in range(2):
        for j in range(2): split(r, i * 256, j * 256, 256, 256, 80, cs, 0, .35)
    for x, y, w, hh in cs:
        R(x, y, w, hh, col('#4a4a4a'), .4)
        dark = r.random() < .25
        R(x + 2, y + 2, w - 4, hh - 4, (col('#3c3c3e') if dark else col('#9a9894')) * r.uniform(.9, 1.08), .55)
        ink = col('#c8c8c8') if dark else col('#303030')
        k = r.random(); x0, y0, w0, h0 = x + 12, y + 14, w - 24, hh - 26
        R(x0, y0 - 6, min(w0, 40), 3, ink)
        if k < .4:
            s = int(r.choice([12, 14, 16])); base = keys_[r.integers(0, 4)]; lc = lamps_[r.choice([0, 1, 1, 2, 3, 4])]
            for i in range(w0 // s):
                for j in range(h0 // s):
                    on = r.random() < .16
                    R(x0 + i * s, y0 + j * s, s - 4, s - 4, lc if on else base, .75, r.uniform(.6, 1) if on else 0, -.15)
        elif k < .55:
            R(x0, y0, w0, h0, col('#0a0c0c'), .42, 0, -.35)
            c = lamps_[r.choice([1, 4])]
            for j in range(6, h0 - 6, 8): R(x0 + 6, y0 + j, r.integers(6, max(7, w0 - 12)), 3, c, None, .7)
        elif k < .7:
            for i in range(max(2, w0 // 14)):
                R(x0 + i * 14 + 5, y0 + 4, 3, h0 - 8, col('#151515'), .35)
                R(x0 + i * 14 + 1, y0 + r.integers(4, max(5, h0 - 14)), 11, 9, keys_[r.integers(0, 4)], .95)
        elif k < .82:
            c = lamps_[r.choice([0, 1])]
            for j in range(0, h0 - 10, 14):
                R(x0, y0 + j, w0 - 20, 9, col('#1a1a1a'), .45); R(x0 + 3, y0 + j + 3, int((w0 - 26) * r.uniform(.3, 1)), 3, c, None, .8)
                R(x0 + w0 - 12, y0 + j, 10, 9, keys_[0] if r.random() < .7 else c, .75, 0)
        else:
            for i in range(0, w0 - 14, 18):
                for j in range(0, h0 - 22, 26):
                    R(x0 + i + 4, y0 + j + 4, 8, 12, col('#202022'), .6); R(x0 + i + 6, y0 + j + (1 if r.random() < .5 else 9), 4, 10, col('#d0d0d0'), 1.0)
                    R(x0 + i + 2, y0 + j + 20, 12, 2, ink)
    h = blur(h, .7); cav = cavity(h, 3)
    alb *= ((1 - cav * .45) * (1 + (fbm(N, 6, 502) - .5) * .12))[..., None]
    return L(alb, h, ro, m, bump=3.5, cav=cav, keep=True)


def lightbox():
    """Frosted diffusers behind a fine egg-crate grille. Four bays across, two high."""
    x, y = grid()
    u, v = (x * 4) % 1, (y * 2) % 1
    d = np.minimum(np.minimum(u, 1 - u), np.minimum(v, 1 - v) * 2)
    m = ss(.04, .07, d)
    g = np.minimum(np.abs(((x * 64) % 1) - .5), np.abs(((y * 64) % 1) - .5))
    grille = .72 + .28 * ss(.02, .12, g)
    glow_ = .65 + .35 * np.exp(-((v - .5) / .3) ** 2) * (.8 + .2 * ss(.05, .4, d))
    r = rng(511); var = r.uniform(.82, 1, (2, 4))[(y * 2).astype(int), (x * 4).astype(int)]
    return L(.3 + .7 * m * grille, 1 - m * .5, m * -.2, m * glow_ * grille * var, bump=3, cav=m * 0)


def walkway():
    """Open bar grating over a dark void, in framed panels."""
    x, y = grid()
    u, v = (x * 32) % 1, (y * 8) % 1
    bar = np.maximum(ss(.2, .12, np.abs(u - .5)), ss(.05, .03, np.abs(v - .5)) * .9)
    pu, pv = (x * 2) % 1, (y * 2) % 1
    fr = ss(.02, .012, np.minimum(np.minimum(pu, 1 - pu), np.minimum(pv, 1 - pv))) * .8
    h = blur(np.maximum(bar, fr), .8)
    n = fbm(N, 6, 521); n2 = fbm(N, 40, 522, 3)
    return L((.1 + .9 * h) * (1 + (n - .5) * .5 + (n2 - .5) * .2), h, (1 - h) * .3 + (n - .5) * .3, bump=5, cav=1 - h)


def prismgrid():
    """Backlit prismatic diffuser: eight by eight faceted cells, each catching the light unevenly."""
    x, y = grid(); k = 8
    u, v = (x * k) % 1 - .5, (y * k) % 1 - .5
    d = .5 - np.maximum(np.abs(u), np.abs(v))
    m = ss(.05, .11, d)
    r = rng(531); var = r.uniform(.7, 1, (k, k))[(y * k).astype(int), (x * k).astype(int)]
    facet = np.where(np.abs(u) > np.abs(v), np.where(u > 0, 1., .72), np.where(v > 0, .86, .62))
    core = .55 + .45 * ss(.05, .45, d)
    broad = .85 + .3 * (fbm(N, 2, 532, 2) - .5)
    e = m * core * facet * var * broad
    return L(.2 + .8 * m * facet, 1 - m * (.3 + d), m * -.25, np.clip(e * 1.25, 0, 1), bump=5, cav=m * 0)


def satin():
    """Satin-finished laminate panelling: almost flat, with faint smudges and a fine orange peel."""
    l = scan('acg:Metal011', 0, .25, 1, .25, flat=True)
    n = fbm(N, 4, 541); g = noise(N, 120, 542)
    l.alb = l.alb * (1 + (n - .5) * .06 + (g - .5) * .03)[..., None]
    l.rough = l.rough * .6 + (n - .5) * .12; l.cav = l.cav * 0
    return l


def terrazzo():
    """Polished terrazzo laid in large slabs."""
    l = scan('acg:Terrazzo004', .2, .3, 2, .4, flat=True)
    x, y = grid(); u, v = (x * 2) % 1, (y * 2) % 1
    d = np.minimum(np.minimum(u, 1 - u), np.minimum(v, 1 - v)); j = ss(.006, .002, d)
    r = rng(551); var = r.uniform(.95, 1.05, (2, 2))[(y * 2).astype(int), (x * 2).astype(int)]
    l.alb = l.alb * (var * (1 - j * .5))[..., None]; l.h = 1 - j * .8; l.rough = l.rough * .5 + j * .3 + (fbm(N, 4, 552) - .5) * .1; l.cav = j * .5
    l.nrm = None; l.bump = 2
    return l


def nappa():
    """Smooth upholstery leather with soft creases."""
    l = scan('acg:Leather030', 0, .8, 2, 1., flat=True)
    # keep the grain and let go of the broad lumps
    for i in (0, 1):
        c = l.nrm[..., i]; c = c - blur(c, 10); l.nrm[..., i] = c * (.09 / (c.std() + 1e-6))
    g = l.alb[..., 0]; g = g / (blur(g, 12) + 1e-4); g = 1 + (g - 1) * (.06 / (g.std() + 1e-6))
    w = fbm(N, 3, 561, 2)
    l.alb = gray(g * (1 + (w - .5) * .12)); l.rough = np.clip(l.rough, -.08, .08) * .5 + (w - .5) * .1; l.cav = l.cav * 0
    return l


def smudge():
    """Handled metal: fingerprints and fine scratches in the roughness."""
    l = scan('acg:Metal038', 0, .4, 1, .5, flat=True)
    l.rough = l.rough * 1.5; l.cav = l.cav * 0
    return l


SETS = {
    'paint': paint, 'wall': wall, 'deck': deck, 'greeble': greeble, 'brushed': brushed, 'vent': vent, 'tread': tread, 'grate': grate,
    'grid': lightgrid, 'buttons': buttons, 'ribs': ribs, 'prism': prismgrid, 'rubber': rubber,
    'carpet': carpet, 'panelwood': panelwood, 'satin': satin, 'wood': lambda: scan('oak_veneer_01', .5, 1.3, 1, 1.0, flat=True),
    'walnut': lambda: scan('american_walnut_veneer', .8, 1.2, 1, .8, flat=True),
    'cloth': lambda: scan('rough_linen', 0, 2.0, 1, 1.6, flat=True), 'leather': lambda: scan('leather_white', 0, 1.6, 1, 1.4, flat=True),
    'velvet': lambda: scan('velour_velvet', 0, 1.5, 1, 1.2, flat=True), 'tuft': tuft,
    'plaster': lambda: scan('white_plaster_02', 0, 1.0, 1, 1.0, flat=True),
    'marble': marble, 'checker': checker, 'damask': damask, 'rug': rug, 'coffer': coffer, 'gilt': gilt, 'stained': stained, 'books': books, 'tapes': tapes,
    'tiles': tiles, 'nappa': nappa, 'brick': lambda: scan('brick_wall_001', .8, 1.0, 1, 1.2, drift=4),
    'planks': lambda: scan('wood_floor', .6, 1.1, 1, 1.0, drift=6),
    'stone': lambda: scan('white_sandstone_blocks_02', .3, 1.2, 1, 1.2, drift=4),
    'cobble': lambda: scan('cobblestone_floor_08', .4, 1.0, 1, 1.2, drift=4),
    'roof': lambda: scan('roof_slates_03', .2, 1.2, 1, 1.3, drift=4),
    'leaves': leaves, 'bark': lambda: scan('bark_brown_02', .6, 1.0, 1, 1.2, drift=4),
    'rock': lambda: scan('rock_face_03', .3, 1.0, 1, 1.2, drift=3), 'sand': sand,
    'concrete': lambda: scan('hangar_concrete_floor', .3, 1.2, 1, 1.0, flat=True),
    'terrazzo': terrazzo, 'smudge': smudge,
    'vinyl': vinyl, 'cord': cord, 'velour': velour, 'weave': weave, 'shag': shag, 'quilt': quilt, 'hide': hide2,
    'console': console_face, 'lightbox': lightbox, 'walkway': walkway,
}

if __name__ == '__main__':
    pv = sys.argv[sys.argv.index('--preview') + 1] if '--preview' in sys.argv else None
    meta = pack(build(SETS), f'{GAME}/assets/sets/surf', 8, pv)
    open(f'{GAME}/js/sets/layers.js', 'w').write('// Generated by tests/spaceballs/sets/surfaces.py\nexport const LAYERS = ' + json.dumps(meta) + ';\n')
