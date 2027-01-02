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
        s.hdri('overcast', 0.7, show=False, tint='#8098d0'); s.env['bounce'] = 1.4
        s.skyfx('atmos', top='#4a4e58', hor='#8a8c94', bot='#202024', k=0.5, p=[0.75, 0.25, 0.12, 0])
        s.mood('night', wet=1.15, rain=0 if empty else 1, refl=0, reflK=1.1, fog=('#1a1c2a', 0.011, 1.0), rim=['#ff70a0', 0.15], facade=[0.6, 0.6, 0.7, 1],
               vol=dict(d=0.012, amb=0.6, lights=0.9), rooms=0.9,
               grade=dict(sat=0.5, contrast=1.04, lift=[0.003, 0.003, 0.004]) if empty else dict(sat=1.12, contrast=1.06, vig=0.36, streak=0.35, bloom=0.08, lift=[0.002, 0.002, 0.004], shadows=[0.92, 0.98, 1.1]))
        if not empty: s.weather('rain', 3600 if late else 2400, '#8090b0')
        s.xk = 1.5; s.knee = 3.5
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
    for _ in range(16): s.fdecal(R.choice(['crack0', 'crack1', 'oil', 'stain']), R.uniform(-3.5, 3.5), R.uniform(-60, 12), R.uniform(1.5, 3), ry=R.uniform(0, 6), a=0.55)
    for z in range(10, -64, -12): s.fill(0, 6, z, '#7088c8', 4 * max(lit, 0.5), 12)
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


def backdoor(s, o, c, k, room='ramen', i=3.0):
    """A service door standing open on a lit kitchen; needs a 1.1 x 2.2 hole 0.6 deep."""
    s.panel(winmat(c, 1.3, room, 1, (o * 7.3) % 1), o, 1.1, -0.58, 1.1, 2.2)
    s.rectframe(iron('#3a3c40'), o, 1.1, 1.1, 2.2, 0.07, 0.06, bottom=False)
    with s.at(o - 0.6, 0, 0.08, -1.35): s.box(enamel('#5a6468'), 0, 0, -0.02, 0.9, 2.15, 0.02, 0.005)
    s.box(iron('#303236'), o - 0.8, 2.45, 0, o + 0.8, 2.51, 0.6, 0)
    s.ceil(lampglow(c, 5), o - 0.3, 0.25, o + 0.3, 0.35, 2.445)
    s.halo_(o, 2.4, 0.02, 1.0, c, 0.12)
    s.key((o, 2.3, 0.4), (o, 0, 1.8), c, i * k, 100, vol=0.6)
    s.wash((o, 1.2, 0.2), 1.0, 2.0, (0, -0.1, 1), c, i * 0.6 * k, key=False)


def chibawall(s, Q, w, mat, k, t):
    hw = w / 2; sg = Q.choice([-1, 1]); o = sg * (hw - 2.0); free = -sg * (hw - 1.6)
    c = Q.choice(['#ffb870', '#ffc890', '#b8f0d8', '#ffd8a8'])
    if t == 0:
        s.wallface(mat, -hw, hw, 0, 3.6, [(o, 0, 1.1, 2.2)], 0.6); backdoor(s, o, c, k, Q.choice(['ramen', 'sushi', 'storage']))
        s.put('ch_gas', o - sg * 1.5, 0, 0.2); s.put('ch_exhaust', free, 0, 0); s.decal('soot', free, 1.6, 1.2, 1.2, a=0.7)
        s.put('ch_keg', o + sg * 1.2, 0, 0.25)
    elif t == 1:
        o = sg * (hw - 2.2); free = -sg * (hw - 1.3)
        s.wallface(mat, -hw, hw, 0, 3.6, [(o, 0, 2.8, 2.7)], 0.2)
        s.quad(Mat('rshutter') if Q.random() < 0.5 else Mat('shutter', '#56605c'), (o - 1.4, 0, -0.18), (2.8, 0, 0), (0, 2.7, 0))
        s.box(iron('#303236'), o - 1.5, 2.7, -0.2, o + 1.5, 3.0, 0.2, 0.01); s.decal(f'tag{Q.randrange(8)}', o, 1.3, 2.4, z=-0.17, a=0.85)
        s.collage(free, 1.6, 1.6, 1.5, 'ch_flyers'); s.sconce(o, 3.25, 2400, 1.5 * k, 'bulk')
    elif t == 2:
        s.wallface(mat, -hw, hw, 0, 3.6, [(o, 1.1, 1.8, 1.1)], 0.3)
        s.window(o, 1.65, 1.8, 1.1, c, 1.3, Q.choice(['ramen', 'storage', 'hacker']), recess=0.3, cols=2, light=2.5 * k, frame=iron())
        s.quad(Mat('bars', '#2a2a2c'), (o - 0.9, 1.1, 0.04), (1.8, 0, 0), (0, 1.1, 0))
        s.put('ch_ac', o, 2.85, 0); s.put('ch_ac', free, 2.6, 0, 0, 1.1); s.put('powerbox', free, 1.4, 0, 0, 0.7, lod=1)
        s.conduit([(free, 1.6, 0.05), (free, 2.25, 0.05)], 0.02); s.conduit([(free - sg * 0.15, 1.4, 0.05), (-sg * hw, 1.4, 0.05)], 0.02)
        s.decal('ruststain', free, 1.6, 0.8, 1.4, a=0.6)
    else:
        s.wallface(mat, -hw, hw, 0, 3.6)
        s.patchwork(o - 1.5, o + 1.5, 0.2, 2.9, [Mat('corr', '#5a6064'), Mat('rcorr', '#a0a0a0'), Mat('corr', '#4a5a6a')], 5, d=0.03)
        s.put('ch_exhaust', free, 0, 0); s.decal(f'tag{Q.randrange(8)}', o, 1.4, 2.2, z=0.08, a=0.8)
        s.pipes((-hw, 3.15, 0.12), (hw, 3.15, 0.12), 3, 0.045, side=(0, 1, 0))
    s.footgrime(-hw, hw, 0.8, 0.8)


def sidecut(s, w, mat, c, k, floor, kind='chiba'):
    """A narrower passage running off the alley, with light at its end."""
    lw = 2.4; L_ = 10
    s.wallface(mat, -w / 2, w / 2, 0, 3.6, [(0, 0, lw, 3.0)])
    s.alcove(0, lw, 3.0, L_, mat.k(0.8), floor, paint('#1c1c1e', 0.8))
    s.panel(winmat(c, 1.6, 'bar' if kind == 'chiba' else 'spiceshop', 1, 0.4), 0, 1.3, -L_ + 0.03, lw - 0.3, 2.6)
    for sx in (-1, 1):
        with s.at(sx * lw / 2, 0, -L_ / 2, -sx * PI / 2):
            s.window(-1.5 * sx, 1.6, 1.2, 1.0, '#ffc890', 1.0, 'storage', frame=iron())
            s.pipes((-4.5, 2.6, 0.08), (4.5, 2.6, 0.08), 2, 0.04, side=(0, 1, 0))
    if kind == 'chiba':
        for q in range(4): s.chochin(q % 2 * 2, (0.6 if q % 2 else -0.6), 2.5, -1.8 - q * 2.2, 0.8)
        s.put('ch_crates', 0.85, 0, -1.2, 1.5); s.put('ch_crates2', 0.85, 0, -1.8, 1.4); s.put('bag', -0.8, 0, -3, 1, lod=1)
        s.box(iron(), -lw / 2, 2.95, -0.1, lw / 2, 3.05, 0.05, 0)
    else:
        for q in range(3): s.put('mlamp1', 0, 3.0, -2 - q * 3, 0, 1.0, light=0)
        s.put('keg', 0.75, 0, -1.5); s.archway(Mat('ashlar', '#8a8478'), 0, lw, 2.3, 0.4, 0.35, z=-0.1, top=3.9, pointed=True)
    s.lamp(0, 2.3, -6, c, 4 * k, r=7, key=False); s.key((0, 2.6, -3), (0, 0, 2.5), c, 5 * k, 60, vol=0.8)


