# The self-destruct room inside Mega Maid: riveted grey plates, round hatches, louvred light strips
# and the big red button at the end of a short tunnel of arches.
from tk import *

WALL = Mat('riveted', '#6e6a63', y=0.4)
WALL2 = Mat('riveted', '#625f5a', y=0.4)
SKIN = Mat('moulded', '#716e68', y=0.6, z=0.5)
PALE = Mat('moulded', '#a09e9a', r=0.4, y=0.5)
DARK = Mat('moulded', '#34332f', r=0.5, y=0.6, z=0.6)
TRIM = Mat('moulded', '#84817b', r=0.38, y=0.7, z=0.7)
DECK = Mat('deck', '#55524d')
BOLT = metal('#9a968e', 0.35)
LAMP = '#e4e2f4'
KEY = '#fff0dc'

X, Z0, Z1, H = 8.4, -10.4, 8.0, 6.0


def horseshoe(r, cy, n=48, y0=0.0):
    """Points of a circle cut off by the floor, from the right foot over the top to the left foot."""
    a0 = math.asin(max(-1, (y0 - cy) / r))
    return [(r * math.cos(a), cy + r * math.sin(a)) for a in np.linspace(a0, PI - a0, n + 1)]

def hatch(s, z, r, cy, half, top, depth=0.5, band=0.42, mat=WALL, trim=PALE, both=True, bolts=True):
    """A bulkhead across the room pierced by a great round opening with a heavy moulded rim."""
    hole = horseshoe(r, cy)
    out = [(-half, 0)] + hole[::-1] + [(half, 0), (half, top), (-half, top)]
    s.ext(mat, out, depth, z=z - depth / 2, bev=0.0, angle=30, caps='tb' if both else 'b')
    # the rim: a moulded section swept round the opening
    o = depth / 2 + 0.1
    prof = [(0.0, -o + 0.06), (0.0, o - 0.06), (0.06, o), (band - 0.08, o), (band, o - 0.07), (band, -o + 0.07), (band - 0.08, -o), (0.06, -o)]
    path = [(px, py, z) for px, py in horseshoe(r - 0.02, cy, 56, -0.05)]
    # with up=+z the profile's +x points into the opening, so turn it round
    flip = lambda P: [(-a, b) for a, b in P]
    s.add(trim, sweep(flip(prof), path, closed=True, up=(0, 0, 1), fixed_up=True, caps=False, angle=35), lit='lm')
    s.add(DARK, sweep(flip([(0.0, -0.08), (-0.03, -0.06), (-0.03, 0.06), (0.0, 0.08)]), path, closed=True, up=(0, 0, 1), fixed_up=True, caps=False))
    if bolts:
        rr = r + band * 0.5; pts = [(rr * math.cos(a), cy + rr * math.sin(a)) for a in np.linspace(math.asin((0.15 - cy) / rr), PI - math.asin((0.15 - cy) / rr), 34)]
        with s.detail(1):
            with s.at(0, 0, z - o, PI): rivets(s, BOLT, pts, 0.022)
            if both:
                with s.at(0, 0, z + o, 0): rivets(s, BOLT, pts, 0.022)


def bay(s, w, i=6.0, ports=True, low=True, high=True, ch=1, e=2.6):
    """One bay of wall between pilasters: louvred strips low and high, round ports above."""
    g = lit(LAMP, e, ch)
    if low:
        louvre_lamp(s, 0, 0.42, w - 0.5, 0.2, DARK, g, slats=4)
        s.strip((-w / 2 + 0.4, 0.42, 0.25), (w / 2 - 0.4, 0.42, 0.25), LAMP, i * 0.35 * LK, d=(0, 0.1, 1), soft=0.6, near=0.5, key=False)
    if high:
        louvre_lamp(s, 0, 2.75, w - 0.5, 0.24, DARK, g, slats=5)
        s.strip((-w / 2 + 0.4, 2.75, 0.3), (w / 2 - 0.4, 2.75, 0.3), LAMP, i * 0.6 * LK, d=(0, -0.2, 1), soft=0.6, near=0.6)
    # raised moulding bands framing the strips
    s.trim(TRIM, [(0, 0), (0.05, 0.01), (0.06, 0.05), (0.05, 0.09), (0, 0.1)], -w / 2, w / 2, 2.95)
    s.trim(TRIM, [(0.12, 0), (0.12, 0.14), (0.08, 0.2), (0, 0.22)], -w / 2, w / 2, 0.0)
    if low and high:
        # a shallow kick rail and seam straps between the strips
        n = max(1, round(w / 1.5))
        for k in range(1, n):
            cx = -w / 2 + k * w / n; s.box(SKIN.k(0.9), cx - 0.05, 0.6, 0, cx + 0.05, 2.55, 0.015, 0.006, skip='z')
    # a canted shoulder above the ports carries the wall into the ceiling
    with s.mode(lmk=0.6): s.add(WALL2.k(0.85), quad((-w / 2 - 0.25, 4.4, 0.08), (w + 0.5, 0, 0), (0, H - 4.4, 0.82)), lit='lm')
    s.box(TRIM, -w / 2 - 0.25, 4.32, 0, w / 2 + 0.25, 4.44, 0.14, 0.02, skip='z')
    if ports:
        n = max(1, int((w - 0.4) / 1.05))
        s.box(WALL2.k(0.9), -w / 2, 3.1, 0, w / 2, 4.3, 0.06, 0.015, skip='z')
        for k in range(n):
            px = (k - (n - 1) / 2) * (w - 0.3) / n
            porthole_lamp(s, px, 3.7, 0.3, TRIM, glowmat(LAMP, e * 1.1, ch), z=0.06)
        s.wash((0, 3.7, 0.4), w - 0.8, 0.6, (0, -0.35, 1), LAMP, i * 1.1, near=0.6)

