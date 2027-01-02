"""The palace of Far Far Away and its vocabulary: pale stone, steep brown roofs, corbelled turrets."""
from more import *

STONE, TRIM, ROOF, BLUE, YEL = '#e8dcc4', '#f6efe2', '#94603e', '#2c4a9a', '#e8c040'


def lit(k, p=0.55): return 'lamp' if k.r.random() < p else False


def win(k, x, y, w, h, kind='gothic', near=False, z=0.0):
    """Window applied on a wall at z."""
    o = opening(x, y, w, h, kind, 6 if not near else 10); on = lit(k)
    with k.use('lamp' if on else 'window', '#e8a858' if on else '#2c3448'): k.shape(o, z + 0.05)
    with k.use('paint', TRIM):
        if near:
            k.frame(o, w * 0.13, z, z + 0.25, b=0.03, closed=False); k.box(x, y - 0.2, z + 0.15, w * 1.4, 0.2, 0.4, b=0.03)
            k.box(x, y, z + 0.1, 0.1, h * 0.95, 0.1, b=0); k.box(x, y + h * 0.45, z + 0.1, w, 0.1, 0.1, b=0)
            k.prism([(x - w * 0.7, y + h * 0.82), (x + w * 0.7, y + h * 0.82), (x, y + h * 1.3)], z, z + 0.18)
        else:
            k.shape(offset2(o, w * 0.16), z + 0.02); k.box(x, y, z + 0.08, w * 0.08, h * 0.9, 0.05, b=0, skip='nbt')


def corbels(k, x0, x1, y, z=0.0, gap=1.2, d=0.6):
    n = max(1, int((x1 - x0) / gap))
    for i in range(n):
        x = x0 + (i + 0.5) * (x1 - x0) / n; k.box(x, y - 0.9, z + d / 2, 0.4, 0.9, d, b=0, top=(1, 1), skip='nt')


def merlons(k, x0, x1, y, z=0.0, gap=1.6, t=0.6):
    n = max(1, int((x1 - x0) / gap))
    for i in range(n): k.box(x0 + (i + 0.5) * (x1 - x0) / n, y, z, gap * 0.55, 1.1, t, b=0, skip='b')


def turret(k, x, y, z, r, h, rh=None, n=16, skirt=False, pennant=True, wins=4):
    """Round tower with a corbelled crown and a tall cone."""
    rh = rh or r * 3.6
    with k.use('lime', k.vary(STONE, 0.03), uv=1.5):
        k.lathe([(r * 1.08, 0), (r, h * 0.08), (r * 0.96, h - r * 0.7), (r * 1.22, h - r * 0.25), (r * 1.25, h + r * 0.3), (r * 1.1, h + r * 0.3)], x, y, z, n)
    with k.use('paint', TRIM):
        m = max(8, int(r * (4 if n >= 16 else 2.5)))
        for i in range(m):
            a = i / m * TAU; k.box(x + math.cos(a) * r * 1.08, y + h - r * 0.6, z - math.sin(a) * r * 1.08, r * 0.2, r * 0.4, r * 0.3, b=0, yaw=a + PI / 2, skip='tn')
        for i in range(m if r > 2 and n >= 14 else 0):
            a = i / m * TAU; k.box(x + math.cos(a) * r * 1.18, y + h + r * 0.3, z - math.sin(a) * r * 1.18, r * 0.35, r * 0.3, r * 0.15, b=0, yaw=a + PI / 2, skip='bn')
    for i in range(wins):
        a = i * TAU / wins + 0.4; yy = y + h * (0.45 + 0.3 * (i % 2))
        with k.at(x + math.sin(a) * r * 0.97, yy, z + math.cos(a) * r * 0.97, a): win(k, 0, 0, max(0.7, r * 0.3), max(1.6, r * 0.75), 'round')
    top = y + h + r * 0.3
    with k.use('roof', k.vary(ROOF, 0.08), uv=1.5):
        if skirt:
            k.lathe([(r * 1.5, -0.1), (r * 1.5, 0), (r * 0.75, r * 0.9)], x, top + r * 0.5, z, n)
            with k.use('lime', STONE): k.cyl(x, top, z, r * 0.8, r * 2.2, n=n, cap=False)
            top += r * 2.2; r2 = r * 0.85
        else: r2 = r * 1.0
        k.lathe([(r2 * 1.15, -0.1), (r2 * 1.2, 0)] + [(r2 * 1.2 * (1 - t) ** 1.25 + 0.03, rh * t) for t in (0.15, 0.35, 0.6, 0.85, 1)], x, top, z, n, hard=50)
    with k.use('gold', '#d8b050'): k.rod((x, top + rh - 0.5, z), (x, top + rh + r * 1.2 + 1, z), max(0.06, r * 0.04), 0.03, 5, cap=False); k.ball(x, top + rh + 0.3, z, max(0.15, r * 0.1), n=6)
    if pennant:
        L = max(2.5, r * 1.3); yy = top + rh + r * 1.2 + 1
        G = np.array([[(x + u * L, yy - v * L * 0.25 * (1 - u * 0.8) - u * 0.3, z + 0.3 * math.sin(u * 6) * u) for u in np.linspace(0, 1, 6)] for v in (1, 0)])
        with k.use('cloth', k.r.choice([BLUE, YEL, '#b03a3a'])): k.grid(G); k.grid(G, flip=True)


