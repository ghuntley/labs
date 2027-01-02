"""The White Visitation: map room, Pointsman's laboratory and the séance parlour."""
import sys, os; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../kit'))
from town import *

s = Set('visitation'); R = s.R
s.density = 14; s.cell = 0.22; s.volcell = 0.8; s.vol = (-7, 0, -6, 36, 4.5, 6); s.spp = 128; s.trimax = 120000; s.wind = 0.1
s.flooris('wood'); s.indoors(-7, 0, -6, 36, 5, 6); s.weather('snow', 0.5)
OAKW = Mat('dwood'); CREAMW = paint('#c8c0ac', 0.5); CEIL = Mat('plaster', '#cfc8b8'); DAY = '#b4c4dc'

# ------------------------------------------------------------------ map room
H1 = 4.4
wins = [(-3.6, 0.8, 1.6, 2.9), (0, 0.8, 1.6, 2.9), (3.6, 0.8, 1.6, 2.9)]
A_ = s.room(-6.3, -5.3, 6.3, 5.3, H1, Mat('parquet', '#c0b0a0'), Mat('plaster2', '#8a9488'), CEIL, dict(n=wins, e=[(0, 0, 2.4, 3.0)], w=[(0, 0.8, 1.6, 2.9)]), 0.4,
            skirt='skirt2', crown='crown2', wains=(Mat('wainscot', '#b8b0a0'), 0.95), trimc=CREAMW)
s.layout(block=[[-1.55, -1.05, 1.55, 1.05, 0.9], [-6, -5, -5.3, -1.5, 2], [13, -5, 19.5, -3.9, 1], [20.4, 1.6, 22, 4.8, 2], [14.5, 0.5, 17, 1.5, 0.95], [29.6, -0.9, 31.4, 0.9, 0.8]])
with A_['n'] as w:
    for x, y0, ww, hh in wins: s.inwin(lx(w, x), y0, ww, hh, 0.4, CREAMW, 3, 6, light=7, c=DAY, drape_='#3a4a44', dh=4.1)
    for x in (-1.8, 1.8, -5.6, 5.6): s.pilaster(CREAMW, lx(w, x), H1 - 0.3, 0.4, 0.08)
with A_['w'] as w:
    s.inwin(0, 0.8, 1.6, 2.9, 0.4, CREAMW, 3, 6, light=6, c=DAY, drape_='#3a4a44', dh=4.1)
    s.bookwall(lx(w, -1.6), lx(w, -4.9), 3.4, 0.4, OAKW, 0.3)
    for i in range(4): s.against('wfilecab' if i % 2 else 'filecab', lx(w, 1.8 + i * 0.55))
    s.put('folders0', lx(w, 2.35), 1.35, 0.35); s.put('folders2', lx(w, 3.45), 1.35, 0.35, 0.5)
    s.pic('art11', lx(w, 2.6), 2.6, 1.0)
s.block(-6, 1.5, -5.4, 3.8, 1.3)
with A_['e'] as w:
    s.doorway(0, 2.4, 3.0, frame=CREAMW, arched=True)
    s.wallpanel(pics.board(['Poisson:  m = 0.93'], 1), lx(w, -3.3), 1.9, 2.8, 1.75, body=OAKW); s.wallpanel(pics.board(['South of the river', 'n = 537'], 2, kind='grid'), lx(w, 3.3), 1.9, 2.8, 1.75, body=OAKW)
    for z in (-3.3, 3.3): bx(s, OAKW, lx(w, z) - 1.4, 0.95, 0, lx(w, z) + 1.4, 0.99, 0.14)
