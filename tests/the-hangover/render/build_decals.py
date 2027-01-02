"""Paints the decal atlas: assets/render/decals.webp (colour + alpha) and decals_n.webp (normal xy, roughness).
python3 build_decals.py"""
import os, sys, math
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from texlib import *
from build_tex import read_meta, write_meta
import fetch

S, G = 256, 8
x, y = grid(S); cx, cy = x * 2 - 1, y * 2 - 1; R = np.hypot(cx, cy); A = np.arctan2(cy, cx)
edge = ss(1.0, .86, np.maximum(abs(cx), abs(cy)))
cells = []


def canvas(): im = Image.new('L', (S * 2, S * 2), 0); return im, ImageDraw.Draw(im)
def done(im, b=0):
    if b: im = im.filter(ImageFilter.GaussianBlur(b))
    return arr(im.resize((S, S), Image.LANCZOS))
def flat(c): return np.ones((S, S, 3), np.float32) * (C(c) if isinstance(c, str) else c)
def cell(name, col, a, h=None, rough=.8, fade=True):
    col = flat(col) if isinstance(col, str) else col
    if fade: a = a * edge
    cells.append((name, np.clip(col, 0, 1), np.clip(a, 0, 1), np.zeros((S, S), np.float32) if h is None else h, np.broadcast_to(np.float32(rough) if np.isscalar(rough) else rough, (S, S))))


def blob(seed, r=.6, wob=.25, f=4):
    n = noise(S, f, seed, 5); return r - R + (n - .5) * wob * 2


def cracks(seed, n=5, L=200, w=5, start=None, spread=6.3, a0=0):
    r = np.random.default_rng(seed); im, d = canvas()
    def walk(px, py, a, L, w, depth):
        while L > 0 and w > .6:
            st = r.uniform(8, 22); a += r.normal(0, .35); nx, ny = px + math.cos(a) * st, py + math.sin(a) * st
            d.line([(px, py), (nx, ny)], fill=255, width=max(1, int(w))); px, py = nx, ny; L -= st; w *= .95
            if depth < 3 and r.random() < .16: walk(px, py, a + r.choice([-1, 1]) * r.uniform(.5, 1.2), L * .6, w * .7, depth + 1)
    for i in range(n):
        sx, sy = start or (S, S); walk(sx, sy, a0 + (i + r.uniform(-.3, .3)) / n * spread, L * r.uniform(.6, 1.1), w, 0)
    return done(im, .8)


