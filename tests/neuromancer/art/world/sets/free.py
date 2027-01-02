# Gardens and Freeside: the clinic courtyard, Topkapı, Rue Jules Verne, the roof meadow, Vingtième Siècle and the cells.
from tk import *


def mosque(s, x, z, k=1.0, c='#1c2030'):
    m = far(c, 1.0)
    with s.at(x, 0, z, sc=k):
        s.cb(m, 0, -10, 0, 50, 30, 50, 0); s.cyl(m, 0, 20, 0, 16, 6, 20); s.add(m, sphere(15, 20, 10, 0.8, t0=0), T(0, 26, 0))
        for sx in (-1, 1):
            s.add(m, sphere(10, 14, 8, 0.8, t0=0), T(sx * 16, 20, 0))
            for sz in (-1, 1):
                px, pz = sx * 30, sz * 30; s.cyl(m, px, -10, pz, 1.8, 62, 10, r2=1.4); s.cyl(m, px, 52, pz, 1.6, 12, 10, r2=0.05)
                for y in (30, 42): s.cyl(m, px, y, pz, 2.6, 1.5, 10); s.cyl(glow('#ffc080', 1.2, z=1.0), px, y + 1.5, pz, 2.5, 0.5, 10, caps='')
        for i in range(12):
            a = i * TAU / 12; s.cb(glow('#ffc080', 1.0, z=1.0), math.cos(a) * 16.1, 21.5, math.sin(a) * 16.1, 1.5, 3, 1.5, 0)


