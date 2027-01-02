"""Outdoor pieces for the southern acts: tenements, shopfronts, London terraces, blocks of flats and street furniture.
Fronts run along +X from the origin of the current frame, face +Z and extend back toward -Z."""
from _south import *


def city(name, size, b, seed=1, layers=('asphalt', 'paving', 'concretefloor', 'grass'), n=65, **k):
    k.setdefault('hills', 6); k.setdefault('grass', 0)
    s = land(name, size, b, layers, seed, n, k.pop('season', 'autumn'), **k); s.shape(lambda x, z: 0 * x); return s


def kerb(s, x0, z0, x1, z1, mat='paving', h=.12, tint=None):
    x0, x1 = sorted((x0, x1)); z0, z1 = sorted((z0, z1))
    s.m(mat, tint); F(s, x0, z0, x1, z1, h)
    s.m('stone', '#8a8880'); s.box(x0, -.1, z0, x1, h, z1, skip='dt', bev=-1)
    s.floor(x0, z0, x1, z1, h); s.meta.setdefault('nograss', []).append([x0, z0, x1, z1])


def paintline(s, x0, z0, x1, z1, c='#d8d8d0', y=.012):
    s.m('matte', c); F(s, min(x0, x1), min(z0, z1), max(x0, x1), max(z0, z1), y)


def dashes(s, x, z0, z1, c='#d8d8d0', on=3, off=6, w=.12):
    for z in np.arange(z0, z1, on + off): paintline(s, x - w / 2, z, x + w / 2, min(z + on, z1), c)


def yellows(s, x, z0, z1):
    for o in (-.1, .1): paintline(s, x + o - .05, z0, x + o + .05, z1, '#d8a820')


def window_(m, x, y, w, h, r, lit=.2, frame='#d8d4c8', lod=0, sill=('stone', '#a89c88'), bars=2, state=None):
    """Applied window. lod 0 near, 1 mid, 2 far."""
    if state == 'board':
        m.m('plywood', (.8, .75, .7)); Q(m, x - w / 2, y, x + w / 2, y + h, .02); return
    on = r.random() < lit
    if on: m.m('lamp', r.choice(('#ffb060', '#ffc080', '#ff9a50', '#ffd8a8', '#c8d8ff')))
    else: m.m('window', r.choice(('#1c2228', '#232a30', '#2a2e30')))
    Q(m, x - w / 2, y, x + w / 2, y + h, .015)
    if lod > 1: return
    m.m('paint', frame); f = .06
    if lod == 0:
        m.box(x - w / 2 - f, y - f, 0, x + w / 2 + f, y, .06, skip='b', bev=-1); m.box(x - w / 2 - f, y + h, 0, x + w / 2 + f, y + h + f, .06, skip='b', bev=-1)
        m.box(x - w / 2 - f, y, 0, x - w / 2, y + h, .06, skip='b', bev=-1); m.box(x + w / 2, y, 0, x + w / 2 + f, y + h, .06, skip='b', bev=-1)
        if not on and r.random() < .5:  # curtains glimpsed
            m.m('matte', r.choice(('#6a5a48', '#5a3a34', '#7a7468', '#4a5a50'))); c = w * r.uniform(.15, .3)
            Q(m, x - w / 2, y, x - w / 2 + c, y + h, .02); Q(m, x + w / 2 - c, y, x + w / 2, y + h, .02); m.m('paint', frame)
    else:
        for a in ((x - w / 2 - f, y - f, x + w / 2 + f, y), (x - w / 2 - f, y + h, x + w / 2 + f, y + h + f), (x - w / 2 - f, y, x - w / 2, y + h), (x + w / 2, y, x + w / 2 + f, y + h)): Q(m, *a, .03)
    Q(m, x - w / 2, y + h / 2 - .03, x + w / 2, y + h / 2 + .03, .035)
    for i in range(1, bars): xx = x - w / 2 + w * i / bars; Q(m, xx - .02, y, xx + .02, y + h, .035)
    if sill and lod == 0:
        M(m, sill); m.box(x - w / 2 - .12, y - .16, 0, x + w / 2 + .12, y - f, .12, skip='b', bev=-1); m.box(x - w / 2 - .12, y + h + f, 0, x + w / 2 + .12, y + h + f + .18, .04, skip='b', bev=-1)
        if r.random() < .3: decal(m, 'drip', x, y - .7, w, 1.1, .5)


