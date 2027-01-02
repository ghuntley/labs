# Chiba interiors: the Chatsubo, the Jarre de Thé, Deane's office, the arcade, Cheap Hotel.
from tk import *

@world('chat', share={'late': '', 'dawn': ''})
def chat(s):
    v = s.v; em = v == 'emergency'; dawn = v == 'dawn'; late = v == 'late'; R = s.R
    s.sound('room' if dawn else 'bar', 'tense' if em else 'sad' if dawn else 'chiba')
    s['crowd'] = 0 if dawn else 12 if late or em else 9
    H = 3.4; s.h = H; s.density = 14
    acc, acc2 = ('#30ffb0', '#ff30a0') if em else ('#ff8a30', '#ff2a20')
    warm = '#70ffd0' if em else 2600
    k = 0.3 if dawn else 1.0
    s.mood('grimy' if not em else 'tech', refl=0, reflK=0.5 if not em else 0.9, vol=dict(d=0.02 if not dawn else 0.012),
           rim=[acc2 if em else '#ff9050', 0.12],
           grade=dict(sat=0.75 if dawn else 1.05, bloom=0.08, shadows=[0.9, 0.98, 1.12], highs=[1.05, 1.0, 0.94]))
    s.xk = 0.75 if dawn else 0.9
    area = [[-7.0, -7.0, 7.0, 6.0]]
    if em:
        body, topm, trimc = Mat('clean', '#3a4048'), Mat('bmarble', mode='std', r=0.12), chrome(r=0.2)
        s.shell(Mat('bmarble', r=0.18, mode='floor'), Mat('clean', '#4a5058'), Mat('seams', '#202428'), h=H, areas=area, skirt='flat', trimc=trimc, crown='cove')
    else:
        body, topm, trimc = wood('#4a2c1a'), Mat('dwood', '#c8b0a0', r=0.28), wood('#2a1a10')
        s.shell(Mat('wfloor', '#a89888', r=0.34), Mat('oldplaster', '#a89880'), Mat('dplanks', '#605048', mode='std', r=0.8), h=H, areas=area, skirt=True, trimc=trimc, wains=(Mat('wpanels', '#a08070'), 1.15), crown=True,
                each=lambda w: dict(wall=Mat('brick2', '#a09088')) if w.faces(E_) or w.faces(S_) else None)
    seatm = Mat('tufted', '#5a1818' if not em else '#1a4a4a')

    # ---- bar
    s.counter(-7.3, 7.3, 0.75, 1.08, body, topm, z=-4.3, kind='slats' if em else 'panel', strip=acc)
    s.lift(2.5, -5, 3.5, -4.2, 1.08)
    s.taps(1.5, 1.08, -4.85, 5)
    for x in (-5.2, -3.9, -2.6, -0.3, 0.6, 4.0, 4.9, 6.2):
        s.put(R.choice(['pint', 'pint', 'tumbler', 'bottle4']), x + R.uniform(-0.1, 0.1), 1.08, -4.5 + R.uniform(-0.1, 0.1), R.uniform(0, 6))
        if R.random() < 0.5: s.put('ashtray', x + 0.3, 1.08, -4.55, lod=1)
    for x in (-4.8, -3.4, 2.0, 4.3, 5.3): s.put('stool2' if em else 'stool', x, 0, -3.9, R.uniform(0, 6), tint='#40a0a0' if em else None)
    s.box(trimc, -5.6, 2.6, -5.0, 5.6, 2.68, -4.4, 0.01)
    for x in (-5.4, -1.8, 1.8, 5.4): s.rod(brass() if not em else chrome(), (x, 2.68, -4.7), (x, H, -4.7), 0.015)
    for x in np.arange(-4.8, 5, 1.6): s.downlight(x, 2.6, -4.7, warm, 0.9 * k, 60, vol=1.5)
    for x in np.arange(-5.3, 5.3, 0.2):
        if abs((x + 4.8 + 0.8) % 1.6 - 0.8) > 0.3: s.put('wineglass', x, 2.6, -4.55, 0, rx=PI, lod=2)
    s.row(['bottle2', 'bottle9', 'bottle6', 'bottle0'], -5.4, 5.4, 2.68, -4.7, gap=(0.2, 0.9), lod=1)

    with s.side('n'):
        s.backbar(-5.2, 5.2, 1.0, 3, 0.42, 0.28, body, acc, i=0.9 * k, mirror_=mirror('#706860') if not em else mirror('#304850'))
        s.put('register' if not em else 'mon2', -3.0, 1.0, 0.3, 0.2, 0.7 if not em else 1)
        s.row(['bottle2', 'bottle9', 'tumbler', 'bottle6'], 1.0, 3.5, 1.0, 0.3, gap=(0.05, 0.3))
        s.neon('EMERGENCY' if em else 'CHATSUBO', acc2, 0, 3.0, 0.55, f='tube' if not em else 'orbit', i=2.0 * max(k, 0.6), maxw=4.2)
        for sx in (-1, 1):
            with s.at(sx * 4.0, 0, 0.5, -sx * 0.25): s.monitor('media0' if sx < 0 else 'game1', 0, 3.0, 0.8, 0.5, i=0.6 * k)
            s.put('keg' if not em else 'speaker', sx * 6.2, 0, 0.5, 0)
            s.pic('menu' if sx < 0 else ('poster0' if not em else 'star4'), sx * 6.2, 2.1, 1.0, frame='wood' if not em else 'black')
    for x in (-3.5, 0, 3.5): s.lamp(x, 2.2, -6.3, acc, 1.0 * k, rad=0.4, key=False)
    s.key((-0.5, 2.55, -4.9), (-0.5, 1.5, -5.6), warm, 1.5 * max(k, 0.7), 70)

    # ---- tables
    for i, b in enumerate(s.L['blocks'][1:]):
        x, z = b[0], b[1]
        s.put('bistro' if em else 'bartable', x, 0, z, R.uniform(0, 6), 1.0)
        s.tabletop(x, 0.76, z, 'bar', 0.22, 3)
        s.candle(x + 0.05, 0.76, z - 0.05, 0.05, 0.15)
        s.pendant(x, 2.25, z, H, warm if not em else acc2, 2.6 * (k if i != 3 else 1.0), 0.24 if not em else 0.16, shade=enamel('#1e3a2c') if not em else chrome(), kind='dome' if not em else 'globe', cone=90, vol=1.5, e=8 if not em else 4)
    ch = 'bentchair' if not em else 'shellchair'
    s.seatmark('back', ch); s.seatmark('back2', ch)
    crowd = []
    for i, b in enumerate(s.L['blocks'][1:]):
        if i == 3: continue
        for a in (0.6, 2.7, 4.6):
            cx, cz = b[0] + math.sin(a + i) * 0.72, b[1] + math.cos(a + i) * 0.72
            if s.clear_of_marks(cx, cz, 1.0):
                s.chair(cx, cz, a + i + PI, ch, seat=False); crowd.append((cx, cz, a + i + PI, 'sit', 0))
    for x in (-4.8, -3.4, 4.3, 5.3): crowd.append((x, -3.9, N_, 'sit', 0.3))

    # ---- entrance wall
    w = s.side('s')
    with w:
        dx = w.local(0.5, 6)[0]
        s.door(dx, 1.7, 2.25, wood('#5a3a24') if not em else enamel('#30343a'), trimc, 'panel' if not em else 'metal', double=True)
        if not em: s.noren(dx, 2.3, 1.6, 0.5, '#1c2a4a', 4, 0.12)
        s.neon('EXIT' if em else '出口', '#30ff60', dx, 2.85, 0.4, i=1.0)
        for o in (-3.8, 3.8):
            s.window(dx + o, 1.8, 2.4, 1.3, '#ffc890' if not em else '#80c0ff', 1.6, 'ramen' if o < 0 else 'konbini', cols=3, frame=trimc, light=1.5 if not dawn else 0)
            if dawn: s.wash((dx + o, 1.9, 0.4), 2.4, 1.3, (0, -0.3, 1), '#a8c0e8', 7)
        s.poster('poster0', dx + 1.8, 1.7, 1.0, tilt=0.03); s.poster('poster3' if not em else 'poster10', dx - 1.8, 1.7, 1.0, tilt=-0.04)
        s.against('vending', w.half - 0.8, light=k * 0.6); s.against('keg' if not em else 'speaker', -w.half + 0.7)

    # ---- side walls with booths
    for sd, sg in (('w', -1), ('e', 1)):
        w = s.side(sd)
        with w:
            zs = (-1.6, 1.0, 3.6) if sg < 0 else (-2.4, 0.4, 4.4)
            for j, z in enumerate(zs):
                lx = w.local(sg * 7, z)[0]
                s.booth(lx, 1.7, seatm, topm, 1.25); s.tabletop(lx, 0.76, 0.6, 'bar', 0.2, 2)
                s.sconce(lx, 1.9, warm, 1.3 * k)
                if j != 1:
                    px, pz = w.xz(lx - 0.62, 0.7); crowd.append((px, pz, w.ry + PI / 2, 'sit', 0))
            lx = w.local(sg * 7, zs[1])[0]
            if sg < 0: s.neon('OPEN' if em else 'KIRIN', '#ff30a0' if em else '#ffb020', lx, 2.65, 0.75, f='tube', i=2.5 * k, border=True)
            else: s.neon('FREEFALL' if em else 'SAPPORO', '#4080ff' if em else '#40a0ff', lx, 2.65, 0.7, f='tube', i=2.5 * k)
            for j in (0, 2):
                lx = w.local(sg * 7, zs[j])[0]; s.pic(f'poster{(j + (sg > 0) * 3 + (6 if em else 1)) % 12}', lx + 0.6, 2.3, 0.8, frame='black')
            lx = w.local(sg * 7, 5.6 if sg < 0 else 2.4)[0]
            if sg > 0: s.put('payphone', lx, 1.4, 0.0); s.poster('poster5' if not em else 'star5', lx, 2.3, 0.7)
            else: s.against('speaker', lx, sc=0.8)

    # ---- ceiling
    if em:
        for i in range(7): s.led((-6 + i * 2, H - 0.03, -3.8), (-6 + i * 2, H - 0.03, 5.8), acc if i % 2 else acc2, 4, 0.04, i=1.2, d=(0, -1, 0), key=False)
    else:
        s.beams(trimc, -7.3, -4, 7.3, 6.3, H, 2.4, 0.22, 0.25)
        s.duct((-5.6, 3.0, -4), (-5.6, 3.0, 6.3), 0.5, 0.3)
        s.pipes((5.6, 3.05, -7.3), (5.6, 3.05, 6.3), 3, 0.04)
        s.put('fan', 0.3, H, 0.2, anim=dict(spin=2.5))
        s.cables((-7.2, 3.1, -2), (7.2, 3.1, 0.5), 3, 0.25)
        s.stringlights((-7, 3.1, -3), (7, 3.1, 2), 24, 0.35, 2300, 1.2 * k)
        s.stringlights((7, 3.1, -2), (-7, 3.1, 4.5), 24, 0.35, 2300, 1.2 * k)
        for x in (-2.5, 3.2): s.lantern(x, 2.75, 5.6, '#ff4020', 0.2, 0.8 * k, top=H)
        for x in (-6.2, 6.2): s.lantern(x, 2.6, -4.7, '#ff5020', 0.22, 1.0 * k, top=H)
    s.fill(0, 2.4, 1, '#8090ff' if em else 3200, 0.6 * k, 9)
    R.shuffle(crowd)
    for c in crowd: s.crowd_at(*c)
    s.grime(10, kinds=('soot', 'stain', 'drip'), a=0.5, floor=('stain', 'dirt'), fn=10)
    s.litter(-5.5, -3.5, 5.5, 5.5, 20, kinds=('butt', 'butt', 'butt', 'paper'))
    s.probe(0, 1.5, 0.5, (-7.3, 0, -7.3, 7.3, H, 6.3))
    s.vista((4.5, 1.8, 5), (-1, 1.3, -5)); s.cam((1.2, 1.65, -2.2), (-0.8, 1.5, -6)); s.cam((-1, 1.7, -3), (-3, 1.2, 5)); s.cam((3, 1.6, 0), (-6, 1.5, 1))