@world('garden')
def garden(s):
    R = s.R; tk = s.v == 'topkapi'; s.sound('wind' if tk else 'garden', 'istanbul' if tk else 'calm'); s['open'] = False
    s['camAreas'] = [[-13, -17, 13, 13]]
    s.outdoor(7, (-14, 0, -18, 14, 6, 14), 0.4, 1.5)
    pond = (-3.9, -3.9, 3.9, 0.9)
    if tk:
        s.hdri('dawn', 0.7, face=(-0.4, 0, -1), sun=False, tint='#a8b4e0', sat=0.6, showk=0.45)
        s.sun((-0.5, 0.5, -0.6), '#a0b0e0', 0.5)
        s.mood('night', env='dusk', fog=('#2a3044', 0.012, 1.0), skyFog=0.7, rim=['#a0b8ff', 0.18], vol=dict(d=0.012, far=60), refl=-0.1, reflK=0.8,
               grade=dict(sat=0.75, bloom=0.08, gain=[0.95, 1, 1.1], streak=0.1))
        s.xk = 0.6
        g = Mat('grass2', '#5a6a60')
        s.floorcut(g, -17, -21, 17, 17, [pond])
        with s.mode(lmk=0.1): s.floorcut(g, -80, -80, 80, 80, [(-17, -21, 17, 17)], -0.01)
        gr = Mat('gravel', '#8a8a90'); s.floor(gr, -1.2, 1.2, 1.2, 16, 0.012); s.floor(gr, -1.2, -20, 1.2, -4.2, 0.012)
        st = Mat('byz', '#b0b0b8')
        for (x, z, ry, L_) in ((0, -20, S_, 32), (0, 16, N_, 32), (-16, -2, E_, 36), (16, -2, W_, 36)):
            with s.at(x, 0, z, ry):
                s.box(st, -L_ / 2 - 1, 0, -1, L_ / 2 + 1, 4.5, 0, 0, skip='y')
                for i in range(int(L_ / 2)): s.cb(st, -L_ / 2 + 1 + i * 2, 4.5, -0.3, 1.1, 0.9, 0.6, 0.03)
                for i in range(int(L_ / 6)): s.cb(Mat('ashlar', '#a0a0a8'), -L_ / 2 + 3 + i * 6, 0, 0.2, 0.7, 4.2, 0.4, 0.03)
                for i in range(3): s.put('ivy', R.uniform(-L_ / 2 + 3, L_ / 2 - 3), 0, 0, 0, 1.2)
        with s.at(0, 0, -20):
            s.archway(Mat('ashlar', '#b0b0b8'), 0, 3.0, 2.6, 1.0, 0.8, 0.5); s.put('bigdoor', 0, 0, 0.05, 0, 1.4)
        mosque(s, 30, -130, 1.3); mosque(s, -90, -150, 1.0, '#242838')
        m = far('#1c2030'); s.cyl(m, -50, 0, -80, 6, 40, 12); s.cyl(m, -50, 40, -80, 7, 15, 12, r2=0.01); s.cyl(glow('#ffc080', 1.0, z=1.0), -50, 36, -80, 6.1, 2, 12, caps='')
        for b in s.L['blocks'][1:4]: s.put('baretree', b[0], 0, b[1], b[0], 1.25)
        s.trees(['baretree', 'baretree2', 'cypress', 'cypress'], -15, -19.5, 15, -16.8, 8, (0.9, 1.3), gap=3)
        s.trees(['baretree', 'cypress'], -15, 12.8, 15, 15.5, 8, (0.9, 1.3), gap=3)
        for sx in (-1, 1): s.trees(['baretree2', 'cypress', 'baretree'], min(sx * 12.8, sx * 15.5), -15, max(sx * 12.8, sx * 15.5), 12, 7, (0.9, 1.3), gap=3)
        s.put('deer', -8, 0, -10, 0.8, 1.1); s.put('deer', -10.2, 0, -7.2, 2.0, 0.95)
        s.grass(-13, -17, 13, 13, 260, ('lawn', 'lawn', 'dunepatch'), (0.6, 1.1), ok=lambda x, z: abs(x) > 1.4 and not (abs(x) < 4.4 and -4.4 < z < 1.4))
        for (x, z) in ((-2, 8), (2, -8), (-5.5, -5.5), (6, 3)):
            s.put('streetlamp', x, 0, z, 0, 0.9, light=0.6); s.halo((x, 3.5, z), '#ffb060', 1.6, 0.6)
        s.put('parkbench', 5.2, 0, -1.5, W_); s.litter(-10, -14, 10, 10, 60, kinds=('leaf',))
        s.basin(*pond, depth=0.7, bed=Mat('pebbles', '#707070'), rim=Mat('ashlar', '#a0a0a8'), c='#0a1418', clear=0.4, wave=0.1, scale=1.5, lip=0.3, up=0.25)
        s.fx('fish', p=(0, -0.3, -1.5), r=[2.8, 1.3], i=0.25)
    else:
        s.hdri('clear', 1.0, face=(0.6, 0, 0.4), showk=0.7); s.sun((0.6, 0.8, 0.4), '#fff0dc', 5.0); s.xk = 1.3
        s.mood('day', fog=('#c0d0e0', 0.004, 0.8), skyFog=0.5, refl=-0.1, reflK=0.8, grime=0.1, wear=0.2, grade=dict(contrast=1.06, sat=1.05))
        s.floorcut(Mat('raked2', '#34343a'), -14, -18, 14, 14, [pond])
        white = Mat('rock', '#e0dcd4')
        for b in s.L['blocks'][1:]:
            x, z, r = b
            s.rock(x, z, r * 1.2, 0.0, white, 1.15, 0.75, n=32); s.rock(x + 0.95, z + 0.6, 0.5, 0, white, 0.7); s.rock(x - 0.8, z + 0.8, 0.3, 0, white, 0.6, n=12)
            s.add(Mat('moss'), disc(r * 1.25, 24), T(x, 0.01, z))
            # raked rings
            m = lathe([(r * 1.25 + 1.6 - i * 0.0625, 0.012 + 0.018 * (0.5 + 0.5 * math.cos(i / 2 * PI))) for i in range(26)], 48, angle=80)
            s.add(Mat('gravel', '#3a3a40', sc=0.5), m, T(x, 0, z), lit='vl')
        for z in list(np.arange(12, 2, -1.1)) + list(np.arange(-5, -16, -1.1)):
            a = np.linspace(0, TAU, 10, endpoint=False); rr = 0.45 * (1 + 0.12 * np.sin(a * 3 + z))
            s.slab(Mat('concrete', '#b8b8b4'), np.c_[math.sin(z) * 0.3 + np.cos(a) * rr, z + np.sin(a) * rr * 0.85], 0.05, bev=0.015)
        wd = wood('#5a4030'); pl = Mat('plaster', '#e0dcd4')
        for (x, z, ry, L_, gate) in ((0, -17, S_, 26, 1), (0, 13, N_, 26, 0), (-13, -2, E_, 30, 0), (13, -2, W_, 30, 0)):
            with s.at(x, 0, z, ry):
                s.box(pl, -L_ / 2 - 0.5, 0, -0.4, L_ / 2 + 0.5, 4, 0, 0, skip='y')
                n = round(L_ / 3); bw = L_ / n
                s.box(wd, -L_ / 2, 0, 0, L_ / 2, 0.3, 0.12, 0.01, skip='z'); s.box(wd, -L_ / 2, 3.0, 0, L_ / 2, 3.2, 0.14, 0.01, skip='z')
                for i in range(n + 1): s.cb(wd, -L_ / 2 + i * bw, 0, 0.08, 0.2, 4, 0.16, 0.01)
                for i in range(n):
                    cx = -L_ / 2 + (i + 0.5) * bw
                    if gate and abs(cx) < 2: continue
                    for o in (-1, 1): s.panel(art.M('shoji', e=0.08), cx + o * bw / 4.2, 1.65, 0.02, bw / 2.2 - 0.05, 2.7)
                # eaves
                q = quad((-L_ / 2 - 1, 3.7, 1.8), (L_ + 2, 0, 0), (0, 1.0, -3.5)); s.add(Mat('roof', '#808088'), q); s.add(Mat('hinoki', '#a08870'), q.flip().xf(T(0, -0.12, 0)))
                s.box(wd, -L_ / 2, 3.55, 1.7, L_ / 2, 3.72, 1.82, 0.01)
                for i in range(int(L_ / 0.6)): s.beam(wd, (-L_ / 2 + i * 0.6, 3.52, 1.75), (-L_ / 2 + i * 0.6, 4.03, 0), 0.07, 0.1, 0)
                if gate:
                    s.box(wd, -1.6, 0, 0, 1.6, 3.0, 0.2, 0.02); s.quad(lampglow('#f4f8ff', 1.6), (-1.2, 0.05, 0.21), (2.4, 0, 0), (0, 2.7, 0)); s.box(chrome(r=0.3), -0.02, 0, 0.2, 0.02, 2.75, 0.23, 0)
                    s.wash((0, 1.4, 0.6), 2.4, 2.6, (0, 0, 1), '#e8f0ff', 4)
        for (x, z) in ((-11.5, -15.5), (-9, -16), (11.5, -15.5), (11.8, -4), (-11.8, 0), (11.5, 11.5), (-11.5, 11.5), (8, -16), (-12, -8), (12, 3)): s.put('bamboo', x, 0, z, R.uniform(0, 6), 1.2)
        s.put('mapletree', -10.5, 0, -13.5, 1, 0.9); s.put('jpine', 10.5, 0, -12.5, 2, 1.0); s.put('toro', -5.2, 0, -4.6, 0.5, light=0); s.put('toro', 5.0, 0, -4.8, 0.2, light=0)
        for i in range(16):
            a = i / 16 * TAU; s.put(R.choice(['tree', 'tree2', 'pine']), math.cos(a) * 22, 0, -2 + math.sin(a) * 25, a, 1.4, lit='p')
        with s.mode(lmk=0.1): s.floorcut(Mat('grass'), -80, -80, 80, 80, [(-14, -18, 14, 14)], -0.02)
        s.put('crab', 5, 0, 1, W_, 0.9, tag='@crab', dyn=True, tint='#d8a070')
        s.basin(*pond, depth=0.7, bed=caustic(Mat('pebbles', '#a0a0a0'), 0.6), rim=Mat('concrete', '#b0b0ac'), c='#10302e', clear=0.65, wave=0.1, scale=1.5, lip=0.3, up=0.25)
        s.fx('fish', p=(0, -0.3, -1.5), r=[2.8, 1.3], i=0.9)
        for _ in range(9): s.add(Mat('plain', '#3a6a2a', 0.4), disc(R.uniform(0.15, 0.3), 12), T(R.uniform(-3.5, 3.5), -0.09, R.choice([R.uniform(-3.7, -3.2), R.uniform(0.2, 0.7)])))
    s.probe(0, 2, -1.5)
    s.cams(((5, 2.2, 10), (-1, 1, -4)), ((-2, 1.7, -5), (-8, 1.5, -10)) if tk else ((2, 1.7, 6), (7, 1.0, -8)))


