"""A small test room that exercises the pipeline:  python demo.py && python build.py demo --fast"""
from scene import Scene
S = Scene('demo', layout={'walk': [[-4, -4, 4, 4]], 'block': [], 'marks': {'start': [0, 0, 3, 3.14]}},
          sky={'hdri': 'kloofendal_48d_partly_cloudy_puresky', 'power': 1.0}, sun={'elevation': 28, 'azimuth': 200, 'color': 4500, 'power': 4})
brick = S.mat('brick', ph='red_brick_03', depth=0.04, dirt=0.3)
floor = S.mat('floor', ph='wood_floor_worn', depth=0.01)
plaster = S.mat('plaster', ph='painted_plaster_wall')
lamp = S.mat('lamp', color='#ffcc88', emit=2700, glow=8)
S.box(floor, (-4, -0.2, -4), (4, 0, 4)); S.box(plaster, (-4, 3.2, -4), (4, 3.4, 4))
S.box(brick, (-4.2, 0, -4), (-4, 3.2, 4)); S.box(plaster, (4, 0, -4), (4.2, 3.2, 4)); S.box(plaster, (-4, 0, 4), (4, 3.2, 4.2))
S.box(brick, (-4, 0, -4.2), (-1, 3.2, -4)); S.box(brick, (1, 0, -4.2), (4, 3.2, -4)); S.box(brick, (-1, 0, -4.2), (1, 1, -4)); S.box(brick, (-1, 2.6, -4.2), (1, 3.2, -4))
S.box(brick, (1.5, 0, -1), (2.1, 1.2, -0.4))
S.box(lamp, (-2.1, 2.4, 0), (-1.9, 2.6, 0.2), cast=0, bake='none')
S.light('point', pos=(-2, 2.3, 0.1), color=2700, power=5, live=True)
S.model('ArmChair_01', (-2, 0, -1.5), yaw=0.6)
for i in range(8): S.model('wooden_crate_01', (3.3, 0, -3 + i * 0.8), yaw=1.57, scale=0.8)
S.shot('a', (2.5, 1.6, 3.2), (-1.5, 1.0, -2)); S.shot('b', (-3, 1.6, 2), (2, 0.8, -2))
print(S.save())
