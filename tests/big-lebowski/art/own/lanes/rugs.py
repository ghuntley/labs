"""Original Persian-style rug designs, drawn knot by knot."""
from paint import *


class Loom:
    def __init__(s, W, H, bg, seed=1, k=2):
        s.W, s.H, s.k = W, H, k; s.im = Image.new('RGB', (W * k, H * k), rgb(bg)); s.d = ImageDraw.Draw(s.im); s.r = random.Random(seed)

    def P(s, pts): return [(x * s.k, y * s.k) for x, y in pts]
    def poly(s, pts, c, o=None, w=1): s.d.polygon(s.P(pts), fill=rgb(c), outline=rgb(o) if o else None, width=max(1, int(w * s.k)))
    def line(s, pts, c, w=1): s.d.line(s.P(pts), fill=rgb(c), width=max(1, int(w * s.k)), joint='curve')
    def ell(s, x, y, rx, ry=None, c='#000000', o=None, w=1):
        ry = rx if ry is None else ry; k = s.k; s.d.ellipse([(x - rx) * k, (y - ry) * k, (x + rx) * k, (y + ry) * k], fill=rgb(c) if c else None, outline=rgb(o) if o else None, width=max(1, int(w * k)))
    def rect(s, x0, y0, x1, y1, c): s.d.rectangle([x0 * s.k, y0 * s.k, x1 * s.k, y1 * s.k], fill=rgb(c))

    def rosette(s, x, y, r, cols, n=8, rot=0):
        s.poly(star(x, y, r * .62, r, n, rot), cols[0], cols[-1] if len(cols) > 3 else None, max(.6, r * .06))
        s.ell(x, y, r * .62, c=cols[1]); s.poly(star(x, y, r * .3, r * .55, n, rot + math.pi / n), cols[2 % len(cols)])
        s.ell(x, y, r * .2, c=cols[0])

    def flower(s, x, y, r, cols, n=6, rot=0):
        for i in range(n):
            a = rot + i * 2 * math.pi / n; s.ell(x + math.cos(a) * r * .55, y + math.sin(a) * r * .55, r * .42, c=cols[0], o=cols[-1], w=.5)
        s.ell(x, y, r * .45, c=cols[1]); s.ell(x, y, r * .2, c=cols[2 % len(cols)])

    def leaf(s, x, y, L, a, c, c2=None, wid=.28):
        ca, sa = math.cos(a), math.sin(a); T = lambda u, v: (x + u * ca - v * sa, y + u * sa + v * ca)
        up = [T(L * t, L * wid * math.sin(math.pi * t) ** .8) for t in np.linspace(0, 1, 9)]
        s.poly(up + [T(L * t, -L * wid * math.sin(math.pi * t) ** .8) for t in np.linspace(1, 0, 9)], c)
        if c2: s.line([T(L * .1, 0), T(L * .85, 0)], c2, max(.6, L * .06))

    def boteh(s, x, y, r, a, cols):
        ca, sa = math.cos(a), math.sin(a)
        def shape(k):
            pts = []
            for t in np.linspace(0, 2 * math.pi, 40):
                u, v = math.cos(t), math.sin(t)
                if v < 0: u = u * (1 + v * .75) + (-v) ** 2 * .9; v = v * 1.9
                u *= r * k; v *= r * k; pts.append((x + u * ca - v * sa, y + u * sa + v * ca))
            return pts
        s.poly(shape(1), cols[0], cols[-1], .8); s.poly(shape(.68), cols[1]); s.flower(x, y + 0, r * .4, cols[2:] + cols[:2], 5)

    def palmette(s, x, y, r, a, cols):
        for i in range(-3, 4): s.leaf(x, y, r * (1.25 - abs(i) * .15), a + i * .42, cols[0] if i % 2 else cols[1], cols[-1], .22)
        s.flower(x, y, r * .5, [cols[2], cols[0], cols[1], cols[-1]], 8, a)

    def lobed(s, x, y, rx, ry, n, depth, c, o=None, w=1, point=0):
        pts = []
        for t in np.linspace(0, 2 * math.pi, 240):
            k = 1 + depth * math.cos(n * t) + point * abs(math.sin(t)) ** 12
            pts.append((x + rx * k * math.cos(t), y + ry * k * math.sin(t)))
        s.poly(pts, c, o, w)

    def vine(s, pts, c, w=1.5): s.line(pts, c, w)

    def border(s, inset, width, bg, draw, step):
        """A band `width` wide, `inset` from the edge; draw(x, y, angle, i) at intervals."""
        W, H = s.W, s.H; a, b = inset, inset + width
        for r in ((a, a, W - a, b), (a, H - b, W - a, H - a), (a, a, b, H - a), (W - b, a, W - a, H - a)): s.rect(*r, bg)
        m = a + width / 2
        for (x0, y0, x1, y1, ang) in ((m, m, W - m, m, 0), (m, H - m, W - m, H - m, 0), (m, m, m, H - m, math.pi / 2), (W - m, m, W - m, H - m, math.pi / 2)):
            L = math.hypot(x1 - x0, y1 - y0); n = max(1, round(L / step))
            for i in range(n + (1 if ang == 0 else 0)):
                t = (i + (0 if ang == 0 else 1)) / n
                if ang and i == n - 1: break
                draw(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, ang, i, L / n)

    def frame(s, inset, w, c):
        W, H = s.W, s.H
        for r in ((inset, inset, W - inset, inset + w), (inset, H - inset - w, W - inset, H - inset), (inset, inset, inset + w, H - inset), (W - inset - w, inset, W - inset, H - inset)): s.rect(*r, c)

    def out(s): return arr(s.im.resize((s.W, s.H), Image.BOX))