def stonewall(s, Q, w, mat, k, t):
    """Old Istanbul masonry: grilled jewellers' windows, arched doors, blind arcades."""
    hw = w / 2; o = Q.uniform(-0.6, 0.6); trim = Mat('ashlar', '#8a8478'); ir = iron('#1c1c1e')
    if t == 0:
        xs = [-hw / 2, hw / 2]; s.wallface(mat, -hw, hw, 0, 3.6, [(x, 0.8, 1.5, 1.7) for x in xs], 0.35)
        for j, x in enumerate(xs):
            on = j == int(w * 10) % 2
            s.panel(winmat('#ffd0a0', 1.0, 'pawn', 1.0 if on else 0.0, Q.random()), x, 1.65, -0.33, 1.5, 1.7)
            s.quad(Mat('bars', '#1c1c1e'), (x - 0.75, 0.8, -0.05), (1.5, 0, 0), (0, 1.7, 0)); s.rectframe(ir, x, 1.65, 1.5, 1.7, 0.04, 0.04, -0.07)
            s.rectframe(trim, x, 1.65, 1.5, 1.7, 0.16, 0.08); s.box(trim, x - 1.0, 2.66, 0, x + 1.0, 2.8, 0.16, 0.01)
            if on: s.wash((x, 1.65, 0.3), 1.4, 1.6, (0, -0.2, 1), '#ffd0a0', 2.5 * k, key=False)
        s.csign(Q.choice(['KUYUMCU', 'SARRAF', 'ANTIKA']), 0, 3.15, 0.4, fg='#d8c090', bg='#1c2420', e=0.12, f='serif', d=0.04)
        s.box(trim, -hw, 0, 0, hw, 0.4, 0.08, 0.01, skip='z')
    elif t == 1:
        s.wallface(mat, -hw, hw, 0, 3.6, [(o, 0, 1.6, 3.0)], 0.45)
        s.archway(trim, o, 1.6, 2.2, 0.6, 0.3, z=-0.15, top=3.4)
        s.box(wood('#3a2618'), o - 0.8, 0, -0.5, o + 0.8, 3.0, -0.44, 0)
        s.panels(wood('#4a3020'), o - 0.7, o + 0.7, 0.1, 2.1, 2, 3, gap=0.06, d=0.03, z=-0.44)
        s.box(lampglow('#ffc080', 2.0), o - 0.6, 2.25, -0.44, o + 0.6, 2.9, -0.43, 0)
        for q in (-0.3, 0, 0.3): s.box(ir, o + q - 0.02, 2.2, -0.43, o + q + 0.02, 3.0, -0.4, 0)
        s.lamp(o, 2.5, 0.6, 2600, 2.0 * k, r=5)
        for a, b in ((-hw, o - 1.1), (o + 1.1, hw)): s.box(trim, a, 0, 0, b, 0.4, 0.08, 0.01, skip='z')
    elif t == 2:
        s.wallface(mat, -hw, hw, 0, 3.6, [(o, 0.6, 2.6, 2.1)], 0.7)
        s.panel(winmat('#ffc898', 1.1, 'spiceshop', 1, Q.random()), o, 1.65, -0.68, 2.6, 2.1)
        s.rectframe(wood('#2a1a10'), o, 1.65, 2.6, 2.1, 0.1, 0.1); s.box(wood('#2a1a10'), o - 0.03, 0.6, -0.5, o + 0.03, 2.7, -0.45, 0)
        s.box(wood('#2a1a10'), o - 1.3, 0.6, -0.7, o + 1.3, 0.75, -0.1, 0)
        for q in range(4): s.lathe(Mat('plain', ['#a04018', '#c08a20', '#6a5a20', '#8a2a18'][q], 0.9), o - 0.95 + q * 0.63, 0.75, -0.3, [(0.25, 0), (0.12, 0.18), (0, 0.28)], 10)
        s.awning(o, 3.35, 3.0, 0.9, 0.4, Q.choice(['#6a2420', '#2a4a3a', '#7a5a2a']), True)
        s.wash((o, 1.7, 0.3), 2.4, 1.8, (0, -0.3, 1), '#ffc898', 4 * k)
        s.box(trim, -hw, 0, 0, hw, 0.4, 0.08, 0.01, skip='z')
    else:
        s.wallface(mat, -hw, hw, 0, 3.6)
        n = max(2, int(w / 2.8))
        for j in range(n):
            x = -hw + (j + 0.5) * w / n; aw = min(w / n - 0.8, 1.9)
            s.archway(trim.k(0.85), x, aw, 1.8, 0.24, 0.3, z=0.12, top=3.5, pointed=True)
            if j == 1:
                s.panel(art.M('iznik', '#a0a0a0'), x, 1.6, 0.01, 1.1, 1.1); s.box(trim, x - 0.55, 0, 0, x + 0.55, 0.7, 0.35, 0.03); s.rod(brass(), (x, 1.0, 0), (x, 1.0, 0.22), 0.02)
    s.footgrime(-hw, hw, 0.9, 0.7, 0.085)


def tenement(s, Q, w, mat, t, h):
    """Ground floor of a walk-up in high summer."""
    hw = w / 2; sg = Q.choice([-1, 1]); o = sg * (hw - 2.0); trim = Mat('ashlar', '#c8b8a0')
    if t % 2 == 0:
        s.wallface(mat, -hw, hw, 0, 3.6, [(o, 0.45, 1.3, 2.2), (-o, 1.0, 1.4, 1.7)], 0.3)
        s.box(trim, o - 1.0, 0, -0.3, o + 1.0, 0.45, 0.15, 0.01); s.box(trim, o - 1.0, 0, 0.15, o + 1.0, 0.22, 0.4, 0.01)
        with s.at(o, 0.45, -0.3): s.door(0, 1.1, 2.1, mat=paint(Q.choice(['#2a5a4a', '#7a2a20', '#2a4068']), 0.5))
        s.box(trim, o - 0.9, 2.65, 0, o + 0.9, 2.9, 0.2, 0.02)
        s.awning(o, 3.4, 2.0, 0.9, 0.35, Q.choice(['#c04a30', '#2a7a6a', '#d8a030']), True)
        wins = [-o]
    else:
        wins = [-hw / 2, hw / 2]; s.wallface(mat, -hw, hw, 0, 3.6, [(x, 1.0, 1.4, 1.7) for x in wins], 0.3)
        s.put('ivy', 0, 0, 0.05, 0, 0.6)
    for x in wins:
        s.window(x, 1.85, 1.4, 1.7, '#ffe0b0', 0.8, 'flat', on=0.6, recess=0.3, cols=2, rows=2, frame=paint('#d8d0c0'), curtain=None)
        s.box(trim, x - 0.9, 2.75, 0, x + 0.9, 2.95, 0.12, 0.02)
        s.box(wood('#6a4a30'), x - 0.75, 0.65, 0, x + 0.75, 0.9, 0.3, 0.01)
        for q in (-0.4, 0.1, 0.45): s.put(Q.choice(['bougain', 'bush3']), x + q, 0.85, 0.2, q * 3, 0.28, lod=1)
    s.box(trim, -hw, 3.5, 0, hw, 3.75, 0.18, 0.02, skip='z')
    s.footgrime(-hw, hw, 0.7, 0.6)


def fireescape(s, h, x=0.0):
    m = iron('#2e2a28'); x0, x1 = x - 1.7, x + 1.7
    for j, y in enumerate(np.arange(4.3, h - 2, 3.2)):
        s.box(m, x0, y, 0, x1, y + 0.05, 1.1, 0)
        s.quad(Mat('bars', '#2e2a28'), (x0, y, 1.1), (3.4, 0, 0), (0, 0.95, 0)); s.box(m, x0, y + 0.95, 1.08, x1, y + 1.0, 1.12, 0)
        for xx in (x0, x1): s.quad(Mat('bars', '#2e2a28'), (xx, y, 0), (0, 0, 1.1), (0, 0.95, 0)); s.beam(m, (xx, y - 0.8, 0), (xx, y, 1.0), 0.04, 0.04, 0)
        if y + 3.2 < h - 2:
            a, b = (x0 + 0.3, x1 - 0.3) if j % 2 else (x1 - 0.3, x0 + 0.3)
            for o in (0.4, 0.95): s.beam(m, (a, y, o), (b, y + 3.2, o), 0.04, 0.12, 0)
            for q in range(1, 11): t = q / 11; xx = a + (b - a) * t; s.box(m, xx - 0.1, y + t * 3.2, 0.4, xx + 0.1, y + t * 3.2 + 0.03, 0.95, 0)
        if j == 0: s.put('potplant', x1 - 0.4, y + 0.05, 0.5, 1, 0.6, lod=1, lit='p')


def washing(s, a, b, cols, sag=0.4):
    R = s.R; P = catenary(a, b, sag, 9); s.tube(rubber('#504840'), P, 0.008, 4, caps=False); d = norm(A(b) - A(a)); d[1] = 0; d = norm(d)
    for p in P[1:-1]:
        if R.random() < 0.2: continue
        w_, h_ = R.uniform(0.4, 0.65), R.uniform(0.5, 1.0); q = quad(p - d * w_ / 2 - (0, h_, 0), d * w_, (0, h_, 0), 5, 4)
        n_ = A((-d[2], 0, d[0])); f = (0.06 * np.sin((q.P @ d) * 16 + p[2]) + 0.08) * (1.1 - (q.P[:, 1] - p[1] + h_) / h_)
        q.P += f[:, None] * n_; two(s, cloth(R.choice(cols)), resmooth(q))


