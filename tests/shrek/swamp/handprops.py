"""Models the swamp chapters hand about and the camera lingers on. Packed into assets/swamp/handprops.glb.
Tools run along +Y from the grip at the origin; their working face looks toward +Z."""
import sys, os, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from homely import *
import kit

MODELS = {}


def model(name, **ex):
    def wrap(f): MODELS[name] = (f, ex); return f
    return wrap


def skinm(c, **k): return gloss(c, **{'rough': .4, 'sss': .4, **k})


def fin(s, m, pts, t=.008, **k):
    """A thin fin from an outline in (z, y)."""
    s.extrude(m, [(-z, y) for z, y in pts], t, yaw=PI / 2, b=0, **k)


def carp(s, L=.6, back=(.32, .36, .22), belly=(1, .9, .72), m=None):
    """A plump pond fish along +Z, centred on the origin."""
    m = m or gloss('#c8b088', rough=.28, sss=.3)
    prof = [(-.5, .03, .06), (-.38, .05, .09), (-.2, .1, .19), (0, .13, .25), (.18, .13, .24), (.32, .11, .19), (.43, .07, .12), (.5, .03, .05), (.52, 0, 0)]
    n = 14; rings = []; verts, cl, faces = [], [], []
    for z, w, h in prof:
        for k in range(n):
            a = TAU * k / n; up = math.cos(a)
            verts.append((math.sin(a) * w * L, up * h * L, z * L))
            bar = .85 + .15 * math.sin(z * 28)
            cl.append(mulc(mixc(belly, back, smooth((up + .5) / 1.1)), bar))
    for i in range(len(prof) - 1):
        for k in range(n):
            a, b = i * n + k, i * n + (k + 1) % n; faces.append((a, a + n, b + n, b))
    s.mesh(m, verts, faces, None, True, cl)
    F = gloss('#a8683a', rough=.45, sss=.5)
    q = lambda P: [(z * L, y * L) for z, y in P]
    fin(s, F, q([(-.46, .04), (-.72, .24), (-.64, 0), (-.72, -.22), (-.46, -.04)]))
    fin(s, F, q([(-.25, .14), (-.2, .3), (-.05, .36), (.1, .33), (.16, .2)]))
    fin(s, F, q([(-.3, -.1), (-.3, -.24), (-.12, -.2)]))
    for sg in (-1, 1):
        with s.at(sg * .12 * L, -.08 * L, .18 * L, yaw=-sg * .5, rz=sg * .6): fin(s, F, q([(0, .03), (-.16, .05), (-.14, -.06), (0, -.03)]))
        s.ball(gloss('#f0e8d0', rough=.15), sg * .095 * L, .06 * L, .33 * L, .045 * L, (.6, 1, 1), n=10)
        s.ball(gloss('#101010', rough=.1), sg * .118 * L, .06 * L, .335 * L, .024 * L, (.5, 1, 1), n=8)
        s.tube(paint('#4a3a24'), curve([(sg * .1 * L, .14 * L, .22 * L), (sg * .135 * L, 0, .2 * L), (sg * .1 * L, -.14 * L, .23 * L)], 3), .008 * L, 4)
    s.torus(skinm('#c08070'), 0, -.02 * L, .51 * L, .03 * L, .014 * L, n=10, k=5, rx=PI / 2)


@model('hp_fish')
def _(s): carp(s)


@model('hp_grub')
def _(s):
    m = skinm('#8aa83a', rough=.3, sss=.6)
    for i in range(7):
        t = i / 6; r = .045 * (.7 + .4 * math.sin(t * PI))
        s.ball(m if i % 2 else skinm('#a8b84a', rough=.3, sss=.6), 0, .03 * math.sin(t * PI), -.12 + t * .24, r, (1, 1, .8), n=10)
    for sg in (-1, 1): s.ball(gloss('#181008', rough=.1), sg * .02, .02, .15, .009, n=6)


