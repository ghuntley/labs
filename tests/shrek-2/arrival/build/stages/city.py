"""Modular kit for the boulevard. Buildings are 12 m wide, front on z=0 facing +Z, 12 m deep."""
from royal import *

AO = dict(rays=8, dist=3, strength=0.6)
WALLS = ['#efe2c8', '#e8d0b8', '#dcd8e4', '#f0dcc0', '#e4d8c0', '#d8e0d0']
ROOFS = [('#a8603e', 'roof'), ('#8a5040', 'roof'), ('#5e6a80', 'slate'), ('#b06a44', 'roof')]
AWN = ['#8a2a3a', '#2a5a4a', '#2c4a8a', '#a86a2a', '#5a3a7a', '#3a6a8a']
W, D = 12, 12


def shopfront(k, i, wallc):
    """Ground floor: arched display windows either side of a door. Sign board at y=4.6."""
    acc = AWN[i % len(AWN)]
    with k.use('paint', acc): k.box(0, 0, 0.1, W - 0.6, 5.4, 0.3, b=0, skip='nb')
    for x in (-3.4, 3.4):
        o = opening(x, 0.7, 3.6, 3.0, 'seg' if i % 2 else 'round', 10)
        with k.use('lamp', '#d8a060'): k.shape(o, 0.27)
        with k.use('gold', '#c8a050'): k.frame(o, 0.12, 0.25, 0.4, b=0, closed=False); k.box(x, 0.7, 0.32, 0.07, 2.9, 0.07, b=0, skip='nb'); k.box(x, 2.4, 0.32, 3.6, 0.07, 0.07, b=0, skip='n')
        with k.use('paint', k.tint(acc, 0.7)): k.box(x, 0.1, 0.3, 3.8, 0.55, 0.15, b=0, skip='n')
        # silhouettes of wares in the window
        for j in range(3):
            px = x - 1.1 + j * 1.1
            with k.use('paint', k.r.choice(['#6a3a4a', '#3a4a6a', '#7a5a2a', '#4a6a4a'])):
                if i % 3 == 0: k.shape([(px - 0.35, 0.9), (px + 0.35, 0.9), (px + 0.12, 1.8), (px + 0.25, 2.2), (px - 0.25, 2.2), (px - 0.12, 1.8)], 0.29); k.shape(circle(0.13, 8, px, 2.35), 0.29)
                elif i % 3 == 1: k.shape([(px - 0.4, 0.9), (px + 0.4, 0.9), (px + 0.3, 1.3 + j * 0.2), (px - 0.3, 1.3 + j * 0.2)], 0.29); k.shape(circle(0.25, 8, px, 1.6 + j * 0.2), 0.29)
                else: k.shape(star(0.4, 5, 0.45, px, 1.6 + (j % 2) * 0.3), 0.29)
        if i % 2 == 0: awning(k, 4.0, 1.5, 0.7, acc, '#f4ecdc', 3.9, x)
    o = opening(0, 0, 1.8, 3.2, 'round', 8)
    with k.use('wood', '#5a3a24'): k.shape(o, 0.28)
    with k.use('lamp', '#c89050'): k.shape(opening(0, 1.2, 1.2, 1.7, 'round', 6), 0.3)
    with k.use('gold', '#c8a050'): k.frame(o, 0.12, 0.25, 0.4, b=0, closed=False)
    if i % 2 == 1:  # domed canopy over the door
        with k.use('cloth', acc): k.lathe([(1.4, 3.0), (1.3, 3.4), (0.9, 3.9), (0, 4.1)], 0, 0, 0.25, 10, PI, TAU, hard=70); k.lathe([(1.4, 2.8), (1.4, 3.0)], 0, 0, 0.25, 10, PI, TAU)
    with k.use('gold', '#c8a050'): k.box(0, 4.05, 0.3, 8.4, 1.25, 0.12, b=0, skip='n')
    with k.use('paint', TRIM): k.box(0, 5.4, 0.3, W, 0.4, 0.7, b=0.05)
    for f in (-1, 1):
        with k.use('stucco', '#b06a44'): k.cyl(f * 1.5, 0, 0.7, 0.3, 0.6, 0.4, 8)
        with k.use('leaf', '#4a7a34'): k.blob(f * 1.5, 1.0, 0.7, 0.45, (1, 1.2, 1), 0.2, sub=1)


