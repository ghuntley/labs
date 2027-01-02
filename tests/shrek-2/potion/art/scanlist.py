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


def grid(entries, **common):
    """Lays entries out on the 8x8 atlas grid. entries: [(id, size, opts)], largest first."""
    used = [[False] * 8 for _ in range(8)]; out = {}
    for k, s, o in sorted(entries, key=lambda e: -e[1]):
        for y in range(9 - s):
            for x in range(9 - s):
                if not any(used[j][i] for j in range(y, y + s) for i in range(x, x + s)): break
            else: continue
            break
        else: raise ValueError('atlas full at ' + k)
        for j in range(y, y + s):
            for i in range(x, x + s): used[j][i] = True
        out[k] = {'cell': (x, y, s), 'join': 1, 'tris': 600, **common, **o}
    return out


ATLASES['workscan'] = grid([
    ('wine_barrel_01', 2, dict(tris=700, gain=1.15)),
    ('wooden_crate_01', 2, dict(tris=500, gain=1.1)),
    ('wooden_crate_02', 2, dict(tris=500, gain=1.1)),
    ('wooden_bucket_01', 2, dict(tris=500)),
    ('wooden_bucket_02', 2, dict(tris=500)),
    ('wicker_basket_02', 2, dict(tris=700)),
    ('wooden_ladder', 2, dict(tris=700)),
    ('treasure_chest', 2, dict(tris=1500)),
    ('wooden_bookshelf_worn', 2, dict(tris=900)),
    ('wooden_table_02', 2, dict(tris=300)),
    ('spinning_wheel_01', 2, dict(tris=2500)),
    ('brass_pot_01', 2, dict(tris=500)),
    ('ceramic_pot', 2, dict(tris=500)),
    ('wooden_stool_02', 1, dict(tris=400)),
    ('brass_pot_02', 1, dict(tris=400)),
    ('brass_vase_03', 1, dict(tris=500)),
    ('wooden_axe', 1, dict(tris=300)),
    ('handsaw_wood', 1, dict(tris=300)),
    ('watering_can_metal_01', 1, dict(tris=600)),
    ('planter_pot_clay', 1, dict(tris=300)),
    ('wooden_bowl_02', 1, dict(tris=250)),
    ('cross_pein_hammer', 1, dict(tris=200)),
    ('carved_wooden_plate', 1, dict(tris=200)),
    ('wooden_lantern_01', 1, dict(tris=500, mats=['wooden_lantern_01'])),
], con=.9, metal=.8)