def weave(a, seed, wear=.3, abrash=.06):
    H, W = a.shape[:2]; r = np.random.default_rng(seed)
    rows = ndimage.gaussian_filter1d(r.normal(0, 1, H), 12); rows /= rows.std() + 1e-6
    a = a * (1 + abrash * rows[:, None, None])
    k = r.normal(0, 1, (H, W)).astype(np.float32)
    x, y = grid(H, W); knot = ((x.astype(int) + y.astype(int)) % 2) * 2 - 1.
    a = a * (1 + .06 * k[..., None] + .04 * knot[..., None])
    n = noise(H, W, 3, 5, seed); e = np.minimum(np.minimum(x, W - x) / W, np.minimum(y, H - y) / H)
    worn = ss(.45, .9, n * .7 + (1 - np.hypot((x / W - .5) * 2, (y / H - .5) * 2)) * .4) * wear
    g = lum(a)[..., None]; a = lerp(a, g * .6 + f3('#b8a080') * .4, worn)
    a = a * (.82 + .18 * ss(0, .03, e))[..., None]
    h = np.clip(.5 + k * .12 + knot * .1 + (lum(a) - .3) * .3 - worn * .4, 0, 1)
    return np.clip(a, 0, 1), h


def heriz(W=600, H=800):
    """The Dude's own rug: a worn, angular village rug in brick, indigo and ochre."""
    red, navy, ivory, ochre, teal, brown, rose = '#8e3a26', '#26304a', '#d8c8a4', '#c08a3a', '#4a7a78', '#3a2418', '#b8644a'
    L = Loom(W, H, red, 3); cx, cy = W / 2, H / 2
    # field: stepped lattice of small motifs
    for j in range(-1, 16):
        for i in range(-1, 12):
            x, y = i * 56 + (28 if j % 2 else 0), j * 56
            L.line([(x, y - 28), (x + 28, y), (x, y + 28), (x - 28, y), (x, y - 28)], brown, 1.5)
            L.poly([(x, y - 16), (x + 12, y), (x, y + 16), (x - 12, y)], [navy, teal, ochre][(i + j) % 3], ivory, 1.5)
            L.rect(x - 3, y - 3, x + 3, y + 3, ivory)
            for q in range(4): L.leaf(x + 28 * math.cos(q * 1.5708 + .785) * .5, y + 28 * math.sin(q * 1.5708 + .785) * .5, 12, q * 1.5708 + .785, rose if q % 2 else ochre)
    B = 92
    # corner spandrels
    for sx in (-1, 1):
        for sy in (-1, 1):
            ox, oy = cx + sx * (cx - B), cy + sy * (cy - B)
            st = [(0, 0)]
            for i in range(9):
                t = i / 8; u = 150 * (1 - t) ; v = 170 * t; bulge = 30 * math.sin(t * math.pi)
                st += [(u + bulge, v), (u + bulge, v + 170 / 8)]
            L.poly([(ox - sx * u, oy - sy * v) for u, v in st], ivory, navy, 4)
            L.poly([(ox - sx * u * .8, oy - sy * v * .8) for u, v in st], teal)
            L.rosette(ox - sx * 40, oy - sy * 44, 26, [red, ivory, navy, brown], 8)
    # stepped medallion
    def med(k, c, o=None):
        pts = []
        for q in range(4):
            for i in range(12):
                t = i / 12; a = q * math.pi / 2
                u, v = (1 - t), t; z = .06 if i % 2 else 0
                for du, dv in ((u + z, v + z), (u + z - 1 / 24, v + z + 1 / 24)):
                    px, py = du * 175 * k, dv * 250 * k
                    ca, sa = round(math.cos(a)), round(math.sin(a)); pts.append((cx + px * ca - py * sa * 175 / 250, cy + px * sa * 250 / 175 + py * ca))
        L.poly(pts, c, o, 3)
    for sy in (-1, 1):
        L.rect(cx - 4, cy + sy * 150 if sy > 0 else cy - 300, cx + 4, cy + 300 if sy > 0 else cy - 150, navy)
        L.poly([(cx, cy + sy * 250), (cx + 34, cy + sy * 280), (cx, cy + sy * 310), (cx - 34, cy + sy * 280)], ochre, brown, 2)
        L.rosette(cx, cy + sy * 280, 14, [red, ivory, navy], 8)
    med(1.08, ivory, brown); med(1.0, navy); med(.78, ochre); med(.72, red); med(.5, ivory); med(.44, teal)
    for q in range(8):
        a = q * math.pi / 4; L.rosette(cx + math.cos(a) * 150 * .86 * .72, cy + math.sin(a) * 215 * .86 * .72, 11, [ivory, red, ochre], 8)
        L.leaf(cx + math.cos(a) * 60, cy + math.sin(a) * 85, 26, a, navy, ivory)
    L.rosette(cx, cy, 52, [red, ivory, navy, brown], 8); L.rosette(cx, cy, 20, [ochre, red, ivory], 8)
    # borders
    L.frame(B - 4, 4, brown)
    def guard(x, y, a, i, st): L.poly([(x, y - 5), (x + 5, y), (x, y + 5), (x - 5, y)], red if i % 2 else navy)
    L.border(B - 18, 14, ivory, guard, 14)
    def main(x, y, a, i, st):
        ca, sa = math.cos(a), math.sin(a)
        L.line([(x + ca * st * t - sa * 12 * math.sin(t * 6.283), y + sa * st * t + ca * 12 * math.sin(t * 6.283)) for t in np.linspace(0, 1, 12)], ochre, 3)
        for t, sg in ((.25, 1), (.75, -1)): L.leaf(x + ca * st * t, y + sa * st * t, 20, a + sg * 1.0, teal, ivory)
        L.rosette(x, y, 20, [red if i % 2 else ochre, ivory, teal if i % 2 else red, brown], 8, a)
    L.frame(B - 21, 3, red); L.border(20, B - 41, navy, main, 62); L.frame(17, 3, red)
    L.border(5, 12, ochre, guard, 12); L.frame(0, 5, red)
    return weave(L.out(), 5, .55, .08)


