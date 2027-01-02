"""Shared layout of the texture atlases. Rects are (x, y, w, h) in cells of a 4x4 grid, y down."""
DECAL = ['dial', 'chalk', 'stained', 'proof', 'window', 'screen', 'sign', 'fresco', 'page', 'lattice', 'stars', 'rug', 'tile', 'hull', 'facade', 'glyph']
FOLIAGE = ['leaf', 'leaf2', 'pine', 'tuft', 'bloom', 'frond', 'dry', 'ivy']
PROPS = ['wine_barrel_01', 'wooden_crate_01', 'covered_car', 'old_drill_press', 'ceramic_pot', 'brass_pot_01', 'wooden_bucket_01',
         'stone_fire_pit', 'old_tyre', 'barrel_03', 'large_castle_door', 'marble_bust_01']


def rect(i, cols=4, rows=4, pad=0.004):
    """uv rect (u0, v0, u1, v1), v up."""
    c, r = i % cols, i // cols
    return (c / cols + pad, 1 - (r + 1) / rows + pad, (c + 1) / cols - pad, 1 - r / rows - pad)


def decal(n): return rect(DECAL.index(n))
def fol(n): return rect(FOLIAGE.index(n), 4, 2)
def prop(n): return rect(PROPS.index(n))
