from parts import *

AO = dict(rays=16, dist=2.2, strength=0.7)
CREAM, LILAC, WOOD, ROSE, GOLD = '#efe4cc', '#b49cc4', '#7a3e26', '#b8506a', '#d8b050'


def build(k):
    R = Room(k, -6, -5, 6, 5, 5)
    k.wear = 0.06
    # floor and rug
    k.m('check', '#d8b890', uv=1.3); R.floor(0.75)
    rug(k, 0, 0.2, 5.2, 4.6, c='#f0d0e0')
    # walls
    bal = opening(0, 0, 2.6, 3.6, 'flat'); door = opening(R.u('w', 2), 0, 1.8, 2.8, 'flat')
    win_n = opening(4.2, 0.9, 1.3, 2.9, 'gothic')
    niche = opening(R.u('s', 1.6), 0.9, 1.2, 2.8, 'gothic')
    holes = {'n': [bal, win_n], 'w': [door], 's': [niche], 'e': []}
    k.m('damask', LILAC); R.walls(holes, 0.4)
    cuts = {'n': [(-1.5, 1.5), (-5.8, -3.2)], 'w': [(R.u('w', 2) - 1.1, R.u('w', 2) + 1.1)], 's': [(R.u('s', -1) - 1.5, R.u('s', -1) + 1.5)], 'e': []}
    for sd in 'nsew':
        with R.side(sd) as w:
            k.m('paint', CREAM); wainscot(k, w, 0.85 if sd != 'e' else 1.1, cuts[sd], 1.1, arch=True)
            for a, b in spans(w, []): trim_x(k, a, b, 4.55, 0, 0.45, 0.3, 'crown')
            k.m('gold', GOLD); trim_x(k, a, b, 4.5, 0, 0.05, 0.05, 'band')
    # pilasters
    k.m('paint', CREAM)
    for sd, us in (('n', (-2.6, 2.9, 5.6)), ('s', (-5.6, -2.6, 2.9, 5.6)), ('e', (-4.6, 1.6, 4.6)), ('w', (-4.6, 1.9, 4.6))):
        with R.side(sd):
            for u in us:
                k.box(u, 0, 0.08, 0.4, 4.6, 0.16, b=0.02); k.box(u, 0, 0.1, 0.5, 0.3, 0.22, b=0.02); k.box(u, 4.3, 0.1, 0.52, 0.25, 0.24, b=0.03)
    # windows
    for sd, u in (('n', 4.2),):
        with R.side(sd):
            window(k, u, 0.9, 1.3, 2.9, 'gothic', (CREAM, 'paint'), ('#b8d0f0', 'glass'), 0.25, (2, 4), fw=0.14)
            curtains(k, u, 1.5, 3.9, '#e8d8e8', 0.05, 0.2)
    with R.side('s'):
        u = R.u('s', 1.6); k.m('paint', CREAM); k.frame(niche, 0.14, 0, 0.08, b=0.02); k.box(u, 0.82, 0, 1.6, 0.1, 0.4)
        k.m('damask', '#6a5a90'); k.shape(niche, -0.35)
        with k.at(u, 0, -0.15): vase(k, 0, 0.92, 0, 1.6, '#e8e0f0', ('#e06080', '#f0f0f0', '#f0a0c0'))
    # balcony doorway
    with R.side('n'):
        k.m('paint', CREAM); k.frame(bal, 0.2, 0, 0.1, b=0.03, closed=False); k.box(0, 3.8, 0.08, 3.4, 0.18, 0.25, b=0.03)
        k.prism([(-1.6, 3.98), (1.6, 3.98), (0, 4.45)], 0, 0.15, b=0.02)
        curtains(k, 0, 3.0, 3.9, ROSE, 0.02, 0.28)
    double_door(k, 'balcony_doors', 2.6, 3.6, fn=lambda k, w, h, s: french_door(k, w, h))
    with R.side('w'):
        u = R.u('w', 2); k.m('wood', WOOD); k.frame(door, 0.18, -0.45, 0.08, b=0.02, closed=False); k.box(u, 2.98, 0.06, 2.5, 0.16, 0.2, b=0.03)
    double_door(k, 'door', 1.8, 2.8, c='#8a4a2a')
    # coffered ceiling
    k.m('wood', '#5a2a1c'); R.ceiling(2)
    k.m('wood', '#7a3a24', jit=0.05); R.beams(1.25, 'x', 0.18, 0.28); R.beams(1.2, 'z', 0.18, 0.26); k.jit = 0
    chandelier(k, 0, 3.9, 0.3, 0.7, 1.1, 8, tiers=1)

    # bed: head against the east wall
    with k.at(4.3, 0, -1.5, -PI / 2): bed(k, 2.5, 2.9, 0.7, '#e8dcc8', '#c87a9a', '#fbf4ee', 3.3, '#f4e6ee')
    for z in (-3.35, 0.35):
        with k.at(5.6, 0, z, -PI / 2): cabinet(k, 0.6, 0.7, 0.45, '#efe4cc', 1, 1, 'paint'); table_lamp(k, 0, 0.7, 0, '#ffd8c0', '#d8a0b8')

    # fireplace
    with k.at(-1, 0, 4.6, PI):
        fireplace(k, 3.0, 1.4, 0.8, '#e6dccb', 'marble', 1.5, 0.95, 5, 'plaster', CREAM)
        k.m('paint', '#e0d4bc'); k.frame(opening(0, 1.9, 1.5, 2.0, 'round'), 0.1, 0.1, 0.18, b=0.02)
        picture(k, 0, 2.85, 1.0, 1.3, 0.1, '#7a5a8a', oval=True)
    candelabra(k, 0.15, 1.4, 4.6, 0.9, 1)

    # wardrobe, bookcase, chest, dollhouse
    with k.at(-4.5, 0, -4.55): wardrobe(k, 2.3, 3.0, 0.8, '#8a4a30')
    with k.at(-5.78, 0, -0.6, PI / 2):
        bookcase(k, 2.0, 2.4, 0.42, WOOD, 5)
        for i in range(5):
            with k.at(-0.7 + i * 0.35, 2.42, 0, rx=PI / 2 - 0.3): k.m('gold', GOLD); k.torus(0, 0, 0, 0.1, 0.015, 12, 4)
    with k.at(2, 0, -4.7): cabinet(k, 1.1, 0.8, 0.56, '#9a5a3a', 2, 1)
    with k.obj('prop_diary', solo=True, aodist=0.2):
        k.m('leather', '#c86a8a'); k.box(0, 0, 0, 0.3, 0.06, 0.22, b=0.01); k.m('paper', '#f4ecd8'); k.box(0.008, 0.01, 0, 0.29, 0.04, 0.2, b=0); k.m('gold', GOLD); k.box(0.15, 0.015, 0, 0.02, 0.03, 0.05, b=0)
    with k.at(-4.6, 0, 4.6, PI):
        table(k, 1.4, 0.7, 0.6, '#efe4cc', 'paint')
        with k.at(0, 0.6, 0): dollhouse(k)

    # vanity
    with k.at(4, 0, 4.55, PI):
        table(k, 1.8, 0.7, 0.9, '#f2e8dc', 'paint'); k.m('paint', '#e6d8c8'); k.box(0, 0.68, 0.3, 1.5, 0.16, 0.04)
        o = [(px, 1.75 + py * 1.3) for px, py in circle(0.5, 24)]
        k.m('gold', GOLD); k.frame(o, 0.08, -0.32, -0.25, b=0.02); k.m('metal', '#dfe8f0'); k.shape(o, -0.28)
        for s in (-1, 1): k.m('paint', '#f2e8dc'); k.box(s * 0.55, 0.9, -0.28, 0.05, 0.9, 0.05)
        for i, c in enumerate(('#e080a0', '#80b0e0', '#c0e0a0')): bottle(k, -0.7 + i * 0.13, 0.9, -0.1 + (i % 2) * 0.08, c, 0.6, 1)
        k.m('cloth', ROSE); k.box(0.6, 0.9, 0, 0.25, 0.12, 0.18, b=0.02)
    with k.at(2.6, 0, 4.4, 2.6): stool(k, 0.25, 0.45, '#efe4cc', ROSE, 'paint')

    # sideboard and pictures
    with k.at(5.3, 0, 2.3, -PI / 2):
        cabinet(k, 1.3, 0.95, 0.5, WOOD, 2, 1); vase(k, -0.3, 0.95, 0, 1.0, '#f0e8f0', ('#e04a6a', '#f4c0d0')); candelabra(k, 0.35, 0.95, 0, 0.8, 1)
    with R.side('e'): picture(k, R.u('e', 2.3), 2.3, 1.1, 1.4, 0.0, '#5a7a6a'); sconce(k, R.u('e', 3.6), 2.4, 0); sconce(k, R.u('e', -4.2), 2.4, 0)
    with R.side('s'): picture(k, R.u('s', -3.2), 2.4, 0.9, 1.2, 0, '#6a6a9a'); sconce(k, R.u('s', 2.9) , 2.5, 0.0)
    with R.side('w'): picture(k, R.u('w', 4.0), 2.3, 0.8, 1.0, 0, '#8a6a5a', oval=True); sconce(k, R.u('w', 0.7), 2.4, 0)
    with R.side('w'):
        u = R.u('w', -2.9); k.m('cloth', '#c8a040'); k.shape([(u - 0.6, 3.3), (u - 0.6, 2.7), (u + 0.7, 3.0)], 0.03)
        k.m('cloth', '#7a3a8a'); k.shape(circle(0.14, 5, u - 0.3, 3.0), 0.04)
    potted(k, 5.5, 0, 4.5, 1.4, '#e8e0d0')
    # toys by the chest
    with k.at(3.0, 0, -4.5):
        k.m('paint', '#c04040'); k.box(0, 0, 0, 0.2, 0.2, 0.2, yaw=0.3); k.m('paint', '#4060b0'); k.box(0.25, 0, 0.05, 0.2, 0.2, 0.2, yaw=-0.2); k.m('paint', '#e0b040'); k.box(0.1, 0.2, 0, 0.2, 0.2, 0.2, yaw=0.7)
        k.m('gloss', '#e06080'); k.ball(0.6, 0.15, 0.2, 0.15)

    corridor(k)
    exterior(k)


