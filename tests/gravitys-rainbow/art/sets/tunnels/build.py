"""The abandoned underground works at Nordhausen: one long gallery and three cross passages."""
import sys, os; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../kit'))
from works import *
from PIL import Image, ImageDraw
import fonts

s = Set('tunnels'); R = s.R
s.hall(density=7, cell=0.35); s.spp = 96; s.volcell = 1.2; s.vol = (-17, 0, -62, 17, 6, 8); s.trimax = 120000
s.flooris('stone'); s.indoors(-20, 0, -130, 20, 12, 12); s.weather('dust', 0.7)

HW, H, RISE = 5.6, 3.6, 4.2
ROCK = Mat('hewn', '#b0aaa0'); ROCK2 = Mat('hewn2', '#a8a49c'); CONC = Mat('bunker2', '#b0aca4'); CONC2 = Mat('bunker4', '#a8a49c'); FLOOR = Mat('cfloor2', '#a09c94')
WARM, COLD = 2500, '#b8cce8'

# ------------------------------------------------------------------ shell
cross = [(-1, -22.4, -14.6), (1, -34.4, -26.6), (-1, -46.4, -38.6)]
CH, CR = 2.6, 2.4   # cross passage wall height and rise
s.floor(FLOOR, -7, -64, 7, 14)
with s.mode(lmk=0.2): s.floor(FLOOR, -7, -150, 7, -64)
# concreted entrance, then hewn rock with lined stretches
s.lining(CONC, HW, H, RISE, -12, 12)
for z in (11.6, 6, 0, -6, -12): s.rib(CONC2, HW, H, RISE, z, 0.6, 0.3)
gaps = [(sd, a, b, CH + CR + 0.3) for sd, a, b in cross]
s.gallery_rock(ROCK, HW, H, RISE, -64, -12, 0.6, 0.6, 3, gaps=gaps)
with s.mode(lmk=0.2):
    s.gallery_rock(ROCK, HW, H, RISE, -150, -64, 0.6, 2.0, 3, n=12, gaps=[(1, -84, -77, 4.5), (-1, -100, -93, 4.5), (1, -118, -111, 4.5)])
    for sd, a, b in ((1, -84, -77), (-1, -100, -93), (1, -118, -111)):
        with s.at(sd * HW, 0, (a + b) / 2, -sd * PI / 2):
            s.lining(CONC, 3.6, CH, CR, -14, 0.3, 10); s.gable(CONC, 0, -14, 3.6, CR, CH, below=CH); s.floor(FLOOR, -4, -14, 4, 1)
            s.lamp(0, 3.5, -8, WARM, 6, r=12)
    s.gable(ROCK, 0, -150, HW + 1, RISE + 1, H, below=H)
for z in (-25, -37, -50, -63.5): s.rib(CONC2, HW, H, RISE, z, 0.7, 0.25)

# keep daylight out of the hill
s.blocker(-40, 10, -160, 40, 12, 12); s.blocker(-40, -1, -160, -20, 12, 12); s.blocker(20, -1, -160, 40, 12, 12)
s.blocker(-40, -1, 11, -6.2, 12, 12); s.blocker(6.2, -1, 11, 40, 12, 12); s.blocker(-7, 8.2, 11, 7, 12, 12)

