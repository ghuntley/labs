# The Sprawl and Istanbul: Memory Lane, Sense/Net, trains, the Spice Bazaar and the Hilton payphones.
from tk import *

SH = [('KRILL', 'deli'), ('DISCOUNT SOFT', 'electro'), ('SIMSTIM', 'club'), ('DELI', 'deli'), ('PAWN', 'pawn'), ('NOODLES', 'ramen'), ('VIDEO', 'bookshop'), ('CHECKS', 'office')]
BG = ['#303840', '#6a2020', '#204030', '#203060']


def sprawl_wall(R): return R.choice([Mat('brick', '#c8b8b0'), Mat('brick2'), Mat('precast', '#8a847c'), Mat('ashlar', '#b0a898'), Mat('concrete', '#7a7a7c'), Mat('dbrick'), Mat('ribbed', '#80786c')])


@world('sprawl', share={'predawn': 'day'})
def sprawl(s):
    v = s.v; R = s.R; day, balt = v == 'day', v == 'baltimore'; lit = 0.3 if day else 1.0
    s.sound('crowd' if day else 'city', 'sprawl' if day else 'sad')
    if not day: s['crowd'] = 8 if balt else 3
    s.outdoor(4, (-9, 0, -64, 9, 8, 18), 0.6, 2.0)
    if day:
        s.hdri('clouds', 1.6, face=(0.3, 0, 0.5), sat=0.7, showk=0.6); s.sun((0.3, 1, 0.6), 5200, 4.0); s.xk = 1.35
        s.mood('day', fog=('#b0aca8', 0.005, 0.8), skyFog=0.8, emit=0.6, rooms=0.8, facade=[0.35, 0.34, 0.33, 1], grime=0.5, wear=0.7, grade=dict(sat=0.9, contrast=1.06), vol=dict(d=0.004))
    elif balt:
        s.hdri('dusk', 0.6, face=(0, 0, -1), sun=False)
        s.mood('night', wet=0.5, refl=0, fog=('#3a3440', 0.008, 0.9), skyFog=0.8, rim=['#ffa060', 0.15], facade=[0.5, 0.45, 0.5, 1], env='dusk', vol=dict(d=0.007))
    else:
        s.hdri('dawn', 0.35, face=(0, 0, -1), sun=False, tint='#a0b0e0', sat=0.6)
        s.mood('night', wet=0.7, refl=0, fog=('#2a3040', 0.009, 1.0), skyFog=0.8, rim=['#80a0ff', 0.15], facade=[0.5, 0.5, 0.6, 1], grade=dict(sat=0.85), env='dawn', vol=dict(d=0.007))
    s.fx('dome', p=(0, -60, -20), r=260, c='#5a6068' if day else '#1a1e28', a=0.45)
    s.floor(Mat('asphalt2', '#b8b8c0', mode='wet'), -9, -100, 9, 40)
    for sx in (-1, 1):
        a, b = sorted((sx * 5.2, sx * 9)); s.box(Mat('pavement', '#b0aca8', mode='wet'), a, 0, -100, b, 0.1, 40, 0, skip='y'); s.lift(a, -100, b, 40, 0.1)
    for z in range(-90, 30, 6):
        if abs(z + 10) > 5: s.box(paint('#b8a040', 0.7), -0.06, 0, z, 0.06, 0.004, z + 3, 0)
    named = {(-1, -52): ('METRO HOLOGRAFIX', '#ff40c0', 'storage'), (1, -52): ('GERALD CHIN, DENTIST', '#40e0ff', 'clinic'), (1, -22): ('MEMORY LANE', '#ffb020', 'electro'), (1, -34): ('SOFTS 7', '#ff3030', 'electro'), (-1, -18): ('', '#ffffff', None)}
    for sd in (-1, 1):
        ry = W_ if sd > 0 else E_; x = sd * 7.8
        for cz, w, m in lots(R, 30, -92, [k[1] for k in named if k[0] == sd], 7, 10, 8):
            near = -66 < cz < 20; nm = named.get((sd, m))
            if balt:
                with s.at(x, 0, cz, ry):
                    s.box(Mat('concrete', '#3a3a3e'), -w / 2, 0, -10, w / 2, 26, -1.6, 0, skip='yz')
                    for f in range(8):
                        for c in range(2):
                            d = R.uniform(0, 1.3); px = -w / 4 + c * w / 2; mat = Mat('cpanels', R.choice(['#8a8078', '#7a7068', '#908878', '#6a7078']))
                            if nm and f == 0: continue
                            with s.mode(lmk=0.5 if f < 3 else 0.25): s.box(mat, px - w / 4 + 0.08, f * 3.2 + 0.05, -1.6, px + w / 4 - 0.08, f * 3.2 + 3.15, -d, 0.05 if f < 4 else 0, skip='z')
                            o = R.randrange(50); s.panel(winmat(R.choice(['#ffc080', '#ffd8a0', '#a8c8ff']), 1.4, None, 0.55, R.random()), px, f * 3.2 + 1.7, -d + 0.02, w / 2 - 1.4, 1.5, 0, (o, o, o + 2, o + 1))
                            if f < 3 and near: s.rectframe(iron(), px, f * 3.2 + 1.7, w / 2 - 1.4, 1.5, 0.08, 0.08, -d, bev=0)
                    if nm:
                        s.box(Mat('cpanels', '#8a8078'), -w / 2, 0, -1.6, w / 2, 3.2, 0, 0.03, skip='z')
                        s.door(0, 1.4, 2.3, enamel('#c0c8d0'), steel(), 'metal', light='#40e0ff')
                        if nm[0]: s.neon(nm[0], nm[1], 0, 3.0, 0.6, i=4, maxw=w - 1)
                continue
            h = R.uniform(12, 30); mat = sprawl_wall(R)
            if nm:
                t, c, room = nm
                if not t:
                    def ad(s):
                        s.box(iron('#151518'), -3.4, 4.2, 0, 3.4, 9.4, 0.4, 0.03)
                        s.panel(art.lit('adfree', 1.6, z=1.0), 0, 6.8, 0.41, 6.4, 4.8); s.wash((0, 6.8, 1.0), 6, 4.5, (0, -0.2, 1), '#6090ff', 10 * lit)
                        for i in range(5): s.poster(f'poster{6 + i}', -3 + i * 1.5, 1.8, 1.6, tilt=R.uniform(-0.03, 0.03))
                    s.front(x, cz, ry, w, h, mat, 'blank', lit=lit, extra=ad, style='ribbon')
                else: s.front(x, cz, ry, w, h, mat, 'door' if sd < 0 else 'shop', room, None, lit, neon=t, nc=c, light=5)
            else:
                i = R.randrange(8); t, room = SH[i]; useN = R.random() < 0.35
                s.front(x, cz, ry, w, h, mat, 'shop' if R.random() < 0.75 else 'shutter', room, None, lit, neon=t if useN else None, nc=NEON[i],
                        sign=None if useN else (t, '#f0f0f0', BG[i % 4]), awn=R.choice(['#6a2020', '#2a4a3a', '#3a3a50']) if R.random() < 0.3 else None, near=near, on=0.3)
    # dry fountain
    st = Mat('concrete', '#8a8680')
    s.lathe(st, 0, 0, -10, [(2.7, 0), (2.7, 0.1), (2.6, 0.12), (2.6, 0.5), (2.68, 0.52), (2.68, 0.6), (2.2, 0.6), (2.2, 0.15), (0, 0.15)], 48, angle=30)
    s.lathe(st, 0, 0.15, -10, [(0.6, 0), (0.6, 0.2), (0.35, 0.3), (0.25, 1.0), (0.35, 1.2), (0.3, 1.6), (1.2, 2.0), (1.25, 2.1), (1.1, 2.1), (0.2, 1.95), (0.15, 2.6), (0.5, 2.8), (0.5, 2.88), (0.1, 2.85), (0.08, 3.3), (0, 3.4)], 28)
    s.litter(-1.4, -11.4, 1.4, -8.6, 14, 0.15); s.fdecal('dirt', 0, -10, 4, y=0.15)
    for j, b in enumerate(s.L['blocks'][1:]):
        cx, cz, _, _ = centre(b); sd = 1 if cx > 0 else -1
        if balt: s.put('sedan' if j != 1 else 'car', cx, 0.1, cz, 0 if sd > 0 else PI, tint=[None, None, '#8090a0'][j], light=0)
        else:
            s.put(['kiosk', 'kiosk3', 'kiosk2'][j], cx + sd * 0.1, 0.1, cz, -sd * PI / 2, light=max(lit, 0.4))
            if cz > 0: s.steam(cx, 1.2, cz)
    if not balt: s.holo('spindle', (-5.5, 11.5, -18), '#a0d0ff', 0.9, 1.3, freq=30, spin=0.4)
    for z in range(8, -62, -14):
        for sd in (-1, 1):
            zz = z + sd * 3
            if any(b[0] - 1 < sd * 6.2 < b[2] + 1 and b[1] - 1 < zz < b[3] + 1 for b in s.L['blocks'][1:]): zz += 5
            s.put('streetlamp2', sd * 5.5, 0.1, zz, -sd * PI / 2, 0.9)
            if not day: s.key((sd * 4.1, 5.7, zz), (sd * 3.5, 0, zz), '#ffc890', 16, 120, vol=0.5)
    with s.at(-7.8, 0, -38, E_): s.decal('tag1', 0, 1.6, 3, z=0.05)
    s.front(0, -92, S_, 18, 50, Mat('precast', '#7a7670'), 'shutter', lit=lit, near=False, neon='BAMA', nc='#40c0ff')
    s.front(0, 30, N_, 18, 40, Mat('brick'), 'shutter', lit=lit, near=False)
    s.skyline(0, -30, 70, 240, 45, h1=180, on=0.3, e=1.2)
    s.trash(-7.2, -44); s.put('bin', 7.2, 0.1, -12); s.put('hydrant', -5.6, 0.1, -8); s.put('util2', 7.4, 0.1, -28, W_); s.trash(7.2, -57, 2); s.put('bin', -7.2, 0.1, 6)
    for _ in range(16): s.fdecal(R.choice(['crack0', 'crack1', 'patch0', 'patch2', 'oil', 'manhole2']), R.uniform(-4.5, 4.5), R.uniform(-58, 12), R.uniform(1, 2.5), ry=R.uniform(0, 6), a=0.7)
    s.litter(-7, -58, 7, 12, 70)
    for z in (5, -20, -45): s.probe(0, 2, z, (-8, 0, z - 14, 8, 24, z + 14))
    s.cams(((3, 2.2, 12), (-1, 4, -20)), ((2, 1.8, -14), (-7, 5, -19)), ((0, 1.8, -44), (-6, 2.5, -53)))