@world('alley', share={'rain': '', 'dark': 'istanbul'})
def alley(s):
    v = s.v; R = s.R; ist = v in ('istanbul', 'dark'); dark = v == 'dark'; summ = v == 'summer'; rain = v in ('rain', 'istanbul'); chiba = not ist and not summ
    s.sound('rain' if rain else 'summer' if summ else 'alley', 'eerie' if summ else 'istanbul' if v == 'istanbul' else 'tense')
    outdoor(s, 6, (-5, 0, -34, 5, 7, 14)); s.lmmax = 1024; s.maxpts = 20000
    k = 0.3 if dark else 0 if summ else 1
    if summ:
        s.hdri('clear', 1.4, face=(0.5, 0, 0.6)); s.sun((0.35, 1, 0.55), '#ffd8a0', 6.0); s.xk = 1.5; s.env['bounce'] = 1.6
        s.mood('day', fog=('#e0c8a0', 0.005, 0.6), skyFog=0.2, vol=dict(d=0.007, sun=1.4, amb=0.5), grime=0.4,
               grade=dict(sat=1.12, contrast=1.1, bloom=0.1, vig=0.5, shadows=[0.9, 0.98, 1.12], highs=[1.08, 1.02, 0.9]))
        s.weather('motes', 300, '#ffe0b0', 14)
    elif ist:
        s.hdri('overcast', 0.5 if dark else 0.9, show=False, tint='#7088c8')
        s.skyfx('atmos', top='#3a4458', hor='#6a7488', bot='#202024', k=0.12 if dark else 0.3, p=[0.75, 0.25, 0.12, 0])
        s.mood('night', wet=1.1, rain=0 if dark else 1, refl=0, fog=('#0c1220' if dark else '#141c2c', 0.014 if dark else 0.011, 1.0),
               vol=dict(d=0.008, amb=0.4, lights=0.6), rim=['#90a8d8', 0.2], grade=dict(sat=0.85, contrast=1.12, shadows=[0.88, 0.97, 1.14], highs=[1.04, 1.0, 0.95]))
        if dark: s.xk = 0.95; s.look(emit=0.5, rooms=0.4); s.grade(contrast=1.05, vig=0.4, sat=1.0, lift=[0.001, 0.0015, 0.003])
        else: s.xk = 2.3; s.knee = 4; s.weather('rain', 3000, '#90a0c0', 18)
    else:
        s.hdri('overcast', 0.6, show=False, tint='#7090c8')
        s.skyfx('atmos', top='#4a4e58', hor='#8a8c94', bot='#202024', k=0.45, p=[0.75, 0.25, 0.12, 0])
        s.mood('night', wet=1.2, rain=1, refl=0, reflK=1.1, fog=('#10141e', 0.012, 1.0), vol=dict(d=0.01, amb=0.4, lights=0.7), rim=['#ff6080', 0.18], facade=[0.6, 0.6, 0.7, 1],
               grade=dict(sat=1.0, contrast=1.06, streak=0.3, lift=[0.002, 0.002, 0.004], shadows=[0.9, 0.98, 1.12]))
        s.xk = 1.65; s.knee = 4
        s.weather('rain', 3600 if rain else 1400, '#90a0c0', 18)
    fl = Mat('cobble', '#a0a4ac', mode='wet') if ist else Mat('paving', '#d8c8b0') if summ else Mat('asphalt2', '#a0a0a8', mode='wet')
    s.floor(fl, -5, -45, 5, 25)
    # (from z, to z, setback, kind)
    plan = {1: [(22, 12, 0, 'far'), (12, 5, 0, 1), (5, -2.5, 0.7, 'hero'), (-2.5, -7.5, 0, 'hide'), (-7.5, -11.5, 0, 'cut'), (-11.5, -17, 0, 'door'), (-17, -24, 0.6, 2), (-24, -31, 0, 0), (-31, -42, 0, 'far')],
            -1: [(22, 11, 0, 'far'), (11, 4, 0, 2), (4, -2.5, 0.5, 0), (-2.5, -7, 0, 'win'), (-7, -13.5, 1.0, 'bay'), (-13.5, -19.5, 0, 2), (-19.5, -29, 0.8, 'yard'), (-29, -34, 0, 'cut'), (-34, -42, 0, 'far')]}
    for sd in (-1, 1):
        for n, (z0, z1, back, t) in enumerate(plan[sd]):
            cz, w = (z0 + z1) / 2, z0 - z1; Q = random.Random(n * 7 + sd); near = t != 'far'
            h = Q.uniform(10, 17)
            if summ: h = (Q.uniform(7, 8) if near else 7) if sd > 0 or z0 > 20 else Q.uniform(13.3, 16.5)
            if ist: h = Q.uniform(9, 14)
            mat = Q.choice([Mat('byz', '#b0aca4'), Mat('rstone', '#a8a8a4'), Mat('stucco', '#8a8478'), Mat('oldplaster', '#b0b0b0')]) if ist else Q.choice([Mat('brick', '#f0c8a8'), Mat('peel', '#f0d8b0'), Mat('stucco', '#e0b888'), Mat('stucco', '#d89070')]) if summ else Q.choice([Mat('grime', '#a0a0a0'), Mat('concrete2', '#b0b0b8'), Mat('brick2', '#a0a0a0'), Mat('concrete', '#6a6a70')])
            deep = t in ('cut', 'yard')
            with s.at(sd * (2.9 + back), 0, cz, W_ if sd > 0 else E_):
                with s.mode(lmk=0.2):
                    s.box(mat.k(0.8), -w / 2, 3.6, -11, w / 2, h, -0.35, 0, skip='zZ')
                    if not deep: s.box(mat.k(0.8), -w / 2, 0, -11, w / 2, 3.6, -0.8, 0, skip='yzYxX')
                    for sx in (-1, 1): s.box(mat.k(0.8), sx * w / 2 - 0.01, 0, -11, sx * w / 2 + 0.01, 3.6, 0, 0)
                    s.box(mat.k(0.7), -w / 2, h, -0.35, w / 2, h + 0.5, 0.15, 0, skip='y')
                if chiba: s.storeys(w, 3.6, h, mat, Q, 1, near, Q.choice(['grid', 'grid', 'balc']) if w > 5 else 'grid')
                else: s.upper(w, 3.6, h, mat, 'tall', 0.0 if summ else 0.22, 1.1, '#ffd0a0', detail=near, frame=wood('#2a1c14') if ist else paint('#e0d8c8'))
                if not near:
                    s.wallface(mat, -w / 2, w / 2, 0, 3.6); continue
                s.cyl(iron('#3a3a3a'), -w / 2 + 0.15, 0, 0.1, 0.05, h, 6, caps='')
                s.decal(Q.choice(['leak', 'leak2']), Q.uniform(-1, 1), h - 1.0, 3.5, 1.8, a=0.6)
                if isinstance(t, int):
                    if chiba: chibawall(s, Q, w, mat, k, t)
                    elif ist: stonewall(s, Q, w, mat, k, t)
                    else: tenement(s, Q, w, mat, t + n, h)
                    if summ and (n % 2 == 0 or sd < 0): fireescape(s, h)
                    if ist and n % 2 == 1:
                        y = 4.4; ww = 3.4; wd = wood(Q.choice(['#5a3c28', '#4a5a58', '#6a3a2a']))
                        s.box(wd, -ww / 2, y, 0, ww / 2, y + 2.6, 0.9, 0.02); s.eave(0, y + 3.1, ww + 0.4, 1.15, 0.45, Mat('croof'))
                        for o in (-1, 0, 1): s.window(o * ww / 3, y + 1.4, ww / 3 - 0.3, 1.6, '#ffd0a0', 1.1, 'parlor', on=1.0 if o == 0 else 0.0, frame=wood('#2a1a10'), z=0.9, cols=2, rows=2, sill=False)
                        for sx in (-1, 1):
                            with s.at(sx * ww / 2, 0, 0.45, sx * PI / 2): s.window(0, y + 1.4, 0.5, 1.5, '#ffd0a0', 1.0, 'parlor', on=1.0 if sx == sd else 0.0, frame=wood('#2a1a10'), sill=False)
                        for o in (-1, 1): s.beam(wd, (o * ww / 3, y - 0.9, 0), (o * ww / 3, y, 0.8), 0.12)
                    if ist: s.box(Mat('ashlar', '#8a8478'), -w / 2, 3.5, 0, w / 2, 3.7, 0.15, 0.01, skip='z')
                    continue
                if t == 'cut':
                    if summ:
                        s.wallface(mat, -w / 2, w / 2, 0, 3.6, [(0, 0, 2.6, 3.0)]); s.alcove(0, 2.6, 3.0, 8, mat, fl)
                        s.put('bush2', 0, 0, -6.5); s.put('ivy', 0, 0, -7.9); s.quad(Mat('bars', '#2a2a2a'), (-1.3, 0, -0.4), (2.6, 0, 0), (0, 2.2, 0))
                    else: sidecut(s, w, mat, ('#ff5030' if sd > 0 else '#40b0ff') if chiba else '#ffc890', k, fl, 'chiba' if chiba else 'ist')
                    continue
                if t == 'yard':
                    yw = w - 1.6; D = 7.0
                    s.wallface(mat, -w / 2, w / 2, 0, 3.6, [(0, 0, yw, 3.4)])
                    s.alcove(0, yw, 3.4, D, Mat('rstone', '#908c84') if ist else Mat('concrete', '#707070'), fl, paint('#2a2826', 0.8))
                    if ist:   # the scrapyard: headless statues stacked like firewood
                        for i in range(3): s.put('statue', -2.4 + i * 0.9, 0.42, -3.2, 0.1 * i, 0.55, rx=1.57, tint='#a8a8a8')
                        for i in range(2): s.put('statue', -2.0 + i * 0.9, 1.1, -3.3, 0.2 * i, 0.5, rx=1.57, tint='#989898')
                        s.put('ch_drums', 1.8, 0, -2.2, 0.4); s.put('ch_drums', 2.4, 0, -5.2, 2.0, 0.9); s.put('ch_loco', 0.6, 0, -5.8, 0.1, 0.8)
                        s.box(iron('#2a4a38'), -yw / 2, 3.2, -0.2, yw / 2, 3.5, 0.1, 0)
                        for sx in (-1, 1):
                            with s.at(sx * yw / 2, 0, 0, -sx * 1.2): s.quad(Mat('bars', '#2a4a38'), (-sx * 1.8 if sx > 0 else 0, 0, 0), (1.8, 0, 0), (0, 3.0, 0))
                        s.csign('BAHARAT', 0, 3.95, 0.7, fg='#f0f0e0', bg='#1a5a3a', i=2 * k, lc_='#60ff90', f='serif')
                        s.pendant(0, 3.0, -2.5, 3.4, 2800, 1.0 * k, kind='dome'); s.key((1.5, 3.2, -0.8), (-1.5, 0.8, -3.5), '#ffd0a0', 7 * k, 80, vol=0.5)
                        s.key((-3, 3.2, -6), (1, 1, -3), '#7090d0', 4 * k, 80, key=False)
                    elif chiba:
                        s.quad(Mat('shutter', '#5a6068'), (-yw / 2, 2.5, -0.1), (yw, 0, 0), (0, 0.9, 0)); s.box(iron(), -yw / 2, 3.4, -0.2, yw / 2, 3.7, 0.2, 0)
                        s.put('junk0', -2, 0, -6.3); s.put('junk1', 1.5, 0, -6.3); s.put('car', 1.6, 0, -3.2, 0.3); s.put('welder', -2.8, 0, -2.5, 0.8); s.put('generator', -1.5, 0, -1.5, 0.4)
                        s.fluor(0, 3.4, -3, 2.4, '#c0e0ff', 5 * k, drop=0.2); s.wash((0, 1.8, 0.2), 5, 2, (0, -0.2, 1), '#a0c8ff', 4 * k)
                        s.widesign(0, 0, 4.2, 3.2, 0.05, light=1.5 * k)
                    else:
                        s.put('parkbench', 0, 0, -5.5); s.put('bush2', -2.5, 0, -5.5); s.put('bougain', 2.5, 0, -5); s.put('ivy', 0, 0, -6.9, 0, 0.85)
                        s.fence((-yw / 2, -0.3), (-1, -0.3), 1.4, 'bars'); s.fence((1, -0.3), (yw / 2, -0.3), 1.4, 'bars')
                    continue
                # plain runs with one feature each
                if t == 'win':
                    s.wallface(mat, -w / 2, w / 2, 0, 3.6, [(0.25, 2.0, 1.3, 1.2)], 0.25)
                    s.window(0.25, 2.6, 1.3, 1.2, '#ffd090', 1.5, 'flat', cols=2, light=2.5 * k, recess=0.25, frame=wood('#5a4030') if not chiba else iron('#3a3c40'))
                    if summ:
                        s.box(Mat('ashlar', '#c8b8a0'), -0.6, 3.25, 0, 1.1, 3.42, 0.2, 0.02); s.put('ivy', -1.5, 0, 0.05, 0, 0.5)
                        s.key((0.25, 5, 5), (0.25, 2.8, 0), '#ffd8a0', 3, 40, key=False)
                    elif chiba: s.pipes((-w / 2, 1.2, 0.1), (w / 2, 1.2, 0.1), 3, 0.05, side=(0, 1, 0)); s.decal('tag3', 0.3, 0.7, 1.6, 0.8, a=0.7)
                    else: s.rectframe(Mat('ashlar', '#8a8478'), 0.25, 2.6, 1.4, 1.3, 0.15, 0.1)
                else: s.wallface(mat, -w / 2, w / 2, 0, 3.6)
                s.footgrime(-w / 2, w / 2, 0.8, 0.8)
                if t == 'door':
                    s.door(0.25, kind='panel' if not chiba else 'metal', mat=wood('#6a4a30') if ist else paint('#2a5a4a') if summ else None)
                    if chiba:
                        s.eave(0.25, 3.0, 2.2, 0.8, 0.3, Mat('corr', '#5a5c60')); s.sconce(1.2, 2.2, 2300, 2.0 * k, 'bulk'); s.cstencil('B-14', -1.5, 1.8, 0.4, '#c8c0a0'); s.put('ch_ac', -1.6, 2.9, 0)
                    elif ist: s.archway(Mat('ashlar', '#8a8478'), 0.25, 1.5, 2.2, 0.3, 0.3, z=0.1, top=3.4, pointed=True); s.sconce(1.6, 2.4, 2600, 1.5 * k, 'globe', iron())
                    else: s.awning(0.25, 3.0, 2.0, 0.8, 0.3, '#2a6a8a', True); s.put('ivy', -1.7, 0, 0.05, 0, 0.5)
                elif t == 'hide':
                    if chiba: s.decal('tag5', 0, 2.2, 2.8, a=0.8); s.duct((-w / 2, 3.2, 0.3), (w / 2, 3.2, 0.3), 0.5, 0.4, steel('#707478')); s.widesign(7, 1.2, 2.6, 1.2, 0, e=0)
                    elif ist: s.banner('rug1', 0, 3.2, 1.6, 2.2, 0.06, '#b0a8a0')
                    else: s.put('ivy', 0, 0, 0.05, 0, 0.85)
                elif t == 'hero':
                    if chiba:   # the back of Shiga's sushi stall
                        s.quad(Mat('subway', '#807c74'), (-3.2, 0, 0.01), (6.4, 0, 0), (0, 2.4, 0))
                        s.box(paint('#0a0a0a'), 0.2, 0, 0, 1.8, 2.3, 0.02, 0); s.panel(winmat('#ffc890', 1.4, 'sushi', 1, 0.3), 1.0, 1.15, 0.03, 1.5, 2.25)
                        s.rectframe(iron(), 1.0, 1.15, 1.5, 2.3, 0.08, 0.1, bottom=False); s.curtainjp(1, 1.0, 2.3, 1.5, 0.9, 0.12, e=0.15)
                        s.eave(0, 3.5, 6.6, 1.3, 0.45, Mat('rcorr', '#a0a0a0'))
                        s.put('ch_tinshelf', -0.9, 0, 0.02); s.put('ch_fishtubs', -2.6, 0, 0.3, 0.1); s.put('ch_fishtubs', 2.7, 0, 0.28, -0.1, 0.9)
                        s.widesign(3, 1.0, 2.8, 1.8, 0.02, light=1.0 * k)
                        s.chochin(0, 2.2, 2.6, 1.1, 1.0, 3.1, light=1.5 * k); s.chochin(1, -2.2, 2.6, 1.1, 1.0, 3.1, light=1.5 * k)
                        s.wash((1.0, 1.3, 0.3), 1.4, 2.0, (0, -0.15, 1), '#ffc890', 5 * k)
                        s.fluor(-1.2, 3.3, 0.5, 1.6, '#d0f0e0', 2.5 * k, drop=0.1)
                        s.plume(-0.5, 3.4, 0.6, 3, '#ffc8a0', 0.1)
                        with s.at(3.4, 0, 0.2): s.cblade('寿司', '#ff4020', 0, 4.9, 2.2, i=4 * k, out=1.0)
                    elif ist:
                        s.banner('rug0', -1.8, 3.3, 1.8, 2.6, 0.08, '#b8b0a8'); s.banner('rug2', 0.3, 3.3, 1.6, 2.3, 0.08, '#b8b0a8')
                        s.panel(art.M('brassware', '#c0b8a8'), 2.4, 1.7, 0.02, 2.0, 2.0); s.rectframe(wood('#2a1a10'), 2.4, 1.7, 2.0, 2.0, 0.1, 0.3)
                        s.awning(0, 3.55, 7, 1.2, 0.4, '#5a2420', True)
                        for q, x in enumerate((-2.5, -0.6, 1.3, 2.8)): s.put(('mlamp1', 'mlamp3')[q % 2], x, 3.25, 0.9, q, 0.9, light=0)
                        s.put('ch_teastand', 1.0, 0, 0.5, 0.3); s.put('bvase', 1.8, 0, 0.4); s.put('cpot', -2.8, 0, 0.4); s.put('basket', -1.9, 0, 0.4, 0, 1.5)
                        s.lamp(0, 2.7, 1.0, 2800, 4 * k, r=7); s.key((2, 3, 1.2), (-1, 1.5, 0), 3000, 3 * k, 90, key=False)
                    else:
                        s.put('ivy', 0, 0.3, 0.05, 0, 0.9); s.put('ivy', 2.2, 0, 0.05, 0, 0.6); s.csign('142', -2.3, 2.4, 0.5, fg='#f0e8d0', bg='#2a4a3a', e=0, f='serif')
                        for x in (-3.2, -2.3, 3.1): s.put(Q.choice(['potplant', 'plant']), x, 0, 0.4, x, 0.8)
                        s.put('parkbench', 0.5, 0, 0.4)
                elif t == 'bay':
                    if chiba:
                        s.put('arcade3', -1.0, 0, 0.6, 0.5, rz=0.1, light=0, glow=0.1); s.put('arcade1', -0.3, 0.37, 0.55, 0, rz=-PI / 2, light=0, glow=0)
                        s.put('ch_chipboard', 2.2, 0, 0.5, 0, 0.7); s.put('ch_coil', 2.3, 0, 0.9); s.put('canister', -2.4, 0, 0.4); s.put('canister', -2.0, 0, 0.3, 1)
                        s.collage(1.5, 1.9, 2.2, 1.6, 'ch_flyers'); s.outglyph(1, -3.0, 3.4, 1.2, 0.6, light=3 * k)
                        s.key((-2.5, 3.4, 1.6), (0, 0.8, 0.5), '#40c0ff', 4 * k, 80, vol=0.5)
                    elif ist:
                        s.put('spices', -1.2, 0, 0.6); s.put('keg', 2.3, 0, 0.55, 1); s.stack(['crate'], 2.3, 0.55, 1, 0.3, y=0.87)
                        s.awning(0, 3.3, 6, 1.2, 0.4, '#2a4a3a', True); s.put('mlamp1', -1.2, 3.0, 1.0, 0, 1.0, light=0); s.lamp(-1.2, 2.4, 1.3, 2800, 4 * k, r=6)
                    else:
                        s.put('parkbench', 0, 0, 0.5); s.put('bush', -2.4, 0, 0.6, 0, 0.8); s.put('bougain', 2.4, 0, 0.6, 0, 0.8); s.put('ivy', 0, 0.5, 0.05, 0, 1.0)

    # what closes each end
    if chiba:
        s.front(0, -42, S_, 10, 16, Mat('concrete', '#606068'), 'shop', 'pachinko', '#ff80c0', 1, neon=None, near=True, light=8)
        with s.at(0, 0, -42): s.cneon('BAR', '#30c0ff', 0, 4.3, 1.4, z=0.1, i=4); s.tallsign(6, 3.5, 8, 4, 0.3, light=2)
        s.box(Mat('brick2', '#808080'), -5, 0, 22, 5, 16, 24, 0, skip='y')
        s.skyline(0, -120, 40, 120, 14, h0=40, h1=110, a0=-2.2, a1=-0.9, on=0.35, dress=True)
    elif ist:
        st = Mat('rstone', '#a0a09a')
        with s.at(0, 0, -42):
            s.wallface(st, -6, 6, 0, 14, [(0, 0, 4.4, 6.5)], 1.0); s.archway(Mat('ashlar', '#9a9488'), 0, 4.4, 4.0, 1.4, 0.6, z=-0.3, top=8, pointed=True)
            s.panel(winmat('#ffc890', 1.5, 'spiceshop', 1, 0.5), 0, 3.2, -0.98, 4.4, 6.4); s.wash((0, 3, 0.5), 4, 5, (0, -0.2, 1), '#ffc890', 14 * k)
            s.panel(art.M('iznik', '#a0a0a0'), 0, 9.2, 0.02, 5, 1.6, 0, (0, 0.3, 1, 0.62))
        s.box(st, -5, 0, 22, 5, 14, 24, 0, skip='y')
        sil = far('#1c2230', 1.0, 0.3)
        s.ball(sil, -8, 14, -90, 16, 20, sy=0.8); s.cyl(sil, -8, 0, -90, 17, 14, 16, caps='')
        for x in (-30, 14): s.cyl(sil, x, 0, -80, 1.4, 40, 8, caps=''); s.cyl(sil, x, 30, -80, 2.0, 1.2, 8); s.cyl(sil, x, 40, -80, 1.4, 8, 8, r2=0.05, caps='')
    else:
        s.box(Mat('brick', '#e0c0a0'), -5, 0, -44, 5, 3, -43, 0, skip='y'); s.box(Mat('brick', '#e0c0a0'), -5, 0, 22, 5, 3, 24, 0, skip='y'); s.put('tree3', 0, 0, 30)
        s.put('tree', 0, 0, -48); s.put('tree3', -6, 0, -52, 1); s.put('mapletree', 6, 0, -50, 2); s.put('hedge', 0, 0, -42.3, 0, 1.2)
        s.floor(paint('#4a5a30', 0.9), -40, -120, 40, -44, -0.05)
        for i, x in enumerate((-30, -8, 18, 40)): s.box(Mat('brick', '#d0b8a0'), x - 8, 0, -100, x + 8, 22 + i * 5 % 13, -85, 0, skip='y')
        # a water tower on the roof
        with s.at(-7, 16, -16):
            for sx in (-1, 1):
                for sz in (-1, 1): s.cb(iron(), sx * 1.2, -4, sz * 1.2, 0.15, 7, 0.15, 0)
            s.cyl(wood('#7a6048'), 0, 3, 0, 2, 3.5, 16); s.cyl(iron(), 0, 6.5, 0, 2.2, 1.4, 16, r2=0.05)

    # the two blocked spots
    if ist:
        s.put('keg', 2.2, 0, -4.6); s.put('keg', 2.25, 0, -5.5, 1); s.stack(['crate'], 1.75, -5.1, 3, 1.5); s.stack(['sack'], 2.2, -5.5, 2, 0.4, y=0.87)
        s.put('ch_drums', -2.3, 0, -17.2, -1.57, 0.7)
    else:
        s.put('dumpster', 2.15, 0, -5, W_, 0.95)
        s.put('barrel', -2.2, 0, -17.4); s.put('barrel2', -2.1, 0, -16.6); s.put('crate', -2.2, 0.88, -17.2, 1.4)
    if chiba:
        s.put('ch_chipboard', 1.2, 0, -6.6, 0.5, 0.8, lod=1); s.put('bag', 2.3, 0, -3.6, 1); s.put('bag', 2.4, 0, -6.4, 2, 0.9, lod=1)
        for (x, z) in ((-1.6, -3.5), (-1.8, -20)): s.put('ch_coil', x, 0, z, x * 3, 1.2, lod=1)
        s.put('bin', -2.55, 0, 2.5); s.put('bag', 2.5, 0, -23.5, 1); s.put('bag', -2.6, 0, -0.5, 2, lod=1)
    elif ist:
        s.put('sedan', 0.6, 0, -36, 0.15, light=0); s.put('basket', -2.6, 0, 2.5, 0, 1.5); s.put('cpot', 2.6, 0, -23.4)
    else:
        s.put('nest', -2.6, 2.9, -5, E_, 1.1, tag='@nest', dyn=True); s.put('hydrant', -2.6, 0, 2.5); s.put('bin', 2.6, 0, -23.5)

    # light down the length
    if not summ:
        for j, (z, sd) in enumerate(((7.5, -1), (-6, 1), (-15.5, -1), (-26, 1), (-32, -1))):
            c = ('#ffd0a0' if j % 2 == 0 else '#c8d8ff') if ist else ['#ffb070', '#ffb070', '#90c0ff', '#ffb070', '#90c0ff'][j]
            with s.at(sd * 2.9, 0, z, W_ if sd > 0 else E_): wallamp(s, 0, 4.2, c, (5 if ist else 5) * k, out=0.9, shaft=False, vol=0.6)
            if ist: s.fill(0, 5, z - 4, '#6880c0', 2.6 if dark else 1.4, 10)
        if dark:
            for z in (4, -8, -20): s.key((-2.5, 9, z - 3), (1.5, 0, z), '#7890d0', 14, 60, vol=0.3, key=False)
    # overhead
    if chiba:
        for z in range(12, -40, -5): s.bundle((-3.6, 5.5 + R.random() * 2.5, z), (3.6, 5.5 + R.random() * 2.5, z - 2), 4, 0.6)
        s.bundle((-2.8, 4.6, 12), (-2.8, 4.8, -30), 3, 1.0)
        for z, y in ((-16, 7.5), (-33, 6.5)):   # catwalks
            s.box(iron('#303236'), -3.2, y, z - 0.6, 3.2, y + 0.12, z + 0.6, 0)
            for o in (-0.6, 0.6): s.quad(Mat('bars', '#303236'), (-3.2, y, z + o), (6.4, 0, 0), (0, 1.0, 0)); s.box(iron(), -3.2, y + 1.0, z + o - 0.03, 3.2, y + 1.05, z + o + 0.03, 0)
            s.truss((-3.2, y - 0.2, z), (3.2, y - 0.2, z), 0.3)
        s.pipes((-3.8, 5.2, -21), (3.8, 5.2, -21), 3, 0.1); s.duct((-3.5, 4.6, 8), (3.5, 4.6, 8), 0.7, 0.5, steel('#707478'))
        s.lanternrow((-3.4, 4.3, -4), (3.0, 4.3, -6), 5, 0.4, (0, 2), 0.8, 3 * k)
        s.lanternrow((-3.7, 4.4, -25), (3.0, 4.4, -27), 5, 0.4, (1, 3), 0.8, 3 * k, '#ffb060')
        with s.at(3.5, 0, -18, W_): s.tallsign(2, 0, 5.6, 2.6, 0.4, light=2.5 * k)
        with s.at(-2.9, 0, -15, E_): s.tallsign(0, 0, 6.0, 2.4, 0.3, light=2 * k)
        s.tarp((3.0, 4.2, -12), (3.0, 4.2, -16.5), (0.8, 3.7, -16), (0.8, 3.7, -12.5), cloth('#2a4a6a'), 0.2)
        for (x, z) in ((1, -12), (-0.8, -23)): s.fdecal('manhole', x, z, 0.9); s.plume(x, 0, z, 3.2, '#a0b8e0', 0.09)
        for z in range(10, -40, -7): s.flat(art.M('ch_drain', '#606060'), -2.2, z, 1.0, 0.25, PI / 2)
    elif ist:
        st = Mat('byz', '#a09c94')
        for z in (-11.5, -29):   # flying buttresses
            with s.at(0, 3.6, z): s.archway(st, 0, 6.0, 0.6, 1.0, 1.2, top=5.2, pointed=True)
            s.box(Mat('croof'), -4.2, 8.8, z - 0.7, 4.2, 9.0, z + 0.7, 0.02)
        for z in (6, -3, -20):
            P = catenary((-3.4, 5.6, z), (3.6, 5.6, z - 1), 0.7, 8); s.tube(rubber(), P, 0.012, 4, caps=False)
            for q, p in enumerate(P[2:7:2]): s.put(f'mlamp{(1, 3, 1)[q]}', p[0], p[1], p[2], q, 1.1, light=0)
            s.lamp(0, 4.2, z - 0.5, 2800, 3 * k, r=7, key=False)
        for z in (10, -16, -24): s.cables((-3.6, 7, z), (3.6, 7.5, z - 2), 2, 0.6)
        s.fdecal('manhole2', 0.5, -10, 0.9)
    else:
        cols = ['#f0ece0', '#e05a48', '#4a90c8', '#f0c040', '#f0a0b0', '#70b080', '#ffffff']
        for z in (1, -8, -15, -22, -29): washing(s, (-3.6, 5.0 + R.random(), z), (3.6, 5.2, z - 1.2), cols)
        s.bunting((-3.4, 4.4, -3), (3.0, 4.4, -5), 16, 0.4, 0.3); s.bunting((-3.6, 4.4, -19), (3.6, 4.4, -20), 16, 0.4, 0.3)
        s.put('tree3', 7, 0, -9.5, 0.5, 1.3)
        for _ in range(40):
            sd = R.choice([-1, 1]); s.put(R.choice(['tuft', 'tuft2']), sd * R.uniform(2.6, 2.9), 0, R.uniform(-32, 12), R.uniform(0, 6), R.uniform(0.5, 1.0), lod=1, nocast=True)
        s.litter(-2.5, -30, 2.5, 10, 40, kinds=('leaf',))
    for sx in (-1, 1):
        for z in range(10, -36, -5): s.flat(art.dec('ch_grime', 0.6), sx * 2.5, z, 5.5, 1.0, -sx * PI / 2)
    for _ in range(12): s.fdecal(R.choice(['oil', 'dirt', 'crack1', 'stain']), R.uniform(-2, 2), R.uniform(-30, 10), R.uniform(1, 2.5), ry=R.uniform(0, 6), a=0.7)
    if not summ:
        for _ in range(8): s.debris(R.choice([-1, 1]) * R.uniform(1.8, 2.6), R.uniform(-28, 8), 1.5, 0.7)
        s.litter(-2.5, -30, 2.5, 10, 30, kinds=('paper', 'can', 'butt') if chiba else ('paper', 'chunk'))
    s.spotmark('spot', 0.5, 0, -14)
    s.probe(0, 1.8, 0, (-3, 0, -12, 3, 16, 12)); s.probe(0, 1.8, -20, (-3, 0, -34, 3, 16, -12))
    s.vista((1, 1.7, 9), (0, 2, -15)); s.cam((-1, 1.7, -10), (1.5, 1.8, -18))