@world('jarre')
def jarre(s):
    s.sound('cafe', 'sad'); R = s.R; H = 3.0
    s.mood('clean', refl=0, reflK=0.7, rim=['#ff3030', 0.15], vol=dict(d=0.015), grade=dict(bloom=0.09, contrast=1.06))
    blk = Mat('bmarble', mode='std', r=0.2)
    s.shell(Mat('bmarble', r=0.15, mode='floor'), Mat('plaster', '#b8b0a8'), Mat('plaster', '#2a2626'), h=H, wains=(blk, 0.6), trimc=chrome(r=0.2))
    def mir(x):
        s.box(paint('#0a0a0c', 0.2), x - 1.0, 0.6, 0, x + 1.0, 2.6, 0.03, 0.01, skip='z')
        s.panel(art.lit('infinity', 2.2, z=1.0), x, 1.6, 0.035, 1.8, 1.8); s.neonframe(x, 1.6, 1.9, 1.9, '#ff2020', 0.06, 5, 1.8)
    for sd in 'we':
        with s.side(sd):
            for x in (-2.6, 0, 2.6): mir(x)
            for x in (-1.3, 1.3, -3.9, 3.9): s.box(blk, x - 0.12, 0, 0, x + 0.12, H, 0.12, 0.01, skip='z')
    with s.side('s'):
        mir(-2.6); mir(2.6); s.door(0, 1.4, 2.2, kind='glass', double=True, frame=chrome(r=0.2))
        s.panel(winmat('#ffc0a0', 1.2, 'club'), 0, 1.1, 0.01, 1.4, 2.2)
    s.counter(-4.3, 4.3, 0.55, 1.05, Mat('fluted', '#d8d4cc'), Mat('marble', mode='std', r=0.15), z=-3.62, kind='none', rail=False, strip='#ff2020')
    s.espresso(-2.2, 1.05, -3.9); s.row(['cup', 'cup', 'teapot', 'jar'], 1.2, 3.6, 1.05, -3.9, gap=(0.1, 0.4))
    s.put('register', 0.8, 1.05, -3.9, PI, 0.6)
    with s.side('n'):
        for i in range(7): s.panel(art.lit('shoji', 0.9, '#ffd8c0', z=1.0), -3.6 + i * 1.2, 1.6, 0.01, 1.15, 2.4)
        for i in range(8): s.box(wood('#2a1a10'), -4.2 + i * 1.2 - 0.03, 0.3, 0, -4.2 + i * 1.2 + 0.03, 2.9, 0.05, 0.005)
        s.wash((0, 1.8, 0.3), 7, 1.8, (0, 0, 1), '#ffd0b0', 5)
        s.wallshelf(0, 1.5, 6, 0.22, wood('#2a1a10'), ['teapot', 'jar', 'vase2', 'cup', 'vase3'], gap=(0.1, 0.4))
        s.neon('JARRE DE THÉ', '#ff2020', 0, 2.55, 0.4, z=0.06, i=1.0, f='sans')
    for b in s.L['blocks'][1:]:
        x, z = b[0], b[1]; s.put('cafetable', x, 0, z, 0, 1.05); s.tabletop(x, 0.7875, z, 'cafe', 0.2, 3)
        s.chair(x, z - 0.88, S_, 'shellchair'); s.chair(x, z + 0.88, N_, 'shellchair')
        s.pendant(x, 2.25, z, H, '#ffd8c0', 2.0, 0.16, kind='globe', e=5)
    s.probe(0, 1.5, 0.5, (-4.3, 0, -5.3, 4.3, H, 5.3))
    s.vista((3, 1.7, 4.5), (-1.5, 1.2, -2)); s.cam((-0.5, 1.4, 1.5), (-1.8, 1.0, -1.3)); s.cam((0, 1.6, -2.5), (0, 1.4, 5))


