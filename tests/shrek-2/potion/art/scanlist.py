"""CC0 scanned and modelled props from Poly Haven, grouped into shared texture atlases.
Each atlas is one material and one draw call. Pure data, read by scanpack.py and scans.py.

Entry: source id -> dict(cell=(x, y, size) in eighths of the atlas, tris=target triangles per piece,
  mean=target mean colour, sat, con, gain, rough=(lo, hi), metal=scale)
"""

ATLASES = {
    'wildscan': {
        'rock_moss_set_01': dict(cell=(0, 0, 4), tris=900, mean='#7c7a76', sat=.35, con=.9),
        'rock_moss_set_02': dict(cell=(4, 0, 2), tris=600, mean='#7e7b76', sat=.35, con=.9),
        'boulder_01': dict(cell=(6, 0, 2), tris=1400, mean='#807d78', sat=.3, con=.85),
        'tree_stump_01': dict(mat='woodscan', cell=(4, 2, 2), tris=1200, mean='#6e5e48', sat=.85, con=1.0),
        'tree_stump_02': dict(mat='woodscan', cell=(6, 2, 2), tris=1000, mean='#6c5a44', sat=.85, con=1.0),
        'dead_tree_trunk': dict(mat='woodscan', cell=(0, 4, 2), tris=1400, mean='#6a5642', sat=.9, con=1.0),
        'dead_tree_trunk_02': dict(mat='woodscan', cell=(2, 4, 2), tris=1400, mean='#7a7066', sat=.6, con=.9),
        'dry_branches_medium_01': dict(mat='woodscan', cell=(4, 4, 2), tris=220, mean='#6a5a48', sat=.8),
    },
}