def pilaster(s, x, h=H, w=0.5, d=0.3):
    """A heavy riveted rib, splayed at foot and head."""
    with s.at(x, 0, 0):
        s.box(TRIM, -w / 2, 0, 0, w / 2, h, d, 0.03, seg=2, skip='z')
        s.box(DARK, -w / 2 + 0.1, 0.8, d, w / 2 - 0.1, 4.1, d + 0.012, 0.005, skip='z')
        sideext(s, TRIM, [(0, 0), (d + 0.22, 0), (d + 0.22, 0.25), (d, 0.75), (0, 0.75)], w + 0.08, bev=0.02)
        sideext(s, TRIM, [(0, h), (0, 4.6), (d, 4.6), (d + 0.9, h - 0.45), (d + 0.9, h)], w + 0.04, bev=0.02)
        with s.detail(1): rivets(s, BOLT, rivrow((-w / 2 + 0.05, 0.9), (-w / 2 + 0.05, 4.1), 0.3) + rivrow((w / 2 - 0.05, 0.9), (w / 2 - 0.05, 4.1), 0.3), 0.018, d)


def towel():
    w, h = 384, 512; im, d = canvas_(w, h, (196, 204, 212)); k = (38, 40, 48)
    cx = w // 2
    # an original cartoon of a caped, bucket-helmed villain
    d.polygon([(cx - 70, 190), (cx + 70, 190), (cx + 120, 330), (cx - 120, 330)], fill=k)
    d.chord([cx - 95, 50, cx + 95, 250], 180, 360, fill=k); d.polygon([(cx - 95, 148), (cx + 95, 148), (cx + 118, 215), (cx - 118, 215)], fill=k)
    d.polygon([(cx - 50, 120), (cx + 50, 120), (cx + 40, 200), (cx - 40, 200)], fill=(90, 94, 104))
    d.polygon([(cx - 42, 135), (cx - 8, 145), (cx - 12, 160), (cx - 40, 155)], fill=k); d.polygon([(cx + 42, 135), (cx + 8, 145), (cx + 12, 160), (cx + 40, 155)], fill=k)
    d.polygon([(cx - 18, 195), (cx + 18, 195), (cx, 168)], fill=k)
    d.rounded_rectangle([cx - 80, 240, cx + 80, 275], 16, fill=(70, 74, 84)); d.line([cx + 70, 255, cx + 160, 215], fill=k, width=9)
    art.fit_text(d, (24, 340, w - 24, 420), 'SPACEBALLS', 'bold', k); art.fit_text(d, (80, 420, w - 80, 470), 'THE TOWEL', 'bold', k)
    c = art.arr(im); n = art.nz(w, h, 96, 4, 2); y = np.arange(h)[:, None]
    c = c * (0.88 + 0.2 * n[..., None]); c[(y[:, 0] > 485) & (y[:, 0] < 495)] *= 0.7
    return dict(c=c, n=art.nrm(n, 2.0), r=0.95)
canvas_ = art.canvas

def plaque():
    w, h = 512, 256; im, d = canvas_(w, h, (214, 52, 22))
    art.fit_text(d, (26, 16, w - 26, 76), 'SELF-DESTRUCT BUTTON', 'bold', (255, 236, 200))
    art.fit_text(d, (30, 92, w - 30, 242), ['DO NOT PRESS UNLESS', 'ABSOLUTELY, POSITIVELY', 'SERIOUS!'], 'bold', (255, 236, 200), lead=1.15)
    c = art.arr(im); y, x = np.mgrid[0:h, 0:w] / np.array([h, w])[:, None, None]
    return dict(c=c * (1.05 - 0.3 * ((x - 0.5) ** 2 + (y - 0.5) ** 2))[..., None])

def keypad():
    w, h = 192, 256; im, d = canvas_(w, h, (150, 152, 154))
    d.rectangle([20, 16, 172, 60], fill=(20, 22, 24)); d.rectangle([120, 80, 160, 230], fill=(15, 15, 16)); d.rectangle([136, 90, 144, 220], fill=(60, 60, 60))
    for j in range(4):
        for i in range(3): d.rounded_rectangle([24 + i * 30, 84 + j * 36, 48 + i * 30, 112 + j * 36], 4, fill=(40, 40, 44)); d.text((36 + i * 30, 98 + j * 36), '123456789*0#'[j * 3 + i], font=art.fonts.font('bold', 16), fill=(220, 220, 220), anchor='mm')
    return dict(c=art.arr(im), r=0.4)