def bartizan(k, x, y, z, r=1.3, h=5):
    with k.use('lime', STONE): k.lathe([(0.1, -r * 1.6), (r * 0.6, -r * 0.6), (r, 0)], x, y, z, 12)
    turret(k, x, y, z, r, h, r * 4, 12, wins=2, pennant=False)


def gable(k, x, y, z, w, h, d=4, near=False):
    """Steep pointed dormer gable facing +Z."""
    with k.at(x, y, z):
        with k.use('lime', STONE): k.prism([(-w / 2, -1), (w / 2, -1), (w / 2, h * 0.35), (0, h), (-w / 2, h * 0.35)], -d, 0, caps=(False, True))
        with k.use('paint', TRIM):
            for f in (-1, 1): k.beam((f * w / 2, h * 0.35, 0.05), (0, h, 0.05), 0.3, 0.35, 0, up=(0, 0, 1)); k.cyl(f * w / 2, h * 0.3, 0, 0.25, h * 0.4, 0.02, 6, cap=False)
        with k.use('roof', ROOF, uv=1.5), k.at(0, h * 0.35, -d / 2 - 0.2, PI / 2): gable_roof(k, d, w, h * 0.65, 0.2, 0.25)
        win(k, 0, 0.3, w * 0.4, h * 0.5, 'gothic', near)


def hall(k, x, y, z, w, d, h, rh, bays=None, floors=None, near=False, gables=True, sides=False):
    """A palace range centred at (x,z), front at z+d/2."""
    with k.use('lime', k.vary(STONE, 0.03), uv=1.5): k.box(x, y, z, w, h, d, b=0, skip='bt')
    with k.use('roof', k.vary(ROOF, 0.06), uv=1.5):
        hip_roof(k, w, d, rh, 0.5, x, y + h, z)
    with k.use('gold', '#c8a048'):
        r = max(0, w - d) / 2; k.box(x, y + h + rh - 0.1, z, r * 2 + 0.4, 0.4, 0.3, b=0)
    faces = [(x, z + d / 2, 0, w)] + ([(x + w / 2, z, PI / 2, d), (x - w / 2, z, -PI / 2, d)] if sides else [])
    for fx, fz, yaw, fw in faces:
        with k.at(fx, y, fz, yaw): facade(k, fw, h, bays if yaw == 0 else None, floors, near and yaw == 0, gables and yaw == 0, rh)