with A_['s'] as w:
    # chimney piece
    s.box(CREAMW, -1.6, 0, 0, 1.6, H1, 0.3, 0.01, skip='z'); s.fire_in(0, 0.6, 0, 3, 1.0); s.pic('art8', 0, 2.7, 1.3, z=0.3)
    s.put('mclock', -0.7, 1.4, 0.75, 0, 1.5); s.put('candles2', 0.8, 1.4, 0.75)
    for sx in (-1, 1):
        s.against('wdesk', sx * 3.8, 0.1); s.put('typewriter', sx * 3.8, 0.765, 0.5, 0.1); s.put('banklamp', sx * 3.8 + 0.5, 0.765, 0.35); s.put('tray', sx * 3.8 - 0.5, 0.765, 0.45)
        s.put('bentchair', sx * 3.8, 0, 1.25, PI + 0.2 * sx); s.sconce(sx * 2.3, 2.3, 2700, 1.5)
        s.pic('mapos' if sx > 0 else 'maplondon2', sx * 3.8, 2.3, 1.5, frame='wood')
s.block(-1.3, 4.2, 1.3, 5, 1.4); s.block(-4.6, 4.2, -3.0, 5, 0.8); s.block(3.0, 4.2, 4.6, 5, 0.8)
s.setmark('start', 0.8, 0, 3.4, N_ + 0.2)
s.coffers(CREAMW, -6.3, -5.3, 6.3, 5.3, H1, 2.6, 0.25, 0.25)
# plotting table
s.put('maptable', 0, 0, 0); gm = pics.crop('gridmap', 'maplondon', (0.35, 0.45, 0.7, 0.75), (1024, 732))
s.floor(art.M(gm), -1.26, -0.9, 1.26, 0.9, 0.925, uv=(0, 0, 1, 1)); s.setmark('grid', 0, 0.93, 0)
for i in range(9):
    bx(s, paint('#2a3048'), -1.26 + i * 0.315 - 0.004, 0.925, -0.9, -1.26 + i * 0.315 + 0.004, 0.928, 0.9, 'y'); bx(s, paint('#2a3048'), -1.26, 0.925, -0.9 + i * 0.225 - 0.004, 1.26, 0.928, -0.9 + i * 0.225 + 0.004, 'y')
with s.at(0, 0.925, 0, rx=-PI / 2): s.pins(0, 0, 2.3, 1.6, 30, 0, ('#a01818',), 8)
for sx in (-1, 1): s.put('phone', sx * 1.42, 0.92, -0.6 * sx, sx * 1.57, 0.9)
s.put('mug', 1.42, 0.92, -0.7); s.rod(wood('#a08050'), (-1.45, 0.94, 0.2), (-1.4, 0.94, 1.0), 0.012)
s.keep = ['gridmap']
for x in (-0.9, 0.9):
    s.pendant(x, 3.3, -1.3, c=2800, i=5, r=0.3, live=True)
s.chandelier('chand', 0, 2.8, H1, 2700, 4, 0.3)
s.rug('rug1', 0, 0, 6, 4.2, c='#a09890')
s.put('blackboard', -3.8, 0, -3.6, 0.6); s.block(-4.7, -4.2, -2.9, -3.0, 1.8)
s.put('globe1', 5.2, 0, -4.3, 1); s.block(4.9, -4.6, 5.5, -4.0, 1.2)
s.put('easel', 4.6, 0, 3.0, -2.3)
with s.at(4.6, 0, 3.0, -2.3), s.at(0, 1.35, 0.08, rx=-0.13): s.panel(art.M(pics.crop('osmap', 'mapos', (0.2, 0.2, 0.7, 0.7))), 0, 0, 0.03, 1.0, 1.0); bx(s, OAKW, -0.52, -0.52, 0, 0.52, 0.52, 0.025, '')
s.block(4.2, 2.6, 5.0, 3.4, 1.8)
s.keyon('window', 1, 3400, 1.5); s.fill(0, 2.5, 0, 4000, 1.0, 9)
s.probe(0, 1.8, 2.2, (-6.3, 0, -5.3, 6.3, H1, 5.3))

