# Outdoors in Chiba: Ninsei, the alleys, Sammi's dome and the port.
from chibakit import *

def chiba_wall(R):
    return R.choice([Mat('concrete', '#62646c'), Mat('concrete2', '#b0b0b8'), Mat('ftile', '#7a746c'), Mat('ftile2', '#c0c0c0'), Mat('brick', '#a09890'), Mat('dbrick')])


def outdoor(s, density=5, vol=None, cell=0.5):
    s.density = density; s.cell = cell; s.volcell = 1.5; s.spp = 96; s.maxkeys = 64; s.emitreach = 10
    if vol: s.vol = vol


def gantry(s, z, text, c, lit, y=5.2):
    """A lit arch spanning the street."""
    m = iron('#2a2c30')
    for sx in (-1, 1):
        s.cb(m, sx * 4.95, 0, z, 0.22, y + 1.2, 0.22, 0.01); s.beam(lampglow(c, 3), (sx * 4.83, 2.6, z), (sx * 4.83, y, z), 0.04, 0.06, 0)
    s.truss((-5, y + 1.1, z), (5, y + 1.1, z), 0.35, m)
    s.box(m, -2.6, y - 0.1, z - 0.1, 2.6, y + 0.95, z + 0.1, 0.01)
    for ry in (0, PI):
        with s.at(0, 0, z, ry):
            s.cneon(text, c, 0, y + 0.42, 0.95, z=0.1, i=3 * lit, e=2.6, maxw=5, plate=False, f='jpbold')
            for sx in (-1, 1): s.glyph(int(-z) + sx, sx * 3.6, y + 0.4, 1.0, 0.0, e=2.2)
    for sx in (-1, 1): s.box(m, sx * 3.6 - 0.5, y - 0.1, z - 0.01, sx * 3.6 + 0.5, y + 0.95, z + 0.01, 0)
    s.led((-4.8, y - 0.15, z), (4.8, y - 0.15, z), c, 3, 0.04, i=3 * lit, d=(0, -1, 0), key=False)


def skybridge(s, z, y, lit):
    m = Mat('concrete', '#55575e')
    with s.mode(lmk=0.4):
        s.box(m, -5.4, y, z - 1.3, 5.4, y + 0.4, z + 1.3, 0); s.box(m, -5.4, y + 2.8, z - 1.4, 5.4, y + 3.2, z + 1.4, 0)
    for sz in (-1, 1):
        s.panel(winmat('#a0c8ff', 1.0, 'office', 1, 0.4), 0, y + 1.6, z + sz * 1.2, 10.4, 2.4, 0 if sz > 0 else PI, (0, 0, 4, 1))
        for i in range(9): s.cb(iron(), -5 + i * 1.25, y + 0.4, z + sz * 1.25, 0.08, 2.4, 0.08, 0)
        s.box(m, -5.4, y + 0.4, z + sz * 1.25 - 0.05, 5.4, y + 1.1, z + sz * 1.25 + 0.05, 0)
    for x in (-3, 0, 3):
        s.ceil(lampglow('#c0d8ff', 5), x - 0.6, z - 0.1, x + 0.6, z + 0.1, y - 0.01); s.key((x, y - 0.2, z), (x, 0, z), '#a8c4ff', 7 * lit, 70, vol=1.0)


