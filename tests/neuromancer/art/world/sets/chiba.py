# Chiba interiors: the Chatsubo, the Jarre de Thé, Deane's office, the arcade, Cheap Hotel.
from chibakit import *

def chatbar(s, k, warm, acc, acc2, dawn):
    """The Chatsubo's bar and the crowded wall behind it."""
    R = s.R; H = s.h
    body, topm, dk = wood('#3e2416'), Mat('dwood', '#b09888', r=0.3), wood('#24160e')
    s.counter(-7.3, 7.3, 0.75, 1.08, body, topm, z=-4.3, kind='panel')
    s.rod(leather('#3a1410'), (-7.3, 1.06, -4.2), (7.3, 1.06, -4.2), 0.045, 10)          # padded arm rest
    s.box(steel('#6a6458', 0.5), -7.3, 0, -4.42, 7.3, 0.14, -4.36, 0)
    s.led((-7, 0.99, -4.27), (7, 0.99, -4.27), 2200, 1.5, 0.012, i=1.2 * k, d=(0, -1, -0.3), key=False, near=0.4)
    s.floormat(-5.8, -4.15, 5.8, -3.55)
    s.lift(2.5, -5, 3.5, -4.2, 1.08)
    s.taps(1.5, 1.08, -4.85, 6); s.taps(-3.6, 1.08, -4.85, 4)
    s.floormat(1.05, -4.8, 1.95, -4.62, steel('#707070'), 1.08); s.floormat(-3.9, -4.8, -3.3, -4.62, steel('#707070'), 1.08)
    s.put('ch_tray', 0.35, 1.08, -4.75, 0.3)
    for x in (-5.3, -4.6, -3.3, -2.7, -1.75, -0.75, 0.75, 2.1, 4.1, 4.5, 5.4, 6.3):
        s.put(R.choice(['pint', 'pint', 'tumbler', 'bottle4', 'bottle5']), x + R.uniform(-0.08, 0.08), 1.08, -4.45 + R.uniform(-0.06, 0.08), R.uniform(0, 6))
        if R.random() < 0.6: s.put(R.choice(['ashtray', 'tumbler', 'bottle5']), x + 0.25, 1.08, -4.6, R.uniform(0, 6), lod=1)
    for x in (-2.3, 4.9, -6.2): s.put('ch_mess%d' % (int(x * 10) % 3), x, 1.08, -4.7, x, 0.7, light=k)
    for x in (-6.0, -4.8, -4.1, -3.3, -2.6, 1.9, 4.3, 5.2, 6.1):
        s.put('stool' if x in (-6.0, 6.1) else 'ch_barstool', x, 0, -3.9 + R.uniform(-0.03, 0.06), N_ + R.uniform(-0.5, 0.5))

    # gantry over the bar: a heavy timber frame hung with glasses, mugs and lamps
    s.box(dk, -6.4, 2.62, -5.05, 6.4, 2.74, -4.35, 0.015); s.box(body, -6.4, 2.5, -4.4, 6.4, 2.74, -4.33, 0.01)
    s.box(brass('#9a7a40', 0.4), -6.4, 2.6, -4.33, 6.4, 2.63, -4.32, 0)
    for x in (-6.3, -2.9, 2.4, 6.3):
        s.cb(dk, x, 1.08, -4.7, 0.14, 1.55, 0.14, 0.015); s.cb(brass('#9a7a40', 0.4), x, 1.08, -4.7, 0.17, 0.12, 0.17, 0.005)
        for sx in (-1, 1):
            if abs(x + sx) < 7: s.beam(dk, (x, 2.25, -4.7), (x + sx * 0.4, 2.63, -4.7), 0.06, 0.06, 0)
    for x in (-6.3, -2.9, 2.4, 6.3): s.box(dk, x - 0.06, 2.74, -4.76, x + 0.06, H, -4.64, 0.01)
    with s.at(0, 0, -4.45): s.cneon('CHATSUBO', acc2, -0.25, 3.06, 0.75, f='tube', i=1.4 * max(k, 0.6), e=2.6, maxw=4.4)
    for a, b in ((-6.1, -2.6), (2.6, 6.1)): s.row(['ch_shelf0', 'ch_shelf1', 'ch_shelf2'], a, b, 2.74, -4.7, gap=(0.3, 0.9), jit=0, fill=0.8, lod=1, lit='p', far=1)
    with s.at(0, 0, -4.33):
        for i, x in enumerate((-4.6, -0.3, 4.4)): s.collage(x, 2.62, 2.6, 0.2, 'ch_barwall', crop=(0.1 * i, 0.42, 0.1 * i + 0.7, 0.47))
    with s.mode(lod=1):
        for x in np.arange(-6.0, 6.0, 0.7):
            if min(abs(x - q) for q in (-4.6, -2.0, 0.9, 4.4)) > 0.45: s.put('mug', x, 2.5, -4.5, x * 3, 1.3, rx=PI, tint=R.choice(['#c8b8a0', '#6a8a7a', '#a06a50', '#d8d8d8']))
    for x in (-4.6, -2.0, 0.9, 4.4): s.hanglamp(x, 2.2, -4.75, warm, 1.8 * k, 75, sc=0.7, vol=0.8)

    # back bar
    with s.side('n'):
        s.counter(-5.6, 5.6, 0.6, 0.98, body, steel('#6a6a68', 0.4), z=0.6, kind='flat', rail=False, over=0.03)
        bays = 6; bw = 11.2 / bays
        for i in range(bays + 1):
            x = -5.6 + i * bw; s.box(dk, x - 0.07, 0.98, 0, x + 0.07, 2.75, 0.36, 0.012, skip='z'); s.box(brass('#9a7a40', 0.4), x - 0.015, 1.1, 0.36, x + 0.015, 2.6, 0.37, 0)
        s.box(dk, -5.75, 2.62, 0, 5.75, 2.8, 0.46, 0.02, skip='z'); s.box(body, -5.7, 2.8, 0, 5.7, 2.86, 0.5, 0.01, skip='z')
        for i in range(bays):
            x = -5.6 + (i + 0.5) * bw
            u = (i % 3) * 0.2; s.panel(litm('ch_backbar', 0.8), x, 1.8, 0.02, bw - 0.14, 1.64, 0, (u, 0, u + 0.6, 1) if i % 2 else (u + 0.6, 0, u, 1))
            for j in range(3):
                y = 1.22 + j * 0.46
                s.box(dk, x - bw / 2, y - 0.035, 0, x + bw / 2, y, 0.3, 0.005, skip='z')
                s.beam(lampglow(lc(2300), 3), (x - bw / 2 + 0.1, y + 0.01, 0.08), (x + bw / 2 - 0.1, y + 0.01, 0.08), 0.015, 0.015, 0)
                for q in (-1, 1):
                    if (i * 3 + j + (q > 0)) % 7 == 3: s.put(R.choice(['bottle2', 'ch_pitcher', 'bottle8']), x + q * 0.42, y, 0.2, 0.2 * q, lod=1); continue
                    s.put(f'ch_shelf{(i + j + q) % 3}', x + q * 0.43, y, 0.2, 0, (0.84, 1.1, 1), lit='p', lod=0 if j < 2 else 1, far=0 if (i in (2, 3) and j < 2) else 1)
            s.strip((x - 0.7, 1.5, 0.45), (x + 0.7, 1.5, 0.45), 2200, 1.3 * k * LK, 7, d=(0, 0.1, 1), soft=0.8, key=False, near=0.5)
        s.put('register', -3.0, 0.98, 0.36, 0.2, 0.7)
        s.row(['bottle2', 'bottle9', 'tumbler', 'bottle6', 'ch_pitcher', 'bottle8'], 0.8, 4.5, 0.98, 0.42, gap=(0.03, 0.25))
        s.row(['bottle3', 'pint', 'pint', 'bottle0', 'tumbler'], -5.3, -3.6, 0.98, 0.42, gap=(0.03, 0.2))
        for sx in (-1, 1):
            with s.at(sx * 3.9, 3.1, 0.55, -sx * 0.2, rx=0.15): s.monitor('game2' if sx < 0 else 'game4', 0, 0, 0.85, 0.48, i=0.4 * k, e=1.0, d=0.12)
            s.rod(iron(), (sx * 3.9, 3.2, 0.6), (sx * 3.9, H, 0.6), 0.02)
        # ends of the back wall: a kitchen hatch and the cold store
        s.door(-6.5, 0.95, 2.1, wood('#3a2a20'), dk, 'metal'); s.curtainjp(0, -6.5, 2.15, 1.1, 0.7, 0.1, 3)
        s.sconce(-6.5, 2.55, 2400, 0.8 * k, 'bulk')
        s.pic('ch_barmenu', 6.45, 1.95, 1.15, frame='wood', light=0.8 * k)
        s.put('ch_keg', 6.2, 0, 0.4); s.put('ch_keg', 6.65, 0, 0.45); s.put('ch_keg', 6.4, 0.6, 0.42)
        s.put('ch_crates', 6.9, 0, 1.3, 0.4); s.put('ch_crates2', -6.8, 0, 1.6, 1.2); s.put('ch_keg', -6.9, 0, 2.2)
    s.sidekey('keeper', 2700, 1.5 * max(k, 0.7), side=-1, dist=1.5, up=0.9, fwd=0.9, cone=50)
    s.sidekey('bar', 3200, 1.6 * max(k, 0.6), side=1, dist=1.8, up=1.0, fwd=0.5, cone=50)
    s.key((1.5, 2.6, -6.6), (-0.5, 1.6, -5.6), '#ff5030', 1.0 * k, 50, vol=0)       # rim off the sign