# ------------------------------------------------------------------ corridors
for x0, x1 in ((6.3, 9.7), (22.3, 25.7)):
    C = s.passage(x0, -1.2, x1, 1.2, 3.0, Mat('checker', '#b0a8a0'), Mat('plaster2', '#8a9080'), skirt='skirt', wains=(Mat('wainscot', '#6a7060'), 1.1), trimc=wood('#3a2a20'))
    with C['n']: s.poster('poster3', -0.6, 1.8, 0.7); s.poster('poster7', 0.6, 1.8, 0.6)
    with C['s']: s.pinboard(0, 1.8, 1.6, 0.9, 12, False)
    s.pendant((x0 + x1) / 2, 2.6, 0, top=3.0, c=2700, i=2, kind='globe', r=0.15)
    s.carpet((x0 + x1) / 2, 0, x1 - x0, 1.2, '#5a2420')

# ------------------------------------------------------------------ laboratory
H2 = 4.2
lw = [(14.5, 1.3, 1.5, 2.3), (18.5, 1.3, 1.5, 2.3)]
B_ = s.room(9.7, -5.3, 22.3, 5.3, H2, Mat('stonefloor', '#a0a098'), Mat('plaster2', '#a8b0a0'), CEIL, dict(n=lw, s=[(13, 1.0, 1.5, 2.5), (17, 1.0, 1.5, 2.5)], w=[(0, 0, 2.4, 3.0)], e=[(0, 0, 2.4, 3.0)]), 0.4,
            skirt='skirt', crown='crown', wains=(Mat('subway', '#b8c0b0'), 1.3), trimc=paint('#4a5a50'))
s.flooris('stone', 9.7, -5.3, 22.3, 5.3)
with B_['n'] as w:
    for x, y0, ww, hh in lw: s.inwin(lx(w, x), y0, ww, hh, 0.4, CREAMW, 3, 4, light=5, c=DAY)
with B_['s'] as w:
    for x in (13, 17): s.inwin(lx(w, x), 1.0, 1.5, 2.5, 0.4, CREAMW, 3, 4, light=5, c=DAY)
    for x in (11, 15, 19.3):
        for j in range(2): s.put('kennel', lx(w, x), j * 1.05, 0.5)
    s.wallpanel('dials', lx(w, 21), 1.9, 1.2, 1.2, body=OAKW)
s.block(10.4, 4.3, 11.6, 5, 2); s.block(14.4, 4.3, 15.6, 5, 2); s.block(18.7, 4.3, 19.9, 5, 2)
for k in 'we':
    with B_[k]: s.doorway(0, 2.4, 3.0, frame=paint('#4a5a50'))


def pinmap(name, box):
    mp = pics.crop(name, 'maplondon', box, (768, 640)); s.keep.append(mp); return mp


# the two maps
with B_['w'] as w:
    x = lx(w, -3.2); mp = pinmap('pinmap', (0.5, 0.4, 0.8, 0.7)); s.pic(mp, x, 1.75, 1.6, w=2.0, frame='wood')
    s.sign('SUBJECT S.', x, 2.75, 0.2, fg='#e8e0c8', bg='#2a2a2a', e=0, d=0.01, f='type')
    for m, z, y in (('pinsA', -3.6, 2.05), ('pinsB', -2.75, 1.4)):
        s.pins(lx(w, z), y, 0.4, 0.3, 14, 0.02, ('#e0c020', '#2060c0', '#30a040', '#e0e0e0'), 2); s.setmark(m, lx(w, z), y, 0.08)
    s.pins(x, 1.75, 1.8, 1.4, 16, 0.02, ('#e0c020', '#2060c0'), 6)
    s.key((x, 3.4, 1.6), (x, 1.7, 0), 3200, 2, 60)
