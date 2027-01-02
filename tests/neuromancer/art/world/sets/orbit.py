# Orbit: Zion cluster, the Founders' chamber, Marcus Garvey and Haniwa.
from tk import *

RASTA = ['#b02a20', '#d8a820', '#2a7a3a']
SALVAGE = [Mat('rcorr'), Mat('corr', '#6a7068'), Mat('corr', '#8a9098'), Mat('gpaint'), Mat('sheet', '#8a3a2a'), Mat('sheet', '#a08030'), Mat('sheet', '#3a6a48'), Mat('sheet', '#3a5a7a'), Mat('hull2', '#8a8478'), Mat('hull2', '#6a7a80')]


@world('garvey')
def garvey(s):
    R = s.R; s.sound('ship', 'space'); s.nook(); s.h = 2.8; s['camAreas'] = [[-1.3, -4.4, 1.3, 4.4]]; s['floatY'] = 0.3
    s.vol = (-1.9, 0, -5, 1.9, 3.2, 5)
    s.mood('tech', wear=0.9, grime=0.5, rim=['#ff80c0', 0.14], vol=dict(d=0.02), fog=('#120e12', 0.01, 0.5), grade=dict(bloom=0.09, contrast=1.08, vig=0.45, shadows=[0.95, 0.97, 1.08]))
    r, cy, z0, z1 = 1.95, 1.3, -5.2, 5.0
    hull = Mat('hull2', '#8a8476'); frame = enamel('#4a4a44')
    s.drum(hull, r, z0, z1, cy, n=48)
    # patched bays between the ribs
    zs = np.arange(-4.5, 4.6, 1.5)
    for z in zs: s.rib(frame, r, z, cy, w=0.16, d=0.12, n=48)
    for i, z in enumerate(zs[:-1]):
        for _ in range(3):
            a = R.uniform(1.2, 5.1); wd = R.uniform(0.3, 0.7); q = R.uniform(0.15, 0.5)
            s.drum(R.choice([Mat('padding', '#8a7a60'), Mat('foil', '#b8a070'), Mat('rcorr'), Mat('sheet', '#7a3a2a'), Mat('padding', '#5a6a58'), Mat('sheet', '#4a6a58')]), r - 0.015, z + q * 0.5, z + 1.4 - q * 0.3, cy, n=8, a0=a, a1=a + wd, lit='vl')
    for i, c in enumerate(RASTA): s.drum(enamel(c), r - 0.03, -1.4, 2.9, cy, n=3, a0=1.95 + i * 0.07, a1=2.02 + i * 0.07, lit='vl')
    # deck
    s.floor(Mat('deckplate', '#6a6a64'), -1.5, z0, 1.5, z1)
    s.floor(Mat('grate', '#505048'), -0.5, z0, 0.5, z1, 0.01)
    for sx in (-1, 1): s.box(M('hazard'), sx * 0.5, 0, z0, sx * 0.56, 0.015, z1, 0)
    for z in (-3, 0, 3): s.handrail(enamel('#c8a020'), (0.9, 0, z - 0.3), (0.9, 0, z + 0.3), (0, 0.07, 0))

    # ---- flight deck, looking out on the Earth
    s.space(earth=(0.25, -0.25, -1), sun=(-0.7, 0.45, -0.2), dist=10, R=4.2)
    with s.at(0, cy, z0):
        s.bulkhead(Mat('hull', '#7a766c'), r + 0.05, [(0, 0.75, 0.7)], 0.2, 48)
        s.porthole(0, 0.75, 0.7, enamel('#5a5a52'), 0.3)
        s.wash((0, 0.75, 0.3), 1.4, 1.4, (0, -0.2, 1), '#80a8ff', 2.5)
    with s.at(0, 0, z0 + 0.05):
        s.console(0, 2.2, ['data2', 'media2', 'data1'], 'cockpitp', enamel('#6a6458'), '#ff70c0', 1.5, h=1.3)
    for sx in (-1, 1):
        with s.at(sx * 1.45, 0, -4.55, -sx * 0.75):
            s.console(0, 0.9, 'data5' if sx < 0 else 'data3', 'breakers', enamel('#5a5e58'), '#ff70c0' if sx < 0 else '#ff8040', 0.7, h=1.7)
        with s.at(sx * 1.25, 2.15, -4.75, -sx * 0.5, rx=0.35): s.monitor('data4' if sx < 0 else 'media5', 0, 0, 0.5, 0.36, i=0.5, c='#ff80d0' if sx < 0 else '#60c0ff', d=0.15, body=enamel('#4a4a44'))
    with s.at(0, 2.95, -4.2, rx=1.2): s.wallpanel('cockpitp', 0, 0, 1.2, 0.4, d=0.12, uv=(0, 0.6, 1, 0.9), leds=True)
    s.put('pilotseat', -0.75, 0, -3.9, N_ + 0.35, 0.95)
    s.lamp(0, 1.6, -3.6, '#ff70c0', 0.7, rad=0.4)

    # ---- deck station
    with s.at(1.78, 0, -2.2, W_):
        s.box(steel('#6a6e70'), -0.75, 0.8, -0.2, 0.75, 0.85, 0.72, 0.01)
        for o in (-0.6, 0.6): s.beam(frame, (o, 0.4, 0.1), (o, 0.8, 0.65), 0.04)
        s.box(Mat('hull', '#5a5a54'), -0.8, 0.85, -0.2, 0.8, 2.2, 0.12, 0.02)
        s.callscreen(0, 1.57, 1.0, 0.66, 0.12, 'data0', '#60ffb0', 1.6, enamel('#3a3c40'), 0.08)
        s.wallpanel('servers', -0.68, 1.57, 0.18, 0.7, 0.12, 0.06, uv=(0.2, 0, 0.45, 1), leds=True)
        s.wallpanel('breakers', 0.68, 1.57, 0.18, 0.7, 0.12, 0.06, uv=(0.5, 0, 0.75, 1))
        s.rig(-0.05, 0.85, 0.45)
        s.put('hosaka', 0, 0, 0.4, 0, 1.0)
        s.cables((0.3, 0.9, 0.3), (0.6, 2.3, 0.1), 4, 0.1, 0.008, 0.05); s.cables((-0.2, 0.6, 0.3), (-0.7, 1.2, 0.15), 3, 0.15, 0.008, 0.05)
        s.box(Mat('foil', '#a0a0a0'), -0.3, 0.85, 0.4, 0.2, 0.855, 0.45, 0)
    # scrubber
    s.box(frame, -2.0, 0, -2.0, -1.25, 0.2, -1.0, 0.02); s.put('scrubber', -1.55, 0.2, -1.5, E_, 0.85)
    s.pipe(steel('#8a8478'), [(-1.6, 1.8, -1.5), (-1.6, 2.2, -1.5), (-1.2, 2.6, -1.5), (-1.2, 2.6, 4.9)], 0.07)
    s.pipe(metal('#b87333'), [(-1.75, 1.2, -1.8), (-1.75, 1.2, -2.6), (-1.5, 0.3, -2.6)], 0.03)
    with s.at(-1.9, 0, -2.9, E_): s.wallpanel('breakers', 0, 1.4, 0.7, 0.7, d=0.25); s.put('extinguisher', 0.0, 0.3, 0.3, 0, 0.8)

    # ---- living quarters
    s.put('gweb', -1.3, 0.25, 0.9, 0, 1.0); s.put('gweb', 1.35, 0.3, 2.4, PI, 1.0)
    with s.at(-1.85, 0, 0.9, E_):
        s.box(wood('#8a7058'), -1.0, 0.9, -0.1, 1.0, 2.0, 0.08, 0.01); s.panel(art.M('lion'), -0.5, 1.45, 0.085, 0.95, 0.95); s.decal('tag2', 0.5, 1.5, 0.95, z=0.085)
    with s.at(1.85, 0, 0.2, W_):
        s.stowage(-0.9, 0.9, 0.7, 1.9, 0.3, 4)
        s.box(frame, -0.95, 0.65, -0.2, 0.95, 0.7, 0.36, 0.01)
    with s.at(1.8, 0, 2.4, W_): s.box(Mat('sheet', '#4a5a50'), -0.8, 1.2, -0.1, 0.8, 2.0, 0.1, 0.01); s.decal('tag0', 0, 1.6, 1.4, z=0.1)
    s.put('module', -1.35, 0, 3.7, E_, 0.6); s.put('module', -1.35, 0.47, 3.7, E_ + 0.1, 0.6); s.put('cargo3', -1.3, 0.95, 3.7, 1.3)
    s.put('speaker', 1.4, 0, 4.1, W_, 0.7); s.put('boombox', 1.4, 0.92, 4.1, W_, 0.8)
    s.put('canister', -1.5, 0, -0.6, 0, 0.9); s.put('canister', -1.45, 0, 2.75, 1, 0.9)
    for z in (-3.75, -0.75, 0.75, 3.75):
        for a in (0.75, PI - 0.75):
            with s.ondrum(a, z, r - 0.02, cy):
                t = R.random()
                if t < 0.4: s.wallpanel(R.choice(['cockpitp', 'breakers', 'servers']), 0, 0, 0.8, 0.45, d=0.12, uv=(0.1, 0.3, 0.9, 0.75), leds=t < 0.2)
                elif t < 0.7: s.greebles(-0.6, 0.6, -0.3, 0.3, 8, dmax=0.15, smax=0.3)
                else: s.vent(0, 0, 0.7, 0.4); s.decal(f'warn{R.randrange(4)}', 0.5, 0, 0.18)
    for a in (1.15, PI - 1.15):
        x, y = math.cos(a) * (r - 0.2), cy + math.sin(a) * (r - 0.2); s.rod(enamel('#c8a020'), (x, y, -3), (x, y, 3.5), 0.018)
    # cable looms overhead
    for i in range(14):
        a = R.uniform(0.9, 2.25); rr = r - R.uniform(0.13, 0.2); c = R.choice(['#1a1a1a', '#5a1c18', '#6a5a20', '#1c2a50', '#2a2a2a'])
        P = [(math.cos(a) * rr, cy + math.sin(a) * rr - (0.06 if j % 2 else 0) * R.random() * 2, z) for j, z in enumerate(np.linspace(z0, z1, 15))]
        s.tube(rubber(c, 0.6), spline(P, 3), R.uniform(0.008, 0.022), 5, caps=False)
    for z in (-0.9, 2.4):
        s.plight(0, cy + r - 0.08, z, 0.3, 1.0, 2900, 3.0, e=5, frame=frame)
    s.plight(0, cy + r - 0.08, -3.6, 0.25, 0.6, '#ff70c8', 1.0, e=4, frame=frame)
    # aft lock
    with s.at(0, cy, z1, N_):
        s.bulkhead(Mat('hull', '#7a766c'), r + 0.05, (), 0.2, 48); s.put('hatch', 0, 0, 0, 0, 0.95)
        s.box(lampglow('#ff3020', 6), -0.2, 1.2, 0, 0.2, 1.3, 0.08, 0); s.lamp(0, 1.1, 0.4, '#ff3020', 0.8)
        s.stencil('LOCK 2', 1.35, 0.2, 0.14, '#d8c060'); s.greebles(-1.7, -1.15, -0.6, 0.6, 8, dmax=0.15, smax=0.3)
    s.drift(['can', 'mug', 'cassette', 'thermos'], (-1.2, 1.9, -1, 1.2, 2.4, 3.5), 4)
    s.fdecal('oil', 0.2, 1, 1.2, a=0.6); s.fdecal('stain', -0.6, -3, 1.0, a=0.6)
    s.probe(0, 1.4, -2, (-1.9, 0, z0, 1.9, 3.2, 0)); s.probe(0, 1.4, 2.5, (-1.9, 0, 0, 1.9, 3.2, z1))
    s.cams(((0.5, 1.7, 3.8), (0, 1.3, -4)), ((-0.6, 1.7, -1.6), (1.6, 1.3, -2.3)), ((0.3, 1.6, -2.5), (-0.3, 1.2, 4)))


