"""Capital Lets: a cramped estate agency with the whole of London papered over the back wall."""
from _south import *
from shapes import label, toplabel

GREEN = '#1c5a3a'
DESK = ('wood', '#7a4a2c')


def citymap(s, w, h, y0):
    """A wall-sized street map centred on x=0."""
    r = random.Random(12); x0, x1, y1 = -w / 2, w / 2, y0 + h
    river = lambda x: y0 + h * .42 + .22 * math.sin(x * 1.3) + .1 * math.sin(x * 3.1 + 1) + (.25 if x > 1.5 else 0) * math.sin(min(1, max(0, (x - 1.5) / 1.2)) * PI)

    def seg(a, b, t, z):
        dx, dy = b[0] - a[0], b[1] - a[1]; L = math.hypot(dx, dy) or 1; nx, ny = -dy / L * t / 2, dx / L * t / 2
        cl = lambda p: (min(x1, max(x0, p[0])), min(y1, max(y0, p[1])), z)
        s.face([cl((a[0] - nx, a[1] - ny)), cl((b[0] - nx, b[1] - ny)), cl((b[0] + nx, b[1] + ny)), cl((a[0] + nx, a[1] + ny))], (0, 0, 1))

    with fine(s, 0):
        s.m('matte', '#e4dcc4'); Q(s, x0, y0, x1, y1, .004)
        # postcode washes
        for i in range(70):
            cx, cy, rr = r.uniform(x0, x1), r.uniform(y0, y1), r.uniform(.25, .6)
            s.m('matte', r.choice(('#e8d0b0', '#d8dcc8', '#e4c8c0', '#d0d4dc', '#ece0b8', '#dcd0d8')))
            pts = [(min(x1, max(x0, cx + rr * math.cos(a) * r.uniform(.7, 1.2))), min(y1, max(y0, cy + rr * math.sin(a) * r.uniform(.7, 1.2))), .006 + i * .0001) for a in np.linspace(0, 2 * PI, 8)[:-1]]
            s.face(pts, (0, 0, 1))
        for cx, cy, rr in ((-1.3, .35, .35), (-.4, .95, .22), (1.8, -.6, .3), (-2.6, -.5, .4), (2.4, .8, .25), (-.8, -.8, .2), (.9, 1.0, .18)):
            s.m('matte', '#a8c890'); cy += y0 + h * .42
            s.face([(cx + rr * 1.3 * math.cos(a) * r.uniform(.8, 1.1), min(y1, max(y0, cy + rr * math.sin(a) * r.uniform(.8, 1.1))), .014) for a in np.linspace(0, 2 * PI, 9)[:-1]], (0, 0, 1))
        s.m('matte', '#b8b0a0')
        for i in range(420):
            a = (r.uniform(x0, x1), r.uniform(y0, y1)); t = r.uniform(0, PI); L = r.uniform(.1, .35)
            seg(a, (a[0] + math.cos(t) * L, a[1] + math.sin(t) * L), .008, .016)
        s.m('matte', '#e8b850')
        for i in range(60):
            a = (r.uniform(x0, x1), r.uniform(y0, y1)); t = r.uniform(0, 6.3)
            for k in range(4):
                t += r.uniform(-.5, .5); b = (a[0] + math.cos(t) * .3, a[1] + math.sin(t) * .3); seg(a, b, .018, .018); a = b
        s.m('matte', '#d06048'); c = (0, y0 + h * .5)
        for i in range(14):
            t = i / 14 * 2 * PI + r.uniform(-.1, .1); a = c
            for k in range(12): t += r.uniform(-.15, .15); b = (a[0] + math.cos(t) * .4, a[1] + math.sin(t) * .4); seg(a, b, .028, .02); a = b
        for rr, cc in ((1.0, '#d06048'), (2.6, '#4a8a50')):
            s.m('matte', cc); P = [(rr * 1.4 * math.cos(a), c[1] + rr * .8 * math.sin(a)) for a in np.linspace(0, 2 * PI, 40)]
            for a, b in zip(P, P[1:]):
                if y0 < a[1] < y1 and y0 < b[1] < y1: seg(a, b, .03, .021)
        s.m('matte', '#7aa8d8'); xs = np.linspace(x0, x1, 60)
        for a, b in zip(xs, xs[1:]):
            ta, tb = .05 + .06 * (a - x0) / w, .05 + .06 * (b - x0) / w
            s.face([(a, river(a) - ta, .024), (b, river(b) - tb, .024), (b, river(b) + tb, .024), (a, river(a) + ta, .024)], (0, 0, 1))
        for t, x, y in (('N19', -.3, .95), ('N7', .1, .65), ('NW5', -.8, .6), ('N8', .5, 1.0), ('W1', -.6, .25), ('EC1', .3, .3), ('E1', 1.2, .25), ('SW1', -.5, -.25), ('SE1', .5, -.35), ('SW9', -.4, -.8), ('E8', 1.3, .7), ('W11', -2.0, .2), ('NW3', -1.4, .8), ('SE15', 1.3, -.7), ('SW6', -2.2, -.6)):
            text(s, t, x, y0 + h * .45 + y, .027, .07, .4, 'matte', '#5a5048', bold=.03, res=1)
        for i in range(40):
            s.m('gloss', r.choice(('#e02020', '#e02020', '#f0c020', '#20a040'))); s.ball(r.gauss(-.2, .9), min(y1 - .1, y0 + h * .62 + r.gauss(0, .35)), .035, .015, 5)


