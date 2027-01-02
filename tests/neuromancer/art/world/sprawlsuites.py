# The six hotel rooms that share the suite layout.
import math, random
import numpy as np
from sprawlkit import *
from sprawlkit import LK, lc

# Fixed by the layout: bed block x -4.6..-2.3, z -1.5..0.8; table 1.5..2.7, 0.5..1.2; sofa 2.6..4.6, 2.6..3.6; bar 4.3..5, -2.5..-0.5.
BX, BZ = -3.75, -0.35
TX, TZ = 2.1, 0.85
SX, SZ = 3.6, 3.1
BARZ = -1.5


def room(s, floor, wall, ceil, h, pad=0.6, holes=(), **k):
    """Shell standing `pad` outside the walkable floor, leaving room for built-in furniture."""
    s.shell(floor, wall, ceil, h=h, pad=pad, holes=lambda w: list(holes) if w.faces(S_) else [], **k)
    s.X, s.Z = 5 + pad, 4 + pad
    return s.X, s.Z


def W(s, z=0.0): return s.at(-s.X, 0, z, E_)     # local +x runs north
def Ea(s, z=0.0): return s.at(s.X, 0, z, W_)     # local +x runs south
def So(s, x=0.0): return s.at(x, 0, s.Z, N_)     # local +x runs west
def No(s, x=0.0): return s.at(x, 0, -s.Z, S_)


def common(s, v, screen=('data2', '#60a0ff', 1.0), win=(0, 1.6, 7, 2.2), sw=(2.0, 1.33), body=None):
    s.screen(win[0], win[1], -4.25, win[2], win[3], 0, 'window')
    if v != 'ward':
        s.lift(-5.0, -1.4, -2.8, 0.7, 0.55); s.seat(-3.2, -0.3, 0.1)
        s.seat(4.05, 3.05, 0); s.seat(3.15, 3.05, 0)
    with s.at(-5.3, 0, 2.85, E_):
        s.callscreen(0, 1.55, sw[0], sw[1], 0, screen[0], screen[1], screen[2], body=body)
        if v == 'hyatt': s.spare('shuriken', 0, 1.55, 0.5)
    # backing between the screen and a deeper wall
    if s.X > 5.31: s.box(body or paint('#1c1a18', 0.5), -s.X, 1.55 - sw[1] / 2 - 0.05, 2.85 - sw[0] / 2 - 0.05, -5.3, 1.55 + sw[1] / 2 + 0.05, 2.85 + sw[0] / 2 + 0.05, 0.005)


def finish(s, h):
    s.vol = (-5.5, 0, -4.5, 5.5, h, 4.5)
    s.probe(0, 1.6, 0, (-s.X, 0, -s.Z, s.X, h, s.Z))
    s.cams(((1.5, 1.7, 3.8), (-0.5, 1.3, -4)), ((3, 1.6, -2.5), (-4, 1.0, 1)), ((-2, 1.6, -2.5), (4, 1.0, 2)))


def build(s):
    v = s.v or 'chiba'; s.R = s.rng = random.Random('suite' + v)
    globals()['_' + v](s)