@world('deane', share={'empty': ''})
def deane(s):
    v = s.v; smith = v == 'smith'; empty = v == 'empty'; R = s.R; H = 3.6
    s.sound('room', 'eerie' if empty else 'tense')
    s.mood('room', grade=dict(sat=0.5 if empty else 1.0, contrast=1.06), vol=dict(d=0.015))
    k = 0.5 if empty else 1.0
    if smith:
        s.shell(Mat('parquet', '#c0a080', mode='floor', r=0.3), cloth('#3e5446', 'damask'), Mat('plaster', '#b8b0a0'), h=H, skirt='skirt2', crown='crown2', wains=(Mat('dpanels'), 1.0), trimc=paint('#c8c0b0'))
        s.look(refl=0, reflK=0.4)
        for w in s.walls:
            if w.len < 3: continue
            with w: s.hangart(w, [f'art{(i * 5 + int(w.x + w.z)) % 12}' for i in range(4)], int(w.len / 3), 2.1, 1.2, light=1.5)
        s.plinth(-3.25, 4.5, 0.9, 0.6, Mat('marble', mode='std')); s.put('statue', -3.25, 0.6, 4.5, E_, fit=1.8)
        for sx in (-1, 1):
            for z in (-7.5, -5.5, -3.5): s.vitrine(sx * 4.1, z, -sx * PI / 2, 1.4, 0.6, items=('bvase2', 'bvase3', 'avase', 'shell', 'horse', 'elephant', 'horsehead'))
        s.put('console', 1.8, 0, 4.4, 0, 0.8); s.put('avase', 1.8, 0.76, 4.4, 0, 1.3)
        s.put('execdesk', 0, 0, -6.05, N_); s.put('bookstack', 0.7, 0.79, -6.1, 0.3); s.put('banklamp', -0.7, 0.79, -6.1, PI)
        s.chandelier('chand', 0, -4, H, 2800, 6, 0.2, sc=1.3); s.chandelier('chand2', 0, 4.5, H, 2800, 6, 0.1, sc=1.2)
        s.rug('rug1', 0, -3, 3, 4.5); s.spotmark('head', 0, 0.79, -6.05); s.spare('head', 0, 0.79, -6.05)
        s.key((0, 3.2, -5), (0, 0.9, -6), 3200, 3, 40)
    else:
        s.shell(Mat('cfloor', '#6a6a68', mode='floor', r=0.4), Mat('plaster2', '#a8a090'), Mat('concrete', '#707068'), h=H, skirt=True, trimc=wood('#2a2420'))
        # foyer
        with s.at_wall(-4, 2.2): s.put('dali', 0, 2.0, 0.02); s.key((0.5, 3.3, 1.5), (0, 1.8, 0), 3000, 3 * k, 50)
        s.put('aztec', -4.0, 0, 3.8, E_); s.put('aztec', -4.0, 0, 5.3, E_)
        # Kandinsky-inspired cocktail table
        s.slab(plastic('#c01818', 0.25), rrect(1.2, 0.8, 0.2, 4, 1.8, 4.4), 0.06, 0.72, bev=0.01)
        s.cyl(plastic('#111111', 0.3), 1.4, 0, 4.2, 0.04, 0.72); s.cyl(plastic('#111111', 0.3), 2.2, 0, 4.6, 0.04, 0.72); s.cyl(plastic('#e0b020', 0.3), 2.2, 0, 4.2, 0.08, 0.72)
        s.cyl(plastic('#3060c0', 0.3), 1.8, 0.78, 4.4, 0.1, 0.2, 16); s.ball(lampglow('#fff0d8', 3), 1.8, 1.2, 4.4, 0.22, 20, sy=1.2); s.lamp(1.8, 1.3, 4.4, 3000, 2.5 * k, rad=0.2)
        for i in range(3):
            for j in range(3 - (i == 2)): s.put('module', 3.85, j * 0.79, 4.8 + i * 1.25, W_ + R.uniform(-0.05, 0.05))
        s.plight(0, H, 4.5, 1.6, 0.5, 4500, 4 * k)
        with s.at(0, 0, 0.72): s.sign('JULIUS DEANE', 0, 3.05, 0.6, fg='#e8d8b0', bg='#1a1a1a', e=0.6, f='roman', sub='IMPORT EXPORT', maxw=2.6)
        with s.at_wall(4, 2.5): s.pic('art4', 0, 1.9, 1.3, frame='black')
        with s.at_wall(-2.5, 8): s.pic('art8', 0, 1.9, 1.2, frame='black')
        s.put('potpalm', -3.8, 0, 7.7)
        # office
        s.put('desk', 0, 0, -6.05, N_, (1.05, 1, 1.1)); s.put('banklamp', -0.7, 0.79, -6.2, PI + 0.4); s.put('typewriter', 0.75, 0.79, -6.1, PI + 0.5)
        s.scatter(['papers', 'bookstack', 'mug', 'ashtray', 'papers', 'phone'], -0.5, -6.4, 0.5, -5.7, 6, y=0.79, sc=1, gap=0.05, avoid=False)
        s.seatmark('desk', 'officechair', 0.1); s.seatmark('guest2', 'clubchair')
        for z in np.arange(-8.3, -2.5, 1.5): s.put('aztec', -4.45, 0, z, E_); s.put('drawers', 4.45, 0, z, W_)
        with s.side('n'):
            s.window(0, 2.1, 4.4, 1.6, '#8098e0', 1.0, None, cols=4, cells=3, on=0.7, light=3, blinds=0.3)
            s.pic('art3', -3.4, 2.0, 1.2, frame='wood'); s.pic('art0', 3.4, 2.0, 1.2)
        s.chandelier('cnchand', 0, -5.2, H, 2800, 5 * k, 0.2, sc=1.2)
        s.rug('rug0', 0, -3.5, 3.2, 4.2)
        s.put('gclock', 2.6, 0, -9.0); s.put('potpalm', 3.6, 0, -1.3); s.put('lounge', -3.2, 0, -1.5, 2.4); s.beams(Mat('concrete', '#606058'), -4.8, -9.3, 4.8, -0.2, H, 3, 0.3, 0.3); s.put('floorlamp', -3.9, 0, -1.2, light=k); s.put('filecab', -2.6, 0, -8.9); s.put('filecab', -2.05, 0, -8.9); s.put('bust', -2.3, 1.32, -8.9, 0.3, 0.8)
        s.grime(6, a=0.4, floor=('stain',), fn=5)
    # heavy door frame between the rooms
    st = steel('#505458', 0.45)
    s.box(st, -1.3, 2.6, -0.2, 1.3, H, 0.7, 0.02)
    for sx in (-1, 1): s.box(st, sx * 1.3, 0, -0.2, sx * 1.12, 2.6, 0.7, 0.02)
    s.cb(plastic('#111111'), 1.6, 1.3, 0.72, 0.15, 0.22, 0.05); s.cb(glow('#ff3020', 4), 1.6, 1.42, 0.75, 0.08, 0.05, 0.01, 0)
    s.doorat(0, 8.3, N_, w=1.6, double=True, kind='panel' if smith else 'metal')
    s.roomprobe(s.L['areas'][2]); s.roomprobe(s.L['areas'][0])
    s.vista((2.5, 1.8, -1.5), (-0.5, 1.1, -6.5)); s.cam((1.5, 1.7, 7.5), (-1.5, 1.4, 2)); s.cam((-2, 1.6, -8), (1, 1.2, -3))