def upper(k, i, floors, wallc, fam='stucco'):
    h = 5.8 + floors * 4
    with k.use(fam, wallc): k.box(0, 0, -D / 2, W, h, D, b=0, skip='b')
    bays = 3 if i % 2 else 4; bw = W / bays
    for f in range(floors):
        y = 6.6 + f * 4
        for b in range(bays):
            x = -W / 2 + (b + 0.5) * bw; win(k, x, y, 1.4, 2.4, ('round', 'gothic', 'flat')[i % 3], f == 0 and i % 2 == 1)
            if i % 3 == 2:
                with k.use('boards', AWN[(i + 2) % 6]):
                    for s in (-1, 1): k.box(x + s * 1.15, y, 0.06, 0.6, 2.4, 0.08, b=0, skip='n')
            if f == 0 and i % 2 == 0:
                with k.use('wood', '#6a4a30'): k.box(x, y - 0.4, 0.3, 1.7, 0.35, 0.4, b=0, skip='n')
                for j in range(4):
                    with k.use('icing', ('#e04a5a', '#f0c040', '#f080b0', '#ffffff')[(i + j) % 4]): k.blob(x - 0.6 + j * 0.4, y + 0.02, 0.3, 0.2, amp=0.3, sub=0)
        with k.use('paint', TRIM): k.box(0, y + 3.0 if f < floors - 1 else h - 0.5, 0.15, W, 0.3 if f < floors - 1 else 0.6, 0.4 if f < floors - 1 else 0.9, b=0, skip='n')
    if i % 2 == 1:  # balcony
        with k.use('paint', TRIM): k.box(0, 5.9, 0.7, 4, 0.2, 1.4, b=0)
        with k.use('metal', '#3a3a40'):
            k.box(0, 7.0, 1.35, 4, 0.06, 0.06, b=0)
            for j in range(11): k.box(-2 + j * 0.4, 6.1, 1.35, 0.04, 0.9, 0.04, b=0, skip='tb')
    with k.use('paint', TRIM):
        for s in (-1, 1): k.box(s * (W / 2 - 0.25), 0, 0.15, 0.5, h, 0.4, b=0, skip='nb')
    return h


def shop(k, i):
    wallc = WALLS[i % 6]; rc, rf = ROOFS[i % 4]; floors = (1, 2, 2, 1, 3, 2)[i]
    with k.obj(f'lib_shop{i}', solo=True, aodist=2.5, h=5.8 + floors * 4):
        h = upper(k, i, floors, wallc, 'lime' if i in (1, 4) else 'stucco'); shopfront(k, i, wallc)
        kind = i % 6
        if kind in (0, 3):
            with k.use(rf, rc): gable_roof(k, W, D, 5, 0.4, 0.25, 0, h, -D / 2, gable=('stucco', wallc))
            for x in (-3, 3):
                with k.at(x, h + 0.8, -1.6): dormer(k, 1.8, 1.8, 3, ('stucco', wallc), (rf, rc), lit(k))
        elif kind == 1:
            with k.use(rf, rc): hip_roof(k, W, D, 3.5, 0.3, 0, h, -D / 2, mansard=1.5)
            for x in (-3.5, 0, 3.5):
                with k.at(x, h + 0.6, -0.6): dormer(k, 1.6, 1.8, 2, ('stucco', wallc), (rf, rc), lit(k))
        elif kind == 2:
            with k.use('stucco', wallc): k.prism([(-W / 2, h), (W / 2, h), (W / 2, h + 1), (3, h + 1), (3, h + 2.5), (1.5, h + 2.5), (1.5, h + 4), (-1.5, h + 4), (-1.5, h + 2.5), (-3, h + 2.5), (-3, h + 1), (-W / 2, h + 1)], -0.5, 0)
            with k.use(rf, rc), k.at(0, h, -D / 2 - 0.3, PI / 2): gable_roof(k, D - 0.6, W - 0.4, 4, 0, 0.2)
            win(k, 0, h + 0.6, 1.2, 1.8, 'round')
        elif kind == 4:
            with k.use(rf, rc): hip_roof(k, W, D, 5, 0.4, 0, h, -D / 2)
            turret(k, W / 2 - 1.5, h - 4, -1, 2, 7, 7, 12, wins=3)
        else:
            with k.use('stucco', wallc): k.box(0, h, -0.3, W, 1.2, 0.5, b=0)
            with k.use('paint', TRIM): pediment(k, 7, 2.2, 0.5, 0, h + 0.1, 0.3); merlons(k, -W / 2, W / 2, h + 1.2, -0.3, 1.5, 0.4)
        chimney(k, -3.5, h, -8, 5.5, 1.1, '#b08a70')