def tray(s, x, y, z, c='#c82020', n=3):
    with fine(s, 0):
        for i in range(n):
            s.m('plastic', c); B(s, x, y + i * .08, z, .26, .015, .34); B(s, x - .125, y + i * .08, z, .01, .06, .34); B(s, x + .125, y + i * .08, z, .01, .06, .34); B(s, x, y + i * .08, z - .165, .26, .06, .01)
            s.m('matte', '#f0f0e8'); B(s, x, y + i * .08 + .015, z, .21, .02, .3)


def clutter(s, seed, phone=True, pc=False):
    r = random.Random(seed); y = .75
    if pc: monitor(s, -.1, y, -.2); mug_(s, .25, y, -.2, '#c83a2a'); tray(s, -.55, y, -.15); return
    if phone: tel(s, .45, y, .05, '#d8d0c0', -.3)
    papers(s, -.05, y, .1, 5, .08, seed); toplabel(s, 'chart', -.1, y + .012, .12, .21, .29, ry=.2)
    tray(s, -.55, y, -.15, r.choice(('#c82020', '#202020', '#c82020')))
    mug_(s, .25, y, -.2, r.choice(('#e8e4d8', '#c83a2a', '#2a5a8a')), r.random() * 3)
    with fine(s, 0):
        s.m('plastic', '#222222'); s.cyl(.15, y, -.25, .035, .1, 8); s.m('matte', '#e0c020')
        for i in range(3): s.rod((.15 + i * .01, y + .05, -.25), (.13 + i * .03, y + .17, -.25 + i * .01), .004, 4)
        s.m('plastic', '#c82020'); B(s, .62, y, -.2, .12, .16, .12); B(s, .62, y, -.05, .12, .1, .12)
        s.m('matte', '#222222'); B(s, -.3, y, -.22, .12, .05, .14); s.m('matte', '#f0f0f0'); B(s, -.3, y + .05, -.22, .1, .07, .08)  # rolodex
        s.m('leather', '#1c3a2a'); B(s, .2, y, .2, .22, .025, .28)


def monitor(s, x, y, z, ry=0):
    with fine(s), s.at(x, y, z, ry=ry):
        s.m('plastic', '#d8d0b8'); B(s, 0, 0, 0, .45, .1, .4); R(s, 0, .1, -.02, .38, .34, .36, .02)
        label(s, 'monitor', 0, .28, .163, .3, .23, lit=True); B(s, 0, 0, .32, .44, .03, .16); toplabel(s, 'keyboard', 0, .031, .32, .42, .15)