# ------------------------------------------------------------------ Rue Jules Verne
def riviera(s, x, z, ry, w, h, i, lit, name=None, nc='#ff60a0', room=None, near=True, kind='shop'):
    """A Mediterranean frontage: arched shopfront, shuttered windows, iron balconies."""
    R = s.R; c = ['#ece6da', '#e8d8bc', '#f0ece4', '#e6ccb0', '#e8d0c0'][i % 5]; mat = Mat('stucco', c); trimm = Mat('travertine', '#f0e8dc')
    awn = ['#b03a30', '#2a5a8a', '#3a7a4a', '#c08a30'][i % 4]; shut = paint(['#3a6a8a', '#4a7a5a', '#8a5a3a', '#6a8aa0'][i % 4], 0.6)
    with s.at(x, 0, z, ry):
        with s.mode(lmk=0.2):
            s.box(mat, -w / 2, 0, -10, w / 2, h, -0.4, 0, skip='yZz')
            q = quad((-w / 2 - 0.2, h + 0.3, 0.5), (w + 0.4, 0, 0), (0, 2.2, -5.5)); s.add(Mat('croof'), q)
            s.box(mat, -w / 2, h, -5, w / 2, h + 2.1, -0.5, 0, skip='yZ')
        s.trim(trimm, 'crown2', -w / 2, w / 2, h + 0.3, k=1.6); s.box(trimm, -w / 2, h - 0.2, -0.4, w / 2, h + 0.3, 0.05, 0)
        gh = 4.6; iw = w - 1.6
        if kind == 'shop':
            s.wallface(trimm, -w / 2, w / 2, 0, gh, [(0, 0, iw, 3.1)], 0.4)
            s.shopfront(0, iw, room or R.choice(['boutique', 'coffee', 'furs', 'flowers', 'sweets', 'lounge', 'bookshop', 'bar']), '#ffd8a8', 1.6, 3.1, frame=iron('#2a2420'), light=4 * lit if near else 0, recess=0.4)
            for sx in (-1, 1): s.ext(trimm, [(sx * iw / 2, 3.1), (sx * (iw / 2 - 0.9), 3.1), (sx * (iw / 2 - 0.3), 2.85), (sx * iw / 2, 2.2)], 0.4, z=-0.4)
            s.awning(0, 3.25, iw, 1.5, 0.6, awn, i % 2 == 0)
        elif kind == 'door':
            s.wallface(trimm, -w / 2, w / 2, 0, gh, [(0, 0, 2.2, 3.0)], 0.6)
            s.panel(winmat(nc, 1.8, room or 'bar', 1.0, R.random()), 0, 1.5, -0.58, 2.2, 3.0); s.rectframe(brass(), 0, 1.5, 2.08, 2.94, 0.06, 0.08, -0.58, bottom=False)
            s.archway(trimm, 0, 2.2, 2.2, 0.3, 0.35, 0.15)
            if near: s.lamp(0, 2.2, 0.8, nc, 5 * lit, r=8)
            for sx in (-1, 1): s.sconce(sx * 1.9, 2.4, 2600, 1.5 * lit if near else 0, 'globe'); s.put('potpalm', sx * 2.6, 0, 0.5, sx, 1.0)
        elif kind == 'stairs':
            s.wallface(trimm, -w / 2, w / 2, 0, gh, [(0, 0, 4, 3.2)], 0.4)
            s.archway(trimm, 0, 4, 1.6, 0.4, 0.4, 0.2)
            s.wallq(trimm, -2, -7, -2, -0.4, 0, 3.2); s.wallq(trimm, 2, -0.4, 2, -7, 0, 3.2); s.ceil(trimm, -2, -7, 2, -0.4, 3.2)
            s.floor(Mat('marble'), -2, -7, 2, -0.4, 0.012)
            for sx in (-1, 1): s.railing(brass(), [(sx * 1.8, -0.6), (sx * 1.8, -6.5)], 1.0, gap=2)
            s.panel(winmat('#ffc890', 1.5, 'lounge', 1.0, 0.3), 0, 1.6, -6.95, 4, 3.2)
            s.lamp(0, 2.6, -3, '#ffc080', 4 * max(lit, 0.3))
        s.trim(trimm, 'rail', -w / 2, w / 2, gh, k=3)
        if name:
            s.box(paint('#1c2a38', 0.4), -min(w - 1, 6) / 2, 3.55, 0, min(w - 1, 6) / 2, 4.35, 0.08, 0.01)
            s.neon(name, nc, 0, 3.95, 0.62, z=0.08, i=4 * lit if near else 0, maxw=min(w - 1.2, 5.8), f='serif', plate=False, e=2.5)
        n = max(1, int(w / 2.8)); bw = w / n; fl = max(1, int((h - gh) / 3.4))
        hs = [(-w / 2 + (a + 0.5) * bw, gh + b * 3.4 + 0.5, 1.2, 2.2) for b in range(fl) for a in range(n)]
        with s.mode(lmk=0.6): s.wallface(mat, -w / 2, w / 2, gh, h, hs, 0.25 if near else 0)
        for (cx, y, ww, hh) in hs:
            o = R.randrange(60); zz = -0.23 if near else 0.02
            s.panel(winmat('#ffd090', 1.3 * R.uniform(0.6, 1.2), None, 0.6, R.random()), cx, y + hh / 2, zz, ww, hh, 0, (o, o, o + 1, o + 1))
            if near:
                fr = paint('#f0ece4', 0.5); s.box(fr, cx - 0.03, y, zz, cx + 0.03, y + hh, zz + 0.05, 0); s.box(fr, cx - ww / 2, y + 1.5, zz, cx + ww / 2, y + 1.55, zz + 0.05, 0)
                s.box(trimm, cx - 0.75, y + hh, 0, cx + 0.75, y + hh + 0.15, 0.1, 0); s.box(trimm, cx - 0.75, y - 0.1, -0.2, cx + 0.75, y, 0.12, 0)
            for sx in (-1, 1): s.box(shut, cx + sx * 0.62, y, 0, cx + sx * 1.15, y + hh, 0.05, 0, skip='z')
        for b in range(fl):
            y = gh + b * 3.4 + 0.5
            if (i + b) % 2 == 0 and b < 3:
                s.box(trimm, -w / 2 + 0.5, y - 0.15, 0, w / 2 - 0.5, y, 1.0, 0.02 if near else 0, skip='z')
                s.quad(Mat('bars', '#202020'), (-w / 2 + 0.5, y, 0.97), (w - 1, 0, 0), (0, 1.0, 0)); s.box(iron(), -w / 2 + 0.5, y + 0.98, 0.94, w / 2 - 0.5, y + 1.04, 1.0, 0)
                if near:
                    for px in np.arange(-w / 2 + 1.2, w / 2 - 1, 1.8): s.put(R.choice(['bougain', 'bush3', 'bush']), px, y + 0.6, 1.0, px, 0.55, lit='p', nocast=True, lod=1)
        if near and i % 3 == 1: s.put('ivy', -w / 2 + 0.8, 4.6, 0, 0, 1.3, tint='#ff90d0' if i % 2 else None)