with B_['n'] as w:
    x = lx(w, 12.2); mp = pinmap('hitmap', (0.5, 0.4, 0.8, 0.7)); s.pic(mp, x, 1.75, 1.6, w=2.0, frame='wood', c='#e0d8d0')
    s.sign('INCIDENTS', x, 2.75, 0.2, fg='#e8e0c8', bg='#5a1a14', e=0, d=0.01, f='type')
    for m, px, y in (('hitsA', 11.8, 2.05), ('hitsB', 12.65, 1.4)):
        s.pins(lx(w, px), y, 0.4, 0.3, 14, 0.02, ('#b01818', '#181818'), 2); s.setmark(m, lx(w, px), y, 0.08)
    s.pins(x, 1.75, 1.8, 1.4, 16, 0.02, ('#b01818',), 6)
    s.key((x, 3.4, 1.6), (x, 1.7, 0), 3200, 2, 60)
    with s.at(0, 1.5, 0): s.shelving(lx(w, 15.6), lx(w, 17.4), 1.1, 0.28, 3, wood('#6a4a2c'), ['jar', 'bottle3', 'bottle8', 'bottle5'], gap=(0.05, 0.15))
    s.against('vcab', lx(w, 21.0), sc=0.95, far=1)
s.block(20, -5, 22, -4.4, 2)
# benches
for i, x in enumerate((14.3, 16.8, 19.0)): s.put('labbench', x, 0, -4.5, 0, (1.0 if i < 2 else 0.8, 1, 1))
Y = 0.93
s.put('ledger', 13.8, Y, -4.35, 0.1, 1.2); s.setmark('dates', 13.8, Y + 0.1, -4.35); s.put('inkwell', 14.4, Y, -4.6); s.put('banklamp', 13.3, Y, -4.7, 0.3)
s.put('chemset', 15.6, Y, -4.6); s.put('scope', 16.6, Y, -4.4, 0.3, 1.2); s.put('meter', 17.1, Y, -4.6, -0.2, 1.3); s.put('bunsen', 16.3, Y, -4.7); s.put('folders1', 17.6, Y, -4.4, 0.2)
s.put('reel', 18.3, Y, -4.4, 0.3, 1.2); s.setmark('reel', 18.3, Y + 0.15, -4.4); s.put('projector', 19.3, Y, -4.5, 1.2, 1.4)
s.put('wstool', 14.6, 0, -3.6); s.put('clipboard', 17.5, Y, -4.75, 1.2)
# island with the chained book
s.put('labbench', 15.75, 0, 1.0)
with s.at(15.75, Y, 1.0):
    sideext(s, OAKW, [(-0.25, 0), (0.25, 0), (0.25, 0.06), (-0.25, 0.3)], 0.6, bev=0.01)
    with s.at(0, 0.19, 0, rx=0.45):
        s.put('ledger', 0, 0, 0, 0, 1.1)
        for sx in (-0.2, 0.2): s.tube(iron('#505050'), [(sx, 0.06, -0.25), (sx, 0.07, 0), (sx, 0.06, 0.25), (sx, -0.1, 0.3)], 0.012, 5)
    s.tube(iron('#505050'), spline([(0.2, 0.0, 0.3), (0.3, -0.2, 0.45), (0.5, -0.4, 0.42), (0.7, -0.2, 0.42)], 6), 0.012, 5)
    s.sign('CONDITIONED REFLEXES', 0, -0.12, 0.08, z=0.42, fg='#d8c080', bg='#2a1a10', e=0, d=0.01, f='serif')