for i, (sd, a, b) in enumerate(cross):
    zc = (a + b) / 2; hw = (b - a) / 2
    with s.at(sd * HW, 0, zc, -sd * PI / 2):
        L = 11.0
        # a concrete portal around the mouth
        out = [(-hw - 1.2, 0), (-hw, 0)] + [(px, CH + py) for px, py in vaultprof(hw, CR, 16)] + [(hw, 0), (hw + 1.2, 0), (hw + 1.2, CH + CR + 1.6), (-hw - 1.2, CH + CR + 1.6)]
        s.ext(CONC2, out, 1.6, z=-1.2, bev=0.03)
        s.stencil(str(17 + i * 4), 0, CH + CR + 0.7, 0.9, '#d8d0b8', z=0.41)
        if i == 1: s.lining(CONC, hw, CH, CR, -L, -1.2)
        else: s.gallery_rock(ROCK2 if i == 0 else ROCK, hw, CH, CR, -L, -1.2, 0.35, 0.6, 10 + i, n=14)
        s.floor(FLOOR, -hw - 1, -L - 0.5, hw + 1, 0.5, 0.003)
        s.gable(CONC if i == 1 else CONC2, 0, -L + 0.1, hw + 1, CR + 1, CH, below=CH)
        s.blocker(-hw - 2, 0, -L - 2, hw + 2, 8, -L - 0.3)
        for q in (-1, 1): s.blocker(q * (hw + 0.8), 0, -L, q * (hw + 2), 8, -1.5)
        s.blocker(-hw - 2, CH + CR + 1, -L, hw + 2, CH + CR + 2, -1.5)
        s.cablerun(-hw + 0.25, 2.5, -L, -1.5, 3, 4.5, 0.25)
        s.fdecal('oil', R.uniform(-1, 1), -5, 3, a=0.6); s.fdecal('damp', 1, -8, 4, a=0.7)

# ------------------------------------------------------------------ the portal and the day outside
with s.at(0, 0, 12, N_):
    for sx in (-1, 1):
        # blast doors standing open
        with s.at(sx * 5.3, 0, 0.2, sx * 1.3):
            s.box(Mat('rpaint2', '#8a9088'), min(0, -sx * 3.2), 0.1, -0.1, max(0, -sx * 3.2), 5.2, 0.1, 0.02)
            for y in (1, 2.6, 4.2): s.box(GIRDER, min(0, -sx * 3.2), y, 0.1, max(0, -sx * 3.2), y + 0.2, 0.2, 0.01)
s.wash((0, 3.5, 11.5), 10, 7, (0, -0.15, -1), '#d8e4ff', 60, live=True)
s.key((2, 7, 16), (-1, 0, 0), '#ffe8c8', 40, 40, live=True)
s.wash((0, 30, 50), 80, 70, (0, -1, 0), '#e8f0ff', 2500)
with s.mode(lmk=0.15):
    s.terrain(Mat('gravelroad', '#a0a098'), -60, 12, 60, 120, lambda x, z: np.clip((np.abs(x) - 12) * 0.5, 0, 30) * (0.7 + noise2(x * 0.05, z * 0.05, 2)) + np.clip((z - 70) * 0.8, 0, 40) * (0.6 + noise2(x * 0.03, z * 0.03, 5)), 30, 30)
    s.wallface(Mat('hewn', '#a0a098'), -60, 60, 0, 40, [(0, 0, 11.2, 7.8)], z=12.2)
    s.rails(0, 14, 60, 1.2, step=1.2)
    for i in range(26):
        x, z = R.uniform(-50, 50), R.uniform(30, 110)
        if abs(x) < 10 and z < 70: x += 22 * (1 if x > 0 else -1)
        y = min(30, max(0, (abs(x) - 12) * 0.5)) * 0.9 + min(40, max(0, (z - 70) * 0.8)) * 0.8
        s.put('pine', x, y - 2, z, i, R.uniform(1.2, 1.8), inst=True)
    s.casing(9, 30, 15, 36, 3, Mat('bplanks')); s.casing(-16, 40, -10, 50, 3.5, Mat('bplanks'))

