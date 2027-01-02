"""Printed matter: pictures, notices, papers, labels and boards shared across the southern sets."""
from tk import *
from build import job

WORDS = ('the court having heard parties finds that the accused did on the date libelled at the locus take and carry away goods to the value stated '
         'without payment and contrary to the act in respect of which the procurator fiscal craves the court to deal with the matter according to law '
         'schedule of previous convictions productions lodged report of the social work department continued for sentence deferred diet of trial').split()


def lorem(n, seed=0):
    r = random.Random(seed); return ' '.join(r.choice(WORDS) for _ in range(n))


def mounted(a, m=.16, c='#d8d2c4'):
    h, w = a.shape[:2]; b = int(min(w, h) * m); o = np.ones((h + 2 * b, w + 2 * b, 3), np.float32) * C(c)
    o[b - 2:b + h + 2, b - 2:b + w + 2] *= .8; o[b:b + h, b:b + w] = a; return o


def crest(w=320, h=400):
    """Royal arms on a dark board, cut from an 1840 colour print."""
    im = aic('arms', 1686); W, H = im.size
    a = arr(im.crop((int(.335 * W), int(.355 * H), int(.6 * W), int(.665 * H))).resize((w - 40, h - 40), Image.LANCZOS))
    mx, mn = a.max(-1), a.min(-1); m = ((mx - mn) / np.maximum(mx, 1e-3) > .28) | (mx < .6)
    m = ndimage.binary_fill_holes(ndimage.binary_closing(ndimage.binary_opening(m, iterations=1), iterations=4))
    lab, n = ndimage.label(m); m = lab == (np.bincount(lab.ravel())[1:].argmax() + 1)
    k = ndimage.gaussian_filter(m.astype(np.float32), 1.)
    o = np.ones((h, w, 3), np.float32) * C('#2c2018') * (.9 + .2 * nz(w, h, 6, 2)[..., None])
    sh = np.zeros((h, w), np.float32); sh[26:h - 14, 24:w - 16] = k; o *= 1 - ndimage.gaussian_filter(sh, 5)[..., None] * .6
    o[20:h - 20, 20:w - 20] = mix(o[20:h - 20, 20:w - 20], a * .9, k)
    hg = np.full((h, w), .3, np.float32); hg[20:h - 20, 20:w - 20] += k * .4 + lum(a) * k * .2
    g = np.zeros((h, w), np.float32); g[20:h - 20, 20:w - 20] = ss(.15, .3, a[..., 1] - a[..., 2]) * k * .7
    return o, hg, g


def clockface(S=192, bg='#e8e4d8', fg='#151515', t=(11, 20)):
    p = Pad(S, S, fg, 3); c = S / 2; p.ell(c, c, S * .47, None, bg)
    for i in range(60):
        a = i / 60 * 2 * math.pi; r0 = S * (.37 if i % 5 == 0 else .42); r1 = S * .45
        p.line([(c + math.sin(a) * r0, c - math.cos(a) * r0), (c + math.sin(a) * r1, c - math.cos(a) * r1)], fg, S * (.025 if i % 5 == 0 else .008))
    for f, L, w in (((t[0] % 12 + t[1] / 60) / 12, .24, .035), (t[1] / 60, .36, .022)):
        a = f * 2 * math.pi; p.line([(c - math.sin(a) * S * .06, c + math.cos(a) * S * .06), (c + math.sin(a) * S * L, c - math.cos(a) * S * L)], fg, S * w)
    p.ell(c, c, S * .03, None, fg); return p.arr()


def typed(w=192, h=272, seed=0, head='INDICTMENT', bg='#e6e2d6', f='type'):
    p = Pad(w, h, bg); p.text(w / 2, h * .1, head, 'typeb', w * .08, '#222222', w * .8)
    p.line([(w * .12, h * .15), (w * .88, h * .15)], '#333333', 1)
    y = h * .19; r = random.Random(seed)
    while y < h * .8: y = p.para(w * .12, y, lorem(r.randint(14, 30), r.random()).capitalize() + '.', f, w * .045, '#3a3a3a', w * .76, 1.25) + h * .03
    p.line([(w * (.5 + i * .03), h * (.9 + .015 * math.sin(i * 2.3 + seed))) for i in range(10)], '#1a2a6a', 1.2)
    return aged(p.arr(), .3, seed)


