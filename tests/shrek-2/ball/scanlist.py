"""CC0 scans used by act 3, all from Poly Haven. Pure data, read by scanpack.py (textures) and scans.py (Blender)."""

# Tiling surfaces. src: Poly Haven id. tile: metres per repeat. mean: colour the scan is graded to (vertex colours tint it).
# sat, con, flat: saturation, contrast, removal of broad blotches. ao: share of occlusion folded into colour.
# joint: darkening of the deepest recesses. rough: range the roughness is remapped to. rot: quarter turn. p: hints for R.shade.
SURF = {
    'ashlar': dict(src='seaworn_sandstone_brick', tile=3.4, mean='#b8b2a8', sat=.35, con=.9, flat=.5, ao=.4, joint=.1, rough=(.6, .95),
                   p=dict(kind='stone', pom=.04, grime=.3, wear=.2, macro=.5, normal=.85)),
    'blocks': dict(src='rustic_stone_wall', tile=3.0, mean='#b0aca6', sat=.35, con=.95, flat=.5, ao=.5, joint=.25, rough=(.6, .95),
                   p=dict(kind='stone', pom=.06, grime=.4, wear=.2, macro=.5, normal=1.0)),
    'dressed': dict(src='rock_08', tile=2.6, mean='#b4b0aa', sat=.3, con=.75, flat=.7, ao=.3, rough=(.6, .95), size=768,
                    p=dict(kind='stone', pom=.012, grime=.3, wear=.35, macro=.4, clip=False)),
    'setts': dict(src='brick_floor_003', tile=3.4, mean='#b0aca6', sat=.35, con=1.0, flat=.6, ao=.45, joint=.35, rough=(.45, .95),
                  p=dict(kind='stone', pom=.03, grime=.35, wear=.05, macro=.6, clip=False, noEdges=True)),
    'slabs': dict(src='large_floor_tiles_02', tile=4.5, mean='#b4b0aa', sat=.3, con=.85, flat=.6, ao=.4, joint=.25, rough=(.4, .9),
                  p=dict(kind='stone', pom=.015, grime=.3, wear=.05, macro=.5, clip=False, noEdges=True)),
    'slates': dict(src='roof_slates_03', tile=4.5, mean='#a8acb4', sat=.3, con=1.1, flat=.5, ao=.5, rough=(.4, .85), size=768,
                   p=dict(kind='stone', pom=.04, grime=.2, wear=.1, macro=.5, clip=False, noEdges=True)),
    'timber': dict(src='rough_wood', tile=1.6, mean='#b4aa98', sat=.5, con=1.0, flat=.4, ao=.4, rough=(.55, 1), size=768, grain=1,
                   p=dict(kind='wood', pom=.015, grime=.3, wear=.4, macro=.3, clip=False)),
    'boards': dict(src='weathered_planks', tile=2.6, mean='#b4aa98', sat=.5, con=1.0, flat=.4, ao=.4, rough=(.55, 1), grain=1,
                   p=dict(kind='wood', pom=.025, grime=.3, wear=.3, macro=.3, clip=False)),
}


def grid(entries, **common):
    """Lays entries out on an 8x8 atlas grid. entries: [(id, size, opts)]."""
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
        out[k] = {'cell': (x, y, s), 'join': 1, 'tris': 800, **common, **o}
    return out


# Scanned models sharing one atlas (one material, one draw call).
ATLASES = {
    'armoury': grid([
        ('large_castle_door', 4, dict(tris=3000, gain=1.3)),
        ('wooden_barrels_01', 2, dict(tris=900, join=0, gain=1.1)),
        ('wooden_military_crate', 2, dict(tris=900, gain=1.1)),
        ('kite_shield', 2, dict(tris=500)),
        ('lion_head', 2, dict(tris=1500, gain=1.3)),
        ('antique_estoc', 1, dict(tris=500)),
        ('ornate_medieval_mace', 1, dict(tris=500)),
        ('ornate_war_hammer', 1, dict(tris=500)),
        ('wooden_axe_02', 1, dict(tris=400)),
        ('wooden_ladder_02', 2, dict(tris=800)),
        ('wooden_bucket_01', 1, dict(tris=400)),
        ('wooden_crate_01', 2, dict(tris=500, gain=1.1)),
        ('wine_barrel_01', 2, dict(tris=700, gain=1.15)),
        ('treasure_chest', 2, dict(tris=1200)),
        ('wooden_table_02', 1, dict(tris=300)),
        ('wooden_stool_02', 1, dict(tris=300)),
        ('ceramic_pot', 1, dict(tris=400)),
    ], con=.95, metal=.8),
}
ATLAS_P = {'armoury': dict(kind='wood', wear=0, grime=.1, macro=.1, noEdges=True, metal=1)}


def subcells(cell, n):
    """Splits a cell among n materials. -> [(x, y, w, h)] in eighths."""
    x, y, s = cell
    if n == 1: return [(x, y, s, s)]
    k = 2 if n <= 4 else 3 if n <= 9 else 4
    return [(x + (i % k) * s / k, y + (i // k) * s / k, s / k, s / k) for i in range(n)]