def emergency(s):
    """The tourist bar on Freeside that borrows the Chat's plan."""
    R = s.R; H = s.h; acc, acc2 = '#30ffb0', '#ff30a0'
    body, topm, trimc = Mat('clean', '#3a4048'), Mat('bmarble', mode='std', r=0.12), chrome(r=0.2)
    s.shell(Mat('bmarble', r=0.18, mode='floor'), Mat('clean', '#4a5058'), Mat('seams', '#202428'), h=H, areas=[[-7.0, -7.0, 7.0, 6.0]], skirt='flat', trimc=trimc, crown='cove')
    s.counter(-7.3, 7.3, 0.75, 1.08, body, topm, z=-4.3, kind='slats', strip=acc)
    s.lift(2.5, -5, 3.5, -4.2, 1.08); s.taps(1.5, 1.08, -4.85, 5)
    for x in (-5.2, -3.9, -2.6, -0.3, 0.6, 4.0, 4.9, 6.2): s.put(R.choice(['pint', 'tumbler', 'bottle5']), x, 1.08, -4.5, R.uniform(0, 6))
    for x in (-4.8, -3.4, 2.0, 4.3, 5.3): s.put('stool2', x, 0, -3.9, R.uniform(0, 6), tint='#40a0a0')
    s.box(trimc, -5.6, 2.6, -5.0, 5.6, 2.68, -4.4, 0.01)
    for x in np.arange(-4.8, 5, 1.6): s.downlight(x, 2.6, -4.7, '#c0ffe8', 1.4, 55, vol=1.5)
    with s.side('n'):
        s.backbar(-5.2, 5.2, 1.0, 3, 0.42, 0.28, body, acc, items=('ch_shelf0', 'ch_shelf1', 'ch_shelf2'), i=0.7, mirror_=mirror('#304850'))
        s.put('mon2', -3.0, 1.0, 0.3, 0.2)
        s.neon('EMERGENCY', acc2, 0, 3.0, 0.55, f='orbit', i=2.0, maxw=4.2)
        for sx in (-1, 1):
            s.put('speaker', sx * 6.2, 0, 0.5, 0); s.monitor('adfree' if sx < 0 else 'media9', sx * 6.2, 2.2, 1.4, 1.05, i=0.8)
    s.key((-0.5, 2.55, -4.9), (-0.5, 1.5, -5.6), '#c0ffe8', 1.5, 70)
    crowd = []
    for i, b in enumerate(s.L['blocks'][1:]):
        x, z = b[0], b[1]; s.put('bistro', x, 0, z, R.uniform(0, 6)); s.tabletop(x, 0.76, z, 'bar', 0.22, 3)
        s.torus(lampglow(acc if i % 2 else acc2, 4), x, 2.5, z, 0.4, 0.02, 32, 6); s.rod(chrome(), (x, 2.5, z), (x, H, z), 0.01)
        s.spot((x, 2.45, z), (0, -1, 0), '#ffd0e8' if i % 2 else '#c0ffe8', 3.5 * LK, 70, 30, vol=1.4)
        for a in (0.6, 2.7, 4.6):
            cx, cz = x + math.sin(a + i) * 0.75, z + math.cos(a + i) * 0.75
            if s.clear_of_marks(cx, cz, 1.1): s.chair(cx, cz, a + i + PI, 'shellchair', seat=False); crowd.append((cx, cz, a + i + PI, 'sit', 0))
    s.seatmark('back', 'shellchair'); s.seatmark('back2', 'shellchair')
    w = s.side('s')
    with w:
        dx = w.local(0.5, 6)[0]
        s.door(dx, 1.7, 2.25, enamel('#30343a'), trimc, 'metal', double=True); s.neon('EXIT', '#30ff60', dx, 2.85, 0.4, i=1.0)
        for o in (-3.8, 3.8): s.window(dx + o, 1.8, 2.4, 1.3, '#80c0ff', 1.2, 'lounge' if o < 0 else 'club', cols=3, frame=trimc, light=1.0)
        s.against('vending', w.half - 0.8, light=0.6); s.against('speaker', -w.half + 0.7)
    for sd, sg in (('w', -1), ('e', 1)):
        w = s.side(sd)
        with w:
            for j, z in enumerate((-1.6, 1.0, 3.6) if sg < 0 else (-2.4, 0.4, 4.4)):
                lx = w.local(sg * 7, z)[0]
                s.booth(lx, 1.7, Mat('tufted', '#1a4a4a'), topm, 1.25); s.tabletop(lx, 0.76, 0.6, 'bar', 0.2, 2)
                s.sconce(lx, 1.8, '#ffd0e0', 1.0, 'bar', mat=chrome())
                s.box(body, lx - 1.25, 2.5, 0, lx + 1.25, 2.6, 1.3, 0.01); s.led((lx - 1.2, 2.49, 1.25), (lx + 1.2, 2.49, 1.25), acc2 if j % 2 else acc, 3, 0.02, i=0.6, d=(0, -1, 0), key=False)
                px, pz = w.xz(lx - 0.62, 0.7); crowd.append((px, pz, w.ry + PI / 2, 'sit', 0))
            lx = w.local(sg * 7, 1.0 if sg < 0 else 0.4)[0]
            s.neon('OPEN' if sg < 0 else 'FREEFALL', '#ff30a0' if sg < 0 else '#4080ff', lx, 2.95, 0.6, f='tube', i=1.5, border=sg < 0)
            if sg > 0: lx = w.local(7, 2.4)[0]; s.put('payphone', lx, 1.4, 0.0); s.poster('star5', lx, 2.3, 0.7)
    for i in range(5): s.led((-6 + i * 3, H - 0.03, -3.8), (-6 + i * 3, H - 0.03, 5.8), acc if i % 2 else acc2, 3, 0.03, i=0.5, d=(0, -1, 0), key=False)
    s.sidekey('c', '#ffd8c0', 2.0, side=1); s.sidekey('a', '#c0e8ff', 2.0, side=-1)
    for x in (-4.8, -3.4, 4.3): crowd.append((x, -3.9, N_, 'sit', 0.3))
    R.shuffle(crowd)
    for c in crowd: s.crowd_at(*c)


