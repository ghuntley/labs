"""Freely licensed sources. Poly Haven (CC0), ambientCG (CC0), Microsoft Rocketbox (MIT)."""
TEXTURES = {
    'grass': 'forrest_ground_01', 'meadow': 'rocky_terrain_02', 'leaves': 'dry_decay_leaves', 'forest': 'forest_leaves_04',
    'mud': 'muddy_tracks', 'soil': 'farm_soil', 'path': 'stony_dirt_path', 'gravel': 'gravel_floor_02',
    'road': 'road_damaged', 'asphalt': 'asphalt_02', 'cobble': 'cobblestone_floor_04', 'paving': 'precast_stone_paving',
    'ashlar': 'seaworn_sandstone_brick', 'rubble': 'sandstone_blocks_05', 'oldstone': 'medieval_blocks_05', 'drystone': 'stacked_stone_wall',
    'mossstone': 'mossy_stone_wall', 'brick': 'red_brick', 'flag': 'monastery_stone_floor', 'slab': 'large_grey_tiles',
    'checker': 'checkered_pavement_tiles', 'marble': 'marble_01', 'parquet': 'herringbone_parquet', 'boards': 'old_wood_floor',
    'panel': 'dark_paneled_wood', 'wood': 'dark_wood', 'oak': 'oak_veneer_01', 'planks': 'weathered_planks',
    'blackwood': 'black_painted_planks', 'siding': 'white_planks_clean', 'plaster': 'beige_wall_001', 'decay': 'damaged_plaster',
    'slate': 'roof_slates_03', 'tiles': 'roof_07', 'thatch': 'reed_roof_04', 'bark': 'bark_brown_02', 'bark2': 'trident_maple_bark',
    'shingle': 'clean_pebbles', 'sand': 'coast_sand_01', 'leather': 'brown_leather', 'velvet': 'velour_velvet',
    'tweed': 'poly_wool_herringbone', 'linen': 'rough_linen', 'carpet': 'dirty_carpet', 'rust': 'rust_coarse_01',
    'iron': 'corrugated_iron', 'knit': 'knitted_fleece', 'fleece': 'polar_fleece',
    'wool': 'caban', 'dressed': 'rock_surface',
}
# Scans whose scuffs, streaks and tooth become the shared wear and imperfection maps.
WEAR = {'scuff': 'green_metal_rust', 'flake': 'rusty_metal_04', 'smear': 'grey_plaster', 'streak': 'rusty_metal_02', 'tooth': 'white_plaster_02'}
# Scanned leaves from ambientCG, grown into boughs by boughs.py.
LEAVES = {'oak': 'LeafSet016', 'small': 'LeafSet024', 'beech': 'LeafSet014', 'fir': 'LeafSet019'}
HDRIS = {
    'day': 'kloofendal_48d_partly_cloudy_puresky', 'overcast': 'kloofendal_overcast_puresky', 'mist': 'kloofendal_misty_morning_puresky',
    'sunset': 'belfast_sunset_puresky', 'golden': 'evening_road_01_puresky', 'dawn': 'qwantani_dawn_puresky',
    'dusk': 'qwantani_dusk_2_puresky', 'clear': 'autumn_field_puresky',
    'night': 'kloppenheim_02_puresky',
    'room': 'lythwood_lounge', 'chapel': 'afrikaans_church_interior',
}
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
AVATARS = """Business_Female_01 Business_Female_02 Business_Female_03 Business_Female_04 Business_Male_01 Business_Male_03 Business_Male_04 Business_Male_06 Female_Adult_02 Female_Adult_04 Female_Adult_08 Female_Adult_09 Female_Adult_11 Female_Adult_12 Female_Adult_14 Female_Adult_15 Female_Party_02 Gardener_Male_01 Male_Adult_03 Male_Adult_05 Male_Adult_06 Male_Adult_07 Male_Adult_08 Male_Adult_11 Male_Adult_12 Male_Adult_14 Male_Adult_16 Male_Adult_20 Male_Child_01 Medical_Female_01 Medical_Male_03 Police_Male_02 Police_Male_04 Police_Male_07 Security_Male_01 Sports_Male_01""".split()
ANIMALS = 'Deer_Roe_Tabby_01 Bird_Duck_Male_01 Bird_Goose_White_01 Dog_Beagle_01 Sheep_White_01'.split()
CLIPS = """f_crouch_idle f_dancing_neutral f_gestic_laugh_low f_gestic_listen_neutral_01 f_gestic_listen_sad_01 f_gestic_shrug_01 f_gestic_talk_angry_01 f_gestic_talk_nervous_01 f_gestic_talk_neutral_01 f_gestic_talk_neutral_02 f_gestic_talk_sad_01 f_idle_nervous_01 f_idle_neutral_01 f_idle_neutral_02 f_knock_door f_run_neutral f_sit_chair_idle_neutral_01 f_sit_table_idle_neutral_01 f_trolley_idle f_walk_fast_01 f_walk_neutral_01 f_walk_slow_01 f_work_mid m_cheer_01 m_crouch_idle m_dancing_aggressive m_dancing_neutral m_documents_idle m_gestic_listen_neutral_01 m_gestic_listen_sad_01 m_gestic_shrug_01 m_gestic_talk_angry_01 m_gestic_talk_nervous_01 m_gestic_talk_neutral_01 m_gestic_talk_neutral_02 m_gestic_talk_sad_01 m_gestic_talk_self_assured_01 m_gestic_thoughtful_01 m_idle_angry_01 m_idle_look_around_01 m_idle_nervous_01 m_idle_neutral_01 m_idle_neutral_02 m_knock_door m_run_neutral m_run_slow_01 m_sit_chair_idle_neutral_01 m_sit_table_gestic_thoughtful m_sit_table_idle_neutral_01 m_trolley_idle m_walk_bruised m_walk_fast_01 m_walk_neutral_01 m_walk_slow_01 m_wave_01 m_work_mid m_work_table m_dancing_silly m_cheer_04""".split()

