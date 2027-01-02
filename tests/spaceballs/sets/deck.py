"""Fittings of a 1980s starship interior: sculpted consoles, gridded light boxes, panelled bulkheads, equipment cabinets."""
from craft import *

HULLG = paint('#908a82', .5, wear=.25, grime=.25)
HULLG2 = paint('#7c766e', .5, wear=.25, grime=.3)
HULLG3 = paint('#5c5a57', .55, wear=.25, grime=.3)
SHELLC = paint('#a6a198', .42, wear=.2, grime=.2)
TRIMG = paint('#3e3d3c', .5, wear=.3, grime=.3)
AMBER = ('#ff4a28', '#ffa030', '#ffd070', '#f0ece0', '#ff4a28')


def face_(e=1.4, tile=.8, c='#ffffff'): return litm('console', c, e, tile=tile, chan=2)


def keys2(m, p, w, h, normal=(0, 1, 0), up=(0, 0, -1), e=1.4, tile=.8):
    return m.rect(face_(e, tile), p, w, h, normal, up, uvoff=(m.r.random(), m.r.random()))


def lightboxes(m, w, h, n=None, c='#ffe6e4', e=2.4, ch=1, frame=HULLG3, d=.08, rows=1):
    """A run of gridded light boxes in local XY, centred on the origin."""
    n = n or max(1, round(w / (h * 2.2)))
    m.rect(litm('lightbox', c, e, chan=ch), (0, 0, .01), w, h, uv=(0, 0, n / 4, rows / 2))
    m.box(frame, (0, h / 2 + .04, d / 2), (w + .16, .08, d), skip='-z'); m.box(frame, (0, -h / 2 - .04, d / 2), (w + .16, .08, d), skip='-z')
    for s in (-1, 1): m.box(frame, (s * (w / 2 + .04), 0, d / 2), (.08, h, d), skip='-z')


def monitor(m, w, h, v=0, kind=None, d=.05, frame=TRIMG, live=None, t=.04):
    """A tube monitor recessed in a moulded bezel, in local XY."""
    k = kind if kind is not None else v % 5
    bezel(m, frame, w, h, t, d, min(.05, h * .12), b=.01 if d > .03 else 0)
    m.rect(DARK, (0, 0, .004), w, h)
    if live: m.screen(live, (0, 0, d * .4), w, h)
    else: m.label(f'crt{k}', (0, 0, d * .4), w * .97, h * .97, v=v % 3)


def slope(a, b):
    """Frame on a sloped face running from a (low, near) to b (high, far), both (z, y). Returns (centre, normal, up, length)."""
    a, b = np.array([0, a[1], a[0]]), np.array([0, b[1], b[0]]); up = unit(b - a)
    return (a + b) / 2, np.array([0, -up[2], up[1]]), up, float(np.linalg.norm(b - a))


