# Hotel suites, the loft in the Sprawl and Metro Holografix.
from tk import *

SUITES = {
    'chiba': dict(floor=Mat('carpet', '#7a6650'), wall=Mat('plaster', '#b8a888'), wood=wood('#6a4a30'), bed='bed2', sofa='#8a6a50', bg='bg_chiba', e=2.2, lc='#d0d8e8', drape='#7a6048', art='art6', music='calm'),
    'freeside': dict(floor=Mat('marble', '#e8e4dc', r=0.14), wall=Mat('plaster', '#d8d2c8'), wood=Mat('oak'), bed='bed', sofa='#d8d0c0', bg=None, e=1, lc='#e0ecff', drape='#e8e4dc', art='art8', music='free'),
    'cath': dict(floor=Mat('carpet', '#4a3a5a'), wall=Mat('plaster', '#b8b0b4'), wood=paint('#e0d8e0', 0.3), bed='bed', sofa='#30a0a0', bg=None, e=1, lc='#ff80d0', drape='', art='star0', music='calm'),
    'hyatt': dict(floor=Mat('parquet', '#a08870'), wall=Mat('plaster', '#7a7c80'), wood=Mat('dwood'), bed='bed', sofa='#4a5060', bg='bg_night', e=2.0, lc='#6080ff', drape='#3a3c44', art='art5', music='sad'),
    'istanbul': dict(floor=Mat('carpetpat', '#6a2e28'), wall=cloth('#a08c6c', 'jacquard'), wood=Mat('dwood'), bed='bed2', sofa='#8a3a30', bg='bg_istanbul', e=1.8, lc='#e8d8c8', drape='#6a2a24', art='art10', music='istanbul'),
    'ward': dict(floor=Mat('ftiles', '#9aa8a4'), wall=Mat('plaster', '#a8b8b0'), wood=paint('#c8d0d0'), bed=None, sofa='', bg='bg_sprawl', e=1.8, lc='#d0e0f0', drape='#8aa8a8', art='', music='sad'),
}