# ================================================================== Freeside Intercontinental
def _freeside(s):
    H = 3.5; s.sound('room', 'free'); s.density = 14
    s.mood('clean', rim=['#ffd0a0', 0.14], vol=dict(d=0.006, sun=0.8, lights=0.3), fog=('#3a4a58', 0.004, 0.5),
           grade=dict(bloom=0.06, contrast=1.1, sat=1.08, shadows=[0.92, 0.98, 1.08], highs=[1.03, 1.0, 0.97], vig=0.4))
    s.xk = 0.95
    shellm = Mat('plaster', '#c4bcae'); wal = Mat('walnut', '#e0c0a0'); trav = Mat('travertine', '#e8dcc8'); br = brass('#b08a58', 0.32)
    teal = cloth('#2e5a5c', 'velvet')
    X, Z = room(s, Mat('ftiles', '#a89a88', r=0.45), shellm, shellm, H, 0.7, holes=[(0, 0, 9.6, 3.3)], depth=0.3)

    # ---- the glass cliff
    with No(s):
        fr = metal('#8a7458', 0.35)
        # raked mullions leaning out over the drop
        for x in (-4.8, -2.9, -1.0, 1.0, 2.9, 4.8):
            s.beam(fr, (x, 0, -0.1), (x, 3.3, -0.9), 0.07, 0.16, 0.01)
        s.beam(fr, (-4.8, 3.28, -0.9), (4.8, 3.28, -0.9), 0.12, 0.12); s.beam(fr, (-4.8, 0.03, -0.1), (4.8, 0.03, -0.1), 0.1, 0.06)
        s.ceil(shellm, -4.9, -1.0, 4.9, 0, 3.3)
        for sx in (-1, 1): two(s, shellm, cap([(0, 0), (1.0, 3.3), (0, 3.3)], 0), xf(sx * 4.8, 0, 0, PI / 2))
        for a, b in ((-4.8, -2.9), (-2.9, -1.0), (2.9, 4.8)):
            s.quad(glass('#b0c8d0', 0.05), (a, 0, -0.1), (b - a, 0, 0), (0, 3.3, -0.8))
        s.glazing(0, 0, 2.0, 3.3, 2, 1, fr, z=-0.12, t=0.04, bar=0.02)
        s.box(fr, 1.0, 2.5, -0.16, 2.9, 2.56, -0.08, 0.005); s.quad(glass('#b0c8d0', 0.05), (1.0, 2.55, -0.12), (1.9, 0, 0), (0, 0.75, 0))
        s.glazing(2.55, 0, 0.7, 2.5, 1, 1, fr, z=-0.2, t=0.04, pane=glass('#b0c8d0', 0.06))
        # balcony
        a = np.linspace(0, PI, 25); edge = [(5.4 * math.cos(t) * 1.0, -0.2 - 3.2 * math.sin(t) ** 0.6) for t in a]
        s.slab(Mat('hinoki', '#b09880'), [(5.6, 0.0)] + edge + [(-5.6, 0.0)], 0.3, y0=-0.32)
        P = [(p[0] * 0.97, 1.05, p[1] * 0.97) for p in edge]
        s.tube(br, P, 0.03, 8)
        G = np.array([[(p[0], yy, p[2]) for p in P] for yy in (0.05, 1.02)]); s.add(glass('#a8c8d0', 0.1), grid(G))
        s.put('lounger', -2.6, -0.02, -1.9, PI + 0.5); s.put('deckchair', 3.0, -0.02, -1.7, PI - 0.6); s.put('sp_chair_free', 0.3, -0.02, -2.5, 0.5)
        s.put('sp_drum', -1.5, -0.02, -2.2); s.put('wineglass', -1.5, 0.51, -2.2); s.put('bottle0', -1.4, 0.51, -2.25)
        for sx in (-1, 1):
            s.put('potpalm', sx * 4.3, 0, -1.2, sx, 1.15); s.put('bougain', sx * 3.6, -0.3, -2.9, sx * 2, 0.8)
        # neighbouring terraces stepping down the cliff
        s.lmk = 0.12
        for k in range(1, 4):
            for sx in (-1, 1):
                ox, oy, oz = sx * (11 + k * 3), -k * 3.6 + (1.5 if sx > 0 else -1), -k * 5 - 2
                s.box(shellm, ox - 5, oy - 0.5, oz - 4, ox + 5, oy, oz + 6, 0.1)
                s.box(shellm, ox - 5, oy + 3.0, oz - 3, ox + 5, oy + 3.5, oz + 6, 0.1)
                o = k * 7 + sx; s.panel(winmat('#ffd8a8', 1.2, 'hotel', 0.8, 0.3 * k), ox, oy + 1.5, oz - 0.5, 9, 3, 0, (o, o, o + 3, o + 1))
                s.put('bougain', ox - sx * 2, oy, oz - 3.2, k, 1.2, far=True)
                s.put('palmlet', ox, oy, oz - 2.5, k, 1.3, far=True)
        s.lmk = 1.0
        # the far slope
        s.daylight('clear', 1.1, sun=(-0.55, 0.42, -1), sc='#ffe2c4', si=9)
        outlook(s, 'sp_bgfree', 0, 6, 120, dist=70, e=1.3, curve=1.9)
        s.look(bg='#8aa8b8')
        for i, (mx, my, mz) in enumerate(((-12, -9, -30), (10, -11, -36), (0, -14, -45), (22, -10, -40))): mist(s, mx, my, mz, 40, 16, '#d0e4f0', 0.35)
        s.wash((0, 1.8, 0.6), 8, 2.6, (0, -0.15, 1), '#b8d4f4', 9, vol=0)
        s.gliders(5, 0, -3, -45, 22, 0.5, 0.9)
        sheers(s, -4.3, 1.3, 3.25, '#f4e6d0', 0.4, 0.2); sheers(s, 4.3, 1.3, 3.25, '#f4e6d0', 0.4, 0.2)

    # ---- shell: coved corners and sweeping ribs
    for sx in (-1, 1): roundcorner(s, shellm, sx * X, Z, -sx, -1, 1.3, H)
    for z in (-3.0, 1.75):
        rib_arch(s, wal, X - 0.12, H - 0.12, 1.3, z, 0.28, 0.3)
        rib_arch(s, br, X - 0.28, H - 0.28, 1.15, z, 0.04, 0.03)
    ceilring(s, shellm, 0.6, -0.65, H, 3.0, 1.8, 0.28, (-X, -2.9, X, 1.65), 2900, 2.0)
    # timber fins in the recess
    for i in range(15):
        x = -2.2 + i * 0.4; L_ = 3.4 * math.sqrt(max(0.1, 1 - ((x - 0.6) / 3.0) ** 4)); s.box(wal, x - 0.02, H - 0.2, -0.65 - L_ / 2, x + 0.02, H, -0.65 + L_ / 2, 0)
    s.box(shellm, -X, H - 0.3, 1.85, X, H, Z, 0, skip='Y'); s.box(shellm, -X, H - 0.3, -Z, X, H, -3.1, 0, skip='Y')
    globecluster(s, TX, 2.4, TZ - 0.2, H - 0.2, 9, 0.5, 2700, 3.0, 0.08, 0.4)
    s.put('sp_mobile', -1.0, H - 0.2, -1.4, 0.4, (0.9, 0.7, 0.9), anim=dict(spin=0.08), nocast=True, lit='p')

    # ---- floor
    ovalrug(s, 'sp_rug0', 1.9, 0.9, 5.2, 4.4, '#d8d0c8', 0.55, '#6a5040')
    inlay(s, br, [(-X + 0.6, -3.0), (X - 0.6, -3.0)], 0.04, loop=False); inlay(s, br, [(-X + 0.6, 1.75), (X - 0.6, 1.75)], 0.04, loop=False)

    # ---- sleeping alcove
    s.put('sp_bed_free', BX - 0.15, 0, BZ, E_)
    shade(s, BX - 0.15, BZ, 3.0, 3.0, 0.5)
    with W(s, BZ):
        s.box(wal, -1.95, 0, 0, 2.3, H, 0.5, 0.02, skip='z')
        with s.at(0, 0, 0.5):
            flutes(s, cloth('#b89c7c', 'boucle'), -1.5, 1.5, 0.3, 1.4, 0.1, 0, 8)
            s.box(br, -1.55, 1.4, 0, 1.55, 1.44, 0.12, 0.005)
            picture(s, 'sp_art0', 0, 2.15, 2.6, 1.1, light=2.0, frame=br)
            for sx in (-1, 1):
                s.box(paint('#2a2018'), sx * 1.72 - 0.3, 0.5, 0, sx * 1.72 + 0.3, 2.6, 0.01, 0)
                s.panel(art.lit('sp_onyx', 0.9, z=1.0), sx * 1.72, 1.55, 0.015, 0.5, 2.0, 0, (0.1 * (sx + 1), 0, 0.1 * (sx + 1) + 0.3, 1))
                s.rectframe(br, sx * 1.72, 1.55, 0.5, 2.0, 0.03, 0.05)
                s.wash((sx * 1.72, 1.5, 0.3), 0.5, 1.8, (0, 0, 1), 2400, 1.6, key=(sx > 0), vol=0)
                s.put('sp_drum', sx * 1.75, 0, 0.45)
        s.put('wineglass', -1.75, 0.53, 0.95); s.put('bookstack', 1.75, 0.53, 0.95, 0.3, 0.7)
    # canopy over the bed
    s.slab(wal, rrect(2.6, 3.4, 0.8, 6, -X + 1.3, BZ), 0.12, y0=2.95, bev=0.03)
    s.led((-X + 2.4, 2.93, BZ - 1.0), (-X + 2.4, 2.93, BZ + 1.0), 2700, 2.5, 0.03, i=1.2, d=(-0.3, -1, 0), key=False)

    # ---- lounge
    s.put('sp_pebble', TX, 0, TZ, 0.1); shade(s, TX, TZ, 1.6, 1.1, 0.45)
    s.put('deck', TX - 0.2, 0.52, TZ + 0.02, 0.3, 1.0); s.put('trodes', TX + 0.15, 0.52, TZ + 0.18, 1.0, lod=1)
    s.put('sp_flowers', TX + 0.35, 0.52, TZ - 0.12, 1, 0.9); s.put('tumbler', TX + 0.1, 0.52, TZ - 0.2); s.put('wineglass', TX - 0.5, 0.52, TZ - 0.1)
    s.put('sp_sofa_free', SX, 0, SZ, N_); shade(s, SX, SZ, 2.6, 1.4, 0.5)
    s.put('sp_arclamp', 5.2, 0, 3.9, -2.3, light=0.8)
    s.put('sp_drum', 2.25, 0, 3.9, 0, 0.9); s.put('vase3', 2.25, 0.48, 3.9)
    with So(s, SX):
        s.box(teal, -1.6, 0, 0, 1.6, 3.2, 0.25, 0.03, skip='z')
        with s.at(0, 0, 0.25):
            for i in range(8): s.add(teal, cushion(0.38, 0.08, 1.6, 0.4), xf(-1.4 + i * 0.4, 1.6, 0, rx=PI / 2))
            s.box(br, -1.6, 2.45, 0, 1.6, 2.49, 0.1, 0.005)
        graze(s, -1.4, 1.4, 3.1, 2800, 2.2, 0.7, n=3)
    s.box(wal, 2.0, 0, 3.75, 5.2, 0.75, Z, 0.03); s.put('vase3', 4.6, 0.75, 4.0, 0, 1.3); s.put('books0', 2.6, 0.75, 4.1, PI)

    # ---- bar and the hologram panel
    d = X - 4.35
    with Ea(s, BARZ):
        s.box(wal, -1.25, 0, 0, 1.25, H, 0.25, 0.02, skip='z')
        with s.at(0, 0, 0.25):
            s.panel(art.lit('sp_onyx', 0.8, z=1.0), 0, 1.85, 0.01, 2.1, 1.7)
            s.wash((0, 1.8, 0.35), 2, 1.4, (0, 0, 1), 2500, 2.0, vol=0)
            for sx in (-1, 1): s.box(wal, sx * 1.15 - 0.1, 0, 0, sx * 1.15 + 0.1, 3.0, 0.45, 0.02)
            s.box(wal, -1.25, 2.7, 0, 1.25, 3.0, 0.45, 0.02)
            for j, y in enumerate((1.45, 2.2)):
                glassshelf(s, -1.05, 1.05, y, 0.3, 2600, 0.3)
            bottles(s, -1.0, 0.1, 1.45, 0.16, 6, 1); s.row(['wineglass', 'wineglass', 'tumbler'], 0.2, 1.0, 1.45, 0.16, gap=(0.06, 0.1), lod=0)
            s.put('vase2', -0.7, 2.2, 0.16, 0, 0.9); s.put('sp_sculpture', 0.6, 2.2, 0.16, 0.5, 0.5); bottles(s, -0.4, 0.3, 2.2, 0.16, 4, 5)
        dd = d - 0.25
        with s.at(0, 0, 0.25):
            o = [(1.05, 0)] + [(0.75 + 0.3 * math.cos(t), dd - 0.3 + 0.3 * math.sin(t)) for t in np.linspace(0, PI / 2, 6)] + [(-0.75 - 0.3 * math.sin(t), dd - 0.3 + 0.3 * math.cos(t)) for t in np.linspace(0, PI / 2, 6)] + [(-1.05, 0)]
            s.slab(wal, o, 0.82, y0=0.12); s.slab(paint('#1a1410'), [(p[0] * 0.95, p[1] * 0.9) for p in o], 0.12)
            s.slab(trav, [(p[0] * 1.03, p[1] * 1.04) for p in o], 0.05, y0=0.94, bev=0.015)
            with s.at(0, 0, dd): flutes(s, wal, -0.75, 0.75, 0.14, 0.92, 0.035)
            s.led((-0.8, 0.1, dd - 0.08), (0.8, 0.1, dd - 0.08), 2600, 3, 0.02, i=0.5, d=(0, -1, 0.5), key=False)
            s.monitor('sp_roompanel', 0.45, 1.2, 0.54, 0.36, z=dd - 0.45, i=0.4, c='#80d0e0', bezel=0.02)
            s.box(br, 0.4, 0.99, dd - 0.47, 0.5, 1.05, dd - 0.42, 0.005)
            s.lathe(chrome('#d8d0c0', 0.2), -0.6, 0.99, dd - 0.35, [(0, 0), (0.09, 0), (0.12, 0.22), (0.11, 0.22)], 18); s.put('bottle0', -0.6, 1.08, dd - 0.35, 0, 1, rz=0.25)
            s.put('tumbler', -0.25, 0.99, dd - 0.25); s.put('tumbler', -0.12, 0.99, dd - 0.35)
    # telephone and Hosaka by the window
    s.put('sp_drum', -1.25, 0, -4.35); s.put('phone', -1.25, 0.53, -4.35, 0.4, 1.1, tint='#f0e8e0')
    s.tube(rubber('#d8d0c8'), spline([(-1.3, 0.55, -4.45), (-1.5, 0.3, -4.5), (-1.6, 0.01, -4.4), (-2.4, 0.01, -4.5)], 6), 0.006, 4)

    # ---- east wall: niches and shelving
    with Ea(s, 0.75):
        s.box(trav, -1.1, 0, 0, 0.85, 0.5, 0.6, 0.02, skip='z')
        for k, x in enumerate((-0.6, 0.35)):
            niche(s, shellm, x, 0.9, 0.7, 1.7, 0.4, back=Mat('plaster', '#6a8a84'), side=0.125, top=H, glowc=2800, i=1.5, arch=True)
        s.put('sp_sculpture', -0.6, 0.9, 0.2, 0.3, 1.2); s.put('vase3', 0.3, 0.9, 0.2, 0, 1.8); s.put('vase3', 0.55, 0.9, 0.25, 0, 0.7)
        s.put('bookstack', -0.7, 0.5, 0.5, 0.2, 0.8); s.put('vase2', 0.3, 0.5, 0.5, 1, 0.7)
    with Ea(s, -3.75):
        s.box(trav, -0.8, 0, 0, 0.8, 0.45, 0.7, 0.03); s.put('potpalm', 0, 0.45, 0.4, 1, 1.0); s.put('palmlet', 0.4, 0.45, 0.45, 2, 0.4)
        s.key((0, 0.6, 0.9), (0, 2.5, 0.2), 3000, 1.5, 60, key=False)
    with W(s, -3.7):
        s.box(trav, -0.9, 0, 0, 0.9, 0.42, 0.75, 0.03); s.add(cloth('#c8b498', 'boucle'), cushion(1.7, 0.1, 0.65, 0.2), T(0, 0.42, 0.4))
        s.put('hosaka', 0.45, 0.52, 0.35, -0.3, 0.8); s.put('sp_calfbag', -0.4, 0.52, 0.4, 0.2)
        picture(s, 'sp_art0', 0, 1.9, 1.0, 1.4, light=1.5, frame=br)

    # ---- south wall
    with So(s, 0):
        s.box(wal, -1.3, 0, 0, 1.3, 3.2, 0.3, 0.02, skip='z')
        with s.at(0, 0, 0.3):
            D = [(-0.65, 0), (0.65, 0), (0.65, 2.0)] + [(0.65 * math.cos(t), 2.0 + 0.5 * math.sin(t)) for t in np.linspace(0, PI, 13)][1:]
            s.ext(teal, D, 0.04, bev=0.01); s.tube(br, [(a, b, 0.03) for a, b in D[1:] + D[:1]], 0.03, 6)
            s.tube(br, [(a * 0.75, 0.3 + b * 0.78, 0.045) for a, b in D], 0.01, 4, loop=True)
            s.rod(br, (0.15, 0.8, 0.08), (0.15, 1.5, 0.08), 0.015)
            s.sign('335W', 0.98, 1.6, 0.14, fg='#f0d8a8', bg='#2a2018', f='tech', e=0.8, d=0.01); graze(s, -1, 1, 3.1, 2800, 2, 0.5, n=2)
    with So(s, -3.0):
        cabinet(s, -1.3, 1.3, 0.8, 0.6, wal, trav, 4, handle=br)
        s.add(mirror('#c8c0b0'), cap(circle(0.7, 40), 0.02), T(0, 1.9, 0)); s.torus(br, 0, 1.9, 0.03, 0.71, 0.025, 40, 6)
        s.torus(lampglow(lc(2700), 3), 0, 1.9, 0.01, 0.75, 0.015, 40, 4); s.lamp(0, 1.9, 0.4, 2700, 1.0, rad=0.5, key=False)
        s.put('sp_mushroom', -0.95, 0.8, 0.3, light=0.6); s.put('sp_flowers', 0.9, 0.8, 0.3); s.put('sp_brochures', 0.1, 0.8, 0.35)
    # screen wall
    with W(s, 2.85):
        s.box(wal, -1.3, 0, 0, 1.08, 3.2, 0.4, 0.01, skip='z'); cabinet(s, -1.2, 1.05, 0.6, 0.75, trav, wal, 3)
        s.put('vase2', 0.8, 0.6, 0.6); s.put('books1', -0.7, 0.6, 0.6)
    common(s, 'freeside', ('media10', '#e0b080', 0.6), body=wal)

    # ---- keys
    talkkey(s, 'window2', (-1.8, 2.6, 1.2), '#ffe0c0', 5, 50)
    talkkey(s, (3.6, 2.9), (-1.6, 2.8, -1.6), 3000, 5, 50, y=1.1)
    talkkey(s, 'a', (1.5, 2.9, -1.5), 3200, 4, 55)
    talkkey(s, 'b', (-1.8, 2.8, 0.8), '#ffe8d0', 4, 55)
    talkkey(s, 'onbed', (1.2, 2.6, -1.6), 2900, 4, 55, y=1.1)
    s.fill(0, 2.4, 1.5, '#ffd8b8', 0.6, 8)
    finish(s, H)