def build():
    r = np.random.default_rng(3)
    fine = noise(S, 32, 1, 3)
    # stains
    for i, (nm, c) in enumerate((('stain', '#4a3826'), ('stain2', '#5a4a30'), ('coffee', '#4a2a14'), ('wine', '#4a1020'))):
        b = blob(10 + i, .55, .3 + .05 * i); body = ss(0, .08, b); rim = ss(0, .02, b) * (1 - ss(.03, .12, b))
        cell(nm, flat(c) * (.8 + .4 * fine)[..., None], body * (.35 + .3 * noise(S, 8, 20 + i)) + rim * .45)
    b = blob(30, .6, .25); cell('water_stain', '#6a5434', (ss(0, .03, b) * (1 - ss(.02, .1, b))) * .6 + ss(.15, .18, b) * (1 - ss(.17, .22, b)) * .3 + ss(0, .2, b) * .15)
    ring = (1 - ss(.02, .06, abs(R - .6 + (fine - .5) * .05))) * ss(-.8, .2, np.sin(A + 1) + .6)
    cell('ring', '#4a2c18', ring * .7)
    # spills (wet)
    for i, (nm, c) in enumerate((('spill', '#3a2410'), ('puddle', '#15171a'), ('oil', '#0c0b0a'))):
        b = blob(40 + i, .55, .28, 3)
        for _ in range(9):
            a, dd, rr = r.uniform(0, 6.3), r.uniform(.55, .8), r.uniform(.03, .08); b = np.maximum(b, rr - np.hypot(cx - math.cos(a) * dd, cy - math.sin(a) * dd))
        m = ss(0, .03, b); col = flat(c)
        if nm == 'oil': col = col + (np.stack([np.sin(b * 30 + k * 2) * .5 + .5 for k in range(3)], -1) * .06) * ss(.05, .3, b)[..., None]
        cell(nm, col, m * (.75 if nm != 'oil' else .9), blur(m, 3, 'nearest') * .5, .06)
    im, d = canvas()
    for _ in range(70):
        a, dd = r.uniform(0, 6.3), abs(r.normal(0, 90)); q = r.uniform(3, 22) * max(.2, 1 - dd / 260); px, py = S + math.cos(a) * dd, S + math.sin(a) * dd
        d.ellipse([px - q, py - q, px + q, py + q], fill=255)
    m = np.maximum(done(im, 1), ss(0, .05, blob(50, .25, .2))); cell('splat', '#c8c0b0', m * .95, blur(m, 2, 'nearest'), .3)
    # cracks
    c = cracks(1, 5, 230, 7); cell('crack', '#14110e', c * .9, -blur(c, 1.5, 'nearest') * 2)
    c = cracks(2, 2, 420, 7, (60, 80), .5, .6); cell('crack2', '#14110e', c * .9, -blur(c, 1.5, 'nearest') * 2)
    c = cracks(3, 11, 240, 3)
    im, d = canvas()
    for k in range(1, 5):
        pts = [(S + math.cos(t) * k * 48 * r.uniform(.85, 1.15), S + math.sin(t) * k * 48 * r.uniform(.85, 1.15)) for t in np.linspace(0, 6.3, 14)]
        d.line(pts, fill=200, width=2)
    c = np.maximum(c, done(im, .6)); cell('shatter', '#e8eef0', np.maximum(c * .85, (1 - ss(0, .15, R)) * .8), c, .2)
    # scuffs and scratches
    im, d = canvas()
    for _ in range(26):
        px, py, L = r.uniform(80, 300), r.uniform(120, 400), r.uniform(60, 200); bend = r.normal(0, 30)
        d.line([(px + t * L, py + bend * t * t - t * 20) for t in np.linspace(0, 1, 10)], fill=int(r.uniform(80, 255)), width=int(r.uniform(2, 10)))
    m = done(im, 2) * (.4 + fine); cell('scuff', '#1c1a18', m * .8, None, .6)
    im, d = canvas()
    for _ in range(60):
        px, py, L, a = r.uniform(60, 450), r.uniform(60, 450), r.uniform(30, 160), r.normal(.3, .4); d.line([(px, py), (px + math.cos(a) * L, py + math.sin(a) * L)], fill=int(r.uniform(90, 255)), width=2)
    m = done(im); cell('scratches', '#b8b4ac', m * .8, -m, .4)
    im, d = canvas()
    for k in range(4):
        for j in range(30):
            t = j / 30; w = 16 * math.sin(math.pi * t) + 2; px, py = 130 + k * 70 + t * 90 + 20 * math.sin(t * 3), 70 + k * 12 + t * 340
            d.ellipse([px - w / 2, py - 10, px + w / 2, py + 10], fill=255)
    m = done(im, 1.5); cell('claws', '#e0d4b8', m, -blur(m, 2, 'nearest') * 2, .9)
    cells[-1] = ('claws', mix(flat('#2a2018'), flat('#d8ccb0'), ss(.6, 1, m) * (.5 + .5 * fine)), cells[-1][2], cells[-1][3], cells[-1][4])
    # tyre marks run along v
    tread = .65 + .35 * (np.sin(x * 90) > 0) * (np.sin((y * 40 + abs(cx) * 6) * 3.14) > -.3)
    along = ss(0, .25, y) * ss(1, .8, y); across = ss(.75, .6, abs(cx))
    streak = noise(S, 40, 7, 2, fy=2)
    cell('skid', '#0e0e0e', across * along * (.5 + .5 * streak) * (.75 + .25 * tread) * .85, None, .7, False)
    chev = ((np.sin((y * 24 + abs(cx) * 3) * 6.283) > 0) & (abs(cx) > .08)).astype(np.float32)
    cell('tracks', '#5a4632', blur(chev, 1) * across * along * (.5 + .5 * streak) * .7, -blur(chev, 1.5) * across, .95, False)
    # road paint
    worn = ss(.2, .4, noise(S, 10, 70, 5) * .7 + fine * .4)
    paint = lambda m: m * (.35 + .65 * worn) * .95
    cell('line', '#e8e6de', paint(ss(.5, .46, abs(cx))), ss(.5, .46, abs(cx)) * .3, .6, False)
    cell('line_yellow', '#d8a020', paint(ss(.5, .46, abs(cx))), ss(.5, .46, abs(cx)) * .3, .6, False)
    m2 = ss(.2, .17, abs(abs(cx) - .4)); cell('double_yellow', '#d8a020', paint(m2), m2 * .3, .6, False)
    m3 = ss(.5, .46, abs(cx)) * (y < .5); cell('dash', '#e8e6de', paint(m3), m3 * .3, .6, False)
    im, d = canvas(); d.polygon([(256, 30), (420, 220), (310, 220), (310, 480), (202, 480), (202, 220), (92, 220)], fill=255); m = done(im); cell('arrow', '#e8e6de', paint(m), m * .3, .6)
    im, d = canvas(); text(d, (256, 256), 'STOP', 'bold', 230, 255, fit=470); m = done(im); cell('stop', '#e8e6de', paint(m), m * .3, .6)
    m = ((x * 5) % 1 < .5).astype(np.float32); cell('crosswalk', '#e8e6de', paint(m), m * .3, .6, False)
    m = (((x + y) * 6) % 1 < .5).astype(np.float32); cell('hazard', mix(flat('#151515'), flat('#e0a818'), m), (.5 + .5 * worn) * .95, None, .6, False)
    # grime
    leak = load(fetch.texture('Leaking006') + '/alpha.jpg', S, 'L')
    st = noise(S, 24, 80, 3, fy=2); drip = ss(1, 0, y / (.3 + .7 * st)) * ss(1, .5, abs(cx)) * (.4 + .8 * noise(S, 48, 81, 2, fy=3))
    cell('grime', '#2a241c', np.clip(drip * .8, 0, .85), None, .9)
    cell('leak', '#3a2c1c', np.clip(leak * 1.3, 0, .9) * ss(1, .7, abs(cx)), None, .7)
    cell('rust_leak', '#6a3414', np.clip(drip[:, ::-1] * .9, 0, .85), None, .9)
    g = ss(1.1, .1, R + (noise(S, 6, 82, 5) - .5) * .8) * (.5 + .5 * fine); cell('dirt', '#3a3026', g * .7, None, .95)
    g = ss(0, 1, y + (noise(S, 8, 83, 4) - .5) * .6) * (.6 + .4 * fine); cell('dirt_edge', '#3a3026', g * .8, None, .95, False)
    g = ss(1, .2, R + (noise(S, 5, 84, 5) - .5) * .7); cell('dust', '#b8a88c', g * (.4 + .4 * fine), None, 1)
    g = ss(1, 0, R + (noise(S, 6, 85, 5) - .5) * .6); cell('soot', '#0a0908', np.clip(g * 1.3, 0, .95), None, 1)
    cell('sand_drift', '#c2a67e', ss(1, .1, np.hypot(cx, cy * 1.6) + (noise(S, 5, 86, 4) - .5) * .7) * .85, None, .95)
    # street furniture
    disc = ss(.92, .9, R); gridm = ((abs((x * 16) % 1 - .5) < .3) & (abs((y * 16) % 1 - .5) < .3) & (R < .72)).astype(np.float32)
    h = disc * .5 + gridm * .5 + ((R > .78) & (R < .84)) * .4
    cell('manhole', flat('#3a3836') * (.7 + .5 * h + .3 * fine)[..., None], disc, blur(h, 1), .55)
    bars = ((x * 10) % 1 < .55).astype(np.float32); fr = (np.maximum(abs(cx), abs(cy)) > .85).astype(np.float32); h = np.maximum(bars, fr)
    cell('drain', mix(flat('#050505'), flat('#44403c') * (.7 + .5 * fine)[..., None], h), np.ones((S, S)), blur(h, 1), .6, False)
    patch = ss(.9, .86, np.maximum(abs(cx), abs(cy)) + (fine - .5) * .06); cell('patch', flat('#26262a') * (.8 + .4 * fine)[..., None], patch * .9, patch * .4, .8)
    b = blob(90, .6, .2); m = ss(0, .05, b); cell('pothole', mix(flat('#4a4640'), flat('#1a1816'), ss(0, .3, b)) * (.7 + .6 * fine)[..., None], m, -ss(0, .2, b) * 2, .9)
    im, d = canvas()
    for _ in range(40): px, py, q = *r.uniform(40, 470, 2), r.uniform(5, 13); d.ellipse([px - q, py - q, px + q, py + q], fill=int(r.uniform(120, 255)))
    m = done(im, 1); cell('gum', '#2a2a2a', m * .8, m * .5, .7)
    # footprints and litter
    im, d = canvas()
    for k in range(4):
        px, py = 200 + (k % 2) * 110, 440 - k * 115; d.ellipse([px - 26, py - 60, px + 26, py + 10], fill=255); d.ellipse([px - 20, py + 18, px + 20, py + 58], fill=255)
    m = done(im, 3) * (.5 + .5 * fine); cell('footprints', '#3a3026', m * .6, -m, .9)
    im, d = canvas()
    for k in range(3):
        px, py = 190 + (k % 2) * 130, 420 - k * 150; d.ellipse([px - 40, py - 20, px + 40, py + 40], fill=255)
        for t in range(4): a = -2.4 + t * .55; qx, qy = px + math.cos(a) * 62, py + math.sin(a) * 62; d.ellipse([qx - 16, qy - 20, qx + 16, qy + 20], fill=255)
    m = done(im, 3); cell('pawprints', '#3a3026', m * .6, -m, .9)
    def scatter(name, cols, n, size, shape):
        im = Image.new('RGBA', (S * 2, S * 2), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
        for _ in range(n):
            a, dd = r.uniform(0, 6.3), abs(r.normal(0, 100)); px, py = S + math.cos(a) * min(dd, 220), S + math.sin(a) * min(dd, 220); q = size * r.uniform(.6, 1.3); t = r.uniform(0, 6.3)
            c = tuple(int(v) for v in cols[r.integers(len(cols))]) + (255,)
            pts = [(px + math.cos(t + k) * q * s, py + math.sin(t + k) * q * s) for k, s in shape]; d.polygon(pts, fill=c)
        a = arr(im.resize((S, S), Image.LANCZOS)); cell(name, bleed(a[..., :3], a[..., 3]), a[..., 3], a[..., 3] * .5, .6)
    rect = [(.6, 1), (2.54, 1), (3.74, 1), (5.68, 1)]; leafs = [(0, 1.6), (1.2, .7), (3.14, 1.6), (5.08, .7)]; rnd = [(k * .785, 1) for k in range(8)]
    scatter('confetti', [(220, 50, 60), (240, 190, 40), (50, 140, 220), (240, 240, 240), (230, 90, 170), (60, 180, 110)], 260, 7, rect)
    scatter('petals', [(245, 240, 235), (240, 200, 205), (250, 225, 220), (225, 150, 160)], 90, 11, rnd)
    scatter('leaves', [(120, 90, 40), (150, 110, 50), (100, 80, 40), (90, 100, 40)], 45, 16, leafs)
    scatter('litter', [(220, 215, 200), (180, 170, 150), (150, 60, 50), (200, 190, 160)], 30, 16, rect)
    scatter('glass_bits', [(150, 190, 170), (200, 220, 215), (120, 90, 40)], 120, 7, [(0, 1.4), (2.2, 1), (4, .8)])
    scatter('chips_scatter', [(180, 30, 30), (30, 60, 160), (20, 20, 20), (30, 130, 70), (230, 230, 220)], 22, 20, rnd)
    # posters and signs
    def poster(name, bg, draw, torn=True):
        im = Image.new('RGB', (S * 2, S * 2), bg); d = ImageDraw.Draw(im); draw(d, im)
        a = arr(im.resize((S, S), Image.LANCZOS)); wear = noise(S, 8, len(cells), 4)
        a = a * (.85 + .2 * wear)[..., None]; a = mix(a, C('#cfc6b0'), .12)
        m = ((abs(cx) < .96) & (abs(cy) < .96)).astype(np.float32) 
        if torn: m = m * (1 - ss(1.72, 1.76, abs(cx) + abs(cy) + (wear - .5) * .5 + (cx * cy > 0) * -.3))
        cell(name, a, m, wear * .3, .55, False)
    def p1(d, im):
        d.rectangle([16, 16, 496, 496], outline='#f0c040', width=8)
        for k in range(16): a = k / 16 * 6.283; d.line([(256, 200), (256 + math.cos(a) * 400, 200 + math.sin(a) * 400)], fill='#a01830', width=30)
        d.ellipse([150, 95, 362, 307], fill='#f0c040'); text(d, (256, 200), '777', 'serifb', 110, '#801020')
        text(d, (256, 370), 'JACKPOT NIGHTS', 'bold', 60, 'white', fit=440); text(d, (256, 440), 'THE PALACE CASINO', 'sans', 36, '#f0c040', fit=420)
    poster('poster', '#701020', p1)
    def p2(d, im):
        for k in range(8): d.rectangle([0, k * 64, 512, k * 64 + 64], fill=(40 + k * 25, 20, 90 + k * 10))
        d.polygon([(256, 60), (290, 170), (400, 170), (310, 235), (345, 340), (256, 275), (167, 340), (202, 235), (112, 170), (222, 170)], fill='#ffe060')
        text(d, (256, 395), 'LIVE TONIGHT', 'heavy', 70, 'white', fit=460); text(d, (256, 460), 'The Velvet Lounge', 'italic', 44, '#ff90d0', fit=440)
    poster('poster2', '#200840', p2)
    def p3(d, im):
        d.rectangle([0, 0, 512, 130], fill='#c02020'); text(d, (256, 68), 'FIGHT NIGHT', 'heavy', 84, 'white', fit=470)
        for s_ in (-1, 1): d.ellipse([256 + s_ * 110 - 80, 170, 256 + s_ * 110 + 80, 350], fill='#222'); d.rectangle([256 + s_ * 110 - 50, 330, 256 + s_ * 110 + 50, 390], fill='#222')
        text(d, (256, 270), 'VS', 'heavy', 70, '#c02020'); text(d, (256, 450), 'SATURDAY  9PM', 'bold', 54, '#222', fit=440)
    poster('poster3', '#e8dcc0', p3)
    def p4(d, im):
        d.ellipse([150, 60, 290, 200], outline='#d04070', width=18); d.ellipse([222, 60, 362, 200], outline='#d04070', width=18)
        text(d, (256, 280), 'Just Married', 'italic', 90, '#c03060', fit=460); text(d, (256, 380), 'THE LITTLEST CHAPEL', 'bold', 44, '#504060', fit=440); text(d, (256, 440), 'Walk-ins welcome', 'italic', 40, '#504060')
    poster('poster4', '#fbeff2', p4)
    def p5(d, im):
        text(d, (256, 70), 'NOTICE', 'bold', 70, '#222')
        for k in range(14): d.rectangle([60, 140 + k * 24, 60 + int(r.uniform(250, 390)), 150 + k * 24], fill='#777')
    poster('notice', '#eeeee8', p5)
    def sign(name, bg, fg, lines, kind='bold'):
        def f(d, im):
            d.rounded_rectangle([14, 14, 498, 498], 30, outline=fg, width=12)
            n = len(lines)
            for i, l in enumerate(lines): text(d, (256, 256 + (i - (n - 1) / 2) * 150), l, kind, 130 if n < 3 else 100, fg, fit=420)
        poster(name, bg, f, False)
    sign('sign_exit', '#106030', 'white', ['EXIT']); sign('sign_parking', '#f0f0f0', '#c01818', ['NO', 'PARKING']); sign('sign_keepout', '#e8b818', '#111', ['KEEP', 'OUT'])
    sign('sign_wet', '#f0c818', '#111', ['CAUTION', 'WET', 'FLOOR']); sign('sign_valet', '#1a2a50', '#f0d080', ['VALET'], 'serifb')
    im, d = canvas()
    pts = [(60 + t * 400, 256 + 90 * math.sin(t * 19) * math.cos(t * 5) - 40 * math.sin(t * 41)) for t in np.linspace(0, 1, 300)]
    d.line(pts, fill=255, width=22, joint='curve'); d.line([(80, 390), (430, 360)], fill=255, width=14)
    for _ in range(8): px = r.uniform(100, 420); d.line([(px, 300), (px, 300 + r.uniform(40, 140))], fill=200, width=5)
    m = done(im, 2); cell('graffiti', '#202028', m * .85, None, .6)
    # damage
    b = blob(95, .5, .25); m = ss(0, .04, b); cell('chipped', flat('#8a847a') * (.7 + .5 * fine)[..., None], m, -ss(0, .1, b) * 1.5 + fine * .5, .95)
    m = ss(.9, .2, R); cell('shadow', '#000000', m * .8, None, 1)
    # vents
    sl = ((y * 12) % 1); h = np.where(np.maximum(abs(cx), abs(cy)) > .86, 1, sl).astype(np.float32)
    cell('vent', flat('#9a9a98') * (.25 + .75 * h)[..., None], np.ones((S, S)), h, .5, False)


if __name__ == '__main__':
    build(); assert len(cells) <= G * G, len(cells)
    col = np.zeros((S * G, S * G, 4), np.float32); nor = np.zeros((S * G, S * G, 3), np.float32); nor[...] = (.5, .5, .8); idx = {}
    for i, (n, c, a, h, ro) in enumerate(cells):
        X, Y = (i % G) * S, (i // G) * S
        col[Y:Y + S, X:X + S] = np.dstack([bleed(c, a) if (a > .5).any() else c, a])
        nm = normal_from(h.astype(np.float32), 4, 'nearest'); nor[Y:Y + S, X:X + S] = np.dstack([nm[..., :2], ro]); idx[n] = i
    out = os.path.join(GAME, 'assets/render')
    print(len(cells), 'decals', save(col, f'{out}/decals.webp', 82, exact=True) // 1024, 'KB', save(resize(nor, 1024), f'{out}/decals_n.webp', 80) // 1024, 'KB')
    m = read_meta(); m['decals'] = idx; write_meta(m)
