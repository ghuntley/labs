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
    'saints': (6607, 'efedfaf0-b814-5ac5-502b-dffdc6ee25c0', 'Saints and Worshippers in Adoration, stained glass (1510-15)'),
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
