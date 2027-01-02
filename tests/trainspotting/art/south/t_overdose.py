"""Surfaces for the overdose: the red pile, a flaking ceiling, the close and the estate outside."""
from tk import *
from build import job


@job
def trench():
    S = 1024
    # deep red twist pile, trodden flat in places
    sc = scan('Carpet013', S); n = noise(S, 3, 3); n2 = noise(S, 9, 8, fy=5); dirt = scan('dirty_carpet', S).det(6)
    g = sc.h * .6 + span(sc.L) * .4
    k = (.45 + 1.0 * g) * (.8 + .32 * n) * (.9 + .2 * n2) * (1 + dirt * .08)
    col = np.clip(C('#641a10') * k[..., None] + C('#120602') * (g ** 3)[..., None] * 2, 0, 1)
    surf('s_pile', col, 1.1, 'cloth', np.clip(.92 - (n - .5) * .1, 0, 1), .15 + sc.h * .85, sc.nor, sc.ao, depth=.012, sharp=1, nsize=384, size=640, q=62); slim('s_pile', 50)

    # distemper flaking off a damp ceiling
    a = flatten(gen('ceiling', S), 3); L = lum(a)
    col = L[..., None] + (a - L[..., None]) * 1.1
    col = np.clip(col / col.reshape(-1, 3).mean(0) * C('#9c9a82'), 0, 1)
    col = tileable(col, .06)
    L = lum(col); det = L - blur(L, 12); sc = scan('grey_plaster', S)
    h = np.clip(.6 + blur(det, 1.5) * 3.5, 0, 1)
    nrm = addn(normal_from(h, 1.4), sc.nor, .3)
    surf('s_flake', col, 3.2, 'plaster', np.clip(.88 - det, .7, 1), h, nrm, np.ones((8, 8), np.float32), depth=.01, clip=1, sharp=1, nsize=384, size=896, q=68); slim('s_flake', 55)


@job
def close():
    S = 1024
    # oil gloss over old plaster, chipped and handled
    sc = scan('grey_plaster', S); ch = scan('PaintedPlaster015', S, 1, 1)
    chip = ss(.6, .56, ch.L / np.median(ch.L) * .7) * ss(.6, .7, noise(S, 4, 21))
    col = sc.tint('#8c7c58', 1.1, .2)
    col = mix(col, C('#6e6656') * (.8 + .4 * ch.h[..., None]), chip)
    h = np.clip(.6 + (sc.h - .5) * .5 - chip * .35, 0, 1)
    r = np.clip(.4 + (sc.rough - sc.rough.mean()) * 1.5 + (noise(S, 5, 4) - .5) * .25 + chip * .5, .2, .95)
    surf('s_closewall', col, 2.2, 'paint', r, h, addn(normal_from(blur(h, 1.5), 1.5), sc.nor, .8), depth=.006, size=640, nsize=384, q=72)

    # granolithic treads
    sc = scan('concrete_floor_01', 512); d2 = scan('concrete_floor_damaged_01', 512)
    col = sc.tint('#77736a', .7, .2) * (1 + d2.det(4)[..., None] * .12)
    surf('s_steps', np.clip(col, 0, 1), 1.4, 'stone', np.clip(.6 + (sc.rough - sc.rough.mean()) * 1.5, .35, .95), sc.h, sc.nor, sc.ao, depth=.008, clip=1, size=512, nsize=256, q=72)


def marks(w, h, items, seed=0, spray=False, c='#121110', a=.92):
    m = Image.new('L', (w, h), 0); d = ImageDraw.Draw(m); r = random.Random(seed)
    for i, it in enumerate(items):
        if isinstance(it[0], str): t, x, y, hh, ww, *o = it; scrawl(m, x, y, t, hh, ww, seed * 10 + i, **(o[0] if o else {}))
        else: stroke(d, it[0], it[1], r, 1.5)
    al = sprayed(m, seed, .8, 3) if spray else marked(m, seed)
    return np.dstack([np.ones((h, w, 3), np.float32) * C(c), al * a])


@job
def scrawls():
    A = Sheet('s_marks', 1024, 768, 4)
    heart = lambda x, y, s: [(x + s * 16 * math.sin(t) ** 3 / 16, y - s * (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)) / 16) for t in np.linspace(0, 6.4, 18)]
    A.add('tagA', marks(500, 250, [('WEE TAM', 20, 150, 100, 13, dict(tilt=-.06, aspect=.5, gap=1.15)), ([(30, 185), (250, 170), (440, 180)], 9)], 1, True), .5)
    A.add('tagB', marks(500, 250, [('SHUG', 30, 190, 135, 17, dict(tilt=.05, aspect=.55, slant=.12, wob=1.4))], 2, True), .5)
    A.add('tagC', marks(500, 250, [('DAZ 4 LIFE', 20, 75, 52, 7, dict(tilt=.03)), ('KEEP OOT', 170, 165, 50, 7, dict(tilt=-.04)), ('1988', 25, 225, 48, 6), (heart(400, 212, 24), 5)], 3), .5)
    A.add('tagD', marks(500, 250, [('NAE WAY', 25, 150, 100, 12, dict(tilt=-.1, aspect=.5, gap=1.15)), ('J.R. + K.M.', 200, 225, 40, 5)], 4, True, '#1a1a22'), .5)
    A.add('tagE', marks(330, 240, [([(30 + i * 22, 40), (36 + i * 22, 120)], 6) for i in range(4)] + [([(15, 110), (125, 50)], 6), ('BAZ', 160, 120, 70, 9), ('OWES ME 5', 20, 205, 40, 5)], 5), .5)
    A.add('tagF', marks(330, 240, [(heart(165, 110, 100), 7), ('S + M', 110, 125, 36, 5)], 6), .5)
    # the ragged lip of deep pile: solid below, tufts above
    w, h = 330, 120; r = np.random.default_rng(3); x, y = grid(w, h)
    sc = scan('Carpet013', 512); g = resize(sc.h, w, h)
    tuft = np.interp(np.arange(w), np.arange(0, w + 6, 6), r.random(len(range(0, w + 6, 6))))[None]
    fine_ = r.random(w)[None]
    edge = .55 - tuft * .25 - fine_ * .18 + (g - .5) * .3
    al = ss(edge - .04, edge + .06, y)
    col = C('#641a10') * (.5 + .9 * g)[..., None]
    A.add('fringe', np.dstack([col, al]), .95)
    A.save('decal', nsize=64, q=60)


@job
def estate():
    A = Sheet('s_outside', 1024, 768)
    a = gen('estate', 1012, 570)
    L = lum(a); sat = a.max(-1) - a.min(-1)
    glass = ss(.5, .62, L) * (1 - ss(.06, .14, sat))
    A.add('estate', a, .9 - glass * .6, np.clip(.5 + (L - blur(L, 8)) * 2, 0, 1))
    w = gen('windows', 768, 768)
    for j, i in enumerate((0, 1, 4, 6, 8, 2)):
        r, c = divmod(i, 3); cell = resize(w[r * 256 + 8:r * 256 + 248, c * 256 + 8:c * 256 + 248], 156, 170)
        A.add('win%d' % j, cell, .12)
    A.save('stone', nsize=256, q=74)
    alias('s_outsidelit', 's_outside', lamp=1, emit=1)


@job
def dusk():
    sky('s_dusksky', 'overcast_soil_puresky', 2048, 1.7, (.82, .95, 1.2), .5)
