"""Shared outdoor dressing for the roads and the countryside: rocks, farmsteads, walls, desert and mountain pieces."""
from more import *

AO = dict(rays=10, dist=2, strength=0.6)


def lib(k, name, d=2.0, **kw):
    return k.obj('lib_' + name, solo=True, aodist=d, **kw)


def build(k):
    k.minbevel = 0.4
    for i in range(3):
        with lib(k, f'rock{i}'):
            rock(k, 0, 0.3, 0, 1.5, (1.2, 0.8, 1), '#8a847a', sub=2)
            rock(k, 1.3, 0, 0.6, 0.7, (1, 0.7, 1), '#807a70', sub=1)
    with lib(k, 'mossrock'):
        rock(k, 0, 0.4, 0, 1.6, (1.3, 0.8, 1), '#8a8a78', 'mossrock')
    with lib(k, 'crag', 6):
        crag(k, 0, -2, 0, 5, 18, '#7a7680', 'rock', 12, 8, 0.35, 0.2)
        crag(k, 4, -2, 2, 3, 10, '#6e6a74', 'rock', 10, 6, 0.35, 0.2)
    with lib(k, 'snowrock'):
        rock(k, 0, 0.4, 0, 1.8, (1.3, 0.9, 1), '#6a6c78')
        with k.use('snow', '#f0f4ff'): k.blob(0, 1.5, 0, 1.5, (1.2, 0.35, 0.95), 0.2, sub=1)
    with lib(k, 'mesa', noao=True, noshadow=True):
        mesa(k, 0, 0, 0, 30, 40)
    with lib(k, 'cactus', 1):
        cactus(k, 0, 0, 0)
    with lib(k, 'bones', 1):
        with k.use('bone', '#e8dcc0'):
            k.tube([(-2, 0.3, 0), (0, 0.5, 0), (2, 0.3, 0)], 0.12, 6)
            for i in range(6):
                x = -1.5 + i * 0.55; r = 1.0 - abs(i - 2.5) * 0.12
                for f in (-1, 1): k.tube([(x, 0.4, 0), (x, 0.5 + r * 0.3, f * r * 0.8), (x + 0.1, 0.6 + r, f * r * 0.9), (x + 0.2, 0.8 + r * 1.3, f * r * 0.4)], lambda t: 0.08 - t * 0.05, 5)
            k.blob(2.6, 0.5, 0, 0.5, (1.4, 0.8, 0.9), 0.15, sub=1)
    with lib(k, 'log', 1):
        root(k, [(-3, 0.4, 0), (0, 0.5, 0.2), (3, 0.4, 0)], 0.5, 0.35, '#6a5440')
        root(k, [(1, 0.6, 0.1), (1.6, 1.4, 0.5), (2, 1.8, 0.6)], 0.15, 0.05, '#6a5440', 5)
    with lib(k, 'stump', 1):
        stump(k, 0, 0, 0.6, 0.8)
        for i in range(5):
            a = i * 1.3; root(k, [(math.cos(a) * 0.4, 0.4, math.sin(a) * 0.4), (math.cos(a) * 1.0, 0.15, math.sin(a) * 1.0), (math.cos(a) * 1.5, -0.1, math.sin(a) * 1.5)], 0.2, 0.05, '#6e5a46', 5)
    with lib(k, 'shrooms', 0.5):
        for i in range(6): mushroom(k, k.r.uniform(-0.6, 0.6), 0, k.r.uniform(-0.6, 0.6), k.r.uniform(1.5, 3.5), k.r.choice(['#b0402a', '#c88a40', '#a06a40']))

    # countryside
    with lib(k, 'wall', 1):  # 6 m dry-stone wall along Z
        with k.use('rubble', '#a8a090', uv=0.5): k.box(0, -0.6, 0, 0.7, 1.6, 6.05, b=0, top=(0.75, 1), skip='b')
        for i in range(12):
            with k.use('rock', k.vary('#a09888', 0.15), uv=0.3): k.box(k.r.uniform(-0.03, 0.03), 0.95, -2.75 + i * 0.5, 0.6, 0.22 + k.r.uniform(0, 0.1), 0.46, b=0.04, yaw=k.r.uniform(-0.1, 0.1))
    with lib(k, 'fence', 1):
        fence(k, [(0, 0, -3), (0, 0, 3)], 1.1, '#8a6a48', 3)
    with lib(k, 'cottage0', 3): cottage(k, 7, 5.5, 3.2)
    with lib(k, 'cottage1', 3): cottage(k, 8, 6, 5.5, ('daub', '#e8dcc0'), ('roof', '#a85a3a'))
    with lib(k, 'barn', 3):
        with k.use('boards', '#8a3a2a'): k.box(0, -1, 0, 10, 6, 7, b=0)
        with k.use('shingle', '#5a5048'): gable_roof(k, 10, 7, 4, 0.5, 0.25, y=5, gable=('boards', '#8a3a2a'))
        with k.use('paint', '#e8e0d0'):
            for f in (-1, 1): k.beam((f * 1.6, 0.1, 3.56), (-f * 1.6 * 0 + f * 0.1, 3.5, 3.56), 0.2, 0.1, 0, up=(0, 0, 1)); k.box(f * 1.7, 0, 3.55, 0.25, 3.6, 0.12, b=0)
            k.box(0, 3.6, 3.55, 3.7, 0.25, 0.12, b=0)
    with lib(k, 'mill', 4): windmill(k, 0, 0, 0)
    with lib(k, 'sails', noao=True): sails(k)
    with lib(k, 'hay', 1.5): haystack(k, 0, 0, 0, 1.6)
    with lib(k, 'cart', 1): cart(k, load='hay')
    with lib(k, 'well', 1): well(k, 0, 0, 0)
    with lib(k, 'post', 0.5): signpost(k, 0, 0, 0)
    with lib(k, 'lamp', 0.5):
        timber(k, (0, -0.3, 0), (0, 3.2, 0), 0.16); timber(k, (0, 3.1, 0), (0.7, 3.1, 0), 0.12)
        lantern(k, 0.6, 2.4, 0, 1.2, hang=True)
    with lib(k, 'cairn', 1):
        for i in range(5): rock(k, 0, 0.2 + i * 0.4, 0, 0.7 - i * 0.12, (1, 0.5, 1), '#7a7880', sub=1)
    with lib(k, 'ruin', 4):
        with k.use('mossy', '#8a8a80'):
            k.lathe([(4, -2), (3.8, 6), (3.2, 6), (3.2, 0)], n=12)
            for i in range(7):
                a = i * 0.6; k.box(math.cos(a) * 3.5, 6, -math.sin(a) * 3.5, 2.2, 1 + 5 * math.sin(i / 7 * PI) + k.r.random(), 0.8, b=0, yaw=a + PI / 2)
            k.box(8, -2, 0, 10, 5, 1, b=0); k.box(15, -2, 0, 4, 3.5, 1, b=0)
    with lib(k, 'farcastle', noao=True, noshadow=True):
        with k.use('lime', '#d8d0c0', uv=3):
            k.box(0, -10, 0, 40, 28, 20, b=0)
            for x, z, h in ((-20, 10, 30), (20, 10, 26), (0, -5, 45), (-10, -8, 36), (14, -8, 34)): tower(k, x, z, 5, h + 10, -10, ('#6a7088', 'slate'), 16, 10, 0, band=False)