s.setmark('book', 15.75, Y + 0.3, 1.0)
s.put('scope2', 14.85, Y, 1.0, 0.5, far=1); s.put('radio', 16.65, Y, 0.95, -0.3, 0.9, far=1)
s.pendant(15.75, 2.6, 1.0, c=3200, i=4, r=0.3, live=True); s.pendant(14.5, 2.7, -3.8, c=3200, i=3.5, r=0.26); s.pendant(18.5, 2.7, -3.8, c=3200, i=3.5, r=0.26, live=True)
s.keyon('bench', 1, 3600, 1.5); s.fill(16, 2.5, 0, 5000, 0.8, 9)
# Grigori's tank
TX, TZ = 21.2, 3.2
with s.at(TX, 0, TZ, W_):
    tw, td, y0, th = 3.0, 1.4, 0.75, 1.5; fr = iron('#2a302c')
    s.cb(Mat('dwood'), 0, 0, 0, tw, y0, td, 0.015)
    with s.at(0, 0, td / 2): s.raised(Mat('dwood'), -tw / 2, tw / 2, 0.05, y0 - 0.05, 3)
    for sx in (-1, 1):
        for sz in (-1, 1): s.cb(fr, sx * tw / 2, y0, sz * td / 2, 0.06, th, 0.06, 0.005)
    for y in (y0, y0 + th):
        for sz in (-1, 1): s.cb(fr, 0, y - 0.03, sz * td / 2, tw + 0.06, 0.06, 0.06, 0.005); s.cb(fr, sz * tw / 2, y - 0.03, 0, 0.06, 0.06, td, 0.005)
    s.add(glass('#80c0a0', 0.1), rbox(tw - 0.02, th, td - 0.02, skip='yY'), T(0, y0 + th / 2, 0))
    s.panel(lampglow('#1e6a50', 0.7), 0, y0 + th / 2, -td / 2 + 0.03, tw - 0.1, th - 0.1)
    s.cb(fr, 0, y0 + th + 0.25, 0, tw, 0.12, 0.5, 0.01); s.ceil(lampglow('#60e0a0', 4), -tw / 2 + 0.1, -0.15, tw / 2 - 0.1, 0.15, y0 + th + 0.245)
    for sx in (-1, 1): s.rod(fr, (sx * 1.2, y0 + th, 0), (sx * 1.2, y0 + th + 0.25, 0), 0.015)
    s.floor(Mat('shingle', '#90a090'), -tw / 2 + 0.03, -td / 2 + 0.03, tw / 2 - 0.03, td / 2 - 0.03, y0 + 0.08)
    s.rock(-1.1, -0.3, 0.3, y0 + 0.05, Mat('rock', '#708070')); s.rock(1.15, -0.35, 0.25, y0 + 0.05, Mat('rock', '#708070')); s.rock(0.9, 0.3, 0.15, y0 + 0.05, Mat('rock', '#708070'))
    for i in range(6): s.put('reeds', R.choice([-1, 1]) * R.uniform(0.8, 1.35), y0 + 0.08, R.uniform(-0.5, 0.2), i, 0.7, tint='#80c0a0')
    s.add(water('#1a6a50'), quad((-tw / 2 + 0.03, y0 + th - 0.12, td / 2 - 0.03), (tw - 0.06, 0, 0), (0, 0, -td + 0.06)), lit='vl')
    s.wash((0, y0 + th - 0.1, 0), tw - 0.3, td - 0.3, (0, -1, 0), '#50d0a0', 4); s.lamp(0, y0 + 0.8, td / 2 + 0.5, '#50d0a0', 3, r=8, rad=0.5, live=True)
    s.pipe(brass(), [(tw / 2, 0.3, -0.4), (tw / 2 + 0.15, 0.3, -0.4), (tw / 2 + 0.15, y0 + th + 0.1, -0.4), (tw / 2 - 0.1, y0 + th + 0.1, -0.4), (tw / 2 - 0.1, y0 + th - 0.2, -0.4)], 0.025)
s['tank'] = dict(pos=[TX, 0.9, TZ], scale=0.4); s.setmark('tank', TX - 0.7, 1.4, TZ)
s.cfg['water'] = dict(deep='#0a3028', shallow='#3a9a78', clarity=3, waves=0.15, foam=0)
s.put('filmproj', 18.6, 0, 3.2, E_); s.block(18.3, 2.9, 18.9, 3.5, 1.5)
s.fx('film', (18.95, 1.2, 3.2), target=[TX - 0.7, 1.5, TZ], scale=0.5)
s.probe(16, 1.8, -1.5, (9.7, 0, -5.3, 22.3, H2, 5.3))