@model('hp_toothbrush')
def _(s):
    """Long-handled brush; bristles at y = .42 facing +Z."""
    W = lit('wood_beam', (2.4, 2.2, 2.0), var=0, uv=3)
    s.tube(W, [(0, -.25, 0), (.005, 0, 0), (0, .25, .005), (0, .36, 0), (0, .48, 0)], [.024, .028, .024, .03, .024], 8, flat=.7)
    B = paint('#d8c8a0', var=.15)
    for i in range(6):
        for j in (-1, 0, 1): s.rod(B, (j * .018, .36 + i * .022, .005), (j * .024 + jit(.004), .36 + i * .022 + jit(.005), .07), .012, .009, n=4)
    s.blob(gloss('#7aa82a', rough=.2, sss=.5), 0, .42, .075, .035, (.8, 1.8, .6), sub=1)


@model('hp_paintbrush')
def _(s):
  with s.at(s=(1.8, 1.3, 1.8)): _brush(s)


def _brush(s):
    """Bundle of twigs bound to a stick; tip at y = .45."""
    s.tube(STICK, [(0, -.15, 0), (.01, .1, 0), (0, .34, 0)], [.018, .02, .022], 7)
    lash(s, (0, .3, 0), UP, .03, 4, .008)
    for i in range(16):
        d = ring(rnd(0, TAU)) * rnd(0, .03)
        s.rod(paint('#5a7a2a', var=.2), d + UP * .27, d * 1.3 + UP * rnd(.42, .47), .012, .005, n=4)


@model('hp_pail')
def _(s):
    stave_bucket(s, .24, .4, 12, OAK, gloss('#4a5a30', rough=.1))
    for i, (x, z, a) in enumerate(((.08, .02, .4), (-.08, -.04, 2.6), (0, .1, 4.4))):
        with s.at(x, .42, z, yaw=a, rx=-1.9): carp(s, .36)


@model('hp_bucket')
def _(s): stave_bucket(s, .24, .4, 12)


@model('hp_snag')
def _(s):
    """A broken bough jammed in the chute."""
    gnarl(s, ROOT, [(-.7, -.3, 0), (-.2, .5, .1), (.2, 1.1, -.1), (.35, 1.7, .1)], .26, .1, n=9, jag=1.5, col=mossy(amt=.7))
    gnarl(s, ROOT, [(-.2, .5, .1), (-.5, 1.0, .2), (-.6, 1.4, .3)], .12, .04, n=6, jag=1)
    gnarl(s, ROOT, [(.1, .9, 0), (.6, 1.2, -.2), (.8, 1.5, -.2)], .1, .03, n=6, jag=1)
    leafy(s, (.4, 1.7, .1), .45, 8, .4, m=STILL); leafy(s, (-.6, 1.4, .3), .35, 6, .35, m=STILL)


@model('hp_logbar')
def _(s):
    """A log lying across the chute, to hop over."""
    gnarl(s, BARK, [(-1.8, .25, 0), (0, .35, .1), (1.8, .25, 0)], .3, .26, n=10, col=mossy(amt=.8), jag=.8)
    gnarl(s, ROOT, [(.6, .5, 0), (.8, .8, .2)], .1, .05, n=6, jag=1)


@model('hp_toadstool')
def _(s):
    """A glowing prize mushroom, floating."""
    s.lathe(skinm('#e8dcc0'), [(0, 0), (.06, 0), (.05, .15), (.045, .25), (0, .26)], n=10, sharp=90)
    s.lathe(glow('#ffb040', 2.2), [(0, .22), (.17, .22), (.18, .25), (.12, .35), (0, .39)], n=14, sharp=90)
    for i in range(6):
        d = ring(i * 1.05) * .1; s.ball(glow('#fff0c0', 3), d.x, .355, d.z, .022, (1, .5, 1), n=6)


@model('hp_wax')
def _(s):
    """A lump of earwax."""
    s.blob(gloss('#d8a030', rough=.35, sss=.7), 0, 0, 0, .07, (1, .85, 1), sub=2, rough=.3)