def tatami(s, x0, z0, x1, z1, nx, nz, c='#b8a878'):
    w, d = (x1 - x0) / nx, (z1 - z0) / nz
    for i in range(nx):
        for j in range(nz):
            a, b = x0 + i * w, z0 + j * d
            s.box(cloth(c, 'weave').k(0.92 + 0.08 * ((i + j) % 2)), a + 0.01, 0, b + 0.01, a + w - 0.01, 0.03, b + d - 0.01, 0.006, skip='y')
            for e in (b + 0.01, b + d - 0.05): s.floor(cloth('#2a2c28'), a + 0.01, e, a + w - 0.01, e + 0.04, 0.032)


def screenwall(s, mat, half=1.25, h=2.8):
    with W(s, 2.85): s.box(mat, -half, 0, 0, half, h, s.X - 5.3, 0.01, skip='z')


# ================================================================== Chiba Hilton
def _chiba(s):
    H = 3.0; s.sound('room', 'calm')
    s.mood('clean', rim=['#c8d8ff', 0.14], vol=dict(d=0.008, sun=1.0, lights=0.3), fog=('#20242c', 0.006, 0.5),
           grade=dict(contrast=1.1, sat=0.98, shadows=[0.9, 0.97, 1.1], highs=[1.05, 1.0, 0.94], vig=0.42))
    dk = wood('#3a2a1e'); mid = wood('#7a5a3c'); wall = Mat('plaster', '#a89c88'); ceil = Mat('hinoki', '#8a7058')
    X, Z = room(s, Mat('wfloor', '#8a6a50', r=0.4), wall, ceil, H, 0.6, holes=[(0.3, 0, 6.4, 2.6)], depth=0.25)
    with No(s, 0.3):
        fr = metal('#3a3a3c', 0.4)
        s.glazing(0, 0, 6.4, 2.6, 4, 1, fr, z=-0.15, t=0.05, bar=0.03); s.box(fr, -3.2, 2.15, -0.18, 3.2, 2.2, -0.12, 0)
        # narrow balcony
        s.box(Mat('concrete', '#8a8a88'), -4, -0.25, -1.6, 4, -0.03, -0.2, 0.01)
        s.railing(fr, [(-4, -1.5), (4, -1.5)], 1.05, 0, 1.6, bars=0.14, mid=0)
        s.daylight('overcast', 1.3, sun=(0.6, 0.3, -1), sc='#ffd8b0', si=7, tint='#c8d8f0')
        outlook(s, 'sp_bgchiba', 0, 2, 110, dist=50, e=1.5, curve=2.0); s.look(bg='#a0a8b0')
        s.wash((0, 1.4, 0.5), 6, 2.4, (0, -0.15, 1), '#c0d0f0', 8, vol=0)
        # shoji slid aside
        for sx in (-1, 1):
            shoji(s, sx * 3.0, 0.02, 1.1, 2.56, 0.12, dk, e=0.5, c='#e8e0d8', cols=4, rows=8)
            shoji(s, sx * 3.5, 0.02, 1.1, 2.56, 0.2, dk, e=0.25, c='#e8e0d8', cols=4, rows=8)
        s.box(dk, -4.2, 2.6, 0, 4.2, 2.72, 0.28, 0.008)
        for i in range(15): s.panel(art.M('sp_lattice', '#8a6a48'), -3.92 + i * 0.56, 2.86, 0.2, 0.56, 0.28, 0, (0, 0.3, 1, 0.55))
    # timber frame and ceiling
    s.beams(dk, -X, -Z, X, Z, H, 1.4, 0.12, 0.16, 'z'); s.beams(dk, -X, -Z, X, Z, H, 3.0, 0.2, 0.26, 'x')
    for x in (-X + 0.07, X - 0.07):
        for z in (-Z + 0.07, Z - 0.07): s.cb(dk, x, 0, z, 0.16, H, 0.16, 0.01)
    # tatami field
    tatami(s, -0.6, -1.6, 4.2, 2.4, 4, 2, '#8a8458')
    s.box(dk, -0.66, 0, -1.66, 4.26, 0.025, -1.6, 0); s.box(dk, -0.66, 0, 2.4, 4.26, 0.025, 2.46, 0); s.box(dk, -0.66, 0, -1.6, -0.6, 0.025, 2.4, 0); s.box(dk, 4.2, 0, -1.6, 4.26, 0.025, 2.4, 0)

    # bed on a platform
    s.box(dk, -X, 0, BZ - 1.9, -2.5, 0.1, BZ + 1.9, 0.01)
    s.put('bed2', -3.95, 0.0, BZ, E_, tint='#c8c0b0')
    with W(s, BZ):
        s.box(dk, -2.0, 0, 0, 2.0, H, 0.3, 0.01, skip='z')
        with s.at(0, 0, 0.3):
            for i in range(4): shoji(s, -1.35 + i * 0.9, 1.25, 0.88, 1.3, 0.03, dk, e=0.7, c='#ffc890', cols=3, rows=4)
            s.wash((0, 1.9, 0.4), 3.4, 1.2, (0, -0.2, 1), 2600, 3.0, vol=0)
            for sx in (-1, 1):
                s.put('nightstand', sx * 1.55, 0.1, 0.3); s.tablelamp(sx * 1.55, 0.65, 0.3, 2600, 0.8, base=ceramic('#30343a'), h=0.4, key=False)
    # low table, coffee
    s.put('sp_lowtable', TX, 0.03, TZ); s.put('sp_coffee', TX - 0.3, 0.44, TZ + 0.05, 0.4, 1.2)
    s.put('sp_redmug', TX + 0.1, 0.44, TZ - 0.15, 1, 1.2); s.put('sp_redmug', TX + 0.3, 0.44, TZ + 0.1, 2, 1.2); s.put('thermos', TX + 0.45, 0.44, TZ - 0.12)
    s.put('papers', TX, 0.44, TZ + 0.15, 0.5, 0.8)
    s.put('zabuton', TX, 0.03, TZ + 0.75, 0.1, tint='#3a4a6a'); s.put('zabuton', TX - 1.0, 0.03, TZ, 0.3, tint='#3a4a6a')
    # square paper pendant
    s.box(Mat('paper', '#ffd8a8', e=1.2, mode='emit', z=1.0), TX - 0.4, 2.5, TZ - 0.25, TX + 0.4, 2.72, TZ + 0.25, 0)
    for y in (2.5, 2.72): s.box(dk, TX - 0.42, y - 0.015, TZ - 0.27, TX + 0.42, y + 0.015, TZ + 0.27, 0)
    for o in (-0.3, 0.3): s.rod(rubber(), (TX + o, 2.72, TZ), (TX + o, H, TZ), 0.005, 4)
    s.lamp(TX, 2.35, TZ, 2700, 3.0, rad=0.3, vol=0.2)

    # sofa
    s.put('couch', SX, 0, SZ, N_, tint='#4a5260'); shade(s, SX, SZ, 2.5, 1.3)
    for o in (-0.55, 0.55): s.put('pillow1', SX + o, 0.55, SZ + 0.2, o, 0.85, rx=-1.1, tint='#a8483a')
    s.put('sp_andon', 4.95, 0, 3.9); s.put('sp_andon', 2.3, 0, 4.25, light=0.7)
    with So(s, SX):
        picture(s, 'sp_art1', 0, 1.75, 2.8, 1.4, frame=dk, light=2.0)
        for i in range(1, 4): s.box(dk, -1.4 + i * 0.7 - 0.008, 1.05, 0.03, -1.4 + i * 0.7 + 0.008, 2.45, 0.04, 0)

    # imitation rice paper wall with the coffee stain
    with Ea(s, 1.0):
        for i in range(3): shoji(s, -1.0 + i * 1.0, 0.1, 0.98, 2.4, 0.06, dk, e=0.45, c='#ffdcb0', cols=3, rows=7)
        s.decal('sp_coffee', 0.1, 1.35, 0.75, 1.25, z=0.085, a=1.0)
        s.wash((0, 1.4, 0.5), 3, 2, (0, 0, 1), 2800, 2.0, key=False)
        s.box(dk, -1.6, 2.5, 0, 1.6, 2.62, 0.14, 0.005)
    # bar
    with Ea(s, BARZ):
        d = X - 4.35
        cabinet(s, -1.0, 1.0, 0.95, d, dk, Mat('bmarble', mode='std'), 4, handle=brass())
        s.box(dk, -1.0, 0.95, 0, 1.0, 2.6, 0.1, 0.005); s.panel(art.lit('sp_washi', 0.5, '#ffc890', z=1.0), 0, 1.75, 0.105, 1.8, 1.4)
        for y in (1.4, 1.85): s.box(dk, -0.95, y - 0.03, 0.1, 0.95, y, 0.38, 0.005)
        bottles(s, -0.85, 0.85, 1.4, 0.25, 8, 3); s.row(['tumbler', 'cup', 'tumbler'], -0.8, 0.8, 1.85, 0.25, gap=(0.08, 0.15))
        s.box(dk, -1.05, 2.5, 0, 1.05, 2.6, 0.45, 0.005); s.lamp(0, 1.7, 0.7, 2600, 1.2, key=False, rad=0.3)
        s.put('bottle6', -0.5, 0.95, d - 0.3); s.put('tumbler', -0.2, 0.95, d - 0.25); s.put('teapot', 0.4, 0.95, d - 0.35, 0.5)
    # tokonoma
    with Ea(s, -3.6):
        niche(s, wall, 0, 0.25, 1.3, 2.2, 0.5, back=Mat('plaster', '#7a6a50'), side=0.2, top=H, glowc=2800, i=1.5)
        s.box(dk, -0.65, 0.25, 0, 0.65, 0.3, 0.5, 0.005); s.panel(art.M('sp_scroll'), 0, 1.5, 0.02, 0.5, 1.25)
        s.put('sp_ikebana', 0.25, 0.3, 0.28, 0.5, 0.9)
    with W(s, -3.5):
        s.put('sp_luggage', 0.2, 0, 0.4); s.put('plant', -0.6, 0, 0.4, 1, 1.1)
        s.pic('art6', 0, 1.75, 1.1, frame='wood', light=1.2)
    # entrance
    with So(s, 0):
        s.box(dk, -1.2, 0, 0, 1.2, H, 0.3, 0.01, skip='z')
        with s.at(0, 0, 0.3): s.door(0, 1.1, 2.2, mid, dk, 'slide', light='#40ff80')
    with So(s, -3.0):
        for i in range(4):
            x = -1.5 + i
            s.box(mid, x - 0.49, 0.05, 0, x + 0.49, 2.5, 0.4 + (i % 2) * 0.03, 0.006, skip='z'); s.cyl(dk, x + (0.38 if i % 2 else -0.38), 1.1, 0.4 + (i % 2) * 0.03, 0.04, 0.005, 12, axis='z')
        s.box(dk, -2.05, 2.5, 0, 2.05, 2.62, 0.48, 0.005)
    screenwall(s, dk, h=H)
    with W(s, 2.85): cabinet(s, -1.2, 1.2, 0.55, 0.7, dk, mid, 3); s.put('vase2', 0.9, 0.55, 0.58)
    common(s, 'chiba', ('data2', '#60a0ff', 0.6), body=dk)

    talkkey(s, 'window', (1.8, 2.5, 1.4), 3400, 5, 50)
    talkkey(s, 'table', (-1.6, 2.6, -1.0), '#d0e0ff', 4, 50)
    talkkey(s, 'onbed', (1.0, 2.6, -1.6), 3000, 4, 55, y=1.1)
    s.fill(0, 2.3, 1.0, '#c8d0e0', 0.5, 8)
    finish(s, H)