@world('arcade', share={'memory': ''})
def arcade(s):
    mem = s.v == 'memory'; R = s.R; H = 4.0
    s.sound('arcade', 'sad' if mem else 'tense')
    s.mood('tech', refl=0, reflK=0.6, fog=('#101838', 0.03, 0.6), vol=dict(d=0.025), rim=['#4080ff', 0.2],
           grade=dict(bloom=0.1, sat=0.8 if mem else 1.12, contrast=1.08, vig=0.5, lift=[0.02, 0.02, 0.05] if mem else [0, 0, 0.01]))
    s.density = 10
    s.shell(Mat('polish', '#2a2a34', r=0.2), Mat('concrete', '#3a3a48'), Mat('concrete', '#202028'), h=H, areas=[s.L['areas'][0]], join_=[(-1.3, -20, 1.3, -11)])
    main = s.walls
    s.shell(Mat('osb', '#a09080', mode='std'), Mat('osb', '#b0a090'), Mat('osb', '#706860'), h=2.8, pad=0.2, areas=[(-1.4, -30, 1.4, -12.5), (-4.5, -29.5, -1, -26.5)], skip=lambda w: w.z > -12.4 and w.faces(N_))
    back = s.walls; s.h = H; s.walls = main
    s.box(Mat('concrete', '#3a3a48'), -1.7, 2.8, -12.4, 1.7, H, -12.2, 0)
    s.floor(Mat('arcadecarpet', '#a0a0a0'), -4.2, -9.5, 4.2, 5.5, 0.008)
    i = 0
    def cab(x, z, ry):
        nonlocal i; s.put(f'arcade{(i * 7 + i // 3) % 6}', x, 0, z, ry, light=1.3 if i % 2 == 0 else 0.6); i += 1
    for z in np.arange(-8.6, 5, 0.78): cab(-4.7, z, E_); cab(4.7, z, W_)
    for z in np.arange(-5.6, 2, 0.78): cab(-0.42, z, W_); cab(0.42, z, E_)
    for z in np.arange(-8, 5, 1.6): s.put(f'arcade{int(z * 3) % 6}', -6.8, 0, z, E_, light=0.5, far=1); s.put(f'arcade{int(z * 5) % 6}', 6.8, 0, z + 0.4, W_, light=0.5, far=1)
    with s.at(0, 0, -12.3):
        s.neon("WIZARD'S CASTLE", '#ff3030', -4.3, 3.1, 0.8, i=4, maxw=5); s.neon('TANK WAR EUROPA', '#30a0ff', 4.3, 3.1, 0.8, i=4, maxw=5)
        s.sign('STAFF ONLY', 0, 3.2, 0.4, fg='#ffffff', bg='#802020', e=1)
    for j in range(6):
        with s.at(-7.3 if j < 3 else 7.3, 0, -8 + (j % 3) * 5, E_ if j < 3 else W_): s.monitor(f'game{j}', 0, 2.9, 2.4, 1.8, i=2.5, e=1.8)
    for j, z in enumerate(range(-10, 7, 4)): s.led((-7, 3.95, z), (7, 3.95, z), '#ff30a0' if j % 2 else '#30a0ff', 4, 0.05, i=3, d=(0, -1, 0), key=False)
    s.tray((-2.4, 3.7, -12), (-2.4, 3.7, 8)); s.duct((2.4, 3.7, -12), (2.4, 3.7, 8), 0.6, 0.4)
    s.holo('castle', (-2.4, 2.9, -3), '#ff4030', 0.5, 1.4, spin=0.5); s.holo('city', (2.4, 2.8, 0), '#ffc040', 0.6, 1.2, spin=-0.3); s.holo('ball', (2.4, 3.0, -8), '#ff8020', 0.45, 1.5, pulse=0.15, spin=1)
    s.lamp(-2.4, 2.8, -3, '#ff4030', 3); s.lamp(2.4, 2.8, 0, '#ffc040', 3); s.lamp(2.4, 2.8, -8, '#ff8020', 2)
    s.doorat(0, 8.3, N_, w=2.4, h=2.6, kind='glass', double=True)
    with s.at(0, 0, 8.3, N_): s.panel(winmat('#8090ff', 0.8, 'club'), 0, 1.3, 0.01, 2.4, 2.6)
    # back hall
    for z in range(-14, -30, -5): s.fluor(0, 2.8, z, 1.2, '#d0ffe0', 2.2, 'z', flick=z == -24)
    for z in (-16, -20, -24):
        s.doorat(-1.6, z, E_, mat=Mat('planks', '#c0b0a0'), frame=wood('#4a3a2a')); s.doorat(1.6, z - 2, W_, mat=Mat('planks', '#c0b0a0'), frame=wood('#4a3a2a'))
    s.doorat(0, -30.2, S_, mat=Mat('planks', '#c0b0a0'), frame=wood('#4a3a2a'))
    with s.at(1.6, 0, -16, W_): s.poster('star3', 0, 1.6, 1.0); s.sign('GREECE', 0, 2.25, 0.22, fg='#ffffff', bg='#1a50a0', e=0, d=0)
    with s.at(1.6, 0, -22, W_): s.decal('tag3', 0, 1.5, 1.6)
    with s.at(-4.7, 0, -28, E_): s.window(0, 1.5, 1.4, 1.1, '#8090c0', 0.8, 'storage', light=1.5)
    s.crates(-3.6, -29.1, 3, ('box', 'crate', 'pcrate')); s.floorcables((-4.6, 0, -29), (-1.8, 0, -27.2), 5, 0.015, ('#c08020', '#c08020', '#151515'))
    s.put('arcade2', -2.4, 0, -29.2, 0.3, light=0, glow=0); s.lamp(-3, 2.3, -28, '#8090c0', 1.5)
    s.grime(8, back, a=0.6, floor=('stain', 'dirt'), fn=10)
    s.probe(0, 1.6, 4, (-7.3, 0, -12.3, 7.3, H, 8.3)); s.probe(0, 1.5, -20, (-1.6, 0, -30.2, 1.6, 2.8, -12.3))
    s.vista((2.5, 1.9, 7), (-1, 1.6, -6)); s.cam((-2, 1.6, -1), (-4.5, 1.3, -4)); s.cam((0.3, 1.6, -12), (0, 1.4, -28))