def dollhouse(k):
    k.m('paint', '#f0d8a0'); k.box(0, 0, 0, 0.8, 0.45, 0.45, b=0.01)
    k.m('roof', '#b04a40', uv=0.3); gable_roof(k, 0.8, 0.45, 0.25, 0.05, 0.03, y=0.45, gable=('paint', '#f0d8a0'))
    for s in (-1, 1):
        k.m('paint', '#f4e4c0'); k.cyl(s * 0.45, 0, 0.1, 0.13, 0.6, n=12); k.m('paint', '#6a5aa0'); spire(k, s * 0.45, 0.6, 0.1, 0.14, 0.35, 12)
    k.m('wood', '#6a3a24'); k.shape(arch_pts(0.14, 0.22, 'gothic', 6), 0.228)
    k.m('glow', '#c08840')
    for s in (-1, 1): k.shape(opening(s * 0.24, 0.22, 0.1, 0.14, 'round', 6), 0.228)


def corridor(k):
    C = Room(k, -18, 0.5, -6.4, 3.5, 4)
    k.m('check', '#c8b8a0'); C.floor(1.0); k.face((-6.4, 0, 3), (0.4, 0, 0), (0, 0, -2))
    k.m('cloth', '#8a2030'); k.face((-18, 0.012, 2.7), (11.6, 0, 0), (0, 0, -1.4), 1)
    k.m('wood', '#5a3420'); C.walls({'e': [opening(0, 0, 1.8, 2.8, 'flat')]}, 0.1, skip='e'); C.ceiling()
    C.beams(2.0, 'z', 0.3, 0.3)
    for sd in 'ns':
        with C.side(sd) as w:
            k.m('wood', '#6e4028'); wainscot(k, w, 1.2, (), 1.4)
            for i in range(5):
                u = -w / 2 + 1.2 + i * 2.3
                k.m('wood', '#4a2a18'); column(k, u, 0.12, 3.7, 0.14, n=10)
                if i < 4:
                    picture(k, u + 1.15, 2.3, 0.9, 1.2, 0, ['#5a6a8a', '#7a5a4a', '#4a6a5a', '#6a4a6a'][i])
                    k.m('gold', GOLD); k.frame(rrect(1.7, 2.0, 0.02, 1, u + 1.15, 2.4), 0.03, 0, 0.03, b=0)
    with C.side('e'): k.m('wood', '#5a3420'); k.shape([(-1.5, 0), (-0.9, 0), (-0.9, 2.8), (0.9, 2.8), (0.9, 0), (1.5, 0), (1.5, 4), (-1.5, 4)], 0.02)
    with C.side('w'):
        k.m('wood', '#3a2014'); window(k, 0, 0.8, 1.4, 2.6, 'gothic', (WOOD, 'wood'), ('#8090c0', 'glow'), -0.02, (2, 3))


