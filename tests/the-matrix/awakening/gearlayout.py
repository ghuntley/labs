"""Layout of the `gear` atlas: faces of the small hardware, books and media that fill desks and shelves.
Pure data shared by geartex.py (painting) and gear.py (modelling). Rectangles are in a 1024 x 1024 space."""

R = {
    'keys': (0, 0, 512, 176), 'keys2': (512, 0, 512, 176),
    'amp': (0, 176, 512, 112), 'vcr': (512, 176, 512, 112),
    'server': (0, 288, 512, 96), 'server2': (512, 288, 512, 96),
    'modem': (0, 384, 256, 64), 'deck': (256, 384, 256, 64), 'switch': (512, 384, 256, 64), 'tuner': (768, 384, 256, 64),
    'spines': (0, 448, 768, 256),
    'page': (768, 448, 192, 256), 'edges': (960, 448, 64, 256),
    'pcb': (0, 704, 192, 160), 'tower': (192, 704, 128, 288), 'tower2': (320, 704, 128, 288),
    'cover0': (448, 704, 128, 160), 'cover1': (576, 704, 128, 160), 'cover2': (704, 704, 128, 160), 'cover3': (832, 704, 128, 160),
    'swatch': (960, 704, 64, 160),
    'vent': (0, 864, 96, 96), 'fan': (96, 864, 96, 96),
    'cd': (448, 864, 96, 96), 'jewel': (544, 864, 112, 96), 'jewel2': (656, 864, 112, 96),
    'disk0': (768, 864, 64, 64), 'disk1': (832, 864, 64, 64), 'disk2': (896, 864, 64, 64), 'disk3': (960, 864, 64, 64),
    'pad': (768, 928, 64, 96), 'scope': (832, 928, 192, 96),
    'label': (448, 960, 160, 64), 'pizza': (608, 960, 64, 64), 'tape': (672, 960, 96, 64),
    'strip': (0, 960, 192, 64), 'chin': (192, 992, 256, 32),
}
SPINES = 24
SWATCH = ['beige', 'beige2', 'black', 'grey', 'charcoal', 'steel', 'paper', 'white', 'red', 'blue', 'green', 'tan', 'ochre', 'navy', 'pcb', 'silver']
SWATCH_C = ['#b4ad98', '#9a9482', '#1c1d1e', '#5c6062', '#2e3032', '#8a8e90', '#c8c0a8', '#c8c8c0', '#6a1c16', '#1e2c4a', '#24382a', '#6e5c3e', '#8a6a2a', '#161c2a', '#1c4a2c', '#a0a4a8']


def uv(name, sub=(0, 0, 1, 1), pad=1.5):
    """Bottom-up UV rect. sub crops inside the cell, in top-down fractions."""
    x, y, w, h = R[name]
    x0, y0, x1, y1 = x + w * sub[0] + pad, y + h * sub[1] + pad, x + w * sub[2] - pad, y + h * sub[3] - pad
    return (x0 / 1024, 1 - y1 / 1024, x1 / 1024, 1 - y0 / 1024)


def spine(i):
    i %= SPINES; return uv('spines', (i / SPINES, 0, (i + 1) / SPINES, 1), 1.0)


def swatch(n):
    i = SWATCH.index(n) if isinstance(n, str) else n
    c, r = i % 4, i // 4
    return uv('swatch', ((c + 0.3) / 4, (r + 0.3) / 4, (c + 0.7) / 4, (r + 0.7) / 4), 0)
