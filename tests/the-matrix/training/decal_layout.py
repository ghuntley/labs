"""Cells of the decal atlases, shared by decals.py (which paints them) and dress.py (which places them).
Each atlas is an 8 x 8 grid of units. name: (atlas, column, row, width, height)."""

GRID = 8
ATLASES = ('ship', 'world')

_SHIP = [
    # grime
    ('leak', 0, 0, 2, 2), ('rust', 2, 0, 2, 2), ('oil', 4, 0, 2, 2), ('soot', 6, 0, 2, 2),
    ('scuff', 0, 2, 2, 2), ('grime', 2, 2, 2, 2), ('vent', 4, 2, 1, 1), ('access', 5, 2, 1, 1),
    ('gauge', 6, 2, 1, 1), ('warn', 7, 2, 1, 1),
    ('hazard', 4, 3, 4, 1),
    ('seam', 0, 4, 4, 1), ('bolts', 4, 4, 4, 1),
    ('s_deck', 0, 5, 2, 1), ('s_volt', 2, 5, 2, 1), ('s_emp', 4, 5, 2, 1), ('s_core', 6, 5, 2, 1),
    ('s_num', 0, 6, 1, 1), ('s_num2', 1, 6, 1, 1), ('s_arrow', 2, 6, 1, 1), ('s_cross', 3, 6, 1, 1),
    ('label', 4, 6, 1, 1), ('note', 5, 6, 1, 1), ('tape', 6, 6, 1, 1), ('spill', 7, 6, 1, 1),
    ('s_galley', 0, 7, 2, 1), ('s_bay', 2, 7, 2, 1), ('s_o2', 4, 7, 2, 1), ('switches', 6, 7, 2, 1),
]
_WORLD = [
    ('crack', 0, 0, 2, 2), ('stain', 2, 0, 2, 2), ('damp', 4, 0, 2, 2), ('scorch', 6, 0, 2, 2),
    ('slime', 0, 2, 2, 2), ('patch', 2, 2, 2, 2), ('wear', 4, 2, 2, 2), ('manhole', 6, 2, 1, 1), ('drain', 7, 2, 1, 1),
    ('gum', 6, 3, 1, 1), ('leaves', 7, 3, 1, 1),
    ('line', 0, 4, 4, 1), ('edge', 4, 4, 4, 1),
    ('poster', 0, 5, 1, 1), ('poster2', 1, 5, 1, 1), ('paper', 2, 5, 1, 1), ('sign', 3, 5, 1, 1),
    ('shop', 4, 5, 4, 1),
    ('shop2', 0, 6, 4, 1), ('s_roof', 4, 6, 2, 1), ('s_exit', 6, 6, 2, 1),
    ('rug', 0, 7, 1, 1), ('wine', 1, 7, 1, 1), ('menu', 2, 7, 1, 1), ('seal', 3, 7, 1, 1),
    ('ash', 4, 7, 1, 1), ('moss', 5, 7, 1, 1), ('tyre', 6, 7, 2, 1),
]
CELLS = {n: ('ship', c, r, w, h) for n, c, r, w, h in _SHIP}
CELLS.update({n: ('world', c, r, w, h) for n, c, r, w, h in _WORLD})


def uv(name, inset=0.012):
    """(u0, v0, u1, v1) in Blender's convention, v up."""
    _, c, r, w, h = CELLS[name]
    g = GRID
    return ((c + inset) / g, 1 - (r + h - inset) / g, (c + w - inset) / g, 1 - (r + inset) / g)


def aspect(name):
    _, _, _, w, h = CELLS[name]
    return w / h
