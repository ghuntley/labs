# Furniture, street fittings and the things Davy carries.
from reg import *

SPINES = ['#6a1e1e', '#1e3a5a', '#2e4a2a', '#7a5a2a', '#3a2a4a', '#8a7a60', '#222222', '#a04a20', '#4a6a7a', '#c8b890', '#5a3a2a']


def books(m, r, x0, x1, y, z, hmax=.3, d=.2, cols=SPINES):
    x = x0
    while x < x1 - .03:
        w = r.uniform(.025, .06); h = hmax * r.uniform(.7, 1)
        if r.random() < .06: x += .08; continue
        m.box(plain(r.choice(cols)), x + w / 2, y + r.uniform(0, .02), z, w * .94, d, h)
        x += w


def shelf(m, w, h, rows, mat, seed, d=.36, two=False):
    r = random.Random(seed)
    for s in (-1, 1): m.box(mat, s * w / 2, 0, 0, .04, d, h)
    m.box(mat, 0, 0, h - .04, w + .06, d + .02, .05)
    if two: m.box(mat, 0, 0, 0, w, .02, h)
    else: m.box(mat, 0, d / 2 - .01, 0, w, .02, h)
    gap = (h - .1) / rows
    for i in range(rows):
        z = .08 + i * gap; m.box(mat, 0, 0, z, w, d, .03)
        if two:
            books(m, r, -w / 2 + .03, w / 2 - .03, -d / 4, z + .03, gap - .06, d * .4)
            books(m, r, -w / 2 + .03, w / 2 - .03, d / 4, z + .03, gap - .06, d * .4)
        else: books(m, r, -w / 2 + .03, w / 2 - .03, -.03, z + .03, gap - .06, d * .6)


@model(.6)
def bookcase(m): shelf(m, 1.0, 2.0, 5, OAK, 1)
@model(.6)
def bookcase2(m): shelf(m, 1.2, 1.3, 3, WOOD, 2)
@model(.6)
def stacks(m): shelf(m, 2.4, 2.3, 6, WOOD, 3, .5, True)
@model(.6)
def stacksTall(m): shelf(m, 3.0, 3.2, 8, DARKW, 4, .4)


@model()
def bed(m):
    m.box(OAK, 0, 0, .12, 1.1, 2.05, .22, .02); legs4(m, OAK, 1.1, 2.05, .14, .07)
    m.box(OAK, 0, 1.02, 0, 1.14, .06, 1.0, .02); m.box(OAK, 0, -1.02, 0, 1.14, .06, .6, .02)
    m.box(cloth('#e8e4dc'), 0, 0, .34, 1.02, 1.98, .2, .05, seg=2)
    m.box(M('rug', '#8090b0'), 0, -.3, .36, 1.1, 1.45, .22, .06, seg=2)
    m.box(cloth('#f0eee8'), 0, .72, .52, .62, .36, .13, .06, seg=2)


@model()
def bed2(m):
    m.box(WOOD, 0, 0, .1, 1.6, 2.1, .25, .02)
    m.box(WOOD, 0, 1.05, 0, 1.66, .07, 1.15, .02)
    m.box(cloth('#e0dcd0'), 0, 0, .35, 1.52, 2.0, .22, .05, seg=2)
    m.box(cloth('#7a6a58'), 0, -.3, .37, 1.62, 1.5, .24, .07, seg=2)
    for s in (-1, 1): m.box(cloth('#e8e4da'), s * .38, .72, .55, .62, .36, .13, .06, seg=2)


@model()
def gurney(m):
    for s in (-1, 1):
        for t in (-1, 1):
            m.rod(CHROME, (s * .35, t * .85, .1), (s * .35, t * .85, .7), .02); m.ball(RUBBER, s * .35, t * .85, .06, .06, sub=1)
        m.rod(CHROME, (s * .42, -.5, .95), (s * .42, .5, .95), .015)
        for t in (-.5, .5): m.rod(CHROME, (s * .42, t, .7), (s * .42, t, .95), .012)
    m.box(STEEL, 0, 0, .68, .85, 2.0, .05); m.box(cloth('#f4f6f8'), 0, 0, .73, .8, 1.95, .14, .04, seg=2)
    m.box(cloth('#a8c8d8'), 0, -.35, .75, .84, 1.3, .15, .04, seg=2); m.box(cloth('#ffffff'), 0, .7, .86, .55, .32, .1, .04)
    m.box(CHROME, 0, 1.0, .7, .85, .03, .5)


@model()
def ivStand(m):
    m.rod(CHROME, (0, 0, 0), (0, 0, 1.9), .012)
    for i in range(4): m.rod(CHROME, (0, 0, .08), (math.cos(i * 1.57) * .25, math.sin(i * 1.57) * .25, .02), .012)
    m.box(gloss('#d0e0e8'), .1, 0, 1.6, .1, .04, .2, .02)
    m.box(plain('#d8d8d0'), -.25, 0, 1.0, .36, .3, .3, .02); m.box(lamp('#40c080'), -.25, -.155, 1.06, .26, .01, .18)
    m.rod(STEEL, (-.25, 0, 0), (-.25, 0, 1.0), .02)


@model()
def curtain(m):
    m.sheet(M('tent', '#9ab8c0'), lambda u, v: ((u - .5) * 2.2, .06 * math.sin(u * 60), .3 + v * 2.0), 60, 1, uvr=(0, 0, 3, 3))
    m.rod(CHROME, (-1.2, 0, 2.35), (1.2, 0, 2.35), .015)


@model()
def fridge(m):
    c = gloss('#d8d0b8')
    m.box(c, 0, 0, .05, .75, .7, 1.7, .04, seg=2)
    m.box(BLACK, 0, -.352, 1.2, .7, .005, .012)
    for z in (.8, 1.3): m.box(CHROME, .3, -.37, z, .025, .03, .25)
    m.box(WHITE, -.1, -.355, 1.35, .15, .005, .2); m.box(RED, -.1, -.36, 1.52, .04, .01, .04)


@model()
def counter(m):
    """Kitchen run with cupboards above."""
    m.box(OAK, 0, 0, .1, 2.4, .6, .78); m.box(BLACK, 0, .03, 0, 2.4, .54, .1)
    m.box(gloss('#c8c0a8'), 0, -.02, .88, 2.44, .66, .04, .01)
    for i in range(5):
        x = -.96 + i * .48; m.box(M('oak', '#e0c8a8'), x, -.305, .16, .43, .02, .5, .01); m.box(M('oak', '#e0c8a8'), x, -.305, .7, .43, .02, .14, .01)
        m.box(CHROME, x, -.325, .76, .1, .02, .015)
    m.box(OAK, 0, .14, 1.45, 2.4, .34, .7)
    for i in range(5): m.box(M('oak', '#e0c8a8'), -.96 + i * .48, -.035, 1.48, .43, .02, .64, .01)
    m.box(CHROME, .4, 0, .921, .6, .4, .005); m.tube(CHROME, [(.4, .24, .92), (.4, .24, 1.12), (.4, .1, 1.14)], .015, 6)
    m.cyl(gloss('#b04030'), -.7, .1, .92, .07, .2, n=10); m.cyl(WHITE, -.5, .12, .92, .06, .15, n=10)


@model()
def ktable(m):
    m.box(gloss('#d0c8b0'), 0, 0, .72, 1.2, .8, .04, .01); m.box(CHROME, 0, 0, .7, 1.21, .81, .03)
    for sx in (-1, 1):
        for sy in (-1, 1): m.rod(CHROME, (sx * .52, sy * .32, 0), (sx * .52, sy * .32, .72), .018)


