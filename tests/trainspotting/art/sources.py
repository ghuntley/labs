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

from cast_sources import AVATARS, ANIMALS, CLIPS
from model_sources import MODELS, MODEL_SRC

# Poly Haven scans worked into the period surfaces of build_period.py.
PERIOD = {
    'stoneface': 'sandstone_cracks', 'rock': 'rock_surface', 'ashlarscan': 'sandstone_blocks_08', 'rough': 'large_sandstone_blocks_01',
    'stucco': 'white_stucco_02', 'render': 'grey_plaster_02', 'concrete': 'concrete_wall_006', 'concrete2': 'concrete_floor_02',
    'peel': 'peeling_painted_wall', 'peel2': 'worn_cracked_plaster', 'carpet': 'dirty_carpet', 'lino': 'linoleum_brown', 'lino2': 'old_linoleum_flooring_01',
    'grass': 'leafy_grass', 'drygrass': 'withered_grass', 'asphalt': 'asphalt_02', 'road': 'road_damaged_2', 'leather': 'leather_white',
    'brick': 'yellow_brick', 'shutter': 'painted_metal_shutter', 'ply': 'plywood', 'linen': 'rough_linen', 'velvet': 'velour_velvet',
    'dirt': 'dirty_concrete', 'plaster': 'damaged_plaster', 'jersey': 'cotton_jersey', 'denim': 'denim_fabric_03', 'cord': 'ribbed_corduroy',
    'wood': 'oak_veneer_01', 'moss': 'forest_ground_05', 'fleece': 'polar_fleece', 'wool': 'caban',
}
# Open-licence typefaces (SIL OFL) used only to draw posters, labels and graffiti into textures.
FONTS = {
    'anton': 'anton/Anton-Regular.ttf', 'marker': 'permanentmarker/PermanentMarker-Regular.ttf', 'spray': 'rubikspraypaint/RubikSprayPaint-Regular.ttf',
    'sedgwick': 'sedgwickavedisplay/SedgwickAveDisplay-Regular.ttf', 'bebas': 'bebasneue/BebasNeue-Regular.ttf', 'alfa': 'alfaslabone/AlfaSlabOne-Regular.ttf',
    'shrikhand': 'shrikhand/Shrikhand-Regular.ttf', 'elite': 'specialelite/SpecialElite-Regular.ttf', 'bungee': 'bungee/Bungee-Regular.ttf',
    'pacifico': 'pacifico/Pacifico-Regular.ttf', 'archivo': 'archivoblack/ArchivoBlack-Regular.ttf', 'righteous': 'righteous/Righteous-Regular.ttf',
    'dmserif': 'dmserifdisplay/DMSerifDisplay-Regular.ttf', 'hand': 'coveredbyyourgrace/CoveredByYourGrace.ttf', 'staat': 'staatliches/Staatliches-Regular.ttf',
}