def darts(S=320):
    p = Pad(S, S, '#141414', 3); c = S / 2; R = S * .37
    order = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5]
    for i, n in enumerate(order):
        a = -90 - 9 + i * 18; k, ring = ('#1a1a18', '#a8241e') if i % 2 == 0 else ('#d8c8a0', '#1e6a3a')
        p.pie(c, c, R, a, a + 18, ring); p.pie(c, c, R * .94, a, a + 18, k); p.pie(c, c, R * .63, a, a + 18, ring); p.pie(c, c, R * .57, a, a + 18, k)
        m = math.radians(a + 9); p.text(c + math.cos(m) * S * .43, c + math.sin(m) * S * .43, str(n), 'grotb', S * .06, '#d8d8d0')
    p.ell(c, c, R * .1, None, '#1e6a3a'); p.ell(c, c, R * .045, None, '#a8241e')
    for f in (1, .94, .63, .57): p.ell(c, c, R * f, None, None, '#8a8a84', .8)
    a = p.arr(); n = nz(S, S, 60, 4, 2); x, y = grid(S, S)
    holes = ss(.75, .9, nz(S, S, 80, 9, 1)) * (1 - ss(.1, .4, np.hypot(x - .5, y - .42)))
    return a * (.85 + .3 * n[..., None]) * (1 - holes[..., None] * .5)


def chalkboard(w=192, h=256):
    p = Pad(w, h, '#23282a'); p.text(w / 2, 22, '501', 'chalk', 26, '#d8d8d0'); p.line([(w / 2, 40), (w / 2, h - 10)], '#c8c8c0', 2); p.line([(10, 40), (w - 10, 40)], '#c8c8c0', 2)
    p.text(w * .25, 56, 'TAM', 'chalk', 20, '#d8d8d0'); p.text(w * .75, 56, 'ECK', 'chalk', 20, '#d8d8d0')
    for j, L in enumerate((['441', '396', '301', '240', '180', '121'], ['456', '415', '355', '260', '215', '170', '96'])):
        for i, t in enumerate(L):
            x, y = w * (.25 + .5 * j), 86 + i * 24; p.text(x, y, t, 'chalk', 20, '#cfcfc8')
            if i < len(L) - 1: p.line([(x - 22, y + 3), (x + 22, y - 3)], '#b8b8b0', 2)
    a = p.arr(); n = nz(w, h, 4, 7); return np.clip(a + (ss(.4, 1, n) * .12)[..., None], 0, 1)


def label(w, h, bg, fg, acc, name, sub, f='dmserif', seed=0):
    p = Pad(w, h, bg); p.rect(4, 4, w - 4, h - 4, None, acc, 2); p.rect(8, 8, w - 8, h - 8, None, acc, 1)
    p.rect(8, h * .62, w - 8, h * .78, acc); p.text(w / 2, h * .36, name, f, h * .24, fg, w * .8); p.text(w / 2, h * .7, sub, 'cond', h * .11, bg, w * .8)
    p.ell(w / 2, h * .16, h * .05, None, acc); p.text(w / 2, h * .86, '70cl  40% vol', 'cond', h * .07, fg)
    return aged(p.arr(), .25, seed)