@world('freeside', share={'night': ''})
def freeside(s):
    R = s.R; night = s.v == 'night'; lit = 1.0 if night else 0.05
    s.sound('nightlife' if night else 'resort', 'tense' if night else 'free')
    s.outdoor(4, (-9, 0, -74, 9, 8, 18), 0.6, 2.0)
    if night:
        s.spindle(True, i=0.2); s.sun((0.3, 1, 0.2), '#8090ff', 0.25)
        s.mood('night', wet=0.4, refl=0, reflK=0.6, fog=('#10142a', 0.006, 1.0), rim=['#8090ff', 0.18], facade=[0.5, 0.5, 0.6, 1], grime=0.1, wear=0.3, vol=dict(d=0.008))
        s['crowd'] = 20
    else:
        s.spindle(i=1.0, sun=(0.45, 1, 0.3), si=5.0, k=1.0, haze=0.8); s.xk = 1.35
        s.mood('day', fog=('#b8d0e4', 0.0025, 0.9), emit=0.5, rooms=0.7, facade=[0.9, 0.85, 0.8, 1], grime=0.1, wear=0.3, grade=dict(sat=1.1, contrast=1.06), vol=dict(d=0.003))
    s.floor(Mat('cobble2', '#e8e0d4'), -10, -130, 10, 40)
    for sx in (-1, 1): s.floor(Mat('travertine', '#e0d8cc'), min(sx * 5, sx * 9), -130, max(sx * 5, sx * 9), 40, 0.01)
    named = {(-1, 4): ('BEAUTIFUL GIRL', '#ff70b0', 'coffee', 'shop'), (1, -6): ('FOURRURES', '#ffd080', 'furs', 'shop'), (-1, -20): ('PRESSE', '#60c0ff', 'bookshop', 'shop'),
             (1, -40): ('EMERGENCY', '#30ffb0', 'bar', 'door'), (-1, -34): ('PARADISE', '#ff40a0', 'club', 'door'), (1, -58): ('DESIDERATA', '#ffc040', None, 'stairs'), (-1, -62): ('INTERCONTINENTAL', '#a0c0ff', 'lounge', 'door')}
    other = [('HI-LO', 'bar'), ('LE MONDE', 'lounge'), ('CRICKETEER', 'bar'), ('SHOZOKU SMITH', 'boutique'), ('CAFÉ', 'coffee'), ('BIJOUX', 'boutique'), ('GALERIE', 'lounge'), ('TABAC', 'deli')]
    i = 0
    for sd in (-1, 1):
        marks = [(k[1], 14 if v[0] == 'INTERCONTINENTAL' else 6 if v[0] == 'EMERGENCY' else 9) for k, v in named.items() if k[0] == sd]
        for cz, w, m in lots(R, 32, -124, marks, 8, 11):
            i += 1; near = -76 < cz < 20; x = sd * 8.2; ry = W_ if sd > 0 else E_
            if m:
                nm, nc, room, kind = named[(sd, m[0])]
                riviera(s, x, cz, ry, w, 30 if nm == 'INTERCONTINENTAL' else R.uniform(9, 13), i, lit, nm, nc, room, near, kind)
                if nm == 'INTERCONTINENTAL':
                    with s.at(x, 0, cz, ry):
                        s.box(brass(), -3, 3.3, 0, 3, 3.5, 2.2, 0.02); s.ceil(lampglow('#ffe0b0', 2), -2.8, 0.2, 2.8, 2.0, 3.29); s.floor(cloth('#7a1a20', 'carpet'), -1.2, 0, 1.2, 3, 0.02)
                        for o in (-2.8, 2.8): s.cyl(brass(), o, 0, 2.0, 0.06, 3.3, 10)
                        s.wash((0, 3.1, 1.1), 5, 1.5, (0, -1, 0), 3000, 8 * lit)
            else:
                oi = i % 8; nm, room = other[oi]
                riviera(s, x, cz, ry, w, R.uniform(8.5, 15), i, lit, nm if i % 2 else None, NEON[oi], room, near)
                if i % 2 == 0 and near:
                    for o in (-1.8, 1.8):
                        cx = sd * 7.3; s.put('cafetable', cx, 0, cz + o, 0, 0.8); s.put('cafechair', cx, 0, cz + o - 0.65, 0.2); s.put('cafechair', cx, 0, cz + o + 0.65, PI - 0.2)
                        s.put('cup', cx, 0.6, cz + o)
    riviera(s, 0, 32, N_, 20, 14, 3, lit, near=False)
    for b in s.L['blocks']:
        if len(b) == 3:
            s.fountain(b[0], b[1], 1.5); s.put('statue', b[0], 2.0, b[1], 0.3, fit=1.3, tint='#f0f0f0'); s.steam(b[0], 1.5, b[1])
            s.lamp(b[0], 0.8, b[1] + 0.8, '#60c0ff', 5 * lit, r=9); continue
        cx, cz, _, _ = centre(b)
        s.box(Mat('travertine'), b[0], 0, b[1], b[2], 0.6, b[3], 0.03); s.floor(Mat('soil'), b[0] + 0.08, b[1] + 0.08, b[2] - 0.08, b[3] - 0.08, 0.61)
        s.put('palm' if cz < -20 else 'tree3', cx, 0.6, cz, cz, 0.8); s.put('fern2', cx, 0.6, cz - 0.6); s.put('bush3', cx, 0.6, cz + 0.6, 0, 0.6)
    s.put('parkbench', -5.15, 0, -11, E_)
    s.put('crab2', -3.2, 0, -0.5, 2.0, 1.0)
    with s.at(-8.2, 0, -20, E_):
        for o in (-3.2, 3.2):
            s.cb(enamel('#1e4a34'), o, 0, 0.4, 1.0, 1.9, 0.4, 0.02)
            for j in range(3):
                for q in range(2): s.panel(art.M(f'star{(j * 2 + q + (o > 0) * 3) % 6}', e=0.2), o - 0.23 + q * 0.46, 0.5 + j * 0.55, 0.605, 0.4, 0.52)
    for z in range(10, -110, -12):
        for sd in (-1, 1):
            zz = z + (5 if sd > 0 else 0)
            if any(len(b) == 4 and b[0] - 2 < sd * 6.6 < b[2] + 2 and b[1] - 1 < zz < b[3] + 1 for b in s.L['blocks']) or (sd > 0 and abs(zz + 40) < 2) or (sd < 0 and abs(zz + 62) < 4): zz += 4
            s.put('streetlamp', sd * 6.6, 0, zz, 0, 1.0, light=lit * 1.2 if zz > -80 else 0)
            if night and zz > -80: s.halo((sd * 6.6, 3.9, zz), '#ffc080', 1.8, 0.5)
    for z in (-14, -44, -68): s.stringlights((-8, 6.5, z), (8, 6.5, z - 6), 24, 1.0, 2400, 4 * lit, 6)
    # terraces climbing at the end of the avenue
    f = lambda x, z: np.clip(-z - 125, 0, None) * 0.22 + np.clip(np.abs(x) - 30, 0, None) * 0.15 + (noise2(x * 0.02, z * 0.02) - 0.5) * 8 * np.clip((-z - 125) / 30, 0, 1) - 0.3
    s.terrain(Mat('aerial'), -400, -500, 400, 100, f, 40, 40, lmk=0.05)
    s.trees(['villa'], -120, -330, 120, -135, 40, (1.0, 1.8), f=f, gap=14, lit='p', nocast=True)
    s.trees(['fartree', 'cypress'], -100, -300, 100, -128, 70, (1.2, 2.2), f=f, gap=6, lit='p', nocast=True)
    s.trees(['casino', 'casino2'], -150, -420, 150, -250, 6, (1, 1.6), f=f, gap=40, nocast=True)
    s.gliders(3, 0, 40, -80, 40)
    for z in (5, -25, -55): s.probe(0, 2, z, (-8.5, 0, z - 15, 8.5, 16, z + 15))
    s.cams(((3, 2, 13), (-1, 6, -25)), ((2, 1.8, -30), (7, 3, -42)), ((3, 1.8, -52), (-7, 5, -63)))