def mass(m, L, D, H, mat, back=False, top=True):
    M(m, mat); Q(m, 0, -.5, L, H)
    m.quad((0, -.5, -D), (0, -.5, 0), (0, H, 0), (0, H, -D), sub=0); m.quad((L, -.5, 0), (L, -.5, -D), (L, H, -D), (L, H, 0), sub=0)
    if back: m.quad((L, -.5, -D), (0, -.5, -D), (0, H, -D), (L, H, -D), sub=0)
    if top: m.m('matte', '#3a3a3a'); F(m, 0, -D, L, 0, H)


def pitched(m, L, D, H, rise=3, mat=('slate', None), gable=None):
    M(m, mat); m.quad((0, H, 0), (L, H, 0), (L, H + rise, -D / 2), (0, H + rise, -D / 2), sub=0); m.quad((L, H, -D), (0, H, -D), (0, H + rise, -D / 2), (L, H + rise, -D / 2), sub=0)
    if gable:
        M(m, gable); m.tri((0, H, -D), (0, H, 0), (0, H + rise, -D / 2)); m.tri((L, H, 0), (L, H, -D), (L, H + rise, -D / 2))


def stack(m, x, y, z, mat=('sandstone', None), n=4, h=3.5, lod=0):
    M(m, mat); m.box(x - .4, y, z - n * .25, x + .4, y + h, z + n * .25, skip='d', bev=-1)
    if lod < 2:
        m.box(x - .48, y + h, z - n * .25 - .08, x + .48, y + h + .15, z + n * .25 + .08, bev=-1)
        m.m('matte', '#9a5a40')
        for i in range(n): m.cyl(x, y + h + .15, z - n * .25 + .25 + i * .5, .14, .5, 6, .11, caps=False)


SHOPS = [('OFF LICENCE', '#7a1a1a', '#f0d890'), ('CAFE', '#1e4a3a', '#f0e8d0'), ('NEWSAGENT', '#1c3a7a', '#ffffff'), ('CHEMIST', '#1a6a4a', '#ffffff'), ('LAUNDERETTE', '#2a7aa8', '#ffffff'),
         ('BAKERY', '#c88a2a', '#3a1a0a'), ('FISH BAR', '#e8e0c8', '#1c3a7a'), ('BOOKMAKER', '#8a1a2a', '#f0c040'), ('HARDWARE', '#3a3a3a', '#f0c040'), ('VIDEO HIRE', '#e0a010', '#1a1a1a'),
         ('CHARITY SHOP', '#5a2a6a', '#ffffff'), ('GROCER', '#2a6a2a', '#f8f0d0'), ('TRAVEL', '#e86a1a', '#ffffff'), ('SHOES', '#202020', '#e8e8e8'), ('KEBAB HOUSE', '#b02a1a', '#f8e040')]


