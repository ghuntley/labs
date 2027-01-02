"""Rooms seen through windows, modelled with the kit and path traced into a 4x4 atlas for interior mapping.
   blender -b --python interiors.py [cell...]   then   python3 interiors.py pack
Each cell is a cube room seen from one room-depth in front of its opening, so the back wall fills the middle half."""
import sys, os, math
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
RAW = '/tmp/arr-rooms'; os.makedirs(RAW, exist_ok=True)
OUT = os.path.abspath(os.path.join(HERE, '../../../../games/shrek-2/assets/arrival/tex'))

if __name__ == '__main__' and sys.argv[1:2] == ['pack']:
    from PIL import Image
    S = 384; A = Image.new('RGB', (S * 4, S * 4))
    for i in range(16): A.paste(Image.open(f'{RAW}/{i}.png').convert('RGB').resize((S, S), Image.LANCZOS), ((i % 4) * S, (i // 4) * S))
    A.save(f'{OUT}/rooms.webp', 'WEBP', quality=84, method=6); print('packed'); sys.exit()

from more import *
import ktrace as X

R = 4.0  # room edge


def shell(k, wall, floor=('parquet', '#a07850'), ceil='#e8dcc8', wains='#6a4a30'):
    h = R / 2
    k.m(*floor); k.face((-h, 0, 0), (R, 0, 0), (0, 0, -R))
    k.m('plaster', ceil); k.face((-h, R, -R), (R, 0, 0), (0, 0, R))
    for x, z, yaw in ((0, -R, 0), (-h, -h, PI / 2), (h, -h, -PI / 2)):
        with k.at(x, 0, z, yaw):
            k.m(*wall); k.face((-h, 0, 0), (R, 0, 0), (0, R, 0))
            if wains:
                k.m('wood', wains); wainscot(k, R, 1.0)
            k.m('paint', '#efe6d4'); trim_x(k, -h, h, R - 0.25, 0, 0.25, 0.15)


def shelves(k, w, h, fill, c='#5a3a24', rows=5, d=0.4):
    k.m('wood', c)
    for s in (-1, 1): k.box(s * w / 2, 0, d / 2, 0.08, h, d)
    k.box(0, 0, 0.02, w, h, 0.04); k.box(0, h, d / 2, w + 0.16, 0.1, d + 0.06); k.box(0, 0, d / 2, w, 0.5, d)
    for i in range(rows):
        y = 0.5 + i * (h - 0.5) / rows; k.m('wood', c); k.box(0, y, d / 2, w, 0.04, d)
        fill(k, w - 0.2, y + 0.04, d / 2, (h - 0.5) / rows - 0.08, i)


def gown(k, x, z, c, yaw=0):
    with k.at(x, 0, z, yaw):
        k.m('gold', '#c8a048'); k.cyl(0, 0, 0, 0.25, 0.03); k.cyl(0, 0, 0, 0.02, 1.7, n=6)
        k.m('silk', c); G_ = np.zeros((10, 24, 3))
        prof = [0.55, 0.5, 0.42, 0.32, 0.2, 0.13, 0.15, 0.17, 0.16, 0.06]
        for i in range(10):
            for j in range(24):
                a = j / 24 * TAU; r = prof[i] * (1 + 0.08 * math.sin(a * 8) * (1 - i / 9)); G_[i, j] = (math.cos(a) * r, 0.15 + i * 0.16, -math.sin(a) * r * 0.8)
        k.grid(G_, wrap=True); k.m('fabric', '#e8dcc8'); k.ball(0, 1.75, 0, 0.11, 1.25)


def hat(k, x, y, z, c):
    k.m('cloth', c); k.cyl(x, y, z, 0.2, 0.03); k.cyl(x, y, z, 0.12, 0.2, 0.11)
    k.m('silk', '#e8c860'); k.cyl(x, y + 0.03, z, 0.125, 0.04)


def chandelier_s(k, y=3.0): chandelier(k, 0, y, -2, 0.6, R - y, 8, tiers=1)


def side_curtains(k, c, z=-0.25, open_=0.55):
    k.m('cloth', c)
    k.drape(-2, -2 + 2 * (1 - open_) + 0.3, 0, R, z, 6, 0.1, tie=(0.4, -1, 0.5)); k.drape(2 - 2 * (1 - open_) - 0.3, 2, 0, R, z, 6, 0.1, tie=(0.4, 1, 0.5))
    k.drape(-2, 2, R - 0.6, R, z + 0.1, 12, 0.06, rows=2)


BRIGHT = ['#c83a4a', '#3a6ac8', '#e8b040', '#4aa06a', '#a05ac0', '#f080a0', '#f0ece0', '#e87a3a']


def bottles(k, w, y, z, hm, i):
    x = -w / 2 + 0.1
    while x < w / 2 - 0.1:
        c = k.r.choice(BRIGHT); s = k.r.uniform(1.0, 1.6)
        if k.r.random() < 0.3:
            with k.use('glow', k.tint(c, 0.5)): k.ball(x, y + 0.1 * s, z, 0.09 * s, n=10)
            k.m('wood', '#8a6a40'); k.cyl(x, y + 0.18 * s, z, 0.03, 0.08, n=6)
        else: bottle(k, x, y, z, c, s, k.r.randrange(3))
        x += 0.24


def cakes(k, w, y, z, hm, i):
    for j in range(int(w / 0.6)):
        x = -w / 2 + 0.3 + j * 0.6
        if (i + j) % 2: cake3(k, x, y, z, 0.9, k.r.choice(['#f0a0c0', '#a0d0f0', '#f0e0a0']))
        else:
            for q in range(3): bread(k, x - 0.15 + q * 0.15, y, z, 1.1)


def boxes(k, w, y, z, hm, i):
    x = -w / 2 + 0.05
    while x < w / 2 - 0.3:
        bw = k.r.uniform(0.2, 0.4); bh = hm * k.r.uniform(0.4, 0.9)
        k.m('paint', k.r.choice(BRIGHT)); k.box(x + bw / 2, y, z, bw, bh, 0.25)
        k.m('gold', '#d8b050'); k.box(x + bw / 2, y, z + 0.005, 0.04, bh + 0.005, 0.255); x += bw + 0.06


def hats(k, w, y, z, hm, i):
    for j in range(int(w / 0.55)): hat(k, -w / 2 + 0.3 + j * 0.55, y, z, k.r.choice(BRIGHT))


def wares(k, w, y, z, hm, i):
    for j in range(int(w / 0.45)):
        x = -w / 2 + 0.25 + j * 0.45
        if (i + j) % 3 == 0: vase(k, x, y, z, 1.0, k.r.choice(['#e8e8f0', '#4a6ab0', '#c8a060']))
        elif (i + j) % 3 == 1:
            with k.at(x, y + 0.2, z, rx=1.3): plate(k, 0, 0, 0, 0.18)
        else: goblet(k, x, y, z, s=1.6)


def bk(k, w, y, z, hm, i): books(k, w, 0, y, z, min(0.4, hm), 0.25)


def shoes(k, w, y, z, hm, i):
    for j in range(int(w / 0.4)):
        x = -w / 2 + 0.2 + j * 0.4; k.m('gloss', k.r.choice(BRIGHT))
        for s in (-0.07, 0.07): k.cushion(x + s, y, z, 0.1, 0.1, 0.26, 0.5, 8); k.cushion(x + s, y + 0.05, z - 0.07, 0.1, 0.14 if i % 2 else 0.06, 0.1, 0.5, 8)


def shop(k, wallc, fill, front=None, wains='#5a3a24'):
    shell(k, wallc, wains=wains)
    with k.at(0, 0, -R): shelves(k, 3.4, 3.0, fill)
    for s in (-1, 1):
        with k.at(s * 2, 0, -2.2, -s * PI / 2): shelves(k, 2.4, 2.6, fill, rows=4)
    if front: front(k)
    chandelier_s(k, 3.2)


def counter(k, c='#6a4a30'):
    with k.at(0, 0, -2.4):
        cabinet(k, 2.2, 1.0, 0.6, c, 3, 0); k.m('marble', '#f0ece4'); k.box(0, 1.0, 0, 2.3, 0.05, 0.7)


def home(k, wallc, drape, sofa_c, extra=0):
    shell(k, wallc)
    rug(k, 0, -2, 2.6, 2.4)
    if extra == 0:
        with k.at(0, 0, -3.6): fireplace(k, 2.0, 1.3, 0.6, breast=R, bc='#d8c8b0')
        picture(k, 0, 2.3, 1.1, 0.9, -3.3)
        with k.at(-1.1, 0, -1.8, 1.2): armchair(k, sofa_c)
        with k.at(1.1, 0, -1.8, -1.2): armchair(k, sofa_c)
    elif extra == 1:
        with k.at(0, 0, -3.4): sofa(k, 2.4, c=sofa_c)
        picture(k, 0, 2.3, 1.6, 1.1, -3.98); picture(k, -1.4, 2.2, 0.6, 0.8, -3.98, oval=True); picture(k, 1.4, 2.2, 0.6, 0.8, -3.98, oval=True)
        with k.at(0, 0, -2): round_table(k, 0.5, 0.6); vase(k, 0, 0.6, 0, 0.8, flowers=('#d04050', '#f0a0b0'))
    elif extra == 2:
        with k.at(0, 0, -3.8): bookcase(k, 3.2, 3.0, 0.4)
        with k.at(0, 0, -2.2): table(k, 1.6, 0.8); table_lamp(k, 0.5, 0.8, 0, s=1.4)
    else:
        with k.at(0, 0, -3.7): cabinet(k, 1.8, 1.0, 0.5); vase(k, 0, 1.0, 0, 1.2, flowers=('#d04050', '#f0e0c0'))
        mirror_frame(k, 0, 2.2, 1.0, 1.3, -3.98)
        with k.at(-1.2, 0, -2.4, 0.8): armchair(k, sofa_c)
        potted(k, 1.3, 0, -3.2, 1.8)
    chandelier_s(k, 3.1); side_curtains(k, drape)


def palace_room(k, i):
    shell(k, ('damask', ('#8a2a34', '#2c4a8a')[i]), ('check', '#ffffff'), wains='#e8dcc0')
    for x in (-1.5, 1.5):
        k.m('marble', '#f0e8d8'); column(k, x, -3.7, R, 0.18)
    if i == 0: picture(k, 0, 2.2, 1.4, 1.8, -3.98)
    else:
        with k.at(0, 0, -3.9): k.m('wood', '#6a4a30'); door_leaf(k, 1.6, 2.8, 'round')
    k.m('carpet', '#a01c24'); k.face((-0.8, 0.01, 0), (1.6, 0, 0), (0, 0, -R))
    chandelier(k, 0, 2.9, -2, 0.8, 1.1, 10, tiers=2); side_curtains(k, ('#a02030', '#2c4a9a')[i], open_=0.6)


def room(k, i):
    if i == 0:  # boutique
        shell(k, ('damask', '#c88aa0'), wains='#f0e6d8')
        for x, z, c in ((-1.1, -2.2, '#c83a6a'), (0, -2.8, '#3a6ac8'), (1.1, -2.2, '#e8b040')): gown(k, x, z, c, x * 0.3)
        mirror_frame(k, 0, 2.4, 1.2, 1.6, -3.98)
        for s in (-1, 1):
            with k.at(s * 2, 0, -2, -s * PI / 2): shelves(k, 2.4, 2.6, hats, '#f0e6d8', 4)
        chandelier_s(k, 3.2); side_curtains(k, '#8a2a4a', open_=0.75)
    elif i == 1: shop(k, ('plaster', '#6a8a7a'), bottles, lambda k: (counter(k), [bottle(k, -0.8 + j * 0.3, 1.05, -2.4, BRIGHT[j], 1.6, j % 3) for j in range(6)]))
    elif i == 2: shop(k, ('plaster', '#e8c8a0'), cakes, lambda k: (counter(k, '#8a5a3a'), cake3(k, -0.5, 1.05, -2.4, 1.3), cake3(k, 0.5, 1.05, -2.4, 1.1, '#a0d0f0')))
    elif i == 3: shop(k, ('plaster', '#5a6a8a'), bk, lambda k: (counter(k), [books(k, 1.6, 0, 1.05, -2.4, 0.3) for _ in (0,)]))
    elif i == 4: shop(k, ('damask', '#7a5a8a'), boxes, lambda k: (counter(k), boxes(k, 1.8, 1.05, -2.4, 0.4, 0)))
    elif i == 5: shop(k, ('plaster', '#c8a878'), wares, lambda k: (counter(k), wares(k, 1.9, 1.05, -2.4, 0.4, 0)))
    elif i == 6: shop(k, ('damask', '#4a7a6a'), shoes, lambda k: (counter(k), shoes(k, 1.9, 1.05, -2.4, 0.4, 1)))
    elif i == 7:  # cafe
        shell(k, ('plaster', '#d8b088'), ('check', '#ffffff'))
        with k.at(0, 0, -R): shelves(k, 3.4, 2.8, bottles, rows=4)
        counter(k, '#4a2a1a')
        for x in (-1.1, 1.1):
            with k.at(x, 0, -1.2): round_table(k, 0.45, 0.8, cloth='#f4eee0'); mug(k, 0.1, 0.8, 0, '#ffffff', 'gloss')
            with k.at(x * 0.45, 0, -1.2, PI / 2 * (1 if x > 0 else -1)): chair(k, '#4a2a1a', '#a02a30')
        chandelier_s(k, 3.2)
    elif i == 8:  # florist
        shell(k, ('plaster', '#c8d8b0'), ('tile', '#c8b8a0'), wains='#5a7a4a')
        for r in range(3):
            k.m('wood', '#7a5a3a'); k.box(0, 0, -3.6 + r * 0.7, 3.6, 1.2 - r * 0.4, 0.7)
            for j in range(6): vase(k, -1.5 + j * 0.6, 1.2 - r * 0.4, -3.6 + r * 0.7, 1.0, '#e8e0d0', [BRIGHT[(j + r) % 6], BRIGHT[(j + r + 2) % 6]], 12)
        for s in (-1, 1): potted(k, s * 1.5, 0, -1.2, 2.0)
        chandelier_s(k, 3.2)
    elif i == 9:  # armoury and jewellery
        shell(k, ('damask', '#2a3a5a'), wains='#3a2a20')
        armour(k, -1.2, 0, -3.2, 0.3); armour(k, 1.2, 0, -3.2, -0.3); crest(k, 0, 2.3, -3.98, 1.2, '#8a1a2a')
        counter(k, '#3a2a20')
        for j in range(5): goblet(k, -0.8 + j * 0.4, 1.05, -2.4, s=1.8)
        chandelier_s(k, 3.2)
    elif i == 10: home(k, ('damask', '#6a8a6a'), '#a03a3a', '#8a5a3a', 0)
    elif i == 11: home(k, ('damask', '#c8a0a0'), '#5a7ab0', '#5a7a9a', 1)
    elif i == 12: home(k, ('plaster', '#a08868'), '#3a6a4a', '#7a3a2a', 2)
    elif i == 13: home(k, ('damask', '#8a9ac0'), '#d8b060', '#b06a7a', 3)
    else: palace_room(k, i - 14)


if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    for i in ([int(a) for a in args] or range(16)):
        X.reset(); X.world((0.5, 0.45, 0.4), 0.15)
        k = Kit(100 + i); k.extras = {}; room(k, i); X.to_scene(k, glow=6)
        X.light('POINT', (0, 2.7, -2.3), 200, (1.0, 0.76, 0.5), 0.3)
        X.light('AREA', (0, 2.2, 1.5), 40, (1.0, 0.9, 0.8), 3, (0, 1.5, -3))
        X.camera((0, R / 2, R), (0, R / 2, 0), math.degrees(2 * math.atan(0.5)))
        X.render(f'{RAW}/{i}.png', 384, 384, 24)