# ================================================================== Hyatt
def _hyatt(s):
    H = 3.3; s.sound('room', 'sad')
    s.mood('clean', refl=0, reflK=0.22, rim=['#7090ff', 0.2], vol=dict(d=0.008, lights=0.25), fog=('#0a0e18', 0.008, 0.5),
           grade=dict(contrast=1.12, sat=0.95, shadows=[0.88, 0.96, 1.15], highs=[1.06, 1.0, 0.92], vig=0.48))
    s.xk = 0.95
    pine = Mat('hinoki', '#c8a880', r=0.3, mode='floor'); blk = Mat('plain', '#08080a', 0.32); dk = wood('#241c18'); wall = Mat('plaster', '#6e6a66')
    X, Z = room(s, pine, wall, Mat('plaster', '#3a3836'), H, 0.6, holes=[(0, 0.15, 8.0, 2.9)], depth=0.3)
    with No(s):
        s.glazing(0, 0.15, 8.0, 2.9, 5, 1, iron('#18181a'), z=-0.2, bar=0.025)
        s.daylight('overcast', 0.25, tint='#6080ff')
        outlook(s, 'bg_night', 0, 3, 130, dist=45, e=1.8, curve=2.2); s.look(bg='#080a14')
        s.wash((0, 1.6, 0.5), 8, 2.6, (0, -0.2, 1), '#6888d8', 5, vol=0.3)
        s.key((-3, 3.5, -3), (1, 0, 3), '#6888e0', 7, 60, vol=0.4, key=False)
        # paper screens in staggered ranks
        for i, (x, z) in enumerate(((-3.5, 0.15), (-2.75, 0.22), (3.5, 0.15), (2.9, 0.22))):
            shoji(s, x, 0.02, 1.0, 2.9, z, dk, e=0.12, c='#8098e0', cols=3, rows=9)
        s.box(dk, -4.3, 2.95, 0, 4.3, 3.05, 0.4, 0.005)
    # slatted ceiling
    for i in range(40):
        x = -X + 0.2 + i * (2 * X - 0.4) / 39; s.box(dk, x - 0.03, H - 0.18, -Z, x + 0.03, H, Z, 0, skip='YzZ')
    s.box(dk, -X, H - 0.3, 1.5, X, H - 0.18, 1.7, 0.005)

    # vast black bed on a dais, black futons
    s.box(dk, -X, 0, BZ - 1.6, -2.35, 0.08, BZ + 1.6, 0.01)
    s.led((-2.36, 0.03, BZ - 1.5), (-2.36, 0.03, BZ + 1.5), 2200, 2, 0.015, i=0.4, d=(1, -0.3, 0), key=False)
    s.put('sp_bed_hyatt', BX - 0.2, 0, BZ, E_)
    with W(s, BZ):
        s.box(blk, -2.2, 0, 0, 2.2, H, 0.45, 0.01, skip='z')
        with s.at(0, 0, 0.45):
            picture(s, 'sp_art3', 0, 2.0, 1.5, 1.5, frame=dk, light=1.6, c=3000)
            for sx in (-1, 1):
                slatwall(s, wood('#6a4a30'), sx * 1.5 - 0.55, sx * 1.5 + 0.55, 0.2, 3.0, 0.04, 0.05, 0.05, back=lampglow(lc(2300), 0.5))
                s.wash((sx * 1.5, 1.5, 0.3), 1, 2.4, (0, 0, 1), 2300, 2.4, key=False)
                s.box(blk, sx * 1.6 - 0.3, 0.4, 0, sx * 1.6 + 0.3, 0.48, 0.45, 0.01)
    s.put('sp_calfbag', -4.6, 0.08, BZ + 1.4, 0.3); s.put('sp_calfbag', -2.75, 0.08, BZ + 1.4, 0.4, 0.9); s.put('suitcase', -4.9, 0, -3.2, 1.4)
    s.put('sp_heap0', -1.6, 0, 1.9, 1, 0.8, tint='#303038')

    # low black table and sofa
    s.rug('sp_rug3', 2.2, 1.0, 4.4, 4.0, c='#ffffff')
    s.pendant(TX, 2.75, TZ, H - 0.18, 2400, 3.0, 0.2, kind='paper', e=2.5, vol=0.2)
    s.cb(blk, TX, 0.36, TZ, 1.3, 0.06, 0.75, 0.01); s.cb(blk, TX, 0, TZ, 0.9, 0.36, 0.4, 0.01)
    s.put('deck', TX - 0.25, 0.42, TZ, 0.2); s.put('tumbler', TX + 0.3, 0.42, TZ - 0.1); s.put('bottle6', TX + 0.42, 0.42, TZ + 0.1)
    s.put('couch', SX, 0, SZ, N_, tint='#4a4c54'); s.put('sp_andon', 4.95, 0, 3.9, light=1.0)
    with So(s, SX):
        for i in range(3): shoji(s, -1.1 + i * 1.1, 0.9, 1.05, 1.9, 0.1, dk, e=0.22, c='#ffb878', cols=4, rows=6)
        s.wash((0, 1.8, 0.5), 3, 1.6, (0, -0.2, 1), 2400, 1.5, key=False)
    # black lacquer bar cabinet
    with Ea(s, BARZ):
        d = X - 4.35
        cabinet(s, -1.0, 1.0, 0.98, d, blk, blk, 3, handle=brass('#a08050'))
        s.box(blk, -1.0, 0.98, 0, 1.0, 2.7, 0.12, 0.01)
        for sx in (-1, 1): s.box(blk, sx * 0.97 - 0.03, 0.98, 0, sx * 0.97 + 0.03, 2.7, 0.5, 0.005)
        s.box(blk, -1.0, 2.64, 0, 1.0, 2.7, 0.5, 0.005)
        s.quad(mirror('#6a6a70'), (-0.94, 1.0, 0.125), (1.88, 0, 0), (0, 1.62, 0))
        with s.at(0, 0, 0.12):
            for j, y in enumerate((1.5, 2.0)): glassshelf(s, -0.93, 0.93, y, 0.3, 2400, 0.5); bottles(s, -0.85, 0.85, y, 0.16, 7, j + 7)
        s.led((-0.9, 2.62, 0.45), (0.9, 2.62, 0.45), 2400, 3, 0.02, i=1.5, d=(0, -1, 0.2))
        s.add(art.M('sp_note'), quad((-0.1, 0, 0.13), (0.2, 0, 0), (0, 0, -0.26), uv=(0, 0, 1, 1)), xf(0.1, 0.985, d - 0.25, 0.2))
        s.put('shuriken', 0.12, 1.0, d - 0.25, 0.3, 1.2, rx=-PI / 2)
        s.cb(glass('#c0d8ff', 0.35), -0.4, 0.98, d - 0.4, 0.1, 0.24, 0.06, 0.01); s.cyl(chrome(), -0.4, 1.22, d - 0.4, 0.018, 0.05, 10)
    # folded screens and a stone garden strip
    with Ea(s, 1.2):
        s.box(dk, -1.3, 0, 0, 1.3, 0.12, 0.6, 0.01); s.floor(Mat('gravel', '#8a8a88'), -1.25, 0.05, 1.25, 0.55, 0.125)
        s.put('sp_ikebana', -0.5, 0.12, 0.3, 0.3, 1.6); s.put('sp_andon', 0.8, 0.12, 0.3, light=0.8)
        s.panel(art.M('sp_scroll', '#a0a0a0'), 0.1, 1.9, 0.02, 0.55, 1.4)
        s.key((0.1, 3.0, 0.8), (0.1, 1.8, 0), 3000, 1.5, 50, key=False)
    for i in range(4):
        with s.at(4.6 + (i % 2) * 0.25 - 0.1 * (i % 2), 0, -4.2 + i * 0.38 + 0.2, W_ + (0.6 if i % 2 else -0.6)):
            shoji(s, 0, 0.02, 0.5, 1.9, 0, dk, paper='#b8b0a0', cols=2, rows=6); s.panel(art.M('sp_washi', '#b8b0a0'), 0, 0.97, -0.005, 0.5, 1.9, PI)
    with W(s, -3.5):
        s.put('sp_bench', 0, 0, 0.4, tint='#605850'); s.put('sp_clothes', 0, 0.44, 0.4, 0, 0.9)
    with So(s, 0):
        s.box(blk, -1.1, 0, 0, 1.1, H, 0.3, 0.01, skip='z')
        with s.at(0, 0, 0.3): s.door(0, 1.2, 2.4, dk, blk, 'slide', light='#ff4020')
    with So(s, -3.0):
        cabinet(s, -1.2, 1.2, 0.7, 0.5, blk, blk, 4); s.put('vase3', -0.7, 0.7, 0.25, 0, 1.2)
        s.key((0, 3.0, 0.8), (0, 1.0, 0.2), 2800, 2, 60, key=False)
    # the enormous wall screen
    with W(s, 2.85): s.box(blk, -1.6, 0, 0, 1.25, H, 0.3, 0.01, skip='z')
    common(s, 'hyatt', ('data4', '#5080ff', 2.2), sw=(2.3, 1.5), body=blk)
    talkkey(s, 'bar', (-1.2, 2.8, 1.4), 2800, 4, 50)
    talkkey(s, 'window', (1.8, 2.8, 1.2), '#7898ff', 5, 50)
    talkkey(s, 'screen', (1.0, 2.8, -1.5), '#7898ff', 4, 50)
    s.fill(0, 2.5, 0.5, '#5870c0', 0.5, 8)
    finish(s, H)