def shopfront(m, x0, x1, r, h=3.6, spec=None, lod=0, shut=False, lit=.5, words=True):
    name, bg, fg = spec or r.choice(SHOPS); w = x1 - x0
    with fine(m, 0):
        m.m('paint', shade(bg, .8)); m.box(x0, 0, 0, x1, h, .12, skip='bd')
        m.m('paint', bg); m.box(x0 - .05, h - .75, 0, x1 + .05, h - .05, .25, skip='b'); m.m('paint', shade(bg, .6)); m.box(x0 - .1, h - .05, 0, x1 + .1, h + .08, .32, skip='b')
        if words and lod < 2: text(m, name, (x0 + x1) / 2, h - .4, .255, .36, w - .6, 'matte', fg, bold=.035)
        elif lod < 2: m.m('matte', fg); Q(m, x0 + w * .25, h - .5, x1 - w * .25, h - .3, .255)
        gx0, gx1 = x0 + .3, x1 - 1.5
        if shut:
            m.m('shutter', r.choice((None, (.8, .8, .85), (.9, .7, .6)))); Q(m, x0 + .2, 0, x1 - .2, h - .8, .13)
            if lod == 0 and r.random() < .7: decal(m, r.choice(('tag', 'tag2', 'graffiti', 'graffiti2')), (x0 + x1) / 2, 1.3, min(2.4, w - 1), None, .9, .13)
            return
        m.m('matte', '#1a1a1a'); Q(m, gx0, .5, gx1, h - .9, .125)
        if r.random() < lit: m.m('lamp', r.choice(('#ffe0b0', '#fff0d8', '#e0f0ff'))); Q(m, gx0, h - 1.3, gx1, h - .9, .13)
        k = r.choice(('goods', 'goods', 'videos', 'books'))
        m.m(k, (.75, .75, .75)); u = r.random(); Q(m, gx0, .5, gx1, h - 1.3, .13, [(u, 0), (u + (gx1 - gx0) / 2.4, 0), (u + (gx1 - gx0) / 2.4, .75), (u, .75)])
        m.m('clear'); Q(m, gx0, .5, gx1, h - .9, .16)
        m.m('paint', shade(bg, .7))
        n = max(1, int((gx1 - gx0) / 1.6))
        for i in range(1, n): xx = gx0 + (gx1 - gx0) * i / n; m.box(xx - .04, .5, .12, xx + .04, h - .9, .18, skip='b')
        m.m('gloss', shade(bg, .6)); Q(m, x1 - 1.3, 0, x1 - .3, 2.3, .13); m.m('window', '#20262c'); Q(m, x1 - 1.15, .9, x1 - .45, 2.15, .135)
        if lod == 0 and r.random() < .35:  # awning
            c = r.choice(('#a82a20', '#2a6a3a', '#2a4a8a'))
            for i in range(int(w / .5)):
                m.m('cloth', c if i % 2 else '#e8e0d0'); a = x0 + i * .5
                q = [(a, h - 1.3, 1.3), (a + .5, h - 1.3, 1.3), (a + .5, h - .8, .2), (a, h - .8, .2)]; m.quad(*q, sub=0); m.quad(*q, sub=0, flip=True); Q(m, a, h - 1.5, a + .5, h - 1.3, 1.3)


def tenement(m, L=14, floors=4, D=11, mat=('sandstone', None), seed=0, shops=True, lod=0, lit=.25, shut=.2, fh=3.2, ground=4.0, names=None, solid_=True):
    """An Edinburgh tenement."""
    r = random.Random(seed); H = ground + (floors - 1) * fh + .6
    with fine(m, 0):
        mass(m, L, D, H, mat, top=False); pitched(m, L, D, H, 3.2, gable=mat)
        st = ('stone', '#9a8c78' if mat[0] != 'sootstone' else '#5a5650')
        if lod < 2:
            M(m, st); m.box(-.05, H - .35, 0, L + .05, H, .3, skip='b'); m.box(0, ground - .1, 0, L, ground + .15, .12, skip='b')
            stack(m, .4, H, -D / 2, mat, 5, 4.6, lod); stack(m, L - .4, H, -D / 2, mat, 4, 4.4, lod)
        bays = max(2, int(L / 3.0)); fr = r.choice(('#d8d4c8', '#c8c0b0', '#4a2a20', '#e0e0d8'))
        for f in range(1, floors):
            for i in range(bays): window_(m, L * (i + .5) / bays, ground + (f - 1) * fh + .8, 1.2, 1.9, r, lit, fr, lod, st)
        if shops:
            n = max(1, int(L / 6.5)); w = (L - 1.8) / n
            for i in range(n): shopfront(m, i * w + .2, (i + 1) * w - .1, r, ground - .2, names[i] if names and i < len(names) else None, lod, r.random() < shut and not (names and i < len(names)))
            dx = L - 1.0
        else:
            dx = L * .5
            for i in range(bays):
                x = L * (i + .5) / bays
                if abs(x - dx) > 1.6: window_(m, x, 1.1, 1.2, 2.0, r, lit, fr, lod, st)
        m.m('gloss', r.choice(('#1c2a24', '#3a1414', '#1a1a1a', '#1c2840'))); Q(m, dx - .6, 0, dx + .6, 2.5, .02); m.m('lamp' if r.random() < .5 else 'window', '#ffc080'); Q(m, dx - .6, 2.6, dx + .6, 3.1, .02)
        if lod == 0:
            M(m, st); m.box(dx - .8, 0, 0, dx - .6, 3.3, .12, skip='bd'); m.box(dx + .6, 0, 0, dx + .8, 3.3, .12, skip='bd'); m.box(dx - .9, 3.2, 0, dx + .9, 3.45, .2, skip='b')
            m.m('metal', '#1c1c1c'); m.rod((L - .15, ground, .1), (L - .15, H - .3, .1), .05, 5, caps=False)
    if solid_: solid(m, 0, -D, L, .1, H)
    return H