def ringpos(a, r, y=0.0): return (math.sin(a) * r, y, math.cos(a) * r)
def bulbs(s, a, b, n, cols, e=4):
    a, b = A(a), A(b)
    with s.mode(lod=1):
        for i in range(n): p = a + (b - a) * (i + 0.5) / n; s.ball(Mat('plain', cols[i % len(cols)], e=e, mode='pulse', x=0.5 + 0.1 * (i % 3), z=1.0), *p, 0.07, 6)


@world('dome')
def dome(s):
    R = s.R; s.sound('crowd', 'tense'); s['open'] = False; s.h = 14; s.density = 4; s.cell = 0.6; s.volcell = 2; s.vol = (-18, 0, -18, 18, 10, 18); s.spp = 96; s.lmmax = 1024
    s.mood('tech', fog=('#0a0c12', 0.008, 0.8), vol=dict(d=0.009, far=60, amb=0.4, lights=0.7), rim=['#ff7050', 0.18], grade=dict(bloom=0.08, contrast=1.06, vig=0.42, sat=1.0, lift=[0.005, 0.005, 0.007], shadows=[0.9, 0.98, 1.12]))
    s.xk = 0.9; s.knee = 4; s.maxpts = 10000
    s.add(Mat('cfloor', '#6a6866', r=0.45), disc(26, 48), lit='lm')
    # the inflated skin, pillowed between its seams
    n, m_ = 96, 14; th, ph = np.meshgrid(np.linspace(0, TAU, n + 1), np.linspace(0, PI / 2 - 0.01, m_ + 1))
    bulge = 1 + 0.025 * np.abs(np.sin(th * 12)) * np.cos(ph * 0.7)
    P = np.stack([np.cos(th) * np.cos(ph) * 26 * bulge, np.sin(ph) * 18 * bulge, np.sin(th) * np.cos(ph) * 26 * bulge], -1)
    with s.mode(lmk=0.3): s.add(cloth('#7a7e88', 'weave', sc=3), grid(P, np.stack([th * 26, ph * 22], -1), flip=True), lit='lm')
    prof = [(max(0.01, math.cos(a) * 26), math.sin(a) * 18) for a in np.linspace(0, PI / 2, 13)]
    for i in range(24):
        a = i * TAU / 24; s.tube(rubber('#1e2026'), [(math.cos(a) * r * 0.995, y * 0.995, math.sin(a) * r * 0.995) for r, y in prof], 0.08, 4, caps=False)
    for j in (3, 6, 9): s.torus(rubber('#1e2026'), 0, prof[j][1] * 0.995, 0, prof[j][0] * 0.995, 0.07, 48, 4)

    # ring
    s.cyl(enamel('#16161a'), 0, 0, 0, 4.4, 0.9, 48, bev=0.03)
    d_ = disc(4.3, 48); d_.UV = np.c_[d_.P[:, 0] / 8.6 + 0.5, -d_.P[:, 2] / 8.6 + 0.5]; s.add(art.M('ch_ring', '#c8c8c8'), d_, T(0, 0.92, 0), lit='lm')
    s.torus(rubber('#202024'), 0, 0.92, 0, 4.35, 0.07, 48, 5)
    for i in range(16):
        b0 = i * TAU / 16; m = lathe([(4.42, 0.1), (4.42, 0.82)], 3, b0 + 0.01, b0 + TAU / 16 - 0.01, uvfit=True); u0, v0, u1, v1 = ca.boarduv(i)
        m.UV = np.c_[u0 + m.UV[:, 0] * (u1 - u0), v0 + m.UV[:, 1] * (v1 - v0)]; s.add(litm('ch_board', 0.7), m)
    for i in range(8):
        a = i * TAU / 8; x, z = math.cos(a) * 4.3, math.sin(a) * 4.3
        s.cyl(chrome(r=0.25), x, 0.9, z, 0.05, 1.25, 8); s.cyl(leather('#8a1820' if i % 2 else '#1c2c6a'), x, 1.3, z, 0.11, 0.85, 8, bev=0.03)
    for j, y in enumerate((1.4, 1.75, 2.05)): s.torus(cloth(['#a01828', '#c8c8c8', '#203a90'][j]), 0, y, 0, 4.3, 0.025, 8, 4)
    s.lift(-4, -4, 4, 4, 0.9)

    # stands
    a0, a1 = PI * 0.12, PI * 1.88
    for t in range(7):
        r0 = 17 + t * 1.1; y = 0.5 + t * 0.55
        s.lathe(Mat('concrete', '#4a4a50'), 0, 0, 0, [(r0, y - 0.55), (r0, y), (r0 + 1.1, y)], 48, inside=True, a0=a0, a1=a1, angle=30)
        s.lathe(plastic(['#7a1c20', '#7a1c20', '#20306a'][t % 3], 0.5), 0, 0, 0, [(r0 + 0.75, y), (r0 + 0.75, y + 0.45), (r0 + 1.0, y + 0.45)], 48, inside=True, a0=a0, a1=a1, angle=30)
        n = 28
        for j in range(n):
            if j % 7 == 3: continue
            b0 = a0 + (a1 - a0) * j / n; b1 = a0 + (a1 - a0) * (j + 1) / n
            m = lathe([(r0 + 0.6, y), (r0 + 0.6, y + 1.1)], 2, b0, b1, inside=True, uvfit=True); m.UV = np.c_[m.UV[:, 0], m.UV[:, 1] * 0.4 + 0.3 * ((t + j) % 3) * 0.9]
            s.add(art.M('crowd', '#c0c0c0', mode='cut'), m)
    # hoardings around the floor
    nb = 30
    for j in range(nb):
        b = a0 + (a1 - a0) * (j + 0.5) / nb; w = 16.8 * (a1 - a0) / nb
        with s.at(*ringpos(b, 16.8), b + PI):
            s.box(iron('#202024'), -w / 2, 0, -0.1, w / 2, 1.15, 0, 0); s.panel(litm('ch_board', 0.55), 0, 0.58, 0.01, w - 0.1, 1.05, 0, ca.boarduv(j * 3))
    # banners hung from the skin
    for j in range(12):
        b = a0 + (a1 - a0) * (j + 0.5) / 12
        with s.at(*ringpos(b, 21), b + PI):
            s.banner('ch_fight', 0, 10.5, 2.2, 4.4, 0, ['#ffffff', '#8090c0', '#c0a080'][j % 3], e=0.12); s.rod(iron(), (0, 10.5, 0.05), (0, 11.5, -1), 0.03, 4)

    # pillars: steel, collared with posters and lamps
    for i, b in enumerate(s.L['blocks'][1:]):
        x, z = b[0], b[1]; s.cyl(steel('#50545a'), x, 0, z, 0.5, 17, 16, caps='')
        s.cyl(Mat('concrete', '#606068'), x, 0, z, 0.62, 0.5, 16, bev=0.03); s.cyl(Mat('hazard'), x, 0.5, z, 0.52, 0.4, 16, caps='')
        for y in (3.2, 7, 11): s.cyl(iron(), x, y, z, 0.62, 0.15, 16)
        for j in range(4):
            a = j * PI / 2 + i; s.panel(art.M('ch_flyers'), x + math.sin(a) * 0.53, 1.9, z + math.cos(a) * 0.53, 0.7, 1.2, a, (j * 0.2, 0.1, j * 0.2 + 0.35, 0.7))
        s.lathe(lampglow('#ffb060', 3), x, 3.0, z, [(0.53, 0), (0.53, 0.12)], 16)
        s.lamp(x * 0.9, 3, z * 0.9, '#ffb060', 12 if i != 1 else 4, r=9)
        s.ibeam((x, 11, z), (x * 0.55, 12.3, z * 0.55), 0.4)
    for i, x in enumerate((-3, 0, 3)):
        s.put(['stall', 'stall2', 'stall3'][i], x, 0, -15.8 + abs(x) * 0.15, -x * 0.06, light=1.8); s.plume(x, 1.6, -15.5, 3, '#ffc090', 0.08)
    s.lanternrow((-6, 3.6, -15.2), (6, 3.6, -15.2), 9, 0.5, (0, 1, 2), 1.0, 8)
    for sx in (-1, 1):
        s.put('ch_crates', sx * 5.2, 0, -15.6, 0.3 * sx); s.put('ch_crates2', sx * 5.8, 0, -15.3, 0.2); s.put('ch_keg', sx * 5.0, 0, -16.3)
        s.put('vending', *ringpos(PI + sx * 0.45, 16.4), sx * 0.45, light=1.0)

    # lighting rig
    tm = steel('#505458')
    for y, r in ((12, 5.5), (12.7, 5.5), (12, 6.2), (12.7, 6.2)): s.torus(tm, 0, y, 0, r, 0.07, 32, 4)
    for i in range(24):
        a = i * TAU / 24; s.rod(tm, (math.cos(a) * 5.5, 12, math.sin(a) * 5.5), (math.cos(a + 0.26) * 5.5, 12.7, math.sin(a + 0.26) * 5.5), 0.03, 4, caps=False)
        if i % 6 == 0: s.rod(iron(), (math.cos(a) * 5.8, 12.7, math.sin(a) * 5.8), (math.cos(a) * 5.8, 17.5, math.sin(a) * 5.8), 0.03, 4)
    for i in range(12):
        a = i * TAU / 12; s.put('ch_can', math.cos(a) * 5.85, 12, math.sin(a) * 5.85, -a, 1.6, nocast=True, lit='p')
    for i in range(4):
        a = i * PI / 2 + 0.78; p = (math.cos(a) * 5.8, 11, math.sin(a) * 5.8)
        s.key(p, (0, 0.9, 0), '#fff0e0', 60, 42, vol=0.5); s.shaft(p, '#fff0e0', 3, 11.5, 0.03, to=(0, 0.9, 0))
    for i in range(8):
        a = i * 0.785 + 0.4; c = ['#ff5030', '#ffb070', '#3070ff', '#c0d0ff'][i % 4]; p = (math.cos(a) * 6.2, 11.5, math.sin(a) * 6.2); t = (math.cos(a + 0.5) * 11, 0, math.sin(a + 0.5) * 11)
        s.key(p, t, c, 120, 40, vol=0.6, key=False)
        if i % 2 == 0: s.shaft(p, c, 2.2, 13, 0.05, to=t, sweep=0.25)
        q = (math.cos(a) * 14, 10, math.sin(a) * 14); s.key(q, (math.cos(a) * 21, 2, math.sin(a) * 21), '#ffc890' if i % 2 else '#8098d0', 120, 70, key=False, vol=0.3)
    s.key((-6, 8, 4), (0, 1, 0), '#ff4050', 30, 50); s.key((6, 8, -4), (0, 1, 0), '#4080ff', 30, 50)
    s.fill(0, 8, 0, '#6070a0', 25, 30)
    for i in range(4): a = i * PI / 2; s.key((math.cos(a) * 8, 8, math.sin(a) * 8), (math.cos(a) * 14, 16, math.sin(a) * 14), '#8090c0', 80, 90, key=False, vol=0)
    for i in range(6): a = i * TAU / 6; s.fill(math.cos(a) * 11, 5, math.sin(a) * 11, '#a09080', 10, 14)
    with s.at(0, 0, -17.5):
        s.box(iron(), -4.2, 4.4, -0.3, 4.2, 6.8, 0, 0.02); s.neon("SAMMI'S", '#ff3050', 0, 5.6, 1.6, i=8, f='monoton')
        bulbs(s, (-4.2, 6.9, 0), (4.2, 6.9, 0), 24, ['#ffb040', '#ff4030']); bulbs(s, (-4.2, 4.3, 0), (4.2, 4.3, 0), 24, ['#ffb040', '#ff4030'])
        for o in (-3.5, 3.5): s.cb(iron(), o, 0, -0.4, 0.3, 6.8, 0.3, 0)
    for a in (-1.3, 1.3, -2.4, 2.4):
        with s.at(math.sin(a) * 19, 0, -math.cos(a) * 19, -a):
            s.monitor('ch_card' if abs(a) < 2 else 'media0', 0, 8, 6, 4, i=30, d=0.3, e=1.4)
            for o in (-2, 2): s.rod(iron(), (o, 10, 0.1), (o, 13, 0.1), 0.03, 4)
    # entrance tunnel
    s.box(lampglow('#ffd8a0', 1.5), -1.5, 0, 25.3, 1.5, 3, 25.4, 0)
    for sx in (-1, 1):
        s.box(Mat('concrete', '#4a4a50'), sx * 6.3 - 0.2, 0, 16, sx * 6.3 + 0.2, 4.5, 25, 0)
        s.led((sx * 6.05, 3.5, 16.5), (sx * 6.05, 3.5, 24), '#ffb060', 3, 0.05)
    s.lamp(0, 3.5, 19, '#ffc890', 20, r=10, key=False)
    with s.at(0, 0, 20, PI): s.csign('出口  EXIT', 0, 4.2, 0.8, fg='#ffffff', bg='#108040', e=1.5, f='jp'); s.box(iron(), -6.3, 4.6, -0.1, 6.3, 4.8, 0.1, 0)

    # the floor: painted rings, cable runs, mats, stubs
    s.add(paint('#8a6a20', 0.7), disc(6.2, 64, 6.05), T(0, 0.006, 0)); s.add(paint('#6a1c20', 0.7), disc(14.6, 64, 14.45), T(0, 0.006, 0))
    for j in range(16):
        a = j * TAU / 16; s.flat(art.dec('ch_lines', 0.5, '#c8a030'), *ringpos(a, 5.3)[::2], 0.9, 1.4, a + PI / 2, (0.18, 0.1, 0.48, 0.5))
    for a in (0.9, 2.6, 4.4):
        with s.at(0, 0, 0, a):
            s.box(rubber('#1c1c1e'), -0.25, 0, 4.4, 0.25, 0.04, 16.7, 0.015, skip='y'); s.box(paint('#a08020', 0.6), -0.06, 0.04, 4.4, 0.06, 0.045, 16.7, 0, skip='y')
    for _ in range(16):
        a, r = R.uniform(0, TAU), R.uniform(5, 15); s.fdecal(R.choice(['stain', 'oil', 'dirt', 'crack1']), math.sin(a) * r, math.cos(a) * r, R.uniform(2, 4), ry=R.uniform(0, 6), a=0.6)
    for _ in range(18):
        a, r = R.uniform(0, TAU), R.uniform(5.5, 15.5); s.fdecal('ch_stubs', math.sin(a) * r, math.cos(a) * r, R.uniform(1.5, 2.5), ry=R.uniform(0, 6), a=0.6, c='#a0a0a0')
    for x in (-3, 0, 3): s.debris(x, -13.8, 3, 0.8)
    s.litter(-12, -12, 12, 12, 50, kinds=('paper', 'can'))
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