# ------------------------------------------------------------------ services along the gallery
s.rails(0, -64, 14, 1.2)
with s.mode(lit='far'): s.rails(0, -150, -64, 1.2, step=1.4)
s.rails(-3.6, -11, 10, 1.0, ballast=False)
# ventilation duct high on the east side
s.rod(Mat('galv', '#8a8a84'), (3.6, 6.2, 11), (3.6, 6.2, -64), 0.55, 14, caps=False)
for z in range(10, -64, -3): s.rod(GIRDER, (3.6, 6.2, z), (3.6, 6.2, z - 0.08), 0.6, 14, caps=False)
for z in range(8, -64, -9): s.rod(iron(), (3.6, 6.7, z), (3.6, 8.5, z), 0.02, 4)
s.cablerun(5.35, 3.0, -26, 11, 5); s.cablerun(5.35, 3.0, -64, -35, 5)
s.cablerun(-5.35, 3.1, -14, 11, 4); s.cablerun(-5.35, 3.1, -38, -23, 4); s.cablerun(-5.35, 3.1, -64, -47, 4)
s.pipes((5.3, 0.5, 10), (5.3, 0.5, -26), 2, 0.07, [RUST, painted('#5a4a40')], side=(0, 1, 0), flanges=5)
s.pipes((-5.3, 0.4, -23), (-5.3, 0.4, -38), 2, 0.07, [RUST, painted('#5a4a40')], side=(0, 1, 0), flanges=5)
for z in (-4, -31, -56): s.ibeam((-5.8, 5.6, z - 6), (-5.8, 5.6, z + 6), 0.4, GIRDER); s.ibeam((5.8, 5.6, z - 6), (5.8, 5.6, z + 6), 0.4, GIRDER)
s.gantry(5.8, 6.0, -31, hook=2.2, hx=-1.5); s.gantry(5.8, 6.0, -55, hook=1.2, hx=2.0)
# crane rails' brackets
for z in (-36, -31, -26, -61, -56, -51, -9, -4, 1):
    for sx in (-1, 1): s.beam(GIRDER, (sx * 6.2, 4.4, z), (sx * 5.7, 5.4, z), 0.15, 0.15, 0)

# ------------------------------------------------------------------ lamps: pools of hard light
for i, z in enumerate((-8, -19, -30, -42, -53, -62)):
    x = -1.2 if i % 2 else 1.2
    s.cagelamp(x, 4.6, z, 8.2, WARM if i != 3 else '#ffd0a0', 16 if i != 4 else 7, 16, live=True, cone=110)
    s.lamp(x, 4.0, z, WARM, 1.2, r=10, rad=0.5)
with s.mode(lmk=0.2):
    for z in (-74, -88, -104, -122, -140): s.cagelamp(0, 4.6, z, 8, WARM, 14, 14)
# a red alarm beacon
s.ball(lampglow('#ff2010', 6), 5.2, 4.0, -37, 0.12, 10); s['beacon'] = [5.0, 4.0, -37]

# ------------------------------------------------------------------ dressing in the gallery
s.layout(block=[[-15.8, -21.8, -11.4, -19.4, 2.4], [12, -29, 15.8, -27.2, 1], [-15.8, -45.8, -12.6, -43.2, 1.2]])


def solidbox(x, z, w, d, h=1.2): s.block(x - w / 2, z - d / 2, x + w / 2, z + d / 2, h)


# entrance: stores left behind
for (x, z, n) in ((-4.6, 3, 'wcrate2'), (-4.7, 1.4, 'wcrate4'), (4.6, -6, 'wcrate2'), (4.5, -7.4, 'wcrate')):
    y = s.stack([n], x, z, 2, R.uniform(-0.2, 0.2) + PI / 2); solidbox(x, z, 1.0, 1.3, 1.6)