def georgian(m, n=4, W=6, floors=4, D=11, seed=0, lod=0, lit=.25, stucco='#e4dcc8', brick=('stockbrick', None), rail=True, fh=3.4, porch=False, solid_=True, full=False):
    """A run of London terrace houses: stucco below, stock brick above, iron railings."""
    r = random.Random(seed); H = floors * fh + .8
    with fine(m, 0):
        for i in range(n):
            with m.at(i * W, 0, 0):
                sc = mix(stucco, r.choice(('#f0ece0', '#d8ccb0', '#e8d8c8', '#d0d4d0')), r.random() * .6)
                up = ('render', sc) if full else brick
                mass(m, W, D, H, up, top=False); pitched(m, W, D, H - .3, 2.2)
                m.m('render', sc); Q(m, 0, -.5, W, fh + .2 if not full else H, .01)
                m.m('stone', '#d8d0bc'); m.box(0, fh + .1, 0, W, fh + .3, .12, skip='b'); m.box(0, H - .7, 0, W, H - .45, .3, skip='b'); m.box(0, H, -.3, W, H + .12, .08)
                if lod < 2: stack(m, .3, H, -D / 2, ('stockbrick', None), 3, 3.2, lod)
                nb = 2 if W < 6.5 else 3
                for f in range(floors):
                    for b in range(nb):
                        x = W * (b + .5) / nb; y = f * fh + .9
                        if f == 0 and b == 0:
                            m.m('gloss', r.choice(('#14181c', '#1c2c24', '#5a1418', '#1c2840', '#c8a020'))); Q(m, x - .6, .3, x + .6, 2.8, .03)
                            m.m('lamp' if r.random() < .5 else 'window', '#ffb060'); fill(m, dict(x=x, y=2.85, w=1.2, h=.6, kind='round'), .03)
                            if lod == 0:
                                m.m('stone', '#d8d0bc')
                                for sx in (-.75, .75): m.cyl(x + sx, .3, .25 if porch else .1, .13, 2.9, 10)
                                m.box(x - 1, 3.2, 0, x + 1, 3.5, .5 if porch else .25, skip='b')
                                m.m('stone', '#b0aa9c'); m.box(x - .9, -.2, 0, x + .9, .3, .8, skip='bd'); m.box(x - .9, -.2, .8, x + .9, .15, 1.15, skip='bd')
                            continue
                        hh = 2.3 if f == 1 else 1.9 if f < floors - 1 else 1.4
                        window_(m, x, y - (.4 if f == 1 else 0), 1.2, hh, r, lit, '#ece8dc', lod, ('stone', '#d8d0bc'), 3 if lod == 0 else 1)
                if lod == 0 and floors > 2:
                    m.m('stone', '#c8c0ac'); m.box(.3, fh + .3, 0, W - .3, fh + .42, .6, skip='b'); railing(m, [(.3, .6), (W - .3, .6)], fh + .42, .9, .3, spikes=False)
                if rail and lod < 2: railing(m, [(W / nb + .2, 1.0), (W - .05, 1.0)], 0, 1.1, .2 if lod == 0 else .4)
    if solid_: solid(m, 0, -D, n * W, 1.05 if rail else .1, H)
    return H


