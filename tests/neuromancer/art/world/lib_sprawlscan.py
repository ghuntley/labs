# Scanned CC0 props from Poly Haven for the Sprawl sets.
# Models the shared library also lists take another texture size, so their textures are their own.
from kit import scan


def S(name, src, tris=1500, res=512, **k): scan('sp_' + name, src, tris, res, **k)


# loft
S('ictable', 'industrial_coffee_table', 2000, 384)
S('hlamp', 'hanging_industrial_lamp', 1400, 384, origin='top', ground=False)
S('cagelamp', 'caged_hanging_light', 1400, 256, origin='top', ground=False)
S('mrack', 'worn_metal_rack', 2000, 384)
S('stove', 'electric_stove', 2000, 384)
S('microwave', 'vintage_microwave', 1200, 384, scale=0.55)
S('stool', 'metal_stool_03', 1200, 256)
S('pillows', 'throw_pillows_01', 1500, 384)
S('cases', 'vintage_suitcase', 2000, 512)
S('milcrate', 'old_military_crate', 1500, 384)
S('ladder', 'wooden_ladder_02', 1000, 256)
S('console', 'gaming_console', 1000, 256)
S('food', 'long_life_food', 1000, 256)
S('gallon', 'plastic_bottle_gallon', 600, 128)
S('cabinet', 'painted_wooden_cabinet', 1500, 512)
S('pcb', 'circuit_board', 800, 384)
S('drivers', 'screwdrivers_02', 600, 128)
S('drill', 'Drill_01', 800, 256)
S('tote', 'plastic_container', 800, 384)
S('pcrate', 'plastic_crate_03', 1200, 256)

# Metro Holografix
S('compressor', 'old_military_compressor', 2500, 512)
S('press', 'old_drill_press', 2500, 384)
S('projector', 'filmstrip_projector_8mm', 1500, 384)
S('megaphone', 'Megaphone_01', 800, 256)
S('rim', 'rusted_wheel_rim_01', 800, 256)
S('tyre', 'old_tyre', 700, 384)
S('drawers', 'vintage_wooden_drawer_01', 1500, 384)
S('books', 'book_encyclopedia_set_01', 1200, 256)
S('propane', 'propane_tank', 700, 384)
S('jerry', 'plastic_jerrycan', 700, 384)
S('crate', 'wooden_crate_02', 1000, 384)
S('vice', 'bench_vice_01', 900, 384)
S('wallclock', 'vintage_telephone_wall_clock', 1200, 256, origin='wall')
