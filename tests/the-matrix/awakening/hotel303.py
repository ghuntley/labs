"""Opening-night dressing for the shared hotel room: rubbish bags, stencilled wall, cables, a torch."""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
import props as pr
import clutter as cl

from scanmesh import Kit

b = B(303, micro=0.006, least=0.05); P = pr.pal(); K = Kit('kit_tech')
with b.group('bags'):
    for x, z, h in ((0, 0, 0.72), (0.6, 0.12, 0.62), (0.28, -0.5, 0.6), (-0.55, -0.2, 0.55)):
        a = b.rnd(0, 6)
        with b.rich(): K.put(b, 'bag', x, -0.02, z, a, h=h)
        with b.cheap(), b.at(x, 0, z, a): pr.trash_bag(b, P, h / 2.1)
    with b.rich(): K.put(b, 'bag', 0.15, 0.42, -0.15, 1, h=0.52, rx=0.5)
    pr.rubble(b, L('plaster_dirty'), 14, 1.0, 0.08)
    floor_decal(b, 'dirt', 0, 0.006, 0, 2.4); floor_decal(b, 'damp', 0.6, 0.008, 0.8, 1.4, yaw=1)
    S = cl.Scatter(b, None, 303)
    with b.extra(2): S.fill([('plaster', 3), ('newspaper', 2), ('bottle', 2), ('can', 2), ('sheet', 2), ('flatbox', 1)], 14, -1.2, -1.0, 1.2, 1.2, loose=True)
with b.group('stencil'):
    # Pale plank hoarding above the counter behind the desk. Origin at floor level, centre; faces +Z.
    # Each board stands a little proud of its neighbours, so raking light catches the joints.
    H = SURF('stencil', 'hoarding'); W, y0, y1 = 6.4, 0.6, 2.86
    b.box(P['worn'], 0, (y0 + y1) / 2, -0.03, W, y1 - y0, 0.04, bev=-1)
    x = -W / 2
    while x < W / 2 - 0.01:
        w = min(b.rnd(0.16, 0.24), W / 2 - x)
        if W / 2 - x - w < 0.1: w = W / 2 - x
        z = b.rnd(0.0, 0.012); top = y1 - b.rnd(0, 0.03); e = 0.004
        u0, u1 = (x + W / 2) / W, (x + w + W / 2) / W
        b.quad(H, (x + e, y0, z), (x + w - e, y0, z), (x + w - e, top, z), (x + e, top, z), (u0, y0 / 3.2, u1, top / 3.2))
        b.quad(H, (x, y0, z - 0.02), (x + e, y0, z), (x + e, top, z), (x, top, z - 0.02), (u0, y0 / 3.2, u0 + 0.002, top / 3.2))
        b.quad(H, (x + w - e, y0, z), (x + w, y0, z - 0.02), (x + w, top, z - 0.02), (x + w - e, top, z), (u1 - 0.002, y0 / 3.2, u1, top / 3.2))
        x += w
    b.box(P['worn'], 0, y1 + 0.02, 0.0, W + 0.06, 0.07, 0.08)
    for x in (-W / 2, W / 2): b.box(P['worn'], x, (y0 + y1) / 2, 0.0, 0.08, y1 - y0, 0.08)
    decal(b, 'drip', -2.6, 2.3, 0.016, 1.0, 1.0); decal(b, 'notice', 2.85, 1.4, 0.017, 0.34, 0.42, roll=0.05)
    decal(b, 'rust', 2.5, 2.5, 0.016, 0.8, 0.7)
    # Gear Trinity left on the counter, kept low so it stays out of her shadow.
    with b.extra(3):
      K.put(b, 'radio', 1.35, 0.78, 0.28, 0.3, sc=1.3); K.put(b, 'case', 1.85, 0.78, 0.25, 1.3); K.put(b, 'meter', -1.5, 0.78, 0.3, -0.4, sc=0.8)
      K.put(b, 'case', -2.6, 0.78, 0.25, 1.8)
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