# ================================================================== Istanbul Hilton
def _istanbul(s):
    H = 3.4; s.sound('room', 'istanbul')
    s.mood('room', grime=0.12, wear=0.3, rim=['#ffc890', 0.14], vol=dict(d=0.008, lights=0.3), fog=('#1a1c22', 0.006, 0.5),
           grade=dict(contrast=1.1, sat=1.05, shadows=[0.9, 0.97, 1.1], highs=[1.07, 1.0, 0.9], vig=0.45))
    s.xk = 0.9
    wd = Mat('dwood'); wall = cloth('#8a6a58', 'damask'); cream = Mat('plaster', '#c8b8a0'); gd = gold('#b08a48', 0.35)
    holes = [(x, 0.4, 2.0, 2.55) for x in (-2.8, 0, 2.8)]
    X, Z = room(s, Mat('parquet', '#8a7060', r=0.4), wall, cream, H, 0.6, holes=holes, depth=0.4, wains=(Mat('dpanels'), 0.9), skirt='skirt2', crown='crown2', trimc=wd)
    with No(s):
        for x, y0, w, h in holes:
            # pointed arch filling the head of each opening
            r = w / 2; sp = y0 + h - 1.0
            L_ = [(x - r * math.cos(t), sp + 0.98 * math.sin(t) ** 0.75) for t in np.linspace(0, PI / 2, 10)]
            Rr = [(2 * x - a, b) for a, b in L_]
            s.ext(cream, L_ + [(x, y0 + h + 0.01), (x - r - 0.01, y0 + h + 0.01)], 0.42, z=-0.4)
            s.ext(cream, Rr + [(x, y0 + h + 0.01), (x + r + 0.01, y0 + h + 0.01)], 0.42, z=-0.4)
            s.tube(gd, [(x - r, y0, 0.03)] + [(a, b, 0.03) for a, b in L_] + [(a, b, 0.03) for a, b in Rr[::-1]] + [(x + r, y0, 0.03)], 0.03, 6)
            s.box(wd, x - 0.025, y0, -0.25, x + 0.025, y0 + h, -0.2, 0); s.box(wd, x - r, sp - 0.03, -0.25, x + r, sp + 0.03, -0.2, 0); s.box(wd, x - r, 1.2, -0.25, x + r, 1.24, -0.2, 0)
            s.quad(glass('#a0b0c0', 0.08), (x - r, y0, -0.22), (w, 0, 0), (0, h, 0))
            s.panel(art.M('sp_rain', '#b0c0d8', e=0.5, mode='add', z=1.0), x, y0 + h / 2, -0.21, w, h)
            s.box(cream, x - r - 0.1, y0 - 0.06, -0.2, x + r + 0.1, y0, 0.1, 0.01)
            s.wash((x, 1.6, 0.5), w, h, (0, -0.2, 1), '#a8bce0', 3.5, vol=0.2)
        for x in (-4.25, -1.4, 1.4, 4.25):
            s.curtain(cloth('#6a1c1c', 'velvet'), x, 0.7, H - 0.35, 0.02, 0.16, depth=0.07)
            s.torus(gd, x, 1.1, 0.16, 0.2, 0.015, 12, 4)
        s.box(wd, -4.7, H - 0.4, 0, 4.7, H - 0.15, 0.3, 0.02); s.box(gd, -4.7, H - 0.42, 0.28, 4.7, H - 0.38, 0.32, 0)
        s.daylight('overcast', 1.0, tint='#b0c0e0')
        outlook(s, 'sp_bgist', 0, 4.5, 40, dist=18, e=1.5, curve=1.8); s.look(bg='#707880')
    # coffered timber ceiling with a painted centre
    s.coffers(wd, -X, -Z, X, Z, H, 1.6, 0.14, 0.16)
    s.cyl(wd, 0.8, H - 0.2, 0.3, 1.1, 0.2, 8)
    m = disc(0.95, 32).flip(); m.UV = np.c_[m.P[:, 0] / 1.9 + 0.5, m.P[:, 2] / 1.9 + 0.5]; s.add(art.M('sp_art2', '#706860'), m, T(0.8, H - 0.205, 0.3))
    s.torus(gd, 0.8, H - 0.21, 0.3, 0.97, 0.03, 40, 6)
    s.put('lampcluster', 0.8, H - 0.2, 0.3, 0.3, 0.75, nocast=True, lit='p'); s.lamp(0.8, 2.3, 0.3, 2500, 3.5, rad=0.4, vol=0.2)
    for x in (-1.4, 1.4): s.put('mlamp1', x, H - 0.4, -Z + 0.7, 0, 0.7, nocast=True); s.lamp(x, 2.3, -Z + 0.7, 2300, 0.8, key=False)

    s.rug('sp_rug2', 1.6, 0.8, 4.6, 4.2, c='#a89888')
    # bed under a canopy
    s.put('bed2', -3.95, 0, BZ, E_, tint='#e8d0b0'); shade(s, -3.95, BZ, 2.9, 2.9)
    with W(s, BZ):
        s.box(wd, -2.0, 0, 0, 2.0, H, 0.4, 0.01, skip='z')
        with s.at(0, 0, 0.4):
            s.panel(art.M('sp_art2', '#c8c0b8'), 0, 1.95, 0.01, 1.5, 1.5); s.mouldframe(gd, 0, 1.95, 1.5, 1.5, 0.1)
            for sx in (-1, 1):
                s.panel(art.M('sp_mashrabiya'), sx * 1.45, 1.9, 0.06, 0.8, 1.6, 0, (0, 0, 0.5, 1)); s.quad(lampglow(lc(2200), 0.7), (sx * 1.45 - 0.4, 1.1, 0.01), (0.8, 0, 0), (0, 1.6, 0))
                s.rectframe(wd, sx * 1.45, 1.9, 0.8, 1.6, 0.05, 0.08)
                s.put('nstand', sx * 1.55, 0, 0.3); s.tablelamp(sx * 1.55, 0.7, 0.3, 2500, 1.2, base=brass(), h=0.45)
    s.box(wd, -X, 2.85, BZ - 1.5, -2.6, 3.0, BZ + 1.5, 0.02)
    for sz in (-1, 1):
        s.cyl(wd, -2.7, 0, BZ + sz * 1.4, 0.05, 2.85, 12); s.cyl(gd, -2.7, 1.0, BZ + sz * 1.4, 0.065, 0.08, 12)
        with s.at(-2.75, 0, BZ + sz * 1.3, E_): s.curtain(cloth('#7a2020', 'velvet'), 0, 0.4, 2.85, 0, 0, depth=0.08, two=True)
        with s.at(-3.9, 0, BZ + sz * 1.5): s.curtain(cloth('#7a2020', 'velvet'), 0, 2.6, 0.35, 2.52, 0, depth=0.03, two=True)
    with s.at(-2.58, 0, BZ, E_): s.curtain(cloth('#7a2020', 'velvet'), 0, 3.0, 0.35, 2.52, 0, depth=0.03, two=True)

    # coffee tray and brochures
    s.put('sp_traytable', TX, 0, TZ, 0.3, (1.15, 1, 1.0)); s.put('sp_teaset', TX - 0.08, 0.565, TZ, 0.2, 1.15); s.put('sp_brochures', TX + 0.25, 0.565, TZ + 0.12, 1.0, 0.8)
    s.put('sp_divan', SX, 0, SZ, N_); shade(s, SX, SZ, 2.6, 1.4)
    with So(s, SX):
        s.banner('rug1', 0, 2.9, 2.4, 1.8, 0.05, c='#c0b0a0'); graze(s, -1, 1, 3.1, 2700, 2.5, 0.7, n=2)
    s.put('floorlamp', 5.0, 0, 4.0, light=0.8)
    # bar
    with Ea(s, BARZ):
        d = X - 4.35
        s.counter(-1.0, 1.0, d, 0.98, wd, Mat('marble', mode='std'), z=d, kind='panel', rail=False, over=0.03)
        niche(s, wd, 0, 1.0, 1.7, 1.9, 0.4, back=art.M('sp_art2', '#807870'), side=0.15, top=3.1, glowc=2500, i=1.5, arch=True)
        for j, y in enumerate((1.45, 1.9)): glassshelf(s, -0.84, 0.84, y, 0.3, 2400, 0.3); bottles(s, -0.75, 0.75, y, 0.16, 7, j)
        s.put('teapot', -0.4, 0.98, d - 0.3, 0.4); s.put('tumbler', 0.3, 0.98, d - 0.25); s.put('bpot', 0.65, 0.98, d - 0.4, 0, 0.8)
    with Ea(s, 1.1):
        s.pic('art10', 0, 1.95, 1.4, w=1.8, light=1.8); cabinet(s, -0.9, 0.9, 0.85, 0.45, wd, None, 3, handle=gd, kind='drawer')
        s.put('bvase', -0.5, 0.85, 0.22, 0, 0.8); s.put('phone', 0.4, 0.85, 0.25, -0.3)
    with Ea(s, -3.7): s.put('potpalm', 0, 0, 0.5, 1, 1.0)
    with W(s, -3.5):
        s.against('gcommode', 0); s.put('mirror', 0, 2.0, 0.02, 0, 1.4)
    with So(s, 0):
        s.box(wd, -1.1, 0, 0, 1.1, H, 0.3, 0.01, skip='z')
        with s.at(0, 0, 0.3): s.door(0, 1.3, 2.3, wood('#5a3a24'), wd, 'panel', double=True); s.box(gd, -0.9, 2.45, 0, 0.9, 2.55, 0.12, 0.01)
        for sx in (-1, 1): s.sconce(sx * 1.5, 2.0, 2600, 1.2)
    with So(s, -3.2):
        s.against('dresser', 0); s.put('avase', -0.3, 0.9, 0.28); s.pic('art11', 0, 2.0, 1.2, light=1.2)
    screenwall(s, wd, h=H)
    with W(s, 2.85): cabinet(s, -1.2, 1.2, 0.6, 0.7, wd, None, 3, handle=gd)
    common(s, 'istanbul', ('data2', '#60a0ff', 0.5), body=wd)
    talkkey(s, 'window', (1.6, 2.8, 1.5), 3000, 5, 50)
    talkkey(s, 'b', (-1.8, 2.8, 0.6), 3000, 5, 50)
    talkkey(s, 'c', (1.2, 2.8, -1.6), 3000, 5, 50)
    talkkey(s, 'a', (-0.5, 2.8, -2.0), '#b0c4f0', 4, 50)
    talkkey(s, 'onbed', (1.0, 2.6, 1.8), 2800, 3, 55, y=1.0)
    s.fill(0, 2.5, 1.0, '#c0c8e0', 0.5, 8)
    finish(s, H)


