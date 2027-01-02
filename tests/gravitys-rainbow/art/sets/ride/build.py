"""Sixty metres of the same workings, tiled end to end for the rail-cart escape."""
import sys, os; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../kit'))
from works import *

s = Set('ride'); R = s.R
s.hall(density=7, cell=0.4); s.spp = 96; s.volcell = 1.2; s.vol = (-7, 0, -60, 7, 6, 0); s.wrap = 60; s.trimax = 70000
s.flooris('metal')
HW, H, RISE = 6.2, 3.4, 3.8
ROCK = Mat('hewn', '#b0aaa0'); CONC = Mat('bunker2', '#b0aca4'); CONC2 = Mat('bunker4', '#a8a49c'); FLOOR = Mat('cfloor2', '#a09c94')
WARM = 2500

s.floor(FLOOR, -7.5, -60, 7.5, 0)
bays = [(-1, -22, -15), (1, -50, -43)]
s.gallery_rock(ROCK, HW, H, RISE, -60, 0, 0.6, 0.75, 5, wrap=60, gaps=[(sd, a, b, 4.8) for sd, a, b in bays], n=20)
for x in (-3, 0, 3): s.rails(x, -60, 0, 1.2, step=1.0)
for z in (-5, -30, -38): s.rib(CONC2, HW, H, RISE, z, 0.8, 0.3)
# a concreted stretch
s.lining(CONC, HW - 0.05, H, RISE - 0.05, -38, -30)
with s.at(HW - 0.06, 0, -34, W_): s.stencil('B 12', 0, 2.2, 1.2, '#c8c0a8'); s.decal('leak', -2, 2.4, 4, 2, a=0.7)
with s.at(-HW + 0.06, 0, -34, E_): s.decal('tally', 1, 1.6, 1.6, a=0.7); s.decal('drip', -1.5, 2, 1, 2.5, a=0.7)

for i, (sd, a, b) in enumerate(bays):
    hw = (b - a) / 2
    with s.at(sd * HW, 0, (a + b) / 2, -sd * PI / 2):
        out = [(-hw - 1.2, 0), (-hw, 0)] + [(px, 2.6 + py) for px, py in vaultprof(hw, 2.0, 12)] + [(hw, 0), (hw + 1.2, 0), (hw + 1.2, 6.4), (-hw - 1.2, 6.4)]
        s.ext(CONC2, out, 1.6, z=-1.2, bev=0.03)
        s.lining(CONC, hw, 2.6, 2.0, -12, -1.2, 12); s.gable(CONC2, 0, -12, hw, 2.0, 2.6, below=2.6); s.floor(FLOOR, -hw, -12, hw, 1.5, 0.003)
        s.cagelamp(0, 3.6, -6, 4.6, '#ffb070' if i else '#a8c8ff', 10, 12)
        if i: s.cradle(0, -6, 0.4, 3.4); s.shellring(0, 1.3, -6, 0.85, 3, 0.4)
        else:
            for k in range(5): s.stack(['wcrate2'], -2 + k * 1.0, -4 - (k % 2) * 1.5, 1 + k % 3, k)
            s.drum(2.5, -3); s.drum(2.6, -3.8)

# shoring
for z in (-9, -12, -25, -55, -58):
    for sx in (-1, 1): s.beam(TIMBER, (sx * 5.6, 0, z), (sx * 5.8, 4.0, z), 0.28, 0.28); s.beam(TIMBER, (sx * 5.7, 3.0, z), (sx * 4.4, 4.1, z), 0.16, 0.16)
    s.beam(TIMBER, (-6, 4.2, z), (6, 4.2, z), 0.28, 0.32)
s.gantry(6.2, 5.0, -27, hook=0.8, hx=1.5)
s.rod(Mat('galv', '#8a8a84'), (3.4, 5.9, 0), (3.4, 5.9, -60), 0.5, 12, caps=False)
for z in range(-1, -60, -4): s.rod(GIRDER, (3.4, 5.9, z), (3.4, 5.9, z - 0.1), 0.55, 12, caps=False)
s.cablerun(-5.9, 2.8, -60, -22.5, 4); s.cablerun(-5.9, 2.8, -14.5, 0, 4); s.cablerun(5.9, 2.8, -42.5, 0, 4); s.cablerun(5.9, 2.8, -60, -50.5, 4)
s.pipes((5.8, 0.6, 0), (5.8, 0.6, -42.5), 2, 0.08, [RUST, painted('#5a4a40')], side=(0, 1, 0), flanges=5)