@world('meadow')
def meadow(s):
    R = s.R; s.sound('resort', 'free'); s['open'] = True
    s.outdoor(6, (-16, 0, -58, 16, 6, 16), 0.5, 2.0)
    s.spindle(i=1.0, sun=(0.5, 1, 0.35), si=5.5, k=1.0, haze=0.8); s.xk = 1.35
    s.mood('day', fog=('#b8d0e4', 0.0022, 0.9), refl=-0.1, reflK=0.7, grime=0.1, wear=0.3, emit=0.6, grade=dict(sat=1.0, contrast=1.08), vol=dict(d=0.002, far=100))
    g = Mat('grass'); side = Mat('rock', '#b8a890', sc=2.5)
    deck = (2.5, -3.5, 12, 7.5); pool = (4, -2, 8, 6)
    s.mesa(-16, -14.5, 16, 30, 80, g, side, [deck], 1)
    s.mesa(-12, -75, 12, -39.5, 80, g, side, (), 2, col=lawn())
    s.floorcut(Mat('travertine'), *deck, [pool])
    s.basin(*pool, depth=1.4, bed=caustic(Mat('pooltile', '#50c8e0', e=0.15), 0.8, 0.3), rim=Mat('marble', mode='std'), c='#10a0c0', clear=0.7, wave=0.15, scale=2.0, e=0.05)
    for z in (-1, 1.2, 3.4, 5.6): s.put('lounger', 10.4, 0, z, W_)
    s.put('parasol', 11.3, 0, 2.3, 0, 1.1, tint='#f0e0c0'); s.put('cafetable', 10.6, 0, 2.3, 0, 0.6); s.put('tumbler', 10.6, 0.45, 2.3)
    for o in (-0.25, 0.25): s.pipe(chrome(r=0.2), [(7.7, -1, -1 + o), (7.7, 0.8, -1 + o), (8.4, 0.8, -1 + o), (8.4, 0, -1 + o)], 0.025, 0.2)
    # breakfast
    s.put('irontable', -7, 0, -6, 0, 1.1); s.put('breakfast', -7, 0.825, -6); s.put('parasol', -7, 0, -6, 0, 1.15)
    for m in ('table2', 'table3', 'table4'): s.seatmark(m, 'cafechair', 0.15)
    for i, b in enumerate(s.L['blocks'][2:]):
        s.put(['tree', 'tree3', 'blossomtree', 'tree2', 'tree', 'tree3'][i], b[0], 0, b[1], i * 1.3, [1.0, 1.1, 1.2, 0.9, 1.1, 1.1][i])
        for j in range(3): a = j * 2.1 + i; s.put('fern2', b[0] + math.cos(a) * 0.9, 0, b[1] + math.sin(a) * 0.9, a, 0.8, lod=1)
    s.trees(['tree', 'tree2', 'tree3', 'cypress'], -15, 16, 15, 29, 12, (0.9, 1.3), gap=4)
    s.trees(['tree', 'tree2', 'cypress'], -11, -74, 11, -58, 10, (0.9, 1.3), gap=4)
    s.trees(['bush', 'bush2', 'bush3', 'bougain'], -15.5, 14.5, 15.5, 16.5, 14, (0.8, 1.4), gap=1.5)
    for sx in (-1, 1):
        s.trees(['bush', 'bush3', 'bougain'], min(sx * 14.3, sx * 15.5), -13, max(sx * 14.3, sx * 15.5), 14, 12, (0.7, 1.2), gap=1.5)
        s.trees(['bush', 'bush2', 'bush3'], min(sx * 10.3, sx * 11.5), -57, max(sx * 10.3, sx * 11.5), -41, 8, (0.7, 1.2), gap=1.5)
    ok = lambda x, z: not (1.5 < x < 13 and -4.5 < z < 8.5) and math.hypot(x + 7, z + 6) > 2.4 and abs(x - math.sin(z * 0.3) * 0.5) > 1.5
    s.grass(-15.5, -14, 15.5, 15, 520, ('lawn', 'lawn', 'lawn', 'lawn', 'lawn2'), (0.8, 1.3), ok=ok); s.grass(-11.5, -58, 11.5, -40, 300, ('lawn', 'lawn', 'lawn2'), (0.8, 1.3))
    # stepping path to the bridge
    for z in np.arange(13, -14, -1.0):
        a = np.linspace(0, TAU, 14, endpoint=False); rr = 0.45 * (1 + 0.12 * np.sin(a * 3 + z * 2) + 0.06 * np.sin(a * 5 + z)); s.poly(Mat('flag', '#b0a898'), np.c_[math.sin(z * 0.3) * 0.5 + np.cos(a) * rr * 1.2, z + np.sin(a) * rr * 0.75], 0.015, lit='vl')
    # iron bridge
    ir = enamel('#24382e')
    s.box(Mat('planks', '#c0b0a0'), -2.2, -0.25, -39.8, 2.2, 0, -14.2, 0.01)
    for sx in (-2.25, 2.25):
        s.railing(ir, [(sx, -14.5), (sx, -39.5)], 1.1, gap=2.5, r=0.03, bars=0.25, mid=0)
        s.ibeam((sx, -0.45, -14.5), (sx, -0.45, -39.5), 0.5, ir)
        up = [(sx, math.sin(t * PI) * 5, -14.5 - t * 25) for t in np.linspace(0, 1, 21)]; lo = [(sx, -math.sin(t * PI) * 6 - 0.4, -14.5 - t * 25) for t in np.linspace(0, 1, 21)]
        s.sweep(ir, rrect(0.3, 0.4, 0.05, 1), up, closed=True); s.sweep(ir, rrect(0.35, 0.5, 0.05, 1), lo, closed=True)
        for j in range(1, 20):
            s.rod(ir, (sx, 0, up[j][2]), up[j], 0.03, 6, caps=False); s.rod(ir, (sx, -0.6, up[j][2]), lo[j], 0.06, 6, caps=False)
            if j % 2 and j < 19: s.rod(ir, lo[j], (sx, -0.6, lo[j + 1][2]), 0.04, 4, caps=False)
        for z in (-14.5, -39.5): s.cb(Mat('travertine'), sx * 1.1, -1, z, 0.7, 2.4, 0.7, 0.03); s.put('streetlamp', sx * 1.1, 1.4, z, 0, 0.5, light=0)
    for j in range(6, 15, 2):
        t = j / 20; s.rod(ir, (-2.25, math.sin(t * PI) * 5, -14.5 - t * 25), (2.25, math.sin(t * PI) * 5, -14.5 - t * 25), 0.06, 6)
    for (x0, x1, z) in ((-16, -2.5, -14.4), (2.5, 16, -14.4), (-12, -2.5, -39.6), (2.5, 12, -39.6)): s.railing(ir, [(x0, z), (x1, z)], 1.0, gap=2, bars=0.3, mid=0)
    # Desiderata far below
    Y = -70
    f = lambda x, z: Y + np.maximum(0, noise2(x * 0.006, z * 0.006, 5) - 0.45) * 60 * np.clip((np.abs(z + 27) - 15) / 40, 0, 1) - 6 * np.exp(-((x + 150) ** 2 + (z + 200) ** 2) / 6000)
    s.terrain(Mat('aerial'), -700, -700, 700, 500, f, 56, 48, lmk=0.04, col=lawn((0.7, 0.8, 0.7), (1.1, 1.05, 0.95), 0.01))
    s.add(water('#1a6a90', 0.3, 0.3), disc(75, 32), T(-150, Y - 1.5, -200), lit='vl')
    with s.mode(lmk=0.1): s.floor(Mat('travertine', sc=4), -700, -32, 700, -22, Y + 0.3)
    free_ = lambda x, z: not (abs(x) < 30 and -90 < z < 45) and abs(z + 27) > 14 and math.hypot(x + 150, z + 200) > 95
    s.trees(['villa'], -300, -350, 300, 150, 90, (1.0, 1.8), f=f, ok=free_, gap=16, lit='p', nocast=True)
    s.trees(['fartree'], -250, -300, 250, 120, 160, (1.3, 2.2), f=f, ok=free_, gap=8, nocast=True)
    s.trees(['casino', 'casino2', 'casino3'], -400, -550, 400, -150, 12, (1.0, 1.8), f=f, ok=free_, gap=70, nocast=True, tint='#a8a8a0')
    for _ in range(25):
        x, z = R.uniform(-250, 250), R.uniform(-300, 100)
        if free_(x, z): s.floor(Mat('plain', '#20c8e0', 0.1, e=0.4), x - 4, z - 2.5, x + 4, z + 2.5, float(f(x, z)) + 0.6, lit='vl')
    s.gliders(5, 0, -10, -60, 45)
    s.spare('glider', 0, 6, -24); s.spare('crab2', 0, 0.5, -44, 'crab')
    for (x, z, ry, p) in ((-11, -9, 2.5, 'talk'), (-10, -8.2, -0.6, ''), (12.5, -6, -1.2, 'idle2'), (-12, 11, 1.5, ''), (6, 11, 3, 'talk'), (6.5, 10, 0.4, ''), (-3, 10, 2, 'idle3'), (12.8, 9, -1.5, '')): s.crowd_at(x, z, ry, p)
    s.spotmark('span', 0, 0, -24)
    s.probe(6, 2, 2); s.probe(0, 2, -27)
    s.cams(((-1, 2.6, 12), (2, 0, -25)), ((-3, 1.8, -2), (-7, 1, -6)), ((-8, 2.5, -13.5), (-40, -30, -80)), ((1, 2, 8), (7, 0, 1)))