@world('suite')
def suite(s):
    v = s.v or 'chiba'; P = SUITES[v]; R = s.R; H = 3.1
    night, ward, free, cath, ist = v == 'hyatt', v == 'ward', v == 'freeside', v == 'cath', v == 'istanbul'
    s.sound('hum' if ward else 'room', P['music'])
    s.mood('clean', rim=['#80a0ff' if night else '#ff90d8' if cath else '#fff0e0', 0.12], vol=dict(d=0.012 if free else 0.008), grade=dict(sat=0.7 if ward else 1.03, contrast=1.05))
    if free: s.look(refl=0, reflK=0.45)
    wd = P['wood']; warm = '#ffd0d8' if cath else 5000 if ward else 2800
    hole = (0, 0.05 if free else 0.45, 7.6 if free else 7.0, 2.7 if free else 2.3)
    s.shell(P['floor'], P['wall'], Mat('plaster', '#c8c4bc'), h=H, skirt='skirt2' if ist else True, crown='crown2' if ist else 'cove', trimc=paint('#d8d0c0') if ist else wd,
            wains=(Mat('dpanels'), 0.9) if ist else (Mat('tiles', '#b8c8c4'), 1.2) if ward else None, holes=lambda w: [hole] if w.faces(S_) and not cath else [])
    n = s.side('n'); cx, y0, ww, hh = hole
    lampk = 1.6 if night else 1.0
    with n:
        if cath:
            for i in range(5): s.poster(f'star{[2, 1, 0, 3, 1][i]}', -4 + i * 2, 1.6 + (i % 2) * 0.1, 1.6 if i == 2 else 1.15, tilt=(i - 2) * 0.02)
            s.led((-5.2, H - 0.05, 0.1), (5.2, H - 0.05, 0.1), '#ff60c8', 4, 0.04, i=2.2, d=(0, -1, 0.5))
            s.neon('TALLY', '#40e0ff', -2.9, 2.75, 0.4, f='script', i=1.5)
            s.stringlights((-5, 2.8, 0.2), (5, 2.8, 0.2), 30, 0.5, '#ffd0c0', 1.0)
            s.put('boombox', 3.5, 0, 0.3, 0.2); s.scatter(['shopbag', 'pillow1', 'duffel', 'suitcase'], -4, 0.4, 4, 0.9, 6, lod=0)
        else:
            s.glazing(cx, y0, ww, hh, 4, 1, chrome(r=0.3) if free else iron('#26282c') if not ist else wd)
            if free:
                s.spindle(i=1.6, sun=(0.35, 0.55, -1), si=5.0, k=0.9, haze=0.5)
                s.box(Mat('travertine'), -4.5, -0.25, -3.2, 4.5, 0, -0.2, 0.01)
                s.railing(chrome(r=0.25), [(-4.4, -0.25), (-4.4, -3.1), (4.4, -3.1), (4.4, -0.25)], 1.05, 0, 2.2, mid=0, glassm=glass('#a0c0d0', 0.08))
                for sx in (-1, 1): s.put('potpalm', sx * 3.8, 0, -2.6, sx, 1.1); s.put('potplant', sx * 2.6, 0, -2.7, sx, 0.8)
                s.put('deckchair', -1.6, 0, -1.6, PI + 0.3); s.put('cafetable', -0.6, 0, -1.8, 0, 0.8)
                s.wash((0, 1.5, 0.4), ww, hh, (0, -0.1, 1), '#d8e8ff', 8)
                s.gliders(4, 0, -6, -80, 40, 0.6)
            else:
                s.daylight('overcast', 0.25 if night else 2.0, tint='#8090ff' if night else '#ffffff')
                s.view(P['bg'], 0, 1.6, ww, hh, dist=40, e=P['e'], c='#b0b8c0' if ist or ward else '#ffffff', span=3.2, dy=-0.05, light=4 if night else 14, lc_=P['lc'], curve=1.8)
                if not ward: s.drapes(0, ww, H, P['drape'], 'velvet', 0.8)
                else:
                    for j in range(14): s.box(paint('#d0d4d4'), -ww / 2, y0 + hh - (j + 1) * 0.05, -0.02, ww / 2, y0 + hh - (j + 1) * 0.05 + 0.035, -0.01, 0)
    s.screen(0, 1.6, -4.25, 7, 2.2, 0, 'window')

    # bed
    if ward:
        s.put('hospbed', -3.6, 0, -0.35, E_, 1.05); s.put('ivpole', -4.7, 0, 0.8); s.put('hospbed', 3.6, 0, 2.9, W_)
        with s.at_wall(-5, -0.35): s.monitor('data0', 0, 1.7, 0.8, 0.5, i=0.6, c='#40ff80'); s.wallpanel('luxpanel', 1.2, 1.5, 0.5, 0.5)
        s.curtain(cloth('#8aa8a8'), -3.9, 2.6, 2.4, 0.3, -1.9, two=True); s.rod(chrome(), (-5.3, 2.75, -1.9), (-2.5, 2.75, -1.9), 0.015)
        s.put('wheelchair', -4.3, 0, -3.2, 0.8)
    else:
        s.bedset(-3.95, -0.35, E_, P['bed'], lamps=warm, i=1.4 * lampk, stand='nstand' if ist else 'nightstand', tint={'cath': '#ffb0d0', 'hyatt': '#c0c8d0', 'istanbul': '#f0d8c0'}.get(v))
        with s.at_wall(-5, -0.35):
            if free or night: s.box(Mat('slats', '#a08060' if free else '#3a3430'), -2.0, 0, 0, 2.0, H, 0.03, 0, skip='z'); s.led((-2, 2.6, 0.05), (2, 2.6, 0.05), 2800, 3, 0.02, i=1.5 * lampk, d=(0, -1, 0.3), key=False)
            elif ist: s.pic('art11', 0, 2.0, 1.1, w=1.6)
            elif cath: s.poster('star5', -0.6, 2.0, 1.1, tilt=0.05); s.poster('poster11', 0.6, 2.0, 1.1, tilt=-0.04)
            else: s.pic('art7', 0, 2.0, 0.9, w=1.8, frame='wood')
        s.lift(-5.0, -1.4, -2.8, 0.7, 0.55); s.seat(-3.2, -0.3, 0.1)
        if v == 'hyatt': s.put('suitcase', -2.2, 0, 1.3, 0.4); s.put('duffel', -4.6, 0, -3.3, 1.2)
    # table and sofa
    if ward:
        s.put('steeltable', 2.1, 0, 0.85, 0, (0.7, 0.9, 0.85)); s.clutter(2.1, 0.81, 0.85, 0.4, 0.2, 'lab', 4)
    else:
        topm = Mat('marble', mode='std') if free else Mat('bmarble', mode='std') if night else wd
        s.desk(2.1, 0.85, 0, 1.2, 0.7, 0.75, topm, brass() if free or ist else iron(), 'slab' if night else 'four')
        if v == 'chiba': s.put('thermos', 2.0, 0.75, 0.85); s.put('cup', 2.3, 0.75, 0.8); s.put('cup', 1.8, 0.75, 0.7)
        elif ist: s.put('teapot', 2.3, 0.75, 0.9); s.put('papers', 1.9, 0.75, 0.8, 0.3); s.put('cup', 2.0, 0.75, 1.05)
        elif cath: s.clutter(2.1, 0.75, 0.85, 0.45, 0.25, ['can', 'bottle4', 'bottle8', 'tumbler', 'cassette', 'ashtray'], 7)
        else: s.put('vase3', 2.1, 0.75, 0.9); s.put('wineglass', 1.8, 0.75, 0.75); s.put('wineglass', 2.4, 0.75, 0.95); s.put('bookstack', 2.45, 0.75, 0.7, 0.3, 0.8)
        s.put('sofa3' if ist else 'couch', 3.6, 0, 3.1, N_, (1.3, 1.05, 1.3) if ist else 1.0, tint=None if ist else P['sofa'])
        s.seat(4.05, 3.05, 0); s.seat(3.15, 3.05, 0)
        s.put('floorlamp', 5.0, 0, 3.9, light=lampk * 0.7)
        for o in (-0.6, 0.6): s.put('pillow1', 3.6 + o, 0.55, 3.3, o, 0.9, rx=-1.1, tint='#c08040' if not cath else '#ff60c0')
        with s.at_wall(1.8, 4): s.sconce(-0.6, 1.9, warm, 1.0 * lampk, 'bar' if not ist else 'shade')
        with s.at_wall(-1.3, 4): s.sconce(0, 1.9, warm, 1.0 * lampk, 'bar' if not ist else 'shade')
        if not cath and not ist:
            w = s.side('e')
            with w: s.trim(wd, 'rail', -w.half, w.half, 0.95)
            with s.at_wall(5, -3.4): s.box(Mat('slats', '#a08060' if free else '#4a3a30'), -0.8, 0, 0, 0.8, H - 0.15, 0.03, 0, skip='z')

        if ist: s.rug('rug1', 1.2, 0.8, 3.4, 4.4)
        elif not cath: s.carpet(1.6, 1.0, 4.2, 3.4, '#a8a094' if free else '#4a4644' if night else '#5a4a3a', 'carpet', '#6a645c' if free else '#7a6a58')
    # bar
    with s.at_wall(5, -1.5):
        s.counter(-1.0, 1.0, 0.85, 0.98, wd, Mat('marble', mode='std') if not ward else steel(), z=0.85, kind='panel' if ist else 'slats' if free else 'flat', rail=False, over=0.03, strip=None if ward else 2800)
        if ward: s.clutter(0, 0.98, 0.45, 0.8, 0.2, 'lab', 6); s.panel(art.M('labgear'), 0, 1.8, 0.01, 1.8, 1.2)
        else:
            s.row(['bottle2', 'bottle8', 'bottle0', 'bottle6', 'bottle9'], -0.9, 0.0, 0.98, 0.25, gap=(0.03, 0.08), lod=0)
            s.put('tumbler', 0.3, 0.98, 0.6); s.put('tumbler', 0.45, 0.98, 0.5)
            s.cyl(chrome(r=0.15), 0.7, 0.98, 0.35, 0.1, 0.22, 16, r2=0.12)
            if night: s.put('papers', 0.0, 0.98, 0.62, 0.2, 0.7); s.put('shuriken', 0.0, 1.0, 0.62, 0.3, 1.3, rx=-PI / 2)
            if free: s.box(plastic('#e8e8e8'), -0.4, 1.3, 0, 0.4, 1.7, 0.03, 0.01); s.panel(art.scr('data2', 1.5, z=1.0), 0, 1.5, 0.033, 0.7, 0.32)
            else: s.wallshelf(0, 1.55, 1.8, 0.25, wd, ['wineglass', 'wineglass', 'bottle3', 'wineglass', 'bottle7', 'tumbler'], gap=(0.05, 0.15)); s.led((-0.8, 1.51, 0.2), (0.8, 1.51, 0.2), 2800, 3, 0.015, i=0.8, d=(0, -1, 0), key=False)
    # wall screen
    with s.at(-5.3, 0, 2.85, E_):
        s.callscreen(0, 1.55, 2.0, 1.33, 0, 'data2' if not cath else 'media4', '#60a0ff', 1.2 * lampk)
        if not ward: s.box(wd, -1.1, 0.3, 0, 1.1, 0.6, 0.4, 0.01); s.put('vase2', 0.8, 0.6, 0.2)
        if night: s.spare('shuriken', 0, 1.55, 0.5)
    s.walldoor(0, 4, w=1.1, h=2.2, mat=wd if not ward else enamel('#b8c0c0'), frame=wd if not ward else steel(), kind='panel' if not ward else 'metal', light='#40ff80')
    with s.at_wall(5, 1.1):
        if ward: s.monitor(art.term(['PATIENT 4471', 'HR 72', 'BP 118/76', 'STABLE'], '#60c0ff', title='WARD C'), 0, 1.7, 0.9, 0.6)
        elif cath: s.poster('star4', 0, 1.7, 1.5, tilt=0.03)
        else: s.pic(P['art'], 0, 1.75, 1.2, frame='gold' if ist else 'black')
    with s.at_wall(-2.8, 4):
        if v == 'chiba':
            for o in (-0.62, 0.62): s.panel(art.lit('shoji', 0.7, '#ffd8b0', z=1.0), o, 1.5, 0.02, 1.2, 2.4); s.rectframe(wd, o, 1.5, 1.2, 2.4, 0.04, 0.05)
            s.wash((0, 1.5, 0.4), 2.4, 2, (0, 0, 1), '#ffd8b0', 2)
        elif not ward and not cath: s.against('dresser' if not ist else 'gcommode', 0); s.put('mirror' if ist else 'avase', 0, 1.9 if ist else 0.9, 0.02 if ist else 0.28, 0, 1.4 if ist else 1)
        elif cath: s.against('dresser', 0, tint='#ff90c0'); s.put('crt1', 0, 0.9, 0.28)
    if not ward: s.plant(4.8, -3.8, 1.0, 'potpalm')
    if not ward and not cath: s.plant(-4.8, -3.8, 1.0, 'plant')
    # ceiling light
    if ward:
        for x in (-2.5, 2.5): s.plight(x, H, 0.5, 0.6, 1.8, 5500, 5)
    elif ist:
        s.chandelier('chand', 0.5, 0.5, H, 2800, 4, sc=0.9)
        for x in (-2, 2): s.put('mlamp1', x * 1.2, H, -3.2, 0, 0.8); s.lamp(x * 1.2, 2.4, -3.2, 2400, 1.0)
    elif cath:
        s.pendant(0.5, 2.45, 0.5, H, '#ffd8c0', 3, 0.22, kind='paper', e=5, near=0.8); s.fill(0, 1.6, -1.5, '#ffc8e0', 1.5, 8); s.led((-5.2, 0.05, 4.2), (5.2, 0.05, 4.2), '#40c0ff', 4, 0.03, i=2.2, d=(0, 1, -0.5)); s.xk = 0.8
    else:
        s.cove(-5.3, -4.3, 5.3, 4.3, H, 3000, 6 * lampk, 0.9, 0.15)
        for (x, z) in ((2.1, 0.85), (3.8, -1.5), (-2.5, -0.3), (0, 3.0)): s.downlight(x, H, z, 3000, 2.5 * lampk, 70)
    s.fill(0, 2.2, 0.5, warm, 1.5 * lampk, 8)
    s.roomprobe()
    s.cams(((1.5, 1.7, 3.8), (-0.5, 1.3, -4)), ((3, 1.6, -2.5), (-4, 1.0, 1)), ((-2, 1.6, -2.5), (4, 1.0, 2)))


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