def towel_on(s, x, y, label, z=0.0):
    s.rod(chrome(r=0.2), (x - 0.42, y + 0.5, z + 0.1), (x + 0.42, y + 0.5, z + 0.1), 0.012)
    for o in (-0.42, 0.42): s.rod(chrome(r=0.2), (x + o, y + 0.5, z), (x + o, y + 0.5, z + 0.1), 0.012)
    m = drape(0.72, 0.96, 3, 0.012, nx=18, ny=8, seed=int(x * 10) + 7); m.UV = np.c_[m.P[:, 0] / 0.72 + 0.5, m.P[:, 1] / 0.96]
    s.add(art.M(art.drawn('v_towel', towel), mode='cloth'), m, T(x, y - 0.46, z + 0.11))
    tag(s, label, x, y + 0.72, z)

def tag(s, text, x, y, z=0.0, w=0.3):
    s.panel(art.M(art.board('v_tag', text, 192, 64, '#111111', '#e8e6e0', 'bold', wear=0.1)), x, y, z + 0.006, w, w / 3)

def shelf(s, x, y, w=0.9, d=0.42):
    s.box(steel('#8a8a8a', 0.35), x - w / 2, y - 0.025, 0, x + w / 2, y, d, 0.006)
    for o in (-w / 2 + 0.1, w / 2 - 0.1): sideext(s, DARK, [(0, y - 0.025), (d - 0.06, y - 0.025), (0, y - 0.25)], 0.025, x + o)

def bottle(s, x, y, z, c='#5a3a2a', h=0.2, r=0.03):
    s.lathe(plastic(c, 0.3), x, y, z, [(0, 0), (r, 0), (r, h * 0.75), (r * 0.5, h * 0.85), (r * 0.5, h), (0, h)], 12)
    s.cyl(plastic('#1a1a1a'), x, y + h, z, r * 0.4, 0.03, 8)

def can(s, x, y, z, c='#d8d8d8', h=0.2, r=0.032):
    s.lathe(metal(c, 0.3), x, y, z, [(0, 0), (r, 0), (r, h * 0.85), (r * 0.7, h), (0, h)], 12); s.cyl(plastic('#eeeeee', 0.4), x, y + h, z, r * 0.75, 0.05, 10)


def bunk(s, x, z, ry):
    """A two-tier crew bunk with a squared steel frame."""
    with s.at(x, 0, z, ry):
        f = Mat('moulded', '#6e6c66', r=0.45, y=0.8, z=0.8); L, W = 2.0, 0.9
        for sx in (-1, 1):
            for sz in (-1, 1): s.cb(f, sx * L / 2, 0, sz * W / 2, 0.07, 1.75, 0.07, 0.012)
        for y in (0.32, 1.38):
            s.box(f, -L / 2, y, -W / 2, L / 2, y + 0.12, W / 2, 0.015)
            s.add(cloth('#77756e'), cushion(L - 0.12, 0.14, W - 0.1, 0.2), T(0, y + 0.12, 0))
            s.add(cloth('#a8a59c'), pillow(0.4, 0.6, 0.14), T(-L / 2 + 0.32, y + 0.32, 0))
            s.add(cloth('#4c4e50'), rbox(0.7, 0.05, W - 0.06, 0.02, 2), T(L / 2 - 0.45, y + 0.29, 0))
        for sx in (-1, 1): s.box(f, sx * L / 2 - 0.02, 1.5, -W / 2, sx * L / 2 + 0.02, 1.72, W / 2, 0.01)
        s.box(f, -L / 2, 1.5, W / 2 - 0.03, 0.2, 1.68, W / 2 + 0.01, 0.01)
        for k in range(3): s.rod(f, (L / 2 - 0.5, 0.6 + k * 0.28, W / 2 + 0.02), (L / 2 - 0.1, 0.6 + k * 0.28, W / 2 + 0.02), 0.015)
        s.rod(f, (L / 2 - 0.5, 0.4, W / 2 + 0.02), (L / 2 - 0.5, 1.4, W / 2 + 0.02), 0.015); s.rod(f, (L / 2 - 0.1, 0.4, W / 2 + 0.02), (L / 2 - 0.1, 1.4, W / 2 + 0.02), 0.015)