def desk2(m, w=1.6, body=SHELLC, v=0, top=1.3, screen=True, d=.8):
    """Operator's console with chamfered cheeks, a recessed instrument face and a knee well. Operator at +z."""
    f, b = d / 2, -d / 2
    A, B, C = (f, .76), (f - .32, .84), (b + .32, top - .1)
    core = [(b, 0), (f - .38, 0), (f - .38, .62), (f, .68), A, B, C, (b + .26, top), (b, top)]
    m.profile(body, core, -w / 2 + .06, w / 2 - .06, b=.015)
    cheek = roundpoly([(b, 0), (f - .1, 0), (f + .04, .66), (f + .04, .8), (f - .3, .9), (b + .36, top - .04), (b + .28, top + .05), (b, top + .05)], [0, 0, .05, .04, .06, .05, .03, 0], 2 if m.hi else 1)
    for s in (-1, 1):
        x0 = s * (w / 2 - .04)
        m.profile(body.k(.94), cheek, x0 - .05, x0 + .05, b=.015)
    m.rect(TRIMG, (0, .31, f - .375), w - .2, .6)
    m.box(TRIMG, (0, .05, f - .36), (w - .2, .1, .04), skip='-z-y')
    c, n, up, L_ = slope(A, B)
    with m.at(M=look(c, n, up)):
        m.rect(TRIMG, (0, 0, .003), w - .2, L_ - .04)
        keys2(m, (-w * .18, 0, .006), w * .5, L_ - .08, (0, 0, 1), (0, 1, 0))
        if m.hi:
            r = random.Random(v)
            for i in range(5):
                for j in range(3): led(m, (w * .14 + i * .05, -.07 + j * .07, .003), r.choice(AMBER), .016, r.random() < .3, sq=True, e=1.8)
        else: keys2(m, (w * .22, 0, .006), w * .3, L_ - .08, (0, 0, 1), (0, 1, 0))
    c, n, up, L_ = slope(B, C)
    with m.at(M=look(c, n, up)):
        if screen:
            sw = min(.5, w * .34); sx = (-.2, .15, 0)[v % 3] * w * .6
            with m.at((sx, 0, 0)): monitor(m, sw, L_ * .72, v, d=.04)
            for s in (-1, 1):
                e0 = sx + s * (sw / 2 + .08); e1 = s * (w / 2 - .14); ww = abs(e1 - e0)
                if ww > .1: keys2(m, ((e0 + e1) / 2, 0, .005), ww, L_ * .8, (0, 0, 1), (0, 1, 0))
        else: keys2(m, (0, 0, .005), w - .28, L_ * .8, (0, 0, 1), (0, 1, 0))
    if m.hi:
        for i in range(6): led(m, (-.5 + i * .2, top - .05, b + .3), AMBER[(i + v) % 4], .012, (i * 7 + v) % 3 == 0, sq=True)


def swivel(m, seat=None, h=.46):
    """A moulded operator's chair on a pedestal."""
    seat = seat or M_('hide', '#6e6c6a', .55, wear=.1, grime=.15, tile=.5)
    m.lathe(CHROME, [(.24, 0), (.24, .015), (.08, .05), (.035, .1), (.035, h - .1), (.1, h - .08)], 14)
    cush(m, seat, (0, h - .04, .03), (.48, .09, .48), .04, puff=.01, res=.2)
    m.rod(CHROME, (0, h - .08, -.15), (0, h + .2, -.27), .02, n=6)
    cush(m, seat, (0, h + .3, -.27), (.46, .34, .08), .035, (-8, 0, 0), .01, .2, f=lambda P, N: P + np.column_stack([P[:, 0] * 0, P[:, 0] * 0, (P[:, 0] / .23) ** 2 * .05]))


def bulkhead(m, w, h, seed=0, mt=HULLG, y0=0., vents=True, depth=.04):
    """A wall of raised plates with reveals, louvres and access hatches, in local XY from y0 up, centred on x=0."""
    r = random.Random(seed)
    cols = max(1, round(w / r.uniform(.9, 1.4))); cw = w / cols
    for i in range(cols):
        x = -w / 2 + (i + .5) * cw; y = y0
        cuts = [y0, y0 + h * r.choice((.35, .5)), y0 + h * .82, y0 + h] if h > 2 else [y0, y0 + h]
        for a, b in zip(cuts, cuts[1:]):
            ph = b - a; cy = (a + b) / 2; k = r.random()
            t = mt.k(r.uniform(.94, 1.05))
            if vents and k < .3 and ph > .3:
                m.box(t, (x, cy, depth / 2), (cw - .03, ph - .03, depth), .012, skip='-z')
                vh = min(ph - .16, .5)
                m.rect(M_('vent', '#5e5c5a', .6, .2, tile=.5, wear=0), (x, cy, depth + .004), cw - .24, vh)
                if m.hi: m.framebox(t.k(.85), (x, cy, depth), cw - .24, vh, .03, .02)
            elif k < .5 and ph > .8:
                m.box(t, (x, cy, depth / 2), (cw - .03, ph - .03, depth), .012, skip='-z')
                m.box(t.k(.9), (x, cy, depth + .008), (cw * .55, ph * .6, .016), .006, skip='-z')
                if m.hi: m.box(TRIMG, (x + cw * .2, cy, depth + .02), (.03, .12, .02), skip='-z')
            elif k < .62 and ph > .8 and m.hi:
                m.box(t, (x, cy, depth / 2), (cw - .03, ph - .03, depth), .012, skip='-z')
                m.rect(TRIMG, (x, cy, depth + .004), .16, ph * .6)
                for j in range(int(ph * .6 / .08)): led(m, (x, cy - ph * .26 + j * .08, depth + .004), r.choice(AMBER), .014, r.random() < .5, sq=True, e=1.8)
            else: m.box(t, (x, cy, depth / 2), (cw - .03, ph - .03, depth), .012, skip='-z')