def freighter(s, x, z, ry, L=120, B=20):
    """A container ship at anchor, hull along local z."""
    hull = Mat('hull2', '#3a3e48'); red = paint('#5a1c18', 0.6); wh = paint('#a8a8a4', 0.6)
    with s.at(x, -1.5, z, ry), s.mode(lmk=0.05):
        o = [(-B / 2, -L / 2), (B / 2, -L / 2), (B / 2, L / 3), (B / 4, L / 2.2), (0, L / 2), (-B / 4, L / 2.2), (-B / 2, L / 3)]
        s.slab(red, o, 2.5, -1); s.slab(hull, o, 8, 1.5)
        s.cb(wh, 0, 9.5, -L / 2 + 12, B * 0.8, 14, 9, 0); s.cb(wh, 0, 21, -L / 2 + 14, B * 1.1, 3, 5, 0); s.cb(paint('#8a3a20'), 0, 23.5, -L / 2 + 8, 5, 7, 5, 0)
        s.box(lampglow('#ffd8a0', 3), -B * 0.55, 22, -L / 2 + 16.5, B * 0.55, 23, -L / 2 + 16.6, 0)
        for j in range(3): s.box(lampglow('#ffc890', 1.5), -B * 0.4 - 0.05, 12 + j * 3, -L / 2 + 9, B * 0.4 + 0.05, 12.6 + j * 3, -L / 2 + 15, 0, skip='yY')
        Q = random.Random(int(x))
        for j in range(int((L * 0.7) / 13)):
            for i in range(5):
                h = Q.randint(1, 4) * 2.6; s.cb(Mat('container', Q.choice(['#7a3a2a', '#2a4a6a', '#3a5a4a', '#8a6a3a', '#5a5a60'])), -B / 2 + 2.5 + i * (B - 5) / 4, 9.5, -L / 2 + 26 + j * 13, (B - 5) / 4 - 0.3, h, 12, 0, skip='y')
        s.ball(Mat('plain', '#ff2010', e=8, mode='pulse', x=0.3, z=1.0), 0, 32, -L / 2 + 14, 0.6, 6)


