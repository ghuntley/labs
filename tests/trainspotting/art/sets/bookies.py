"""A smoky betting shop: form boards, a bank of televisions, a grilled counter and a card marked TOILET."""
from _north import *


def board(s, x, w, title, c, seed):
    r = random.Random(seed)
    s.m('gloss', '#e4e2da'); s.box(x - w / 2, 1.15, 0, x + w / 2, 2.2, .03, skip='b')
    s.m('metal', '#999999'); s.box(x - w / 2 - .02, 1.12, 0, x + w / 2 + .02, 1.15, .07, bev=-1)
    s.m('matte', c); flat(s, x - w / 2 + .05, 2.04, x + w / 2 - .05, 2.17, .032)
    s.m('matte', '#f4f4f0'); letters(s, title, x, 2.07, .075, .034, .012)
    for i in range(8):
        y = 1.93 - i * .1; s.m('matte', ['#c02020', '#2050a0', '#f0f0f0', '#111111', '#e08020', '#208040', '#e0c020', '#802080'][i])
        flat(s, x - w / 2 + .06, y, x - w / 2 + .16, y + .085, .032)
        s.m('matte', '#2a3a6a'); L = r.uniform(.3, .55) * w; flat(s, x - w / 2 + .2, y + .035, x - w / 2 + .2 + L, y + .05, .032)
        s.m('matte', '#a02020'); flat(s, x + w / 2 - .2, y + .03, x + w / 2 - .08 - r.random() * .05, y + .055, .032)


def formwall(s, x0, x1, seed):
    r = random.Random(seed)
    s.m('wood', '#6a3a20'); s.box(x0, 1.1, 0, x1, 2.05, .03, skip='b'); s.m('paint', '#2a5a7a'); s.box(x0, 2.05, 0, x1, 2.15, .04, skip='b', bev=-1)
    x = x0 + .06
    while x < x1 - .4:
        w = r.choice([.38, .4, .55]); h = r.uniform(.55, .8); y = 1.98 - h
        if x + w > x1: break
        s.m('matte', r.choice(['#e8e4d8', '#e8d0c8', '#dcdcd0'])); flat(s, x, y, x + w, y + h, .032)
        s.m('matte', '#555555')
        for k in range(3):
            cx = x + .03 + k * (w - .04) / 3
            for j in range(int(h / .05) - 2):
                if r.random() < .8: flat(s, cx, y + .04 + j * .05, cx + (w - .1) / 3 * r.uniform(.6, 1), y + .055 + j * .05, .033)
        s.m('matte', '#222222'); flat(s, x + .03, y + h - .08, x + w - .03, y + h - .03, .033)
        x += w + .04
    s.m('wood', '#5a3018'); s.box(x0, 1.0, 0, x1, 1.04, .32, skip='b'); s.solid(x0, 0, x1, .3, 1.0)
    for i in range(int((x1 - x0) / .7)):
        px = x0 + .35 + i * .7
        s.m('matte', r.choice(['#f0ece0', '#e8e0a0', '#e8c8d0'])); s.cbox(px, 1.04, .15, .09, .02, .15, bev=-1)
        s.m('gloss', '#2040a0'); s.rod((px + .1, 1.045, .1), (px + .14, 1.045, .22), .005, 4)
        if i % 3 == 1: ashtray(s, px + .3, 1.04, .15)