s.put('wcrate3', -4.6, 1.6, 3.1, 0.4)
for i in range(5): s.drum(4.8 + (i % 2) * -0.65, 2 + i * 0.6, c=R.choice(['#4a5244', '#5a4030', '#3e4448']))
solidbox(4.6, 3.2, 1.4, 3.2, 0.9); s.drum(3.6, 5.2, ry=0.6, lying=True, c='#5a4030')
s.put('handtruck', 4.4, 0, -3.5, 2.6); s.spool(-4.4, -9, 0.3); solidbox(-4.4, -9, 1.4, 1.4, 1.4)
with s.at(5.58, 0, 8, W_): s.stencil('HALLE A', 0, 2.2, 0.8, '#c8c0a8'); s.decal('leak', 3, 2.6, 5, 2, a=0.7)
with s.at(-5.58, 0, 3, E_): s.stencil('A 1', 0, 2.3, 1.0, '#c8c0a8'); s.decal('drip', 1.5, 2, 1, 2.5, a=0.7); s.decal('tally', -1.8, 1.4, 1.2, a=0.7)
with s.at(5.58, 0, -9, W_):
    s.put('powerbox', 0, 1.6, 0.2); s.wallpanel('dials', 1.4, 1.6, 0.8, 0.8, body=GIRDER); s.rod(iron(), (0, 1.8, 0.1), (0, 3, 0.1), 0.02)
s.keyon('entry', 1, 3000, 2.0, 2.5, 3.0)

# a line of cradles carrying empty casings down the east side
for i, z in enumerate((-12.5, -18.5, -23.5)):
    s.cradle(3.9, z, 0.03 * i, 3.4, 0.85, 1.35)
    if i != 1: s.shellring(3.9, 1.35, z, 0.82, 3.0 if i == 0 else 2.2, 0.03 * i, arc_=TAU if i == 0 else 4.6)
    solidbox(3.9, z, 1.9, 3.6, 2.0)
s.shellring(-3.9, 0.8, -28, 0.8, 3.2, 0.15, '#7a7c78'); solidbox(-3.9, -28, 2.0, 3.4, 1.6)
s.shellring(-4.2, 0.8, -33.5, 0.8, 2.4, -0.2, '#7a7c78', 4.0); solidbox(-4.2, -33.5, 2.0, 2.8, 1.6)
for z in (-29, -27): s.box(TIMBER, -4.9, 0, z - 0.1, -2.9, 0.2, z + 0.1, 0)
# timber shoring and fallen rock
for z in (-52, -58):
    for sx in (-1, 1): s.beam(TIMBER, (sx * 5.0, 0, z), (sx * 5.2, 4.2, z), 0.25, 0.25)
    s.beam(TIMBER, (-5.3, 4.3, z), (5.3, 4.3, z), 0.25, 0.3)
    for sx in (-1, 1): s.beam(TIMBER, (sx * 5.1, 3.2, z), (sx * 4.0, 4.2, z), 0.15, 0.15)
s.rubblepile(4.6, -40, 1.6, 0.9); solidbox(4.6, -40, 2, 2.6, 0.8)
s.rubblepile(-4.8, -55, 1.5, 0.8); solidbox(-4.8, -55, 2, 2.4, 0.8)
s.put('pick', 3.6, 0, -41.5, 0.4, rx=0.3); s.put('spade', 3.8, 0, -38.6, 1.2, rx=1.5)
s.jig(4.0, -44.5, 0, 3.6, 0.9, 1.5); solidbox(4.0, -44.5, 2.4, 3.8, 2.2)
for i in range(4): s.drum(4.7 - (i % 2) * 0.65, -55 - i * 0.7, c='#4a5244')
solidbox(4.4, -56, 1.4, 2.8, 0.9)
s.put('compressor', -4.2, 0, -60, 0.2, far=1); solidbox(-4.2, -60, 1, 1.8, 1.1)
# the waiting cart
s.gameprop('cart', 0, 0, -59.5, PI)
s.litter(-4, -60, 4, 6, 70, kinds=('paper', 'chunk', 'chunk'))
for i in range(16): s.fdecal(R.choice(['oil', 'damp', 'dirt', 'crack1', 'damp']), R.uniform(-4, 4), R.uniform(-60, 6), R.uniform(1.5, 4), ry=R.uniform(0, 6), a=0.7)
# standing water
for (x, z, r) in ((2.2, -27, 1.3), (-2.3, -44, 1.5), (2.4, -51, 1.1), (-2.0, -15, 1.0)):
    pts = [(x + math.cos(a) * r * (0.7 + 0.5 * float(noise2(math.cos(a) * 2 + x, math.sin(a) * 2, 4))), z + math.sin(a) * r * 1.5 * (0.7 + 0.5 * float(noise2(math.cos(a) * 2, math.sin(a) * 2 + z, 6)))) for a in np.linspace(0, TAU, 18, endpoint=False)]
    s.poly(water('#101418'), pts, 0.012, lit='vl'); s.fx('drip', (x, 7.5, z))