def warehouse(s, x, z, ry, w=40, d=20, h=9, num='7'):
    with s.at(x, 0, z, ry):
        wall = Mat('corr', '#5a6268')
        with s.mode(lmk=0.15):
            s.box(wall, -w / 2, 0, -d, w / 2, h, 0, 0, skip='yY')
            s.ext(Mat('rcorr', '#909090'), [(-w / 2 - 0.5, h), (w / 2 + 0.5, h), (w / 4, h + 3), (-w / 4, h + 3)], d + 1, z=-d - 0.5)
        s.box(Mat('concrete', '#606064'), -w / 2 - 0.1, 0, -d, w / 2 + 0.1, 1.2, 0.1, 0, skip='y')
        for i in range(4):
            o = -w / 2 + (i + 0.5) * w / 4
            if i == 1:
                s.panel(winmat('#ffc890', 1.2, 'storage', 1, 0.3), o, 3.2, 0.12, 6, 4.2, 0, (0, 0, 2, 1)); s.wash((o, 3, 1), 6, 4, (0, -0.2, 1), '#ffc890', 30)
            else: s.quad(Mat('shutter', '#6a7078'), (o - 3, 1.2, 0.05), (6, 0, 0), (0, 4.5, 0))
            s.box(iron(), o - 3.3, 5.8, 0, o + 3.3, 6.0, 2.0, 0); s.ceil(lampglow('#ffb060', 6), o - 0.5, 1.2, o + 0.5, 1.5, 5.79)
            s.key((o, 5.6, 1.4), (o, 0, 4), '#ffa860', 14, 100, key=False)
            s.panel(winmat('#a0c0e0', 0.5, None, 1.0 if i % 2 else 0.0, i * 0.3), o, 7.6, 0.03, 7, 1.2, 0, (0, 0, 5, 1))
        s.cstencil(num, -w / 2 + 1.6, 7.4, 2.2, '#d8d8d0')