# ================================================================== Cath and Bruce
def _cath(s):
    H = 2.9; s.sound('room', 'calm'); R = s.R
    s.mood('room', grime=0.15, wear=0.3, rim=['#ff70c8', 0.2], vol=dict(d=0.01, lights=0.3), fog=('#1a0c20', 0.008, 0.5),
           grade=dict(contrast=1.1, sat=1.12, bloom=0.08, shadows=[1.0, 0.92, 1.12], vig=0.45))
    s.xk = 0.8
    wall = Mat('plaster', '#5c6070'); wh = paint('#d8d0d8', 0.35); pk = paint('#d8407a', 0.35); tl = paint('#20a0a8', 0.35)
    X, Z = room(s, Mat('carpet', '#3c3c48'), wall, Mat('plaster', '#8a8090'), H, 0.5, holes=[(0, 0.2, 8.4, 2.4)], depth=0.2)
    with No(s):
        s.glazing(0, 0.2, 8.4, 2.4, 5, 1, chrome(r=0.3), z=-0.12)
        s.daylight('overcast', 0.6, tint='#c0a0ff')
        outlook(s, 'sp_bgfree', 0, 2, 110, dist=60, e=0.8, c='#c0a0d0', curve=2.0); s.look(bg='#403050')
        # five huge transparencies taped across the glass
        for i in range(5):
            x = -3.36 + i * 1.68; n = f'sp_ciba{[4, 1, 0, 2, 3][i]}'
            with s.at(x, 1.45 + (i % 2) * 0.05, -0.05, rz=(i - 2) * 0.012):
                s.panel(art.lit(n, 0.9, z=1.0), 0, 0, 0, 1.45, 2.17)
                for a in (-1, 1):
                    for b in (-1, 1):
                        with s.at(a * 0.7, b * 1.06, 0.005, rz=a * b * 0.7): s.panel(paint('#d8d0b0', 0.6), 0, 0, 0, 0.16, 0.05)
            s.wash((x, 1.4, 0.4), 1.4, 2.0, (0, 0, 1), ['#ff90c8', '#ffc8b0', '#ff90c8', '#ff8098', '#a0c0ff'][i], 1.3, key=(i in (1, 3)), vol=0.3)
        s.led((-5, H - 0.06, 0.1), (5, H - 0.06, 0.1), '#ff40b0', 3, 0.03, i=0.8, d=(0, -1, 0.6), key=False)
    s.stringlights((-5, 2.75, -3.5), (5, 2.75, 1.5), 34, 0.45, '#ffc0a0', 0.8); s.stringlights((-5, 2.75, 1.0), (5, 2.75, -3.0), 34, 0.4, '#80e0ff', 0.6)
    s.rug('sp_rug1', 1.5, 0.8, 4.2, 3.8, ry=0.08, c='#b0a0b0')
    # unmade bed
    s.put('bed', -3.95, 0, BZ, E_, tint='#c8a0c0'); s.put('sp_heap1', -3.6, 0.56, BZ + 0.3, 1, 1.0, tint='#40b0c0'); s.put('sp_heap0', -2.0, 0, 1.4, 2, 1.0, tint='#f0c040')
    with W(s, BZ):
        s.box(tl, -2.0, 0, 0, 2.0, 1.3, 0.25, 0.02, skip='z')
        s.neon('TALLY', '#ff50c0', 0, 2.15, 0.6, f='script', i=1.5, plate=False)
        for sx in (-1, 1): s.put('nightstand', sx * 1.55, 0, 0.5); s.put('sp_mushroom', sx * 1.55, 0.55, 0.5, light=0.7, lc='#ff90c0')
        s.poster('star4', -1.6, 2.0, 0.9, tilt=0.06); s.poster('poster10', 1.6, 2.0, 0.9, tilt=-0.05)
    # cluttered table
    s.cyl(wh, TX, 0.5, TZ, 0.6, 0.05, 28, bev=0.015); s.lathe(pk, TX, 0, TZ, [(0.35, 0), (0.1, 0.15), (0.08, 0.4), (0.3, 0.5)], 20)
    s.clutter(TX, 0.55, TZ, 0.35, 0.35, ['can', 'bottle4', 'bottle8', 'tumbler', 'cassette', 'can'], 8)
    s.put('couch', SX, 0, SZ, N_, tint='#30a8a8'); s.put('sp_heap1', SX + 0.4, 0.45, SZ, 0.5, 0.9, tint='#ff60a0')
    for o in (-0.6, 0.1): s.put('pillow1', SX + o, 0.55, SZ + 0.2, o, 0.9, rx=-1.1, tint='#ffc030')
    s.put('sp_beanbag', 2.0, 0, 3.9, 0.5, tint='#ff8030'); s.put('sp_beanbag', -4.9, 0, -3.9, 2, tint='#a050e0')
    # bar turned dumping ground
    with Ea(s, BARZ):
        d = X - 4.35; cabinet(s, -1.0, 1.0, 0.95, d, wh, pk, 4, handle=chrome())
        bottles(s, -0.9, 0.2, 0.95, 0.3, 7, 4); s.put('boombox', 0.55, 0.95, 0.4, -0.2)
        s.wallshelf(0, 1.7, 1.9, 0.28, wh, ['bottle3', 'bottle7', 'tumbler', 'can', 'cassette', 'bookstack'], gap=(0.05, 0.15))
        s.led((-0.9, 1.66, 0.2), (0.9, 1.66, 0.2), '#40e0ff', 3, 0.015, i=1.0, d=(0, -1, 0.3), key=False)
    with Ea(s, 1.1):
        s.put('sp_board', -0.6, 0, 0.25); s.put('sp_board', 0.1, 0, 0.3, 0.1, 0.9, tint='#ffa0ff')
        s.poster('star3', 1.0, 1.7, 1.2, tilt=0.04); s.poster('poster6', -1.5, 1.9, 0.8, tilt=0.05)
    with Ea(s, -3.6): s.put('potpalm', 0, 0, 0.5, 2, 1.0)
    with W(s, -3.0):
        # open clothes rail
        s.pipe(chrome(r=0.2), [(-0.8, 0, 0.35), (-0.8, 1.7, 0.35), (0.8, 1.7, 0.35), (0.8, 0, 0.35)], 0.015)
        for i in range(11):
            c = R.choice(['#ff4080', '#20c0c0', '#f0f0f0', '#ffc020', '#8040c0', '#202028', '#ff7030']); L_ = R.uniform(0.6, 1.1)
            s.add(cloth(c, 'satin' if i % 2 else 'fabric'), superellipsoid(0.07, L_, 0.45, 0.4, n=8, m=8), xf(-0.65 + i * 0.13, 1.62 - L_ / 2, 0.35, R.uniform(-0.2, 0.2)))
        s.put('duffel', 0.2, 0, 0.4, 0.2)
    for (n, x, z, r) in (('shopbag', -2.5, -4.2, 0.3), ('shopbag', -2.1, -4.25, 1.0), ('suitcase', 3.2, -4.25, 0.1), ('shopbag', 3.9, -4.2, 2.0), ('duffel', -4.0, -4.2, 0.4)): s.put(n, x, 0, z, r)
    with So(s, 0):
        s.box(wh, -0.9, 0, 0, 0.9, H, 0.2, 0.01, skip='z')
        with s.at(0, 0, 0.2): s.door(0, 1.1, 2.2, wh, pk, 'slide', light='#40ff80')
    with So(s, -3.0):
        s.against('dresser', 0, tint='#ff90c0'); s.put('crt1', -0.2, 0.9, 0.28, 0.2); s.poster('star2', 1.3, 1.7, 1.3, tilt=-0.03)
    with So(s, SX):
        for i in range(3): s.poster(['star1', 'poster11', 'star5'][i], -1.1 + i * 1.1, 1.85 + (i % 2) * 0.1, 1.2, tilt=(i - 1) * 0.04)
    screenwall(s, wh, h=H)
    with W(s, 2.85): cabinet(s, -1.2, 1.2, 0.6, 0.6, tl, wh, 3)
    common(s, 'cath', ('media4', '#ff60c0', 1.2), body=wh)
    s.pendant(TX, 2.35, TZ, H, '#ffd0c0', 2.0, 0.2, kind='paper', e=3, near=0.8, vol=0.2)
    s.led((-5, H - 0.06, Z - 0.1), (5, H - 0.06, Z - 0.1), '#40c8ff', 3, 0.03, i=1.2, d=(0, -1, -0.6), key=False)
    s.put('sp_heap0', 0.6, 0.012, 2.6, 3, 0.9, tint='#e0e0e0'); s.put('sp_heap1', 3.9, 0.012, -0.2, 1, 0.8, tint='#3050c0'); s.put('pillow1', 0.9, 0.012, -0.6, 1, tint='#ff4080')
    s.litter(-2, -3.5, 4, 3, 14, 0.012, kinds=('paper', 'can'))
    talkkey(s, 'a', (1.6, 2.6, -1.2), '#ffd0e0', 4, 50); talkkey(s, 'b', (-1.8, 2.6, 0.8), '#c0e8ff', 4, 50)
    s.fill(0, 2.2, 1.0, '#a0b0ff', 0.5, 8)
    finish(s, H)


