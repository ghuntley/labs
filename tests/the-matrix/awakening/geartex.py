"""Paints the `gear` atlas (gearlayout.py). Registered with surfaces.py."""
import math, random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
import textures as tx
from gearlayout import R as RECTS, SPINES, SWATCH_C

K = 2  # painted at 2048


def rgb(c):
    return tuple(int(c[i:i + 2], 16) for i in (1, 3, 5)) if isinstance(c, str) else tuple(int(v) for v in c)


def sh(c, k): return tuple(max(0, min(255, int(v * k))) for v in rgb(c))


class Cell:
    """One cell of the atlas. Drawing sets colour, height, roughness and metal together. Units are layout pixels."""
    def __init__(s, name, bg, h=0.5, r=0.5, m=0.0):
        s.r = RECTS[name]; _, _, s.w, s.h = s.r; S = (s.w * K, s.h * K)
        s.c = Image.new('RGB', S, rgb(bg)); s.z = Image.new('L', S, int(h * 255)); s.o = Image.new('RGB', S, (255, int(r * 255), int(m * 255)))
        s.dc, s.dz, s.do = ImageDraw.Draw(s.c), ImageDraw.Draw(s.z), ImageDraw.Draw(s.o)

    def _all(s, c, h, r, m):
        if c is not None: yield s.dc, rgb(c)
        if h is not None: yield s.dz, int(h * 255)
        if r is not None or m is not None: yield s.do, (255, int((0.5 if r is None else r) * 255), int((m or 0) * 255))

    def rect(s, x, y, w, h, c=None, z=None, r=None, m=None, rad=0):
        b = [x * K, y * K, (x + w) * K - 1, (y + h) * K - 1]
        for d, v in s._all(c, z, r, m):
            if rad: d.rounded_rectangle(b, rad * K, fill=v)
            else: d.rectangle(b, fill=v)

    def dot(s, x, y, rad, c=None, z=None, r=None, m=None, ry=None):
        ry = ry or rad
        for d, v in s._all(c, z, r, m): d.ellipse([(x - rad) * K, (y - ry) * K, (x + rad) * K, (y + ry) * K], fill=v)

    def ring(s, x, y, rad, w, c=None, z=None, r=None, m=None):
        for d, v in s._all(c, z, r, m): d.ellipse([(x - rad) * K, (y - rad) * K, (x + rad) * K, (y + rad) * K], outline=v, width=max(1, int(w * K)))

    def line(s, pts, w, c=None, z=None, r=None, m=None):
        for d, v in s._all(c, z, r, m): d.line([(x * K, y * K) for x, y in pts], fill=v, width=max(1, int(w * K)))

    def text(s, x, y, t, size, c, f='sans', a='mm', z=None, r=None, m=None):
        for d, v in s._all(c, z, r, m): d.text((x * K, y * K), t, font=tx.font(f, int(size * K)), fill=v, anchor=a)

    def knob(s, x, y, rad, c='#202020', m=0.0):
        s.dot(x, y, rad + 1.5, (8, 8, 8), 0.4); s.dot(x, y, rad, c, 0.95, 0.35, m); s.dot(x, y, rad * 0.7, sh(c, 1.25), 1.0)
        a = random.Random(int(x * 7 + y)).uniform(0, 6.3); s.line([(x + math.cos(a) * rad * 0.3, y + math.sin(a) * rad * 0.3), (x + math.cos(a) * rad * 0.9, y + math.sin(a) * rad * 0.9)], 1.2, '#d0d0c8')

    def button(s, x, y, w, h, c='#303234'):
        s.rect(x - 1, y - 1, w + 2, h + 2, (8, 8, 8), 0.35); s.rect(x, y, w, h, c, 0.8, 0.4, rad=1)

    def vents(s, x, y, w, h, n, c=(10, 10, 10), vert=False):
        for i in range(n):
            if vert: s.rect(x + i * w / n, y, w / n * 0.55, h, c, 0.1, 0.8)
            else: s.rect(x, y + i * h / n, w, h / n * 0.55, c, 0.1, 0.8)

    def screw(s, x, y):
        s.dot(x, y, 2.5, '#707070', 0.6, 0.3, 1); s.line([(x - 2, y), (x + 2, y)], 0.8, (20, 20, 20), 0.4)