@model()
def tub(m):
    m.box(PORC, 0, 0, 0, 1.6, .75, .55, .05, seg=2); m.box(gloss('#b8c4c8'), 0, 0, .545, 1.4, .55, .01)
    m.tube(CHROME, [(.7, .3, .55), (.7, .3, 1.9), (.7, .1, 1.95)], .015, 6); m.cyl(CHROME, .7, .1, 1.9, .06, .05, .02, 10)


@model()
def sink(m):
    m.lathe(PORC, [(0, 0), (.12, 0), (.08, .2), (.08, .7), (.25, .78), (.27, .9), (.22, .9), (0, .82)], n=16)
    m.box(glass('#8090a0'), 0, .26, 1.15, .5, .02, .65); m.box(CHROME, 0, .27, 1.13, .54, .02, .69)


@model()
def toilet(m):
    m.lathe(PORC, [(0, 0), (.12, 0), (.1, .2), (.19, .36), (.19, .42), (0, .42)], n=14, s=(1, 1.3, 1))
    m.box(PORC, 0, .28, .4, .45, .2, .4, .03)


@model()
def floorLamp(m):
    m.cyl(BRASS, 0, 0, 0, .15, .03, .12, 14); m.rod(BRASS, (0, 0, 0), (0, 0, 1.4), .012)
    m.cyl(lamp('#ffc890'), 0, 0, 1.32, .22, .3, .14, 16)


@model()
def tableLamp(m):
    m.lathe(gloss('#4a6a7a'), [(0, 0), (.07, 0), (.1, .12), (.03, .28), (.015, .36)], n=12)
    m.cyl(lamp('#ffc890'), 0, 0, .3, .17, .22, .11, 14)


@model()
def phone(m):
    c = gloss('#c8b890'); m.box(c, 0, 0, 0, .2, .22, .08, .02, top=.7)
    m.box(c, 0, .02, .08, .24, .06, .04, .015); m.cyl(WHITE, 0, -.05, .07, .05, .02, n=10, rx=20)


@model()
def machine(m):
    m.box(plain('#2a2a2c'), 0, 0, 0, .26, .18, .06, .01); m.box(glow('#ff2010'), .08, -.091, .03, .015, .005, .01)


@model()
def rug(m):
    m.box(M('rug'), 0, 0, 0, 2.6, 1.8, .015)


@model(.5)
def frame(m):
    m.box(WOOD, 0, 0, 0, .9, .04, .7, .01); quad(m, M('canvas', '#c0a080'), 0, -.025, .06, .78, .58)


def painting(m, w, h, c):
    m.box(GOLD, 0, 0, 0, w, .07, h, .02); quad(m, M('canvas', c), 0, -.04, .1, w - .2, h - .2)


@model(.5)
def painting1(m): painting(m, 1.6, 1.2, '#e0c090')
@model(.5)
def painting2(m): painting(m, 1.1, 1.4, '#90b0e0')
@model(.5)
def painting3(m): painting(m, 2.0, 1.3, '#c0e0a0')


@model()
def door(m):
    m.box(WHITE, 0, 0, 0, 1.06, .08, 2.16); m.box(M('oak', '#c8a888'), 0, -.03, 0, .9, .05, 2.08)
    for z in (.2, 1.15):
        for x in (-.2, .2): m.box(M('oak', '#b89878'), x, -.058, z, .3, .01, .75)
    m.ball(BRASS, .36, -.09, 1.0, .035, sub=1)


@model()
def steelDoor(m):
    m.box(DARK, 0, 0, 0, 1.1, .1, 2.18); m.box(gloss('#5a6a70'), 0, -.04, 0, .95, .05, 2.1)
    m.box(CHROME, 0, -.09, 1.0, .7, .04, .05); m.box(lamp('#ff3020'), 0, -.06, 2.25, .4, .06, .16)


@model()
def radiator(m):
    for i in range(12): m.box(plain('#b8b4a8'), -.45 + i * .08, 0, .1, .055, .18, .6, .02)


@model()
def fireplace(m):
    m.box(BRICK, 0, 0, 0, 1.8, .5, 1.2); m.box(BLACK, 0, -.2, .1, .9, .12, .75)
    m.box(WOOD, 0, -.03, 1.2, 2.0, .6, .08, .01); m.box(STONE, 0, -.2, 0, 2.0, .9, .08)
    m.box(glow('#ff6020'), 0, -.265, .12, .6, .01, .12)