def locker_bank(s, dented):
    """Four tall steel lockers facing +z."""
    body = Mat('moulded', '#5e605c', r=0.45, y=0.8, z=0.8); door = Mat('moulded', '#6a6c68', r=0.4, y=0.9, z=0.8)
    s.box(body, -1.2, 0.08, -0.9, 1.2, 2.4, 0.3 if not dented else 0.05, 0.015)
    if dented:
        for sx in (-1, 1): s.box(body, sx * 0.6, 0.08, 0.05, sx * 1.2, 2.4, 0.3, 0.01)
        s.box(DARK, -0.6, 0.08, 0.05, 0.6, 2.4, 0.06, 0); s.box(DARK, -1.18, 0, -0.9, 1.18, 0.08, 0.25, 0.005)
    s.box(body, -1.22, 2.4, -0.9, 1.22, 2.46, 0.34, 0.01)
    for i in range(4):
        cx = -0.9 + i * 0.6
        if dented and i in (1, 2):
            u, v = np.meshgrid(np.linspace(-0.28, 0.28, 13), np.linspace(0.14, 2.34, 40))
            gx = cx + u; dd = np.exp(-((gx / 0.42) ** 2 + ((v - 1.25) / 0.55) ** 2))
            zz = 0.33 - 0.22 * dd + (fbm(np.stack([gx * 6, v * 6, gx * 0], -1), 2, 3) - 0.5) * 0.08 * dd
            m = grid(np.stack([gx, v, np.minimum(zz, 0.33)], -1))
            s.add(door.k(0.92), m)
            continue
        s.box(door, cx - 0.285, 0.13, 0.3, cx + 0.285, 2.35, 0.325, 0.008, skip='z')
        for y in (2.05, 0.4):
            s.quad(paint('#0c0c0c', 0.9), (cx - 0.16, y - 0.1, 0.327), (0.32, 0, 0), (0, 0.2, 0))
            for j in range(6): s.add(door, rbox(0.32, 0.022, 0.012), xf(cx, y - 0.085 + j * 0.034, 0.335, rx=0.6))
        s.box(DARK, cx + 0.17, 1.1, 0.325, cx + 0.23, 1.3, 0.33, 0.003, skip='z'); s.box(chrome(r=0.25), cx + 0.19, 1.13, 0.33, cx + 0.21, 1.27, 0.35, 0.005)
        tag(s, f'B-{12 + i}', cx, 1.75, 0.325, 0.16)