def exterior(k):
    stone = '#d8ccb8'
    with k.obj('outside', noao=True):
        # balcony
        k.m('ashlar', stone); k.box(0, -0.4, -6.85, 6.8, 0.4, 2.9, b=0.04)
        k.m('flag', '#cfc4b0'); k.face((-3.3, 0.005, -5.4), (6.6, 0, 0), (0, 0, -2.8))
        k.m('marble', '#e4dccb')
        balustrade(k, (-3.15, 0, -5.4), (-3.15, 0, -8.15), 1.1, 0.32); balustrade(k, (-3.15, 0, -8.15), (3.15, 0, -8.15), 1.1, 0.32); balustrade(k, (3.15, 0, -8.15), (3.15, 0, -5.4), 1.1, 0.32)
        for s in (-1, 1):
            urn(k, s * 3.15, 1.21, -8.15, 0.6, flowers=('#e04a5a', '#f0c040', '#f08040'))
            k.m('ashlar', stone)
            with k.at(s * 2.2, 0, -5.4, PI / 2): k.prism([(0, -0.4), (2.4, -0.4), (0.6, -1.6), (0, -2.6)], -0.2, 0.2)
        # facade around the room
        k.m('ashlar', stone)
        with k.at(0, 0, -5.4, PI):
            hs = [opening(0, 0, 2.6, 3.6, 'flat'), opening(-4.2, 0.9, 1.3, 2.9, 'gothic')]
            k.prism([(-30, -30), (30, -30), (30, 14), (-30, 14)], -0.3, 0.02, hs, caps=(False, True))
            k.frame(hs[0], 0.3, 0, 0.15, closed=False); k.frame(hs[1], 0.25, 0, 0.12)
            for y in (-0.6, 6, -8, 13): trim_x(k, -30, 30, y, 0, 0.5, 0.35)
            for i in range(-4, 4):
                x = i * 6.5 + 3.25
                if abs(x) > 5: k.box(x, -30, 0.2, 0.9, 44, 0.5, b=0.05)
            k.m('roof', '#8a4a3a'); k.quad((-30, 14, 0.5), (30, 14, 0.5), (30, 22, -8), (-30, 22, -8)); k.m('ashlar', stone)
            for i in range(-4, 5):
                for j, y in enumerate((0.9, 7.5, -6.5)):
                    x = i * 6.5
                    if j == 0 and abs(x) < 7: continue
                    lit = (i * 7 + j * 3) % 3 == 0
                    with k.at(0, 0, 0.03): far_window(k, x, y, 1.4, 3.0, 'gothic', lit, ('#e8dcc8', 'paint'))
        for s in (-1, 1):
            k.m('ashlar', stone); tower(k, s * 16, -7, 4, 44, -30, ('#8a4a3a', 'roof'), 14, wins=5)
        # neighbouring wing
        k.m('ashlar', stone); k.box(-22, -30, -14, 10, 40, 30, b=0); tower(k, -17, -29, 3.5, 46, -30, ('#5a5a8a', 'slate'), 12)