# ================================================================== Utah military hospital
def _ward(s):
    H = 3.2; s.sound('hum', 'sad')
    s.mood('grimy', grime=0.35, wear=0.6, rim=['#a0c0e0', 0.16], vol=dict(d=0.012, sun=1.4, lights=0.4), fog=('#141a1c', 0.01, 0.5),
           grade=dict(contrast=1.12, sat=0.75, shadows=[0.9, 1.02, 1.05], highs=[1.02, 1.02, 0.96], vig=0.5))
    s.xk = 0.85
    wall = Mat('plaster2', '#8a9a90'); low = Mat('tiles', '#7a9488'); st = steel('#8a9094', 0.4); ol = enamel('#5a6450')
    holes = [(x, 1.0, 2.2, 1.6) for x in (-3.0, 0, 3.0)]
    X, Z = room(s, Mat('ftiles', '#7a8480', r=0.35), wall, Mat('concrete', '#7a7c78'), H, 0.7, holes=holes, depth=0.35, wains=(low, 1.3), skirt='flat', trimc=st)
    with No(s):
        for k, (x, y0, w, h) in enumerate(holes):
            s.glazing(x, y0, w, h, 2, 2, ol, z=-0.25)
            blinds(s, x, y0, w, h, (0.55, 0.35, 0.8)[k], 0.06, '#a8aca4', 0.7)
            for j in range(10): s.cb(ol, x - 0.9 + j * 0.2, 0.2, 0.12, 0.12, 0.6, 0.14, 0.02)
            s.rod(st, (x - 1.1, 0.3, 0.12), (x + 1.1, 0.3, 0.12), 0.02)
            s.wash((x, 1.8, 0.5), w, h, (0, -0.3, 1), '#a8c0e0', 3.0, vol=0.3)
        s.daylight('overcast', 1.0, sun=(0.5, 0.35, -1), sc='#c8d4e8', si=6, tint='#a0b8d8')
        outlook(s, 'sp_bgutah', 0, 2.5, 90, dist=40, e=1.4, curve=1.8); s.look(bg='#505860')
    # services overhead
    s.beams(Mat('concrete', '#70726e'), -X, -Z, X, Z, H, 2.8, 0.3, 0.3, 'z')
    s.duct((-X, H - 0.5, 2.6), (X, H - 0.5, 2.6), 0.6, 0.35); s.pipes((-X, H - 0.45, -2.6), (X, H - 0.45, -2.6), 3, 0.04)
    s.fluor(-1.0, H, -0.5, 1.5, '#d8f0e8', 2.2, drop=0.4, vol=0.4); s.fluor(2.5, H, -2.0, 1.5, '#d8f0e8', 1.2, drop=0.4, flick=True, key=False)
    s.fluor(2.0, H, 2.0, 1.5, '#d8f0e8', 0, e=0.2, drop=0.4)
    # Corto's bay
    s.put('hospbed', -3.9, 0, BZ, E_, 1.05); shade(s, -3.9, BZ, 2.6, 1.6)
    s.put('ivpole', -4.9, 0, BZ - 0.95); s.put('ivpole', -4.7, 0, BZ + 0.95, 1)
    s.put('sp_medcart', -5.2, 0, BZ + 1.6, E_ + 0.3); s.put('sp_o2', -5.5, 0, BZ - 1.9, E_)
    s.put('sp_overbed', -3.3, 0, BZ + 0.3, 0.2); s.put('clipboard', -3.3, 0.93, BZ + 0.3, 0.4)
    for i in range(4): s.tube(Mat('plain', ['#c8d8e0', '#a02020', '#d8c890', '#c8d8e0'][i], 0.3), spline([(-4.8, 1.7, BZ - 0.95), (-4.6 + i * 0.05, 1.0, BZ - 0.7), (-4.3 + i * 0.1, 0.7, BZ - 0.3)], 6), 0.005, 4)
    with W(s, BZ):
        s.box(enamel('#b0b4ac'), -1.8, 1.3, 0, 1.8, 1.55, 0.12, 0.01)
        for i in range(8): s.cyl(plastic(['#30a050', '#e0c020', '#202020', '#e0e0e0'][i % 4]), -1.5 + i * 0.42, 1.42, 0.12, 0.03, 0.03, 10, axis='z')
        s.led((-1.2, 1.57, 0.1), (1.2, 1.57, 0.1), '#e0f0ff', 3, 0.03, i=1.5, d=(0, 0.6, 1))
        s.monitor('sp_vitals', -0.9, 2.15, 0.9, 0.6, i=0.6, c='#40ff80', d=0.1)
        s.panel(art.M('sp_chart'), 0.9, 2.0, 0.01, 0.45, 0.6); s.rectframe(st, 0.9, 2.0, 0.45, 0.6, 0.02, 0.02)
        s.stencil('BAY 4', 0.9, 2.6, 0.2, '#303830')
    # curtain track
    s.tube(st, fillet([(-X, 2.7, -1.9), (-2.5, 2.7, -1.9), (-2.5, 2.7, 1.2), (-X, 2.7, 1.2)], 0.4, 4, False), 0.015, 6)
    cur = cloth('#7a9088', 'fabric')
    s.curtain(cur, -4.6, 2.0, 2.3, 0.35, -1.9, depth=0.07, two=True); s.curtain(cur, -5.0, 1.2, 2.3, 0.35, 1.2, depth=0.09, two=True)
    with s.at(-2.5, 0, -1.3, E_): s.curtain(cur, 0, 0.6, 2.3, 0.35, 0, depth=0.1, two=True)
    # second bay in the sofa corner
    s.put('hospbed', SX + 0.1, 0, SZ + 0.2, W_); s.put('ivpole', 5.2, 0, 2.6); s.put('sp_medcart', 5.3, 0, 4.2, -2.4)
    with So(s, SX):
        s.box(enamel('#b0b4ac'), -1.4, 1.3, 0, 1.4, 1.55, 0.12, 0.01); s.stencil('BAY 5', 0, 2.3, 0.25, '#303830')
    s.rod(st, (2.2, 2.7, 2.3), (2.2, 2.7, Z), 0.015); s.rod(st, (2.2, 2.7, 2.3), (X, 2.7, 2.3), 0.015)
    with s.at(2.2, 0, 4.3, E_): s.curtain(cur, 0, 0.7, 2.3, 0.35, 0, depth=0.1, two=True)
    # instrument trolley
    s.put('steeltable', TX, 0, TZ, 0, (0.7, 0.9, 0.85)); s.clutter(TX, 0.81, TZ, 0.4, 0.2, ['jar', 'scope', 'clipboard', 'carton1', 'meter'], 5)
    # supply station
    with Ea(s, BARZ):
        d = X - 4.35; cabinet(s, -1.0, 1.0, 0.95, d, enamel('#a8b0a8'), st, 4, handle=chrome(r=0.3), kind='drawer')
        with s.at(0, 1.2, 0): s.shelving(-1.0, 1.0, 1.4, 0.3, 3, enamel('#a8b0a8'), ['carton1', 'jar', 'carton2', 'gear1', 'carton1'], gap=(0.03, 0.12))
        s.clutter(0, 0.95, d - 0.4, 0.8, 0.2, ['jar', 'clipboard', 'carton1', 'meter', 'scope'], 6)
        s.led((-0.9, 1.18, 0.3), (0.9, 1.18, 0.3), '#d8f0ff', 3, 0.02, i=1.0, d=(0, -1, 0.3), key=False)
    with Ea(s, 1.0):
        # light box of x-rays
        s.box(st, -0.9, 1.3, 0, 0.9, 2.0, 0.08, 0.01); s.panel(lampglow('#c8e0ff', 1.2), 0, 1.65, 0.083, 1.7, 0.6)
        for i in range(3): s.panel(art.lit('data1', 0.7, '#7090b0', z=1.0), -0.55 + i * 0.55, 1.65, 0.087, 0.45, 0.52)
        s.wash((0, 1.65, 0.3), 1.6, 0.6, (0, 0, 1), '#a0c8ff', 0.8, key=False)
        s.put('filecab', -0.6, 0, 0.4, 0, (1, 0.85, 1)); s.put('filecab', 0.0, 0, 0.4, 0, (1, 0.85, 1))
    for x in (-1.5, 1.5): s.floor(paint('#a08a30', 0.6), x - 0.04, -3.5, x + 0.04, 3.5, 0.004)
    s.put('sp_medcart', 1.5, 0, -4.4, 0.2); s.put('sp_o2', -1.5, 0, -4.5); s.put('ivpole', 4.6, 0, -4.3)
    with W(s, -3.3): s.against('locker', -0.5, tint='#90a088'); s.against('locker', 0.45, tint='#90a088')
    s.put('wheelchair', 4.9, 0, -3.9, -0.8); s.put('wheelchair', -3.6, 0, -4.3, 0.4)
    with So(s, 0):
        s.box(wall, -1.4, 0, 0, 1.4, H, 0.4, 0.01, skip='z')
        with s.at(0, 0, 0.4):
            s.door(0, 1.8, 2.3, enamel('#8a948c'), st, 'metal', double=True, light='#ff3020')
            s.sign('RESTRICTED', 0, 2.65, 0.22, fg='#ffffff', bg='#802018', e=0.8)
    with So(s, -3.2):
        for i in range(3): s.against('locker', -1.0 + i, tint='#90a088')
        s.stencil('US ARMY MEDICAL', 0, 2.6, 0.22, '#303830')
    screenwall(s, ol, h=2.6)
    common(s, 'ward', ('sp_vitals', '#40ff80', 0.8), body=ol)
    for w in s.walls:
        if not w.faces(S_):
            with w: footgrime(s, -w.half, w.half, 0.5, 0.5)
    s.grime(6, a=0.4, floor=('stain', 'dirt'), fn=6)
    talkkey(s, 'a', (1.5, 2.7, -1.5), '#d0e4ff', 4, 50); talkkey(s, 'bed', (0.8, 2.7, 1.8), '#e0f0e8', 4, 50)
    s.fill(0, 2.4, 0.5, '#a0b8c8', 0.4, 8)
    finish(s, H)
