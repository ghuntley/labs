"""Where each printed label sits in the `labels` atlas. build_labels.py paints them; props and sets lay them on with label()."""

S = 2048
# name: (width, height) in pixels. Changing this list moves labels, so rebuild the atlas and every pack that uses it.
SIZES = {
    # vehicles
    'platef': (256, 56), 'plater': (256, 56), 'platef2': (256, 56), 'plater2': (256, 56),
    'taxi': (192, 64), 'police': (384, 96), 'policebox': (256, 64), 'ambulance': (512, 80), 'ambulancem': (512, 80), 'star': (128, 128),
    'chevron': (256, 128), 'dest1': (512, 80), 'dest2': (384, 96), 'dest3': (384, 80), 'route': (128, 128),
    'busad1': (768, 128), 'busad2': (768, 128), 'lothian': (384, 80), 'tour': (768, 112), 'coachname': (768, 112), 'rail': (384, 96), 'railnum': (192, 64),
    'grille': (256, 96), 'lamp': (128, 80), 'tail': (160, 80), 'roundlamp': (96, 96), 'seats': (256, 128), 'seats2': (256, 128), 'cabwin': (256, 128),
    'trainwin': (256, 128), 'hub': (128, 128), 'vent': (128, 96), 'vansign': (512, 192),
    # drink and food
    'can1': (256, 160), 'can2': (256, 160), 'can3': (256, 160), 'can4': (256, 128), 'beer1': (192, 128), 'beer2': (192, 128), 'whisky': (160, 160), 'tonic': (192, 128),
    'soup1': (256, 112), 'soup2': (256, 112), 'soup3': (256, 112), 'icecream': (256, 128), 'mouthwash': (128, 160), 'news': (256, 320), 'shake': (256, 128),
    'cigs': (96, 144), 'mat': (96, 96), 'crisps': (128, 160),
    # money and paper
    'note20': (192, 96), 'note10': (192, 96), 'note50': (192, 96), 'edges': (128, 32), 'passport': (128, 176), 'passport2': (128, 176), 'envelope': (256, 128),
    'letter': (160, 224), 'ticket': (160, 80), 'cards': (96, 128), 'slip': (128, 160), 'bingo': (160, 96),
    # machines
    'vhs': (192, 112), 'vhs2': (192, 112), 'vhsspine': (192, 32), 'vhscase': (128, 224), 'vcr': (384, 80), 'tvpanel': (384, 48), 'screen': (256, 192), 'screen2': (256, 192), 'screen3': (256, 192),
    'fruit1': (256, 320), 'fruit2': (256, 128), 'reels': (256, 96), 'buttons': (256, 48), 'payphone': (160, 256), 'phonesign': (384, 80), 'keypad': (96, 128),
    'boombox': (512, 224), 'speaker': (128, 128), 'monitor': (192, 144), 'keyboard': (256, 96), 'coin': (96, 96), 'locker': (128, 192), 'locker2': (128, 192),
    'locker3': (128, 192), 'luggage': (512, 80), 'chart': (128, 176), 'chalk': (192, 288), 'tolet': (256, 192), 'carrier': (192, 224), 'sport': (192, 64),
    'mattress': (192, 384), 'ticking': (256, 48), 'sticker': (128, 128), 'bin': (128, 96), 'plate': (128, 64), 'weight': (128, 128),
    'cot': (128, 128), 'stop': (128, 128), 'exit': (192, 80), 'tray': (192, 192), 'dial': (96, 96), 'keys': (96, 96), 'files': (192, 64), 'timetable': (96, 160),
}


def _pack():
    out = {}; x = y = row = 0; pad = 4
    for k, (w, h) in sorted(SIZES.items(), key=lambda e: (-e[1][1], e[0])):
        if x + w + pad > S: x = 0; y += row + pad; row = 0
        out[k] = (x, y, w, h); x += w + pad; row = max(row, h)
    assert y + row <= S, f'labels atlas is full ({y + row})'
    return out


BOX = _pack()


def rect(k, a=0, b=0, c=1, d=1):
    """(u0, v0, u1, v1) of a label, or of a part of it given in 0..1 from its lower left."""
    x, y, w, h = BOX[k]; e = 1.5
    u0, u1, v0, v1 = (x + e) / S, (x + w - e) / S, 1 - (y + h - e) / S, 1 - (y + e) / S
    return (u0 + (u1 - u0) * a, v0 + (v1 - v0) * b, u0 + (u1 - u0) * c, v0 + (v1 - v0) * d)


def aspect(k): w, h = SIZES[k]; return w / h