s.cfg['water'] = dict(deep='#05080a', shallow='#1a2024', clarity=0.4, waves=0.08, waveScale=0.3, foam=0, caustic=0)

# ------------------------------------------------------------------ s1: the assembly jig
s.jig(-13.6, -20.6, PI / 2, 4.2, 1.0, 1.5); s.shellring(-13.2, 1.5, -20.6, 0.78, 1.6, PI / 2, arc_=3.6)
s.setmark('s1', -13.4, 1.4, -19.6)
s.cagelamp(-13.2, 3.9, -18.6, 5.0, 3200, 9, 12, live=True)
y = s.workbench(-10, -15.3, PI); solidbox(-10, -15.3, 2.4, 0.8, 0.9)
s.put('vice', -10.8, y, -15.5, PI); s.put('toolbox', -9.4, y, -15.3, 0.3); s.put('oiltin', -10.1, y, -15.2); s.put('wrench', -9.9, y + 0.02, -15.5, 1, rx=PI / 2)
s.stack(['wcrate'], -15.6, -16.2, 2, 1.6); s.put('mrack', -15.9, 0, -18.3, PI / 2); s.spool(-8.5, -21.3, 1.2, 0.6, 0.7); solidbox(-8.5, -21.3, 1.3, 1.3, 1.2)
with s.at(-16.45, 0, -18.5, E_): s.decal('tally', -1.5, 1.8, 1.6, a=0.8); s.decal('tally', 1.2, 2.6, 1.4, a=0.6); s.decal('soot', 0, 3.5, 5, 2.5, a=0.6)
s.floorcables((-12, 0, -19.5), (-8, 0, -16), 3, 0.015, ('#151515', '#2a2420'))

# ------------------------------------------------------------------ s2: chalk signs
def signs():
    S = 768; im = Image.new('L', (S, S)); d = ImageDraw.Draw(im); r = random.Random(7); f = fonts.font('chalk', 70)
    def ring(cx, cy, rad, w=7):
        pts = [(cx + math.cos(a) * rad * (1 + 0.03 * math.sin(a * 3 + cx)), cy + math.sin(a) * rad) for a in np.linspace(0, TAU + 0.3, 60)]; d.line(pts, fill=235, width=w)
    ring(384, 384, 330, 9); ring(384, 384, 90)
    P = [(384 + math.cos(a) * 230, 384 + math.sin(a) * 230) for a in np.linspace(-PI / 2, 1.5 * PI, 5, endpoint=False)]
    for i, ((x, y), ch) in enumerate(zip(P, 'KDEMW')):
        ring(x, y, 62); d.text((x, y), ch, font=f, fill=240, anchor='mm'); d.line([x + (384 - x) * 0.28, y + (384 - y) * 0.28, x + (384 - x) * 0.6, y + (384 - y) * 0.6], fill=220, width=5)
    d.text((384, 384), '?', font=f, fill=240, anchor='mm')
    a = art.arr(im) * (0.45 + 0.8 * art.nz(S, S, 90, 3, 2))
    a = art.blur(a.astype(np.float32), 1.5, False) * (0.5 + 0.7 * art.nz(S, S, 12, 8, 3))
    return dict(c=np.ones((S, S, 3), np.float32) * 0.8, o=np.clip(a, 0, 1).astype(np.float32), r=0.95)