@world('zion', share={'night': ''})
def zion(s):
    R = s.R; night = s.v == 'night'; s.sound('zion', 'dub'); H = 6.0; s.hall(7, 0.35)
    k = 0.06 if night else 1.0
    s.mood('grimy', wear=1.0, grime=0.6, fog=('#0a0c14' if night else '#1a120a', 0.008, 0.6), vol=dict(d=0.014), rim=['#6080ff' if night else '#ffb050', 0.15],
           emit=0.25 if night else 1.0, grade=dict(bloom=0.09, contrast=1.07, vig=0.45))
    if night: s.xk = 0.5
    X, Z0, Z1 = 10.5, -12.6, 10.6
    s.shell(Mat('deckplate', '#6a645c'), Mat('rcorr', '#a0a0a0'), Mat('corr', '#4a4640'), h=H, pad=0, areas=[(-X, Z0, X, Z1)])
    frame = enamel('#3e3c38')
    for w in s.walls:
        with w:
            s.patchwork(-w.half, w.half, 0, H, SALVAGE, 34, 1.0, 3.2, 0.05)
            for x in np.arange(-w.half + 2, w.half - 1, 4):
                s.box(frame, x - 0.14, 0, 0, x + 0.14, H, 0.3, 0.02, skip='z'); s.beam(frame, (x, H - 1.4, 0.2), (x, H - 0.3, 1.4), 0.2)
            for _ in range(5): s.decal(f'tag{R.randrange(8)}', R.uniform(-w.half + 2, w.half - 2), R.uniform(1.5, 3.5), R.uniform(2, 3.2), z=0.16)
            s.pipes((-w.half, 4.9, 0.45), (w.half, 4.9, 0.45), 3, 0.08, [steel('#7a6a58'), enamel('#5a6a60'), enamel('#8a3a2a')], side=(0, 0, 1))
    for z in np.arange(-10.6, 10, 4): s.ibeam((-X, H - 0.25, z), (X, H - 0.25, z), 0.5, frame)
    s.duct((-4, 5.2, Z0), (-4, 5.2, Z1), 0.9, 0.6); s.tray((4.5, 5.3, Z0), (4.5, 5.3, Z1), 0.6)
    for i in range(9): s.cables((-X, R.uniform(3.6, 5), R.uniform(-11, 10)), (X, R.uniform(3.6, 5), R.uniform(-11, 10)), 2, R.uniform(0.5, 1.3), 0.02)
    # yellow sheets
    for b in s.L['blocks'][:3]:
        cx, cz, w, d = centre(b); a, e = ((b[0], cz), (b[2], cz)) if w > d else ((cx, b[1]), (cx, b[3]))
        s.sheetwall(Mat('fabric', '#e0b838', mode='cloth'), a, e, 2.8, 0.25)
    s.put('holotable', 0, 0, -5, 0, 1.1, light=max(k, 0.3)); s.spotmark('holo', 0, 2.1, -5)
    s.add(Mat('grate', '#707070'), disc(1.6, 32), T(0, 0.012, -5)); s.floorcables((0.3, 0, -5.3), (3, 0, -12), 4, 0.02)
    # nests
    s.put('gweb', -9.3, 0.1, -3, 0, 1.2); s.put('gweb', 9.2, 0.1, -1.5, PI, 1.2); s.put('gweb', -9.3, 0.2, 3.5, 0, 1.2, tint='#a0c080')
    for (x, z) in ((-9.3, -3), (9.2, -1.5), (-9.3, 3.5)):
        for o in (-1.85, 1.85): s.cyl(frame, x, 0, z + o, 0.04, 2.2, 8)
    s.put('futon', 9.3, 0, 3.8, 0, 0.9, tint='#c0a060')
    # Riviera's cot
    s.box(frame, 6.55, 0.3, 0.0, 7.45, 0.36, 2.0, 0.01); s.add(cloth('#8a7a50', 'quilt'), cushion(0.9, 0.14, 2.0, 0.2), T(7, 0.36, 1)); s.add(cloth('#c8c0b0'), pillow(0.6, 0.35, 0.12), T(7, 0.56, 0.25))
    for (x, z) in ((6.6, 0.05), (7.4, 0.05), (6.6, 1.95), (7.4, 1.95)): s.cyl(frame, x, 0, z, 0.025, 0.3, 6)
    s.lift(6.5, 0, 7.5, 2, 0.5); s.seat(7, 1, 0.05)
    s.rug('rug2', -7.6, -3, 2.2, 3, c='#c0a080'); s.rug('rug3', 8, 1.5, 1.5, 2.5, c='#c0a080')
    for (x, z, c) in ((-8.3, -4.8, '#a03a2a'), (-8.4, -1.2, '#3a6a3a'), (8.6, 5.6, '#c09030')): s.put('zabuton', x, 0, z, x, 1.3, tint=c)
    # hatch and colours
    with s.side('n'):
        s.box(Mat('hull', '#6a6a60'), -2.2, 0, 0, 2.2, 3.1, 0.25, 0.03); s.put('hatch', 0, 1.5, 0.25, 0, 1.25)
        for i, c in enumerate(RASTA): s.box(enamel(c), -3.5, 3.3 + i * 0.55, 0, 3.5, 3.85 + i * 0.55, 0.7, 0.01)
        s.sign('ZION', 0, 4.12, 1.0, z=0.7, fg='#f0d040', bg='#1a1a1a', e=0.8, f='stencil', wear=0.6)
        s.box(lampglow('#ff3020', 6), -0.25, 2.95, 0.25, 0.25, 3.05, 0.35, 0)
        s.banner('lion', -6.5, 4.6, 2.6, 2.6, 0.4)
        s.stencil('BAY 07', 6, 4.2, 0.6, '#d8d0b0', z=0.16)
    # hydroponics
    for i in range(5):
        x = 3.4 + i * 1.4; s.cb(enamel('#5a6a70'), x, 0, -11.6, 1.2, 0.8, 1.0, 0.02); s.floor(paint('#2a2018', 0.9), x - 0.55, -12.05, x + 0.55, -11.15, 0.81)
        s.put(['fern', 'palmlet', 'fern2', 'bush3', 'fern'][i], x, 0.8, -11.6, i * 2, [0.9, 0.5, 1.3, 0.7, 0.8][i])
    s.box(frame, 2.7, 3.0, -11.8, 9.7, 3.1, -11.4, 0.01)
    for x in (2.8, 9.6): s.rod(frame, (x, 0, -11.6), (x, 3.0, -11.6), 0.03)
    s.led((2.9, 2.98, -11.6), (9.5, 2.98, -11.6), '#ff40c0', 5, 0.08, i=6 * max(k, 0.3), d=(0, -1, 0))
    # sound system
    for x in (-8.8, 8.8):
        for j in range(2):
            for i in range(2): s.put('speaker', x + (i - 0.5) * 1.0, j * 1.55, 9.9, N_, 1.19)
    s.desk(-6.5, 9.9, N_, 2.0, 0.8, 0.9, wood('#8a7058'), frame, 'solid'); s.clutter(-6.5, 0.9, 9.9, 0.8, 0.2, ['gear0', 'gear1', 'gear2', 'radio', 'boombox'], 4)
    with s.side('s'):
        s.put('hatch', 0, 1.4, 0.15, 0, 1.1); s.banner('rasta', -3.5, 4.5, 3, 2, 0.4); s.banner('rasta', 3.5, 4.5, 3, 2, 0.4)
    s.put('scrubber', -9.9, 0, 6.8, E_); s.put('scrubber', 9.9, 0, -8.5, W_)
    s.crates(-7.8, -10.8, 6, ('crate', 'cargo', 'cargo2', 'cargo3', 'mcrate')); s.put('cargo4', -9.6, 0, -8.5, 0.2)
    for (x, z) in ((9.8, -5.5), (9.9, -4.7), (9.2, -5.2)): s.put(R.choice(['barrel', 'barrel2', 'barrel3']), x, 0, z, x)
    s.put('worktable', 9.8, 0, 7.2, W_); s.clutter(9.8, 0.8, 7.2, 0.9, 0.3, 'junk', 7, W_); s.put('welder', 9.8, 0, -10.3, 2)
    s.put('generator', -9.8, 0, 0.8, E_); s.floorcables((-9.6, 0, 0.8), (-6, 0, 0), 3, 0.02)
    s.put('keg', -9.8, 0, -6.2); s.put('radio', -9.8, 0.87, -6.2, E_)
    # light
    for (x, z, c) in ((-4, 5, 2700), (4, 5, 2700), (0, -5, '#80c0ff'), (-5, -8, 2500), (5, -2, 3200), (-7.8, -3, 2400), (8, 1.5, 2400)):
        s.pendant(x, 4.0 if abs(x) < 7 else 3.2, z, H, c, 9 * k if abs(x) < 7 else 4 * k, 0.35, enamel('#3a4a3a'), 'dome', cone=120, vol=0.8)
    for z in (-8, 0, 7): s.stringlights((-X, 4.6, z), (X, 4.6, z + 2), 30, 0.9, 2300, 4 * k)
    s.fill(0, 3, 0, 3200, 6 * k, 14); s.lamp(-3, 4.5, -10, '#ffb060', 8 * k, rad=0.5); s.lamp(6, 4, 8, '#60c0a0', 4 * k, rad=0.5)
    if night:
        s.lamp(0, 3, -11.5, '#ff3020', 5, r=10); s.lamp(-6, 3.5, 0, '#4060c0', 4, r=12); s.lamp(4, 3.5, 4, '#4060c0', 3, r=12)
    s.steam(-9.5, 0.2, -7); s.grime(8, kinds=('ruststain', 'stain', 'drip'), floor=('oil', 'stain', 'ruststain', 'dirt'), fn=16)
    s.litter(-9, -11, 9, 10, 30, kinds=('paper', 'can', 'chunk'))
    s.probe(0, 2, -1, (-X, 0, Z0, X, H, Z1))
    s.cams(((3, 2, 9.5), (-1, 2, -8)), ((4, 1.8, -2), (-8, 1.5, -3)), ((-2, 2, -9), (3, 2, 8)))


