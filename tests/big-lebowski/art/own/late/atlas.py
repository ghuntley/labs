"""Layout of the painted atlas `late_art` (pure Python, shared by the painter and the set builders).
Each cell is (x, y, w, h) in units of 1/16 of the atlas, measured from the top left."""
CELLS = {
    # 4x4 squares
    'poster_wind': (0, 0, 2, 3), 'poster_canyon': (2, 0, 2, 3), 'poster_flex': (4, 0, 2, 3), 'poster_fury': (6, 0, 2, 3),
    'poster_pie': (8, 0, 2, 3), 'eyechart': (10, 0, 2, 3), 'anatomy': (12, 0, 2, 3), 'wanted': (14, 0, 2, 3),
    'menu': (0, 3, 4, 2), 'cert': (4, 3, 2, 2), 'cert2': (6, 3, 2, 2), 'photo': (8, 3, 2, 2), 'photo2': (10, 3, 2, 2),
    'abstract': (12, 3, 4, 4), 'sunset': (0, 5, 4, 3), 'clock': (4, 5, 2, 2), 'badge': (6, 5, 2, 2), 'cork': (8, 5, 4, 2),
    'gauge': (12, 7, 2, 2), 'exit': (14, 7, 2, 1), 'plaque': (14, 8, 2, 1),
    'sleeve': (0, 8, 3, 3), 'flag': (3, 7, 3, 2), 'caflag': (6, 7, 3, 2), 'map': (9, 7, 3, 2),
    'vhs': (3, 9, 6, 2), 'tow': (9, 9, 4, 2), 'nameplate': (13, 9, 3, 1), 'malibu': (13, 10, 3, 1),
    'billboard': (0, 11, 6, 2), 'billboard2': (6, 11, 6, 2), 'radford': (12, 11, 4, 1), 'open': (12, 12, 4, 1),
    'seascape': (0, 13, 4, 3), 'portrait': (4, 13, 2, 3), 'portrait2': (6, 13, 2, 3), 'abstract2': (8, 13, 3, 3),
    'stack': (11, 13, 3, 3), 'trophy': (14, 13, 2, 3),
}


def rect(name, e=.002):
    x, y, w, h = CELLS[name]
    return (x / 16 + e, 1 - (y + h) / 16 + e, (x + w) / 16 - e, 1 - y / 16 - e)


def aspect(name):
    _, _, w, h = CELLS[name]; return w / h