@world('resto')
def resto(s):
    R = s.R; s.sound('cafe', 'calm'); H = 6; s.h = H; s['camAreas'] = [[-8, -8, 8, 8]]; s.hall(8, 0.4); s.vol = (-9, 0, -9, 9, 6, 15)
    s.skyfx('spindle', top='#04060e', hor='#2a2440', sun='#8090ff', k=1, p=[0.85, 1, 0, 0], land='land'); s.hdri('overcast', 0.12, show=False, tint='#8090d0')
    s.mood('room', env='dusk', grime=0.1, wear=0.3, fog=('#141830', 0.005, 1.0), refl=-1, reflK=0.9, rim=['#ffc890', 0.15], facade=[0.4, 0.4, 0.5, 1], vol=dict(d=0.01, far=40), grade=dict(bloom=0.09, contrast=1.06, vig=0.4))
    rw = Mat('rosewood'); gd = gold('#c8a050', 0.3); cream = paint('#e8e0d0', 0.4)
    s.floor(Mat('parquet', '#c0a080', r=0.3), -8.5, -8.5, 8.5, 8.5); s.floor(Mat('planks', '#a08070'), -2.3, 8.5, 2.3, 14.5)
    s.box(rw, -8.5, -1.5, -8.5, 8.5, -0.01, 8.5, 0, skip='Y'); s.box(rw, -2.3, -0.5, 8.5, 2.3, -0.01, 14.5, 0, skip='Y')
    s.sea(-700, -700, 700, 700, -1, '#08101c', 0.2, 0.5)
    # pavilion
    s.ceil(Mat('coffer', '#5a4a40'), -8.5, -8.5, 8.5, 8.5, H); s.box(cream, -9, H, -9, 9, H + 0.6, 9, 0.03, skip='y')
    s.mesh(Mat('roof', '#806060'), [(-9, 6.6, 9), (9, 6.6, 9), (9, 6.6, -9), (-9, 6.6, -9), (0, 10, 0)], [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)], 10)
    for i in np.linspace(-8.5, 8.5, 5):
        for (x, z) in ((i, -8.5), (i, 8.5), (-8.5, i), (8.5, i)):
            if not (z == 8.5 and i == 0): s.column(cream, x, z, 0.16, H, base=gd, kind='classic', n=16)
    for (x, z, ry) in ((0, 8.5, N_), (-8.5, 0, E_), (8.5, 0, W_)):
        with s.at(x, 0, z, ry):
            for j in range(4):
                cx = -6.375 + j * 4.25
                s.curtain(cloth('#6a1a24', 'velvet'), cx, 4.0, 0.7, H - 0.7, 0, folds=14, depth=0.04, two=True)
                s.stringlights((cx - 2, H - 0.8, 0), (cx + 2, H - 0.8, 0), 10, 0.4, 2400, 1.5)
                if not (z == 8.5 and abs(cx) < 3):
                    for sx in (-1, 1): s.curtain(cloth('#6a1a24', 'velvet'), cx + sx * 1.75, 0.5, H - 0.7, 0, 0.05, folds=5, two=True)
    for pts in ([(-8.5, -8.5), (-8.5, 8.5), (-2.3, 8.5), (-2.3, 14.5), (2.3, 14.5), (2.3, 8.5), (8.5, 8.5), (8.5, -8.5)],):
        s.railing(gd, pts, 1.0, gap=1.5, r=0.02, bars=0.3, mid=1)
        s.sweep(rw, rrect(0.1, 0.06, 0.02, 2), [(x, 1.03, z) for x, z in pts], closed=True)
    # stage
    s.box(Mat('dwood'), -8.5, 0, -8.8, 8.5, H, -8.5, 0)
    with s.at(0, 0, -8.5):
        s.curtain(cloth('#5a1018', 'velvet'), 0, 17, H, 0, 0.1, folds=40, depth=0.07)
        for sx in (-1, 1): s.column(gd, sx * 4.3, 0.3, 0.2, 5, kind='classic', n=16); s.curtain(cloth('#7a1a24', 'velvet'), sx * 3.7, 1.0, 5, 0.4, 0.5, folds=8, depth=0.08)
        s.box(gd, -4.7, 5.0, 0, 4.7, 5.6, 0.7, 0.03); s.curtain(cloth('#7a1a24', 'velvet'), 0, 8.4, 0.6, 4.4, 0.6, folds=24)
        s.sign('VINGTIÈME SIÈCLE', 0, 5.3, 0.4, z=0.7, fg='#f0d890', bg='#2a0a10', f='roman', e=1.0, d=0.01)
    s.box(rw, -4, 0, -8.5, 4, 0.4, -5.5, 0.02); s.lift(-4, -8.5, 4, -5.5, 0.4)
    s.led((-4, 0.36, -5.48), (4, 0.36, -5.48), '#ffc080', 3, 0.03, i=1.5, d=(0, 0, 1), key=False)
    s.spotmark('stage', 0, 0.4, -6.8)
    for sx in (-1, 1): s.key((sx * 3, 5.6, -1), (0, 1.2, -6.8), '#ffd8b0', 6, 40, vol=1.0)
    s.carpet(0, 0, 5, 5, '#4a1a20', 'carpetpat', '#a08040')
    for b in s.L['blocks'][:5]:
        s.put('dintable', b[0], 0, b[1], 0.4 if b[0] == 0 else R.uniform(0, 6), light=1.8)
        if b[0] == 0:
            for m in ('seat', 'seat2', 'seat3'): s.seatmark(m, 'giltchair', 0.1)
        else:
            for i in range(3):
                a = i * 2.1 + b[0]; x, z = b[0] + math.sin(a) * 1.15, b[1] + math.cos(a) * 1.15; s.put('giltchair', x, 0, z, a + PI)
                if i < 2: s.crowd_at(x, z, a + PI, 'sit')
    s.chandelier('chand', 0, 0, H, 2700, 10, 0.3, sc=1.8)
    for (x, z) in ((-5, 1), (5, 1)): s.chandelier('chand2', x, z, H, 2700, 5, 0.8, sc=1.3)
    # 3Jane's box
    s.box(rw, 5.3, 0, -8.4, 8.4, 0.02, -5.6, 0); s.floor(cloth('#6a1a24', 'carpet'), 5.3, -8.4, 8.4, -5.6, 0.025)
    s.put('couch_v', 7.0, 0, -7.9, 0, tint='#8a1a28'); s.railing(gd, [(5.3, -8.4), (5.3, -6.2)], 1.0, bars=0.2, mid=0)
    s.lamp(6.3, 2.6, -6.0, '#ffd0a0', 3, r=5); s.put('potpalm', 8.0, 0, -5.8, 1, 1.0)
    with s.at(-6.5, 0, -7.3): s.counter(-1.5, 1.5, 0.6, 1.05, rw, Mat('bmarble', mode='std'), strip=2600)
    with s.at(-6.5, 0, -8.35): s.backbar(-1.5, 1.5, 1.0, 3, glowc=2600, body=rw)
    for (x, z) in ((-8, 8), (8, 8), (-8, 1), (8, 1)): s.put('potpalm', x, 0, z, x + z, 1.2)
    s.lamp(0, 2.5, 12, '#8090ff', 2.5, r=8)
    for sx in (-1, 1): s.cyl(rw, sx * 2.3, 0, 14.5, 0.08, 1.6, 10); s.ball(lampglow('#ffc070', 5), sx * 2.3, 1.75, 14.5, 0.15, 12)
    for i in range(9):
        a = i / 9 * TAU + 0.3; d = R.uniform(40, 110); s.put('barge', math.cos(a) * d, -1, math.sin(a) * d, -a, R.uniform(0.9, 1.4), nocast=True)
    s.skyline(0, 0, 240, 340, 50, y=-2, h0=10, h1=50, on=0.5, beacon=False, e=1.4)
    s.probe(0, 2, 2, (-8.5, 0, -8.5, 8.5, H, 8.5))
    s.cams(((4, 2.2, 7.5), (-1, 1.5, -6)), ((1, 1.8, 13.5), (30, 3, 20)), ((-3, 1.7, -3), (5, 1.2, 4)))