@model()
def woodstove(m):
    m.box(IRONM, 0, 0, .2, .7, .55, .6, .03); legs4(m, IRONM, .7, .55, .22, .06)
    m.box(glow('#ff7020'), 0, -.28, .38, .36, .01, .24); m.cyl(IRONM, 0, .1, .8, .09, 2.4, n=12)
    for i in range(5): m.cyl(BARK, .6 + (i % 3) * .14, .2, .08 + (i // 3) * .13, .07, .5, n=7, rx=90)


@model()
def reception(m):
    m.box(WOOD, 0, 0, 0, 3.0, .7, 1.05, .02); m.box(MARBLE, 0, 0, 1.05, 3.15, .85, .06, .01)
    for i in range(4): m.box(DARKW, -1.1 + i * .73, -.355, .15, .6, .02, .75)
    m.lathe(BRASS, [(0, 0), (.05, 0), (.04, .04), (0, .06)], .8, -.1, 1.11, n=10)


@model()
def bar(m):
    m.box(DARKW, 0, 0, 0, 3.6, .7, 1.05); m.box(M('wood', '#c09070'), 0, -.05, 1.05, 3.7, .9, .06, .02)
    m.rod(BRASS, (-1.8, -.45, .2), (1.8, -.45, .2), .025)
    r = random.Random(3)
    for i in range(7): m.lathe(glass(r.choice(['#2a5a2a', '#6a3a10', '#8090a0'])), [(0, 0), (.04, 0), (.04, .2), (.015, .26), (.015, .32), (0, .32)], -1.5 + i * .45 + r.uniform(-.1, .1), .15, 1.11, n=8)


@model()
def backbar(m):
    r = random.Random(5); m.box(DARKW, 0, .1, 0, 3.4, .1, 2.4)
    for z in (1.1, 1.5, 1.9):
        m.box(WOOD, 0, -.05, z, 3.4, .3, .04); m.box(lamp('#ffb060'), 0, .04, z + .04, 3.3, .01, .3)
        for i in range(22): m.cyl(glass(r.choice(['#3a6a3a', '#8a4a10', '#a0a0b0', '#602020'])), -1.55 + i * .148, -.08, z + .04, .04, r.uniform(.22, .3), .025, 6)


@model()
def booth(m):
    """Diner booth seen side on."""
    for s in (-1, 1):
        m.box(hide('#8a2020'), s * .75, 0, 0, .55, 1.1, .45, .05, seg=2); m.box(hide('#8a2020'), s * 1.0, 0, .4, .16, 1.1, .75, .05, seg=2)
    m.box(gloss('#d8d0c0'), 0, 0, .73, .8, 1.1, .04); m.cyl(CHROME, 0, 0, 0, .05, .73, n=8)


@model()
def cafeTable(m):
    m.lathe(cloth('#f0ece4'), [(0, .76), (.45, .76), (.5, .72), (.55, .45)], n=20)
    m.cyl(IRONM, 0, 0, 0, .04, .74, n=8); m.cyl(IRONM, 0, 0, 0, .25, .03, .2, 12)
    for s in (-1, 1): m.cyl(PORC, s * .25, 0, .76, .12, .015, n=14); m.cyl(glass('#a0b0b8'), s * .2, .18, .76, .03, .14, .04, 8)
    m.cyl(glow('#ffa040'), 0, 0, .76, .03, .06, n=8)


@model()
def pew(m):
    m.box(WOOD, 0, 0, .42, 3, .45, .06); m.box(WOOD, 0, .22, .45, 3, .05, .5, rx=-8)
    for s in (-1.5, 0, 1.5): m.box(WOOD, s, 0, 0, .06, .55, .95, .01)


@model()
def casket(m):
    m.box(gloss('#3a1c10'), 0, 0, .5, 2.1, .7, .45, .05, seg=2); m.box(gloss('#3a1c10'), 0, 0, .95, 2.0, .62, .12, .05, top=.85, seg=2)
    m.rod(BRASS, (-.8, -.38, .7), (.8, -.38, .7), .02); m.box(cloth('#3a3040'), 0, 0, 0, 1.8, .6, .5)
    r = random.Random(3)
    for i in range(5): canopy(m, (-.5 + i * .25, 0, 1.12), .15, 4, 'bloom', r, .18, .6, '#ffffff')


@model()
def wreath(m):
    r = random.Random(4)
    for a in (-.3, .3): m.rod(IRONM, (a, 0, 0), (0, 0, 1.5), .012)
    m.rod(IRONM, (0, .4, 0), (0, 0, 1.5), .012)
    for i in range(12):
        a = i * .5236; canopy(m, (math.cos(a) * .32, -.05, 1.35 + math.sin(a) * .32), .08, 2, 'bloom', r, .16, 1, '#ffe0e8')


@model()
def lectern(m):
    m.box(WOOD, 0, 0, 0, .5, .4, 1.1, .02, top=.8); m.cbox(WOOD, 0, 0, 1.15, .7, .5, .05, rx=15)


@model()
def seats(m):
    """A row of theatre seats."""
    for i in range(6):
        x = -1.5 + i * .6
        m.box(M('velvet', '#8a1820'), x, 0, .38, .5, .48, .12, .04, seg=2); m.box(M('velvet', '#8a1820'), x, .24, .4, .5, .12, .62, .04, rx=-10, seg=2)
        m.box(DARK, x + .3, 0, 0, .05, .5, .65)


@model()
def airSeats(m):
    for i in range(4):
        x = -.9 + i * .6
        m.box(hide('#2a3448'), x, 0, .4, .52, .5, .08, .02); m.box(hide('#2a3448'), x, .25, .45, .52, .07, .45, .02, rx=-10)
        m.box(CHROME, x + .3, 0, .6, .04, .4, .03)
    m.box(CHROME, 0, 0, .34, 2.4, .08, .06); legs4(m, CHROME, 2.2, .4, .36, .04)


@model()
def cabinSeats(m):
    """Airliner seats in profile, facing +x."""
    for i in range(3):
        y = -.5 + i * .5
        m.box(cloth('#3a4a78'), 0, y, .36, .48, .46, .12, .04); m.box(cloth('#3a4a78'), -.24, y, .4, .12, .46, .75, .04, ry=-10)
        m.box(cloth('#e8e8e8'), -.36, y, .98, .13, .3, .16, .02, ry=-10)
    m.box(STEEL, 0, 0, 0, .3, 1.2, .36)


@model()
def filing(m):
    m.box(gloss('#7a8078'), 0, 0, 0, .45, .65, 1.32, .01)
    for i in range(4): m.box(gloss('#868c84'), 0, -.33, .05 + i * .32, .4, .02, .29); m.box(CHROME, 0, -.35, .2 + i * .32, .14, .02, .02)


@model()
def catalog(m):
    m.box(OAK, 0, 0, .5, 1.5, .5, .9, .01); legs4(m, OAK, 1.5, .5, .5, .07)
    for i in range(8):
        for j in range(6):
            m.box(M('oak', '#d8b890'), -.65 + i * .186, -.255, .55 + j * .14, .16, .02, .12); m.box(BRASS, -.65 + i * .186, -.268, .6 + j * .14, .05, .01, .025)


@model()
def readTable(m):
    m.box(WOOD, 0, 0, .74, 2.4, 1.0, .06, .01); legs4(m, WOOD, 2.4, 1.0, .74, .09, .12)
    for x in (-.6, .6):
        m.cyl(BRASS, x, 0, .8, .08, .03, n=10); m.rod(BRASS, (x, 0, .8), (x, 0, 1.15), .012)
        m.cbox(gloss('#1e6a3a'), x, 0, 1.18, .36, .14, .1, b=.03); m.box(lamp('#ffe0a0'), x, 0, 1.125, .3, .1, .01)


@model()
def microfilm(m):
    m.box(WOOD, 0, 0, .72, 1.0, .7, .05); legs4(m, WOOD, 1.0, .7, .72)
    m.box(plain('#b8b0a0'), 0, .05, .77, .6, .55, .7, .03); m.box(lamp('#c8d8c0'), 0, -.23, 1.0, .45, .01, .38)


@model()
def workbench(m):
    m.box(RAW, 0, 0, .85, 2.2, .7, .07); legs4(m, RAW, 2.2, .7, .85, .08)
    m.box(RAW, 0, 0, .25, 2.1, .6, .04); m.box(M('ply', '#b09070'), 0, .33, .92, 2.2, .03, 1.0)
    r = random.Random(2)
    for i in range(10): m.box(r.choice([STEEL, RED, DARK]), -1 + i * .21, .3, 1.2 + r.uniform(0, .3), .04, .03, r.uniform(.15, .3))
    m.box(RED, .6, 0, .92, .5, .25, .22, .01)


@model()
def shopShelf(m):
    r = random.Random(6); m.box(plain('#c8c8c0'), 0, .2, 0, 2.4, .05, 1.9)
    for i in range(5):
        z = .15 + i * .38; m.box(plain('#d8d8d0'), 0, 0, z, 2.4, .45, .03); x = -1.15
        while x < 1.05:
            w = r.uniform(.08, .2); c = r.choice(['#c03020', '#e0a020', '#2060a0', '#308040', '#e8e8e0', '#804080'])
            for k in range(r.randint(1, 4)):
                if x > 1.05: break
                m.box(gloss(c), x + w / 2, -.05, z + .03, w * .9, .2, r.uniform(.15, .28)); x += w


@model()
def tvWall(m):
    r = random.Random(7); m.box(DARK, 0, .1, 0, 3, .5, 2.1)
    for i in range(4):
        for j in range(3):
            x = -1.1 + i * .73; z = .2 + j * .65
            m.box(BLACK, x, -.2, z, .66, .4, .55, .02); m.box(lamp(r.choice(['#6090d0', '#d0a070', '#80c0a0', '#c0c0d0'])), x - .03, -.405, z + .07, .5, .01, .4)


@model()
def vaultShelf(m):
    r = random.Random(8)
    for x in (-1.2, 0, 1.2):
        for y in (-.3, .3): m.box(STEEL, x, y, 0, .05, .05, 2.2)
    for i in range(5):
        z = .1 + i * .5; m.box(STEEL, 0, 0, z, 2.45, .65, .03)
        if i < 4:
            for k in range(9):
                if r.random() < .8: m.box(plain('#7a8a70'), -1.05 + k * .26, -.05, z + .03, .22, .4, r.uniform(.15, .35))


@model()
def depositBoxes(m):
    m.box(STEEL, 0, 0, 0, 3, .3, 2.4)
    for i in range(10):
        for j in range(12): m.box(metal('#b8a888'), -1.35 + i * .3, -.155, .1 + j * .19, .27, .02, .16)


@model()
def vaultDoor(m):
    m.cyl(metal('#5a5e64'), 0, 0, 1.4, 1.4, .5, n=32, rx=90, b=.05); m.cyl(metal('#7a7e84'), 0, -.5, 1.4, 1.1, .06, n=32, rx=90)
    m.torus(BRASS, 0, -.7, 1.4, .45, .04, 24, 6, rx=90)
    for i in range(3):
        a = i * 2.094; m.rod(BRASS, (0, -.7, 1.4), (math.cos(a) * .6, -.7, 1.4 + math.sin(a) * .6), .03)
    for i in range(12):
        a = i * .5236; m.cyl(CHROME, math.cos(a) * 1.25, -.5, 1.4 + math.sin(a) * 1.25, .06, .08, n=8, rx=90)


@model()
def teller(m):
    m.box(MARBLE, 0, 0, 0, 4, .7, 1.1, .02); m.box(WOOD, 0, 0, 1.1, 4.1, .85, .06)
    for i in range(5): m.box(BRASS, -2 + i, 0, 1.16, .05, .05, 1.0)
    m.box(BRASS, 0, 0, 2.16, 4.05, .08, .08)
    for i in range(4): m.box(M('clear', '#a0c0c8'), -1.5 + i, 0, 1.4, .95, .02, .76)


@model()
def stanchion(m):
    for x in (-1, 1): m.cyl(BRASS, x, 0, 0, .15, .04, .1, 12); m.rod(BRASS, (x, 0, 0), (x, 0, .95), .025); m.ball(BRASS, x, 0, .97, .045, sub=1)
    m.tube(M('velvet', '#901820'), [(-1 + i / 4, 0, .9 - .25 * math.sin(i / 8 * math.pi)) for i in range(9)], .025, 6)


@model()
def vending(m):
    m.box(gloss('#a01818'), 0, 0, 0, 1.0, .8, 1.9, .03); m.box(lamp('#ffd8c0'), -.1, -.405, .7, .65, .01, 1.05); m.box(BLACK, 0, -.405, .2, .6, .01, .2)


@model()
def payphone(m):
    m.box(STEEL, 0, .1, 0, .12, .12, 1.1); m.box(STEEL, 0, .05, 1.0, .7, .4, .04)
    for s in (-1, 1): m.box(STEEL, s * .35, .05, 1.0, .03, .45, .9)
    m.box(STEEL, 0, .27, 1.0, .7, .03, .9); m.box(gloss('#1a4a9a'), 0, .05, 1.9, .76, .5, .2); m.box(lamp('#e0ecff'), 0, -.205, 1.94, .6, .01, .12)
    m.box(CHROME, 0, .18, 1.15, .26, .14, .5, .01); m.box(BLACK, -.08, .09, 1.3, .06, .06, .24, .02); m.box(DARK, .05, .105, 1.35, .1, .01, .12)


@model()
def departures(m):
    r = random.Random(9); m.box(BLACK, 0, 0, 0, 3.2, .2, 1.6)
    for j in range(9):
        x = -1.45
        for w in (.4, .9, .5, .6):
            m.box(lamp('#ffc040' if j % 4 else '#60e080'), x + w / 2, -.105, .15 + j * .15, w * r.uniform(.6, .95), .01, .07); x += w + .12


@model()
def checkin(m):
    m.box(plain('#d0d4d8'), 0, 0, 0, 3, .7, 1.05, .02); m.box(gloss('#2a4a8a'), 0, -.355, .5, 3, .01, .25); m.box(DARK, 0, 0, 1.05, 3.05, .8, .05)
    for x in (-.8, .8): m.box(BLACK, x, .1, 1.1, .4, .3, .32, .02)


@model()
def tripod(m):
    for i in range(3):
        a = i * 2.094; m.rod(DARK, (0, 0, 1.3), (math.cos(a) * .4, math.sin(a) * .4, 0), .015)
    camcorder(m, 1.3)


def camcorder(m, z=0):
    m.box(plain('#2a2a2e'), 0, 0, z, .36, .13, .16, .02); m.cyl(BLACK, .18, 0, z + .08, .055, .14, .065, 12, ry=90)
    m.cyl(glass('#203050'), .32, 0, z + .08, .05, .005, n=12, ry=90); m.box(BLACK, -.02, 0, z + .16, .2, .04, .05); m.box(glow('#ff1000'), .1, -.067, z + .12, .015, .005, .015)


@model()
def camera(m): camcorder(m)


@model()
def tapeRack(m):
    r = random.Random(3); m.box(DARKW, 0, 0, 0, 1.0, .25, 1.6)
    for j in range(6):
        for i in range(22):
            if r.random() < .9: m.box(plain(r.choice(['#1a1a1a', '#1a1a1a', '#d8d8d0', '#304080'])), -.45 + i * .042, -.13, .1 + j * .25, .035, .02, .2)


@model()
def hammers(m):
    """The Hammers of Doom."""
    m.box(DARK, 0, 0, 0, 3.4, 2.2, .4, .03)
    for s in (-1, 1):
        m.box(gloss('#701018'), s * 1.5, 0, .4, .35, .5, 4.2, .03); m.box(GOLD, s * 1.5, -.26, .4, .1, .02, 4.2)
    m.box(gloss('#701018'), 0, 0, 4.6, 3.6, .8, .5, .03)
    for i in range(9): m.ball(glow('#ffc060'), -1.6 + i * .4, -.42, 4.85, .07, sub=1)
    m.mark('top', 0, 0, 5.1)


@model(1, False)
def hammer(m):
    m.box(STEEL, 0, 0, .3, 2.2, 1.4, .9, .05)
    for i in range(6):
        for j in range(3): m.spike(CHROME, (-.9 + i * .36, -.45 + j * .45, .32), (-.9 + i * .36, -.45 + j * .45, 0), .1, 6)
    m.cyl(CHROME, 0, 0, 1.2, .15, 3, n=12)


@model(.3)
def drape(m):
    m.sheet(M('tent', '#8a1420'), lambda u, v: ((u - .5) * 3, .12 * math.sin(u * 50), v * 6), 60, 1, uvr=(0, 0, 4, 8))


@model()
def magicBox(m):
    m.box(gloss('#1a2a7a'), 0, 0, .3, .8, .8, 1.9, .02); legs4(m, GOLD, .8, .8, .3, .06)
    for z in (.3, 1.2, 2.12): m.box(GOLD, 0, 0, z, .84, .84, .08)
    m.prism(GOLD, [(math.cos(i * .628 + 1.57) * (.25 if i % 2 == 0 else .1), math.sin(i * .628 + 1.57) * (.25 if i % 2 == 0 else .1)) for i in range(10)], .02, 0, -.4, 1.7, rx=90)


@model()
def amp(m):
    m.box(BLACK, 0, 0, 0, .7, .35, .6, .02); m.box(cloth('#8a8070'), 0, -.176, .06, .6, .01, .4); m.box(BLACK, 0, 0, .62, .7, .3, .25, .02)


@model()
def drums(m):
    m.cyl(gloss('#a01820'), 0, .2, .3, .3, .4, n=18, rx=90); m.cyl(WHITE, 0, -.2, .3, .28, .01, n=18, rx=90)
    for s in (-1, 1):
        m.cyl(gloss('#a01820'), s * .2, 0, .65, .15, .22, n=14); m.rod(CHROME, (s * .6, 0, 0), (s * .6, 0, 1.1), .01); m.cyl(GOLD, s * .6, 0, 1.1, .25, .03, .03, 16)
    m.cyl(CHROME, -.5, -.1, .55, .18, .14, n=14)


@model(.5)
def stringLights(m):
    pts = [(-4 + i * .5, 0, -.5 * math.sin(i / 16 * math.pi)) for i in range(17)]
    m.tube(BLACK, pts, .008, 4)
    for i, p in enumerate(pts[1:-1]): m.ball(glow(['#ffb050', '#ff6040', '#60c0ff', '#80ff80'][i % 4]), p[0], 0, p[2] - .06, .045, sub=1)


# ------------------------------------------------------------ street
@model()
def streetLamp(m):
    m.lathe(IRONM, [(0, 0), (.16, 0), (.12, .5), (.07, .7), (.05, 4.2), (0, 4.2)], n=10)
    m.tube(IRONM, curve([(0, 0, 4.1), (.2, 0, 4.6), (.8, 0, 4.75), (1.2, 0, 4.65)], 4), .04, 6)
    m.box(IRONM, 1.3, 0, 4.55, .6, .28, .12, .04, top=.7); m.box(glow('#ffc080'), 1.3, 0, 4.53, .45, .2, .03)
    m.mark('light', 1.3, 0, 4.4)


@model()
def parkLamp(m):
    m.lathe(IRONM, [(0, 0), (.18, 0), (.14, .4), (.06, .8), (.045, 3.2), (.1, 3.3), (0, 3.3)], n=10)
    m.ball(glow('#ffd8a0'), 0, 0, 3.5, .22, (1, 1, 1.2), 2); m.cyl(IRONM, 0, 0, 3.72, .12, .15, .01, 10)
    m.mark('light', 0, 0, 3.5)


@model()
def parkBench(m):
    for i in range(4): m.box(WOOD, 0, -.2 + i * .12, .43, 1.8, .09, .04)
    for i in range(3): m.box(WOOD, 0, .26 + i * .03, .55 + i * .14, 1.8, .04, .1, rx=-12)
    for s in (-.8, .8):
        m.tube(IRONM, [(s, -.25, 0), (s, -.2, .42), (s, .22, .42), (s, .34, .95)], .03, 6); m.rod(IRONM, (s, .25, 0), (s, .2, .42), .03)


@model()
def hydrant(m):
    m.lathe(gloss('#b02818'), [(0, 0), (.15, 0), (.12, .08), (.11, .6), (.14, .62), (.1, .72), (0, .78)], n=12)
    for s in (-1, 1): m.cyl(CHROME, s * .1, 0, .45, .05, .1, n=8, ry=s * 90)


@model()
def litterBin(m):
    m.cyl(plain('#2a4a34'), 0, 0, 0, .26, .9, .32, 14); m.torus(plain('#2a4a34'), 0, 0, .9, .32, .03, 16, 5); m.cyl(BLACK, 0, 0, .88, .28, .03, n=12)


@model()
def dumpster(m):
    m.box(gloss('#2a5040'), 0, 0, .15, 2.0, 1.3, 1.2, .03, top=(1, 1.1)); m.cbox(BLACK, 0, 0, 1.4, 2.05, 1.45, .06, rx=6)
    for s in (-.8, .8):
        for t in (-.5, .5): m.ball(RUBBER, s, t, .08, .08, sub=1)


@model()
def mailbox(m):
    m.box(gloss('#1e3a78'), 0, 0, .25, .55, .55, .8, .02); m.cyl(gloss('#1e3a78'), -.275, 0, 1.05, .275, .55, n=16, ry=90); legs4(m, gloss('#1e3a78'), .55, .55, .26, .06)


@model()
def meter(m):
    m.rod(STEEL, (0, 0, 0), (0, 0, 1.15), .03); m.box(STEEL, 0, 0, 1.15, .18, .14, .28, .05, seg=2); m.box(WHITE, 0, -.072, 1.3, .1, .01, .07); m.box(RED, 0, -.075, 1.31, .03, .01, .04)


@model()
def newsstand(m):
    r = random.Random(4); m.box(gloss('#2a4a3a'), 0, 0, 0, 2.6, 1.4, 2.3); m.box(gloss('#2a4a3a'), 0, -.3, 2.3, 2.9, 2.2, .12)
    m.box(lamp('#ffe0b0'), 0, -.705, 1.0, 2.3, .01, 1.0)
    for j in range(4):
        for i in range(9): m.box(plain(r.choice(SPINES + ['#e0e0e0', '#d03030', '#e0c020'])), -1.05 + i * .26, -.73 - (3 - j) * .03, .3 + j * .42, .22, .03, .3)


@model()
def signal(m):
    m.rod(DARK, (0, 0, 0), (0, 0, 5.5), .08); m.rod(DARK, (0, 0, 5.3), (4, 0, 5.3), .06)
    m.box(gloss('#c8a020'), 3.6, 0, 4.3, .35, .3, 1.0, .02)
    for i, c in enumerate(['#ff2010', '#402a00', '#003018']): m.ball(glow(c) if i == 0 else gloss(c), 3.6, -.16, 5.1 - i * .3, .1, (1, .4, 1), 1)


@model()
def pole(m):
    m.cyl(M('bark', '#8a7868'), 0, 0, -.5, .16, 9.5, .11, 8); m.box(PLANK, 0, 0, 8.2, 2.4, .1, .12)
    for x in (-1.1, -.5, .5, 1.1): m.cyl(PORC, x, 0, 8.32, .04, .14, n=6)


@model()
def fence(m):
    for i in range(16): m.box(M('siding'), -1.9 + i * .25, 0, 0, .1, .03, 1.0, top=(.3, 1))
    for z in (.25, .7): m.box(M('siding'), 0, .03, z, 4, .04, .08)


@model()
def railFence(m):
    for x in (-2, 0, 2): m.box(PLANK, x, 0, -.2, .14, .14, 1.5)
    for z in (.5, 1.0): m.box(PLANK, 0, -.08, z, 4.1, .05, .14)


@model()
def ironFence(m):
    for i in range(26): m.rod(IRONM, (-2 + i * .16, 0, 0), (-2 + i * .16, 0, 1.6), .012, n=4); m.spike(IRONM, (-2 + i * .16, 0, 1.6), (-2 + i * .16, 0, 1.72), .025)
    for z in (.15, 1.45): m.box(IRONM, 0, 0, z, 4.05, .03, .04)


@model()
def railing(m):
    for i in range(21): m.rod(IRONM, (-2 + i * .2, 0, 0), (-2 + i * .2, 0, 1.05), .012 if i % 5 else .03, n=5)
    m.box(IRONM, 0, 0, 1.05, 4.05, .07, .05); m.box(IRONM, 0, 0, .1, 4, .03, .03)


@model()
def grave(m):
    m.box(M('stone', '#a0a0a0'), 0, 0, 0, .9, .35, .15, .02)
    pts = [(-.35, 0), (.35, 0)] + [(.35 * math.cos(a / 8 * math.pi), .6 + .2 * math.sin(a / 8 * math.pi)) for a in range(9)]
    m.wall(M('stone', '#b0b0b0'), pts, .14, 0, 0, .15, b=.015)


@model()
def grave2(m):
    m.box(M('stone', '#909498'), 0, 0, 0, 1.2, .4, .2, .02); m.box(M('stone', '#a0a4a8'), 0, 0, .2, 1.0, .2, .8, .04)


@model()
def obelisk(m):
    m.box(STONE, 0, 0, 0, .9, .9, .5, .03); m.box(STONE, 0, 0, .5, .5, .5, 2.2, top=.6); m.box(STONE, 0, 0, 2.7, .3, .3, .3, top=.05)


@model()
def scope(m):
    """Coin-operated telescope."""
    m.lathe(CHROME, [(0, 0), (.2, 0), (.08, .1), (.06, 1.1), (0, 1.1)], n=12)
    with m.at(0, 0, 1.25, ry=-10):
        m.box(metal('#b0b8c0'), 0, 0, -.15, .5, .36, .3, .1, seg=3); m.box(BLACK, -.27, 0, -.05, .06, .2, .1)


@model()
def awning(m):
    for i in range(8):
        c = '#a02828' if i % 2 else '#e8e0d0'; x = -2 + i * .5
        m.sheet(M('tent', c), lambda u, v, x=x: (x + u * .5, -1.4 * v, .8 - .8 * v), 1, 1)
        m.sheet(M('tent', c), lambda u, v, x=x: (x + u * .5, -1.4, -.25 * v), 1, 1)


@model()
def umbrella(m):
    m.rod(WHITE, (0, 0, 0), (0, 0, 2.4), .025)
    for i in range(8): m.lathe(cloth('#c83a2a' if i % 2 else '#f0e8d8'), [(1.4, 2.0), (0, 2.45)], n=1, arc=45, a0=i * 45, smooth=False); m.lathe(cloth('#c83a2a' if i % 2 else '#f0e8d8'), [(0, 2.44), (1.4, 1.99)], n=1, arc=45, a0=i * 45, smooth=False)


@model()
def lounger(m):
    m.box(WHITE, 0, 0, .3, 1.9, .65, .06); m.cbox(WHITE, -.75, 0, .55, .6, .65, .06, ry=40); legs4(m, WHITE, 1.8, .6, .3, .05)
    m.box(cloth('#3a8ab0'), .2, 0, .36, 1.3, .6, .06, .02)


@model()
def bollard(m): m.lathe(IRONM, [(0, 0), (.2, 0), (.14, .1), (.13, .45), (.2, .5), (.18, .58), (0, .6)], n=12)


@model()
def pump(m):
    m.box(gloss('#c02820'), 0, 0, 0, .6, .4, 1.5, .04); m.box(WHITE, 0, -.205, 1.0, .4, .01, .3); m.ball(lamp('#ffffff'), 0, 0, 1.7, .22, (1, .5, 1), 2)
    m.tube(BLACK, curve([(.3, 0, 1.2), (.55, 0, .6), (.45, -.1, .3), (.32, -.1, .9)], 4), .02, 5)


@model()
def fireEscape(m):
    for k in range(3):
        z = k * 3.2; m.box(IRONM, 0, 0, z, 4, 1.2, .05)
        m.box(IRONM, 0, -.6, z + 1, 4, .04, .04)
        for i in range(17): m.box(IRONM, -2 + i * .25, -.6, z, .025, .025, 1)
        for s in (-2, 2): m.box(IRONM, s, 0, z + 1, .04, 1.2, .04)
        if k < 2:
            for y in (-.4, .1): m.beam(IRONM, (-1.4, y, z), (1.4, y, z + 3.2), .04, .15)
            for i in range(12): m.box(IRONM, -1.3 + i * .235, -.15, z + .2 + i * .265, .2, .5, .03)


@model()
def waterTower(m):
    for i in range(4):
        a = i * 1.5708 + .78; m.beam(DARK, (math.cos(a) * 2, math.sin(a) * 2, 0), (math.cos(a) * 1.8, math.sin(a) * 1.8, 3), .2)
    m.cyl(M('planks', '#a08870'), 0, 0, 3, 2.2, 4, 2.1, 20); m.cyl(M('roof'), 0, 0, 7, 2.4, 1.6, .05, 20)
    for z in (3.6, 4.8, 6.2): m.torus(DARK, 0, 0, z, 2.19, .03, 24, 4)


@model()
def acUnit(m):
    m.box(STEEL, 0, 0, 0, 1.6, 1.1, 1.0, .03); m.cyl(DARK, 0, 0, 1.0, .4, .05, n=16)
    for i in range(6): m.box(DARK, 0, -.555, .2 + i * .12, 1.3, .01, .05)


@model()
def sign(m):
    """Roadside billboard."""
    for x in (-3, 3): m.box(PLANK, x, 0, 0, .3, .3, 5)
    m.box(WHITE, 0, 0, 4, 9, .2, 3.5); quad(m, M('canvas', '#e0a070'), 0, -.11, 4.15, 8.7, 3.2)


@model()
def billboard(m):
    """Neon sign for Times Square; tinted per placement."""
    m.box(DARK, 0, .1, 0, 6, .3, 4)
    quad(m, M('advert'), 0, -.06, .15, 5.7, 3.7)


@model()
def neon(m):
    m.box(DARK, 0, .05, 0, 3, .15, .9)
    for z in (.08, .8): m.box(glow('#ffffff'), 0, -.04, z, 2.85, .03, .04)
    for x in (-1.42, 1.42): m.box(glow('#ffffff'), x, -.04, .08, .04, .03, .76)
    m.tube(glow('#ffffff'), [(-1.15 + i * .115, -.04, .45 + .13 * math.sin(i * .8)) for i in range(21)], .025, 5)


@model()
def sandbox(m):
    for s in (-1, 1): m.box(RAW, 0, s * 1.5, 0, 3.2, .15, .25); m.box(RAW, s * 1.5, 0, 0, .15, 3.2, .25)
    m.box(M('sand'), 0, 0, 0, 2.9, 2.9, .18)


@model()
def swing(m):
    for s in (-1.6, 1.6):
        for t in (-.8, .8): m.rod(gloss('#2a6aa0'), (s, t, 0), (s, 0, 2.4), .04)
    m.rod(gloss('#2a6aa0'), (-1.7, 0, 2.4), (1.7, 0, 2.4), .05)
    for x in (-.6, .6):
        for s in (-.2, .2): m.rod(STEEL, (x + s, 0, 2.4), (x + s, 0, .5), .008, n=4)
        m.box(RUBBER, x, 0, .48, .45, .2, .03)


@model()
def kite(m):
    m.wall(plain('#e03a2a'), [(0, -.6), (.4, 0), (0, .5), (-.4, 0)], .01); m.wall(plain('#f0c020'), [(0, -.6), (.4, 0), (0, 0)], .02)
    m.tube(WHITE, [(0, 0, -.6), (.2, 0, -1), (-.1, 0, -1.4), (.2, 0, -1.8)], .015, 4)


@model()
def fountain(m):
    m.lathe(STONE, [(0, 0), (4, 0), (4, .6), (3.7, .6), (3.7, .3), (0, .3)], n=32); m.cyl(M('pool'), 0, 0, .3, 3.7, .18, n=32)
    m.lathe(STONE, [(0, .3), (.6, .3), (.3, 1), (.25, 1.6), (1.3, 1.9), (1.3, 2.05), (0, 2.0)], n=20); m.cyl(STONE, 0, 0, 2, .15, .8, .08, 10)


@model()
def column(m):
    m.box(MARBLE, 0, 0, 0, 1.1, 1.1, .4, .03); m.cyl(MARBLE, 0, 0, .4, .42, 6, .36, 20); m.box(MARBLE, 0, 0, 6.4, 1.1, 1.1, .4, .03)


@model()
def ruin(m):
    r = random.Random(3)
    for i, h in enumerate([4.5, 3.2, 1.4, 4.5]):
        m.box(M('sandstone'), i * 3 - 4.5, 0, 0, 1, 1, .3); m.cyl(M('sandstone'), i * 3 - 4.5, 0, .3, .38, h, .34, 14)
    m.box(M('sandstone'), -4.5, 0, 4.8, 1.2, 1, .5)


@model()
def campfire(m):
    for i in range(9): m.rock(ROCK, math.cos(i * .7) * .55, math.sin(i * .7) * .55, 0, .16, (1, 1, .8), i, 1)
    for i in range(5): m.rod(BARK, (math.cos(i * 1.26) * .4, math.sin(i * 1.26) * .4, .05), (0, 0, .4), .05, n=6)
    m.cyl(glow('#ff5010'), 0, 0, 0, .3, .06, .2, 10)


@model()
def logSeat(m): m.cyl(BARK, -.7, 0, .2, .2, 1.4, .18, 10, ry=90)


@model()
def cairn(m):
    for i in range(5): m.rock(ROCK, 0, 0, i * .16, .35 - i * .05, (1, 1, .5), i + 3, 2)


@model()
def lumberPile(m):
    for j in range(6):
        for i in range(5): m.box(M('raw', '#f0d8b0'), 0, -.5 + i * .25, .1 + j * .1, 3.6, .22, .08)
    for x in (-1.2, 1.2): m.box(PLANK, x, 0, 0, .1, 1.3, .1)


@model()
def stall(m):
    r = random.Random(12); m.box(PLANK, 0, 0, 0, 2.4, 1, .9); legs4(m, PLANK, 2.4, 1, 2.3, .07, .03)
    m.sheet(M('tent', '#c87a30'), lambda u, v: ((u - .5) * 2.8, (v - .5) * 1.6, 2.4 - v * .3 - .08 * math.sin(u * 3.14)), 6, 2)
    for i in range(6): m.ball(plain(r.choice(['#c04020', '#d0a020', '#608030', '#a06030'])), -1 + i * .4, -.1, .9, .18, (1, 1, .7), 1, flat=0)


@model()
def lifeboat(m):
    m.loft(gloss('#f0f0ec'), [(-3.5, .1, .2, .9), (-2.8, .8, .5, .7, 2.5), (-1.5, 1.2, .6, .6, 3), (1.5, 1.2, .6, .6, 3), (2.8, .8, .5, .7, 2.5), (3.5, .1, .2, .9)], 16, axis='x')
    m.loft(gloss('#f06a18'), [(-2.6, .5, .1, 1.1), (-1.8, 1.0, .5, 1.2, 3), (1.8, 1.0, .5, 1.2, 3), (2.6, .5, .1, 1.1)], 12, axis='x')
    for i in range(6): m.box(PANE, -1.5 + i * .6, -1.0, 1.25, .4, .05, .2)


@model()
def engine(m):
    m.box(gloss('#4a6a5a'), 0, 0, 0, 4, 1.6, 1.6, .05); m.box(DARK, 0, 0, 0, 4.4, 2, .3)
    for i in range(6): m.cyl(STEEL, -1.6 + i * .64, 0, 1.6, .25, .5, n=12); m.cyl(gloss('#4a6a5a'), -1.6 + i * .64, -.8, .9, .22, .1, n=12, rx=90)
    m.tube(metal('#b07040'), curve([(-2, .5, 1.8), (-2.6, .5, 2.4), (2.6, .5, 2.5), (3, .5, 3.5)], 5), .15, 8)


@model()
def galley(m):
    m.box(STEEL, 0, 0, 0, 3, .9, .9, .02); m.box(DARK, 0, 0, .9, 2.8, .7, .02); m.box(STEEL, 0, .1, 2.0, 3.2, 1.1, .5, top=(1, .6))
    for i in range(4): m.cyl(CHROME, -1.1 + i * .7, 0, .92, .22, .35 if i % 2 else .2, n=14)


@model()
def chainedDoor(m):
    m.box(DARK, 0, 0, 0, 1.3, .15, 2.2, .05); m.box(gloss('#8a3030'), 0, -.05, .05, 1.1, .1, 2.05, .05)
    for s in (-1, 1): m.beam(CHROME, (-.6, -.13, 1.1 + s * .5), (.6, -.13, 1.1 - s * .5), .05)
    m.box(BRASS, 0, -.17, 1.0, .14, .06, .16, .01)


@model()
def vent(m):
    m.tube(gloss('#e8e8e4'), curve([(0, 0, 0), (0, 0, 1.4), (.3, 0, 2.0), (.7, 0, 2.1)], 5), [.4, .4, .4, .4, .4, .4, .42, .45, .5, .55, .6, .65, .7, .72, .74, .75], 14, cap=False)
    m.cyl(plain('#802020'), .68, 0, 2.1, .7, .02, n=14, ry=90)


@model()
def deckChair(m):
    m.box(M('deck'), 0, 0, .3, 1.8, .6, .05); m.cbox(M('deck'), -.7, 0, .55, .6, .6, .05, ry=45); legs4(m, M('deck'), 1.7, .55, .3, .05)


@model()
def shipRail(m):
    for i in range(5): m.rod(gloss('#f0f0ec'), (-2 + i, 0, 0), (-2 + i, 0, 1.05), .025, n=6)
    m.rod(M('wood'), (-2, 0, 1.07), (2, 0, 1.07), .04, n=6)
    for z in (.35, .7): m.rod(gloss('#f0f0ec'), (-2, 0, z), (2, 0, z), .015, n=4)


@model()
def baggage(m):
    r = random.Random(5); m.box(STEEL, 0, 0, .4, 3, 1.6, .1)
    for s in (-1.1, 1.1):
        for t in (-.7, .7): m.cyl(RUBBER, s, t + .08, .22, .22, .16, n=12, rx=90)
    for i in range(14): m.box(hide(r.choice(['#3a2a20', '#20304a', '#5a1a1a', '#2a2a2a', '#6a5a40'])), -1.1 + (i % 5) * .55, (i // 5 % 2 - .5) * .6, .5 + (i // 10) * .4, .5, .6, .38, .04)


@model()
def airstair(m):
    for i in range(14): m.box(STEEL, i * .28, 0, .2 + i * .22, .3, 1.4, .05)
    for s in (-.7, .7):
        m.beam(WHITE, (-.1, s, .1), (3.8, s, 3.2), .08, .3); m.beam(WHITE, (-.1, s, 1.1), (3.8, s, 4.2), .05)
        for i in range(0, 14, 4): m.rod(WHITE, (i * .28, s, .2 + i * .22), (i * .28, s, 1.2 + i * .22), .02)
    m.box(STEEL, 4.4, 0, 3.2, 1.4, 1.4, .1); m.box(WHITE, 3, 0, .3, 3, 1.6, .5)


@model()
def floodlight(m):
    m.cyl(STEEL, 0, 0, 0, .2, 14, .12, 8); m.box(STEEL, 0, 0, 14, 2.4, .3, .2)
    for i in range(4): m.box(glow('#fff0d8'), -.9 + i * .6, -.2, 14.2, .45, .2, .35)


@model()
def cockpit(m):
    m.box(DARK, 0, 0, 0, .8, 2.2, .9); m.cbox(DARK, -.1, 0, 1.1, .5, 2.2, .5, ry=-25)
    r = random.Random(1)
    for i in range(16): m.box(lamp(r.choice(['#40ff80', '#ffb030', '#60c0ff'])), -.38, -1 + i * .13, .95 + (i % 3) * .1, .02, .07, .05)
    m.box(hide('#3a3a40'), -1.1, -.5, .3, .5, .5, .15, .04); m.box(hide('#3a3a40'), -1.35, -.5, .4, .12, .5, .8, .04)


@model()
def windsock(m):
    m.rod(WHITE, (0, 0, 0), (0, 0, 5), .05)
    for i in range(5): m.cyl(cloth('#f06020' if i % 2 == 0 else '#f0f0f0'), i * .5, 0, 4.8 - i * .06, .35 - i * .04, .5, .31 - i * .04, 10, ry=97, cap=False)


# ------------------------------------------------------------ carried things
@model(.5)
def suitcase(m):
    m.box(hide('#6a4028'), 0, 0, 0, .62, .2, .42, .03, seg=2)
    for x in (-.18, .18): m.box(hide('#3a2414'), x, 0, -.002, .04, .206, .426, .01)
    m.tube(hide('#3a2414'), curve([(-.08, 0, .42), (0, 0, .48), (.08, 0, .42)], 3), .012, 5)
    for x in (-.3, .3): m.box(BRASS, x, 0, .38, .05, .21, .05)


@model(.5)
def bookStack(m):
    r = random.Random(1)
    for i in range(5): m.box(hide(r.choice(SPINES[:5])), r.uniform(-.02, .02), 0, i * .055, .26, .19, .052, .005, rz=r.uniform(-8, 8))


@model(.5)
def duffel(m):
    m.loft(cloth('#2e3a2e'), [(-.36, .05, .05, .16), (-.32, .15, .15, .16), (0, .17, .16, .16), (.32, .15, .15, .16), (.36, .05, .05, .16)], 12, axis='x')
    for x in (-.12, .12): m.torus(BLACK, x, 0, .16, .168, .012, 14, 4, ry=90)


@model(.5)
def box(m):
    m.box(plain('#a88458'), 0, 0, 0, .5, .4, .38, .01); m.box(plain('#c8b088'), 0, 0, .379, .5, .07, .004); m.box(plain('#c8b088'), 0, -.201, .28, .07, .003, .1)


@model(.5)
def parcel(m): m.box(plain('#e8e0d0'), 0, 0, 0, .3, .2, .1, .01); m.box(RED, 0, 0, -.001, .03, .203, .103)


@model(.5)
def paper(m): m.box(WHITE, 0, 0, 0, .22, .3, .012); m.box(plain('#e8dcb8'), .02, .01, .012, .22, .3, .01, rz=12)


@model(.5)
def blanket(m):
    for i in range(3): m.box(M('wool', '#8a3a30' if i != 1 else '#c8b8a0'), 0, 0, i * .07, .5, .4, .075, .03, seg=2)


@model(.5)
def bedroll(m):
    m.cyl(cloth('#3a6a4a'), -.3, 0, .16, .16, .6, n=14, ry=90, b=.03)
    for x in (-.15, .15): m.cyl(BLACK, x, 0, .16, .165, .03, n=14, ry=90)


@model(.5)
def bouquet(m):
    r = random.Random(3); m.cyl(plain('#e8e0d0'), 0, 0, 0, .03, .3, .13, 10)
    for i in range(9): m.ball(plain(r.choice(['#c01828', '#e04060', '#f0f0f0', '#f0c040'])), math.cos(i * 2.4) * .09 * (i / 9 + .2), math.sin(i * 2.4) * .09 * (i / 9 + .2), .33 + r.uniform(0, .06), .045, sub=1)


@model(.5)
def groceries(m):
    m.box(plain('#b08a5a'), 0, 0, 0, .3, .2, .36); m.cyl(plain('#d0a060'), .06, 0, .3, .035, .25, n=8, ry=15); m.ball(plain('#4a8a30'), -.06, 0, .38, .08, sub=1)


@model(.5)
def medkit(m): m.box(gloss('#e8e8e8'), 0, 0, 0, .34, .14, .24, .02); m.box(RED, 0, -.072, .1, .14, .005, .04); m.box(RED, 0, -.072, .05, .04, .005, .14)


@model(.5)
def torch(m): m.cyl(CHROME, -.12, 0, .04, .025, .18, n=10, ry=90); m.cyl(CHROME, .06, 0, .04, .025, .07, .04, 10, ry=90)


@model(.5)
def planksLoad(m):
    for i in range(4): m.box(M('raw', '#f0d8b0'), 0, (i % 2) * .16 - .08, (i // 2) * .05, 1.8, .15, .045)


@model(.5)
def rockLoad(m): m.rock(M('strata', '#e0c0a0'), 0, 0, .12, .25, (1.2, 1, .8), 4, 2)


@model(.5)
def litter(m):
    m.cyl(metal('#c03030'), 0, 0, .035, .035, .12, n=8, ry=90); m.ball(WHITE, .2, .05, .05, .06, sub=1, jit=.3); m.cyl(glass('#406030'), -.2, 0, .04, .04, .22, .02, 8, ry=80)


@model(.5)
def jug(m): m.box(gloss('#a8c8e0'), 0, 0, 0, .26, .26, .36, .06, seg=2); m.cyl(gloss('#2050a0'), 0, 0, .36, .04, .05, n=8)


@model(.5)
def signBoard(m): m.box(PLANK, 0, 0, 0, .06, .06, .9); m.box(PLY, 0, -.04, .6, .7, .03, .4); [m.box(BLACK, 0, -.058, .68 + i * .1, .5 - i * .08, .005, .04) for i in range(3)]


@model(.5)
def pots(m):
    for i in range(4): m.cyl(CHROME if i % 2 else DARK, (i % 2) * .05, 0, i * .13, .16 - i * .015, .12, n=14)


@model(.5)
def jackets(m):
    for i in range(3): m.box(cloth('#f06a18'), 0, 0, i * .1, .45, .5, .1, .04, rz=i * 10)


@model(.5)
def lei(m):
    for i in range(16):
        a = i / 16 * 6.283; m.ball(plain('#c050c0' if i % 2 else '#f0e0f0'), math.cos(a) * .18, math.sin(a) * .18, .04, .045, sub=1)


@model(.5)
def gadget(m): m.cyl(CHROME, -.1, 0, .03, .02, .2, n=8, ry=90); m.rod(DARK, (0, 0, .03), (0, 0, .2), .004, n=4); m.ball(glow('#ff2010'), .1, 0, .03, .015, sub=1)


@model(.5)
def cups(m):
    m.cyl(gloss('#f0f0f0'), 0, 0, 0, .1, .2, .13, 12); m.cyl(RED, 0, 0, .07, .113, .06, .122, 12)
    m.cyl(WHITE, .22, 0, 0, .035, .12, .045, 10)


@model(.5)
def purse(m): m.box(hide('#5a2a3a'), 0, 0, 0, .32, .12, .22, .04, top=(.8, .8)); m.torus(hide('#5a2a3a'), 0, 0, .22, .09, .01, 12, 4, rx=90, arc=180)


@model(.5)
def windowFrame(m):
    for s in (-1, 1): m.box(RAW, s * .5, 0, 0, .06, .06, 1.0); m.box(RAW, 0, 0, .47 + s * .47, 1.06, .06, .06)
    m.box(RAW, 0, 0, 0, .03, .04, 1.0); m.box(M('clear', '#a0c0d0'), 0, 0, .05, .95, .01, .9)


@model(.5)
def cash(m):
    for i in range(6): m.box(plain('#7a8a70'), (i % 3) * .17 - .17, 0, (i // 3) * .06, .16, .08, .055); m.box(plain('#d8c8a0'), (i % 3) * .17 - .17, 0, (i // 3) * .06, .03, .083, .057)


@model(.5)
def reel(m): m.box(plain('#6a6a60'), 0, 0, 0, .12, .12, .04); m.cyl(DARK, 0, 0, .04, .05, .03, n=12)


@model(.5)
def blueprints(m):
    for i in range(3): m.cyl(plain('#3a5a9a'), -.35, i * .07 - .07, .04 + (i == 2) * .06, .035, .7, n=8, ry=90)


@model(.5)
def bucket(m): m.lathe(STEEL, [(0, 0), (.12, 0), (.16, .3), (.15, .3), (0, .02)], n=14); m.torus(STEEL, 0, 0, .3, .16, .006, 12, 4, rx=90, arc=180)


@model(.5)
def pebble(m): m.rock(ROCK, 0, 0, .05, .08, (1.2, 1, .8), 2, 1)
