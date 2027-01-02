# More scanned CC0 props from Poly Haven suited to the 1940s.
from kit import scan as S
for n, i, t, r, *o in [
    ('bananas', 'bananas', 1500, 512), ('uke', 'Ukulele_01', 2000, 512), ('chessset', 'chess_set', 4000, 512), ('chemset', 'chemistry_set', 4000, 512),
    ('bunsen', 'bunsen_burner', 600, 256), ('binoculars', 'vintage_binocular', 1200, 256), ('vsuitcase', 'vintage_suitcase', 1500, 512),
    ('candles', 'brass_candleholders', 2000, 512), ('encycl', 'book_encyclopedia_set_01', 2000, 512),
    ('wcan', 'watering_can_metal_01', 1200, 256), ('spade', 'rusted_spade_01', 800, 256), ('trowel', 'trowel_01', 500, 256), ('seedtray', 'seeding_tray_01', 1200, 256),
    ('broom', 'wooden_broom', 800, 256), ('boots', 'rubber_boots', 1000, 256), ('teaset', 'tea_set_01', 3000, 512), ('winebottles', 'wine_bottles_01', 2000, 512),
    ('cboard', 'wooden_cutting_board', 300, 256), ('mjug', 'metal_jug', 700, 256), ('croissant', 'croissant', 500, 256), ('onion', 'yellow_onion', 300, 256),
    ('cheesebox', 'CheeseBox_01', 500, 256), ('cans', 'russian_food_cans_01', 1200, 256), ('basket2', 'wicker_basket_02', 1200, 256),
    ('pcab', 'painted_wooden_cabinet', 2000, 512), ('pcab2', 'painted_wooden_cabinet_02', 2000, 512), ('pchair2', 'painted_wooden_chair_02', 1200, 256),
    ('pshelves', 'painted_wooden_shelves', 1500, 512), ('ptable', 'painted_wooden_table', 1200, 512), ('pstool', 'painted_wooden_stool', 800, 256),
    ('pnstand', 'painted_wooden_nightstand', 1000, 256), ('wtable4', 'WoodenTable_03', 1500, 512), ('shelf1', 'Shelf_01', 1500, 512), ('drawer', 'vintage_wooden_drawer_01', 2000, 512),
    ('picnic', 'wooden_picnic_table', 1500, 512), ('gallchair', 'gallinera_chair', 1500, 256), ('galltable', 'gallinera_table', 1500, 256),
    ('barrels', 'wooden_barrels_01', 4000, 512), ('omcrate', 'old_military_crate', 2000, 512), ('trashcan', 'metal_trash_can', 1500, 512),
    ('compressor', 'old_military_compressor', 4000, 512), ('mjerry2', 'metal_jerrycan', 800, 256), ('oiltin', 'oil_tin', 500, 256), ('oilcan', 'small_oil_can_01', 500, 256),
    ('hammer', 'cross_pein_hammer', 400, 256), ('crowbar', 'crowbar_01', 300, 256), ('sledge', 'sledgehammer_01', 500, 256), ('saw', 'handsaw_wood', 500, 256),
    ('wrench', 'pipe_wrench', 500, 256), ('pick', 'picke_dirty_01', 600, 256), ('axe', 'wooden_axe', 600, 256), ('ladder2', 'wooden_ladder_02', 1200, 256),
    ('stapler', 'vintage_stapler', 500, 256), ('magnifier', 'magnifying_glass_01', 500, 256), ('specs', 'round_spectacles', 600, 256), ('notepads', 'office_notepads', 800, 256),
    ('stationery', 'stationery_supplies', 1500, 256), ('binder', 'binder_notebook', 600, 256), ('postcards', 'postcard_set_01', 600, 512), ('alarm', 'alarm_clock_01', 800, 256),
    ('compass', 'seadogs_compass', 1000, 256), ('goblets', 'brass_goblets', 1200, 256), ('wcandle', 'wooden_candlestick', 500, 256),
    ('megaphone', 'Megaphone_01', 800, 256), ('torch', 'vintage_flashlight', 500, 256), ('pscreen', 'projector_screen', 1500, 512),
    ('bulb1', 'lightbulb_01', 500, 256), ('pillows', 'throw_pillows_01', 1200, 256), ('photo2', 'standing_picture_frame_02', 400, 256), ('coftable', 'CoffeeTable_01', 1500, 512),
    ('planter2', 'planter_box_02', 1200, 256), ('planter3', 'planter_box_03', 1200, 256), ('stump2', 'tree_stump_02', 1500, 512), ('branches', 'dry_branches_medium_01', 2000, 256),
    ('stone1', 'stone_01', 500, 256), ('mossrocks', 'rock_moss_set_01', 3000, 512), ('mossrocks2', 'rock_moss_set_02', 3000, 512), ('crocks', 'coast_rocks_05', 3000, 512),
    ('crocks2', 'coast_rocks_03', 3000, 512), ('rim', 'rusted_wheel_rim_01', 800, 256), ('bucket2', 'wooden_bucket_02', 800, 256), ('bowl1', 'wooden_bowl_01', 500, 256),
    ('cake', 'carrot_cake', 800, 256), ('buns', 'hamburger_buns', 800, 256), ('spinwheel', 'spinning_wheel_01', 3000, 512),
    ('cannon', 'cannon_01', 3000, 512), ('lifebelt', 'life_jacket', 1000, 256),
]:
    S(n, i, t, r)
