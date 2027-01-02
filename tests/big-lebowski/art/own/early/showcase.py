"""A proving ground for lakit and the Californian planting. Not shipped.
blender -b --python own/early/showcase.py   (writes the temporary set early_show; delete it afterwards)"""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../..'))
from lakit import *

s = land('early_show', 400, (-90, -60, 90, 60), ('lawn', 'tarmac', 'drygrass', 'chaparral'), 3, 65, grass=.6, view=os.environ.get('VIEW', 'la'), viewDir=[1, 0])
s.shape(lambda x, z: 0 * x)
street(s, [(-200, 0), (200, 0)], 12, 2, 2, verge=2, drives=[(200 - 40 + 3, -1, 4)], cross=[200 + 10], red=[(150, 160, 1)])
for i, (x, st) in enumerate(((-62, 'spanish'), (-48, 'spanish'), (-30, 'ranch'), (-14, 'craftsman'))):
    with s.on(x, -20, 0): bungalow(s, 13 if st == 'ranch' else 9, 10, style=st, seed=i + 3, flat=bool(i % 2) if st == 'spanish' else None, drive=10)
with s.on(2, -22, 0): apartments(s, 14, 14, 2)
with s.on(24, -22, 0): apartments(s, 18, 14, 3, style='block')
with s.on(52, -18, 0): storefront(s, 24, 12, 4.6, style='strip', canopy='mansard', lit=True)
with s.on(74, -18, 0): storefront(s, 12, 12, 5, style='old', name='PAWN')
with s.on(-50, 30, PI): warehouse(s, 30, 20, 9, name='PACIFIC COLD STORAGE', tank=True)
with s.on(-15, 28, PI): apartments(s, 18, 14, 3, style='spanish')
bays = lot(s, 5, 14, 40, 40, 2); parked(s, bays, fill=.5)
chainlink(s, [(5, 13), (40, 13), (40, 40)], 2.2, barbed=True)
blockwall(s, [(-70, -12), (-70, -30)]); picket(s, [(-19, -12), (-15, -12)])
wires(s, [(x, -7.2) for x in range(-90, 100, 30)], 11)
for x in (-60, -20, 20, 60): lamppost(s, x, 7, PI)
billboard(s, 50, 30, PI * .8); overpass(s, 130, 0, PI / 2, 40, 16, 6)
roadsign(s, -80, 9, PI / 2, 'Sepulveda Blvd\nNEXT RIGHT'); signal(s, 14, 7.5, -PI / 2); stopsign(s, -5, 7, 0); streetsign(s, 6, -7.5, 0, 'Venice Bl', 'Abbot Kinney')
hydrant(s, -24, -7); mailbox(s, -26, -8); mailbox(s, 40, -9, 0, 'drop'); newsbox(s, 44, -9.5); dumpster(s, 0, 30); bench_stop(s, 30, 9, PI, 'SMILE\nMORE')
guardrail(s, [(60, 14), (80, 14), (90, 20)]); median(s, [(60, 45), (90, 45)])
skyline(s, 500, -100)
kinds = ['fanpalm', 'palm', 'datepalm', 'ficus', 'jacaranda', 'eucalyptus', 'cypress', 'pine', 'joshua']
for i, k in enumerate(kinds): s.tree(k, -80 + i * 16, -48, 1)
for i, k in enumerate(['scrub', 'agave', 'yucca', 'bougainvillea', 'birdofparadise', 'iceplant', 'oleander']): s.tree(k, -75 + i * 4, 14, 1)
palms(s, [(-90, -7), (90, -7.8)], 22, 'fanpalm')
s.paint('drygrass', sstep(40, 44, -s.Z)); s.paint('chaparral', sstep(60, 64, -s.Z))
A(s, 'start', 0, 0)
s.save()