def facade(k, w, h, bays=None, floors=None, near=False, gables=True, rh=8, skip=None):
    bays = bays or max(1, round(w / 5)); floors = floors or max(1, round(h / 7)); bw, fh = w / bays, h / floors
    with k.use('paint', TRIM):
        k.box(0, h - 0.6, 0.3, w + 0.6, 0.7, 0.8, b=0.05 if near else 0)
        for f in range(1, floors): k.box(0, f * fh - 0.2, 0.12, w, 0.35, 0.3, b=0, skip='n')
        if near: corbels(k, -w / 2, w / 2, h - 0.6, 0, 1.3, 0.5)
        for i in range(bays + 1): k.box(-w / 2 + i * bw, 0, 0.2, 0.7, h - 0.6, 0.5, b=0.04 if near else 0, skip='nb')
    for i in range(bays):
        cx = -w / 2 + (i + 0.5) * bw
        for f in range(floors):
            if skip and skip(cx, f): continue
            ww = min(1.8, bw * 0.36); win(k, cx, f * fh + fh * 0.22, ww, min(fh * 0.55, ww * 2.6), 'gothic' if f else 'round', near and f < 2)
        if gables and (i % 2 == 0 or bays < 4): gable(k, cx, h, 0.1, min(bw * 0.8, 4.2), min(rh * 0.9, 8), 4, False)


def keep_block(k, x, y, z, w, h, rh):
    """Square keep with corner bartizans and a steep hipped roof."""
    hall(k, x, y, z, w, w, h, rh, max(2, round(w / 5)), None, False, True, True)
    for sx in (-1, 1):
        for sz in (-1, 1): bartizan(k, x + sx * w / 2, y + h - 6, z + sz * w / 2, w * 0.12, 8)


def palace(k, near=True):
    """The whole palace. Front facade on z=0, centred on x=0, ground at y=0. About 120 m wide and 95 m tall."""
    # central gate block
    with k.use('lime', STONE, uv=1.5):
        if near:
            wall(k, 14, 30, 3, [opening(0, 3, 5, 8, 'round', 14)]); k.box(0, 0, -9, 14, 30, 12, b=0, skip='b')
        else: k.box(0, 0, -7.5, 14, 30, 15, b=0, skip='b')
    with k.use('roof', ROOF, uv=1.5): hip_roof(k, 14, 15, 14, 0.5, 0, 30, -7.5)
    facade(k, 14, 30, 3, 4, near, False, skip=lambda cx, f: f < 2 or (f == 2 and abs(cx) < 1))
    gable(k, 0, 30, 0.2, 8, 13, 6, near)
    for f in (-1, 1): bartizan(k, f * 7, 20, 0, 1.8, 12)
    # rose window and crest over the door
    with k.at(0, 17, 0.1):
        with k.use('paint', TRIM): k.frame(circle(2.2, 24), 0.5, 0, 0.4, b=0.05)
        with k.use('stained', '#ffffff'): k.shape(circle(2.2, 24), 0.1)
        with k.use('paint', TRIM):
            for i in range(4):
                with k.at(rz=i * PI / 4): k.box(0, -2.2, 0.2, 0.15, 4.4, 0.15, b=0)
    if not near:
        with k.use('wood', '#5a3a24'): k.shape(opening(0, 3, 5, 8, 'round', 10), 0.1)
        with k.use('paint', TRIM): k.frame(opening(0, 3, 5, 8, 'round', 10), 0.8, 0, 0.5, b=0, closed=False)
    # wings
    for f in (-1, 1):
        hall(k, f * 22, 0, -9, 30, 14, 22, 11, 6, 3, near)
        hall(k, f * 46, 0, -12, 18, 12, 16, 8, 4, 2, near, True, True)
        turret(k, f * 37, 0, -3, 4, 28, 15, 20 if near else 12, True)
        turret(k, f * 56, 0, -8, 3.4, 22, 13, 16 if near else 10)
        bartizan(k, f * 15, 16, -2, 1.4, 8); bartizan(k, f * 29, 16, -2, 1.4, 8)
        # rear masses
        hall(k, f * 18, 0, -32, 22, 16, 36, 13, 4, 5, False, True, True)
        turret(k, f * 30, 0, -30, 4.5, 44, 18, 16 if near else 10, True)
        turret(k, f * 11, 20, -24, 2.6, 30, 13, 12)
        turret(k, f * 44, 0, -36, 3.5, 30, 14, 12)
        hall(k, f * 38, 0, -26, 12, 16, 20, 8, 2, 3, False, False, True)
    keep_block(k, 0, 0, -42, 20, 56, 22)
    turret(k, 0, 60, -42, 3, 22, 20, 16 if near else 10, True)
    turret(k, -8, 30, -52, 3.5, 36, 18, 12); turret(k, 9, 30, -54, 3, 32, 16, 12, True)
    hall(k, 0, 0, -22, 16, 14, 40, 12, 3, 5, False, True)


