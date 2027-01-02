"""Scanned Poly Haven models: triangle budget and source id."""
MODELS = {
    'armchair': 2500, 'sofa': 2000, 'bust': 3000, 'statue': 4000, 'rocker': 2500, 'bed': 4000, 'cabinet': 3000, 'commode': 1500,
    'clock': 2000, 'console': 1500, 'sidetable': 800, 'chair': 1200, 'gchair': 1500, 'tv': 800, 'suitcase': 1500, 'lamp': 2000,
    'wheelchair': 3000, 'stump': 1500, 'rock': 800, 'jerrycan': 800, 'crate': 600,
    'bench': 600, 'vase': 600, 'chandelier': 3000,     'pot': 600, 'tyre': 600, 'daybed': 1500, 'spade': 600, 'desk': 1500,     'gate': 4000, 'shelf': 1500 }
MODEL_SRC = {
    'armchair': 'ArmChair_01', 'sofa': 'Sofa_01', 'bust': 'marble_bust_01', 'statue': 'gothic_statue', 'rocker': 'Rockingchair_01',
    'bed': 'GothicBed_01', 'cabinet': 'GothicCabinet_01', 'commode': 'GothicCommode_01', 'clock': 'vintage_grandfather_clock_01',
    'console': 'ClassicConsole_01', 'sidetable': 'side_table_01', 'chair': 'dining_chair_02', 'gchair': 'GreenChair_01', 'tv': 'Television_01',
    'suitcase': 'vintage_suitcase', 'lamp': 'street_lamp_01', 'wheelchair': 'wheelchair_01',     'stump': 'tree_stump_01', 'rock': 'rock_moss_set_01', 'jerrycan': 'metal_jerrycan_green', 'crate': 'wooden_crate_01',
    'bench': 'painted_wooden_bench', 'vase': 'antique_ceramic_vase_01',     'chandelier': 'Chandelier_01',     'pot': 'planter_pot_clay', 'tyre': 'old_tyre', 'daybed': 'vintage_day_bed', 'spade': 'rusted_spade_01',
    'desk': 'WoodenTable_03',     'gate': 'large_iron_gate',     'shelf': 'wooden_bookshelf_worn', }
MODELS = {MODEL_SRC[k]: v for k, v in MODELS.items()}