def rack(m, w=2., h=2.8, d=.7, body=HULLG, label=None, screen=None, sw=1.2, sh=.9, sy=1.75, v=0, kind=None, desk=False):
    """Tall equipment cabinet: lettered header, recessed screen, lamp columns and a lower instrument bay."""
    z = d / 2
    m.box(body.k(.8), (0, h / 2, -.05), (w, h, d - .1), .02, skip='-y')
    # face frame standing proud of the core
    fz = z - .1; t = .1
    top0 = sy + sh / 2 + .06; bot = sy - sh / 2 - .06
    m.box(body, (0, (top0 + h) / 2, z - .05), (w, h - top0, t), .015, skip='-z')
    m.box(body, (0, bot / 2, z - .05), (w, bot, t), .015, skip='-z')
    side = (w - sw) / 2 - .06
    for s in (-1, 1): m.box(body, (s * (w / 2 - side / 2), sy, z - .05), (side, sh + .12, t), skip='-z')
    if label:
        hh = min(.3, (h - top0) * .7)
        m.box(TRIMG, (0, top0 + .01, z + .002), (w - .1, .012, .004), skip='-z')
        m.label(label, (0, (top0 + h) / 2, z + .006), min(w - .4, hh * 9), hh)
    with m.at((0, sy, fz)):
        m.rect(DARK, (0, 0, .005), sw + .12, sh + .12)
        bezel(m, TRIMG, sw, sh, .06, .07, .04)
        if screen: m.screen(screen, (0, 0, .03), sw, sh)
        else: m.label(f'crt{kind if kind is not None else v % 5}', (0, 0, .02), sw, sh, v=v % 3)
    if side > .22:
        r = random.Random(v + 9)
        for s in (-1, 1):
            with m.at((s * (w / 2 - side / 2), sy, z)):
                pw = min(side - .1, .4)
                m.rect(TRIMG, (0, 0, .004), pw, sh)
                if m.hi:
                    for j in range(int(sh / .09)):
                        y = sh / 2 - .06 - j * .09
                        m.rect(paint('#b8b6b0', .5, wear=0), (-pw * .12, y, .007), pw * .55, .025)
                        led(m, (pw * .32, y, .004), r.choice(AMBER), .016, r.random() < .55, sq=True, e=2)
                else: keys2(m, (0, 0, .008), pw, sh, (0, 0, 1), (0, 1, 0))
    yb = bot - .08
    if desk:
        m.profile(body.k(.95), [(z - .02, yb - .3), (z + .35, yb - .25), (z + .35, yb - .17), (z - .02, yb)], -w / 2 + .1, w / 2 - .1, b=.01)
        c, n, up, L_ = slope((z + .35, yb - .17), (z - .02, yb))
        keys2(m, c + n * .006, w - .4, L_ - .08, n, up); yb -= .35
    elif yb > .6:
        with m.at((0, yb - .2, z)):
            bezel(m, body.k(.85), w - .4, .34, .03, .03, .01, b=0); keys2(m, (0, 0, .006), w - .4, .34, (0, 0, 1), (0, 1, 0))
        yb -= .45
    if yb > .3:
        n = max(1, round(w / .8))
        for i in range(n):
            x = -w / 2 + (i + .5) * w / n
            m.box(body.k(.92), (x, yb / 2 + .04, z + .01), (w / n - .12, yb - .16, .02), .008, skip='-z')
            m.rect(M_('vent', '#5e5c5a', .6, .2, tile=.4, wear=0), (x, yb / 2 + .04, z + .024), w / n - .36, max(.08, (yb - .16) * .5))
    m.box(TRIMG, (0, .04, z), (w, .08, .04), skip='-z-y')


