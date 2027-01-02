"""The gingerbread honeymoon chalet and its separate interior at x=60."""
from more import *

AO = dict(rays=12, dist=2, strength=0.65)
GING, CHOC, ICE, PINK = '#b07a44', '#5a3420', '#fff8f0', '#f08ab0'
SWEETS = ['#e04a5a', '#f0b030', '#60b060', '#60a0e0', '#c070d0', '#f08040']


def piping(k, pts, r=0.08, c=ICE, n=6):
    with k.use('icing', c): k.tube(pts, lambda t: r * (1 + 0.25 * math.sin(t * 120)), n)


def heart_window(k, x, y, s, z=0.0):
    h = heart(s, x, y)
    with k.use('lamp', '#ffb860'): k.shape(h, z + 0.02)
    with k.use('icing', ICE): k.frame(h, s * 0.1, z, z + 0.12, b=0.03)
    with k.use('icing', PINK): k.box(x, y - s * 0.4, z + 0.05, 0.06, s * 0.75, 0.05, b=0); k.box(x, y + s * 0.05, z + 0.05, s * 0.8, 0.06, 0.05, b=0)


def exterior(k):
    W, D, H, RH, z0 = 9, 8, 3.4, 5.2, -4
    door = opening(0, 0, 1.7, 2.6, 'seg', 8)
    with k.at(0, 0, z0):
        k.m('cake', GING); wall(k, W, H, 0.4, [door])
        k.prism([(-W / 2, H), (W / 2, H), (0, H + RH - 0.1)], -0.4, 0)
        k.box(0, 0, -D / 2 - 1.2, W, H, D - 2.4, b=0.05)
        for s in (-1, 1): k.box(s * (W / 2 - 1.5), 0, -1.4, 3, H, 2.1, b=0)
        # warm vestibule behind the door
        k.m('plaster', '#c8a080'); k.box(0, 0, -2.4, 3.2, 3.2, 0.1, b=0); k.box(0, 3.0, -1.4, 3.2, 0.1, 2.2, b=0)
        k.m('planks', '#8a5a34'); k.box(0, -0.05, -1.4, 3.2, 0.06, 2.2, b=0)
        # roof with the ridge running back
        with k.at(0, H, -D / 2, PI / 2):
            k.m('cake', '#8a5a30'); gable_roof(k, D, W, RH, 0.8, 0.35, gable=('cake', GING))
            # wafer shingles
            ang = math.atan2(RH, W / 2); L = math.hypot(RH, W / 2)
            for s in (-1, 1):
                with k.at(0, 0, 0, 0 if s > 0 else PI), k.at(0, 0, W / 2, rx=-ang):
                    for r in range(7):
                        for c in range(9):
                            with k.use('cake', k.vary('#9a6a34' if (r + c) % 2 else '#a87840', 0.1)):
                                k.box(-D / 2 - 0.3 + c * 1.07, -0.6 + r * L / 6.5, 0.02, 1.0, 1.05, 0.08, b=0, skip='n')
            piping(k, [(-D / 2 - 0.8, RH + 0.05, 0), (0, RH + 0.05, 0), (D / 2 + 0.8, RH + 0.05, 0)], 0.16)
            drop = RH * 0.8 / (W / 2)
            for s in (-1, 1): icing_drip(k, (-D / 2 - 0.8, -drop, s * (W / 2 + 0.8)), (D / 2 + 0.8, -drop, s * (W / 2 + 0.8)), 0.4, 0.1)
        drop = RH * 0.8 / (W / 2)
        for s in (-1, 1):
            a, b = (s * (W / 2 + 0.8), H - drop, 0.85), (0, H + RH, 0.85)
            piping(k, [a, ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0.85), b], 0.18)
            icing_drip(k, a, b, 0.45, 0.09)
            for i in range(1, 9):
                t = i / 9; gumdrop(k, a[0] * (1 - t), a[1] + (b[1] - a[1]) * t + 0.1, 0.85, 0.16, SWEETS[i % 6])
        k.m('icing', ICE); k.frame(door, 0.22, 0, 0.15, b=0.05, closed=False)
        piping(k, [(px, py, 0.16) for px, py in opening(0, 0, 2.3, 2.9, 'seg', 10)], 0.05, PINK)
        for s in (-1, 1):
            heart_window(k, s * 2.9, 1.8, 1.5)
            candy_cane(k, s * 1.6, 0, 0.3, 2.6, 0.1, 0 if s > 0 else PI)
            k.m('cake', CHOC); k.box(s * 2.9, 0.75, 0.25, 1.8, 0.3, 0.45, b=0.04)
            for i in range(6): gumdrop(k, s * 2.9 - 0.7 + i * 0.28, 1.05, 0.25, 0.13, SWEETS[(i + s) % 6])
            # icing lattice on the walls
            piping(k, [(s * 1.3, 0.3, 0.03), (s * 2.8, 0.3, 0.03), (s * 4.4, 0.3, 0.03)], 0.05)
            candy_cane(k, s * 4.5, 0, 0.1, 3.0, 0.14, 0 if s < 0 else PI)
        heart_window(k, 0, 5.0, 1.7)
        piping(k, [(-4.5, H, 0.05), (0, H, 0.05), (4.5, H, 0.05)], 0.1)
        for i in range(9):
            x = -4 + i; piping(k, [(x - 0.5 + j / 6, H - 0.35 * math.sin(j / 6 * PI), 0.06) for j in range(7)], 0.05, PINK, 5)
        for s in (-1, 1):
            with k.at(s * 2.2, 4.2, 0.05, rx=PI / 2):
                k.m('gloss', '#e04a5a'); k.cyl(0, 0, 0, 0.4, 0.1, n=16)
            piping(k, [(s * 2.2 + math.cos(u * 12) * 0.34 * u, 4.2 + math.sin(u * 12) * 0.34 * u, 0.16) for u in np.linspace(0.1, 1, 24)], 0.035, ICE, 4)
        for s in (-1, 1):
            with k.at(s * W / 2, 0, -D / 2, s * PI / 2):
                for u in (-2, 2): heart_window(k, u, 1.8, 1.3)
    # chimney
    k.m('cake', '#9a6034'); k.box(3, 4, -9, 1.1, 3.3, 1.1, b=0.06)
    k.m('icing', ICE); k.box(3, 7.2, -9, 1.3, 0.25, 1.3, b=0.08)
    icing_drip(k, (2.4, 7.2, -8.4), (3.6, 7.2, -8.4), 0.4, 0.07)
    # porch step
    k.m('cake', '#c89058'); k.box(0, -0.1, -3.6, 3, 0.14, 1.0, b=0.03)

    def leaf(k):
        o = opening(0, 0, 1.7, 2.6, 'seg', 8)
        k.m('gloss', CHOC); k.prism(o, -0.07, 0.07, b=0.02)
        for f in (0, PI):
            with k.at(yaw=f):
                k.m('gloss', '#6a3e26')
                for i in range(2):
                    for j in range(4): k.box(-0.38 + i * 0.76, 0.15 + j * 0.55, 0.08, 0.62, 0.44, 0.05, b=0.02)
                k.m('gloss', '#e04a7a'); k.ball(0.62 * (1 if f == 0 else -1), 1.15, 0.16, 0.1, n=10)
    with k.obj('prop_door', solo=True, aodist=0.4): leaf(k)

    # heart sign on candy-cane posts at (-4, 12), facing east
    with k.at(-4, 0, 12, PI / 2):
        for s in (-1, 1):
            k.m('candy', '#ffffff', uv=0.6); k.cyl(s * 0.5, 0, 0, 0.08, 2.4, n=8)
        k.m('icing', PINK); k.prism(heart(2.4, 0, 3.0, 32), -0.08, 0.08, b=0.03)
        k.m('icing', ICE); k.frame(heart(2.4, 0, 3.0, 32), 0.1, -0.1, 0.1, b=0.03)
    # garden
    for i in range(26):
        z = -2.5 + i * 1.3
        for s in (-1, 1):
            if s < 0 and abs(z - 12) < 1.5: continue
            x = s * (2.1 + 0.3 * math.sin(z / 5))
            k.m('icing', k.vary(['#f0e0f0', '#e0f0e8', '#f8e8d0'][i % 3], 0.08)); k.blob(x, 0.05, z, 0.32, (1, 0.6, 1.2), 0.15, sub=1)
    for i, (x, z) in enumerate(((-6.5, -1), (6, 1), (-7, 5), (7.5, 8), (-8, 16), (6.5, 18), (-6, 24), (8, 25), (11, 3), (-11, 9))):
        lollipop(k, x, 0, z, 1.6 + (i % 3) * 0.5, 0.6 + (i % 2) * 0.2, SWEETS[i % 6], k.r.uniform(-0.6, 0.6))
    for i in range(30):
        s = 1 if i % 2 else -1; x = s * k.r.uniform(2.8, 11); z = k.r.uniform(-3, 28)
        if math.hypot(x - 8, z + 3) < 3.5 or math.hypot(x + 4, z - 12) < 1.5: continue
        gumdrop(k, x, -0.05, z, k.r.uniform(0.2, 0.45), k.r.choice(SWEETS))
    for i in range(6): candy_cane(k, -(5.8 + i * 1.1), 0, -3.5, 1.0, 0.06, 0)