@model('hp_waxcandle')
def _(s):
    """A hand-rolled earwax candle on a dish."""
    W = gloss('#d8a030', rough=.38, sss=.7)
    s.lathe(IRON, [(0, 0), (.1, 0), (.13, .03), (.12, .035), (.09, .015), (0, .015)], n=16)
    s.lathe(W, [(0, .01), (.075, .01), (.062, .06), (.058, .2), (.055, .32), (.04, .33), (0, .31)], n=16, sharp=90,
            rfn=lambda a, h, r: r * (1 + .1 * math.sin(a * 3 + h * 40) + .06 * nz(a, h * 20)))
    for i in range(5):
        d = ring(i * 1.3); y = rnd(.2, .32); s.tube(W, [d * .055 + UP * y, d * .065 + UP * (y - .06), d * .066 + UP * (y - rnd(.1, .16))], [.012, .01, .016], 5)
    s.rod(BLACK, (0, .31, 0), (.005, .36, 0), .005, n=4)


@model('hp_tankard')
def _(s): tankard(s, 1.2)


@model('hp_jug')
def _(s): jug(s, 1.2)


@model('hp_coffin')
def _(s):
    """Glass coffin on a gilded bier. Head toward -Z; the cushion top is at .3."""
    pts = [(-.3, -1.1), (.3, -1.1), (.48, -.55), (.3, 1.1), (-.3, 1.1), (-.48, -.55)]
    W = lit('wood_dark', (1.6, 1.4, 1.2), wear=.5)
    s.slab(W, [(x * 1.08, z * 1.04) for x, z in pts], .08, b=.02)
    s.slab(W, pts, .16, y=.08, b=.02)
    s.slab(GOLD, [(x * 1.04, z * 1.02) for x, z in pts], .03, y=.22, b=.008)
    s.slab(M('velvet', '#7a1a2a'), [(x * .92, z * .96) for x, z in pts], .06, y=.24, b=.02)
    cushion(s, M('silk', '#d8c8a0'), 0, .33, -.72, .5, .1, .3, puff=.4, n=4)
    G = glass('#d8e8f0', opacity=.16)
    lo = [V((x, .26, z)) for x, z in pts]; hi = [V((x * .72, .78, z * .9)) for x, z in pts]
    for i in range(6):
        a, b, c, d = lo[i], lo[(i + 1) % 6], hi[(i + 1) % 6], hi[i]
        s.mesh(G, [a, b, c, d], [(0, 1, 2, 3), (3, 2, 1, 0)])
        s.rod(GOLD, a, d, .018, n=6); s.rod(GOLD, d, c, .018, n=6); s.rod(GOLD, a, b, .02, n=6)
        s.ball(GOLD, d.x, d.y + .02, d.z, .035, n=8); s.cyl(GOLD, d.x, d.y + .04, d.z, .02, .08, 0, n=6)
    s.mesh(G, hi, [tuple(range(6)), tuple(range(5, -1, -1))])
    for sg in (-1, 1):
        for z in (-.6, .6): s.rod(W, (sg * .5, .1, z - .5), (sg * .5, .1, z + .5), .03, n=6)