@world('coffin')
def coffin(s):
    s.sound('hum', 'chiba'); R = s.R; s.h = 10; s.density = 6
    s.mood('grimy', fog=('#1a1c18', 0.01, 0.5), vol=dict(d=0.012), rim=['#c0ffc0', 0.1], grade=dict(sat=0.85))
    s.floor(Mat('turf', '#3c5236'), -9, -9, 9, 9); s.ceil(Mat('concrete', '#505050'), -9, -9, 9, 9, 10)
    s.shell(None, Mat('obrick', '#c0b0a0'), None, h=10, pad=0, areas=[(-8.6, -8.6, 8.6, 7.5)])
    for t in range(6):
        y = t * 1.45
        for i in range(10):
            o = -6.3 + i * 1.4
            for (x, z, ry, ok) in ((o, -6.75, S_, True), (-6.75, o + 0.7, E_, i < 9), (6.75, o + 0.7, W_, i < 9)):
                if not ok: continue
                lit = R.random() < 0.12
                s.put('coffinlit' if lit else 'coffin', x, y, z, ry, tint='#d8c8a0' if R.random() < 0.15 else None, far=1 if t > 2 else 0, lit='p' if t > 1 else 's')
    st = steel('#6a6e70')
    for t in range(1, 6):
        y = t * 1.45
        s.box(Mat('grate', '#707070'), -5.7, y - 0.05, -5.7, 5.7, y, -5.2, 0); s.railing(st, [(-5.7, -5.22), (5.7, -5.22)], 0.95, y, 1.9)
        for sx in (-1, 1):
            s.box(Mat('grate', '#707070'), sx * 5.7, y - 0.05, -5.2, sx * 5.2, y, 6.5, 0); s.railing(st, [(sx * 5.22, -5.2), (sx * 5.22, 6.5)], 0.95, y, 1.9)
    for x in (-5.15, 5.15):
        for o in (-0.3, 0.3): s.rod(enamel('#c8a020'), (x, 0, -2 + o), (x, 8.5, -2 + o), 0.025)
        for y in np.arange(0.3, 8.5, 0.35): s.rod(enamel('#c8a020'), (x, y, -2.3), (x, y, -1.7), 0.015, 5)
    with s.at(0, 0, -5.72): s.sign('92', 0, 1.32, 0.2, fg='#000000', bg='#e0c020', e=0.8, d=0.02)
    # round desk
    pr = [(1.25, 0), (1.25, 1.05), (1.35, 1.05), (1.35, 1.12), (0.9, 1.12), (0.9, 0)]
    s.lathe(Mat('fiberglass', '#c8c0a8'), 0, 0, 0, pr, 40, a0=-PI * 0.8, a1=PI * 0.8)
    s.lathe(glow('#60ffc0', 3), 0, 0.9, 0, [(1.255, 0), (1.255, 0.04)], 40, a0=-PI * 0.8, a1=PI * 0.8)
    s.put('crt2', 0.6, 1.12, 0.85, N_ + 0.6); s.put('phone', -0.6, 1.12, 0.9, PI); s.put('papers', 0, 1.12, 1.1)
    for x, z in ((-3, -3), (3, -3), (-3, 3), (3, 3), (0, 0)):
        s.fluor(x, 10, z, 2.0, '#e8fff0', 0, drop=3.5); s.lamp(x, 6.2, z, '#e8f4ff', 14, r=14, rad=0.5)
    s.lamp(0, 2.6, 1.5, 3000, 3, r=6)
    with s.at(0, 0, 7.5, N_):
        s.sign('CHEAP HOTEL', 0, 3.4, 0.9, fg='#202020', bg='#e8d040', e=1.2, i=3); s.door(0, 2, 2.4, kind='metal', double=True)
        s.against('vending', 3.5); s.against('vending', 4.6, tint='#80a0ff'); s.against('locker', -3.5); s.against('locker', -4.5)
        s.poster('poster4', -6, 1.7, 1.2); s.poster('poster9', 6.2, 1.7, 1.2)
    s.pipes((-8.5, 9.3, 0), (8.5, 9.3, 0), 4, 0.1); s.duct((0, 9.5, -8), (0, 9.5, 7), 0.8, 0.5)
    s.steam(3, 0, 4); s.grime(10, floor=('stain', 'dirt'), fn=10); s.litter(-5, -5, 5, 6, 30)
    s.probe(0, 2, 2, (-6, 0, -6, 6, 10, 7.5))
    s.vista((4, 1.5, 6.5), (-1, 3.5, -5)); s.cam((1, 1.7, 4), (-3, 1.5, -3))