@world('ninsei', share={'late': '', 'dawn': '', 'empty': ''})
def ninsei(s):
    v = s.v; R = s.R; dawn, empty, late = v == 'dawn', v == 'empty', v == 'late'
    lit = 0.25 if dawn else 0.6 if empty else 1.0
    s.sound('dawn' if dawn else 'void' if empty else 'street', 'sad' if dawn else 'eerie' if empty else 'tense' if late else 'chiba')
    s['crowd'] = 5 if dawn else 0 if empty else 18 if late else 24
    outdoor(s, 4, (-8, 0, -66, 8, 8, 18), 0.7); s.maxpts = 30000; s.lmmax = 1024
    if dawn:
        s.hdri('dawn', 1.3, show=False, sun=False, tint='#a8b8f0'); s.sun((-0.45, 0.75, -1), '#ffa060', 8.0)
        s.skyfx('atmos', top='#4a5a80', hor='#f0a878', bot='#40383c', sun='#ffb070', sunK=1.5, dir=[0.12, 0.12, -1], k=1.1, p=[0.55, 0.3, 0.03, 0])
        s.mood('day', wet=0.75, refl=0, emit=0.3, rooms=0.5, fog=('#a08078', 0.007, 0.8), skyFog=0, facade=[0.5, 0.45, 0.5, 1], env='dawn',
               vol=dict(d=0.012, sun=1.2, amb=0.6), grade=dict(sat=0.95, bloom=0.07, contrast=1.1, shadows=[0.88, 0.97, 1.12], highs=[1.08, 1.0, 0.9]))
        s.meta['look']['fog']['sun'] = 1.0; s.xk = 1.15
    else:
        s.hdri('overcast', 0.3, show=False, tint='#8090c0')
        s.skyfx('atmos', top='#4a4e58', hor='#8a8c94', bot='#202024', k=0.5, p=[0.75, 0.25, 0.12, 0])
        s.mood('night', wet=1.15, rain=0 if empty else 1, refl=0, reflK=1.1, fog=('#1a1c2a', 0.011, 1.0), rim=['#ff70a0', 0.15], facade=[0.6, 0.6, 0.7, 1],
               vol=dict(d=0.012, amb=0.6, lights=0.9), rooms=0.9,
               grade=dict(sat=0.5, contrast=1.1) if empty else dict(sat=1.05, contrast=1.12, streak=0.35, bloom=0.08, shadows=[0.9, 0.98, 1.12]))
        if not empty: s.weather('rain', 3600 if late else 2400, '#8090b0')
        s.xk = 1.3; s.knee = 4
    s['umbrellas'] = not dawn and not empty
    s.street(5.2, 30, -100, 'asphalt', 'paving', 1.0, c='#70707a')
    folk = []
    # name: (kind, arg, colour, neon)
    named = {(1, 4.5): ('CHATSUBO', '#ffb030', 'door', 'bar'), (1, -16): ('JARRE DE THÉ', '#ff2020', 'glass', 'coffee'), (-1, -26): ('ARCADE', '#30c0ff', 'glass', 'pachinko'),
             (1, -36): ('MARINE', '#40ff90', 'open', 'stars'), (-1, -36): ('CLINIC', '#60ffc0', 'door', 'clinic'), (1, -48): ('SHIGA', '#ff5030', 'open', 'food'),
             (-1, -54): ('J. DEANE', '#ffd080', 'door', 'storage'), (1, -58): ('NAMBAN', '#c060ff', 'door', 'club'), (-1, 0): ('BEAUTIFUL GIRL', '#ff70b0', 'glass', 'coffee')}
    # the stretch every visit begins on is laid out by hand
    fixed = {(1, -2.5): ('open', 'food'), (1, -9.2): ('lane', None), (1, 11.5): ('open', 'softs'), (-1, -7): ('open', 'elec'), (-1, 7): ('open', 'bar'),
             (1, -23): ('open', 'carp'), (-1, -13.5): ('shut', 'mural'), (-1, -19.5): ('open', 'cages'), (1, -29): ('open', 'mags'), (-1, -43): ('open', 'food'), (1, -42): ('lane', None), (-1, -60.5): ('open', 'meds')}
    kinds = ['food', 'softs', 'elec', 'meds', 'books', 'mags', 'bar', 'cages', 'carp']
    n_ = 0
    for sd in (-1, 1):
        anchors = [k[1] for k in named if k[0] == sd] + [(k[1], 6.6) for k in fixed if k[0] == sd]
        for cz, w, m in lots(R, 30, -100, anchors, 5, 8, 7):
            Q = random.Random(int(cz * 100) * 2 + (sd > 0)); n_ += 1
            near = -68 < cz < 22; x = sd * 5.2; ry = W_ if sd > 0 else E_; h = Q.uniform(11, 24) if sd > 0 else Q.uniform(8, 14); mat = chiba_wall(Q)
            key_ = (sd, m[0] if isinstance(m, tuple) else m)
            if key_ in named:
                nm, nc, kind, arg = named[key_]
                def ex(s, nm=nm, nc=nc, w=w, kind=kind):
                    s.neon(nm, nc, 0, 4.25, 0.8, z=0.05, i=3.0 * lit, e=2.6, maxw=w - 0.8, r=9)
                    if nm == 'CHATSUBO':
                        s.eave(-0.6, 3.55, 4.6, 1.1, 0.45); s.curtainjp(0, 0, 2.5, 1.7, 0.75, -0.05, 4, e=0.15)
                        for o in (-1.25, 1.25): s.put('chochin', o, 2.45, 0.75, 0, 1.2); s.rod(rubber(), (o, 2.75, 0.75), (o, 3.25, 0.75), 0.006, 3)
                        s.lamp(0, 2.6, 1.0, '#ff7030', 2.5 * lit, r=6, key=False)
                        s.put('ch_crates', -3.0, 0.1, 0.3, -0.2); s.put('ch_aframe', 1.15, 0.1, 0.3, 0.4, light=lit)
                    elif nm == 'BEAUTIFUL GIRL': s.awning(0, 3.0, w - 1, 1.0, 0.4, '#c04080', True); s.outglyph(4, -w / 2 + 0.3, 3.3, 0.9, light=lit)
                    elif nm == 'J. DEANE':
                        s.box(iron('#3a3c40'), -1.4, 2.6, 0, 1.4, 2.8, 0.8, 0.01); s.quad(Mat('shutter', '#5a5048'), (1.3, 0, 0.03), (1.9, 0, 0), (0, 2.8, 0)); s.decal('warn1', -2.2, 2.9, 0.5)
                    elif nm == 'CLINIC':
                        # the darkened boutique window: vat flesh on a jade stand
                        bx = w / 4 + 0.42; s.box(paint('#0a0c0c', 0.3), bx - 0.9, 0.9, -0.28, bx + 0.9, 2.4, -0.26, 0)
                        s.cb(Mat('plain', '#3a8a68', 0.2), bx, 0.9, -0.14, 0.3, 0.45, 0.2, 0.02); s.ball(Mat('plain', '#c89080', 0.4, x=1.0), bx, 1.45, -0.14, 0.2, 14, sc=(1.6, 0.5, 0.6))
                        s.panel(art.lit('data2', 2.0, z=1.0), bx, 1.46, -0.015, 0.16, 0.07); s.key((bx, 2.35, 0.1), (bx, 1.4, -0.14), '#c0ffe0', 0.6 * max(lit, 0.5), 50, key=False)
                    elif nm == 'SHIGA':
                        s.curtainjp(2, 0, 2.8, w - 1.2, 0.7, 0.05, 6, e=0.1); s.lanternrow((-w / 2 + 0.3, 3.3, 0.5), (w / 2 - 0.3, 3.3, 0.5), 6, 0.15, (0, 1), 0.8, 2 * lit)
                    elif nm == 'ARCADE':
                        for i in range(14): s.ball(Mat('plain', NEON[i % 4], e=5, mode='pulse', x=0.6, z=1.0), -w / 2 + 0.6 + i * (w - 1.2) / 13, 3.0, 0.1, 0.06, 6)
                        s.box(iron(), -w / 2 + 0.4, 2.85, 0, w / 2 - 0.4, 3.15, 0.08, 0)
                    elif nm == 'NAMBAN': s.outglyph(15, w / 2 - 0.3, 3.2, 1.0, light=lit); s.led((-0.9, 0.1, 0.03), (-0.9, 2.55, 0.03), nc, 4); s.led((0.9, 0.1, 0.03), (0.9, 2.55, 0.03), nc, 4)
                    elif nm == 'JARRE DE THÉ': s.neonframe(0, 1.45, w - 1.1, 2.6, '#ff2020', -0.3, 4)
                    elif nm == 'MARINE': s.awning(0, 3.05, w - 1, 0.9, 0.35, '#1e5a40')
                gm = Mat('dbrick') if nm in ('CHATSUBO', 'J. DEANE') else Mat('ftile', '#4a5058') if nm in ('CLINIC', 'JARRE DE THÉ') else None
                s.frontage(x, cz, ry, w, h, mat, kind, Q, lit, near, arg, nc if kind == 'door' else None, 6, folk, gm, extra=ex)
            else:
                if key_ in fixed: kind, arg = fixed[key_]
                elif near: kind = Q.choice(['open', 'open', 'glass', 'glass', 'shut', 'door']); arg = Q.choice(kinds) if kind == 'open' else Q.choice(SHOPS) if kind != 'shut' else None
                else: kind, arg = 'glass', Q.choice(SHOPS)
                def ex(s, kind=kind, arg=arg, w=w, Q=Q, near=near, i=n_):
                    if kind == 'open' and arg in ('food', 'bar'):
                        s.eave(0, 3.5, w - 0.6, 1.0, 0.4); s.curtainjp(1 + i % 3, 0, 2.8, w - 1.4, 0.65, 0.02, 5, e=0.1)
                        s.lanternrow((-w / 2 + 0.4, 3.05, 1.0), (w / 2 - 0.4, 3.05, 1.0), 5, 0.1, (i % 2, 2 + i % 2), 0.75, 2.0 * lit)
                    elif kind in ('open', 'glass') and Q.random() < 0.5: s.awning(0, 3.0, w - 1, 1.0, 0.4, Q.choice(['#802020', '#204060', '#306040', '#806020']), Q.random() < 0.5)
                    if kind == 'lane': s.widesign(0, 0, 3.35, 2.6, 0.05, light=lit)
                    elif Q.random() < 0.75 or not near: s.widesign(i * 3, Q.uniform(-0.5, 0.5), 4.2, min(w - 1.2, 3.4), 0.05, light=1.5 * lit if near else 0)
                    else:
                        for o in (-1, 1): s.glyph(i + o, o * 1.2, 4.2, 0.95, light=lit)
                    if near and kind != 'lane':
                        t = Q.random(); o = Q.choice([-1, 1]) * (w / 2 - 0.75)
                        if kind == 'shut': s.put('vending', -0.9, 0.1, 0.36, 0, 0.95, light=lit); s.put('vending', 0.1, 0.1, 0.36, 0, 0.95, light=lit, tint='#80a0ff'); s.put('ch_gacha', 1.5, 0.1, 0.25, 0, 0.9)
                        elif t < 0.3: s.put('ch_aframe', o, 0.1, 0.3, Q.uniform(-0.6, 0.6), light=lit)
                        elif t < 0.55: s.put('ch_crates', o, 0.1, 0.28, 0.1); s.put('ch_crates2', o - 0.55 * (1 if o > 0 else -1), 0.1, 0.28, -0.1)
                        elif t < 0.75: s.put('ch_bike', o * 0.6, 0.1, 0.3, 0.05, rx=0.08, lod=1)
                        elif t < 0.85: s.put('bag', o, 0.1, 0.3, 1, 0.9, lod=1, far=1)
                s.frontage(x, cz, ry, w, h, mat, kind, Q, lit, near, arg, None, 5, folk if near else None, extra=ex)
            # projecting signs at two heights give the street its layers
            if Q.random() < 0.85:
                with s.at(x, 0, cz + (w / 2 - 0.25) * (1 if Q.random() < 0.5 else -1), ry):
                    bh = Q.uniform(2.4, 4.0); s.tallsign(n_ * 5 + Q.randrange(3), 0, 5.4 + bh / 2 + Q.uniform(0, 2.5), bh, 0.3, light=2.5 * lit if near else 0)
            if near and Q.random() < 0.6:
                with s.at(x, 0, cz - w / 2 + 0.6, ry):
                    if Q.random() < 0.5: s.outglyph(Q.randrange(16), 0, 3.9 + Q.uniform(0, 0.6), 1.1, 0.5, light=1.2 * lit)
                    else: s.tallsign(Q.randrange(8), 0, 4.6, 1.8, 1.0, light=1.2 * lit)
            if near and h > 14 and Q.random() < 0.4:
                with s.at(x, 0, cz, ry): s.box(iron(), -2, 9, 0, 2, 13, 0.3, 0); s.panel(art.scr(Q.choice(['ch_ad', 'media8', 'media3']), 1.6, z=1.0, x=Q.random()), 0, 11, 0.31, 3.8, 3.8)

    for (x, z, ry, n) in ((-3.45, -6.9, E_, 'stall'), (3.45, -28.9, W_, 'stall2'), (-3.45, -42.9, E_, 'stall3')):
        s.put(n, x, 0, z, ry, 0.95, light=max(lit, 0.5) * 1.3); s.plume(x, 1.4, z, 2.6, '#ffc090', 0.1)
        o_ = 0.75 if x < 0 else -0.75
        for o in (-0.6, 0.5): s.put('wstool', x + o_, 0, z + o)
        s.debris(x + o_, z, 2.0, 0.7)
    s.put('vending', 4.6, 0.1, 2.6, W_, light=lit); s.put('util', -4.7, 0.1, -19.5, E_); s.put('bin', -4.75, 0.1, -14); s.put('bag', -4.8, 0.1, -13.3, 1, lod=1)

    # overhead: poles, looms of cable, lanterns, arches and a bridge
    poles = [(-1, 3.6), (1, -12.5), (-1, -16.5), (-1, -31), (1, -32.5), (-1, -47), (1, -53)]
    for i, (sd, z) in enumerate(poles):
        s.put('ch_pole', sd * 4.95, 0.1, z, 0.0 if sd > 0 else PI, 1.0, lit='p')
        if i: pd, pz = poles[i - 1]; s.bundle((pd * 4.95, 9.4, pz), (sd * 4.95, 9.4, z), 5, 0.9); s.bundle((pd * 4.95, 6.2, pz), (sd * 4.95, 6.0, z), 3, 0.7, 0.02)
        if i > 1: pd, pz = poles[i - 2]; s.bundle((pd * 4.95, 8.7, pz), (sd * 4.95, 8.7, z), 4, 1.0)
    z = 16
    while z > -80:
        y = R.uniform(5.5, 9); s.bundle((-5.2, y, z), (5.2, y + R.uniform(-1, 1), z + R.uniform(-3, 3)), 3, R.uniform(0.4, 1.1))
        z -= R.uniform(4, 8)
    for i, z in enumerate((8, -3.5, -11, -20, -33, -45, -51, -57)):
        s.lanternrow((-5.2, 4.6, z), (5.2, 4.6, z - 1.5), 7, 0.6, ((0, 2), (1, 3), (0, 1))[i % 3], 0.9, 9 * lit, '#ff7040' if i % 3 != 1 else '#ffb060')
    gantry(s, -14.5, 'ナイトシティ', '#ff3060', lit)
    gantry(s, -39.5, '千葉', '#30c0ff', lit, 5.6)
    skybridge(s, -67, 7.5, lit); skybridge(s, 20, 8, lit)
    for z in (-18, -30.5):   # tarpaulins slung over the stalls' side of the street
        sx = 1 if z < -25 else -1
        s.tarp((sx * 5.2, 4.4, z + 2), (sx * 5.2, 4.4, z - 2), (sx * 2.6, 3.7, z - 1.6), (sx * 2.6, 3.7, z + 1.6), cloth('#6a2a20' if sx > 0 else '#2a4a5a'), 0.15)
    s.front(0, -100, S_, 12, 12, Mat('concrete', '#606068'), 'shop', 'club', None, max(lit, 0.3), neon='NIGHT CITY', nc='#ff3070', near=False)
    s.front(0, 30, N_, 12, 20, Mat('brick'), 'shop', 'pachinko', None, max(lit, 0.3), near=False)
    with s.at(-16, 0, -104, 0.2):
        s.box(iron(), -7, 14, 0, 7, 28, 0.5, 0); s.panel(art.scr('ch_ad', 2.2, z=1.0), 0, 21, 0.55, 13, 13)
        for o in (-4, 4): s.cb(iron(), o, 0, 0, 0.6, 14, 0.6, 0)

    # the road
    for sx in (-1, 1):
        for z in range(14, -64, -6): s.flat(art.M('ch_drain', '#909090'), sx * 4.05, z, 1.2, 0.28, PI / 2)
        for z in range(12, -64, -5): s.flat(art.dec('ch_grime', 0.6), sx * 3.7, z, 5.5, 1.0, -sx * PI / 2)
    for (x, z) in ((1.2, -4), (-1.5, -22), (0.8, -40), (-1, -55)):
        s.fdecal('manhole', x, z, 0.9); s.plume(x, 0, z, 3.2, '#a0b0d0', 0.07)
    road = art.dec('ch_road', 0.6)
    for z in (-1, -34): s.flat(road, -1.6, z, 1.5, 3.6, 0, (0.05, 0, 0.45, 1)); s.flat(road, 1.8, z - 8, 1.4, 2.4, 0, (0.55, 0.5, 0.95, 1))
    for z in (-13, -44):
        for i in range(8): s.flat(art.dec('ch_road', 0.5), -3.3 + i * 0.95, z, 0.45, 3.0, 0, (0.71, 0.53, 0.79, 0.72))
    for _ in range(16): s.fdecal(R.choice(['crack0', 'crack1', 'patch0', 'patch2', 'oil']), R.uniform(-3.5, 3.5), R.uniform(-60, 12), R.uniform(1.5, 3), ry=R.uniform(0, 6), a=0.7)
    for _ in range(4): s.fdecal('ch_tyre', R.uniform(-2, 2), R.uniform(-50, 5), 2.0, 8, ry=R.uniform(-0.1, 0.1), a=0.6)
    for _ in range(14): s.debris(R.choice([-1, 1]) * R.uniform(3.2, 3.9), R.uniform(-60, 12), 1.6, 0.7)
    s.litter(-4, -60, 4, 12, 40, kinds=('paper', 'paper', 'butt'))

    # people minding the shops and waiting under the eaves
    random.Random(3).shuffle(folk); folk.sort(key=lambda f: abs(f[2] + 12) // 25)
    for i, (x, y, z, ry) in enumerate(folk[:8]): s.crowd_at(x, z, ry + (0.5 if i % 2 else -0.4), ['', 'crossed', 'talk', 'look'][i % 4], y)

    s.skyline(0, -30, 70, 240, 45, on=0.35, e=1.3, dress=True)
    s.arcology(-40, -320, 0.8); s.arcology(130, -300, 0.6)
    if not dawn:
        s.holo('knot', (30, 75, -210), '#ff3050', 14, 1.5, freq=1.5, spin=0.2, tumble=0.1)
        s.holo('fish', (0, 7.5, -24), '#ff6030', 1.5, 1.3, orbit=2.2, sp=0.5)
        s.holo('dna', (-1, 8.5, -50), '#40e0ff', 1.3, 1.2, spin=0.6)
        s.fx('traffic', p=(0, 20, -60))
    for z in (5, -20, -45): s.probe(0, 2, z, (-5.5, 0, z - 14, 5.5, 20, z + 14))
    s.vista((2.5, 2.2, 13), (-0.5, 3.5, -20)); s.cam((-1.5, 1.7, 8), (4, 2, 3)); s.cam((1, 1.7, -20), (-4, 2.5, -30)); s.cam((0, 1.7, -50), (0, 3, -20))


def wallamp(s, x, y, c, i=5, out=0.5, shaft=True, vol=1.2):
    """Bracket lamp on the current wall."""
    s.beam(iron(), (x, y + 0.15, 0), (x, y + 0.15, out), 0.05, 0.05); s.lathe(iron(), x, y, out, [(0.2, 0), (0.15, 0.08), (0.04, 0.15), (0, 0.15)], 12)
    s.add(lampglow(lc(c), 10), disc(0.17, 12).flip(), T(x, y + 0.01, out))
    if i:
        s.spot((x, y - 0.05, out), (0, -1, 0.35), c, i * LK * 2, 120, 50, rad=0.1, vol=vol)
        if shaft: s.shaft((x, y, out), c if isinstance(c, str) else '#ffc080', 1.8, y, 0.1)


def summerwall(s, w, h):
    """Fire escapes and ivy for the summer alley."""
    R = s.R
    if R.random() < 0.6:
        m = iron('#2e2a28'); x0, x1 = -1.6, 1.6
        for y in np.arange(3.8, h - 2, 3.2):
            s.box(m, x0, y, 0, x1, y + 0.05, 1.0, 0); s.railing(m, [(x0, 0), (x0, 1.0), (x1, 1.0), (x1, 0)], 0.9, y + 0.05, 0.8, 0.02, bars=0.2)
            if y + 3.2 < h - 2:
                for o in (0.35, 0.85): s.beam(m, (x0 + 0.3, y, o), (x1 - 0.3, y + 3.2, o), 0.04, 0.12, 0)
                for q in range(1, 10): t = q / 10; s.box(m, x0 + 0.2 + t * 2.6, y + t * 3.2, 0.35, x0 + 0.4 + t * 2.6, y + t * 3.2 + 0.03, 0.85, 0)
    else: s.put('ivy', R.uniform(-1.5, 1.5), 0, 0, 0, R.uniform(1.0, 1.6))
    if R.random() < 0.5: s.poster(f'poster{R.randrange(6, 12)}', R.uniform(-2, 2), 1.6, 0.9, tilt=0.04)


@world('alley', share={'rain': '', 'dark': 'istanbul'})
def alley(s):
    v = s.v; R = s.R; ist = v in ('istanbul', 'dark'); dark = v == 'dark'; summ = v == 'summer'; rain = v in ('rain', 'istanbul')
    s.sound('rain' if rain else 'summer' if summ else 'alley', 'eerie' if summ else 'istanbul' if v == 'istanbul' else 'tense')
    outdoor(s, 7, (-4, 0, -34, 4, 6, 14))
    k = 0.08 if dark else 0 if summ else 1
    if summ:
        s.hdri('clear', 0.7, face=(0.3, 0, 0.6)); s.sun((0.3, 1, 0.55), 4000, 6.0); s.xk = 1.1
        s.mood('day', fog=('#c8b898', 0.008, 0.7), skyFog=0.6, vol=dict(d=0.008, sun=1.5), grade=dict(sat=0.9, gain=[1.08, 1.0, 0.88], contrast=1.1, bloom=0.08, vig=0.5), grime=0.5)
        s.weather('motes', 300, '#ffe0b0', 14)
    else:
        s.hdri('overcast', 0.1 if dark else 0.25 if ist else 0.15, show=False, tint='#8090c0')
        s.skyfx('atmos', top='#5a5e66', hor='#8a8c90', bot='#202024', k=0.15 if ist else 0.4, p=[0.75, 0.25, 0.12, 0])
        s.mood('night', wet=1, rain=0 if dark else 1, refl=0, fog=('#182030' if ist else '#1a1c24', 0.04 if dark else 0.018 if ist else 0.025, 1.0),
               vol=dict(d=0.018, lights=0.8) if ist else dict(d=0.025), rim=['#c0b0a0' if ist else '#ff60a0', 0.15])
        if dark: s.xk = 0.4; s.look(emit=0.3)
        else: s.weather('rain', 3600 if rain else 1200, '#90a0c0', 18)
    s.floor(Mat('cobble', '#b0b0b0', mode='wet') if ist else Mat('asphalt2', '#c0c0c8', mode='std' if summ else 'wet'), -4, -45, 4, 25)
    for sd in (-1, 1):
        for cz, w, _ in lots(R, 22, -42, (), 6, 10):
            h = R.uniform(10, 18); near = -34 < cz < 14
            if summ: h = R.uniform(7, 10) if sd > 0 else R.uniform(10, 14)
            mat = R.choice([Mat('byz', '#c8c0b0'), Mat('rstone', '#c0b8a8'), Mat('stucco', '#a08a70'), Mat('peel', '#c0b0a0'), Mat('oldplaster')]) if ist else R.choice([Mat('brick', '#e0c8b0'), Mat('brick2', '#d8c8b8'), Mat('peel', '#d8c8a8'), Mat('stucco', '#c8b090')]) if summ else R.choice([Mat('grime', '#b0b0b0'), Mat('concrete2'), Mat('brick2', '#b0b0b0'), Mat('corr', '#5a5c60'), Mat('cblock')])
            with s.at(sd * 2.9, 0, cz, W_ if sd > 0 else E_):
                s.wallface(mat, -w / 2, w / 2, 0, 3.6)
                with s.mode(lmk=0.3): s.box(mat, -w / 2, 0, -6, w / 2, h, -0.3, 0, skip='yZz')
                hs = s.upper(w, 3.6, h, mat, 'tall' if ist else 'grid', 0.25, 1.2, '#ffc080', detail=near)
                if summ and near: summerwall(s, w, h)
                s.cyl(iron('#3a3a3a'), -w / 2 + 0.3, 0, 0.12, 0.06, h, 8, caps='')
                if ist:
                    if R.random() < 0.5 and near:  # timber oriel
                        y = 4.2; ww = min(w - 2, 3.5); wd = wood('#5a3c28')
                        s.box(wd, -ww / 2, y, 0, ww / 2, y + 2.6, 0.8, 0.02); s.box(Mat('croof'), -ww / 2 - 0.15, y + 2.6, 0, ww / 2 + 0.15, y + 2.8, 1.0, 0.02)
                        for o in (-1, 0, 1): s.window(o * ww / 3, y + 1.4, ww / 3 - 0.3, 1.5, '#ffc080', 1.2, None, on=1.0 if R.random() < 0.5 else 0.0, frame=wood('#2a1a10'), z=0.8, cols=2, rows=2, sill=False)
                        for o in (-1, 1): s.beam(wd, (o * ww / 3, y - 0.8, 0), (o * ww / 3, y, 0.7), 0.12)
                    s.box(Mat('ashlar', '#a09888'), -w / 2, 3.5, 0, w / 2, 3.7, 0.15, 0.01, skip='z')
                elif near:
                    if not summ and R.random() < 0.7: s.decal(f'tag{R.randrange(8)}', R.uniform(-1.5, 1.5), 1.4, 2.6)
                    if R.random() < 0.5: s.put('acunit', R.uniform(-2, 2), 3.0, 0)
                    if R.random() < 0.5: s.put('powerbox', R.uniform(-2, 2), 1.7, 0)
                    if R.random() < 0.4: s.pipes((-w / 2, 3.3, 0.1), (w / 2, 3.3, 0.1), 2, 0.04, side=(0, 1, 0))
                    if R.random() < 0.3 and not summ: s.poster(f'poster{R.randrange(12)}', R.uniform(-2, 2), 1.6, 1.0, tilt=0.05)
                if near:
                    s.decal(R.choice(['leak', 'leak2', 'soot']), R.uniform(-1, 1), 2.8, 3.5, 1.6, a=0.7); s.decal('drip', R.uniform(-2, 2), 2.2, 1.2, 2.5, a=0.6)
    endm = Mat('rstone', '#a0a0a0') if ist else Mat('brick', '#a0a0a0')
    s.box(endm, -4, 0, -44, 4, 16, -42, 0, skip='y'); s.box(endm, -4, 0, 22, 4, 16, 24, 0, skip='y')
    if ist: s.crates(2.1, -5, 4, ('crate', 'crate2', 'keg', 'basket')); s.put('keg', 2.2, 0, -4.6)
    else: s.put('dumpster', 2.15, 0, -5, W_, 0.95)
    s.put('barrel', -2.2, 0, -17.4); s.put('barrel2', -2.1, 0, -16.6); s.put('crate', -2.2, 0.88, -17.2, 1.4)
    s.doorat(2.9, -14, W_, kind='panel' if ist else 'metal', mat=wood('#6a4a30') if ist else None)
    with s.at(-2.9, 0, -5, E_): s.window(0, 2.6, 1.3, 1.2, '#ffd090', 1.5, 'flat', cols=2, light=1.5 * k)
    for j, z in enumerate(range(8, -32, -9)):
        sd = 1 if j % 2 else -1; c = ('#ffb878' if j != 2 else '#d0dcff') if ist else R.choice(['#ffb070', '#80c0ff', '#ff4060'])
        with s.at(sd * 2.9, 0, z, W_ if sd > 0 else E_): wallamp(s, 0, 3.8, c, (5 if ist else 6) * k if not dark else 0, shaft=not dark and not summ and not ist, vol=0.8 if ist else 1.2)
        if ist and not dark: s.fill(0, 6, z - 4, '#7088c8', 1.0, 9)
    if dark:
        for z, i in ((6, 2), (-24, 2), (-10, 1.2)): s.lamp(0, 4, z, '#6070a0', i, r=12)
    for z in range(10, -40, -6): s.cables((-2.9, 6 + R.random() * 2, z), (2.9, 6 + R.random() * 2, z - 2), 2, 0.6)
    if not ist: s.trash(2.4, 4); s.trash(-2.4, -10); s.trash(2.4, -24); s.put('bin', -2.5, 0, 2)
    else:
        for (x, z) in ((2.4, 4), (-2.4, -10), (2.4, -21)): s.put('basket', x, 0, z, 0, 1.5); s.put('cpot', x, 0, z + 0.8)
    if not ist and not summ:
        s.put('arcade3', -2.35, 0, -8.5, 1.2, rz=0.12, light=0, glow=0.1)
        with s.at(2.9, 0, 0, W_): s.neon('寿司', '#ff4020', 0, 3.0, 1.5, vert=True, i=4)
        with s.at(-2.9, 0, -22, E_): s.neon('BAR', '#30c0ff', 0, 3.0, 0.7, i=3)
        s.steam(1, 0, -12); s.fdecal('manhole', 1, -12, 0.9)
    if ist:
        s.put('sedan', 0, 0, -36, 0.1, light=0)
        for i in range(4): s.put('statue', -2.3, 0.5 + (i % 2) * 0.4, -24 - i * 0.9, 0.3 * i, 0.6, rx=1.57, tint='#a0a0a0')
        with s.at(-2.9, 0, -20, E_): s.sign('BAHARAT', 0, 3.1, 0.6, fg='#ffffff', bg='#1a5a3a', i=2 * k, lc_='#60ff90', f='serif')
    if summ:
        s.put('nest', -2.6, 2.9, -5, E_, 1.1, tag='@nest', dyn=True)
        for z in (3, -11, -23):  # washing strung across the alley
            P = catenary((-2.9, 5.2, z), (2.9, 5.0, z - 1), 0.4, 8); s.tube(rubber(), P, 0.008, 4, caps=False)
            for p in P[1:-1]:
                if R.random() < 0.25: continue
                w_, h_ = R.uniform(0.35, 0.6), R.uniform(0.4, 0.9); q = quad((p[0] - w_ / 2, p[1] - h_, p[2] + w_ / 11.6), (w_, 0, -w_ / 5.8), (0, h_, 0), 4, 4); q.P[:, 2] += 0.05 * np.sin(q.P[:, 0] * 18 + z) * (1.2 - (q.P[:, 1] - p[1] + h_) / h_); q = resmooth(q)
                two(s, cloth(R.choice(['#c8c4b8', '#8898a8', '#b08888', '#c0b080', '#809880'])), q)
        for _ in range(30):
            sd = R.choice([-1, 1]); s.put(R.choice(['tuft', 'tuft2']), sd * R.uniform(2.5, 2.85), 0, R.uniform(-32, 12), R.uniform(0, 6), R.uniform(0.5, 1.0), lod=1, nocast=True)
    for _ in range(10): s.fdecal(R.choice(['oil', 'dirt', 'crack1', 'stain']), R.uniform(-2, 2), R.uniform(-30, 10), R.uniform(1, 2.5), ry=R.uniform(0, 6), a=0.7)
    s.litter(-2.5, -30, 2.5, 10, 50, kinds=('paper', 'can', 'chunk', 'butt'))
    s.spotmark('spot', 0.5, 0, -14)
    s.probe(0, 1.8, 0, (-3, 0, -12, 3, 16, 12)); s.probe(0, 1.8, -20, (-3, 0, -34, 3, 16, -12))
    s.vista((1, 1.7, 9), (0, 2, -15)); s.cam((-1, 1.7, -10), (1.5, 1.8, -18))


@world('dome')
def dome(s):
    R = s.R; s.sound('crowd', 'tense'); s['open'] = False; s.h = 14; s.density = 4; s.cell = 0.6; s.volcell = 2; s.vol = (-18, 0, -18, 18, 10, 18); s.spp = 96
    s.mood('tech', fog=('#100e14', 0.012, 0.8), vol=dict(d=0.012, far=60, lights=0.6), rim=['#ff6070', 0.16], grade=dict(bloom=0.07, contrast=1.1, vig=0.45, sat=0.95)); s.xk = 0.85
    s.add(Mat('cfloor', '#5a5a5e', r=0.4), disc(26, 48), lit='lm')
    prof = [(max(0.01, math.cos(a) * 26), math.sin(a) * 18) for a in np.linspace(0, PI / 2, 13)]
    with s.mode(lmk=0.3): s.add(cloth('#6a6870', 'weave', sc=3), lathe(prof, 48, inside=True), lit='lm')
    for i in range(16):
        a = i * TAU / 16; s.tube(iron('#2a2a30'), [(math.cos(a) * r * 0.99, y * 0.99, math.sin(a) * r * 0.99) for r, y in prof], 0.1, 5, caps=False)
    # ring
    s.cyl(enamel('#1a1a20'), 0, 0, 0, 4.4, 0.9, 48, bev=0.03); s.add(Mat('weave', '#4a4c54', r=0.8, mode='std'), disc(4.3, 48), T(0, 0.92, 0), lit='lm')
    s.torus(paint('#8a1824', 0.8), 0, 0.925, 0, 2.2, 0.04, 48, 4)
    s.lathe(glow('#ff3050', 2.5), 0, 0.7, 0, [(4.42, 0), (4.42, 0.08)], 48)
    for i in range(8):
        a = i * TAU / 8; s.cyl(chrome(r=0.25), math.cos(a) * 4.3, 0.9, math.sin(a) * 4.3, 0.05, 1.2, 8)
    for y in (1.4, 1.75, 2.05): s.torus(cloth('#a01828'), 0, y, 0, 4.3, 0.02, 8, 4)
    s.lift(-4, -4, 4, 4, 0.9)
    # stands
    a0, a1 = PI * 0.12, PI * 1.88
    for t in range(7):
        r0 = 17 + t * 1.1; y = 0.5 + t * 0.55
        s.lathe(Mat('concrete', '#4a4a50'), 0, 0, 0, [(r0, y - 0.55), (r0, y), (r0 + 1.1, y)], 48, inside=True, a0=a0, a1=a1, angle=30)
        n = 28
        for j in range(n):
            b0 = a0 + (a1 - a0) * j / n; b1 = a0 + (a1 - a0) * (j + 1) / n
            m = lathe([(r0 + 0.6, y), (r0 + 0.6, y + 1.1)], 2, b0, b1, inside=True, uvfit=True); m.UV = np.c_[m.UV[:, 0], m.UV[:, 1] * 0.4 + 0.3 * ((t + j) % 3) * 0.9]
            s.add(art.M('crowd', '#c0c0c0', mode='cut'), m)
    s.railing(steel(), [(math.sin(a) * 16.8, math.cos(a) * 16.8) for a in np.linspace(a0, a1, 30)], 1.1, 0, 2.5)
    for b in s.L['blocks'][1:]:
        s.cyl(Mat('concrete', '#606068'), b[0], 0, b[1], 0.55, 17, 16, caps=''); s.lathe(glow('#ffb060', 3), b[0], 3, b[1], [(0.57, 0), (0.57, 0.1)], 16)
        s.lamp(b[0] * 0.9, 3, b[1] * 0.9, '#ffb060', 4, r=9)
    for i, x in enumerate((-3, 0, 3)): s.put(['stall', 'stall2', 'stall3'][i], x, 0, -15.8 + abs(x) * 0.15, -x * 0.06, light=1.5); s.steam(x, 1.4, -15.5)
    # lighting truss
    s.torus(steel('#505458'), 0, 12, 0, 5.5, 0.15, 32, 6); s.torus(steel('#505458'), 0, 12.6, 0, 5.5, 0.15, 32, 6)
    for i in range(16):
        a = i * TAU / 16; s.rod(steel('#505458'), (math.cos(a) * 5.5, 12, math.sin(a) * 5.5), (math.cos(a + 0.2) * 5.5, 12.6, math.sin(a + 0.2) * 5.5), 0.04, 4)
    for i in range(4):
        a = i * PI / 2 + 0.78; p = (math.cos(a) * 5.5, 11.8, math.sin(a) * 5.5)
        s.ball(lampglow('#fff0e0', 8), *p, 0.25, 8); s.key(p, (0, 0.9, 0), '#fff0e0', 22, 45, vol=1.0); s.shaft(p, '#fff0e0', 3, 12.3, 0.05, to=(0, 0.9, 0))
    for i in range(8):
        a = i * 0.785; c = ['#ff4050', '#ffb070', '#4070ff', '#c0d0ff'][i % 4]; p = (math.cos(a) * 15, 9, math.sin(a) * 15)
        s.lamp(*p, c, 14, r=18, key=False, rad=1); s.ball(lampglow(c, 6), *p, 0.3, 8)
        if i % 2 == 0: s.shaft(p, c, 2.5, 14, 0.06, to=(math.cos(a + 1) * 6, 0, math.sin(a + 1) * 6), sweep=0.25)
    s.key((-6, 8, 4), (0, 1, 0), '#ff4050', 14, 50); s.key((6, 8, -4), (0, 1, 0), '#4080ff', 14, 50)
    with s.at(0, 0, -16.8):
        s.box(iron(), -4, 4, -0.3, 4, 6.4, 0, 0.02); s.neon("SAMMI'S", '#ff3050', 0, 5.2, 1.6, i=8, f='monoton')
        for o in (-3.5, 3.5): s.rod(iron(), (o, 0, -0.15), (o, 4, -0.15), 0.1)
    for a in (-1.2, 1.2):
        with s.at(math.sin(a) * 16.5, 0, -math.cos(a) * 16.5, -a): s.monitor('media0' if a < 0 else 'game2', 0, 7, 5, 3.5, i=10, d=0.3)
    s.box(lampglow('#ffd8a0', 1.5), -1.5, 0, 25.3, 1.5, 3, 25.4, 0)
    for _ in range(12): s.fdecal(R.choice(['stain', 'oil', 'dirt']), R.uniform(-12, 12), R.uniform(-12, 12), 2.5, ry=R.uniform(0, 6), a=0.6)
    s.litter(-12, -12, 12, 12, 60)
    s.probe(0, 3, 8)
    s.vista((8, 3, 13), (0, 4, 0)); s.cam((3, 1.8, 9), (0, 2, 0))


def crane(s, x, z):
    m = enamel('#8a3a20')
    with s.at(x, 0, z), s.mode(lit='vl'):
        for dx in (-5, 5):
            for dz in (-5, 5): s.cb(m, dx, 0, dz, 0.9, 30, 0.9, 0)
            s.beam(m, (dx, 2, -5), (dx, 28, 5), 0.4, 0.4, 0); s.beam(m, (dx, 2, 5), (dx, 28, -5), 0.4, 0.4, 0)
        for dz in (-5, 5): s.beam(m, (-5, 14, dz), (5, 14, dz), 0.6, 0.6, 0); s.beam(m, (-5, 29, dz), (5, 29, dz), 0.8, 0.8, 0)
        for dz in (-1.5, 1.5):
            s.beam(m, (-15, 31, dz), (40, 31, dz), 0.6, 1.2, 0); s.beam(m, (-15, 33, dz), (40, 32.5, dz), 0.4, 0.4, 0)
            for i in range(11): s.beam(m, (-15 + i * 5, 31, dz), (-12.5 + i * 5, 32.8, dz), 0.25, 0.25, 0)
            s.beam(m, (-3, 30, dz * 3), (0, 46, dz), 0.6, 0.6, 0); s.beam(m, (3, 30, dz * 3), (0, 46, dz), 0.6, 0.6, 0)
            s.rod(iron(), (0, 46, dz), (38, 32.5, dz), 0.1, 4); s.rod(iron(), (0, 46, dz), (-14, 33, dz), 0.1, 4)
        s.cb(enamel('#c8c8c0'), -10, 31.5, 0, 7, 4, 5, 0); s.cb(enamel('#c8c8c0'), 18, 28, 0, 3, 2.5, 3, 0)
        s.rod(iron(), (18, 28, 0), (18, 14, 0), 0.05, 4); s.cb(enamel('#c8a020'), 18, 13.5, 0, 2.4, 0.5, 6, 0)
        s.ball(Mat('plain', '#ff2010', e=10, mode='pulse', x=0.2, z=1.0), 0, 46.5, 0, 0.5, 8)


@world('port')
def port(s):
    R = s.R; s.sound('port', 'sad'); s['open'] = True
    outdoor(s, 3, (-14, 0, -24, 14, 8, 24), 0.8); s.volcell = 2.5
    s.hdri('dusk2', 1.0, face=(1, 0, -0.4), sat=0.6, ground='#404048'); s.sun((1, 0.25, -0.4), '#ffc8a0', 1.6)
    s.mood('day', wet=0.7, refl=0, reflK=0.8, fog=('#8c8490', 0.0045, 0.75), skyFog=0.7, env='dawn', facade=[0.22, 0.22, 0.26, 1], grime=0.5, wear=0.8, grade=dict(sat=0.8, bloom=0.06, contrast=1.08), vol=dict(d=0.004))
    s.floor(Mat('asphalt2', '#c0c0c8', mode='wet'), -30, -50, 12, 50)
    with s.mode(lmk=0.15): s.floor(Mat('asphalt2', '#c0c0c8', mode='wet'), -120, -120, -30, 120); s.floor(Mat('asphalt2', '#c0c0c8', mode='wet'), -30, 50, 12, 120); s.floor(Mat('asphalt2', '#c0c0c8', mode='wet'), -30, -120, 12, -50)
    s.box(Mat('concrete', '#606060'), 11.5, -4, -120, 12.1, 0.03, 120, 0)
    s.sea(12, -700, 700, 700, -1.5, '#141c24', 0.35, 0.5)
    s.fence((10.3, -40), (10.3, -19)); s.fence((10.3, -13), (10.3, 40))
    s.put('cont0', -7.75, 0, -7); s.put('cont1', -7.75, 0, 7); s.put('cont3', -7.75, 2.6, 7)
    for i in range(6):
        for j in range(8):
            x = -15 - i * 2.8; z = -45 + j * 13
            for t in range(R.randint(1, 4)): s.put(f'cont{R.randrange(5)}', x, t * 2.6, z, R.choice([0, PI]), far=1, lit='p' if i > 1 else 's')
    crane(s, 4, -48); crane(s, 4, 34)
    for z in (-2, 18, -26):
        s.cyl(steel('#555a60'), -11, 0, z, 0.2, 14, 8, r2=0.12); s.cb(iron(), -11, 14, z, 0.6, 0.5, 2.4, 0.02); s.panel(lampglow('#e0f0ff', 10), -10.69, 14.25, z, 2.2, 0.35, E_)
        s.key((-10.5, 14, z), (0, 0, z), '#d0e0ff', 150, 90, vol=0.5)
    for z in range(-40, 41, 10):
        if abs(z + 16) > 4: s.put('bollard', 11.2, 0, z, 0, 1.4)
    s.box(Mat('rplanks'), 12, -0.25, -18, 23, 0, -14, 0.01)
    for x in range(13, 24, 3):
        for z in (-18, -14): s.cyl(wood('#3a2c20'), x, -4, z, 0.15, 4.8, 8)
    s.put('hover', 30, -2.0, -16, 0.2, 1.1, anim=dict(bob=0.08, f=1.0))
    for _ in range(40): s.add(Mat('foam', '#d8d8d8'), rbox(R.uniform(0.2, 0.8), 0.15, R.uniform(0.2, 0.6)), xf(R.uniform(14, 70), -1.5, R.uniform(-60, 60), R.uniform(0, 6)))
    for i in range(8): s.put('gull', 25, 10 + i, -10, 0, 1.3, anim=dict(orbit=[25, -10, 10 + i * 2, 0.3], ph=i * 0.8, bob=1.0, bank=0.3), nocast=True, lit='p')
    s.put('buoy', 45, -2, 10); s.put('buoy', 60, -2, -50)
    s.scatter(['barrel', 'barrel2', 'pallet', 'cone', 'cargo4'], -12, -20, -10, 20, 8, lod=0)
    for z in (-12, 0, 12): s.fdecal('oil', R.uniform(-5, 5), z, 3, ry=z)
    for z in range(-40, 40, 6): s.box(paint('#c8a020', 0.7), 8.8, 0, z, 9.0, 0.005, z + 3, 0)
    s.arcology(-320, -150, 1.3, e=0.8, on=0.25); s.arcology(-280, 130, 1.0, e=0.8, on=0.25); s.skyline(-150, 0, 60, 220, 30, a0=1.8, a1=4.4, on=0.25, e=0.9, dress=True, roof=Mat('plain', '#2a2a30', e=1.0, mode='back'))
    s.probe(0, 2, 0)
    s.vista((-4, 2.5, 14), (15, 3, -16)); s.cam((2, 1.8, 5), (-10, 3, -10))
