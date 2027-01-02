"""Harold and Lillian's bedchamber and its balcony."""
from royal import *

AO = dict(rays=14, dist=2.2, strength=0.7)
WALL, CRM, WOOD, GREEN, GILT = '#d8b888', '#e8d8b8', '#6a3a22', '#4e7a34', '#d0a848'


def build(k):
    k.minbevel = 0.25
    R = Room(k, -7, -6, 7, 6, 5.5)
    k.m('carpet', '#b89a70', uv=2); R.floor(1)
    door = opening(R.u('n', -2), 0, 3, 3.8, 'seg', 10)
    k.m('plaster', WALL); R.walls({'n': [door]}, 0.4)
    k.m('plaster', '#c8a878'); R.ceiling(1.5)
    k.m('plaster', CRM); room_trim(k, -7, -6, 7, 6, 5.0, 0.5, 0.35, 'crown')
    for x in (-3.5, 0, 3.5): k.box(x, 5.25, 0, 0.3, 0.25, 12, b=0.03)
    for sd in 'nsew':
        with R.side(sd) as w:
            cuts = [(-3.6, -0.4)] if sd == 'n' else [(-1.8, 1.8)] if sd == 'w' else []
            k.m('wood', '#7a4a2a'); wainscot(k, w, 1.0, cuts, 1.2)
            for u in (-w / 2 + 0.3, w / 2 - 0.3): k.m('plaster', CRM); k.box(u, 0, 0.1, 0.6, 5, 0.2, b=0.03)
    with R.side('n'):
        k.m('plaster', CRM); k.frame(door, 0.25, 0, 0.15, b=0.03, closed=False)
        curtains(k, -2, 3, 4.3, '#5a7a6a', 0, 0.3)
        picture(k, 3.5, 2.8, 2.4, 1.8, cell=0)
        # lily pond tapestry
        k.m('cloth', '#3a6a7a'); k.drape(0.9, 2.0, 1.6, 4.4, 0.06, 3, 0.02, rows=3, both=False)
        k.m('gold', GILT); k.rod((0.8, 4.45, 0.08), (2.1, 4.45, 0.08), 0.03)
        k.m('cloth', '#6a9a40')
        for i in range(4): k.shape(circle(0.22, 10, 1.2 + (i % 2) * 0.5, 2.0 + i * 0.55), 0.1)
        k.m('cloth', '#f0b0c8')
        for i in range(4): k.shape(star(0.12, 6, 0.5, 1.2 + (i % 2) * 0.5, 2.0 + i * 0.55), 0.11)
    double_door(k, 'doors', 3, 3.8, fn=lambda k, w, h, s: french_door(k, w, h - 0.3, '#6a4a30'))
    with k.at(0, 0, -6.15): k.m('wood', '#6a4a30'); k.box(-2, 3.5, 0, 3.1, 0.4, 0.2, b=0)

    # dais and bed
    k.m('wood', '#7a4a2a'); k.box(4.75, 0, 0, 4.5, 0.3, 7, b=0.03); k.box(2.35, 0, 0, 0.3, 0.15, 6, b=0.02)
    k.m('carpet', '#6a7a40'); k.face((2.6, 0.305, 3.4), (4.4, 0, 0), (0, 0, -6.8))
    with k.at(5.2, 0.3, 0, -PI / 2):
        bed(k, 3.0, 3.2, 0.7, WOOD, GREEN, '#f0e8d8', 3.4, '#7a9a8a', True)
        k.m('wood', WOOD)
        for s in (-1, 1):
            with k.at(s * 0.7, 2.0, -1.62, rx=PI / 2): k.cyl(0, -0.05, 0, 0.45, 0.1, n=16, b=0.03)
        k.m('cloth', '#6a8a7a'); k.drape(-1.5, 1.5, 0.6, 3.4, -1.7, 8, 0.05, rows=3)
        k.m('cloth', '#8aa060'); k.cushion(-0.7, 0.72, -0.9, 0.5, 0.3, 0.2, 0.5)
    for s in (-1, 1):
        with k.at(6.4, 0.3, s * 2.5, -PI / 2): cabinet(k, 0.9, 0.8, 0.6, WOOD, 1, 1); table_lamp(k, 0, 0.8, 0, '#f0c890', '#6a8a5a', 1.2)
    with k.at(3.2, 0.3, -2.6, -PI / 2):
        k.m('cloth', '#8a3a30'); k.cushion(0, 0.3, 0, 1.0, 0.15, 0.5)
        k.m('wood', WOOD)
        for a in (-0.4, 0.4):
            for b in (-0.18, 0.18): leg(k, a, b, 0.3, 0.03)
    with R.side('e'):
        for u in (-4.6, 4.6): picture(k, u, 2.8, 1.2, 1.6, oval=True, cell=4 + (u > 0))

    # fireplace on the west wall
    with k.at(-6.5, 0, 0, PI / 2):
        fireplace(k, 3.4, 1.5, 1.0, '#c8b088', 'lime', 1.8, 1.1, 5.5, 'plaster', WALL)
        bouquet(k, 0, 1.5, 0.1, 0.3, ('#d04a30', '#e88a40', '#c83a50'), 14)
        for x in (-1.2, -0.8, 0.8, 1.2): bouquet(k, x, 1.48, 0.3, 0.18, ('#d04a30', '#e88a40'), 6)
        picture(k, 0, 3.1, 1.4, 1.8, 0.2, cell=5)
    with R.side('w'):
        with k.at(-3.8, 0, 0.3): cabinet(k, 1.6, 1.0, 0.5, WOOD); vase(k, 0, 1.0, 0, 1.2, '#4a7a8a', ('#f0e0c0', '#e08060'))
        picture(k, -3.8, 2.8, 1.8, 1.3, cell=2)
        with k.at(3.8, 0, 0.05): door_leaf(k, 1.6, 2.8, 'round', 'panel', WOOD)
        k.m('plaster', CRM); k.frame(opening(3.8, 0, 1.6, 2.8, 'round'), 0.2, 0, 0.15, closed=False)
    with k.at(-4.8, 0, -4.6, 0.8): armchair(k, '#7a3a30', WOOD, gilt=True)

    # south wall: wardrobe and trophy cabinet
    with k.at(-3, 0, 5.5, PI): wardrobe(k, 2.4, 2.7, 0.9, WOOD)
    with k.at(1.5, 0, 5.5, PI):
        cabinet(k, 1.4, 1.0, 0.8, WOOD)
        k.m('gold', GILT); k.lathe([(0.12, 0), (0.12, 0.05), (0.03, 0.1), (0.03, 0.2), (0.15, 0.3), (0.17, 0.5), (0.15, 0.5), (0, 0.35)], 0, 1.0, 0, 14, hard=60)
        for s in (-1, 1): k.tube([(s * 0.15, 1.45, 0), (s * 0.26, 1.42, 0), (s * 0.24, 1.32, 0), (s * 0.1, 1.26, 0)], 0.015, 5)
        k.m('wood', '#c8a070'); k.rod((0.45, 1.0, 0), (0.4, 1.8, -0.1), 0.02); k.rod((0.33, 1.06, 0), (0.58, 1.06, 0), 0.06, n=10)
        k.m('gloss', '#c83a30'); k.ball(-0.45, 1.06, 0.1, 0.06, n=8)
    with R.side('s'): picture(k, R.u('s', 1.5), 2.9, 1.6, 1.2, cell=3); picture(k, R.u('s', -0.6), 2.6, 1.0, 1.4, oval=True, cell=6)
    rug(k, -1.5, 0.5, 5, 6, c='#e0d0b0')
    chandelier(k, -1.5, 4.3, 0, 0.8, 1.2, 8, tiers=1)
    with k.at(5.5, 0, 5, -2.4): potted(k, 0, 0, 0, 2.2)

    # balcony
    k.m('lime', '#c8bca8'); k.box(-2, -0.5, -8.2, 8.6, 0.5, 3.9, b=0.04)
    k.m('tile', '#a8a090'); k.face((-6.2, 0.005, -6.3), (8.4, 0, 0), (0, 0, -3.8))
    k.m('lime', '#d8ccb8')
    balustrade(k, (-6.15, 0, -6.4), (-6.15, 0, -10.1), 1.1, 0.3, n=6); balustrade(k, (-6.15, 0, -10.1), (2.15, 0, -10.1), 1.1, 0.3, n=6); balustrade(k, (2.15, 0, -10.1), (2.15, 0, -6.4), 1.1, 0.3, n=6)
    for x in (-5, -2, 1): k.box(x, -2.5, -7.6, 0.6, 2, 2.4, b=0.05, top=(1, 1))
    for x in (-5.4, 1.4): urn(k, x, 0, -7.1, 0.9, flowers=('#e05a70', '#f0e0e0'))

    # palace exterior around the room
    with k.obj('outer', noao=True):
        # Facade grid centred on the doorway so no pilaster or band crosses it.
        with k.at(-2, -25.3, -6.4, PI):
            k.m('lime', STONE, uv=1.5)
            wall(k, 65, 50, 0.05, [opening(0, 25.3, 3, 3.8, 'seg', 10)]); k.box(0, -6, -0.03, 65, 6, 0.05, b=0)
            facade(k, 65, 50, 13, 8, False, True, 10, skip=lambda cx, f: (abs(cx) < 1 and f == 4))
            k.m('lime', '#e8dcc8'); k.frame(opening(0, 25.3, 3, 3.8, 'seg', 10), 0.4, 0, 0.3, closed=False)
        k.m('lime', STONE, uv=1.5); k.box(-2, -30, 10.5, 65, 54.7, 7, b=0); k.box(-2, 6, 0.3, 65, 18.7, 13.4, b=0, skip='n'); k.box(-2, -30, 0.3, 65, 29.5, 13.4, b=0, skip='n')
        k.box(-21, -0.5, 0.3, 27, 6.5, 13.4, b=0, skip='n'); k.box(19, -0.5, 0.3, 23, 6.5, 13.4, b=0, skip='n')
        k.m('roof', ROOF, uv=2); hip_roof(k, 65, 20, 12, 0.5, -2, 24.7, 3.8)
        turret(k, -34.5, -30, -6, 6, 62, 20, 16, True); turret(k, 30.5, -30, -6, 6, 58, 18, 16, True)
        turret(k, 8, 20, 6, 5, 25, 18, 14, True)
