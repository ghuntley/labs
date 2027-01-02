# CC0 Poly Haven models: name -> (asset, target triangles, atlas cell)
PH = {
    'sofa': ('Sofa_01', 1400, 256),
    'armchair': ('ArmChair_01', 1000, 256),
    'sofa2': ('sofa_02', 1200, 256),
    'rocker': ('Rockingchair_01', 1400, 192),
    'chair': ('painted_wooden_chair_01', 700, 128),
    'chair2': ('GreenChair_01', 900, 192),
    'nightstand': ('ClassicNightstand_01', 600, 128),
    'console': ('ClassicConsole_01', 900, 192),
    'commode': ('GothicCommode_01', 900, 192),
    'sidetable': ('side_table_01', 500, 128),
    'roundtable': ('round_wooden_table_01', 800, 192),
    'tv': ('Television_01', 600, 128),
    'tv2': ('television_02', 600, 128),
    'bookshelf': ('wooden_bookshelf_worn', 1000, 192),
    'shelf': ('painted_wooden_shelves', 600, 128),
    'cabinet': ('painted_wooden_cabinet', 800, 192),
    'bench': ('painted_wooden_bench', 600, 128),
    'stool': ('wooden_stool_02', 500, 128),
    'barstool': ('bar_chair_round_01', 700, 128),
    'desk': ('metal_office_desk', 900, 192),
    'schooldesk': ('SchoolDesk_01', 700, 128),
    'rack': ('steel_frame_shelves_01', 900, 128),
    'crate': ('wooden_crate_01', 400, 128),
    'crate2': ('old_military_crate', 600, 128),
    'barrel': ('barrel_03', 500, 128),
    'winebarrel': ('wine_barrel_01', 700, 128),
    'trash': ('trashbag', 400, 128),
    'bin': ('metal_trash_can', 700, 128),
    'suitcase': ('vintage_suitcase', 700, 128),
    'wheelchair': ('wheelchair_01', 3000, 256),
    'clock': ('vintage_grandfather_clock_01', 900, 128),
    'bust': ('marble_bust_01', 1200, 128),
    'statue': ('gothic_statue', 1800, 192),
    'horse': ('horse_statue_01', 1200, 128),
    'catstatue': ('concrete_cat_statue', 800, 128),
    'whale': ('bronze_whale_statue', 800, 128),
    'vase': ('ceramic_vase_01', 400, 96),
    'plant': ('potted_plant_02', 2500, 192),
    'fern': ('fern_02', 900, 128),
    'stump': ('tree_stump_01', 800, 128),
    'rock': ('rock_moss_set_01', 1500, 192),
    'boulder': ('boulder_01', 900, 192),
    'firepit': ('stone_fire_pit', 700, 128),
    'ladder': ('wooden_ladder', 600, 96),
    'radio': ('vintage_radio_transceiver', 1000, 128),
    'microscope': ('industrial_microscope', 900, 128),
    'projector': ('filmstrip_projector_8mm', 1200, 128),
    'boombox': ('boombox', 500, 96),
    'stove': ('electric_stove', 900, 192),
    'coveredcar': ('covered_car', 1500, 192),
    'streetlamp': ('street_lamp_01', 900, 128),
    'daybed': ('vintage_day_bed', 900, 192),
    'picnic': ('wooden_picnic_table', 800, 128),
    'chalkboard': ('standing_chalkboard_01', 500, 128),
    'utility': ('utility_box_01', 400, 96),
    'frame2': ('fancy_picture_frame_01', 400, 128),
    'bullhead': ('bull_head', 1500, 128),
    'lantern': ('wooden_lantern_01', 600, 96),
    'barber': ('BarberShopChair_01', 1200, 192),
    'screen': ('chinese_screen_panels', 300, 128),
    'lifebuoy': ('lifebuoy', 400, 96),
    'bucket': ('wooden_bucket_01', 400, 96),
    'tyre': ('old_tyre', 400, 96),
    'chandelier': ('lantern_chandelier_01', 900, 128),
}
# keep only one item out of multi-item sets
ONLY = {'rock': 'rock02', 'fern': 'fern_02_a', 'suitcase': 'suitcase_01', 'bin': 'rust', 'crate2': '_a'}
# atlas layout shared by the Blender scripts and the packer
ATLAS = 2048
CELLS = ['leaf', 'leaf2', 'pine', 'grass', 'drygrass', 'blossom', 'frond', 'twig', 'ivy', 'flower', 'rose', 'reed', 'jacaranda', 'autumn', 'snowpine', 'weed']
def cell(name):
    i = CELLS.index(name); x, y = (i % 8) * 256, (i // 8) * 256
    return ((x + 2) / ATLAS, (y + 2) / ATLAS, (x + 254) / ATLAS, (y + 254) / ATLAS)
RESCALE = {'rack': 0.1, 'stool': 2.6, 'fern': 1.8, 'plant': 1.4, 'bench': 1.3}

# Pictures for frames, screens and sketches, kept at the foot of the atlas: name -> (x, y, w, h)
PICS_Y = 1344
PICS = {}
def _row(prefix, n, x, y, w, h, first=0):
    for i in range(n): PICS[f'{prefix}{first + i}'] = (x + i * w, y, w, h)
_row('l', 4, 0, 0, 320, 224)            # oil paintings
_row('n', 3, 1280, 0, 256, 192)         # press photographs
_row('n', 1, 1280, 192, 256, 192, 3)
_row('c', 2, 1536, 192, 256, 192)       # what the house cameras see
_row('c', 2, 0, 224, 256, 192, 2)
_row('d', 4, 512, 224, 192, 160)        # children's drawings
_row('p', 16, 0, 416, 128, 128)         # family snapshots
_row('h', 8, 0, 544, 128, 128)          # Polaroids of houses
_row('s', 4, 1024, 544, 256, 160)       # sketches and typed pages
def pic(name, aspect=None):
    """Atlas rectangle of a picture, cropped about its centre to the given width/height."""
    x, y, w, h = PICS[name]; x += 3; y += PICS_Y + 3; w -= 6; h -= 6
    if aspect:
        if w / h > aspect: x += (w - h * aspect) / 2; w = h * aspect
        else: y += (h - w / aspect) * 0.35; h = w / aspect
    return (x / ATLAS, y / ATLAS, (x + w) / ATLAS, (y + h) / ATLAS)