def mansion(k, i):
    wallc = ('#f2e8d8', '#ecdcc8')[i]; rc, rf = ROOFS[i * 3 % 4]
    with k.obj(f'lib_mansion{i}', solo=True, aodist=3):
        w, d, h = 18, 12, 9
        with k.use('stucco', wallc): k.box(0, 0, -d / 2, w, h, d, b=0, skip='b')
        with k.use(rf, rc): hip_roof(k, w, d, 5, 0.6, 0, h, -d / 2)
        for x in (-7, -4.5, 4.5, 7):
            for y in (1.2, 5.4): win(k, x, y, 1.3, 2.4, 'round' if i else 'gothic')
        with k.use('paint', TRIM):
            k.box(0, 4.5, 0.1, w, 0.3, 0.3, b=0, skip='n'); k.box(0, h - 0.4, 0.2, w + 0.4, 0.5, 0.6, b=0)
            for x in (-2.6, -1, 1, 2.6): column(k, x, 2.2, 7.5, 0.3, 0.5, 10)
            k.box(0, 0, 1.4, 7, 0.5, 3, b=0); k.box(0, 8, 1.4, 7, 0.8, 3, b=0); pediment(k, 7, 2.4, 3, 0, 8.8, 2.9)
        with k.use('wood', '#5a3a24'): k.shape(opening(0, 0.5, 2, 3.4, 'round', 8), 0.05)
        win(k, 0, 5.4, 1.6, 2.2, 'round')
        if i: turret(k, w / 2, 0, -1, 2.4, 12, 8, 12, wins=3)
        else:
            with k.use('stucco', wallc): k.cyl(-w / 2, 0, -3, 3, h + 2, n=12, cap=False)
            with k.use(rf, rc): spire(k, -w / 2, h + 2, -3, 3.2, 4, 12)


def estate_gate(k):
    with k.obj('lib_gatewall', solo=True, aodist=1.5):
        for f in (-1, 1):
            with k.use('stucco', '#f0e6d6'): k.box(f * 9, 0, 0, 12, 2.2, 0.5, b=0.04)
            with k.use('roof', '#a8603e'): k.box(f * 9, 2.2, 0, 12, 0.25, 0.8, b=0, top=(1, 0.3))
            with k.use('lime', STONE): k.box(f * 3, 0, 0, 1.1, 3.6, 1.1, b=0.05)
            with k.use('paint', TRIM): k.box(f * 3, 3.6, 0, 1.4, 0.25, 1.4, b=0); k.ball(f * 3, 4.2, 0, 0.4, n=8)
            with k.use('leaf', '#3e6a2c'): k.box(f * 9, 0, -1.2, 12, 3.2, 1.4, b=0, skip='b')
        with k.use('gold', '#c8a048'):
            k.tube([(px, 3.4 + py * 0.5, 0) for px, py in arc(0, 0, 2.5, 0, PI, 10)], 0.07, 5)
            k.tube([(px, 2.6 + py * 0.4, 0) for px, py in arc(0, 0, 2.5, 0, PI, 10)], 0.05, 5)
            for j in range(-6, 7): k.box(j * 0.4, 0.1, 0, 0.06, 2.6 + 0.4 * math.sqrt(max(0, 6.25 - (j * 0.4) ** 2)), 0.06, b=0, skip='tb')
            k.box(0, 0.3, 0, 5, 0.08, 0.08, b=0); k.box(0, 2.2, 0, 5, 0.08, 0.08, b=0)
            for f in (-1, 1): scroll(k, f * 1.2, 1.3, 0, 1.2, f, 0.05)