@model('hp_scraps')
def _(s):
    """Leftovers the mice explore: a plate, a wedge of cheese, a soft pudding."""
    from hut import crock, eyejar, eyeball, CLAY, TIMBER
    with s.at(.55, 0, -.25):
        s.lathe(TIMBER, [(0, 0), (.24, 0), (.3, .04), (.28, .05), (.22, .02), (0, .02)], n=20)
        s.lathe(gloss('#c8a040', rough=.3, sss=.6), [(0, .02), (.2, .02), (.19, .1), (.14, .17), (.05, .2), (0, .2)], n=18, sharp=90, rfn=lambda a, h, r: r * (1 + .07 * math.cos(a * 9)))
        for i in range(6):
            d = ring(i * 1.05) * .1; s.ball(gloss('#8a1a2a', rough=.2), d.x, .18, d.z, .03, n=7)
    with s.at(-.15, 0, -.3, .4):
        s.box(TIMBER, 0, 0, 0, .5, .03, .32, b=.01)
        s.extrude(gloss('#d8b048', rough=.5, sss=.4), [(-.14, 0), (.14, 0), (.14, .14)], .16, y=.03, b=.01)
        for i in range(5): s.ball(gloss('#5a7a4a', rough=.6), rnd(-.02, .12), rnd(.05, .1), .08, .02, (1, 1, .3), n=6)
    with s.at(-.75, 0, -.35): eyejar(s)
    with s.at(.95, 0, .3):
        crock(s, .22, .1, 3, TIMBER); s.cyl(gloss('#6a7a2a', rough=.2), 0, .07, 0, .18, .01, n=14, b=0)
        for i in range(3): eyeball(s, jit(.08), .09, jit(.08), .035, (jit(.5), 1, jit(.5)))
    with s.at(-.95, 0, .35, 1): tankard(s)


@model('hp_skillet')
def _(s):
    """Cast-iron skillet on a trivet; the cooking surface is at the origin."""
    I = lit('iron', (1.2, 1.2, 1.2), wear=.6)
    s.lathe(I, [(0, -.03), (.42, -.03), (.48, .06), (.46, .065), (.41, 0), (0, 0)], n=24)
    s.cyl(gloss('#3a2a14', rough=.1), 0, .002, 0, .4, .005, n=20, b=0)
    s.tube(I, [(.46, .04, 0), (.7, .08, 0), (.95, .1, 0)], [.03, .025, .03], 8, flat=.6)
    s.torus(I, 0, -.05, 0, .3, .02, n=16, k=5)
    for i in range(3):
        d = ring(i * 2.1 + .5); s.tube(I, [d * .3 - UP * .03, d * .36 - UP * .5, d * .45 - UP * .95], .022, 6)
    for i in range(9):
        d = ring(i * 2.4) * rnd(0, .3); s.blob(EMBER, d.x, -.88, d.z, rnd(.06, .1), sub=1)


@model('hp_boot')
def _(s):
    """A muddy peasant boot, toe toward +Z."""
    L = lit('leather', (1.1, .95, .85), var=.05, wear=.8, uv=2)
    D = lit('leather', (.55, .5, .45), var=0, uv=2)
    # sole
    out = [(0, -.12), (.05, -.1), (.06, 0), (.075, .12), (.06, .22), (0, .25), (-.06, .22), (-.075, .12), (-.06, 0), (-.05, -.1)]
    s.slab(D, out, .03, b=.008)
    # foot
    rings = []
    for z, w, h in ((-.11, .03, .1), (-.08, .055, .16), (0, .06, .15), (.08, .07, .11), (.16, .07, .09), (.22, .05, .07), (.245, .01, .04)):
        rings.append([(math.cos(a) * w, .03 + (math.sin(a) * .5 + .5) * h, z) for a in [TAU * k / 12 for k in range(12)]])
    s.loft(L, rings)
    # shaft, slumped
    s.lathe(L, [(.06, .1), (.068, .18), (.072, .26), (.085, .32), (.09, .36), (.075, .36), (.06, .3), (0, .22)], 0, 0, -.04, n=14, sharp=80,
            rfn=lambda a, y, r: r * (1 + .08 * math.sin(y * 60 + a) + .05 * nz(a, y * 8)), cols=[.8, .9, 1, 1, 1, .5, .3, .2])
    s.lathe(D, [(.086, .3), (.098, .31), (.1, .37), (.088, .375)], 0, 0, -.04, n=14)
    s.lathe(D, [(.07, .17), (.076, .175), (.076, .2), (.07, .205)], 0, 0, -.04, n=14)
    s.box(BRASS, .078, .17, -.04, .01, .04, .04, b=0)