def pylon(m, w=1.0, h=1.35, d=.8, body=HULLG, v=0):
    """A command pedestal: tapered block with a sloped instrument head. User at +z."""
    m.taper(body, (0, 0, 0), (w, h - .3, d), (.94, .94), b=.03)
    m.profile(body, [(-d * .47, h - .3), (d * .47, h - .3), (d * .47, h - .22), (-d * .05, h), (-d * .47, h)], -w * .47, w * .47, b=.02)
    c, n, up, L_ = slope((d * .47, h - .22), (-d * .05, h))
    with m.at(M=look(c, n, up)):
        bezel(m, body.k(.8), w * .8, L_ - .1, .03, .03, .02, b=0)
        keys2(m, (0, 0, .006), w * .8, L_ - .1, (0, 0, 1), (0, 1, 0), 1.8, .6)
    m.box(TRIMG, (0, .05, 0), (w + .02, .1, d + .02), skip='-y')
    with m.at((0, 0, d / 2 - .012), (-1.5, 0, 0)):
        r = random.Random(v)
        for i in range(5):
            x = (i - 2) * w * .16
            m.box(TRIMG, (x, (h - .3) / 2 + .05, 0), (.07, (h - .3) * .7, .02), skip='-z')
            if m.hi:
                for j in range(8): led(m, (x, .3 + j * (h - .6) / 8, .01), r.choice(AMBER), .014, r.random() < .35, sq=True, e=1.8)


def schematic_lines(m, w, h, seed=0, c='#ff3a24', n=14, e=2.2, t=.035):
    """Glowing red traces of a status board, in local XY."""
    r = random.Random(seed); mt = glow(c, e, chan=2)
    m.rect(paint('#2a2828', .6, wear=0), (0, 0, .005), w, h)
    for i in range(n if m.hi else n // 2):
        x, y = r.uniform(-w / 2 + .1, w / 2 - .1), r.uniform(-h / 2 + .08, h / 2 - .08)
        if r.random() < .55:
            l = r.uniform(.2, .8) * h; y = clamp(y, -h / 2 + l / 2 + .05, h / 2 - l / 2 - .05); m.rect(mt, (x, y, .012), t, l)
        elif r.random() < .6:
            l = r.uniform(.1, .3) * w; x = clamp(x, -w / 2 + l / 2 + .05, w / 2 - l / 2 - .05); m.rect(mt, (x, y, .012), l, t)
        else:
            for j in range(4): m.rect(mt, (x + j * t * 2.2, y, .012), t * 1.3, t * 1.3)


def rail2(m, a, b, h=1.05, mt=None, posts=1.6, n=2):
    mt = mt or steel('#8e8c88', .4)
    a, b = np.asarray(a, float), np.asarray(b, float); L_ = np.linalg.norm(b - a); k = max(1, round(L_ / posts))
    m.rod(mt, a + (0, h, 0), b + (0, h, 0), .028, n=8)
    for j in range(1, n + 1): m.rod(mt, a + (0, h * j / (n + 1), 0), b + (0, h * j / (n + 1), 0), .016, n=5, caps=False)
    for i in range(k + 1):
        p = a + (b - a) * i / k; m.rod(mt, p, p + (0, h, 0), .025, n=6, caps=False)