# ------------------------------------------------------------------ parlour
H3 = 3.8
P_ = s.room(25.7, -4.8, 35.3, 4.8, H3, Mat('dplanks', '#a09080'), Mat('wp_damask', '#b0a0a0'), Mat('plaster', '#8a8070'), dict(w=[(0, 0, 2.4, 3.0)]), 0.3,
            skirt='skirt2', crown='crown2', wains=(Mat('dpanels'), 1.1), trimc=OAKW)
with P_['w']: s.doorway(0, 2.4, 3.0, frame=OAKW, arched=True); s.curtain(cloth('#3a0e14', 'velvet'), -1.6, 0.8, 3.3, 0, 0.15); s.curtain(cloth('#3a0e14', 'velvet'), 1.6, 0.8, 3.3, 0, 0.15)
VEL = cloth('#3a0e14', 'velvet')
with P_['n'] as w:
    for x in (28.5, 32.5): s.curtain(VEL, lx(w, x), 2.6, 3.5, 0.02, 0.15, depth=0.07); s.box(VEL, lx(w, x) - 1.4, 3.3, 0, lx(w, x) + 1.4, 3.6, 0.3, 0.02)
    s.pic('art15', lx(w, 30.5), 2.2, 1.0); s.against('gcommode', lx(w, 30.5), far=1); s.put('candelabra', lx(w, 30.5), 1.21, 0.3)
with P_['e'] as w:
    s.box(Mat('dpanels'), -1.4, 0, 0, 1.4, H3, 0.3, 0.01, skip='z'); s.fire_in(0, 0.6, 0, 2.5); s.put('mirror', 0, 2.4, 0.31, sc=1.8)
    for sx in (-1, 1): s.bookwall(sx * 3.2 - 1.3, sx * 3.2 + 1.3, 3.2, 0.4, OAKW, 0.2, pics=('oldbooks',))
s.block(34.0, -1.3, 35, 1.3, 1.4); s.block(34.6, -4.5, 35, 4.5, 2)
with P_['s'] as w:
    s.against('gcab', lx(w, 33), far=1); s.against('sofa3', lx(w, 29.5), 0.1, far=1); s.pic('art3', lx(w, 29.5), 2.2, 1.3); s.against('gclock', lx(w, 27), far=1)
    s.pic('art7', lx(w, 31.4), 2.2, 1.0)
s.block(32.1, 3.6, 33.9, 4.5, 2); s.block(28.7, 3.9, 30.3, 4.5, 0.8); s.block(29.9, -4.5, 31.1, -4.0, 1.2)
s.coffers(OAKW, 25.7, -4.8, 35.3, 4.8, H3, 2.4, 0.2, 0.2)
s.put('seancetable', 30.5, 0, 0); s.rug('rug0', 30.5, 0, 5, 4, c='#a09090')
s.sit('medium', 'gchair', 0.1, far=1); s.sit('chair', 'chair', 0.05)
for a in (0.4, -0.7, -2.3):
    s.put('dchair', 30.5 + math.sin(a) * 1.45, 0, math.cos(a) * 1.45, a + PI)
for i in range(5):
    a = i * TAU / 5; s.candle(30.5 + math.cos(a) * 0.55, 0.76, math.sin(a) * 0.55, 0.1 + 0.05 * (i % 3), 0.25 if i < 3 else 0)