# Public-domain works from the Art Institute of Chicago (CC0 images): (artwork id, IIIF image id, credit)
ART = {
    'binsey': (183043, '145df0a2-9d2c-58f6-e0b4-ac6a81d4ef58', 'William Turner of Oxford, An April Shower: A View from Binsey Ferry Near Oxford (1842)'),
    'stoke': (4758, '400ce9e8-2f67-44e2-dd68-e6c98880d27f', 'John Constable, Stoke-by-Nayland (1836)'),
    'boats': (4796, '8641479e-c93e-f1a8-9925-19be061706da', 'J. M. W. Turner, Fishing Boats with Hucksters Bargaining for Fish (1837-38)'),
    'battle': (93394, 'a5274397-409c-1f76-866f-17d55cf31933', 'Hippolyte Bellangé, Battle Scene (c. 1825)'),
    'rumbold': (84707, 'a9e815b9-d203-e110-8b2b-d929276cbc61', 'Sir Joshua Reynolds, Sir Thomas Rumbold, Bt. (1788)'),
    'dupont': (105600, 'd763c113-194b-62a5-3e39-e2b479c5df47', 'Thomas Gainsborough, Sarah Dupont (c. 1777-79)'),
    'beatrix': (16551, '194674a2-f451-65f7-ba46-6aac4d894f0b', 'Dante Gabriel Rossetti, Beata Beatrix (1871-72)'),
    'virgin': (16295, '72083f93-6fe2-bfa8-b9a0-82e50c123015', 'Hans Memling, Virgin and Child (c. 1485)'),
    'frith': (180709, '57e7455f-9c4f-7b6d-ffac-6d2269258265', 'William Powell Frith, The Lovers (1855)'),
    'cottages': (49651, 'a414da01-a3bf-85e0-53a6-9dd1918bf4c2', 'John Constable, Landscape with Cottages (1809-10)'),
    'terrace': (5292, '39a6fc6e-acc4-304e-534f-2134a1b69244', 'Follower of Canaletto, The Terrace (c. 1745)'),
    'parliament': (16584, '03930df3-1e6c-eeca-8660-c0b22ca477ff', 'Claude Monet, Houses of Parliament, London (1900-01)'),
    'leave': (129473, '3224325d-c3a3-ca07-13c5-376f30ae8211', "William Holman Hunt, Father's Leave-Taking (1879)"),
    'country': (129471, 'b1ab5a20-d974-d3d2-cf62-34a0b3c81076', 'William Holman Hunt, The Day in the Country (1865)'),
    'naval': (77788, '3e734fd6-8ee1-84b7-cfdf-7df10e4cb948', 'Jacques Callot, The Naval Battle (1618-20)'),
    'saints': (6607, 'efedfaf0-b814-5ac5-502b-dffdc6ee25c0', 'Saints and Worshippers in Adoration, stained glass (1510-15)'),
    'lilies': (192781, '8cead5e1-0e73-405f-4e50-8088bd336c61', 'Louis Comfort Tiffany, Lilies (1892-95)'),
    'peacock': (103918, '2287bfa7-89a3-8c59-78ed-0d8f5f43b199', 'William Morris, Peacock and Dragon (1878)'),
    'carpet': (47947, '75c9cedb-c001-c22e-cf6c-8bc764e0e638', 'William Morris, "Swan House" Carpet (1887)'),
    'quilt': (54071, '85495116-d429-e52d-ab48-6d1c87578b5b', 'Ella Maria Deacon, Friendship Quilt (1842)'),
    'chintz': (186829, '1482360f-895e-0b6a-4ebb-f3f7d874b123', 'Length of Chintz (c. 1730/50)'),
    'tapestry': (464, '9df5b016-384e-60ba-15e6-391c92426647', 'Antoine Caron, The Feast, from The Story of Artemisia (1607-30)'),
}