def spines(w=768, h=128, seed=0, pal=('#5a1a1a', '#1e3a2a', '#1c2a4a', '#6a4a2a', '#2a2a2a', '#7a6a4a'), law=False):
    """A row of book spines with gilt bands; returns colour and height."""
    r = random.Random(seed); p = Pad(w, h, '#15100c'); H = Pad(w, h, 0, 2, 'L'); x = 0
    while x < w:
        bw = r.randint(14, 30) if not law else r.choice((22, 26, 30)); bh = r.randint(int(h * .72), h - 2) if not law else int(h * .9)
        c = r.choice(pal) if not law else pal[(x // 160) % len(pal)]; top = h - bh; n = 1 if not law else r.randint(2, 6)
        for _ in range(n):
            if x >= w: break
            p.rect(x, top, x + bw - 1, h, c); H.rect(x + 1, top, x + bw - 2, h, 200)
            p.rect(x, top, x + 2, h, (0, 0, 0, 70)); p.rect(x + bw - 3, top, x + bw, h, (0, 0, 0, 90)); p.rect(x + bw * .3, top, x + bw * .45, h, (255, 255, 255, 25))
            if law:
                p.rect(x + 2, top + bh * .15, x + bw - 3, top + bh * .35, '#7a1a14'); p.rect(x + 2, top + bh * .6, x + bw - 3, top + bh * .72, '#151515')
                for k in range(3): p.rect(x + 5, top + bh * (.19 + k * .05), x + bw - 6, top + bh * (.21 + k * .05), '#c8a850')
                p.text(x + bw / 2, top + bh * .66, str(r.randint(1, 40)), 'bodyb', 10, '#c8a850')
            else:
                for f in (.08, .14, .86, .92): p.rect(x + 2, top + bh * f, x + bw - 3, top + bh * f + 1.5, '#b89848')
                p.rect(x + bw * .42, top + bh * .25, x + bw * .58, top + bh * r.uniform(.5, .75), '#c8b070' if r.random() < .7 else '#e0d8c8')
            x += bw
    return aged(p.arr(), .4, seed), blur(H.arr(), 1.5)


def sign(w, h, t, bg, fg, f='grotb', k=.55, border=None):
    p = Pad(w, h, bg)
    if border: p.rect(4, 4, w - 4, h - 4, None, border, 2)
    L = t.split('\n')
    for i, l in enumerate(L): p.text(w / 2, h * (i + .5) / len(L) if len(L) > 1 else h / 2, l, f, h * k / len(L) * (1.3 if len(L) > 1 else 1), fg, w * .88)
    return p.arr()


@job
def print1():
    A = Sheet('s_print', 2048, 1408)
    a, h, g = crest(); A.add('crest', a, .5 - g * .2, h, g)
    for i, k in enumerate(('calton', 'castle', 'holyrood', 'nave')):
        A.add('photo%d' % i, mounted(mono(stereo(k, 220, 260, (.11, .1, .47, .9)), .08, .85, (1, .98, .94))), .3)
    A.add('clock', clockface(), .25); A.add('clock2', clockface(192, '#1a1a1a', '#d8d4c8', (2, 45)), .25)
    A.add('typed0', typed(seed=1), .8); A.add('typed1', typed(seed=2, head='COMPLAINT'), .8); A.add('typed2', typed(seed=3, head='SOCIAL ENQUIRY REPORT'), .8)
    p = Pad(192, 272, '#d8b878'); p.rect(0, 0, 192, 40, '#c8a060'); p.text(96, 22, 'H.M. ADVOCATE', 'typeb', 15, '#3a2a1a'); p.text(96, 90, 'v.', 'type', 16, '#3a2a1a'); p.text(96, 120, 'RENTON & MURPHY', 'typeb', 16, '#3a2a1a', 160)
    p.rect(30, 160, 162, 230, None, '#5a4020', 1); p.greek(40, 170, 150, 222, '#6a5030', 10); p.text(130, 250, 'No. 4471', 'pen', 13, '#1a2a6a'); A.add('folder', aged(p.arr(), .5, 4), .8)
    a, h = spines(768, 128, 1, ('#b8a078', '#a89068', '#c0a880'), True); A.add('lawbooks', a, .6, h)
    a, h = spines(768, 128, 2); A.add('spines', a, .6, h)
    a, h = spines(768, 128, 3, ('#a83a2a', '#d8b040', '#2a5a8a', '#d8d0c0', '#3a7a4a', '#c86a2a', '#30303a')); A.add('spines2', a, .45, h)
    p = Pad(256, 64, '#d8ccb0')
    for i in range(0, 64, 2): p.line([(0, i), (256, i)], (120, 100, 70, 40 + (i * 37) % 60), 1)
    A.add('pages', aged(p.arr(), .5, 5), .9)
    A.add('darts', darts(), .9); A.add('chalk', chalkboard(), .9)
    L = [('#e8dcc0', '#2a1a10', '#8a1a14', 'Glen Ardoch', 'HIGHLAND MALT', 'dmserif'), ('#1a1a1a', '#d8b860', '#a8843a', 'Kestrel', 'BLENDED SCOTCH', 'cinzel'),
         ('#f0ece4', '#a01818', '#a01818', 'Volkov', 'VODKA', 'condb'), ('#e8e0c8', '#1a3a2a', '#1a3a2a', 'Harrow', 'LONDON DRY GIN', 'black'),
         ('#2a1a10', '#e8c070', '#b06a20', 'Buccaneer', 'DARK RUM', 'fat'), ('#f0e0b0', '#6a1a10', '#6a1a10', 'Rossetti', 'VERMOUTH', 'lobster'),
         ('#d8e0e8', '#1a2a5a', '#1a2a5a', 'Silver Fir', 'VODKA', 'condb'), ('#c8a060', '#1a1008', '#3a2010', 'Old Mill', 'BOURBON', 'alfa'),
         ('#f4f0e8', '#2a6a3a', '#2a6a3a', 'Menthe', 'LIQUEUR', 'lobster'), ('#6a1414', '#f0d8a0', '#c8a048', 'Duvalier', 'COGNAC', 'cinzel')]
    for i, l in enumerate(L): A.add('spirit%d' % i, label(112, 128, *l, seed=i), .4)
    for i, (bg, fg, t, s) in enumerate((('#8a1a14', '#f0e0b0', 'HEAVY', '80/-'), ('#1a3a24', '#e8d8a0', 'TARTAN', 'LAGER'), ('#141414', '#e8d8a0', 'STOUT', 'EXTRA'), ('#c89a30', '#3a1a10', 'GOLD', 'LAGER'), ('#1e2e5a', '#f0f0e8', 'FORTH', 'BITTER'))):
        p = Pad(96, 128, bg); p.ell(48, 64, 44, 60, None, fg, 3); p.text(48, 52, t, 'alfa', 22, fg, 70); p.text(48, 80, s, 'condb', 16, fg, 60); A.add('pump%d' % i, p.arr(), .25)
        p = Pad(96, 96, bg); p.ell(48, 48, 40, None, None, fg, 3); p.text(48, 44, t, 'alfa', 20, fg, 66); p.text(48, 64, s, 'condb', 13, fg); A.add('mat%d' % i, aged(p.arr(), .8, i), .9)
    A.add('cells', sign(192, 56, 'PRIVATE', '#2a2a2a', '#d8d0c0', 'cond'), .4)
    A.add('silence', sign(192, 128, 'SILENCE\nIN COURT', '#d8d4c8', '#1a1a1a', 'condb', .6, '#1a1a1a'), .5)
    A.add('gents', sign(160, 56, 'GENTLEMEN', '#3a2414', '#d8b860', 'cinzel', .45, '#d8b860'), .4); A.add('ladies', sign(160, 56, 'LADIES', '#3a2414', '#d8b860', 'cinzel', .45, '#d8b860'), .4)
    A.add('members', sign(256, 80, 'MEMBERS ONLY\nGuests must be signed in', '#e0d8c0', '#5a1414', 'bodyb', .6, '#5a1414'), .5)
    A.add('nocredit', sign(224, 64, 'PLEASE DO NOT ASK\nFOR CREDIT', '#e8e0c8', '#1a1a1a', 'condb', .7), .5)
    A.add('clubname', sign(512, 80, 'Leith Dockers Social Club', '#2a1a10', '#d0a850', 'black', .62, '#d0a850'), .35)
    # honours board
    p = Pad(192, 256, '#3a2214'); p.text(96, 24, 'DARTS LEAGUE', 'cinzel', 18, '#c8a048', 170); p.text(96, 44, 'CHAMPIONS', 'cinzel', 13, '#c8a048')
    r = random.Random(3)
    for i in range(12): p.text(20, 66 + i * 15, f'{1978 + i}   ' + r.choice(('J. McKAY', 'R. BRODIE', 'W. TAIT', 'A. GUNN', 'D. LAING', 'T. RENNIE', 'G. MUNRO')), 'bodyb', 11, '#c8a048', a='lm')
    A.add('honours', aged(p.arr(), .4, 6), .35)
    # notices
    for i, (bg, fg, t, s) in enumerate((('#e8d860', '#1a1a1a', 'BINGO', 'EVERY THURSDAY 8PM'), ('#e8e4d8', '#a01818', 'RAFFLE', 'MEAT TRAY - SUNDAY'), ('#b8d0e0', '#1a2a5a', 'BUS RUN', 'TO AYR - SIGN UP AT BAR'), ('#e8b8b8', '#3a1010', 'KARAOKE', 'FRIDAY NIGHT'))):
        p = Pad(128, 176, bg); p.text(64, 40, t, 'anton', 40, fg, 110); p.text(64, 78, s, 'condb', 16, fg, 110); p.greek(16, 100, 112, 160, fg, 9, i); A.add('flyer%d' % i, aged(p.arr(), .5, i, True), .8)
    p = Pad(128, 176, '#e8e4d8'); p.rect(0, 0, 128, 44, '#1a4a8a'); p.text(64, 22, 'NOTICE', 'grotb', 22, '#ffffff'); p.greek(12, 58, 116, 164, '#444444', 7, 9); A.add('notice0', aged(p.arr(), .4, 9), .8)
    p = Pad(128, 176, '#e8e4d8'); p.ell(64, 60, 36, None, None, '#b01818', 9); p.rect(40, 56, 88, 64, '#222222'); p.line([(40, 36), (88, 84)], '#b01818', 8); p.text(64, 122, 'NO SMOKING', 'grotb', 20, '#222222', 110); p.greek(20, 140, 108, 164, '#555555', 7, 2); A.add('nosmoke', aged(p.arr(), .4, 8), .6)
    p = Pad(128, 176, '#e8e4d8'); p.text(64, 18, 'COURT 4', 'typeb', 16, '#222222'); p.text(64, 36, 'DAILY ROLL', 'type', 11, '#222222')
    for i in range(14): p.text(10, 54 + i * 8.5, f'{i + 1:2d}  ' + lorem(3, i).upper(), 'type', 7, '#333333', 108, 'lm')
    A.add('roll', aged(p.arr(), .4, 7), .8)
    p = Pad(256, 160, '#101418'); r = random.Random(8)
    for j in range(3):
        y = 50 + j * 52; p.rect(0, y, 256, y + 4, '#8a9098'); p.rect(0, y - 50, 256, y - 46, '#c8d8e8')
        x = 6
        while x < 244:
            c = r.choice(('#6a3a10', '#1e5a24', '#a88a30', '#8a1a1a', '#2a4a8a', '#b0b0a8'))
            for _ in range(r.randint(3, 6)):
                if x > 244: break
                p.rect(x, y - 28, x + 11, y, c, r=2); p.rect(x + 3.5, y - 40, x + 7.5, y - 26, c); p.rect(x + 1, y - 20, x + 10, y - 9, '#d8d0b8'); p.rect(x + 2, y - 26, x + 3.5, y - 2, (255, 255, 255, 60)); x += 13
    p.rect(126, 0, 130, 160, '#202024'); A.add('fridge', p.arr(), .2)
    p = Pad(96, 64, '#3a3a38')
    for i in range(8):
        for j in range(5): p.rect(4 + i * 11, 4 + j * 12, 12 + i * 11, 13 + j * 12, ('#d8d0c0', '#d8d0c0', '#c8a040', '#a03a30', '#4a7a5a')[(i // 3 + (j == 4)) % 5], r=1)
    A.add('tillkeys', p.arr(), .4)
    A.save('label', nsize=512)
    alias('s_printlit', 's_print', lit=1, emit=1.2)