art.CAT['chalksigns2'] = (signs, 1.0)
with s.at(16.48, 0, -30.5, W_):
    s.decal('chalksigns2', 1.0, 1.9, 2.0, a=0.8); s.setmark('s2', 1.0, 1.8, 0.1)
    s.decal('tally', -2.0, 1.9, 1.8, a=0.8); s.decal('tally', -2.2, 2.9, 1.4, a=0.6); s.decal('leak2', 0, 4, 6, 2, a=0.6)
    s.bulklamp(2.8, 2.6, 0, 0, 2800, 4, 9, live=True)
y = s.workbench(13.8, -27.7, PI, 3.2)
s.put('radio', 13.2, y, -27.6, PI + 0.2, far=1); s.put('folders1', 14.4, y, -27.7, 0.4); s.put('wlantern', 15.0, y, -27.7); s.put('mess1', 14.0, y, -27.8, 0.2, tint='#a09888')
s.put('wchair', 12.0, 0, -29.3, 2.4, rx=1.4); s.cagelamp(10.5, 3.9, -30.5, 5.0, WARM, 7, 12)
for i in range(3): s.stack(['wcrate'], 9.5 + i * 1.1, -33.6, 1 + i % 2, 0.1 * i)
solidbox(10.6, -33.6, 3.4, 0.9, 1.2)
s.drum(15.8, -33.4); s.drum(15.1, -33.6, c='#5a4030')

# ------------------------------------------------------------------ s3: burnt files
s.put('wdesk', -14.2, 0, -43.8, 0, (1.2, 1.1, 1.1)); Y = 0.765 * 1.1
s.put('mess0', -14.2, Y, -43.8, 0.3, 1.2, tint='#4a4038'); s.put('folders0', -14.6, Y, -43.9, 0.5, tint='#6a5a48'); s.put('folders2', -13.7, Y, -43.9, 1.2, tint='#5a5048')
s.paper(pics.doc('FERTIGUNG', 'Los 00000. Einbau: schwarzes Gehäuse.\nKeine Seriennummer.\nAbnahme entfällt.', None, 3), -14.1, Y + 0.03, -43.65, 0.24, 0.2)
s.fdecal('scorch', -14.4, -43.9, 1.0, y=Y + 0.03, a=0.8)
s.setmark('s3', -14.1, Y + 0.15, -43.7)
# toppled cabinets
s.put('filecab', -15.5, 0.25, -45.6, 0.2, rx=PI / 2); s.put('filecab', -13.0, 0, -45.6, 0.1); s.put('wfilecab', -15.6, 0, -42.0, 1.9); solidbox(-15.6, -42, 0.8, 0.8, 1.3)
s.put('messbig', -12.5, 0, -42, 0.4, 1.2, tint='#5a5048'); s.put('messbig', -10, 0, -44, 2, 1.0, tint='#4a443e')
s.drum(-11.6, -45.2, c='#3a3430'); s.fdecal('scorch', -11.6, -45, 3, a=0.9); s.smoke(-11.6, 0.9, -45.2, 0.3); solidbox(-11.6, -45.2, 0.7, 0.7, 0.9)
with s.at(-16.45, 0, -42.5, E_): s.decal('soot', -2, 2.5, 5, 3, a=0.9); s.shelving(0.5, 3.2, 2.0, 0.4, 4, GIRDER, flat='files')
solidbox(-16, -40.6, 1.2, 3, 2)
s.cagelamp(-13.8, 3.8, -42.6, 5.0, 2400, 8, 12, live=True)
s.put('cot', -9.5, 0, -39.7, PI / 2); solidbox(-9.5, -39.7, 2, 0.9, 0.6)

# Tchitcherine's match
s.setmark('arch', -4.3, 0, -40.5, 0.9)
s.keyon('arch', -1, 2200, 1.6, 1.8, 2.6); s.key((-6.5, 3.5, -42), (-4.3, 1.6, -40.5), COLD, 2.5, 40)
s.keyon('gallery2', 1, 2800, 1.5, 2.5, 3.2)
s.fill(0, 3, -20, '#8090a8', 0.6, 14); s.fill(0, 3, -45, '#8090a8', 0.6, 14)
s.steam(3.5, 0.2, -36, 0.5)