@world('founders')
def founders(s):
    R = s.R; s.sound('zion', 'dub'); s.h = 7; s['floatY'] = 0.8; s.hall(6, 0.4); s.vol = (-7, 0, -7, 7, 7, 7)
    s.mood('room', grime=0.1, wear=0.3, fog=('#0c1a10', 0.006, 0.6), vol=dict(d=0.01), rim=['#ffd890', 0.15], grade=dict(bloom=0.09, sat=1.05, vig=0.45))
    Rr, cy = 7.8, 2.5
    n = 4
    for i in range(n):
        a, e = np.meshgrid(np.linspace(i, i + 1, 17) / n * TAU, np.linspace(-0.8, 0.85, 17))
        P = np.stack([np.cos(a) * np.cos(e) * Rr, cy + np.sin(e) * Rr, np.sin(a) * np.cos(e) * Rr], -1)
        u, v = np.meshgrid(np.linspace(0, 1, 17), np.linspace(0, 1, 17))
        if i % 2: u = 1 - u
        s.add(art.M('jungle', '#d0d0d0', e=0.06), grid(P, np.stack([u, v], -1)), lit='lm')
    cap_ = lambda e0, e1: [(max(0.01, Rr * math.cos(e)), Rr * math.sin(e)) for e in np.linspace(e0, e1, 8)]
    s.add(Mat('moss', '#809070'), lathe(cap_(-PI / 2, -0.79), 32, inside=True), T(0, cy, 0), lit='lm')
    s.add(Mat('foil', '#c89050', r=0.5), lathe(cap_(0.84, PI / 2), 32, inside=True), T(0, cy, 0), lit='lm')
    for e in (-0.8, 0.85): s.torus(brass('#a08040'), 0, cy + Rr * math.sin(e), 0, Rr * math.cos(e) - 0.03, 0.08, 48, 6)
    for i in range(n):
        a = i / n * TAU; s.tube(brass('#a08040'), [(math.cos(a) * math.cos(e) * (Rr - 0.03), cy + math.sin(e) * (Rr - 0.03), math.sin(a) * math.cos(e) * (Rr - 0.03)) for e in np.linspace(-0.8, 0.85, 16)], 0.05, 6)
    # the sun
    s.ball(lampglow('#ffd060', 3), 0, 8.8, 0, 0.8, 24); s.halo((0, 8.2, 0), '#ffc050', 5, 0.25)
    for i in range(16):
        a = i * TAU / 16; s.rod(gold(), (math.cos(a) * 1.0, 9.0, math.sin(a) * 1.0), (math.cos(a) * (2.6 if i % 2 else 1.9), 9.4 if i % 2 else 9.5, math.sin(a) * (2.6 if i % 2 else 1.9)), 0.06, 4, r2=0.01)
    s.lamp(0, 7.0, 0, 3600, 40, rad=0.8, vol=0.5); s.shaft((0, 8, 0), '#ffd890', 4, 9, 0.04, top=0.8)
    s.fill(0, 1.5, 3, '#c0d8c0', 5, 12); s.fill(0, 0, -3, '#a0c0a0', 4, 12)
    # growth around the lower rim
    for i in range(26):
        a = i / 26 * TAU + R.uniform(0, 0.2); e = R.uniform(-0.85, -0.55); rr = Rr - 0.1
        p = (math.cos(a) * math.cos(e) * rr, cy + math.sin(e) * rr, math.sin(a) * math.cos(e) * rr)
        nm = R.choice(['fern', 'fern', 'palmlet', 'bush', 'bush3', 'fern2']); k = {'fern': 2.0, 'palmlet': 1.3, 'bush': 1.6, 'bush3': 1.6, 'fern2': 2.4}[nm]
        d = norm(-A((p[0], p[1] - cy, p[2])) + A((0, 0.6, 0))); xax = norm(np.cross(d, (0, 0, 1))); zax = np.cross(xax, d)
        M_ = np.eye(4); M_[:3, 0], M_[:3, 1], M_[:3, 2], M_[:3, 3] = xax * k, d * k, zax * k, p
        s.put(nm, m=M_ @ Ry(R.uniform(0, 6)), lit='p')
    for i in range(12):
        a = i / 12 * TAU; s.cable(cloth(RASTA[i % 3]), (math.cos(a) * 7.3, 4.6, math.sin(a) * 7.3), (math.cos(a + 1) * 7.3, 5.0, math.sin(a + 1) * 7.3), 1.4, 0.03, 16)
    # woven platform and the way in
    s.add(Mat('netting', '#c8a060'), disc(3.2, 24), T(0, -1.2, 0)); s.torus(wood('#6a4a30'), 0, -1.2, 0, 3.2, 0.08, 32, 6)
    for i in range(8): a = i * TAU / 8; s.rod(cloth('#a08050'), (math.cos(a) * 3.2, -1.2, math.sin(a) * 3.2), (math.cos(a) * 6.6, -1.6, math.sin(a) * 6.6), 0.015, 4)
    with s.at(0, 2.2, 7.5, N_): s.put('hatch', 0, 0, -0.1, 0, 1.1)
    for i in range(5):
        a = i * 1.3 + 0.3; s.put('pillow1', math.cos(a) * 5.2, R.uniform(0.0, 1.0), math.sin(a) * 5.2, a, 1.3, rx=R.uniform(0, 3), tint=RASTA[i % 3], anim=dict(tumble=0.05, bob=0.1, f=0.3), nocast=True, lit='p')
    s.weather('motes', 400, '#ffe080', 12)
    s.probe(0, 2.5, 0)
    s.cams(((2, 2.4, 5.5), (0, 2.4, -2)), ((-3, 1.5, 3), (2, 5, -4)))