@model('hp_torch')
def _(s):
    """A rag-wrapped torch; the flame sits 0.5 above the grip."""
    s.tube(STICK, [(0, -.25, 0), (.005, 0, 0), (-.004, .2, .003), (0, .42, 0)], [.022, .026, .028, .03], 8, wob=.1)
    rag = lit('burlap', (.7, .6, .5), var=.1, uv=3)
    s.lathe(rag, [(.03, .3), (.05, .33), (.058, .4), (.055, .47), (.035, .52), (0, .53)], n=12, sharp=80, rfn=lambda a, y, r: r * (1 + .1 * math.sin(a * 3 + y * 40)), cols=[1, .9, .7, .5, .35, .3])
    for i in range(5): s.torus(rag.k(.8), 0, .33 + i * .035, 0, .055, .01, n=12, k=4, rx=.15 * (1 if i % 2 else -1))
    lash(s, (0, .3, 0), UP, .035, 3, .008)
    s.ball(EMBER, 0, .5, 0, .03, n=8)



# ------------------------------------------------------------------ the refugee camp
THATCH = lit('thatch', (1.6, 1.5, 1.25), var=.08, uv=1.2, two=1)
HAY = lit('straw', (1.35, 1.28, 1.1), var=.1, uv=1.5)
CAST = lit('iron', (1.1, 1.05, 1.0), wear=.5, weather=.6, var=.05)


def straws(s, o, d, n, L, spread=.15, w=.008):
    """Loose stalks springing from o along d."""
    o, d = V(o), V(d).normalized(); a = perp(d); b = d.cross(a)
    for _ in range(n):
        p = o + a * jit(spread) + b * jit(spread * .4); e = p + (d + rv(.35)).normalized() * L * rnd(.6, 1.2) - UP * L * .15
        m = paint(pick(['#c8a860', '#b09048', '#d8bc78', '#9a7a3c']), var=.1)
        s.tube(m, [p, p.lerp(e, .5) + UP * .02, e], [w, w * .8, w * .3], 3, cap=False)


def sheaf_(s, h=1.0, r=.15, n=14):
    sd = rnd(0, 9)
    s.lathe(HAY, [(r * 1.25, 0), (r, h * .3), (r * .68, h * .5), (r, h * .75), (r * 1.35, h * .95), (r * .8, h), (0, h * .97)], n=12, sharp=80,
            rfn=lambda a, y, rr: rr * (1 + .15 * nz(math.cos(a) * 3 + sd, y * 2, math.sin(a) * 3)), cols=[.7, .9, .8, .95, 1, .9, .8])
    s.torus(ROPE, 0, h * .5, 0, r * .7, .014, n=12, k=4); s.torus(ROPE, 0, h * .53, 0, r * .7, .014, n=12, k=4)
    for i in range(n):
        d = ring(i / n * TAU + jit(.2))
        straws(s, d * r * .9 + UP * h * .8, d * .5 + UP, 1, h * .35, .03)
        straws(s, d * r + UP * h * .2, d * .6 - UP * .5, 1, h * .25, .03)


@model('hp_sheaf')
def _(s): sheaf_(s, .8, .12)


@model('hp_strawwall')
def _(s):
    """Walls of a little round straw house, 1.9 across and 1.15 high, doorway toward +Z."""
    r, h = .95, 1.15
    gap = .42
    def wall(u, v, k=1.0):
        a = lerp(gap, TAU - gap, u); rr = r * k * (1 - .06 * v) + .05 * math.sin(v * PI) + .03 * nz(math.cos(a) * 3, v * 3, math.sin(a) * 3)
        return V((math.sin(a) * rr, v * h, math.cos(a) * rr))
    skin(s, THATCH, wall, 28, 6, lambda p, n, u, v: .6 + .4 * smooth(v * 2) * (.85 + .15 * math.sin(u * 90)))
    # bound courses
    for y in (.35, .8):
        s.tube(ROPE, [wall(i / 28, y / h, 1.03) for i in range(29)], .018, 4)
    # upright sheaves make the body lumpy
    for i in range(11):
        a = lerp(gap + .2, TAU - gap - .2, i / 10); d = ring(a) * (r + .02)
        with s.at(d.x, 0, d.z, a, rx=-.06): sheaf_(s, h * rnd(.95, 1.05), .13, 5)
    for sg in (-1, 1):
        d = ring(sg * gap) * r; stick(s, d, d + UP * (h + .1), .035, bend=.01)
    s.tube(STICK, [ring(lerp(-gap, gap, i / 6)) * r + UP * (h - .12 + .1 * math.sin(i / 6 * PI)) for i in range(7)], .03, 5)
    s.cyl(HAY.k(.6), 0, 0, 0, r * .95, .03, n=16, b=0)