# rhythm of light
for i, z in enumerate((-7, -19, -34, -46, -56.5)):
    x = (-2, 2, 0, -2, 2)[i]
    s.cagelamp(x, 4.8, z, 7.2, WARM if i != 2 else '#ffb080', 12, 14, live=True, cone=125)
    s.lamp(x, 4.0, z, WARM, 2.5, r=10, rad=0.5)
for z in (-30.6, -37.4): s.bulklamp(-HW + 0.05, 2.6, z, E_, '#ff4020', 0.5, 5)

# clutter at the edges
for (x, z) in ((5.4, -3), (5.4, -14), (-5.4, -27), (5.4, -54), (-5.4, -41)):
    for k in range(3): s.drum(x, z - k * 0.7, c=R.choice(['#4a5244', '#5a4030']))
s.spool(5.6, -24, 0.2, 0.6, 0.6); s.rubblepile(-6.0, -47, 1.4, 0.8); s.rubblepile(6.0, -40.5, 1.2, 0.6)
for z in (-1.5, -53): s.stack(['wcrate'], -5.5, z, 2, PI / 2)
for i in range(12): s.fdecal(R.choice(['oil', 'damp', 'dirt']), R.uniform(-5, 5), R.uniform(-57, -3), R.uniform(1.5, 3), ry=R.uniform(0, 6), a=0.7)
s.litter(-5.5, -59, 5.5, -1, 50, kinds=('paper', 'chunk'))

# parked cradles, stacked timber and pipe racks break up the walls
for (x, z) in ((-5.5, -6.5), (5.5, -9)):
    for k in range(6): s.beam(TIMBER, (x + (k % 3) * 0.25 - 0.25, 0.12 + (k // 3) * 0.24, z - 2), (x + (k % 3) * 0.25 - 0.25, 0.12 + (k // 3) * 0.24, z + 2), 0.22, 0.22, 0)
for k in range(5): s.rod(RUST, (-5.4 - (k % 3) * 0.2, 0.12 + (k // 3) * 0.2, -36.5), (-5.4 - (k % 3) * 0.2, 0.12 + (k // 3) * 0.2, -31.5), 0.1, 8)
for z in (-16.5, -20.5, -44.5, -48.5):
    sx = -1 if z > -30 else 1; s.cb(GIRDER, sx * 5.6, 0, z, 0.5, 1.8, 0.9, 0.02); s.ball(lampglow('#60ff80' if z < -30 else '#ffb040', 4), sx * 5.34, 1.5, z, 0.04, 6)
for z in (-2, -26, -40, -52):
    sx = 1 if z % 4 else -1; s.cable(rubber(), (sx * 5.5, 4.5, z), (-sx * 5.5, 4.5, z - 3), 0.8, 0.02, 10)
for z in (-10.5, -23.5, -56.5):
    with s.at(5.75, 0, z, W_): s.box(Mat('planks', '#8a7050'), -0.6, 1.4, 0, 0.6, 2.1, 0.05, 0); s.stencil('HALT' if z < -20 else 'B', 0, 1.75, 0.4, '#e0d8c0', z=0.05)
s.probe(0, 2, -20); s.probe(0, 2, -46)
s.env['amb'] = (0.005, 0.006, 0.007); s.xk = 0.75; s.own = 10; s.ownmin = 30
s.look(fog=dict(color=[0.012, 0.011, 0.012], density=0.02, start=6), background=[0.012, 0.011, 0.012], grade='tungsten', vignette=0.35, far=260, tileFar=180,
       vol=dict(density=0.02, lights=1.0, ambient=0.05))
s.opts['cfloor2'] = dict(wet=0.35, puddle=0.3, macro=0.8)
s.opts['hewn'] = dict(wet=0.2, macro=0.7)
s.shot('ride', (0, 1.55, 0.6), (0, 1.3, -12), 70)
s.shot('left', (-3, 1.55, 0.6), (-3, 1.4, -12), 70, scroll=8)
s.shot('right', (3, 1.55, 0.6), (3.5, 1.6, -12), 70, scroll=24)
s.shot('bay', (2, 1.6, 0), (-4, 2, -10), 70, scroll=36)
done(s)