def mast(s, x, z, tx, tz, c='#ffa860', i=120):
    s.cyl(steel('#555a60'), x, 0, z, 0.25, 16, 8, r2=0.14, caps='')
    with s.at(x, 16, z, facing(x, z, tx, tz)):
        s.cb(iron(), 0, 0, 0, 3.2, 0.15, 0.8, 0)
        for j in range(4):
            with s.at(-1.2 + j * 0.8, 0.4, 0.2, rx=0.6): s.cc(iron(), 0, 0, 0, 0.6, 0.45, 0.25, 0); s.panel(lampglow(c, 10), 0, 0, 0.13, 0.5, 0.36)
    s.key((x + (tx - x) * 0.05, 15.5, z + (tz - z) * 0.05), (tx, 0, tz), c, i, 70, vol=0.6); s.halo((x, 16.2, z), c, 5, 0.5)


@world('port')
def port(s):
    R = s.R; s.sound('port', 'sad'); s['open'] = True
    outdoor(s, 3, (-14, 0, -24, 14, 8, 24), 0.8); s.volcell = 2.5; s.lmmax = 1024; s.maxpts = 10000; s.subdiv = 6
    s.hdri('dusk2', 0.7, show=False, sun=False, tint='#a0b0d8'); s.sun((0.8, 0.3, -0.6), '#ffb080', 3.0)
    s.skyfx('atmos', top='#3a4454', hor='#b0a098', bot='#30343c', sun='#ffb080', sunK=0.9, dir=[0.8, 0.1, -0.6], k=0.8, p=[0.8, 0.3, 0.06, 0])
    s.mood('day', wet=0.9, refl=0, reflK=1.0, fog=('#70747e', 0.004, 0.8), skyFog=0, env='dawn', facade=[0.3, 0.3, 0.38, 1], grime=0.5, wear=0.8, rooms=0.8,
           grade=dict(sat=0.95, bloom=0.08, contrast=1.12, vig=0.4, shadows=[0.88, 0.97, 1.14], highs=[1.08, 1.0, 0.92]), vol=dict(d=0.006, sun=1.0, amb=0.5, lights=0.8))
    s.meta['look']['fog']['sun'] = 0.8; s.xk = 1.1
    g = Mat('asphalt2', '#b0b0b8', mode='wet')
    s.floor(g, -30, -50, 12, 50)
    with s.mode(lmk=0.15): s.floor(g, -120, -120, -30, 120); s.floor(g, -30, 50, 12, 120); s.floor(g, -30, -120, 12, -50)
    s.box(Mat('concrete', '#606060'), 11.5, -4, -120, 12.1, 0.03, 120, 0)
    s.box(Mat('hazard'), 11.6, 0.03, -60, 11.9, 0.035, 60, 0, skip='y')
    s.sea(12, -700, 700, 700, -1.5, '#101820', 0.35, 0.5)
    s.fence((10.3, -40), (10.3, -19)); s.fence((10.3, -13), (10.3, 40))
    for z in (-19, -13): s.cb(enamel('#b08a20'), 10.3, 0, z, 0.2, 3.2, 0.2, 0)
    s.box(iron(), 10.2, 3.2, -19.1, 10.4, 3.4, -12.9, 0)
    with s.at(10.2, 0, -16, W_): s.csign('PIER 7', 0, 3.75, 0.6, fg='#ffffff', bg='#18406a', e=1.0, i=2, lc_='#80b0ff')
    with s.at(10.3, 0, 4, W_): s.widesign(7, 0, 1.7, 1.4, 0.02, e=0, d=0.02); s.decal('warn1', -6, 1.6, 0.6, z=0.03)

    # the near containers
    s.put('cont0', -7.75, 0, -7); s.put('cont1', -7.75, 0, 7); s.put('cont3', -7.75, 2.6, 7)
    with s.at(-6.53, 0, -7, E_): s.cstencil('MAAS 4471', 0, 1.9, 0.5, '#e0e0d8'); s.decal('tag2', 1.2, 1.0, 2.2, a=0.8); s.decal('ruststain', -1.5, 1.5, 1.5, 2, a=0.7)
    with s.at(-6.53, 0, 7, E_): s.cstencil('CHIBA LINE', 0, 4.2, 0.6, '#e0e0d8'); s.collage(-1.5, 1.4, 1.6, 1.2, 'ch_flyers'); s.decal('tag6', 1.3, 1.2, 2.0, a=0.8)
    s.put('worklight', -7.5, 2.6, -5, 1.2, 1.0, light=1.5)
    s.tarp((-9.1, 5.3, 4.2), (-6.4, 5.3, 4.2), (-6.4, 5.3, 7), (-9.1, 5.3, 7), cloth('#2a4a6a'), -0.1)
    # stacks
    for i in range(5):
        for j in range(7):
            x = -16 - i * 2.8 - (3 if i > 2 else 0); z = -42 + j * 13.5
            if (i, j) in ((0, 3), (0, 4), (1, 3)): continue
            for t in range(R.randint(1, 4)): s.put(f'cont{R.randrange(5)}', x, t * 2.6, z, R.choice([0, PI]), far=1, lit='p' if i > 1 else 's')
    for j in range(4):
        for t in range(R.randint(1, 3)): s.put(f'cont{R.randrange(5)}', -8 + j * 2.7, t * 2.6, -27 - (j % 2), 0, far=1)
        for t in range(R.randint(1, 2)): s.put(f'cont{R.randrange(5)}', -8 + j * 2.7, t * 2.6, 28, PI, far=1)
    # a rubber-tyred gantry straddling the stacks
    gm = enamel('#2a5a8a')
    with s.at(-21.5, 0, -14), s.mode(lmk=0.2):
        for sx in (-1, 1):
            for sz in (-1, 1): s.cb(gm, sx * 8, 1, sz * 3, 0.7, 17, 0.7, 0); s.cyl(rubber(), sx * 8 - 0.3, 0.8, sz * 3, 0.8, 0.6, 12, axis='x')
            s.cb(gm, sx * 8, 1.2, 0, 0.8, 0.8, 8, 0)
        for sz in (-1, 1): s.cb(gm, 0, 18, sz * 3, 17, 1.4, 0.9, 0)
        s.cb(enamel('#c8c8c0'), 2, 19.4, 0, 4, 2, 7, 0); s.cb(enamel('#c8a020'), 2, 14, 0, 2.4, 0.4, 6, 0)
        for o in (-2, 2): s.rod(iron(), (2, 18, o), (2, 14.4, o), 0.04, 4)
    warehouse(s, -8, -62, 0, 36, 20, 9, '7'); warehouse(s, -40, 10, E_, 50, 20, 10, '12')
    crane(s, 4, -48); crane(s, 4, 38)
    for x in (-1, 9):
        for z0, z1 in ((-70, -40), (30, 70)): s.box(steel('#606468'), x - 0.06, 0, z0, x + 0.06, 0.03, z1, 0, skip='y')
    freighter(s, 24, -80, 0.0, 80, 18); freighter(s, 160, -160, 1.2, 140, 24); freighter(s, 30, 110, PI, 100, 20)
    mast(s, -12, -2, 0, -2); mast(s, -12, 20, 0, 12, '#d0e0ff', 90); mast(s, 6, -24, 4, -14); mast(s, -30, -30, -20, -20, '#ffa860', 120)

    # quay edge
    for z in range(-40, 41, 10):
        if abs(z + 16) > 4: s.put('bollard', 11.2, 0, z, 0, 1.4)
        s.put('ch_fender', 12.3, -0.9, z + 4, E_, 1.2, lod=1)
    for z in (-22, -10, 5): s.put('ch_bitt', 11.1, 0, z, PI / 2)
    s.box(Mat('rplanks'), 12, -0.25, -18, 23, 0, -14, 0.01)
    for x in range(13, 24, 3):
        for z in (-18, -14): s.cyl(wood('#3a2c20'), x, -4, z, 0.15, 4.8, 8)
        s.ball(lampglow('#ffc080', 6), x, 0.9, -14, 0.1, 6)
    s.railing(steel(), [(12.5, -18), (22, -18)], 1.0, 0, 3); s.lamp(17, 2.5, -15, '#ffb070', 6, r=10)
    s.cable(Mat('hessian', '#a09070'), (22, 0.7, -14), (27, 0, -12), 0.6, 0.04); s.cable(Mat('hessian', '#a09070'), (22, 0.7, -18), (27, 0, -20), 0.6, 0.04)
    s.put('hover', 30, -2.0, -16, 0.2, 1.1, anim=dict(bob=0.08, f=1.0))
    s.key((24, 6, -16), (30, 1, -16), '#c0d8ff', 25, 80, key=False); s.halo((30, 4.5, -16), '#ff3020', 1.5, 1.0, blink=3)
    for _ in range(40): s.add(Mat('foam', '#c8c8c8'), rbox(R.uniform(0.2, 0.8), 0.15, R.uniform(0.2, 0.6)), xf(R.uniform(14, 70), -1.5, R.uniform(-60, 60), R.uniform(0, 6)))
    for _ in range(6): s.smoke(R.uniform(30, 90), 2, R.uniform(-80, 40), 50, 8, '#8090b0', 0.05, R.uniform(0, 3))
    for i in range(8): s.put('gull', 25, 10 + i, -10, 0, 1.3, anim=dict(orbit=[25, -10, 10 + i * 2, 0.3], ph=i * 0.8, bob=1.0, bank=0.3), nocast=True, lit='p')
    s.put('buoy', 45, -2, 10); s.put('buoy', 60, -2, -50)

    # yard clutter outside the walkable apron
    s.scatter(['barrel', 'barrel2', 'pallet', 'cone', 'cargo4'], -13, -20, -10.8, 20, 10, lod=0)
    s.put('ch_spool', -12, 0, 8, 0.4); s.put('ch_spool', -12.5, 0, -12, 1.3, 0.8); s.put('generator', -11.5, 0, 2, 0.5); s.put('handtruck', -11, 0, -6, 1.0)
    for x in (-8, -5.4, 3, 5.6, 8.2): s.put('ch_barrier', x, 0, -21.2, R.uniform(-0.05, 0.05))
    for x in (-6, -3.4, 2, 4.6): s.put('ch_barrier', x, 0, 21.2)
    s.put('sedan', 0, 0, -24, 1.4, light=0); s.put('mcrate', 5, 0, -22.5, 0.2); s.put('ch_coil', 7, 0, -22, 0, 2)
    # guard hut by the gate
    with s.at(8.5, 0, -25):
        s.cb(enamel('#8a9098'), 0, 0, 0, 2.6, 2.7, 2.2, 0.03); s.cb(iron(), 0, 2.7, 0, 3.2, 0.15, 2.8, 0)
        s.window(0, 1.7, 1.8, 1.0, '#ffd8a0', 1.5, 'office', z=1.1, light=4)
        with s.at(-1.3, 0, 0, W_): s.window(0, 1.7, 1.4, 1.0, '#ffd8a0', 1.5, 'office', light=3)
    for (x, z) in ((-6.2, -3.6), (-6.2, 3.6), (9.6, -12.5)): s.put('cone', x, 0, z, lod=1)

    # markings
    yel = art.dec('ch_lines', 0.8, '#d0a020'); wht = art.dec('ch_lines', 0.55, '#c8c8c0')
    for z in range(-40, 40, 8): s.flat(yel, 8.9, z, 0.2, 8, 0, (0.04, 0, 0.12, 1)); s.flat(wht, -5.5, z, 0.2, 5, 0, (0.04, 0, 0.12, 1))
    for z in (-7, 7):
        for o in (-3.6, 3.6): s.flat(yel, -7.75, z + o, 0.2, 3.4, PI / 2, (0.04, 0, 0.12, 1))
    for i in range(4): s.flat(yel, 7.5, -18.2 + i * 1.5, 2.0, 1.5, 0, (0.18, 0.2, 0.48, 0.45))
    for i, (x, z) in enumerate(((-3.5, -7), (-3.5, 7), (2, -10), (3, 10))): s.flat(wht, x, z, 2.4, 1.2, 0, art.sub(i * 2 + 1, 2, 4, 0.0))
    s.flat(art.dec('ch_road', 0.4), 1.5, 0, 1.4, 2.6, 0, (0.55, 0.5, 0.95, 1))
    for _ in range(6): s.fdecal('ch_tyre', R.uniform(-4, 7), R.uniform(-18, 18), 2.6, 12, ry=R.uniform(-0.3, 0.3), a=0.7)
    for _ in range(14): s.fdecal(R.choice(['oil', 'crack0', 'crack1', 'patch0', 'stain']), R.uniform(-9, 9), R.uniform(-20, 20), R.uniform(2, 4), ry=R.uniform(0, 6), a=0.7)
    for z in (-12, 0, 12): s.flat(art.M('ch_drain', '#808080'), 6, z, 2.4, 0.5, PI / 2)
    s.fdecal('manhole2', -1, -4, 1.0); s.plume(-1, 0, -4, 3, '#c0c8d8', 0.06)
    s.arcology(-320, -150, 1.3, e=1.0, on=0.3); s.arcology(-280, 130, 1.0, e=1.0, on=0.3); s.arcology(-120, -380, 1.1, e=1.0, on=0.3)
    s.skyline(-150, 0, 60, 220, 30, a0=1.8, a1=4.4, on=0.3, e=1.1, dress=True, roof=Mat('plain', '#2a2a30', e=1.0, mode='back'))
    s.probe(0, 2, 0)
    s.vista((-4, 2.5, 14), (15, 3, -16)); s.cam((2, 1.8, 5), (-10, 3, -10))
