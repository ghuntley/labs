# Hotel suites, the loft in the Sprawl and Metro Holografix.
from tk import *

import sprawlsuites


@world('suite')
def suite(s): sprawlsuites.build(s)


@world('loft')
def loft(s):
    v = s.v; R = s.R; night, empty = v == 'night', v == 'empty'; H = 4.5; s.density = 10
    s.sound('loft', 'tense' if night else 'sprawl')
    if night: s.mood('tech', grime=0.4, rim=['#60a0ff', 0.18], vol=dict(d=0.02), fog=('#080a12', 0.012, 0.6), grade=dict(bloom=0.1, contrast=1.08, shadows=[0.9, 0.97, 1.15]))
    else: s.mood('room', grime=0.4, rim=['#fff0e0', 0.1], vol=dict(d=0.012, sun=1.2), grade=dict(bloom=0.07, contrast=1.06, sat=0.95))
    brick = Mat('brick', '#d0c0b8'); wins = [(-5.4 + i * 3.6, 1.0, 2.9, 2.9) for i in range(4)]
    s.shell(Mat('wfloor', '#b09880', r=0.4), brick, Mat('concrete', '#6a6660'), h=H, holes=lambda w: wins if w.faces(S_) else [], depth=0.35, skirt='flat', trimc=iron())
    with s.side('n'):
        for (x, y0, w, h) in wins:
            s.glazing(x, y0, w, h, 5, 5, iron('#1a1a1a'), z=-0.2, t=0.06, bar=0.018)
            s.box(Mat('concrete', '#8a847c'), x - w / 2 - 0.05, y0 - 0.06, -0.2, x + w / 2 + 0.05, y0, 0.08, 0.01)
            s.box(iron('#2a2a2a'), x - w / 2 - 0.1, y0 + h, -0.02, x + w / 2 + 0.1, y0 + h + 0.2, 0.03, 0.01)
            if not night: s.wash((x, 2.5, 0.4), w, h, (0, -0.3, 1), '#fff0e0', 5, key=False)
        if night:
            s.daylight('overcast', 0.3, sun=(0.4, 0.5, -1), sc='#6080ff', si=1.2, tint='#6080ff')
            s.view('bg_night', 0, 3, 14, 3, dist=45, e=1.4, span=3.4, curve=1.8, light=5, lc_='#5070c0')
            s.wash((-4, 2.5, 0.5), 3, 2.5, (0.2, -0.3, 1), '#ff4080', 3)
        else:
            s.daylight('clouds', 2.2, sun=(0.45, 0.6, -1), sc=4800, si=7)
            s.view('bg_sprawl', 0, 3, 14, 3, dist=45, e=1.5, c='#fff4e8', span=3.4, curve=1.8)
            s.fill(0, 3, 8, '#fff0e0', 4, 12)
    # structure
    tim = wood('#6a5040')
    s.beams(tim, -7.3, -6.3, 7.3, 6.3, H, 3.0, 0.3, 0.4, 'z'); s.beams(wood('#4a3a30'), -7.3, -6.3, 7.3, 6.3, H, 1.5, 0.12, 0.15, 'x')
    s.pipes((-7.3, 3.9, 5.6), (7.3, 3.9, 5.6), 3, 0.06); s.cyl(steel('#a0a0a0', 0.45), -7.3, 3.75, 3.2, 0.25, 14.6, 16, axis='x', caps='')
    for x in (-3.6, 0, 3.6): s.column(iron('#3a3430'), x, -6.2, 0.12, H, base=iron('#3a3430'))
    s.walldoor(-7, 4.5, w=1.8, h=2.6, mat=Mat('rpaint'), frame=iron(), kind='slide', light='#ff4020')
    # sleeping corner
    s.box(wood('#5a4030'), -6.1, 0, -4.0, -3.7, 0.06, -1.8, 0.01); s.put('futon', -4.9, 0.05, -2.9, E_, 1.05, tint='#a0a8b8')
    s.lift(-6.1, -4.1, -3.7, -1.7, 0.24); s.seat(-4.9, -2.9, -0.22)
    s.put('suitcase', -3.6, 0, -1.2, 0.3); s.put('shopbag', -4.2, 0, -1.3, 0.5); s.put('duffel', -4.8, 0, -1.3, 0.1)
    s.put('crate', -6.6, 0, -2.9, E_); s.put('pipelamp', -6.6, 0.35, -2.9, E_); s.lamp(-6.5, 0.9, -2.9, 2400, 1.2 if night else 0.3)
    # kitchen
    with s.at_wall(7, 0):
        s.kitchen(-2, 2, Mat('planks', '#c0b0a0'), steel('#8a8e94', 0.3), upper=False, splash=Mat('subway', '#c8c8c0'))
        s.wallshelf(0, 1.6, 3.6, 0.28, wood('#6a5040'), ['jar', 'pot', 'mug', 'carton0', 'bottle2', 'bowl', 'carton2'], gap=(0.05, 0.3))
        s.put('kettle', -1.2, 0.92, 0.35, 0.5); s.put('phone', 0, 0.92, 0.4, 0.2, 1.2); s.clutter(1.2, 0.92, 0.35, 0.5, 0.15, 'kitchen', 4)
        s.against('fridge', 2.6)
    for z in (-1, 1): s.pendant(6.6, 2.5, z, H, 2700, 2.5 if night else 0.8, 0.2, enamel('#8a2a20'))
    # table
    s.rtab(-1.5, 1, 0.5, 0.76, wood('#6a4a30'), iron()); s.clutter(-1.5, 0.76, 1, 0.25, 0.25, ['carton0', 'carton2', 'can', 'mug', 'ramen'], 4)
    s.chair(-1.5, 2.0, N_, 'plasticchair'); s.chair(-2.5, 1, E_, 'plasticchair')
    s.pendant(-1.5, 2.6, 1, H, 2600, 5 if night else 1.5, 0.3, enamel('#2a3a34'), vol=1.3)
    if empty:
        s.crates(3, -5.2, 5, ('cargo', 'cargo2', 'box', 'cargo3')); s.put('pallet', 4.8, 0, -5.2); s.put('ladder', 6.8, 0, -4, W_)
        s.put('handtruck', -6.8, 0, 1.5, E_); s.stack('box', -6.7, 0.3, 3)
    else:
        s.desk(3.25, -5.1, 0, 4.4, 1.0, 0.8, Mat('ply'), iron('#3a3e44'), 'four')
        s.rig(3.0, 0.8, -4.9); s.put('hosaka', 4.5, 0.8, -5.25, -0.2, 1.1)
        with s.at(3.1, 0, -5.45):
            s.rod(iron(), (0, 0.8, -0.02), (0, 1.2, -0.02), 0.025); s.callscreen(0, 1.38, 0.9, 0.6, 0, 'data4', '#50c0ff', 3.5 if night else 1.2)
        s.put('mon0', 2.1, 0.8, -5.3, 0.35, 1.1, light=2 if night else 0.7); s.put('crt2', 3.95, 0.8, -5.3, -0.3, 1.1, light=2 if night else 0.7)
        s.put('gearstack2', 1.4, 0.8, -5.25, 0.2); s.put('gear1', 5.1, 0.8, -5.2, -0.2); s.put('gear3', 5.1, 0.94, -5.2, -0.1)
        s.clutter(4.6, 0.8, -4.85, 0.6, 0.15, ['carton0', 'can', 'mug', 'carton2', 'papers'], 5); s.clutter(1.9, 0.8, -4.85, 0.4, 0.12, ['pcb', 'can', 'meter'], 3)
        s.put('shuriken', 3.6, 1.75, -6.04, 0, 1.6, rz=0.3)
        s.floorcables((3, 0, -5.5), (6.8, 0, -4.5), 5, 0.015); s.floorcables((2, 0, -5.5), (-1, 0, -6.1), 3, 0.015)
        for x in (2.2, 4.0): s.cables((x, 0.8, -5.5), (x + 0.5, 0.05, -5.7), 4, 0.05, 0.01, 0.1)
        s.put('gearstack2', 4.6, 0, -5.2)
        s.lamp(3.2, 1.6, -4.2, '#50c0ff', 3 if night else 0.8, rad=0.4)
        s.put('officechair', 3.7, 0, -4.1, N_ + 0.5)
        s.seat(1.6, -4.2, 0.34)
        it = s.put('rack', 6.95, 0, -4, W_); s.stock(it, ['gear0', 'gear2', 'box', 'cargo3', 'bookstack', 'radio'])
        s.put('toolchest', -6.95, 0, 1, E_); s.put('gearstack0', -6.95, 0, 2.2, E_); s.put('server2', 6.7, 0, -5.6, W_ + 0.3)
        with s.at_wall(-7, -0.5): s.poster('poster9', 0, 2.0, 1.3, tilt=0.02); s.poster('poster6', 1.3, 1.9, 1.1, tilt=-0.03)
        s.carpet(-1.5, 1.2, 3.4, 3.0, '#5a3a30', 'dcarpet')
    s.put('couch_l', 3, 0, 5.7, N_, 1.1)
    with s.at_wall(-3, 6):
        for x in (-2.6, 2.6): s.pilaster(brick, x, H, 0.5, 0.25)
    with s.at_wall(-7, 1.5): s.pipes((-2.5, 3.2, 0.1), (4, 3.2, 0.1), 2, 0.04, side=(0, 1, 0)); s.put('powerbox', 1.5, 1.8, 0)
    s.put('mcrate', -6.9, 0, -0.6, E_); s.put('duffel', -6.9, 0.46, -0.6, E_)
    for x in (-5.4, -1.8):
        with s.at(x, 0, -6.3):
            for j in range(12): s.cb(enamel('#8a8478'), -0.6 + j * 0.11, 0.15, 0.12, 0.07, 0.65, 0.16, 0.02)
    with s.at_wall(3, 6): s.pic('art5', 0, 2.2, 1.5, w=2.2, frame='black')
    with s.at_wall(-3, 6): s.decal('tag5', 0, 2.2, 3.5, a=0.8)
    s.put('floorlamp', 4.6, 0, 5.8, light=1 if night else 0.3); s.plant(-6.7, -5.7, 1.2, 'potpalm')
    if night: s.fill(0, 3, 1, '#5070c0', 2.5, 12); s.lamp(-3, 3, 3, '#5070c0', 2, rad=1)
    else: s.weather('motes', 300, '#ffe0c0', 12)
    s.grime(8, a=0.5, floor=('stain', 'dirt'), fn=8)
    s.roomprobe()
    s.cams(((-4, 1.9, 5), (2.5, 1.2, -5)), ((1.8, 1.6, -2.8), (3.2, 1.1, -5.2)), ((4, 1.8, -3), (-5, 1.2, 2)))