# more of the works left behind
for z in (-15.2, -21.8): s.beam(TIMBER, (-7.5, 0, z), (-7.5, 3.4, z), 0.25, 0.25)
s.beam(TIMBER, (-7.5, 3.4, -22), (-7.5, 3.4, -15), 0.25, 0.3)
for z in (-39.2, -45.8): s.beam(TIMBER, (-8, 0, z), (-8, 3.4, z), 0.25, 0.25)
s.beam(TIMBER, (-8, 3.4, -46), (-8, 3.4, -39), 0.25, 0.3)
s.shellring(-10.5, 0.7, -17.6, 0.7, 1.8, 1.2, '#7a7c78', 3.5); solidbox(-10.5, -17.6, 1.8, 1.4, 1.2)
with s.at(10.5, 0, -27.0, N_): s.shelving(-1.2, 1.2, 2.2, 0.5, 4, GIRDER, ['tin', 'mjerry', 'oiltin', 'toolbox'], gap=(0.1, 0.4), lod=0)
solidbox(10.5, -27.3, 2.4, 0.6, 2)
s.put('ladder2', 8.5, 0, -27.4, PI); s.put('cart', 13.5, 0, -33.3, 0.2); solidbox(13.5, -33.3, 1.7, 1.2, 1.1)
for i in range(4): s.put('filecab' if i % 2 else 'wfilecab', -10.6 + i * 0.6, 0, -45.8, R.uniform(-0.1, 0.1))
solidbox(-9.7, -45.8, 2.6, 0.8, 1.3)
s.put('folders1', -10.2, 1.33, -45.8, 0.3); s.put('wcrate3', -12.2, 0, -39.6, 0.2); s.stack(['wcrate'], -7.6, -45.6, 2, 0.3)
for k in range(6): s.rod(RUST, (-4.6 - (k % 3) * 0.22, 0.12 + (k // 3) * 0.2, -50), (-4.6 - (k % 3) * 0.22, 0.12 + (k // 3) * 0.2, -53), 0.1, 8)
solidbox(-4.8, -51.5, 1, 3, 0.5)
s.probe(0, 2, -10); s.probe(0, 2, -40); s.probe(-11, 2, -18.5)

s.sky('kloofendal_48d_partly_cloudy_puresky', 1.2, sun=False, w=1024, showk=0.8)
s.env['amb'] = (0.004, 0.005, 0.006)
s.xk = 0.8
s.look(fog=dict(color=[0.012, 0.012, 0.014], density=0.018, start=4), background=[0.01, 0.01, 0.012], grade='tungsten', vignette=0.35, far=300,
       vol=dict(density=0.02, lights=1.0, ambient=0.05, noise=0.6), autoExposure=dict(min=0.7, max=1.6))
s.opts['cfloor2'] = dict(wet=0.35, puddle=0.35, macro=0.8, dirt=0.4)
for t in ('hewn', 'hewn2'): s.opts[t] = dict(wet=0.2, macro=0.7)
for t in ('bunker2', 'bunker4'): s.opts[t] = dict(dirt=0.6, macro=0.7)

s.shot('start', (0.5, 1.62, 5), (-0.5, 2.2, -20), 64)
s.shot('portal', (-1.5, 1.7, -12), (1, 2.5, 12), 62)
s.shot('gallery', (1.5, 1.62, -24), (-2, 2.4, -50), 64)
s.shot('jig', (-8, 1.62, -17), (-14, 1.3, -20.5), 62)
s.shot('chalk', (11.5, 1.62, -30), (16.5, 1.8, -31.5), 62)
s.shot('files', (-10.5, 1.62, -41.2), (-14.3, 1.0, -44), 62)
s.establish('Nordhausen', (2.5, 1.4, 3), (-1, 2.6, -25), 55)
s.establish('A rival', (2.5, 1.6, -30), (-4.5, 1.8, -41), 50)
done(s)