def slab_block(m, L=40, floors=10, D=12, seed=0, mat=('concrete', None), infill='#8a6a50', lod=0, lit=.25, fh=2.9, decks=False, solid_=True):
    """A post-war block of flats."""
    r = random.Random(seed); H = floors * fh + .8
    with fine(m, 0):
        mass(m, L, D, H, mat, back=True)
        M(m, mat); m.box(L * .4, H, -D * .7, L * .55, H + 3.5, -D * .3, skip='d')
        bays = max(2, int(L / 3.6)); bw = L / bays
        for f in range(floors):
            y = f * fh
            if lod < 2:
                m.m('concrete', (.85, .85, .85)); m.box(0, y + fh - .25, 0, L, y + fh, 1.6 if decks else .15, skip='b')
                if decks and f > 0: m.m('concrete', (1.05, 1.05, 1.05)); m.box(0, y, 1.45, L, y + 1.05, 1.6)
            for i in range(bays):
                x = i * bw
                if lod < 2:
                    m.m('paint', infill if (i // 2) % 2 else shade(infill, .8)); Q(m, x + .3, y + .1, x + bw - .3, y + .9, .02)
                if decks and i % 2 == 0 and f >= 0:
                    m.m('paint', r.choice(('#7a2a20', '#2a4a6a', '#3a5a3a', '#8a7a30'))); Q(m, x + .4, y, x + 1.3, y + 2.05, .03); window_(m, x + bw * .68, y + .95, bw * .4, 1.3, r, lit, '#c8c8c0', max(lod, 1), None)
                else: window_(m, x + bw / 2, y + .95, bw - .8, 1.4, r, lit, '#c8c8c0', lod if f < 3 else max(lod, 1), None, 3)
        if lod < 2:
            for k in (-1, 1):  # end walls get a stair slit
                with m.at(0 if k < 0 else L, 0, -D / 2, ry=k * H90):
                    for f in range(floors): window_(m, 0, f * fh + 1, 1.0, 1.5, r, lit, lod=2)
    if solid_: solid(m, 0, -D, L, .1, H)
    return H


def towerblock(m, x, z, w=18, floors=18, seed=0, ry=0, mat=('concrete', None), lit=.3):
    r = random.Random(seed); H = floors * 2.9
    with fine(m, 0), m.at(x, 0, z, ry=ry):
        M(m, mat); m.box(-w / 2, -1, -w / 2, w / 2, H, w / 2, skip='d'); m.box(-3, H, -3, 3, H + 4, 3, skip='d')
        for k in range(4):
            with m.at(ry=k * H90):
                for f in range(1, floors):
                    y = f * 2.9; m.m('window', '#20262c'); Q(m, -w / 2 + 1, y + .9, w / 2 - 1, y + 2.3, w / 2 + .03)
                    for i in range(int(w / 3)):
                        if r.random() < lit: m.m('lamp', r.choice(('#ffb060', '#ffc890', '#c8d8ff'))); xx = -w / 2 + 1.2 + i * 3; Q(m, xx, y + 1, xx + 2, y + 2.2, w / 2 + .06)


def skyline(m, cx, cz, r0, r1, n=40, seed=0, hmin=10, hmax=40, arc_=(0, 2 * PI), cols=('#6a645c', '#7a7064', '#5a5a5c', '#8a7a68', '#6a5048')):
    """Distant blocks to close a horizon."""
    r = random.Random(seed)
    with fine(m, 0):
        for i in range(n):
            a = r.uniform(*arc_); d = r.uniform(r0, r1); w = r.uniform(12, 30); h = r.uniform(hmin, hmax)
            with m.at(cx + math.cos(a) * d, 0, cz + math.sin(a) * d, ry=-a - H90 + r.uniform(-.3, .3)):
                m.m('concrete', r.choice(cols)); m.box(-w / 2, -5, -w / 2, w / 2, h, w / 2, skip='d')
                m.m('window', '#2a3036')
                for y in np.arange(3, h - 2, 3.4): Q(m, -w / 2 + 1, y, w / 2 - 1, y + 1.5, w / 2 + .05)
                for _ in range(int(h / 4)):
                    m.m('lamp', '#ffc080'); xx = r.uniform(-w / 2 + 1, w / 2 - 4); y = 3 + 3.4 * r.randrange(max(1, int((h - 5) / 3.4))); Q(m, xx, y, xx + 2.5, y + 1.5, w / 2 + .1)


def lamppost(s, x, z, ry=0, h=7, light=True, y=None, c='#ffa040'):
    """Concrete or steel column with a sodium lantern reaching toward +Z."""
    y = s.gy(x, z) if y is None else y
    with fine(s, 0), s.at(x, y, z, ry=ry):
        s.m('metal', '#5a5e60'); s.cyl(0, 0, 0, .1, h, 8, .06, caps=False); s.cyl(0, 0, 0, .14, 1.2, 8)
        s.tube([(0, h - .1, 0), (0, h + .3, .3), (0, h + .4, 1.2)], .05, 6); B(s, 0, h + .3, 1.5, .3, .14, .7)
        s.m('lamp', c); down(s, -.12, 1.2, .12, 1.8, h + .29)
        s.effect('glow', 0, h + .2, 1.5, s=4, i=.7, c=c, night=1)
        if light: s.light(0, h - .3, 1.5, c, 1.8, 16)
    s.post(x, z, .15)


def bin_(s, x, z, y=0, c='#1c1c1c'):
    with fine(s, 0):
        s.m('paint', c); s.cyl(x, y, z, .28, .95, 12); s.m('gold', '#b09040'); s.cyl(x, y + .8, z, .285, .05, 12, caps=False); s.m('matte', '#0a0a0a'); s.cyl(x, y + .95, z, .2, .01, 10)
    s.post(x, z, .3, 1)


def wheelie(s, x, z, ry=0, c='#3a4a3a', y=0):
    with fine(s), s.at(x, y, z, ry=ry):
        s.m('plastic', c); s.box(-.28, .05, -.33, .28, 1.0, .33, bev=.03); s.m('plastic', shade(c, .8)); s.box(-.31, 1.0, -.38, .31, 1.06, .37)
        s.m('rubber', '#151515')
        for sx in (-.25, .25): s.ball(sx, .1, -.3, .1, 8, sx=.4)
        s.solid(-.3, -.35, .3, .35, 1.05)


def belisha(s, x, z, y=.12):
    with fine(s, 0):
        for i in range(9): s.m('paint', '#111111' if i % 2 else '#eeeeee'); s.cyl(x, y + i * .3, z, .06, .3, 8, caps=False)
        s.m('glow', '#c86a10'); s.ball(x, y + 2.88, z, .17, 12)
    s.post(x, z, .1)


def busstop(s, x, z, ry=0, y=.12):
    with fine(s, 0), s.at(x, y, z, ry=ry):
        s.m('metal', '#444444'); s.cyl(1.8, 0, .5, .04, 2.8, 6); s.m('paint', '#c01818'); s.box(1.55, 2.4, .48, 2.05, 2.9, .52); s.m('matte', '#ffffff'); disc(s, 1.8, 2.65, .525, .17)
        for sx in (-1.5, 1.5): s.m('metal', '#444444'); B(s, sx, 0, -.5, .08, 2.4, .08); B(s, sx, 0, .4, .08, 2.4, .08)
        s.m('paint', '#3a3a3a'); s.box(-1.6, 2.4, -.6, 1.6, 2.5, .6); s.m('clear'); Q(s, -1.5, .2, 1.5, 2.3, -.5)
        with s.at(-1.5, 0, -.05, ry=H90): s.m('paint', '#222222'); s.box(-.5, .3, -.05, .5, 2.1, .05); art(s, 'band', 0, 1.2, .9, 1.6, .055)
        s.m('paint', '#a02020'); s.box(-1.2, .45, -.45, 1.2, .5, -.15); s.solid(-1.6, -.6, 1.6, -.4, 2.4)


def bollard_(s, x, z, y=0, c='#1a1a1a'):
    with fine(s, 0): s.m('metal', c); s.lathe([(.1, 0), (.08, .7), (.1, .75), (.07, .85), (0, .95)], 8, x, y, z)
    s.post(x, z, .12, 1)


def guardrail(s, a, b, y=.12, h=1.0):
    L = math.hypot(b[0] - a[0], b[1] - a[1])
    with fine(s, 0):
        s.m('metal', '#8a8e90')
        for hh in (.3, h): s.beam((a[0], y + hh, a[1]), (b[0], y + hh, b[1]), .05)
        n = max(1, int(L / 2))
        for i in range(n + 1): t = i / n; B(s, a[0] + (b[0] - a[0]) * t, y, a[1] + (b[1] - a[1]) * t, .07, h, .07)
        for i in range(int(L / .25)): t = i * .25 / L; B(s, a[0] + (b[0] - a[0]) * t, y + .3, a[1] + (b[1] - a[1]) * t, .02, h - .3, .02, skip='dt')
    with s.at((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2, ry=math.atan2(b[0] - a[0], b[1] - a[1])): s.solid(-.05, -L / 2, .05, L / 2, h)


def brickwall(s, a, b, h=2.5, th=.35, mat=('breezeblock', None), cope=('concrete', None), y=0):
    L = math.hypot(b[0] - a[0], b[1] - a[1])
    with s.at(a[0], y, a[1], ry=math.atan2(-(b[1] - a[1]), b[0] - a[0])):
        M(s, mat); s.box(0, -.3, -th / 2, L, h, th / 2, skip='dt')
        M(s, cope); s.box(-.02, h, -th / 2 - .04, L + .02, h + .1, th / 2 + .04)
        s.solid(0, -th / 2, L, th / 2, h)