def kashan(W=768, H=1040):
    """The Lebowski rug: a fine curvilinear workshop carpet, crimson and midnight blue."""
    red, navy, ivory, gold, sky, rose, green, dark = '#8c1a1a', '#18204a', '#e6d6b4', '#c89a48', '#5a86b0', '#d06a5a', '#4a6a48', '#2a0c10'
    L = Loom(W, H, red, 8); cx, cy = W / 2, H / 2; r = L.r
    # scrolling vines over the field, mirrored four ways
    Q = Loom(W // 2, H // 2, red, 8); qx, qy = W / 2, H / 2
    for ring in range(1, 12):
        R = ring * 46
        pts = [(qx - (R + 14 * math.sin(t * 9 + ring)) * math.cos(t), qy - (R * 1.3 + 14 * math.sin(t * 9 + ring)) * math.sin(t)) for t in np.linspace(0, 1.5708, 80)]
        Q.vine(pts, dark, 3); Q.vine(pts, gold if ring % 2 else ivory, 1.2)
        n = 3 + ring * 2 + ring // 2
        for i in range(n + 1):
            t = (i + (ring % 2) * .5) / n * 1.5708; x, y = qx - R * math.cos(t), qy - R * 1.3 * math.sin(t); a = math.atan2(y - qy, x - qx)
            Q.leaf(x, y, 22, a + .9, navy if (i + ring) % 2 else green, gold); Q.leaf(x, y, 22, a - .9, sky if i % 3 == 0 else navy, ivory)
            Q.leaf(x, y, 16, a + 2.4, rose, dark)
    for ring in range(1, 12):
        R = ring * 46; n = 3 + ring * 2 + ring // 2
        for i in range(n + 1):
            t = (i + (ring % 2) * .5) / n * 1.5708; x, y = qx - R * math.cos(t), qy - R * 1.3 * math.sin(t); a = math.atan2(y - qy, x - qx); k = (i + ring) % 4
            if k == 0: Q.palmette(x, y, 17, a, [ivory, gold, navy, dark])
            elif k == 1: Q.flower(x, y, 11, [sky, ivory, red, dark], 6, a)
            elif k == 2: Q.boteh(x, y, 10, a + 1.57, [navy, gold, ivory, red, sky, dark])
            else: Q.rosette(x, y, 12, [rose, ivory, navy, dark], 8, a)
            t2 = t + .785 / n; Q.flower(qx - (R + 23) * math.cos(t2), qy - (R + 23) * 1.3 * math.sin(t2), 5, [ivory, gold, red, dark], 5)
    B = 118
    # spandrel
    sp = [(B, B)] + [(B + 150 * math.cos(t) * (1 + .05 * math.cos(t * 16)), B + 175 * math.sin(t) * (1 + .05 * math.cos(t * 16))) for t in np.linspace(0, 1.5708, 80)]
    Q.poly(sp, ivory, dark, 2); Q.poly([(B + (x - B) * .95, B + (y - B) * .95) for x, y in sp], navy)
    for i in range(5):
        t = .15 + i * .31
        for rr in (.45, .75):
            x, y = B + 150 * rr * math.cos(t), B + 175 * rr * math.sin(t)
            Q.leaf(x, y, 20, t + .8, green, gold); Q.leaf(x, y, 20, t - .8, sky, ivory)
            (Q.flower(x, y, 11, [red, ivory, gold, dark], 6) if (i + int(rr * 4)) % 2 else Q.palmette(x, y, 14, t, [rose, ivory, red, dark]))
    Q.rosette(B + 28, B + 30, 22, [red, ivory, gold, dark], 12)
    q = Q.im
    L.im.paste(q, (0, 0)); L.im.paste(q.transpose(Image.FLIP_LEFT_RIGHT), (q.size[0], 0)); L.im.paste(q.transpose(Image.FLIP_TOP_BOTTOM), (0, q.size[1])); L.im.paste(q.transpose(Image.ROTATE_180), q.size)
    # pendants and medallion
    for sy in (-1, 1):
        L.rect(cx - 3, min(cy, cy + sy * 380), cx + 3, max(cy, cy + sy * 380), navy)
        L.lobed(cx, cy + sy * 300, 34, 40, 10, .08, ivory, dark, 2, .3); L.lobed(cx, cy + sy * 300, 28, 34, 10, .08, sky, None, 1, .3)
        L.palmette(cx, cy + sy * 300, 18, sy * 1.5708, [red, ivory, gold, dark])
        L.lobed(cx, cy + sy * 365, 16, 20, 8, .1, navy, ivory, 2, .4); L.flower(cx, cy + sy * 365, 9, [gold, red, ivory, dark])
    L.lobed(cx, cy, 160, 215, 16, .045, gold, dark, 2, .18); L.lobed(cx, cy, 154, 209, 16, .045, ivory, None, 1, .18); L.lobed(cx, cy, 145, 199, 16, .045, navy, None, 1, .18)
    for i in range(16):
        a = i * math.pi / 8; x, y = cx + 118 * math.cos(a), cy + 160 * math.sin(a)
        L.leaf(x, y, 26, a + .7, green, gold); L.leaf(x, y, 26, a - .7, green, gold)
        (L.palmette(x, y, 17, a, [red, rose, ivory, dark]) if i % 2 else L.rosette(x, y, 14, [sky, ivory, red, dark], 8, a))
        a2 = a + math.pi / 16; L.flower(cx + 134 * math.cos(a2), cy + 184 * math.sin(a2), 6, [gold, red, ivory, dark], 5)
    L.lobed(cx, cy, 98, 128, 12, .07, ivory, dark, 2); L.lobed(cx, cy, 90, 120, 12, .07, red)
    for i in range(12):
        a = i * math.pi / 6; L.leaf(cx + 40 * math.cos(a), cy + 52 * math.sin(a), 44, a, gold if i % 2 else ivory, dark, .2)
    L.lobed(cx, cy, 52, 66, 8, .1, sky, dark, 2); L.rosette(cx, cy, 40, [navy, ivory, red, dark], 12); L.flower(cx, cy, 14, [gold, red, ivory, dark], 8)
    # borders
    def guard(x, y, a, i, st):
        ca, sa = math.cos(a), math.sin(a)
        L.line([(x + ca * st * t - sa * 4 * math.sin(t * 6.283), y + sa * st * t + ca * 4 * math.sin(t * 6.283)) for t in np.linspace(0, 1, 8)], dark, 1.2)
        L.flower(x, y, 5.5, [red if i % 2 else navy, gold, ivory, dark], 5)
    def main(x, y, a, i, st):
        ca, sa = math.cos(a), math.sin(a); T = lambda u, v: (x + ca * u - sa * v, y + sa * u + ca * v)
        for sg in (1, -1):
            L.vine([T(st * t, sg * 22 * math.sin(t * 6.283)) for t in np.linspace(0, 1, 20)], gold, 2)
            L.leaf(*T(st * .3, sg * 8), 26, a + sg * .6, green, gold); L.leaf(*T(st * .7, -sg * 8), 26, a + math.pi + sg * .6, sky, ivory)
        L.flower(*T(st * .5, 0), 11, [rose, ivory, red, dark], 6, a)
        if i % 2: L.rosette(x, y, 26, [red, ivory, sky, dark], 12, a)
        else:
            L.palmette(x, y, 22, a - 1.5708, [ivory, gold, red, dark]); L.palmette(x, y, 22, a + 1.5708, [ivory, gold, red, dark])
    L.frame(B - 3, 3, dark); L.border(B - 21, 18, ivory, guard, 20); L.frame(B - 25, 4, red)
    L.border(26, B - 51, navy, main, 84); L.frame(22, 4, red); L.border(6, 16, gold, guard, 18); L.frame(0, 6, red)
    return weave(L.out(), 9, .12, .04)
