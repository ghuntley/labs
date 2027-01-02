"""Scanned and modelled props from Poly Haven (CC0), gathered into shared atlases.
Plain Python, so that both Blender and the painters can read it.

To add one: list it below, then
    python3 north/scanpack.py fetch && blender -b --python north/scanx.py && python3 north/scanpack.py
and build the pack: blender -b --python build_props.py -- north2
Each becomes the prop `n_<name>`, standing on the floor and facing +Z."""
import os, json

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.environ.get('TS_SRC', '/tmp/ts/src')


def M(asset, tris=1500, px=256, **o):
    """o: pick (keep objects whose name holds this), drop (materials to leave out), dye (recolour toward a hex), gain, sat, ry, sc, keepglass."""
    return dict(asset=asset, tris=tris, px=px, **o)


# atlas -> {name: model}. Add new atlases rather than growing old ones, or rebuild every set that uses them.
SETS = {
    'n_scan1': {
        'settee': M('sofa_03', 3600, 764, dye='#3c7476', dyek=.9, drop=('fringe',)),
        'binbag': M('trashbag', 800, 188),
        'crate': M('plastic_crate_02', 1200, 188, dye='#7a2a22'),
        'pillows': M('throw_pillows_01', 1000, 252, sat=.55, gain=.8),
        'dresser': M('painted_wooden_cabinet_02', 1800, 508),
        'cupboard': M('painted_wooden_cabinet', 1400, 380),
        'chair': M('painted_wooden_chair_01', 724, 188),
        'shelf': M('painted_wooden_shelves', 524, 188),
        'bedside': M('painted_wooden_nightstand', 470, 188),
        'stool': M('painted_wooden_stool', 676, 124),
        'carton': M('cardboard_box_01', 700, 188),
        'kettle': M('vintage_electric_kettle', 700, 124),
        'cooker': M('electric_stove', 1200, 252),
        'alarm': M('alarm_clock_01', 500, 124),
        'mirror': M('ornate_mirror_01', 1000, 188, keepglass=True),
        'books': M('book_encyclopedia_set_01', 1200, 188, sat=.6),
        'sidetable': M('wooden_table_02', 700, 188),
        'schoolchair': M('SchoolChair_01', 900, 124),
        'boombox': M('boombox', 1200, 252),
    },
}


def layout(name, W=2048):
    """({model: (x, y, size)}, W, H)."""
    import sys
    sys.path.insert(0, HERE); from atlas import Atlas
    A = Atlas(name, W, 4096, {k: (m['px'], m['px']) for k, m in SETS[name].items()}, 4)
    return {k: (x, y, w) for k, (x, y, w, h) in A.box.items()}, W, -(-A.used // 128) * 128


def every():
    for a, T in SETS.items():
        for k, m in T.items(): yield a, k, m


def cache(k): return f'{SRC}/nscan/{k}.npz'