def build():
    Wd, Dp, H = 7.8, 10, 3.0
    ops = {'s': [D_(0, 1.1, 2.3, '#2a4a6a', d=dict(frame='#2a4a6a')), W(-2.3, 2.0, 1.6, .9), W(2.3, 2.0, 1.6, .9)],
           'n': [D_(-2.5, .9, 2.1, '#b8b8a8', d=dict(frame='#8a8a80', panels=False))]}
    s = interior('bookies', Wd, Dp, H, ('woodchip', '#7a6a5c'), ('pubcarpet', (.4, .36, .36)), ops, 'street', neglect=.75, ceil=('ceilingtile', '#a89878'),
                 cornice=False, skirt=None, dado=('wood', '#5a3420', 1.0), light=1.5, rng=9, fit=dict(frame='#2a4a6a', cols=2, rows=2), seed=51)
    r = s.rng
    # the card on the toilet door
    with wallat(s, 'n', -2.5):
        with s.at(0, 1.55, -.095, rz=-.12):
            s.m('matte', '#e8e4d8'); flat(s, -.17, -.07, .17, .07, 0); s.m('matte', '#111111'); letters(s, 'TOILET', 0, -.03, .06, .002, .009, .06)
            s.m('matte', '#222222'); s.rod((-.12, .07, .002), (0, .2, .002), .003, 3); s.rod((.12, .07, .002), (0, .2, .002), .003, 3)
    # boards and televisions on the north wall
    with wallat(s, 'n', 0):
        for i, (t, c) in enumerate((('AYR', '#2050a0'), ('KELSO', '#a02020'), ('PERTH', '#207040'), ('SHAWFIELD', '#c07010'))): board(s, -1.2 + i * 1.05, .98, t, c, i)
        s.m('wood', '#4a2a18'); s.box(-1.75, 2.3, 0, 2.5, 2.34, .55, skip='b')
        for i in range(5):
            with s.at(-1.3 + i * .85, 2.34, .3, rx=.12): tv(s, .62, ['#2a6a2a', '#3a5a2a', '#2a4a7a', '#2a6a30', '#6a4a2a'][i], ('matte', '#c8c0a8' if i % 2 else '#2a2a2a'))
    s.light(.4, 2.3, -4.0, '#a0c8ff', .8, 5, ch=0)
    with wallat(s, 'w', 0):
        formwall(s, -3.6, 3.8, 3)
        for i, x in enumerate((-2.5, 0, 2.5)):
            poster(s, x, 2.55, .9, .5, 'notice', i, cols=('#f0ece0', '#c02020', '#20408a'))
        clock(s, 1.25, 2.55, .18)
    # the counter along the east wall, behind a wire grille
    x0 = 2.45
    s.m('wood', '#5a3018'); s.box(x0, 0, -3.6, x0 + .5, 1.02, 2.2, skip='d'); s.box(x0, 0, 2.2, 3.9, 2.6, 2.3)
    s.m('formica', '#6a4a30'); s.box(x0 - .12, 1.02, -3.65, x0 + .55, 1.06, 2.2)
    s.m('wood', '#4a2a18'); s.box(x0, 2.2, -3.6, x0 + .15, H, 2.2)
    for z in (-3.6, -1.8, -.2, 1.2, 2.15): s.m('wood', '#4a2a18'); s.box(x0 + .02, 1.06, z - .04, x0 + .12, 2.2, z + .04)
    s.m('matte', '#4a4a48'); net(s, (x0 + .07, 1.2, -3.6), (0, 0, 5.8), (0, 1.0, 0), 80, 14, .005)
    s.m('metal', '#8a8a88'); s.box(x0 + .05, 1.19, -3.6, x0 + .09, 1.21, 2.2, bev=-1)
    with s.at(3.2, 0, 2.3): poster(s, -.3, 1.7, .5, .7, 'gig', 3, cols=('#f0d020', '#c02020', '#111111'), text='JACKPOT'); poster(s, .35, 1.6, .4, .55, 'notice', 4)
    with s.at(x0, 0, -4.3, ry=W_): poster(s, 0, 1.6, .6, .8, 'footy', 5, cols=('#e8e4d8', '#2a6a3a', '#c02020'))
    s.solid(x0 - .1, -5, x0 + .1, 2.3, 2.2); s.solid(x0, 2.2, 3.9, 2.3, 2.5)
    s.m('wood', '#5a3018'); s.box(x0, 0, -5, x0 + .1, 2.2, -3.6)
    sign(s, 'PAY HERE', x0 - .01, 2.5, -1.0, W_, 1.6, .4, '#f0ece0', '#a01c1c')
    sign(s, 'NO CREDIT', x0 - .01, 2.5, 1.0, W_, 1.3, .35, '#f0ece0', '#20408a')
    for z in (-2.6, .4, 1.7):  # beige terminals
        with s.at(x0 + .35, 1.06, z, ry=E):
            s.m('matte', '#c8c0a0'); rc(s, 0, 0, 0, .38, .34, .36, .03); s.m('glow', '#1a5a2a'); flat(s, -.14, .08, .14, .3, .182)
    paper(s, x0, 1.06, -1.2, .1, .16, .3, '#e8e0a0'); paper(s, x0 + .05, 1.06, -.8, .1, .16, 1.1); news(s, x0 + .05, 1.06, -.1, 1.4)
    with wallat(s, 'e', -1):
        s.m('metal', '#6a6e70'); s.box(1.2, 0, 0, 1.7, 1.3, .5, skip='bd'); s.box(-2.4, 0, 0, -1.8, .8, .5, skip='bd')
        poster(s, 0, 1.8, 1.2, .7, 'notice', 6, cols=('#e8e4d8', '#20408a', '#333333'))
    striplight(s, 3.3, -1, H, E, .8, 4, '#b0b8b0')
    # rows of fixed seats facing the screens, kept off the standing places
    def seats(x, z, n, k0):
        s.m('metal', '#333333'); s.box(x - n * .28, .3, z - .03, x + n * .28, .36, z + .03, bev=-1)
        for e in (-1, 1): s.cbox(x + e * (n * .28 - .15), 0, z, .05, .3, .4, bev=-1)
        for i in range(n):
            px = x + (i - (n - 1) / 2) * .56
            s.m('vinyl', '#b89a60' if i % 2 else '#a88a50'); rc(s, px, .38, z, .46, .08, .44, .03); rc(s, px, .5, z + .22, .44, .4, .07, .03)
            A(s, f'seat{k0 + i}', px, z, ry=N)
    seats(-.3, -1.4, 5, 0); seats(-2.4, 3.4, 3, 5); A(s, 's3', 0, -.8, ry=0)
    # a standing ledge
    with s.at(1.6, 0, 3.6):
        roundtable(s, .35, 1.05, ('formica', '#6a4a30')); ashtray(s, 0, 1.05, 0); news(s, .05, 1.05, .1, .4); can(s, -.2, 1.05, -.1)
    # strip curtain in the doorway and blinds
    with wallat(s, 's', 0):
        for i in range(8):
            s.m('gloss', ['#3a4a6a', '#8a7a50', '#6a3a30', '#3a5a4a'][i % 4]); x = -.5 + i * .13
            if 2 < i < 6: continue
            flat(s, x, .1, x + .11, 2.25, .04 + (i % 2) * .01)
    for c in (-2.3, 2.3):
        with wallat(s, 's', c): blind(s, 0, .9, 2.0, 1.6, .55, '#c8c0a8', vertical=True)
    with s.at(-3.5, 0, 4.5): s.m('metal', '#555555'); s.lathe([(0, 0), (.18, 0), (.22, .6), (.2, .6), (.16, .05)], 12); litter(s, -.1, -.1, .1, .1, 6, ('slip',), .5)
    for z in (-2.8, 0, 2.8): striplight(s, -.6, z, H, 0, 1.1, 7, '#b8b0a0', '#ffe8c8')
    litter(s, -3.4, -4.6, 2.2, 4.6, 90, ('slip', 'slip', 'slip', 'butt', 'butt', 'news'), 0)
    s.effect('motes', 0, 0, 0, r=3); s.effect('incense', -3.6, 1.1, .5, s=1.5); s.effect('incense', 1.6, 1.1, 3.6, s=1.5)
    A(s, 'boards', .3, -3.8, ry=N); A(s, 'form', -3.1, 1.0, ry=W_)
    grime(s, .5, seed=8)
    return planned(s)