def far_block(k, i):
    with k.obj(f'lib_far{i}', noao=True):
        wallc = WALLS[(i * 2) % 6]; rc, rf = ROOFS[i % 4]; w, h = 10 + i * 2, 9 + i * 3
        with k.use('stucco', wallc): k.box(0, -2, 0, w, h + 2, 10, b=0, skip='bt')
        with k.use(rf, rc): hip_roof(k, w, 10, 5, 0.4, 0, h, 0)
        for s in range(4):
            with k.at(yaw=s * PI / 2):
                zz = 5 if s % 2 == 0 else w / 2
                for r in range(int(h / 4)):
                    for c in (-1, 1):
                        on = lit(k, 0.5)
                        with k.use('lamp' if on else 'window', '#e8a858' if on else '#2c3448'): k.shape(opening(c * 2.4, 1.5 + r * 4, 1.4, 2.2, 'round', 4), zz + 0.05)
        if i == 2: turret(k, w / 2, 0, 5, 2, h + 4, 7, 8, wins=0, pennant=False)


def build(k):
    k.minbevel = 1.0
    for i in range(6): shop(k, i)
    for i in range(2): mansion(k, i)
    estate_gate(k)
    # dressing for exposed side walls at corners: 12 m wide, 13.8 m tall, facing +Z
    with k.obj('lib_side', noao=True):
        with k.use('paint', '#2a5a4a'): k.box(0, 0, 0.1, W - 0.6, 5.4, 0.3, b=0, skip='nb')
        for x in (-3.4, 0, 3.4):
            o = opening(x, 0.7, 2.8, 3.0, 'round', 8)
            with k.use('lamp', '#d8a060'): k.shape(o, 0.27)
            with k.use('gold', '#c8a050'): k.frame(o, 0.12, 0.25, 0.4, b=0, closed=False); k.box(x, 0.7, 0.32, 0.07, 2.9, 0.07, b=0, skip='nb')
            awning(k, 3.1, 1.3, 0.7, '#2a5a4a', '#f4ecdc', 3.9, x)
        with k.use('paint', TRIM):
            k.box(0, 5.4, 0.3, W, 0.4, 0.7, b=0); k.box(0, 9.6, 0.15, W, 0.3, 0.4, b=0, skip='n'); k.box(0, 13.3, 0.2, W, 0.6, 0.9, b=0, skip='n')
            for s in (-1, 1): k.box(s * (W / 2 - 0.25), 0, 0.15, 0.5, 13.8, 0.4, b=0, skip='nb')
        for f in range(2):
            for x in (-4, 0, 4): win(k, x, 6.6 + f * 4, 1.4, 2.4, 'round')
    for i in range(3): far_block(k, i)
    with k.obj('lib_lamp', noao=True):
        grand_lamp(k, 0, 0, 5)
        with k.use('cloth', BLUE): k.box(0.45, 2.6, 0, 0.6, 1.4, 0.03, b=0)
        with k.use('cloth', YEL): k.box(0.45, 3.1, 0, 0.6, 0.25, 0.05, b=0)
    with k.obj('lib_planter', noao=True):
        with k.use('lime', STONE): k.lathe([(0.9, 0), (0.9, 0.35), (0.75, 0.35), (0.75, 0.25)], n=10)
        with k.use('leaf', '#4a7a34'): k.lathe([(0.78, 0.3), (0.5, 0.45), (0.2, 0.4)], n=10, hard=80)
        for j in range(8):
            a = j * 0.785
            with k.use('icing', ('#e04a5a', '#f0c040')[j % 2]): k.blob(math.cos(a) * 0.55, 0.45, math.sin(a) * 0.55, 0.13, amp=0.2, sub=0)
    with k.obj('lib_cafe', noao=True):
        with k.use('metal', '#3a3a40'): k.cyl(0, 0, 0, 0.05, 0.75, n=6); k.cyl(0, 0, 0, 0.3, 0.04, n=8)
        with k.use('marble', '#f0e8e0'): k.cyl(0, 0.75, 0, 0.5, 0.04, n=14)
        for f in (-1, 1):
            with k.at(f * 0.8, 0, 0, -f * PI / 2): chair(k, '#3a3a40', None, 0.45, 0.95, 0.45, fam='metal')
        with k.use('wood', '#8a6a40'): k.rod((0, 0.8, 0), (0, 2.6, 0), 0.03, n=5)
        for j in range(8):
            with k.use('fabric', '#c84a4a' if j % 2 else '#f4ecdc'): k.lathe([(1.4, 2.2), (0, 2.7)], n=1, a0=j * TAU / 8, a1=(j + 1) * TAU / 8); k.lathe([(0, 2.68), (1.4, 2.18)], n=1, a0=j * TAU / 8, a1=(j + 1) * TAU / 8)

    # city gate at the origin, 16 m opening
    for f in (-1, 1):
        with k.obj('gate_e' if f > 0 else 'gate_w', solo=True, aodist=3):
            with k.use('lime', STONE, uv=1.5): k.box(f * 11, 0, 0, 6, 17, 8, b=0.1); k.box(f * 60, -1, 0, 92, 11, 4, b=0, skip='b')
            with k.use('paint', TRIM):
                k.box(f * 11, 16.5, 0, 6.8, 0.8, 8.8, b=0); merlons(k, min(f * 14, f * 100), max(f * 14, f * 100), 10, 1.7, 2.2)
                k.box(f * 57, 9.4, 2.1, 86, 0.6, 0.6, b=0)
            turret(k, f * 17, 0, 1, 4.0, 19, 13, 16, True)
            for x in (50, 90): turret(k, f * x, -1, 0, 3.2, 13, 9, 12, wins=2)
            royal_banner(k, f * 11, 15, 4.2, 2.6, 9)
            with k.at(0, 0, 0, PI): royal_banner(k, -f * 11, 15, 4.2, 2.6, 9)
    with k.obj('gate_arch', solo=True, aodist=3):
        o = opening(0, 0, 16, 12.5, 'seg', 14)
        with k.use('lime', STONE, uv=1.5): k.prism([(-8.1, 9.6)] + o[1:-1] + [(8.1, 9.6), (8.1, 17), (-8.1, 17)], -3, 3)
        for yaw in (0, PI):
            with k.at(0, 0, 0, yaw):
                with k.use('paint', TRIM): k.frame(o[1:-1], 0.9, 2.9, 3.4, b=0.05, closed=False); k.box(0, 16.5, 3.1, 16.4, 0.8, 0.8, b=0); merlons(k, -8, 8, 17.3, 3.1, 2)
                crest(k, 0, 14.6, 3.0, 2.2, BLUE)
        with k.use('metal', '#444448'):
            for j in range(-5, 6): k.box(j, 11.0, 0, 0.15, 1.8, 0.15, b=0)
            k.box(0, 11.3, 0, 11, 0.15, 0.15, b=0)
    # welcome shield on a post
    with k.obj('welcome', solo=True, aodist=1):
        with k.use('wood', '#6a4a30'): k.box(0, -0.5, -0.1, 0.3, 5, 0.3, b=0.03)
        sh = [(0, 2.2), (1.1, 2.9), (1.6, 4.0), (1.6, 5.8), (0.8, 5.6), (0, 6.0), (-0.8, 5.6), (-1.6, 5.8), (-1.6, 4.0), (-1.1, 2.9)]
        with k.use('wood', '#8a5a30'): k.prism(sh, 0.05, 0.2, b=0.04)
        with k.use('gold', '#d8b050'): k.frame(sh, 0.12, 0.05, 0.26, b=0.02)
    # rooftop billboard
    with k.obj('billboard', noao=True):
        with k.use('metal', '#3a3a40'):
            for x in (-5, 0, 5): k.box(x, 0, -0.3, 0.3, 9, 0.3, b=0); k.beam((x, 0, -3), (x, 6, -0.3), 0.2, bev=0)
            k.box(0, 2.6, 0.4, 14, 0.15, 1.2, b=0)
        with k.use('wood', '#3a2a40'): k.box(0, 3, -0.1, 14, 6.5, 0.3, b=0)
        with k.use('paint', '#b02a4a'): k.prism([(px * 3.6, 10.2 + py * 1.1) for px, py in circle(1, 24)], -0.2, 0.1)
    with k.obj('palace_far', noao=True, noshadow=True): palace(k, False)