@model('hp_strawroof')
def _(s):
    """Conical thatch for the straw house; its eaves sit at the origin."""
    for k, (r0, y0, r1, y1) in enumerate(((1.3, 0, .75, .55), (1.0, .35, .4, .9), (.6, .72, .06, 1.25))):
        sd = k * 3.1
        prof = [(r0 * .96, y0 - .04), (r0, y0 + .03), (lerp(r0, r1, .5) * 1.04, lerp(y0, y1, .5)), (r1, y1)]
        s.lathe(THATCH, prof, n=28, sharp=80, rfn=lambda a, y, rr, sd=sd: rr * (1 + .05 * nz(math.cos(a) * 4 + sd, y * 3, math.sin(a) * 4)), cols=[.6, .85, 1, .7])
        for i in range(26):
            d = ring(i / 26 * TAU + jit(.1))
            straws(s, d * r0 * .95 + UP * (y0 + .08), d * .8 - UP * .7, 1, .28, .05)
    s.lathe(THATCH.k(.5), [(0, 1.1), (1.25, 0)], n=16)
    lash(s, (0, 1.18, 0), UP, .1, 3, .015)
    straws(s, (0, 1.2, 0), UP, 12, .3, .08)


@model('hp_strawheap')
def _(s):
    """What is left of the straw house."""
    s.blob(HAY, 0, 0, 0, 1.0, (1.3, .22, 1.1), sub=2, rough=.35)
    for i in range(5):
        d = ring(i * 1.3) * rnd(.4, 1.1)
        with s.at(d.x, .12, d.z, rnd(0, 6), rz=PI / 2 - .1): sheaf_(s, .8, .12, 5)
    for i in range(40):
        d = ring(rnd(0, TAU)) * rnd(0, 1.6); straws(s, d + UP * .1, ring(rnd(0, TAU)) + UP * .3, 1, .35, .1)
    stick(s, (-.8, .1, .3), (.6, .3, -.4), .03); stick(s, (.2, .25, .8), (-.3, .15, -.7), .03)


@model('hp_lid')
def _(s):
    """A plank lid for the cauldron, bound in iron, with a handle across the top."""
    W = lit('wood_rough', (1.7, 1.6, 1.5), var=.15, wear=.6, weather=.6)
    r = .58
    for i in range(7):
        x = (i - 3) * r * 2 / 7; w = r * 2 / 7 - .008
        L = 2 * math.sqrt(max(.01, r * r - (abs(x) + w * .3) ** 2))
        s.box(W, x, jit(.004), 0, w, .06, L, b=.01)
    s.cyl(W.k(.6), 0, .005, 0, r * .97, .04, n=24, b=0)
    s.torus(CAST, 0, .035, 0, r, .025, n=28, k=5)
    for z in (-.28, .28):
        s.box(CAST, 0, .06, z, 2 * math.sqrt(r * r - z * z) * .95, .015, .07, b=.004)
        for k in range(5): s.ball(CAST, (k - 2) * .2, .078, z, .016, n=6)
    for x in (-.16, .16): s.box(W, x, .06, 0, .06, .1, .06, b=.01)
    s.rod(OAK, (-.22, .17, 0), (.22, .17, 0), .03, n=8)