@world('capsule', share={'dark': ''})
def capsule(s):
    dark = s.v == 'dark'; s.sound('hum', 'sad'); H = 2.0; s.h = H; s.density = 24; s.cell = 0.12; s.volcell = 0.4
    s.mood('room', grime=0.35, rim=['#6080ff' if dark else '#ffffff', 0.1], vol=dict(d=0.01))
    if dark: s.xk = 0.45
    f = Mat('fiberglass', '#c0bcb0')
    s.shell(cloth('#6a645c', 'carpet'), f, f, h=H, pad=0.25)
    # rounded shell corners and panel seams
    for sx in (-1, 1):
        s.sweep(f, [(0, -0.3), (0.05, -0.15), (0.15, -0.05), (0.3, 0)], [(sx * 1.15, H, 2.45 * sx), (sx * 1.15, H, -2.45 * sx)], fixed_up=True, caps=False)
        for z in np.arange(-2, 2.1, 0.8): s.box(f.k(0.7), sx * 1.15, 0, z - 0.008, sx * 1.138, H - 0.3, z + 0.008, 0)
    s.add(cloth('#6a7088', 'quilt'), cushion(2.2, 0.18, 3.0, 0.1, 6, 0.06), T(0, 0, -0.9))
    s.add(cloth('#d0c8c0'), pillow(0.9, 0.4, 0.14), T(0, 0.24, -2.1))
    import bl
    c = bl.cloth(1.6, 1.5, (0.2, 0.5, -0.4), [rbox(2.2, 0.18, 3.0).xf(T(0, 0.09, -0.9)), sphere(0.3).xf(xf(0.3, 0.15, -0.5, s=(1.4, 0.6, 1)))], n=28, frames=40, ry=0.3, jitter=0.2, seed=2)
    m = cloth('#7a4a3a', 'tweed'); s.add(m, c); s.add(m, c.flip())
    s.seat(0, -1.6, -0.28); s.seat(0.3, -1, -0.28)
    s.plight(0, H, -0.5, 0.3, 1.6, '#4060c0' if dark else 4000, 0.5 if dark else 1.3, e=2.5)
    with s.at(-1.15, 0, 0.2, E_):
        s.put('wallphone', 0, 1.1, 0, 0, 0.8)
        s.wallshelf(1.2, 1.3, 0.8, 0.2, f, ['can', 'mug', 'bookstack', 'cassette'])
        s.poster('poster9', -1.2, 1.2, 0.6, tilt=0.04)
    s.put('cargo', 0.85, 0.18, -0.6, W_, 0.45); s.cyl(chrome(), 0.85, 0.5, -0.6, 0.05, 0.25, 12, bev=0.01)
    with s.at(1.15, 0, 1.0, W_): s.vent(0, 1.5, 0.5, 0.3); s.greebles(-0.4, 0.4, 0.8, 1.2, 5, dmax=0.04, smax=0.15)
    with s.at(0, 0, -2.45): s.monitor('data4', 0, 1.3, 0.8, 0.5, i=1.4 if dark else 0.7, c='#60a0ff')
    s.doorat(0, 2.45, N_, w=1.2, h=1.7, kind='slide', mat=f, light='#40ff80')
    s.put('duffel', -0.7, 0, 1.6, 1.3, 0.8); s.scatter(['can', 'bottle4', 'papers'], -0.9, 0.8, 0.9, 2.0, 4, sc=1, avoid=False)
    s['camAreas'] = [[-1.05, -2.35, 1.05, 2.35]]
    s.vista((0.6, 1.5, 2.2), (0, 0.8, -1.6)); s.cam((0.3, 1.3, -1.5), (-0.5, 1.0, 2))
