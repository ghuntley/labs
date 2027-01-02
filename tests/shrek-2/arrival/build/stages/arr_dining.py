"""The royal banquet hall."""
from royal import *

AO = dict(rays=12, dist=3, strength=0.7)
OAK, RED, GILT, CRM = '#6a4428', '#a82830', '#d0a848', '#d8c8a8'
TOP = 0.9


def high_chair(k, w=0.75, h=1.6):
    royal_chair(k, '#a01c28', '#4a2616', h, w)
    k.m('gold', GILT); k.ball(0, h + 0.25, -w * 0.475 + 0.03, 0.06, 1.4, n=8)


def build(k):
    k.minbevel = 0.3
    R = Room(k, -8, -11, 8, 11, 11)
    k.m('tile', '#a89880', uv=1.5); R.floor(1.5)
    door = opening(0, 0, 3.2, 4.6, 'seg', 10)
    wins = [opening(x, 1.0, 3.0, 7.5, 'round', 14) for x in (-4.6, 0, 4.6)]
    k.m('damask', RED, uv=1.5); R.walls({'s': wins, 'w': [door], 'e': [door]}, 0.4)
    for sd in 'nsew':
        with R.side(sd) as w:
            cuts = [(x - 1.6, x + 1.6) for x in (-4.6, 0, 4.6)] if sd == 's' else [(-1.7, 1.7)] if sd in 'we' else [(-3.2, 3.2)]
            k.m('wood', OAK, uv=1.5); wainscot(k, w, 2.6, cuts, 1.4, True)
            for a, b in spans(w, cuts): k.box((a + b) / 2, 2.6, 0.08, b - a, 0.12, 0.2, b=0.02)
    k.m('plaster', CRM); room_trim(k, -8, -11, 8, 11, 10.2, 0.8, 0.5, 'crown')
    # coffered ceiling
    k.m('plaster', '#b8a080'); R.ceiling(2)
    k.m('wood', OAK)
    for x in (-4, 0, 4): k.box(x, 10.5, 0, 0.5, 0.5, 22, b=0.04)
    for z in range(-8, 9, 4): k.box(0, 10.5, z, 16, 0.5, 0.5, b=0.04)
    k.m('gold', GILT)
    for x in (-6, -2, 2, 6):
        for z in (-6, -2, 2, 6): k.cyl(x, 10.9, z, 0.5, 0.1, n=8)

    # great fireplace behind Shrek
    with k.at(0, 0, -10.3):
        fireplace(k, 6, 3.6, 1.4, CRM, 'lime', 3.6, 2.6, 11, 'lime', CRM)
        k.m('lime', '#e4d6bc')
        for s in (-1, 1): column(k, s * 2.5, 0.7, 3.5, 0.22, 0, 12)
        k.box(0, 3.6, 0.1, 6.4, 0.25, 1.6, b=0.04)
        with k.at(0, 3.85, 0.4): pediment(k, 5, 1.2, 0.5)
    logs(k, -0.8, 0.05, -10.3, 1.2); logs(k, 0.8, 0.05, -10.3, 1.2)
    # gilded eagle over the mantel
    with k.at(0, 6.6, -9.85), k.use('gold', GILT):
        k.ball(0, 0, 0.2, 0.45, 1.6, 0.7, 12); k.ball(0, 0.85, 0.3, 0.25, n=10); k.rod((0, 0.85, 0.5), (0, 0.75, 0.8), 0.1, 0.01, 6)
        k.prism([(-0.2, -0.5), (0.2, -0.5), (0.5, -1.4), (-0.5, -1.4)], 0.1, 0.25)
        for s in (-1, 1):
            for i in range(9):
                a = 0.15 + i * 0.14; L = 3.2 - i * 0.22
                with k.at(s * 0.3, 0.3, 0.15 + i * 0.01, rz=s * (a - 0.2) + (0 if s > 0 else PI)):
                    k.prism([(0, -0.12), (L * 0.8, -0.16), (L, 0), (L * 0.8, 0.16), (0, 0.12)], -0.03, 0.03)
    for s in (-1, 1):
        k.m('lime', CRM); k.box(s * 5.3, 0, -10, 1.2, 1.3, 1.2, b=0.04)
        urn(k, s * 5.3, 1.3, -10, 1.6, '#e0d4c0', flowers=('#e05a30', '#f0a030', '#c83a40'))
        candelabra(k, s * 2.2, 3.85, -10, 1.6)

    # tall windows behind Harold
    with R.side('s'):
        for x in (-4.6, 0, 4.6):
            window(k, x, 1.0, 3.0, 7.5, 'round', (CRM, 'plaster'), None, 0.25, (3, 5), True, 0.25)
            curtains(k, x, 3.0, 8.8, '#a01c28', 0, 0.3)
        for x in (-2.3, 2.3, -7.2, 7.2):
            k.m('plaster', CRM); k.box(x, 0, 0.15, 0.8, 10.2, 0.3, b=0.03)
    # balcony beyond the glass
    k.m('lime', CRM); k.box(0, -0.5, 13, 18, 0.5, 3.4, b=0); balustrade(k, (-9, 0, 14.5), (9, 0, 14.5), 1.1, 0.4, n=6)

    # side walls
    for sd in 'we':
        with R.side(sd):
            k.m('wood', '#4a2a18'); k.frame(door, 0.35, -0.1, 0.2, b=0.04, closed=False)
            with k.at(0, 4.9, 0.25): pediment(k, 4.4, 1.3, 0.3)
            crest(k, 0, 7.4, 0.05, 1.4, '#2c4a9a')
            for u in (-7.5, -4.2, 4.2, 7.5):
                picture(k, u, 5.2, 1.8 if abs(u) > 5 else 2.2, 2.6 if abs(u) > 5 else 1.7, 0.02, cell=(int(u) + (sd == 'e') * 3) % 8)
            for u in (-5.9, -2.6, 2.6, 5.9):
                with k.at(u, 3.4, 0, sc=1.8): sconce(k, 0, 0, 0)
            for u in (-7.5, -4.2, 4.2, 7.5):
                with k.at(u, 0, 0.6): chair(k, '#4a2616', '#8a1c28', 0.5, 1.5, 0.6, True)
    for sd, u in (('w', 9.8), ('e', -9.8)):
        with R.side(sd, 0.8): armour(k, u, 0, 0, 0, 1.1)

    # antechambers
    for s in (-1, 1):
        A = Room(k, min(s * 8.4, s * 12.5), -2.5, max(s * 8.4, s * 12.5), 2.5, 5.2)
        k.m('tile', '#8a8070'); A.floor(1, 0.4); k.m('plaster', '#8a7a68'); A.ceiling(2)
        k.m('plaster', '#c8b898' if s > 0 else '#6a5a58'); A.walls(None, 0.3, 'e' if s < 0 else 'w')
        if s > 0:
            with k.at(12, 0, 0, -PI / 2):
                table(k, 3, 0.8, 0.95, '#7a5a3a')
                for i in range(4): plate(k, -1 + i * 0.6, 0.95, 0, 0.25, '#c8c8d0', None); k.m('steel', '#c0c0c8'); k.lathe([(0.22, 0), (0.2, 0.12), (0.1, 0.22), (0, 0.24)], -1 + i * 0.6, 0.97, 0, 12, hard=80)
                k.m('copper', '#c87848')
                for i in range(5): k.cyl(-1.6 + i * 0.8, 2.4, -0.2, 0.2, 0.25, n=10)
        else:
            with A.side('n'): picture(k, 0, 2.6, 1.6, 2.0, cell=5)
            with A.side('s'): picture(k, 0, 2.6, 1.6, 2.0, cell=6)
            with A.side('w'):
                k.m('glow', '#3a4a70'); k.shape(opening(0, 1, 1.8, 3, 'round'), 0.02)
    double_door(k, 'doors', 3.2, 4.0, c='#5a3420', t=0.14)
    double_door(k, 'kdoors', 3.2, 4.0, c='#6a4a30', t=0.14, metal='#8a8a90')
    for s in (-1, 1):
        with k.at(s * 8.15, 0, 0, PI / 2): k.m('wood', '#4a2a18'); k.box(0, 4.0, 0, 3.3, 0.7, 0.3, b=0)

    # chandeliers, kept off the centre line so the overhead shot stays clear
    for x, z in ((-5, -5), (5, 5), (-5, 5), (5, -5)): chandelier(k, x, 6.5, z, 1.3, 4.5, 8, tiers=1 if x * z < 0 else 2)

    # carpet and table
    k.m('carpet', '#8a6a48', uv=2); k.face((-4, 0.01, 7), (8, 0, 0), (0, 0, -14))
    k.m('carpet', '#6a2a24')
    for s in (-1, 1): k.face((s * 3.7 - 0.3, 0.015, 7), (0.6, 0, 0), (0, 0, -14)); k.face((-4, 0.016, s * 6.7 + 0.3), (8, 0, 0), (0, 0, -0.6))
    k.m('wood', '#6a4024', uv=1.5)
    k.box(0, TOP - 0.1, 0, 2.2, 0.1, 8, b=0.03); k.box(0, TOP - 0.28, 0, 1.9, 0.18, 7.7, b=0.02)
    for z in (-3.2, 0, 3.2):
        k.lathe([(0.5, 0), (0.5, 0.1), (0.2, 0.2), (0.3, 0.4), (0.15, 0.6), (0.3, 0.7)], 0, 0, z, 12, hard=60); k.box(0, 0, z, 1.6, 0.1, 0.3, b=0.03)
    # place settings (Shrek's end is left free for the etiquette game)
    for x, z, dx, dz in ((0, 3.55, 1, 0), (-0.75, -2, 0, 1), (0.75, 2, 0, 1)):
        plate(k, x, TOP, z, 0.2); goblet(k, x + dx * 0.3 - dz * 0.2 * (1 if x > 0 else -1), TOP, z + dz * 0.3 - dx * 0.2, s=1.3)
        k.m('steel', '#c8c8d0')
        for o in (-0.28, 0.28): k.box(x + dx * o, TOP, z + dz * o, 0.02 + dz * 0.2, 0.01, 0.02 + dx * 0.2, b=0)
    for x, z in ((-0.85, 3.6), (0.85, -3.0), (-0.85, 0.8)):
        k.m('glow', '#ff8a40'); k.lathe([(0.06, 0), (0.09, 0.1), (0.05, 0.2)], x, TOP, z, 10, hard=80)
        k.m('gold', GILT); k.cyl(x, TOP, z, 0.07, 0.02, n=10)
    with k.at(-1.85, 0, -2, PI / 2): high_chair(k)
    with k.at(1.85, 0, 2, -PI / 2): high_chair(k)
    with k.obj('chair_n', (0, 0, -5.0), solo=True, aodist=0.6): high_chair(k, 1.0, 1.8)
    with k.obj('chair_s', (0, 0, 5.0), solo=True, aodist=0.6), k.at(yaw=PI): high_chair(k, 0.8, 1.8)

    # the feast, in prop space (origin on the table top). The strip at x=0.6, |z|<1.5 is left for the tasting dishes.
    with k.obj('prop_feast', solo=True, aodist=0.4):
        spots = [(-0.3, -2.9, 'roast'), (0.35, -2.3, 'fruit'), (-0.1, -1.7, 'cake'), (-0.3, -1.0, 'fish'), (-0.35, -0.2, 'roast'), (-0.3, 0.6, 'fruit'), (-0.2, 1.4, 'pie'), (0.2, 2.0, 'roast'), (-0.4, 2.6, 'cake'), (0.3, 2.9, 'bread'), (0.5, -3.0, 'bread'), (-0.6, 3.3, 'fruit')]
        for x, z, kind in spots:
            if kind == 'roast': roast(k, x, 0, z, 1.1)
            elif kind == 'fruit': fruit(k, x, 0, z, 0.24)
            elif kind == 'cake': cake3(k, x, 0, z, 1.2, k.r.choice(['#f0c0d0', '#f0e0a0', '#c0e0c0']))
            elif kind == 'fish':
                plate(k, x, 0, z, 0.3, '#c8c8d0', None); k.m('gloss', '#d88a60'); k.ball(x, 0.1, z, 0.12, 0.6, 2.2, 10); k.ball(x, 0.1, z + 0.3, 0.08, 0.3, 1, 6)
            elif kind == 'pie':
                plate(k, x, 0, z, 0.28); k.m('cake', '#d09a50'); k.cyl(x, 0.02, z, 0.22, 0.1, 0.24, 14, b=0.03)
            else:
                basket(k, x, 0, z, 0.2, 0.12, False)
                for i in range(4): bread(k, x + math.cos(i * 1.6) * 0.08, 0.1, z + math.sin(i * 1.6) * 0.08)
        for i in range(14):
            x, z = k.r.uniform(-0.9, 0.9), k.r.uniform(-3.6, 3.6)
            if (x > 0.3 and abs(z) < 1.6) or any(math.hypot(x - a, z - b) < 0.4 for a, b, _ in spots) or any(math.hypot(x - a, z - b) < 0.45 for a, b in ((0, 3.55), (-0.75, -2), (0.75, 2))): continue
            bowl(k, x, 0, z, 0.13, '#f0ece0', k.r.choice(['#6a8a30', '#c86a20', '#8a2a3a', '#e0c060']))
    with k.obj('mess', noao=True, noshadow=True):
        for i in range(40):
            x, z = k.r.uniform(-1.05, 1.05), k.r.uniform(-3.9, 3.9)
            k.m('gloss', k.r.choice(['#c86a20', '#6a8a30', '#f0e0c0', '#a02a30', '#e0b040']))
            r = k.r.uniform(0.06, 0.2); k.slab([(x + math.cos(a) * r * k.r.uniform(0.6, 1.3), z + math.sin(a) * r * k.r.uniform(0.6, 1.3)) for a in np.linspace(0, TAU, 9)[:-1]], 0, 0.015)
            if i % 3 == 0: k.blob(x, 0.03, z, 0.05, sub=0)
        for i in range(30):
            x, z = k.r.uniform(-3.5, 3.5), k.r.uniform(-6.5, 6.5)
            if abs(x) < 1.2 and abs(z) < 4.1: continue
            k.m('gloss', k.r.choice(['#c86a20', '#6a8a30', '#f0e0c0', '#a02a30']))
            r = k.r.uniform(0.1, 0.3); k.slab([(x + math.cos(a) * r * k.r.uniform(0.6, 1.3), z + math.sin(a) * r * k.r.uniform(0.6, 1.3)) for a in np.linspace(0, TAU, 9)[:-1]], -TOP + 0.015, -TOP + 0.03)