@model('hp_ladle')
def _(s):
    """A long stirring paddle; the blade is 0.9 beyond the grip."""
    W = lit('wood_beam', (1.8, 1.6, 1.4), var=0, uv=2)
    s.tube(W, [(0, -.35, 0), (.01, .2, 0), (0, .7, 0)], [.025, .028, .03], 8)
    s.ball(W, 0, .85, 0, .1, (.8, 1.6, .3), n=12)


@model('hp_broom')
def _(s):
    """A witch's besom lying along +Z, seat at the origin and bristles behind."""
    s.tube(STICK, [(0, 0, -.6), (.01, .01, 0), (0, .03, .6), (.02, .08, 1.0), (.03, .14, 1.15)], [.03, .028, .026, .024, .03], 8, wob=.1)
    s.ball(STICK, .03, .14, 1.16, .04, n=8)
    s.lathe(HAY.k(.7), [(0, 0), (.05, .02), (.09, .2), (.17, .6), (.18, .72), (0, .68)], 0, 0, -.45, n=12, rx=-PI / 2, sharp=80, rfn=lambda a, y, r: r * (1 + .12 * math.sin(a * 7 + y * 5)))
    for i in range(40):
        d = ring(rnd(0, TAU)); q = rnd(.6, 1.1)
        straws(s, (d.x * .06, d.y * .06, -.55), (d.x * .22 * q, d.y * .22 * q, -1), 1, .7, .02, .01)
    lash(s, (0, 0, -.55), (0, 0, 1), .06, 4, .012); lash(s, (0, 0, -.75), (0, 0, 1), .11, 2, .01)


@model('hp_pick', grip='weapon')
def _(s):
    """A miner's pick, held like a weapon: the handle runs along +Z."""
    s.rod(OAK, (0, 0, -.15), (0, 0, .55), .02, n=6)
    s.tube(CAST, [(0, -.28, .43), (0, -.14, .49), (0, 0, .51), (0, .14, .49), (0, .28, .43)], [.005, .02, .032, .02, .005], 6)


@model('hp_bowl')
def _(s):
    """A wooden bowl of stew."""
    s.lathe(OAK, [(0, 0), (.06, 0), (.11, .04), (.13, .09), (.12, .09), (.1, .05), (0, .02)], n=16, sharp=70)
    s.cyl(gloss('#6a4a20', rough=.2), 0, .07, 0, .11, .005, n=14, b=0)
    for i in range(4): s.ball(gloss(pick(['#b06a20', '#c8b080']), rough=.4), jit(.06), .078, jit(.06), .018, n=6)
    s.rod(OAK, (0, .07, 0), (.1, .16, .05), .008, n=4)


@model('hp_flute')
def _(s):
    """The piper's recorder, mouthpiece at the origin and running up +Y."""
    W = lit('wood_beam', (2.2, 1.9, 1.5), var=0, uv=3)
    s.lathe(W, [(.012, 0), (.02, .04), (.022, .08), (.017, .12), (.015, .36), (.024, .42), (.026, .45), (.012, .45)], n=10, sharp=70)
    for y in (.08, .38): s.torus(metal('#c09a48'), 0, y, 0, .021, .004, n=10, k=3)
    for i in range(6): s.ball(paint('#1a100a', var=0), 0, .16 + i * .035, .016, .006, n=5)


@model('hp_bundle')
def _(s):
    """A knapsack bundle tied in cloth."""
    from camp import bundle
    bundle(s, .22)


def build():
    P = Pack('swamp')
    for n, (f, ex) in MODELS.items():
        with P.model(n, **ex): f(P)
    P.per_part = True
    P.export('assets/swamp/handprops.glb', meta=False, rays=8)
    open(os.path.join(kit.ROOT, 'realms', 'swamp', 'gen', 'handprops.js'), 'w').write('// Generated by the Blender build of assets/swamp/handprops.glb\nexport default %s;\n' % json.dumps({'names': P.names}))


if __name__ == '__main__':
    run({'handprops': build})