s.lathe(brass(), 30.5, 0.76, 0, [(0.1, 0), (0.06, 0.05), (0.08, 0.08)], 12); s.ball(glass('#a0c0c0', 0.3), 30.5, 0.93, 0, 0.11, 16)
s.lamp(30.5, 1.4, 0, 2000, 1.5, r=6, rad=0.3, live=True)
s.pendant(30.5, 2.7, 0, c='#c08060', i=1.2, kind='drum', r=0.3, shade=None)
s.keyon('medium', 1, '#c0a0ff', 0.8); s.keyon('chair', -1, 2400, 0.8); s.fill(30.5, 2.5, 0, '#8070a0', 0.5, 7)
s.put('clubchair', 33.2, 0, -2.6, -0.9); s.block(32.8, -3.0, 33.6, -2.2, 0.8); s.put('floorlamp', 33.9, 0, -3.6, light=0.5)
s.fx('dust', (30.5, 1.5, 0), scale=3)
s.probe(29, 1.6, 1.5, (25.7, 0, -4.8, 35.3, H3, 4.8))

# ------------------------------------------------------------------ outside: snowy lawn, cliff edge and grey sea
with s.mode(lmk=0.15):
    s.terrain(Mat('snow'), -80, -60, 100, 60, lambda x, z: -1.0 + (noise2(x * 0.05, z * 0.05, 2) - 0.5) * 2 * np.clip((np.abs(z) - 8) / 10, 0, 1) - np.clip((-z - 40) * 3, 0, 40), 40, 30)
    s.sea(-600, -800, 600, -45, -30, '#3a4650')
    for i in range(16):
        x, z = R.uniform(-40, 60), R.choice([-1, 1]) * R.uniform(14, 36)
        if i > 11: x, z = R.uniform(-35, -16), R.uniform(-15, 15)
        s.put('baretree' if i % 2 else 'baretree2', x, -1.2, z, i, R.uniform(0.9, 1.4), inst=True)
    bx(s, Mat('render', '#909090'), -30, -1.5, -14.3, 60, -0.2, -14, 'y')
# keep stray light out between the rooms
for (a, b, c, d) in ((6.3, -5.3, 9.7, -1.25), (6.3, 1.25, 9.7, 5.3), (22.3, -5.3, 25.7, -1.25), (22.3, 1.25, 25.7, 5.3)): s.blocker(a + 0.05, -1, b, c - 0.05, 5, d)
s.blocker(-6.3, -1, 5.35, 6.3, 5, 5.8); s.blocker(-6.3, 4.45, -5.3, 22.3, 5, 5.3); s.blocker(25.6, -1, -5, 35.6, 4.5, -4.85); s.blocker(25.6, -1, 4.85, 35.6, 4.5, 5.2); s.blocker(35.35, -1, -5, 35.6, 4.5, 5); s.blocker(25.6, 3.85, -5, 35.6, 4.5, 5)
s.sky('snow_field_puresky', 1.6, sun=False, tint='#c8d4e8', sat=0.5, w=1024)
s.look(fog=dict(color=[0.5, 0.55, 0.62], density=0.01, start=12), grade='winter', vignette=0.3, vol=dict(density=0.012, lights=0.7, ambient=0.2))
s.grime(8, a=0.25)

s.shot('map', (4.5, 1.8, 3.8), (-2, 1.2, -3), 62)
s.shot('table', (0, 2.9, 1.4), (0, 0.93, 0), 55)
s.shot('window', (-1, 1.62, -1.8), (4, 1.8, -5), 60)
s.shot('lab', (13.5, 1.62, 0.5), (10.8, 1.6, -4.5), 64)
s.shot('tank', (15.5, 1.62, -1.8), (21, 1.4, 3), 60)
s.shot('parlour', (27.2, 1.6, 1.8), (32, 1.1, -0.5), 62)
s.establish('The grid', (4.5, 2.2, 3.8), (-2, 1.2, -3), 55)
s.establish('Cause and effect', (14.5, 1.8, 2.8), (11.5, 1.5, -4.5), 55)
s.establish('The séance', (27.2, 1.6, 1.8), (32, 1.1, -0.5), 55)
done(s)
