# Outside the Prison Ball: a grey sphere girdled with warm windows, its doorway cut straight into the shell,
# lamp-studded kerbs leading up a STOP-lettered apron, and the domes of Spaceball City beyond.
from tk import *
from city import Orb, WARM, face, along
from sculpt import sstep

CAST = Mat('castc', '#8a8986', y=0.3)
SKIN = Mat('shellpan', '#8c8b88', y=0.2)
INNER = Mat('moulded', '#8e8c88', r=0.5, y=0.5, z=0.4)
DARK = Mat('moulded', '#2a2b2d', r=0.5, y=0.5, z=0.5)
TRIM = Mat('moulded', '#6e6e6c', r=0.45, y=0.7, z=0.6)
TAR = Mat('tarmac', '#5c5d60', y=0.0)
MOON = '#d0d2e8'
KEYD = norm((math.cos(-2.2) * math.cos(0.7), math.sin(0.7), math.sin(-2.2) * math.cos(0.7)))

R_, CY, CZ = 14.0, 7.0, 27.2
HW, DH, DZ = 2.6, 4.0, 17.8
DW, DT = 2.0, 3.2
KX = 9.0


def noparking():
    w, h = 384, 320; im, d = art.canvas(w, h, (232, 230, 224)); red = (176, 28, 30)
    d.rectangle([0, 0, w, 128], fill=red); d.rectangle([6, 6, w - 7, h - 7], outline=(232, 230, 224), width=0)
    art.fit_text(d, (22, 22, w - 22, 110), 'NO PARKING', 'bold', (240, 238, 232))
    art.fit_text(d, (26, 150, w - 26, 215), '12:00AM TO 12:00AM', 'cond', red)
    art.fit_text(d, (26, 228, w - 26, 293), 'MONDAY THRU SUNDAY', 'cond', red)
    c = art.arr(im); n = art.nz(w, h, 8, 3); y = np.linspace(0, 1, h)[:, None, None]
    return dict(c=c * (0.9 + 0.1 * n[..., None]) * (1 - 0.12 * y), r=0.4)


def padmark():
    S = 512; y, x = (np.mgrid[0:S, 0:S].astype(np.float32) + 0.5) / S * 2 - 1; r = np.hypot(x, y)
    from gentex import sstep, pnoise
    m = np.maximum(sstep(0.022, 0.014, np.abs(r - 0.78)), sstep(0.02, 0.012, np.minimum(np.abs(x), np.abs(y))) * (r < 0.97))
    n = pnoise(S, 16, 4, 5)
    return dict(c=np.full((S, S, 3), 0.08, np.float32), o=(m * (0.55 + 0.45 * sstep(0.3, 0.6, n))).astype(np.float32), r=0.7)


def skid():
    w, h = 128, 512; y, x = np.mgrid[0:h, 0:w].astype(np.float32); x = x / w * 2 - 1; y = y / h
    from gentex import sstep
    n = art.nz(w, h, 12, 9); c = 0.25 * np.sin(y * 3)
    m = np.exp(-((np.abs(x - c) - 0.45) / 0.12) ** 2) * np.sin(y * PI) ** 0.7
    return dict(c=np.full((h, w, 3), 0.05, np.float32), o=(m * (0.4 + 0.6 * n) * 0.8).astype(np.float32), r=0.6)