@world('vault')
def vault(s):
    R = s.R; s.h = H; s.density = 13; s.cell = 0.3; s.vol = (-8.4, 0, -10.4, 8.4, 5, 12.2)
    s.look(wear=0.45, grime=0.35, imp=0.7, refl=dict(k=0.7, blur=1.2), floor='#4a4844', box=[-X, 0, Z0, X, H, 12.2], shadow=0.45, live=0.35)
    s.xk = 0.42; s['clutter'] = 24; s.env['bounce'] = 1.0
    s.probe(0, 1.8, -1, (-X, 0, Z0, X, H, Z1)); s.probe(0, 1.7, 10.2, (-3.4, 0, 8, 3.4, 4.8, 12.2))

    # ---------------- deck and grating
    G0, G1, GX = -6.0, 6.0, 3.75
    s.floorcut(DECK, -X, Z0, X, Z1, [(-GX, G0, GX, G1)])
    s.floor(DECK, -3.6, Z1, 3.6, 12.4)
    s.floor(Mat('bars2', '#56534e'), -GX, G0, GX, G1, -0.012, lit='lm')
    grate = steel('#5c5a56', 0.4)
    for sx in (-1, 1): s.box(grate, sx * GX - 0.05, -0.03, G0 - 0.05, sx * GX + 0.05, 0.006, G1 + 0.05, 0.006, skip='y')
    for z in (G0, G1): s.box(grate, -GX, -0.03, z - 0.05, GX, 0.006, z + 0.05, 0.006, skip='y')

    # ---------------- shell
    with s.mode(lmk=0.6): s.ceil(WALL2.k(0.7), -X, Z0, X, Z1, H)
    with s.at(0, 0, Z0): s.wallface(WALL, -X, X, 0, H, [(0, 0, 2.4, 3.0)], depth=0.5, reveal=DARK)
    s.wallq(WALL, -X, Z1, -X, Z0, 0, H, lit='lm'); s.wallq(WALL, X, Z0, X, Z1, 0, H, lit='lm')

    # ---------------- the tunnel of arches
    hatch(s, Z1 + 0.25, 3.35, 1.25, X, H, 0.5, 0.5)
    s.add(WALL2, lathe([(3.9, 8.4), (3.9, 12.4)], 48, PI - 1.95, PI + 1.95, inside=True), T(0, 1.25, 0) @ Rx(PI / 2), lit='lm')
    hatch(s, 10.3, 3.05, 1.2, 4.2, 5.4, 0.35, 0.36, WALL2, PALE)
    with s.at(0, 0, 12.3, PI):
        s.add(WALL2, cap(circle(4.2, 40, 0, 1.25), 0), lit='lm')
    for sx in (-1, 1):
        # lamps in the tunnel walls
        with s.at(sx * 3.55, 0, 9.4, -sx * PI / 2):
            s.box(DARK, -0.6, 0, -0.4, 0.6, 3.2, 0.12, 0.02)
            louvre_lamp(s, 0, 0.42, 0.9, 0.2, TRIM, lit(LAMP, 3, 1), z=0.12, bays=1, slats=4)
            louvre_lamp(s, 0, 2.3, 0.9, 0.22, TRIM, lit(LAMP, 3, 1), z=0.12, bays=1, slats=4)
            porthole_lamp(s, 0, 2.85, 0.16, TRIM, glowmat(LAMP, 3.5, 1), z=0.12)
            s.wash((0, 2.4, 0.4), 0.9, 0.8, (0, -0.2, 1), LAMP, 3.0)
        with s.at(sx * 3.6, 0, 11.3, -sx * PI / 2):
            s.box(DARK, -0.6, 0, -0.4, 0.6, 3.0, 0.1, 0.02)
            louvre_lamp(s, 0, 0.42, 0.9, 0.2, TRIM, lit(LAMP, 3, 1), z=0.1, bays=1, slats=4)
            louvre_lamp(s, 0, 2.3, 0.9, 0.22, TRIM, lit(LAMP, 3, 1), z=0.1, bays=1, slats=4)
            s.wash((0, 2.3, 0.4), 0.9, 0.4, (0, -0.2, 1), LAMP, 2.0, key=False)
    # emitters for the barrier
    for k in range(7):
        bx = -2.4 + k * 0.8; top = 1.25 + math.sqrt(3.3 ** 2 - bx ** 2)
        s.cyl(DARK, bx, top - 0.12, 8.2, 0.13, 0.3, 12, bev=0.02); s.cyl(DARK, bx, -0.0, 8.2, 0.14, 0.015, 12)

    # ---------------- the button wall: nested frames stepping in to the button
    with s.at(0, 0, 12.25, PI):
        fr = Mat('moulded', '#9c9c9a', r=0.45, y=0.5)
        s.box(fr.k(0.8), -1.75, 0, -0.1, 1.75, 3.3, 0.12, 0.02, skip='z')
        # frames built outward from the wall, outermost deepest
        n, step, dep = 4, 0.24, 0.1; w, h, cy = 3.3, 3.2, 1.6
        for i in range(n):
            ow, oh = w - 2 * step * i, h - 2 * step * i; iw, ih = ow - 2 * step, oh - 2 * step; zf = 0.12 + (n - i) * dep
            s.ext(fr.k(1 - i * 0.03), rrect(ow, oh, 0, cx=0, cy=cy), zf - 0.12 + 0.01, z=0.11, holes=[rrect(iw, ih, 0, cx=0, cy=cy)], bev=0.015, caps='t')
            m = step / 2; a, b = ow / 2 - m, oh / 2 - m
            with s.detail(1): rivets(s, BOLT, rivrow((-a, cy - b), (a, cy - b), 0.16) + rivrow((-a, cy + b), (a, cy + b), 0.16) + rivrow((-a, cy - b), (-a, cy + b), 0.16)[1:-1] + rivrow((a, cy - b), (a, cy + b), 0.16)[1:-1], 0.014, zf)
        # inner panel
        s.box(fr, -0.8, cy - 0.75, 0.12, 0.8, cy + 0.75, 0.2, 0.01, skip='z')
    # the button itself sits at world (0, 1.64, 12.0)
    with s.at(0, 0, 12.05, PI):
        s.box(paint('#121212', 0.25), -0.42, 1.42, 0, 0.42, 1.86, 0.02, 0.005, skip='z')
        s.rectframe(TRIM, 0, 1.64, 0.84, 0.44, 0.04, 0.05, bev=0.01)
        s.cyl(Mat('moulded', '#8a8a88', r=0.35), 0, 1.64, 0.02, 0.15, 0.03, 32, bev=0.01, axis='z')
        s.torus(steel('#707070', 0.35), 0, 1.64, 0.05, 0.075, 0.01, 28, 8, axis='z')
        s.rectframe(TRIM, 0, 1.2, 0.76, 0.38, 0.03, 0.04, bev=0.008)
        s.panel(art.M(art.drawn('v_plaque', plaque), e=1.1, mode='emit', y=3 / 255, z=1.0), 0, 1.2, 0.02, 0.76, 0.38)
        s.wash((0, 1.2, 0.15), 0.7, 0.35, (0, 0, 1), '#ff7040', 0.2, key=False)
        s.key((0.8, 3.8, 1.8), (0, 1.5, 0), KEY, 6.5, 65, rad=0.4)
    with s.prop_part('button', cast=False):
        # prop origin (0, 1.5, 11.9) facing -z; the button centre is 0.14 up and 0.1 behind
        s.lathe(Mat('plain', '#e01810', 0.18, e=0.9, x=0.6), 0, 0.14, -0.1, [(0.065, 0), (0.065, 0.03), (0.055, 0.05), (0.03, 0.062), (0, 0.065)], 28, axis='z')

    # ---------------- front wall beside the arch
    with s.at(0, 0, Z1, PI):   # local +x is world -x
        for sx in (-1, 1):
            porthole_lamp(s, sx * 3.3, 4.3, 0.24, TRIM, glowmat(LAMP, 4, 1), cross=True)
            s.lamp(sx * 3.3, 4.3, 0.4, LAMP, 2.0, rad=0.2, key=False)
            with s.at(sx * 6.2, 0, 0): bay(s, 3.6, 5)
            pilaster(s, sx * 4.25, w=0.45)
        # card reader at world x = 3.6
        rx = -3.95
        s.box(DARK, rx - 0.3, 0, 0, rx + 0.3, 2.0, 0.25, 0.02, skip='z')
        s.box(steel('#a0a0a0', 0.4), rx - 0.17, 1.15, 0.25, rx + 0.17, 1.6, 0.33, 0.012)
        s.panel(art.M(art.drawn('v_keypad', keypad)), rx, 1.375, 0.333, 0.3, 0.4)
        for k in range(5): s.ball(lit('#60ff90' if k < 4 else '#ff4030', 5, 2), rx - 0.09 + k * 0.045, 1.535, 0.336, 0.01, 8)
        tag(s, 'BARRIER', rx, 1.75, 0.25, 0.32)
        s.lamp(rx, 2.3, 0.7, '#fff0e0', 1.0, key=False)

    # ---------------- side walls
    zs = [-10.4, -7.4, -4.0, -0.2, 4.8, 8.0]
    for sx in (-1, 1):
        ry = -sx * PI / 2
        for i, (a, b) in enumerate(zip(zs[:-1], zs[1:])):
            zc, w = (a + b) / 2, b - a
            with s.at(sx * X, 0, zc, ry):
                if sx < 0 and i == 2:   # the guard's wash station
                    bay(s, w - 0.5, 5, low=False, high=False)
                elif sx < 0 and i == 3:
                    bay(s, w - 0.5, 5, ports=False)
                elif sx > 0 and i == 3:
                    bay(s, w - 0.5, 5, low=False)
                else: bay(s, w - 0.5, 6)
            if i:
                with s.at(sx * X, 0, a, ry): pilaster(s, 0)
    for z in zs[1:-1]:
        with s.mode(lmk=0.6): s.box(TRIM.k(0.8), -X, H - 0.5, z - 0.25, X, H, z + 0.25, 0.03, skip='Y')
    for x in (-4.2, 4.2): s.box(DARK, x - 0.15, H - 0.3, Z0, x + 0.15, H, Z1, 0.02, skip='Y')

    # ---------------- overhead light: a few banks between the beams, leaving the corners dim
    for i, (a, b) in enumerate(zip(zs[:-1], zs[1:])):
        zc = (a + b) / 2
        for x in (-2.0, 2.0):
            on = (i + (x > 0)) % 2 == 0 or i == 2
            s.box(DARK, x - 1.0, H - 0.12, zc - 0.4, x + 1.0, H, zc + 0.4, 0.02, skip='Y')
            s.ceil(lit(KEY, 1.6, 1) if on else paint('#3a3a3a', 0.4), x - 0.9, zc - 0.3, x + 0.9, zc + 0.3, H - 0.125)
            with s.detail(1): s.add(DARK, join([rbox(0.03, 0.04, 0.6).xf(T(x - 0.9 + k * 0.3, H - 0.14, zc)) for k in range(1, 6)]), lit='raw')
            if on: s.key((x, H - 0.3, zc), (x * 0.4, 0, zc + 0.6), KEY, 22, 75, inner=30, rad=0.5)
    s.key((4.5, 5.3, -4), (-1.5, 0.5, 1.5), KEY, 26, 60, inner=25, rad=0.6)
    s.fill(0, 3, -1, '#e8e4e0', 3, r=12)

    # ---------------- wash station on the -x wall
    with s.at(-X, 0, 0, E_):   # local x = -world z
        # a slim steel wash stand
        st_ = steel('#8e8c88', 0.35)
        s.box(st_, 0.5, 0.98, 0.3, 3.5, 1.05, 1.36, 0.012); s.box(st_, 0.5, 1.05, 0.3, 3.5, 1.2, 0.33, 0.008)
        s.box(SKIN.k(0.8), 0.5, 0, 0, 3.5, 2.5, 0.3, 0.02, skip='z')
        for x in (0.6, 2.0, 3.4): s.rod(st_, (x, 0, 1.28), (x, 0.98, 1.28), 0.025, 10)
        s.box(st_, 0.55, 0.25, 0.35, 3.45, 0.28, 1.3, 0.008)
        for k in range(3): s.add(cloth('#b8bcc0'), cushion(0.36, 0.07, 0.28, 0.3), T(1.0, 0.28 + k * 0.075, 0.8))
        s.lathe(steel('#b0b0b0', 0.25), 2.6, 1.05, 0.85, [(0.3, 0), (0.3, 0.02), (0.26, 0.02), (0.2, 0.004), (0, 0.004)], 28)
        s.pipe(chrome(r=0.2), [(2.6, 1.05, 0.45), (2.6, 1.3, 0.45), (2.6, 1.3, 0.7), (2.6, 1.24, 0.7)], 0.018)
        # round mirror in a heavy collar
        s.lathe(TRIM, 2.6, 1.85, 0.3, [(0.5, 0), (0.5, 0.04), (0.46, 0.07), (0.42, 0.07), (0.41, 0.03)], 40, axis='z', angle=40)
        facing_disc(s, mirror('#a8acb0'), 2.6, 1.85, 0.335, 0.415, 40)
        with s.at(0, 0, 0.3):
            shelf(s, 1.3, 1.55, 1.0, 0.22); can(s, 1.0, 1.55, 0.1); can(s, 1.1, 1.55, 0.12, '#b0b8c0', 0.18); bottle(s, 1.6, 1.55, 0.1)
            tag(s, 'PERMA-PRESS', 1.3, 2.05, 0, 0.42)
            louvre_lamp(s, 2.0, 2.42, 2.4, 0.1, DARK, lit(KEY, 1.8, 1), slats=2, bays=3)
            s.strip((0.9, 2.4, 0.5), (3.1, 2.4, 0.5), KEY, 4 * LK, near=0.4)
        with s.detail(1):
            bottle(s, 3.25, 1.05, 0.5); bottle(s, 3.35, 1.05, 0.65, '#2a4a6a', 0.16); can(s, 0.8, 1.05, 0.5); can(s, 0.9, 1.05, 0.45, '#a04030', 0.17)
            s.add(cloth('#c8ccd0'), cushion(0.3, 0.08, 0.24, 0.3), T(1.85, 1.05, 0.7))
    with s.at(-X, 0, 0, E_):
        towel_on(s, 4.9, 1.5, 'MYLAR'); towel_on(s, 6.3, 1.5, 'VELCRO')

    # ---------------- the catwalk where the crew hides
    cat = steel('#5e5e5c', 0.45)
    s.box(Mat('bars2', '#707070'), -X, 3.42, 2.0, -6.6, 3.5, 6.0, 0.005)
    for z in (2.0, 6.0): s.box(cat, -X, 3.3, z - 0.05, -6.6, 3.52, z + 0.05, 0.01)
    s.box(cat, -6.65, 3.3, 2.0, -6.55, 3.52, 6.0, 0.01)
    for z in (2.1, 5.9): s.beam(cat, (-X, 2.3, z), (-6.8, 3.35, z), 0.08)
    s.railing(enamel('#a88a30'), [(-X, 2.0), (-6.62, 2.0), (-6.62, 3.6)], 1.0, 3.5, 1.2)
    s.railing(enamel('#a88a30'), [(-6.62, 4.6), (-6.62, 6.0), (-X, 6.0)], 1.0, 3.5, 1.2)
    for z in (2.6, 3.1): s.rod(cat, (-X + 0.15, 0, z), (-X + 0.15, 4.5, z), 0.02)
    with s.detail(1):
        for y in np.arange(0.3, 3.5, 0.3): s.rod(cat, (-X + 0.15, y, 2.6), (-X + 0.15, y, 3.1), 0.014, 6)
    # a studio lamp on the rail
    with s.at(-7.6, 3.5, 5.6, 2.2):
        s.rod(iron(), (0, 0, 0), (0, 1.5, 0), 0.02); s.cyl(iron(), 0, 1.6, -0.15, 0.16, 0.35, 16, axis='z'); facing_disc(s, lit('#fff0d0', 4, 2), 0, 1.6, 0.205, 0.13)
    s.key((-7.2, 5.1, 5.3), (-4, 0, 3), '#fff0e0', 12, 70, rad=0.2)

    # ---------------- lockers
    with s.prop_part('locker', 'whole'): locker_bank(s, False)
    with s.prop_part('locker', 'dent', cast=False): locker_bank(s, True)

    # ---------------- the corner with the bunk and the mirror shelf
    bunk(s, 7.9, -8.8, PI / 2)
    with s.at(X, 0, 0, W_):   # local x = world z
        s.box(SKIN.k(0.85), -5.9, 0.6, 0, -4.1, 2.4, 0.55, 0.02, skip='z')
    with s.at(X - 0.55, 0, -5.0, W_):
        shelf(s, 0, 1.4, 1.3, 0.5)
        with s.detail(1): bottle(s, -0.5, 1.4, 0.2, '#4a3028', 0.24); can(s, -0.38, 1.4, 0.25, '#c8c8c8', 0.22)
        tag(s, 'MIRROR', 0, 2.15, 0, 0.3)
        s.lamp(0, 2.6, 0.8, KEY, 2.5, key=False)

    # ---------------- entrance
    with s.at(0, 0, Z0):
        s.rectframe(TRIM, 0, 1.5, 2.4, 3.0, 0.3, 0.18, bottom=False, bev=0.03)
        s.rectframe(DARK, 0, 1.5, 3.0, 3.3, 0.1, 0.08, bottom=False, bev=0.02)
        with s.detail(1): rivets(s, BOLT, rivrow((-1.35, 0.2), (-1.35, 3.15), 0.25) + rivrow((1.35, 0.2), (1.35, 3.15), 0.25) + rivrow((-1.1, 3.15), (1.1, 3.15), 0.25), 0.02, 0.18)
        for sx in (-1, 1):
            with s.at(sx * 4.6, 0, 0): bay(s, 4.6, 5)
            pilaster(s, sx * 2.1)
            if sx < 0: pilaster(s, sx * 7.1)
        # corridor beyond
        s.floor(DECK, -1.6, -5, 1.6, -0.4); s.ceil(DARK, -1.6, -5, 1.6, -0.4, 3.2)
        s.wallq(WALL2, -1.6, -0.4, -1.6, -5, 0, 3.2); s.wallq(WALL2, 1.6, -5, 1.6, -0.4, 0, 3.2); s.wallq(WALL2, -1.6, -5, 1.6, -5, 0, 3.2)
        for y in (1.6, 2.4): s.quad(lit('#dfe8ff', 3, 2), (-0.6, y, -4.98), (1.2, 0, 0), (0, 0.6, 0))
        s.wash((0, 2.2, -4.6), 1.2, 1.4, (0, 0, 1), '#dfe8ff', 8, key=False)
    for sx, nm in ((-1, 'l'), (1, 'r')):
        with s.prop_part('door', nm, cast=False):
            a, b = (-1.2, 0) if sx < 0 else (0, 1.2)
            s.box(Mat('moulded', '#85837e', r=0.45, y=0.7, z=0.6), a, 0, -0.62, b, 3.0, -0.5, 0.015)
            s.box(SKIN.k(0.85), a + 0.2, 0.4, -0.5, b - 0.2, 2.6, -0.48, 0.01, skip='z')
            with s.detail(1): rivets(s, BOLT, rivrow((a + 0.1, 0.2), (a + 0.1, 2.8), 0.2) + rivrow((b - 0.1, 0.2), (b - 0.1, 2.8), 0.2), 0.016, -0.5)

    # a pool of light on the lockers and the bunk
    s.key((4.5, 5.0, 1.0), (7.2, 1.2, 3.0), KEY, 9, 50, rad=0.4)
    s.key((4.5, 5.0, -6.0), (7.5, 1.0, -8.8), KEY, 7, 50, rad=0.4)
    s.key((0, 5.0, -6.5), (0, 1.5, -10.4), KEY, 8, 55, rad=0.4)
    # a notice beside the lockers and a rack of conduits
    with s.at(X, 0, 0.6, W_):
        s.box(DARK, -0.5, 1.1, 0, 0.5, 2.1, 0.12, 0.02, skip='z')
        s.panel(art.M('leds', e=2.0, mode='emit', y=2 / 255, z=1.0), 0, 1.8, 0.125, 0.8, 0.4)
        s.panel(art.M(art.drawn('v_keypad', keypad)), -0.2, 1.35, 0.125, 0.27, 0.36)
        s.panel(art.M(art.board('v_note', ['CREW ONLY', 'NO LOITERING', 'NEAR DOOM'], 192, 192, '#151515', '#d8c890', 'bold')), 0.2, 1.35, 0.125, 0.34, 0.34)
    with s.at(X, 0, 6.4, W_):
        s.pipes((-1.3, 1.2, 0.12), (1.3, 1.2, 0.12), 3, 0.05, [steel('#77756f'), enamel('#6a3a2a'), steel('#8a8880')], side=(0, 1, 0))
        s.box(SKIN.k(0.8), -0.4, 0.8, 0, 0.4, 2.0, 0.3, 0.03, skip='z'); s.panel(art.M('vent', '#8a8a8a'), 0, 1.6, 0.305, 0.5, 0.4)
        tag(s, 'COOLANT', 0, 1.15, 0.3, 0.4)

    # ---------------- wear
    for _ in range(14):
        x, z = R.uniform(-7.5, 7.5), R.uniform(-9.5, 7)
        if abs(x) > GX + 0.8 or z < G0 - 0.8 or z > G1 + 0.8: s.fdecal(R.choice(['stain', 'scorch', 'dirt']), x, z, R.uniform(0.8, 2.0), ry=R.uniform(0, 6), a=0.45)
    s.fdecal('scorch', 6.3, 3.0, 2.2, a=0.5); s.fdecal('oil', -5.5, 5.5, 1.6, a=0.5)

    # ---------------- live lamps for the cast
    for x, z in ((-3, -5), (3, -5), (-3, 3), (3, 3)): s.real(x, 4.2, z, '#fff0e4', 9, 14)
    s.real(0, 3.2, 10.3, '#fff0e4', 7, 8); s.real(-6, 2.6, -2, '#fff0dc', 5, 7); s.real(6.3, 2.8, -5, '#fff0e4', 5, 7)