@world('lobby')
def lobby(s):
    R = s.R; riot = s.v == 'riot'; H = 12; s.hall(5, 0.6); s.volcell = 2
    s.sound('riot' if riot else 'lobby', 'action' if riot else 'tense')
    s.mood('clean', refl=0, reflK=0.7, rim=['#ff4040' if riot else '#ffd8a0', 0.14], vol=dict(d=0.02 if riot else 0.008, far=60),
           fog=('#1a1418', 0.02, 0.8) if riot else ('#1a1814', 0.006, 0.6), grade=dict(bloom=0.08, contrast=1.06, sat=0.9 if riot else 1.0))
    if riot: s.xk = 0.6; s['panic'] = True
    mb = Mat('marble', '#c8c0b8', mode='std', r=0.2); gd = gold('#c8a050', 0.28)
    s.shell(Mat('marble', '#d8d0c8', r=0.12), Mat('travertine', '#b0a898'), Mat('coffer', '#4a4a50', sc=1.5), h=H, pad=0.5, skirt='flat', trimc=gd,
            holes=lambda w: [(0, 0, 16, 6)] if w.faces(N_) else [])
    s.floor(Mat('bmarble', r=0.12), -2, -16.5, 2, 14.5, 0.004); s.add(Mat('bmarble', r=0.12), disc(5, 48), T(0, 0.006, -8)); s.add(gd, disc(5.1, 48, 5.0), T(0, 0.008, -8))
    for w in s.walls:
        with w:
            for x, b in w.bays(6):
                s.pilaster(mb, x - b / 2 + 0.3, H, 0.6, 0.25, gd)
            s.trim(gd, 'crown2', -w.half, w.half, 7.0, k=1.5)
    # reception
    s.lathe(Mat('bmarble', mode='std', r=0.15), 0, 0, -8, [(3.0, 0), (3.0, 1.05), (3.15, 1.05), (3.15, 1.12), (2.4, 1.12), (2.4, 0)], 64, a0=-PI * 0.85, a1=PI * 0.85, angle=30)
    s.lathe(gd, 0, 0, -8, [(3.02, 0.1), (3.02, 0.16)], 64, a0=-PI * 0.85, a1=PI * 0.85); s.lathe(glow('#ffc860', 3), 0, 0.98, -8, [(3.02, 0), (3.02, 0.04)], 64, a0=-PI * 0.85, a1=PI * 0.85)
    s.cyl(gd, 0, 0, -8, 0.8, H, 32, caps='')
    for y in (3, 6, 9): s.cyl(lampglow('#ffd8a0', 4), 0, y, -8, 0.82, 0.08, 32, caps='')
    for a in (-1.2, -0.4, 0.4, 1.2): s.put('mon0', math.sin(a) * 2.7, 1.12, -8 + math.cos(a) * 2.7, a + PI, 0.9)
    for y, r in ((8.5, 3.5), (9.2, 2.6), (7.8, 4.2)):
        s.torus(gd, 0, y, -8, r, 0.08, 64, 8); s.torus(lampglow('#ff4020' if riot else '#ffe0b0', 5), 0, y - 0.08, -8, r, 0.04, 64, 6)
    with s.side('n'):
        s.box(Mat('bmarble', mode='std'), -6, 5, 0, 6, 9.2, 0.3, 0.03); s.neon('SENSE/NET', '#ffc860', 0, 7.1, 2.2, z=0.3, f='tech', i=10 if not riot else 3, maxw=10, plate=False)
        for x in (-8, -4, 0, 4, 8):
            s.box(Mat('bmarble', mode='std'), x - 1.6, 0, 0, x + 1.6, 4, 0.1, 0.02, skip='z')
            with s.at(0, 0, 0.1): s.door(x, 2.2, 3, gd, steel('#c0a060'), 'slide', light='#ffc060', double=True); s.sign(str((x + 12) // 4), x, 3.5, 0.4, fg='#ffc860', bg='#111111', e=1.5)
    for b in s.L['blocks'][1:]:
        if len(b) == 3:
            s.column(mb, b[0], b[1], 0.75, H, base=gd, n=32); s.cyl(gd, b[0], 3, b[1], 0.78, 0.1, 32)
            s.cyl(lampglow('#ffd8a0', 4), b[0], 3.1, b[1], 0.77, 0.06, 32, caps='')
            c = ('#ff2020' if b[0] > 0 else '#2060ff') if riot else 3200
            s.lamp(b[0] * 0.85, 3.5, b[1], c, 14, r=14, rad=0.5)
        else:
            cx, cz, w, d = centre(b); s.cb(Mat('concrete', '#404044'), cx, 0, cz, w, 0.7, d, 0.03)
            for o in (-0.5, 0.5): s.put('fern' if o < 0 else 'palmlet', cx + o, 0.68, cz, o * 3, 1.1 if o < 0 else 0.8)
    # gold-flecked mirror
    with s.at_wall(-14, 0):
        s.box(gd, -6.2, 0.3, 0, 6.2, 5.2, 0.1, 0.02); s.quad(mirror('#c8b080'), (-6, 0.5, 0.11), (12, 0, 0), (0, 4.5, 0))
        for _ in range(160): s.cb(glow('#ffc040', 2.5, z=1.0), R.uniform(-5.9, 5.9), R.uniform(0.6, 4.9), 0.115, 0.03, 0.03, 0.01, 0)
        for x in (-11, 11): s.monitor('media10' if not riot else 'media7', x, 4, 3.5, 4.2, i=4, d=0.2)
    with s.side('e'):
        for i in range(5): s.monitor(['media6', 'media7'][i % 2] if riot else ['star0', 'media8', 'media9', 'media11', 'star2'][i], -12 + i * 6, 4, 3.5, 4.4, i=5, d=0.2, bezel=0.1, c='#4080ff' if riot else None)
    for x in range(-10, 11, 5): s.led((x, H - 0.1, -15), (x, H - 0.1, 13), '#ff3030' if riot else '#fff0d8', 1.5 if riot else 5, 0.3, i=0.01)
    if not riot:
        for (x, z) in ((0, 6), (0, -2), (-6, -12), (6, -12), (0, -13), (-10, 0), (10, 0)): s.wash((x, 9, z), 4, 4, (0, -1, 0), 3600, 40)
    else:
        for i in range(16):
            x, z = R.uniform(-12, 12), R.uniform(-13, 12)
            if abs(x) > 1.5: s.put('foamblob', x, 0, z, R.uniform(0, 6), R.uniform(0.6, 1.4))
        for i in range(6): s.fx('strobe', p=(12 if i % 2 else -12, 6, -12 + i * 5), c='#ff2020' if i % 2 else '#2060ff', f=8, ph=i * 2, r=20, i=120)
        for i in range(5): s.steam(R.uniform(-10, 10), 0.5, R.uniform(-10, 10))
        s.litter(-12, -14, 12, 12, 120, kinds=('paper', 'chunk', 'can')); s.put('shellchair', 3, 0.3, 4, 1, rx=1.5); s.put('shellchair', -4, 0.3, -2, 2, rx=1.5)
    with s.side('s'):
        s.glazing(0, 0, 16, 6, 8, 2, gd, t=0.1, bar=0.05); s.view('bg_night', 0, 4, 16, 6, dist=40, e=1.5, span=3.5, light=10, lc_='#6080c0')
    for (x, z) in ((-12.5, 12), (12.5, 12), (-12.5, -14.5), (12.5, -14.5)): s.put('potpalm', x, 0, z, x, 1.8)
    for sx in (-1, 1):
        s.put('couch', sx * 13.6, 0, 9.5 if sx < 0 else 3, -sx * PI / 2, 1.1, tint='#6a5a48'); s.put('ctable', sx * 12.2, 0, 9.5 if sx < 0 else 3, 0, 0.8)
        for z in (-13, 11):
            s.cb(Mat('bmarble', mode='std'), sx * 5, 0, z, 0.8, 1.1, 0.8, 0.02); s.put('bust' if z < 0 else 'vase', sx * 5, 1.1, z, -sx * 0.5, 1.3 if z < 0 else 1.8)
        for z in (-10, -2, 6):
            s.torus(gd, sx * 9, 9.5, z, 1.2, 0.05, 32, 6); s.torus(lampglow('#ff4020' if riot else '#ffe0b0', 4), sx * 9, 9.44, z, 1.2, 0.03, 32, 4)
            for a in range(3): s.rod(gd, (sx * 9 + math.cos(a * 2.1) * 1.2, 9.5, z + math.sin(a * 2.1) * 1.2), (sx * 9 + math.cos(a * 2.1) * 1.2, H, z + math.sin(a * 2.1) * 1.2), 0.01, 4)
    with s.side('n'):
        for x in (-12, 12): s.monitor('media10' if not riot else 'media6', x, 4.5, 3, 5, i=4, d=0.2)
    s.probe(0, 2, 4, (-14.5, 0, -16.5, 14.5, H, 14.5)); s.probe(0, 2, -12, (-14.5, 0, -16.5, 14.5, H, 14.5))
    s.cams(((6, 2.5, 12), (-2, 3, -10)), ((-4, 1.8, 4), (-14, 2.8, 0)), ((0, 2, -2), (10, 3.5, 6)))


@world('vaults')
def vaults(s):
    R = s.R; H = 3.2; s.hall(8, 0.35); s.sound('hum', 'action')
    s.mood('tech', refl=0, reflK=0.5, fog=('#0a0c10', 0.015, 0.7), vol=dict(d=0.015), rim=['#80c0ff', 0.15])
    s.shell(Mat('polish', '#5a5e64', r=0.25), Mat('concrete', '#8a8e94'), Mat('concrete', '#5a5e64'), h=H, skirt='flat', trimc=iron())
    s.pipes((-1.9, 2.95, 10), (-1.9, 2.95, -29), 3, 0.05, [steel('#7a7e84'), enamel('#7a2a20'), steel('#5a6a7a')]); s.tray((1.6, 2.95, 10), (1.6, 2.95, -29))
    for i, z in enumerate(range(8, -29, -5)):
        s.plight(0, H, z, 0.3, 1.6, '#d8e8ff', 3.5)
        for sx in (-1, 1): s.box(iron('#3a3e44'), sx * 2.1, 0, z + 1.4, sx * 1.95, H, z + 1.6, 0.01)
        s.box(iron('#3a3e44'), -2.1, H - 0.15, z + 1.4, 2.1, H, z + 1.6, 0.01)
        if z < 5:
            s.walldoor(-2, z - 2, kind='metal', mat=enamel('#6a7078'), light='#ff3020'); s.walldoor(2, z - 1.5, kind='metal', mat=enamel('#6a7078'), light='#30ff60')
            with s.at_wall(-2, z): s.stencil(f'B4-{i:02d}', 0, 2.0, 0.3, '#d0d0c8'); s.vent(0, 0.6)
            with s.at_wall(2, z + 0.5): 
                if i % 2: s.greebles(-0.5, 0.5, 1.0, 2.0, 5)
                else: s.put('extinguisher', 0, 0.8, 0.2)
    s.walldoor(0, 10, w=2, h=2.5, double=True, kind='slide', mat=steel('#9098a0'))
    st = steel('#60666e')
    s.box(st, -2.2, 2.7, -29.5, 2.2, H, -29.1, 0.02)
    for sx in (-1, 1):
        s.box(st, sx * 2.1, 0, -29.5, sx * 1.9, 2.7, -29.1, 0.02)
        with s.at(sx * 1.9, 0, -29.5, sx * 1.3): s.box(enamel('#70767e'), 0 if sx < 0 else -1.8, 0, -0.05, 1.8 if sx < 0 else 0, 2.65, 0.05, 0.01)
    for b in s.L['blocks'][:4]:
        cx, cz, _, _ = centre(b)
        for z in np.arange(b[1] + 0.5, b[3], 0.95): s.put('locker', cx, 0, z, E_ if cx < 0 else W_, (1, 1.2, 1))
        s.plight(cx + (1.7 if cx < 0 else -1.7), H, -38, 0.3, 8, '#c0d8ff', 6)
    for sx in (-1, 1):
        with s.at_wall(sx * 10, -38):
            for x in np.arange(-6, 6.1, 1.5): s.panel(art.M('safes'), x, 1.3, 0.3, 1.5, 2.4)
            s.box(st, -6.8, 0, 0, 6.8, 2.55, 0.29, 0.02, skip='z')
    s.put('vaultcab', 0, 0, -45.4, 0, 1.1); s.lamp(0, 2.4, -43.5, '#ff3040', 5, r=7)
    for x in (-2.2, 2.2, -4, 4, -8, 8): s.put('vaultcab' if abs(x) < 3 else 'server', x, 0, -45.6)
    with s.at_wall(0, -46): s.sign('RESEARCH STORAGE', 0, 2.85, 0.4, fg='#ffffff', bg='#802020', e=1.2)
    s.box(glow('#ff2030', 3), -0.015, 0, -44, 0.015, 0.006, 10, 0)
    s.put('cart', -8.5, 0, -32, 0.4); s.put('filecab', 8.8, 0, -31, 2.5); s.crates(5, -31, 3, ('cargo2', 'box'))
    s.grime(8, a=0.4, floor=('stain',), fn=8)
    s.probe(0, 1.6, -10, (-2.1, 0, -29, 2.1, H, 10.3)); s.probe(0, 1.6, -38, (-10.3, 0, -46.3, 10.3, H, -29.2))
    s.cams(((0.8, 1.7, 6), (0, 1.4, -20)), ((1.5, 1.7, -31), (-0.5, 1.3, -45)))


@world('train')
def train(s):
    v = s.v; R = s.R; plane, dawn = v == 'plane', v == 'dawn'; Wd, H = 1.9, 2.6
    s.sound('plane' if plane else 'train', 'sad' if dawn else 'calm'); s.h = H; s['camAreas'] = [[-1.7, -9.5, 1.7, 9.5]]; s['sway'] = 0.2 if plane else 1; s.density = 12
    s.mood('clean' if plane else 'room', grime=0.1 if plane else 0.4, rim=['#ffa070' if dawn else '#c0d0ff', 0.12])
    wm = Mat('plaster', '#d8d0c0') if plane else Mat('seams', '#8a9098')
    holes = [(z, 1.15, 0.45, 0.6) for z in np.arange(-9, 9.1, 1.2)] if plane else [(z, 1.0, 1.6, 0.9) for z in np.arange(-8, 8.1, 2.0)]
    s.shell(Mat('carpetpat', '#3a2a40') if plane else Mat('rtile', '#8a8c90'), wm, Mat('plaster', '#e0dcd4' if plane else '#a0a4a8'), h=H, pad=0, areas=[(-Wd, -10, Wd, 10)],
            holes=lambda w: holes if abs(w.x) > 1 else [], depth=0.15)
    for w in s.walls:
        if abs(w.x) < 1: continue
        with w:
            for (x, y, ww, hh) in holes:
                s.rectframe(plastic('#e8e4dc') if plane else rubber(), x, y + hh / 2, ww - 0.06, hh - 0.06, 0.04, 0.06, -0.08)
                s.quad(glass('#a0b0c0', 0.06), (x - ww / 2, y, -0.1), (ww, 0, 0), (0, hh, 0))
            if plane:
                s.box(Mat('dwood'), -10, 0, 0, 10, 0.9, 0.03, 0.005, skip='z'); s.box(gold(), -10, 0.9, 0, 10, 0.93, 0.04, 0)
                sideext(s, wm, [(0, 2.0), (0.5, 2.05), (0.6, 2.3), (0.6, H), (0, H)], 20, bev=0.03)
                s.led((-9.5, 1.98, 0.3), (9.5, 1.98, 0.3), 3000, 3, 0.03, i=0.01)
                s.strip((-9.5, 1.85, 0.45), (9.5, 1.85, 0.45), 3000, 5 * LK, d=(0, -1, 0.3), key=False)
            else:
                s.rod(chrome(r=0.2), (-9, 2.05, 0.6), (9, 2.05, 0.6), 0.018)
                for x in np.arange(-8.5, 9, 0.6): s.rod(rubber('#303030'), (x, 2.05, 0.6), (x, 1.88, 0.6), 0.008, 4); s.torus(plastic('#d8d8d0'), x, 1.82, 0.6, 0.06, 0.012, 12, 4, axis='x')
                for i, x in enumerate(np.arange(-7, 8, 2.8)): s.pic(f'poster{(i * 2 + (w.x > 0) + 6) % 12}', x, 2.27, 0.5, w=1.2, frame='silver', e=0.3)
    lc_ = 3000 if plane else '#ffd0b0' if dawn else '#d8e8ff'
    for sx in (-1, 1): s.led((sx * 0.8, H - 0.03, -9.5), (sx * 0.8, H - 0.03, 9.5), lc_, 4, 0.12, i=0.01)
    for z in range(-8, 9, 4): s.wash((0, H - 0.15, z), 1.6, 3, (0, -1, 0), lc_, 1.6 if dawn else 3.0)
    for m in ('seat', 'seat2', 'a', 'c'):
        if plane: s.seatmark(m, 'firstseat')
        elif dawn and m.startswith('seat'): s.seatmark(m, 'trainseat')
    if not plane:
        for sx in (-1, 1):
            for z in np.arange(-8.1, 8.2, 0.9):
                if abs(z) > 1.5 or not dawn: s.put('trainseat', sx * 1.58, 0, z, -sx * PI / 2)
        for i, z in enumerate((-7, -3.5, 3.5, 7)): s.cyl(chrome(r=0.2), 1.22 if i % 2 else -1.22, 0, z, 0.02, H, 8)
        with s.at(0, 0, -10): s.monitor(art.term(['NEXT: BALTIMORE', 'BAMA TRANSIT  LOCAL'], '#ffb040', '#100800', (512, 128)), 0, 2.4, 1.2, 0.25, i=0.3)
        s.litter(-1, -9, 1, 9, 10); s.grime(0, floor=('stain', 'dirt'), fn=6)
    else:
        s.rtab(0, 0.15, 0.3, 0.7, Mat('dwood'), gold()); s.put('tumbler', 0.05, 0.7, 0.15); s.put('tumbler', -0.1, 0.7, 0.25)
        for z in (-7.5, -2.2, 2.2, 6.5, 8.5):
            for sx in (-1, 1):
                if s.clear_of_marks(sx * 1.35, z, 1.2): s.put('firstseat', sx * 1.35, 0, z, N_)
        with s.at(0, 0, -10): s.curtain(cloth('#4a2a40', 'velvet'), 0, 1.6, 2.3, 0, 0.1); s.monitor('media3', 1.3, 1.6, 0.6, 0.4)
    if not plane: s.doorat(0, -10, S_, w=1.0, h=2.1, kind='metal', mat=steel('#8a9098'))
    s.doorat(0, 10, N_, w=1.0, h=2.1, kind='metal' if not plane else 'panel', mat=steel('#8a9098') if not plane else Mat('dwood'))
    if plane:
        s.hdri('clear', 1.2, face=(1, 0, 0.2)); s.sun((1, 0.35, 0.2), 5500, 8)
        for sx in (-1, 1): s.strip((sx * 1.6, 1.45, -9), (sx * 1.6, 1.45, 9), '#d0e0ff', 1.5 * LK, d=(-sx, -0.2, 0), key=False)
        s.look(bg='#c8d4e4'); s.floor(far('#d8e0ec', 1.3, 1.0), -1200, -1200, 1200, 1200, -200)
    elif dawn:
        s.daylight('dawn', 1.5, sun=(1, 0.12, -0.2), sc='#ff9050', si=6, tint='#ffc0a0')
        for sx in (-1, 1):
            s.backdrop('bg_dawn2', sx * 420, 25, 0, 900, -sx * PI / 2, 1.6, curve=2.6, fog=1.0)
            s.strip((sx * 1.5, 1.45, -9), (sx * 1.5, 1.45, 9), '#ff9060', 8 * LK, d=(-sx, -0.1, 0))
        s.fx('pass', c='#1c1416', ground='#1a1214', sp=25)
    else:
        s.fx('pass', kind='tunnel', sp=40); s.look(bg='#050505')
    s.probe(0, 1.4, 0, (-Wd, -0.0, -10, Wd, H, 10))
    s.cams(((0.6, 1.6, 6), (-0.3, 1.2, -4)), ((-0.5, 1.5, 2), (1.5, 1.2, -1)))


@world('bazaar')
def bazaar(s):
    R = s.R; s.sound('bazaar', 'istanbul'); s.h = 9; s.hall(5, 0.5); s.vol = (-7, 0, -54, 7, 8, 16); s.volcell = 1.6; s.maxkeys = 64
    s.mood('room', grime=0.35, fog=('#2a1c10', 0.008, 0.7), vol=dict(d=0.008, far=60), rim=['#ffc080', 0.14], grade=dict(bloom=0.08, contrast=1.06))
    Z0, Z1 = -56, 18; st = Mat('ashlar', '#c8b8a0'); pl = Mat('stucco', '#c8b090')
    s.floor(Mat('flag', '#c0b0a0', r=0.45), -7.6, Z0, 7.6, Z1)
    with s.mode(lmk=0.6): s.vault(pl, -5.5, 5.5, Z0, Z1, 5, 4, 20, pointed=True)
    for i in range(12):
        z = 15 - i * 6
        # painted medallions on the vault
        P = vaultprof(5.47, 3.97, 20, True)[6:15]
        G = np.array([[(px, 5 + py, zz) for px, py in P] for zz in (z + 2, z - 2)])
        s.add(art.M('vaultpat', '#d0c0b0'), grid(G, np.stack(np.meshgrid(np.linspace(0, 1, 9), [0, 1]), -1)))
    names = ['LOKUM', 'SAFRAN', 'SOFT', 'KAHVE', 'PARFUM', 'CAY', 'HALI', 'RAM']
    for i, z in enumerate(range(18, -57, -6)):
        s.vaultrib(st, 0, z, 5.5, 4, 5, 0.18, True, True)
        for sx in (-1, 1): s.column(st, sx * 5.5, z, 0.3, 5, kind='square', base=Mat('byz'))
        if z < -50: continue
        s.put('lampcluster', 0, 5.6, z - 3, i, 1.5, nocast=True, lit='p'); s.rod(iron(), (0, 5.6, z - 3), (0, 9, z - 3), 0.012, 4)
        s.lamp(0, 3.6, z - 3, 2600, 12, r=11, rad=0.6)
        if i % 2 == 0:
            j = (i // 2) % 8
            with s.at(R.uniform(-1.5, 1.5), 0, z - 0.3): s.neon(names[j], NEON[j], 0, 6.6, 0.8, i=3, f='tube')
    for sx in (-1, 1):
        ry = -sx * PI / 2
        with s.at(sx * 7.4, 0, 0, ry):
            a, b = sorted((sx * Z0, sx * Z1)); s.wallface(Mat('byz', '#d0c0b0'), a, b, 0, 5.2)
        s.ceil(pl, min(sx * 5.4, sx * 7.5), Z0, max(sx * 5.4, sx * 7.5), Z1, 5.0)
        for i, z in enumerate(range(15, -52, -6)):
            with s.at(sx * 5.5, 0, z, ry):
                s.box(st, -3, 4.5, -0.2, 3, 5.1, 0.2, 0.02)
                for o in (-1, 1): s.ext(st, [(o * 2.7, 4.5), (o * 1.4, 4.5), (o * 2.2, 4.2), (o * 2.6, 3.7), (o * 2.7, 3.2)], 0.36, z=-0.18)
                c = R.choice(['#8a2020', '#a06020', '#205060', '#5a2060']); s.curtain(cloth(c, 'stripe'), 0, 5.2, 0.5, 4.0, -0.25, folds=12, depth=0.03, two=True)
            cafe = sx < 0 and abs(z + 40) < 4
            with s.at(sx * 7.4, 0, z, ry):
                t = (i + (sx > 0)) % 4
                if cafe:
                    s.panel(art.M('iznik'), 0, 1.5, 0.01, 5.6, 3.0); s.sign('KAHVEHANE', 0, 3.6, 0.6, fg='#f0d8a0', bg='#3a1a10', f='serif', e=0.8)
                    s.put('cafeset', -1.2, 0, 1.4); s.put('cafeset', 1.3, 0, 1.4, 0.3)
                elif t == 0:
                    for o in (-1.4, 1.4): s.panel(art.M('spicejars'), o, 2.2, 0.02, 2.8, 2.8)
                    s.put('spices' if i % 2 else 'spices2', 0, 0, 1.1, 0, 1.2)
                elif t == 1:
                    for o in (-1.8, 0, 1.8): s.banner(f'rug{R.randrange(4)}', o, 3.9, 1.6, 2.6, 0.1)
                    s.put('rugpile', -0.3, 0, 1.0, 0, 1.2)
                elif t == 2:
                    for o in (-1.4, 1.4): s.panel(art.M('softs'), o, 2.2, 0.02, 2.8, 2.8)
                    s.counter(-2, 2, 0.7, 1.0, wood('#5a3a24'), Mat('dwood'), z=1.6, rail=False, over=0.04); s.put('crt1', -1, 1.0, 1.2, 0.2); s.put('mon1', 0.8, 1.0, 1.2, -0.2)
                else:
                    for o in (-1.4, 1.4): s.panel(art.M('brassware'), o, 2.2, 0.02, 2.8, 2.8)
                    s.counter(-2, 2, 0.7, 0.9, wood('#5a3a24'), Mat('dwood'), z=1.6, rail=False, over=0.04); s.row(['bpot', 'bvase', 'bpot2', 'vase', 'avase', 'teapot'], -1.9, 1.9, 0.9, 1.25, gap=(0.1, 0.3))
                for j in range(5): s.put(f'mlamp{(i + j) % 4}', -2 + j, 4.4 - R.uniform(0, 0.5), 1.5, 0, 0.9, nocast=True, lit='p', lod=1 if j % 2 else 0)
                s.lamp(0, 3.0, 1.3, 2400, 4, r=6, key=False, rad=0.4)
    for i, b in enumerate(s.L['blocks'][:4]):
        cx, cz, _, _ = centre(b); s.put('spices2' if i % 2 else 'spices', cx, 0, cz, W_ if cx > 0 else E_, 1.15)
    s.cb(st, 2.5, 0, 4, 1.8, 0.5, 1.2, 0.03); s.put('horse', 2.5, 0.5, 4, 0.3, fit=2.0, tint='#c89070')
    for i, z in enumerate(range(9, -50, -12)): s.rug(f'rug{i % 4}', 0, z, 2.4, 3.6, c='#b0a090')
    for z, ry in ((Z0, S_), (Z1, N_)):
        with s.at(0, 0, z, ry):
            s.wallface(Mat('byz', '#d0c0b0'), -8, 8, 0, 10)
            s.archway(st, 0, 3, 2.5, 0.6, 0.5, 0.3); s.quad(lampglow('#c0d0ff', 0.8), (-1.5, 0, 0.02), (3, 0, 0), (0, 4, 0)); s.lamp(0, 2, 2, '#c0d0ff', 5, vol=0.3)
    for z in (6, -18, -40): s.probe(0, 2, z, (-7.4, 0, z - 12, 7.4, 9, z + 12))
    s.cams(((-1.5, 1.8, 11), (1, 3, -15)), ((0, 1.7, -12), (6, 2, -16)), ((1, 1.7, -36), (-6, 2, -41)))


@world('phones')
def phones(s):
    R = s.R; H = 4.0; s.sound('lobby', 'istanbul'); s.density = 10
    s.mood('room', grime=0.15, refl=0, reflK=0.5, rim=['#ffd8a0', 0.1])
    wd = wood('#3a2a1a')
    s.shell(Mat('marble', '#d0c8b8', r=0.15), Mat('plaster', '#b8a888'), Mat('coffer', '#c8c0b0'), h=H, wains=(Mat('dpanels'), 1.1), trimc=wd, skirt='skirt2', crown='crown2')
    s.put('ctable', -2.25, 0, 4.75, E_, 1.1); s.put('teapot', -2.25, 0.54, 4.75); s.put('cup', -2.0, 0.54, 4.9); s.put('cup', -2.5, 0.54, 4.6)
    s.put('armchair', -2.25, 0, 6.2, N_); s.put('armchair', -3.9, 0, 4.75, E_); s.put('sofa3', -5.6, 0, 4.75, E_, 1.2)
    s.rug('rug0', -2.8, 4.6, 4.5, 5)
    # gift shop
    with s.at(3.2, 0, 5, W_):
        s.counter(-2.8, 2.8, 0.8, 1.0, wood('#6a4a30'), Mat('marble', mode='std'), rail=False, over=0.04)
        s.row(['vase', 'bvase', 'bpot', 'avase', 'vase3', 'teapot', 'bvase2'], -2.6, 2.6, 1.0, -0.4, gap=(0.25, 0.6), lod=0, sc=0.9)
    with s.at_wall(6, 5):
        s.shelving(-3, -0.9, 2.6, 0.4, 5, wd, flat='brassware'); s.shelving(0.9, 3, 2.6, 0.4, 5, wd, flat='jewels')
        s.plinth(0, 0.9, 0.8, 0.4, Mat('marble', mode='std')); s.put('statue', 0, 0.4, 0.9, 0, fit=1.5)
        s.sign('ANTIQUES · GIFTS', 0, 3.2, 0.5, fg='#f0d8a0', bg='#2a1a10', f='roman', e=0.8)
        s.put('rugpile', 2.2, 0, 1.3, 0, 0.7)
    for z in (3.5, 6.5): s.put('lampcluster', 4.8, H, z, z, 0.8, nocast=True); s.lamp(4.6, 2.6, z, 2700, 3)
    s.chandelier('chand', 0, 4, H, 2800, 8, 0.3, sc=1.4); s.chandelier('chand2', -3, 0, H, 2800, 5, 0.2); s.chandelier('chand2', 3, 0, H, 2800, 4, 0.2)
    with s.at_wall(-6, 4.75):
        s.pic('art10', 0, 2.4, 1.8, w=2.4, light=2); s.pic('art0', -3.6, 2.3, 1.4); s.pic('art2', 3.6, 2.3, 1.4)
        for o in (-1.9, 1.9): s.sconce(o, 2.3, 2700, 2)
    for (x, z) in ((-5.6, 9.6), (5.6, -1.6), (-5.6, -1.6), (5.6, 9.6)): s.plant(x, z, 1.2, 'potpalm')
    with s.at_wall(4, -2): s.pic('art9', 0, 2.4, 1.6, light=1.5); s.against('console', 0); s.put('candelabra', 0, 0.95, 0.3)
    with s.at_wall(-4, -2): s.panel(art.M('iznik'), 0, 2.4, 0.01, 2.2, 2.2); s.rectframe(gold(), 0, 2.4, 2.2, 2.2, 0.08, 0.05); s.against('gclock', 1.7)
    s.walldoor(0, 10, w=2.4, h=2.8, double=True, mat=wood('#6a4a30'), frame=wd)
    for x in (-3, 3):
        with s.at_wall(x, 10): s.pic('art11' if x < 0 else 'art3', 0, 2.3, 1.4)
    # the rank of phones
    ph = []
    with s.at(-1.8, 0, -7.25, E_):
        s.box(wd, -4.6, 0, 0, 4.6, 2.6, 0.04, 0.01, skip='z')
        for i in range(10):
            x = -4.05 + i * 0.9
            s.box(Mat('marble', '#d8d0c0', mode='std'), x - 0.38, 0.9, 0.04, x + 0.38, 2.2, 0.06, 0)
            s.put('wallphone', x, 1.5, 0.06, 0, 1.0); s.box(wd, x - 0.35, 1.0, 0.04, x + 0.35, 1.04, 0.35, 0.01)
            s.box(wd, x + 0.43, 0.8, 0.04, x + 0.47, 2.3, 0.45, 0.01)
            s.ball(lampglow('#ffe0a0', 3), x, 2.35, 0.1, 0.05, 8)
            ph.append([round(float(q), 2) for q in s.w(x, 1.9, 0.3)])
        s.box(wd, -4.52, 0.8, 0.04, -4.48, 2.3, 0.45, 0.01); s.box(wd, -4.6, 2.5, 0, 4.6, 2.65, 0.5, 0.02)
    s['spots']['phones'] = sorted(ph, key=lambda p: -p[2])
    s['call'] = dict(at=[-0.8, -8.4], yaw=-2.85, cam=[-0.55, -9.9], leave=0)
    with s.at_wall(1.5, -8):
        for x in (-3.5, 0, 3.5): s.pic(f'art{int(x + 4) * 3 % 12}', x, 2.2, 1.1); s.sconce(x + 1.6, 2.2, 2700, 1.5)
    s.put('vending', 0, 0, -13.9, 0, light=0.8, lc='#ff8060')
    for z in (-4, -8, -12): s.downlight(0, H, z, 3200, 6, 90)
    s.probe(0, 1.6, 4, (-6.3, 0, -2.3, 6.3, H, 10.3)); s.probe(0, 1.6, -8, (-1.8, 0, -14.3, 1.8, H, -2.3))
    s.cams(((1.5, 1.8, 9.5), (-0.5, 1.5, -6)), ((1.2, 1.6, -3), (-1.6, 1.5, -9)), ((2, 1.7, 0), (-4, 1.2, 6)))
