// Written by tests/shrek-the-third/quest/build/skin.py and surf.py.
export const PACKS = {
"camp": {"glow": true, "alpha": false, "models": ["firepit", "stewpot", "gong", "framedrum", "scope", "chimepost", "casserole", "zenmat", "herbal", "woodpile", "seatstump", "kindling", "shrooms", "glowshrooms", "cairn"], "src": ["brown_leather", "burned_ground_01", "jolcham_oak_bark_01", "rock_face_03", "rough_linen", "rough_wood", "rust_coarse_01", "rusty_metal_04", "velour_velvet", "wood_table_worn", "worn_rock_natural_01"]},
"clam": {"glow": true, "alpha": false, "models": ["clambase", "clamlid"], "src": ["rock_05", "rust_coarse_01", "velour_velvet", "wood_table_worn"]},
"dolmen": {"glow": true, "alpha": false, "models": ["dolmen", "hutdoor", "lightbox"], "src": ["bark_brown_01", "burned_ground_01", "rock_face_03", "rough_wood", "rust_coarse_01", "rusty_metal_04"]},
"nature": {"glow": false, "alpha": false, "models": ["rock0", "rock1", "rock2", "rock3", "stone0", "stone1", "stone2", "boulder", "logseat", "driftlog", "rootstump", "branch0", "branch1", "keg", "pail", "crock", "hamper", "crate2", "claypot"], "src": ["boulder_01", "ceramic_pot", "dead_tree_trunk", "dry_branches_medium_01", "planter_pot_clay", "rock_moss_set_01", "rock_moss_set_02", "tree_stump_01", "wicker_basket_01", "wine_barrel_01", "wooden_bucket_01", "wooden_crate_02"]},
"raid": {"glow": false, "alpha": false, "models": ["piano", "cannon", "cannonballs", "bigchest", "biglid", "gangplank", "pianowreck"], "src": ["brown_leather", "medieval_wood", "rough_wood", "rust_coarse_01", "rusty_metal_04", "velour_velvet", "wood_cabinet_worn_long"]},
"stageprops": {"glow": true, "alpha": false, "models": ["capstan", "bellows", "winch", "swampdoor", "bigcrown", "anchor"], "src": ["brown_leather", "rock_05", "rough_wood", "rust_coarse_01", "rusty_metal_04", "velour_velvet", "wood_table_worn"]}
};
export const SURF = {
"cellfloor": {"tile": 3.0, "mean": [0.151, 0.139, 0.1276], "r": [0.956, 0.029, -1.567, 0.752], "like": "flagstone", "src": "rock_tile_floor", "pom": 0.03},
"cellwall": {"tile": 2.6, "mean": [0.1663, 0.1599, 0.1607], "r": [0.966, 0.0, -0.866, 0.826], "like": "castle_stone", "src": "medieval_blocks_03", "pom": 0.05},
"crag": {"tile": 4.0, "mean": [0.2505, 0.2081, 0.1662], "r": [0.972, 0.0, -0.629, 0.837], "like": "rock", "src": "rock_face_03"},
"deck": {"tile": 3.2, "mean": [0.2337, 0.1903, 0.1105], "r": [0.842, -0.006, -0.871, 0.669], "like": "planks_worn", "src": "weathered_brown_planks", "pom": 0.02},
"earth": {"tile": 2.6, "mean": [0.2909, 0.1868, 0.1039], "r": [0.971, -0.037, -0.366, 0.885], "like": "dirt", "src": "forest_ground_04"},
"oakbark": {"tile": 1.8, "mean": [0.1755, 0.1195, 0.0841], "r": [0.948, 0.041, -0.61, 0.888], "like": "bark", "src": "bark_willow_02"},
"stump": {"tile": 2.6, "mean": [0.4029, 0.2746, 0.1697], "r": [0.809, 0.054, -0.156, 0.786], "like": "bark", "src": "bark_brown_01", "pom": 0.04},
"turf": {"tile": 2.4, "mean": [0.1684, 0.1571, 0.0384], "r": [0.896, -0.11, 0.194, 0.881], "like": "grass", "src": "sparse_grass"}
};