def gallery(s, a, b, w=4.0, h=4.2, near=True, light=1.0):
    """A glazed link between two halls, from a to b in plan."""
    a, b = A(a), A(b); L = np.linalg.norm(b - a); ry = math.atan2(*(b - a))
    with s.at(a[0], 0, a[1], ry):
        if not near:
            body = rbox(w, h, L, skip='yzZ').xf(T(0, h / 2, L / 2)); s.add(FARM, shaded(body.xf(s.M), KEYD, FARKEY, FARAMB, 3), np.linalg.inv(s.M))
            for sx in (-1, 1):
                q = quad((sx * (w / 2 + 0.05), 1.2, L if sx > 0 else 0), (0, 0, -sx * L), (0, 2.2, 0), uv=(0, 0, round(L / 3), 1)); s.add(FARGAL, q)
            return
        hw = w / 2
        with s.mode(lmk=0.5):
            s.box(SKIN.k(0.9), -hw, -0.1, 0, hw, 1.2, L, 0.03, skip='y')
            s.box(SKIN.k(0.9), -hw - 0.1, 3.5, 0, hw + 0.1, h, L, 0.04)
            s.box(DARK, -hw + 0.15, 1.2, 0, hw - 0.15, 3.5, L, 0, skip='yY')
        n = max(1, round(L / 3.2)); st = L / n
        g1 = glowmat('#ffe2c0', 1.25, 1, 'diffuserbar'); g2 = glowmat('#ffe2c0', 1.05, 1, 'diffuserbar')
        for sx in (-1, 1):
            with s.at(sx * (hw - 0.15), 0, 0, sx * PI / 2):   # local x runs along the gallery
                sg = -sx
                for i in range(n):
                    cx = sg * (i + 0.5) * st
                    s.panel(g1 if (i * 7 + sx) % 5 else g2, cx, 1.8, 0.01, st - 0.3, 0.95); s.panel(g2 if i % 3 else g1, cx, 2.9, 0.01, st - 0.3, 0.95)
                    s.box(TRIM, cx - st / 2 - 0.12, 1.2, 0, cx - st / 2 + 0.12, 3.5, 0.16, 0.02, skip='zyY')
                s.box(TRIM, min(0, sg * L), 2.28, 0, max(0, sg * L), 2.42, 0.1, 0.01, skip='z')
                if light: s.strip((sg * 1, 2.3, 0.8), (sg * (L - 1), 2.3, 0.8), '#ffdcb8', light * L * 0.5 * LK, rng=18, d=(0, -0.3, 1), soft=0.7, near=1.5, key=False)


FARM = Mat('plain', '#ffffff', e=1.0, mode='back')
FARKEY = (0.11, 0.113, 0.125); FARAMB = (0.016, 0.017, 0.02)
FARWIN = Mat('winband', WARM, e=1.3, mode='emit', y=1 / 255, z=1.0)
FARGAL = Mat('galband', '#ffe0c0', e=0.8, mode='emit', y=1 / 255, z=1.0)