@world('chat', share={'late': '', 'dawn': ''})
def chat(s):
    v = s.v; em = v == 'emergency'; dawn = v == 'dawn'; late = v == 'late'; R = s.R
    s.sound('room' if dawn else 'bar', 'tense' if em else 'sad' if dawn else 'chiba')
    s['crowd'] = 0 if dawn else 12 if em else 10 if late else 9
    H = 3.4; s.h = H; s.density = 12; s.lmmax = 1024
    acc, acc2 = ('#30ffb0', '#ff30a0') if em else ('#ff8a30', '#ff2a20')
    warm = 2500; k = 0.22 if dawn else 1.0
    if em:
        s.mood('tech', refl=0, reflK=0.8, vol=dict(d=0.018), rim=[acc2, 0.12], grade=dict(sat=1.0, bloom=0.07, contrast=1.1, shadows=[0.9, 0.98, 1.12]))
        s.xk = 0.75; emergency(s)
    else:
        s.mood('grimy', refl=0, reflK=0.45, fog=('#0c0a0a', 0.012, 0.6), vol=dict(d=0.028 if not dawn else 0.02, amb=0.7, lights=0.9, noise=0.8),
               rim=['#ff9050' if not dawn else '#90a8d0', 0.14], emit=0.35 if dawn else 0.9 if late else 1.0,
               grade=dict(sat=0.7 if dawn else 1.0, bloom=0.07, contrast=1.08, vig=0.45, shadows=[0.92, 0.98, 1.08], highs=[1.06, 1.0, 0.92]))
        s.xk = 0.62 if dawn else 0.8; s.env['bounce'] = 1.0; s.knee = 3.0
        dk, body = wood('#24160e'), wood('#3e2416')
        s.shell(Mat('wfloor', '#8a7468', r=0.36), Mat('plaster2', '#4a5a50'), Mat('wfloor', '#504840', mode='std', r=0.8), h=H, areas=[[-7.0, -7.0, 7.0, 6.0]], skirt=True, trimc=dk,
                wains=(Mat('dpanels', '#c0a898'), 1.2), crown=True, each=lambda w: dict(wall=Mat('dbrick', '#b0a8a0')) if w.faces(E_) or w.faces(S_) else None)
        chatbar(s, k, warm, acc, acc2, dawn)

        # ---- tables, each under its own lamp
        crowd_t, crowd_b, crowd_s = [], [], []
        for i, b in enumerate(s.L['blocks'][1:]):
            x, z = b[0], b[1]
            s.put('bartable' if i == 2 else f'ch_table{i % 2}', x, 0, z, 0.4 * i, 1.0)
            if i == 3:
                s.put('ch_pitcher', x - 0.15, 0.76, z + 0.1, 2.5); s.put('tumbler', x + 0.2, 0.76, z - 0.1); s.put('ashtray', x, 0.76, z - 0.2, tint='#60c090'); s.put('bottle3', x + 0.05, 0.76, z + 0.25)
            else: s.put(f'ch_mess{i % 3}', x, 0.76, z, i * 1.7, light=k)
            on = 1.0 if (i == 3 or not dawn) else 0.12
            s.hanglamp(x, 2.2, z, warm, 2.6 * on, 85, shaft=0.018 if on > 0.5 else 0, tint=[None, '#c08070', None, '#a0a0c0', '#d0b080'][i])
            s.smoke(x, 2.0, z, 2.6, 0.9, '#ffb070', 0.05, i, 1)
            s.fdecal('stain', x + 0.4, z + 0.3, 1.2, y=0.012, ry=i * 2, a=0.5)
            if i == 3: continue
            for j, a in enumerate((0.6, 2.7, 4.6)):
                cx, cz = b[0] + math.sin(a + i) * 0.74, b[1] + math.cos(a + i) * 0.74
                if s.clear_of_marks(cx, cz, 1.05):
                    s.chair(cx, cz, a + i + PI + R.uniform(-0.15, 0.15), 'bentchair' if (i + j) % 2 else 'ch_pubchair', seat=False); crowd_t.append((cx, cz, a + i + PI, 'sit', 0))
        s.seatmark('back', 'ch_pubchair'); s.seatmark('back2', 'ch_pubchair')

        # ---- entrance wall
        w = s.side('s')
        with w:
            dx = w.local(0.5, 6)[0]
            s.door(dx, 1.7, 2.25, wood('#4a2e1c'), dk, 'panel', double=True)
            s.curtainjp(0, dx, 2.32, 1.7, 0.55, 0.14)
            s.box(dk, dx - 1.1, 2.35, 0, dx + 1.1, 2.5, 0.5, 0.01); s.downlight(dx, 2.35, 0.3, 2600, 1.5 * max(k, 0.5), 80)
            s.neon('出口', '#30ff60', dx, 2.85, 0.36, i=0.6, e=2.0)
            s.floormat(dx - 0.9, 0.05, dx + 0.9, 1.1, cloth('#2a2420', 'dcarpet'))
            for o in (-3.8, 3.8):
                s.window(dx + o, 1.85, 2.4, 1.2, '#ffb070' if o < 0 else '#80b0ff', 1.1, 'ramen' if o < 0 else 'konbini', cols=3, rows=2, frame=dk, light=0.8 * k if not dawn else 0.01, blinds=0.35, t=0.08)
                if dawn:
                    s.wash((dx + o, 1.9, 0.4), 2.4, 1.2, (0, -0.3, 1), '#90b0e8', 5)
                    s.key((dx + o, 2.6, 0.3), (dx + o * 0.8, 0, 4.5), '#90b0e8', 6, 50, vol=1.5)
                s.box(body, dx + o - 1.3, 1.02, 0, dx + o + 1.3, 1.07, 0.3, 0.01)       # drinking ledge under the window
                s.row(['pint', 'bottle4', 'bottle5', 'ashtray', 'tumbler'], dx + o - 1.1, dx + o + 1.1, 1.07, 0.16, gap=(0.15, 0.6))
                s.glyph(9 if o < 0 else 1, dx + o, 2.95, 0.6, 0.0, e=2.0, light=0.4 * k)
            # coat hooks and the chalk menu
            s.box(body, dx + 1.3, 1.75, 0, dx + 2.4, 1.87, 0.03, 0.005)
            for j, c in enumerate(('#3a3a30', '#5a2a20', '#2a3444')): s.put('ch_coat', dx + 1.5 + j * 0.36, 1.8, 0.03 + j * 0.03, 0, 1.0, tint=c)
            s.snaps(dx + 1.85, 2.5, 1.1, 0.7, 4)
            s.pic('ch_barmenu', dx - 1.85, 1.8, 1.0, frame='wood')
            s.key((dx - 1.85, 2.9, 0.9), (dx - 1.85, 1.75, 0), 2800, 1.2 * k, 45, key=False)
            s.against('ch_jukebox', 5.6, light=max(k, 0.5))
            s.against('speaker', -6.4, sc=0.7); s.collage(-6.4, 2.0, 1.0, 1.2, frame=dk)
            s.footgrime(-w.half, w.half, 0.5, 0.6, 0.03)

        # ---- side walls: booths under a dropped soffit
        seatm = Mat('tufted', '#4e1614')
        for sd, sg in (('w', -1), ('e', 1)):
            w = s.side(sd)
            with w:
                zs = (-1.6, 1.0, 3.6) if sg < 0 else (-2.4, 0.4, 4.4)
                a, b = sorted((w.local(sg * 7, -4.2)[0], w.local(sg * 7, 6.3)[0]))
                s.box(dk, a, 2.7, 0, b, 2.8, 1.35, 0.01, skip='z'); s.box(body, a, 2.62, 1.3, b, 2.86, 1.4, 0.01)
                for j, z in enumerate(zs):
                    lx = w.local(sg * 7, z)[0]
                    s.booth(lx, 1.7, seatm, Mat('dwood', '#b09888', r=0.3), 1.25)
                    for o in (-1, 1):
                        s.box(dk, lx + o * 1.18 - 0.04, 0, 0, lx + o * 1.18 + 0.04, 1.5, 1.3, 0.01); s.box(brass('#9a7a40', 0.4), lx + o * 1.18 - 0.05, 1.5, 0, lx + o * 1.18 + 0.05, 1.53, 1.31, 0.005)
                        with s.at(lx + o * 1.18, 0, 0.65, E_): s.lattice(dk, -0.6, 0.6, 1.53, 2.1, 0, 0.15, 0.03, 0.04)
                    s.put(f'ch_mess{(j + (sg > 0)) % 3}', lx, 0.76, 0.65, j, 0.85, light=k)
                    s.hanglamp(lx, 2.05, 0.65, 2400, 2.0 * k, 90, sc=0.75, vol=0.8)
                    if j == 1: s.collage(lx, 1.95, 1.9, 1.1, frame=dk)
                    elif (j + (sg > 0)) % 2: s.snaps(lx, 1.95, 1.9, 1.0, 6)
                    else: s.pic(['poster0', 'poster4', 'poster3', 'poster7'][(j + (sg > 0)) % 4], lx - 0.4, 1.95, 0.85, frame='wood'); s.snaps(lx + 0.55, 1.95, 0.6, 0.9, 2)
                    px, pz = w.xz(lx - 0.62, 0.7); crowd_b.append((px, pz, w.ry + PI / 2, 'sit', 0))
                    if j == 1: px, pz = w.xz(lx + 0.62, 0.6); crowd_b.append((px, pz, w.ry - PI / 2, 'sit', 0))
                lx = w.local(sg * 7, zs[1])[0]
                if sg < 0: s.neon('KIRIN', '#ffb020', lx, 3.12, 0.5, z=1.3, f='tube', i=1.4 * k, e=2.4, border=True)
                else: s.neon('SAPPORO', '#40a0ff', lx, 3.12, 0.5, z=1.3, f='tube', i=1.4 * k, e=2.4)
                for j in (0, 2): s.glyph([0, 13, 8, 12][j // 2 + (sg > 0) * 2], w.local(sg * 7, zs[j])[0], 3.12, 0.5, 1.3, e=2.0, light=0.4 * k)
                if sg > 0:
                    lx = w.local(7, 2.4)[0]; s.put('payphone', lx, 1.4, 0.0); s.collage(lx, 2.2, 1.2, 0.7); s.sconce(lx + 0.5, 1.9, 2600, 0.6 * k, 'bulk')
                else:
                    lx = w.local(-7, 5.6)[0]; s.put('ch_shipwheel', lx, 1.95, 0.02); s.put('ch_lifering', w.local(-7, -3.55)[0], 1.9, 0.02)
                    s.key((lx, 2.6, 1.1), (lx, 1.9, 0), 2600, 0.8 * k, 60, key=False)

        # ---- ceiling: close joists, services, flags of the ports the drinkers came from
        s.beams(dk, -7.3, -4.2, 7.3, 6.3, H, 2.1, 0.2, 0.3)
        s.slats(dk, -6, 6, -4.2, 6.3, H, 1.0, 0.08, 0.12)
        s.duct((-4.6, 3.0, -7.3), (-4.6, 3.0, 6.3), 0.55, 0.32, steel('#5a544c', 0.5))
        s.pipes((5.0, 3.0, -7.3), (5.0, 3.0, 6.3), 3, 0.045); s.pipes((-7.3, 3.02, -1.9), (7.3, 3.02, -1.9), 2, 0.035)
        s.put('fan', 0.3, H, 0.2, anim=dict(spin=1.6)); 
        s.bundle((-6, 3.05, -3), (6, 3.05, 1.5), 5, 0.3, 0.012); s.bundle((6, 3.05, -2.5), (-6, 3.05, 3), 4, 0.35, 0.012)
        s.bunting((5.9, 3.0, 0.2), (-5.9, 3.0, 2.6), 26, 0.3); s.bunting((-5.9, 3.0, 4.2), (5.9, 3.0, 5.4), 24, 0.25)
        s.stringlights((-5.9, 2.95, -0.6), (5.9, 2.95, -3.4), 22, 0.25, 2200, 0.3 * k, e=5)
        for x in (-2.2, 3.2): s.chochin(1 if x < 0 else 0, x, 2.75, 5.7, 0.9, H, 0.5 * k)
        for x in (-6.6, 6.6): s.chochin(0, x, 2.5, -4.7, 1.0, H, 0.6 * k)
        for (x, z) in ((0, -2.5), (-2, 1.5), (2.5, 1), (0, 4)): s.smoke(x, 2.6, z, 6, 1.3, '#c08860', 0.035, x)
        s.smoke(0, 2.3, -5.8, 9, 1.2, '#ff9040', 0.06, 0, 1)

        # ---- floor
        s.fdecal('ch_scuff', 0, -3.0, 10, 1.6, a=0.5)
        s.rug('rug3', -3.6, 2.0, 3.4, 4.6, 0.05, c='#7a6458'); s.rug('rug0', 3.6, 1.0, 3.2, 5.6, -0.03, c='#6a5a50')
        s.fdecal('ch_scuff', 0.2, 0.5, 9, 2.4, ry=PI / 2 - 0.1, a=0.6)
        for x in (-1.6, 1.9): s.floor(steel('#4a4640', 0.5), x, -3.5, x + 0.05, 6.3, 0.004)
        for (x, z) in ((-3, -3.2), (3.5, -3.3), (-5.5, 1.5), (5.4, -0.5), (1.5, 4.5)): s.debris(x, z, 1.6, 0.6)
        s.sidekey('d', 2800, 1.8 * k, side=1, dist=2.0); s.sidekey('a', 2800, 1.5 * k, side=-1)
        if dawn: s.sidekey('back', 2600, 1.6, side=1, y=1.2); s.key((3, 2.5, -4.6), (3, 1.5, -5.6), 2600, 1.5, 60)
        s.fill(0, 2.6, 1, '#8090c0', 0.35, 9); s.fill(0, 1.0, -2, 2200, 0.3 * k, 7)
        for x in (-4.8, -3.3, 4.3, 5.2): crowd_s.append((x, -3.9, N_, 'sit', 0.3))
        stand = [(-5.5, 2.3, 1.9, 'drink', 0), (-5.0, 2.55, -1.2, 'talk', 0), (5.5, -1.0, -1.6, 'hold', 0), (1.2, -2.9, 2.9, 'drink', 0)]
        R.shuffle(crowd_t); R.shuffle(crowd_b); R.shuffle(crowd_s)
        order = [crowd_t, crowd_s, crowd_b, stand, crowd_t, crowd_b, crowd_s, crowd_t, stand, crowd_b, crowd_t, crowd_s, crowd_b, stand]
        for L_ in order:
            if L_: s.crowd_at(*L_.pop(0))
        s.grime(10, kinds=('soot', 'stain', 'drip'), a=0.5, floor=('stain', 'dirt'), fn=10)
        s.litter(-5.5, -3.5, 5.5, 5.5, 24, kinds=('butt', 'butt', 'butt', 'paper'))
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
        s.plinth(3.3, 6.6, 0.9, 0.6, Mat('marble', mode='std')); s.put('statue', 3.3, 0.6, 6.6, W_, fit=1.8)
        for sx in (-1, 1):
            for z in (-7.5, -5.5, -3.5): s.vitrine(sx * 4.1, z, -sx * PI / 2, 1.4, 0.6, items=('bvase2', 'bvase3', 'avase', 'shell', 'horse', 'elephant', 'horsehead'))
        s.put('console', 1.8, 0, 4.4, 0, 0.8); s.put('avase', 1.8, 0.76, 4.4, 0, 1.3)
        with s.at_wall(-4, 2.0): s.put('dali', 0, 2.0, 0.02)
        s.put('desk', -3.3, 0, 4.6, E_, 0.9); s.put('typewriter', -3.3, 0.711, 4.3, E_); s.put('bookstack', -3.3, 0.711, 5.1, 0.5)
        s.put('execdesk', 0, 0, -6.05, N_); s.put('bookstack', 0.7, 0.79, -6.1, 0.3); s.put('banklamp', -0.7, 0.79, -6.1, PI)
        s.chandelier('chand', 0, -4, H, 2800, 6, 0.2, sc=1.3); s.chandelier('chand2', 0, 4.5, H, 2800, 6, 0.1, sc=1.2)
        s.rug('rug1', 0, -3, 3, 4.5); s.spotmark('head', 0, 0.79, -6.05); s.spare('head', 0, 0.79, -6.05)
        s.key((0, 3.2, -5), (0, 0.9, -6), 3200, 3, 40)
    else:
        s.look(refl=0, reflK=0.35, grime=0.45, wear=0.6); s.fog('#0a0c10', 0.012, 0.6); s.haze(0.022, amb=0.6, lights=1.0)
        s.grade(contrast=1.1, vig=0.5, shadows=[0.9, 0.98, 1.1], highs=[1.05, 1.0, 0.93]); s.xk = 0.7 if empty else 0.8; s.knee = 3.0
        conc = Mat('concrete2', '#a0a0a0'); oak = wood('#2a1c12')
        s.shell(Mat('cfloor', '#70706c', mode='floor', r=0.45), conc, Mat('concrete', '#55554f'), h=H, skirt='flat', trimc=iron('#303030'),
                each=lambda w: dict(wall=Mat('plaster2', '#5e6450'), wains=(Mat('dpanels', '#b0a090'), 1.0), skirt=True, crown=True, trimc=oak) if w.z < -0.3 else None)
        # ---------------- foyer: a warehouse someone once meant to live in
        with s.at(-4.3, 0, 2.05, E_):
            s.put('ch_meltclock', 0, 0, 0.02); s.key((0.6, 3.3, 1.8), (0, 1.5, 0), 3200, 3.0 * k, 45, vol=1.0)
        s.put('ch_aztec', -3.95, 0, 3.75, E_); s.put('ch_aztec', -3.95, 0, 5.3, E_)
        s.box(wood('#24140c'), -4.3, 0, 2.95, -3.0, 0.1, 6.1, 0.01); s.box(wood('#24140c'), -3.05, 0.1, 2.95, -3.0, 0.14, 6.1, 0)
        for z in (3.75, 5.3): s.key((-2.2, 3.4, z + 0.5), (-3.8, 1.4, z), 3000, 2.6 * k, 50, vol=0.8, key=False)
        s.put('ch_kandtable', 1.8, 0, 4.4, 0.1)
        s.put('ch_bulblamp', 1.45, 0.46, 4.3, 0, 0.9, light=1.3 * k); s.put('ch_bulblamp2', 2.15, 0.46, 4.55, 0, 0.75, light=1.3 * k)
        s.rug('rug1', 1.6, 4.6, 2.6, 2.6, 0.1, c='#8a8078')
        for i in range(4):
            for j in range((4, 3, 4, 2)[i]): s.put('ch_module', 3.85 + R.uniform(-0.03, 0.03), j * 0.78, 4.0 + i * 1.24 - 0.6, W_ + R.uniform(-0.04, 0.04), far=1 if j > 1 else 0, tint='#b0aca0')
        s.put('aztec', -3.2, 0, 8.0, N_, 0.9)
        s.put('ch_module', 3.6, 0, 1.2, 0.0)
        with s.at(0, 0, 0.72):
            # the massive imitation-rosewood door, slid aside
            rw = wood('#6a2c1c', r=0.35)
            s.box(rw, -3.6, 0, 0, -1.35, 2.75, 0.14, 0.02); s.box(iron('#2a2a2c'), -3.8, 2.75, 0, 1.5, 2.9, 0.2, 0.01)
            for y in (0.5, 1.3, 2.1): s.box(steel('#808488'), -1.36, y, 0.03, -1.26, y + 0.12, 0.11, 0.01); s.box(iron(), 1.3, y - 0.03, 0, 1.42, y + 0.15, 0.14, 0.01)
            with s.mode(lod=0): s.cstencil('JULIUS DEANE', -2.47, 1.9, 0.2, '#e8dcc0', 'roman', 0.9, 0.14); s.cstencil('IMPORT EXPORT', -2.47, 1.62, 0.14, '#e8dcc0', 'roman', 0.8, 0.14)
            s.key((-1.8, 3.3, 2.0), (-2.47, 1.5, 0.1), 3200, 5 * k, 60, key=False)
            for (y0, y1) in ((0.2, 1.3), (2.15, 2.55)): s.rectframe(rw.k(0.7), -2.47, (y0 + y1) / 2, 1.8, y1 - y0, 0.06, 0.03, 0.14)
            s.rod(brass(), (-1.55, 0.9, 0.2), (-1.55, 1.5, 0.2), 0.02)
        with s.at(2.6, 0, 0.7): s.pic('ch_kand1', 0, 2.0, 1.3, frame='black', light=1.6 * k)
        with s.at_wall(-4, 7.0): s.pic('ch_kand3', 0, 2.0, 1.0, frame='black', light=1.0 * k)
        with s.at_wall(-1.75, 8): s.pic('ch_kand2', 0, 1.9, 1.0, frame='black', light=1.0 * k)
        with s.at_wall(1.9, 8): s.pic('art17', 0, 1.9, 1.1, frame='wood')
        for z in (2.2, 4.6, 7.0): s.ibeam((-4.3, H - 0.2, z), (4.3, H - 0.2, z), 0.36)
        s.duct((-1.5, 3.05, 0.7), (-1.5, 3.05, 8.3), 0.5, 0.3, steel('#6a6a68')); s.pipes((0.9, 3.1, 0.7), (0.9, 3.1, 8.3), 3, 0.04)
        s.pendant(-0.3, 2.9, 5.6, H, '#c8d8ff', 1.3 * k, 0.25, iron('#30343a'), 'dome', cone=80, vol=1.2)
        s.sidekey('a', 3200, 1.5 * k, side=1); s.sidekey('foyer', '#b0c8ff', 1.5 * k, side=-1, fwd=-0.5)
        for w in s.walls:
            if w.z > 0.6 and w.len > 2:
                with w: s.footgrime(-w.half, w.half, 0.7, 0.7); s.decal('leak', R.uniform(-1, 1) * (w.half - 1), H - 0.6, 2.4, 1.2, a=0.6)

        # ---------------- office: the start of the last century
        s.put('ch_desk', 0, 0, -6.05)
        s.put('ch_banklamp', -0.6, 0.78, -6.3, PI - 0.6, 1.0, light=2.4)
        s.put('ch_clockwork', 0.75, 0.78, -6.3, PI + 0.2); s.put('ch_scrolls', -0.75, 0.78, -5.85, 0.2, 0.8); s.put('ch_ginger', 0.05, 0.78, -5.68)
        s.put('phone', 0.95, 0.78, -5.75, PI + 0.6); s.put('papers', 0.75, 0.78, -5.8, 1.0, lod=1)
        s.seatmark('desk', 'clubchair', 0.12); s.seatmark('guest2', 'ch_swivel')
        s.key((-0.9, 2.0, -5.9), (0, 1.2, -7.2), 2700, 2.6 * max(k, 0.8), 50, key=True, vol=0.4)      # the lamp's pool carried onto his face
        s.key((0.8, 2.8, -8.8), (0, 1.3, -7.2), '#80a0e0', 0.9 * k, 40, vol=0.3)
        s.sidekey('guest', 3000, 1.2 * k, side=1, y=1.3); s.sidekey('c', 3000, 1.5 * k, side=-1)
        # west wall, behind Deane in conversation
        for z in (-8.5, -4.3): s.put('ch_files', -4.45, 0, z, E_)
        with s.at(-4.8, 0, 0, E_):
            s.bookwall(6.75, 7.95, 2.6, 0.4, Mat('walnut'), 0.5); s.bookwall(2.3, 3.72, 2.6, 0.4, Mat('walnut'), 0.5)
        with s.at(-4.8, 0, -5.82, E_):
            s.pic('ch_kand0', 0, 1.95, 1.35, frame=wood('#1a120c'), t=0.1, light=2.2 * k)
            s.box(Mat('walnut'), -0.8, 0, 0, 0.8, 0.85, 0.5, 0.015); s.panels(Mat('walnut', '#c0b0a0'), -0.75, 0.75, 0.1, 0.78, 2, 1, z=0.5)
            s.put('avase', -0.45, 0.85, 0.25); s.put('bookstack', 0.3, 0.85, 0.25, 0.4); s.put('ch_ginger', 0.0, 0.85, 0.3, 0, 1.3)
        for z in (-8.5, -5.0): s.put('ch_files', 4.45, 0, z, W_)
        with s.at(4.8, 0, 0, W_): s.bookwall(-4.4, -2.2, 2.6, 0.4, Mat('walnut'), 0.4)
        s.put('drawers', 4.5, 0, -7.35, W_); s.put('drawers', 4.5, 0, -6.2, W_)
        with s.at(4.8, 0, -6.78, W_): s.pic('ch_kand2', -0.6, 2.65, 0.9, frame='black', light=1.2 * k); s.pic('ch_kand1', 0.6, 2.65, 0.9, frame='black')
        for z in (-8.0, -3.7): s.key((-2.6, 3.3, z), (-4.3, 1.3, z), 3000, 2.2 * k, 60, key=False); s.key((2.8, 3.3, z), (4.3, 1.3, z), 3000, 1.2 * k, 55, key=False)
        with s.side('n'):
            s.window(0, 2.15, 3.6, 1.5, '#7090d0', 0.9, None, cols=6, rows=3, cells=3, on=0.8, light=2.5 * k, frame=iron('#202224'), t=0.07)
            for j in range(12):
                with s.at(0, 2.85 - j * 0.07, 0.1, rx=0.5): s.cc(paint('#8a8478'), 0, 0, 0, 3.6, 0.008, 0.06, 0)
            s.key((1.0, 3.0, 0.4), (-0.5, 0, 4.5), '#7090e0', 5 * k, 55, vol=1.6)
            if not empty: s.shaft((0.6, 2.6, 0.2), '#7090e0', 1.8, 5, 0.03, to=(-0.5, 0, 4.5))
            s.put('ch_files', -2.75, 0, 0.32); s.put('ch_files', 2.75, 0, 0.32)
            s.box(Mat('walnut'), -1.6, 0, 0, 1.6, 0.9, 0.45, 0.015); s.panels(Mat('walnut', '#c0b0a0'), -1.55, 1.55, 0.1, 0.82, 4, 1, z=0.45)
            s.row(['bookstack', 'bvase', 'papers', 'ch_scrolls', 'vase'], -1.4, 1.4, 0.9, 0.22, gap=(0.1, 0.3), lod=0)
        s.put('gclock', 4.3, 0, -1.2, W_)
        s.put('lounge', -3.3, 0, -1.4, 2.4); s.put('floorlamp', -4.2, 0, -1.3, light=0.8 * k)
        s.chandelier('cnchand', 0, -3.6, H, 2700, 2.4 * k, 0.1, sc=1.0)
        s.rug('rug0', 0, -4.6, 3.6, 5.0, c='#a09088')
        s.beams(oak, -4.8, -9.3, 4.8, -0.2, H, 1.5, 0.18, 0.22)
        with s.at(-3.0, 0, -0.2, N_): s.pic('ch_kand3', 0, 2.1, 1.1, frame='black', light=1.0 * k)
        with s.at(2.6, 0, -0.2, N_): s.pic('art4', 0, 2.0, 1.1, frame='gold', light=0.8 * k)
        s.grime(5, a=0.35, floor=('stain',), fn=5)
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