@world('haniwa')
def haniwa(s):
    R = s.R; s.sound('ship', 'tense'); H = 3.0; s.h = H; s['floatY'] = 0.3; s.density = 12
    s.mood('clean', refl=0, reflK=0.5, rim=['#ffd0a0', 0.12], vol=dict(d=0.012), grade=dict(contrast=1.06, vig=0.42))
    wd = Mat('dwood', '#d0b8a8'); cream = Mat('leather', '#c8b8a0'); fl = Mat('bmarble', '#c8c0b8', r=0.15)
    # corridor with chamfered shoulders
    hw = 1.6; prof = [(-hw, 0), (-hw, 2.2), (-hw + 0.7, H), (hw - 0.7, H), (hw, 2.2), (hw, 0)]
    s.floor(fl, -hw, -6, hw, 10.6); s.floor(fl, hw, -3.4, 2.6, -0.6)
    cm = Mat('clean', '#b8b0a4'); s.tunnel(cm, prof, -6, -3.4); s.tunnel(cm, prof, -0.6, 10.6); s.tunnel(cm, prof[:5], -3.4, -0.6)
    for z in np.arange(-5.5, 10.5, 2.0):
        s.hoop(wd, prof if not -3.5 < z < -0.5 else prof[:5], z, 0.18, 0.08)
        for sx in (-1, 1):
            if z > 9: continue
            if sx > 0 and -4 < z < 0: continue
            with s.at(sx * hw, 0, z + 1, -sx * PI / 2):
                s.box(wd, -0.9, 0, 0, 0.9, 0.9, 0.04, 0.01, skip='z'); s.panels(cream, -0.85, 0.85, 1.05, 2.1, 3, 2, 0.015, 0.05, bev=0.02)
                s.handrail(gold(), (-0.6, 0.95, 0.03), (0.6, 0.95, 0.03))
                if int(z) % 4 == 0 or (sx < 0 and z > 5): s.panel(art.M('luxpanel'), 0, 1.5, 0.055, 0.5, 0.5)
        if z < 9: s.led((-0.85, H - 0.04, z + 0.15), (-0.85, H - 0.04, z + 1.85), 3000, 4, 0.04, i=0.01); s.led((0.85, H - 0.04, z + 0.15), (0.85, H - 0.04, z + 1.85), 3000, 4, 0.04, i=0.01); s.wash((0, H - 0.3, z + 1), 1.4, 1.6, (0, -1, 0), 3000, 2.6)
    with s.at(0, 0, 10.6, N_): s.add(Mat('clean', '#b8b0a4'), cap(prof)); s.door(0, 1.4, 2.2, enamel('#8a8e94'), wd, 'slide', light='#40ff80')
    # pilot station in an alcove
    with s.at(2.6, 0, -2, W_):
        s.wallface(wd, -1.4, 1.4, 0, 2.3); s.console(0, 2.0, ['data3', 'data3'], 'luxpanel', enamel('#1c1c20'), '#ff6040', 1.5, h=1.45)
        s.monitor(art.term(['00000000 00000000'] * 8, '#ff6040', '#100404', title='HANIWA'), 0, 1.9, 1.2, 0.6, i=0.8, c='#ff6040')
    for z in (-3.4, -0.6): s.box(wd, 1.55, 0, z - 0.05, 2.6, 2.3, z + 0.05, 0.01)
    s.ceil(wd, 1.55, -3.4, 2.6, -0.6, 2.28)
    s.seatmark('pilot', 'pilotseat')
    # lounge
    s.shell(fl, wd, Mat('plaster', '#b8a890'), h=H, pad=0.5, areas=[(-4, -14, 4, -5.5)], skip=lambda w: w.faces(N_), skirt='flat', trimc=gold())
    with s.at(0, 0, -5.9, N_):
        s.wallface(wd, -4.6, 4.6, 0, H, [(0, 0, 3.2, H)]); s.rectframe(gold(), 0, H / 2, 3.2, H, 0.06, 0.06, bottom=False)
    s.cove(-4.5, -14.5, 4.5, -5.9, H, 3000, 14, 0.6, 0.25, Mat('plaster', '#c8bcaa'))
    for w in s.longwalls():
        with w:
            for x, b in w.bays(1.5):
                s.panels(cream, x - b / 2 + 0.12, x + b / 2 - 0.12, 1.0, 2.5, 2, 3, 0.015, 0.05, bev=0.02); s.box(gold(), x - b / 2 - 0.015, 0, 0, x - b / 2 + 0.015, 2.75, 0.03, 0)
    s.put('couch', -2.5, 0, -10.5, E_, 0.85, tint='#e0d0b8'); s.rug('rug1', -0.5, -10.5, 3, 4, c='#a09080')
    s.rtab(2.5, -8.5, 0.5, 0.7, Mat('bmarble', mode='std'), gold()); s.put('vase2', 2.5, 0.7, -8.5); s.put('wineglass', 2.7, 0.7, -8.3)
    s.put('clubchair2', 3.6, 0, -7.2, -2.2); s.plant(3.9, -13.9, 0.9, 'potplant'); s.plant(-3.9, -6.6, 0.9, 'potpalm')
    with s.at_wall(4, -12):
        s.counter(-0.8, 0.8, 0.55, 0.85, wd, Mat('bmarble', mode='std'), z=0.55, kind='flat', rail=False, over=0.02)
        s.cb(enamel('#d8d8d4'), 0, 0.85, 0.28, 0.9, 0.45, 0.45, 0.03, seg=2); s.box(plastic('#111111'), -0.3, 1.1, 0.5, 0.3, 1.14, 0.51, 0)
        s.box(lampglow('#ffffff', 5), 0.3, 1.2, 0.5, 0.38, 1.23, 0.51, 0)
        P = [(0, 1.12 + 0.12 * math.sin(t * 12) + t * 0.4, 0.5 + t * 0.9) for t in np.linspace(0, 1, 30)]
        G = np.array([[(-0.12, p[1], p[2]), (0.12, p[1], p[2])] for j, p in enumerate(P)])
        s.add(art.M('zeros', '#a0a0a0', mode='cut'), grid(G, np.stack(np.meshgrid([0, 1], np.linspace(0, 1, 30)), -1)))
        s.lamp(0, 1.8, 1.0, '#ffffff', 1.5)
    with s.at_wall(-4, -12.5):
        s.counter(-0.8, 0.8, 0.65, 0.9, wd, Mat('bmarble', mode='std'), z=0.65, kind='flat', rail=False, over=0.02)
        s.put('hosaka', -0.3, 0.9, 0.3, 0, 1.1); s.put('hosaka', 0.35, 0.9, 0.3, 0.3, 1.1, tint='#403830')
        s.decal('scorch', 0.3, 1.9, 1.6, z=0.06)
        for _ in range(40): s.ball(chrome('#e8e8f0', 0.05), R.uniform(-0.6, 0.6), R.uniform(1.0, 2.3), R.uniform(0.6, 1.4), R.uniform(0.008, 0.03), 8)
        s.lamp(0.3, 1.6, 1.1, '#ff4020', 1.8); s.steam(0.3, 1.5, 0.4)
    with s.at_wall(-4, -8.5): s.pic('art9', 0, 1.75, 1.3, z=0.06)
    with s.at_wall(4, -9): s.monitor('media3', 0, 1.7, 2.0, 1.2, z=0.06, i=1.0, c='#8090ff', body=gold())
    with s.at_wall(0, -14):
        s.box(Mat('clean', '#6a6e74'), -1.6, 0, 0, 1.6, 2.75, 0.08, 0.02)
        with s.at(0, 0, 0.08): s.door(0, 1.8, 2.4, enamel('#8a8e94'), steel(), 'slide', light='#ff2010', double=True)
        s.lamp(1.2, 1.6, 0.6, '#ff2010', 0.8)
        s.pic('art3', -3, 1.75, 1.1, z=0.06); s.pic('art0', 3, 1.75, 1.1, z=0.06)
    s.lamp(0, 2.4, -10, 3000, 5, rad=0.6)
    s.fx('drift', box=[-4, 0.3, -14, 4, 2.7, -6], n=50, i=0.28); s.fx('drift', box=[-1.3, 0.3, -5, 1.3, 2.6, 6], n=14, i=0.28)
    s.probe(0, 1.5, -10, (-4.5, 0, -14.5, 4.5, H, -5.9)); s.probe(0, 1.5, 3, (-1.6, 0, -6, 1.6, H, 10.6))
    s.cams(((0.3, 1.6, 6), (0, 1.3, -10)), ((2.5, 1.7, -7), (-3, 1.3, -12.5)), ((-1, 1.6, -1), (2.4, 1.2, -2.2)))