def royal_banner(k, x, y, z, w=2.2, h=7):
    """Blue and gold banner with chevrons."""
    with k.use('gold', '#c8a040'): k.rod((x - w / 2 - 0.2, y, z), (x + w / 2 + 0.2, y, z), 0.06, n=5)
    with k.use('cloth', BLUE):
        o = [(x - w / 2, y), (x - w / 2, y - h), (x, y - h + w * 0.4), (x + w / 2, y - h), (x + w / 2, y)]; k.shape(o, z); k.shape(o, z, back=True)
    with k.use('cloth', YEL):
        for i in range(3):
            cy = y - h * 0.45 - i * w * 0.45; t = w * 0.16
            for f in (-1, 1): k.shape([(x, cy + w * 0.25), (x + f * w / 2, cy), (x + f * w / 2, cy + t), (x, cy + w * 0.25 + t)], z + 0.03)
        k.shape([(x - w * 0.3, y - h * 0.25), (x + w * 0.3, y - h * 0.25), (x + w * 0.35, y - h * 0.12), (x + w * 0.15, y - h * 0.18), (x, y - h * 0.08), (x - w * 0.15, y - h * 0.18), (x - w * 0.35, y - h * 0.12)], z + 0.03)


def pavilion(k, r=3, c1=BLUE, c2=YEL):
    n = 12
    for i in range(n):
        a0, a1 = i / n * TAU, (i + 1) / n * TAU
        with k.use('fabric', c1 if i % 2 else c2):
            k.lathe([(r, 2.6), (r * 0.6, 3.4), (r * 0.25, 4.6), (0.05, 5.6)], n=2, a0=a0, a1=a1, hard=60)
            k.lathe([(0.05, 5.55), (r * 0.25, 4.55), (r * 0.6, 3.35), (r, 2.58)], n=2, a0=a0, a1=a1, hard=60)
            k.lathe([(r, 2.2), (r, 2.6)], n=1, a0=a0, a1=a1); k.lathe([(r * 0.99, 2.6), (r * 0.99, 2.2)], n=1, a0=a0, a1=a1)
            if i % 2 == 0:
                with k.use('wood', '#8a6a40'): k.rod((math.cos(a0) * r * 0.97, 0, -math.sin(a0) * r * 0.97), (math.cos(a0) * r * 0.97, 2.6, -math.sin(a0) * r * 0.97), 0.06, n=5)
    with k.use('gold', '#d8b050'): k.ball(0, 5.7, 0, 0.18, n=6)


def grand_lamp(k, x, z, h=6):
    with k.use('metal', '#3a3c44'):
        k.lathe([(0.4, 0), (0.4, 0.3), (0.22, 0.6), (0.18, 1.4), (0.1, 1.7), (0.08, h)], x, 0, z, 8, hard=60)
        for i in range(4):
            a = i * PI / 2 + PI / 4; k.tube([(x, h - 1.2, z), (x + math.cos(a) * 0.6, h - 1.1, z + math.sin(a) * 0.6), (x + math.cos(a) * 0.9, h - 0.6, z + math.sin(a) * 0.9)], 0.04, 4, cap=False)
    for i in range(5):
        a = i * PI / 2 + PI / 4; px, pz, py = (x + math.cos(a) * 0.9, z + math.sin(a) * 0.9, h - 0.6) if i < 4 else (x, z, h)
        with k.use('lamp', '#ffc878'): k.lathe([(0.12, 0), (0.22, 0.45), (0, 0.5)], px, py, pz, 6)
        with k.use('metal', '#3a3c44'): k.lathe([(0.26, 0.45), (0, 0.75)], px, py, pz, 6)