def interior(k):
    R = Room(k, 55, -4, 65, 4, 3.6)
    k.m('planks', '#a06a40'); R.floor(0.8)
    k.m('planks', '#8a5a34'); R.ceiling(1); k.m('cake', CHOC); R.beams(1.6, 'z', 0.25, 0.25)
    k.m('plaster', '#a8c0c8'); R.walls({'w': [opening(1.5, 1.1, 1.4, 1.6, 'round')], 'n': [opening(0.3, 1.2, 1.4, 1.5, 'round')]}, 0.3)
    for sd in 'nsew':
        with R.side(sd) as w:
            k.m('cake', GING); wainscot(k, w, 1.0, (), 1.0)
            piping(k, [(-w / 2, 1.08, 0.08), (0, 1.08, 0.08), (w / 2, 1.08, 0.08)], 0.05)
            for i in range(int(w * 2)):
                x = -w / 2 + 0.25 + i * 0.5; piping(k, [(x - 0.25 + j / 12, 3.3 - 0.2 * math.sin(j / 6 * PI), 0.05) for j in range(7)], 0.035, PINK if i % 2 else ICE, 4)
    with R.side('w'): window(k, 1.5, 1.1, 1.4, 1.6, 'round', (ICE, 'icing'), ('#c8a080', 'glow'), glow=True); curtains(k, 1.5, 1.4, 2.8, PINK)
    with R.side('n'):
        window(k, 0.3, 1.2, 1.4, 1.5, 'round', (ICE, 'icing'), ('#c8a080', 'glow'), glow=True); curtains(k, 0.3, 1.4, 2.8, PINK)
        k.m('gloss', '#e04a6a'); k.prism(heart(0.6, -1.2, 2.6), 0, 0.08, b=0.02); k.prism(heart(0.4, 1.8, 2.5), 0, 0.08, b=0.02)
    with R.side('s'):
        with k.at(0, 0, 0.05): door_leaf(k, 1.6, 2.5, 'seg', 'panel', CHOC, 'gloss')
        k.m('icing', ICE); k.frame(opening(0, 0, 1.6, 2.5, 'seg'), 0.15, 0, 0.15, closed=False)
    # bed
    with k.at(57, 0, -2.6):
        bed(k, 2.3, 2.4, 0.6, CHOC, '#e07a9a', '#fff4f4', None, gilt=False)
        k.m('gloss', '#e04a6a'); k.prism(heart(0.7, 0, 1.45), -1.2, -1.12, b=0.02)
        for s in (-1, 1): k.m('cloth', '#ff9ab8'); k.prism(heart(0.5, s * 0.4, 0.85), -0.75, -0.6, b=0.05)
    # vanity and mirror
    with k.at(63.6, 0, -3.4):
        cabinet(k, 1.6, 0.95, 0.8, '#8a5a34', 2, 1)
        bowl(k, 0, 0.95, 0.05, 0.28, '#f4f0f0', '#a8d0e8')
        k.m('fabric', '#f4f0e8'); k.rod((0.5, 1.0, 0.1), (0.62, 1.3, 0.0), 0.02, 0.09, 8)
        k.m('icing', ICE); k.blob(0.63, 1.32, 0, 0.09, sub=1)
        bottle(k, -0.55, 0.95, -0.1, '#e080b0', 1, 1); bottle(k, -0.4, 0.95, -0.2, '#80c0e0', 0.9, 0)
    with R.side('n'):
        u = R.u('n', 63.6)
        k.m('fabric', PINK); k.drape(u - 1.3, u + 1.3, 1.0, 3.3, 0.06, 12, 0.04, rows=2, both=False)
        mirror_frame(k, u, 1.95, 1.2, 1.5, 0.12, '#fff0f0')
        k.m('icing', '#ff70a0'); k.prism(heart(0.4, u, 2.85), 0.12, 0.2, b=0.02)
    with k.at(64.4, 0, 1.5, -PI / 2): cabinet(k, 1.4, 1.0, 0.6, '#8a5a34'); cake3(k, 0, 1.0, 0, 1.2); vase(k, 0.5, 1.0, 0, 0.8, '#f0f0ff', ('#e04a6a', '#ffffff'))
    with k.at(56.2, 0, 2.2, 2.2): armchair(k, '#c86a8a', CHOC)
    with k.at(57.5, 0, 3.2): round_table(k, 0.4, 0.7, CHOC); candelabra(k, 0, 0.7, 0, 0.8)
    with R.side('e'): picture(k, R.u('e', -1), 2.0, 1.0, 0.8, cell=1)
    k.m('carpet', '#e8a0b8'); k.cyl(60, 0, 0.5, 1.8, 0.015, n=32)
    k.m('carpet', '#f8e0e8'); k.cyl(60, 0, 0.5, 1.4, 0.02, n=32)
    with R.side('n'):
        sconce(k, -1.0, 1.9, 0); sconce(k, 1.6, 1.9, 0)


def build(k):
    exterior(k)
    with k.obj('interior', aogroup='in'): interior(k)