@world('cells')
def cells(s):
    R = s.R; H = 2.8; s.sound('club', 'tense'); s.density = 10; s.cell = 0.25
    s.mood('tech', env='night', refl=0, reflK=0.6, fog=('#06081a', 0.03, 0.8), rim=['#4060ff', 0.25], vol=dict(d=0.02), skinGrey=0.5, grade=dict(bloom=0.1, contrast=1.08, sat=0.9)); s.xk = 0.55
    s.shell(Mat('polish', '#2a2a34', r=0.2), cloth('#3a3a50', 'velvet'), Mat('concrete', '#202028'), h=H, pad=0.3, areas=[(-1.4, -24, 1.4, 6)], join_=[(-1.4, 6, 1.4, 9)])
    n = 30
    for z in range(-2, -24, -3):
        for sx in (-1, 1):
            num = 35 if (z == -8 and sx > 0) else 43 if (z == -20 and sx < 0) else n
            if num == n:
                n += 1
                if n in (35, 43): n += 1
            c = '#4080ff' if num == 35 else '#ff3060'
            with s.at(sx * 1.7, 0, z, -sx * PI / 2):
                s.door(0, 1.0, 2.15, Mat('tufted', '#3a3a58'), chrome(r=0.3), 'metal', light=c)
                s.sign(str(num), 0, 2.5, 0.26, fg='#c0d0ff', bg='#101020', e=1.8, f='tech', d=0.02)
                s.box(chrome(r=0.3), 1.45, 0, 0, 1.55, H, 0.06, 0.01)
                if num == 35: s.box(glow('#4080ff', 6), -0.5, 0.0, 0.05, 0.5, 0.02, 0.06, 0); s.lamp(0, 0.3, 0.4, '#4080ff', 1.5, r=4)
    for i, z in enumerate(range(4, -24, -4)):
        c = '#5068ff' if i % 2 else '#8060ff'
        for sx in (-1, 1): s.led((sx * 1.66, 0.06, z), (sx * 1.66, 0.06, z - 3), '#3050ff', 4, 0.03, i=0.8, d=(-sx, 0.5, 0), key=False)
        s.plight(0, H, z, 0.6, 0.6, c, 3.5, e=3)
    with s.at(1.3, 0, 3, W_):
        s.counter(-1, 1, 0.4, 1.1, Mat('bmarble', mode='std'), chrome(r=0.3), kind='slats', rail=False, strip='#ff3060', over=0.03)
        s.put('mon2', 0.3, 1.1, -0.2, PI, 0.7)
    s.lamp(0.3, 2.2, 3, '#ff6080', 1.2, r=5)
    with s.at(-1.7, 0, 3, E_): s.neon('PRIVÉ', '#ff3080', 0, 1.9, 0.5, f='script', i=0.8); s.pic('media11', -1.8, 1.5, 1.2, frame='silver', e=0.5)
    # spiral stair
    s.floor(Mat('polish', '#2a2a34', r=0.2), -1.7, 6.3, 1.7, 9.3); s.wallq(cloth('#3a3a50', 'velvet'), 1.7, 9.3, -1.7, 9.3, 0, 8); s.wallq(cloth('#3a3a50', 'velvet'), -1.7, 9.3, -1.7, 6.3, 0, 8); s.wallq(cloth('#3a3a50', 'velvet'), 1.7, 6.3, 1.7, 9.3, 0, 8)
    s.wallq(cloth('#3a3a50', 'velvet'), -1.7, 6.3, 1.7, 6.3, H, 8); s.ceil(lampglow('#ff40a0', 0.8), -1.7, 6.3, 1.7, 9.3, 8)
    ir = brass('#8a7040', 0.4); s.cyl(ir, 0, 0, 7.8, 0.08, 8, 10); rail = []
    for i in range(30):
        a = i * 0.45; y = i * 0.22
        with s.at(0, y, 7.8, a): s.box(ir, -0.25, 0, 0.05, 0.25, 0.04, 1.3, 0); s.rod(ir, (0, 0, 1.28), (0, 0.9, 1.28), 0.012, 4)
        rail.append((math.sin(a) * 1.28, y + 0.9, 7.8 + math.cos(a) * 1.28))
    s.tube(ir, rail, 0.025, 6); s.lamp(0, 5, 7.8, '#c060ff', 3)
    s.probe(0, 1.5, -2, (-1.7, 0, -24.3, 1.7, H, 9)); s.probe(0, 1.5, -16, (-1.7, 0, -24.3, 1.7, H, 9))
    s.cams(((0.5, 1.6, 5.5), (0, 1.3, -15)), ((-0.5, 1.6, 0), (0.5, 1.8, 8)))