@world('finn', share={'construct': ''})
def finn(s):
    R = s.R; con = s.v == 'construct'; H = 3.0; s.h = H
    s.sound('hum', 'eerie' if con else 'sprawl')
    s.mood('grimy', fog=('#100c08', 0.02, 0.6), vol=dict(d=0.02), rim=['#ffc080', 0.14], grade=dict(bloom=0.08, sat=0.6 if con else 0.95, contrast=1.08, vig=0.5))
    # canyon of junk
    s.shell(Mat('cfloor', '#5a5650', r=0.5), Mat('grime', '#a09890'), Mat('concrete', '#403c38'), h=H, pad=0, areas=[(-3.2, 1.0, 3.2, 17)], skip=lambda w: w.faces(S_))
    outer = s.walls
    for i, z in enumerate(np.arange(15.8, 2, -2.3)):
        for sx in (-1, 1):
            s.put(f'junk{(i + (sx > 0)) % 3}', sx * (2.35 + R.uniform(-0.1, 0.15)), 0, z + R.uniform(-0.1, 0.1), -sx * PI / 2 + R.uniform(-0.08, 0.08), (1.05, 1.12, 1.0), tint=R.choice([None, '#c0d0ff', '#ffe0c0', '#d0ffd8']))
            t = R.random()
            if t < 0.35: s.put(R.choice(['tv', 'tv2', 'crt0', 'crt1']), sx * 1.75, 0, z + R.uniform(-0.6, 0.6), -sx * PI / 2 + R.uniform(-0.4, 0.4), 1.1, light=0.6)
            elif t < 0.6: s.put(R.choice(['radio', 'boombox', 'gearstack2', 'crt3']), sx * 1.8, 0, z, -sx * PI / 2 + R.uniform(-0.3, 0.3), 1.0, light=0.6)
            if R.random() < 0.3: s.put(R.choice(['crt1', 'crt3', 'tv2']), sx * 1.95, 1.3, z + 0.3, -sx * PI / 2, 1.0, light=0.8)
    for z in np.arange(3, 16, 1.7): s.cables((-2.5, 2.9, z), (2.5, 2.9, z + R.uniform(-1, 1)), 3, R.uniform(0.2, 0.5), 0.014)
    s.floorcables((-1.5, 0, 16), (-1.3, 0, 2), 3, 0.015); s.floorcables((1.5, 0, 14), (1.4, 0, 3), 3, 0.015)
    for z in (14, 10, 6, 2.6): s.pendant(0, 2.55, z, H, 2600, 3.2, kind='bulb', vol=1.0)
    s.lamp(1.2, 1.4, 8, '#40c0ff', 1.2); s.lamp(-1.2, 1.2, 12, '#ff4080', 1.0); s.lamp(-1.2, 1.6, 5, '#60ff90', 0.8)
    with s.at(0, 0, 17, N_): s.door(0, 1.4, 2.3, kind='metal', mat=Mat('rpaint')); s.neon('METRO HOLOGRAFIX', '#ff4080', 0, 2.65, 0.35, i=1.5, maxw=3)
    s.litter(-1.5, 2, 1.5, 16, 25, kinds=('paper', 'can', 'chunk'))
    for z in (4, 9, 13): s.fdecal('oil', R.uniform(-0.8, 0.8), z, 1.5, ry=z, a=0.6)
    # army blanket in the doorway
    for sx in (-1, 1): s.box(Mat('grime', '#a09890'), sx * 1.4, 0, 0.9, sx * 3.3, H, 1.05, 0)
    bl_ = cloth('#4a4a34', 'tweed')
    s.box(Mat('concrete', '#504c48'), -1.5, 2.35, 0.85, 1.5, H, 1.05, 0.01)
    s.curtain(bl_, 0, 3.0, 0.75, 2.25, 1.12, two=True)
    for sx in (-1, 1): s.curtain(bl_, sx * 1.3, 0.5, 2.4, 0, 1.1, depth=0.07, two=True)
    # white inner room
    s.shell(Mat('polish', '#989894'), Mat('plaster', '#b8b8b4'), Mat('plaster', '#b0b0ac'), h=H, pad=0.4, areas=[(-3.5, -7, 3.5, 0.5)], join_=[(-1.0, 0, 1.0, 3)], skirt='flat', trimc=steel())
    s.rtab(0, -3.5, 0.6, 0.76, Mat('cfloor', '#8a8478', mode='std'), steel())
    s.put('ashtray', 0.2, 0.76, -3.5, 0, 1.3); s.put('plate', -0.2, 0.76, -3.4); s.cb(paint('#c8a870', 0.8), -0.2, 0.77, -3.4, 0.12, 0.04, 0.1, 0.01)
    s.put('tumbler', 0, 0.76, -3.75); s.put('bottle4', 0.25, 0.76, -3.3); s.put('mug', -0.3, 0.76, -3.65); s.put('papers', 0.05, 0.76, -3.15, 0.4, 0.7)
    s.seats('plasticchair')
    s.put('pylon', -3.3, 0, -1.2); s.put('pylon', -1.5, 0, -1.2); s.box(enamel('#d0d0cc'), -3.42, 2.3, -1.5, -1.38, 2.45, -0.9, 0.02)
    s.lamp(-2.4, 1.5, -1.2, '#60c0ff', 0.8)
    with s.at(-2.4, 0, -1.2, 0.78): s.box(paint('#111111'), -0.4, 0, -0.04, 0.4, 0.008, 0.04, 0); s.box(paint('#111111'), -0.04, 0, -0.4, 0.04, 0.008, 0.4, 0)
    for x in (-3.2, -2.55, 2.55, 3.2): s.put('server' if x < 0 else 'server2', x, 0, -6.9)
    s.put('steeltable', 0, 0, -6.9, 0, (1.6, 0.85, 1.0))
    s.workstation(0.2, 0.765, -6.9, 0, 2, 'crt'); s.put('desklamp', -1.0, 0.765, -7.0, 0.6); s.put('scope2', 1.0, 0.765, -6.95, -0.5); s.clutter(-0.5, 0.765, -6.75, 0.3, 0.15, 'tech', 3)
    s.lamp(-0.9, 1.4, -6.7, 3500, 0.8)
    with s.side('n'): s.wallpanel('breakers', -1.3, 1.9, 0.8, 0.8); s.monitor('data2', 0.2, 1.9, 1.2, 0.75, i=0.8); s.wallpanel('cables', 1.5, 1.9, 0.8, 0.8)
    with s.at_wall(3.5, -3.5): s.shelving(-1.6, 1.6, 2.3, 0.45, 5, enamel('#8a8e90'), ['gear0', 'gear1', 'gear2', 'radio', 'cargo3', 'instr', 'meter', 'tv2', 'laptop', 'toolbox'], gap=(0.03, 0.15), lod=0)
    with s.at_wall(-3.5, -4.5):
        s.shelving(-1.2, 1.2, 2.3, 0.4, 5, enamel('#8a8e90'), flat='labgear')
        s.put('filecab', 1.7, 0, 0.35)
    with s.at_wall(2.8, 0.5): s.put('gearstack0', 0, 0, 0.35); s.put('gearstack1', 0.8, 0, 0.35); s.wallpanel('servers', 0.4, 1.9, 1.0, 0.8, leds=True)
    s.tray((-3.9, 2.85, -6.5), (3.9, 2.85, -6.5)); s.pipes((-3.7, 2.8, -7.4), (-3.7, 2.8, 0.9), 2, 0.04)
    s.plight(0, H, -3.5, 1.5, 1.5, 5500, 2.6, e=3); s.plight(0, H, -0.6, 1.2, 0.4, 5500, 1.0, e=3); s.plight(0, H, -6.2, 1.6, 0.4, 5500, 1.2, e=3)
    s.probe(0, 1.5, -3, (-3.9, 0, -7.4, 3.9, H, 0.9)); s.probe(0, 1.5, 9, (-2, 0, 1, 2, H, 17))
    s.cams(((0.3, 1.6, 15), (0, 1.4, 0)), ((2.6, 1.8, -0.3), (-1, 1.0, -5)), ((-2.5, 1.7, -6), (2, 1.2, -2)))
