# Siri's flat: sparse, orderly, lived in by someone who watches more than he keeps.
from tk import *

export.HERO |= {'laminate'}

@world('flat')
def flat(s):
    day = s.v == 'day'; on = 0.0 if day else 1.0; H = 3.0; R = s.R
    s.density = 22; s.xkey = 0.16 if day else 0.075; s.vol = (-4, 0, -3.5, 4, 3, 3.5)
    wall = Mat('plaster', '#b9b4ab'); trimc = paint('#3b3a38', 0.45); wal = Mat('walnut'); oak = Mat('oak', '#d8c8b0')
    wins = [(x, 0.25, 2.0, 2.45) for x in (-2.3, 0, 2.3)]
    s.room(Mat('laminate', '#c8b8a8'), wall, Mat('plaster', '#cfcac2'), skirt='flat', trimc=trimc, depth=0.3,
           holes=lambda w: wins if w.faces(S_) else [], reveal=Mat('concrete', '#a8a49c'))
    N, S, E, W = s.side('n'), s.side('s'), s.side('e'), s.side('w')
    frame = metal('#2c2e30', 0.4)
    with N:
        for x, y0, w, h in wins:
            s.glazing(x, y0, w, h, cols=2, rows=1, frame=frame, z=-0.2, t=0.045, bar=0.02)
            s.box(frame, x - w / 2, 2.15, -0.23, x + w / 2, 2.19, -0.17, 0.004)
            s.box(Mat('concrete', '#b0aca4'), x - w / 2 - 0.02, y0 - 0.04, -0.3, x + w / 2 + 0.02, y0 + 0.01, 0.05, 0.008)
            # outside sill and the slab edge
            s.box(Mat('concrete', '#8a8884'), x - 1.15, -0.4, -0.9, x + 1.15, 0.1, -0.3, 0.01)
        # roller blinds, one half drawn
        for x, drop in ((-2.3, 0.5), (0, 0.12), (2.3, 0.3)):
            s.box(paint('#d8d4cc'), x - 1.0, 2.6, -0.14, x + 1.0, 2.7, -0.04, 0.01)
            two(s, cloth('#cfc8ba'), quad((x - 0.96, 2.6 - drop, -0.09), (1.92, 0, 0), (0, drop, 0)))
            s.box(frame, x - 0.96, 2.58 - drop, -0.1, x + 0.96, 2.6 - drop, -0.08, 0)
        if day: s.wash((0, 1.5, 0.4), 6.5, 2.2, (0, -0.1, 1), '#dce8ff', 5, key=True)
        else: s.wash((0, 1.5, 0.4), 6.5, 2.2, (0, -0.1, 1), '#5878c8', 1.6, key=True)
    s.vista('bg_day' if day else 'bg_night', 0, -6 if day else -4, -70, 150, e=1.5 if day else 1.3, curve=1.9)
    # a nearer tower for parallax
    s.tower(-34, -48, 16, 14, 90, y=-70, c='#ffc890', e=1.0, on=0.35, beacon=False, tiers=1, ry=0.2)
    s.tower(30, -55, 18, 14, 84, y=-70, c='#c8d8ff', e=0.9, on=0.3, beacon=False, tiers=1, ry=-0.15)

    # ceiling: a dropped band along the window hiding a light slot, and a track
    s.box(Mat('plaster', '#cfcac2'), -3.9, H - 0.18, -3.4, 3.9, H, -2.9, 0.01, skip='Yz')
    s.box(lampc(3000, 3), -3.6, H - 0.185, -2.98, 3.6, H - 0.18, -2.95, 0)
    if on: s.strip((-3.4, H - 0.25, -2.9), (3.4, H - 0.25, -2.9), 3000, 0.5 * LK, d=(0, -1, 0.2), key=False)
    s.box(frame, -2.5, H - 0.03, 1.2, 2.5, H, 1.24, 0.004)
    for x in (-1.6, 1.8):
        s.rod(frame, (x, H, 1.22), (x, H - 0.1, 1.22), 0.01); s.cyl(frame, x, H - 0.24, 1.22, 0.04, 0.14, 12); s.add(lampc(3200, 8), disc(0.03, 12).flip(), T(x, H - 0.242, 1.22))
        if on: s.spot((x, H - 0.3, 1.22), (0, -1, 0.35), 3200, 1.6 * LK, 70, 30, key=False)

    # ---- west: sofa, slatted wall, shelves
    with W:
        cx = W.local(-3.9, 0.6)[0]
        s.box(paint('#1c1a18', 0.8), cx - 1.5, 0, 0, cx + 1.5, H, 0.01, 0, skip='z')
        for i in range(40):
            x = cx - 1.46 + i * 0.075; s.box(wal, x - 0.022, 0, 0.01, x + 0.022, H, 0.04, 0.004, skip='z')
        s.pic('art4', cx, 1.75, 1.0, z=0.04, w=1.5, frame='black')
        if on: s.spot_at((cx, H - 0.1, 1.0), (cx, 1.7, 0), 3000, 1.2 * LK, 60, key=False)
    s.fitput('sofa2', -3.3, 0.6, E_, 2.1, 0.9, 0.82)
    s.put('pillow1', -3.45, 0.5, -0.1, E_ + 0.3, rx=1.2, tint='#b08a60'); s.put('pillow1', -3.45, 0.5, 1.3, E_ - 0.4, rx=1.25, tint='#6a7078')
    s.rug('rug0', -2.2, 0.6, 2.9, 2.1, E_)
    s.desk(-2.1, 0.6, E_, 1.2, 0.6, 0.4, top=wal, leg=frame)
    s.cb(wal, -2.1, 0.12, 0.6, 0.5, 0.02, 1.05, 0.004)
    s.put('bookstack', -2.1, 0.4, 0.25, 1.3, 0.8); s.put('mug', -2.0, 0.4, 0.85, 2.0); s.put('bowl', -2.15, 0.4, 1.0, 0, 0.8)
    s.put('papers', -2.05, 0.4, 0.6, 1.2, lod=1)
    s.shade_lamp(-3.5, 0, 2.4, 1.6, 2700, 2.6 * on, r=0.22)
    s.put('bookstack', -3.0, 0, 2.0, 0.4, 1.2)

    # ---- east: desk and shelving
    s.desk(3.45, -0.6, W_, 1.6, 0.72, 0.75, top=oak, leg=frame, kind='slab')
    with s.at(3.45, 0.75, -0.6, W_):
        s.cb(wal, 0.55, -0.75, 0, 0.4, 0.6, 0.6, 0.008)
        for j in range(3): s.box(wal.k(0.9), 0.36, -0.73 + j * 0.19, 0.3, 0.74, -0.55 + j * 0.19, 0.315, 0.004); s.box(frame, 0.5, -0.6 + j * 0.19, 0.315, 0.6, -0.59 + j * 0.19, 0.33, 0)
        s.put('mon0', -0.1, 0, -0.15, 0.05, light=0.6 if on else 0.2); s.put('keyboard', -0.1, 0, 0.12, 0.05)
        s.put('papers', 0.5, 0, 0.1, 0.3); s.put('mug', 0.32, 0, -0.05, 1); s.put('bookstack', -0.6, 0, -0.15, 0.2, 0.8)
        s.put('desklamp', 0.62, 0, -0.2, -0.6, 0.8)
        if on: s.spot((0.5, 0.45, -0.05), (-0.2, -1, 0.3), 3000, 1.0 * LK, 100, 50, key=False)
    s.put('officechair', 2.75, -0.6, E_ + 0.3)
    with E:
        cx = E.local(3.9, -0.6)[0]
        s.wallshelf(cx, 1.55, 1.5, 0.24, oak); s.put('books1', cx - 0.4, 1.55, 0.12); s.put('vase2', cx + 0.3, 1.55, 0.12, 0, 0.7); s.put('plant3', cx + 0.6, 1.55, 0.12)
        s.pic('art1', cx - 0.05, 2.15, 0.6, w=0.9, frame='black')
        cx = E.local(3.9, 1.8)[0]
        s.shelving(cx - 0.8, cx + 0.8, 2.2, 0.34, 5, wal, items=['books0', 'books1', 'books2'])
    # ---- south: sideboard, picture, door
    with S:
        cx = S.local(-1.5, 3.4)[0]
        s.against('modcab', cx, sc=(0.95, 1.25, 0.9))
        s.put('vase', cx - 0.8, 0.685, 0.25); s.put('bookstack', cx + 0.5, 0.685, 0.25, 0.2); s.put('bowl', cx - 0.1, 0.685, 0.25, 0, 2.0)
        s.pic('art0', cx, 1.75, 1.05, w=1.5, frame='wood')
        if on: s.spot_at((cx, H - 0.1, 1.1), (cx, 1.7, 0), 3000, 1.2 * LK, 60, key=False)
        dx = S.local(1.8, 3.4)[0]
        s.door(dx, 1.0, 2.2, mat=paint('#8c8880', 0.4), frame=trimc, kind='metal', handle=chrome(r=0.25), light='#60c0ff')
        s.box(wal, dx + 0.9, 1.6, 0, dx + 1.7, 1.7, 0.03, 0.005)
        for i in range(4): s.rod(frame, (dx + 1.0 + i * 0.2, 1.65, 0.03), (dx + 1.0 + i * 0.2, 1.68, 0.1), 0.01)
        # a coat on one hook
        m = displace(superellipsoid(0.42, 0.85, 0.14, 0.5, 0.6), 0.02, 6, 3); s.add(cloth('#3a3c40', 'tweed'), m, T(dx + 1.2, 1.22, 0.1))
        s.put('duffel', dx + 1.3, 0, 0.25, 0.1, 0.9)
    s.put('plant', -3.5, 0, -2.9, 0.5, fit=1.5); s.put('plant2', 3.5, 0, -2.9, 2.0, fit=1.2)
    # the ConSensus windows tint the room
    for e in s.G['extras']:
        if e['k'] == 'screen': s.lamp(e['x'], e['y'], e['z'] + 0.3, '#%06x' % e['color'], 0.35 if on else 0.1, r=4, key=False, shadow=False)
    if on: s.lamp(0.3, 1.8, -0.6, '#70a0ff', 0.4, r=4, key=False, shadow=False)
    s.skirting_dirt(0.18)
    s.probe(0, 1.5, 0, (-3.9, 0, -3.4, 3.9, 3, 3.4))
    if day:
        s.sky(top='#6a90c8', hor='#c8d4e0', bot='#504840', i=3.0); s.sun((0.45, 0.55, -0.7), 5200, 9.0, 0.012)
        for x in (-2.3, 0, 2.3): s.shaft((x, 1.8, -3.4), (x - 1.5, 0, -1.1), 0.9, '#fff0d8', 0.035)
        s.look(exp=1.0, vig=0.28, dens=0.004, bloom=0.06, hemi=0.9, hemiC=0xe8e4e0, power=1.2, lightK=1)
        s.data(lampK=0.12, day=1, live=0.5)
    else:
        s.sky(top='#101830', hor='#303850', bot='#101018', i=0.6)
        s.look(exp=1.15, vig=0.4, dens=0.006, bloom=0.08, hemi=0.7, hemiC=0x8090b8, power=0.5, lightK=1, fill=0.22)
        s.data(lampK=1.0, day=0, live=0.6)
    s.cam((0.4, 1.6, 1.6), (0, 1.4, -3)); s.cam((2.5, 1.6, 2.5), (-3, 1, -1)); s.cam((-2, 1.6, -2), (3, 1, 2))
