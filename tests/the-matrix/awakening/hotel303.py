"""Opening-night dressing for the shared hotel room: rubbish bags, stencilled wall, cables, a torch."""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
import props as pr
import clutter as cl

b = B(303, micro=0.006, least=0.05); P = pr.pal()
with b.group('bags'):
    for x, z, r in ((0, 0, 0.34), (0.55, 0.1, 0.3), (0.25, -0.45, 0.28), (-0.5, -0.2, 0.26)):
        with b.at(x, 0, z, b.rnd(0, 6)): pr.trash_bag(b, P, r)
    with b.at(0.2, 0.4, -0.1, 1, 0.5): pr.trash_bag(b, P, 0.25)
    pr.rubble(b, L('plaster_dirty'), 18, 1.0, 0.08)
    floor_decal(b, 'dirt', 0, 0.006, 0, 2.4); floor_decal(b, 'damp', 0.6, 0.008, 0.8, 1.4, yaw=1)
    S = cl.Scatter(b, None, 303)
    with b.extra(2): S.fill([('plaster', 3), ('newspaper', 2), ('bottle', 2), ('can', 2), ('sheet', 2), ('flatbox', 1)], 14, -1.2, -1.0, 1.2, 1.2, loose=True)
with b.group('stencil'):
    # pale plank hoarding across the wall; origin at the foot, centre
    b.box(P['worn'], 0, 1.6, 0, 6.4, 3.2, 0.04); b.panel(SURF('stencil', 'hoarding'), 0, 1.6, 0.025, 6.4, 3.2)
    b.box(P['worn'], 0, 3.22, 0.03, 6.5, 0.08, 0.08); b.box(P['worn'], 0, 0.08, 0.04, 6.4, 0.16, 0.05)
    for x in (-3.2, 3.2): b.box(P['worn'], x, 1.6, 0.03, 0.08, 3.2, 0.08)
    # Wear stays at the margins, where her shadow does not fall.
    decal(b, 'drip', -2.5, 2.5, 0.028, 1.2, 1.3); decal(b, 'notice', -2.6, 1.5, 0.029, 0.4, 0.48, roll=0.05); decal(b, 'poster', 2.6, 1.6, 0.029, 0.5, 0.6, roll=-0.06)
    decal(b, 'rust', 2.4, 2.7, 0.028, 0.9, 0.9); decal(b, 'dirt', -1.8, 0.5, 0.028, 1.6, 0.7)
    floor_decal(b, 'dirt', -2.2, 0.006, 0.6, 1.8); floor_decal(b, 'crack2', 1.9, 0.006, 0.8, 1.3, yaw=2)
    with b.extra(2):
        S.taken.clear(); S.fill([('plaster', 4), ('chips', 2), ('plank', 1), ('sheet', 1)], 12, -3.1, 0.08, 3.1, 0.6, loose=True)
with b.group('rig'):
    # modem, battery and cables beside the laptop; origin on the table top
    with b.at(-0.1, 0, 0.15): pr.rack(b, P, 0.25, 0.05, 0.18, P['black'])
    b.on(P['black'], 0.3, 0, 0.15, 0.2, 0.14, 0.12, 0.01)
    for i in range(5):
        m = [P['rubber'], P['red'], P['blue']][i % 3]
        b.tube(m, [(-0.1 + i * 0.05, 0.02, 0.2), (i * 0.06, 0.01, 0.33), (0.1 + i * 0.05, -0.3, 0.4), (0.2 + i * 0.1, -0.74, 0.45), (0.8 + i * 0.2, -0.74, 0.3 - i * 0.1)], 0.006, 4)
    with b.at(0.55, 0, -0.05): pr.papers(b, P, 4, 0.08)
with b.group('torch'):
    with b.at(0, 0, 0, rx=PI / 2):
        b.lathe(P['black'], [(0.001, -0.15), (0.02, -0.15), (0.02, 0.05), (0.032, 0.09), (0.032, 0.12), (0.001, 0.12)], n=10)
        b.cyl(E('torch', '#e0fff8', 6), 0, 0.12, 0, 0.027, 0.003, 10)
b.export('hotel303')