S('wlantern', 'wooden_lantern_01', 1000, 256)
S('cagelight', 'caged_hanging_light', 1500, 256, origin='top', ground=False)
S('lchand', 'lantern_chandelier_01', 4000, 512, origin='top', ground=False)
S('chand3', 'Chandelier_02', 6000, 512, origin='top', ground=False)
S('wphoneclock', 'vintage_telephone_wall_clock', 1500, 256, origin='wall')
for i in (1, 2, 3): S(f'frame{i}', f'hanging_picture_frame_0{i}', 800, 256, origin='wall')
# collections split into single objects
S('bananas', 'bananas', 1200, 512, only='bunch'); S('banana1f', 'bananas', 300, 512, only='bananas_a')
S('vsuitcase', 'vintage_suitcase', 1000, 512, only='_01_'); S('vsuitcase2', 'vintage_suitcase', 1000, 512, only='_02_')
S('candles', 'brass_candleholders', 1500, 512, only='_03'); S('candles2', 'brass_candleholders', 600, 512, only='_02')
S('boots', 'rubber_boots', 500, 256, only='dirty_l')
S('wine1', 'wine_bottles_01', 500, 512, only='bordeaux'); S('wine2', 'wine_bottles_01', 500, 512, only='burgundy'); S('wine3', 'wine_bottles_01', 500, 512, only='champagne')
S('trashcan', 'metal_trash_can', 1000, 512, only='^metal_trash_can(_handle_(left|right))?$')
S('omcrate', 'old_military_crate', 1200, 512, only='_a$')
S('notepads', 'office_notepads', 200, 256, only='yellow_pad')
S('pillows', 'throw_pillows_01', 600, 256, only='pillow01')
for i in (1, 3, 4): S(f'mossrock{i}', 'rock_moss_set_01', 1500, 512, only=f'rock0{i}')
for i in (8, 11, 13): S(f'mossrock{i}', 'rock_moss_set_02', 1000, 512, only=f'rock{i:02d}')
for n, i, o in [('calathea', 'calathea_orbifolia_01', '_a$'), ('anthurium', 'anthurium_botany_01', '_a$'), ('anthurium2', 'anthurium_botany_01', '_b$'), ('pachira', 'pachira_aquatica_01', '_d$'), ('pachira2', 'pachira_aquatica_01', '_c$'),
                ('fernscan', 'fern_02', '_b$'), ('fernscan2', 'fern_02', '_c$'), ('shrub2', 'shrub_02', '_a$'), ('shrub2b', 'shrub_02', '_c$'), ('firsap', 'fir_sapling', '_a$')]:
    S(n, i, 1500, 512, leaf=True, only=o)