def keys(name, body, cap, mod, ink):
    c = Cell(name, body, 0.4, 0.45); c.rect(8, 22, 496, 146, sh(body, 0.55), 0.2)
    c.text(14, 11, 'KTRONICS', 8, ink, a='lm')
    for i in range(3): c.rect(420 + i * 26, 8, 10, 5, '#3a8a4a' if i == 0 else '#2a3a2a', 0.45, 0.2)
    U = 21.3; x0, y0 = 12, 26
    def key(x, y, w=1, h=1, t='', alt=False):
        col = mod if alt else cap; X, Y = x0 + x * U, y0 + y * U
        c.rect(X + 0.8, Y + 0.8, w * U - 1.6, h * U - 1.6, sh(col, 0.7), 0.6, 0.45, rad=2)
        c.rect(X + 3, Y + 2.2, w * U - 6, h * U - 6.5, col, 0.95, 0.4, rad=2.5)
        c.rect(X + 5, Y + 4, w * U - 10, h * U - 10, None, 0.88, rad=3)
        if t: c.text(X + 5, Y + 4, t, 6.5 if len(t) < 2 else 4.5, ink, a='la')
    key(0, 0, 1, 0.8, 'Esc', True)
    for i in range(12): key(2 + i + (i // 4) * 0.5, 0, 1, 0.8, f'F{i + 1}', (i // 4) % 2 == 0)
    rows = [(1.1, '`1234567890-=', 0, 2), (2.1, 'QWERTYUIOP[]', 1.5, 1.5), (3.1, "ASDFGHJKL;'", 1.75, 2.25), (4.1, 'ZXCVBNM,./', 2.25, 2.75)]
    for (y, t, a, b), (la, lb) in zip(rows, [('', 'Bksp'), ('Tab', '\\'), ('Caps', 'Enter'), ('Shift', 'Shift')]):
        if a: key(0, y, a, 1, la, True)
        for i, ch in enumerate(t): key(a + i, y, 1, 1, ch)
        key(a + len(t), y, b, 1, lb, True)
    x = 0
    for w, t in ((1.5, 'Ctrl'), (1.5, 'Alt'), (9, ''), (1.5, 'Alt'), (1.5, 'Ctrl')): key(x, 5.1, w, 1, t, bool(t)); x += w
    for i in range(3):
        for j in range(2): key(15.4 + i, 1.1 + j, 1, 1, 'Ins', True)
        key(15.4 + i, 5.1, 1, 1, '<v>'[i], True)
    key(16.4, 4.1, 1, 1, '^', True)
    for i in range(4):
        for j in range(5):
            if i == 3 and j in (2, 4) or i == 1 and j == 4: continue
            key(18.8 + i, 1.1 + j, 2 if (i, j) == (0, 4) else 1, 2 if i == 3 and j in (1, 3) else 1, '789456123'[(j - 1) * 3 + i] if i < 3 and 0 < j < 4 else '+', i == 3 or j == 0)
    return c


def fronts():
    out = []; g = random.Random(3)
    c = Cell('amp', '#8c8c86', 0.5, 0.35, 0.8); c.rect(20, 14, 300, 44, '#0c0c0a', 0.3, 0.1)
    for i in range(40): c.rect(40 + i * 6.5, 30, 1, 8 if i % 5 else 14, '#c8b890')
    c.rect(170, 22, 2, 30, '#d04020'); c.text(30, 22, 'FM  STEREO', 7, '#c8b890', a='lm')
    c.knob(380, 56, 30, '#a0a09a', 1); c.knob(460, 56, 20, '#a0a09a', 1)
    for i in range(4): c.knob(50 + i * 50, 84, 13, '#a0a09a', 1)
    for i in range(4): c.button(240 + i * 20, 78, 14, 12, '#2a2a2a')
    out.append(c)
    c = Cell('vcr', '#222325', 0.5, 0.45); c.rect(30, 20, 230, 36, '#101011', 0.3); c.text(145, 38, 'HI-FI STEREO', 9, '#8a8a8a')
    c.rect(290, 22, 150, 34, '#050a08', 0.35, 0.1); c.text(365, 39, '12:00', 22, '#40c890', 'mono')
    for i in range(8): c.button(34 + i * 28, 76, 22, 12, '#3a3c3e')
    c.knob(475, 60, 22, '#505254', 0.6)
    for i in range(3): c.dot(310 + i * 22, 84, 5, ['#c8b020', '#c8c8c8', '#a02020'][i], 0.6)
    out.append(c)
    for n, bg in (('server', '#2c2e30'), ('server2', '#a8a494')):
        c = Cell(n, bg, 0.5, 0.45, 0.5 if n == 'server' else 0)
        for x in (0, 490): c.rect(x, 0, 22, 96, sh(bg, 0.8), 0.6); c.screw(11 + x, 16); c.screw(11 + x, 80)
        for i in range(6):
            c.rect(40 + i * 52, 14, 46, 68, sh(bg, 0.6), 0.4); c.vents(46 + i * 52, 22, 34, 40, 7); c.rect(70 + i * 52, 68, 8, 5, '#30d060' if g.random() < 0.7 else '#e0a020', 0.6, 0.2)
        c.vents(360, 16, 110, 64, 12, vert=True); out.append(c)
    c = Cell('modem', '#b0aa98', 0.5, 0.45); c.rect(10, 18, 236, 26, '#1a1a1a', 0.35, 0.2)
    for i, t in enumerate('HS AA CD OH RD SD TR MR'.split()): c.dot(30 + i * 28, 26, 3, '#e03020' if i % 3 else '#501010', 0.5, 0.2); c.text(30 + i * 28, 37, t, 7, '#c0c0b0')
    out.append(c)
    c = Cell('deck', '#2a2a2a', 0.5, 0.4, 0.4); c.rect(14, 10, 110, 30, '#0a0a0a', 0.3, 0.1); c.rect(40, 16, 58, 18, '#6a5a40', 0.3); c.dot(54, 25, 4, '#dddddd'); c.dot(84, 25, 4, '#dddddd')
    for i in range(6): c.button(14 + i * 18, 46, 15, 10, '#707070')
    for j in range(2):
        for i in range(10): c.rect(140 + i * 7, 16 + j * 12, 5, 6, '#40c060' if i < 7 else '#d04020')
    c.knob(230, 32, 12, '#606060', 0.8); out.append(c)
    c = Cell('switch', '#3a4a5a', 0.5, 0.4, 0.5)
    for i in range(12): c.rect(20 + i * 17, 24, 13, 14, (6, 6, 6), 0.1, 0.6); c.rect(24 + i * 17, 14, 5, 4, '#40e070' if i % 4 else '#e0b020', 0.55, 0.2)
    out.append(c)
    c = Cell('tuner', '#4a4c44', 0.5, 0.5, 0.3); c.rect(16, 10, 90, 44, '#c8b890', 0.35, 0.15); c.line([(60, 52), (44, 20)], 1.5, (20, 20, 20))
    for i in range(9): a = -2.4 + i * 0.2; c.line([(61 + math.cos(a) * 30, 52 + math.sin(a) * 30), (61 + math.cos(a) * 36, 52 + math.sin(a) * 36)], 1, (30, 30, 30))
    c.knob(140, 32, 18); c.knob(185, 32, 10); c.knob(225, 32, 10); out.append(c)
    c = Cell('scope', '#5a6468', 0.5, 0.45, 0.2); c.rect(8, 8, 96, 80, '#1a1c1c', 0.3, rad=6); c.rect(14, 14, 84, 68, '#0a2a1c', 0.25, 0.08, rad=6)
    for i in range(1, 8): c.rect(14 + i * 10.5, 14, 0.6, 68, '#1c5a3a')
    for i in range(1, 6): c.rect(14, 14 + i * 11.3, 84, 0.6, '#1c5a3a')
    c.line([(16 + i, 48 + 16 * math.sin(i / 7)) for i in range(80)], 1.6, '#70ffa0')
    for i in range(3):
        for j in range(3): c.knob(124 + i * 24, 20 + j * 28, 8 if j < 2 else 5, '#1a1a1a' if (i + j) % 2 else '#8a2a20')
    out.append(c)
    return out


TITLES = ['NETWORKS', 'UNIX', 'CIPHERS', 'ASSEMBLY', 'PROTOCOLS', 'THE VOID', 'SIGNALS', 'COMPILERS', 'DREAMS', 'LABYRINTH', 'C', 'RADIO', 'ORACLES', 'GNOSIS', 'KERNEL', 'MYTHS', 'LOGIC', 'MIRRORS', 'TCP/IP', 'ALGEBRA', 'CAVES', 'PHREAK', 'SIMULACRA', 'ATLAS']
SPINE_C = ['#5a201a', '#1e3a2c', '#22304e', '#7a6640', '#2a2a2a', '#a8a290', '#6a3a18', '#3a4a50', '#8a2a20', '#c0b8a0', '#2c2c40', '#4a5a30']


def spines():
    c = Cell('spines', '#222222', 0.5, 0.6); g = random.Random(11); w = 768 / SPINES
    for i in range(SPINES):
        x = i * w; bg = SPINE_C[i % len(SPINE_C)]; light = sum(rgb(bg)) > 400; ink = '#1a1a1a' if light else g.choice(['#d8c890', '#e0e0d8', '#c8a850'])
        c.rect(x, 0, w, 256, bg, 0.5, 0.35 if i % 3 == 0 else 0.7)
        for k in range(8):  # rounded spine
            f = k / 8; c.rect(x + f * w / 2, 0, w * (1 - f), 256, sh(bg, 0.7 + 0.4 * f), 0.3 + 0.6 * math.sin(f * 1.57))
        if i % 2:
            for y in (18, 26, 228, 236): c.rect(x + 3, y, w - 6, 2.5, ink, 0.95, 0.3, 0.8)
        else: c.rect(x + 2, 190, w - 4, 30, g.choice(['#a02020', '#d0a020', '#202020', '#e0e0e0']))
        t = Image.new('L', (300, 50)); fn = 'serif' if i % 2 else 'heavy'; fs = 30
        while tx.font(fn, fs).getlength(TITLES[i]) > 280: fs -= 1
        ImageDraw.Draw(t).text((150, 25), TITLES[i], font=tx.font(fn, fs), fill=255, anchor='mm')
        t = t.rotate(-90, expand=True); c.c.paste(Image.new('RGB', t.size, rgb(ink)), (int((x + w / 2) * K - 25), 60 * K - 20), t)
        c.rect(x, 0, 1, 256, (10, 10, 10), 0.1)
    return c


WORDS = 'the of and simulation real image order system which is not in a sign model territory that from itself nothing more than to be has been its own this what we call reference absence'.split()


def prose(c, x, y, w, n, size, ink, g, gap=1.35, first=None):
    f = tx.font('serifr', int(size * K))
    for i in range(n):
        s = first if i == 0 and first else ''
        while True:
            t = (s + ' ' + g.choice(WORDS)).strip()
            if f.getlength(t) / K > w: break
            s = t
        c.text(x + (8 if i % 9 == 0 else 0), y + i * size * gap, s, size, ink, 'serifr', 'la')


def paint():
    g = random.Random(5)
    cells = [keys('keys', '#b8b09a', '#c8c0aa', '#9a9484', '#2a2a28'), keys('keys2', '#26272a', '#34363a', '#2a2c30', '#b0b0a8'), *fronts(), spines()]
    c = Cell('page', '#cfc6ac', 0.5, 0.85); c.text(96, 18, 'ON NIHILISM', 8, '#2a2620', 'serifr'); prose(c, 18, 36, 156, 25, 7.2, '#2e2a24', g, 1.12, 'Nihilism no longer wears'); c.text(96, 244, '159', 7, '#2a2620', 'serifr')
    for i in range(10): c.rect(i * 1.5, 0, 1.5, 256, sh('#cfc6ac', 0.6 + 0.04 * i), 0.2 + 0.03 * i)
    cells.append(c)
    c = Cell('edges', '#b8ae94', 0.5, 0.9)
    for i in range(128): c.rect(i * 0.5, 0, 0.5, 256, sh('#b8ae94', g.uniform(0.75, 1.05)), g.uniform(0.3, 0.7))
    cells.append(c)
    c = Cell('pcb', '#1c4a2c', 0.4, 0.35)
    for _ in range(160):
        x, y = g.uniform(4, 188), g.uniform(4, 156); l = g.uniform(10, 60); d = g.choice([(1, 0), (0, 1)])
        c.line([(x, y), (x + d[0] * l, y + d[1] * l), (x + d[0] * l + 8, y + d[1] * l + 8)], 0.8, '#3a7a48', 0.5, 0.3, 0.3)
    for _ in range(9):
        x, y, w, h = g.uniform(10, 150), g.uniform(10, 120), g.choice([14, 20, 30]), g.choice([10, 14, 24])
        for i in range(int(w / 3)): c.rect(x + i * 3, y - 2, 1.2, h + 4, '#b0b0b0', 0.6, 0.3, 1)
        c.rect(x, y, w, h, '#161616', 0.9, 0.5); c.rect(x + 3, y + 4, w - 6, 1, '#808080')
    for _ in range(14): x, y = g.uniform(8, 184), g.uniform(8, 152); c.dot(x, y, 4, '#202848', 1.0, 0.4); c.dot(x, y, 3, '#a0a0a0', 1.0, 0.3, 1)
    for i in range(4): c.rect(20 + i * 40, 130, 34, 6, '#d0c8b0', 0.9, 0.5)
    c.rect(30, 154, 120, 6, '#c8a040', 0.45, 0.3, 1); cells.append(c)
    for n, bg in (('tower', '#b4ad98'), ('tower2', '#26282a')):
        c = Cell(n, bg, 0.5, 0.45); dk = sh(bg, 0.6)
        for i in range(3): c.rect(10, 14 + i * 34, 108, 30, dk, 0.35); c.rect(12, 16 + i * 34, 104, 26, bg, 0.5); c.rect(20, 34 + i * 34, 60, 2, dk, 0.3); c.button(96, 32 + i * 34, 12, 5, sh(bg, 0.85))
        c.rect(30, 124, 68, 20, dk, 0.35); c.rect(36, 132, 50, 3, (10, 10, 10), 0.1)
        c.dot(64, 180, 11, dk, 0.35); c.dot(64, 180, 9, sh(bg, 1.1), 0.7); c.dot(40, 180, 2.5, '#30e060', 0.55, 0.2); c.dot(88, 180, 2.5, '#e0a020', 0.55, 0.2)
        c.vents(24, 210, 80, 60, 10); cells.append(c)
    for i, (bg, fg, t, t2) in enumerate([('#1a1c20', '#d04030', '0x7F', 'QUARTERLY'), ('#c8c0a8', '#1a3a6a', 'SHELL', 'RELEASE 4'), ('#2a4a3a', '#e0d8c0', 'CIPHER', 'HANDBOOK'), ('#8a2a20', '#e8e0d0', 'RELAY', 'UNDERGROUND')]):
        c = Cell(f'cover{i}', bg, 0.5, 0.3); c.text(64, 30, t, 26, fg, 'heavy'); c.text(64, 52, t2, 9, fg)
        if i % 2:
            for k in range(7): c.ring(64, 105, 8 + k * 6, 1.5, fg)
        else:
            for k in range(12): c.rect(16 + k * 8, 140 - g.uniform(10, 70), 5, 80, sh(fg, 0.7))
            c.rect(0, 142, 128, 18, bg)
        c.rect(0, 0, 6, 160, sh(bg, 0.6), 0.4); cells.append(c)
    c = Cell('swatch', '#808080')
    for i, col in enumerate(SWATCH_C): c.rect((i % 4) * 16, (i // 4) * 40, 16, 40, col, 0.5, 0.3 if i in (5, 15) else 0.85 if i == 6 else 0.5, 1 if i in (5, 15) else 0)
    cells.append(c)
    c = Cell('vent', '#a8a290', 0.6, 0.5); c.vents(8, 8, 80, 80, 14); cells.append(c)
    c = Cell('fan', '#707478', 0.6, 0.4, 0.8); c.dot(48, 48, 40, (10, 10, 10), 0.1, 0.7)
    for k in range(6): c.ring(48, 48, 10 + k * 6, 1.6, '#707478', 0.6, 0.4, 0.8)
    for x, y in ((8, 8), (88, 8), (8, 88), (88, 88)): c.screw(x, y)
    cells.append(c)
    c = Cell('cd', '#202020', 0.5, 0.5)
    for a in range(72):
        t = a / 72 * 6.283; hue = tuple(int(160 + 28 * math.sin(t * 2 + o)) for o in (0, 2, 4))
        c.dc.pieslice([2 * K, 2 * K, 94 * K, 94 * K], a * 5, a * 5 + 6, fill=hue)
    c.dot(48, 48, 46, None, 0.5, 0.15, 1)
    c.ring(48, 48, 46, 1.5, '#c0c0c0', 0.5, 0.15, 1); c.dot(48, 48, 14, '#909090', 0.45, 0.2, 0.5); c.dot(48, 48, 6, (10, 10, 10), 0.2); cells.append(c)
    for n, bg, fg in (('jewel', '#20304a', '#d0d0c0'), ('jewel2', '#a8a090', '#802020')):
        c = Cell(n, bg, 0.5, 0.12); c.rect(0, 0, 12, 96, '#181818', 0.6)
        for k in range(20): c.rect(2, 4 + k * 4.5, 8, 1.5, '#303030', 0.7)
        c.dot(62, 44, 26, fg); c.dot(70, 40, 20, bg); c.text(62, 84, 'ARCHIVE 98' if n == 'jewel' else 'NOCTURNE', 10, fg); cells.append(c)
    for i, bg in enumerate(['#1c1c1e', '#2a3a6a', '#7a2020', '#8a8a84']):
        c = Cell(f'disk{i}', bg, 0.5, 0.4); c.rect(16, 0, 30, 22, '#a8acb0', 0.6, 0.3, 1); c.rect(34, 4, 7, 14, '#202020', 0.4, 0.5)
        c.rect(10, 30, 44, 34, '#d8d4c4', 0.45, 0.8); c.rect(10, 30, 44, 6, ['#a02020', '#202020', '#e0a020', '#206040'][i])
        for k in range(3): c.line([(14 + j * 4, 44 + k * 7 + g.uniform(-1.5, 1.5)) for j in range(g.randint(5, 9))], 1, '#203080')
        cells.append(c)
    c = Cell('pad', '#303234', 0.4, 0.5)
    for i in range(12): x, y = 6 + (i % 3) * 18, 8 + (i // 3) * 21; c.button(x, y, 15, 16, '#b8b8b0'); c.text(x + 7.5, y + 8, '123456789*0#'[i], 9, '#202020')
    cells.append(c)
    c = Cell('label', '#d0c8b0', 0.5, 0.8); c.text(80, 14, 'MODEL CT-1700', 11, '#202020')
    for i in range(60): c.rect(20 + i * 2, 26, g.choice([0.5, 1, 1.5]), 26, '#202020')
    cells.append(c)
    c = Cell('pizza', '#b8a888', 0.5, 0.9); c.ring(32, 32, 22, 3, '#8a2a20'); c.text(32, 32, 'PIZZA', 12, '#8a2a20', 'heavy'); c.dot(48, 50, 9, sh('#b8a888', 0.8), None, 0.6); cells.append(c)
    c = Cell('tape', '#1a1a1a', 0.5, 0.4); c.rect(8, 6, 80, 34, '#d8d0b8', 0.5, 0.8); c.rect(8, 10, 80, 5, '#c04020'); c.rect(24, 20, 48, 14, '#101010', 0.3, 0.1); c.dot(34, 27, 5, '#e0e0e0'); c.dot(62, 27, 5, '#e0e0e0'); c.rect(20, 46, 56, 16, '#2a2a2a', 0.7); cells.append(c)
    c = Cell('strip', '#b8b4a4', 0.5, 0.45)
    for i in range(5): c.rect(30 + i * 32, 16, 24, 32, '#a09c8c', 0.6, rad=4); c.rect(36 + i * 32, 24, 3, 10, (10, 10, 10), 0.2); c.rect(45 + i * 32, 24, 3, 10, (10, 10, 10), 0.2)
    c.button(8, 22, 14, 20, '#c02010'); cells.append(c)
    c = Cell('chin', '#b4ad98', 0.5, 0.45); c.text(40, 16, 'VISTRON', 10, '#5a584e')
    for i in range(4): c.button(140 + i * 18, 12, 12, 8, '#a09a88')
    c.dot(222, 16, 2.5, '#40e070', 0.6, 0.2); c.button(232, 9, 14, 14, '#a09a88'); cells.append(c)
    return cells


def register(S):
    @S.surface('gear', solid=1, kind='plastic')
    def gear(meta):
        N = 1024 * K; C = Image.new('RGB', (N, N), (60, 60, 60)); Z = Image.new('L', (N, N), 128); O = Image.new('RGB', (N, N), (255, 128, 0))
        for c in paint():
            x, y, _, _ = c.r
            for A, im in ((C, c.c), (Z, c.z), (O, c.o)): A.paste(im, (x * K, y * K))
        f = lambda im: np.asarray(im, np.float32) / 255
        col, z, o = f(C), S.blur(f(Z), 1.5, False), f(O)
        n = S.noise(N, N, 40, 40, 4, 7); fine = S.noise(N, N, 300, 300, 2, 8)
        col = col * (0.94 + 0.12 * n)[..., None]; l = col.mean(2, keepdims=True); col = l + (col - l) * 0.75
        rough = np.clip(o[..., 1] + (n - 0.5) * 0.15 + (fine - 0.5) * 0.1, 0.06, 1)
        return S.emit('gear', meta, col, z, rough, S.cavity(z, 5, 1.0, False), o[..., 2], tile=1.0, bump=0.004, wrap=False, orm=1024, nsize=1024, nq=85, cq=82)