def build():
    Wd, D, H = 8.4, 9.4, 2.9; r = random.Random(3)
    olive = ('plaster', '#a8a888')
    s, rm = box_room('agency', Wd, D, H, olive, ('carpet', tone('carpet', '#5a6a5a', .9)),
                     [W('s', -1.4, 4.4, 1.9, .6), Dr('s', 2.4, 1.0, 2.2, GREEN, 'paint'), W('w', .4, 1.4, .9, 1.6)],
                     'street', .2, 141, ('plaster', '#e8e4d8'), 1.5, 9, dict(cols=3, rows=1, frame='#e8e4d8'), skirt='#e0dccc')
    with rm.on('n', 0): citymap(s, 8.3, 2.5, .2)
    # property cards hung in the shop window, seen from behind
    with rm.on('s', -1.4), fine(s, 0):
        for i in range(7):
            x = -1.8 + i * .6; s.m('metal', '#888888'); s.rod((x, .6, -.08), (x, 2.5, -.08), .004, 3)
            for j in range(4):
                if (i + j) % 5 == 4: continue
                y = .8 + j * .42; s.m('matte', '#e8e8e0'); Q(s, x - .2, y, x + .2, y + .3, -.07); s.m('matte', GREEN); Q(s, x - .2, y + .25, x + .2, y + .3, -.068)
    with rm.on('s', 2.4): s.m('clear'); Q(s, -.35, 1.0, .35, 2.0, -.07); s.m('window', '#6a7a80'); Q(s, -.35, 1.0, .35, 2.0, -.075)

    # the boss's desk in front of the map
    with s.at(1.2, 0, -2.9, ry=PI): desk_(s, 1.8, .85, .75, DESK); clutter(s, 1); tray(s, .75, .75, -.2, '#202020'); s.prop('desklamp', -.2, .75, -.28, PI, solid=False)
    with s.at(1.2, 0, -3.75): swivel_(s, '#2a2a2e')
    # Renton's desk under the high window
    with s.at(-2.5, 0, .4, ry=W_): desk_(s, 1.5, .8, .75, DESK); clutter(s, 2, False)
    with s.at(-3.3, 0, .4, ry=E): swivel_(s, '#5a2a2a')
    plant(s, -3.8, 0, -.9, 1.5, '#a85a38', 4, 18); plant(s, 3.8, 0, -4.3, 1.6, '#c8c0b0', 6, 18); s.post(-3.8, -.9, .25, 1)
    # two more desks
    with s.at(2.6, 0, .6, ry=E): desk_(s, 1.5, .8, .75, DESK); clutter(s, 3, False, True)
    with s.at(3.4, 0, .6, ry=W_): swivel_(s, '#2a3a5a')
    with s.at(-2.2, 0, -2.9, ry=PI): desk_(s, 1.5, .8, .75, DESK); clutter(s, 4, False)
    with s.at(-2.2, 0, -3.7): swivel_(s, '#3a4a3a')
    for x, z, a in ((-1.6, .2, W_), (-1.6, .9, W_ - .2), (1.7, .6, E)):
        with s.at(x, 0, z, ry=a): chair_(s, ('metal', '#222222'), ('tweed', '#2a5a40'), 'tube')

    # filing cabinets and the key board on the east wall
    for i in range(4):
        with s.at(3.88, 0, 2.0 + i * .5, ry=W_):
            cabinet(s, .48, 1.32, .6, ('paint', '#8a8e90'), 4, 1, pull=('chrome', '#aaaaaa'))
            for j in range(4): label(s, 'files', 0, .3 + j * .3, .32, .15, .05)
    with s.at(3.88, .0, 2.3, ry=W_):
        for i in range(8): s.m('plastic', r.choice(('#1c3a7a', '#8a1a1a', '#1c5a3a', '#222222', '#c8a020'))); B(s, -.6 + i * .08, 1.32, 0, .07, .32, .28)
        label(s, 'files', -.32, 1.5, .142, .6, .2)
    with rm.on('e', -3.6), fine(s, 0):
        s.m('wood', '#8a6a48'); s.box(-.45, 1.1, 0, .45, 2.0, .04, skip='b'); text(s, 'KEYS', 0, 1.92, .045, .07, .5, 'matte', '#f0f0e8', bold=.04)
        for i in range(8):
            for j in range(5):
                x, y = -.36 + i * .103, 1.75 - j * .14; s.m('metal', '#aaaaaa'); B(s, x, y, .05, .01, .01, .03)
                if r.random() < .8: s.m('plastic', r.choice(('#d02a20', '#e8c020', '#2a6ac0', '#30a050', '#f0f0f0'))); B(s, x, y - .07, .06, .03, .05, .006); s.m('gold', '#c8a850'); B(s, x, y - .11, .06, .01, .04, .004)
    # photocopier (kept up the room, in view of the rush) and fax
    with s.at(3.8, 0, -1.6, ry=W_), fine(s):
        s.m('plastic', '#d0c8b4'); R(s, 0, 0, 0, 1.0, .95, .65, .02); s.m('plastic', '#b8b0a0'); R(s, 0, .95, 0, .9, .08, .55, .02)
        s.m('matte', '#333333'); Q(s, -.45, .6, .45, .62, .327); Q(s, -.45, .3, .45, .32, .327); s.m('glow', '#40c060'); Q(s, .2, .85, .35, .9, .327)
        s.m('plastic', '#888888'); B(s, .65, .7, 0, .3, .02, .3); papers(s, .65, .72, 0, 3, .02, 3)
        s.solid(-.5, -.33, .5, .33, 1)
    with s.at(-3.9, 0, -1.9, ry=E):
        cabinet(s, 1.0, .8, .5, DESK, 1, 2, 'doors')
        s.m('plastic', '#d8d0b8'); R(s, -.1, .8, 0, .4, .14, .32, .02); tel(s, -.36, .8, 0, '#d8d0b8')
        s.m('matte', '#f4f4f0'); s.quad((-.2, .9, .16), (.0, .9, .16), (.0, 1.05, .3), (-.2, 1.05, .3), sub=0); s.quad((-.2, .9, .16), (.0, .9, .16), (.0, 1.05, .3), (-.2, 1.05, .3), sub=0, flip=True)
        kettle_(s, .3, .8, 0); mug_(s, .3, .8, .17)
    # west wall: listings and a league table
    with rm.on('w', 2.8):
        board(s, 'CAPITAL LETS', 0, 2.35, 2.2, .4, GREEN, '#f4f0e0', bold=.035)
        with fine(s, 0):
            s.m('baize', '#2a4a3a'); s.box(-1.1, .9, 0, 1.1, 2.0, .02, skip='b')
            for i in range(6):
                for j in range(3):
                    x, y = -.9 + i * .36, 1.1 + j * .35; s.m('matte', '#f4f4f0'); Q(s, x - .15, y - .15, x + .15, y + .15, .025)
                    art(s, ('cottage', 'london', 'harbour', 'citymap')[(i + j) % 4], x, y + .05, .26, .16, .027)
                    s.m('matte', '#c02020' if (i * 3 + j) % 4 == 0 else '#888888'); Q(s, x - .12, y - .11, x + .08, y - .07, .027)
    with rm.on('e', .6):
        with fine(s, 0):
            s.m('gloss', '#f4f4f0'); s.box(-.8, 1.3, 0, .8, 2.3, .02, skip='b'); text(s, 'LETS THIS MONTH', 0, 2.18, .023, .08, 1.4, 'matte', '#1c3a8a', bold=.03)
            for i, (n, k) in enumerate((('MARK', 9), ('DAVE', 7), ('SUE', 6), ('GARY', 3))):
                y = 2.0 - i * .18; text(s, n, -.7, y, .023, .07, .4, 'matte', '#222222', align='l', bold=.03); s.m('matte', '#c02020')
                for j in range(k): Q(s, -.2 + j * .07, y - .05, -.18 + j * .07, y + .05, .023)
    with rm.on('w', -3.6): clock(s, 0, 2.2, .18, t=(9, 5)); frame_pic(s, 0, 1.5, .9, None, 'london', '#222222', 'metal')
    # waiting area by the window
    with s.at(-1.6, 0, 4.2, ry=PI): sofa_(s, 1.8, ('leather', '#2a2a2c'), 2)
    with s.at(-1.6, 0, 3.3): table_(s, .9, .5, .42, DESK); papers(s, -.1, .42, 0, 3, .1, 9); toplabel(s, 'news', .2, .43, 0, .22, .28, ry=.3)
    with s.at(.6, 0, 4.4), fine(s):  # water cooler
        s.m('plastic', '#e8e8e4'); B(s, 0, 0, 0, .32, 1.0, .32); s.m('gloss', '#8ab8e0'); s.lathe([(.04, 1.0), (.14, 1.1), (.14, 1.4), (0, 1.42)], 12)
        s.m('plastic', '#2a6ac0'); B(s, 0, .75, -.17, .05, .05, .04); s.post(0, 0, .2, 1.4)
    s.prop('coatrack', 3.7, 0, 4.2)
    with rm.on('s', 3.5): label(s, 'tolet', 0, 1.6, .01, .7, .52)
    for x, z in ((-1.8, -2.4), (1.8, -2.4), (-1.8, 1.4), (1.8, 1.4)): strip(s, x, z, H, 1.5, 'x', .8, 7, '#fff4e0', light=x * z > 0)
    fill_light(s, 0, 2.2, -2.5, .8, 7); fill_light(s, 0, 2, 1, .6, 7)

    anc(s, 'desk', -3.25, .4, E); anc(s, 'boss', 1.2, -3.7, S_); anc(s, 'bossstand', 2.6, -3.4, -.8); anc(s, 'map', -.5, -3.9, N)
    anc(s, 'start', 2.4, 3.8, N); anc(s, 'door', 2.4, 4.2, S_); anc(s, 'mid', -.6, 1.6, E); anc(s, 'mid2', .6, 1.6, W_)
    anc(s, 'col1', 3.35, .6, W_); anc(s, 'col2', -2.2, -3.65, S_)
    anc(s, 'ph1', -2.6, .85, W_); anc(s, 'ph2', 2.7, .15, E); anc(s, 'ph3', -2.65, -3.0, N)
    anc(s, 'keys', 3.4, -3.6, E); anc(s, 'copier', 3.1, -1.6, E); anc(s, 'fax', -3.3, -1.9, W_); anc(s, 'visit', -1.6, .2, W_)
    ringa(s, 's', 6, 0, 1.2, 1.0)
    return done(s, ('map', 'keys', 'copier', 'fax', 'bossstand'))