def far_orb(s, x, z, r, n=28, bands=(0.36, 0.95)):
    o = Orb(r, r * 0.5)
    with s.at(x, 0, z):
        m = o.shell(n, n // 3, y0=-0.5).xf(s.M)
        s.add(FARM, shaded(m, KEYD, FARKEY, FARAMB, r * 0.6), np.linalg.inv(s.M))
        for b in bands: s.add(FARWIN, o.band(r * b, max(0.7, r * 0.075), max(1.0, r * 0.11), n, off=r * 0.012))


def windows(s, o, y, h=0.75, pitch=1.15, light=0.0, span=None):
    """A recessed band of rounded windows girdling an orb."""
    s.add(DARK, o.patch(0, TAU, y - h / 2, y + h / 2, 96, 1, -0.12), lit='raw')
    for yy, sg in ((y - h / 2, 1), (y + h / 2, -1)):
        a = np.linspace(0, TAU, 97); P = np.stack([o.pt(a, yy, 0.0), o.pt(a, yy, -0.12)]); m = grid(P, N=np.broadcast_to([0, sg, 0.0], P.shape)); s.add(TRIM, face(m), lit='raw')
    n = round(TAU * float(o.rad(y)) / pitch); da = TAU / n; R = random.Random(int(y * 10))
    pane = rrect(pitch * 0.78, h * 0.74, h * 0.3, 3); base = cap(pane); base.UV = base.P[:, :2] / (pitch * 0.8, h * 0.76) + 0.5
    groups = {}
    for i in range(n):
        a = (i + 0.5) * da; k = R.choice((0, 0, 0, 1, 1, 2)) if R.random() > 0.04 else 3
        m = base.copy(); aa = a + m.P[:, 0] / float(o.rad(y)); yy = y + m.P[:, 1]; m.P = o.pt(aa, yy, -0.08); m.N = o.nrm(m.P)
        groups.setdefault(k, []).append(m)
    for k, ms in groups.items():
        s.add(glowmat(WARM if k != 2 else '#ffe8cc', (2.4, 2.0, 1.7, 0.25)[k], 1), join(ms))
    if light:
        for a in np.linspace(-1.6, 1.6, 9):
            p = o.pt(a, y, 0.8); d = norm((math.sin(a), -0.5, math.cos(a)))
            s.wash(p, 4, 0.6, d, WARM, light, rng=16, near=1.0, key=False)


def prison(s):
    o = Orb(R_, CY); b1, b2 = DH + 0.75, 14.2
    with s.at(0, 0, CZ, PI):   # local +z faces the yard; local x = -world x
        m = o.shell(128, 44, (HW, DH), -0.3, tile=9.0, gaps=[(b1 - 0.45, b1 + 0.45), (b2 - 0.45, b2 + 0.45)])
        v = 0.7 + 0.3 * np.clip(m.P[:, 1] / 3, 0, 1); m.C = np.repeat(v[:, None], 3, 1)
        with s.mode(lmk=0.6): s.add(SKIN, m, lit='lm')
        windows(s, o, b1, 0.9, 1.35, 4.0); windows(s, o, b2, 0.9, 1.35, 0)
        ink = '#1c1c1e'
        s.add(art.dec(art.lettering('y_name', 'PRISON BALL', 1024, 128, 'bold', ink, 0.15), 0.92), o.label(0, 12.3, 17, 2.15, 0.03, 24, 3), lit='raw')
        s.add(art.dec(art.lettering('y_num', '8', 256, 256, 'bold', ink, 0.15), 0.92), o.label(0, 8.3, 5.2, 5.2, 0.03, 8, 8), lit='raw')
        # the doorway
        zf = CZ - DZ
        for r in o.reveal(HW, DH, zf - 0.3): s.add(INNER.k(0.8), r, lit='lm')
        ys = np.linspace(0, DH, 10); xs = np.linspace(-HW, HW, 10)
        edge = [(-HW, y, float(o.front(-HW, y))) for y in ys] + [(x, DH, float(o.front(x, DH))) for x in xs[1:-1]] + [(HW, y, float(o.front(HW, y))) for y in ys[::-1]]
        s.tube(TRIM, edge, 0.06, 6)
        with s.at(0, 0, zf):
            s.wallface(INNER.k(0.85), -HW, HW, 0, DH, [(0, 0, DW * 2, DT)], depth=0.3, reveal=DARK)
            s.rectframe(TRIM, 0, DT / 2, DW * 2, DT, 0.16, 0.1, bottom=False, bev=0.02)
            s.panel(glowmat('#fff0dc', 1.6, 2, 'diffuserbar'), 0, DT + 0.42, 0.02, 2.6, 0.14)
        with s.at(-HW, 0, zf + 0.9, PI / 2):   # card reader on the jamb
            s.box(DARK, -0.2, 1.1, 0, 0.2, 1.65, 0.08, 0.015, skip='z')
            s.panel(art.M(art.term(['ACCESS', 'INSERT', 'CARD'], '#ffb040', '#0a0604', (128, 128)), e=1.2, mode='emit', y=2 / 255, z=1.0), 0, 1.48, 0.083, 0.28, 0.24)
            s.box(paint('#0a0a0a'), -0.1, 1.2, 0.08, 0.1, 1.23, 0.09, 0); s.box(lit('#ffffff', 4, 3), 0.1, 1.28, 0.08, 0.14, 1.31, 0.09, 0)
        for sx in (-1, 1):
            with s.at(sx * HW, 0, zf + 1.1, -sx * PI / 2):
                s.box(TRIM, -1.05, 0, 0, 1.05, 0.25, 0.05, 0.01, skip='z'); s.box(TRIM, -1.05, 2.9, 0, 1.05, 2.98, 0.04, 0.01, skip='z')
        s.box(DARK, -1.0, DH - 0.06, zf + 0.7, 1.0, DH, zf + 1.5, 0.01, skip='Y')
        s.ceil(lit('#fff0dc', 1.6, 2), -0.9, zf + 0.8, 0.9, zf + 1.4, DH - 0.07)
        s.wash((0, DH - 0.15, zf + 1.1), 1.8, 0.6, (0, -1, 0), '#ffe8d0', 3)
        # the hall inside
        z0, z1, hx, hh = zf - 0.3, zf - 8, 2.6, 3.6
        s.floor(Mat('deck', '#5e5c58'), -hx, z1, hx, zf + 0.2, 0.004)
        s.ceil(INNER.k(0.6), -hx, z1, hx, z0, hh)
        s.wallq(INNER.k(0.8), -hx, z0, -hx, z1, 0, hh); s.wallq(INNER.k(0.8), hx, z1, hx, z0, 0, hh); s.wallq(INNER.k(0.75), -hx, z1, hx, z1, 0, hh)
        for k in range(3):
            z = zf - 1.6 - k * 2.4
            for sx in (-1, 1):
                s.box(TRIM, sx * hx, 0, z - 0.18, sx * (hx - 0.25), hh, z + 0.18, 0.03)
                with s.at(sx * (hx - 0.2), hh - 0.2, z, -sx * PI / 2): sideext(s, TRIM, [(0, 0.05), (0.6, 0.05), (0, -0.55)], 0.3)
                with s.at(sx * hx, 0, z - 1.2, -sx * PI / 2):
                    if k < 2: louvre_lamp(s, 0, 2.2, 1.3, 0.5, TRIM, lit('#ffe8cc', 1.3, 2), bays=1, slats=6)
                    s.box(TRIM, -1.0, 0, 0, 1.0, 0.2, 0.05, 0.01, skip='z')
            s.box(TRIM, -hx, hh - 0.25, z - 0.18, hx, hh, z + 0.18, 0.03)
            if k < 2: s.ceil(lit('#fff0dc', 1.8, 2), -0.8, z - 1.5, 0.8, z - 0.9, hh - 0.01)
        with s.at(0, 0, z1):
            s.ext(TRIM, [(-1.9, 0), (1.9, 0), (1.9, 2.3), (1.1, 3.1), (-1.1, 3.1), (-1.9, 2.3)], 0.15, bev=0.03, caps='t')
            s.ext(INNER.k(0.9), [(-1.5, 0), (1.5, 0), (1.5, 2.1), (0.9, 2.7), (-0.9, 2.7), (-1.5, 2.1)], 0.05, z=0.15, bev=0.02, caps='t')
            s.box(DARK, -0.02, 0, 0.2, 0.02, 2.7, 0.215, 0)
            for sx in (-1, 1): s.panel(glowmat('#ffe8cc', 1.2, 2), sx * 0.75, 1.9, 0.215, 0.5, 0.5)
            s.panel(glowmat('#ffb060', 1.5, 2, 'diffuserbar'), 0, 3.35, 0.03, 1.6, 0.2)
        s.wash((0, 3.3, zf - 3), 1.5, 3, (0, -1, 0), '#ffe8d0', 5, key=False); s.wash((0, 3.3, z1 + 1.2), 1.5, 1.5, (0, -1, 0), '#ffe8d0', 5, key=False)
    for sx, nm in ((-1, 'l'), (1, 'r')):
        with s.prop_part('door', nm, cast=False):
            a, b = (-DW, 0) if sx < 0 else (0, DW); D = Mat('moulded', '#7a7a78', r=0.45, y=0.8, z=0.7)
            s.box(D, a, 0, -0.2, b, DT, -0.08, 0.015)
            for y in (0.9, 2.25): s.ext(D.k(0.88), chamfer_rect(1.4, 1.05, 0.22, (a + b) / 2, y), 0.03, z=-0.08, bev=0.01, caps='t')
            s.box(DARK, -0.05 if sx < 0 else 0, 0, -0.08, 0 if sx < 0 else 0.05, DT, -0.06, 0.005)
            s.box(Mat('moulded', '#a08430', r=0.5, y=0.8, z=0.6), a + 0.1, 1.53, -0.08, b - 0.1, 1.62, -0.07, 0.003)
            with s.detail(1): rivets(s, steel('#8a8a88'), rivrow((a + 0.15, 0.15), (a + 0.15, DT - 0.15), 0.3) + rivrow((b - 0.15, 0.15), (b - 0.15, DT - 0.15), 0.3), 0.02, -0.08)


def signpost(s, x, z, ry):
    with s.at(x, 0, z, ry):
        post = metal('#a8aaac', 0.4)
        s.cyl(post, 0, 0, 0, 0.035, 2.5, 10); s.cyl(CAST, 0, 0, 0, 0.14, 0.06, 12, bev=0.02)
        s.ext(post, rrect(1.2, 1.0, 0.05, 3, 0, 2.1), 0.012, z=0.035)
        s.panel(art.M(art.drawn('y_np', noparking), e=0.1), 0, 2.1, 0.049, 1.18, 0.98)
        for y in (1.85, 2.35): s.cyl(steel(), 0, y, 0.049, 0.012, 0.008, 6, axis='z')


def kerbs(s, path, light=1.0, **k):
    for p, ry, st in along(path, 2.4): s.put('kerb', p[0], 0, p[1], ry, (1, 1, st / 2.4), **k)
    if light:
        for a, b in zip(path[:-1], path[1:]):
            L = math.hypot(b[0] - a[0], b[1] - a[1])
            s.strip((a[0], 1.0, a[1]), (b[0], 1.0, b[1]), WARM, light * L * 0.12 * LK, rng=8, near=0.8, key=False)


def monument(s, x, z, ry):
    """The wedge-shaped name stone beside the approach."""
    with s.at(x, 0, z, ry):
        w = 9.0; prof = [(-1.2, -0.1), (1.4, -0.1), (1.4, 0.3), (-0.4, 2.6), (-1.2, 2.6)]
        sideext(s, Mat('castc', '#55565a', y=0.4), prof, w, bev=0.05)
        slope(s, art.dec(art.lettering('y_cx', ['SPACEBALLS', 'PRISON COMPLEX'], 1024, 320, 'bold', '#e8e6e0', 0.2, 1.15), 0.95), (1.4 - 0.25, 0.62), (-0.4 + 0.2, 2.34), w - 1.2, 0.02)
        s.key((0, 0.4, 5), (0, 1.5, 0.4), '#e8ecff', 10, 90, rad=0.3, key=False)


@world('yard')
def yard(s):
    R = s.R
    s.outdoor(density=7, vol=(-26, 0, -28, 26, 8, 20), cell=0.5, volcell=3.0); s.lmmax = 1536; s.lmq = 80; s.ldk = 3; s.coarse = 0.004; s.maxpts = 14000; s.maxkeys = 12
    s.xk = 0.4; s.knee = 3.0; s.autolod = 0.2; s['clutter'] = 30; s.autolight = False
    s.look(wear=0.4, grime=0.35, imp=0.6, floor='#55565a', shadow=0.5, live=0.3, bspec=0.5, clear=0x050608, lit=dict(shotLight=dict(play=0.4), haze=0.0006))
    s.probe(0, 3, 2)
    s.sky(top='#8890a8', hor='#706c70', bot='#202020', i=0.12)
    s.farlight(KEYD, MOON, 1.3, soft=0.03)
    s.farlight((0.6, 0.5, -0.6), '#d8d0c8', 0.25, soft=0.1)

    # ---------------- ground
    def gcol(x, y, z):
        P = np.stack([x, y, z], 1); v = 1 + 0.3 * sculpt.fbm(P, 0.07, 3, 4)
        lane = sstep(KX, KX - 1.5, np.abs(x)) * sstep(-3, 0, z)
        v = v * (0.92 + 0.25 * lane) * (1 - 0.15 * sstep(28, 44, np.maximum(np.abs(x), np.abs(z))))
        return np.stack([v, v, v * 1.02], 1)
    s.terrain(TAR, -44, -48, 44, 48, lambda x, z: 0 * x, 44, 48, col=gcol, lmk=0.7)
    # the plain beyond, rising into low dark hills at the horizon
    a = np.linspace(0, TAU, 73); rr = np.array([40, 60, 90, 140, 220, 320, 420, 520, 640.0])
    A_, Rr = np.meshgrid(a, rr); X, Z = np.sin(A_) * Rr, np.cos(A_) * Rr
    Q = np.stack([X, X * 0, Z], -1); hill = sstep(300, 560, Rr) * (25 + 60 * np.clip(sculpt.ridge(Q, 0.006, 4, 3), 0, 1.5))
    P = np.stack([X, hill - 0.1, Z], -1); g = grid(P)
    if g.N[:, 1].mean() < 0: g = g.flip()
    g = shaded(g, KEYD, (0.03, 0.031, 0.036), (0.034, 0.035, 0.04))
    g.C = g.C * (1 + 0.5 * sculpt.fbm(g.P, 0.02, 3, 8))[:, None] * (1 - 0.5 * sstep(250, 600, np.hypot(g.P[:, 0], g.P[:, 2])))[:, None]
    s.add(FARM, g)

    # ---------------- the Prison Ball and its wings
    prison(s)
    for sx in (-1, 1):
        gallery(s, (sx * 9, 22), (sx * 52, 22), 4.4, 4.3, True, 0.8)
        far_orb(s, sx * 60, 22, 11)
        gallery(s, (sx * 66, 27), (sx * 110, 70), near=False); far_orb(s, sx * 118, 78, 14)
    gallery(s, (0, 38), (0, 80), near=False); far_orb(s, 0, 90, 13)

    # ---------------- kerbs, markings and signs
    for sx in (-1, 1):
        kerbs(s, [(sx * KX, 14.4), (sx * KX, 0.0)])
        kerbs(s, [(sx * 25.5, 6), (sx * 25.5, -28), (sx * 40, -42)], 0.5, far=1)
        s.paintline((sx * 7.8, 0.5), (sx * 7.8, 13.5), 0.15, alpha=0.4)
        for k in range(3): s.add(art.M('drain'), quad((-0.2, 0, 0.8), (0.4, 0, 0), (0, 0, -1.6), uv=(0, 0, 1, 1)), T(sx * 8.3, 0.005, 2 + k * 4.5))
        s.paintline((sx * 13, -16), (sx * 24, -16), 0.2, alpha=0.35, dash=1.5)
        s.paintline((sx * 13, -0.5), (sx * 24, -0.5), 0.2, alpha=0.35, dash=1.5)
    kerbs(s, [(-KX, 0.0), (-13, 3.5), (-24, 3.5)])
    s.paintline((-7.8, 3.8), (7.8, 3.8), 0.35, alpha=0.5)
    stop = art.lettering('y_stop', 'STOP', 1024, 384, 'bold', '#e4e4e0', 0.3, stretch=0.8)
    s.fdecal(stop, 0, 7.4, 12, 5.4, ry=PI, a=1.0)
    s.fdecal(art.drawn('y_pad', padmark), 0, -8, 15, ry=0.3, a=0.8)
    s.fdecal('manhole', 15, -10, 1.1); s.fdecal('manhole2', -14, -18, 1.1)
    signpost(s, -3.5, 13.4, PI + 0.2)
    monument(s, -18.5, 8.5, PI + 0.25)

    # ---------------- stores and services at the edges
    def put(n, x, z, ry=0, y=0, **k): return s.put(n, x, y, z, ry, **k)
    put('crate2', 20, 12, 0.1); put('crate0', 20.2, 12, 0.3, 1.3); put('crate1', 22.2, 11.6, -0.2); put('crate0', 19.6, 10.2, 0.05)
    for i, (x, z) in enumerate(((21.8, 10.2), (22.5, 10.4), (22.1, 9.6))): put('drum', x, z, i)
    put('crate2', -27.5, 14, -0.1); put('crate1', -27.2, 14, 0.4, 1.3); put('crate0', -30, 13.5, 0.2); put('crate1', 28, 15, 0.5)
    put('crate2', -21, -22, 0.6); put('crate0', -21, -22, 0.8, 1.3); put('crate1', -19, -23, 0.3)
    for i, (x, z) in enumerate(((-22.8, -20.5), (-23.3, -21.1))): put('drum', x, z, i)
    put('cabinet', 18, 19.3, PI); put('cabinet', -19, 19.3, PI); put('cabinet', 34, 19.3, PI)
    for x, z, ry in ((-30, -26, 1.2), (30, -24, -1.2), (33, 6, -1.6), (-33, 6, 1.6)):
        put('mast', x, z, ry); s.key((x * 0.97, 9, z), (x * 0.5, 0, z * 0.8), '#dfe6ff', 90, 100, inner=40, rad=0.6, r=40, key=False)

    # ---------------- the rest of the city
    placed = [(0, 30), (60, 23), (-60, 23), (118, 78), (-118, 78), (0, 90)]
    ring = []
    for i in range(34):
        for _ in range(20):
            a = R.uniform(0, TAU); d = R.uniform(110, 340); x, z = math.sin(a) * d, math.cos(a) * d; r = R.uniform(9, 20)
            if all(math.hypot(x - p, z - q) > r + 30 for p, q in placed) and d > 130: break
        else: continue
        near = min(placed, key=lambda p: math.hypot(x - p[0], z - p[1]))
        placed.append((x, z)); far_orb(s, x, z, r, 24 if d < 180 else 16, (0.36, 0.95) if R.random() < 0.7 else (0.6,))
        if math.hypot(x - near[0], z - near[1]) < 110 and near != (0, 30): gallery(s, near, (x, z), near=False)
    # nearer neighbours across the field, clear of the flight paths
    nb = [(-70, -62, 12), (72, -70, 13), (-92, -18, 10), (18, -105, 15), (98, -40, 10), (-30, -95, 9), (62, 62, 10), (-58, 66, 12)]
    for x, z, r in nb: far_orb(s, x, z, r)
    for i, j in ((0, 2), (1, 4), (1, 3), (3, 5), (5, 0)): gallery(s, nb[i][:2], nb[j][:2], near=False)
    gallery(s, (60, 22), nb[6][:2], near=False); gallery(s, (-60, 22), nb[7][:2], near=False)
    # roads edged with lamps run out between them
    lamps, roads = [], []
    for path in (((40, -42), (60, -50), (120, -110), (220, -160)), ((-40, -42), (-50, -70), (-60, -130), (-120, -220)), ((-44, -8), (-120, 5), (-260, -10)), ((44, -8), (130, 0), (260, 10)), ((0, -48), (0, -70), (-8, -80)), ((30, -48), (45, -120), (60, -260))):
        P = [A(q) for q in path]
        for a, b in zip(P[:-1], P[1:]):
            d = norm(b - a); n = A((d[1], -d[0])); L = np.linalg.norm(b - a)
            c = [a - n * 6, a + n * 6, b + n * 6, b - n * 6]
            q = quad((c[0][0], -0.04, c[0][1]), (n[0] * 12, 0, n[1] * 12), (d[0] * L, 0, d[1] * L), 1, max(1, int(L / 20)))
            if q.N[0, 1] < 0: q = q.flip()
            q.C = np.tile([0.05, 0.051, 0.058], (len(q.P), 1)) * (1 - 0.6 * sstep(80, 260, np.hypot(q.P[:, 0], q.P[:, 2])))[:, None]; roads.append(q)
        for p, ry, st in along(path, 3.5):
            for o in (-6.3, 6.3): lamps.append(rbox(0.3, 0.5, 0.3, skip='y').xf(T(p[0] + math.cos(ry) * o, 0.2, p[1] - math.sin(ry) * o)))
    s.add(FARM, join(roads)); s.add(lit(WARM, 1.8, 1), join(lamps))

    # ---------------- wear
    sk = art.drawn('y_skid', skid)
    for _ in range(5): s.fdecal(sk, R.uniform(-14, 14), R.uniform(-20, -4), 2.2, 9, ry=R.uniform(1.2, 2.0), a=0.35)
    s.fdecal('scorch', 0, -8, 9, a=0.35); s.fdecal('oil', 2, -7, 3, a=0.5)
    for _ in range(16): s.fdecal(R.choice(['oil', 'stain', 'dirt', 'scorch']), R.uniform(-24, 24), R.uniform(-26, 14), R.uniform(1.5, 4), ry=R.uniform(0, 6), a=0.35)
    for _ in range(5): s.fdecal(f'crack{R.randrange(4)}', R.uniform(-20, 20), R.uniform(-24, 10), R.uniform(3, 5), ry=R.uniform(0, 6), a=0.6)

    # ---------------- light on the forecourt
    s.key((8, 14, -6), (0, 0, 8), '#e0dcf0', 60, 60, inner=25, rad=2.0, r=40, key=False)
    s.key((-6, 12, -22), (0, 0, -8), '#d0d4ec', 80, 60, inner=25, rad=2.0, r=40, key=False)
    s.key((10, 3, -4), (0, 9, 16), '#d0d0e8', 40, 70, inner=30, rad=2.0, r=40, key=False)

    for x, z in ((-5, 9), (5, 9), (-6, 2), (6, 2)): s.real(x, 3.5, z, '#ffdcb8', 22, 16)
    s.real(0, 3.0, 16.5, '#ffe8d0', 10, 10); s.real(0, 7, -6, '#c8d0f0', 36, 26); s.real(-3, 5, 6, '#d8dcff', 20, 18)
